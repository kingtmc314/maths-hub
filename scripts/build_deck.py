#!/usr/bin/env python3
"""
Build the bilingual Maths Learning Hub tool guide deck.

The deck is generated from index.html (single source of truth) so that any
change to the hub's tool list, names, descriptions or categories is reflected
in the PowerPoint and in the web viewer on the next build.

Outputs
-------
assets/deck/maths-hub-tools-guide.pptx   downloadable PowerPoint
assets/deck/slides-data.json             data used by deck.html viewer
assets/deck/deck-manifest.json           version / hash / counts / date

Usage:  python3 scripts/build_deck.py
"""

from __future__ import annotations

import hashlib
import json
import re
from datetime import datetime, timezone, timedelta
from pathlib import Path

from bs4 import BeautifulSoup
from PIL import Image
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.util import Emu, Inches, Pt

from add_deck_qr import augment_deck
from sync_guide_navigation import main as sync_guide_navigation
from sync_guide_markdown import main as sync_guide_markdown

ROOT = Path(__file__).resolve().parent.parent
SHOTS = ROOT / "assets" / "screenshots"
OUT_DIR = ROOT / "assets" / "deck"
OUT_DIR.mkdir(parents=True, exist_ok=True)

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

CJK = "Noto Sans TC"
W, H = 13.333, 7.5  # inches, 16:9

