"""Split page text into overlapping chunks that remember their page number."""

from dataclasses import dataclass

from utils.pdf_reader import Page


@dataclass
class Chunk:
    """A retrievable unit of text with provenance."""
    text: str
    page: int
    doc_name: str
    index: int  # position of this chunk within its document


def _split_text(text: str, chunk_size: int, overlap: int) -> list[str]:
    """Word-based sliding window. Simple, deterministic, and dependency-free."""
    words = text.split()
    if not words:
        return []
    if len(words) <= chunk_size:
        return [" ".join(words)]

    chunks: list[str] = []
    step = max(1, chunk_size - overlap)
    for start in range(0, len(words), step):
        window = words[start:start + chunk_size]
        if window:
            chunks.append(" ".join(window))
        if start + chunk_size >= len(words):
            break
    return chunks


def chunk_pages(pages: list[Page], doc_name: str, *,
                chunk_size: int = 220, overlap: int = 40) -> list[Chunk]:
    """Turn extracted pages into page-aware chunks.

    chunk_size / overlap are measured in words. ~220 words keeps each chunk
    comfortably inside the embedding model's context while staying specific
    enough for precise retrieval.
    """
    chunks: list[Chunk] = []
    counter = 0
    for page in pages:
        for piece in _split_text(page.text, chunk_size, overlap):
            chunks.append(Chunk(text=piece, page=page.number,
                                doc_name=doc_name, index=counter))
            counter += 1
    return chunks
