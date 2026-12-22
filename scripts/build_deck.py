#!/usr/bin/env python3
"""
Build the bilingual Maths Learning Hub tool guide deck (2026 Unified Edition).

The deck is generated directly from ``data/catalog.js`` (single source of truth)
so every tool's latest GitHub Pages URL (for all 26 bundled interactive labs),
preserved original URL (for the 3 external practice portals), fresh screenshot,
M0/M2 track badge, QR code and upgraded bilingual description stay 100% synced
with the live unified Maths Learning Hub.

Outputs
-------
assets/deck/maths-hub-tools-guide.pptx   downloadable PowerPoint (40 slides)
assets/deck/slides-data.json             data used by web deck viewer
assets/deck/deck-manifest.json           version / hash / counts / date

Usage:  python3 scripts/build_deck.py
"""

from __future__ import annotations

import hashlib
import json
import re
import subprocess
from datetime import datetime, timezone, timedelta
from pathlib import Path

from PIL import Image
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.util import Inches, Pt

from add_deck_qr import augment_deck

ROOT = Path(__file__).resolve().parent.parent
SHOTS = ROOT / "assets" / "screenshots"
OUT_DIR = ROOT / "assets" / "deck"
OUT_DIR.mkdir(parents=True, exist_ok=True)
CROP_DIR = OUT_DIR / "crops"

# ── palette (mirrors style.css) ────────────────────────────────────────────
BG = RGBColor(0xF7, 0xF8, 0xFC)
SURFACE = RGBColor(0xFF, 0xFF, 0xFF)
INK = RGBColor(0x0E, 0x16, 0x28)
INK2 = RGBColor(0x3A, 0x47, 0x68)
MUTED = RGBColor(0x6B, 0x7A, 0x9E)
BORDER = RGBColor(0xE3, 0xE8, 0xF4)
INDIGO = RGBColor(0x3B, 0x5B, 0xDB)
INDIGO_L = RGBColor(0xEE, 0xF2, 0xFF)
TEAL = RGBColor(0x0D, 0x94, 0x88)
TEAL_L = RGBColor(0xE6, 0xFA, 0xF8)
AMBER = RGBColor(0xD9, 0x77, 0x06)
AMBER_L = RGBColor(0xFF, 0xFB, 0xEB)
VIOLET = RGBColor(0x7C, 0x3A, 0xED)
VIOLET_L = RGBColor(0xF5, 0xF3, 0xFF)
CYAN = RGBColor(0x0E, 0x74, 0x90)
CYAN_L = RGBColor(0xF0, 0xF9, 0xFF)
BLUE = RGBColor(0x1D, 0x4E, 0xD8)
BLUE_L = RGBColor(0xDB, 0xEA, 0xFE)
EMERALD = RGBColor(0x04, 0x78, 0x57)
EMERALD_L = RGBColor(0xD1, 0xFA, 0xE5)

CJK = "Noto Sans TC"
W, H = 13.333, 7.5  # inches, 16:9

