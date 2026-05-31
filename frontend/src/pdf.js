import { jsPDF } from 'jspdf'

// Lightweight PDF generation in the browser using jsPDF.
//
// We don't try to render full markdown — instead we walk the text line by line,
// interpret the common markdown bits (headings, bullets, bold, tables) and lay
// them out as styled text with automatic page breaks. This keeps the output
// clean and dependency-light (jsPDF only, no html2canvas).

const MARGIN = 56          // pt (~0.78")
const LINE = 16            // base line height
const FONT = 11

function stripInline(s) {
  // Remove markdown emphasis/code markers for plain PDF text.
  return s
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`(.*?)`/g, '$1')
    .replace(/\[(.*?)\]\(.*?\)/g, '$1')
    .trim()
}

export function notesToPdf(title, markdown, filename) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const pageW = doc.internal.pageSize.getWidth()
  const pageH = doc.internal.pageSize.getHeight()
  const maxW = pageW - MARGIN * 2
  let y = MARGIN

  function ensureSpace(h) {
    if (y + h > pageH - MARGIN) {
      doc.addPage()
      y = MARGIN
    }
  }

  function write(text, { size = FONT, style = 'normal', gap = LINE, color = [30, 30, 40], indent = 0 } = {}) {
    doc.setFont('helvetica', style)
    doc.setFontSize(size)
    doc.setTextColor(...color)
    const lines = doc.splitTextToSize(text, maxW - indent)
    for (const ln of lines) {
      ensureSpace(gap)
      doc.text(ln, MARGIN + indent, y)
      y += gap
    }
  }

  // Title
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(20)
  doc.setTextColor(79, 70, 229) // indigo
  const titleLines = doc.splitTextToSize(title, maxW)
  for (const ln of titleLines) { ensureSpace(26); doc.text(ln, MARGIN, y); y += 26 }
  y += 6
  doc.setDrawColor(225, 228, 236)
  doc.line(MARGIN, y, pageW - MARGIN, y)
  y += 18

  // Body, line by line.
  const rawLines = (markdown || '').split('\n')
  for (let raw of rawLines) {
    const line = raw.replace(/\s+$/, '')
    if (!line.trim()) { y += LINE * 0.5; continue }

    // Skip markdown table separator rows like |---|---|
    if (/^\s*\|?\s*:?-{2,}/.test(line) && line.includes('-')) continue

    // Headings
    if (/^#{1,6}\s/.test(line)) {
      const level = line.match(/^#+/)[0].length
      const text = stripInline(line.replace(/^#+\s*/, ''))
      y += 6
      write(text, { size: level <= 1 ? 15 : level === 2 ? 13.5 : 12.5, style: 'bold', gap: 19, color: [17, 24, 39] })
      continue
    }
    // Table rows → join cells with "  •  "
    if (line.trim().startsWith('|')) {
      const cells = line.split('|').map((c) => stripInline(c)).filter((c) => c !== '')
      write(cells.join('   |   '), { size: 10.5, gap: 15 })
      continue
    }
    // Bullets
    if (/^\s*[-*•]\s/.test(line)) {
      const text = stripInline(line.replace(/^\s*[-*•]\s*/, ''))
      write('•  ' + text, { gap: 15, indent: 10 })
      continue
    }
    // Numbered list
    if (/^\s*\d+\.\s/.test(line)) {
      write(stripInline(line), { gap: 15, indent: 10 })
      continue
    }
    // Normal paragraph
    write(stripInline(line), { gap: 15 })
  }

  doc.save(filename)
}

export function flashcardsToPdf(title, cards, filename) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const pageW = doc.internal.pageSize.getWidth()
  const pageH = doc.internal.pageSize.getHeight()
  const maxW = pageW - MARGIN * 2
  let y = MARGIN

  function ensureSpace(h) {
    if (y + h > pageH - MARGIN) { doc.addPage(); y = MARGIN }
  }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(20)
  doc.setTextColor(79, 70, 229)
  doc.text(title, MARGIN, y); y += 28
  doc.setDrawColor(225, 228, 236)
  doc.line(MARGIN, y, pageW - MARGIN, y); y += 20

  cards.forEach((c, i) => {
    // Question
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11.5)
    doc.setTextColor(17, 24, 39)
    const q = doc.splitTextToSize(`${i + 1}. ${c.front}`, maxW)
    ensureSpace(q.length * 15 + 8)
    for (const ln of q) { doc.text(ln, MARGIN, y); y += 15 }

    // Answer
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(71, 85, 105)
    const a = doc.splitTextToSize(c.back, maxW - 16)
    ensureSpace(a.length * 14 + 10)
    for (const ln of a) { doc.text(ln, MARGIN + 16, y); y += 14 }
    y += 12
  })

  doc.save(filename)
}
