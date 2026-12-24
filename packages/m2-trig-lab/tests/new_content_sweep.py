"""Focused sweep for the new multiple-angle and sum/product content.

Desktop 1280 and mobile 390. Verifies tabs, sliders, step navigation, KaTeX,
live numerical checks and horizontal overflow.
"""
import json
import os
import re
import sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE", "http://localhost:5173/")
OUT = []


def log(*args):
    line = " ".join(str(a) for a in args)
    print(line, flush=True)
    OUT.append(line)


def katex_state(page):
    return page.evaluate(
        """() => ({
          err: document.querySelectorAll('.katex-error').length,
          total: document.querySelectorAll('.katex').length,
        })"""
    )


def check(page, label, width, need_canvas=True):
    k = katex_state(page)
    canv = page.locator("main canvas").count()
    sw = page.evaluate("document.documentElement.scrollWidth")
    log(f"  {label}: canvases={canv} katex={k} scrollWidth={sw} (vw={width})")
    assert k["err"] == 0, f"KaTeX error in {label}"
    assert k["total"] > 0, f"no KaTeX in {label}"
    assert sw <= width + 1, f"horizontal overflow in {label}: {sw} > {width}"
    if need_canvas:
        assert canv >= 1, f"no canvas in {label}"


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
            page.wait_for_timeout(35)
    log(f"  {label}: {n} sliders swept")


def live_diff(page):
    """Read the |LHS - RHS| text from the live-check card."""
    txt = page.evaluate(
        """() => {
          const label = [...document.querySelectorAll('.eyebrow')].find(e => e.textContent.trim() === '即時核對' || e.textContent.trim() === 'Live check');
          if (!label) return null;
          return label.closest('div.rounded-lg').innerText;
        }"""
    )
    if not txt:
        return None
    tail = txt.split("|LHS − RHS|")[-1].strip()
    m = re.search(r"([0-9.]+(?:e[+-]?[0-9]+)?)", tail)
    return float(m.group(1)) if m else None


def advance(page, text, steps=6):
    for _ in range(steps):
        btn = page.get_by_role("button", name=text).first
        if btn.count() == 0 or not btn.is_enabled():
            break
        btn.click()
        page.wait_for_timeout(150)


def click_tab(page, name):
    page.get_by_role("button", name=name, exact=True).click()
    page.wait_for_timeout(500)


def pick_module(page, index, short_zh):
    if page.viewport_size["width"] >= 1024:
        page.locator("nav[aria-label] button").nth(index).click()
    else:
        # Mobile horizontal chip: "03 複角公式"
        page.locator("div.lg\\:hidden button", has_text=short_zh).first.click()
    page.wait_for_timeout(600)


def run(width, height, tag):
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": width, "height": height})
        errors = []
        page.on(
            "console",
            lambda m: errors.append(f"[console.{m.type}] {m.text}") if m.type == "error" else None,
        )
        page.on("pageerror", lambda e: errors.append(f"[pageerror] {e}"))
        page.goto(BASE, wait_until="networkidle")
        page.wait_for_timeout(700)
        log(f"== {tag} {width}x{height} ==")

        # ---------------- Module 3 ----------------
        pick_module(page, 2, "複角公式")
        check(page, "M3 compound", width)

        click_tab(page, "二倍角")
        check(page, "M3 double initial", width)
        sweep_ranges(page, "M3 double")
        for fn in ("cos", "sin"):
            page.get_by_role("button", name=fn, exact=True).click()
            page.wait_for_timeout(250)
            d = live_diff(page)
            log(f"  M3 double fn={fn} |LHS-RHS|={d}")
            assert d is not None and d < 1e-6, f"double-angle check failed ({fn}): {d}"
        advance(page, "下一步")
        check(page, "M3 double all steps", width)
        page.get_by_role("button", name="重設").first.click()
        page.wait_for_timeout(300)
        page.screenshot(path=f"shots/{tag}-m3-double.png", full_page=True)

        click_tab(page, "三倍角")
        check(page, "M3 triple initial", width)
        sweep_ranges(page, "M3 triple")
        for fn in ("cos", "sin"):
            page.get_by_role("button", name=fn, exact=True).click()
            page.wait_for_timeout(250)
            d = live_diff(page)
            log(f"  M3 triple fn={fn} |LHS-RHS|={d}")
            assert d is not None and d < 1e-6, f"triple-angle check failed ({fn}): {d}"
        advance(page, "下一步")
        check(page, "M3 triple all steps", width)
        page.screenshot(path=f"shots/{tag}-m3-triple.png", full_page=True)

        click_tab(page, "複角公式")
        advance(page, "下一步", 4)
        page.get_by_role("button", name="重設").first.click()
        page.wait_for_timeout(300)
        check(page, "M3 compound after steps", width)

        # ---------------- Module 4 ----------------
        pick_module(page, 3, "和差化積")
        check(page, "M4 beats", width)

        click_tab(page, "和差化積")
        check(page, "M4 sum-to-product initial", width)
        sweep_ranges(page, "M4 sum")
        d = live_diff(page)
        log(f"  M4 sum |LHS-RHS|={d}")
        assert d is not None and d < 1e-6, f"sum-to-product check failed: {d}"
        advance(page, "下一步")
        check(page, "M4 sum all steps", width)
        page.screenshot(path=f"shots/{tag}-m4-sum.png", full_page=True)

        click_tab(page, "積化和差")
        check(page, "M4 product-to-sum initial", width)
        sweep_ranges(page, "M4 product")
        d = live_diff(page)
        log(f"  M4 product |LHS-RHS|={d}")
        assert d is not None and d < 1e-6, f"product-to-sum check failed: {d}"
        advance(page, "下一步")
        check(page, "M4 product all steps", width)
        page.screenshot(path=f"shots/{tag}-m4-product.png", full_page=True)

        # ---------------- English ----------------
        page.get_by_role("button", name="EN", exact=True).click()
        page.wait_for_timeout(500)
        check(page, "EN M4 product", width)
        click_tab(page, "Sum-to-product")
        check(page, "EN M4 sum", width)
        pick_module(page, 2, "Compound Angles")
        click_tab(page, "Double angle")
        check(page, "EN M3 double", width)
        d = live_diff(page)
        assert d is not None and d < 1e-6, "EN double-angle check failed"
        page.screenshot(path=f"shots/{tag}-en-m3-double.png", full_page=True)
        page.get_by_role("button", name="中文", exact=True).click()
        page.wait_for_timeout(400)

        log(f"  console/page errors: {json.dumps(errors, ensure_ascii=False)}")
        assert not errors, f"console errors on {tag}: {errors}"
        browser.close()


if __name__ == "__main__":
    run(1280, 900, "desktop")
    run(390, 844, "mobile")
    with open("tests/new-content-report.txt", "w", encoding="utf-8") as f:
        f.write("\n".join(OUT))
    print("PASS: new content sweep")
