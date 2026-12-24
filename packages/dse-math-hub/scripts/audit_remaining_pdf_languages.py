#!/usr/bin/env python3
"""Content-only audit of remaining shared PDFs and nonempty-SHA zh/en conflicts.

Read-only toward the manifest, inventories, and original PDF bytes. The only
persistent writes are source/remaining-language-audit.json and this audit's new
source/remaining-language-evidence directory. Uses four workers, no network.
"""
import argparse
import collections
import concurrent.futures as cf
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import unicodedata

from pypdf import PdfReader

WORK = Path('/home/ubuntu/dse-past-papers')
MANIFEST = WORK / 'library-manifest.json'
OUTPUT = WORK / 'source/remaining-language-audit.json'
EVIDENCE = WORK / 'source/remaining-language-evidence'
# Populated only after native rendered-page inspection; full SHA keys required.
MANUAL_VERIFICATIONS = {
    '53ce7edcca9628705af30af9a7a0560574ef1fd9d98d9d19ded946186bb57c0e': {
        'language': 'en', 'visualPages': [3],
        'evidence': 'Native page 3: English solution prose, including “let V cm³ be the initial volume”, “therefore, I don’t agree”, and English triangle-proof reasons. Chinese text is publisher branding/watermark, not question or solution language.'},
    '6f09b48038d474144d1afe74816eeeda557c44c058bcf6da5a964c214cbf1801': {
        'language': 'en', 'visualPages': [3],
        'evidence': 'Native page 3 has English explanatory solution text: “Let $x be the marked price of the vase” and “Thus, the marked price of the vase is $520”. Sparse OCR/math artifacts are not substantive Chinese.'},
    '7cd19182c7cb512691842d1c6b3b2e2170c3ac7a76bb5d4738744a4dcac07ff1': {
        'language': 'en', 'visualPages': [2],
        'evidence': 'Native page 2 has readable handwritten English reasoning: “leading coefficient”, “open upward”, “Therefore the length in horizontal > that in vertical”. Chinese is the recurring education-centre stamp, not solution prose.'},
    '95f5872e2a3109fa36fbf926b899017fa019061ff5a731d02d3364b805275664': {
        'language': 'en', 'visualPages': [2],
        'evidence': 'Native page 2 has substantive English M2 solution reasoning (“By letting”, “With the help of”, “the required solution of the equation”) and English marking remarks; OCR misreads mathematical strokes as Han characters.'},
    'b7e7cd16ec684ab1ebdafc516b95db4f2d74a61c8e1a51f6fff9af7ef364dc91': {
        'language': 'en', 'visualPages': [1],
        'evidence': 'Native page 1 has substantive English binomial-solution reasoning (“Also note that”, “Therefore, we have”, “Simplifying”) and English marking remarks, not an answer-only grid.'},
    'dd8df9910f501df07af8d456fc202a3bccac0cc995478fc6371b058e57bbdb6f': {
        'language': 'en', 'visualPages': [1],
        'evidence': 'Native page 1 has English solution prose about concessionary tickets and total admissions; Chinese characters are publisher branding/watermark only. Pages 2–3 continue English solution explanations.'},
    'd7835e2661f458af895ade677bcf01602b840ef96708cf006c95db051950d3e3': {
        'language': 'zh', 'visualPages': [3],
        'evidence': 'Native page 3 is Chinese examination-format prose: “考試時間：2小時30分鐘”, “全卷分為兩部，全部題目均須作答”, and required curriculum knowledge. Not merely a bilingual institution logo; normalized cover says 數學／延伸部分單元二／代數與微積分.'},
    'e4b5718114adfb0befd24109d543dde11a76556234029ab8675b14d869e344af': {
        'language': 'zh', 'visualPages': [3],
        'evidence': 'Native page 3 is Chinese exam-format prose: “題目類型：多項選擇題”, “本卷分為兩部，全部題目均須作答”, “甲部佔本卷分數的2/3”. Cover and contents are also Chinese after NFKC; English is institution branding only.'},
    'f48a7275a1999fc5396f28659af8c9b5570e81234c3ba57f5b6fe525d919c78c': {
        'language': 'zh', 'visualPages': [3],
        'evidence': 'Native page 3 has Chinese examination-format and curriculum paragraphs, including “甲部題目範圍為必修部分之基礎課題及初中課程基礎部分”. Cover and contents are Chinese after NFKC; English is institution branding only.'},
    '10e2097f3f334fd015ab183d2fa76aabb449dcb9c1afb77ecf07239af1cccd3e': {
        'language': 'shared', 'visualPages': [3], 'category': 'bilingual_marking',
        'evidence': 'Native page 3 contains English proof reasons alongside substantive Chinese translations 已知／公共角／三角形內角和／等角. Verified bilingual marking content; retain shared, not exclusive en or zh.'},
    '249b0f7b4ac3b653cfeec9ff1ef0d12addc96e6426104d91cd99ac074d4056c9': {
        'language': 'shared', 'visualPages': [3], 'category': 'bilingual_marking',
        'evidence': 'Native page 3 has English triangle-proof reasons with Chinese translations (內)錯角 and 已知 in Remarks. Verified bilingual marking content; retain shared.'},
    '6293e453a13ff6d844843c96fbbb198e452918ae77d202ae1f3b0abfa955ea99': {
        'language': 'shared', 'visualPages': [3], 'category': 'bilingual_marking',
        'evidence': 'Native page 3 has English triangle-proof reasons with substantive Chinese translations (內)錯角 and 已知. Verified bilingual marking content; retain shared.'},
    'a0522d714104d469115d1e5969055a0b6c89d00c0ba11bdc55a1a0dd00435d3f': {
        'language': 'shared', 'visualPages': [3], 'category': 'bilingual_marking',
        'evidence': 'Native page 3 has English proof reasons alongside Chinese 已知／公共角／三角形內角和／等角. These are genuine bilingual marking remarks, not OCR artifacts; retain shared.'},
    'c063db5105f02f988d01a141f5b5d5ffa26fabbe850c1667304e2064eb8175b1': {
        'language': 'shared', 'visualPages': [3], 'category': 'mixed_language_examples',
        'evidence': 'Pages 1–2 contain English questions; native page 3 contains a real Chinese question “已知對任何實數 x … 求 k 的值” and “不用計算機”. Mixed Chinese/English performance examples; retain shared.'},
    '23968b73ffe46f583708a39c11c32786fd2897e2ff9ef611e22db5fb65e34da2': {
        'language': 'shared', 'visualPages': [1], 'category': 'answer_grid',
        'evidence': 'Complete one-page P2 answer/correct-rate grid; only Question No./Key/Note headers and choices/percentages, with no human-readable question text. English headings do not justify en; retain shared.'},
    'dae468e227a7d7de342b7e10c57ecb501aa94520d7dc2bcb55d24520e721fe87': {
        'language': 'shared', 'visualPages': [1], 'category': 'answer_grid',
        'evidence': 'Complete one-page P2 answer/correct-rate grid with Chinese 試卷二／題號 headers, choices and percentages only. No actual question prose; retain shared rather than claim zh.'},
    '1884d4de98dd6a4f85bf5bc3b4aa424e1dbddf2301c03cb5d524da8b7a7778c2': {
        'language': 'shared', 'confidence': 'unresolved', 'visualPages': [1, 2],
        'evidence': 'Native pages 1–2 show severely degraded/skewed scan marks; first three pages yield essentially no readable text. No content-based language determination; retain unresolved shared without filename/folder inference.'},
    '98b142eab71f8c0982dd5d0e1f0b9c851aa33b4c9df4f56a87d707673d6cc7bc': {
        'language': 'shared', 'confidence': 'unresolved', 'visualPages': [3],
        'evidence': 'First three pages contain mostly handwritten formulae and author watermark; native page 3 does not supply sufficient readable question/solution prose to verify exclusive language. Retain unresolved shared.'},
    'e520e12e0d2319d3620a7e9109cc8cc68a626bf5f1c4324a04127d19a171cbb2': {
        'language': 'en', 'visualPages': [15], 'additionalPages': [5, 6, 15, 31],
        'evidence': 'First three pages are M1 ending/blank answer space and a distribution table; bounded additional pages 5, 6, 15 show actual English M2 questions. Native page 15 asks about asymptotes and points of inflexion; page 31 is END OF PAPER. Language verified en only; this does not validate the bundle as M2-only.'},
}


