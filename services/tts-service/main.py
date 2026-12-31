#!/usr/bin/env python3
"""
Kahaniyaa TTS Service
Handles text-to-speech conversion with multilingual support
"""

import asyncio
import base64
import logging
import os
from typing import Dict, List, Optional
from xml.sax.saxutils import escape

import httpx
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="Kahaniyaa TTS Service",
    description="Text-to-Speech Microservice",
    version="1.0.0"
)

# Initialize Azure Speech configuration
def configured(name: str, default: str = "") -> str:
    """Read a setting, ignoring blanks and the placeholders from .env.example"""
    value = (os.getenv(name) or "").strip()
    return default if not value or value.startswith(("your_", "https://your-")) else value


speech_key = configured('AZURE_SPEECH_KEY')
# The portal shows "East US", but the address needs "eastus"
speech_region = configured('AZURE_SPEECH_REGION').replace(" ", "").lower()

MAX_CHARACTERS = 15000  # Far above the longest story; protects the monthly allowance
# Azure silently cuts recordings off after 10 minutes, so long stories are recorded in pieces
PIECE_CHARACTERS = 3000
# Vercel refuses answers over 4.5 MB, so long stories get a smaller format
LONG_STORY_CHARACTERS = 4500
FORMAT = "audio-24khz-48kbitrate-mono-mp3"
SMALL_FORMAT = "audio-16khz-32kbitrate-mono-mp3"


class TTSService:
    def __init__(self):
        self.configured = bool(speech_key and speech_region)
        if not self.configured:
            logger.warning("Azure Speech credentials not configured")

    async def generate_speech(self, pieces: List[str], output_format: str) -> bytes:
        """Turn pieces of SSML into one MP3"""
        if not self.configured:
            # The frontend reads the story with the browser's own voice instead
            raise HTTPException(status_code=503, detail="Azure narration is not configured")
        async with httpx.AsyncClient(timeout=100) as client:
            recordings = await asyncio.gather(*(self.record(client, ssml, output_format) for ssml in pieces))
        return b"".join(recordings)  # MP3s with the same format can simply be joined

    async def record(self, client: httpx.AsyncClient, ssml: str, output_format: str) -> bytes:
        try:
            response = await client.post(
                f"https://{speech_region}.tts.speech.microsoft.com/cognitiveservices/v1",
                content=ssml.encode("utf-8"),
                headers={
                    "Ocp-Apim-Subscription-Key": speech_key,
                    "Content-Type": "application/ssml+xml",
                    "X-Microsoft-OutputFormat": output_format,
                    "User-Agent": "story-narration",
                },
            )
        except httpx.HTTPError as e:
            logger.error(f"Azure Speech could not be reached: {e!r}")
            raise HTTPException(status_code=502, detail="The narration could not be created. Please try again.")
        if response.status_code != 200 or not response.content:
            logger.error(f"Speech synthesis failed: {response.status_code} {response.text[:300]}")
            raise HTTPException(status_code=502, detail="The narration could not be created. Please try again.")
        return response.content

LOCALES = {"en": "en-US", "hi": "hi-IN", "ta": "ta-IN"}

# The speaking styles to try for a story tone or an emotion, best first
EMOTION_STYLES = {
    "cheerful": ["cheerful"],
    "happy": ["cheerful"],
    "funny": ["cheerful"],
    "whimsical": ["cheerful"],
    "exciting": ["excited", "cheerful"],
    "excited": ["excited", "cheerful"],
    "adventurous": ["excited", "cheerful"],
    "heartwarming": ["empathetic", "hopeful"],
    "gentle": ["empathetic", "hopeful"],
    "educational": ["friendly"],
    "sad": ["sad", "empathetic"],
}

# The styles each voice knows. The other voices have none; they only follow the speed and pitch.
VOICE_STYLES = {
    "en-US-AriaNeural": {"cheerful", "empathetic", "excited", "friendly", "hopeful", "sad"},
    "en-US-JennyNeural": {"cheerful", "excited", "friendly", "hopeful", "sad"},
    "en-US-DavisNeural": {"cheerful", "excited", "friendly", "hopeful", "sad"},
    "hi-IN-SwaraNeural": {"cheerful", "empathetic"},
}


class Part(BaseModel):
    """A sentence and how to say it"""
    text: str
    rate: float = Field(1.0, ge=0.5, le=2)
    pitch: float = Field(1.0, ge=0.5, le=1.5)
    pause: int = Field(0, ge=0, le=3000)  # The silence after it, in ms