# ── curated 2026 bilingual highlights, keyed by catalog resource ID ────────
DETAIL: dict[str, dict[str, list[str]]] = {
    "dse-math-hub": {
        "zh": [
            "涵蓋 2012–2026 必修卷一、卷二 MC 及 M2 歷屆試題得分率與 A–D 選項分布",
            "內建「2026 等級分數線預測器」，直接同步 M0（滿分 175）及 M2（滿分 100）試算表數據",
            "一鍵換算卷一 65% + 卷二 35% 加權分、對照 15 年等級線及內嵌 Awesome Math 延伸資源",
        ],
        "en": [
            "2012–2026 Core Paper 1, Paper 2 MC & M2 score rates and A–D option distributions",
            "Live 2026 HKDSE Grade Cutoff Predictor synced from M0 (/175) & M2 (/100) Google Sheets",
            "Instant 65%/35% weighted score conversion across 15 years with embedded Awesome Math drawer",
        ],
    },
    "dualcalc": {
        "zh": [
            "100% 原裝 Casio fx-50FH II／fx-3650P II 實機面板、零走位按鍵及準確真機運算次序",
            "支援自訂公式與完整分類 Prog 程式庫（含 DSE 必備及補習名師常用程式、P1–P4 管理）",
            "一鍵匯出精美 A4 PDF 程式手冊（含鍵盤按鍵碼、用法範例與驗證結果）",
        ],
        "en": [
            "100% authentic Casio fx-50FH II / fx-3650P II faceplate, calibrated keys & exact key-order logic",
            "Supports custom formulas & categorised DSE Prog library (incl. popular exam programs, P1–P4)",
            "One-click styled A4 PDF program handbook export with keystrokes, usage guides & examples",
        ],
    },
    "hkdse-training": {
        "zh": [
            "【保留原址】15 個必修核心課題、45 個動畫例題；逐步推導與常見失誤提示",
            "基礎／進階無限隨機選擇題，即時回饋及可展開的詳細步驟詳解",
            "15 課題綜合隨機測驗、中英切換及即時練習指標（導覽列點擊直接開啟原站）",
        ],
        "en": [
            "[Original URL] 15 Core topics & 45 animated examples with step-by-step hints & exam traps",
            "Unlimited Foundation/Advanced random MC drills with instant feedback & expandable solutions",
            "15-topic mixed random quiz, bilingual UI & progress metrics (direct external link in navbar)",
        ],
    },
    "matheagle": {
        "zh": [
            "【保留原址】數學飛鷹計劃：動畫拆解解題思路與原創 DSE 風格題目練習",
            "學習計時、成果與反思紀錄，可上載筆記照片或 PDF 供老師審閱及簽署",
            "登入限 @hoyu.edu.hk 學校電郵；保留原站運作並置於頂部導覽列直達",
        ],
        "en": [
            "[Original URL] Mathematics Enrichment Scheme with animated concepts & original DSE drills",
            "Study timer, reflection logs & photo/PDF uploads for teacher review and sign-off",
            "Sign-in restricted to @hoyu.edu.hk school emails; linked directly from top navigation",
        ],
    },
    "percentage-lab": {
        "zh": [
            "教科書級視覺化百分法工作室：折扣、盈利／虧蝕、增減幅、單利息與複利息",
            "雙向條形對比圖即時呈現成本、標價、售價與百分變化比例，數形同步",
            "iPad 與桌面單頁完整顯示，支援一鍵情景題範例與 Awesome Math 延伸資源",
        ],
        "en": [
            "Textbook-grade percentage studio covering discount, profit/loss, change & simple/compound interest",
            "Live dual comparison bars link cost, marked price, selling price and percentage change visually",
            "Single-page fit on iPad & desktop with instant word-problem presets and resource drawer",
        ],
    },
    "graph-transformations": {
        "zh": [
            "涵蓋平移、反射、伸縮及組合變換，即時連結 y = a·f(b(x−h)) + k 各參數作用",
            "支援原圖與像的疊加動畫、關鍵點追蹤及代數變換步驟對照",
            "直觀對比先伸縮後平移與先平移後伸縮的分別，化解 DSE 常見概念陷阱",
        ],
        "en": [
            "Translation, reflection, dilation & combined maps linked to y = a·f(b(x−h)) + k",
            "Animated pre-image/image overlay with tracked key points and algebraic transformation steps",
            "Clarifies order-of-transformation pitfalls frequently tested in HKDSE Paper 1 & 2",
        ],
    },
    "quadratic-lab": {
        "zh": [
            "升級視覺化拋物線工作室：一般式、頂點式與因式分解式三態同步切換",
            "拖動滑桿或頂點即時更新判別式 Δ、對稱軸、極值、x/y 截距與配方法步驟",
            "精確分數／根式輸出，清楚連結代數條件與圖像開口、位置及交點數目",
        ],
        "en": [
            "Redesigned parabola studio syncing standard, vertex and factored forms in real time",
            "Live discriminant Δ, axis of symmetry, vertex, intercepts & completing-the-square steps",
            "Exact fraction/surd outputs linking algebraic conditions directly to graph geometry",
        ],
    },
    "polynomial-lab": {
        "zh": [
            "支援多項式長除法、餘式定理、因式定理、因式分解及實根圖像即時聯動",
            "精確符號運算呈現商式、餘式與完整因式分解步驟，不再出現小數誤差",
            "教科書級清爽版面，拖動係數即見曲線穿過 x 軸根與重根切觸特徵",
        ],
        "en": [
            "Polynomial long division, remainder/factor theorems, factorisation & real-root graphing",
            "Exact symbolic quotient, remainder and step-by-step factorisation without rounding errors",
            "Textbook-grade layout showing single-root crossings vs repeated-root tangencies live",
        ],
    },
    "mathflow": {
        "zh": [
            "以動態幾何與代數動畫呈現核心定理的形成過程，可自由暫停及微調參數",
            "清楚凸顯圖形中的變量與不變量，協助學生由觀察歸納出數學規律",
            "適合課堂引入新課題及翻轉教學預習，並內嵌對應延伸學習資源",
        ],
        "en": [
            "Dynamic geometry and algebra animations showing how core theorems emerge step by step",
            "Adjustable parameters highlight invariants vs changing quantities for guided discovery",
            "Ideal for lesson hooks and flipped classrooms, paired with embedded reference resources",
        ],
    },
    "linear-programming": {
        "zh": [
            "全新視覺化線性規劃工作室：輸入多組不等式限制即繪出清晰可行域與邊界線",
            "自動計算所有頂點精確坐標，以可移動等值線動態展示目標函數最優解",
            "支援整數規劃格點檢視與逐步文字說明，讓應用題一目了然",
        ],
        "en": [
            "Redesigned LP studio plotting inequality half-planes, boundary lines & feasible regions",
            "Auto-computes exact vertex coordinates with a draggable objective level-line to locate optima",
            "Supports integer-lattice inspection and step-by-step reasoning for DSE word problems",
        ],
    },
    "statspace": {
        "zh": [
            "升級版統計實驗室：輸入或載入數據集即同步繪製框線圖、直方圖、幹葉圖與累積頻數曲線",
            "即時計算平均值、中位數、四分位數間距、標準差及數據變換（ax + b）前後對比",
            "清楚對照集中趨勢、離散程度與離群值影響，適合 DSE 統計與校本探究",
        ],
        "en": [
            "Upgraded stats studio plotting box-plots, histograms, stem-and-leaf & cumulative curves",
            "Live mean, median, IQR, SD and instant before/after comparison under linear transforms ax + b",
            "Visualises central tendency, spread and outlier sensitivity for HKDSE statistics & SBA",
        ],
    },
    "pc-probability": {
        "zh": [
            "視覺化排列組合與概率工作室：情境引導建立 P(n,r)、C(n,r) 與分步乘法原理",
            "提供「相鄰捆綁」、「插空法」、「分組分配」與條件／獨立事件樹形圖動態拆解",
            "精確分數與科學記數並列輸出，配合 DSE 經典題型快速消除重複計數誤區",
        ],
        "en": [
            "Visual P&C and probability studio linking scenarios to P(n,r), C(n,r) & multiplication rule",
            "Interactive grouping, gap-insertion, conditional & independent event tree visualisations",
            "Exact fraction & combinatorial outputs helping students avoid double-counting traps",
        ],
    },
    "probability-ev": {
        "zh": [
            "全新 HKJC 直播級「3D 物理六合彩攪珠機」：真實彩球翻滾、中央管抽出及開獎後重力落底",
            "提供教學速抽／直播標準／即時開獎三種節奏，並跨瀏覽器流暢運作",
            "整合蒙地卡羅大數模擬、條件概率樹、撲克概率與期望值 EV／回報率對照",
        ],
        "en": [
            "Upgraded HKJC-style 3D physics Mark Six machine with live tumbling, tube lift & gravity settle",
            "Three pacing modes (Classroom / Broadcast / Instant) running smoothly across all browsers",
            "Pairs Monte Carlo law-of-large-numbers trials with probability trees, poker & EV analysis",
        ],
    },
    "trigonometry-2d-3d": {
        "zh": [
            "全新 60fps 極速優化 2D/3D 三角工作室：零卡頓旋轉立體、即時拖曳頂點改形",
            "先建底面（3–6 邊形）求正餘弦定理與四心，一鍵升成錐體／柱體探索二面角與線面角",
            "內建攤平圖、展開圖、向量法推導及完整 LaTeX 步驟與 PDF 匯出功能",
        ],
        "en": [
            "60fps performance-optimised 2D/3D trig studio with lag-free 3D orbiting & vertex dragging",
            "Build 3–6-gon bases (sine/cosine rules & 4 centres), then elevate to pyramids/prisms",
            "Includes dihedral/line-plane angles, unfold/net views, vector method & PDF working export",
        ],
    },
    "circle-geometry": {
        "zh": [
            "升級版動態圓幾何工作室：涵蓋圓心角、圓周角、圓內接四邊形、弦與交錯弓形角",
            "拖動圓上各點即實時高亮相等角、互補角與幾何定理名稱，數形直觀印證",
            "內建常見 DSE 圓定理速查與輔助線提示，由視覺探究平穩銜接演繹證明",
        ],
        "en": [
            "Upgraded interactive circle studio: central/inscribed angles, cyclic quads, chords & tangents",
            "Drag points on the circle to highlight equal/supplementary angles and matching theorems live",
            "Built-in DSE theorem quick-reference & auxiliary-line hints bridging intuition to proof",
        ],
    },
    "deductive-geometry": {
        "zh": [
            "視覺化演繹幾何工作室：針對全等、相似三角形、平行線角及四邊形性質互動探究",
            "圖形與逐步嚴謹推理表左右並排，滑鼠懸停步驟即在畫布同步高亮對應邊角",
            "支援拖動頂點驗證幾何不變量，協助學生掌握標準兩欄式證明書寫格式",
        ],
        "en": [
            "Visual deductive geometry lab for congruence, similarity, parallel lines & quadrilaterals",
            "Side-by-side canvas and two-column proof steps with synchronised edge/angle highlighting",
            "Drag vertices to verify geometric invariants and build rigorous DSE proof writing habits",
        ],
    },
    "mensuration-net": {
        "zh": [
            "3D 立體圖形與 2D 展開圖即時聯動，支援圓柱、圓錐、球體、棱柱及棱錐",
            "滑動展開進度與切面位置，動態觀察截面形狀、表面積展開與體積公式推導",
            "清楚展示相似立體長度比、面積比（k²）與體積比（k³）的幾何意義",
        ],
        "en": [
            "Synchronised 3D solids and 2D nets covering cylinders, cones, spheres, prisms & pyramids",
            "Scrub fold progress and slicing planes to inspect cross-sections, surface area & volume",
            "Clearly illustrates linear (k), area (k²) and volume (k³) ratios of similar solids",
        ],
    },
    "locus-lab": {
        "zh": [
            "【原版保留豁免】拖動動點即時描繪軌跡，涵蓋定點、定線、等距及角平分線條件",
            "以坐標與代數距離方程同步驗證軌跡形狀（直線、平行線、圓、垂直平分線等）",
            "已完整打包整合於本網站頁內工作台，保留熟悉流暢的原有互動操作體驗",
        ],
        "en": [
            "[Preserved Original] Drag the moving point to trace loci under point, line & distance rules",
            "Verifies straight lines, circles, parallel lines & perpendicular bisectors via coordinates",
            "Bundled directly inside the unified workbench while preserving the original interactive UI",
        ],
    },
    "m2-trig-lab": {
        "zh": [
            "專為 M2 設計的三角函數與恆等式工作室：複角、倍角、半角與和差化積公式視覺化",
            "即時調整振幅、週期與相移，在弧度制下連結函數圖像、單位圓與三角方程通解",
            "精確驗證 sin²x + cos²x = 1 等核心恆等式，強化 M2 代數與微積分基礎",
        ],
        "en": [
            "M2 trigonometry studio visualising compound, double, half-angle & sum-to-product identities",
            "Adjust amplitude, period & phase in radians linking graphs, unit circle & general solutions",
            "Verifies core identities such as sin²x + cos²x = 1 to strengthen M2 calculus foundations",
        ],
    },
    "series-induction": {
        "zh": [
            "升級版級數求和與數學歸納法工作室：自動推導 Σf(r) 封閉公式與裂項相消過程",
            "完整生成數學歸納法三部曲（起始驗證、歸納假設、歸納步驟）標準書寫格式",
            "支援數值代入即時驗算、標準求和公式參考庫與 iPad 一頁完整檢視",
        ],
        "en": [
            "Redesigned series & induction studio deriving closed forms for Σf(r) and telescoping sums",
            "Generates full 3-step Mathematical Induction proofs (base case, assumption, inductive step)",
            "Includes live numerical verification, standard summation reference & single-page iPad fit",
        ],
    },
    "linear-algebra-lab": {
        "zh": [
            "升級版 M2 線性代數統一工作室：一站涵蓋聯立方程組、矩陣運算及 3D 向量幾何",
            "全套運算採用精確分數與根式引擎，徹底避免浮點誤差，並支援完整 LaTeX 步驟",
            "整合 2×2／3×3 行列式、逆矩陣、特徵值分解與幾何視覺化，一頁切換無縫操作",
        ],
        "en": [
            "Redesigned unified M2 Linear Algebra studio uniting systems, matrices and 3D vectors",
            "Exact rational/surd symbolic engine eliminates floating-point drift with full LaTeX steps",
            "Covers 2×2 & 3×3 determinants, inverses, eigen-analysis and interactive visual geometry",
        ],
    },
    "systems-of-equations": {
        "zh": [
            "專注 3 元一次聯立方程組（Ax = b）：高斯消元行化簡、Cramer 法則與行列式判別",
            "同步展示三個平面在 3D 空間中的相交形態（唯一解、無窮多解交線、平行無解）",
            "明確標示含參數 k 的討論臨界值與增廣矩陣每一步初等列運算",
        ],
        "en": [
            "3-variable linear systems (Ax = b) with Gaussian elimination, Cramer's rule & det(A) tests",
            "3D visualisation of three planes: unique point, infinite line of intersection or inconsistent",
            "Highlights parameter-k critical values and every elementary row operation step by step",
        ],
    },
    "matrices-lab": {
        "zh": [
            "支援 2×2 與 3×3 矩陣加減乘、轉置、餘子式展開行列式、伴隨矩陣與逆矩陣",
            "提供 2×2 特徵值／特徵向量、對角化 P⁻¹AP 及計算高次冪 Aⁿ 的逐步推導",
            "所有結果均以精確分數／根式顯示，完美切合 HKDSE M2 評分標準",
        ],
        "en": [
            "2×2 & 3×3 matrix operations, cofactor determinant expansion, adjugate & exact inverse",
            "Step-by-step 2×2 eigenvalues, eigenvectors, diagonalisation P⁻¹AP and matrix powers Aⁿ",
            "Exact fraction & surd notation aligned directly with HKDSE M2 marking schemes",
        ],
    },
    "vectors-lab": {
        "zh": [
            "互動 3D 向量坐標系：動態繪製向量加減、點積投影、叉積法向量與平行四邊形面積",
            "支援定比分點、共線／垂直判定、兩線交角及四面體體積（標量三重積）精確計算",
            "拖動坐標即時更新 3D 箭頭與代數推導，輕鬆建立三維空間向量直覺",
        ],
        "en": [
            "Interactive 3D vector space plotting sums, dot-product projections, cross products & areas",
            "Exact section formula, orthogonality/collinearity tests, angles & scalar triple products",
            "Adjust components to update 3D arrows and algebraic steps in real time",
        ],
    },
    "conic-sections": {
        "zh": [
            "同步 3D 雙圓錐切割與 2D 曲線：圓、橢圓、拋物線及雙曲線即時互動演變",
            "呈現 Dandelin 雙球證明、焦點／準線、離心率 e、光學反射性質與標準方程式",
            "支援連續切面動畫與高解像圖卡匯出，作為 M2 代數與坐標幾何進階探究",
        ],
        "en": [
            "Synchronised 3D double-cone slicing & 2D circle, ellipse, parabola and hyperbola graphs",
            "Visualises Dandelin spheres, foci/directrices, eccentricity e, optics & standard equations",
            "Includes continuous slicing animation and image-card export for M2 geometry enrichment",
        ],
    },
    "curve-analyzer": {
        "zh": [
            "自動符號求導 f′(x)、f″(x)，找出臨界點、極大／極小值、拐點與全部漸近線",
            "同步生成 M2 考試標準「增減性與凹凸性符號表」，與曲線圖像一一對照",
            "流暢互動繪圖畫布支援縮放平移，快速檢驗有理函數與超越函數曲線描繪",
        ],
        "en": [
            "Symbolic f′(x) and f″(x) locating stationary points, extrema, inflexions & asymptotes",
            "Auto-generates HKDSE M2 sign-chart tables for monotonicity & concavity beside the curve",
            "Smooth interactive zoom/pan graph canvas for rational and transcendental curve sketching",
        ],
    },
    "integcalc-lab": {
        "zh": [
            "升級版定積分幾何工作室：計算曲線與軸、兩曲線圍成面積及繞軸旋轉體體積",
            "支援表達式上下限（如 pi/2、sqrt(2)、ln 3），精確符號值與數值誤差並陳",
            "附 3D 旋轉體圓盤法／殼層法動態切片動畫與完整逐步 LaTeX 積分推導",
        ],
        "en": [
            "Upgraded definite-integral studio for areas between curves and volumes of revolution",
            "Accepts symbolic limits (pi/2, sqrt(2), ln 3) with exact closed-form & numerical answers",
            "Animated 3D disc/washer/shell slices paired with step-by-step LaTeX integration working",
        ],
    },
    "integral-calculator": {
        "zh": [
            "升級版 M2 不定積分與定積分工作室：換元法、分部積分、三角代換與部分分式逐步推導",
            "嚴格貼合 HKDSE M2 課程方法，自動保留積分常數 C 並透過微分驗算結果",
            "內建 M2 積分公式速查頁與多題批量練習模式，支援精準符號化簡",
        ],
        "en": [
            "Upgraded M2 integration studio: substitution, parts, trig substitution & partial fractions",
            "Strictly aligned to HKDSE M2 syllabus techniques, keeping +C with derivative verification",
            "Built-in M2 integral formula sheet and batch multi-question mode with exact simplification",
        ],
    },
    "calcquest": {
        "zh": [
            "【保留原址】遊戲化 M2 微積分關卡：涵蓋微分規則、定／不定積分及曲線分析挑戰",
            "即時回饋、連擊計分與錯題檢視，適合課後自測、溫習課及翻轉課堂",
            "保留原站獨立運作並置於導覽列直達，卡關時可回工作台查閱對應推導工具",
        ],
        "en": [
            "[Original URL] Gamified M2 calculus missions covering differentiation, integration & curves",
            "Instant feedback, streak scoring & mistake review suited to revision and flipped classes",
            "Kept at its original URL with navbar quick access; pair with Hub derivation studios",
        ],
    },
    "wolfram-alpha": {
        "zh": ["自然語言符號與數值計算引擎，涵蓋方程、微積分、線性代數及統計驗證"],
        "en": ["Natural-language symbolic/numeric engine for equations, calculus, linear algebra & stats"],
    },
    "symbolab": {
        "zh": ["以學生為本的逐步代數與微積分求解平台，方便比對自己的解題步驟"],
        "en": ["Student-focused step-by-step algebra & calculus solver for checking your working"],
    },
    "desmos": {
        "zh": ["免費高效圖形計算器（已整合於工作台），支援滑桿、不等式、極坐標與參數方程"],
        "en": ["Free graphing calculator (also embedded in Workbench) with sliders, inequalities & polar plots"],
    },
    "geogebra": {
        "zh": ["動態 2D/3D 幾何與代數構作軟件（已整合於工作台），適合幾何探究與證明"],
        "en": ["Dynamic 2D/3D geometry & algebra suite (also embedded in Workbench) for proof & inquiry"],
    },
    "matlab": {
        "zh": ["大學工程及科研標準數值計算環境，專長矩陣運算、模擬與演算法編程"],
        "en": ["University/engineering numerical computing environment for matrices, simulation & coding"],
    },
    "maple": {
        "zh": ["結合精確符號運算（CAS）與數值分析的進階數學系統，適合教材與進階研究"],
        "en": ["Computer algebra system combining exact symbolic work & numerics for advanced study"],
    },
    "mathway": {
        "zh": ["介面簡潔的跨課題快速查核工具，適合核對最終答案而非取代完整推導"],
        "en": ["Quick multi-topic solver suited for checking final answers rather than replacing steps"],
    },
    "gmath": {
        "zh": ["香港本地教師製作的免費 GeoGebra 互動課件庫，涵蓋中一至中六完整課程"],
        "en": ["Free GeoGebra applet library built by HK teachers covering S1–S6 secondary maths"],
    },
}

