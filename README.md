# 📚 Smart Assistant for Research Summarization

An AI assistant that reads your research papers, notes, and reports and lets you
**understand, question, compare, and study** them — with every chat answer
grounded in the source text and **cited by page**.

Built as a modern **React + FastAPI** app over a Gemini-powered RAG pipeline.

---

## 🚀 Features

- 📂 **Multi-document upload** — drag & drop one or more PDFs / TXT files
- 📄 **Smart understanding** — summary, key points, key concepts, "explain simply"
- 💬 **Chat with citations** — answers use **only** your documents and cite the
  source as `(paper.pdf, Page 5)`
- ⚖️ **Compare papers** — auto-generated comparison tables across 2–5 papers
- 📝 **Quiz & interview generator** — MCQs (interactive), short, viva, interview
- 📚 **Study notes** — one-page notes, exam notes, and flip-able flashcards
- 🧠 **Challenge Me** — the assistant quizzes you and grades your answers

---

## 🏗️ Architecture

```
React (Vite, :5173)  ──/api proxy──►  FastAPI (:5055)  ──►  utils/ RAG pipeline  ──►  Gemini
   professional UI                      thin API layer        (shared logic)           (free tier)
```

- **Frontend** ([frontend/](frontend/)) — React 18 + Vite. Document sidebar,
  tabbed workspace, citation cards, interactive MCQs, flashcards. Calls the
  backend via `/api/*` (proxied in dev).
- **Backend** ([backend/main.py](backend/main.py)) — FastAPI endpoints wrapping
  the RAG pipeline. Documents + vector index live in memory.
- **Pipeline** ([utils/](utils/)) — per-page PDF extraction → page-aware chunking
  → Gemini embeddings → numpy cosine retrieval → grounded, cited generation.
  See [DESIGN.md](DESIGN.md) for the full technical design.

---

## ⚙️ Setup

### 1. Backend (Python)

```powershell
# from the project root
pip install -r requirements.txt

# add your free Gemini key: copy .env.example to .env and edit it
#   GEMINI_API_KEY=your_key_here   (free: https://aistudio.google.com/app/apikey)
```

> **Windows note:** write `.env` as plain UTF-8 **without a BOM**. Prefer editing
> it in your IDE rather than `Set-Content -Encoding utf8` (that adds a BOM which
> breaks key parsing).

### 2. Frontend (Node)

```powershell
cd frontend
npm install
cd ..
```

---

## ▶️ Run (two terminals)

**Terminal 1 — backend:**
```powershell
.\start-backend.ps1
# or: python -m uvicorn backend.main:app --reload --port 5055
```

**Terminal 2 — frontend:**
```powershell
.\start-frontend.ps1
# or: cd frontend ; npm run dev
```

Then open **http://localhost:5173**.

> **Port note:** the backend runs on **5055**. Some Windows machines reserve
> port 8000 (Hyper-V / WSL), which causes `WinError 10013` on bind — 5055 avoids
> that. If 5055 is ever taken, change it in `start-backend.ps1` **and** the proxy
> target in `frontend/vite.config.js` to keep them in sync.

---

## 🧱 Tech Stack

| Layer | Tool |
|-------|------|
| Frontend | React 18 + Vite, react-markdown |
| Backend | FastAPI + Uvicorn |
| LLM | Google Gemini (`gemini-2.5-flash`) |
| Embeddings | Gemini `gemini-embedding-001` |
| Retrieval | numpy cosine similarity (in-memory) |
| PDF parsing | PyMuPDF |

---

## 📁 Structure

```
backend/main.py          # FastAPI API over the RAG pipeline
frontend/                # React + Vite app
  src/App.jsx            # layout, tabs, state
  src/api.js             # API client
  src/components/        # Sidebar + one panel per feature
utils/                   # RAG pipeline (config, pdf_reader, chunker,
                         #   vector_store, document_store, summarizer,
                         #   qa_engine, comparison, quiz, notes)
app.py                   # legacy Streamlit UI (optional)
DESIGN.md                # technical design document
```

> The original Streamlit UI ([app.py](app.py)) still works
> (`streamlit run app.py`) if you want a single-process option, but the
> React + FastAPI stack is the primary, professional UI.

---

## 🗺️ Roadmap

- 🧠 Knowledge graph (concepts / authors / technologies)
- 🎤 Voice mode (speech-to-text questions, spoken answers)
- 💾 Persistent index (swap numpy for FAISS/Chroma for large corpora)
- ⬇️ Export summaries / notes / quizzes to PDF or Markdown
