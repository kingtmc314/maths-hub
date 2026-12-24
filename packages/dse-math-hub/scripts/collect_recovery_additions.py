#!/usr/bin/env python3
"""Acquire verified additional published URLs, preserving document type and scope."""
import concurrent.futures as cf,hashlib,json
from urllib.parse import urljoin
from pathlib import Path
import requests
from bs4 import BeautifulSoup
from recover_source_pdfs import collect,WORK

HKEAA='https://www.hkeaa.edu.hk'
CP_ZH=[
 '/DocLibrary/HKDSE/Subject_Information/math/2026-Sample-MATH-CP-Intro-C-28PS.pdf',
 '/DocLibrary/HKDSE/Subject_Information/math/2026-Sample-MATH-CP-Level5-C-28PS.pdf',
 '/DocLibrary/HKDSE/Subject_Information/math/2026-Sample-MATH-CP-Level4-C-28PS.pdf',
 '/DocLibrary/HKDSE/Subject_Information/math/2026-Sample-MATH-CP-Level3-C-28PS.pdf',
 '/DocLibrary/HKDSE/Subject_Information/math/2026-Sample-MATH-CP-Level2-C-28PS.pdf',
 '/DocLibrary/HKDSE/Subject_Information/math/2026-Sample-MATH-CP-Level1-C-28PS.pdf',
]
# All three literal links were returned by public GitHub PR / contents APIs, not guessed.
PR='https://github.com/Lucasyh/dse.life-mirror/pull/4'
GITHUB=[
 ('en','paper1','https://raw.githubusercontent.com/Lucasyh/dse.life-mirror/4ea75a28a2289660f150eec04481b8a422200d09/static/pp/m0/eng/dse/2026/2026-DSE-MATH-CP%201.pdf'),
 ('en','paper2','https://raw.githubusercontent.com/Lucasyh/dse.life-mirror/4ea75a28a2289660f150eec04481b8a422200d09/static/pp/m0/eng/dse/2026/2026-DSE-MATH-CP%202.pdf'),
 ('zh','paper2','https://raw.githubusercontent.com/Lucasyh/dse.life-mirror/4ea75a28a2289660f150eec04481b8a422200d09/static/pp/m0/chi/dse/2026/2026-DSE-MATH-CP%202.pdf'),
]
BRIEFINGS=[
 ('compulsory','zh','P1','https://www.hkeaa.edu.hk/DocLibrary/HKDSE/Subject_Information/math/PowerPoint-MATH-CP1-2026.pdf'),
 ('compulsory','zh','P2','https://www.hkeaa.edu.hk/DocLibrary/HKDSE/Subject_Information/math/PowerPoint-MATH-CP2-2026-rev.pdf'),
 ('m2','en','M2','https://www.hkeaa.edu.hk/DocLibrary/HKDSE/Subject_Information/math/PowerPoint-MATH-M2-2026-rev.pdf'),
]

def base(subject,lang,kind,url,source,source_name,label):
    return dict(id=hashlib.sha256((source_name+':'+url).encode()).hexdigest()[:16],subject=subject,year='2026',kind=kind,language=lang,sourceLanguage=lang,sourceClaimedLanguage=lang,status='external',originalDownload=True,url=url,source=source,sourceName=source_name,label=label)

def main():
    targets=[]
    for subject,module in [('compulsory','CP'),('m2','M2')]:
        for lang,prefix in [('zh','tc'),('en','en')]:
            source=f'{HKEAA}/{prefix}/HKDSE/assessment/subject_information/category_a_subjects/math/sp/2026_Sample_{module}.html'
            response=requests.get(source,timeout=60);soup=BeautifulSoup(response.text,'html.parser')
            urls=[urljoin(HKEAA,a.get('href','')) for a in soup.find_all('a') if f'2026-Sample-MATH-{module}-' in a.get('href','') and a.get('href','').endswith('.pdf')]
            if subject=='compulsory' and lang=='zh' and len(urls)<6:urls=[urljoin(HKEAA,p) for p in CP_ZH]
            urls=list(dict.fromkeys(urls));assert len(urls)==6,(source,len(urls))
            for url in urls:
                level='前言' if '-Intro-' in url else 'Level '+url.split('-Level')[1][0]
                r=base(subject,lang,'exemplar',url,source,'HKEAA',f'2026 {module} 考生表現示例 {level}')
                r['edition']=level;r['documentVariant']='candidateExemplar';targets.append(r)
    for lang,kind,url in GITHUB:
        r=base('compulsory',lang,kind,url,PR,'DSE.life 公開鏡像',f'2026 {kind} {lang.upper()} 原卷');r['documentVariant']='questionPaper';targets.append(r)
    source=f'{HKEAA}/en/HKDSE/assessment/subject_information/category_a_subjects/math/or/PowerPoint_MATH_2026.html'
    for subject,lang,paper,url in BRIEFINGS:
        r=base(subject,lang,'briefing',url,source,'HKEAA',f'2026 {paper} 考官簡介／逐題表現');r['edition']=paper;r['documentVariant']='examinerBriefing';targets.append(r)
    before=json.loads((WORK/'source/unsaved-review-input.json').read_text())
    for raw in before:
        if raw.get('sourceName')=='DSE247' and raw.get('originalFileUrl') and not raw.get('originalDownload'):
            r=dict(raw);r['originalListingUrl']=r['url'];r['url']=r['originalFileUrl'];r['originalDownload']=True;targets.append(r)
    results=[]
    with cf.ThreadPoolExecutor(max_workers=4) as pool:
        futures={pool.submit(collect,r):r for r in targets}
        for i,f in enumerate(cf.as_completed(futures),1):
            try:r=f.result()
            except Exception as e:r=dict(futures[f]);r['recoveryResult']='正常補存未完成：'+type(e).__name__
            if r.get('localSaved'):
                if r.get('documentVariant')=='candidateExemplar':
                    r['provenance']='考評局官方考生表現示例（含考生作答，非空白試卷／完整考試報告）'
                    r['provenanceEn']='Official HKEAA candidate exemplar; includes responses, not a blank paper or full exam report.'
                    r['note']=' '.join([r.get('note',''),r.get('edition','')]);r['metadata']['name']=Path(r['path']).name
                elif r.get('documentVariant')=='examinerBriefing':
                    r['provenance']='考評局官方考官簡介 PDF，含題目表現／建議；非原版完整考試報告'
                    r['provenanceEn']='Official HKEAA examiner briefing PDF with performance commentary; not the full exam report.'
                elif r.get('documentVariant')=='questionPaper':
                    r['provenance']='公開鏡像原始試卷 PDF；已核對 2026、卷別與實際文件語言'
                    r['provenanceEn']='Original question-paper PDF from a public mirror; year, paper and document language checked.'
            if r.get('originalListingUrl'):
                r['url']=r['originalListingUrl'];r['originalDownload']=False
            results.append(r)
            print('Additional source',i,'/',len(targets),r.get('sourceName'),r.get('kind'),r.get('sourceLanguage'),r.get('recoveryResult'),flush=True)
    (WORK/'source/recovery-additions.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
    print('Locally saved',sum(bool(r.get('localSaved')) for r in results),'/',len(results),flush=True)

if __name__=='__main__':main()
