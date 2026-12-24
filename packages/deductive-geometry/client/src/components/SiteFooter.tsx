import { TOPICS } from "@/lib/topics";
import { Logo } from "./SiteHeader";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="footer-grid">
          <div>
            <Logo small />
            <p
              style={{
                marginTop: 16,
                maxWidth: 320,
                fontSize: 13,
                lineHeight: 1.7,
                color: "rgba(255,255,255,0.62)",
              }}
            >
              九個 DSE 演繹幾何課題，逐步動畫拆解證明。每一步都附上 DSE 理由縮寫，
              讓「因為」與「所以」看得見。
            </p>
          </div>

          <div>
            <p className="footer-h">課題 Topics</p>
            {TOPICS.slice(0, 5).map((t) => (
              <a key={t.slug} className="footer-link" href={`#/topic/${t.slug}`}>
                {t.num} · {t.nav}
              </a>
            ))}
          </div>

          <div>
            <p className="footer-h">更多 More</p>
            {TOPICS.slice(5).map((t) => (
              <a key={t.slug} className="footer-link" href={`#/topic/${t.slug}`}>
                {t.num} · {t.nav}
              </a>
            ))}
            <a className="footer-link" href="#/reasons">
              理由銀行 Reason bank
            </a>
            <a className="footer-link" href="#/about">
              課程範圍與額外知識
            </a>
          </div>
        </div>

        <div className="footer-bottom">
          <span>GeoProof · 動幾何 — DSE Mathematics (Compulsory Part)</span>
          <span>以 React + SVG 手繪 · 2026</span>
        </div>
      </div>
    </footer>
  );
}
