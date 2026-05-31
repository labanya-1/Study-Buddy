"""SQLite persistence for uploaded documents and their embeddings.

Why this exists: without it, every backend restart wipes the in-memory store and
the user must re-upload. With it, documents — and crucially their **embeddings**
— are saved to a local SQLite file, so on restart we reload instantly without
re-calling the embedding API (which costs quota and time).

Schema:
  documents(name PRIMARY KEY, pages_json)
      pages_json = JSON list of {"number": int, "text": str}
  chunks(doc_name, idx, page, text, dim, vector)
      vector = raw float32 bytes of the (normalized) embedding

The vectors are stored as compact binary blobs (numpy .tobytes()), which is far
smaller and faster than JSON for thousands of floats.
"""

from __future__ import annotations

import json
import sqlite3
from pathlib import Path

import numpy as np

# The database file lives in the project root, next to the backend.
DB_PATH = Path(__file__).resolve().parent.parent / "assistant.db"


def _connect() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.execute("PRAGMA journal_mode=WAL")  # safer concurrent reads/writes
    return conn


def init_db() -> None:
    """Create tables if they don't exist. Safe to call on every startup."""
    with _connect() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS documents (
                name       TEXT PRIMARY KEY,
                pages_json TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS chunks (
                doc_name TEXT NOT NULL,
                idx      INTEGER NOT NULL,
                page     INTEGER NOT NULL,
                text     TEXT NOT NULL,
                dim      INTEGER NOT NULL,
                vector   BLOB NOT NULL,
                PRIMARY KEY (doc_name, idx),
                FOREIGN KEY (doc_name) REFERENCES documents(name) ON DELETE CASCADE
            )
            """
        )
        conn.commit()


def save_document(name: str, pages, chunks, vectors: np.ndarray) -> None:
    """Persist one document: its pages, chunks, and chunk embeddings.

    `pages`   : list[Page]   (each has .number and .text)
    `chunks`  : list[Chunk]  (each has .text, .page, .index)
    `vectors` : np.ndarray   (n_chunks, dim) — already normalized
    """
    pages_json = json.dumps([{"number": p.number, "text": p.text} for p in pages])
    vectors = np.asarray(vectors, dtype=np.float32)
    with _connect() as conn:
        conn.execute("DELETE FROM documents WHERE name = ?", (name,))
        conn.execute("DELETE FROM chunks WHERE doc_name = ?", (name,))
        conn.execute(
            "INSERT INTO documents(name, pages_json) VALUES (?, ?)",
            (name, pages_json),
        )
        rows = []
        for i, ch in enumerate(chunks):
            vec = vectors[i]
            rows.append((name, ch.index, ch.page, ch.text, int(vec.shape[0]), vec.tobytes()))
        conn.executemany(
            "INSERT INTO chunks(doc_name, idx, page, text, dim, vector) "
            "VALUES (?, ?, ?, ?, ?, ?)",
            rows,
        )
        conn.commit()


def delete_document(name: str) -> None:
    with _connect() as conn:
        conn.execute("DELETE FROM chunks WHERE doc_name = ?", (name,))
        conn.execute("DELETE FROM documents WHERE name = ?", (name,))
        conn.commit()


def load_all() -> list[dict]:
    """Return every saved document as a dict ready to rebuild the store:

    {
      "name": str,
      "pages": [{"number": int, "text": str}, ...],
      "chunks": [{"index": int, "page": int, "text": str}, ...],
      "vectors": np.ndarray (n_chunks, dim) or None,
    }
    """
    out: list[dict] = []
    if not DB_PATH.exists():
        return out
    with _connect() as conn:
        docs = conn.execute("SELECT name, pages_json FROM documents").fetchall()
        for name, pages_json in docs:
            rows = conn.execute(
                "SELECT idx, page, text, dim, vector FROM chunks "
                "WHERE doc_name = ? ORDER BY idx",
                (name,),
            ).fetchall()
            chunks, vecs = [], []
            for idx, page, text, dim, blob in rows:
                chunks.append({"index": idx, "page": page, "text": text})
                vecs.append(np.frombuffer(blob, dtype=np.float32, count=dim))
            matrix = np.vstack(vecs) if vecs else None
            out.append({
                "name": name,
                "pages": json.loads(pages_json),
                "chunks": chunks,
                "vectors": matrix,
            })
    return out
