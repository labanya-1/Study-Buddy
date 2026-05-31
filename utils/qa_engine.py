"""Retrieval-augmented Q&A, Challenge Me, and answer evaluation.

Every answer is grounded in chunks retrieved from the vector store, and the
retrieved chunks (with their document + page numbers) are returned alongside
the answer so the UI can show citations like "(paper.pdf, Page 5)".
"""

from __future__ import annotations

from dataclasses import dataclass

from utils import config
from utils.chunker import Chunk
from utils.document_store import DocumentStore


@dataclass
class Source:
    doc_name: str
    page: int
    snippet: str

    @property
    def label(self) -> str:
        return f"{self.doc_name}, Page {self.page}"


@dataclass
class Answer:
    text: str
    sources: list[Source]


# Cache answers so re-asking the exact same question costs ZERO API calls
# (no embed, no generation). Cleared whenever the document set changes.
_answer_cache: dict[tuple, Answer] = {}


def clear_cache() -> None:
    """Drop the answer cache — call this when documents are added/removed."""
    _answer_cache.clear()


def _build_context(results: list[tuple[Chunk, float]]) -> tuple[str, list[Source]]:
    """Format retrieved chunks into a numbered context block + Source list."""
    blocks: list[str] = []
    sources: list[Source] = []
    for i, (chunk, _score) in enumerate(results, start=1):
        blocks.append(f"[{i}] (Document: {chunk.doc_name}, Page {chunk.page})\n{chunk.text}")
        snippet = chunk.text[:200] + ("..." if len(chunk.text) > 200 else "")
        sources.append(Source(doc_name=chunk.doc_name, page=chunk.page, snippet=snippet))
    return "\n\n".join(blocks), sources


def answer_question(store: DocumentStore, question: str, *,
                    doc_names: list[str] | None = None, top_k: int = 4) -> Answer:
    """Answer a question using only retrieved context, with citations.

    Repeated questions are served from an in-memory cache with no API calls,
    which keeps the app usable within the Gemini free-tier rate limit.
    """
    cache_key = (question.strip().lower(), tuple(sorted(doc_names)) if doc_names else None)
    cached = _answer_cache.get(cache_key)
    if cached is not None:
        return cached

    results = store.vectors.search(question, top_k=top_k, doc_names=doc_names)
    if not results:
        return Answer(text="No relevant content was found in the uploaded documents.",
                      sources=[])

    context, sources = _build_context(results)
    prompt = (
        "You are a research assistant. Answer the QUESTION using ONLY the "
        "CONTEXT below, which is taken from the user's uploaded documents. "
        "If the context does not contain the answer, say so plainly. "
        "Cite the sources you used inline using their page references, e.g. "
        "'(paper.pdf, Page 5)'. Be accurate and concise.\n\n"
        f"CONTEXT:\n{context}\n\n"
        f"QUESTION: {question}\n\nANSWER:"
    )
    text = config.generate(prompt, temperature=0.2)
    answer = Answer(text=text, sources=sources)
    if len(_answer_cache) > 200:
        _answer_cache.clear()
    _answer_cache[cache_key] = answer
    return answer


# -------- Challenge Me Mode --------

def generate_challenge_questions(text: str, *, count: int = 3) -> list[str]:
    """Generate logic/comprehension questions that test real understanding."""
    prompt = (
        f"Based on the document below, create {count} thought-provoking "
        "questions that test comprehension and reasoning (not trivial recall). "
        "Return one question per line, no numbering.\n\n"
        f"DOCUMENT:\n{text[:24000]}"
    )
    raw = config.generate(prompt, temperature=0.6)
    questions = [line.strip().lstrip("0123456789.) ").strip()
                 for line in raw.splitlines() if line.strip()]
    return questions[:count]


def evaluate_answer(text: str, question: str, user_answer: str) -> str:
    """Evaluate the user's answer against the document and give feedback.

    (The previous version ignored the user's answer entirely — this one
    actually grades it and justifies the feedback from the document.)
    """
    prompt = (
        "You are grading a student's answer using the DOCUMENT as the source "
        "of truth. Judge whether the answer is correct and complete. Reply "
        "with: a verdict (Correct / Partially correct / Incorrect), a short "
        "explanation, and a justification referencing the relevant part of "
        "the document.\n\n"
        f"DOCUMENT:\n{text[:24000]}\n\n"
        f"QUESTION: {question}\n"
        f"STUDENT'S ANSWER: {user_answer}\n\nFEEDBACK:"
    )
    return config.generate(prompt, temperature=0.3)
