import { useState } from 'react'
import { api } from '../api'
import DocPicker from './DocPicker'
import Markdown from './Markdown'
import Icon from './Icons'

export default function Challenge({ documents, activeDoc, setActiveDoc }) {
  const [questions, setQuestions] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  async function start() {
    setLoading(true)
    setError(null)
    setQuestions([])
    try {
      const res = await api.challenge(activeDoc)
      setQuestions(
        res.questions.map((q) => ({ text: q, answer: '', feedback: null, busy: false }))
      )
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  function update(i, patch) {
    setQuestions((qs) => qs.map((q, j) => (j === i ? { ...q, ...patch } : q)))
  }

  async function evaluate(i) {
    const q = questions[i]
    if (!q.answer.trim()) return
    update(i, { busy: true })
    try {
      const res = await api.evaluate(activeDoc, q.text, q.answer)
      update(i, { feedback: res.feedback, busy: false })
    } catch (err) {
      update(i, { feedback: `Warning: ${err.message}`, busy: false })
    }
  }

  return (
    <div className="content-inner">
      <div className="page-head">
        <h1 className="page-title">Challenge Me</h1>
        <p className="page-desc">
          The assistant asks comprehension questions and grades your answers
          against the document.
        </p>
      </div>

      <div className="card">
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <DocPicker documents={documents} value={activeDoc} onChange={setActiveDoc} />
          <button className="btn" onClick={start} disabled={loading}>
            {loading && <span className="spinner" />}
            {questions.length ? 'New questions' : 'Ask me questions'}
          </button>
        </div>
      </div>

      {error && <div className="notice error"><Icon name="alert" size={17} /> {error}</div>}

      {questions.map((q, i) => (
        <div className="q-item" key={i}>
          <div className="q-text">
            <span className="q-num">{i + 1}</span> {q.text}
          </div>
          <textarea
            placeholder="Type your answer..."
            value={q.answer}
            onChange={(e) => update(i, { answer: e.target.value })}
          />
          <div style={{ marginTop: 10 }}>
            <button
              className="btn ghost"
              onClick={() => evaluate(i)}
              disabled={q.busy || !q.answer.trim()}
            >
              {q.busy && <span className="spinner dark" />}
              Check my answer
            </button>
          </div>
          {q.feedback && (
            <div className="feedback-box">
              <Markdown>{q.feedback}</Markdown>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
