from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import (
    audio,
    auth,
    captions,
    clips,
    comments,
    editor,
    growth_coach,
    ideas,
    income,
    projects,
    publishing,
    revenue,
    scripts,
    seo,
    sponsors,
    storage,
    thumbnails,
    youtube,
)
from app.core.config import settings
from app.db.base import Base
from app.db.session import engine
from app.models import (  # noqa: F401 — ensure models are registered before create_all
    idea,
    income as income_model,
    project,
    sponsor,
    storage_file,
    user,
    youtube_connection,
)

app = FastAPI(title="CreatorForge AI API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup():
    Base.metadata.create_all(bind=engine)


@app.get("/health")
def health():
    return {"status": "ok"}


app.include_router(auth.router)
app.include_router(projects.router)
app.include_router(scripts.router)
app.include_router(thumbnails.router)
app.include_router(seo.router)
app.include_router(captions.router)
app.include_router(clips.router)
app.include_router(publishing.router)
app.include_router(growth_coach.router)
app.include_router(ideas.router)
app.include_router(comments.router)
app.include_router(sponsors.router)
app.include_router(income.router)
app.include_router(revenue.router)
app.include_router(storage.router)
app.include_router(editor.router)
app.include_router(audio.router)
app.include_router(youtube.router)
