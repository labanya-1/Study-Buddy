"""Smart Assistant for Research Summarization — Streamlit app.

Upload one or more PDFs/TXTs and: read grounded summaries, chat with citations,
compare papers, generate quizzes, build study notes, and test yourself.
"""

import streamlit as st

from utils import config
from utils.pdf_reader import read_upload
from utils.document_store import DocumentStore
from utils import summarizer, qa_engine, comparison, quiz, notes

st.set_page_config(page_title="📚 Smart Research Assistant", layout="wide")
st.title("📚 Smart Assistant for Research Summarization")

# --- Session state -----------------------------------------------------------
if "store" not in st.session_state:
    st.session_state.store = DocumentStore()
if "chat" not in st.session_state:
    st.session_state.chat = []  # list of (role, text, sources)
if "summaries" not in st.session_state:
    st.session_state.summaries = {}  # doc_name -> summary text

store: DocumentStore = st.session_state.store


# --- API key guard -----------------------------------------------------------
if not config.has_api_key():
    st.error(
        "No **GEMINI_API_KEY** found. Create a `.env` file in the project root "
        "with `GEMINI_API_KEY=your_key_here` (see `.env.example`), then restart."
    )
    st.stop()


# --- Sidebar: upload & document management -----------------------------------
with st.sidebar:
    st.header("📂 Documents")
    uploaded = st.file_uploader(
        "Upload PDFs or TXT files",
        type=["pdf", "txt"],
        accept_multiple_files=True,
    )

    if uploaded:
        for f in uploaded:
            if store.has(f.name):
                continue
            with st.spinner(f"Indexing {f.name}…"):
                try:
                    pages = read_upload(f)
                    if not pages:
                        st.warning(f"No extractable text in {f.name}.")
                        continue
                    store.add_document(f.name, pages)
                except Exception as err:  # noqa: BLE001
                    st.error(f"Failed to process {f.name}: {err}")

    if store.is_empty:
        st.info("Upload at least one document to begin.")
    else:
        st.success(f"{len(store.names)} document(s) indexed:")
        for name in store.names:
            doc = store.get(name)
            st.caption(f"• {name} — {doc.page_count} page(s), {len(doc.chunks)} chunks")

if store.is_empty:
    st.stop()


# --- Helper: document picker -------------------------------------------------
def pick_document(label: str, key: str) -> str:
    return st.selectbox(label, store.names, key=key)


# --- Tabs --------------------------------------------------------------------
tab_summary, tab_chat, tab_compare, tab_quiz, tab_notes, tab_challenge = st.tabs([
    "📄 Understand",
    "💬 Chat",
    "⚖️ Compare",
    "📝 Quiz",
    "📚 Study Notes",
    "🧠 Challenge Me",
])


# 1) Document understanding ---------------------------------------------------
with tab_summary:
    st.subheader("Smart Document Understanding")
    doc_name = pick_document("Choose a document", "summary_doc")
    doc = store.get(doc_name)

    if st.button("Generate summary & insights", key="btn_summary"):
        with st.spinner("Reading the document…"):
            st.session_state.summaries[doc_name] = {
                "summary": summarizer.generate_summary(doc.text),
                "points": summarizer.extract_key_points(doc.text),
                "concepts": summarizer.extract_concepts(doc.text),
            }

    if doc_name in st.session_state.summaries:
        data = st.session_state.summaries[doc_name]
        st.markdown("#### 📝 Summary")
        st.write(data["summary"])
        col1, col2 = st.columns(2)
        with col1:
            st.markdown("#### 🔑 Key Points")
            for p in data["points"]:
                st.markdown(f"- {p}")
        with col2:
            st.markdown("#### 💡 Key Concepts")
            for c in data["concepts"]:
                st.markdown(f"- {c}")

    st.divider()
    topic = st.text_input("Explain a difficult topic from this document in simple terms:",
                          key="explain_topic")
    if topic:
        with st.spinner("Explaining…"):
            st.write(summarizer.explain_simply(doc.text, topic))


# 2) Chat with documents ------------------------------------------------------
with tab_chat:
    st.subheader("Chat with your documents")
    scope = st.multiselect(
        "Limit answers to these documents (leave empty to search all):",
        store.names, key="chat_scope",
    )

    for role, text, sources in st.session_state.chat:
        with st.chat_message(role):
            st.markdown(text)
            if sources:
                with st.expander("📎 Sources"):
                    for s in sources:
                        st.markdown(f"**{s.label}** — _{s.snippet}_")

    question = st.chat_input("Ask a question about your documents…")
    if question:
        st.session_state.chat.append(("user", question, []))
        with st.chat_message("user"):
            st.markdown(question)
        with st.chat_message("assistant"):
            with st.spinner("Thinking…"):
                ans = qa_engine.answer_question(
                    store, question, doc_names=scope or None)
            st.markdown(ans.text)
            if ans.sources:
                with st.expander("📎 Sources"):
                    for s in ans.sources:
                        st.markdown(f"**{s.label}** — _{s.snippet}_")
        st.session_state.chat.append(("assistant", ans.text, ans.sources))


