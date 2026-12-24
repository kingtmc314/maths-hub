#!/usr/bin/env python3
"""Preserve the discovered mixed acquisition; publish only visually verified M2 pages."""
import hashlib
import json
from pathlib import Path
from pypdf import PdfReader, PdfWriter
from pypdf.constants import UserAccessPermissions

WORK = Path('/home/ubuntu/dse-past-papers')
SOURCE_SHA = 'e520e12e0d2319d3620a7e9109cc8cc68a626bf5f1c4324a04127d19a171cbb2'


def main():
    extra_path = WORK / 'supplemental-saved.json'
    records = json.loads(extra_path.read_text())
    source = next(r for r in records if r.get('sha256') == SOURCE_SHA)
    original_path = Path(source.get('path') or source['privateCopyPath'])
    assert hashlib.sha256(original_path.read_bytes()).hexdigest() == SOURCE_SHA
    reader = PdfReader(original_path)
    assert len(reader.pages) == 31
    if reader.is_encrypted:
        assert reader.user_access_permissions & UserAccessPermissions.ASSEMBLE_DOC, 'Source assembly permission unavailable'
    # Native visual check: source page 4 = English 2018 M2 cover / original M2 page 1;
    # source pages 30/31 = original M2 pages 27/28 and END OF PAPER. First 3 pages
    # are M1 tail / normal distribution table and are not part of M2.
    selected = list(range(4, 32))
    directory = WORK / 'files/dsepaper/m2/en/2018'
    directory.mkdir(parents=True, exist_ok=True)
    name = 'DSE-2018-M2-Paper-EN-M2-only-extracted-dsepaper-1519.pdf'
    target = directory / name
    writer = PdfWriter()
    for page in selected:
        writer.add_page(reader.pages[page - 1])
    writer.write(target)
    raw = target.read_bytes()
    derived = dict(source)
    derived.update(status='saved', path=str(target), bytes=len(raw), sha256=hashlib.sha256(raw).hexdigest(),
                   pages=28, sourceLanguage='en', language='en', languageVerified=True,
                   extractedM2=True, mixedM1M2=False, sourcePages=selected,
                   sourceOriginalSha256=SOURCE_SHA, documentVariant='m2OnlyQuestionPaperExcerpt',
                   edition='M2-only pages', metadata={'name': name}, filename=name,
                   url=source['source'] + '?section=M2&pages=4-31', sourceClaimedLanguage='en',
                   label='DSE 2018 M2 paper — verified M2-only source pages',
                   provenance='原站 M2 試卷頁面節錄：原 M2 第 1–28 頁；排除原取得檔前 3 頁的 M1 尾頁及常態分佈表，未重寫題目。',
                   provenanceEn='M2-only question paper pages 1–28, copied from acquired source pages 4–31; the M1 tail and normal distribution table are excluded. Questions are not rewritten.',
                   note='原取得檔含 M1 尾頁；已逐頁界定 M2 封面至 END OF PAPER（原取得檔第 4–31 頁）。只複製這 28 頁，原取得檔完整保留作證據。')
    for key in ('privateCopyPath', 'localSaved', 'originalDownload'):
        derived.pop(key, None)
    # Keep the original byte-identical evidence and the truthful source record,
    # but do not let a local evidence file become a student or teacher download.
    source.update(status='external', mixedM1M2=True, originalDownload=True,
                  privateCopyPath=str(original_path), sourceLanguage='en', language='en', languageVerified=True,
                  note='原取得 31 頁 PDF 前 3 頁含 M1 尾頁／常態分佈表；原檔只保留取得證據及原站入口，不收入學生或教師下載包。另存已核對的 M2 第 1–28 頁。',
                  provenance='原站混合取得檔（含 M1 尾頁與 M2），不可當作純 M2 試卷下載。',
                  provenanceEn='Mixed acquisition containing an M1 tail and M2; the unmodified original is not a pure M2 student download.')
    source.pop('path', None)
    source.pop('localSaved', None)
    records = [r for r in records if not (r.get('resourceId') == 1519 and r.get('documentVariant') == 'm2OnlyQuestionPaperExcerpt')]
    records.append(derived)
    extra_path.write_text(json.dumps(records, ensure_ascii=False, indent=2) + '\n')
    evidence = {'sourceSha256': SOURCE_SHA, 'sourcePages': selected, 'sourceM2PageNumbers': list(range(1, 29)),
                'excludedSourcePages': [1, 2, 3], 'targetSha256': derived['sha256'], 'targetPages': 28,
                'verification': 'Native visual source page 4 (2018 M2 English cover), 5 (M2 Q1), 30–31 (M2 original pages 27–28 and END OF PAPER). Original bytes preserved.'}
    (WORK / 'source/m2-1519-correction.json').write_text(json.dumps(evidence, ensure_ascii=False, indent=2) + '\n')
    print('Corrected mixed source; saved', len(selected), 'M2-only pages; original bytes preserved.', flush=True)


if __name__ == '__main__':
    main()
