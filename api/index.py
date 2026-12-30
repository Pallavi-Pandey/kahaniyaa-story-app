"""
Entry point for Vercel: the gateway and the services in one function.

The gateway calls the services directly in memory instead of over the network.
Azure narration is left out, so stories are read aloud with the browser's own voices.
"""

import importlib.util
from pathlib import Path

import httpx

SERVICES_DIR = Path(__file__).resolve().parent.parent / "services"


def load(folder: str):
    """Load services/<folder>/main.py. The files share a name, so a normal import does not work."""
    spec = importlib.util.spec_from_file_location(folder.replace("-", "_"), SERVICES_DIR / folder / "main.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


gateway = load("api-gateway")
services = {name: load(f"{name}-service").app for name in ("auth", "story", "vision")}

gateway.SERVICES.clear()
gateway.SERVICES.update({name: f"http://{name}" for name in services})
gateway.client = httpx.AsyncClient(
    mounts={f"http://{name}": httpx.ASGITransport(app=service) for name, service in services.items()}
)


async def app(scope, receive, send):
    """Serve the gateway under /api"""
    if scope["type"] == "http" and scope["path"].startswith("/api/"):
        scope = {**scope, "path": scope["path"][4:], "raw_path": scope.get("raw_path", b"").removeprefix(b"/api")}
    await gateway.app(scope, receive, send)
