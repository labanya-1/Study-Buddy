import { useEffect, useRef, useState, useMemo } from 'react'

// A self-contained force-directed graph (no external library).
// Runs a small physics simulation (repulsion + spring + centering) in an
// animation loop, supports node dragging, hover-highlighting of neighbours,
// and is fully driven by CSS variables so it follows the light/dark theme.

const TYPE_COLORS = {
  concept: '#0d9488',     // teal — matches brand
  method: '#0891b2',
  technology: '#6366f1',
  dataset: '#16a34a',
  author: '#f59e0b',
  topic: '#db2777',
  metric: '#dc2626',
}

export default function ForceGraph({ nodes, edges, height = 620 }) {
  const wrapRef = useRef(null)
  const [size, setSize] = useState({ w: 800, h: height })
  const [, force] = useState(0) // re-render tick
  const [hover, setHover] = useState(null)
  const sim = useRef({ nodes: [], edges: [], drag: null, raf: null })

  // Spacing scales with how many nodes there are, so a dense graph (like a CV
  // with 25+ entities) spreads out instead of piling up in the middle.
  const spacing = useMemo(() => {
    const n = Math.max(nodes.length, 1)
    return {
      repulsion: 4200 + n * 220,   // stronger push as the graph grows
      springLen: 150,              // resting edge length
    }
  }, [nodes.length])

  // Build simulation state when the data changes.
  useEffect(() => {
    const W = size.w, H = size.h
    const N = nodes.map((n, i) => ({
      ...n,
      // Seed positions on a circle so the layout opens up nicely.
      x: W / 2 + Math.cos((i / nodes.length) * 2 * Math.PI) * Math.min(W, H) * 0.35,
      y: H / 2 + Math.sin((i / nodes.length) * 2 * Math.PI) * Math.min(W, H) * 0.35,
      vx: 0, vy: 0,
    }))
    const byId = Object.fromEntries(N.map((n) => [n.id, n]))
    const E = edges
      .map((e) => ({ ...e, s: byId[e.source], t: byId[e.target] }))
      .filter((e) => e.s && e.t)
    for (const n of N) n.deg = 0
    for (const e of E) { e.s.deg++; e.t.deg++ }
    sim.current.nodes = N
    sim.current.edges = E
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes, edges, size.w, size.h])

  // Resize observer.
  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [height])

  // Physics loop.
  useEffect(() => {
    let alpha = 1
    function tick() {
      const { nodes: N, edges: E, drag } = sim.current
      const W = size.w, H = size.h
      if (N.length) {
        for (let i = 0; i < N.length; i++) {
          for (let j = i + 1; j < N.length; j++) {
            const a = N[i], b = N[j]
            let dx = a.x - b.x, dy = a.y - b.y
            let d2 = dx * dx + dy * dy || 0.01
            const d = Math.sqrt(d2)
            const rep = spacing.repulsion / d2
            const fx = (dx / d) * rep, fy = (dy / d) * rep
            a.vx += fx; a.vy += fy
            b.vx -= fx; b.vy -= fy
          }
        }
        for (const e of E) {
          const dx = e.t.x - e.s.x, dy = e.t.y - e.s.y
          const d = Math.sqrt(dx * dx + dy * dy) || 0.01
          const f = (d - spacing.springLen) * 0.012
          const fx = (dx / d) * f, fy = (dy / d) * f
          e.s.vx += fx; e.s.vy += fy
          e.t.vx -= fx; e.t.vy -= fy
        }
        for (const n of N) {
          n.vx += (W / 2 - n.x) * 0.0016
          n.vy += (H / 2 - n.y) * 0.0016
          if (drag && drag.id === n.id) { n.x = drag.x; n.y = drag.y; n.vx = 0; n.vy = 0; continue }
          n.vx *= 0.85; n.vy *= 0.85
          n.x += n.vx * alpha
          n.y += n.vy * alpha
          const r = radius(n)
          // Keep a margin so labels (which sit below the node) stay in view.
          n.x = Math.max(r + 50, Math.min(W - r - 50, n.x))
          n.y = Math.max(r + 14, Math.min(H - r - 24, n.y))
        }
        alpha *= 0.996
        if (alpha < 0.04) alpha = 0.04
      }
      force((t) => (t + 1) % 1000000)
      sim.current.raf = requestAnimationFrame(tick)
    }
    sim.current.raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(sim.current.raf)
  }, [size.w, size.h, spacing])

  // Dragging.
  function onPointerDown(e, node) {
    e.preventDefault()
    const rect = wrapRef.current.getBoundingClientRect()
    sim.current.drag = { id: node.id, x: e.clientX - rect.left, y: e.clientY - rect.top }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }
  function onMove(e) {
    const rect = wrapRef.current.getBoundingClientRect()
    if (sim.current.drag) {
      sim.current.drag.x = e.clientX - rect.left
      sim.current.drag.y = e.clientY - rect.top
    }
  }
  function onUp() {
    sim.current.drag = null
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
  }

  const N = sim.current.nodes
  const E = sim.current.edges

  const neighbours = useMemo(() => {
    if (!hover) return null
    const set = new Set([hover])
    for (const e of E) {
      if (e.source === hover) set.add(e.target)
      if (e.target === hover) set.add(e.source)
    }
    return set
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hover])

  const usedTypes = useMemo(() => [...new Set(nodes.map((n) => n.type))], [nodes])

  function radius(n) { return 12 + Math.min(n.deg || 0, 8) * 2 }

  function truncate(s, max = 22) {
    return s && s.length > max ? s.slice(0, max - 1) + '…' : s
  }

  return (
    <div className="graph-wrap" ref={wrapRef} style={{ height }}>
      <svg width={size.w} height={size.h} className="graph-svg">
        {/* edges */}
        <g>
          {E.map((e, i) => {
            const dim = neighbours && !(neighbours.has(e.source) && neighbours.has(e.target))
            const focused = neighbours && neighbours.has(e.source) && neighbours.has(e.target)
            const mx = (e.s.x + e.t.x) / 2, my = (e.s.y + e.t.y) / 2
            return (
              <g key={i} opacity={dim ? 0.08 : 1}>
                <line x1={e.s.x} y1={e.s.y} x2={e.t.x} y2={e.t.y} className="graph-edge" />
                {/* Edge labels only show for the hovered cluster — keeps the
                    full graph readable instead of a wall of overlapping text. */}
                {e.label && focused && (
                  <text x={mx} y={my} className="graph-edge-label" dy="-3">{e.label}</text>
                )}
              </g>
            )
          })}
        </g>
        {/* nodes */}
        <g>
          {N.map((n) => {
            const color = TYPE_COLORS[n.type] || TYPE_COLORS.concept
            const dim = neighbours && !neighbours.has(n.id)
            const r = radius(n)
            const showLabel = !neighbours || neighbours.has(n.id)
            return (
              <g
                key={n.id}
                transform={`translate(${n.x},${n.y})`}
                opacity={dim ? 0.2 : 1}
                style={{ cursor: 'grab' }}
                onPointerDown={(e) => onPointerDown(e, n)}
                onMouseEnter={() => setHover(n.id)}
                onMouseLeave={() => setHover(null)}
              >
                <circle r={r} fill={color} className="graph-node" />
                {showLabel && (
                  <text className="graph-node-label" y={r + 14} textAnchor="middle">
                    {truncate(n.label)}
                  </text>
                )}
              </g>
            )
          })}
        </g>
      </svg>

      {/* legend */}
      <div className="graph-legend">
        {usedTypes.map((t) => (
          <span key={t} className="graph-legend-item">
            <span className="graph-legend-dot" style={{ background: TYPE_COLORS[t] || TYPE_COLORS.concept }} />
            {t}
          </span>
        ))}
      </div>

      <div className="graph-hint">Drag nodes • Hover to focus a cluster</div>
    </div>
  )
}