# ── canonical 4-section / 8-group deck order matching test_deck_categories ─
DECK_STRUCTURE = [
    {
        "id": "resources",
        "zh": "學習資源與平台",
        "en": "Learning Resources & Platforms",
        "groups": [
            (
                None,
                "學習資源與核心平台",
                "Learning Resources & Core Platforms",
                "2026 DSE 數據與分數線、原裝 Casio 雙機模擬器，以及兩個保留原址之必修刷題平台。",
                "2026 DSE analytics & cutoffs, authentic Casio DualCalc, plus 2 preserved Core practice portals.",
                ["dse-math-hub", "dualcalc", "hkdse-training", "matheagle"],
            ),
        ],
    },
    {
        "id": "core",
        "zh": "數學（M0 必修）",
        "en": "Mathematics (M0 Core)",
        "groups": [
            (
                "代數",
                "M0 必修 · 代數與函數",
                "M0 Core · Algebra & Functions",
                "由百分法、拋物線、多項式到線性規劃，全面升級教科書級數形視覺化。",
                "From percentages, parabolas and polynomials to linear programming with textbook-grade visuals.",
                [
                    "percentage-lab",
                    "graph-transformations",
                    "quadratic-lab",
                    "polynomial-lab",
                    "mathflow",
                    "linear-programming",
                ],
            ),
            (
                "統計",
                "M0 必修 · 統計與概率",
                "M0 Core · Statistics & Probability",
                "涵蓋數據圖表、排列組合樹形圖，以及 HKJC 風格 3D 物理六合彩攪珠機。",
                "Data visualisations, P&C trees, and an HKJC-style 3D physics Mark Six lottery machine.",
                ["statspace", "pc-probability", "probability-ev"],
            ),
            (
                "幾何、空間與度量",
                "M0 必修 · 幾何、空間與度量",
                "M0 Core · Geometry, Space & Measurement",
                "60fps 2D/3D 三角、動態圓幾何、演繹證明、立體展開與原版軌跡實驗室。",
                "60fps 2D/3D trig, interactive circle & deductive geometry, 3D nets and original Locus Lab.",
                [
                    "trigonometry-2d-3d",
                    "circle-geometry",
                    "deductive-geometry",
                    "mensuration-net",
                    "locus-lab",
                ],
            ),
        ],
    },
    {
        "id": "m2",
        "zh": "數學（M2 延伸）",
        "en": "Mathematics (M2 Extended)",
        "groups": [
            (
                "基礎",
                "M2 延伸 · 三角與級數",
                "M2 Extended · Trigonometry & Series",
                "複角／倍角視覺化、Σf(r) 求和與完整數學歸納法證明推導。",
                "Compound/double-angle visuals, Σf(r) summations and full Mathematical Induction proofs.",
                ["m2-trig-lab", "series-induction"],
            ),
            (
                "代數",
                "M2 延伸 · 線性代數與圓錐曲線",
                "M2 Extended · Linear Algebra & Conics",
                "精確分數引擎涵蓋聯立方程組、矩陣、3D 向量，以及 3D 雙圓錐切割視覺化。",
                "Exact symbolic systems, matrices, 3D vectors and synchronised 3D cone-slicing conics.",
                [
                    "linear-algebra-lab",
                    "systems-of-equations",
                    "matrices-lab",
                    "vectors-lab",
                    "conic-sections",
                ],
            ),
            (
                "微積分",
                "M2 延伸 · 微積分與應用",
                "M2 Extended · Calculus & Applications",
                "曲線描繪符號表、3D 旋轉體積分、逐步反微分，以及保留原址的 CalcQuest 遊戲。",
                "Curve-sketching sign charts, 3D solids of revolution, step-by-step integrals & CalcQuest.",
                ["curve-analyzer", "integcalc-lab", "integral-calculator", "calcquest"],
            ),
        ],
    },
    {
        "id": "other",
        "zh": "其他國際數學工具",
        "en": "Other International Math Tools",
        "groups": [
            (
                None,
                "其他國際數學工具",
                "Other International Math Tools",
                "精選 8 個通用數學計算與動態幾何平台，搭配頁內 335 項 Awesome Math 延伸資源。",
                "8 curated international math platforms complemented by 335 Awesome Math reference resources.",
                [
                    "wolfram-alpha",
                    "symbolab",
                    "desmos",
                    "geogebra",
                    "matlab",
                    "maple",
                    "mathway",
                    "gmath",
                ],
            ),
        ],
    },
]


def norm(url: str) -> str:
    """Human-readable key: host + path, without protocol, www, query or trailing slash."""
    rest = re.sub(r"^https?://", "", url).split("?")[0].rstrip("/")
    host, _, path = rest.partition("/")
    host = host.replace("www.", "")
    return f"{host}/{path}" if path else host


def host_of(url: str) -> str:
    return re.sub(r"^https?://", "", url).split("/")[0].replace("www.", "")


def load_catalog() -> dict:
    raw = subprocess.check_output(
        [
            "node",
            "-e",
            "const fs=require('fs'); global.window={}; "
            "eval(fs.readFileSync('data/catalog.js','utf8')); "
            "console.log(JSON.stringify(window.MATHS_HUB_CATALOG));",
        ],
        cwd=ROOT,
        text=True,
    )
    return json.loads(raw)


