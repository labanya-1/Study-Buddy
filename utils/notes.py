"""Study notes generator: one-page notes, exam notes, and flashcards."""

import json
import re

from utils import config

_MAX_CHARS = 24000


def one_page_notes(text: str) -> str:
    """Condense the document into structured one-page Markdown notes."""
    prompt = (
        "Condense the document below into concise one-page study notes in "
        "Markdown. Use short section headings and bullet points. Cover the "
        "core idea, key methods/arguments, important results, and takeaways. "
        "Keep it tight enough to fit on a single page.\n\n"
        f"DOCUMENT:\n{text[:_MAX_CHARS]}"
    )
    return config.generate(prompt, temperature=0.3)


def exam_notes(text: str) -> str:
    """Exam-focused notes: definitions, likely questions, must-know facts."""
    prompt = (
        "Create exam-revision notes from the document below in Markdown. "
        "Include: key definitions, must-remember facts, common pitfalls, and "
        "a short list of likely exam questions. Be concise and high-yield.\n\n"
        f"DOCUMENT:\n{text[:_MAX_CHARS]}"
    )
    return config.generate(prompt, temperature=0.3)


def flashcards(text: str, *, count: int = 10) -> list[dict]:
    """Return [{front, back}] flashcards for spaced-repetition study."""
    prompt = (
        f"Create {count} study flashcards from the document below. "
        "Return ONLY a JSON array where each item has keys \"front\" (a term "
        "or question) and \"back\" (the concise answer). No text outside the "
        "JSON.\n\n"
        f"DOCUMENT:\n{text[:_MAX_CHARS]}"
    )
    raw = config.generate(prompt, temperature=0.4)
    fenced = re.search(r"```(?:json)?\s*(.*?)```", raw, re.DOTALL)
    candidate = fenced.group(1) if fenced else raw
    match = re.search(r"\[.*\]", candidate, re.DOTALL)
    if not match:
        return []
    try:
        data = json.loads(match.group(0))
    except json.JSONDecodeError:
        return []
    return [
        {"front": str(i.get("front", "")), "back": str(i.get("back", ""))}
        for i in data if isinstance(i, dict) and i.get("front")
    ]
