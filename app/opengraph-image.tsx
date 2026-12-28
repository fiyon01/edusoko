import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "EduSoko — Kenya's marketplace for learning essentials";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "76px", background: "#174b3a", color: "#ffffff", fontFamily: "Arial, sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "18px", fontSize: 34, fontWeight: 800 }}>
          <div style={{ width: 64, height: 64, borderRadius: 18, background: "#f2a447", color: "#174b3a", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 38 }}>E</div>
          EduSoko
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <div style={{ fontSize: 68, lineHeight: 1.08, fontWeight: 800, letterSpacing: -2 }}>The marketplace for<br />learning essentials.</div>
          <div style={{ fontSize: 30, color: "#e5eee9" }}>Buy · Sell · Exchange · Give</div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 22, color: "#d7e5dc" }}>
          <span>School essentials for Kenya</span><span>edusoko.vercel.app</span>
        </div>
      </div>
    ),
    size
  );
}
