import { useState } from 'react'
import { api } from '../api'
import DocPicker from './DocPicker'
import Markdown from './Markdown'
import { Loading } from './Spinner'
import Icon from './Icons'

export default function Understand({ documents, activeDoc, setActiveDoc }) {
  const [data, setData] = useState({})
  const [loading, setLoading] = useState(false)
  const [topic, setTopic] = useState('')
  const [explanation, setExplanation] = useState('')
  const [explaining, setExplaining] = useState(false)
  const [error, setError] = useState(null)

  const result = data[activeDoc]

  async function generate() {
    setLoading(true)
    setError(null)
    try {
      const res = await api.summary(activeDoc)
      setData((d) => ({ ...d, [activeDoc]: res }))
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function explain() {
    if (!topic.trim()) return
    setExplaining(true)
    setError(null)
    try {
      const res = await api.explain(activeDoc, topic)
      setExplanation(res.explanation)
    } catch (err) {
      setError(err.message)
    } finally {
      setExplaining(false)
    }
  }

  return (
    <div className="content-inner">
      <div className="page-head">
        <h1 className="page-title">Smart Document Understanding</h1>
        <p className="page-desc">
          Generate a concise summary, the key points, and the core concepts
          grounded in the document.
        </p>
      </div>

      <div className="card">
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <DocPicker documents={documents} value={activeDoc} onChange={setActiveDoc} />
          <button className="btn" onClick={generate} disabled={loading}>
            {loading && <span className="spinner" />}
            {result ? 'Regenerate' : 'Generate summary and insights'}
          </button>
        </div>
      </div>

      {loading && (
        <div className="card">
          <Loading label="Reading the document..." />
        </div>
      )}

      {error && <div className="notice error"><Icon name="alert" size={17} /> {error}</div>}

      {result && (
        <>
          <div className="card">
            <h3 className="card-title"><Icon name="document" size={15} /> Summary</h3>
            <Markdown>{result.summary}</Markdown>
          </div>
          <div className="grid-2">
            <div className="card">
              <h3 className="card-title"><Icon name="check" size={15} /> Key Points</h3>
              <ul className="md">
                {result.points.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            </div>
            <div className="card">
              <h3 className="card-title"><Icon name="spark" size={15} /> Key Concepts</h3>
              <ul className="md">
                {result.concepts.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          </div>
        </>
      )}

      <div className="card">
        <h3 className="card-title"><Icon name="quiz" size={15} /> Explain a topic simply</h3>
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <div className="field" style={{ flex: 1, minWidth: 260 }}>
            <input
              type="text"
              placeholder="e.g. transformer architecture, gradient descent..."
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && explain()}
            />
          </div>
          <button className="btn ghost" onClick={explain} disabled={explaining}>
            {explaining && <span className="spinner dark" />}
            Explain
          </button>
        </div>
        {explanation && (
          <div style={{ marginTop: 14 }}>
            <Markdown>{explanation}</Markdown>
          </div>
        )}
      </div>
    </div>
  )
}
