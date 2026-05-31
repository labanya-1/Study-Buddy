import { useState } from 'react'
import { api } from '../api'
import DocPicker from './DocPicker'
import { Loading } from './Spinner'
import Icon from './Icons'

const KINDS = ['MCQs', 'Short', 'Viva', 'Interview']

export default function Quiz({ documents, activeDoc, setActiveDoc }) {
  const [kind, setKind] = useState('MCQs')
  const [count, setCount] = useState(5)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  async function generate() {
    setLoading(true)
    setError(null)
    setResult(null)
    try {
      const res = await api.quiz(activeDoc, kind, count)
      setResult(res)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="content-inner">
      <div className="page-head">
        <h1 className="page-title">Quiz &amp; Interview Generator</h1>
        <p className="page-desc">
          Generate MCQs, short-answer, viva, or interview questions with model
          answers.
        </p>
      </div>

      <div className="card">
        <div className="row" style={{ alignItems: 'flex-end', marginBottom: 14 }}>
          <DocPicker documents={documents} value={activeDoc} onChange={setActiveDoc} />
        </div>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div className="seg">
            {KINDS.map((k) => (
              <button key={k} className={kind === k ? 'active' : ''} onClick={() => setKind(k)}>
                {k}
              </button>
            ))}
          </div>
          <div className="row">
            <div className="field" style={{ width: 130 }}>
              <label>Questions: {count}</label>
              <input
                type="range"
                min="3"
                max="10"
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
              />
            </div>
            <button className="btn" onClick={generate} disabled={loading}>
              {loading && <span className="spinner" />}
              Generate
            </button>
          </div>
        </div>
      </div>

      {loading && (
        <div className="card">
          <Loading label="Generating questions..." />
        </div>
      )}
      {error && <div className="notice error"><Icon name="alert" size={17} /> {error}</div>}

      {result && result.items.length === 0 && (
        <div className="notice warn">Could not generate questions. Please try again.</div>
      )}

      {result?.kind === 'mcq' && result.items.map((q, i) => <MCQ key={i} q={q} index={i} />)}
      {result?.kind === 'qa' && result.items.map((q, i) => <QA key={i} q={q} index={i} />)}
    </div>
  )
}

function MCQ({ q, index }) {
  const [picked, setPicked] = useState(null)
  const locked = picked !== null
  const letters = ['A', 'B', 'C', 'D', 'E', 'F']
  return (
    <div className="q-item">
      <div className="q-text">
        <span className="q-num">{index + 1}</span> {q.question}
      </div>
      {q.options.map((opt, i) => {
        let cls = 'opt'
        if (locked) {
          cls += ' locked'
          if (opt === q.answer) cls += ' correct'
          else if (opt === picked) cls += ' wrong'
        }
        const marker = locked
          ? (opt === q.answer ? <Icon name="check" size={13} /> : opt === picked ? <Icon name="x" size={13} /> : letters[i])
          : letters[i]
        return (
          <div key={i} className={cls} onClick={() => !locked && setPicked(opt)}>
            <span className="opt-marker">{marker}</span>
            {opt}
          </div>
        )
      })}
      {locked && q.explanation && (
        <div className="reveal">
          <span className="tag">Answer</span>
          {q.explanation}
        </div>
      )}
    </div>
  )
}

function QA({ q, index }) {
  const [show, setShow] = useState(false)
  return (
    <div className="q-item">
      <div className="q-text">
        <span className="q-num">{index + 1}</span> {q.question}
      </div>
      <button className="btn ghost sm" onClick={() => setShow((s) => !s)}>
        {show ? 'Hide answer' : 'Show model answer'}
      </button>
      {show && <div className="reveal">{q.answer}</div>}
    </div>
  )
}
