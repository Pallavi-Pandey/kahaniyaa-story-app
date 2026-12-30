#!/usr/bin/env python3
"""
Kahaniyaa Story Service
Handles story generation from scenarios, images, and characters
"""

from fastapi import FastAPI, HTTPException, Depends
from pydantic import BaseModel, Field, ValidationError
from typing import Dict, List, Optional, Any
import os
import sys
import logging
from datetime import datetime, timezone

# Import required libraries
import openai
import sqlite3
import uuid
from contextlib import closing

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="Kahaniyaa Story Service",
    description="Story Generation Microservice",
    version="1.0.0"
)

def configured(name: str, default: str = "") -> str:
    """Read a setting, ignoring blanks and the placeholders from .env.example"""
    value = (os.getenv(name) or "").strip()
    return default if not value or value.startswith(("your_", "https://your-")) else value


# Any service with an OpenAI-compatible API works: Groq (free plan), Ollama (free, local), OpenAI...
LLM_API_KEY = configured("LLM_API_KEY")
LLM_BASE_URL = configured("LLM_BASE_URL", "https://api.groq.com/openai/v1")
LLM_MODEL = configured("LLM_MODEL", "openai/gpt-oss-120b")

LANGUAGE_NAMES = {"en": "English", "hi": "Hindi", "ta": "Tamil"}


class LLMService:
    async def generate_story(self, system_prompt: str, user_prompt: str, length: int) -> str:
        if not LLM_API_KEY:
            raise HTTPException(
                status_code=503,
                detail="Story writing isn't set up yet. Add a free LLM_API_KEY to the .env file and restart."
            )
        # "low" is faster, but gives noticeably worse Hindi and Tamil
        extra = {"reasoning_effort": "medium"} if "gpt-oss" in LLM_MODEL else None
        try:
            async with openai.AsyncOpenAI(
                api_key=LLM_API_KEY, base_url=LLM_BASE_URL, timeout=100.0, max_retries=0
            ) as client:
                response = await client.chat.completions.create(
                    model=LLM_MODEL,
                    messages=[
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt}
                    ],
                    # Hindi and Tamil need several tokens per word. Stay below Groq's 8,000 per minute.
                    max_tokens=1000 + length * 6,
                    temperature=0.8,
                    extra_body=extra
                )
        except (openai.AuthenticationError, openai.PermissionDeniedError):
            raise HTTPException(status_code=503, detail="The story writer rejected the API key. Check LLM_API_KEY.")
        except openai.RateLimitError:
            raise HTTPException(status_code=503, detail="The free story limit has been reached for now. Wait a minute and try again.")
        except openai.APITimeoutError:
            raise HTTPException(status_code=504, detail="The story took too long to write. Try again or pick a shorter length.")
        except openai.OpenAIError as e:
            logger.error(f"LLM API error: {e}")
            raise HTTPException(status_code=502, detail="The story writer had a problem. Please try again.")

        content = (response.choices[0].message.content or "").strip()
        if not content:
            raise HTTPException(status_code=502, detail="The story came back empty. Please try again.")
        return content


def split_title(text: str) -> tuple:
    """Split the model's reply into (title, body). The prompt asks for the title on line one."""
    first, _, rest = text.strip().partition("\n")
    title = first.strip("#*\"“” ")
    if title.lower().startswith("title:"):
        title = title[6:].strip("*\"“” ")
    if rest.strip() and title and len(title) <= 120:
        return title, rest.strip()
    return text.strip()[:60].rsplit(" ", 1)[0] + "…", text.strip()


class PromptTemplates:
    @staticmethod
    def system_prompt(language: str, tone: str, audience: str, length: int) -> str:
        return (
            f"You are a creative storyteller. Write a {tone} story for this audience: {audience}. "
            f"Write entirely in {LANGUAGE_NAMES.get(language, language)}, about {length} words long. "
            "Use simple, natural wording that a native speaker would use when telling a story aloud. "
            "Put only the story's title on the first line, then a blank line, then the story in short paragraphs. "
            "Use plain text without Markdown. Keep the content suitable for the audience."
        )

    @staticmethod
    def get_scenario_prompt(scenario: str, language: str, tone: str, audience: str, length: int):
        system_prompt = PromptTemplates.system_prompt(language, tone, audience, length)
        user_prompt = f"Create a story based on this scenario: {scenario}"
        return {"system": system_prompt, "user": user_prompt}
    
    @staticmethod
    def get_image_prompt(image_description: str, user_description: str, language: str, tone: str, audience: str, length: int):
        system_prompt = PromptTemplates.system_prompt(language, tone, audience, length)
        user_prompt = f"Create a story inspired by this image: {image_description}. Additional context: {user_description}"
        return {"system": system_prompt, "user": user_prompt}
    
    @staticmethod
    def get_characters_prompt(characters: list, setting: str, conflict: str, language: str, tone: str, audience: str, length: int):
        chars_str = ", ".join([f"{c.get('name', 'Character')}: {c.get('traits', 'mysterious')}" for c in characters])
        system_prompt = PromptTemplates.system_prompt(language, tone, audience, length)
        user_prompt = f"Create a story with these characters: {chars_str}. Setting: {setting}. Conflict: {conflict}"
        return {"system": system_prompt, "user": user_prompt}

