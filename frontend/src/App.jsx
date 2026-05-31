import { useState, useEffect } from 'react'
import { api } from './api'
import { useTheme } from './useTheme'
import Sidebar from './components/Sidebar'
import Library from './components/Library'
import Understand from './components/Understand'
import Chat from './components/Chat'
import Quiz from './components/Quiz'
import Notes from './components/Notes'
import Challenge from './components/Challenge'
import Graph from './components/Graph'
import Icon from './components/Icons'

export const TABS = [
  { id: 'library', label: 'Library', icon: 'library', group: 'Workspace' },
  { id: 'understand', label: 'Understand', icon: 'document', group: 'Analyze', needsDoc: true },
  { id: 'chat', label: 'Chat', icon: 'chat', group: 'Analyze', needsDoc: true },
  { id: 'graph', label: 'Knowledge Graph', icon: 'graph', group: 'Analyze', needsDoc: true },
  { id: 'quiz', label: 'Quiz', icon: 'quiz', group: 'Study', needsDoc: true },
  { id: 'notes', label: 'Study Notes', icon: 'notes', group: 'Study', needsDoc: true },
  { id: 'challenge', label: 'Challenge Me', icon: 'challenge', group: 'Study', needsDoc: true },
]

export default function App() {
  const [documents, setDocuments] = useState([])
  const [health, setHealth] = useState(null)
  const [tab, setTab] = useState('library')
  const [activeDoc, setActiveDoc] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const { theme, toggle } = useTheme()

  useEffect(() => {
    api.health().then(setHealth).catch(() => setHealth({ has_api_key: false }))
    api.listDocuments().then((r) => setDocuments(r.documents)).catch(() => {})
  }, [])

  useEffect(() => {
    if (documents.length === 0) setActiveDoc(null)
    else if (!documents.find((d) => d.name === activeDoc)) setActiveDoc(documents[0].name)
  }, [documents, activeDoc])

  const hasDocs = documents.length > 0
  const current = TABS.find((t) => t.id === tab)
  const shared = { documents, activeDoc, setActiveDoc }
  const showLockedNotice = current?.needsDoc && !hasDocs

  function host(id, node, { full = false } = {}) {
    const active = tab === id
    return (
      <div className={`panel-host${active ? ' active' : ''}`} key={id}>
        {full ? node : <div className="content"><div className="content-inner fade-in">{node}</div></div>}
      </div>
    )
  }

  return (
    <div className="app">
      <Sidebar
        tab={tab}
        setTab={setTab}
        documents={documents}
        health={health}
        hasDocs={hasDocs}
      />

      <div className="main">
        <header className="topbar">
          <div className="topbar-title">
            <Icon name={current?.icon} size={18} /> {current?.label}
          </div>
          <div className="topbar-right">
            <span className="topbar-meta">
              {hasDocs ? `${documents.length} document${documents.length > 1 ? 's' : ''} loaded` : 'No documents'}
            </span>
            <button
              className="theme-toggle"
              onClick={toggle}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label="Toggle theme"
            >
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
            </button>
          </div>
        </header>

        {(!health?.has_api_key && health) && (
          <div style={{ padding: '14px 32px 0' }}>
            <div className="notice warn">
              <Icon name="alert" size={17} /> No <code>GEMINI_API_KEY</code> on the server. Add it to <code>.env</code> and restart the backend.
            </div>
          </div>
        )}

        <nav className="mobile-tabs" aria-label="Primary">
          {TABS.map((t) => {
            const locked = t.needsDoc && !hasDocs
            return (
              <button
                key={t.id}
                className={`mobile-tab${tab === t.id ? ' active' : ''}`}
                onClick={() => setTab(t.id)}
                disabled={locked}
                title={locked ? 'Upload a document first' : t.label}
              >
                <Icon name={t.icon} size={18} />
                <span>{t.label}</span>
              </button>
            )
          })}
        </nav>

        <div className="scroll">
          {host('library',
            <Library
              documents={documents}
              setDocuments={setDocuments}
              busy={busy}
              setBusy={setBusy}
              error={error}
              setError={setError}
              goAnalyze={() => setTab('understand')}
            />
          )}

          {showLockedNotice ? (
            <div className="panel-host active">
              <div className="content"><div className="content-inner">
                <div className="empty-state fade-in">
                  <div className="ico"><Icon name="library" size={30} /></div>
                  <h3>No documents yet</h3>
                  <p>Head to the <strong>Library</strong> to upload a PDF or TXT, then come back to this tab.</p>
                  <div style={{ marginTop: 18 }}>
                    <button className="btn" onClick={() => setTab('library')}>Go to Library</button>
                  </div>
                </div>
              </div></div>
            </div>
          ) : (
            <>
              {host('understand', <Understand {...shared} />)}
              {host('chat', <Chat documents={documents} />, { full: true })}
              {host('graph', <Graph {...shared} />)}
              {host('quiz', <Quiz {...shared} />)}
              {host('notes', <Notes {...shared} />)}
              {host('challenge', <Challenge {...shared} />)}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
