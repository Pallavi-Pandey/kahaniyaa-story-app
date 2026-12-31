from fastapi import FastAPI, HTTPException, Depends, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import httpx
import jwt
import psycopg
import os
from typing import Dict, Any
import logging

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="Kahaniyaa API Gateway",
    description="Central API Gateway for Kahaniyaa Microservices",
    version="1.0.0"
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Configure appropriately for production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Service URLs
SERVICES = {
    "auth": os.getenv("AUTH_SERVICE_URL", "http://localhost:8001"),
    "story": os.getenv("STORY_SERVICE_URL", "http://localhost:8002"),
    "tts": os.getenv("TTS_SERVICE_URL", "http://localhost:8003"),
    "vision": os.getenv("VISION_SERVICE_URL", "http://localhost:8004"),
}

JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "")
if len(JWT_SECRET_KEY) < 32 or JWT_SECRET_KEY.startswith("your"):
    raise SystemExit("Set JWT_SECRET_KEY in .env to a random value: openssl rand -hex 32")

# Reading pictures and recording audio use the shared free plans too. Each has its own allowance.
DAILY_MEDIA_LIMIT = 30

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
    lock(db, "create-media-tables")
    db.execute("CREATE TABLE IF NOT EXISTS media_usage (owner TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now())")


def allow_media(request: Request, kind: str = ""):
    """Let guests and accounts through, up to a number of requests per day"""
    try:
        token = request.headers.get("authorization", "").removeprefix("Bearer ")
        payload = jwt.decode(token, JWT_SECRET_KEY, algorithms=["HS256"])
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Please log in again.")
    # Anyone can get a new guest pass, so all guests share one allowance
    key = "guests" if payload.get("guest", True) else payload["sub"]
    key = kind + key
    with connect() as db:
        lock(db, "media-usage")
        db.execute("DELETE FROM media_usage WHERE created_at < now() - interval '1 day'")
        if db.execute("SELECT COUNT(*) FROM media_usage WHERE owner = %s", (key,)).fetchone()[0] >= DAILY_MEDIA_LIMIT:
            raise HTTPException(status_code=403, detail="Today's limit for pictures and recordings has been reached. Try again tomorrow.")
        db.execute("INSERT INTO media_usage (owner) VALUES (%s)", (key,))


def allow_recording(request: Request):
    allow_media(request, "audio:")


# HTTP client for service communication
client = httpx.AsyncClient(timeout=120.0)

@app.get("/")
async def root():
    """API Gateway health check"""
    return {
        "service": "Kahaniyaa API Gateway",
        "status": "healthy",
        "version": "1.0.0",
        "services": SERVICES
    }

@app.get("/health")
async def health_check():
    """Comprehensive health check for all services"""
    health_status = {"status": "healthy", "gateway": "healthy", "services": {}}
    
    for service_name, service_url in SERVICES.items():
        try:
            response = await client.get(f"{service_url}/health", timeout=5.0)
            health_status["services"][service_name] = {
                "status": "healthy" if response.status_code == 200 else "unhealthy",
                # False when the service is up but has no API key
                "configured": response.json().get("configured", True),
                "url": service_url
            }
        except Exception as e:
            health_status["services"][service_name] = {
                "status": "unreachable",
                "error": str(e),
                "url": service_url
            }
    
    if any(s["status"] != "healthy" for s in health_status["services"].values()):
        health_status["status"] = "degraded"

    return health_status

# Auth Service Routes
@app.post("/v1/auth/register")
async def register(request: Request):
    """Proxy to auth service for user registration"""
    return await proxy_request("auth", "/v1/auth/register", request)

@app.post("/v1/auth/guest")
async def guest(request: Request):
    """Proxy to auth service for a guest pass"""
    return await proxy_request("auth", "/v1/auth/guest", request)

@app.post("/v1/auth/login")
async def login(request: Request):
    """Proxy to auth service for user login"""
    return await proxy_request("auth", "/v1/auth/login", request)

@app.get("/v1/auth/me")
async def get_current_user(request: Request):
    """Proxy to auth service for current user info"""
    return await proxy_request("auth", "/v1/auth/me", request)

# Story Service Routes
@app.post("/v1/stories/")
async def create_story(request: Request):
    """Proxy to story service for story creation"""
    return await proxy_request("story", "/v1/stories/", request)

@app.get("/v1/stories/{story_id}")
async def get_story(story_id: str, request: Request):
    """Proxy to story service for story retrieval"""
    return await proxy_request("story", f"/v1/stories/{story_id}", request)

@app.get("/v1/stories/")
async def list_stories(request: Request):
    """Proxy to story service for story listing"""
    return await proxy_request("story", "/v1/stories/", request)

