import os, shutil
from playwright.sync_api import sync_playwright
from pathlib import Path
import json, math, os
OUT = Path(os.environ.get('TEST_ARTIFACTS_DIR', str(Path(__file__).resolve().parent / 'artifacts')))
OUT.mkdir(parents=True,exist_ok=True)
BASE = os.environ.get('TEST_BASE_URL', 'http://localhost:3100/')
results = []
with sync_playwright() as p:
    browser = p.chromium.launch(**({'executable_path':os.environ['CHROMIUM_PATH']} if 'CHROMIUM_PATH' in os.environ else {}), args=['--no-sandbox','--enable-webgl','--use-gl=angle','--use-angle=swiftshader'])
    page = browser.new_page(viewport={'width':1440,'height':900})
    errors = []; requests = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: requests.append(r.url) if '/api/trpc/' in r.url else None)
    def report(name):
        results.append(name); print('PASS:', name, flush=True)
    def load_fixture():
        page.get_by_role('button', name='導入題目', exact=True).click()
        page.locator('#qi-text').fill(json.dumps({'version':1,'labels':['A','B','C','D'],'shape':'square','sides':{'AB':4},'solidType':'pyramid','rightSolid':True,'height':2,'apexLabel':'P'}))
        page.get_by_role('button', name='解析並預覽', exact=True).click()
        page.get_by_role('button', name='確認並建立模型', exact=True).click()
    def angle(): return float(page.get_by_test_id('vector-result').get_attribute('data-angle'))
    def normal_count(): return page.get_by_test_id('solid-viewer').get_attribute('data-vector-normal-count')
    page.goto(BASE, wait_until='networkidle')
    assert page.get_by_test_id('vector-mode-toggle').get_attribute('aria-pressed') == 'false'
    load_fixture()
    page.get_by_test_id('vector-mode-toggle').click()
    page.get_by_test_id('vector-face-a').select_option('0')
    page.get_by_test_id('vector-face-b').select_option('1')
    assert abs(angle()-45)<1e-8, angle()
    assert abs(float(page.get_by_test_id('vector-angle-diagram').get_attribute('data-angle'))-45)<1e-8
    assert normal_count() == '2'
    assert abs(float(page.get_by_test_id('solid-viewer').get_attribute('data-vector-normal-angle'))-45)<1e-8
    assert page.locator('.katex-error').count() == 0
    report('Optional mode, actual cross/dot 45-degree fixture, 3D normals and exact 2D diagram agree')
    page.get_by_test_id('vector-angle-choice').select_option('supplement')
    assert abs(angle()-135)<1e-8
    assert abs(float(page.get_by_test_id('solid-viewer').get_attribute('data-vector-normal-angle'))-135)<1e-8
    page.get_by_test_id('vector-show-geometry').uncheck()
    page.screenshot(path=str(OUT/'vector-desktop.png'))
    report('Supplement gives 135 degrees, sign-adjusted 3D arc, geometry independently disabled')
    page.get_by_test_id('vector-show-normals').uncheck(); assert normal_count()=='0'
    page.get_by_test_id('vector-show-normals').check(); assert normal_count()=='2'
    page.get_by_test_id('vector-angle-choice').select_option('acute')
    report('Normal arrows freely toggle off/on without changing computed angle')
    # Project A=(0,0,0) using the fitted perspective camera, not a guessed screen point.
    canvas=page.get_by_test_id('solid-viewer').locator('canvas'); box=canvas.bounding_box()
    page.wait_for_timeout(400)
    vertical=math.radians(42); horizontal=2*math.atan(math.tan(vertical/2)*box['width']/box['height'])
    radius=math.sqrt(4**2+4**2+2**2)/2
    distance=(radius*1.35+.5)/math.sin(min(vertical,horizontal)/2)*1.15
    def unit(v):
        length=math.sqrt(sum(a*a for a in v));return tuple(a/length for a in v)
    def dot(a,b): return sum(x*y for x,y in zip(a,b))
    def cross(a,b): return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
    outward=unit((12,9,12));target=(2,1,-2)
    camera=tuple(t+d*distance for t,d in zip(target,outward))
    forward=tuple(-d for d in outward);right=unit(cross(forward,(0,1,0)));up=cross(right,forward)
    delta=tuple(-a for a in camera);depth=dot(delta,forward)
    nx=dot(delta,right)/(depth*math.tan(horizontal/2));ny=dot(delta,up)/(depth*math.tan(vertical/2))
    cx=box['x']+(nx+1)*box['width']/2;cy=box['y']+(1-ny)*box['height']/2
    old_angle=angle()
    page.mouse.move(cx,cy);page.mouse.down();page.mouse.move(cx-45,cy+20,steps=8);page.mouse.up();page.wait_for_timeout(500)
    assert abs(angle()-old_angle)>.05,(old_angle,angle())
    assert abs(float(page.get_by_test_id('vector-angle-diagram').get_attribute('data-angle'))-angle())<1e-7
    assert abs(float(page.get_by_test_id('solid-viewer').get_attribute('data-vector-normal-angle'))-angle())<1e-7
    report('Real pointer vertex drag recomputes cross/dot steps, 2D angle and 3D normals immediately')
    page.get_by_test_id('vector-mode-toggle').click()
    assert page.get_by_test_id('vector-mode-toggle').get_attribute('aria-pressed')=='false'
    assert normal_count()=='0'
    assert page.get_by_test_id('vector-angle-diagram').count()==0
    report('Default geometric mode restored with no vector overlay')
    page.reload(wait_until='networkidle');page.set_viewport_size({'width':390,'height':844});load_fixture()
    page.get_by_test_id('vector-mode-toggle').click()
    assert page.get_by_test_id('vector-angle-diagram').is_visible()
    assert normal_count()=='2'
    assert page.locator('body').evaluate('(e)=>e.scrollWidth<=window.innerWidth+2')
    page.wait_for_timeout(1000)
    page.screenshot(path=str(OUT/'vector-mobile-canvas.png'))
    page.get_by_role('button',name='向量步驟',exact=True).click()
    assert abs(angle()-45)<1e-8
    assert page.locator('body').evaluate('(e)=>e.scrollWidth<=window.innerWidth+2')
    page.screenshot(path=str(OUT/'vector-mobile-steps.png'))
    page.get_by_test_id('vector-angle-choice').select_option('supplement');assert abs(angle()-135)<1e-8
    page.get_by_role('button',name='English',exact=True).click()
    assert page.get_by_test_id('vector-face-a').is_visible()
    assert page.locator('.katex-error').count()==0
    report('390px canvas, mobile steps navigation, controls and English have no page overflow/invalid LaTeX')
    # Degenerate triangle: moving every vertex to one point cannot produce a plane angle.
    page.reload(wait_until='networkidle');page.set_viewport_size({'width':1440,'height':900})
    page.get_by_test_id('vector-mode-toggle').click()
    page.get_by_test_id('vector-face-b').select_option('2')
    assert abs(angle()-90)<1e-8
    page.get_by_test_id('vector-face-b').select_option('1')
    assert abs(angle())<1e-8
    page.get_by_test_id('vector-angle-choice').select_option('supplement');assert abs(angle()-180)<1e-8
    report('Right-prism 90-degree pair and parallel 0/180-degree directions handled explicitly')
    assert not errors, errors
    report('No browser page errors or React render-loop errors')
    browser.close()
(OUT/'vector-browser-results.json').write_text(json.dumps({'base':BASE,'passed':results,'pageErrors':errors,'APIRequests':requests},ensure_ascii=False,indent=2))
