"""End-to-end sweep: all six modules, sliders, steps, tabs, KaTeX, console."""
import json
import math
import os
import sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE", "http://localhost:5173/")
OUT = []


def log(*args):
    line = " ".join(str(a) for a in args)
    print(line, flush=True)
    OUT.append(line)


def katex_errors(page):
    return page.evaluate(
        """() => ({
          err: document.querySelectorAll('.katex-error').length,
          empty: [...document.querySelectorAll('.katex')].filter(e => !e.textContent.trim()).length,
          total: document.querySelectorAll('.katex').length,
        })"""
    )


def sweep_ranges(page, label):
    ranges = page.locator("main input[type=range]")
    n = ranges.count()
    for i in range(n):
        el = ranges.nth(i)
        info = el.evaluate(
            """(e) => ({min: +e.min, max: +e.max, step: +e.step, value: +e.value, aria: e.getAttribute('aria-label')})"""
        )
        lo, hi = info["min"], info["max"]
        mid = round((lo + hi) / 2, 4)
        for v in (lo, hi, mid, info["value"]):
            el.evaluate(
                """(e, v) => {
                  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
                  set.call(e, String(v));
                  e.dispatchEvent(new Event('input', { bubbles: true }));
                  e.dispatchEvent(new Event('change', { bubbles: true }));
                }""",
                v,
            )
            page.wait_for_timeout(40)
    log(f"  sliders: {n} swept")


def click_text(page, text, exact=False, limit=1):
    btn = page.get_by_role("button", name=text, exact=exact)
    count = btn.count()
    for i in range(min(count, limit)):
        if not btn.nth(i).is_enabled():
            return 0
        btn.nth(i).click()
        page.wait_for_timeout(160)
    return count


def advance(page, text, max_steps=8):
    for _ in range(max_steps):
        btn = page.get_by_role("button", name=text).first
        if btn.count() == 0 or not btn.is_enabled():
            break
        btn.click()
        page.wait_for_timeout(180)


def module_report(page, name):
    k = katex_errors(page)
    canv = page.locator("main canvas").count()
    sw = page.evaluate("document.documentElement.scrollWidth")
    log(f"  {name}: canvases={canv} katex={k} scrollWidth={sw}")
    assert k["err"] == 0, f"KaTeX error in {name}"
    assert sw <= 1280, f"horizontal overflow in {name}: {sw}"
    assert canv >= 1, f"no canvas in {name}"


