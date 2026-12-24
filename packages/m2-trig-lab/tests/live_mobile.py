from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append("PAGEERROR " + str(e)))
    resp = page.goto("https://kingtmc314.github.io/m2-trig-lab/", wait_until="networkidle")
    page.wait_for_timeout(700)
    print("status", resp.status, "title", page.title())
    print(
        "sw",
        page.evaluate("document.documentElement.scrollWidth"),
        "katex",
        page.evaluate("document.querySelectorAll('.katex-error').length"),
        "canvas",
        page.locator("canvas").count(),
    )
    page.screenshot(path="shots/live-mobile.png")
    print("errors", errors)
    browser.close()
