import { useRef, useState } from 'react'
import { api } from '../api'
import Icon from './Icons'

export default function Library({ documents, setDocuments, busy, setBusy, error, setError, goAnalyze }) {
  const inputRef = useRef(null)
  const [drag, setDrag] = useState(false)

  async function handleFiles(fileList) {
    const files = Array.from(fileList).filter((f) => /\.(pdf|txt)$/i.test(f.name))
    if (!files.length) return
    setBusy(true)
    setError(null)
    try {
      const res = await api.upload(files)
      setDocuments(res.documents)
      if (res.errors?.length) {
        setError(res.errors.map((e) => `${e.name}: ${e.error}`).join(' | '))
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function remove(name) {
    setBusy(true)
    try {
      const res = await api.deleteDocument(name)
      setDocuments(res.documents)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="page-head">
        <h1 className="page-title">Library</h1>
        <p className="page-desc">
          Upload your research papers, notes, or reports. Everything else in the
          app works on the documents you add here.
        </p>
      </div>

      {error && <div className="notice error"><Icon name="alert" size={17} /> {error}</div>}

      <div className="card card-pad-lg">
        <div
          className={`dropzone${drag ? ' drag' : ''}`}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); handleFiles(e.dataTransfer.files) }}
        >
          <div className="dropzone-icon">
            {busy ? <span className="spinner dark" /> : <Icon name="upload" size={31} />}
          </div>
          <div className="dropzone-text">
            {busy ? 'Processing...' : <><strong>Click to upload</strong> or drag and drop</>}
          </div>
          <div className="dropzone-sub">PDF or TXT | multiple files supported</div>
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,.txt"
            multiple
            hidden
            onChange={(e) => handleFiles(e.target.files)}
          />
        </div>
      </div>

      <div className="card">
        <h3 className="card-title">
          <Icon name="notes" size={15} /> Your documents {documents.length > 0 && <span style={{ color: 'var(--text-faint)' }}>({documents.length})</span>}
        </h3>
        {documents.length === 0 ? (
          <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '24px 0', fontSize: 13.5 }}>
            Nothing uploaded yet.
          </div>
        ) : (
          <>
            <div className="doc-list">
              {documents.map((d) => (
                <div className="doc-card" key={d.name}>
                  <div className="doc-ico"><Icon name="document" size={18} /></div>
                  <div className="doc-meta">
                    <div className="doc-name" title={d.name}>{d.name}</div>
                    <div className="doc-stats">{d.pages} pages | {d.chunks} chunks indexed</div>
                  </div>
                  <button className="doc-del" title="Remove" onClick={() => remove(d.name)} disabled={busy}>
                    <Icon name="trash" size={16} />
                  </button>
                </div>
              ))}
            </div>
            <div style={{ marginTop: 18 }}>
              <button className="btn" onClick={goAnalyze}>Start analyzing</button>
            </div>
          </>
        )}
      </div>
    </>
  )
}
