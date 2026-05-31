"""Quiz & interview generator: MCQs, short questions, viva, interview."""

import json
import re

from utils import config

_MAX_CHARS = 20000


def _extract_json(raw: str):
    """Pull the first JSON array/object out of a model response."""
    fenced = re.search(r"```(?:json)?\s*(.*?)```", raw, re.DOTALL)
    candidate = fenced.group(1) if fenced else raw
    match = re.search(r"(\[.*\]|\{.*\})", candidate, re.DOTALL)
    if not match:
        return None
    try:
        return json.loads(match.group(1))
    except json.JSONDecodeError:
        return None


def generate_mcqs(text: str, *, count: int = 5) -> list[dict]:
    """Return MCQs: [{question, options[4], answer, explanation}]."""
    prompt = (
        f"Create {count} multiple-choice questions from the document below. "
        "Return ONLY a JSON array. Each item must have exactly these keys: "
        '"question" (string), "options" (array of 4 strings), "answer" '
        '(the exact correct option string), "explanation" (string). '
        "Do not include any text outside the JSON.\n\n"
        f"DOCUMENT:\n{text[:_MAX_CHARS]}"
    )
    raw = config.generate(prompt, temperature=0.5)
    data = _extract_json(raw)
    if not isinstance(data, list):
        return []
    cleaned = []
    for item in data:
        if isinstance(item, dict) and item.get("question") and item.get("options"):
            cleaned.append({
                "question": str(item.get("question", "")),
                "options": [str(o) for o in item.get("options", [])][:4],
                "answer": str(item.get("answer", "")),
                "explanation": str(item.get("explanation", "")),
            })
    return cleaned


# Question styles for the non-MCQ generators.
_STYLES = {
    "short": "short-answer questions (each answerable in 1-3 sentences)",
    "viva": "oral viva-style questions an examiner might ask to probe understanding",
    "interview": "technical interview questions a candidate could be asked based on this work",
}


def generate_questions(text: str, kind: str = "short", *, count: int = 5) -> list[dict]:
    """Return [{question, answer}] for 'short', 'viva', or 'interview' styles."""
    style = _STYLES.get(kind, _STYLES["short"])
    prompt = (
        f"Create {count} {style} from the document below. "
        "Return ONLY a JSON array where each item has keys \"question\" and "
        "\"answer\" (a concise model answer). No text outside the JSON.\n\n"
        f"DOCUMENT:\n{text[:_MAX_CHARS]}"
    )
    raw = config.generate(prompt, temperature=0.5)
    data = _extract_json(raw)
    if not isinstance(data, list):
        return []
    return [
        {"question": str(i.get("question", "")), "answer": str(i.get("answer", ""))}
        for i in data if isinstance(i, dict) and i.get("question")
    ]
