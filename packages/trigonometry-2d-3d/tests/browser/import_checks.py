import os, shutil
from playwright.sync_api import sync_playwright
from pathlib import Path
import json
OUT=Path(os.environ.get('TEST_ARTIFACTS_DIR', str(Path(__file__).resolve().parent / 'artifacts')))
OUT.mkdir(parents=True,exist_ok=True)
for fixture in ('question-test.pdf','scanned-test.pdf'): shutil.copyfile(Path(__file__).resolve().parent / 'fixtures' / fixture, OUT / fixture)
results=[]
with sync_playwright() as p:
    browser=p.chromium.launch(**({'executable_path':os.environ['CHROMIUM_PATH']} if 'CHROMIUM_PATH' in os.environ else {}),args=['--no-sandbox'])
    image=browser.new_page(viewport={'width':950,'height':245})
    image.set_content('<main style="font:30px Arial;color:black;background:white;padding:30px;line-height:1.6">Triangle ABC: AB=3, BC=4, CA=5.<br>Right prism, height=5.</main>')
    image.screenshot(path=str(OUT/'ocr-test.png'));image.close()
    page=browser.new_page(viewport={'width':1280,'height':900})
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(os.environ.get('TEST_BASE_URL', 'http://localhost:3100/'),wait_until='networkidle')
    def opened():page.get_by_role('button',name='導入題目',exact=True).click()
    def close():page.get_by_role('button',name='關閉',exact=True).click()
    def report(name):results.append(name);print('PASS:',name,flush=True)
    opened();page.locator('#qi-file').set_input_files(str(OUT/'question-test.pdf'))
    page.locator('#qi-page').wait_for(timeout=60000)
    assert page.locator('#qi-text').input_value()==''
    page.get_by_role('button',name='讀取所選頁',exact=True).click()
    page.wait_for_function("document.querySelector('#qi-text').value.includes('AB=3')",timeout=60000)
    assert page.get_by_role('button',name='確認並建立模型',exact=True).is_enabled()
    page.locator('#qi-page').fill('2');page.get_by_role('button',name='讀取所選頁',exact=True).click()
    page.wait_for_function("document.querySelector('#qi-text').value.includes('AB=6')",timeout=60000)
    assert 'AB=3' not in page.locator('#qi-text').input_value()
    close();report('PDF reads only selected page and validates text-layer question')
    opened();page.locator('#qi-file').set_input_files(str(OUT/'scanned-test.pdf'))
    page.locator('#qi-page').wait_for(timeout=60000)
    page.get_by_role('button',name='讀取所選頁',exact=True).click()
    page.get_by_role('alert').wait_for(timeout=60000)
    assert '沒有文字層' in page.get_by_role('alert').inner_text()
    close();report('Scanned/empty PDF asks for a screenshot, no guessed conditions')
    (OUT/'question-test.txt').write_text('Triangle ABC: AB=3, BC=4, CA=5. Right prism, height=5.')
    opened();page.locator('#qi-file').set_input_files(str(OUT/'question-test.txt'))
    page.get_by_role('button',name='確認並建立模型',exact=True).wait_for()
    assert page.get_by_role('button',name='確認並建立模型',exact=True).is_enabled()
    close();report('UTF-8 text file automatically parses and previews')
    opened();page.locator('#qi-file').set_input_files(str(OUT/'ocr-test.png'))
    print('INFO: first OCR downloads worker/core/language data',flush=True)
    page.wait_for_function("document.querySelector('#qi-text').value.length>0 || !!document.querySelector('[role=alert]')",timeout=150000)
    alert=page.get_by_role('alert')
    assert alert.count()==0,alert.inner_text() if alert.count() else ''
    text=page.locator('#qi-text').input_value()
    print('OCR text:',text,flush=True)
    assert 'AB=3' in text.replace(' ','') and 'BC=4' in text.replace(' ','') and 'CA=5' in text.replace(' ',''),text
    assert page.get_by_role('button',name='確認並建立模型',exact=True).is_enabled()
    page.locator('.question-import-dialog').screenshot(path=str(OUT/'ocr-preview.png'))
    close();report('Browser-local image OCR downloads pinned engine and builds valid preview')
    assert not errors,errors
    browser.close()
(OUT/'file-results.json').write_text(json.dumps({'passed':results,'pageErrors':errors},ensure_ascii=False,indent=2))
