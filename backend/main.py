import json
import os
from pathlib import Path
from uuid import uuid4

from fastapi import FastAPI, HTTPException
import logging
from dotenv import load_dotenv
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from chat import answer_question
from langchain_google_genai.chat_models import GoogleAPIError

load_dotenv(Path(__file__).resolve().parent / ".env")
CATALOG_PATH = Path(__file__).resolve().parent / "programs.json"


def load_programs():
    with CATALOG_PATH.open(encoding="utf-8-sig") as catalog_file:
        return json.load(catalog_file)


programs = load_programs()
program_by_program_id = {program["program_id"]: program for program in programs}
app = FastAPI(title="UniInfo API", version="1.0.0")
logger = logging.getLogger("uniinfo.api")
allowed_origins = [origin.strip() for origin in os.getenv("ALLOWED_ORIGINS", "http://localhost:5173").split(",") if origin.strip()]
app.add_middleware(CORSMiddleware, allow_origins=allowed_origins, allow_credentials=False, allow_methods=["GET", "POST"], allow_headers=["Content-Type"])


class Turn(BaseModel):
    role: str
    content: str = Field(max_length=1500)


class ChatRequest(BaseModel):
    conversation_id: str = Field(default_factory=lambda: str(uuid4()), max_length=80)
    university_id: str
    program_id: str
    question: str = Field(min_length=1, max_length=2000)
    recent_turns: list[Turn] = Field(default_factory=list, max_length=6)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/api/programs")
def get_programs():
    public_fields = ("program_id", "university_id", "university", "program")
    return {
        "programs": [
            {field: program[field] for field in public_fields}
            for program in programs
        ]
    }


@app.post("/api/chat")
def chat(request: ChatRequest):
    program = program_by_program_id.get(request.program_id)
    if not program or program["university_id"] != request.university_id:
        raise HTTPException(status_code=404, detail="That program could not be found.")
    try:
        result = answer_question(request.question, [turn.model_dump() for turn in request.recent_turns], program)
    except RuntimeError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    except GoogleAPIError as error:
        if error.code in {429, 500, 502, 503, 504}:
            raise HTTPException(
                status_code=503,
                detail="Gemini is temporarily busy. Please wait a moment and try again.",
            ) from error
        raise HTTPException(
            status_code=502,
            detail="Gemini could not generate an answer. Please try again.",
        ) from error
    except Exception as error:
        logger.exception("Chat request failed for program %s", request.program_id)
        raise HTTPException(status_code=502, detail="The answer service is temporarily unavailable.") from error
    return {"conversation_id": request.conversation_id, **result}

