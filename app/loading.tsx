export default function Loading() {
  return <main className="edusoko-loading" aria-label="Loading EduSoko">
    <div className="edusoko-loading-inner">
      <div className="edusoko-loading-mark" aria-hidden="true">e.</div>
      <div className="edusoko-loading-brand">edu<strong>soko</strong>.</div>
      <p className="edusoko-loading-copy">Getting your soko ready…</p>
      <div className="edusoko-loading-track" role="progressbar" aria-label="Loading"><span /></div>
    </div>
  </main>;
}
