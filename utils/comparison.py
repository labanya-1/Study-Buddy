"""Compare multiple papers and produce a comparison table."""

from __future__ import annotations

from utils import config

_PER_DOC_CHARS = 9000


def _corpus_block(docs: dict[str, str]) -> str:
    parts = []
    for name, text in docs.items():
        parts.append(f"=== {name} ===\n{text[:_PER_DOC_CHARS]}")
    return "\n\n".join(parts)


def compare_documents(docs: dict[str, str], *, aspect: str | None = None) -> str:
    """Return a Markdown comparison table across the given documents.

    docs maps document name -> full text. `aspect` optionally focuses the
    comparison (e.g. "methodology", "datasets", "accuracy").
    """
    if len(docs) < 2:
        return "Upload at least two documents to compare."

    focus = (
        f"Focus the comparison specifically on: {aspect}.\n"
        if aspect else
        "Compare them across the most relevant dimensions, which typically "
        "include: main contribution, methodology, dataset(s), key results / "
        "accuracy, and limitations.\n"
    )
    prompt = (
        "You are comparing research papers. Produce a GitHub-flavored Markdown "
        "table with one column per paper and one row per comparison dimension. "
        f"{focus}"
        "Use the paper file names as column headers. Keep each cell concise. "
        "Base everything ONLY on the provided text; write 'Not stated' when a "
        "paper does not mention something. After the table, add a 2-3 sentence "
        "verdict highlighting the key differences.\n\n"
        f"{_corpus_block(docs)}"
    )
    return config.generate(prompt, temperature=0.3)
