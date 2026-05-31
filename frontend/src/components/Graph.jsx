import { useState } from 'react'
import { api } from '../api'
import DocPicker from './DocPicker'
import ForceGraph from './ForceGraph'
import { Loading } from './Spinner'
import Icon from './Icons'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export default function Graph({ documents, activeDoc, setActiveDoc }) {
  const [data, setData] = useState({}) // keyed by doc name
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState('') // live status / countdown text
  const [error, setError] = useState(null)

  const result = data[activeDoc]

  // On a rate-limit, wait out the suggested delay (with a visible countdown)
  // and retry automatically, so the user never sees a frozen spinner.
  async function fetchGraph(name, attempt = 0) {
    try {
      return await api.graph(name)
    } catch (err) {
      if (err.isRateLimit && attempt < 3) {
        let left = err.retryAfter || 20
        while (left > 0) {
          setStatus(`Free-tier limit reached — auto-retrying in ${left}s…`)
          await sleep(1000)
          left -= 1
        }
        setStatus('Retrying…')
        return fetchGraph(name, attempt + 1)
      }
      throw err
    }
  }

  async function build() {
    const name = activeDoc
    setLoading(true)
    setError(null)
    setStatus('Mapping concepts and relationships…')
    try {
      const res = await fetchGraph(name)
      setData((d) => ({ ...d, [name]: res }))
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

  return (
    <div className="content-inner">
      <div className="page-head">
        <h1 className="page-title">Knowledge Graph</h1>
        <p className="page-desc">
          A visual map of the key concepts, methods, and topics in your document
          and how they connect. Drag nodes to rearrange; hover to focus a cluster.
        </p>
      </div>

      <div className="card">
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <DocPicker documents={documents} value={activeDoc} onChange={setActiveDoc} />
          <button className="btn" onClick={build} disabled={loading}>
            {loading && <span className="spinner" />}
            <Icon name="graph" size={16} />
            {result ? 'Rebuild graph' : 'Generate graph'}
          </button>
        </div>
      </div>

      {loading && (
        <div className="card"><Loading label={status || 'Mapping concepts and relationships…'} /></div>
      )}
      {error && <div className="notice error"><Icon name="alert" size={17} /> {error}</div>}

      {result && !loading && (
        result.nodes.length === 0 ? (
          <div className="notice warn">Couldn't extract a graph from this document — try rebuilding.</div>
        ) : (
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <ForceGraph nodes={result.nodes} edges={result.edges} height={640} />
            <div className="graph-foot">
              {result.nodes.length} concepts · {result.edges.length} relationships
            </div>
          </div>
        )
      )}

      {!result && !loading && !error && (
        <div className="empty-state">
          <div className="ico"><Icon name="graph" size={30} /></div>
          <h3>Visualize the structure of your document</h3>
          <p>Pick a document and generate an interactive concept map.</p>
        </div>
      )}
    </div>
  )
}