# ── curated bilingual detail, keyed by normalised URL ──────────────────────
DETAIL = {
    "kingtmc314.github.io/hkdse-training": {
        "zh": ["15 個必修核心課題、45 個動畫例題；逐步推導與常見失誤提示",
               "基礎／進階隨機選擇題，即時回饋及可展開的步驟詳解",
               "15 課題綜合隨機測驗、中英切換及即時練習指標"],
        "en": ["15 selected Core topics and 45 animated examples, with steps and exam-trap hints",
               "Foundation/Advanced random MC questions with feedback and expandable solutions",
               "15-topic mixed random quiz, bilingual interface and live practice indicators"],
    },
    "mathcalc.kingaihome.org": {
        "zh": ["fx-50FH II／fx-3650P II 雙機按鍵模擬、逐步教學及計算紀錄",
               "分類 Prog 程式庫、語法檢查、P1–P4 管理及容量估算",
               "匯出 A4 程式手冊；非官方模擬器，重要結果及程式須以真機核對"],
        "en": ["Two-model keypad simulation, guided demos and calculation history for fx-50FH II / fx-3650P II",
               "Categorised Prog library, syntax checking, P1–P4 management and estimated byte usage",
               "Export A4 program handbooks; non-official simulator—verify important results and programs on a real calculator"],
    },
    "matheagle.kingaihome.org": {
        "zh": ["數學飛鷹計劃：動畫拆解思路與原創 DSE 風格練習",
               "學習計時、成果與反思紀錄，可上載照片或 PDF 供老師查看及簽署",
               "登入只限 @hoyu.edu.hk 學校電郵；學習紀錄及上載需要登入"],
        "en": ["Mathematics Enrichment Scheme: animated explanations and original DSE-style practice",
               "Study timer, learning and reflection records; upload photos or PDFs for teacher review and signature",
               "Sign-in is restricted to @hoyu.edu.hk school email; records and uploads require sign-in"],
    },
    "dsemathshubstat.kingaihome.org": {
        "zh": ["2012–2026 必修卷一、卷二及 M2 題目資料庫",
               "長題目顯示得分率，選擇題顯示 A–D 選項分布",
               "可按年份及課題篩選，並對照答案與常見失分位"],
        "en": ["Database of 2012–2026 Core Paper 1, Paper 2 and M2 questions",
               "Score rates for long questions; A–D option distribution for MC",
               "Filter by year and topic, then compare with answers and pitfalls"],
    },
    "percentlab.kingaihome.org": {
        "zh": ["百分數、百分比變化、折扣、利潤與簡單利息",
               "以生活化情境輸入整體與部分，即時看到百分比",
               "公式與數值並列，銜接初中數與量至高中必修"],
        "en": ["Percentages, percentage change, discount, profit and simple interest",
               "Enter whole and part values in everyday contexts to see the percentage",
               "Formula shown beside the numbers, bridging junior to senior Core"],
    },
    "dsegraphtransformation.kingaihome.org": {
        "zh": ["平移、反射、伸縮及組合變換四類操作",
               "對應 y = af(b(x−h)) + k 中每個參數的作用",
               "可逐步疊加變換，比較原圖與像的關係"],
        "en": ["Translation, reflection, stretch and combined transformations",
               "Maps each parameter in y = af(b(x−h)) + k to its visual effect",
               "Stack transformations step by step and compare image with pre-image"],
    },
    "quadraticfunctions.kingaihome.org": {
        "zh": ["互動拋物線，即時顯示頂點、對稱軸、根及截距",
               "調整 a、b、c 觀察開口方向、寬窄與位置變化",
               "以判別式連結代數條件與圖像特徵"],
        "en": ["Interactive parabola showing vertex, axis, roots and intercepts live",
               "Adjust a, b, c to see opening direction, width and position change",
               "Links the discriminant to visible graph features"],
    },
    "polynomial-dse.kingaihome.org": {
        "zh": ["多項式展開、因式分解與根的互動實驗",
               "係數改變時同步更新圖像、截距與根",
               "適合餘式定理、因式定理及圖像分析"],
        "en": ["Interactive expansion, factorisation and roots of polynomials",
               "Graph, intercepts and roots update as coefficients change",
               "Supports remainder theorem, factor theorem and graph analysis"],
    },
    "mathflow.kingaihome.org": {
        "zh": ["以動畫呈現幾何與代數概念的形成過程",
               "可調參數，觀察變量與不變量",
               "適合課堂引入新概念及要求學生描述規律"],
        "en": ["Animations reveal how geometric and algebraic ideas form",
               "Adjustable parameters expose what changes and what stays invariant",
               "Ideal for introducing concepts and asking students to describe patterns"],
    },
    "dselinearprog.kingaihome.org": {
        "zh": ["輸入不等式限制，自動繪出可行域",
               "比較頂點目標函數值，找出最大或最小值",
               "適合線性規劃應用題的圖像化解釋"],
        "en": ["Enter inequality constraints to plot the feasible region",
               "Compare objective values at vertices to locate the optimum",
               "Turns linear programming word problems into a visual argument"],
    },
    "stats-view-dse.kingaihome.org": {
        "zh": ["輸入或選用數據集，即時生成圖表",
               "集中趨勢、分散程度與圖表形狀並列比較",
               "適合統計探究、數據素養及校本評核"],
        "en": ["Enter or load a data set and generate charts instantly",
               "Compare central tendency, spread and shape side by side",
               "Suits statistical investigation, data literacy and SBA work"],
    },
    "kingtmc314.github.io/dse-pc-prob-calculator": {
        "zh": ["五步引導：選情境、設數量、選動作、加條件、看結果",
               "內建辦公室選拔、影畢業相、茶餐廳點菜、家庭聚餐情境",
               "支援 P(n,r)、C(n,r)、條件概率、互斥與獨立事件"],
        "en": ["Five guided steps: scenario, quantities, operation, conditions, result",
               "Built-in contexts: committee, graduation photo, cha chaan teng, family dinner",
               "Supports P(n,r), C(n,r), conditional, mutually exclusive and independent events"],
    },
    "furtherprob.kingaihome.org": {
        "zh": ["以生活化情境設定各結果及其概率",
               "大量重複模擬，比較實驗概率與理論概率",
               "以期望值評估長期平均，並說明期望值未必可出現"],
        "en": ["Set outcomes and probabilities in everyday scenarios",
               "Run repeated simulations and compare experimental with theoretical probability",
               "Use expected value for long-run averages, noting it need not be attainable"],
    },
    "mensuration-net.kingaihome.org": {
        "zh": ["立體圖形與展開圖互相對照，理解各面的組成",
               "改變尺寸或切面位置，觀察表面積、體積與截面",
               "適合圓柱、圓錐、球體及棱柱棱錐的度量課題"],
        "en": ["Compare solids with their nets to see how faces combine",
               "Change dimensions or section position to watch area, volume and section shape",
               "Covers cylinders, cones, spheres, prisms and pyramids"],
    },
    "dse2d3dtrigo.kingaihome.org": {
        "zh": ["先建底面（三角、四邊、五邊、六邊形），再升成立體",
               "正弦、餘弦定理逐步 LaTeX 推導，並列出四心與面積",
               "至少三個已知量（含一邊長）即可求解，可匯出 PDF"],
        "en": ["Build the base polygon first, then elevate the figure into 3D",
               "Step-by-step sine/cosine rule working, plus four centres and area",
               "Needs three knowns (at least one side); exports the working to PDF"],
    },
    "kingtmc314.github.io/locus-lab": {
        "zh": ["拖動動點，觀察軌跡如何形成",
               "比較固定點、固定線與固定距離條件的影響",
               "以坐標及距離條件驗證軌跡的幾何性質"],
        "en": ["Drag the moving point and watch the locus form",
               "Compare the effect of fixed points, fixed lines and fixed distances",
               "Verify locus properties with coordinates and distance conditions"],
    },
    "kingtmc314.github.io/circle-geometry": {
        "zh": ["圓心角、圓周角、弦、切線的互動圖形",
               "拖動圖形上的點，即時看到角度關係變化",
               "以定理驗證觀察，適合幾何證明的前置探究"],
        "en": ["Interactive figures for central/inscribed angles, chords and tangents",
               "Drag points to see angle relationships update in real time",
               "Verify observations with theorems — a lead-in to formal proof"],
    },
    "kingtmc314.github.io/m2-trig-lab": {
        "zh": ["正弦、餘弦、正切圖像的週期、振幅與平移",
               "調整參數，連結代數式與圖像變化",
               "以恆等式及圖像驗證三角方程的解，核心恆等式 sin²x + cos²x = 1"],
        "en": ["Period, amplitude and translations of sine, cosine and tangent graphs",
               "Adjust parameters to connect algebraic form with graph behaviour",
               "Verify trigonometric equations by identity and graph; key identity sin²x + cos²x = 1"],
    },
    "kingtmc314.github.io/conic-sections-visualizer": {
        "zh": ["同步 3D 雙圓錐切割與 2D 曲線：圓、橢圓、拋物線及雙曲線",
               "Dandelin 雙球、焦點／準線、光學反射及即時方程式",
               "連續動畫、圖卡匯出及分享；收錄為 M2 代數延伸探索"],
        "en": ["Synchronised 3D cone cuts and 2D circle, ellipse, parabola and hyperbola",
               "Dandelin spheres, foci/directrices, optical reflection and live equations",
               "Cutting animation, image-card export and sharing; M2 algebra enrichment"],
    },
    "miseriescalc.kingaihome.org": {
        "zh": ["輸入上下限及通項，推導 Σf(r) 的封閉式",
               "自動生成數學歸納法完整證明（基底、假設、步驟）",
               "數值代入驗證，並內建標準級數公式參考庫"],
        "en": ["Enter limits and general term to derive a closed form for Σf(r)",
               "Generates a full induction proof: basis, assumption, induction step",
               "Numerical verification plus a built-in reference of standard series"],
    },
    "dsem2linearalgebra.kingaihome.org": {
        "zh": ["加減、純量乘、矩陣乘、轉置及行列式（逐步展開）",
               "逆矩陣、特徵值與特徵向量、對角化及 Aⁿ",
               "支援 2×2 與 3×3，全部以分數、根號等精確值輸出"],
        "en": ["Add/subtract, scalar multiply, matrix product, transpose, determinant by expansion",
               "Inverse, eigenvalues and eigenvectors, diagonalisation and Aⁿ",
               "Supports 2×2 and 3×3 matrices with exact fractions and surds"],
    },
    "calcquest.kingaihome.org": {
        "zh": ["分階段遊戲任務，涵蓋微分、積分及曲線分析",
               "即時回饋與計分，適合温習課或翻轉課堂",
               "完成挑戰後可回到相應 M2 工具查看完整推導"],
        "en": ["Staged game missions covering differentiation, integration and curve analysis",
               "Instant feedback and scoring — suits revision lessons and flipped classrooms",
               "After each challenge, return to the matching M2 tool for full derivations"],
    },
    "kingtmc314.github.io/curve-analyzer": {
        "zh": ["自動計算 f′(x)、f″(x) 及臨界點",
               "單調性、凹凸性、極值、拐點及漸近線分析",
               "GeoGebra 風格圖形，支援滾輪縮放與拖曳平移"],
        "en": ["Auto-computes f′(x), f″(x) and critical points",
               "Analyses monotonicity, concavity, extrema, inflexion and asymptotes",
               "GeoGebra-style graph with wheel zoom and drag pan"],
    },
    "kingtmc314.github.io/integcalc-lab": {
        "zh": ["計算曲線圍成的面積及旋轉體體積",
               "上下曲線、上下限可為表達式（如 pi/2、sqrt(2)、ln 3）",
               "精確值輸出、完整 LaTeX 步驟及 3D 旋轉體動畫"],
        "en": ["Computes areas between curves and volumes of revolution",
               "Upper/lower curves and limits accept expressions such as pi/2, sqrt(2), ln 3",
               "Exact values, full LaTeX steps and an animated 3D solid"],
    },
    "kingtmc314.github.io/integral-calculator-students": {
        "zh": ["不定積分逐步反微分，答案含積分常數 C",
               "另設公式速查頁及多題模式，可批量計算",
               "計算方法限於 M2 課程範圍，避免超綱技巧"],
        "en": ["Step-by-step anti-differentiation with the constant C included",
               "Separate formula reference page and a multi-question batch mode",
               "Methods restricted to the M2 syllabus, avoiding out-of-scope tricks"],
    },
    "wolframalpha.com": {
        "zh": ["自然語言輸入，涵蓋方程、微積分、線性代數及統計", "適合驗證答案及延伸探究，不直接代替解題步驟"],
        "en": ["Natural-language input across equations, calculus, linear algebra and statistics", "Best for checking answers and extending inquiry, not replacing working"],
    },
    "symbolab.com": {
        "zh": ["以學生為本的逐步解答，涵蓋代數至微積分", "步驟清晰，適合對照自己的解法"],
        "en": ["Student-oriented step-by-step solutions from algebra to calculus", "Clear steps make it easy to compare with your own working"],
    },
    "desmos.com": {
        "zh": ["免費圖形計算器，支援滑桿、不等式及極座標", "適合課堂即時演示函數與圖像關係"],
        "en": ["Free graphing calculator with sliders, inequalities and polar plots", "Ideal for live classroom demonstration of functions and graphs"],
    },
    "geogebra.org": {
        "zh": ["幾何、代數、統計與微積分整合的動態軟件", "支援 2D/3D 構作，適合探究與證明"],
        "en": ["Dynamic software uniting geometry, algebra, statistics and calculus", "2D/3D construction supports exploration and proof"],
    },
    "mathworks.com": {
        "zh": ["工程及科研常用的數值計算環境", "矩陣運算、數值分析、可視化與程式設計"],
        "en": ["Numerical computing environment used in engineering and research", "Matrix computation, numerical analysis, visualisation and programming"],
    },
    "maplesoft.com": {
        "zh": ["結合精確符號運算與數值計算的 CAS", "適合進階微積分、線性代數及教材製作"],
        "en": ["CAS combining exact symbolic work with numerical computation", "Suits advanced calculus, linear algebra and courseware authoring"],
    },
    "mathway.com": {
        "zh": ["介面簡潔的 AI 解題器，覆蓋多個科目", "適合快速查核，不建議取代完整解題訓練"],
        "en": ["Clean AI solver covering many topics", "Good for quick checks; not a substitute for full working practice"],
    },
    "gmath.hk": {
        "zh": ["本地教師設計的 GeoGebra 互動課件庫", "覆蓋香港中學課程 S1–S6，免費供師生使用"],
        "en": ["GeoGebra applet library designed by local teachers", "Covers the HK secondary curriculum S1–S6, free for students and teachers"],
    },
}


