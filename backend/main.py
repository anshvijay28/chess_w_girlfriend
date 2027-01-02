import logging
import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent / ".env")

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from routes import auth as auth_routes
from routes import chess as chess_routes
from routes import dev_notes as dev_notes_routes
from routes import reads as reads_routes
from routes import stats as stats_routes
from routes import tango as tango_routes
from routes import wishlist as wishlist_routes

logger = logging.getLogger(__name__)

app = FastAPI(title="Chess With Girlfriend", docs_url="/api/docs")

allowed_origins = [
    origin.strip()
    for origin in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000").split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["ETag"],
)

app.include_router(auth_routes.router)
app.include_router(chess_routes.router)
app.include_router(stats_routes.router)
app.include_router(dev_notes_routes.router)
app.include_router(reads_routes.router)
app.include_router(tango_routes.router)
app.include_router(wishlist_routes.router)


@app.get("/api/health")
async def health():
    return {"status": "ok"}
