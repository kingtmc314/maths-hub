import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { BookMarked, Languages, Menu, X } from "lucide-react";
import { TOPICS } from "@/lib/topics";
import { useLang } from "@/contexts/LanguageContext";

export function Logo({ small = false }: { small?: boolean }) {
  return (
    <span className="brand">
      <span className="brand-mark" style={small ? { width: 26, height: 26 } : undefined}>
        <svg viewBox="0 0 24 24" fill="none" aria-hidden>
          <path d="M5 20 L19 6" stroke="#FAF7F1" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M5 20 L5 5" stroke="#FAF7F1" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M5 12 A8 8 0 0 1 13 20" stroke="#F4553D" strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      </span>
      <span className="brand-text">
        <span className="brand-name">GeoProof</span>
        <span className="brand-sub">DSE 動幾何</span>
      </span>
    </span>
  );
}

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [path] = useLocation();
  const { lang, toggleLang, t } = useLang();

  useEffect(() => {
    setOpen(false);
  }, [path]);

  const activeTopic =
    path === "/" || path === ""
      ? TOPICS[0].slug
      : path.startsWith("/topic/")
        ? path.replace("/topic/", "").split("/")[0]
        : null;

  const isReasons = path === "/reasons";

  return (
    <header className="site-header studio-header">
      <div className="studio-header-inner">
        <a href="#/topic/angles" className="studio-brand-link" aria-label="GeoProof">
          <Logo small />
        </a>

        <nav className="topic-strip" aria-label={t("九個課題", "Nine DSE topics")}>
          {TOPICS.map((topic) => {
            const on = activeTopic === topic.slug;
            return (
              <a
                key={topic.slug}
                href={`#/topic/${topic.slug}`}
                className={`topic-pill ${on ? "is-active" : ""}`}
                title={`${topic.num} ${topic.zh} · ${topic.en}`}
                style={on ? ({ "--pill-accent": topic.accentHex } as React.CSSProperties) : undefined}
              >
                <span className="topic-pill-dot" style={{ background: topic.accentHex }} aria-hidden />
                <span className="topic-pill-num">{topic.num}</span>
                <span className="topic-pill-label">
                  {lang === "zh" ? topic.shortZh : topic.shortEn}
                </span>
              </a>
            );
          })}
        </nav>

        <div className="header-actions">
          <button
            type="button"
            className="hdr-btn"
            onClick={toggleLang}
            title={t("切換為英文介面", "Switch to Traditional Chinese")}
            aria-label={t("切換語言", "Toggle language")}
          >
            <Languages size={13} />
            <span>{lang === "zh" ? "EN" : "繁中"}</span>
          </button>

          <a
            href="#/reasons"
            className={`hdr-btn ${isReasons ? "is-active" : ""}`}
            title={t("開啟 60+ DSE 理由銀行", "Open 60+ HKDSE Reason Bank")}
          >
            <BookMarked size={13} />
            <span className="hdr-btn-label">{t("理由銀行", "Reasons")}</span>
          </a>

          <button
            type="button"
            className="menu-btn"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? t("關閉選單", "Close menu") : t("開啟課題選單", "Open topics menu")}
            aria-expanded={open}
          >
            {open ? <X size={17} /> : <Menu size={17} />}
          </button>
        </div>
      </div>

      {open ? (
        <div className="mobile-sheet">
          <p className="eyebrow" style={{ marginBottom: 10 }}>
            {t("九個 DSE 演繹幾何課題", "Nine HKDSE Deductive Geometry Topics")}
          </p>
          {TOPICS.map((topic) => (
            <a key={topic.slug} className="mobile-link" href={`#/topic/${topic.slug}`}>
              <b>{topic.num}</b>
              <span>
                {lang === "zh" ? topic.zh : topic.en}
                <small>{lang === "zh" ? topic.en : topic.zh}</small>
              </span>
            </a>
          ))}
          <div style={{ display: "flex", gap: 8, marginTop: 18, flexWrap: "wrap" }}>
            <a className="btn btn-sm" href="#/reasons">
              {t("理由銀行", "Reason Bank")}
            </a>
            <a className="btn btn-sm" href="#/about">
              {t("課程範圍", "Syllabus Scope")}
            </a>
          </div>
        </div>
      ) : null}
    </header>
  );
}