class VoicePresets:
    @staticmethod
    def get_voice_config(preset: str, language: str):
        presets = {
            "narrator_calm": {
                "en": {"voice_name": "en-US-AriaNeural"},
                "hi": {"voice_name": "hi-IN-SwaraNeural"},
                "ta": {"voice_name": "ta-IN-PallaviNeural"}
            },
            "child_cheerful": {
                "en": {"voice_name": "en-US-JennyNeural"},
                "hi": {"voice_name": "hi-IN-MadhurNeural"},
                "ta": {"voice_name": "ta-IN-ValluvarNeural"}
            },
            "storyteller_dramatic": {
                "en": {"voice_name": "en-US-DavisNeural"},
                "hi": {"voice_name": "hi-IN-SwaraNeural"},
                "ta": {"voice_name": "ta-IN-PallaviNeural"}
            }
        }
        return presets.get(preset, {}).get(language)
    
    @staticmethod
    def get_style(voice_name: str, emotion: str) -> Optional[str]:
        known = VOICE_STYLES.get(voice_name, set())
        return next((style for style in EMOTION_STYLES.get(emotion, []) if style in known), None)

    @staticmethod
    def generate_ssml(parts: List[Part], voice_name: str, language: str, style: Optional[str]) -> str:
        # Azure also counts the tags as characters, so sentences that sound the same share them
        groups: List[Part] = []
        for part in parts:
            last = groups[-1] if groups else None
            # Azure pauses between sentences by itself
            if last and last.pause <= 200 and (last.rate, last.pitch) == (part.rate, part.pitch):
                last.text = f"{last.text.rstrip()} {part.text}"
                last.pause = part.pause
            else:
                groups.append(part.model_copy())

        body = ""
        for group in groups:
            spoken = (
                f'<prosody rate="{(group.rate - 1) * 100:+.0f}%" pitch="{(group.pitch - 1) * 100:+.0f}%">'
                f'{escape(group.text.strip())}</prosody>'
            )
            body += f'<mstts:express-as style="{style}">{spoken}</mstts:express-as>' if style else spoken
            if group.pause > 200:
                body += f'<break time="{group.pause}ms"/>'
        return (
            '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" '
            f'xmlns:mstts="https://www.w3.org/2001/mstts" xml:lang="{LOCALES[language]}">'
            f'<voice name="{voice_name}">{body}</voice></speak>'
        )

    @staticmethod
    def get_all_presets():
        return [
            {
                "id": preset_id,
                "name": name,
                "language": language,
                "gender": gender,
                "age_group": "adult",
                "description": description,
                "voice_name": VoicePresets.get_voice_config(preset_id, language)["voice_name"]
            }
            for preset_id, language, name, gender, description in [
                ("narrator_calm", "en", "Calm narrator", "female", "A soothing voice for bedtime stories"),
                ("child_cheerful", "en", "Cheerful narrator", "female", "An upbeat voice for adventure stories"),
                ("storyteller_dramatic", "en", "Dramatic storyteller", "male", "An expressive voice for dramatic tales"),
                ("narrator_calm", "hi", "Swara", "female", "A Hindi storytelling voice"),
                ("child_cheerful", "hi", "Madhur", "male", "A Hindi storytelling voice"),
                ("narrator_calm", "ta", "Pallavi", "female", "A Tamil storytelling voice"),
                ("child_cheerful", "ta", "Valluvar", "male", "A Tamil storytelling voice"),
            ]
        ]

# Initialize TTS service
tts_service = TTSService()

# Pydantic models
class TTSRequest(BaseModel):
    text: str = ""
    parts: List[Part] = []  # Instead of text: the sentences, each with its own delivery
    language: str = "en"
    voice_preset: str = "narrator_calm"
    emotion: str = "neutral"
    speed: float = Field(1.0, ge=0.5, le=2)
    pitch: float = Field(1.0, ge=0.5, le=1.5)

class TTSResponse(BaseModel):
    audio_url: Optional[str] = None
    audio_data: Optional[str] = None  # Base64 encoded MP3
    duration: Optional[float] = None
    metadata: Dict

class VoicePreset(BaseModel):
    id: str
    name: str
    language: str
    gender: str
    age_group: str
    description: str
    voice_name: str

@app.get("/")
async def root():
    """TTS service health check"""
    return {
        "service": "Kahaniyaa TTS Service",
        "status": "healthy",
        "version": "1.0.0"
    }

@app.get("/health")
async def health_check():
    """Health check endpoint"""
    return {"status": "healthy", "service": "tts-service", "configured": tts_service.configured}

