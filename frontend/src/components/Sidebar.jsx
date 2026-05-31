import { TABS } from '../App'
import Icon from './Icons'

export default function Sidebar({ tab, setTab, health, hasDocs }) {
  const groups = []
  for (const t of TABS) {
    let group = groups.find((x) => x.name === t.group)
    if (!group) {
      group = { name: t.group, items: [] }
      groups.push(group)
    }
    group.items.push(t)
  }

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-logo"><Icon name="spark" size={21} /></div>
        <div>
          <div className="brand-title">Research Assistant</div>
          <div className="brand-sub">AI-powered study workspace</div>
        </div>
      </div>

      {groups.map((group) => (
        <div key={group.name}>
          <div className="nav-group-label">{group.name}</div>
          <nav className="nav">
            {group.items.map((t) => {
              const locked = t.needsDoc && !hasDocs
              return (
                <button
                  key={t.id}
                  className={`nav-item${tab === t.id ? ' active' : ''}`}
                  onClick={() => setTab(t.id)}
                  disabled={locked}
                  title={locked ? 'Upload a document first' : undefined}
                >
                  <span className="nav-ico"><Icon name={t.icon} size={17} /></span>
                  {t.label}
                </button>
              )
            })}
          </nav>
        </div>
      ))}

      <div className="sidebar-spacer" />

      <div className="status-card">
        <span className={`status-dot ${health?.has_api_key ? 'ok' : 'bad'}`} />
        <div style={{ lineHeight: 1.3 }}>
          <div className="status-text">{health?.has_api_key ? 'Connected' : 'No API key'}</div>
          <div className="status-model">{health?.model?.replace('models/', '') || '-'}</div>
        </div>
      </div>
    </aside>
  )
}
