import { useMemo, useState } from "react";
import { Check, Copy, Search } from "lucide-react";
import { REASON_COUNT, REASON_GROUPS } from "@/lib/reasons";
import { useLang } from "@/contexts/LanguageContext";

const SLUG_TO_GROUP: Record<string, string> = {
  angles: "angles",
  parallel: "parallel",
  triangle: "triangle",
  congruent: "congruent",
  similar: "similar",
  centres: "centres",
  parallelogram: "quadrilateral",
  quadrilaterals: "quadrilateral",
  polygon: "polygon",
};

function normalizeQuery(s: string): string {
  return s.toLowerCase().replace(/\/\//g, "∥").trim();
}

export function ReasonBankPanel({
  topicSlug,
  defaultAll = false,
}: {
  topicSlug?: string;
  defaultAll?: boolean;
}) {
  const { t } = useLang();
  const [q, setQ] = useState("");
  const [scope, setScope] = useState<"topic" | "all">(
    defaultAll || !topicSlug ? "all" : "topic",
  );
  const [copied, setCopied] = useState<string | null>(null);

  const activeGroupId = topicSlug ? SLUG_TO_GROUP[topicSlug] : undefined;

  const groups = useMemo(() => {
    const needle = normalizeQuery(q);
    const base =
      !needle && scope === "topic" && activeGroupId
        ? REASON_GROUPS.filter((g) => g.id === activeGroupId || g.id === "general")
        : REASON_GROUPS;

    if (!needle) return base;
    return base
      .map((g) => ({
        ...g,
        items: g.items.filter((it) =>
          normalizeQuery(`${it.code} ${it.zh} ${it.en}`).includes(needle),
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [q, scope, activeGroupId]);

  const copy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(code);
      window.setTimeout(() => setCopied(null), 1400);
    } catch {
      setCopied(null);
    }
  };

  return (
    <div className="inspector-stack">
      <div className="reason-toolbar">
        <label className="reason-search">
          <Search size={14} style={{ color: "var(--ink-3)", flex: "none" }} />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("搜尋理由，如 alt、∥、SAS、內錯角…", "Search alt, ∥, SAS, polygon…")}
            aria-label={t("搜尋 DSE 理由", "Search HKDSE reasons")}
          />
          {q ? (
            <button type="button" className="reason-clear" onClick={() => setQ("")}>
              ×
            </button>
          ) : null}
        </label>
        {topicSlug ? (
          <div className="reason-scope-row">
            <button
              type="button"
              className={`mini-pill ${scope === "topic" && !q ? "is-active" : ""}`}
              onClick={() => {
                setQ("");
                setScope("topic");
              }}
            >
              {t("本課題", "This topic")}
            </button>
            <button
              type="button"
              className={`mini-pill ${scope === "all" || Boolean(q) ? "is-active" : ""}`}
              onClick={() => setScope("all")}
            >
              {t(`全部 ${REASON_COUNT} 條`, `All ${REASON_COUNT}`)}
            </button>
          </div>
        ) : null}
      </div>

      {groups.length === 0 ? (
        <div className="note-box">
          {t(`找不到「${q}」，試試搜尋 alt、∥、SAS 或 polygon。`, `No match for "${q}". Try alt, ∥, SAS, or polygon.`)}
        </div>
      ) : null}

      {groups.map((g) => (
        <div key={g.id} className="reason-group-box">
          <div className="reason-group-head">
            <b>{t(g.zh, g.title)}</b>
            <span>{t(g.title, g.zh)}</span>
          </div>
          {g.items.map((it) => (
            <div className="reason-item" key={it.code + it.zh}>
              <div className="reason-item-main">
                <div className="reason-code-row">
                  <code className="reason">{it.code}</code>
                  {it.extra ? <span className="chip chip-extra">{t("額外", "Extra")}</span> : null}
                </div>
                <div className="reason-desc">{t(it.zh, it.en)}</div>
                <div className="reason-sub">{t(it.en, it.zh)}</div>
              </div>
              <button
                type="button"
                className="reason-copy-btn"
                onClick={() => copy(it.code)}
                title={t(`複製 ${it.code}`, `Copy ${it.code}`)}
              >
                {copied === it.code ? <Check size={12} /> : <Copy size={12} />}
              </button>
            </div>
          ))}
        </div>
      ))}

      <div className="note-box" style={{ fontSize: 11.5 }}>
        <b>{t("DSE 寫法提示：", "HKDSE exam tip: ")}</b>
        {t(
          "理由寫在括號內緊接結論，例如 ∠ABC = ∠DEF (corr. ∠s, AB ∥ DE)。用平行線性質前須先有平行條件。",
          "Write the reason in brackets right after the statement, e.g. ∠ABC = ∠DEF (corr. ∠s, AB ∥ DE).",
        )}
      </div>
    </div>
  );
}
