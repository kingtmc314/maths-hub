"""End-to-end checks for the DSE identity-proof simulator.

Desktop 1280 and mobile 390:
  - open Module 6 and the simulator
  - visit all twelve identities (six core + six advanced)
  - exercise hint, a distractor, and every correct proof step
  - verify completion, KaTeX, console and horizontal overflow
  - check an undefined numeric angle and the EN labels
"""
import json
import os
import sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE", "http://localhost:5173/")
OUT = []


def log(*args):
    line = " ".join(str(a) for a in args)
    print(line, flush=True)
    OUT.append(line)


def open_simulator(page, width):
    if width >= 1024:
        page.locator("nav[aria-label] button").nth(5).click()
    else:
        page.locator("div.lg\\:hidden button", has_text="DSE 解題").first.click()
    page.wait_for_timeout(500)
    page.get_by_role("button", name="恆等式證明模擬器").click()
    page.wait_for_timeout(500)


def check_page(page, label, width):
    kerr = page.locator(".katex-error").count()
    sw = page.evaluate("document.documentElement.scrollWidth")
    log(f"  {label}: katexErr={kerr} scrollWidth={sw} (vw={width})")
    assert kerr == 0, f"KaTeX error in {label}"
    assert sw <= width + 1, f"horizontal overflow in {label}: {sw} > {width}"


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
        page.wait_for_timeout(600)
        log(f"== {tag} {width}x{height} ==")
        open_simulator(page, width)
        check_page(page, "simulator initial", width)
        assert page.get_by_text("自己一步一步證明 DSE 恆等式").count() >= 1

        chips = page.locator("button[data-problem-id]")
        assert chips.count() == 12, f"expected 12 identity problems, got {chips.count()}"
        assert page.get_by_text("進階 · ADVANCED").count() >= 1, "advanced group heading missing"

        for i in range(chips.count()):
            pid = chips.nth(i).get_attribute("data-problem-id")
            chips.nth(i).click()
            page.wait_for_timeout(250)
            check_page(page, f"problem {pid}", width)

            # Hint on the first step.
            page.get_by_role("button", name="提示").click()
            page.wait_for_timeout(150)
            assert page.get_by_text("收起提示").count() >= 1, f"hint did not open for {pid}"

            # One distractor should give feedback without advancing.
            wrong = page.locator('button[data-correct="false"]')
            if wrong.count():
                before = page.locator('button[data-correct="true"]').count()
                wrong.first.click()
                page.wait_for_timeout(180)
                assert page.get_by_text("這一步不理想。").count() >= 1, f"no wrong feedback for {pid}"
                after = page.locator('button[data-correct="true"]').count()
                assert after == before, f"wrong choice advanced the proof for {pid}"

            # Complete every correct step.
            steps = 0
            while page.locator('button[data-correct="true"]').count() > 0 and steps < 8:
                page.locator('button[data-correct="true"]').first.click()
                page.wait_for_timeout(220)
                steps += 1
            assert steps > 0, f"no correct choice for {pid}"
            assert page.get_by_text("證明完成").count() >= 1, f"proof did not complete for {pid}"
            assert page.get_by_text("完整證明 · FULL PROOF").count() >= 1, f"model proof not revealed for {pid}"
            assert page.get_by_role("button", name="收起完整證明").count() >= 1, f"model proof toggle state wrong for {pid}"
            log(f"  solved {pid} in {steps} steps")
            check_page(page, f"solved {pid}", width)
            if i == 0:
                page.screenshot(path=f"shots/{tag}-identity-complete.png", full_page=True)

        # Undefined numeric angle on the first problem.
        chips.nth(0).click()
        page.wait_for_timeout(250)
        page.get_by_role("button", name="π/2", exact=True).last.click()
        page.wait_for_timeout(250)
        assert page.get_by_text("未定義", exact=True).count() >= 1, "undefined angle not reported"
        page.get_by_role("button", name="π/4", exact=True).last.click()
        page.wait_for_timeout(250)
        assert page.get_by_text("未定義", exact=True).count() == 0, "defined angle still reported undefined"

        # Advanced identity: π/4 is a genuine hole, π/6 is defined.
        page.locator('button[data-problem-id="triple-difference-over-triple-sum"]').click()
        page.wait_for_timeout(250)
        page.get_by_role("button", name="π/4", exact=True).last.click()
        page.wait_for_timeout(250)
        assert page.get_by_text("未定義", exact=True).count() >= 1, "advanced domain hole not reported"
        page.get_by_role("button", name="π/6", exact=True).last.click()
        page.wait_for_timeout(250)
        assert page.get_by_text("未定義", exact=True).count() == 0, "defined advanced angle reported undefined"

        page.screenshot(path=f"shots/{tag}-identity-simulator.png", full_page=True)

        # English labels.
        page.get_by_role("button", name="EN", exact=True).click()
        page.wait_for_timeout(400)
        assert page.get_by_text("Prove a DSE identity step by step").count() >= 1
        assert page.get_by_text("NEXT MOVE").count() >= 1
        page.locator('button[data-problem-id="triple-sine-expansion"]').click()
        page.wait_for_timeout(300)
        assert page.get_by_text("Expand sin3θ").count() >= 1, "advanced chip missing in EN"
        assert page.get_by_text("ADVANCED", exact=True).count() >= 1, "advanced badge missing in EN"
        assert page.get_by_text("To write 3θ as 2θ + θ").count() >= 1, "advanced prompt missing in EN"
        page.get_by_role("button", name="Hint").click()
        page.wait_for_timeout(150)
        assert page.get_by_text("Hide hint").count() >= 1, "advanced hint missing in EN"
        check_page(page, "simulator EN", width)
        page.screenshot(path=f"shots/{tag}-identity-simulator-en.png", full_page=True)
        page.get_by_role("button", name="中文", exact=True).click()
        page.wait_for_timeout(300)

        log(f"  console/page errors: {json.dumps(errors, ensure_ascii=False)}")
        assert not errors, f"console errors on {tag}: {errors}"
        browser.close()


if __name__ == "__main__":
    run(1280, 900, "desktop")
    run(390, 844, "mobile")
    with open("tests/identity-simulator-report.txt", "w", encoding="utf-8") as f:
        f.write("\n".join(OUT))
    print("PASS: identity simulator")
