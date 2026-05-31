"""A tiny in-memory vector store: Gemini embeddings + numpy cosine search.

Why numpy instead of FAISS/Chroma? For a handful of papers (a few thousand
chunks at most) brute-force cosine similarity is instant, has zero native
build dependencies, and "just works" on Windows. The interface below is small
enough to swap for FAISS later if the corpus ever grows.
"""

from __future__ import annotations

import numpy as np

from utils import config
from utils.chunker import Chunk


class VectorStore:
    def __init__(self) -> None:
        self.chunks: list[Chunk] = []
        self._matrix: np.ndarray | None = None  # (n_chunks, dim), L2-normalized
        # Cache query → embedding so re-asking a question costs no embed call.
        self._query_cache: dict[str, np.ndarray] = {}

    @property
    def is_empty(self) -> bool:
        return self._matrix is None or len(self.chunks) == 0

    def add(self, chunks: list[Chunk]) -> None:
        """Embed and index a batch of chunks. Returns the normalized vectors so
        the caller can persist them (see db.save_document)."""
        if not chunks:
            return None
        vectors = config.embed([c.text for c in chunks],
                               task_type="retrieval_document")
        new = _normalize(np.asarray(vectors, dtype=np.float32))
        self.chunks.extend(chunks)
        self._matrix = new if self._matrix is None else np.vstack([self._matrix, new])
        return new

    def add_with_vectors(self, chunks: list[Chunk], vectors: np.ndarray) -> None:
        """Index chunks with PRE-COMPUTED embeddings (loaded from the database),
        so no embedding API call is needed. Vectors are re-normalized defensively.
        """
        if not chunks or vectors is None or len(vectors) == 0:
            return
        new = _normalize(np.asarray(vectors, dtype=np.float32))
        self.chunks.extend(chunks)
        self._matrix = new if self._matrix is None else np.vstack([self._matrix, new])

    def search(self, query: str, *, top_k: int = 5,
               doc_names: list[str] | None = None) -> list[tuple[Chunk, float]]:
        """Return the top_k most similar chunks as (chunk, score) pairs.

        If doc_names is given, the search is restricted to those documents.
        """
        if self.is_empty:
            return []

        key = query.strip().lower()
        q_vec = self._query_cache.get(key)
        if q_vec is None:
            q = config.embed([query], task_type="retrieval_query")[0]
            q_vec = _normalize(np.asarray([q], dtype=np.float32))[0]
            # Bound the cache so a long session can't grow it without limit.
            if len(self._query_cache) > 256:
                self._query_cache.clear()
            self._query_cache[key] = q_vec
        scores = self._matrix @ q_vec  # cosine sim (both sides normalized)

        order = np.argsort(scores)[::-1]
        results: list[tuple[Chunk, float]] = []
        for idx in order:
            chunk = self.chunks[idx]
            if doc_names and chunk.doc_name not in doc_names:
                continue
            results.append((chunk, float(scores[idx])))
            if len(results) >= top_k:
                break
        return results


def _normalize(matrix: np.ndarray) -> np.ndarray:
    norms = np.linalg.norm(matrix, axis=1, keepdims=True)
    norms[norms == 0] = 1.0
    return matrix / norms
