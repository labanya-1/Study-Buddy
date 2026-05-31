import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

// Renders model output (summaries, comparison tables, notes) as markdown.
//
// We parse GitHub-style pipe tables OURSELVES into real <table> elements,
// because relying on the remark-gfm plugin proved flaky in this setup (tables
// sometimes rendered as raw "| a | b |" text). Everything that isn't a table
// block is still handed to react-markdown (which handles headings, lists,
// bold, code, etc.). This makes table rendering deterministic.

function isTableSep(line) {
  // e.g. |---|:--:|---| — the row directly under a table header.
  return /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(line)
}

function splitRow(line) {
  let s = line.trim()
  if (s.startsWith('|')) s = s.slice(1)
  if (s.endsWith('|')) s = s.slice(0, -1)
  return s.split('|').map((c) => c.trim())
}

// Break the text into ordered blocks: { type: 'table', rows } or
// { type: 'md', text }.
function parseBlocks(src) {
  const lines = (src || '').split('\n')
  const blocks = []
  let buf = []
  const flushMd = () => {
    if (buf.length) { blocks.push({ type: 'md', text: buf.join('\n') }); buf = [] }
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const next = lines[i + 1]
    const looksLikeHeader = line.includes('|') && next && isTableSep(next)
    if (looksLikeHeader) {
      flushMd()
      const header = splitRow(line)
      const rows = []
      i += 2 // skip header + separator
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        rows.push(splitRow(lines[i]))
        i++
      }
      i-- // step back; loop will advance
      blocks.push({ type: 'table', header, rows })
    } else {
      buf.push(line)
    }
  }
  flushMd()
  return blocks
}

// Render inline markdown (bold, code) inside a table cell without block wrappers.
function Cell({ text }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{ p: ({ children }) => <>{children}</> }}
    >
      {text}
    </ReactMarkdown>
  )
}

export default function Markdown({ children }) {
  const blocks = parseBlocks(children)
  return (
    <div className="md">
      {blocks.map((b, i) =>
        b.type === 'table' ? (
          <div className="md-table-wrap" key={i}>
            <table>
              <thead>
                <tr>{b.header.map((h, j) => <th key={j}><Cell text={h} /></th>)}</tr>
              </thead>
              <tbody>
                {b.rows.map((row, r) => (
                  <tr key={r}>
                    {row.map((c, j) => <td key={j}><Cell text={c} /></td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <ReactMarkdown remarkPlugins={[remarkGfm]} key={i}>
            {b.text}
          </ReactMarkdown>
        )
      )}
    </div>
  )
}