# Initialize services
llm_service = LLMService()

# Pydantic models for input types
class ScenarioInput(BaseModel):
    scenario: str

class ImageInput(BaseModel):
    user_description: Optional[str] = ""
    image_url: Optional[str] = None
    image_description: Optional[str] = None

class CharactersInput(BaseModel):
    characters: List[Dict[str, str]]
    setting: Optional[str] = None
    conflict: Optional[str] = None

class StoryRequest(BaseModel):
    input_type: str  # "scenario", "image", "characters"
    input_data: Dict[str, Any]
    language: str = "en"
    tone: str = "cheerful"
    target_audience: str = "kids"
    length: int = Field(500, ge=100, le=1000)

class Story(BaseModel):
    id: str
    title: str
    content: str
    language: str
    tone: str
    target_audience: str
    input_type: str
    created_at: datetime
    metadata: Dict[str, Any]

# Stories are kept in a SQLite file so they survive restarts
STORIES_DB_PATH = os.getenv("STORIES_DB_PATH") or "data/stories.db"
os.makedirs(os.path.dirname(os.path.abspath(STORIES_DB_PATH)), exist_ok=True)


def connect():
    return closing(sqlite3.connect(STORIES_DB_PATH, timeout=10))


with connect() as db, db:
    db.execute("CREATE TABLE IF NOT EXISTS stories (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, data TEXT NOT NULL)")


def save_story(story: Story) -> None:
    with connect() as db, db:
        db.execute("INSERT INTO stories VALUES (?, ?, ?)",
                   (story.id, story.created_at.isoformat(), story.model_dump_json()))


def load_story(story_id: str) -> Optional[Story]:
    with connect() as db:
        row = db.execute("SELECT data FROM stories WHERE id = ?", (story_id,)).fetchone()
    return Story.model_validate_json(row[0]) if row else None


def load_stories(skip: int, limit: int) -> List[Story]:
    """Newest first"""
    with connect() as db:
        rows = db.execute("SELECT data FROM stories ORDER BY created_at DESC LIMIT ? OFFSET ?", (limit, skip)).fetchall()
    return [Story.model_validate_json(row[0]) for row in rows]


def remove_story(story_id: str) -> bool:
    with connect() as db, db:
        return db.execute("DELETE FROM stories WHERE id = ?", (story_id,)).rowcount > 0

@app.get("/")
async def root():
    """Story service health check"""
    return {
        "service": "Kahaniyaa Story Service",
        "status": "healthy",
        "version": "1.0.0"
    }

@app.get("/health")
async def health_check():
    """Health check endpoint"""
    return {"status": "healthy", "service": "story-service", "configured": bool(LLM_API_KEY)}

@app.post("/v1/stories/", response_model=Story)
async def create_story(request: StoryRequest):
    """Generate a new story based on input type"""
    try:
        # Generate prompts based on input type
        if request.input_type == "scenario":
            scenario_input = ScenarioInput(**request.input_data)
            prompts = PromptTemplates.get_scenario_prompt(
                scenario_input.scenario,
                request.language,
                request.tone,
                request.target_audience,
                request.length
            )
        elif request.input_type == "image":
            image_input = ImageInput(**request.input_data)
            prompts = PromptTemplates.get_image_prompt(
                image_input.image_description or "not available",
                image_input.user_description or "none",
                request.language,
                request.tone,
                request.target_audience,
                request.length
            )
        elif request.input_type == "characters":
            characters_input = CharactersInput(**request.input_data)
            prompts = PromptTemplates.get_characters_prompt(
                characters_input.characters,
                characters_input.setting or "",
                characters_input.conflict or "",
                request.language,
                request.tone,
                request.target_audience,
                request.length
            )
        else:
            raise HTTPException(status_code=400, detail="Invalid input_type")

        # Generate story using LLM
        story_content = await llm_service.generate_story(
            prompts["system"],
            prompts["user"],
            request.length
        )

        title, story_content = split_title(story_content)
        
        # Create story object
        story_id = f"story_{uuid.uuid4().hex}"
        story = Story(
            id=story_id,
            title=title,
            content=story_content,
            language=request.language,
            tone=request.tone,
            target_audience=request.target_audience,
            input_type=request.input_type,
            created_at=datetime.now(timezone.utc),
            metadata={
                "input_data": request.input_data,
                "word_count": len(story_content.split())
            }
        )

        # Store story
        save_story(story)

        return story

    except HTTPException:
        raise
    except ValidationError:
        raise HTTPException(status_code=400, detail="Some story details are missing or invalid.")
    except Exception as e:
        logger.error(f"Error generating story: {str(e)}")
        raise HTTPException(status_code=500, detail="Something went wrong while creating the story.")

@app.get("/v1/stories/{story_id}", response_model=Story)
async def get_story(story_id: str):
    """Retrieve a specific story"""
    story = load_story(story_id)
    if not story:
        raise HTTPException(status_code=404, detail="Story not found")
    return story