def norm(url: str) -> str:
    """Human-readable key: host + path, without protocol, www, query or trailing slash."""
    rest = re.sub(r"^https?://", "", url).split("?")[0].rstrip("/")
    host, _, path = rest.partition("/")
    host = host.replace("www.", "")
    return f"{host}/{path}" if path else host


def host_of(url: str) -> str:
    return re.sub(r"^https?://", "", url).split("/")[0].replace("www.", "")


def slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:48]


# ── read the hub ───────────────────────────────────────────────────────────
sync_guide_navigation()
sync_guide_markdown()


def read_hub():
    soup = BeautifulSoup((ROOT / "index.html").read_text(encoding="utf-8"), "html.parser")
    sections = []
    for sec in soup.select("section"):
        head = sec.find(["h2"])
        if not head:
            continue
        sid = sec.get("id") or ""
        zh = head.get("data-zh") or head.get_text(" ", strip=True)
        en = head.get("data-en") or ""
        subs = []
        for sub in sec.select("h3.sub-cat-title"):
            subs.append({"zh": sub.get("data-zh") or sub.get_text(strip=True),
                         "en": sub.get("data-en") or ""})
        tools = []
        for card in sec.select(".tool-card"):
            a = card.find("a", href=True)
            t = card.find(["h3", "h4"])
            if not (a and t):
                continue
            p = card.find("p")
            if not a["href"].startswith("http"):
                continue  # internal pages (e.g. the deck card) are not external tools
            tools.append({
                "zh": (t.get("data-zh") or t.get_text(" ", strip=True)).strip(),
                "en": (t.get("data-en") or "").strip(),
                "desc_zh": ((p.get("data-zh") if p else "") or "").strip(),
                "desc_en": ((p.get("data-en") if p else "") or "").strip(),
                "url": a["href"].strip(),
                "host": norm(a["href"]),
            })
        sections.append({"id": sid, "zh": zh, "en": en, "subs": subs, "tools": tools})
    total = sum(len(s["tools"]) for s in sections)
    return sections, total


SECTIONS, TOTAL = read_hub()
ALL_TOOLS = [t for s in SECTIONS for t in s["tools"]]
TOOL_INDEX = {t["host"]: t for t in ALL_TOOLS}


def detail(tool, lang):
    d = DETAIL.get(tool["host"]) or DETAIL.get(host_of(tool["url"]))
    if d:
        return d[lang]
    return [tool["desc_zh"] if lang == "zh" else tool["desc_en"]]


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
    """runs: list of dicts {t, size, bold, color, italic, font} or list of paragraph lists."""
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
    return tb


def bullets(s, x, y, w, h, items, size=9.5, color=INK2, bullet="•", spacing=1.15, gap=3):
    tb = s.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = tb.text_frame
    tf.word_wrap = True
    for m in ("margin_left", "margin_right", "margin_top", "margin_bottom"):
        setattr(tf, m, 0)
    for i, it in enumerate(items):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.line_spacing = spacing
        p.space_after = Pt(gap)
        run = p.add_run()
        run.text = f"{bullet} {it}"
        run.font.size = Pt(size)
        run.font.name = CJK
        run.font.color.rgb = color
    return tb


def header(s, kicker, title, subtitle=None, accent=INDIGO):
    box(s, 0.62, 0.55, 0.09, 0.42, fill=accent)
    text(s, 0.85, 0.5, 9.5, 0.3, [{"t": kicker, "size": 10.5, "bold": True, "color": accent}])
    text(s, 0.85, 0.78, 11.6, 0.6, [{"t": title, "size": 27, "bold": True, "color": INK}])
    if subtitle:
        text(s, 0.85, 1.42, 11.6, 0.42, [{"t": subtitle, "size": 12, "color": MUTED}])


def footer(s, n=None, note="Maths Learning Hub · 數學學習資源中心"):
    box(s, 0.62, 7.02, 12.1, 0.012, fill=BORDER)
    text(s, 0.62, 7.1, 8.0, 0.26, [{"t": note, "size": 8.5, "color": MUTED}])
    num = n if n is not None else len(slides_meta) + 1
    text(s, 11.4, 7.1, 1.3, 0.26, [{"t": f"{num:02d}", "size": 9, "bold": True, "color": INDIGO}],
         align=PP_ALIGN.RIGHT)


