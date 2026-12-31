#!/usr/bin/env python3
"""
Kahaniyaa Story Service
Handles story generation from scenarios, images, and characters
"""

import asyncio

import jwt
import psycopg
from fastapi import FastAPI, HTTPException, Depends, Header
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field, ValidationError
from typing import Dict, List, Optional, Any
import os
import logging
from datetime import datetime, timezone

# Import required libraries
import openai
import unicodedata
import uuid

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
GROQ_URL = "https://api.groq.com/openai/v1"
LLM_BASE_URL = configured("LLM_BASE_URL", GROQ_URL)
LLM_MODEL = configured("LLM_MODEL", "openai/gpt-oss-120b")
# On Groq, Qwen writes clearly better Tamil than the main model
TAMIL_MODEL = configured("TAMIL_MODEL", "qwen/qwen3.8-27b" if LLM_BASE_URL == GROQ_URL else LLM_MODEL)

JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "")
if len(JWT_SECRET_KEY) < 32 or JWT_SECRET_KEY.startswith("your"):
    raise SystemExit("Set JWT_SECRET_KEY in .env to a random value: openssl rand -hex 32")

# Free AI plans are small, so everyone shares them fairly
GUEST_STORY_LIMIT = int(os.getenv("GUEST_STORY_LIMIT") or 3)          # per visitor, in total
GUEST_DAILY_LIMIT = int(os.getenv("GUEST_DAILY_LIMIT") or 40)         # all visitors together, per day
USER_DAILY_LIMIT = int(os.getenv("USER_DAILY_LIMIT") or 20)           # per account, per day

LANGUAGE_NAMES = {"en": "English", "hi": "Hindi", "ta": "Tamil"}


class LLMService:
    async def generate_story(self, system_prompt: str, user_prompt: str, max_tokens: int, model: str = LLM_MODEL) -> str:
        if not LLM_API_KEY:
            raise HTTPException(
                status_code=503,
                detail="Story writing isn't set up yet. Add a free LLM_API_KEY to the .env file and restart."
            )
        # "low" is faster, but gives noticeably worse Hindi and Tamil
        extra = {"reasoning_effort": "medium"} if "gpt-oss" in model else None
        try:
            async with openai.AsyncOpenAI(
                api_key=LLM_API_KEY, base_url=LLM_BASE_URL, timeout=100.0, max_retries=0
            ) as client:
                response = await client.chat.completions.create(
                    model=model,
                    messages=[
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt}
                    ],
                    max_tokens=max_tokens,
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

    async def generate_tamil(self, system_prompt: str, user_prompt: str, max_tokens: int) -> str:
        """Use the Tamil model, or the main one when its small free allowance has run out"""
        if TAMIL_MODEL != LLM_MODEL:
            try:
                return await self.generate_story(system_prompt, user_prompt, max_tokens, TAMIL_MODEL)
            except HTTPException as e:
                logger.warning(f"{TAMIL_MODEL} failed ({e.detail}); using {LLM_MODEL}")
        return await self.generate_story(system_prompt, user_prompt, max_tokens)

    async def correct_hindi(self, draft: str, max_tokens: int) -> str:
        """Fix grammar mistakes and bookish words. Keeps the draft if that fails, for example at the free limit."""
        try:
            corrected = await asyncio.wait_for(
                self.generate_story(PromptTemplates.HINDI_CORRECTION, draft, max_tokens), timeout=30
            )
        except (HTTPException, asyncio.TimeoutError) as e:
            logger.warning(f"The Hindi story was not corrected: {e!r}")
            return draft
        # A much shorter reply was cut off, or is not the story
        return corrected if len(corrected) > len(draft) * 0.7 else draft


