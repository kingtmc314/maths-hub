import os, json
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = os.environ.get('TEST_BASE_URL', 'https://solid-geometry-calculator-ruddy.vercel.app/').rstrip('/')
FIXTURE = Path(__file__).resolve().parent / 'fixtures' / 'vision' / 'triangle.png'
OUT = Path(os.environ.get('TEST_ARTIFACTS_DIR', str(Path(__file__).resolve().parent / 'artifacts' / 'paused')))
OUT.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH', '/usr/bin/chromium'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width':390, 'height':844})
    errors, analysis_requests = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: analysis_requests.append(r.url) if 'solidVision.analyze' in r.url else None)
    status = page.request.get(BASE + '/api/trpc/solidVision.status').json()['result']['data']['json']
    assert status == {'available':False, 'reason':'paused', 'model':None}, status
    page.goto(BASE + '/', wait_until='networkidle')
    page.get_by_role('button', name='導入題目', exact=True).click()
    page.get_by_role('button', name='幾何圖片辨識', exact=True).click()
    panel = page.get_by_test_id('solid-image-import')
    panel.get_by_text('AI 看圖已暫停', exact=True).wait_for()
    assert not panel.get_by_role('button', name='重新檢查模型', exact=True).count()
    panel.get_by_test_id('solid-image-file').set_input_files(str(FIXTURE))
    panel.locator('img').wait_for()
    assert panel.get_by_role('button', name='AI 分析圖片', exact=True).is_disabled()
    assert panel.get_by_role('checkbox').first.is_disabled()
    manual = panel.get_by_role('button', name='手動標註圖片條件', exact=True)
    assert manual.is_enabled()
    manual.click()
    assert panel.get_by_role('combobox', name='幾何種類', exact=True).is_enabled()
    assert panel.get_by_test_id('solid-image-apply').is_disabled()
    assert not analysis_requests, analysis_requests
    assert not errors, errors
    panel.screenshot(path=str(OUT / 'paused-local-manual.png'))
    browser.close()
(OUT / 'paused-results.json').write_text(json.dumps({'base':BASE,'status':status,'passed':['390px paused notice','No model retry button','Local image preview','Disabled AI/consent','Manual annotation available','No guessed model','Zero image analysis requests'],'analysisRequests':analysis_requests,'pageErrors':errors}, ensure_ascii=False, indent=2) + '\n')
print('PASS: AI paused, local preview/manual annotation available, zero image-analysis requests')