def normalise(text):
    return unicodedata.normalize('NFKC', text)


def metrics(text):
    text = normalise(text)
    return {'hanCharacters': len(re.findall(r'[\u4e00-\u9fff]', text)),
            'englishWords3Plus': len(re.findall(r'\b[a-zA-Z]{3,}\b', text))}


def language_signals(text):
    text = normalise(text)
    compact = re.sub(r'\s+', '', text).lower()
    m = metrics(text)
    en = re.search(r'thispapermustbeansweredinenglish|englishversion|answered?inenglish', compact)
    zh = re.search(r'本試卷.*?(?:用中文|以中文|中文作答)|中文版|中國語文', compact)
    return {'explicitEnglish': en.group(0) if en else None,
            'explicitChinese': zh.group(0)[:160] if zh else None, **m}


def conservative_decision(pages):
    text = '\n'.join(pages)
    signals = language_signals(text)
    han = signals['hanCharacters']
    words = signals['englishWords3Plus']
    # Neither source labels nor document paths/names enter this decision.
    # Table-only English headers must not satisfy the prose threshold.
    words_without_tables = len(re.findall(r'\b[a-zA-Z]{3,}\b', re.sub(
        r'(?im)^.*(?:question\s*(?:no|number)|correct\s*(?:answer|rate)|percentage|答案|答對率|題號).*$','',text)))
    if signals['explicitEnglish'] and not signals['explicitChinese'] and han < 40:
        return 'en', 'verified', 'Explicit English answer-language/version instruction in PDF content.', signals
    if signals['explicitChinese'] and not signals['explicitEnglish'] and (han > 120 or words < 80):
        return 'zh', 'verified', 'Explicit Chinese answer-language/version instruction after Unicode NFKC normalization.', signals
    if han > 120 and han > words * 2:
        return 'zh', 'verified', 'Substantive Chinese prose exceeds the existing audit threshold (Han >120 and >2x English words).', signals
    if words > 120 and han < 20 and words_without_tables > 100:
        return 'en', 'verified', 'Substantive English prose exceeds the existing audit threshold (>120 words, <20 Han characters).', signals
    return 'shared', 'unresolved', 'First-three-page content does not establish an exclusive language; requires visual review for tables/bilingual/scanned content.', signals


