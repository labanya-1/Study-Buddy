"""Manages the set of uploaded documents and the shared vector index.

A single DocumentStore instance owns the per-document page text (for summaries)
and one VectorStore that indexes every document's chunks (for chat / retrieval).

It is backed by SQLite (see utils/db.py): adding a document persists it and its
embeddings, and `load_from_db()` restores everything on startup — so documents
survive a server restart and we never re-pay for embeddings we already computed.
"""

from dataclasses import dataclass, field

from utils import db
from utils.chunker import Chunk, chunk_pages
from utils.pdf_reader import Page, full_text
from utils.vector_store import VectorStore


@dataclass
class Document:
    name: str
    pages: list[Page]
    chunks: list[Chunk] = field(default_factory=list)

    @property
    def text(self) -> str:
        return full_text(self.pages)

    @property
    def page_count(self) -> int:
        return self.pages[-1].number if self.pages else 0


class DocumentStore:
    def __init__(self) -> None:
        self.documents: dict[str, Document] = {}
        self.vectors = VectorStore()

    @property
    def names(self) -> list[str]:
        return list(self.documents.keys())

    @property
    def is_empty(self) -> bool:
        return not self.documents

    def has(self, name: str) -> bool:
        return name in self.documents

    def add_document(self, name: str, pages: list[Page], *, persist: bool = True) -> Document:
        """Chunk, embed, register, and (by default) persist a new document.
        No-op if already present."""
        if name in self.documents:
            return self.documents[name]
        chunks = chunk_pages(pages, doc_name=name)
        doc = Document(name=name, pages=pages, chunks=chunks)
        self.documents[name] = doc
        vectors = self.vectors.add(chunks)  # embeds + indexes, returns the vectors
        if persist:
            db.save_document(name, pages, chunks, vectors)
        return doc

    def remove_document(self, name: str) -> None:
        """Delete a document from the DB. (The in-memory index is rebuilt by the
        caller, which is simpler than supporting row-deletion in numpy.)"""
        db.delete_document(name)
        self.documents.pop(name, None)

    def load_from_db(self) -> None:
        """Restore all documents + embeddings from SQLite on startup.
        No embedding API calls are made — vectors are read straight from disk."""
        db.init_db()
        for rec in db.load_all():
            name = rec["name"]
            if name in self.documents:
                continue
            pages = [Page(number=p["number"], text=p["text"]) for p in rec["pages"]]
            chunks = [
                Chunk(text=c["text"], page=c["page"], doc_name=name, index=c["index"])
                for c in rec["chunks"]
            ]
            self.documents[name] = Document(name=name, pages=pages, chunks=chunks)
            self.vectors.add_with_vectors(chunks, rec["vectors"])

    def get(self, name: str) -> Document:
        return self.documents[name]