# 3) Compare papers -----------------------------------------------------------
with tab_compare:
    st.subheader("Compare multiple papers")
    if len(store.names) < 2:
        st.info("Upload at least two documents to use comparison.")
    else:
        chosen = st.multiselect("Select 2–5 documents to compare",
                                store.names, default=store.names[:min(3, len(store.names))],
                                key="compare_docs")
        aspect = st.text_input("Optional focus (e.g. 'datasets', 'accuracy', "
                               "'methodology') — leave blank for an overall comparison:",
                               key="compare_aspect")
        if st.button("Compare", key="btn_compare") and len(chosen) >= 2:
            with st.spinner("Comparing…"):
                docs = {n: store.get(n).text for n in chosen}
                st.markdown(comparison.compare_documents(docs, aspect=aspect or None))


# 4) Quiz & interview ---------------------------------------------------------
with tab_quiz:
    st.subheader("Quiz & Interview Generator")
    doc_name = pick_document("Choose a document", "quiz_doc")
    doc = store.get(doc_name)
    qtype = st.radio("Question type", ["MCQs", "Short", "Viva", "Interview"],
                     horizontal=True, key="quiz_type")
    n = st.slider("How many questions?", 3, 10, 5, key="quiz_count")

    if st.button("Generate", key="btn_quiz"):
        with st.spinner("Generating questions…"):
            if qtype == "MCQs":
                st.session_state.quiz_result = ("mcq", quiz.generate_mcqs(doc.text, count=n))
            else:
                kind = qtype.lower()
                st.session_state.quiz_result = (
                    "qa", quiz.generate_questions(doc.text, kind=kind, count=n))

    result = st.session_state.get("quiz_result")
    if result:
        kind, items = result
        if not items:
            st.warning("Couldn't generate questions — try again.")
        elif kind == "mcq":
            for i, q in enumerate(items, 1):
                st.markdown(f"**Q{i}. {q['question']}**")
                for opt in q["options"]:
                    st.markdown(f"- {opt}")
                with st.expander("Show answer"):
                    st.markdown(f"✅ **{q['answer']}**")
                    if q.get("explanation"):
                        st.caption(q["explanation"])
        else:
            for i, q in enumerate(items, 1):
                st.markdown(f"**Q{i}. {q['question']}**")
                with st.expander("Show model answer"):
                    st.markdown(q["answer"])


# 5) Study notes --------------------------------------------------------------
with tab_notes:
    st.subheader("Study Notes Generator")
    doc_name = pick_document("Choose a document", "notes_doc")
    doc = store.get(doc_name)
    note_type = st.radio("Format", ["One-page notes", "Exam notes", "Flashcards"],
                         horizontal=True, key="notes_type")

    if st.button("Generate notes", key="btn_notes"):
        with st.spinner("Writing notes…"):
            if note_type == "One-page notes":
                st.session_state.notes_result = ("md", notes.one_page_notes(doc.text))
            elif note_type == "Exam notes":
                st.session_state.notes_result = ("md", notes.exam_notes(doc.text))
            else:
                st.session_state.notes_result = ("cards", notes.flashcards(doc.text))

    nresult = st.session_state.get("notes_result")
    if nresult:
        ntype, content = nresult
        if ntype == "md":
            st.markdown(content)
        else:
            if not content:
                st.warning("Couldn't generate flashcards — try again.")
            for i, card in enumerate(content, 1):
                with st.expander(f"Card {i}: {card['front']}"):
                    st.markdown(card["back"])


# 6) Challenge Me -------------------------------------------------------------
with tab_challenge:
    st.subheader("Challenge Me")
    doc_name = pick_document("Choose a document", "challenge_doc")
    doc = store.get(doc_name)

    if st.button("Ask me questions", key="btn_challenge"):
        with st.spinner("Preparing questions…"):
            st.session_state.challenge_qs = qa_engine.generate_challenge_questions(doc.text)
            st.session_state.challenge_doc = doc_name

    questions = st.session_state.get("challenge_qs", [])
    if questions and st.session_state.get("challenge_doc") == doc_name:
        for idx, q in enumerate(questions):
            st.markdown(f"**Q{idx + 1}: {q}**")
            user_ans = st.text_area("Your answer", key=f"challenge_ans_{idx}", height=80)
            if user_ans:
                with st.spinner("Evaluating…"):
                    fb = qa_engine.evaluate_answer(doc.text, q, user_ans)
                st.markdown(f"_Feedback:_ {fb}")
            st.divider()