def build_sections(catalog: dict):
    by_id = {r["id"]: r for r in catalog["resources"]}
    sections = []
    for sec_spec in DECK_STRUCTURE:
        subs = []
        sec_tools = []
        for sub_zh, title_zh, title_en, lead_zh, lead_en, tool_ids in sec_spec["groups"]:
            if sub_zh:
                sub_en = title_en.split("·")[-1].strip() if "·" in title_en else title_en
                subs.append({"zh": sub_zh, "en": sub_en})
            for tid in tool_ids:
                r = by_id.get(tid)
                if not r:
                    raise KeyError(f"Catalog resource not found for deck tool id: {tid}")
                tool = {
                    "id": r["id"],
                    "origin": r.get("origin", "bundled"),
                    "track": r.get("track", ""),
                    "zh": r["zh"].strip(),
                    "en": r["en"].strip(),
                    "desc_zh": (r.get("desc_zh") or "").strip(),
                    "desc_en": (r.get("desc_en") or "").strip(),
                    "url": r["url"].strip(),
                    "host": norm(r["url"]),
                    "shot_rel": r.get("shot"),
                    "section_id": sec_spec["id"],
                    "subcategory_zh": sub_zh or "",
                    "subcategory_en": (title_en.split("·")[-1].strip() if sub_zh and "·" in title_en else ""),
                }
                sec_tools.append(tool)
        sections.append(
            {
                "id": sec_spec["id"],
                "zh": sec_spec["zh"],
                "en": sec_spec["en"],
                "subs": subs,
                "tools": sec_tools,
                "groups": sec_spec["groups"],
            }
        )
    total = sum(len(s["tools"]) for s in sections)
    return sections, total


CATALOG = load_catalog()
SECTIONS, TOTAL = build_sections(CATALOG)
ALL_TOOLS = [t for s in SECTIONS for t in s["tools"]]
TOOL_BY_ID = {t["id"]: t for t in ALL_TOOLS}
AWESOME_COUNT = sum(1 for r in CATALOG["resources"] if r.get("origin") == "awesome-math")
BUNDLED_COUNT = sum(1 for t in ALL_TOOLS if t["origin"] == "bundled")
EXTERNAL_PRACTICE_COUNT = sum(1 for t in ALL_TOOLS if t["origin"] == "external-practice")


def detail(tool: dict, lang: str) -> list[str]:
    d = DETAIL.get(tool["id"])
    if d and d.get(lang):
        return d[lang]
    return [tool["desc_zh"] if lang == "zh" else tool["desc_en"]]


def screenshot_for(tool: dict) -> Path | None:
    rel = tool.get("shot_rel")
    if not rel:
        return None
    p = ROOT / rel
    return p if p.is_file() else None


# ── pptx helpers ───────────────────────────────────────────────────────────
prs = Presentation()
prs.slide_width = Inches(W)
prs.slide_height = Inches(H)
BLANK = prs.slide_layouts[6]


def slide():
    s = prs.slides.add_slide(BLANK)
    bg = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, prs.slide_width, prs.slide_height)
    bg.fill.solid()
    bg.fill.fore_color.rgb = BG
    bg.line.fill.background()
    bg.shadow.inherit = False
    return s


def box(s, x, y, w, h, fill=None, line=None, radius=None, shape=MSO_SHAPE.RECTANGLE, line_w=1.0):
    sh = s.shapes.add_shape(shape, Inches(x), Inches(y), Inches(w), Inches(h))
    if fill is None:
        sh.fill.background()
    else:
        sh.fill.solid()
        sh.fill.fore_color.rgb = fill
    if line is None:
        sh.line.fill.background()
    else:
        sh.line.color.rgb = line
        sh.line.width = Pt(line_w)
    sh.shadow.inherit = False
    if radius is not None and shape == MSO_SHAPE.ROUNDED_RECTANGLE:
        try:
            sh.adjustments[0] = radius
        except Exception:
            pass
    if sh.has_text_frame:
        sh.text_frame.text = ""
    return sh


def text(s, x, y, w, h, runs, align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP,
         spacing=1.0, space_after=0):
    tb = s.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.margin_left = 0
    tf.margin_right = 0
    tf.margin_top = 0
    tf.margin_bottom = 0
    tf.vertical_anchor = anchor
    paras = runs if isinstance(runs[0], list) else [runs]
    for i, prun in enumerate(paras):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = align
        p.line_spacing = spacing
        p.space_after = Pt(space_after)
        for r in prun:
            run = p.add_run()
            run.text = r["t"]
            f = run.font
            f.size = Pt(r.get("size", 12))
            f.bold = r.get("bold", False)
            f.italic = r.get("italic", False)
            f.name = r.get("font", CJK)
            f.color.rgb = r.get("color", INK)
            if r.get("url"):
                run.hyperlink.address = r["url"]
    return tb


def header(s, kicker, title, subtitle=None, accent=INDIGO):
    box(s, 0.62, 0.55, 0.09, 0.42, fill=accent)
    text(s, 0.85, 0.50, 9.8, 0.30, [{"t": kicker, "size": 10.5, "bold": True, "color": accent}])
    text(s, 0.85, 0.78, 11.6, 0.60, [{"t": title, "size": 27, "bold": True, "color": INK}])
    if subtitle:
        text(s, 0.85, 1.42, 11.6, 0.40, [{"t": subtitle, "size": 12, "color": MUTED}])


def footer(s, n=None, note="Maths Learning Hub · 統一單頁數學學習資源中心 (2026)"):
    box(s, 0.62, 7.02, 12.1, 0.012, fill=BORDER)
    text(s, 0.62, 7.10, 9.5, 0.26, [{"t": note, "size": 8.5, "color": MUTED}])
    num = n if n is not None else len(slides_meta) + 1
    text(s, 11.4, 7.10, 1.3, 0.26, [{"t": f"{num:02d}", "size": 9, "bold": True, "color": INDIGO}],
         align=PP_ALIGN.RIGHT)