def sha256_file(path):
    h = hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b''):
            h.update(chunk)
    return h.hexdigest()


def extract_pages(path):
    reader = PdfReader(path)
    pages = []
    errors = []
    for index, page in enumerate(reader.pages[:3], 1):
        try:
            pages.append(page.extract_text() or '')
        except Exception as exc:
            pages.append('')
            errors.append(f'PDF text extraction page {index}: {type(exc).__name__}')
    return len(reader.pages), pages, errors


def ocr_page(path, page, directory):
    prefix = directory / f'page-{page}'
    image = prefix.with_suffix('.png')
    text_file = prefix.with_suffix('.ocr.txt')
    if not image.exists():
        subprocess.run(['pdftoppm', '-f', str(page), '-singlefile', '-scale-to', '2200',
                        '-png', str(path), str(prefix)], capture_output=True, check=True, timeout=90)
    if not text_file.exists():
        result = subprocess.run(['tesseract', str(image), 'stdout', '-l', 'eng+chi_tra', '--psm', '3'],
                                capture_output=True, text=True, check=True, timeout=120,
                                env={**os.environ, 'OMP_THREAD_LIMIT': '1'})
        text_file.write_text(result.stdout, encoding='utf-8')
    return text_file.read_text(encoding='utf-8'), str(image), str(text_file)


def record_details(row):
    keys = ('id', 'status', 'sourceName', 'sourceLanguage', 'language', 'sourceClaimedLanguage',
            'languageVerified', 'subject', 'year', 'kind', 'path', 'localSaved', 'resourceId')
    return {k: row[k] for k in keys if k in row}


