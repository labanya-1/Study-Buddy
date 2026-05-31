// Thin API client.
//
// In local dev, calls go to /api/* which Vite proxies to the FastAPI backend.
// In production the backend lives on a different domain, so we prefix every
// request with VITE_API_BASE (set at build time on the host, e.g. Vercel).
// Locally VITE_API_BASE is empty, so it stays "/api/..." and the proxy works.
const API_BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '')

// Error subclass that carries the server's suggested wait time on a 429.
export class RateLimited extends Error {
  constructor(message, retryAfter) {
    super(message)
    this.name = 'RateLimited'
    this.retryAfter = retryAfter
    this.isRateLimit = true
  }
}

async function request(path, options = {}) {
  const res = await fetch(API_BASE + path, options)
  if (!res.ok) {
    let detail = `Request failed (${res.status})`
    try {
      const body = await res.json()
      detail = body.detail || detail
    } catch {
      /* non-JSON error body */
    }
    if (res.status === 429) {
      const hdr = parseInt(res.headers.get('Retry-After') || '', 10)
      const fromMsg = /(\d+)\s*s/.exec(detail)
      const wait = Number.isFinite(hdr) ? hdr : fromMsg ? parseInt(fromMsg[1], 10) : 20
      throw new RateLimited(detail, wait)
    }
    throw new Error(detail)
  }
  return res.json()
}

function jsonBody(obj) {
  return {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(obj),
  }
}

export const api = {
  health: () => request('/api/health'),

  listDocuments: () => request('/api/documents'),

  upload: (files) => {
    const form = new FormData()
    for (const f of files) form.append('files', f)
    return request('/api/upload', { method: 'POST', body: form })
  },

  deleteDocument: (name) =>
    request(`/api/documents/${encodeURIComponent(name)}`, { method: 'DELETE' }),

  summary: (doc_name) => request('/api/summary', jsonBody({ doc_name })),

  explain: (doc_name, topic) => request('/api/explain', jsonBody({ doc_name, topic })),

  graph: (doc_name) => request('/api/graph', jsonBody({ doc_name })),

  chat: (question, doc_names) => request('/api/chat', jsonBody({ question, doc_names })),

  compare: (doc_names, aspect) => request('/api/compare', jsonBody({ doc_names, aspect })),

  quiz: (doc_name, kind, count) => request('/api/quiz', jsonBody({ doc_name, kind, count })),

  notes: (doc_name, kind) => request('/api/notes', jsonBody({ doc_name, kind })),

  challenge: (doc_name) => request('/api/challenge', jsonBody({ doc_name })),

  evaluate: (doc_name, question, answer) =>
    request('/api/challenge/evaluate', jsonBody({ doc_name, question, answer })),
}
