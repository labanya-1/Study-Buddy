"""Document understanding: summary, key points, and key concepts."""

import json
import re

from utils import config

# Documents can be long; cap what we send for whole-document tasks. ~24k chars
# is a generous excerpt that still leaves headroom in the model's context.
_MAX_CHARS = 24000


def understand(text: str, *, points: int = 7, concepts: int = 6) -> dict:
    """Summary + key points + key concepts in a SINGLE LLM call.

    Doing all three in one request (instead of three) keeps us well under the
    Gemini free-tier rate limit, which is the main constraint for this app.
    Falls back to the older multi-call path if the combined JSON can't be parsed.
    """
    prompt = (
        "Analyze the document below and respond with ONLY a JSON object with "
        "exactly these keys:\n"
        '  "summary": a concise plain-language summary (<=150 words),\n'
        f'  "points": an array of the {points} most important key points '
        "(each a single sentence),\n"
        f'  "concepts": an array of the {concepts} most important concepts, each '
        'formatted as "Term: one-sentence explanation".\n'
        "Use only information found in the document. No text outside the JSON.\n\n"
        f"DOCUMENT:\n{text[:_MAX_CHARS]}"
    )
    raw = config.generate(prompt, temperature=0.3)
    data = _extract_json_obj(raw)
    if data and isinstance(data.get("summary"), str):
        return {
            "summary": data.get("summary", "").strip(),
            "points": [str(p).strip() for p in data.get("points", []) if str(p).strip()],
            "concepts": [str(c).strip() for c in data.get("concepts", []) if str(c).strip()],
        }
    # Fallback: treat the whole response as the summary so the user still gets
    # something useful rather than an error.
    return {"summary": raw, "points": [], "concepts": []}


def _extract_json_obj(raw: str):
    fenced = re.search(r"```(?:json)?\s*(.*?)```", raw, re.DOTALL)
    candidate = fenced.group(1) if fenced else raw
    match = re.search(r"\{.*\}", candidate, re.DOTALL)
    if not match:
        return None
    try:
        return json.loads(match.group(0))
    except json.JSONDecodeError:
        return None


def generate_summary(text: str, *, max_words: int = 150) -> str:
    """A concise, plain-language summary of the document."""
    prompt = (
        f"Summarize the following document in {max_words} words or fewer. "
        "Write in clear, plain language for a non-expert reader. "
        "Do not add information that is not in the document.\n\n"
        f"DOCUMENT:\n{text[:_MAX_CHARS]}"
    )
    return config.generate(prompt, temperature=0.3)


def extract_key_points(text: str, *, count: int = 7) -> list[str]:
    """The most important takeaways as a list of bullet strings."""
    prompt = (
        f"Read the document and list its {count} most important key points. "
        "Return one point per line, no numbering, no markdown bullets, "
        "each a single sentence.\n\n"
        f"DOCUMENT:\n{text[:_MAX_CHARS]}"
    )
    raw = config.generate(prompt, temperature=0.3)
    return _clean_lines(raw)


def extract_concepts(text: str, *, count: int = 6) -> list[str]:
    """Important concepts/terms the reader should understand."""
    prompt = (
        f"Identify the {count} most important concepts or technical terms in "
        "this document. For each, give the term followed by a one-sentence "
        "plain-language explanation, formatted as 'Term: explanation'. "
        "One per line.\n\n"
        f"DOCUMENT:\n{text[:_MAX_CHARS]}"
    )
    raw = config.generate(prompt, temperature=0.3)
    return _clean_lines(raw)


def explain_simply(text: str, topic: str) -> str:
    """Explain a difficult topic from the document in simple language."""
    prompt = (
        "Using only the document below, explain the following topic in simple "
        "language that a beginner could understand. Use an analogy if helpful. "
        f"If the document does not cover it, say so.\n\nTOPIC: {topic}\n\n"
        f"DOCUMENT:\n{text[:_MAX_CHARS]}"
    )
    return config.generate(prompt, temperature=0.4)


def _clean_lines(raw: str) -> list[str]:
    """Strip numbering / bullet characters and drop blank lines."""
    lines: list[str] = []
    for line in raw.splitlines():
        cleaned = line.strip().lstrip("-*•0123456789.) ").strip()
        if cleaned:
            lines.append(cleaned)
    return lines