# Frontend-expected story routes
@app.get("/v1/story/stories")
async def get_stories_frontend(request: Request):
    """Proxy to story service for frontend story listing"""
    return await proxy_request("story", "/v1/story/stories", request)

@app.get("/v1/story/stories/{story_id}")
async def get_story_by_id_frontend(story_id: str, request: Request):
    """Proxy to story service for a single story"""
    return await proxy_request("story", f"/v1/story/stories/{story_id}", request)

@app.delete("/v1/story/stories/{story_id}")
async def delete_story_frontend(story_id: str, request: Request):
    """Proxy to story service for story deletion"""
    return await proxy_request("story", f"/v1/story/stories/{story_id}", request)

@app.get("/v1/story/usage")
async def get_usage(request: Request):
    """Proxy to story service for the remaining number of stories"""
    return await proxy_request("story", "/v1/story/usage", request)

@app.post("/v1/story/claim")
async def claim_stories(request: Request):
    """Proxy to story service for moving trial stories into an account"""
    return await proxy_request("story", "/v1/story/claim", request)

@app.get("/v1/story/languages")
async def get_story_languages(request: Request):
    """Proxy to story service for supported languages"""
    return await proxy_request("story", "/v1/story/languages", request)

@app.get("/v1/story/tones")
async def get_story_tones(request: Request):
    """Proxy to story service for supported tones"""
    return await proxy_request("story", "/v1/story/tones", request)

@app.get("/v1/story/audiences")
async def get_story_audiences(request: Request):
    """Proxy to story service for target audiences"""
    return await proxy_request("story", "/v1/story/audiences", request)

@app.post("/v1/story/generate")
async def generate_story(request: Request):
    """Proxy to story service for story generation"""
    return await proxy_request("story", "/v1/story/generate", request)

@app.post("/v1/story/create")
async def create_story_frontend(request: Request):
    """Proxy to story service for story creation"""
    return await proxy_request("story", "/v1/story/create", request)

# TTS Service Routes
@app.post("/v1/tts/generate", dependencies=[Depends(allow_recording)])
async def generate_audio(request: Request):
    """Proxy to TTS service for audio generation"""
    return await proxy_request("tts", "/v1/tts/generate", request)

@app.get("/v1/voices/presets")
async def get_voice_presets(request: Request):
    """Proxy to TTS service for voice presets"""
    return await proxy_request("tts", "/v1/voices/presets", request)

# Vision Service Routes
@app.post("/v1/vision/analyze", dependencies=[Depends(allow_media)])
async def analyze_image(request: Request):
    """Proxy to vision service for image analysis"""
    return await proxy_request("vision", "/v1/vision/analyze", request)

@app.post("/v1/stories/upload-image", dependencies=[Depends(allow_media)])
async def upload_image(request: Request):
    """Proxy to vision service for image upload"""
    return await proxy_request("vision", "/v1/stories/upload-image", request)

# Test Routes (aggregate from multiple services)
@app.get("/v1/test/sample-scenarios")
async def get_sample_scenarios():
    """Get sample scenarios from story service"""
    try:
        response = await client.get(f"{SERVICES['story']}/v1/test/sample-scenarios")
        return response.json()
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"Story service unavailable: {str(e)}")

async def proxy_request(service_name: str, path: str, request: Request):
    """Generic proxy function for forwarding requests to microservices"""
    service_url = SERVICES.get(service_name)
    if not service_url:
        raise HTTPException(status_code=404, detail=f"Service {service_name} not found")
    
    try:
        # Get request body
        body = await request.body()
        
        # Forward headers (excluding host)
        headers = dict(request.headers)
        headers.pop("host", None)
        
        # Make request to microservice
        response = await client.request(
            method=request.method,
            url=f"{service_url}{path}",
            content=body,
            headers=headers,
            params=dict(request.query_params)
        )
        
        # Return response
        return JSONResponse(
            content=response.json() if response.content else {},
            status_code=response.status_code
        )
        
    except httpx.TimeoutException:
        raise HTTPException(status_code=504, detail="This is taking too long. Please try again.")
    except httpx.RequestError as e:
        logger.error(f"Request to {service_name} failed: {str(e)}")
        raise HTTPException(
            status_code=503, 
            detail=f"Service {service_name} unavailable"
        )
    except Exception as e:
        logger.error(f"Unexpected error proxying to {service_name}: {str(e)}")
        raise HTTPException(
            status_code=500, 
            detail="Internal server error"
        )

@app.on_event("shutdown")
async def shutdown_event():
    """Cleanup on shutdown"""
    await client.aclose()

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
