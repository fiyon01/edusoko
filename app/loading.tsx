import BrandLogo from "@/components/brand-logo";

export default function Loading() {
  return <main className="edusoko-loading" aria-label="Loading EduSoko">
    <div className="edusoko-loading-inner">
      <BrandLogo className="edusoko-loading-logo"/>
      <p className="edusoko-loading-copy">Getting your soko ready…</p>
      <div className="edusoko-loading-track" role="progressbar" aria-label="Loading"><span /></div>
    </div>
  </main>;
}
