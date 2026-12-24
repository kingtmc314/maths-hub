import os

from playwright.sync_api import sync_playwright

URL = os.environ.get("URL", "https://kingtmc314.github.io/m2-trig-lab/")

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 1280, "height": 900})
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append("PAGEERROR " + str(e)))
    resp = page.goto(URL, wait_until="networkidle")
    page.wait_for_timeout(900)
    print("status", resp.status, "title", page.title())
    print("h1", page.locator("h1").first.inner_text())
    print(
        "katex",
        page.evaluate("document.querySelectorAll('.katex-error').length"),
        "canvas",
        page.locator("canvas").count(),
    )
    print("scrollWidth", page.evaluate("document.documentElement.scrollWidth"))
    page.locator("nav[aria-label] button").nth(2).click()
    page.wait_for_timeout(500)
    print("m3 h1", page.locator("h1").first.inner_text(), "canvas", page.locator("canvas").count())
    print("errors", errors)
    page.screenshot(path="shots/live.png")
    browser.close()
