import { useState } from 'react'
import { api } from '../api'
import { notesToPdf, flashcardsToPdf } from '../pdf'
import DocPicker from './DocPicker'
import Markdown from './Markdown'
import { Loading } from './Spinner'
import Icon from './Icons'

const KINDS = [
  { id: 'one-page', label: 'One-page notes' },
  { id: 'exam', label: 'Exam notes' },
  { id: 'flashcards', label: 'Flashcards' },
]

const KIND_TITLE = {
  'one-page': 'One-Page Notes',
  exam: 'Exam Notes',
  flashcards: 'Flashcards',
}

// Strip the file extension so PDFs get a clean base name.
function baseName(doc) {
  return (doc || 'document').replace(/\.[^.]+$/, '')
}

export default function Notes({ documents, activeDoc, setActiveDoc }) {
  const [kind, setKind] = useState('one-page')
  const [result, setResult] = useState(null)
  const [resultKind, setResultKind] = useState('one-page') // the kind that produced `result`
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  async function generate() {
    setLoading(true)
    setError(null)
    setResult(null)
    try {
      const res = await api.notes(activeDoc, kind)
      setResult(res)
      setResultKind(kind)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  function downloadPdf() {
    const base = baseName(activeDoc)
    const title = `${KIND_TITLE[resultKind]} — ${base}`
    if (result.kind === 'cards') {
      flashcardsToPdf(title, result.content, `${base}-flashcards.pdf`)
    } else {
      notesToPdf(title, result.content, `${base}-${resultKind}.pdf`)
    }
  }

  const hasContent =
    result && (result.kind === 'md' ? !!result.content : result.content?.length > 0)

  return (
    <div className="content-inner">
      <div className="page-head">
        <h1 className="page-title">Study Notes Generator</h1>
        <p className="page-desc">
          Condense a long document into one-page notes, exam notes, or
          flashcards — then download them as PDF.
        </p>
      </div>

      <div className="card">
        <div className="row" style={{ alignItems: 'flex-end', marginBottom: 14 }}>
          <DocPicker documents={documents} value={activeDoc} onChange={setActiveDoc} />
        </div>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div className="seg">
            {KINDS.map((k) => (
              <button
                key={k.id}
                className={kind === k.id ? 'active' : ''}
                onClick={() => setKind(k.id)}
              >
                {k.label}
              </button>
            ))}
          </div>
          <button className="btn" onClick={generate} disabled={loading}>
            {loading && <span className="spinner" />}
            Generate notes
          </button>
        </div>
      </div>

      {loading && (
        <div className="card">
          <Loading label="Writing notes..." />
        </div>
      )}
      {error && <div className="notice error"><Icon name="alert" size={17} /> {error}</div>}

      {/* Markdown notes (one-page / exam) */}
      {result?.kind === 'md' && (
        <div className="card">
          <div className="row spread" style={{ marginBottom: 8 }}>
            <h3 className="card-title" style={{ margin: 0 }}>
              <Icon name="notes" size={15} /> {KIND_TITLE[resultKind]}
            </h3>
            <button className="btn sm" onClick={downloadPdf}>
              <Icon name="download" size={14} /> Download PDF
            </button>
          </div>
          <Markdown>{result.content}</Markdown>
        </div>
      )}

      {/* Flashcards */}
      {result?.kind === 'cards' &&
        (result.content.length === 0 ? (
          <div className="notice warn">Could not generate flashcards. Try again.</div>
        ) : (
          <>
            <div className="card">
              <div className="row spread">
                <h3 className="card-title" style={{ margin: 0 }}>
                  <Icon name="notes" size={15} /> {result.content.length} flashcards
                </h3>
                <button className="btn sm" onClick={downloadPdf}>
                  <Icon name="download" size={14} /> Download PDF
                </button>
              </div>
            </div>
            <div className="cards-grid">
              {result.content.map((c, i) => (
                <Flashcard key={i} card={c} />
              ))}
            </div>
          </>
        ))}
    </div>
  )
}

function Flashcard({ card }) {
  const [flipped, setFlipped] = useState(false)
  return (
    <div className={`flashcard${flipped ? ' flipped' : ''}`} onClick={() => setFlipped((f) => !f)}>
      <div className="flashcard-inner">
        <div className="flashcard-face front">
          {card.front}
          <span className="flashcard-hint">click to flip</span>
        </div>
        <div className="flashcard-face back">{card.back}</div>
      </div>
    </div>
  )
}
