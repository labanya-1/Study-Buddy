// Reusable single-document <select>.
export default function DocPicker({ documents, value, onChange, label = 'Document' }) {
  return (
    <div className="field" style={{ maxWidth: 360 }}>
      <label>{label}</label>
      <select value={value || ''} onChange={(e) => onChange(e.target.value)}>
        {documents.map((d) => (
          <option key={d.name} value={d.name}>
            {d.name}
          </option>
        ))}
      </select>
    </div>
  )
}
