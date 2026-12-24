#!/usr/bin/env python3
"""One targeted offline pass for actual restrictions, language and known partial scan."""
import argparse,concurrent.futures as cf,hashlib,json,re,shutil
from pathlib import Path
from collect_dsepaper import language
from audit_dsepaper import RESTRICT,ocr_page
from recover_source_pdfs import WORK
# Verified through native PDF page inspection, not source folder inference.
MANUAL_LANG={'8993802727b252da':'en','4863939f56b41f6e':'en','730a1af18e34a29f':'zh','c9c04408d21dc076':'en','ee4fb827f3627b18':'zh'}

def audit(r):
    r=dict(r)
    if not r.get('localSaved') or not r.get('path'):return r
    p=Path(r['path']);evidence=Path(r['evidencePath'])
    texts=json.loads(evidence.read_text());body='\n'.join(texts)
    text=body
    if r['kind']=='marking' and len(''.join(texts[:2]).strip())<600:
        text+='\n'+ocr_page(p,1)
        if len(texts)>1:text+='\n'+ocr_page(p,2)
    if r['kind']=='marking' and (RESTRICT.search(text) or re.search(r'只限?(?:教師|閱卷員)參閱|只供(?:教師|閱卷員)|不得.{0,40}(?:學生|複製)|forteachers[’\']?useonly',re.sub(r'\s+','',text),re.I)):
        r.update(status='restricted',localSaved=True,privateCopyPath=str(p),retentionNotice='原檔已保存為教師／閱卷員私人參考；不設學生下載。',recoveryResult='原檔已保存；教師／閱卷員限定')
    actual=MANUAL_LANG.get(r['id']) or (language(body) if r.get('sourceLanguage')=='shared' else None)
    if not actual and r.get('sourceLanguage')=='shared':
        source_pdf=evidence.with_name(evidence.name.replace('.pages.json','.pdf'))
        if not source_pdf.exists():source_pdf=p
        for page in range(1,min(3,len(texts))+1):
            scanned=ocr_page(source_pdf,page)
            actual=language(scanned)
            if actual:break
    if actual and actual!=r.get('sourceLanguage'):
        r['sourceLanguage']=actual;r['language']=actual;r['languageVerified']=True
        r['note']=re.sub(r'文件語言(?:尚未確定，另放語言未核實分類。|未能確定，另放共用／未核實分類，不混入中文或英文下載包。)','',r.get('note','')).strip()
        r['note']+=' 文件正文／頁面已核實實際語言。'
        if r['status']=='saved':
            name=p.name.replace('SHARED',actual.upper())
            target=WORK/'files'/'recovered'/r['subject']/actual/r['year']/name;target.parent.mkdir(parents=True,exist_ok=True)
            if p!=target:shutil.copy2(p,target)
            r['path']=str(target);r['metadata']['name']=name
    if r['id']=='730a1af18e34a29f':
        r['documentVariant']='questionPaperPartial';r['edition']='缺封面・原卷第 2–15 頁';r['partialDocument']=True
        r['provenance']='2026 中文卷二原卷掃描（14 頁，原頁碼 2–15；有題 1–45，缺封面）'
        r['provenanceEn']='2026 Chinese P2 scan: original pages 2–15, questions 1–45; cover page missing.'
        r['note']='已目視核對中文、頁眉年份與試卷完結；保留原始掃描，不補造封面。'
        name=Path(r['path']).name.replace('-paper2-','-paper2-MISSING-COVER-')
        target=Path(r['path']).with_name(name)
        if target!=Path(r['path']):shutil.copy2(r['path'],target)
        r['path']=str(target);r['metadata']['name']=name
    if r.get('sourceName')=='HKEAA' and r['kind']=='exemplar':
        r['edition']=('Introduction' if r['sourceLanguage']=='en' else '前言') if '-Intro-' in r['url'] else r.get('edition','')
    if r['id']=='156d571f0770492b':
        r['kind']='paper';r['edition']='P1 / P2 合併練習卷'
        r['provenance']='中文 P1/P2 合併練習卷（39 頁），不是獨立卷二'
        r['provenanceEn']='Chinese combined P1/P2 practice paper (39 pages), not standalone P2.'
    if r['id']=='bf5ac4ce6601ade6':
        r['edition']='練習卷綜合簡介'
        r['provenance']='考評局練習卷考生表現綜合簡介（1 頁，含必修及延伸部分概覽）'
        r['provenanceEn']='One-page HKEAA practice-paper performance overview across compulsory and extended parts.'
    if r.get('sourceName')=='DSE247' and r['kind']=='marking' and r['year']=='2018' and len(texts)==1:
        r['edition']='卷二答案表（1 頁）'
        r['provenance']='原站卷二答案／答對率表（不是完整卷一／卷二評卷參考）'
        r['provenanceEn']='One-page Paper 2 answer/correct-rate table; not full P1/P2 marking.'
    if r['kind']=='marking' and re.search(r'CTL\s*\(|written by|dsetreasure',text,re.I):
        r['provenance']='原站第三方作者題解 PDF（不是已核實考評局官方評卷參考）'
        r['provenanceEn']='Third-party author-written solutions PDF, not verified official HKEAA marking.'
    return r

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--additions-only',action='store_true');args=parser.parse_args()
    filenames=['recovery-additions.json'] if args.additions_only else ['source-pdf-recovery-results.json','recovery-additions.json']
    for filename in filenames:
        path=WORK/'source'/filename;rows=json.loads(path.read_text());results=[]
        with cf.ThreadPoolExecutor(max_workers=4) as pool:
            for i,r in enumerate(pool.map(audit,rows),1):
                results.append(r)
                if i%30==0 or i==len(rows):print('Offline recovery audit',filename,i,'/',len(rows),flush=True)
        path.write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
    audit_log=[]
    for r in json.loads((WORK/'source/recovery-additions.json').read_text()):
        if r['id'] in MANUAL_LANG:audit_log.append(dict(id=r['id'],sha256=r['sha256'],actualLanguage=r['sourceLanguage'],documentVariant=r.get('documentVariant'),evidence='Native PDF visual inspection of first/body pages; 2026 Chinese P2 footer and last page inspected.'))
    (WORK/'source/recovery-manual-audit.json').write_text(json.dumps(audit_log,ensure_ascii=False,indent=2)+'\n')

if __name__=='__main__':main()
