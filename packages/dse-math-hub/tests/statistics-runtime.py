"""Local-only React integration checks. Requires preinstalled Python Playwright.
Run: python3 tests/statistics-runtime.py
Uses an isolated Vite server and intercepts every non-local browser request.
"""
import copy
import hashlib
import json
import os
from pathlib import Path
import socket
import subprocess
import tempfile
import time
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SNAPSHOT_FILE = ROOT / "client/src/data/dseData.json"
SNAPSHOT = json.loads(SNAPSHOT_FILE.read_text())
SHA = "29f018f2b76dda7c324761d7101cc92e354bb6e0ee2757a927e232898208e6dd"
assert hashlib.sha256(SNAPSHOT_FILE.read_bytes()).hexdigest() == SHA
with socket.socket() as s:
    s.bind(("127.0.0.1", 0))
    PORT = s.getsockname()[1]
ORIGIN = f"http://127.0.0.1:{PORT}"


def payload(data):
    return {"data": data, "sha256": SHA, "updatedAt": "2026-12-07T12:00:00Z", "source": "supabase"}


SERVER = f"""
import {{ createServer }} from {json.dumps(str(ROOT / 'node_modules/vite/dist/node/index.js'))};
import react from {json.dumps(str(ROOT / 'node_modules/@vitejs/plugin-react/dist/index.js'))};
const server = await createServer({{
  configFile: false, root: {json.dumps(str(ROOT / 'client'))},
  plugins: [react(), {{name:'test-harness', configureServer(server) {{
    server.middlewares.use('/__statistics_test', (_req,res) => {{
      res.setHeader('Content-Type','text/html');
      res.end('<!doctype html><html><body><div id="root"></div></body></html>');
    }}
    );
  }}}}],
  resolve: {{ alias: {{ '@': {json.dumps(str(ROOT / 'client/src'))} }} }},
  server: {{ host:'127.0.0.1', port:{PORT}, strictPort:true }},
}});
await server.listen();
console.log('READY');
process.on('SIGTERM', async () => {{await server.close(); process.exit(0);}});
"""
HARNESS = """async ({component, requestedYear}) => {
  const {React, createRoot, Router} = await import('/src/__statistics_test_dependencies.ts');
  const {DseDataProvider, useDseData, useDseYear} = await import('/src/contexts/DseDataContext.tsx');
  const {LanguageProvider} = await import('/src/contexts/LanguageContext.tsx');
  const Page = component ? (await import(`/src/pages/${component}.tsx`)).default : () => null;
  function Probe() {
    const context = useDseData();
    const year = useDseYear('paper1', requestedYear);
    window.statisticsContext = context;
    window.yearContext = year;
    return React.createElement('output', {id:'statistics-status'}, JSON.stringify({
      source:context.source, status:context.status, isRefreshing:context.isRefreshing,
      year:year.selectedYear, years:year.years, firstRate:context.data.paper1['2026']?.[0]?.pct,
      extra:context.data.newSection
    }));
  }
  window.testRoot = createRoot(document.getElementById('root'));
  window.testRoot.render(React.createElement(DseDataProvider, null,
    React.createElement(LanguageProvider, null, React.createElement(Router, null,
      React.createElement(React.Fragment, null, React.createElement(Probe),
        React.createElement('main', null, React.createElement(Page)))))));
}"""