def remove_foreign_letters(text: str, language: str) -> str:
    """Models sometimes slip a word from another script, such as Chinese, into a story"""
    scripts = {"hi": ("DEVANAGARI", "LATIN"), "ta": ("TAMIL", "LATIN")}.get(language)
    if not scripts:
        return text
    return "".join(c for c in text if not c.isalpha() or unicodedata.name(c, "").startswith(scripts))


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
    FORMAT = (
        "Put only the story's title on the first line, then a blank line, then the story in short paragraphs. "
        "Use plain text without Markdown."
    )

    EXPLAIN_IDEA = (
        "Translate this story request into plain English. Keep every detail, above all the words that describe "
        "the characters. Reply with only the translation."
    )

    # Without this, the models write the formal Hindi of textbooks, which children do not understand
    SPOKEN_HINDI = (
        "Write the everyday Hindi that a mother in Delhi speaks to a small child at bedtime, never the formal, "
        "Sanskrit-heavy Hindi of books. Use the common word, even when it comes from Urdu or English: "
        "दोस्त not मित्र, खुश not प्रसन्न, कोशिश not प्रयास, मदद not सहायता, सफ़र or घूमना not यात्रा, ढूँढना not तलाश or खोज, "
        "समुंदर not सागर, जानवर not प्राणी or जीव, सुंदर or प्यारा not मनोहर, अचानक not सहसा, शुरू not आरंभ, "
        "रोशनी not प्रकाश, आसमान not आकाश, लेकिन not किंतु, स्कूल not विद्यालय. "
        "If a five-year-old would ask what a word means, choose another word. "
        "Tell a real story with a problem, a funny or worrying moment and an ending that makes sense. Let the "
        "characters talk like real people. Join the sentences with words like फिर, तभी, तो, पर and क्योंकि, so that it "
        "flows and does not sound like a list. Match this way of speaking, but not its plot:\n"
        "मुन्नी को रात में बहुत भूख लगी। वह चुपके से रसोई में गई और डिब्बा खोला, पर उसमें एक भी लड्डू नहीं था! "
        "तभी पीछे से आवाज़ आई, \"लड्डू ढूँढ रही हो?\" मुन्नी डर गई। उसने मुड़कर देखा तो दादी खड़ी थीं, और उनके मुँह पर "
        "लड्डू का चूरा लगा था। \"दादी! सारे लड्डू आपने खा लिए?\" दादी हँस पड़ीं। \"सारे नहीं, एक तुम्हारे लिए बचाया है।\"\n"
    )

    HINDI_CORRECTION = (
        "You are a careful Hindi editor of books for small children. Correct the story below and reply with only the "
        "corrected story, title first. Fix every grammar mistake: the gender of nouns with their verbs and adjectives "
        "(नाव, चिड़िया and मछली are feminine), ने with past-tense verbs (उसने माइक खरीदा, but वह हँसा), and singular and "
        "plural. Replace every formal or bookish word with the one people use at home. Rewrite sentences that no Hindi "
        "speaker would say, that make no sense or that sound translated from English. Keep the plot, the names, the "
        "length and the paragraphs. " + FORMAT
    )

    TAMIL_RETELLING = (
        "You are a Tamil children's author. Retell the story below in Tamil, the way a grandmother in Tamil Nadu "
        "would tell it: short, simple, grammatically correct sentences with everyday words. Do not translate word "
        "for word. Keep the plot and the characters. Use only Tamil script. " + FORMAT
    )

    @staticmethod
    def system_prompt(language: str, tone: str, audience: str, length: int) -> str:
        return (
            f"You are a creative storyteller. Write a {tone} story for this audience: {audience}. "
            f"Write entirely in {LANGUAGE_NAMES.get(language, language)}, about {length} words long. "
            "Use simple, natural wording that a native speaker would use when telling a story aloud. "
            + (PromptTemplates.SPOKEN_HINDI if language == "hi" else "") +
            "Stay close to the idea you are given. Keep the content suitable for the audience. "
            + PromptTemplates.FORMAT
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

DATABASE_URL = os.getenv("DATABASE_URL") or os.getenv("POSTGRES_URL")
if not DATABASE_URL:
    raise SystemExit("Set DATABASE_URL to a Postgres database")


def connect():
    """Open a connection that commits when its block ends, and rolls back on an error"""
    # Prepared statements do not work through the connection poolers of hosted databases
    return psycopg.connect(DATABASE_URL, prepare_threshold=None, connect_timeout=10)


def lock(db, name: str) -> None:
    """Let one request at a time through until the transaction ends"""
    db.execute("SELECT pg_advisory_xact_lock(hashtext(%s))", (name,))


with connect() as db:
    lock(db, "create-story-tables")
    # Stories from before accounts existed have an empty owner until the first account claims them
    db.execute("""CREATE TABLE IF NOT EXISTS stories (
        id TEXT PRIMARY KEY, owner TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL, data TEXT NOT NULL
    )""")
    db.execute("CREATE INDEX IF NOT EXISTS stories_owner ON stories (owner, created_at)")
    # Kept apart from the stories, so that deleting a story does not give back a trial
    db.execute("""CREATE TABLE IF NOT EXISTS usage (
        id BIGSERIAL PRIMARY KEY, owner TEXT NOT NULL, guest BOOLEAN NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )""")
    db.execute("CREATE INDEX IF NOT EXISTS usage_owner ON usage (owner, created_at)")


class Owner(BaseModel):
    id: str
    guest: bool


def read_token(token: str) -> Owner:
    try:
        payload = jwt.decode(token, JWT_SECRET_KEY, algorithms=["HS256"])
        return Owner(id=payload["sub"], guest=payload["guest"])
    except (jwt.InvalidTokenError, KeyError):
        raise HTTPException(status_code=401, detail="Please log in again.")


def current_owner(authorization: str = Header("")) -> Owner:
    return read_token(authorization.removeprefix("Bearer "))


def count_usage(db, owner: Owner) -> int:
    period = "" if owner.guest else " AND created_at > now() - interval '1 day'"
    return db.execute(f"SELECT COUNT(*) FROM usage WHERE owner = %s{period}", (owner.id,)).fetchone()[0]


def reserve_usage(owner: Owner) -> int:
    """Count a story before writing it, so that parallel requests cannot pass the limit"""
    with connect() as db:
        lock(db, "reserve-usage")
        used = count_usage(db, owner)
        if owner.guest:
            if used >= GUEST_STORY_LIMIT:
                raise HTTPException(status_code=403, detail="You've used your free trial. Sign up to create more stories.")
            today = db.execute("SELECT COUNT(*) FROM usage WHERE guest AND created_at > now() - interval '1 day'").fetchone()[0]
            if today >= GUEST_DAILY_LIMIT:
                raise HTTPException(status_code=403, detail="Today's free trials are used up. Sign up, or come back tomorrow.")
        elif used >= USER_DAILY_LIMIT:
            raise HTTPException(status_code=403, detail=f"You've made {USER_DAILY_LIMIT} stories in the last day. Come back tomorrow for more.")
        return db.execute("INSERT INTO usage (owner, guest) VALUES (%s, %s) RETURNING id", (owner.id, owner.guest)).fetchone()[0]


def refund_usage(usage_id: int) -> None:
    with connect() as db:
        db.execute("DELETE FROM usage WHERE id = %s", (usage_id,))


def save_story(story: Story, owner: Owner) -> None:
    with connect() as db:
        db.execute("INSERT INTO stories (id, created_at, data, owner) VALUES (%s, %s, %s, %s)",
                   (story.id, story.created_at, story.model_dump_json(), owner.id))


def load_story(story_id: str, owner: Owner) -> Optional[Story]:
    with connect() as db:
        row = db.execute("SELECT data FROM stories WHERE id = %s AND owner = %s", (story_id, owner.id)).fetchone()
    return Story.model_validate_json(row[0]) if row else None


def load_stories(owner: Owner, skip: int, limit: int) -> List[Story]:
    """Newest first"""
    with connect() as db:
        rows = db.execute("SELECT data FROM stories WHERE owner = %s ORDER BY created_at DESC LIMIT %s OFFSET %s",
                          (owner.id, limit, skip)).fetchall()
    return [Story.model_validate_json(row[0]) for row in rows]


def remove_story(story_id: str, owner: Owner) -> bool:
    with connect() as db:
        return db.execute("DELETE FROM stories WHERE id = %s AND owner = %s", (story_id, owner.id)).rowcount > 0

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
async def create_story(request: StoryRequest, owner: Owner = Depends(current_owner)):
    """Generate a new story, counting it towards the owner's limit only if it succeeds"""
    usage_id = await run_in_threadpool(reserve_usage, owner)
    try:
        return await write_story(request, owner)
    except BaseException:  # Includes the request being cancelled
        refund_usage(usage_id)
        raise


async def write_story(request: StoryRequest, owner: Owner) -> Story:
    prompt_language = "en" if request.language == "ta" else request.language
    try:
        # Generate prompts based on input type
        if request.input_type == "scenario":
            scenario_input = ScenarioInput(**request.input_data)
            prompts = PromptTemplates.get_scenario_prompt(
                scenario_input.scenario,
                prompt_language,
                request.tone,
                request.target_audience,
                request.length
            )
        elif request.input_type == "image":
            image_input = ImageInput(**request.input_data)
            prompts = PromptTemplates.get_image_prompt(
                image_input.image_description or "not available",
                image_input.user_description or "none",
                prompt_language,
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
                prompt_language,
                request.tone,
                request.target_audience,
                request.length
            )
        else:
            raise HTTPException(status_code=400, detail="Invalid input_type")

        # Generate story using LLM
        # Token limits stay below the 8,000 per minute of Groq's free plan, even for the longest story
        if request.language == "ta":
            # The main model misreads Tamil ideas and loses its thread when writing in Tamil. So the idea is
            # translated first, the story is drafted in plain English, and the draft is then retold in Tamil.
            idea = await llm_service.generate_tamil(PromptTemplates.EXPLAIN_IDEA, prompts["user"], 1000)
            draft = await llm_service.generate_story(
                prompts["system"] + " Use short, simple sentences and everyday words, without idioms or wordplay.",
                idea,
                1000 + request.length * 2
            )
            story_content = await llm_service.generate_tamil(
                PromptTemplates.TAMIL_RETELLING, draft, 1000 + request.length * 4
            )
        else:
            story_content = await llm_service.generate_story(
                prompts["system"], prompts["user"], 1000 + request.length * 6
            )
            if request.language == "hi":
                story_content = await llm_service.correct_hindi(story_content, 1000 + request.length * 6)
        story_content = remove_foreign_letters(story_content, request.language)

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
        await run_in_threadpool(save_story, story, owner)

        return story

    except HTTPException:
        raise
    except ValidationError:
        raise HTTPException(status_code=400, detail="Some story details are missing or invalid.")
    except Exception as e:
        logger.error(f"Error generating story: {str(e)}")
        raise HTTPException(status_code=500, detail="Something went wrong while creating the story.")

@app.get("/v1/stories/{story_id}", response_model=Story)
def get_story(story_id: str, owner: Owner = Depends(current_owner)):
    """Retrieve a specific story"""
    story = load_story(story_id, owner)
    if not story:
        raise HTTPException(status_code=404, detail="Story not found")
    return story

@app.get("/v1/stories/", response_model=List[Story])
def list_stories(skip: int = 0, limit: int = 10, owner: Owner = Depends(current_owner)):
    """List all stories with pagination"""
    return load_stories(owner, skip, limit)

@app.delete("/v1/stories/{story_id}")
def delete_story(story_id: str, owner: Owner = Depends(current_owner)):
    """Delete a specific story"""
    if not remove_story(story_id, owner):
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
def get_stories_frontend(skip: int = 0, limit: int = 10, owner: Owner = Depends(current_owner)):
    """List all stories - frontend endpoint"""
    return load_stories(owner, skip, limit)

@app.get("/v1/story/stories/{story_id}", response_model=Story)
def get_story_frontend(story_id: str, owner: Owner = Depends(current_owner)):
    """Retrieve a story - frontend endpoint"""
    return get_story(story_id, owner)

@app.delete("/v1/story/stories/{story_id}")
def delete_story_frontend(story_id: str, owner: Owner = Depends(current_owner)):
    """Delete a story - frontend endpoint"""
    return delete_story(story_id, owner)

@app.post("/v1/story/create", response_model=Story)
async def create_story_frontend(request: StoryRequest, owner: Owner = Depends(current_owner)):
    """Create a new story - frontend endpoint"""
    return await create_story(request, owner)

@app.get("/v1/story/usage")
def get_usage(authorization: str = Header("")):
    """How many stories the visitor or account can still create"""
    owner = read_token(authorization.removeprefix("Bearer ")) if authorization else Owner(id="", guest=True)
    limit = GUEST_STORY_LIMIT if owner.guest else USER_DAILY_LIMIT
    with connect() as db:
        used = count_usage(db, owner)
    return {"guest": owner.guest, "limit": limit, "remaining": max(0, limit - used)}

class ClaimRequest(BaseModel):
    guest_token: Optional[str] = None

@app.post("/v1/story/claim")
def claim_stories(request: ClaimRequest, owner: Owner = Depends(current_owner)):
    """Move the visitor's trial stories into the account they just logged in to"""
    if owner.guest:
        raise HTTPException(status_code=403, detail="Log in first.")
    sources = [""]  # Stories from before accounts existed go to the first account
    if request.guest_token:
        visitor = read_token(request.guest_token)
        if visitor.guest:
            sources.append(visitor.id)
    with connect() as db:
        moved = sum(db.execute("UPDATE stories SET owner = %s WHERE owner = %s", (owner.id, source)).rowcount
                    for source in sources)
    return {"moved": moved}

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
