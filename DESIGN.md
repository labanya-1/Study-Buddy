# Technical Design Document (TDD)
## Smart Assistant for Research Summarization

| | |
|---|---|
| **Status** | Core foundation implemented |
| **Last updated** | 2026-05-30 |
| **Owner** | Labanya Roy |
| **Stack** | Streamlit · Google Gemini (free tier) · PyMuPDF · numpy |

---

## 1. Goal

Build an AI assistant that lets a user **upload research papers / notes / reports
(PDF or TXT) and then understand, question, compare, and study them** — where
every chat answer is **grounded in the uploaded text and cited by page**, so the
output is trustworthy rather than a generic chatbot guess.

The target users are **students, researchers, and educators** who need to extract
insight from dense documents quickly.

---

## 2. Problem Statement

Reading research papers is slow, and general-purpose chatbots:

- **hallucinate** — they answer from training data, not your document, and
- **don't cite** — you can't tell where an answer came from.

We solve this with a **Retrieval-Augmented Generation (RAG)** pipeline: the LLM
is only allowed to answer from chunks retrieved out of the user's own documents,
and those chunks carry page numbers that become inline citations.

---

## 3. Scope

### In scope (this version — "solid core foundation")
- Multi-document upload (PDF + TXT)
- Per-page text extraction → page-aware chunking → embedding → vector index
- Document understanding: summary, key points, key concepts, "explain simply"
- Chat with **page-level citations**, optionally scoped to chosen documents
- Multi-paper comparison tables
- Quiz & interview generator (MCQ / short / viva / interview)
- Study notes (one-page, exam notes, flashcards)
- Challenge Me (assistant asks questions and grades the user's answers)

### Out of scope (deferred — see Roadmap)
- Knowledge-graph visualization
- Voice mode (speech in / spoken answers)
- Persistent storage of the index across sessions
- User accounts / multi-user separation

---

## 4. Goals & Non-Goals

**Goals**
- Trustworthy, cited answers grounded only in uploaded content.
- Zero paid dependencies — runs entirely on the **free** Gemini tier.
- Runs out-of-the-box on Windows with no native build steps.

**Non-Goals**
- Production-scale corpora (millions of chunks). The in-memory store is sized
  for a handful of papers, which is the intended use case.
- Beating a fine-tuned domain model on accuracy — this is an assistant, not a
  benchmark entry.

---

## 5. Tech Stack & Rationale

| Layer | Choice | Why |
|-------|--------|-----|
| UI | **Streamlit** | Single Python codebase, fastest path to a working demo. |
| LLM | **Google Gemini** (`gemini-1.5-flash`) | Generous **free** tier, strong reasoning for summary/compare/quiz. |
| Embeddings | **Gemini** `text-embedding-004` | Free, same SDK as the LLM — no extra heavy dependency. |
| Retrieval | **numpy** cosine similarity (in-memory) | No native build (unlike FAISS), instant for a few thousand chunks, swappable later. |
| PDF parsing | **PyMuPDF** (`fitz`) | Fast, reliable per-page text extraction. |

> **Cost note:** everything uses Gemini's free tier. The only requirement is a
> free API key from <https://aistudio.google.com/app/apikey>.

---

## 6. Architecture

```
                ┌──────────────────────── Streamlit UI (app.py) ────────────────────────┐
                │  Understand │ Chat │ Compare │ Quiz │ Study Notes │ Challenge Me        │
                └───────────────────────────────┬───────────────────────────────────────┘
                                                 │
                       ┌─────────────────────────┴──────────────────────────┐
                       │                  DocumentStore                       │
                       │  (per-doc pages/text  +  one shared VectorStore)     │
                       └───────┬───────────────────────────────────┬─────────┘
                               │                                     │
        ingest path ──────────┘                  query path ────────┘
                               │                                     │
  pdf_reader ─▶ chunker ─▶ VectorStore.add()        VectorStore.search(question, top_k)
  (per page)   (page-aware) (Gemini embed)                 │
                                                            ▼
                                          qa_engine builds a grounded prompt
                                          from retrieved chunks (+ page refs)
                                                            │
                                                            ▼
                                           config.generate()  →  Gemini  →  cited answer
```

**Two data flows:**

1. **Ingest** (on upload): `read_upload` → `chunk_pages` → `VectorStore.add`
   (embeds every chunk once, stores normalized vectors).
2. **Query** (per question): embed the question → cosine search → format top-k
   chunks (with `doc_name` + `page`) into the prompt → generate → return answer
   **plus the source list** for the UI to render citations.

---

## 7. Module Breakdown

| Module | Responsibility |
|--------|----------------|
| `app.py` | Streamlit UI: upload sidebar + 6 feature tabs; owns session state. |
| `utils/config.py` | The **only** file that touches the Gemini SDK: `generate()` (with retries) and `embed()`. API-key handling lives here. |
| `utils/pdf_reader.py` | Extract text **per page** (1-based) from PDF/TXT → `list[Page]`. Per-page is what makes citations possible. |
| `utils/chunker.py` | Split pages into overlapping word-windows, each tagged with its page number → `list[Chunk]`. |
| `utils/vector_store.py` | Gemini embeddings + numpy cosine search. `add()` / `search()`. |
| `utils/document_store.py` | Manages all uploaded `Document`s and the one shared `VectorStore`. |
| `utils/summarizer.py` | Summary, key points, key concepts, "explain a topic simply". |
| `utils/qa_engine.py` | RAG `answer_question()` (with `Source` citations), `generate_challenge_questions()`, `evaluate_answer()`. |
| `utils/comparison.py` | Build a Markdown comparison table across 2–5 documents. |
| `utils/quiz.py` | MCQs (JSON-structured) + short/viva/interview Q&A. |
| `utils/notes.py` | One-page notes, exam notes, flashcards. |

---

## 8. Key Design Decisions

1. **Single LLM gateway (`config.py`).** No other module imports the Gemini SDK.
   Swapping models, adding caching, or changing providers is a one-file change.
2. **Page numbers carried end-to-end.** `Page → Chunk → Source` keeps provenance
   so the chat tab can show `(paper.pdf, Page 5)`. This is the project's core
   trust feature.
3. **numpy over FAISS/Chroma.** For the intended corpus size, brute-force cosine
   is instant and avoids native-build pain on Windows. The `VectorStore`
   interface is small enough to swap for FAISS if the corpus ever grows.
4. **Gemini embeddings, not sentence-transformers.** Avoids pulling in `torch`
   (~GB) and keeps the whole app on one free SDK.
5. **Grounded prompting.** The QA prompt instructs the model to answer *only*
   from the supplied context and to say so when the answer isn't present —
   reducing hallucination.
6. **Structured outputs where it matters.** Quizzes/flashcards are requested as
   JSON and parsed defensively (fenced-block + regex fallback) so the UI gets
   clean data instead of free text.

---

## 9. Non-Functional Considerations

- **Reliability:** `config.generate()` retries transient failures (rate limit /
  5xx) with exponential backoff.
- **Robustness:** uploads are wrapped in try/except per file; pages with no
  extractable text are skipped with a warning.
- **Privacy:** documents are held only in Streamlit session memory; nothing is
  persisted to disk by the app. (Text is sent to the Gemini API to be processed.)
- **Limits:** whole-document tasks (summary, compare) send a capped excerpt to
  stay within model context and free-tier limits.

---

## 10. Configuration

`.env` (copy from `.env.example`):

```
GEMINI_API_KEY=your_key_here          # required, free
# GEMINI_MODEL=gemini-1.5-flash       # optional override
# GEMINI_EMBED_MODEL=models/text-embedding-004
```

---

## 11. Roadmap (next)

1. **Knowledge graph** — extract concepts/authors/technologies and render
   relationships (e.g. pyvis / networkx).
2. **Voice mode** — speech-to-text questions and spoken answers.
3. **Persistent index** — swap the numpy store for FAISS/Chroma and cache the
   embeddings so re-uploading isn't required each session.
4. **Export** — download summaries, notes, and quizzes as PDF/Markdown.

---

## 12. Risks & Mitigations

| Risk | Mitigation |
|------|------------|
| Free-tier rate limits | Backoff/retry; capped excerpts; embeddings batched. |
| Scanned PDFs (no text layer) | Detected as "no extractable text"; OCR is a future add-on. |
| Model returns malformed JSON | Defensive parsing with regex fallback; UI shows a retry message. |
| Large corpora slow numpy search | Documented limit; FAISS swap path kept open. |
