/* ==========================================================================
   Maths Learning Hub — Unified Single-Page Application Controller (app.js)
   Unifies:
   - Awesome Math taxonomy + 26 bundled interactive labs + 3 original-URL practice portals
   - Clear M0 (Core) vs M2 (Extended) curriculum separation & filtering
   - Multi-tab live interactive Workbench with side-by-side Guide & Awesome Math Inspector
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

  const RESOURCE_TYPES = [
    { id: "all", zh: "全部類型", en: "All Types" },
    { id: "interactive", zh: "頁內互動實驗室", en: "Interactive Labs", isLab: true },
    { id: "video", zh: "影片課程", en: "Video Courses" },
    { id: "textbook", zh: "電子教材與書目", en: "Textbooks" },
    { id: "notes", zh: "課程講義", en: "Course Notes" },
    { id: "platform", zh: "自學與練習平台", en: "Platforms" },
    { id: "software", zh: "數學軟件與 AI", en: "Software & AI" },
    { id: "reference", zh: "百科與參考", en: "Reference" },
    { id: "community", zh: "期刊與社群", en: "Journals & Q&A" },
  ];

  const TRACK_FILTERS = [
    { id: "all", zh: "全部範圍", en: "All Tracks", cls: "" },
    { id: "M0", zh: "M0 必修", en: "M0 Core", cls: "t-m0" },
    { id: "M2", zh: "M2 延伸", en: "M2 Extended", cls: "t-m2" },
    { id: "Global", zh: "國際進階 (Awesome Math)", en: "Global (Awesome Math)", cls: "t-global" },
  ];

  const TYPE_LABEL_MAP = new Map(RESOURCE_TYPES.map((t) => [t.id, t]));

  const state = {
    lang: localStorage.getItem("mlh-lang") === "en" ? "en" : "zh",
    theme: localStorage.getItem("mlh-theme") || "light",
    view: "atlas",
    domain: "all",
    track: "all", // "all" | "M0" | "M2" | "Global"
    sub: "all",
    type: "all",
    search: "",
    bookmarksOnly: false,
    density: localStorage.getItem("mlh-density") || "rich",
    page: 1,
    pageSize: 18,
    showAllOnPage: false,

    // Workbench multi-tab state
    openTabs: [],
    activeTabId: null,
    wbInspectorOpen: false,
    wbInspectorTab: "guide", // "guide" | "awesome"
    wbAmSub: "all",
    wbAmType: "all",
    wbAmQuery: "",
    wbRailCollapsed: false,
    wbRailFilter: "",
    wbTrack: "all", // "all" | "M0" | "M2"

    // Guide & Deck view state
    guideSubtab: "gallery",
    guideDomain: "all",
    guidePage: 1,
    guidePageSize: 12,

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

  function matchesTrack(item, track) {
    if (track === "all") return true;
    if (track === "M0") return item.track === "M0" || item.track === "M0+M2";
    if (track === "M2") return item.track === "M2" || item.track === "M0+M2";
    if (track === "Global") return item.track === "Global";
    return true;
  }

  function renderTrackBadge(item) {
    if (item.track === "M0") return `<span class="badge badge-m0">${t("M0 必修", "M0 Core")}</span>`;
    if (item.track === "M2") return `<span class="badge badge-m2">${t("M2 延伸", "M2 Extended")}</span>`;
    if (item.track === "M0+M2") return `<span class="badge badge-m0m2">M0 · M2</span>`;
    return "";
  }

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

  window.toggleFaq = function (qEl) {
    const item = qEl && qEl.closest(".faq-item");
    if (item) item.classList.toggle("open");
  };

  const dom = {
    brandHomeBtn: document.getElementById("brandHomeBtn"),
    modeTabs: document.querySelectorAll(".mode-tab"),
    practiceMenuWrap: document.getElementById("practiceMenuWrap"),
    practiceMenuBtn: document.getElementById("practiceMenuBtn"),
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
    wbTrackStrip: document.getElementById("wbTrackStrip"),
    wbRailGroups: document.getElementById("wbRailGroups"),
    wbToggleRailBtn: document.getElementById("wbToggleRailBtn"),
    wbTabsStrip: document.getElementById("wbTabsStrip"),
    wbAwesomeBtn: document.getElementById("wbAwesomeBtn"),
    wbAwesomeCount: document.getElementById("wbAwesomeCount"),
    wbInspectorBtn: document.getElementById("wbInspectorBtn"),
    awesomeTabCount: document.getElementById("awesomeTabCount"),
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

  const ICONS = {
    play: '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>',
    ext: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>',
    book: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>',
    bookmark: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/></svg>',
    bookmarkFilled: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/></svg>',
    download: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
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

  function syncModeTabs() {
    const activeTabView =
      state.view === "atlas" && state.track === "Global" ? "awesome" : state.view;
    dom.modeTabs.forEach((btn) => {
      const active = btn.dataset.view === activeTabView;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });
  }

  function setView(nextView, opts = {}) {
    if (nextView === "awesome") {
      state.track = "Global";
      if (!opts.keepDomain) {
        state.domain = "all";
        state.sub = "all";
      }
      state.type = "all";
      state.bookmarksOnly = false;
      state.page = 1;
      nextView = "atlas";
    } else if (nextView === "atlas" && !opts.keepTrack && state.track === "Global") {
      state.track = "all";
      state.sub = "all";
      state.page = 1;
    }

    state.view = nextView;
    document.body.classList.toggle("workbench-active", nextView === "workbench");
    syncModeTabs();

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

  function getFilteredResources() {
    const q = state.search.trim().toLowerCase();

    return RESOURCES.filter((item) => {
      if (state.bookmarksOnly && !state.saved.has(item.id)) return false;
      if (!matchesTrack(item, state.track)) return false;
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
          item.track,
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
      const rank = (x) =>
        x.origin === "bundled"
          ? x.track === "M2"
            ? 1
            : 0
          : x.origin === "external-practice"
          ? 2
          : x.origin === "featured-tool"
          ? 3
          : x.featured
          ? 4
          : 5;
      const ra = rank(a);
      const rb = rank(b);
      if (ra !== rb) return ra - rb;
      return 0;
    });
  }

  function renderDomainRail() {
    const trackScoped = RESOURCES.filter((r) => matchesTrack(r, state.track));
    const totalCount = trackScoped.length;
    const totalLabs = trackScoped.filter((r) => r.embeddable).length;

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
          ${totalLabs > 0 ? `<span class="rail-lab-dot" title="${t("頁內互動工具數", "In-page interactive tools")}">${totalLabs}</span>` : ""}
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
      const dItems = trackScoped.filter((r) => r.domain === d.id);
      if (state.track !== "all" && dItems.length === 0) return;
      const active = state.domain === d.id;
      const labCount = dItems.filter((r) => r.embeddable).length;
      railHtml += `
        <button type="button" class="rail-item ${active ? "active" : ""}" data-domain="${esc(d.id)}" title="${esc(t(d.zh, d.en))}">
          <span class="rail-item-left">
            <span aria-hidden="true" style="width:16px;text-align:center;opacity:.8">${domainGlyph(d.icon)}</span>
            <span class="rail-item-label">${esc(t(d.short_zh, d.short_en))}</span>
          </span>
          <span class="rail-counts">
            ${labCount > 0 ? `<span class="rail-lab-dot" title="${labCount} ${t("個頁內互動實驗室", "interactive labs")}">${labCount}</span>` : ""}
            <span class="rail-total">${dItems.length}</span>
          </span>
        </button>
      `;
      mobileHtml += `
        <button type="button" class="mobile-domain-pill ${active ? "active" : ""}" data-domain="${esc(d.id)}">
          ${esc(t(d.short_zh, d.short_en))} (${dItems.length})
        </button>
      `;
    });

    const preservedPractice = (META.preservedExternalPractice || []).filter((item) => {
      if (state.track === "M0") return item.track === "M0";
      if (state.track === "M2") return item.track === "M2";
      return true;
    });
    if (preservedPractice.length > 0) {
      railHtml += `
        <div class="rail-divider"></div>
        <div class="rail-heading">
          <span>${t("原址練習／刷題", "External Practice")}</span>
          <span style="font-family:var(--font-mono)">${preservedPractice.length}</span>
        </div>
      `;
      preservedPractice.forEach((item) => {
        const pillClass = item.track === "M2" ? "p-m2" : "p-m0";
        railHtml += `
          <a class="rail-ext-item" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer" title="${esc(t(item.zh, item.en))} — ${esc(item.url)}">
            <span class="rail-ext-label">${esc(t(item.zh, item.en))}</span>
            <span class="rail-ext-meta">
              <span class="practice-track-pill ${pillClass}">${esc(item.track)}</span>
              <span aria-hidden="true">↗</span>
            </span>
          </a>
        `;
      });
    }

    railHtml += `
      <div class="rail-divider"></div>
      <div class="rail-footnote">
        ${t(
          "可按上方「M0 必修／M2 延伸／國際進階」快速切換修讀範圍；綠色數字代表該領域可直接在頁內互動操作的實驗室數量。三個原址練習平台已列於導覽列，點擊直接開啟原站。",
          "Use the M0 Core / M2 Extended / Global bar to filter by syllabus. Teal badges indicate in-page interactive labs; the 3 external practice portals are linked directly in navigation."
        )}
      </div>
    `;

    dom.domainRail.innerHTML = railHtml;
    dom.mobileDomainStrip.innerHTML = mobileHtml;
  }

  function renderAtlas() {
    renderDomainRail();
    dom.atlasMain.classList.toggle("compact-mode", state.density === "compact");

    const filtered = getFilteredResources();
    const activeDom = state.domain === "all" ? null : DOMAIN_BY_ID.get(state.domain);

    const total = filtered.length;
    const effectivePageSize = state.showAllOnPage ? Math.max(total, 1) : state.pageSize;
    const totalPages = Math.max(1, Math.ceil(total / effectivePageSize));
    if (state.page > totalPages) state.page = 1;
    const startIdx = (state.page - 1) * effectivePageSize;
    const pageItems = filtered.slice(startIdx, startIdx + effectivePageSize);

    let html = "";

    const awesomeTotal = RESOURCES.filter((r) => r.origin === "awesome-math").length;
    if (dom.awesomeTabCount) dom.awesomeTabCount.textContent = String(awesomeTotal);

    if (!activeDom && !state.search.trim() && !state.bookmarksOnly && state.track === "all" && state.page === 1) {
      html += `
        <section class="atlas-hero">
          <div>
            <div class="atlas-hero-kicker">${t("UNIFIED MATHEMATICS ATLAS · 教科書級單頁統整版", "UNIFIED MATHEMATICS ATLAS · SINGLE-PAGE TEXTBOOK STUDIO")}</div>
            <h1>${t("一站式數學知識體系與互動實驗室", "One Unified Mathematics Atlas &amp; Interactive Studio")}</h1>
            <p>${t(
              "參照 GitHub Awesome Math 的嚴謹學科脈絡，清楚區分 M0 必修與 M2 延伸，將 26 個升級版互動實驗室直接融入對應數學領域（同時內嵌該課題的 Awesome Math 延伸資源），保留 3 個練習平台原址，全部統整於此單一網頁。",
              "Structured along the Awesome Math taxonomy with clear M0 Core vs M2 Extended tracks: all 26 interactive labs sit natively inside their matching math domains with built-in Awesome Math shelves, alongside 3 preserved original-URL practice portals."
            )}</p>
          </div>
          <div class="atlas-hero-metrics">
            <div class="metric-box">
              <span class="metric-num">${META.totalResources || RESOURCES.length}</span>
              <span class="metric-label">${t("整合資源總數", "Unified Resources")}</span>
            </div>
            <button type="button" class="metric-box" data-hero-jump="workbench" title="${t("進入頁內互動實驗工作台", "Open Live Workbench")}">
              <span class="metric-num is-lab">${LAUNCHABLE_TOOLS.length}</span>
              <span class="metric-label">${t("頁內互動實驗室", "In-Page Labs")}</span>
            </button>
            <button type="button" class="metric-box" data-hero-jump="awesome" title="${t("瀏覽全部 335 項 Awesome Math 國際數學資源", "Browse all 335 Awesome Math resources")}">
              <span class="metric-num is-awesome">${awesomeTotal}</span>
              <span class="metric-label">Awesome Math</span>
            </button>
            <div class="metric-box">
              <span class="metric-num">${DOMAINS.length}</span>
              <span class="metric-label">${t("數學學科分頁", "Math Domains")}</span>
            </div>
          </div>
        </section>
      `;
    } else if (!activeDom && !state.search.trim() && !state.bookmarksOnly && state.track === "Global" && state.page === 1) {
      html += `
        <section class="atlas-hero is-awesome">
          <div>
            <div class="atlas-hero-kicker">${t("AWESOME MATH CURATED LIBRARY · 國際數學延伸資源庫", "AWESOME MATH CURATED LIBRARY · GLOBAL REFERENCE INDEX")}</div>
            <h1>${t("Awesome Math 國際數學精選資源庫", "Awesome Math Curated Resources")}</h1>
            <p>${t(
              "完整收錄 rossant/awesome-math 335 項免費高質數學資源，按 11 大數學領域與 7 大類型（影片課、電子教材、名校講義、互動平台、軟件 AI、參考百科、社群）即時篩選；同時已按課題直接內嵌於每個互動實驗室右下角「📚 Awesome Math」抽屜及工作台側欄。",
              "All 335 curated resources from rossant/awesome-math organised across 11 math domains and 7 resource types (videos, textbooks, lecture notes, interactive platforms, software/AI, references & communities)—also embedded directly inside every lab's 📚 Awesome Math drawer and Workbench sidebar."
            )}</p>
          </div>
          <div class="atlas-hero-metrics">
            <div class="metric-box">
              <span class="metric-num is-lab">${awesomeTotal}</span>
              <span class="metric-label">${t("Awesome 資源", "Awesome Items")}</span>
            </div>
            <div class="metric-box">
              <span class="metric-num">${DOMAINS.length}</span>
              <span class="metric-label">${t("學科分類", "Domains")}</span>
            </div>
            <div class="metric-box">
              <span class="metric-num">217</span>
              <span class="metric-label">${t("免費電子教材", "Textbooks")}</span>
            </div>
            <button type="button" class="metric-box" data-hero-jump="atlas" title="${t("返回全部 372 項整合資源", "Back to all 372 unified resources")}">
              <span class="metric-num is-awesome">372</span>
              <span class="metric-label">${t("返回全部目錄", "All Resources")}</span>
            </button>
          </div>
        </section>
      `;
    }

    if (activeDom) {
      const domItems = RESOURCES.filter((r) => r.domain === activeDom.id && matchesTrack(r, state.track));
      const domLabCount = domItems.filter((r) => r.embeddable).length;
      html += `
        <div class="domain-header">
          <div class="domain-title-wrap">
            <h1>${esc(t(activeDom.zh, activeDom.en))}</h1>
            <p>${esc(t(activeDom.desc_zh, activeDom.desc_en))}</p>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-shrink:0">
            ${domLabCount > 0 ? `<span class="badge badge-lab">${domLabCount} ${t("個頁內互動實驗室", "In-Page Labs")}</span>` : ""}
            <span class="badge badge-domain">${domItems.length} ${t("項資源", "Resources")}</span>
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

    // Track Switcher (M0 / M2 / Global) + Sub-category Tabs + Type Filters
    html += `<div class="controls-bar">`;
    html += `
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px">
        <div class="track-switcher" role="group" aria-label="Curriculum track filter">
          ${TRACK_FILTERS.map(
            (tf) => `
            <button type="button" class="track-btn ${tf.cls} ${state.track === tf.id ? "active" : ""}" data-track="${tf.id}">
              ${esc(t(tf.zh, tf.en))}
            </button>
          `
          ).join("")}
        </div>
        <div class="result-meta">
          <span>${t(`第 ${total ? startIdx + 1 : 0}–${Math.min(startIdx + pageItems.length, total)} 項，共 ${total} 項`, `Showing ${total ? startIdx + 1 : 0}–${Math.min(startIdx + pageItems.length, total)} of ${total}`)}</span>
          <div class="density-toggle" role="group" aria-label="View density">
            <button type="button" class="density-btn ${state.density === "rich" ? "active" : ""}" data-density="rich">${t("標準", "Rich")}</button>
            <button type="button" class="density-btn ${state.density === "compact" ? "active" : ""}" data-density="compact">${t("精簡", "Compact")}</button>
          </div>
        </div>
      </div>
    `;

    if (activeDom) {
      const subsMap = new Map();
      RESOURCES.filter((r) => r.domain === activeDom.id && matchesTrack(r, state.track)).forEach((r) => {
        if (!subsMap.has(r.sub)) {
          subsMap.set(r.sub, { id: r.sub, zh: r.sub_zh, en: r.sub_en, count: 0 });
        }
        subsMap.get(r.sub).count++;
      });
      if (subsMap.size > 1) {
        html += `<div class="subtab-row" role="tablist" aria-label="Subcategories">`;
        html += `
          <button type="button" class="subtab-pill ${state.sub === "all" ? "active" : ""}" data-sub="all">
            ${t("全部子分類", "All Subtopics")} <span class="pill-count">${Array.from(subsMap.values()).reduce((a, b) => a + b.count, 0)}</span>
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
      </div>
    </div>`;

    if (pageItems.length === 0) {
      html += `
        <div class="empty-state">
          <h3>${t("找不到符合條件的資源", "No matching resources found")}</h3>
          <p>${t("請嘗試更改關鍵字、切換 M0/M2 範圍、學科分類或清除類型篩選。", "Try adjusting your search query, M0/M2 track, domain tab, or type filter.")}</p>
          <button type="button" class="btn-primary-solid" id="emptyResetBtn" style="margin-top:12px">${t("顯示全部資源", "Show All Resources")}</button>
        </div>
      `;
    } else {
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
        if (item.origin === "bundled" || item.origin === "featured-tool" || item.origin === "external-practice") {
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

    const originBadge =
      item.origin === "bundled"
        ? `<span class="badge badge-lab">${t("頁內互動實驗室", "Built-in Lab")}</span>`
        : item.origin === "external-practice"
        ? `<span class="badge badge-ext-practice">${t("原址練習平台", "Original Practice Site")}</span>`
        : item.embeddable
        ? `<span class="badge badge-lab">${t("支援頁內開啟", "Embeddable Tool")}</span>`
        : `<span class="badge badge-type">${t("常用數學軟件", "Math Software")}</span>`;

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
      : item.origin === "external-practice"
      ? `<a href="${esc(item.url)}" target="_blank" rel="noopener" class="btn-lab-launch" style="background:var(--ochre)">${ICONS.ext}<span>${t("開啟原址網站", "Open Original Site")}</span></a>`
      : `<a href="${esc(item.url)}" target="_blank" rel="noopener" class="btn-lab-launch" style="background:var(--accent)">${ICONS.ext}<span>${t("前往網站", "Visit Site")}</span></a>`;

    return `
      <article class="lab-card" data-resource-id="${esc(item.id)}">
        ${shotHtml}
        <div class="lab-card-body">
          <div class="lab-card-top">
            <div class="lab-badges">
              ${renderTrackBadge(item)}
              ${originBadge}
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
    if (dom.wbTrackStrip) {
      dom.wbTrackStrip.querySelectorAll("[data-wb-track]").forEach((b) => {
        b.classList.toggle("active", b.dataset.wbTrack === state.wbTrack);
      });
    }

    let html = "";
    DOMAINS.forEach((d) => {
      const tools = LAUNCHABLE_TOOLS.filter((r) => {
        if (r.domain !== d.id) return false;
        if (!matchesTrack(r, state.wbTrack)) return false;
        if (!q) return true;
        return (r.zh + " " + r.en + " " + r.desc_zh + " " + r.track).toLowerCase().includes(q);
      });
      if (!tools.length) return;
      html += `<div class="wb-group-title">${esc(t(d.short_zh, d.short_en))} (${tools.length})</div>`;
      tools.forEach((tool) => {
        const isActive = state.activeTabId === tool.id;
        const isOpen = state.openTabs.includes(tool.id);
        const trTag =
          tool.track === "M0"
            ? '<span style="font-size:10px;font-weight:700;color:#1d4ed8;background:#dbeafe;padding:0 4px;border-radius:4px;flex-shrink:0">M0</span>'
            : tool.track === "M2"
            ? '<span style="font-size:10px;font-weight:700;color:#047857;background:#d1fae5;padding:0 4px;border-radius:4px;flex-shrink:0">M2</span>'
            : "";
        html += `
          <button type="button" class="wb-tool-btn ${isActive ? "active" : ""}" data-wb-open="${esc(tool.id)}">
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(t(tool.zh, tool.en))}</span>
            <span style="display:inline-flex;align-items:center;gap:4px;flex-shrink:0">
              ${trTag}
              ${isOpen ? '<span class="wb-open-dot" title="已開啟"></span>' : ""}
            </span>
          </button>
        `;
      });
    });

    const extPractice = (META.preservedExternalPractice || []).filter((item) => {
      if (state.wbTrack === "M0" && item.track !== "M0") return false;
      if (state.wbTrack === "M2" && item.track !== "M2") return false;
      if (!q) return true;
      return (item.zh + " " + item.en + " " + item.track + " " + item.url).toLowerCase().includes(q);
    });
    if (extPractice.length) {
      html += `<div class="wb-group-title">${t("原址練習／刷題平台", "External Practice Portals")} (${extPractice.length})</div>`;
      extPractice.forEach((item) => {
        const trTag =
          item.track === "M2"
            ? '<span style="font-size:10px;font-weight:700;color:#047857;background:#d1fae5;padding:0 4px;border-radius:4px;flex-shrink:0">M2</span>'
            : '<span style="font-size:10px;font-weight:700;color:#1d4ed8;background:#dbeafe;padding:0 4px;border-radius:4px;flex-shrink:0">M0</span>';
        html += `
          <a class="wb-tool-btn wb-ext-link" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer" title="${esc(t(item.zh, item.en))} — ${esc(item.url)}">
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(t(item.zh, item.en))}</span>
            <span style="display:inline-flex;align-items:center;gap:4px;flex-shrink:0">
              ${trTag}
              <span style="font-family:var(--font-mono);font-size:11px;color:var(--accent)" aria-hidden="true">↗</span>
            </span>
          </a>
        `;
      });
    }

    if (!html) {
      html = `<p style="padding:14px 10px;font-size:.8rem;color:var(--ink-muted)">${t("找不到符合的互動工具", "No matching labs")}</p>`;
    }
    dom.wbRailGroups.innerHTML = html;
  }

  function renderWorkbenchQuickChips() {
    const picks = [
      "dualcalc",
      "dse-math-hub",
      "quadratic-lab",
      "linear-programming",
      "linear-algebra-lab",
      "curve-analyzer",
      "conic-sections",
      "trigonometry-2d-3d",
      "circle-geometry",
      "locus-lab",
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

  function syncWorkbenchInspectorButtons() {
    const tool = state.activeTabId ? RESOURCE_BY_ID.get(state.activeTabId) : null;
    const count = tool ? getMatchedAwesomeForTool(tool).length : RESOURCES.filter((r) => r.origin === "awesome-math").length;
    if (dom.wbAwesomeCount) dom.wbAwesomeCount.textContent = String(count);
    dom.wbBody.classList.toggle("inspector-open", state.wbInspectorOpen);
    dom.wbInspectorBtn.classList.toggle("active", state.wbInspectorOpen && state.wbInspectorTab === "guide");
    if (dom.wbAwesomeBtn) {
      dom.wbAwesomeBtn.classList.toggle("active", state.wbInspectorOpen && state.wbInspectorTab === "awesome");
    }
  }

  function openInWorkbench(toolId, opts = {}) {
    const tool = RESOURCE_BY_ID.get(toolId);
    if (!tool || !tool.embeddable) return;

    if (!state.openTabs.includes(toolId)) {
      state.openTabs.push(toolId);
      createIframeSlot(tool);
    }
    state.activeTabId = toolId;
    state.wbAmSub = "all";
    state.wbAmType = "all";
    state.wbAmQuery = "";

    dom.wbWelcome.style.display = "none";
    dom.wbFramesWrap.querySelectorAll(".wb-frame-slot").forEach((slot) => {
      slot.classList.toggle("active", slot.dataset.toolId === toolId);
    });

    dom.wbExternalLink.href = tool.launchUrl;
    dom.wbOpenCount.textContent = String(LAUNCHABLE_TOOLS.length);

    if (opts.openInspector !== undefined) {
      state.wbInspectorOpen = opts.openInspector;
    }
    if (opts.inspectorTab) {
      state.wbInspectorTab = opts.inspectorTab;
    }
    syncWorkbenchInspectorButtons();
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
    const clearLoader = () => {
      if (loader.parentNode) loader.remove();
    };
    iframe.addEventListener("load", clearLoader);
    setTimeout(clearLoader, 6000);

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

  function getMatchedAwesomeForTool(tool) {
    const domains = tool.amDomains && tool.amDomains.length ? tool.amDomains : [tool.domain];
    const seen = new Set();
    const list = [];
    domains.forEach((did, order) => {
      RESOURCES.forEach((r) => {
        if (r.origin !== "awesome-math" || r.domain !== did || seen.has(r.id)) return;
        seen.add(r.id);
        list.push({ ...r, _order: order });
      });
    });
    list.sort((a, b) => {
      if (a._order !== b._order) return a._order - b._order;
      if (Boolean(a.featured) !== Boolean(b.featured)) return a.featured ? -1 : 1;
      return 0;
    });
    return list;
  }

  function renderWorkbenchInspector() {
    syncWorkbenchInspectorButtons();
    const tool = state.activeTabId ? RESOURCE_BY_ID.get(state.activeTabId) : null;
    if (!tool) {
      dom.wbInspector.innerHTML = `
        <div class="wb-insp-head">
          <span style="font-size:.82rem;font-weight:700;color:var(--ink)">${t("實驗室說明與 Awesome Math", "Lab Guide & Awesome Math")}</span>
          <button type="button" class="wb-insp-close" data-wb-close-inspector title="${t("關閉說明", "Close inspector")}" aria-label="${t("關閉說明", "Close inspector")}">×</button>
        </div>
        <div class="wb-insp-scroll">
          <p style="color:var(--ink-muted);font-size:.84rem">${t("開啟任意互動實驗室後，此處會顯示對應的使用說明、數學公式與 Awesome Math 延伸資源。", "Open any interactive lab to view its usage guide, formulas and topic-matched Awesome Math resources here.")}</p>
        </div>`;
      return;
    }

    const matchedAm = getMatchedAwesomeForTool(tool);
    let html = `
      <div class="wb-insp-head">
        <div class="wb-insp-tabs" role="tablist">
          <button type="button" class="wb-insp-tab ${state.wbInspectorTab === "guide" ? "active" : ""}" data-wb-insp-tab="guide">
            📖 ${t("說明與公式", "Guide & Formula")}
          </button>
          <button type="button" class="wb-insp-tab ${state.wbInspectorTab === "awesome" ? "active" : ""}" data-wb-insp-tab="awesome">
            📚 Awesome Math (${matchedAm.length})
          </button>
        </div>
        <button type="button" class="wb-insp-close" data-wb-close-inspector title="${t("關閉說明並返回實驗室", "Close & return to lab")}" aria-label="${t("關閉說明", "Close inspector")}">×</button>
      </div>
      <div class="wb-insp-scroll">
    `;

    if (state.wbInspectorTab === "guide") {
      html += buildToolGuideBodyHtml(tool);
    } else {
      // Topic-matched categorized & filterable Awesome Math list
      const subs = [];
      const subSeen = new Set();
      matchedAm.forEach((it) => {
        if (!subSeen.has(it.sub)) {
          subSeen.add(it.sub);
          subs.push({ id: it.sub, zh: it.sub_zh, en: it.sub_en });
        }
      });

      const q = state.wbAmQuery.trim().toLowerCase();
      const filteredAm = matchedAm.filter((it) => {
        if (state.wbAmSub !== "all" && it.sub !== state.wbAmSub) return false;
        if (state.wbAmType !== "all" && it.type !== state.wbAmType) return false;
        if (q && !(it.zh + " " + it.en + " " + it.desc_zh + " " + it.desc_en).toLowerCase().includes(q)) return false;
        return true;
      });

      html += `
        <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px">
          <input type="search" id="wbAmSearchInput" value="${esc(state.wbAmQuery)}" placeholder="${t("篩選本課題影片、教材、講義…", "Filter videos, books, notes…")}" style="width:100%;height:32px;padding:0 10px;border:1px solid var(--border-strong);border-radius:7px;background:var(--bg);font-size:.8rem" />
          <div class="subtab-row" style="gap:4px">
            <button type="button" class="subtab-pill ${state.wbAmSub === "all" ? "active" : ""}" data-wb-am-sub="all" style="font-size:.73rem;padding:3px 8px">${t("全部分類", "All")}</button>
            ${subs.map((s) => `<button type="button" class="subtab-pill ${state.wbAmSub === s.id ? "active" : ""}" data-wb-am-sub="${esc(s.id)}" style="font-size:.73rem;padding:3px 8px">${esc(t(s.zh, s.en))}</button>`).join("")}
          </div>
          <div class="type-filters" style="gap:4px">
            ${RESOURCE_TYPES.filter((x) => x.id !== "interactive")
              .map(
                (rt) => `<button type="button" class="type-chip ${state.wbAmType === rt.id ? "active" : ""}" data-wb-am-type="${rt.id}" style="font-size:.72rem;padding:2px 7px">${esc(t(rt.zh, rt.en))}</button>`
              )
              .join("")}
          </div>
        </div>
        <div style="font-size:.75rem;color:var(--ink-muted);margin-bottom:8px">${t(`共 ${filteredAm.length} 項相關國際自學資源`, `${filteredAm.length} matched curated resources`)}</div>
        ${
          filteredAm.length
            ? filteredAm
                .map((it) => {
                  const tp = TYPE_LABEL_MAP.get(it.type);
                  return `
                    <a class="wb-am-card" href="${esc(it.url)}" target="_blank" rel="noopener">
                      <div style="font-weight:600;font-size:.84rem;color:var(--ink);margin-bottom:3px">${esc(t(it.zh, it.en))} ↗</div>
                      <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:4px">
                        ${it.featured ? `<span class="badge badge-ref">${t("精選", "Featured")}</span>` : ""}
                        ${tp ? `<span class="badge badge-type">${esc(t(tp.zh, tp.en))}</span>` : ""}
                        <span class="badge badge-domain">${esc(t(it.sub_zh, it.sub_en))}</span>
                      </div>
                      <p style="margin:0;font-size:.78rem;color:var(--ink-secondary);line-height:1.45">${esc(t(it.desc_zh, it.desc_en))}</p>
                    </a>
                  `;
                })
                .join("")
            : `<p style="color:var(--ink-muted);font-size:.82rem;text-align:center;padding:20px 0">${t("找不到符合篩選條件的延伸資源", "No matching resources")}</p>`
        }
      `;
    }

    html += `</div>`;
    dom.wbInspector.innerHTML = html;
    dom.wbInspector.scrollTop = 0;
    applyGuideBilingual(dom.wbInspector);

    const amInput = document.getElementById("wbAmSearchInput");
    if (amInput) {
      amInput.addEventListener("input", () => {
        state.wbAmQuery = amInput.value;
        const pos = amInput.selectionStart;
        renderWorkbenchInspector();
        const nextInp = document.getElementById("wbAmSearchInput");
        if (nextInp) {
          nextInp.focus();
          nextInp.setSelectionRange(pos, pos);
        }
      });
    }
  }

  function buildToolGuideBodyHtml(tool) {
    const title = t(tool.zh, tool.en);
    const desc = t(tool.desc_zh, tool.desc_en);
    const points = state.lang === "en" ? tool.points_en : tool.points_zh;
    const domObj = DOMAIN_BY_ID.get(tool.domain);
    const isBundled = tool.origin === "bundled";

    let html = `
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px">
        ${renderTrackBadge(tool)}
        ${domObj ? `<span class="badge badge-domain">${esc(t(domObj.zh, domObj.en))}</span>` : ""}
        ${isBundled ? `<span class="badge badge-lab">${t("GitHub 頁內整合", "GitHub Built-in Lab")}</span>` : ""}
        ${tool.origin === "external-practice" ? `<span class="badge badge-ext-practice">${t("原址練習平台", "Original Practice Site")}</span>` : ""}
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
          <strong style="display:block;color:var(--ink);margin-bottom:3px">${t("GitHub Pages 整合存取", "GitHub Pages Direct Access")}</strong>
          ${tool.localPath ? `<div>${t("內建路徑：", "Local App: ")}<code>${esc(tool.localPath)}</code></div>` : ""}
          <div>${isBundled ? t("GitHub 連結：", "GitHub URL: ") : t("網站連結：", "URL: ")}<a href="${esc(isBundled ? tool.launchUrl : tool.url)}" target="_blank" rel="noopener" style="color:var(--accent);word-break:break-all">${esc(tool.host || tool.url)}</a></div>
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
      (r) => r.origin === "bundled" || r.origin === "featured-tool" || r.origin === "external-practice"
    );

    const subtabs = [
      { id: "gallery", zh: `工具指南、截圖與 QR (${featuredAndBundled.length})`, en: `Tools Guide, Shots & QR (${featuredAndBundled.length})` },
      { id: "compare", zh: "第三方數學軟件比較表", en: "Software Comparison Table" },
      { id: "faq", zh: "常見問題 FAQ", en: "Frequently Asked Questions" },
      { id: "deck", zh: "簡報下載與系統說明", en: "PPTX Deck & Scope Notes" },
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
      const preserved = META.preservedExternalPractice || [];
      html += `
        <div style="display:grid;gap:18px">
          <div style="background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-lg);padding:24px 26px">
            <h2 style="font-family:var(--font-serif);margin:0 0 8px">${t("整合收錄與系統架構說明", "Unified Architecture &amp; Curation Scope")}</h2>
            <p style="color:var(--ink-secondary);margin:0 0 14px">${t(
              "本網站已將 26 個教學互動實驗室從各自獨立 GitHub 倉庫全面升級並打包進本專案的 apps/ 目錄（軌跡實驗室維持原版豁免），清楚區分 M0 必修與 M2 延伸，同時將 Awesome Math 對應課題資源直接內嵌至每個教學工具及工作台側欄中。",
              "All 26 interactive teaching labs are compiled from their standalone GitHub repos into apps/ (with Locus Lab preserved as exempt), clearly tagged by M0 Core vs M2 Extended tracks, and enriched with topic-matched Awesome Math drawers."
            )}</p>
            <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:12px">
              <a class="btn-primary-solid" href="${esc(state.deckDownloadHref)}" download>${ICONS.download} ${t("下載 PowerPoint 簡報 (.pptx)", "Download PowerPoint Deck (.pptx)")}</a>
              <a class="btn-secondary-sm" href="guide.md" target="_blank" rel="noopener">${ICONS.book} ${t("檢視 Markdown 原檔 (guide.md)", "View guide.md")}</a>
              <a class="btn-secondary-sm" href="https://github.com/rossant/awesome-math" target="_blank" rel="noopener">${ICONS.ext} rossant/awesome-math</a>
            </div>
          </div>

          <div class="exclusion-banner" style="margin-top:0">
            <strong>${t("保留原址之練習／刷題平台（不內建打包，點擊直接開啟原站）：", "Preserved Original-URL Practice Portals (external links):")}</strong>
            <ul style="margin:8px 0 0;padding-left:20px">
              ${preserved
                .map(
                  (e) =>
                    `<li style="margin-bottom:6px"><strong>${esc(t(e.zh, e.en))}</strong> (${esc(e.track)}) — <a href="${esc(e.url)}" target="_blank" rel="noopener" style="color:var(--accent);text-decoration:underline">${esc(e.url)} ↗</a></li>`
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
        ${tool.shot ? `<div class="deck-card-shot"><img src="${esc(tool.shot)}" alt="${esc(title)}" loading="lazy" /></div>` : ""}
        <div class="deck-card-content">
          <div class="lab-badges">
            ${renderTrackBadge(tool)}
            <span class="badge ${tool.embeddable ? "badge-lab" : tool.origin === "external-practice" ? "badge-ext-practice" : "badge-type"}">${
              tool.origin === "bundled" ? t("內建實驗室", "Bundled Lab") : tool.origin === "external-practice" ? t("原址練習平台", "Practice Site") : t("外部軟件", "Software")
            }</span>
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
                : `<a href="${esc(tool.url)}" target="_blank" rel="noopener" class="btn-lab-launch" style="background:${tool.origin === "external-practice" ? "var(--ochre)" : "var(--accent)"}">${ICONS.ext} ${t("開啟原址網站", "Visit Site")}</a>`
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
          : `<a href="${esc(tool.url)}" target="_blank" rel="noopener" class="btn-lab-launch" style="background:${tool.origin === "external-practice" ? "var(--ochre)" : "var(--accent)"}">${ICONS.ext} ${t("開啟原址網站", "Open Resource")}</a>`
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
    } else if (state.track === "Global" && state.domain === "all") {
      next = "#view=awesome";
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
    if (view === "awesome") {
      setView("awesome", { skipHash: true });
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

  function bindEvents() {
    dom.brandHomeBtn.addEventListener("click", () => {
      state.domain = "all";
      state.track = "all";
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

    dom.modeTabs.forEach((btn) => {
      btn.addEventListener("click", () => setView(btn.dataset.view));
    });

    if (dom.practiceMenuBtn && dom.practiceMenuWrap) {
      const setPracticeMenuOpen = (open) => {
        dom.practiceMenuWrap.classList.toggle("open", open);
        dom.practiceMenuBtn.setAttribute("aria-expanded", open ? "true" : "false");
      };
      dom.practiceMenuBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        setPracticeMenuOpen(!dom.practiceMenuWrap.classList.contains("open"));
      });
      document.addEventListener("click", (e) => {
        if (!dom.practiceMenuWrap.contains(e.target)) {
          setPracticeMenuOpen(false);
        }
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") setPracticeMenuOpen(false);
      });
      dom.practiceMenuWrap.querySelectorAll("a").forEach((link) => {
        link.addEventListener("click", () => setPracticeMenuOpen(false));
      });
    }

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

    dom.bookmarkFilterBtn.addEventListener("click", () => {
      state.bookmarksOnly = !state.bookmarksOnly;
      state.page = 1;
      updateSavedBadge();
      if (state.view !== "atlas") setView("atlas");
      else renderAtlas();
    });

    dom.themeToggleBtn.addEventListener("click", () => {
      state.theme = state.theme === "dark" ? "light" : "dark";
      applyTheme();
    });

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

    document.addEventListener("click", (e) => {
      const heroJump = e.target.closest("[data-hero-jump]");
      if (heroJump) {
        const target = heroJump.dataset.heroJump;
        if (target === "awesome") {
          setView("awesome");
        } else if (target === "workbench") {
          setView("workbench");
        } else if (target === "atlas") {
          state.domain = "all";
          state.track = "all";
          state.sub = "all";
          state.type = "all";
          state.page = 1;
          setView("atlas");
        }
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }

      const trackBtn = e.target.closest("[data-track]");
      if (trackBtn) {
        state.track = trackBtn.dataset.track;
        state.sub = "all";
        state.page = 1;
        syncModeTabs();
        renderAtlas();
        syncHash();
        return;
      }

      const wbTrackBtn = e.target.closest("[data-wb-track]");
      if (wbTrackBtn) {
        state.wbTrack = wbTrackBtn.dataset.wbTrack;
        renderWorkbenchRail();
        return;
      }

      const closeInspBtn = e.target.closest("[data-wb-close-inspector]");
      if (closeInspBtn) {
        state.wbInspectorOpen = false;
        syncWorkbenchInspectorButtons();
        return;
      }

      const inspTab = e.target.closest("[data-wb-insp-tab]");
      if (inspTab) {
        state.wbInspectorTab = inspTab.dataset.wbInspTab;
        renderWorkbenchInspector();
        return;
      }

      const amSub = e.target.closest("[data-wb-am-sub]");
      if (amSub) {
        state.wbAmSub = amSub.dataset.wbAmSub;
        renderWorkbenchInspector();
        return;
      }

      const amType = e.target.closest("[data-wb-am-type]");
      if (amType) {
        state.wbAmType = amType.dataset.wbAmType;
        renderWorkbenchInspector();
        return;
      }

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
        state.track = "all";
        state.sub = "all";
        state.type = "all";
        state.search = "";
        state.bookmarksOnly = false;
        state.page = 1;
        dom.globalSearchInput.value = "";
        dom.globalSearchWrap.classList.remove("has-value");
        updateSavedBadge();
        syncModeTabs();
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

    if (dom.wbAwesomeBtn) {
      dom.wbAwesomeBtn.addEventListener("click", () => {
        if (state.wbInspectorOpen && state.wbInspectorTab === "awesome") {
          state.wbInspectorOpen = false;
        } else {
          state.wbInspectorOpen = true;
          state.wbInspectorTab = "awesome";
        }
        renderWorkbenchInspector();
      });
    }

    dom.wbInspectorBtn.addEventListener("click", () => {
      if (state.wbInspectorOpen && state.wbInspectorTab === "guide") {
        state.wbInspectorOpen = false;
      } else {
        state.wbInspectorOpen = true;
        state.wbInspectorTab = "guide";
      }
      renderWorkbenchInspector();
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

    dom.drawerBackdrop.addEventListener("click", closeDetailDrawer);
    dom.drawerCloseBtn.addEventListener("click", closeDetailDrawer);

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

  function init() {
    applyTheme();
    applyStaticI18n();
    updateSavedBadge();
    dom.wbOpenCount.textContent = String(LAUNCHABLE_TOOLS.length);
    bindEvents();
    renderWorkbenchQuickChips();
    applyHashRoute();
    refreshDeckManifest();

    window.addEventListener("load", () => {
      renderMath(dom.atlasMain);
      renderMath(dom.guideShell);
      renderMath(dom.wbInspector);
      renderMath(dom.drawerBody);
    });
  }

  init();
})();
