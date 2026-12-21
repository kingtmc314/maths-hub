/* ==========================================================================
   Maths Learning Hub — Unified Single-Page Application Controller (app.js)
   Unifies:
   - Awesome Math taxonomy + 26 bundled interactive labs (no DSE silo, no drills)
   - Multi-tab live interactive Workbench (runs bundled ./apps/<slug>/ in-page)
   - Merged Usage Guides, Comparison Table, FAQ, Screenshots, QR & Deck PPTX
   ========================================================================== */
(function () {
  "use strict";

  const CATALOG = window.MATHS_HUB_CATALOG;
  if (!CATALOG) {
    console.error("MATHS_HUB_CATALOG not loaded.");
    return;
  }

  const DOMAINS = CATALOG.domains || [];
  const RESOURCES = CATALOG.resources || [];
  const META = CATALOG.meta || {};
  const RESOURCE_BY_ID = new Map(RESOURCES.map((r) => [r.id, r]));
  const DOMAIN_BY_ID = new Map(DOMAINS.map((d) => [d.id, d]));

  // All interactive launchable tools (26 bundled local labs + Desmos + GeoGebra)
  const LAUNCHABLE_TOOLS = RESOURCES.filter((r) => r.embeddable);

  // Resource types metadata
  const RESOURCE_TYPES = [
    { id: "all", zh: "全部類型", en: "All Types" },
    { id: "interactive", zh: "頁內互動實驗室", en: "Interactive Labs", isLab: true },
    { id: "video", zh: "影片課程", en: "Video Courses" },
    { id: "textbook", zh: "電子教材與書目", en: "Textbooks" },
    { id: "notes", zh: "課程講義", en: "Course Notes" },
    { id: "platform", zh: "自學平台", en: "Platforms" },
    { id: "software", zh: "數學軟件與 AI", en: "Software & AI" },
    { id: "reference", zh: "百科與參考", en: "Reference" },
    { id: "community", zh: "期刊與社群", en: "Journals & Q&A" },
  ];

  const TYPE_LABEL_MAP = new Map(RESOURCE_TYPES.map((t) => [t.id, t]));

  // ── Persistent State ──
  const state = {
    lang: localStorage.getItem("mlh-lang") === "en" ? "en" : "zh",
    theme: localStorage.getItem("mlh-theme") || "light",
    view: "atlas", // "atlas" | "workbench" | "guide"
    domain: "all", // "all" or domain.id
    sub: "all", // "all" or subId within current domain
    type: "all", // "all" or resource.type
    search: "",
    bookmarksOnly: false,
    density: localStorage.getItem("mlh-density") || "rich", // "rich" | "compact"
    page: 1,
    pageSize: 18,
    showAllOnPage: false,

    // Workbench multi-tab state
    openTabs: [], // array of tool ids
    activeTabId: null,
    wbInspectorOpen: false,
    wbRailCollapsed: false,
    wbRailFilter: "",

    // Guide & Deck view state
    guideSubtab: "gallery", // "gallery" | "compare" | "faq" | "deck"
    guideDomain: "all",
    guidePage: 1,
    guidePageSize: 12,

    // Saved bookmarks
    saved: new Set(loadSaved()),
    deckDownloadHref: META.deckFile || "assets/deck/maths-hub-tools-guide.pptx",
  };

  function loadSaved() {
    try {
      const raw = JSON.parse(localStorage.getItem("mlh-saved") || "[]");
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }

  function persistSaved() {
    try {
      localStorage.setItem("mlh-saved", JSON.stringify(Array.from(state.saved)));
    } catch {}
    updateSavedBadge();
  }

  function t(zh, en) {
    return state.lang === "en" ? en : zh;
  }

  function esc(str) {
    return String(str == null ? "" : str).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[c]);
  }

  // ── KaTeX helper ──
  function renderMath(rootEl) {
    if (!rootEl || typeof window.renderMathInElement !== "function") return;
    try {
      window.renderMathInElement(rootEl, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "\\(", right: "\\)", display: false },
        ],
        throwOnError: false,
      });
    } catch {}
  }

  // Apply bilingual data-zh / data-en inside extracted guide.html markup
  function applyGuideBilingual(rootEl) {
    if (!rootEl) return;
    const attr = state.lang === "en" ? "data-en" : "data-zh";
    rootEl.querySelectorAll("[data-zh][data-en]").forEach((el) => {
      if (el.children.length === 0) {
        const val = el.getAttribute(attr);
        if (val !== null) el.textContent = val;
      }
    });
    renderMath(rootEl);
  }

  // Global helper for FAQ accordion preserved from legacy guide.html
  window.toggleFaq = function (qEl) {
    const item = qEl && qEl.closest(".faq-item");
    if (item) item.classList.toggle("open");
  };

  // ── DOM References ──
  const dom = {
    brandHomeBtn: document.getElementById("brandHomeBtn"),
    modeTabs: document.querySelectorAll(".mode-tab"),
    wbOpenCount: document.getElementById("wbOpenCount"),
    globalSearchWrap: document.getElementById("globalSearchWrap"),
    globalSearchInput: document.getElementById("globalSearchInput"),
    searchClearBtn: document.getElementById("searchClearBtn"),
    bookmarkFilterBtn: document.getElementById("bookmarkFilterBtn"),
    savedCountBadge: document.getElementById("savedCountBadge"),
    themeToggleBtn: document.getElementById("themeToggleBtn"),
    langToggleBtn: document.getElementById("langToggleBtn"),
    langToggleLabel: document.getElementById("langToggleLabel"),

    viewAtlas: document.getElementById("view-atlas"),
    viewWorkbench: document.getElementById("view-workbench"),
    viewGuide: document.getElementById("view-guide"),

    domainRail: document.getElementById("domainRail"),
    mobileDomainStrip: document.getElementById("mobileDomainStrip"),
    atlasMain: document.getElementById("atlasMain"),

    workbenchShell: document.getElementById("workbenchShell"),
    wbRailFilter: document.getElementById("wbRailFilter"),
    wbRailGroups: document.getElementById("wbRailGroups"),
    wbToggleRailBtn: document.getElementById("wbToggleRailBtn"),
    wbTabsStrip: document.getElementById("wbTabsStrip"),
    wbInspectorBtn: document.getElementById("wbInspectorBtn"),
    wbReloadBtn: document.getElementById("wbReloadBtn"),
    wbFullscreenBtn: document.getElementById("wbFullscreenBtn"),
    wbExternalLink: document.getElementById("wbExternalLink"),
    wbBody: document.getElementById("wbBody"),
    wbFramesWrap: document.getElementById("wbFramesWrap"),
    wbWelcome: document.getElementById("wbWelcome"),
    wbQuickLaunchChips: document.getElementById("wbQuickLaunchChips"),
    wbInspector: document.getElementById("wbInspector"),

    guideShell: document.getElementById("guideShell"),

    drawerBackdrop: document.getElementById("drawerBackdrop"),
    detailDrawer: document.getElementById("detailDrawer"),
    drawerTitle: document.getElementById("drawerTitle"),
    drawerSub: document.getElementById("drawerSub"),
    drawerBody: document.getElementById("drawerBody"),
    drawerActions: document.getElementById("drawerActions"),
    drawerCloseBtn: document.getElementById("drawerCloseBtn"),
  };

  // ── SVG Icon Helper ──
  const ICONS = {
    play: '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>',
    ext: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>',
    book: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>',
    bookmark: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/></svg>',
    bookmarkFilled: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/></svg>',
    download: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    qr: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM18 18h3v3h-3zM14 20h2"/></svg>',
  };

  function domainGlyph(icon) {
    const map = {
      compass: "🧭",
      sigma: "Σ",
      grid: "⊞",
      triangle: "△",
      integral: "∫",
      chart: "◔",
      sliders: "⟁",
      infinity: "∞",
      cpu: "◈",
      terminal: "⌘",
      book: "§",
    };
    return map[icon] || "•";
  }

  // ── Theme & Language Chrome ──
  function applyTheme() {
    document.documentElement.setAttribute("data-theme", state.theme);
    localStorage.setItem("mlh-theme", state.theme);
  }

  function applyStaticI18n() {
    document.documentElement.lang = state.lang === "en" ? "en" : "zh-HK";
    document.title = t(
      "Maths Learning Hub | 統一數學知識體系與互動實驗室",
      "Maths Learning Hub | Unified Mathematics Atlas & Interactive Labs"
    );
    dom.langToggleLabel.textContent = state.lang === "en" ? "繁中" : "EN";

    document.querySelectorAll("[data-i18n-zh][data-i18n-en]").forEach((el) => {
      el.textContent = el.getAttribute(state.lang === "en" ? "data-i18n-en" : "data-i18n-zh");
    });
    document.querySelectorAll("[data-placeholder-zh][data-placeholder-en]").forEach((el) => {
      el.setAttribute(
        "placeholder",
        el.getAttribute(state.lang === "en" ? "data-placeholder-en" : "data-placeholder-zh")
      );
    });
  }

  function updateSavedBadge() {
    const n = state.saved.size;
    dom.savedCountBadge.textContent = String(n);
    dom.savedCountBadge.classList.toggle("visible", n > 0);
    dom.bookmarkFilterBtn.classList.toggle("active", state.bookmarksOnly);
  }

  // ── View Switching ──
  function setView(nextView, opts = {}) {
    state.view = nextView;
    document.body.classList.toggle("workbench-active", nextView === "workbench");

    dom.modeTabs.forEach((btn) => {
      const active = btn.dataset.view === nextView;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });

    dom.viewAtlas.classList.toggle("active", nextView === "atlas");
    dom.viewWorkbench.classList.toggle("active", nextView === "workbench");
    dom.viewGuide.classList.toggle("active", nextView === "guide");

    if (nextView === "atlas") {
      renderAtlas();
    } else if (nextView === "workbench") {
      renderWorkbenchRail();
      renderWorkbenchTabs();
      renderWorkbenchInspector();
      if (!opts.skipAutoOpen && state.openTabs.length === 0) {
        renderWorkbenchQuickChips();
      }
    } else if (nextView === "guide") {
      renderGuideView();
    }

    if (!opts.skipHash) syncHash();
  }

  // ── Filtering & Ordering Logic (Atlas) ──
  function getFilteredResources() {
    const q = state.search.trim().toLowerCase();

    return RESOURCES.filter((item) => {
      if (state.bookmarksOnly && !state.saved.has(item.id)) return false;
      if (state.domain !== "all" && item.domain !== state.domain) return false;
      if (state.domain !== "all" && state.sub !== "all" && item.sub !== state.sub) return false;
      if (state.type !== "all") {
        if (state.type === "interactive") {
          if (!item.embeddable) return false;
        } else if (item.type !== state.type) {
          return false;
        }
      }
      if (q) {
        const hay = [
          item.zh,
          item.en,
          item.desc_zh,
          item.desc_en,
          item.sub_zh,
          item.sub_en,
          item.host,
          ...(item.tags_zh || []),
          ...(item.tags_en || []),
          ...(item.points_zh || []),
          ...(item.points_en || []),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => {
      // Integrated priority: bundled interactive labs & embeddable tools first within their domain,
      // then featured curated resources, then alphabetical awesome-math items
      const rank = (x) =>
        x.origin === "bundled" ? 0 : x.origin === "featured-tool" ? 1 : x.featured ? 2 : 3;
      const ra = rank(a);
      const rb = rank(b);
      if (ra !== rb) return ra - rb;
      return 0;
    });
  }

  // ── Render Left Domain Rail & Mobile Strip ──
  function renderDomainRail() {
    const totalCount = RESOURCES.length;
    const totalLabs = LAUNCHABLE_TOOLS.length;

    let railHtml = `
      <div class="rail-heading">
        <span>${t("數學學科分類", "Taxonomy")}</span>
        <span style="font-family:var(--font-mono)">${totalCount}</span>
      </div>
      <button type="button" class="rail-item ${state.domain === "all" ? "active" : ""}" data-domain="all">
        <span class="rail-item-left">
          <span aria-hidden="true">◎</span>
          <span class="rail-item-label">${t("全部領域總覽", "All Domains")}</span>
        </span>
        <span class="rail-counts">
          <span class="rail-lab-dot" title="${t("頁內互動工具數", "In-page interactive tools")}">${totalLabs}</span>
          <span class="rail-total">${totalCount}</span>
        </span>
      </button>
      <div class="rail-divider"></div>
    `;

    let mobileHtml = `
      <button type="button" class="mobile-domain-pill ${state.domain === "all" ? "active" : ""}" data-domain="all">
        ${t("全部", "All")} (${totalCount})
      </button>
    `;

    DOMAINS.forEach((d) => {
      const active = state.domain === d.id;
      const labCount = RESOURCES.filter((r) => r.domain === d.id && r.embeddable).length;
      railHtml += `
        <button type="button" class="rail-item ${active ? "active" : ""}" data-domain="${esc(d.id)}" title="${esc(t(d.zh, d.en))}">
          <span class="rail-item-left">
            <span aria-hidden="true" style="width:16px;text-align:center;opacity:.8">${domainGlyph(d.icon)}</span>
            <span class="rail-item-label">${esc(t(d.short_zh, d.short_en))}</span>
          </span>
          <span class="rail-counts">
            ${labCount > 0 ? `<span class="rail-lab-dot" title="${labCount} ${t("個頁內互動實驗室", "interactive labs")}">${labCount}</span>` : ""}
            <span class="rail-total">${d.count}</span>
          </span>
        </button>
      `;
      mobileHtml += `
        <button type="button" class="mobile-domain-pill ${active ? "active" : ""}" data-domain="${esc(d.id)}">
          ${esc(t(d.short_zh, d.short_en))} (${d.count})
        </button>
      `;
    });

    railHtml += `
      <div class="rail-divider"></div>
      <div class="rail-footnote">
        ${t(
          "綠色數字標示該領域內建、可直接在頁內開啟操作的互動實驗室數量（共 26 個自家工具＋Desmos／GeoGebra，已排除無限刷題工具）。",
          "Teal badges indicate in-page interactive labs directly embedded in each domain (26 bundled labs + Desmos/GeoGebra; infinite drillers excluded)."
        )}
      </div>
    `;

    dom.domainRail.innerHTML = railHtml;
    dom.mobileDomainStrip.innerHTML = mobileHtml;
  }

  // ── Render Atlas Main Content ──
  function renderAtlas() {
    renderDomainRail();
    dom.atlasMain.classList.toggle("compact-mode", state.density === "compact");

    const filtered = getFilteredResources();
    const activeDom = state.domain === "all" ? null : DOMAIN_BY_ID.get(state.domain);

    // Pagination calculation
    const total = filtered.length;
    const effectivePageSize = state.showAllOnPage ? Math.max(total, 1) : state.pageSize;
    const totalPages = Math.max(1, Math.ceil(total / effectivePageSize));
    if (state.page > totalPages) state.page = 1;
    const startIdx = (state.page - 1) * effectivePageSize;
    const pageItems = filtered.slice(startIdx, startIdx + effectivePageSize);

    let html = "";

    // Intro Editorial Banner on default All-Domains view when not searching
    if (!activeDom && !state.search.trim() && !state.bookmarksOnly && state.page === 1) {
      html += `
        <section class="atlas-hero">
          <div>
            <div class="atlas-hero-kicker">${t("UNIFIED MATHEMATICS ATLAS · 單頁統整版", "UNIFIED MATHEMATICS ATLAS · SINGLE-PAGE EDITION")}</div>
            <h1>${t("一站式數學知識體系與互動實驗室", "One Unified Mathematics Atlas &amp; Interactive Studio")}</h1>
            <p>${t(
              "參照 GitHub Awesome Math 的嚴謹學科脈絡，將原有 26 個自家開發的非刷題互動實驗室直接融入對應數學領域（不再獨立成區），並與 350+ 國際頂尖公開課、電子教材、名校筆記、使用指南及簡報全部統整於此單一網頁。",
              "Structured along the Awesome Math disciplinary taxonomy, all 26 self-built non-drilling interactive labs are natively bundled inside their matching mathematical domains—unified with 350+ global courses, textbooks, lecture notes, guides and screenshots in one single page."
            )}</p>
          </div>
          <div class="atlas-hero-metrics">
            <div class="metric-box">
              <span class="metric-num">${META.totalResources || RESOURCES.length}</span>
              <span class="metric-label">${t("整合資源總數", "Unified Resources")}</span>
            </div>
            <div class="metric-box">
              <span class="metric-num is-lab">${LAUNCHABLE_TOOLS.length}</span>
              <span class="metric-label">${t("頁內互動實驗室", "In-Page Labs")}</span>
            </div>
            <div class="metric-box">
              <span class="metric-num">${DOMAINS.length}</span>
              <span class="metric-label">${t("數學學科分頁", "Math Domains")}</span>
            </div>
          </div>
        </section>
      `;
    }

    // Domain Header
    if (activeDom) {
      const domLabCount = RESOURCES.filter((r) => r.domain === activeDom.id && r.embeddable).length;
      html += `
        <div class="domain-header">
          <div class="domain-title-wrap">
            <h1>${esc(t(activeDom.zh, activeDom.en))}</h1>
            <p>${esc(t(activeDom.desc_zh, activeDom.desc_en))}</p>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-shrink:0">
            ${
              domLabCount > 0
                ? `<span class="badge badge-lab">${domLabCount} ${t("個頁內互動實驗室", "In-Page Labs")}</span>`
                : ""
            }
            <span class="badge badge-domain">${activeDom.count} ${t("項資源", "Resources")}</span>
          </div>
        </div>
      `;
    } else if (state.search.trim() || state.bookmarksOnly) {
      html += `
        <div class="domain-header">
          <div class="domain-title-wrap">
            <h2>${
              state.bookmarksOnly
                ? t("我的數學書籤收藏", "Saved Bookmarks")
                : t(`搜尋結果：「${state.search.trim()}」`, `Search Results: "${state.search.trim()}"`)
            }</h2>
            <p>${t(`共找到 ${total} 項符合的資源`, `Found ${total} matching resources`)}</p>
          </div>
          <button type="button" class="btn-secondary-sm" id="resetFiltersBtn">${t("重設篩選", "Reset Filters")}</button>
        </div>
      `;
    }

    // Sub-category Tabs (inside specific domain) + Resource Type Filter Strip
    html += `<div class="controls-bar">`;
    if (activeDom) {
      const subsMap = new Map();
      RESOURCES.filter((r) => r.domain === activeDom.id).forEach((r) => {
        if (!subsMap.has(r.sub)) {
          subsMap.set(r.sub, { id: r.sub, zh: r.sub_zh, en: r.sub_en, count: 0 });
        }
        subsMap.get(r.sub).count++;
      });
      if (subsMap.size > 1) {
        html += `<div class="subtab-row" role="tablist" aria-label="Subcategories">`;
        html += `
          <button type="button" class="subtab-pill ${state.sub === "all" ? "active" : ""}" data-sub="all">
            ${t("全部子分類", "All Subtopics")} <span class="pill-count">${activeDom.count}</span>
          </button>
        `;
        subsMap.forEach((s) => {
          html += `
            <button type="button" class="subtab-pill ${state.sub === s.id ? "active" : ""}" data-sub="${esc(s.id)}">
              ${esc(t(s.zh, s.en))} <span class="pill-count">${s.count}</span>
            </button>
          `;
        });
        html += `</div>`;
      }
    }

    // Type Filters & Density Toggle
    html += `
      <div class="filter-strip">
        <div class="type-filters" role="group" aria-label="Resource type filter">
          ${RESOURCE_TYPES.map(
            (rt) => `
            <button type="button" class="type-chip ${rt.isLab ? "lab-chip" : ""} ${state.type === rt.id ? "active" : ""}" data-type="${rt.id}">
              ${esc(t(rt.zh, rt.en))}
            </button>
          `
          ).join("")}
        </div>
        <div class="result-meta">
          <span>${t(`第 ${startIdx + 1}–${Math.min(startIdx + pageItems.length, total)} 項，共 ${total} 項`, `Showing ${total ? startIdx + 1 : 0}–${Math.min(startIdx + pageItems.length, total)} of ${total}`)}</span>
          <div class="density-toggle" role="group" aria-label="View density">
            <button type="button" class="density-btn ${state.density === "rich" ? "active" : ""}" data-density="rich">${t("標準", "Rich")}</button>
            <button type="button" class="density-btn ${state.density === "compact" ? "active" : ""}" data-density="compact">${t("精簡", "Compact")}</button>
          </div>
        </div>
      </div>
    </div>`;

    // Render Items Grouped Cleanly by Subtopic (or Domain when in All view)
    if (pageItems.length === 0) {
      html += `
        <div class="empty-state">
          <h3>${t("找不到符合條件的資源", "No matching resources found")}</h3>
          <p>${t("請嘗試更改關鍵字、切換學科分類或清除類型篩選。", "Try adjusting your search query, domain tab, or type filter.")}</p>
          <button type="button" class="btn-primary-solid" id="emptyResetBtn" style="margin-top:12px">${t("顯示全部資源", "Show All Resources")}</button>
        </div>
      `;
    } else {
      // Group items preserving order
      const groups = [];
      const groupIndex = new Map();
      pageItems.forEach((item) => {
        const gKey = activeDom ? item.sub : `${item.domain}::${item.sub}`;
        if (!groupIndex.has(gKey)) {
          const domObj = DOMAIN_BY_ID.get(item.domain);
          const gTitle = activeDom
            ? t(item.sub_zh, item.sub_en)
            : `${t(domObj ? domObj.short_zh : "", domObj ? domObj.short_en : "")} · ${t(item.sub_zh, item.sub_en)}`;
          groupIndex.set(gKey, groups.length);
          groups.push({ key: gKey, title: gTitle, labs: [], rows: [] });
        }
        const g = groups[groupIndex.get(gKey)];
        if (item.origin === "bundled" || item.origin === "featured-tool") {
          g.labs.push(item);
        } else {
          g.rows.push(item);
        }
      });

      groups.forEach((g) => {
        const gTotal = g.labs.length + g.rows.length;
        html += `
          <section class="sub-section">
            <div class="sub-section-head">
              <h3 class="sub-section-title">${esc(g.title)}</h3>
              <span class="sub-section-count">${gTotal}</span>
            </div>
        `;
        if (g.labs.length > 0) {
          html += `<div class="labs-grid">${g.labs.map(renderLabCard).join("")}</div>`;
        }
        if (g.rows.length > 0) {
          html += `<div class="curated-list" ${g.labs.length > 0 ? 'style="margin-top:14px"' : ""}>${g.rows.map(renderResourceRow).join("")}</div>`;
        }
        html += `</section>`;
      });
    }

    // Pagination Footer
    if (total > state.pageSize) {
      html += renderPaginationBar(state.page, totalPages, total, state.showAllOnPage, "atlas");
    }

    dom.atlasMain.innerHTML = html;
    renderMath(dom.atlasMain);
  }

  function renderLabCard(item) {
    const isSaved = state.saved.has(item.id);
    const title = t(item.zh, item.en);
    const altTitle = state.lang === "en" ? item.zh : item.en;
    const desc = t(item.desc_zh, item.desc_en);
    const domObj = DOMAIN_BY_ID.get(item.domain);

    const badgeText =
      item.origin === "bundled"
        ? t("頁內互動實驗室", "Built-in Interactive Lab")
        : item.embeddable
        ? t("支援頁內開啟", "Embeddable Tool")
        : t("常用數學軟件", "Math Software");

    const shotHtml = item.shot
      ? `
        <div class="lab-card-thumb" data-action="${item.embeddable ? "launch" : "inspect"}" data-id="${esc(item.id)}">
          <img src="${esc(item.shot)}" alt="${esc(title)}" loading="lazy" />
          <div class="lab-card-overlay">
            <span class="thumb-launch-pill">${item.embeddable ? ICONS.play + " " + t("頁內直接操作", "Run in Workbench") : ICONS.book + " " + t("查看詳解", "View Guide")}</span>
          </div>
        </div>
      `
      : "";

    const primaryAction = item.embeddable
      ? `<button type="button" class="btn-lab-launch" data-action="launch" data-id="${esc(item.id)}">${ICONS.play}<span>${t("頁內啟動", "Open in Page")}</span></button>`
      : `<a href="${esc(item.url)}" target="_blank" rel="noopener" class="btn-lab-launch" style="background:var(--accent)">${ICONS.ext}<span>${t("前往網站", "Visit Site")}</span></a>`;

    return `
      <article class="lab-card" data-resource-id="${esc(item.id)}">
        ${shotHtml}
        <div class="lab-card-body">
          <div class="lab-card-top">
            <div class="lab-badges">
              <span class="badge ${item.embeddable ? "badge-lab" : "badge-type"}">${esc(badgeText)}</span>
              ${domObj ? `<span class="badge badge-domain">${esc(t(domObj.short_zh, domObj.short_en))}</span>` : ""}
            </div>
            <button type="button" class="bookmark-btn ${isSaved ? "saved" : ""}" data-action="bookmark" data-id="${esc(item.id)}" aria-label="${t("收藏書籤", "Toggle bookmark")}">
              ${isSaved ? ICONS.bookmarkFilled : ICONS.bookmark}
            </button>
          </div>
          <h4 class="lab-card-title">${esc(title)}</h4>
          ${altTitle && altTitle !== title ? `<div class="lab-card-sub">${esc(altTitle)}</div>` : ""}
          <p class="lab-card-desc">${esc(desc)}</p>
          ${item.formula ? `<div class="lab-formula">${item.formula}</div>` : ""}
          <div class="lab-card-foot">
            ${primaryAction}
            <button type="button" class="btn-secondary-sm" data-action="inspect" data-id="${esc(item.id)}" title="${t("使用說明、公式與 QR Code", "Usage guide, formulas & QR")}">
              ${ICONS.book}<span>${t("說明 / QR", "Guide")}</span>
            </button>
          </div>
        </div>
      </article>
    `;
  }

  function renderResourceRow(item) {
    const isSaved = state.saved.has(item.id);
    const title = t(item.zh, item.en);
    const desc = t(item.desc_zh, item.desc_en);
    const typeMeta = TYPE_LABEL_MAP.get(item.type);
    const typeLabel = typeMeta ? t(typeMeta.zh, typeMeta.en) : item.type;

    return `
      <article class="resource-row ${item.featured ? "is-featured" : ""}" data-resource-id="${esc(item.id)}">
        <div class="resource-row-main">
          <div class="resource-row-top">
            <a href="${esc(item.url)}" target="_blank" rel="noopener" class="resource-row-title">
              <span>${esc(title)}</span>
              ${ICONS.ext}
            </a>
            ${item.featured ? `<span class="badge badge-ref">${t("精選", "Featured")}</span>` : ""}
            <span class="badge badge-type">${esc(typeLabel)}</span>
            <span class="resource-row-host">${esc(item.host)}</span>
          </div>
          <p class="resource-row-desc">${esc(desc)}</p>
        </div>
        <div class="resource-row-actions">
          <button type="button" class="bookmark-btn ${isSaved ? "saved" : ""}" data-action="bookmark" data-id="${esc(item.id)}" aria-label="${t("收藏書籤", "Toggle bookmark")}">
            ${isSaved ? ICONS.bookmarkFilled : ICONS.bookmark}
          </button>
        </div>
      </article>
    `;
  }

  function renderPaginationBar(currentPage, totalPages, totalItems, showAll, scope) {
    const pages = [];
    const maxButtons = 7;
    let start = Math.max(1, currentPage - 2);
    let end = Math.min(totalPages, start + maxButtons - 1);
    if (end - start < maxButtons - 1) start = Math.max(1, end - maxButtons + 1);
    for (let i = start; i <= end; i++) pages.push(i);

    return `
      <nav class="pagination-bar" aria-label="Pagination">
        <div class="pagination-info">
          ${showAll ? t(`已顯示全部 ${totalItems} 項`, `Showing all ${totalItems} items`) : t(`第 ${currentPage} / ${totalPages} 頁（共 ${totalItems} 項）`, `Page ${currentPage} of ${totalPages} (${totalItems} items)`)}
        </div>
        <div class="pagination-controls">
          ${
            !showAll
              ? `
            <button type="button" class="page-btn" data-page-scope="${scope}" data-page="${currentPage - 1}" ${currentPage <= 1 ? "disabled" : ""}>‹ ${t("上一頁", "Prev")}</button>
            ${start > 1 ? `<button type="button" class="page-btn" data-page-scope="${scope}" data-page="1">1</button><span style="padding:0 4px;color:var(--ink-muted)">…</span>` : ""}
            ${pages
              .map(
                (p) =>
                  `<button type="button" class="page-btn ${p === currentPage ? "active" : ""}" data-page-scope="${scope}" data-page="${p}">${p}</button>`
              )
              .join("")}
            ${end < totalPages ? `<span style="padding:0 4px;color:var(--ink-muted)">…</span><button type="button" class="page-btn" data-page-scope="${scope}" data-page="${totalPages}">${totalPages}</button>` : ""}
            <button type="button" class="page-btn" data-page-scope="${scope}" data-page="${currentPage + 1}" ${currentPage >= totalPages ? "disabled" : ""}>${t("下一頁", "Next")} ›</button>
          `
              : ""
          }
          ${
            scope === "atlas"
              ? `<button type="button" class="page-btn" data-action="toggle-show-all">${showAll ? t("恢復分頁顯示", "Paginate") : t("展開本類全部", "Show All")}</button>`
              : ""
          }
        </div>
      </nav>
    `;
  }

  // ==========================================================================
  // VIEW 2: MULTI-TAB LIVE INTERACTIVE WORKBENCH
  // ==========================================================================
  function renderWorkbenchRail() {
    const q = state.wbRailFilter.trim().toLowerCase();
    let html = "";

    DOMAINS.forEach((d) => {
      const tools = LAUNCHABLE_TOOLS.filter((r) => {
        if (r.domain !== d.id) return false;
        if (!q) return true;
        return (r.zh + " " + r.en + " " + r.desc_zh).toLowerCase().includes(q);
      });
      if (!tools.length) return;
      html += `<div class="wb-group-title">${esc(t(d.short_zh, d.short_en))} (${tools.length})</div>`;
      tools.forEach((tool) => {
        const isActive = state.activeTabId === tool.id;
        const isOpen = state.openTabs.includes(tool.id);
        html += `
          <button type="button" class="wb-tool-btn ${isActive ? "active" : ""}" data-wb-open="${esc(tool.id)}">
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(t(tool.zh, tool.en))}</span>
            ${isOpen ? '<span class="wb-open-dot" title="已開啟"></span>' : ""}
          </button>
        `;
      });
    });

    if (!html) {
      html = `<p style="padding:14px 10px;font-size:.8rem;color:var(--ink-muted)">${t("找不到符合的互動工具", "No matching labs")}</p>`;
    }
    dom.wbRailGroups.innerHTML = html;
  }

  function renderWorkbenchQuickChips() {
    const picks = [
      "dse-math-hub",
      "linear-programming",
      "linear-algebra-lab",
      "curve-analyzer",
      "conic-sections",
      "trigonometry-2d-3d",
      "circle-geometry",
      "dualcalc",
      "desmos",
      "geogebra",
    ]
      .map((id) => RESOURCE_BY_ID.get(id))
      .filter(Boolean);

    dom.wbQuickLaunchChips.innerHTML = picks
      .map(
        (tool) => `
        <button type="button" class="btn-secondary-sm" data-wb-open="${esc(tool.id)}">
          ${ICONS.play} <span>${esc(t(tool.zh, tool.en))}</span>
        </button>
      `
      )
      .join("");
  }

  function openInWorkbench(toolId, opts = {}) {
    const tool = RESOURCE_BY_ID.get(toolId);
    if (!tool || !tool.embeddable) return;

    if (!state.openTabs.includes(toolId)) {
      state.openTabs.push(toolId);
      createIframeSlot(tool);
    }
    state.activeTabId = toolId;

    // Show active frame slot, hide others
    dom.wbWelcome.style.display = "none";
    dom.wbFramesWrap.querySelectorAll(".wb-frame-slot").forEach((slot) => {
      slot.classList.toggle("active", slot.dataset.toolId === toolId);
    });

    dom.wbExternalLink.href = tool.launchUrl;
    dom.wbOpenCount.textContent = String(LAUNCHABLE_TOOLS.length);

    if (opts.openInspector !== undefined) {
      state.wbInspectorOpen = opts.openInspector;
    }
    dom.wbBody.classList.toggle("inspector-open", state.wbInspectorOpen);
    dom.wbInspectorBtn.classList.toggle("active", state.wbInspectorOpen);

    // Close mobile rail after picking a tool
    dom.workbenchShell.classList.remove("mobile-rail-open");

    if (state.view !== "workbench") {
      setView("workbench", { skipHash: true, skipAutoOpen: true });
    } else {
      renderWorkbenchRail();
      renderWorkbenchTabs();
      renderWorkbenchInspector();
    }
    if (!opts.skipHash) syncHash();
  }

  function createIframeSlot(tool) {
    const slot = document.createElement("div");
    slot.className = "wb-frame-slot";
    slot.dataset.toolId = tool.id;

    const loader = document.createElement("div");
    loader.className = "wb-loading-bar";

    const iframe = document.createElement("iframe");
    iframe.src = tool.launchUrl;
    iframe.title = t(tool.zh, tool.en);
    iframe.setAttribute("allow", "fullscreen; clipboard-read; clipboard-write");
    iframe.addEventListener("load", () => {
      loader.remove();
    });

    slot.appendChild(loader);
    slot.appendChild(iframe);
    dom.wbFramesWrap.appendChild(slot);
  }

  function closeWorkbenchTab(toolId) {
    const idx = state.openTabs.indexOf(toolId);
    if (idx === -1) return;
    state.openTabs.splice(idx, 1);

    const slot = dom.wbFramesWrap.querySelector(`.wb-frame-slot[data-tool-id="${CSS.escape(toolId)}"]`);
    if (slot) slot.remove();

    if (state.activeTabId === toolId) {
      const next = state.openTabs[Math.max(0, idx - 1)] || null;
      state.activeTabId = next;
      if (next) {
        openInWorkbench(next);
        return;
      } else {
        dom.wbWelcome.style.display = "flex";
        dom.wbExternalLink.href = "#";
        renderWorkbenchQuickChips();
      }
    }
    renderWorkbenchRail();
    renderWorkbenchTabs();
    renderWorkbenchInspector();
    syncHash();
  }

  function renderWorkbenchTabs() {
    if (state.openTabs.length === 0) {
      dom.wbTabsStrip.innerHTML = `<span style="font-size:.8rem;color:var(--ink-muted);padding-left:6px">${t("尚未開啟實驗室 — 請從左側點選", "No open labs yet — choose one from the rail")}</span>`;
      return;
    }
    dom.wbTabsStrip.innerHTML = state.openTabs
      .map((id) => {
        const tool = RESOURCE_BY_ID.get(id);
        if (!tool) return "";
        const active = id === state.activeTabId;
        return `
          <div class="wb-tab ${active ? "active" : ""}" role="tab" aria-selected="${active}" data-wb-switch="${esc(id)}">
            <span class="wb-tab-label">${esc(t(tool.zh, tool.en))}</span>
            <button type="button" class="wb-tab-close" data-wb-close="${esc(id)}" aria-label="Close tab">×</button>
          </div>
        `;
      })
      .join("");
  }

  function renderWorkbenchInspector() {
    const tool = state.activeTabId ? RESOURCE_BY_ID.get(state.activeTabId) : null;
    if (!tool) {
      dom.wbInspector.innerHTML = `<p style="color:var(--ink-muted);font-size:.84rem">${t("開啟任意互動實驗室後，此處會顯示對應的使用說明、數學公式與 QR Code。", "Open any interactive lab to view its usage guide, formulas and QR code here.")}</p>`;
      return;
    }
    dom.wbInspector.innerHTML = buildToolGuideBodyHtml(tool);
    applyGuideBilingual(dom.wbInspector);
  }

  function buildToolGuideBodyHtml(tool) {
    const title = t(tool.zh, tool.en);
    const desc = t(tool.desc_zh, tool.desc_en);
    const points = state.lang === "en" ? tool.points_en : tool.points_zh;
    const domObj = DOMAIN_BY_ID.get(tool.domain);

    let html = `
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px">
        ${domObj ? `<span class="badge badge-domain">${esc(t(domObj.zh, domObj.en))}</span>` : ""}
        ${tool.origin === "bundled" ? `<span class="badge badge-lab">${t("已整合內建", "Bundled Locally")}</span>` : ""}
      </div>
      <h3 style="font-family:var(--font-serif);font-size:1.15rem;margin:0 0 6px">${esc(title)}</h3>
      <p style="margin:0 0 12px;font-size:.86rem;color:var(--ink-secondary)">${esc(desc)}</p>
    `;

    if (tool.formula) {
      html += `<div class="lab-formula" style="margin-bottom:12px">${tool.formula}</div>`;
    }

    if (points && points.length) {
      html += `<ul style="margin:0 0 14px;padding-left:18px;font-size:.84rem;color:var(--ink-secondary)">${points
        .map((p) => `<li style="margin-bottom:4px">${esc(p)}</li>`)
        .join("")}</ul>`;
    }

    if (tool.qr || tool.shot) {
      html += `<div class="deck-qr-row" style="margin-bottom:14px">`;
      if (tool.qr) {
        html += `<img src="${esc(tool.qr)}" alt="QR Code for ${esc(title)}" loading="lazy" />`;
      }
      html += `
        <div style="min-width:0;font-size:.78rem;color:var(--ink-secondary)">
          <strong style="display:block;color:var(--ink);margin-bottom:3px">${t("快速存取與來源", "Quick Access &amp; Source")}</strong>
          ${tool.localPath ? `<div>${t("內建路徑：", "Local App: ")}<code>${esc(tool.localPath)}</code></div>` : ""}
          ${tool.repo ? `<div>GitHub: <a href="https://github.com/${esc(tool.repo)}" target="_blank" rel="noopener" style="color:var(--accent)">${esc(tool.repo)}</a></div>` : ""}
          <div>${t("原站網址：", "Original URL: ")}<a href="${esc(tool.url)}" target="_blank" rel="noopener" style="color:var(--accent);word-break:break-all">${esc(tool.host || tool.url)}</a></div>
        </div>
      </div>`;
    }

    if (tool.guideHtml) {
      html += `<div class="guide-prose" style="border-top:1px solid var(--border);padding-top:14px">${tool.guideHtml}</div>`;
    }

    return html;
  }

  // ==========================================================================
  // VIEW 3: UNIFIED GUIDE, DECK, COMPARISON & FAQ
  // ==========================================================================
  function renderGuideView() {
    const featuredAndBundled = RESOURCES.filter(
      (r) => r.origin === "bundled" || r.origin === "featured-tool"
    );

    const subtabs = [
      { id: "gallery", zh: `工具指南、截圖與 QR (${featuredAndBundled.length})`, en: `Tools Guide, Shots & QR (${featuredAndBundled.length})` },
      { id: "compare", zh: "第三方數學軟件比較表", en: "Software Comparison Table" },
      { id: "faq", zh: "常見問題 FAQ", en: "Frequently Asked Questions" },
      { id: "deck", zh: "簡報下載與收錄說明", en: "PPTX Deck & Scope Notes" },
    ];

    let html = `
      <div class="guide-header-card">
        <div>
          <h1>${t("使用指南、截圖畫廊與工具簡報", "Complete Usage Guide, Screenshots &amp; Deck")}</h1>
          <p>${t(
            "原本分散於 guide.html 與 deck.html 的操作教學、數學公式、實際介面截圖、QR Code、軟件比較表、FAQ 與 PowerPoint 簡報，現已全數統整至此單一視圖。",
            "Everything previously split across guide.html and deck.html—step-by-step guides, KaTeX formulas, screenshots, QR codes, software comparisons, FAQ and PowerPoint deck—is now unified here."
          )}</p>
        </div>
        <div class="guide-deck-actions">
          <a class="btn-primary-solid" href="${esc(state.deckDownloadHref)}" download>
            ${ICONS.download}
            <span>${t("下載 PowerPoint 簡報", "Download PowerPoint Deck")}</span>
          </a>
        </div>
      </div>

      <div class="guide-subtabs" role="tablist">
        ${subtabs
          .map(
            (st) => `
          <button type="button" class="subtab-pill ${state.guideSubtab === st.id ? "active" : ""}" data-guide-subtab="${st.id}">
            ${esc(t(st.zh, st.en))}
          </button>
        `
          )
          .join("")}
      </div>
    `;

    if (state.guideSubtab === "gallery") {
      // Domain filter pills for gallery
      const domainIdsWithTools = DOMAINS.filter((d) =>
        featuredAndBundled.some((r) => r.domain === d.id)
      );
      const list = featuredAndBundled.filter(
        (r) => state.guideDomain === "all" || r.domain === state.guideDomain
      );
      const totalPages = Math.max(1, Math.ceil(list.length / state.guidePageSize));
      if (state.guidePage > totalPages) state.guidePage = 1;
      const start = (state.guidePage - 1) * state.guidePageSize;
      const slice = list.slice(start, start + state.guidePageSize);

      html += `
        <div class="subtab-row" style="margin-bottom:18px">
          <button type="button" class="subtab-pill ${state.guideDomain === "all" ? "active" : ""}" data-guide-domain="all">
            ${t("全部學科", "All Domains")} <span class="pill-count">${featuredAndBundled.length}</span>
          </button>
          ${domainIdsWithTools
            .map((d) => {
              const cnt = featuredAndBundled.filter((r) => r.domain === d.id).length;
              return `
                <button type="button" class="subtab-pill ${state.guideDomain === d.id ? "active" : ""}" data-guide-domain="${esc(d.id)}">
                  ${esc(t(d.short_zh, d.short_en))} <span class="pill-count">${cnt}</span>
                </button>
              `;
            })
            .join("")}
        </div>
        <div class="deck-cards-grid">
          ${slice.map(renderDeckCard).join("")}
        </div>
      `;

      if (list.length > state.guidePageSize) {
        html += renderPaginationBar(state.guidePage, totalPages, list.length, false, "guide");
      }
    } else if (state.guideSubtab === "compare") {
      html += `
        <div class="guide-prose" style="background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-lg);padding:24px 26px">
          ${CATALOG.otherComparisonHtml || `<p>${t("比較表載入中。", "Comparison table unavailable.")}</p>`}
        </div>
      `;
    } else if (state.guideSubtab === "faq") {
      html += `
        <div class="guide-prose" style="background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-lg);padding:24px 26px">
          ${CATALOG.faqHtml || `<p>${t("暫無常見問題。", "No FAQ available.")}</p>`}
        </div>
      `;
    } else if (state.guideSubtab === "deck") {
      const excluded = META.excludedDrillTools || [];
      html += `
        <div style="display:grid;gap:18px">
          <div style="background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-lg);padding:24px 26px">
            <h2 style="font-family:var(--font-serif);margin:0 0 8px">${t("整合收錄與系統架構說明", "Unified Architecture &amp; Curation Scope")}</h2>
            <p style="color:var(--ink-secondary);margin:0 0 14px">${t(
              "本網站已將原本獨立的 26 個自家數學互動工具從各自 GitHub 倉庫重新編譯並打包進本專案的 apps/ 目錄下，並依 Awesome Math 學科分類體系直接置於對應數學分支（代數、線性代數、幾何與三角、微積分、概率與統計、最佳化、入門學習），同時保留 PowerPoint 工具簡報下載及所有舊網址自動重導。",
              "All 26 self-built non-drilling interactive tools have been compiled from their standalone GitHub repositories into this repository's apps/ directory and organized natively inside the Awesome Math disciplinary taxonomy, with full backward-compatible redirects for guide.html and deck.html."
            )}</p>
            <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:12px">
              <a class="btn-primary-solid" href="${esc(state.deckDownloadHref)}" download>${ICONS.download} ${t("下載 PowerPoint 簡報 (.pptx)", "Download PowerPoint Deck (.pptx)")}</a>
              <a class="btn-secondary-sm" href="guide.md" target="_blank" rel="noopener">${ICONS.book} ${t("檢視 Markdown 原檔 (guide.md)", "View guide.md")}</a>
              <a class="btn-secondary-sm" href="https://github.com/rossant/awesome-math" target="_blank" rel="noopener">${ICONS.ext} rossant/awesome-math</a>
            </div>
          </div>

          <div class="exclusion-banner" style="margin-top:0">
            <strong>${t("依條件排除的無限做題／刷題工具：", "Excluded Infinite-Drilling Tools (per specification):")}</strong>
            <ul style="margin:8px 0 0;padding-left:20px">
              ${excluded
                .map(
                  (e) =>
                    `<li style="margin-bottom:4px"><strong>${esc(t(e.zh, e.en))}</strong> — ${esc(t(e.reason_zh, e.reason_en))}</li>`
                )
                .join("")}
            </ul>
          </div>
        </div>
      `;
    }

    dom.guideShell.innerHTML = html;
    applyGuideBilingual(dom.guideShell);
  }

  function renderDeckCard(tool) {
    const title = t(tool.zh, tool.en);
    const desc = t(tool.desc_zh, tool.desc_en);
    const domObj = DOMAIN_BY_ID.get(tool.domain);

    return `
      <article class="deck-card">
        ${
          tool.shot
            ? `<div class="deck-card-shot"><img src="${esc(tool.shot)}" alt="${esc(title)}" loading="lazy" /></div>`
            : ""
        }
        <div class="deck-card-content">
          <div class="lab-badges">
            <span class="badge ${tool.embeddable ? "badge-lab" : "badge-type"}">${tool.origin === "bundled" ? t("內建實驗室", "Bundled Lab") : t("外部軟件", "Software")}</span>
            ${domObj ? `<span class="badge badge-domain">${esc(t(domObj.short_zh, domObj.short_en))}</span>` : ""}
          </div>
          <h3 style="font-family:var(--font-serif);font-size:1.05rem;margin:0">${esc(title)}</h3>
          <p style="margin:0;font-size:.83rem;color:var(--ink-secondary)">${esc(desc)}</p>
          ${tool.formula ? `<div class="lab-formula">${tool.formula}</div>` : ""}
          ${
            tool.qr
              ? `
            <div class="deck-qr-row">
              <img src="${esc(tool.qr)}" alt="QR ${esc(title)}" loading="lazy" />
              <div style="font-size:.76rem;color:var(--ink-muted);min-width:0">
                <div style="color:var(--ink);font-weight:600;margin-bottom:2px">${t("掃描 QR 立即開啟", "Scan QR to Open")}</div>
                <div style="font-family:var(--font-mono);word-break:break-all">${esc(tool.host || tool.url)}</div>
              </div>
            </div>
          `
              : ""
          }
          <div style="margin-top:auto;padding-top:10px;border-top:1px solid var(--border);display:flex;gap:8px">
            ${
              tool.embeddable
                ? `<button type="button" class="btn-lab-launch" data-action="launch" data-id="${esc(tool.id)}">${ICONS.play} ${t("頁內啟動", "Open in Workbench")}</button>`
                : `<a href="${esc(tool.url)}" target="_blank" rel="noopener" class="btn-lab-launch" style="background:var(--accent)">${ICONS.ext} ${t("開啟網站", "Visit Site")}</a>`
            }
            <button type="button" class="btn-secondary-sm" data-action="inspect" data-id="${esc(tool.id)}">${ICONS.book} ${t("完整指南", "Full Guide")}</button>
          </div>
        </div>
      </article>
    `;
  }

  // ==========================================================================
  // SLIDE-OVER RESOURCE DETAIL DRAWER
  // ==========================================================================
  function openDetailDrawer(toolId) {
    const tool = RESOURCE_BY_ID.get(toolId);
    if (!tool) return;

    dom.drawerTitle.textContent = t(tool.zh, tool.en);
    dom.drawerSub.textContent = state.lang === "en" ? tool.zh : tool.en;

    let bodyHtml = "";
    if (tool.shot) {
      bodyHtml += `
        <div style="border:1px solid var(--border);border-radius:var(--radius-md);overflow:hidden;background:var(--bg-subtle)">
          <img src="${esc(tool.shot)}" alt="${esc(t(tool.zh, tool.en))}" style="width:100%;max-height:240px;object-fit:contain" />
        </div>
      `;
    }
    bodyHtml += buildToolGuideBodyHtml(tool);
    dom.drawerBody.innerHTML = bodyHtml;
    applyGuideBilingual(dom.drawerBody);

    dom.drawerActions.innerHTML = `
      ${
        tool.embeddable
          ? `<button type="button" class="btn-lab-launch" data-action="launch-from-drawer" data-id="${esc(tool.id)}">${ICONS.play} ${t("在互動工作台開啟", "Launch in Live Workbench")}</button>`
          : `<a href="${esc(tool.url)}" target="_blank" rel="noopener" class="btn-lab-launch" style="background:var(--accent)">${ICONS.ext} ${t("開啟外部資源", "Open Resource")}</a>`
      }
      <a href="${esc(tool.launchUrl)}" target="_blank" rel="noopener" class="btn-secondary-sm">${ICONS.ext} ${t("新分頁開啟", "New Tab")}</a>
    `;

    dom.drawerBackdrop.classList.add("open");
    dom.detailDrawer.classList.add("open");
  }

  function closeDetailDrawer() {
    dom.drawerBackdrop.classList.remove("open");
    dom.detailDrawer.classList.remove("open");
  }

  // ==========================================================================
  // URL HASH ROUTING & DEEP LINKS
  // ==========================================================================
  function syncHash() {
    let next = "";
    if (state.view === "workbench" && state.activeTabId) {
      next = "#lab=" + encodeURIComponent(state.activeTabId);
    } else if (state.view === "workbench") {
      next = "#view=workbench";
    } else if (state.view === "guide") {
      next = state.guideSubtab === "gallery" ? "#view=guide" : "#view=" + state.guideSubtab;
    } else if (state.domain !== "all") {
      next = "#domain=" + encodeURIComponent(state.domain);
    }
    if (next && location.hash !== next) {
      history.replaceState(null, "", next);
    } else if (!next && location.hash) {
      history.replaceState(null, "", location.pathname + location.search);
    }
  }

  function applyHashRoute() {
    const raw = (location.hash || "").replace(/^#/, "");
    if (!raw) {
      setView("atlas", { skipHash: true });
      return;
    }
    const params = new URLSearchParams(raw);
    const lab = params.get("lab");
    const tool = params.get("tool");
    const domain = params.get("domain");
    const view = params.get("view");

    if (lab && RESOURCE_BY_ID.has(lab)) {
      openInWorkbench(lab, { skipHash: true });
      return;
    }
    if (domain && (domain === "all" || DOMAIN_BY_ID.has(domain))) {
      state.domain = domain;
      state.sub = "all";
      state.page = 1;
      setView("atlas", { skipHash: true });
      return;
    }
    if (view === "workbench") {
      setView("workbench", { skipHash: true });
      return;
    }
    if (view === "guide" || view === "deck" || view === "faq" || view === "compare") {
      state.guideSubtab = view === "guide" ? "gallery" : view;
      setView("guide", { skipHash: true });
      return;
    }
    if (tool && RESOURCE_BY_ID.has(tool)) {
      const target = RESOURCE_BY_ID.get(tool);
      state.domain = target.domain;
      setView("atlas", { skipHash: true });
      openDetailDrawer(tool);
      return;
    }
    // Legacy direct anchor fallback (e.g. #core, #m2, #resources, #other)
    const legacyAnchorMap = {
      resources: "start-here",
      core: "algebra",
      m2: "calculus-analysis",
      other: "software-tools",
    };
    if (legacyAnchorMap[raw]) {
      state.domain = legacyAnchorMap[raw];
      setView("atlas", { skipHash: true });
      return;
    }
    setView("atlas", { skipHash: true });
  }

  // Refresh deck download link with manifest version if online
  function refreshDeckManifest() {
    fetch("assets/deck/deck-manifest.json?v=" + Date.now(), { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((m) => {
        if (m && m.file && m.version) {
          state.deckDownloadHref = m.file + "?v=" + encodeURIComponent(m.version);
          if (state.view === "guide") renderGuideView();
        }
      })
      .catch(() => {});
  }

  // ==========================================================================
  // EVENT BINDING
  // ==========================================================================
  function bindEvents() {
    // Brand reset
    dom.brandHomeBtn.addEventListener("click", () => {
      state.domain = "all";
      state.sub = "all";
      state.type = "all";
      state.search = "";
      state.bookmarksOnly = false;
      state.page = 1;
      dom.globalSearchInput.value = "";
      dom.globalSearchWrap.classList.remove("has-value");
      updateSavedBadge();
      setView("atlas");
    });

    // Primary mode switcher
    dom.modeTabs.forEach((btn) => {
      btn.addEventListener("click", () => setView(btn.dataset.view));
    });

    // Global live search
    let searchTimer = null;
    dom.globalSearchInput.addEventListener("input", () => {
      const val = dom.globalSearchInput.value;
      dom.globalSearchWrap.classList.toggle("has-value", val.length > 0);
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.search = val;
        state.page = 1;
        if (state.view !== "atlas") {
          setView("atlas");
        } else {
          renderAtlas();
        }
      }, 120);
    });

    dom.searchClearBtn.addEventListener("click", () => {
      dom.globalSearchInput.value = "";
      dom.globalSearchWrap.classList.remove("has-value");
      state.search = "";
      state.page = 1;
      renderAtlas();
      dom.globalSearchInput.focus();
    });

    // Bookmarks filter toggle
    dom.bookmarkFilterBtn.addEventListener("click", () => {
      state.bookmarksOnly = !state.bookmarksOnly;
      state.page = 1;
      updateSavedBadge();
      if (state.view !== "atlas") {
        setView("atlas");
      } else {
        renderAtlas();
      }
    });

    // Theme toggle
    dom.themeToggleBtn.addEventListener("click", () => {
      state.theme = state.theme === "dark" ? "light" : "dark";
      applyTheme();
    });

    // Bilingual toggle
    dom.langToggleBtn.addEventListener("click", () => {
      state.lang = state.lang === "en" ? "zh" : "en";
      localStorage.setItem("mlh-lang", state.lang);
      applyStaticI18n();
      if (state.view === "atlas") renderAtlas();
      if (state.view === "workbench") {
        renderWorkbenchRail();
        renderWorkbenchTabs();
        renderWorkbenchInspector();
        renderWorkbenchQuickChips();
      }
      if (state.view === "guide") renderGuideView();
    });

    // Domain Rail & Mobile Strip click delegation
    [dom.domainRail, dom.mobileDomainStrip].forEach((container) => {
      container.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-domain]");
        if (!btn) return;
        state.domain = btn.dataset.domain;
        state.sub = "all";
        state.page = 1;
        state.showAllOnPage = false;
        renderAtlas();
        syncHash();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });

    // Global delegated clicks inside Atlas, Guide & Drawer
    document.addEventListener("click", (e) => {
      const subBtn = e.target.closest("[data-sub]");
      if (subBtn) {
        state.sub = subBtn.dataset.sub;
        state.page = 1;
        renderAtlas();
        return;
      }

      const typeBtn = e.target.closest("[data-type]");
      if (typeBtn) {
        state.type = typeBtn.dataset.type;
        state.page = 1;
        renderAtlas();
        return;
      }

      const densityBtn = e.target.closest("[data-density]");
      if (densityBtn) {
        state.density = densityBtn.dataset.density;
        localStorage.setItem("mlh-density", state.density);
        renderAtlas();
        return;
      }

      const pageBtn = e.target.closest("[data-page]");
      if (pageBtn && !pageBtn.disabled) {
        const p = Number(pageBtn.dataset.page);
        if (pageBtn.dataset.pageScope === "guide") {
          state.guidePage = p;
          renderGuideView();
        } else {
          state.page = p;
          renderAtlas();
        }
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }

      const showAllBtn = e.target.closest('[data-action="toggle-show-all"]');
      if (showAllBtn) {
        state.showAllOnPage = !state.showAllOnPage;
        state.page = 1;
        renderAtlas();
        return;
      }

      if (e.target.closest("#resetFiltersBtn, #emptyResetBtn")) {
        state.domain = "all";
        state.sub = "all";
        state.type = "all";
        state.search = "";
        state.bookmarksOnly = false;
        state.page = 1;
        dom.globalSearchInput.value = "";
        dom.globalSearchWrap.classList.remove("has-value");
        updateSavedBadge();
        renderAtlas();
        syncHash();
        return;
      }

      const guideSubBtn = e.target.closest("[data-guide-subtab]");
      if (guideSubBtn) {
        state.guideSubtab = guideSubBtn.dataset.guideSubtab;
        renderGuideView();
        syncHash();
        return;
      }

      const guideDomBtn = e.target.closest("[data-guide-domain]");
      if (guideDomBtn) {
        state.guideDomain = guideDomBtn.dataset.guideDomain;
        state.guidePage = 1;
        renderGuideView();
        return;
      }

      const actionEl = e.target.closest("[data-action]");
      if (actionEl) {
        const act = actionEl.dataset.action;
        const id = actionEl.dataset.id;
        if (act === "launch" && id) {
          openInWorkbench(id);
          return;
        }
        if (act === "launch-from-drawer" && id) {
          closeDetailDrawer();
          openInWorkbench(id);
          return;
        }
        if (act === "inspect" && id) {
          openDetailDrawer(id);
          return;
        }
        if (act === "bookmark" && id) {
          if (state.saved.has(id)) state.saved.delete(id);
          else state.saved.add(id);
          persistSaved();
          if (state.view === "atlas") renderAtlas();
          return;
        }
      }

      // Workbench rail / quick launch / tab switches
      const wbOpen = e.target.closest("[data-wb-open]");
      if (wbOpen) {
        openInWorkbench(wbOpen.dataset.wbOpen);
        return;
      }

      const wbClose = e.target.closest("[data-wb-close]");
      if (wbClose) {
        e.stopPropagation();
        closeWorkbenchTab(wbClose.dataset.wbClose);
        return;
      }

      const wbSwitch = e.target.closest("[data-wb-switch]");
      if (wbSwitch) {
        openInWorkbench(wbSwitch.dataset.wbSwitch);
        return;
      }
    });

    // Workbench controls
    dom.wbRailFilter.addEventListener("input", () => {
      state.wbRailFilter = dom.wbRailFilter.value;
      renderWorkbenchRail();
    });

    dom.wbToggleRailBtn.addEventListener("click", () => {
      if (window.innerWidth <= 1080) {
        dom.workbenchShell.classList.toggle("mobile-rail-open");
      } else {
        state.wbRailCollapsed = !state.wbRailCollapsed;
        dom.workbenchShell.classList.toggle("rail-collapsed", state.wbRailCollapsed);
      }
    });

    dom.wbInspectorBtn.addEventListener("click", () => {
      state.wbInspectorOpen = !state.wbInspectorOpen;
      dom.wbBody.classList.toggle("inspector-open", state.wbInspectorOpen);
      dom.wbInspectorBtn.classList.toggle("active", state.wbInspectorOpen);
      if (state.wbInspectorOpen) renderWorkbenchInspector();
    });

    dom.wbReloadBtn.addEventListener("click", () => {
      if (!state.activeTabId) return;
      const iframe = dom.wbFramesWrap.querySelector(
        `.wb-frame-slot[data-tool-id="${CSS.escape(state.activeTabId)}"] iframe`
      );
      if (iframe) iframe.src = iframe.src;
    });

    dom.wbFullscreenBtn.addEventListener("click", () => {
      const target = document.getElementById("wbStage");
      if (!document.fullscreenElement && target && target.requestFullscreen) {
        target.requestFullscreen().catch(() => {});
      } else if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    });

    // Drawer close
    dom.drawerBackdrop.addEventListener("click", closeDetailDrawer);
    dom.drawerCloseBtn.addEventListener("click", closeDetailDrawer);

    // Keyboard shortcuts
    document.addEventListener("keydown", (e) => {
      if ((e.key === "/" || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")) &&
          !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) {
        e.preventDefault();
        dom.globalSearchInput.focus();
        dom.globalSearchInput.select();
      } else if (e.key === "Escape") {
        if (dom.detailDrawer.classList.contains("open")) {
          closeDetailDrawer();
        }
      }
    });

    window.addEventListener("hashchange", applyHashRoute);
  }

  // ── Init ──
  function init() {
    applyTheme();
    applyStaticI18n();
    updateSavedBadge();
    dom.wbOpenCount.textContent = String(LAUNCHABLE_TOOLS.length);
    bindEvents();
    renderWorkbenchQuickChips();
    applyHashRoute();
    refreshDeckManifest();

    // Ensure KaTeX runs once defer scripts finish loading
    window.addEventListener("load", () => {
      renderMath(dom.atlasMain);
      renderMath(dom.guideShell);
      renderMath(dom.wbInspector);
      renderMath(dom.drawerBody);
    });
  }

  init();
})();
