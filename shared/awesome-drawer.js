/* ==========================================================================
   Shared Awesome Math Resource Drawer Widget (shared/awesome-drawer.js)
   Fuses topic-matched, categorized & filterable Awesome Math resources
   directly inside every upgraded teaching tool without cluttering the 1-page UI.
   Usage in any apps/<slug>/index.html:
     <script src="../../data/topic-resources.js"></script>
     <script src="../../shared/awesome-drawer.js" data-tool-slug="quadratic-lab"></script>
   ========================================================================== */
(function () {
  "use strict";

  const scriptEl = document.currentScript;
  const slug =
    (scriptEl && scriptEl.getAttribute("data-tool-slug")) ||
    (location.pathname.match(/\/apps\/([^/]+)\//) || [])[1] ||
    "";

  function mount() {
    const IDX = window.MATHS_HUB_AWESOME_INDEX;
    if (!IDX || !IDX.byDomain) return;

    const toolInfo = (IDX.tools && IDX.tools[slug]) || null;
    const domainIds = (toolInfo && toolInfo.amDomains) || ["start-here"];

    // Collect topic-matched resources (primary domain first, then secondary domains)
    const seen = new Set();
    const items = [];
    domainIds.forEach((did, dOrder) => {
      const list = IDX.byDomain[did] || [];
      list.forEach((item) => {
        if (seen.has(item.id)) return;
        seen.add(item.id);
        items.push({ ...item, domainId: did, domainOrder: dOrder });
      });
    });
    if (!items.length) return;

    // Sort: primary domain + featured first
    items.sort((a, b) => {
      if (a.domainOrder !== b.domainOrder) return a.domainOrder - b.domainOrder;
      if (a.featured !== b.featured) return a.featured ? -1 : 1;
      return 0;
    });

    const host = document.createElement("div");
    host.id = "mh-awesome-drawer-host";
    const shadow = host.attachShadow({ mode: "open" });

    const TYPES = [
      { id: "all", zh: "全部類型", en: "All" },
      { id: "video", zh: "影片課", en: "Video" },
      { id: "textbook", zh: "教材書目", en: "Textbook" },
      { id: "notes", zh: "名校講義", en: "Notes" },
      { id: "platform", zh: "互動平台", en: "Platform" },
      { id: "software", zh: "軟件工具", en: "Software" },
      { id: "reference", zh: "參考百科", en: "Reference" },
      { id: "community", zh: "社群問答", en: "Community" },
    ];

    const state = {
      open: false,
      lang: (localStorage.getItem("mlh-lang") || "zh") === "en" ? "en" : "zh",
      sub: "all",
      type: "all",
      q: "",
    };

    const t = (zh, en) => (state.lang === "en" ? en : zh);
    const esc = (s) =>
      String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

    const style = document.createElement("style");
    style.textContent = `
      :host { all: initial; font-family: "Inter","Noto Sans TC",-apple-system,BlinkMacSystemFont,sans-serif; }
      *, *::before, *::after { box-sizing: border-box; }
      .fab {
        position: fixed;
        right: 10px;
        bottom: 10px;
        z-index: 2147483000;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 5px 11px;
        border-radius: 999px;
        border: 1px solid rgba(15, 118, 110, 0.34);
        background: rgba(255, 255, 255, 0.94);
        backdrop-filter: blur(10px);
        color: #0f3d39;
        font-size: 11.5px;
        font-weight: 700;
        box-shadow: 0 4px 14px rgba(15, 23, 42, 0.14);
        cursor: pointer;
        opacity: 0.94;
        transition: transform .16s ease, box-shadow .16s ease, background .16s ease, opacity .16s ease;
      }
      .fab:hover { opacity: 1; transform: translateY(-1px); box-shadow: 0 8px 22px rgba(15, 118, 110, 0.24); background: #fff; }
      .fab-badge {
        background: #0f766e;
        color: #fff;
        font-size: 10px;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        padding: 1px 6px;
        border-radius: 999px;
      }
      .backdrop {
        position: fixed; inset: 0; z-index: 2147483001;
        background: rgba(15, 23, 42, 0.42); backdrop-filter: blur(2px);
        display: none;
      }
      .backdrop.open { display: block; }
      .panel {
        position: fixed; top: 0; right: 0; bottom: 0;
        width: min(440px, 94vw);
        z-index: 2147483002;
        background: #faf8f4;
        color: #141b29;
        border-left: 1px solid rgba(20, 27, 41, 0.12);
        box-shadow: -12px 0 40px rgba(15, 23, 42, 0.22);
        transform: translateX(100%);
        transition: transform .22s cubic-bezier(.22, 1, .36, 1);
        display: flex; flex-direction: column;
      }
      .panel.open { transform: translateX(0); }
      .head {
        padding: 14px 16px;
        background: #fff;
        border-bottom: 1px solid rgba(20, 27, 41, 0.1);
        display: flex; align-items: flex-start; justify-content: space-between; gap: 10px;
      }
      .head h2 { margin: 0; font-size: 15px; font-weight: 700; line-height: 1.25; font-family: "Source Serif 4","Noto Serif TC",Georgia,serif; }
      .head p { margin: 3px 0 0; font-size: 12px; color: #526075; }
      .close-btn {
        border: 1px solid rgba(20, 27, 41, 0.14); background: #fff; color: #435066;
        width: 30px; height: 30px; border-radius: 8px; cursor: pointer; font-size: 16px;
        display: grid; place-items: center; flex-shrink: 0;
      }
      .close-btn:hover { background: #f2efe9; color: #141b29; }
      .filters {
        padding: 10px 14px;
        background: #f2efe9;
        border-bottom: 1px solid rgba(20, 27, 41, 0.1);
        display: flex; flex-direction: column; gap: 8px;
      }
      .search {
        width: 100%; height: 32px; padding: 0 10px;
        border: 1px solid rgba(20, 27, 41, 0.18); border-radius: 8px;
        background: #fff; font-size: 12.5px; color: #141b29; outline: none;
      }
      .search:focus { border-color: #1d4ed8; box-shadow: 0 0 0 2px rgba(29, 78, 216, 0.15); }
      .chip-row { display: flex; flex-wrap: nowrap; overflow-x: auto; gap: 5px; scrollbar-width: none; padding-bottom: 2px; }
      .chip-row::-webkit-scrollbar { display: none; }
      .chip {
        flex-shrink: 0; border: 1px solid rgba(20, 27, 41, 0.14); background: #fff; color: #435066;
        border-radius: 999px; padding: 3px 9px; font-size: 11.5px; font-weight: 500; cursor: pointer;
      }
      .chip.active { background: #141b29; color: #faf8f4; border-color: #141b29; }
      .chip.type.active { background: #1d4ed8; color: #fff; border-color: #1d4ed8; }
      .list { flex: 1; overflow-y: auto; padding: 12px 14px 20px; display: flex; flex-direction: column; gap: 8px; }
      .card {
        display: block; text-decoration: none; color: inherit;
        background: #fff; border: 1px solid rgba(20, 27, 41, 0.1); border-radius: 10px;
        padding: 10px 12px; transition: border-color .14s ease, transform .14s ease;
      }
      .card:hover { border-color: #1d4ed8; transform: translateY(-1px); }
      .card.feat { background: #fffcf5; border-color: rgba(180, 83, 9, 0.25); }
      .card-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 3px; }
      .card-title { font-weight: 600; font-size: 13px; color: #141b29; }
      .card-meta { display: flex; flex-wrap: wrap; gap: 5px; margin-bottom: 4px; }
      .tag { font-size: 10.5px; font-weight: 600; padding: 1px 6px; border-radius: 999px; background: #eff4ff; color: #1d4ed8; }
      .tag.sub { background: #f2efe9; color: #435066; }
      .tag.feat { background: #fef3c7; color: #b45309; }
      .card-desc { margin: 0; font-size: 12px; color: #4a5568; line-height: 1.45; }
      .foot {
        padding: 9px 14px; font-size: 11px; color: #68758a;
        border-top: 1px solid rgba(20, 27, 41, 0.1); background: #fff;
        display: flex; justify-content: space-between; align-items: center;
      }
      .foot a { color: #1d4ed8; text-decoration: none; font-weight: 600; }
    `;

    const container = document.createElement("div");
    shadow.appendChild(style);
    shadow.appendChild(container);
    document.body.appendChild(host);

    // Unique subcategories
    const subs = [];
    const subSeen = new Set();
    items.forEach((it) => {
      if (!subSeen.has(it.sub)) {
        subSeen.add(it.sub);
        subs.push({ id: it.sub, zh: it.sub_zh, en: it.sub_en });
      }
    });

    function getFiltered() {
      const q = state.q.trim().toLowerCase();
      return items.filter((it) => {
        if (state.sub !== "all" && it.sub !== state.sub) return false;
        if (state.type !== "all" && it.type !== state.type) return false;
        if (q) {
          const hay = (it.zh + " " + it.en + " " + it.desc_zh + " " + it.desc_en + " " + it.sub_zh).toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
    }

    function render() {
      const list = getFiltered();
      const toolName = toolInfo ? t(toolInfo.zh, toolInfo.en) : t("本課題", "This Topic");
      container.innerHTML = `
        <button type="button" class="fab" id="mhFab" title="${esc(t("開啟本課題相關 Awesome Math 延伸閱讀與課程", "Open topic-matched Awesome Math resources"))}">
          <span>📚 Awesome Math</span>
          <span class="fab-badge">${items.length}</span>
        </button>
        <div class="backdrop ${state.open ? "open" : ""}" id="mhBackdrop"></div>
        <aside class="panel ${state.open ? "open" : ""}" aria-label="Awesome Math Resources">
          <div class="head">
            <div>
              <h2>${esc(t("Awesome Math 相關延伸資源", "Topic-Matched Awesome Math"))}</h2>
              <p>${esc(toolName)} · ${list.length} / ${items.length} ${esc(t("項教材、影片與講義", "curated resources"))}</p>
            </div>
            <button type="button" class="close-btn" id="mhClose" aria-label="Close">×</button>
          </div>
          <div class="filters">
            <input type="search" class="search" id="mhSearch" value="${esc(state.q)}" placeholder="${esc(t("搜尋相關影片、教材、筆記…", "Filter videos, books, notes…"))}" />
            <div class="chip-row" id="mhSubRow">
              <button type="button" class="chip ${state.sub === "all" ? "active" : ""}" data-sub="all">${esc(t("全部分類", "All Topics"))}</button>
              ${subs.map((s) => `<button type="button" class="chip ${state.sub === s.id ? "active" : ""}" data-sub="${esc(s.id)}">${esc(t(s.zh, s.en))}</button>`).join("")}
            </div>
            <div class="chip-row" id="mhTypeRow">
              ${TYPES.map((tp) => `<button type="button" class="chip type ${state.type === tp.id ? "active" : ""}" data-type="${tp.id}">${esc(t(tp.zh, tp.en))}</button>`).join("")}
            </div>
          </div>
          <div class="list">
            ${
              list.length
                ? list
                    .map((it) => {
                      const tp = TYPES.find((x) => x.id === it.type);
                      return `
                        <a class="card ${it.featured ? "feat" : ""}" href="${esc(it.url)}" target="_blank" rel="noopener">
                          <div class="card-top">
                            <span class="card-title">${esc(t(it.zh, it.en))} ↗</span>
                          </div>
                          <div class="card-meta">
                            ${it.featured ? `<span class="tag feat">${esc(t("精選", "Featured"))}</span>` : ""}
                            ${tp ? `<span class="tag">${esc(t(tp.zh, tp.en))}</span>` : ""}
                            <span class="tag sub">${esc(t(it.sub_zh, it.sub_en))}</span>
                          </div>
                          <p class="card-desc">${esc(t(it.desc_zh, it.desc_en))}</p>
                        </a>
                      `;
                    })
                    .join("")
                : `<p style="text-align:center;color:#68758a;font-size:13px;padding:28px 12px">${esc(t("找不到符合篩選條件的資源", "No resources match this filter"))}</p>`
            }
          </div>
          <div class="foot">
            <span>${esc(t("來源：rossant/awesome-math", "Source: rossant/awesome-math"))}</span>
            <a href="../../index.html#view=awesome" target="_top">${esc(t("瀏覽全部 335 項 Awesome Math →", "Browse all 335 Awesome Math →"))}</a>
          </div>
        </aside>
      `;

      const fab = shadow.getElementById("mhFab");
      const bd = shadow.getElementById("mhBackdrop");
      const cl = shadow.getElementById("mhClose");
      const inp = shadow.getElementById("mhSearch");

      if (fab) fab.onclick = () => { state.open = true; render(); };
      if (bd) bd.onclick = () => { state.open = false; render(); };
      if (cl) cl.onclick = () => { state.open = false; render(); };
      if (inp) {
        inp.oninput = () => {
          state.q = inp.value;
          const pos = inp.selectionStart;
          render();
          const nextInp = shadow.getElementById("mhSearch");
          if (nextInp) { nextInp.focus(); nextInp.setSelectionRange(pos, pos); }
        };
      }
      shadow.querySelectorAll("[data-sub]").forEach((b) => {
        b.onclick = () => { state.sub = b.getAttribute("data-sub"); render(); };
      });
      shadow.querySelectorAll("[data-type]").forEach((b) => {
        b.onclick = () => { state.type = b.getAttribute("data-type"); render(); };
      });
    }

    render();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount);
  } else {
    mount();
  }
})();