with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 1280, "height": 900})
    errors = []
    page.on(
        "console",
        lambda m: errors.append(f"[console.{m.type}] {m.text}") if m.type == "error" else None,
    )
    page.on("pageerror", lambda e: errors.append(f"[pageerror] {e}"))
    page.goto(BASE, wait_until="networkidle")
    page.wait_for_timeout(700)
    log("== desktop 1280x900 ==")
    log("initial katex:", katex_errors(page))

    rail = page.locator("nav[aria-label] button")
    log("rail buttons:", rail.count())

    # ---------- Module 1 ----------
    rail.nth(0).click()
    page.wait_for_timeout(600)
    module_report(page, "M1 unit circle")
    sweep_ranges(page, "M1")
    click_text(page, "自動旋轉")
    page.wait_for_timeout(900)
    click_text(page, "自動旋轉")
    page.wait_for_timeout(300)
    # drag P around the circle
    canvas = page.locator("main canvas").first
    box = canvas.bounding_box()
    if box:
        cx, cy = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        r = box["height"] * 0.30
        a0, a1 = math.radians(-30), math.radians(120)
        page.mouse.move(cx + r * math.cos(a0), cy + r * math.sin(a0))
        page.mouse.down()
        for k in range(1, 13):
            a = a0 + (a1 - a0) * k / 12
            page.mouse.move(cx + r * math.cos(a), cy + r * math.sin(a), steps=2)
        page.mouse.up()
        page.wait_for_timeout(300)
        log("  dragged P across quadrants")
    # toggles + quick angles
    for label in ["只看 sin", "cos", "tan", "csc", "sec", "cot"]:
        click_text(page, label, exact=True)
    for label in ["0", "π/2", "π", "3π/2", "2π"]:
        click_text(page, label, exact=True)
    module_report(page, "M1 after interaction")

    # ---------- Module 2 ----------
    rail.nth(1).click()
    page.wait_for_timeout(600)
    module_report(page, "M2 transformations")
    sweep_ranges(page, "M2")
    for label in ["cos x", "tan x", "sin x"]:
        click_text(page, label, exact=True)
        page.wait_for_timeout(300)
    for label in ["標準", "振幅 2 · 週期 π", "右移 π/4", "完整變換"]:
        click_text(page, label, exact=True)
        page.wait_for_timeout(300)
    # number field
    nf = page.locator("main input[type=number]").first
    if nf.count():
        nf.fill("3")
        nf.press("Enter")
        page.wait_for_timeout(300)
        log("  number field A set to 3")
    module_report(page, "M2 after interaction")

    # ---------- Module 3 ----------
    rail.nth(2).click()
    page.wait_for_timeout(600)
    module_report(page, "M3 compound angle")
    advance(page, "下一步")
    advance(page, "上一步")
    click_text(page, "重設")
    sweep_ranges(page, "M3")
    for label in ["A=30° B=20°", "A=45° B=30°", "A=20° B=40°", "A=55° B=15°"]:
        click_text(page, label, exact=True)
    module_report(page, "M3 after interaction")

    # ---------- Module 4 ----------
    rail.nth(3).click()
    page.wait_for_timeout(600)
    module_report(page, "M4 superposition")
    sweep_ranges(page, "M4")
    for label in ["慢拍 · 5/4", "更慢 · 6/5", "快拍 · 3/1", "同頻 · 2/2"]:
        click_text(page, label, exact=True)
    module_report(page, "M4 after interaction")

    # ---------- Module 5 ----------
    rail.nth(4).click()
    page.wait_for_timeout(600)
    module_report(page, "M5 limit")
    sweep_ranges(page, "M5")
    for label in ["π/3", "π/4", "π/6", "0.1", "0.01", "0.001"]:
        click_text(page, label, exact=True)
    module_report(page, "M5 after interaction")

    # ---------- Module 6 ----------
    rail.nth(5).click()
    page.wait_for_timeout(600)
    module_report(page, "M6 exam studio")
    tabs = ["三角方程與通解", "恆等式證明", "輔角形式與極值", "三角函數微積分"]
    for i, tab in enumerate(tabs):
        page.get_by_role("button", name=tab, exact=False).first.click()
        page.wait_for_timeout(500)
        log(f"  subtab {i+1}: {tab}")
        module_report(page, f"M6 tab {i+1}")
        sweep_ranges(page, f"M6-{i+1}")
        advance(page, "下一步")
        click_text(page, "重設")
        page.screenshot(path=f"shots/sweep-m6-{i+1}.png", full_page=True)
    for label in ["x = π/6", "x = π/2", "x = 5π/6"]:
        click_text(page, label, exact=True)
    module_report(page, "M6 after interaction")

    # ---------- language ----------
    page.get_by_role("button", name="EN", exact=True).click()
    page.wait_for_timeout(600)
    module_report(page, "EN language")
    en_text = page.locator("h1").first.inner_text()
    log("  EN h1:", en_text)
    page.get_by_role("button", name="中文", exact=True).click()
    page.wait_for_timeout(600)

    page.screenshot(path="shots/sweep-desktop-final.png", full_page=True)
    log("== console errors ==")
    log(json.dumps(errors, ensure_ascii=False, indent=2))
    browser.close()

with open("tests/sweep-report.txt", "w", encoding="utf-8") as f:
    f.write("\n".join(OUT))
print("saved tests/sweep-report.txt")
