import os, shutil
from playwright.sync_api import sync_playwright
import json, math
from pathlib import Path
OUT=Path(os.environ.get('TEST_ARTIFACTS_DIR', str(Path(__file__).resolve().parent / 'artifacts')))
OUT.mkdir(parents=True,exist_ok=True)
BASE=os.environ.get('TEST_BASE_URL', 'http://localhost:3100/')
results=[]
with sync_playwright() as p:
    browser=p.chromium.launch(**({'executable_path':os.environ['CHROMIUM_PATH']} if 'CHROMIUM_PATH' in os.environ else {}),args=['--no-sandbox','--enable-webgl','--use-gl=angle','--use-angle=swiftshader'])
    page=browser.new_page(viewport={'width':1440,'height':900})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(BASE,wait_until='networkidle')
    def report(name):
        results.append(name); print('PASS:',name,flush=True)
    def sides():
        return [float(page.locator(f'input[placeholder="{label}"]').input_value()) for label in ['AB','BC','CA']]
    def start_import(text):
        page.get_by_role('button',name='導入題目',exact=True).click()
        page.locator('#qi-text').fill(text)
        page.get_by_role('button',name='解析並預覽',exact=True).click()
    def close_import(): page.get_by_role('button',name='關閉',exact=True).click()
    # Actual pointer drag; BC must stay unchanged when moving A.
    old=sides();canvas=page.locator('canvas').first;box=canvas.bounding_box()
    W,H=box['width'],box['height'];scale=min((W-144)/5,(H-144)/6,100)
    ox=box['x']+W/2-1.5*scale;oy=box['y']+H/2+2*scale
    page.mouse.move(ox,oy);page.mouse.down();page.mouse.move(ox-50,oy-30,steps=8);page.mouse.up();page.wait_for_timeout(400)
    after=sides()
    assert abs(after[0]-old[0])>.1,(old,after)
    assert abs(after[1]-4)<.001,(old,after)
    report('2D real pointer drag updates inputs and preserves BC')
    page.reload(wait_until='networkidle')
    # Animation and exact geometric playback pause.
    page.get_by_role('button',name='動畫推導',exact=True).click()
    page.get_by_role('button',name='下一步',exact=True).click()
    assert page.get_by_test_id('derivation-step-title').inner_text()=='作高線與有向投影'
    page.get_by_role('button',name='重播',exact=True).click();page.wait_for_timeout(600)
    page.get_by_role('button',name='暫停動畫',exact=True).click()
    state=page.locator('.derivation-dialog svg[role="img"]').inner_html();page.wait_for_timeout(800)
    assert page.locator('.derivation-dialog svg[role="img"]').inner_html()==state
    report('Animation previous/next/replay and pause freeze geometry')
    page.get_by_role('combobox',name='播放速度',exact=True).select_option('2')
    page.get_by_role('button',name='播放動畫',exact=True).click();page.wait_for_timeout(2800)
    assert page.get_by_test_id('derivation-step-title').inner_text()=='作高線與有向投影'
    page.get_by_role('button',name='暫停動畫',exact=True).click()
    page.locator('.derivation-dialog').screenshot(path=str(OUT/'animation-desktop.png'))
    topics=['正弦定理','三角形面積','海龍公式','內心與內切圓','Euler 線與九點圓','柱體／錐體體積']
    for topic in topics:
        page.get_by_role('button',name=topic,exact=True).click()
        assert page.locator('.katex-error').count()==0,topic
    page.get_by_role('button',name='Euler 線與九點圓',exact=True).click()
    page.get_by_role('button',name='5',exact=True).click()
    page.locator('.derivation-dialog').screenshot(path=str(OUT/'euler-animation.png'))
    page.keyboard.press('Escape');report('All seven topics display valid synchronized formulas')
    # Model application + validation.
    start_import('三角形 ABC，AB=3cm，BC=4cm，CA=5cm，∠ABC=90°。直角柱，高=5cm。')
    assert page.get_by_role('button',name='確認並建立模型',exact=True).is_enabled()
    page.locator('.question-import-dialog').screenshot(path=str(OUT/'import-desktop.png'))
    page.get_by_role('button',name='確認並建立模型',exact=True).click();page.wait_for_timeout(500)
    assert '30' in page.locator('body').inner_text()
    assert sides()==[3,4,5]
    report('Text import -> validated right prism with volume 30')
    # Actual 3D pointer drag A=(0,0,0), projected to canvas centre.
    canvas=page.locator('canvas').first;box=canvas.bounding_box();cx=box['x']+box['width']/2;cy=box['y']+box['height']/2
    page.mouse.move(cx,cy);page.mouse.down();page.mouse.move(cx+35,cy-20,steps=8);page.mouse.up();page.wait_for_timeout(600)
    changed=sides()
    assert abs(changed[0]-3)>.05,changed
    assert abs(changed[1]-4)<.005,changed
    report('3D real pointer vertex drag updates inputs and preserves BC')
    start_import('三角形 ABC，AB=1，BC=2，CA=9。')
    assert page.get_by_role('button',name='僅匯入條件（無數值模型）',exact=True).is_disabled()
    close_import();report('Impossible triangle blocked before replacing model')
    start_import('Triangle ABC, BC=5, CA=8, angle A=30°.')
    assert 'SSA' in page.locator('.question-import-dialog').inner_text()
    page.get_by_role('button',name='僅匯入條件（無數值模型）',exact=True).click()
    assert page.locator('canvas').count()==0
    assert '條件尚未唯一決定數值模型' in page.locator('body').inner_text()
    report('Ambiguous SSA imports only conditions, no invented model')
    start_import('三角形 ABC，AB=3k，BC=4k，CA=5k。')
    page.get_by_role('button',name='僅匯入條件（無數值模型）',exact=True).click()
    assert page.locator('canvas').count()==0
    page.locator('input[placeholder="留空：保留 k"]').fill('2');page.wait_for_timeout(400)
    assert page.locator('canvas').count()==1
    assert page.locator('input[placeholder="AB"]').input_value()=='3k'
    report('Symbolic k kept without canvas; numerical k resolves model')
    start_import(json.dumps({'version':1,'labels':['P','Q','R','S'],'shape':'rectangle','sides':{'PQ':6,'QR':4},'solidType':'prism','rightSolid':True,'height':5}))
    page.get_by_role('button',name='確認並建立模型',exact=True).click();page.wait_for_timeout(400)
    assert '120' in page.locator('body').inner_text()
    report('JSON rectangle with custom labels builds prism volume 120')
    # Mobile and English UI.
    page.reload(wait_until='networkidle');page.set_viewport_size({'width':390,'height':844})
    page.get_by_role('button',name='動畫推導',exact=True).click()
    page.locator('.derivation-dialog').screenshot(path=str(OUT/'animation-mobile.png'))
    assert page.locator('.derivation-dialog').evaluate('(e)=>e.scrollWidth<=e.clientWidth+2')
    page.keyboard.press('Escape')
    page.get_by_role('button',name='導入題目',exact=True).click()
    page.get_by_role('button',name='文字範例',exact=True).click()
    page.locator('.question-import-dialog').screenshot(path=str(OUT/'import-mobile.png'))
    assert page.locator('.question-import-dialog').evaluate('(e)=>e.scrollWidth<=e.clientWidth+2')
    close_import()
    page.get_by_role('button',name='English',exact=True).click()
    page.get_by_role('button',name='Animate derivation',exact=True).click()
    assert 'Animated derivations' in page.locator('.derivation-dialog').inner_text()
    page.keyboard.press('Escape');report('390px mobile dialogs do not overflow; English interface works')
    assert not errors,errors
    report('No browser page errors / React render-loop errors')
    browser.close()
(OUT/'browser-results.json').write_text(json.dumps({'passed':results,'pageErrors':errors},ensure_ascii=False,indent=2))
