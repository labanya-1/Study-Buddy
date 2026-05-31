import { useState } from 'react'
import { api } from '../api'
import Markdown from './Markdown'
import { Loading } from './Spinner'
import Icon from './Icons'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export default function Compare({ documents }) {
  const [selected, setSelected] = useState(documents.slice(0, 3).map((d) => d.name))
  const [aspect, setAspect] = useState('')
  const [table, setTable] = useState('')
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState(null)

  function toggle(name) {
    setSelected((s) =>
      s.includes(name) ? s.filter((n) => n !== name) : [...s, name]
    )
  }

  // On a rate-limit, wait out the suggested delay (with a countdown) and retry,
  // so the user sees progress instead of a dead button.
  async function fetchCompare(names, asp, attempt = 0) {
    try {
      return await api.compare(names, asp)
    } catch (err) {
      if (err.isRateLimit && attempt < 3) {
        let left = err.retryAfter || 20
        while (left > 0) {
          setStatus(`Free-tier limit reached — auto-retrying in ${left}s…`)
          await sleep(1000)
          left -= 1
        }
        setStatus('Retrying…')
        return fetchCompare(names, asp, attempt + 1)
      }
      throw err
    }
  }

  async function run() {
    if (selected.length < 2) return
    setLoading(true)
    setError(null)
    setTable('')
    setStatus('Comparing documents…')
    try {
      const res = await fetchCompare(selected, aspect)
      setTable(res.table)
    } catch (err) {
      setError(
        err.isRateLimit
          ? "You've hit the free-tier limit. Please wait a minute and try again."
          : err.message
      )
    } finally {
      setStatus('')
      setLoading(false)
    }
  }

  if (documents.length < 2) {
    return (
      <div className="content-inner">
        <div className="empty-state">
          <div className="ico"><Icon name="compare" size={30} /></div>
          <h3>Compare needs at least two documents</h3>
          <p>Upload another paper to unlock side-by-side comparison.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="content-inner">
      <div className="page-head">
        <h1 className="page-title">Compare Papers</h1>
        <p className="page-desc">
          Select 2-5 documents and get an automatic comparison table.
        </p>
      </div>

      <div className="card">
        <h3 className="card-title">Select documents</h3>
        <div className="chips" style={{ marginBottom: 16 }}>
          {documents.map((d) => (
            <button
              key={d.name}
              className={`chip${selected.includes(d.name) ? ' active' : ''}`}
              onClick={() => toggle(d.name)}
            >
              {selected.includes(d.name) && <Icon name="check" size={13} />}
              {d.name}
            </button>
          ))}
        </div>
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <div className="field" style={{ flex: 1, minWidth: 260 }}>
            <label>Focus (optional)</label>
            <input
              type="text"
              placeholder="e.g. datasets, accuracy, methodology - blank for overall"
              value={aspect}
              onChange={(e) => setAspect(e.target.value)}
            />
          </div>
          <button className="btn" onClick={run} disabled={loading || selected.length < 2}>
            {loading && <span className="spinner" />}
            Compare {selected.length > 0 && `(${selected.length})`}
          </button>
        </div>
        {selected.length < 2 && (
          <div style={{ marginTop: 10, fontSize: 12.5, color: 'var(--text-muted)' }}>
            Select at least 2 documents to compare.
          </div>
        )}
      </div>

      {loading && (
        <div className="card">
          <Loading label={status || 'Comparing documents…'} />
        </div>
      )}
      {error && <div className="notice error"><Icon name="alert" size={17} /> {error}</div>}
      {table && !loading && (
        <div className="card">
          <Markdown>{table}</Markdown>
        </div>
      )}
    </div>
  )
}