@app.get("/v1/stories/", response_model=List[Story])
async def list_stories(skip: int = 0, limit: int = 10):
    """List all stories with pagination"""
    return load_stories(skip, limit)

@app.delete("/v1/stories/{story_id}")
async def delete_story(story_id: str):
    """Delete a specific story"""
    if not remove_story(story_id):
        raise HTTPException(status_code=404, detail="Story not found")
    return {"message": "Story deleted successfully"}

# Test endpoints
@app.get("/v1/test/sample-scenarios")
async def get_sample_scenarios():
    """Get sample scenarios for testing"""
    return {
        "scenarios": [
            {
                "id": "scenario_1",
                "title": "The Brave Little Boat",
                "scenario": "A small boat named Splash dreams of sailing across the vast ocean to find the legendary Rainbow Island.",
                "language": "en",
                "tone": "adventurous"
            },
            {
                "id": "scenario_2", 
                "title": "जादुई किताब",
                "scenario": "एक छोटी लड़की को अपनी दादी के घर में एक जादुई किताब मिलती है जो उसे अतीत में ले जाती है।",
                "language": "hi",
                "tone": "mysterious"
            },
            {
                "id": "scenario_3",
                "title": "மந்திர மரம்",
                "scenario": "ஒரு சிறுவன் தன் வீட்டு தோட்டத்தில் ஒரு மந்திர மரத்தைக் கண்டுபிடிக்கிறான், அது அவனுடைய கனவுகளை நிறைவேற்றும்.",
                "language": "ta",
                "tone": "whimsical"
            }
        ]
    }

@app.get("/v1/test/sample-characters")
async def get_sample_characters():
    """Get sample characters for testing"""
    return {
        "character_sets": [
            {
                "id": "chars_1",
                "characters": [
                    {"name": "Maya", "traits": "curious, brave, loves books"},
                    {"name": "Ravi", "traits": "funny, loyal, good at solving puzzles"}
                ],
                "setting": "An old library with secret passages",
                "conflict": "Ancient books are disappearing one by one"
            },
            {
                "id": "chars_2",
                "characters": [
                    {"name": "अर्जुन", "traits": "बहादुर, दयालु, जानवरों से प्यार करने वाला"},
                    {"name": "प्रिया", "traits": "चतुर, मिलनसार, कलाकार"}
                ],
                "setting": "एक जादुई जंगल जहाँ जानवर बोल सकते हैं",
                "conflict": "जंगल का जादू गायब हो रहा है"
            }
        ]
    }

# Frontend-expected endpoints
@app.get("/v1/story/stories", response_model=List[Story])
async def get_stories_frontend(skip: int = 0, limit: int = 10):
    """List all stories - frontend endpoint"""
    return load_stories(skip, limit)

@app.get("/v1/story/stories/{story_id}", response_model=Story)
async def get_story_frontend(story_id: str):
    """Retrieve a story - frontend endpoint"""
    return await get_story(story_id)

@app.delete("/v1/story/stories/{story_id}")
async def delete_story_frontend(story_id: str):
    """Delete a story - frontend endpoint"""
    return await delete_story(story_id)

@app.post("/v1/story/create", response_model=Story)
async def create_story_frontend(request: StoryRequest):
    """Create a new story - frontend endpoint"""
    return await create_story(request)

@app.get("/v1/story/languages")
async def get_story_languages():
    """Get list of supported languages for stories"""
    return {
        "languages": [
            {"code": "en", "name": "English", "native_name": "English"},
            {"code": "hi", "name": "Hindi", "native_name": "हिन्दी"},
            {"code": "ta", "name": "Tamil", "native_name": "தமிழ்"}
        ]
    }

@app.get("/v1/story/tones")
async def get_story_tones():
    """Get list of supported story tones"""
    return {
        "tones": [
            "cheerful", "adventurous", "mysterious", "whimsical", 
            "educational", "funny", "heartwarming", "exciting"
        ]
    }

@app.get("/v1/story/audiences")
async def get_story_audiences():
    """Get list of target audiences"""
    return {
        "audiences": [
            "kids", "teens", "adults", "family", "toddlers", "preschool"
        ]
    }

@app.get("/v1/test/supported-languages")
async def get_supported_languages():
    """Get list of supported languages"""
    return {
        "languages": [
            {"code": "en", "name": "English", "native_name": "English"},
            {"code": "hi", "name": "Hindi", "native_name": "हिन्दी"},
            {"code": "ta", "name": "Tamil", "native_name": "தமிழ்"}
        ]
    }

@app.get("/v1/test/supported-tones")
async def get_supported_tones():
    """Get list of supported story tones"""
    return {
        "tones": [
            "cheerful", "adventurous", "mysterious", "whimsical", 
            "educational", "funny", "heartwarming", "exciting"
        ]
    }

@app.get("/v1/test/target-audiences")
async def get_target_audiences():
    """Get list of target audiences"""
    return {
        "audiences": [
            "kids", "teens", "adults", "family", "toddlers", "preschool"
        ]
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8002)