@app.post("/v1/tts/generate", response_model=TTSResponse)
async def generate_audio(request: TTSRequest):
    """Generate audio from text using specified voice and settings"""
    try:
        # Get voice configuration
        voice_config = VoicePresets.get_voice_config(
            request.voice_preset,
            request.language
        )
        
        if not voice_config:
            raise HTTPException(
                status_code=400,
                detail=f"Voice preset '{request.voice_preset}' not found for language '{request.language}'"
            )

        parts = [part for part in request.parts if part.text.strip()]
        if not parts and request.text.strip():
            parts = [Part(text=request.text, rate=request.speed, pitch=request.pitch)]
        length = sum(len(part.text) for part in parts)
        if not parts:
            raise HTTPException(status_code=400, detail="There is no text to read.")
        if length > MAX_CHARACTERS:
            raise HTTPException(status_code=413, detail="This story is too long to record.")

        pieces: List[List[Part]] = [[]]
        for part in parts:
            if pieces[-1] and sum(len(p.text) for p in pieces[-1]) + len(part.text) > PIECE_CHARACTERS:
                pieces.append([])
            pieces[-1].append(part)

        voice_name = voice_config["voice_name"]
        style = VoicePresets.get_style(voice_name, request.emotion)
        audio_data = await tts_service.generate_speech(
            [VoicePresets.generate_ssml(piece, voice_name, request.language, style) for piece in pieces],
            SMALL_FORMAT if length > LONG_STORY_CHARACTERS else FORMAT,
        )

        # For now, return base64 encoded audio data
        # In production, save to file storage and return URL
        audio_base64 = base64.b64encode(audio_data).decode('utf-8')
        
        return TTSResponse(
            audio_data=audio_base64,
            duration=length * 0.1,  # Rough estimate
            metadata={
                "voice_preset": request.voice_preset,
                "language": request.language,
                "emotion": request.emotion,
                "text_length": length,
                "voice_config": voice_config
            }
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error generating audio: {str(e)}")
        raise HTTPException(status_code=500, detail="The narration could not be created.")

@app.get("/v1/voices/presets", response_model=List[VoicePreset])
async def get_voice_presets(language: Optional[str] = None):
    """Get available voice presets, optionally filtered by language"""
    try:
        presets = VoicePresets.get_all_presets()
        
        if language:
            presets = [p for p in presets if p["language"] == language]
        
        return [VoicePreset(**preset) for preset in presets]
        
    except Exception as e:
        logger.error(f"Error getting voice presets: {str(e)}")
        raise HTTPException(status_code=500, detail="Failed to get voice presets")

@app.get("/v1/voices/emotions")
async def get_supported_emotions():
    """Get list of supported emotions"""
    return {
        "emotions": [
            "neutral", "happy", "sad", "excited", "calm", 
            "mysterious", "cheerful", "dramatic", "gentle"
        ]
    }

@app.get("/v1/voices/languages")
async def get_supported_languages():
    """Get list of supported TTS languages"""
    return {
        "languages": [
            {"code": "en", "name": "English", "voices": 3},
            {"code": "hi", "name": "Hindi", "voices": 2},
            {"code": "ta", "name": "Tamil", "voices": 2}
        ]
    }

@app.post("/v1/tts/batch")
async def generate_batch_audio(requests: List[TTSRequest]):
    """Generate audio for multiple text inputs"""
    results = []
    
    for i, request in enumerate(requests):
        try:
            result = await generate_audio(request)
            results.append({
                "index": i,
                "success": True,
                "result": result
            })
        except Exception as e:
            results.append({
                "index": i,
                "success": False,
                "error": str(e)
            })
    
    return {"results": results}

@app.get("/v1/tts/preview/{voice_preset}")
async def preview_voice(voice_preset: str, language: str = "en"):
    """Generate a preview audio sample for a voice preset"""
    preview_texts = {
        "en": "Hello! This is a preview of my voice. I can tell wonderful stories in many different tones and emotions.",
        "hi": "नमस्ते! यह मेरी आवाज़ का एक नमूना है। मैं कई अलग-अलग स्वरों और भावनाओं में अद्भुत कहानियाँ सुना सकता हूँ।",
        "ta": "வணக்கம்! இது என் குரலின் ஒரு மாதிரி. நான் பல்வேறு தொனிகளிலும் உணர்வுகளிலும் அற்புதமான கதைகளைச் சொல்ல முடியும்."
    }
    
    preview_text = preview_texts.get(language, preview_texts["en"])
    
    request = TTSRequest(
        text=preview_text,
        language=language,
        voice_preset=voice_preset,
        emotion="cheerful"
    )
    
    return await generate_audio(request)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8003)
