"""PDF / TXT text extraction.

Extraction is done *per page* so that downstream chunks can carry a page
number — that is what makes citation-based answers ("...(Page 5)") possible.
"""

from dataclasses import dataclass

import fitz  # PyMuPDF


@dataclass
class Page:
    """A single page of extracted text."""
    number: int          # 1-based page number
    text: str


def extract_pages_from_pdf(file_bytes: bytes) -> list[Page]:
    """Return a list of Page objects (1-based numbering) from PDF bytes."""
    pages: list[Page] = []
    with fitz.open(stream=file_bytes, filetype="pdf") as doc:
        for page_index, page in enumerate(doc, start=1):
            text = page.get_text().strip()
            if text:
                pages.append(Page(number=page_index, text=text))
    return pages


def extract_pages_from_txt(file_bytes: bytes) -> list[Page]:
    """Treat a plain-text file as a single page."""
    text = file_bytes.decode("utf-8", errors="replace").strip()
    return [Page(number=1, text=text)] if text else []


def read_upload(uploaded_file) -> list[Page]:
    """Read a Streamlit UploadedFile (PDF or TXT) into a list of Pages."""
    name = uploaded_file.name.lower()
    data = uploaded_file.read()
    if name.endswith(".pdf"):
        return extract_pages_from_pdf(data)
    if name.endswith(".txt"):
        return extract_pages_from_txt(data)
    raise ValueError(f"Unsupported file type: {uploaded_file.name}")


def full_text(pages: list[Page]) -> str:
    """Join pages back into a single string (used for summarization)."""
    return "\n\n".join(p.text for p in pages)
