#!/usr/bin/env python3
"""Refresh existing real screenshots from live URLs, with bounded concurrency.

Uses fresh browser contexts with cache disabled and service workers blocked.
Failed captures never replace previous files. Does not log in, submit forms,
change external sites or fabricate missing interface content.

Usage: python3 scripts/capture_screenshots.py [--concurrency 3] [--slug SLUG]
"""
import argparse
import asyncio
import hashlib
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit, parse_qsl, urlencode

from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[1]
SHOTS = ROOT / 'assets/screenshots'
REPORT = SHOTS / 'capture-manifest.json'


def now():
    return datetime.now(timezone.utc).isoformat(timespec='seconds')


def capture_url(url, nonce):
    parts = urlsplit(url)
    query = parse_qsl(parts.query, keep_blank_values=True)
    query.append(('_hub_capture', nonce))
    return urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(query), parts.fragment))


async def capture(browser, item, semaphore, nonce, evidence):
    slug, source = item
    async with semaphore:
        old = SHOTS / (slug + '.png')
        before = hashlib.sha256(old.read_bytes()).hexdigest() if old.exists() else None
        temporary = SHOTS / (slug + '.capture-tmp.png')
        context = await browser.new_context(viewport={'width': 1440, 'height': 900},
                                            device_scale_factor=1, locale='zh-HK',
                                            service_workers='block')
        await context.add_init_script("localStorage.setItem('mlh-lang', 'zh');")
        page = await context.new_page()
        try:
            client = await context.new_cdp_session(page)
            await client.send('Network.enable')
            await client.send('Network.setCacheDisabled', {'cacheDisabled': True})
            response = await page.goto(capture_url(source, nonce), wait_until='domcontentloaded', timeout=45000)
            if response is None or response.status >= 400:
                raise ValueError(f'HTTP {response.status if response else "no response"}')
            await page.wait_for_function('document.body && document.body.innerText.trim().length > 50', timeout=20000)
            try:
                await page.wait_for_load_state('networkidle', timeout=12000)
            except Exception:
                pass  # Some tools stream data or keep telemetry connections open.
            await page.evaluate('document.fonts.ready')
            try:
                await page.wait_for_function('''() => [...document.images].filter(i => {
                    const r = i.getBoundingClientRect();
                    return r.top < innerHeight && r.bottom > 0 && r.width > 20 && r.height > 20;
                }).every(i => i.complete && i.naturalWidth > 0)''', timeout=12000)
            except Exception:
                pass
            await page.wait_for_timeout(1800)
            body = await page.locator('body').inner_text()
            title = await page.title()
            if re.search(r'^(?:502 Bad Gateway|503 Service Unavailable|404 Not Found|Access Denied|Just a moment)', title, re.I):
                raise ValueError(f'Error/challenge page: {title}')
            if len(body.strip()) < 50:
                raise ValueError('Page content was not loaded')
            await page.screenshot(path=str(temporary), animations='disabled')
            data = temporary.read_bytes()
            after = hashlib.sha256(data).hexdigest()
            temporary.replace(old)
            captured = now()
            (evidence / (slug + '.txt')).write_text(
                f'Source: {source}\nLoaded: {page.url}\nCaptured: {captured}\nTitle: {title}\n\n' + body[:12000] + '\n')
            result = {'slug': slug, 'source_url': source, 'loaded_url': page.url,
                      'captured_at': captured, 'status': 'ok', 'http_status': response.status,
                      'title': title, 'viewport': [1440, 900], 'sha256': after,
                      'previous_sha256': before, 'changed': before != after,
                      'cache_disabled': True, 'service_workers': 'blocked'}
            print(f'Captured {slug}: HTTP {response.status}; changed={before != after}', flush=True)
            return result
        except Exception as error:
            temporary.unlink(missing_ok=True)
            print(f'FAILED {slug}: {error}', flush=True)
            return {'slug': slug, 'source_url': source, 'status': 'failed', 'error': str(error),
                    'attempted_at': now(), 'previous_sha256': before}
        finally:
            await context.close()


async def run(args):
    indexed = json.loads((SHOTS / 'index.json').read_text())
    # Only capture files actually referenced by the current deck, not old aliases.
    web = json.loads((ROOT / 'assets/deck/slides-data.json').read_text())
    referenced = {Path(t['shot']).stem for s in web['sections'] for t in s['tools'] if t.get('shot')}
    items = [item for item in indexed if item[0] in referenced]
    assert {item[0] for item in items} == referenced, 'screenshot source index is incomplete'
    hub_base = args.hub_base_url.rstrip('/') + '/'
    items += [['hub-home', hub_base], ['hub-guide', hub_base + 'guide.html']]
    if args.slug:
        requested = set(args.slug)
        candidates = indexed + [item for item in items if item[0].startswith('hub-')]
        items = [item for item in candidates if item[0] in requested]
        assert {item[0] for item in items} == requested, 'unknown screenshot slug'
    nonce = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')
    evidence = Path('/home/ubuntu/maths-hub-screenshot-refresh') / nonce
    evidence.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path='/usr/bin/chromium', headless=True)
        semaphore = asyncio.Semaphore(args.concurrency)
        results = await asyncio.gather(*(capture(browser, item, semaphore, nonce, evidence) for item in items))
        await browser.close()
    prior = json.loads(REPORT.read_text()) if REPORT.exists() else {'captures': []}
    merged = {row['slug']: row for row in prior.get('captures', [])}
    merged.update({row['slug']: row for row in results})
    report = {'run_at': now(), 'captures': list(merged.values()),
              'successful_this_run': sum(row['status'] == 'ok' for row in results),
              'failed_this_run': sum(row['status'] != 'ok' for row in results)}
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    (evidence / 'capture-report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    print(f"Completed: {report['successful_this_run']} captures; {report['failed_this_run']} failures; evidence {evidence}", flush=True)
    if report['failed_this_run']:
        raise SystemExit(1)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--concurrency', type=int, default=3, choices=range(1, 7))
    parser.add_argument('--slug', action='append')
    parser.add_argument('--hub-base-url', default='https://kingtmc314.github.io/maths-hub/',
                        help='Hub URL, or a local preview URL for staged home/guide updates')
    asyncio.run(run(parser.parse_args()))


if __name__ == '__main__':
    main()
