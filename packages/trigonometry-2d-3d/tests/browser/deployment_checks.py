import os, json
from pathlib import Path
from playwright.sync_api import sync_playwright
BASE=os.environ.get('TEST_BASE_URL','http://localhost:3100/').rstrip('/')
EXPECT_VISION=os.environ.get('TEST_EXPECT_VISION','disabled')
assert EXPECT_VISION in {'ready','disabled'}
OUT=Path(os.environ.get('TEST_ARTIFACTS_DIR',str(Path(__file__).resolve().parent/'artifacts')))
OUT.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
    browser=p.chromium.launch(**({'executable_path':os.environ['CHROMIUM_PATH']} if 'CHROMIUM_PATH' in os.environ else {}),args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':390,'height':844})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(BASE+'/',wait_until='networkidle')
    assert page.locator('#root').inner_text().strip()
    assert not page.locator('script[src*="manus-runtime"]').count()
    assert not page.locator('script[data-website-id]').count()
    page.goto(BASE+'/formula',wait_until='networkidle')
    page.reload(wait_until='networkidle')
    assert page.locator('.katex').count()>10
    assert not page.locator('.katex-error').count()
    assert page.locator('body').evaluate('(e)=>e.scrollWidth<=window.innerWidth+2')
    response=page.request.get(BASE+'/api/health')
    assert response.status==200 and response.json()['ok']
    response=page.request.get(BASE+'/api/trpc/solidVision.status')
    assert response.status==200
    status=response.json()['result']['data']['json']
    if EXPECT_VISION=='ready':
        assert status['available'] and status['reason']=='ready'
        assert status['model']=='google/gemini-3-flash'
    else:
        assert not status['available'] and status['model'] is None
        assert status['reason'] in {'paused','not-configured'}
    response=page.request.get(BASE+'/api/missing')
    assert response.status==404 and 'application/json' in response.headers['content-type']
    assert not errors,errors
    browser.close()
(OUT/'deployment-results.json').write_text(json.dumps({'base':BASE,'passed':['390px root','No managed runtime or analytics','Direct formula refresh and KaTeX','API health',f'AI status: {EXPECT_VISION}','JSON API 404'],'visionStatus':status,'pageErrors':errors},ensure_ascii=False,indent=2)+'\n')
print(f'PASS: root, 390px formula direct refresh, resources and Vercel API/{EXPECT_VISION} AI')
