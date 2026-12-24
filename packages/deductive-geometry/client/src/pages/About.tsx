import { TOPICS } from "@/lib/topics";
import { SCENES, TOTAL_SCENES, TOTAL_STEPS } from "@/scenes";

const NOTES: Record<string, string> = {
  angles: "初中基礎；DSE 證明題最常用的三個理由，幾乎每題第一行都會用到。",
  parallel: "同位角、內錯角、同旁內角的三組正定理與逆定理，是平行證明的全部工具。",
  triangle: "內角和、外角定理、等腰三角形底角相等；屬必修部分的基礎定理。",
  congruent: "SSS、SAS、ASA、AAS、RHS 五個判定條件；SSA 反例只作解釋，不是定理。",
  similar: "AAA、三邊成比例、兩邊成比例且夾角相等；面積比等於相似比的平方。",
  centres: "重心、外心、內心、垂心。歐拉線屬額外知識，已獨立標示。",
  parallelogram: "平行四邊形的五組性質與判定；對角線互相平分是常用切入點。",
  quadrilaterals: "矩形、菱形、正方形、梯形與箏形的性質；判定時要分清「性質」與「逆定理」。",
  polygon: "凸多邊形內角和 (n − 2) × 180°、外角和 360°；正多邊形是常見應用。",
};

export default function About() {
  return (
    <div className="about-page-scroll">
      <section className="topic-hero">
        <div className="wrap">
          <nav className="crumbs" aria-label="麵包屑">
            <a href="#/">首頁</a>
            <span>/</span>
            <span style={{ color: "var(--ink)" }}>關於課程</span>
          </nav>
          <div className="topic-index">ABOUT · SCOPE &amp; SOURCES</div>
          <h1 className="topic-title-en">About the syllabus</h1>
          <div className="topic-title-zh">課程範圍與額外知識</div>
          <p className="topic-tagline">
            本站以香港中學文憑試（DSE）數學必修部分的「度量、圖形與空間」範疇為藍本，
            共九個課題、{TOTAL_SCENES} 段動畫、{TOTAL_STEPS} 個推理步驟。所有超出必修課程的內容，
            都會以「額外知識」標示，不會與考試要求混淆。
          </p>
        </div>
      </section>

      <div className="wrap" style={{ paddingBottom: 20 }}>
        <section style={{ marginTop: 10 }}>
          <div className="section-head" style={{ marginBottom: 14 }}>
            <div>
              <div className="rule-title">
                <span className="eyebrow">Coverage</span>
              </div>
              <h2 className="display-3">九個課題對應表</h2>
            </div>
          </div>

          <div className="cov-wrap">
            <table className="cov">
              <thead>
                <tr>
                  <th style={{ width: 56 }}>#</th>
                  <th>課題</th>
                  <th style={{ width: 92 }}>動畫</th>
                  <th>課程位置與備註</th>
                </tr>
              </thead>
              <tbody>
                {TOPICS.map((t) => (
                  <tr key={t.slug}>
                    <td className="mono" style={{ color: "var(--ink-3)" }}>
                      {t.num}
                    </td>
                    <td>
                      <b>
                        <a href={`#/topic/${t.slug}`}>{t.nav}</a>
                      </b>
                      <div className="small" style={{ fontSize: 11.5 }}>
                        {t.zh}
                      </div>
                    </td>
                    <td className="mono" style={{ fontSize: 11 }}>
                      {SCENES[t.slug]?.length ?? 0} 段
                    </td>
                    <td>
                      {NOTES[t.slug]}
                      {t.extra ? (
                        <span className="chip chip-extra" style={{ marginLeft: 6 }}>
                          含額外知識
                        </span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="section" style={{ paddingBottom: 0 }}>
          <div className="split-2" style={{ alignItems: "start" }}>
            <div className="card card-pad">
              <div className="rule-title">
                <span className="eyebrow" style={{ color: "var(--amber)" }}>
                  Extra knowledge
                </span>
              </div>
              <h2 className="display-3" style={{ marginBottom: 12 }}>
                額外知識清單
              </h2>
              <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 10 }}>
                <li style={{ fontSize: 13.5, lineHeight: 1.7, color: "var(--ink-2)" }}>
                  <b>歐拉線（Euler line）</b>：三角形的外心 O、重心 G、垂心 H 共線，
                  且 OG : GH = 1 : 2。此性質不在 DSE 必修課程內，僅作延伸欣賞。
                </li>
                <li style={{ fontSize: 13.5, lineHeight: 1.7, color: "var(--ink-2)" }}>
                  <b>SSA 反例</b>：用來說明「兩邊及非夾角」不足以判定全等。
                  它不是一個定理，而是解釋為何只有五個全等判定條件。
                </li>
                <li style={{ fontSize: 13.5, lineHeight: 1.7, color: "var(--ink-2)" }}>
                  <b>多邊形對角線數目 n(n − 3) ÷ 2</b>：屬延伸計數，DSE 課程文件未列為必修定理。
                </li>
              </ul>
              <p className="small" style={{ marginTop: 14 }}>
                其餘內容均在 DSE 數學必修部分的範圍內，或屬初中已學的基礎知識。
              </p>
            </div>

            <div className="card card-pad">
              <div className="rule-title">
                <span className="eyebrow">How it is built</span>
              </div>
              <h2 className="display-3" style={{ marginBottom: 12 }}>
                使用說明
              </h2>
              <dl className="kv">
                <dt>播放</dt>
                <dd>每段動畫自動播放；按空白鍵暫停／繼續，← → 前後跳一步。</dd>
                <dt>重播</dt>
                <dd>按 ↺ 由第一步重新開始，或點下方圓點直接跳到某一步。</dd>
                <dt>理由</dt>
                <dd>右欄每一步都列出 DSE 標準理由，與圖上的記號同步出現。</dd>
                <dt>自測</dt>
                <dd>每課兩題選擇題，答錯會顯示解釋，可重複嘗試。</dd>
                <dt>列印</dt>
                <dd>版面以紙張與繪圖桌為靈感，可直接以瀏覽器列印成筆記。</dd>
              </dl>
            </div>
          </div>
        </section>

        <section className="section" style={{ paddingBottom: 0 }}>
          <div className="card card-pad" style={{ borderLeft: "3px solid var(--blue)" }}>
            <div className="rule-title">
              <span className="eyebrow" style={{ color: "var(--blue)" }}>
                Scope note
              </span>
            </div>
            <h2 className="display-3" style={{ marginBottom: 10 }}>
              課程界線
            </h2>
            <p style={{ fontSize: 13.5, lineHeight: 1.8, color: "var(--ink-2)", maxWidth: 780 }}>
              本系列只覆蓋「演繹幾何」的九個課題，不包括圓形性質（圓心角、圓周角、切線）、
              立體圖形、坐標幾何與變換幾何。DSE 證明題的評分重點是「結論 + 理由」：
              即使圖看得對，缺少理由仍會失分。因此每一段動畫都把理由放在與圖同等的位置。
              課程細節以香港教育局課程發展議會與考評局的最新文件為準。
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
