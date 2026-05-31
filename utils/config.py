"""Central configuration for the Smart Research Assistant.

All LLM and embedding access goes through this module so the rest of the
codebase never touches the Gemini SDK directly. This keeps the model choice,
API key handling, and generation defaults in one place.
"""

from __future__ import annotations

import os
import re
import time
from functools import lru_cache

import google.generativeai as genai
from dotenv import load_dotenv

load_dotenv()

# --- Model configuration (override via .env if you like) ---------------------
# gemini-2.5-flash-lite has the most generous *free-tier* request limits, which
# matters a lot here because each feature makes one or more LLM calls.
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
CHAT_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash-lite")
EMBED_MODEL = os.getenv("GEMINI_EMBED_MODEL", "models/gemini-embedding-001")

_configured = False


class MissingAPIKeyError(RuntimeError):
    """Raised when no Gemini API key is available."""


class RateLimitError(RuntimeError):
    """Raised when the Gemini free-tier quota is exhausted (HTTP 429)."""

    def __init__(self, retry_after: int | None = None):
        self.retry_after = retry_after
        wait = f" Try again in about {retry_after}s." if retry_after else ""
        super().__init__(
            "Gemini free-tier rate limit reached." + wait +
            " (Free quota is limited; wait a moment, or set a different "
            "GEMINI_MODEL in .env.)"
        )


def _ensure_configured() -> None:
    """Configure the Gemini client lazily, exactly once."""
    global _configured
    if _configured:
        return
    if not GEMINI_API_KEY:
        raise MissingAPIKeyError(
            "GEMINI_API_KEY is not set. Create a .env file with "
            "GEMINI_API_KEY=your_key_here (see .env.example)."
        )
    genai.configure(api_key=GEMINI_API_KEY)
    _configured = True


def has_api_key() -> bool:
    """True if an API key is present (used by the UI to show a friendly error)."""
    return bool(GEMINI_API_KEY)


@lru_cache(maxsize=4)
def _get_model(model_name: str) -> "genai.GenerativeModel":
    _ensure_configured()
    return genai.GenerativeModel(model_name)


def _is_rate_limit(err: Exception) -> bool:
    return "429" in str(err) or "quota" in str(err).lower()


def _retry_after_seconds(err: Exception) -> int | None:
    """Pull the suggested retry delay out of a 429 error message, if present."""
    match = re.search(r"retry[_ ]delay\D+(\d+)", str(err), re.IGNORECASE)
    if match:
        return int(match.group(1))
    match = re.search(r"retry in (\d+)", str(err), re.IGNORECASE)
    return int(match.group(1)) if match else None


def generate(prompt: str, *, temperature: float = 0.2, model: str | None = None,
             max_retries: int = 3) -> str:
    """Run a single-shot text generation and return the plain text response.

    Retries transient failures with backoff. On a persistent rate limit it
    raises RateLimitError so the API layer can return a clean 429 to the UI.
    """
    mdl = _get_model(model or CHAT_MODEL)
    last_err: Exception | None = None
    for attempt in range(max_retries):
        try:
            resp = mdl.generate_content(
                prompt,
                generation_config={"temperature": temperature},
            )
            return (resp.text or "").strip()
        except Exception as err:  # noqa: BLE001 - surface a clean message to the UI
            last_err = err
            if not _is_rate_limit(err) and attempt < max_retries - 1:
                time.sleep(2 ** attempt)  # transient: 1s, 2s, 4s
            elif _is_rate_limit(err) and attempt < max_retries - 1:
                # Respect the server's hint, but cap so we don't hang the request.
                time.sleep(min(_retry_after_seconds(err) or 5, 15))
            else:
                break
    if last_err and _is_rate_limit(last_err):
        raise RateLimitError(_retry_after_seconds(last_err))
    raise RuntimeError(f"Gemini generation failed: {last_err}")


def embed(texts: list[str], *, task_type: str = "retrieval_document") -> list[list[float]]:
    """Embed a list of texts. Returns one vector per input string.

    task_type should be 'retrieval_document' when indexing and
    'retrieval_query' when embedding a user question.
    """
    _ensure_configured()
    vectors: list[list[float]] = []
    # The embedding endpoint accepts batches, but we chunk to stay well under
    # request-size limits and to keep memory predictable.
    batch_size = 50
    for start in range(0, len(texts), batch_size):
        batch = texts[start:start + batch_size]
        try:
            result = genai.embed_content(
                model=EMBED_MODEL,
                content=batch,
                task_type=task_type,
            )
        except Exception as err:  # noqa: BLE001
            if _is_rate_limit(err):
                raise RateLimitError(_retry_after_seconds(err))
            raise
        emb = result["embedding"]
        # Single-item calls return a flat vector; batches return a list.
        if batch and isinstance(emb, list) and emb and isinstance(emb[0], (int, float)):
            vectors.append(emb)
        else:
            vectors.extend(emb)
    return vectors
