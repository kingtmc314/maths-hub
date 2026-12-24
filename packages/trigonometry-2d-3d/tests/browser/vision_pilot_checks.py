import os, json, math, re
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = os.environ.get('TEST_BASE_URL', 'https://solid-geometry-calculator-ruddy.vercel.app/').rstrip('/')
FIXTURES = Path(os.environ.get('TEST_FIXTURES_DIR', str(Path(__file__).resolve().parent/'fixtures'/'vision')))
OUT = Path(os.environ.get('TEST_ARTIFACTS_DIR', str(Path(__file__).resolve().parent/'artifacts'/'vision')))
OUT.mkdir(parents=True, exist_ok=True)
CASES = os.environ.get('PILOT_CASES', 'triangle,cuboid,pyramid,missing-height,triangle-rotated').split(',')
assert 0 < len(CASES) <= 5, 'Finite pilot: at most five requests, never retries'
results, errors, inference_requests = [], [], []

def decode_trpc(obj):
    if isinstance(obj, list): obj = obj[0]
    if 'error' in obj: raise RuntimeError(json.dumps(obj['error'], ensure_ascii=False))
    return obj['result']['data']['json']

def length(candidate, a, b):
    for row in candidate['lengths']:
        if {row['a'], row['b']} == {a, b}: return float(row['value'])
    return None

try:
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH', '/usr/bin/chromium'), args=['--no-sandbox', '--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader'])
        page = browser.new_page(viewport={'width':1440, 'height':1000})
        page.set_default_timeout(70000)
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('request', lambda r: inference_requests.append(r.url) if 'solidVision.analyze' in r.url else None)
        status_response = page.request.get(BASE+'/api/trpc/solidVision.status')
        assert status_response.status == 200
        status = decode_trpc(status_response.json())
        assert status['available'] and status['reason'] == 'ready', status
        assert status['model'] == 'google/gemini-3-flash', status
        print('LIVE STATUS:', status, flush=True)
        for name in CASES:
            print('START real image inference:', name, flush=True)
            page.set_viewport_size({'width':390, 'height':844} if name == 'triangle-rotated' else {'width':1440, 'height':1000})
            page.goto(BASE+'/', wait_until='networkidle')
            page.get_by_role('button', name='導入題目', exact=True).click()
            page.get_by_role('button', name='幾何圖片辨識', exact=True).click()
            panel = page.get_by_test_id('solid-image-import')
            file = FIXTURES/(name+('.jpg' if name == 'triangle-rotated' else '.png'))
            before = len(inference_requests)
            panel.get_by_test_id('solid-image-file').set_input_files(str(file))
            panel.locator('img').wait_for()
            assert len(inference_requests) == before, 'Selection must remain local-only'
            button = panel.get_by_role('button', name='AI 分析圖片', exact=True)
            assert button.is_disabled(), 'No upload without explicit consent'
            panel.get_by_role('checkbox', name=re.compile('我同意')).check()
            assert button.is_enabled()
            with page.expect_response(lambda r: 'solidVision.analyze' in r.url and r.request.method == 'POST', timeout=70000) as event:
                button.click()
            response = event.value
            candidate = decode_trpc(response.json())
            (OUT/f'{name}-analysis.json').write_text(json.dumps(candidate, ensure_ascii=False, indent=2)+'\n')
            assert len(inference_requests) == before+1, 'One user-triggered inference per image, no retries'
            apply = panel.get_by_test_id('solid-image-apply')
            assert apply.is_disabled(), 'Candidate cannot replace a model before review'
            if name.startswith('triangle'):
                assert candidate['solidKind'] == 'triangle', candidate
                assert math.isclose(length(candidate, 'A', 'B'), 3)
                assert math.isclose(length(candidate, 'A', 'C'), 4)
                assert candidate['height'] is None and candidate['topLabels'] == []
            else:
                assert candidate['solidKind'] == ('pyramid' if name == 'pyramid' else 'prism'), candidate
                assert candidate['baseShape'] == 'rectangle', candidate
                assert math.isclose(length(candidate, 'A', 'B'), 6)
                assert math.isclose(length(candidate, 'B', 'C'), 4)
            panel.get_by_test_id('solid-reviewed').check()
            page.wait_for_timeout(350)
            text = panel.inner_text()
            (OUT/f'{name}-review-text.txt').write_text(text+'\n')
            if name == 'missing-height':
                assert apply.is_disabled(), 'No invented height or default solid'
                assert panel.locator('canvas').count() == 0
                assert '高度' in text
                model_check = 'Missing height rejected; no invented model'
            else:
                assert apply.is_enabled(), text
                panel.locator('canvas').first.wait_for(state='visible')
                if name in ['cuboid', 'pyramid']:
                    expected_volume = (6*4*5)/(3 if name == 'pyramid' else 1)
                    assert f'V={expected_volume:.4f}' in text, text
                    model_check = f'Exact volume={expected_volume}'
                else:
                    model_check = f'Exact triangle: BC={math.hypot(3,4)}, area={3*4/2}'
                    assert panel.locator('.katex').count() > 0, 'LaTeX calculation preview must render'
                panel.locator('canvas').first.scroll_into_view_if_needed()
            page.locator('.question-import-dialog').screenshot(path=str(OUT/f'{name}-review.png'))
            if name != 'missing-height':
                apply.click()
                page.wait_for_timeout(500)
                assert not page.locator('.question-import-dialog').count()
                assert page.locator('canvas').first.is_visible()
                body = page.locator('body').inner_text()
                (OUT/f'{name}-applied-text.txt').write_text(body+'\n')
                if name.startswith('triangle'):
                    assert page.locator('.katex').count() > 0
                    assert 'BC' in body and '5' in body and '6' in body
                page.screenshot(path=str(OUT/f'{name}-applied.png'), full_page=True)
            results.append({'case':name, 'realInference':True, 'status':response.status, 'modelCheck':model_check, 'candidateKind':candidate['solidKind'], 'warnings':candidate['warnings']})
            print('PASS:', name, model_check, flush=True)
        assert not errors, errors
        browser.close()
finally:
    (OUT/'browser-pilot-results.json').write_text(json.dumps({'base':BASE, 'model':'google/gemini-3-flash', 'cases':results, 'pageErrors':errors, 'inferenceRequests':inference_requests, 'syntheticFixtures':True, 'realPhonePhotos':False, 'generalAccuracyClaimed':False}, ensure_ascii=False, indent=2)+'\n')
