from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image
import shutil

OUT = Path(__file__).resolve().parent/'fixtures'/'vision'
OUT.mkdir(parents=True, exist_ok=True)
style = '<style>body{margin:0;background:#fff;color:#111;font:19px Arial,sans-serif}main{width:650px;padding:26px;box-sizing:border-box}h1{font-size:24px}p{line-height:1.6}svg{width:100%;height:auto}text{font:22px Arial;fill:#111}.edge{fill:none;stroke:#111;stroke-width:3}.hidden{stroke-dasharray:8 6}</style>'
fixtures = {
 'triangle': '<h1>Triangle ABC</h1><p>AB = 3 cm, AC = 4 cm.<br>The right-angle marker is at A. Find BC and the area.</p><svg viewBox="0 0 600 420"><path class="edge" d="M120 340 L530 340 L120 70 Z"/><path class="edge" d="M120 316 L144 316 L144 340"/><text x="95" y="365">A</text><text x="540" y="365">B</text><text x="97" y="57">C</text><text x="285" y="374">3 cm</text><text x="35" y="205">4 cm</text><text x="200" y="408">Diagram NOT drawn to scale</text></svg>',
 'pyramid': '<h1>Rectangular-based pyramid PABCD</h1><p>ABCD is a rectangle. AB = 6 cm and BC = 4 cm.<br>PA = 5 cm and PA is perpendicular to plane ABCD.<br>P is directly above A. Find the volume.</p><svg viewBox="0 0 600 420"><path class="edge" d="M110 330 L410 330 L525 235 L110 55 L110 330 M110 55 L410 330 M525 235 L230 235"/><path class="edge hidden" d="M110 330 L230 235 L110 55"/><path class="edge" d="M110 310 L130 310 L130 330"/><text x="85" y="358">A</text><text x="414" y="356">B</text><text x="535" y="245">C</text><text x="215" y="262">D</text><text x="87" y="44">P</text><text x="242" y="360">6 cm</text><text x="480" y="310">4 cm</text><text x="38" y="197">5 cm</text></svg>',
 'missing-height': '<h1>Right rectangular prism ABCDEFGH</h1><p>ABCD is a rectangle with AB = 6 cm, BC = 4 cm.<br>AE, BF, CG and DH are perpendicular to base ABCD.<br>No lateral edge length or height is given.</p><svg viewBox="0 0 600 400"><path class="edge" d="M90 320 L350 320 L480 250 L480 70 L350 140 L90 140 Z M90 140 L220 70 L480 70 M350 140 L350 320"/><path class="edge hidden" d="M90 320 L220 250 L480 250 M220 250 L220 70"/><text x="65" y="345">A</text><text x="350" y="345">B</text><text x="490" y="260">C</text><text x="205" y="275">D</text><text x="65" y="130">E</text><text x="350" y="130">F</text><text x="490" y="66">G</text><text x="205" y="60">H</text><text x="220" y="355">6 cm</text><text x="435" y="310">4 cm</text></svg>'
}
for name, content in fixtures.items():
 (OUT/f'{name}.html').write_text('<!doctype html><meta charset="utf-8">'+style+'<main>'+content+'</main>\n')
# cuboid.html is a source-controlled synthetic fixture in this directory.
with sync_playwright() as p:
 browser = p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
 page = browser.new_page(viewport={'width':700, 'height':900}, device_scale_factor=1)
 for name in [*fixtures, 'cuboid']:
  page.goto((OUT/f'{name}.html').as_uri())
  page.locator('main').screenshot(path=str(OUT/f'{name}.png'))
 browser.close()
# Deterministic rotation/contrast/compression variation is a synthetic photo-like
# robustness sample, never described as a real phone photograph.
im = Image.open(OUT/'triangle.png').convert('RGB').rotate(7, resample=Image.Resampling.BICUBIC, expand=True, fillcolor=(239,235,224))
im.save(OUT/'triangle-rotated.jpg', quality=82)
print('Created 4 exact-information fixtures and one rotated/compressed synthetic variation:', OUT)