def fit_16x9(path: Path, dest: Path) -> Path:
    im = Image.open(path).convert("RGB")
    im.thumbnail((1280, 720), Image.LANCZOS)
    frame = Image.new("RGB", (1280, 720), "#F7F8FC")
    frame.paste(im, ((1280 - im.width) // 2, (720 - im.height) // 2))
    dest.parent.mkdir(parents=True, exist_ok=True)
    frame.save(dest, "JPEG", quality=92)
    return dest


slides_meta = []


def add_slide_meta(s, kind, title_zh, title_en, bullets_zh=None, bullets_en=None):
    slides_meta.append({
        "n": len(slides_meta) + 1,
        "kind": kind,
        "title_zh": title_zh,
        "title_en": title_en,
        "zh": bullets_zh or [],
        "en": bullets_en or [],
    })


# ── 1. cover ───────────────────────────────────────────────────────────────
s = slide()
box(s, 0, 0, W, 3.05, fill=INDIGO)
box(s, 0, 3.05, W, 0.06, fill=TEAL)
text(s, 1.0, 0.82, 10.5, 0.32, [
    {"t": "MATHS LEARNING HUB · 統一單頁數學學習資源中心 · 2026 全面升級版", "size": 11.5, "bold": True, "color": RGBColor(0xC7, 0xD2, 0xFF)}
])
text(s, 1.0, 1.20, 11.3, 0.85, [{"t": "Hub 全工具詳細指南", "size": 46, "bold": True, "color": RGBColor(0xFF, 0xFF, 0xFF)}])
text(s, 1.0, 2.04, 11.3, 0.56, [{"t": "Unified Single-Page Atlas, Interactive Labs & Practice Portals", "size": 19, "color": RGBColor(0xD7, 0xDF, 0xFF)}])
text(s, 1.0, 2.60, 11.5, 0.34, [
    {"t": f"{TOTAL} 個精選工具（{BUNDLED_COUNT} 頁內整合 + {EXTERNAL_PRACTICE_COUNT} 原址刷題 + 8 國際軟件）· {AWESOME_COUNT} 項 Awesome Math 資源 · M0／M2 分軌", "size": 11.5, "color": RGBColor(0xB9, 0xC7, 0xFF)}
])

stats = [
    (str(BUNDLED_COUNT), "頁內整合實驗室", "Bundled GitHub labs"),
    (str(EXTERNAL_PRACTICE_COUNT), "保留原址刷題平台", "Original-URL practice"),
    (str(AWESOME_COUNT), "Awesome Math 資源", "Embedded references"),
    ("M0 · M2", "雙軌教科書排版", "iPad & Desktop 1-page"),
]
x = 1.0
for val, zh, en in stats:
    box(s, x, 3.55, 2.7, 1.35, fill=SURFACE, line=BORDER, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.09)
    text(s, x + 0.24, 3.70, 2.26, 0.55, [{"t": val, "size": 28, "bold": True, "color": INDIGO}])
    text(s, x + 0.24, 4.30, 2.26, 0.28, [{"t": zh, "size": 11, "bold": True, "color": INK2}])
    text(s, x + 0.24, 4.56, 2.26, 0.24, [{"t": en, "size": 8.5, "color": MUTED}])
    x += 2.92

text(s, 1.0, 5.28, 11.3, 0.30, [{"t": "全數 26 個自家教學實驗室已打包部署於 GitHub Pages，並同步 2026 DSE 數據、原裝 Casio 雙機及 3D 六合彩攪珠機。", "size": 10.5, "color": INK2}])
text(s, 1.0, 5.60, 11.3, 0.30, [{"t": "All 26 self-built teaching studios are bundled on GitHub Pages with 2026 HKDSE cutoffs, authentic Casio DualCalc & 3D Mark Six.", "size": 9.5, "color": MUTED, "italic": True}])
text(s, 1.0, 6.52, 11.3, 0.30, [
    {"t": "https://kingtmc314.github.io/maths-hub/", "size": 10.5, "bold": True, "color": TEAL, "url": "https://kingtmc314.github.io/maths-hub/"}
])
add_slide_meta(
    s,
    "cover",
    "Hub 全工具詳細指南（2026 統一升級版）",
    "A Complete Guide to Every Tool (2026 Unified Edition)",
    [f"{TOTAL} 個工具 · {BUNDLED_COUNT} 個頁內互動實驗室 · {AWESOME_COUNT} 項延伸資源 · 中英對照"],
    [f"{TOTAL} tools · {BUNDLED_COUNT} bundled interactive labs · {AWESOME_COUNT} Awesome Math resources"],
)

# ── 2. contents ────────────────────────────────────────────────────────────
s = slide()
header(s, "CONTENTS · 目錄", "這份簡報怎樣讀", "How to read this 2026 unified deck", accent=TEAL)
toc = [
    ("01", "統一架構與導覽列", "Unified atlas & navigation", "單頁雙軌（M0／M2）、Awesome Math 335 專頁、頁內工作台與原址刷題直達"),
    ("02", "類別工具、最新截圖與二維碼", "Categories, fresh screenshots & QRs", "學習資源 → M0 必修 → M2 延伸 → 其他軟件；全新 GitHub Pages 網址與掃碼"),
    ("03", "Awesome Math 資源庫與內嵌抽屜", "Awesome Math 335 & lab drawers", "11 大數學領域 × 7 類型篩選專頁、工作台側欄與工具右下角即學即查抽屜"),
    ("04", "實戰配搭、原址入口與自動更新", "Workflows, portals & auto-update", "六大教學配搭、課堂常規、3 個保留原址刷題平台與自動核對系統"),
]
y = 1.95
for num, zh, en, note in toc:
    box(s, 0.62, y, 12.1, 0.88, fill=SURFACE, line=BORDER, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.12)
    text(s, 0.95, y + 0.21, 0.7, 0.40, [{"t": num, "size": 17, "bold": True, "color": INDIGO}])
    text(s, 1.62, y + 0.14, 4.4, 0.32, [{"t": zh, "size": 13.5, "bold": True, "color": INK}])
    text(s, 1.62, y + 0.48, 4.5, 0.26, [{"t": en, "size": 9, "color": MUTED, "italic": True}])
    text(s, 6.25, y + 0.28, 6.25, 0.34, [{"t": note, "size": 9.8, "color": INK2}])
    y += 0.98
footer(s)
add_slide_meta(s, "toc", "這份簡報怎樣讀", "How to read this deck")

# ── 3. at a glance ─────────────────────────────────────────────────────────
s = slide()
header(s, "OVERVIEW · 一覽", f"{TOTAL} 個工具 + {AWESOME_COUNT} 項延伸資源，四層學習路徑",
       "Four layers in one unified single-page hub: core platforms, M0, M2 and global software", accent=INDIGO)
x = 0.62
for i, sec in enumerate(SECTIONS):
    accent, _ = [(CYAN, CYAN_L), (AMBER, AMBER_L), (INDIGO, INDIGO_L), (VIOLET, VIOLET_L)][i]
    w = 2.92
    box(s, x, 1.95, w, 3.50, fill=SURFACE, line=BORDER, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.06)
    box(s, x, 1.95, w, 0.12, fill=accent)
    text(s, x + 0.28, 2.22, w - 0.5, 0.50, [{"t": str(len(sec["tools"])), "size": 34, "bold": True, "color": accent}])
    text(s, x + 0.28, 2.78, w - 0.5, 0.30, [{"t": "個精選工具 / tools", "size": 9, "color": MUTED}])
    text(s, x + 0.28, 3.16, w - 0.5, 0.46, [{"t": sec["zh"], "size": 13.5, "bold": True, "color": INK}])
    text(s, x + 0.28, 3.62, w - 0.5, 0.36, [{"t": sec["en"], "size": 8.8, "color": MUTED, "italic": True}])
    subs = "、".join(sub["zh"] for sub in sec["subs"]) if sec["subs"] else (
        "DSE 2026 數據、Casio 雙機、原址刷題" if sec["id"] == "resources" else "Wolfram、Symbolab、\nDesmos、GeoGebra 等"
    )
    text(s, x + 0.28, 4.08, w - 0.52, 1.20, [{"t": subs, "size": 9, "color": INK2}], spacing=1.25)
    x += 3.06

text(s, 0.62, 5.65, 12.1, 0.30, [{"t": "2026 統一架構原則 / Unified 2026 Architecture", "size": 11, "bold": True, "color": INDIGO}])
text(s, 0.62, 5.95, 12.1, 0.90, [
    [{"t": f"26 個自家教學實驗室全數升級為教科書級單頁介面並整合進 GitHub Pages（apps/），每個工具右下角內嵌對應課題的 Awesome Math 延伸資源抽屜；3 個無限刷題／遊戲平台則保留原址並置於導覽列直達。", "size": 9.8, "color": INK2}],
    [{"t": "All 26 teaching studios are upgraded into single-page textbook interfaces bundled on GitHub Pages with topic-matched Awesome Math drawers; the 3 unlimited practice portals stay at their original URLs in the navbar.", "size": 8.8, "color": MUTED, "italic": True}],
], spacing=1.25)
footer(s)
add_slide_meta(
    s,
    "overview",
    "一覽：四層雙軌學習路徑",
    "At a glance: four layers",
    [f"{sec['zh']}：{len(sec['tools'])} 個工具" for sec in SECTIONS],
    [f"{sec['en']}: {len(sec['tools'])} tools" for sec in SECTIONS],
)

# ── 4. how to use + fresh unified home screenshot ──────────────────────────
s = slide()
header(s, "NAVIGATION · 導航", "如何使用統一單頁版 Maths Hub", "Five steps across Atlas, Live Workbench and External Practice Portals", accent=TEAL)
steps = [
    ("1", "頂部四分頁＋原址刷題", "Top bar views", "一鍵切換學科目錄、Awesome Math 335、互動工作台、指南簡報及原址刷題。"),
    ("2", "M0／M2 雙軌篩選", "Filter M0 / M2", "一鍵按 M0 必修、M2 延伸或國際進階 Awesome Math 精準過濾。"),
    ("3", "頁內多標籤操作", "In-page workbench", "點擊「頁內啟動」即可在同頁開啟多個實驗室，支援 iPad 與桌面。"),
    ("4", "Awesome Math 抽屜", "Awesome drawer", "工作台頂欄「Awesome Math」與各工具右下角「📚 Awesome Math」即時篩選。"),
    ("5", "雙語、主題與 QR", "Bilingual & QR", "右上角切換中／英與淺／深色主題，隨時查看公式說明與二維碼。"),
]
y = 1.95
for num, zh, en, note in steps:
    box(s, 0.62, y, 6.05, 0.72, fill=SURFACE, line=BORDER, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.14)
    box(s, 0.80, y + 0.16, 0.40, 0.40, fill=INDIGO_L, shape=MSO_SHAPE.OVAL)
    text(s, 0.80, y + 0.21, 0.40, 0.30, [{"t": num, "size": 11, "bold": True, "color": INDIGO}], align=PP_ALIGN.CENTER)
    text(s, 1.32, y + 0.11, 2.25, 0.28, [{"t": zh, "size": 11, "bold": True, "color": INK}])
    text(s, 1.32, y + 0.41, 2.25, 0.24, [{"t": en, "size": 8, "color": MUTED, "italic": True}])
    text(s, 3.62, y + 0.17, 2.95, 0.46, [{"t": note, "size": 8.4, "color": INK2}], spacing=1.15)
    y += 0.80

home = SHOTS / "hub-home.png"
if home.exists():
    dest = fit_16x9(home, CROP_DIR / "home.jpg")
    box(s, 6.95, 1.95, 5.78, 3.40, fill=SURFACE, line=BORDER, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.05)
    s.shapes.add_picture(str(dest), Inches(7.05), Inches(2.05), width=Inches(5.58))
    text(s, 6.95, 5.45, 5.78, 0.30, [{"t": "新版統一首頁：Awesome Math 335 專頁 + 原址刷題入口 + M0/M2 篩選", "size": 8.2, "color": MUTED}])
text(s, 6.95, 5.82, 5.78, 1.00, [
    [{"t": "所有 26 個自家教學實驗室均直接託管於 kingtmc314.github.io/maths-hub/apps/，點開即用；335 項 Awesome Math 資源與 3 個原址刷題平台皆於導覽列一鍵直達。", "size": 8.6, "color": INK2}],
    [{"t": "All 26 self-built studios run directly from GitHub Pages apps/, while 335 Awesome Math resources and 3 practice portals launch straight from the navbar.", "size": 8.0, "color": MUTED, "italic": True}],
], spacing=1.20)
footer(s)
add_slide_meta(s, "nav", "如何使用統一單頁版 Maths Hub", "How to use the unified Maths Hub")

# ── category slides ────────────────────────────────────────────────────────
CAT_COLORS = {
    "resources": (CYAN, CYAN_L),
    "core": (AMBER, AMBER_L),
    "m2": (INDIGO, INDIGO_L),
    "other": (VIOLET, VIOLET_L),
}


def track_badge_style(tool: dict):
    tr = tool.get("track") or ""
    if tr == "M2":
        track_lbl, fill, col = "M2 延伸", EMERALD_L, EMERALD
    elif tr == "M0":
        track_lbl, fill, col = "M0 必修", BLUE_L, BLUE
    else:
        track_lbl, fill, col = "M0 + M2", INDIGO_L, INDIGO
    host_lbl = "保留原址 ↗" if tool.get("origin") == "external-practice" else "頁內整合"
    return f"{track_lbl} · {host_lbl}", fill, col


def tool_card(s, x, y, w, h, tool: dict, accent):
    """One tool per category page: full uncropped screenshot, track badge, bilingual features & QR slot."""
    card = box(s, x, y, w, h, fill=SURFACE, line=BORDER,
               shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.025)
    card.name = "MATHSHUB_TOOL_CARD::" + tool["url"]
    box(s, x, y, 0.07, h, fill=accent)

    # Exact zh title (matched by add_deck_qr.py & test_deck_categories.py)
    text(s, x + 0.28, y + 0.15, 8.70, 0.38,
         [{"t": tool["zh"], "size": 20, "bold": True, "color": INK}])
    text(s, x + 0.28, y + 0.56, 8.70, 0.25,
         [{"t": tool["en"], "size": 11, "color": MUTED, "italic": True}])

    # M0/M2 & hosting badge at top-right of card header
    badge_text, badge_bg, badge_fg = track_badge_style(tool)
    box(s, x + 9.25, y + 0.20, 2.55, 0.34, fill=badge_bg, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.28)
    text(s, x + 9.25, y + 0.25, 2.55, 0.25,
         [{"t": badge_text, "size": 9.2, "bold": True, "color": badge_fg}],
         align=PP_ALIGN.CENTER)

    img = screenshot_for(tool)
    if img:
        with Image.open(img) as image:
            iw, ih = image.size
        scale = min(5.75 / iw, 3.58 / ih)
        sw, sh = iw * scale, ih * scale
        picture = s.shapes.add_picture(
            str(img),
            Inches(x + 0.30 + (5.75 - sw) / 2),
            Inches(y + 0.92 + (3.58 - sh) / 2),
            width=Inches(sw),
            height=Inches(sh),
        )
        picture.name = "MATHSHUB_SCREENSHOT::" + tool["url"]
        picture._element.xpath(".//p:cNvPr")[0].set(
            "descr",
            json.dumps(
                {
                    "url": tool["url"],
                    "source": img.relative_to(ROOT).as_posix(),
                    "fit": "contain",
                    "section": tool.get("section_id", ""),
                },
                ensure_ascii=False,
            ),
        )
        text(s, x + 0.30, y + 4.55, 5.75, 0.17,
             [{"t": "2026 最新實測介面 · 完整截圖 / Latest live interface · full screenshot", "size": 7.5, "color": MUTED}])
    else:
        text(s, x + 0.30, y + 1.20, 5.75, 0.60,
             [{"t": "尚未提供介面截圖 / Interface screenshot not yet available", "size": 12, "color": MUTED}])

    paragraphs = []
    for zh, en in zip(detail(tool, "zh")[:3], detail(tool, "en")[:3]):
        paragraphs.append([{"t": "• " + zh, "size": 10.2, "color": INK2}])
        paragraphs.append([{"t": en, "size": 8.6, "color": MUTED}])
    text(s, x + 6.42, y + 0.90, 5.36, 2.20, paragraphs, spacing=1.14, space_after=4)

    # Latest URL (clickable hyperlink) — display clean path without trailing /index.html
    url_label = re.sub(r"/index\.html$", "/", norm(tool["url"]))
    url_pt = 7.2 if len(url_label) > 52 else 7.8
    link = text(s, x + 6.42, y + 3.92, 4.04, 0.56,
                [{"t": url_label, "size": url_pt, "color": accent, "bold": True, "url": tool["url"]}],
                spacing=1.15)
    link.text_frame.paragraphs[0].runs[0].hyperlink.address = tool["url"]

    # Reserved QR slot filled & verified by add_deck_qr.py
    slot = box(s, x + 10.57, y + 3.18, 1.35, 1.35)
    slot.name = "MATHSHUB_QR_SLOT::" + tool["url"]
    text(s, x + 10.42, y + 4.55, 1.65, 0.17,
         [{"t": "掃碼開啟 / Scan to open", "size": 7.2, "color": MUTED}], align=PP_ALIGN.CENTER)


group_idx = 0
for sec in SECTIONS:
    if sec["id"] == "other":
        continue
    accent, _ = CAT_COLORS[sec["id"]]
    for sub_zh, title_zh, title_en, lead_zh, lead_en, tool_ids in sec["groups"]:
        group_idx += 1
        tools = [TOOL_BY_ID[tid] for tid in tool_ids]
        for pi, tool in enumerate(tools):
            s = slide()
            tzh = title_zh + (f"（{pi + 1}/{len(tools)}）" if len(tools) > 1 else "")
            ten = title_en + (f" ({pi + 1}/{len(tools)})" if len(tools) > 1 else "")
            header(s, f"CATEGORY · 類別 {group_idx:02d}", tzh, ten, accent=accent)
            text(s, 0.85, 1.81, 5.75, 0.25, [{"t": lead_zh, "size": 8.5, "color": INK2}])
            text(s, 6.72, 1.81, 5.80, 0.27, [{"t": lead_en, "size": 7.5, "color": MUTED}])
            tool_card(s, 0.62, 2.10, 12.1, 4.78, tool, accent)
            footer(s)
            add_slide_meta(
                s,
                "category",
                tzh,
                ten,
                [f"{tool['zh']}：{detail(tool, 'zh')[0]}"],
                [f"{tool['en']}: {detail(tool, 'en')[0]}"],
            )
            slides_meta[-1].update({
                "section_id": sec["id"],
                "subcategory_zh": sub_zh or "",
                "tools": [tool["url"]],
            })

# ── other tools table ──────────────────────────────────────────────────────
s = slide()
accent, _ = CAT_COLORS["other"]
others = next(sec for sec in SECTIONS if sec["id"] == "other")["tools"]
header(s, "CATEGORY · 類別 08", "其他國際數學工具", "Other International Mathematics Tools", accent=accent)
text(s, 0.85, 1.62, 11.9, 0.30, [{"t": "外部通用平台（其中 Desmos 與 GeoGebra 亦已整合至頁內工作台），適合驗證答案、延伸探究及製作教材。", "size": 9.8, "color": INK2}])
text(s, 0.85, 1.88, 11.9, 0.28, [{"t": "General platforms (Desmos & GeoGebra also embedded in Workbench) for verification, inquiry and courseware.", "size": 8.8, "color": MUTED, "italic": True}])

top, row_h = 2.40, 0.52
box(s, 0.62, top, 12.1, 0.38, fill=RGBColor(0xF0, 0xEC, 0xFF), shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.12)
text(s, 0.85, top + 0.09, 2.6, 0.24, [{"t": "工具 / Tool", "size": 9, "bold": True, "color": accent}])
text(s, 3.60, top + 0.09, 2.4, 0.24, [{"t": "類型 / Type", "size": 9, "bold": True, "color": accent}])
text(s, 6.10, top + 0.09, 6.4, 0.24, [{"t": "最適合 / Best for", "size": 9, "bold": True, "color": accent}])
TYPES = {
    "wolfram-alpha": ("通用引擎", "Universal engine"),
    "symbolab": ("逐步解題", "Step solver"),
    "desmos": ("圖形計算", "Graphing"),
    "geogebra": ("動態幾何", "Dynamic geometry"),
    "matlab": ("數值計算", "Numerical"),
    "maple": ("符號運算", "CAS"),
    "mathway": ("快速查核", "Quick check"),
    "gmath": ("本地課件", "HK applets"),
}
y = top + 0.46
for t in others:
    typ_zh, typ_en = TYPES.get(t["id"], ("工具", "Tool"))
    box(s, 0.62, y, 12.1, row_h - 0.06, fill=SURFACE, line=BORDER, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.10)
    text(s, 0.85, y + 0.05, 2.6, 0.22, [{"t": t["zh"], "size": 9.6, "bold": True, "color": INK, "url": t["url"]}])
    text(s, 0.85, y + 0.26, 2.6, 0.18, [{"t": t["host"], "size": 7.0, "color": MUTED}])
    text(s, 3.60, y + 0.11, 2.4, 0.24, [{"t": f"{typ_zh} · {typ_en}", "size": 8.4, "color": accent, "bold": True}])
    text(s, 6.10, y + 0.10, 6.45, 0.30, [{"t": detail(t, "zh")[0], "size": 8.2, "color": INK2}])
    y += row_h
footer(s)
add_slide_meta(
    s,
    "category",
    "其他國際數學工具",
    "Other International Math Tools",
    [f"{t['zh']}：{detail(t, 'zh')[0]}" for t in others],
    [f"{t['en']}: {detail(t, 'en')[0]}" for t in others],
)

# ── awesome math showcase 1: 335 resources across 11 domains ───────────────
s = slide()
header(
    s,
    "AWESOME MATH · 國際數學精選資源庫",
    f"Awesome Math {AWESOME_COUNT} 項免費資源整合（11 大領域）",
    "Top-navbar dedicated library · 11 math domains × 7 resource types · instant search & filtering",
    accent=TEAL,
)
# Left card: live Awesome Math Atlas screenshot + deep link
box(s, 0.62, 1.92, 6.38, 4.88, fill=SURFACE, line=BORDER, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.04)
box(s, 0.62, 1.92, 0.07, 4.88, fill=TEAL)
am_atlas_shot = SHOTS / "hub-awesome-atlas.png"
if am_atlas_shot.exists():
    s.shapes.add_picture(str(am_atlas_shot), Inches(0.80), Inches(2.04), width=Inches(6.05))
text(s, 0.80, 5.92, 6.05, 0.28, [
    {"t": "點擊頂部導覽列「Awesome Math 335」即進入 11 領域 × 7 類型即時篩選專頁", "size": 8.4, "color": INK2}
])
text(s, 0.80, 6.26, 6.05, 0.34, [
    {"t": "https://kingtmc314.github.io/maths-hub/#view=awesome", "size": 8.8, "bold": True, "color": TEAL, "url": "https://kingtmc314.github.io/maths-hub/#view=awesome"}
])

# Right card: 7 resource types + 11 math domains count breakdown
box(s, 7.18, 1.92, 5.54, 4.88, fill=SURFACE, line=BORDER, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.04)
text(s, 7.42, 2.06, 5.10, 0.28, [{"t": "7 大資源類型篩選 / Seven Filterable Types", "size": 10.5, "bold": True, "color": TEAL}])
am_items = [r for r in CATALOG["resources"] if r.get("origin") == "awesome-math"]
type_counts = {}
for r in am_items:
    type_counts[r.get("type", "")] = type_counts.get(r.get("type", ""), 0) + 1
type_summary_zh = (
    f"電子教材書目 {type_counts.get('textbook', 0)} · 數學軟件與 AI {type_counts.get('software', 0)} · "
    f"影片課程 {type_counts.get('video', 0)} · 名校講義 {type_counts.get('notes', 0)} · "
    f"參考百科 {type_counts.get('reference', 0)} · 期刊社群 {type_counts.get('community', 0)} · "
    f"自學平台 {type_counts.get('platform', 0)}"
)
box(s, 7.42, 2.40, 5.06, 0.62, fill=EMERALD_L, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.14)
text(s, 7.56, 2.47, 4.80, 0.50, [{"t": type_summary_zh, "size": 8.3, "bold": True, "color": EMERALD}], spacing=1.22)

text(s, 7.42, 3.14, 5.10, 0.28, [{"t": "11 大數學領域分布 / Coverage Across 11 Domains", "size": 10.5, "bold": True, "color": INK}])
dom_counts = {}
for r in am_items:
    dom_counts[r.get("domain", "")] = dom_counts.get(r.get("domain", ""), 0) + 1
dom_rows = [(d.get("short_zh") or d["zh"], d.get("short_en") or d["en"], dom_counts.get(d["id"], 0)) for d in CATALOG["domains"]]
for idx, (dzh, den, cnt) in enumerate(dom_rows):
    col = idx % 2
    row = idx // 2
    dx = 7.42 + col * 2.58
    dy = 3.48 + row * 0.44
    box(s, dx, dy, 2.46, 0.37, fill=BG, line=BORDER, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.16)
    text(s, dx + 0.12, dy + 0.07, 1.85, 0.24, [{"t": dzh, "size": 8.4, "bold": True, "color": INK}])
    text(s, dx + 1.92, dy + 0.07, 0.44, 0.24, [{"t": str(cnt), "size": 8.6, "bold": True, "color": TEAL}], align=PP_ALIGN.RIGHT)

text(s, 7.42, 6.24, 5.06, 0.36, [
    {"t": "體系來源：github.com/rossant/awesome-math", "size": 8.4, "bold": True, "color": INDIGO, "url": "https://github.com/rossant/awesome-math"}
])
footer(s)
add_slide_meta(
    s,
    "awesome",
    "Awesome Math 國際資源庫（335 項）",
    "Awesome Math Curated Library (335 Resources)",
    [f"完整收錄 {AWESOME_COUNT} 項免費數學資源，按 11 大領域與 7 大類型即時篩選"],
    [f"All {AWESOME_COUNT} curated resources across 11 math domains and 7 resource types"],
)

# ── awesome math showcase 2: embedded drawers & workbench sidebar ──────────
s = slide()
header(
    s,
    "AWESOME MATH · 教學工具融合",
    "互動工具內嵌 Awesome Math 抽屜與工作台側欄",
    "Topic-matched videos, textbooks & notes right inside every lab and the Live Workbench",
    accent=EMERALD,
)
# Left card: Workbench topbar Awesome Math button + side panel
box(s, 0.62, 1.92, 5.95, 4.88, fill=SURFACE, line=BORDER, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.04)
box(s, 0.62, 1.92, 0.07, 4.88, fill=EMERALD)
text(s, 0.84, 2.04, 5.55, 0.28, [{"t": "01 工作台頂欄「Awesome Math」即時側欄（全 28 工具適用）", "size": 10.6, "bold": True, "color": INK}])
text(s, 0.84, 2.33, 5.55, 0.22, [{"t": "Workbench sidebar button covering all 28 labs (incl. Locus Lab, Desmos & GeoGebra)", "size": 7.6, "color": MUTED, "italic": True}])
wb_shot = SHOTS / "hub-guide.png"
if wb_shot.exists():
    s.shapes.add_picture(str(wb_shot), Inches(0.84), Inches(2.60), width=Inches(5.52))
text(s, 0.84, 6.14, 5.52, 0.56, [
    [{"t": "頂欄實時顯示該課題資源數（例：68 項），點擊即在工具旁展開搜尋、子分類與類型篩選。", "size": 8.4, "color": INK2}],
    [{"t": "One click opens searchable, topic-matched Awesome Math links side-by-side.", "size": 7.5, "color": MUTED, "italic": True}],
], spacing=1.18)

# Right card: Standalone in-tool floating 📚 Awesome Math drawer
box(s, 6.77, 1.92, 5.95, 4.88, fill=SURFACE, line=BORDER, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.04)
box(s, 6.77, 1.92, 0.07, 4.88, fill=TEAL)
text(s, 6.99, 2.04, 5.55, 0.28, [{"t": "02 獨立工具右下角「📚 Awesome Math」浮動抽屜（25 升級工具）", "size": 10.6, "bold": True, "color": INK}])
text(s, 6.99, 2.33, 5.55, 0.22, [{"t": "Embedded Shadow-DOM drawer inside all 25 upgraded studios (Locus Lab preserved exempt)", "size": 7.6, "color": MUTED, "italic": True}])
drawer_shot = SHOTS / "hub-awesome-drawer.png"
if drawer_shot.exists():
    s.shapes.add_picture(str(drawer_shot), Inches(6.99), Inches(2.60), width=Inches(5.52))
text(s, 6.99, 6.14, 5.52, 0.56, [
    [{"t": "即使以獨立網址或 QR 開啟單一實驗室，右下角「📚 Awesome Math」抽屜亦可隨時查閱教材。", "size": 8.4, "color": INK2}],
    [{"t": "Works even when opening any upgraded lab standalone via direct URL or QR code.", "size": 7.5, "color": MUTED, "italic": True}],
], spacing=1.18)
footer(s)
add_slide_meta(
    s,
    "awesome",
    "工具內嵌 Awesome Math 抽屜與工作台側欄",
    "Embedded Awesome Math Drawers & Workbench Sidebar",
    ["工作台頂欄一鍵展開對應課題 Awesome Math 側欄；25 個升級工具亦內嵌獨立浮動抽屜"],
    ["Workbench side panel covers all 28 labs; 25 upgraded studios also embed a standalone drawer"],
)

# ── choose by learning goal ────────────────────────────────────────────────
s = slide()
header(s, "WORKFLOW · 選工具", "按學習目標選工具（M0／M2 實戰配搭）", "Six teaching & study workflows across M0 Core and M2 Extended", accent=TEAL)
goals = [
    ("建立直覺與代數概念", "Build visual algebra intuition", "圖像變換、二次函數、多項式、百分法、MathFlow", "先拖動參數觀察曲線與條形變化，再配合公式整理概念。"),
    ("計算機與應試實戰", "Calculator & exam readiness", "DualCalc (Casio 雙機)、DSE 詳細分析（2026 分數線）", "用原裝鍵盤練熟 Prog 與操作次序，再查 2026 分數線訂目標。"),
    ("統計探究與概率模擬", "Statistics & 3D probability", "StatSpace、排列組合概率、3D 六合彩攪珠機", "先估計再做 3D 攪珠與蒙地卡羅大數模擬，比較實驗與理論期望值。"),
    ("平面與立體空間推理", "2D & 3D spatial reasoning", "60fps 2D/3D 三角、圓幾何、演繹幾何、立體切面", "由平面定理、展開圖升至 3D 立體，即時看二面角與線面角推導。"),
    ("M2 微積分與線代", "M2 calculus & linear algebra", "線性代數套件、曲線描繪、面積體積、不定／定積分", "以精確分數與 3D 旋轉體輔助理解，徹底消除計算誤差。"),
    ("無限操題與延伸自學", "Drilling & global extension", "導覽列「Awesome Math 335」＋「原址練習／刷題 3」", "概念懂後於導覽列一鍵查閱國際教材，或直達核心訓練／MathEagle／CalcQuest 操練。"),
]
y = 1.95
for i, (zh, en, tools_txt, note) in enumerate(goals):
    col = i % 2
    row = i // 2
    x = 0.62 + col * 6.13
    yy = y + row * 1.62
    box(s, x, yy, 5.98, 1.46, fill=SURFACE, line=BORDER, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.07)
    box(s, x, yy, 0.07, 1.46, fill=TEAL)
    text(s, x + 0.26, yy + 0.12, 5.5, 0.28, [{"t": zh, "size": 12, "bold": True, "color": INK}])
    text(s, x + 0.26, yy + 0.38, 5.5, 0.22, [{"t": en, "size": 8, "color": MUTED, "italic": True}])
    text(s, x + 0.26, yy + 0.65, 5.5, 0.26, [{"t": tools_txt, "size": 8.6, "bold": True, "color": TEAL}])
    text(s, x + 0.26, yy + 0.95, 5.5, 0.42, [{"t": note, "size": 8.1, "color": INK2}])
footer(s)
add_slide_meta(s, "workflow", "按學習目標選工具", "Choose by learning goal")

# ── teaching & FAQ ─────────────────────────────────────────────────────────
s = slide()
header(s, "PRACTICE · 實踐", "課堂教學常規與常見問題", "Single-page classroom routines & FAQ", accent=AMBER)
tips_zh = [
    "先做後講：在 iPad／桌面一頁內調動參數，讓學生口述圖像變化再總結公式。",
    "一頁雙軌：課堂前切換 M0 必修或 M2 延伸篩選，免卻無關工具干擾視線。",
    "步步留痕：配合 DualCalc PDF 程式手冊與 2D/3D 三角 PDF 推導，強化書面步驟。",
    "以數據備戰：在 DSE 數據分析查看 2012–2026 弱項題，再用導覽列原址刷題鞏固。",
]
tips_en = [
    "Explore before telling: adjust parameters on one iPad/desktop screen before introducing formulas.",
    "Track focus: toggle M0 Core or M2 Extended so students see only syllabus-relevant labs.",
    "Exportable working: pair DualCalc A4 Prog PDFs and 2D/3D Trig PDFs with written homework.",
    "Data-driven revision: spot 2012–2026 low-scoring topics, then drill via the navbar practice portals.",
]
box(s, 0.62, 1.90, 6.00, 4.10, fill=SURFACE, line=BORDER, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.05)
text(s, 0.90, 2.05, 5.4, 0.30, [{"t": "四項課堂常規 / Four classroom routines", "size": 11, "bold": True, "color": AMBER}])
y = 2.45
for zh, en in zip(tips_zh, tips_en):
    text(s, 0.90, y, 5.45, 0.34, [{"t": zh, "size": 8.5, "color": INK2}], spacing=1.15)
    text(s, 0.90, y + 0.38, 5.45, 0.34, [{"t": en, "size": 7.5, "color": MUTED, "italic": True}], spacing=1.10)
    y += 0.86

faq = [
    ("全部工具都在 GitHub Pages 嗎？", "26 個自家互動教學實驗室均已打包部署於本網站 apps/；3 個無限刷題平台則保留原址並置於導覽列直達。"),
    ("iPad 可以一頁完整顯示嗎？", "全部升級工具已針對 iPad（1024×768）與桌面（1440×900）實測單頁零橫向／縱向溢出。"),
    ("2026 DSE 分數線來自哪裡？", "直接同步自 M0（Weighting and Cut-off，滿分 175）及 M2（Cut-off，滿分 100）試算表數據。"),
    ("Awesome Math 資源在哪裡？", "三大入口：頂部導覽列「Awesome Math 335」專頁、工作台頂欄「Awesome Math」側欄、以及各升級工具右下角「📚 Awesome Math」抽屜。"),
]
box(s, 6.85, 1.90, 5.88, 4.10, fill=SURFACE, line=BORDER, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.05)
text(s, 7.13, 2.05, 5.3, 0.30, [{"t": "常見問題 / FAQ", "size": 11, "bold": True, "color": INDIGO}])
y = 2.45
for q, a in faq:
    text(s, 7.13, y, 5.3, 0.25, [{"t": q, "size": 8.8, "bold": True, "color": INK}])
    text(s, 7.13, y + 0.26, 5.3, 0.52, [{"t": a, "size": 7.9, "color": INK2}], spacing=1.15)
    y += 0.86
footer(s)
add_slide_meta(s, "practice", "課堂教學常規與常見問題", "Teaching routines and FAQ")

# ── access & preserved practice portals ────────────────────────────────────
s = slide()
header(s, "ACCESS · 入口", "統一入口、保留原址刷題與自動更新", "Unified Hub entry, preserved practice portals & single-source sync", accent=INDIGO)
links = [
    ("Maths Learning Hub 統一入口（首頁 & 工作台）", "Unified Atlas & Live Workbench", "https://kingtmc314.github.io/maths-hub/"),
    ("HKDSE 核心題型訓練 (M0 · 保留原址)", "HKDSE Core Topics Training (Original URL)", "https://kingtmc314.github.io/hkdse-training/"),
    ("DSE M2 微積分遊戲 CalcQuest (M2 · 保留原址)", "DSE M2 Calculus Game (Original URL)", "https://calcquest.kingaihome.org/"),
    ("數學飛鷹計劃 MathEagle (M0 · 保留原址)", "Mathematics Enrichment Scheme (Original URL)", "https://matheagle.kingaihome.org/"),
]
y = 1.95
for zh, en, url in links:
    box(s, 0.62, y, 6.00, 0.88, fill=SURFACE, line=BORDER, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.10)
    text(s, 0.88, y + 0.12, 5.5, 0.28, [{"t": zh, "size": 10.2, "bold": True, "color": INK}])
    text(s, 0.88, y + 0.40, 5.5, 0.20, [{"t": en, "size": 7.8, "color": MUTED, "italic": True}])
    text(s, 0.88, y + 0.61, 5.5, 0.22, [{"t": url, "size": 8.0, "color": INDIGO, "bold": True, "url": url}])
    y += 0.98

box(s, 6.85, 1.95, 5.88, 3.88, fill=INDIGO_L, line=RGBColor(0xC5, 0xD0, 0xF5), shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.05)
text(s, 7.13, 2.12, 5.3, 0.30, [{"t": "單一資料來源與自動同步 / Single Source & Auto-Sync", "size": 11, "bold": True, "color": INDIGO}])
auto_zh = [
    "本簡報直接由 data/catalog.js 自動生成，確保與線上網站完全一致。",
    "每次建置同步核對全部 29 張最新截圖 SHA-256 及 37 個精確網址二維碼。",
    "所有二維碼均經 zxing-cpp 於 96 / 150 DPI 實測解碼驗證，絕不失效。",
    "DSE 試題與 M0／M2 分數線支援一鍵同步 Google Sheets 最新年度數據。",
]
auto_en = [
    "Generated directly from data/catalog.js so slides always mirror the live unified Hub.",
    "Each build verifies SHA-256 digests of all 29 screenshots and all 37 exact-URL QR codes.",
    "Every QR code is decoded at 96 & 150 DPI via zxing-cpp to guarantee instant scanning.",
    "DSE exam stats & M0/M2 grade cutoffs sync directly from authorised Google Sheets.",
]
y = 2.50
for zh, en in zip(auto_zh, auto_en):
    text(s, 7.13, y, 5.35, 0.30, [{"t": f"• {zh}", "size": 8.6, "color": INK2}], spacing=1.15)
    text(s, 7.13, y + 0.31, 5.35, 0.30, [{"t": en, "size": 7.4, "color": MUTED, "italic": True}], spacing=1.10)
    y += 0.82

text(s, 0.62, 6.08, 12.1, 0.28, [{"t": "所有工具均免費供師生教學與自學使用；外部平台各自受其服務條款約束，課堂使用前請先確認學校政策。", "size": 8.8, "color": INK2}])
text(s, 0.62, 6.35, 12.1, 0.26, [{"t": "All Hub tools are free for teaching and self-study; external platforms follow their own terms of use.", "size": 8.0, "color": MUTED, "italic": True}])
footer(s)
add_slide_meta(s, "access", "統一入口、保留原址刷題與自動更新", "Access, practice portals & auto-sync")

# ── closing ────────────────────────────────────────────────────────────────
s = slide()
box(s, 0, 0, W, H, fill=INDIGO)
text(s, 1.0, 1.95, 11.3, 0.40, [{"t": "UNIFIED MATHS LEARNING HUB · 2026 EDITION", "size": 11, "bold": True, "color": RGBColor(0xC7, 0xD2, 0xFF)}])
text(s, 1.0, 2.42, 11.3, 0.90, [{"t": "一個單頁入口，貫穿整個中學數學課程", "size": 32, "bold": True, "color": RGBColor(0xFF, 0xFF, 0xFF)}])
text(s, 1.0, 3.38, 11.3, 0.60, [{"t": "One unified single-page hub across HKDSE M0 Core, M2 Extended & global maths", "size": 15, "color": RGBColor(0xD7, 0xDF, 0xFF)}])
text(s, 1.0, 4.30, 11.3, 0.35, [{"t": f"{BUNDLED_COUNT} 個頁內互動實驗室 · {EXTERNAL_PRACTICE_COUNT} 個原址刷題平台 · {AWESOME_COUNT} 項 Awesome Math 資源 · 2026 最新截圖與 QR", "size": 11.5, "color": RGBColor(0xB9, 0xC7, 0xFF)}])
text(s, 1.0, 4.68, 11.3, 0.35, [{"t": f"{BUNDLED_COUNT} bundled interactive labs · {EXTERNAL_PRACTICE_COUNT} original-URL practice portals · {AWESOME_COUNT} references · 2026 screenshots & QRs", "size": 10, "color": RGBColor(0x9F, 0xB0, 0xF5)}])
box(s, 1.0, 5.36, 3.6, 0.06, fill=TEAL)
box(s, 1.0, 5.58, 5.15, 0.50, fill=SURFACE, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.28)
text(s, 1.20, 5.69, 4.75, 0.30, [
    {"t": "https://kingtmc314.github.io/maths-hub/", "size": 11.5, "bold": True, "color": INDIGO, "url": "https://kingtmc314.github.io/maths-hub/"}
])
add_slide_meta(s, "closing", "一個單頁入口，貫穿整個中學數學課程", "One unified hub across secondary mathematics")

# ── save & validate screenshots + QR augmentation ──────────────────────────
pptx_path = OUT_DIR / "maths-hub-tools-guide.pptx"
capture_file = SHOTS / "capture-manifest.json"
screenshots_updated = None
if capture_file.exists():
    captures = {row["slug"]: row for row in json.loads(capture_file.read_text(encoding="utf-8"))["captures"]}
    capture_times = []
    for tool in ALL_TOOLS:
        shot = screenshot_for(tool)
        if not shot:
            continue
        row = captures.get(shot.stem)
        if (
            not row
            or row["status"] != "ok"
            or row["source_url"] != tool["url"]
            or row["sha256"] != hashlib.sha256(shot.read_bytes()).hexdigest()
        ):
            raise ValueError(f"Screenshot capture record is missing or stale: {tool['zh']} ({shot.stem})")
        capture_times.append(datetime.fromisoformat(row["captured_at"]))
    if capture_times:
        screenshots_updated = max(capture_times).astimezone(
            timezone(timedelta(hours=8))
        ).strftime("%Y-%m-%d %H:%M (HKT)")

prs.save(pptx_path)

digest = hashlib.sha256()
for f in ("index.html", "data/catalog.js", "guide.md"):
    if (ROOT / f).exists():
        digest.update((ROOT / f).read_bytes())
version = digest.hexdigest()[:10]
built = datetime.now(timezone(timedelta(hours=8))).strftime("%Y-%m-%d %H:%M (HKT)")

manifest = {
    "version": version,
    "built": built,
    "tool_count": TOTAL,
    "categories": [
        {"id": s["id"], "zh": s["zh"], "en": s["en"], "count": len(s["tools"]), "subs": s["subs"]}
        for s in SECTIONS
    ],
    "file": "assets/deck/maths-hub-tools-guide.pptx",
    "slides": len(slides_meta),
}
if screenshots_updated:
    manifest["screenshots_updated"] = screenshots_updated
(OUT_DIR / "deck-manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

web = {
    "manifest": manifest,
    "sections": [
        {
            "id": sec["id"],
            "zh": sec["zh"],
            "en": sec["en"],
            "subs": sec["subs"],
            "tools": [
                {
                    "id": t["id"],
                    "origin": t["origin"],
                    "track": t["track"],
                    "zh": t["zh"],
                    "en": t["en"],
                    "desc_zh": t["desc_zh"],
                    "desc_en": t["desc_en"],
                    "url": t["url"],
                    "host": t["host"],
                    "points_zh": detail(t, "zh"),
                    "points_en": detail(t, "en"),
                    "subcategory_zh": t.get("subcategory_zh", ""),
                    "subcategory_en": t.get("subcategory_en", ""),
                    "shot": screenshot_for(t).relative_to(ROOT).as_posix() if screenshot_for(t) else None,
                }
                for t in sec["tools"]
            ],
        }
        for sec in SECTIONS
    ],
    "slides": slides_meta,
}

# QR augmentation edits the saved PPTX in place, generates exact QR PNGs, and verifies all 37 QRs!
augment_deck(pptx_path, web, manifest)
(OUT_DIR / "deck-manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
(OUT_DIR / "slides-data.json").write_text(json.dumps(web, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

print(f"slides: {manifest['slides']}  tools: {TOTAL}  QR: {manifest.get('qr_count', 0)}  shots: {manifest.get('shot_count', 0)}  version: {manifest['version']}")
print(f"pptx:   {pptx_path}  ({pptx_path.stat().st_size / 1024:.0f} KB)")