def screenshot_for(tool):
    if not tool:
        return None
    p = SHOTS / f"{slug(tool['en'])}.png"
    if p.exists():
        return p
    for q in SHOTS.glob("*.png"):
        if slug(tool["en"])[:20] in q.stem:
            return q
    return None


def crop_16x9(path, dest):
    """Fit the complete screenshot in a 16:9 frame without removing content."""
    im = Image.open(path).convert("RGB")
    im.thumbnail((1280, 720), Image.LANCZOS)
    frame = Image.new("RGB", (1280, 720), "#F7F8FC")
    frame.paste(im, ((1280 - im.width) // 2, (720 - im.height) // 2))
    dest.parent.mkdir(parents=True, exist_ok=True)
    frame.save(dest, "JPEG", quality=90)
    return dest


CROP_DIR = OUT_DIR / "crops"

slides_meta = []


def add_slide_meta(s, kind, title_zh, title_en, bullets_zh=None, bullets_en=None):
    slides_meta.append({
        "n": len(prs.slides.__iter__.__self__._sldIdLst) if False else len(slides_meta) + 1,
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
text(s, 1.0, 0.85, 8.0, 0.32, [{"t": "MATHS LEARNING HUB · 數學學習資源中心", "size": 12, "bold": True, "color": RGBColor(0xC7, 0xD2, 0xFF)}])
text(s, 1.0, 1.22, 11.3, 0.85, [{"t": "Hub 全工具詳細指南", "size": 46, "bold": True, "color": RGBColor(0xFF, 0xFF, 0xFF)}])
text(s, 1.0, 2.05, 11.3, 0.6, [{"t": "A Complete Guide to Every Tool in the Hub", "size": 20, "color": RGBColor(0xD7, 0xDF, 0xFF)}])
text(s, 1.0, 2.62, 11.0, 0.34, [{"t": f"{TOTAL} 個工具 · 4 大類別 · 中英對照 · 真實介面截圖", "size": 12, "color": RGBColor(0xB9, 0xC7, 0xFF)}])

hub_tool_count = sum(len(sec['tools']) for sec in SECTIONS if sec['id'] in ('core', 'm2'))
stats = [(str(TOTAL), "工具總數", "Total tools"), ("4", "學習類別", "Categories"),
         (str(hub_tool_count), "必修及 M2 工具", "Core & M2 tools"),
         (str(len(next(sec for sec in SECTIONS if sec['id'] == 'other')['tools'])), "延伸工具", "External tools")]
x = 1.0
for val, zh, en in stats:
    box(s, x, 3.55, 2.7, 1.35, fill=SURFACE, line=BORDER, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.09)
    text(s, x + 0.28, 3.72, 2.2, 0.55, [{"t": val, "size": 30, "bold": True, "color": INDIGO}])
    text(s, x + 0.28, 4.3, 2.2, 0.28, [{"t": zh, "size": 11, "bold": True, "color": INK2}])
    text(s, x + 0.28, 4.55, 2.2, 0.24, [{"t": en, "size": 8.5, "color": MUTED}])
    x += 2.92

text(s, 1.0, 5.3, 11.3, 0.3, [{"t": "本簡報由網站資料自動生成，工具一有更新即同步重建。", "size": 11, "color": INK2}])
text(s, 1.0, 5.6, 11.3, 0.3, [{"t": "Generated automatically from the hub's own data, so the deck always matches the live site.", "size": 10, "color": MUTED, "italic": True}])
text(s, 1.0, 6.55, 11.3, 0.3, [{"t": "kingtmc314.github.io/maths-hub", "size": 10, "bold": True, "color": TEAL}])
add_slide_meta(s, "cover", "Hub 全工具詳細指南", "A Complete Guide to Every Tool",
               [f"{TOTAL} 個工具 · 4 大類別 · 中英對照"], [f"{TOTAL} tools · 4 categories · bilingual"])

# ── 2. contents ────────────────────────────────────────────────────────────
s = slide()
header(s, "CONTENTS · 目錄", "這份簡報怎樣讀", "How to read this deck", accent=TEAL)
toc = [
    ("01", "一覽與導航", "At a glance & navigation", "工具總數、分類、如何使用 Hub"),
    ("02", "類別工具、截圖與二維碼", "Categories, screenshots & QR codes", "學習資源 → 必修 → M2 → 其他工具；截圖與功能同頁"),
    ("03", "按目標選工具", "Choose by learning goal", "六種學習任務對應的工具組合"),
    ("04", "教學、自學與入口", "Teaching, self-study & access", "建議流程、常見問題、連結與版本"),
]
y = 1.95
for num, zh, en, note in toc:
    box(s, 0.62, y, 12.1, 0.86, fill=SURFACE, line=BORDER, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.12)
    text(s, 0.95, y + 0.2, 0.7, 0.4, [{"t": num, "size": 17, "bold": True, "color": INDIGO}])
    text(s, 1.62, y + 0.14, 4.4, 0.32, [{"t": zh, "size": 14, "bold": True, "color": INK}])
    text(s, 1.62, y + 0.47, 5.6, 0.26, [{"t": en, "size": 9, "color": MUTED, "italic": True}])
    text(s, 6.5, y + 0.28, 6.0, 0.3, [{"t": note, "size": 10, "color": INK2}])
    y += 0.96
footer(s)
add_slide_meta(s, "toc", "這份簡報怎樣讀", "How to read this deck")

# ── 3. at a glance ─────────────────────────────────────────────────────────
s = slide()
header(s, "OVERVIEW · 一覽", f"{TOTAL} 個工具，四層學習路徑",
       "Four layers, one place: resources, Core, M2 and external tools", accent=INDIGO)
cats = [(sec, [CYAN, CYAN_L], [AMBER, AMBER_L], [INDIGO, INDIGO_L], [VIOLET, VIOLET_L]) for sec in SECTIONS]
x = 0.62
for i, sec in enumerate(SECTIONS):
    accent, light = [(CYAN, CYAN_L), (AMBER, AMBER_L), (INDIGO, INDIGO_L), (VIOLET, VIOLET_L)][i]
    w = 2.92
    box(s, x, 1.95, w, 3.5, fill=SURFACE, line=BORDER, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.06)
    box(s, x, 1.95, w, 0.12, fill=accent)
    text(s, x + 0.28, 2.22, w - 0.5, 0.5, [{"t": str(len(sec["tools"])), "size": 34, "bold": True, "color": accent}])
    text(s, x + 0.28, 2.78, w - 0.5, 0.3, [{"t": "個工具 / tools", "size": 9, "color": MUTED}])
    text(s, x + 0.28, 3.18, w - 0.5, 0.6, [{"t": sec["zh"], "size": 14, "bold": True, "color": INK}])
    text(s, x + 0.28, 3.62, w - 0.5, 0.4, [{"t": sec["en"], "size": 9, "color": MUTED, "italic": True}])
    subs = "、".join(sub["zh"] for sub in sec["subs"]) if sec["subs"] else ""
    if subs:
        text(s, x + 0.28, 4.08, w - 0.55, 1.2, [{"t": subs, "size": 9, "color": INK2}], spacing=1.25)
    x += 3.06

text(s, 0.62, 5.65, 12.1, 0.3, [{"t": "分類原則 / How the categories work", "size": 11, "bold": True, "color": INDIGO}])
text(s, 0.62, 5.95, 12.1, 0.85, [[
    {"t": "必修與 M2 按 DSE 課程編排（基礎 → 代數 → 統計 → 幾何／微積分），同類工具放在一起；其他數學工具則為外部通用平台，適合驗證與延伸。", "size": 10, "color": INK2}],
    [{"t": "Core and M2 follow the DSE syllabus order (foundation → algebra → statistics → geometry/calculus); external tools are general platforms for checking and extending.", "size": 9, "color": MUTED, "italic": True}]],
    spacing=1.3)
footer(s)
add_slide_meta(s, "overview", "一覽：四層學習路徑", "At a glance",
               [f"{sec['zh']}：{len(sec['tools'])} 個工具" for sec in SECTIONS],
               [f"{sec['en']}: {len(sec['tools'])} tools" for sec in SECTIONS])

# ── 4. how to use + home screenshot ────────────────────────────────────────
s = slide()
header(s, "NAVIGATION · 導航", "如何使用 Hub", "Five steps from opening the page to solving a problem", accent=TEAL)
steps = [
    ("1", "選分類", "Choose a category", "由學習資源、必修、M2 或其他工具進入。"),
    ("2", "讀卡片", "Read the card", "每張卡有課題標籤、中英描述及一句功能定位。"),
    ("3", "開工具", "Open the tool", "在新分頁開啟，原頁保留方便返回。"),
    ("4", "切語言", "Switch language", "右上角 EN／中切換，設定自動儲存。"),
    ("5", "查說明", "Check the guide", "使用說明頁有輸入格式、公式及常見問題。"),
]
y = 1.95
for num, zh, en, note in steps:
    box(s, 0.62, y, 6.05, 0.72, fill=SURFACE, line=BORDER, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.14)
    box(s, 0.8, y + 0.16, 0.4, 0.4, fill=INDIGO_L, shape=MSO_SHAPE.OVAL)
    text(s, 0.8, y + 0.21, 0.4, 0.3, [{"t": num, "size": 11, "bold": True, "color": INDIGO}], align=PP_ALIGN.CENTER)
    text(s, 1.34, y + 0.12, 2.2, 0.28, [{"t": zh, "size": 11.5, "bold": True, "color": INK}])
    text(s, 1.34, y + 0.42, 2.4, 0.24, [{"t": en, "size": 8, "color": MUTED, "italic": True}])
    text(s, 3.75, y + 0.24, 2.85, 0.34, [{"t": note, "size": 8.8, "color": INK2}])
    y += 0.8

home = SHOTS / "hub-home.png"
if home.exists():
    dest = crop_16x9(home, CROP_DIR / "home.jpg")
    box(s, 6.95, 1.95, 5.78, 3.4, fill=SURFACE, line=BORDER, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.05)
    s.shapes.add_picture(str(dest), Inches(7.05), Inches(2.05), width=Inches(5.58))
    text(s, 6.95, 5.45, 5.78, 0.3, [{"t": "首頁：分類、標籤與雙語卡片 / Home: categories, tags, bilingual cards", "size": 8.5, "color": MUTED}])
text(s, 6.95, 5.85, 5.78, 0.95, [[
    {"t": "所有卡片都是同一規格：標籤、中英名稱、功能描述、開啟連結，方便快速比較同類工具。", "size": 9, "color": INK2}],
    [{"t": "Every card shares one spec — tag, bilingual title, description and link — so tools in the same category compare like for like.", "size": 8.5, "color": MUTED, "italic": True}]], spacing=1.25)
footer(s)
add_slide_meta(s, "nav", "如何使用 Hub", "How to use the Hub")

# ── category slides ────────────────────────────────────────────────────────
CAT_COLORS = {
    "resources": (CYAN, CYAN_L),
    "core": (AMBER, AMBER_L),
    "m2": (INDIGO, INDIGO_L),
    "other": (VIOLET, VIOLET_L),
}
GROUP_SLIDES = [
    ("resources", None, "學習資源", "Learning Resources", "試題分析、學習紀錄、計算機操作與動畫題型訓練。", "Paper analysis, learning records, calculator skills and animated topic practice."),
    ("core", "代數", "必修 · 代數", "Core · Algebra", "由函數圖像到線性規劃，建立必修代數的圖像直覺。", "From function graphs to linear programming — building visual intuition for Core algebra."),
    ("core", "統計", "必修 · 統計與概率", "Core · Statistics & Probability", "由數據描述到計數與模擬，處理不確定性。", "From describing data to counting and simulation — working with uncertainty."),
    ("core", "幾何、空間與度量", "必修 · 幾何、空間與度量", "Core · Geometry, Space & Measurement", "由平面幾何到立體度量，訓練空間想像與證明。", "From plane geometry to 3D mensuration — spatial reasoning and proof."),
    ("m2", "基礎", "M2 · 基礎", "M2 · Foundation", "三角與級數：M2 兩個最常考的基礎課題。", "Trigonometry and series — two foundation topics that dominate M2 papers."),
    ("m2", "代數", "M2 · 代數", "M2 · Algebra", "矩陣、線性方程與向量，並以圓錐曲線延伸幾何探究。", "Matrices, systems and vectors, with conic sections for geometric enrichment."),
    ("m2", "微積分", "M2 · 微積分", "M2 · Calculus", "微分、積分與應用，由遊戲複習到完整推導。", "Differentiation, integration and applications — from game revision to full working."),
]


def section_tools(sec_id, sub_zh=None):
    """Return tools of a section, or of one sub-category inside it."""
    soup = BeautifulSoup((ROOT / "index.html").read_text(encoding="utf-8"), "html.parser")
    node = soup.find("section", id=sec_id)
    if node is None:
        return []
    if sub_zh is None:
        found = []
        for card in node.select("article.tool-card"):
            a = card.find("a", href=True)
            if a:
                t = TOOL_INDEX.get(norm(a["href"]))
                if t:
                    found.append(t)
        return found
    found = []
    for sub in node.select("div.sub-category"):
        head = sub.find("h3", class_="sub-cat-title")
        if head is None or head.get("data-zh") != sub_zh:
            continue
        for card in sub.select("article.tool-card"):
            a = card.find("a", href=True)
            if a:
                t = TOOL_INDEX.get(norm(a["href"]))
                if t:
                    found.append(t)
    return found


def tool_card(s, x, y, w, h, tool, accent, compact=False):
    """One tool per category page: full screenshot, bilingual features and QR slot."""
    card = box(s, x, y, w, h, fill=SURFACE, line=BORDER,
               shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.025)
    card.name = "MATHSHUB_TOOL_CARD::" + tool["url"]
    box(s, x, y, 0.07, h, fill=accent)
    text(s, x + 0.28, y + 0.16, w - 0.56, 0.38,
         [{"t": tool["zh"], "size": 20, "bold": True, "color": INK}])
    text(s, x + 0.28, y + 0.57, w - 0.56, 0.25,
         [{"t": tool["en"], "size": 11, "color": MUTED, "italic": True}])
    img = screenshot_for(tool)
    if img:
        with Image.open(img) as image:
            iw, ih = image.size
        scale = min(5.75 / iw, 3.60 / ih)
        sw, sh = iw * scale, ih * scale
        picture = s.shapes.add_picture(str(img), Inches(x + 0.30 + (5.75 - sw) / 2),
                                      Inches(y + 0.91 + (3.60 - sh) / 2),
                                      width=Inches(sw), height=Inches(sh))
        picture.name = "MATHSHUB_SCREENSHOT::" + tool["url"]
        picture._element.xpath(".//p:cNvPr")[0].set("descr", json.dumps({
            "url": tool["url"], "source": img.relative_to(ROOT).as_posix(),
            "fit": "contain", "section": tool.get("section_id", "")}, ensure_ascii=False))
        text(s, x + 0.30, y + 4.55, 5.75, 0.17,
             [{"t": "實際工具介面 · 完整截圖 / Actual interface · full screenshot", "size": 7.5, "color": MUTED}])
    else:
        text(s, x + 0.30, y + 1.20, 5.75, 0.60,
             [{"t": "尚未提供介面截圖 / Interface screenshot not yet available", "size": 12, "color": MUTED}])
    paragraphs = []
    for zh, en in zip(detail(tool, "zh")[:3], detail(tool, "en")[:3]):
        paragraphs.append([{"t": "• " + zh, "size": 11, "color": INK2}])
        paragraphs.append([{"t": en, "size": 9.5, "color": MUTED}])
    text(s, x + 6.42, y + 0.91, 5.36, 2.27, paragraphs,
         spacing=1.18, space_after=6)
    link = text(s, x + 6.42, y + 4.13, 3.92, 0.40,
                [{"t": norm(tool["url"]), "size": 7.3, "color": accent, "bold": True}])
    link.text_frame.paragraphs[0].runs[0].hyperlink.address = tool["url"]
    slot = box(s, x + 10.57, y + 3.20, 1.35, 1.35)
    slot.name = "MATHSHUB_QR_SLOT::" + tool["url"]
    text(s, x + 10.42, y + 4.56, 1.65, 0.17,
         [{"t": "掃碼開啟 / Scan to open", "size": 7.2, "color": MUTED}], align=PP_ALIGN.CENTER)


def chunk(seq, size):
    return [seq[i:i + size] for i in range(0, len(seq), size)] or [[]]


def category_slide(idx, sec_id, sub_zh, title_zh, title_en, lead_zh, lead_en):
    accent, light = CAT_COLORS[sec_id]
    tools = section_tools(sec_id, sub_zh)
    pages = chunk(tools, 1)
    for pi, group in enumerate(pages):
        s = slide()
        tzh = title_zh + (f"（{pi + 1}/{len(pages)}）" if len(pages) > 1 else "")
        ten = title_en + (f" ({pi + 1}/{len(pages)})" if len(pages) > 1 else "")
        header(s, f"CATEGORY · 類別 {idx:02d}", tzh, ten, accent=accent)
        text(s, 0.85, 1.81, 5.75, 0.25,
             [{"t": lead_zh, "size": 8.5, "color": INK2}])
        text(s, 6.72, 1.81, 5.80, 0.27,
             [{"t": lead_en, "size": 7.5, "color": MUTED}])
        for tool in group:
            tool["section_id"] = sec_id
            tool["subcategory_zh"] = sub_zh or ""
            matching_sub = next((sub for sec in SECTIONS if sec["id"] == sec_id
                                 for sub in sec["subs"] if sub["zh"] == sub_zh), None)
            tool["subcategory_en"] = matching_sub["en"] if matching_sub else ""
            tool_card(s, 0.62, 2.10, 12.1, 4.78, tool, accent)
        footer(s)
        add_slide_meta(s, "category", tzh, ten,
                       [f"{t['zh']}：{detail(t, 'zh')[0]}" for t in group],
                       [f"{t['en']}: {detail(t, 'en')[0]}" for t in group])
        slides_meta[-1].update({"section_id": sec_id, "subcategory_zh": sub_zh or "",
                                "tools": [t["url"] for t in group]})


for i, (sec_id, sub, tzh, ten, lzh, len_) in enumerate(GROUP_SLIDES, start=1):
    category_slide(i, sec_id, sub, tzh, ten, lzh, len_)

# ── other tools table ──────────────────────────────────────────────────────
s = slide()
accent, light = CAT_COLORS["other"]
others = section_tools("other", None)
header(s, "CATEGORY · 類別 08", "其他數學工具", "Other Mathematics Tools", accent=accent)
text(s, 0.85, 1.62, 11.9, 0.3, [{"t": "外部通用平台：適合驗證答案、延伸探究及製作教材，但不能代替理解與步驟。", "size": 10, "color": INK2}])
text(s, 0.85, 1.88, 11.9, 0.28, [{"t": "General platforms for checking answers, extending inquiry and authoring materials — never a substitute for understanding.", "size": 9, "color": MUTED, "italic": True}])

top, row_h = 2.4, 0.52
box(s, 0.62, top, 12.1, 0.38, fill=RGBColor(0xF0, 0xEC, 0xFF), shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.12)
text(s, 0.85, top + 0.09, 2.6, 0.24, [{"t": "工具 / Tool", "size": 9, "bold": True, "color": accent}])
text(s, 3.6, top + 0.09, 2.4, 0.24, [{"t": "類型 / Type", "size": 9, "bold": True, "color": accent}])
text(s, 6.1, top + 0.09, 6.4, 0.24, [{"t": "最適合 / Best for", "size": 9, "bold": True, "color": accent}])
TYPES = {
    "wolframalpha.com": ("通用引擎", "Universal engine"),
    "symbolab.com": ("逐步解題", "Step solver"),
    "desmos.com": ("圖形計算", "Graphing"),
    "geogebra.org": ("動態幾何", "Dynamic geometry"),
    "mathworks.com": ("數值計算", "Numerical"),
    "maplesoft.com": ("符號運算", "CAS"),
    "mathway.com": ("快速查核", "Quick check"),
    "gmath.hk": ("本地課件", "HK applets"),
}
y = top + 0.46
for t in others:
    typ_zh, typ_en = TYPES.get(t["host"], ("工具", "Tool"))
    box(s, 0.62, y, 12.1, row_h - 0.06, fill=SURFACE, line=BORDER, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.1)
    text(s, 0.85, y + 0.05, 2.6, 0.22, [{"t": t["zh"], "size": 9.6, "bold": True, "color": INK}])
    text(s, 0.85, y + 0.26, 2.6, 0.18, [{"t": t["en"], "size": 7, "color": MUTED}])
    text(s, 3.6, y + 0.11, 2.4, 0.24, [{"t": f"{typ_zh} · {typ_en}", "size": 8.4, "color": accent, "bold": True}])
    text(s, 6.1, y + 0.10, 6.45, 0.3, [{"t": detail(t, "zh")[0], "size": 8.2, "color": INK2}])
    y += row_h
footer(s)
add_slide_meta(s, "category", "其他數學工具", "Other Mathematics Tools",
               [f"{t['zh']}：{detail(t, 'zh')[0]}" for t in others],
               [f"{t['en']}: {detail(t, 'en')[0]}" for t in others])

# ── choose by learning goal ────────────────────────────────────────────────
s = slide()
header(s, "WORKFLOW · 選工具", "按學習目標選工具", "Six common tasks and the tools that fit them", accent=TEAL)
goals = [
    ("建立概念", "Build a concept", "圖像變換、二次函數、MathFlow", "先用動畫與滑桿建立直覺，再用公式整理。"),
    ("驗證答案", "Verify an answer", "Wolfram Alpha、Symbolab、Desmos", "只作核對，要求學生先寫完整步驟。"),
    ("統計探究", "Investigate data", "StatSpace、概率與期望值模擬器", "先猜測，再模擬，最後用統計量解釋。"),
    ("空間推理", "Reason in 3D", "立體切面、2D & 3D 三角計算器", "由展開圖到立體，再算角與距離。"),
    ("微積分運算", "Do calculus", "微分與曲線描繪、積分面積體積、不定／定積分", "先看圖，再算，最後用精確值核對。"),
    ("考試準備", "Prepare for exams", "DSE 數學詳細分析、CalcQuest、M2 工具", "按得分率排優先次序，再用遊戲與計算器鞏固。"),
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
    text(s, x + 0.26, yy + 0.66, 5.5, 0.26, [{"t": tools_txt, "size": 8.8, "bold": True, "color": TEAL}])
    text(s, x + 0.26, yy + 0.96, 5.5, 0.42, [{"t": note, "size": 8.2, "color": INK2}])
footer(s)
add_slide_meta(s, "workflow", "按學習目標選工具", "Choose by learning goal")

# ── teaching & FAQ ─────────────────────────────────────────────────────────
s = slide()
header(s, "PRACTICE · 實踐", "教學與自學建議", "Classroom routines and common questions", accent=AMBER)
tips_zh = [
    "先做後講：讓學生在工具上改變一個參數，描述圖像變化，再引入公式。",
    "一頁一任務：每張工作紙只針對一個工具的一個功能，避免同時操作太多按鈕。",
    "答案要寫步驟：工具提供精確值與推導，學生仍需自行抄寫並解釋每一步。",
    "錯誤是教材：用 DSE 得分率較低的題目作切入，讓學生比較自己的解法與工具步驟。",
]
tips_en = [
    "Explore before telling: have students change one parameter, describe the change, then introduce the formula.",
    "One task per page: target a single feature of a single tool so the interface does not compete with the mathematics.",
    "Working still matters: tools give exact values and derivations, but students must write and explain each step.",
    "Errors as material: start from low-scoring DSE questions and compare students' methods with the tool's steps.",
]
box(s, 0.62, 1.9, 6.0, 4.05, fill=SURFACE, line=BORDER, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.05)
text(s, 0.9, 2.05, 5.4, 0.3, [{"t": "四項課堂常規 / Four classroom routines", "size": 11, "bold": True, "color": AMBER}])
y = 2.45
for zh, en in zip(tips_zh, tips_en):
    text(s, 0.9, y, 5.45, 0.3, [{"t": zh, "size": 8.6, "color": INK2}], spacing=1.15)
    text(s, 0.9, y + 0.34, 5.45, 0.34, [{"t": en, "size": 7.6, "color": MUTED, "italic": True}], spacing=1.1)
    y += 0.85

faq = [
    ("答案是精確值嗎？", "視乎工具；部分支援精確值，計算機模擬及數值工具可能輸出近似值。"),
    ("可以離線用嗎？", "需要瀏覽器及網絡載入頁面，建議使用 Chrome 或 Safari 最新版本。"),
    ("手機可用嗎？", "所有工具採響應式設計，手機、平板及桌面均可操作。"),
    ("如何切換語言？", "Hub 右上角「中 / EN」切換介紹；外部網站的語言選項各有不同。"),
]
box(s, 6.85, 1.9, 5.88, 4.05, fill=SURFACE, line=BORDER, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.05)
text(s, 7.13, 2.05, 5.3, 0.3, [{"t": "常見問題 / FAQ", "size": 11, "bold": True, "color": INDIGO}])
y = 2.45
for q, a in faq:
    text(s, 7.13, y, 5.3, 0.26, [{"t": q, "size": 9, "bold": True, "color": INK}])
    text(s, 7.13, y + 0.26, 5.3, 0.5, [{"t": a, "size": 8, "color": INK2}], spacing=1.15)
    y += 0.84
footer(s)
add_slide_meta(s, "practice", "教學與自學建議", "Teaching and self-study")

# ── access & version ───────────────────────────────────────────────────────
s = slide()
header(s, "ACCESS · 入口", "入口、版本與自動更新", "Where to start, and how this deck stays current", accent=INDIGO)
links = [
    ("Maths Learning Hub 首頁", "Hub home", "kingtmc314.github.io/maths-hub/"),
    ("使用說明 Guide", "Full usage guide", "kingtmc314.github.io/maths-hub/guide.html"),
    ("簡報頁 Deck", "This deck online", "kingtmc314.github.io/maths-hub/deck.html"),
    ("M2 三角實驗室", "M2 Trig Lab", "kingtmc314.github.io/m2-trig-lab/"),
]
y = 1.95
for zh, en, url in links:
    box(s, 0.62, y, 6.0, 0.86, fill=SURFACE, line=BORDER, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.1)
    text(s, 0.9, y + 0.14, 5.4, 0.28, [{"t": zh, "size": 10.5, "bold": True, "color": INK}])
    text(s, 0.9, y + 0.42, 5.4, 0.22, [{"t": en, "size": 8, "color": MUTED, "italic": True}])
    text(s, 0.9, y + 0.62, 5.4, 0.2, [{"t": url, "size": 8, "color": INDIGO, "bold": True}])
    y += 0.96

box(s, 6.85, 1.95, 5.88, 3.85, fill=INDIGO_L, line=RGBColor(0xC5, 0xD0, 0xF5), shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.05)
text(s, 7.13, 2.12, 5.3, 0.3, [{"t": "自動更新 / Auto-update", "size": 11.5, "bold": True, "color": INDIGO}])
auto_zh = [
    "簡報由 index.html 的工具資料自動生成，不人手抄寫。",
    "執行建置時同步產生 PPTX、工具編號、QR Code 及網頁資料。",
    "版本號、更新時間與工具數會寫入清單檔，頁面即時顯示。",
    "GitHub Actions 工作流程待 workflow 權限，尚未在遠端啟用。",
]
auto_en = [
    "The deck is generated from the tool data in index.html, never hand-copied.",
    "Each build synchronises the PPTX, tool numbering, QR codes and web data.",
    "Version, build time and tool count are written to a manifest and shown on the page.",
    "The prepared GitHub Actions workflow awaits workflow permission; it is not enabled remotely.",
]
y = 2.5
for zh, en in zip(auto_zh, auto_en):
    text(s, 7.13, y, 5.35, 0.3, [{"t": f"• {zh}", "size": 8.8, "color": INK2}], spacing=1.15)
    text(s, 7.13, y + 0.3, 5.35, 0.3, [{"t": en, "size": 7.6, "color": MUTED, "italic": True}], spacing=1.1)
    y += 0.82

text(s, 0.62, 6.05, 12.1, 0.3, [{"t": "所有工具均為免費使用；外部平台各自有其條款，課堂使用前請先確認學校政策。", "size": 9, "color": INK2}])
text(s, 0.62, 6.33, 12.1, 0.28, [{"t": "All tools are free to use; external platforms have their own terms — check school policy before classroom use.", "size": 8, "color": MUTED, "italic": True}])
footer(s)
add_slide_meta(s, "access", "入口、版本與自動更新", "Access, version and auto-update")

# ── closing ────────────────────────────────────────────────────────────────
s = slide()
box(s, 0, 0, W, H, fill=INDIGO)
text(s, 1.0, 2.0, 11.3, 0.4, [{"t": "MORE THAN A LINK LIST", "size": 11, "bold": True, "color": RGBColor(0xC7, 0xD2, 0xFF)}])
text(s, 1.0, 2.45, 11.3, 0.9, [{"t": "一個入口，貫穿整個中學數學課程", "size": 32, "bold": True, "color": RGBColor(0xFF, 0xFF, 0xFF)}])
text(s, 1.0, 3.4, 11.3, 0.6, [{"t": "One entry point across the whole secondary mathematics curriculum", "size": 15, "color": RGBColor(0xD7, 0xDF, 0xFF)}])
text(s, 1.0, 4.35, 11.3, 0.35, [{"t": f"{TOTAL} 個工具 · 中英介紹 · 互動學習 · 真實介面截圖", "size": 12, "color": RGBColor(0xB9, 0xC7, 0xFF)}])
text(s, 1.0, 4.7, 11.3, 0.35, [{"t": f"{TOTAL} tools · bilingual guide · interactive learning · real screenshots", "size": 10, "color": RGBColor(0x9F, 0xB0, 0xF5)}])
box(s, 1.0, 5.4, 3.4, 0.06, fill=TEAL)
text(s, 1.0, 5.6, 11.3, 0.35, [{"t": "kingtmc314.github.io/maths-hub", "size": 12, "bold": True, "color": RGBColor(0xFF, 0xFF, 0xFF)}])
add_slide_meta(s, "closing", "一個入口，貫穿整個中學數學課程", "One entry point across the curriculum")

# ── save ───────────────────────────────────────────────────────────────────
pptx_path = OUT_DIR / "maths-hub-tools-guide.pptx"
capture_file = SHOTS / "capture-manifest.json"
screenshots_updated = None
if capture_file.exists():
    captures = {row["slug"]: row for row in json.loads(capture_file.read_text())["captures"]}
    capture_times = []
    for tool in ALL_TOOLS:
        shot = screenshot_for(tool)
        if not shot:
            continue
        row = captures.get(shot.stem)
        if (not row or row["status"] != "ok" or row["source_url"] != tool["url"]
                or row["sha256"] != hashlib.sha256(shot.read_bytes()).hexdigest()):
            raise ValueError(f"Screenshot capture record is missing or stale: {tool['zh']}")
        capture_times.append(datetime.fromisoformat(row["captured_at"]))
    screenshots_updated = min(capture_times).astimezone(
        timezone(timedelta(hours=8))).strftime("%Y-%m-%d %H:%M (HKT)")
prs.save(pptx_path)

# manifest + web data
digest = hashlib.sha256()
for f in ("index.html", "guide.md"):
    digest.update((ROOT / f).read_bytes())
version = digest.hexdigest()[:10]
built = datetime.now(timezone(timedelta(hours=8))).strftime("%Y-%m-%d %H:%M (HKT)")

manifest = {
    "version": version,
    "built": built,
    "tool_count": TOTAL,
    "categories": [{"id": s["id"], "zh": s["zh"], "en": s["en"], "count": len(s["tools"]),
                    "subs": s["subs"]} for s in SECTIONS],
    "file": "assets/deck/maths-hub-tools-guide.pptx",
    "slides": len(slides_meta),
}
if screenshots_updated:
    manifest["screenshots_updated"] = screenshots_updated
(OUT_DIR / "deck-manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

web = {
    "manifest": manifest,
    "sections": [
        {
            "id": sec["id"], "zh": sec["zh"], "en": sec["en"], "subs": sec["subs"],
            "tools": [
                {
                    "zh": t["zh"], "en": t["en"],
                    "desc_zh": t["desc_zh"], "desc_en": t["desc_en"],
                    "url": t["url"], "host": t["host"],
                    "points_zh": detail(t, "zh"), "points_en": detail(t, "en"),
                    "subcategory_zh": t.get("subcategory_zh", ""),
                    "subcategory_en": t.get("subcategory_en", ""),
                    "shot": screenshot_for(t).relative_to(ROOT).as_posix()
                    if screenshot_for(t) else None,
                }
                for t in sec["tools"]
            ],
        }
        for sec in SECTIONS
    ],
    "slides": slides_meta,
}
# QR augmentation edits the actual saved PPTX in place and keeps the viewer in sync.
augment_deck(pptx_path, web, manifest)
(OUT_DIR / "deck-manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
(OUT_DIR / "slides-data.json").write_text(json.dumps(web, ensure_ascii=False, indent=2), encoding="utf-8")

print(f"slides: {manifest['slides']}  tools: {TOTAL}  QR: {manifest.get('qr_count', 0)}  version: {manifest['version']}")
print(f"pptx:   {pptx_path}  ({pptx_path.stat().st_size/1024:.0f} KB)")
