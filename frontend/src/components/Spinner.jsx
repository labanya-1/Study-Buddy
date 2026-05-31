export function Loading({ label = 'Working...' }) {
  return (
    <div className="loading-row">
      <span className="spinner dark" />
      {label}
    </div>
  )
}
