"""FastAPI backend for the Smart Research Assistant.

This thin API layer wraps the existing `utils/` RAG pipeline and exposes it to
the React frontend. State (uploaded documents + the vector index) is held in a
single in-memory DocumentStore — this is a local, single-user app, so that is
sufficient and keeps the design simple.
"""

from __future__ import annotations

import sys
from pathlib import Path

# Allow `from utils import ...` when running from the backend/ folder.
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi import FastAPI, File, UploadFile, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from utils import config, summarizer, qa_engine, comparison, quiz, notes, graph, db
from utils.document_store import DocumentStore
from utils.pdf_reader import (
    extract_pages_from_pdf, extract_pages_from_txt,
)

app = FastAPI(title="Smart Research Assistant API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # local dev; the Vite dev server (5173) proxies to :5055
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(config.RateLimitError)
async def _rate_limit_handler(request: Request, exc: config.RateLimitError):
    """Turn a Gemini quota error into a clean 429 the UI can show nicely."""
    headers = {}
    if exc.retry_after:
        headers["Retry-After"] = str(exc.retry_after)
    return JSONResponse(status_code=429, content={"detail": str(exc)}, headers=headers)


# Single shared store for this process (single-user local app).
# Restore any previously-uploaded documents (and their embeddings) from SQLite,
# so they survive restarts without re-uploading or re-embedding.
STORE = DocumentStore()
try:
    STORE.load_from_db()
except Exception as _err:  # noqa: BLE001 - never let a bad DB block startup
    print(f"[startup] could not load saved documents: {_err}")


# --------------------------- request models ---------------------------------
class DocScope(BaseModel):
    doc_name: str


class ChatRequest(BaseModel):
    question: str
    doc_names: list[str] | None = None


class CompareRequest(BaseModel):
    doc_names: list[str]
    aspect: str | None = None


class QuizRequest(BaseModel):
    doc_name: str
    kind: str = "MCQs"  # MCQs | Short | Viva | Interview
    count: int = 5


class NotesRequest(BaseModel):
    doc_name: str
    kind: str = "one-page"  # one-page | exam | flashcards


class ExplainRequest(BaseModel):
    doc_name: str
    topic: str


class ChallengeRequest(BaseModel):
    doc_name: str


class EvaluateRequest(BaseModel):
    doc_name: str
    question: str
    answer: str


# --------------------------- helpers ----------------------------------------
def _require_doc(name: str):
    if not STORE.has(name):
        raise HTTPException(status_code=404, detail=f"Document '{name}' not found.")
    return STORE.get(name)


def _doc_payload(name: str) -> dict:
    doc = STORE.get(name)
    return {"name": name, "pages": doc.page_count, "chunks": len(doc.chunks)}


def _guard_key():
    if not config.has_api_key():
        raise HTTPException(
            status_code=400,
            detail="No GEMINI_API_KEY configured on the server. Add it to .env and restart.",
        )


# --------------------------- endpoints --------------------------------------
@app.get("/api/health")
def health():
    return {"ok": True, "has_api_key": config.has_api_key(), "model": config.CHAT_MODEL}


@app.get("/api/documents")
def list_documents():
    return {"documents": [_doc_payload(n) for n in STORE.names]}


@app.post("/api/upload")
async def upload(files: list[UploadFile] = File(...)):
    _guard_key()
    added, skipped, errors = [], [], []
    for f in files:
        name = f.filename or "untitled"
        if STORE.has(name):
            skipped.append(name)
            continue
        try:
            data = await f.read()
            lower = name.lower()
            if lower.endswith(".pdf"):
                pages = extract_pages_from_pdf(data)
            elif lower.endswith(".txt"):
                pages = extract_pages_from_txt(data)
            else:
                errors.append({"name": name, "error": "Unsupported file type"})
                continue
            if not pages:
                errors.append({"name": name, "error": "No extractable text"})
                continue
            STORE.add_document(name, pages)
            added.append(name)
        except Exception as err:  # noqa: BLE001
            errors.append({"name": name, "error": str(err)})
    if added:
        qa_engine.clear_cache()  # new content may change answers
        graph.clear_cache()
    return {
        "added": added,
        "skipped": skipped,
        "errors": errors,
        "documents": [_doc_payload(n) for n in STORE.names],
    }


@app.delete("/api/documents/{name}")
def delete_document(name: str):
    global STORE
    if not STORE.has(name):
        raise HTTPException(status_code=404, detail="Not found")
    # Remove from the DB, then rebuild the in-memory index from the remaining
    # documents using their *saved* embeddings (no re-embedding, no API calls).
    db.delete_document(name)
    new_store = DocumentStore()
    new_store.load_from_db()
    STORE = new_store
    qa_engine.clear_cache()
    graph.clear_cache()
    return {"documents": [_doc_payload(n) for n in STORE.names]}


@app.post("/api/summary")
def summary(req: DocScope):
    _guard_key()
    doc = _require_doc(req.doc_name)
    # One combined LLM call (summary + points + concepts) to stay within the
    # Gemini free-tier rate limit.
    return summarizer.understand(doc.text)


@app.post("/api/explain")
def explain(req: ExplainRequest):
    _guard_key()
    doc = _require_doc(req.doc_name)
    return {"explanation": summarizer.explain_simply(doc.text, req.topic)}


@app.post("/api/graph")
def knowledge_graph(req: DocScope):
    _guard_key()
    doc = _require_doc(req.doc_name)
    return graph.build_graph(req.doc_name, doc.text)


@app.post("/api/chat")
def chat(req: ChatRequest):
    _guard_key()
    if STORE.is_empty:
        raise HTTPException(status_code=400, detail="No documents uploaded.")
    ans = qa_engine.answer_question(STORE, req.question, doc_names=req.doc_names or None)
    return {
        "answer": ans.text,
        "sources": [
            {"doc_name": s.doc_name, "page": s.page, "snippet": s.snippet, "label": s.label}
            for s in ans.sources
        ],
    }


@app.post("/api/compare")
def compare(req: CompareRequest):
    _guard_key()
    if len(req.doc_names) < 2:
        raise HTTPException(status_code=400, detail="Select at least two documents.")
    docs = {n: _require_doc(n).text for n in req.doc_names}
    return {"table": comparison.compare_documents(docs, aspect=req.aspect or None)}


@app.post("/api/quiz")
def make_quiz(req: QuizRequest):
    _guard_key()
    doc = _require_doc(req.doc_name)
    if req.kind == "MCQs":
        return {"kind": "mcq", "items": quiz.generate_mcqs(doc.text, count=req.count)}
    return {
        "kind": "qa",
        "items": quiz.generate_questions(doc.text, kind=req.kind.lower(), count=req.count),
    }


@app.post("/api/notes")
def make_notes(req: NotesRequest):
    _guard_key()
    doc = _require_doc(req.doc_name)
    if req.kind == "one-page":
        return {"kind": "md", "content": notes.one_page_notes(doc.text)}
    if req.kind == "exam":
        return {"kind": "md", "content": notes.exam_notes(doc.text)}
    return {"kind": "cards", "content": notes.flashcards(doc.text)}


@app.post("/api/challenge")
def challenge(req: ChallengeRequest):
    _guard_key()
    doc = _require_doc(req.doc_name)
    return {"questions": qa_engine.generate_challenge_questions(doc.text)}


@app.post("/api/challenge/evaluate")
def challenge_evaluate(req: EvaluateRequest):
    _guard_key()
    doc = _require_doc(req.doc_name)
    return {"feedback": qa_engine.evaluate_answer(doc.text, req.question, req.answer)}