def audit_group(item):
    sha, rows, reasons = item
    result = {'sha256': sha, 'suggestedLanguage': 'shared', 'confidence': 'unresolved',
              'auditReasons': reasons, 'currentRecordIds': sorted(str(r.get('id')) for r in rows),
              'currentRecords': [record_details(r) for r in sorted(rows, key=lambda x: str(x.get('id')))],
              'hadZhEnConflict': {'zh', 'en'} <= {r.get('sourceLanguage') for r in rows}}
    paths = sorted({str(r['path']) for r in rows if r.get('path') and Path(r['path']).is_file()})
    if not paths:
        result.update(evidence='No local PDF exists; no content-based correction is permitted.', bytesUnchanged=None)
        return result
    directory = EVIDENCE / sha
    directory.mkdir(parents=True, exist_ok=True)
    try:
        checked = {p: sha256_file(Path(p)) for p in paths}
        result['checkedPaths'] = checked
        if any(actual != sha for actual in checked.values()):
            result.update(evidence='Manifest SHA does not match at least one local file; no automatic correction.', bytesUnchanged=None)
            return result
        path = Path(paths[0])
        result['auditedPath'] = str(path)
        count, raw_pages, errors = extract_pages(path)
        result.update(pageCount=count, inspectedPages=list(range(1, len(raw_pages) + 1)))
        extracted_file = directory / 'first-three-pages.extracted.json'
        extracted_file.write_text(json.dumps(raw_pages, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        result['extractedTextPath'] = str(extracted_file)
        selected_pages = []
        page_evidence = []
        # Sparse text often consists only of a watermark. OCR every sparse page
        # among first three, even if another page already supplied a signal.
        for index, text in enumerate(raw_pages, 1):
            m = metrics(text)
            entry = {'page': index, 'extractedMetrics': m, 'method': 'pypdf'}
            selected = text
            if m['hanCharacters'] < 80 and m['englishWords3Plus'] < 90:
                try:
                    scanned, image, ocr_file = ocr_page(path, index, directory)
                    entry.update(method='rendered OCR eng+chi_tra', imagePath=image, ocrTextPath=ocr_file,
                                 ocrMetrics=metrics(scanned))
                    if metrics(scanned)['hanCharacters'] + metrics(scanned)['englishWords3Plus'] > m['hanCharacters'] + m['englishWords3Plus']:
                        selected = scanned
                except Exception as exc:
                    errors.append(f'OCR page {index}: {type(exc).__name__}')
            entry['selectedContentExcerpt'] = normalise(selected).strip()[:1600]
            selected_pages.append(normalise(selected))
            page_evidence.append(entry)
        manual = MANUAL_VERIFICATIONS.get(sha)
        for page in (manual or {}).get('additionalPages', []):
            if page <= count:
                scanned, image, ocr_file = ocr_page(path, page, directory)
                selected_pages.append(normalise(scanned))
                page_evidence.append({'page': page, 'method': 'bounded additional rendered OCR eng+chi_tra',
                                      'imagePath': image, 'ocrTextPath': ocr_file,
                                      'ocrMetrics': metrics(scanned),
                                      'selectedContentExcerpt': normalise(scanned).strip()[:1600]})
        result['inspectedPages'] = [p['page'] for p in page_evidence]
        selected_file = directory / 'first-three-pages.normalised.txt'
        if (manual or {}).get('additionalPages'):
            selected_file = directory / 'inspected-pages.normalised.txt'
        selected_file.write_text('\n\n'.join(f'--- PDF page {p["page"]} ---\n{text}' for p, text in zip(page_evidence, selected_pages)) + '\n', encoding='utf-8')
        actual, confidence, evidence, signals = conservative_decision(selected_pages)
        result.update(suggestedLanguage=actual, confidence=confidence, evidence=evidence,
                      signals=signals, pageEvidence=page_evidence, contentEvidencePath=str(selected_file))
        if sha in MANUAL_VERIFICATIONS:
            manual = MANUAL_VERIFICATIONS[sha]
            visual = {**manual, 'imagePaths': [str(directory / f'page-{page}.png') for page in manual['visualPages']]}
            result.update(suggestedLanguage=manual['language'], confidence=manual.get('confidence', 'verified'),
                          evidence=manual['evidence'], manualVisualVerification=visual)
        if errors:
            result['inspectionWarnings'] = errors
        after = {p: sha256_file(Path(p)) for p in paths}
        result['bytesUnchanged'] = checked == after
        if not result['bytesUnchanged']:
            result.update(suggestedLanguage='shared', confidence='unresolved', evidence='Local file bytes changed during inspection; no correction permitted.')
        result['recommendation'] = ('Apply this verified language to ALL byte-identical records with this SHA, preserving original bytes and existing source status.'
                                    if result['confidence'] == 'verified' else
                                    'Retain shared/unresolved; do not propagate an unverified zh/en label.')
    except Exception as exc:
        result.update(evidence=f'Inspection failed ({type(exc).__name__}: {exc}); no correction permitted.', inspectionError=type(exc).__name__)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--manifest', type=Path, default=MANIFEST)
    args = parser.parse_args()
    manifest_bytes = args.manifest.read_bytes()
    data = json.loads(manifest_bytes)
    rows = data['documents'] if isinstance(data, dict) else data
    grouped = collections.defaultdict(list)
    for row in rows:
        if isinstance(row.get('sha256'), str) and row['sha256']:
            grouped[row['sha256']].append(row)
    targets = []
    for sha, members in sorted(grouped.items()):
        reasons = []
        if any(r.get('sourceLanguage') == 'shared' and r.get('status') == 'saved' for r in members):
            reasons.append('saved_shared')
        if {'zh', 'en'} <= {r.get('sourceLanguage') for r in members}:
            reasons.append('nonempty_sha_zh_en_conflict')
        if reasons:
            targets.append((sha, members, reasons))
    print(f'Content language audit: {len(targets)} unique SHA groups; fixed workers=4', flush=True)
    results = []
    with cf.ThreadPoolExecutor(max_workers=4) as pool:
        # map yields SHA-sorted order, making the report deterministic.
        for i, result in enumerate(pool.map(audit_group, targets), 1):
            results.append(result)
            print(f'{i}/{len(targets)} {result["sha256"][:16]} {result["suggestedLanguage"]} {result["confidence"]}', flush=True)
    summary = {'uniqueAudited': len(results),
               'savedSharedUniqueSha': sum('saved_shared' in r['auditReasons'] for r in results),
               'nonemptyShaZhEnConflicts': sum(r['hadZhEnConflict'] for r in results),
               'verifiedZh': sum(r['confidence'] == 'verified' and r['suggestedLanguage'] == 'zh' for r in results),
               'verifiedEn': sum(r['confidence'] == 'verified' and r['suggestedLanguage'] == 'en' for r in results),
               'verifiedShared': sum(r['confidence'] == 'verified' and r['suggestedLanguage'] == 'shared' for r in results),
               'unresolved': sum(r['confidence'] == 'unresolved' for r in results),
               'manifestUnchanged': manifest_bytes == args.manifest.read_bytes(),
               'allAuditedPdfBytesUnchanged': all(r.get('bytesUnchanged') is True for r in results),
               'workers': 4, 'networkAccess': False,
               'verifiedSharedCategories': dict(collections.Counter(r.get('manualVisualVerification', {}).get('category', 'other') for r in results if r['confidence'] == 'verified' and r['suggestedLanguage'] == 'shared')),
               'scope': 'status=saved shared PDFs plus all nonempty-SHA zh/en conflicts; grouped strictly by nonempty SHA',
               'decisionInputs': 'PDF content only, Unicode NFKC, first-three-page extraction or rendered OCR; native visual review for manual exceptions; one bundle additionally inspected on pages 5,6,15,31 because its first three pages have no substantive questions',
               'manifestPath': str(args.manifest),
               'manifestSnapshotSha256': hashlib.sha256(manifest_bytes).hexdigest()}
    OUTPUT.write_text(json.dumps({'records': results, 'summary': summary}, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps(summary, ensure_ascii=False, sort_keys=True), flush=True)
    print(f'Report: {OUTPUT}', flush=True)


if __name__ == '__main__':
    main()
