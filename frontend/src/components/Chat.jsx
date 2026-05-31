import { useState, useRef, useEffect } from 'react'
import { api } from '../api'
import Markdown from './Markdown'
import Icon from './Icons'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export default function Chat({ documents }) {
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [scope, setScope] = useState([])
  const [loading, setLoading] = useState(false)
  const [waitMsg, setWaitMsg] = useState(null) // rate-limit countdown text
  const scrollRef = useRef(null)

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, loading])

  function toggleScope(name) {
    setScope((s) => (s.includes(name) ? s.filter((n) => n !== name) : [...s, name]))
  }

  // Ask once; on a rate-limit, wait out the suggested delay and retry
  // automatically (up to 2 times) so bursts of questions feel continuous.
  async function ask(q, attempt = 0) {
    try {
      return await api.chat(q, scope.length ? scope : null)
    } catch (err) {
      if (err.isRateLimit && attempt < 2) {
        let left = err.retryAfter || 20
        while (left > 0) {
          setWaitMsg(`Free-tier limit hit — retrying in ${left}s…`)
          await sleep(1000)
          left -= 1
        }
        setWaitMsg(null)
        return ask(q, attempt + 1)
      }
      throw err
    }
  }

  async function send() {
    const q = input.trim()
    if (!q || loading) return
    setInput('')
    setMessages((m) => [...m, { role: 'user', text: q }])
    setLoading(true)
    try {
      const res = await ask(q)
      setMessages((m) => [
        ...m,
        { role: 'assistant', text: res.answer, sources: res.sources },
      ])
    } catch (err) {
      const note = err.isRateLimit
        ? "You've reached the free-tier limit for now. Please wait a minute and try again."
        : `Warning: ${err.message}`
      setMessages((m) => [...m, { role: 'assistant', text: note, sources: [] }])
    } finally {
      setWaitMsg(null)
      setLoading(false)
    }
  }

  return (
    <div className="chat-wrap">
      <div className="chat-scroll" ref={scrollRef}>
        <div className="chat-inner">
          {messages.length === 0 && (
            <div className="empty-state">
              <div className="ico"><Icon name="chat" size={30} /></div>
              <h3>Chat with your documents</h3>
              <p>Ask anything. Answers are grounded in your uploads and cited by page.</p>
            </div>
          )}
          {messages.map((m, i) => (
            <div className={`msg ${m.role}`} key={i}>
              <div className="msg-avatar">{m.role === 'user' ? 'You' : 'AI'}</div>
              <div className="msg-body">
                <div className="msg-role">
                  {m.role === 'user' ? 'You' : 'Assistant'}
                </div>
                <div className="bubble">
                  <Markdown>{m.text}</Markdown>
                  {m.sources?.length > 0 && (
                    <details className="sources">
                      <summary><Icon name="paperclip" size={14} /> {m.sources.length} source(s)</summary>
                      {m.sources.map((s, j) => (
                        <div className="source-item" key={j}>
                          <div className="source-label">{s.label}</div>
                          <div className="source-snippet">{s.snippet}</div>
                        </div>
                      ))}
                    </details>
                  )}
                </div>
              </div>
            </div>
          ))}
          {loading && (
            <div className="msg assistant">
              <div className="msg-avatar">AI</div>
              <div className="msg-body">
                <div className="msg-role">Assistant</div>
                <div className="bubble">
                  <span className="spinner dark" /> {waitMsg || 'Thinking...'}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="chat-input-bar">
        <div className="chat-input-inner">
          {documents.length > 1 && (
            <div className="scope-bar">
              <span className="lbl">Scope</span>
              <div className="chips">
                {documents.map((d) => (
                  <button
                    key={d.name}
                    className={`chip${scope.includes(d.name) ? ' active' : ''}`}
                    onClick={() => toggleScope(d.name)}
                  >
                    {d.name}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="chat-box">
            <textarea
              placeholder="Ask a question about your documents..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  send()
                }
              }}
            />
            <button className="chat-send" onClick={send} disabled={loading || !input.trim()} title="Send">
              <Icon name="send" size={17} />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