def run():
    passed = 0
    def ok(message):
        nonlocal passed
        passed += 1
        print(f"PASS {passed}: {message}", flush=True)

    with tempfile.NamedTemporaryFile(mode="w", suffix=".mjs", delete=False, dir=ROOT) as script:
        script.write(SERVER)
        server_path = script.name
    log = tempfile.TemporaryFile(mode="w+")
    dependency_module = ROOT / "client/src/__statistics_test_dependencies.ts"
    dependency_module.write_text("import * as React from 'react'; export {React}; export {createRoot} from 'react-dom/client'; export {Router} from 'wouter';\n")
    process = subprocess.Popen(["node", server_path], cwd=ROOT, stdout=log, stderr=log)
    try:
        for _ in range(100):
            with socket.socket() as s:
                if s.connect_ex(("127.0.0.1", PORT)) == 0:
                    break
            if process.poll() is not None:
                log.seek(0)
                raise RuntimeError(log.read())
            time.sleep(0.1)
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path="/usr/bin/chromium", headless=True, args=["--no-sandbox"])
            context = browser.new_context()
            context.route("**/*", lambda route: route.continue_() if route.request.url.startswith(ORIGIN) else route.abort())
            page = context.new_page()
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            response = {"mode": "live", "data": copy.deepcopy(SNAPSHOT), "count": 0}
            pending_routes = []
            def api(route):
                response["count"] += 1
                if response["mode"] == "error":
                    route.fulfill(status=503, content_type="application/json", body='{"error":"unavailable"}')
                elif response["mode"] == "html":
                    route.fulfill(status=200, content_type="text/html", body="<!doctype html><html></html>")
                elif response["mode"] == "partial":
                    route.fulfill(status=200, content_type="application/json", body=json.dumps(payload({"paper1": {}})))
                elif response["mode"] == "pending":
                    pending_routes.append(route)
                elif response["mode"] == "hang":
                    # Intentionally never fulfill; local request is cancelled by timeout/unmount.
                    pending_routes.append(route)
                else:
                    route.fulfill(status=200, content_type="application/json", body=json.dumps(payload(response["data"])))
            context.route("**/api/statistics", api)

            def mount(component=None, year=None, mode="live"):
                response["mode"] = mode
                page.goto(ORIGIN + "/__statistics_test", wait_until="domcontentloaded")
                # Let Vite prebundle import paths, then import through its normal source transform.
                page.evaluate("async () => { const {default: refresh} = await import('/@react-refresh'); refresh.injectIntoGlobalHook(window); window.$RefreshReg$ = () => {}; window.$RefreshSig$ = () => type => type; window.__vite_plugin_react_preamble_installed__ = true; await import('/@vite/client'); await import('/src/contexts/DseDataContext.tsx'); await import('/src/App.tsx'); }")
                page.evaluate(HARNESS, {"component": component, "requestedYear": year})
                page.wait_for_selector("#statistics-status")

            def state():
                return json.loads(page.locator("#statistics-status").inner_text())

            def wait_status(status):
                page.wait_for_function("status => window.statisticsContext?.status === status", arg=status)

            def refresh():
                page.evaluate("() => { window.previousContext = window.statisticsContext; window.statisticsContext.refresh(); }")
                page.wait_for_function("status => window.statisticsContext !== window.previousContext && !window.statisticsContext.isRefreshing && window.statisticsContext.status === status", arg="live" if response["mode"] == "live" else "stale")

            response["data"]["paper1"]["2026"][0]["pct"] = 12.345
            response["data"]["newSection"] = {"retained": True}
            mount(year="2026")
            wait_status("live")
            assert state()["firstRate"] == 12.345 and state()["extra"] == {"retained": True}
            assert state()["source"] == "supabase"
            ok("provider actually replaces complete data and retains added sections")

            response["mode"] = "error"
            refresh()
            assert state()["firstRate"] == 12.345 and state()["source"] == "supabase"
            ok("failed refresh keeps last successful Supabase data and marks stale")

            response["data"] = copy.deepcopy(SNAPSHOT)
            response["data"]["paper1"]["2027"] = [{"q":"1", "full":5, "mean":1, "pct":20}]
            response["mode"] = "live"
            refresh()
            assert state()["year"] == "2026" and "2027" in state()["years"]
            ok("new year is reactive without overriding a valid user-selected year")

            del response["data"]["paper1"]["2026"]
            refresh()
            page.wait_for_function("window.yearContext.selectedYear === '2027'")
            assert "2026" not in state()["years"]
            ok("deleted selected year recovers to latest actual question-map year")

            response["data"]["paper1"] = {}
            refresh()
            assert state()["year"] == "" and state()["years"] == []
            ok("empty years remain safe and do not resurrect bundled years")

            for mode in ["html", "partial", "error"]:
                response["data"] = copy.deepcopy(SNAPSHOT)
                mount(mode=mode)
                wait_status("fallback")
                assert state()["source"] == "bundled" and state()["firstRate"] == SNAPSHOT["paper1"]["2026"][0]["pct"]
                ok(f"initial {mode} response preserves bundled original content")

            mount(year="2027", mode="pending")
            page.wait_for_function("window.statisticsContext.status === 'loading'")
            assert state()["source"] == "bundled" and state()["year"] == "2026"
            response["data"] = copy.deepcopy(SNAPSHOT)
            response["data"]["paper1"]["2027"] = [{"q":"1", "full":5, "mean":1, "pct":20}]
            while not pending_routes:
                page.wait_for_timeout(10)
            pending_routes.pop().fulfill(status=200, content_type="application/json", body=json.dumps(payload(response["data"])))
            wait_status("live")
            assert state()["year"] == "2027"
            ok("new-year deep link survives initial bundled fallback and selects API year")

            # One fake-clock check covers actual provider interval/focus/timeout behavior.
            page.clock.install()
            response["data"] = copy.deepcopy(SNAPSHOT)
            mount(mode="live")
            wait_status("live")
            initial_count = response["count"]
            page.evaluate("window.dispatchEvent(new Event('focus'))")
            page.wait_for_timeout(100)
            assert response["count"] == initial_count
            page.clock.run_for(60_001)
            page.evaluate("window.dispatchEvent(new Event('focus'))")
            page.wait_for_function("window.statisticsContext.isRefreshing === false")
            assert response["count"] == initial_count + 1
            ok("focus refresh is rate limited then refetches after one minute")
            initial_count = response["count"]
            page.clock.run_for(15 * 60 * 1000)
            page.wait_for_function("window.statisticsContext.isRefreshing === false")
            assert response["count"] >= initial_count + 1
            ok("15-minute interval refetches live data")
            response["mode"] = "hang"
            page.evaluate("window.statisticsContext.refresh()")
            page.wait_for_function("window.statisticsContext.isRefreshing === true")
            page.clock.run_for(10_001)
            wait_status("stale")
            assert state()["source"] == "supabase"
            ok("actual provider timeout retains live data and exits refreshing state")
            for route in pending_routes:
                route.fulfill(status=503, content_type="application/json", body='{"error":"unavailable"}')
            pending_routes.clear()
            page.wait_for_timeout(50)
            page.evaluate("window.testRoot.unmount()")
            initial_count = response["count"]
            page.clock.run_for(15 * 60 * 1000)
            page.evaluate("window.dispatchEvent(new Event('focus'))")
            assert response["count"] == initial_count
            ok("unmount removes interval and focus listeners")
            page.close()
            page = context.new_page()
            page.on("pageerror", lambda error: errors.append(str(error)))

            # Real page computations must all react to a snapshot replacement.
            pages = [
                "Paper1Page", "Paper2Page", "M2Page", "MCAnswerTablePage",
                "MCLookupPage", "AnswerDistributionPage", "TopicMatrixPage",
                "CompulsoryTopicMatrixPage", "M2TopicMatrixPage", "TopicRankingPage",
                "CompulsoryTopicRankingPage", "M2TopicRankingPage", "TopicFilterPage",
                "CompulsoryTopicFilterPage", "M2TopicFilterPage",
            ]
            for component in pages:
                response["data"] = copy.deepcopy(SNAPSHOT)
                mount(component)
                wait_status("live")
                if component in ["TopicFilterPage", "CompulsoryTopicFilterPage", "M2TopicFilterPage"]:
                    # Select a topic using its existing first topic button.
                    page.locator("main button.w-full.text-left").first.click()
                    page.wait_for_timeout(80)
                before = page.locator("main").inner_text()
                changed = copy.deepcopy(SNAPSHOT)
                for paper in ["paper1", "m2"]:
                    for rows in changed[paper].values():
                        for row in rows:
                            row["pct"] = 12.3
                for rows in changed["paper2"].values():
                    for row in rows:
                        row.update({"ans":"A", "A":12.3, "B":20, "C":30, "D":37.7})
                for paper in ["paper1", "paper2", "m2"]:
                    changed[paper]["2027"] = copy.deepcopy(changed[paper]["2026"])
                    changed[paper + "_topics"]["2027"] = copy.deepcopy(changed[paper + "_topics"]["2026"])
                response["data"] = changed
                refresh()
                page.wait_for_function("window.statisticsContext.data.paper1['2027'] !== undefined")
                page.wait_for_timeout(120)
                after = page.locator("main").inner_text()
                assert before != after, f"{component} remained frozen after API replacement"
                if "Matrix" in component or component in ["MCAnswerTablePage", "AnswerDistributionPage"]:
                    assert "2027" in after or (component == "MCAnswerTablePage" and "27" in after)
                ok(f"{component} recomputes actual displayed statistics/years")
            assert not errors, errors
            ok("all runtime checks complete without React/browser page errors")
            context.unroute_all(behavior="ignoreErrors")
            browser.close()
        assert hashlib.sha256(SNAPSHOT_FILE.read_bytes()).hexdigest() == SHA
        print(f"SUCCESS: {passed} browser checks; original snapshot unchanged", flush=True)
    finally:
        process.terminate()
        try:
            process.wait(timeout=10)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()
        os.unlink(server_path)
        dependency_module.unlink(missing_ok=True)
        log.close()


if __name__ == "__main__":
    run()
