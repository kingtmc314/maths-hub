#!/usr/bin/env python3
"""Audit downloaded PDFs using existing text/OCR evidence; normalise student records.
No network or account credentials. Ambiguous bundles remain source-only.
"""
import collections,concurrent.futures as cf, hashlib, json, os,re, shutil,subprocess,tempfile
from pathlib import Path
from collect_dsepaper import language
WORK=Path('/home/ubuntu/dse-past-papers')
RESTRICT=re.compile(r'students\s+be\s+given\s+access|should\s+not\s+be\s+given\s+to\s+students|teachers\s+and\s+markers\s+only|for\s+teachers[’\']?\s+use\s+only|should\s+it\s+be\s+given\s+to\s+students|marker.{0,10}use\s+only|must\s+not\s+be\s+copied',re.I)

def ocr_page(path,page):
    target=path.with_suffix(f'.page{page}.txt')
    if target.exists():return target.read_text()
    with tempfile.TemporaryDirectory(dir=WORK) as tmp:
        prefix=Path(tmp)/'page'
        subprocess.run(['pdftoppm','-f',str(page),'-singlefile','-scale-to','1800','-png',str(path),str(prefix)],capture_output=True,timeout=60)
        r=subprocess.run(['tesseract',str(prefix)+'.png','stdout','-l','eng+chi_tra','--psm','3'],capture_output=True,text=True,timeout=90,env={**os.environ,'OMP_THREAD_LIMIT':'1'})
        target.write_text(r.stdout);return r.stdout

def audit(row,index):
    row=dict(row);raw=index[row['resourceId']]
    row['url']=row['source']='https://dsepaper.hk/'+raw['slug']
    row['sourceClaimedLanguage']='en' if raw['language']=='英文' else 'zh'
    if not row.get('path'):return row
    path=Path(row['path']);pages=json.loads(Path(row['evidencePath']).read_text())
    cover_path=path.with_suffix('.cover.txt');cover=cover_path.read_text() if cover_path.exists() else pages[0]
    body='\n'.join(pages[1:4]);text='\n'.join(pages)+'\n'+cover
    version=' '.join([raw.get('slug',''),raw.get('title',''),raw.get('description',''),cover]).lower()
    row['sourceYear']=str(raw['year'])
    if re.search(r'practice[- ]paper|practicepaper|練習卷',version):row['year']='PP'
    elif re.search(r'sample[- ]paper|samplepaper|樣本卷',version):row['year']='SP'
    compact=re.sub(r'\s+','',text)
    restricted=bool(RESTRICT.search(text) or re.search(r'不得.{0,40}(?:學生|複製)|只限閱卷員使用',compact))
    # Language is based on explicit answer-language instructions or substantive prose.
    actual=language(cover) or language('\n'.join(pages[:3]))
    if not actual and not restricted and not row.get('mixedM1M2'):
        body=body or (ocr_page(path,2) if len(pages)>1 else '')
        actual=language(body)
        if not actual and len(pages)>2:actual=language(body+'\n'+ocr_page(path,3))
    if row['kind']=='marking' and not actual and not restricted:
        # A sparse or scanned marking cover still needs an explicit student-use check.
        restricted=bool(RESTRICT.search(body) or re.search(r'不得.{0,40}(?:學生|複製)|只限閱卷員使用',re.sub(r'\s+','',body)))
    row['sourceLanguage']=actual or 'shared';row['language']=actual or row['sourceClaimedLanguage'];row['languageVerified']=bool(actual)
    notes=[]
    if row['year'] in ['PP','SP']:
        notes.append(f'原站年份欄為{raw["year"]}，但實際為練習卷 PP／樣本卷 SP；已另列，不連結該年年度統計。')
    if actual and actual!=row['sourceClaimedLanguage']:notes.append(f'原站標示{row["sourceClaimedLanguage"]}，PDF 實際內容為{actual}；已按文件內容重新分類。')
    if not actual:notes.append('文件語言未能確定，另放共用／未核實分類，不混入中文或英文下載包。')
    # Do not offer mixed M1/M2 resources as a single M2-only PDF.
    if row.get('mixedM1M2'):
        row['status']='article';notes.append('原檔合併 M1/M2；只列原站入口，未冒充 M2 專屬 PDF。')
        row['provenance']='原站 M1/M2 合併資料；不是 M2 專屬 PDF'
    if restricted:
        row['status']='restricted';notes.append('帳戶授權原檔已私下保存；封面限制學生使用／分發，不上傳為學生 PDF。')
        row['retentionNotice']='原檔限教師／閱卷員使用，不設學生 PDF 下載。'
    elif row['kind']=='marking' and not row.get('mixedM1M2'):
        row['status']='saved'
    # Guard against a source-labelled M2 file containing an M1-only paper.
    c=re.sub(r'\s+','',cover).lower()
    if row['subject']=='m2' and not row.get('mixedM1M2') and ('module1' in c or '單元一' in c) and not ('module2' in c or '單元二' in c):
        row['status']='article';notes.append('封面只標示 M1，與原站 M2 分類不符；不納入 M2 下載。')
        row['provenance']='原站標籤為 M2，但封面顯示 M1；不設 M2 下載'
    if 'with answer' in raw.get('description','').lower():
        notes.append('原站標示卷一已包含答案，並與卷二合併；不是純空白卷一。')
        row['provenance']='原站 P1（含答案）及 P2 合併 PDF；不是純空白卷一'
    row['note']=' '.join(notes)
    part='M2' if row['subject']=='m2' else 'Compulsory'
    kind={'paper1':'P1','paper2':'P2','paper':'Paper','marking':'Marking-Solutions','performance':'Candidate-Performance'}[row['kind']]
    row['label']=f'DSE {row["year"]} {part} {kind}'
    row['metadata']['name']=f'DSE-{row["year"]}-{part}-{kind}-{(actual or "shared").upper()}-dsepaper-{row["resourceId"]}.pdf'
    if row['status']=='saved':
        folder=WORK/'files'/'dsepaper'/row['subject']/(actual or 'shared')/row['year'];folder.mkdir(parents=True,exist_ok=True)
        target=folder/row['metadata']['name'];shutil.copy2(path,target);row['path']=str(target)
    row['provenanceEn']='Source candidate-performance PDF; not a hub-written commentary.' if row['kind']=='performance' else 'Source marking / solutions; official origin depends on the PDF contents.' if row['kind']=='marking' else 'Source paper PDF; version checked against its cover / text.'
    if row.get('mixedM1M2'):row['provenanceEn']='Combined M1/M2 source material; not an M2-only PDF.'
    if 'with answer' in raw.get('description','').lower():row['provenanceEn']='Source P1 (with answers) and P2 combined PDF; not a blank P1.'
    return row

def main():
    rows=json.loads((WORK/'source/dsepaper-collected.json').read_text());index={x['id']:x for x in json.loads((WORK/'source/dsepaper-maths-index.json').read_text())}
    results=[]
    with cf.ThreadPoolExecutor(max_workers=4) as pool:
        futures={pool.submit(audit,r,index):r for r in rows}
        for i,f in enumerate(cf.as_completed(futures),1):
            try:results.append(f.result())
            except Exception as e:
                row=dict(futures[f]);row.update(status='article',note='核對程序未能完成；不提供學生 PDF。');results.append(row);print('Audit issue',row['resourceId'],type(e).__name__,flush=True)
            if i%15==0 or i==len(rows):print('Audited',i,'/',len(rows),flush=True)
    results.sort(key=lambda r:(r['subject'],r['year'],r['resourceId']))
    (WORK/'source/dsepaper-audited.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
    extra=json.loads((WORK/'supplemental-saved.json').read_text());extra=[r for r in extra if r.get('sourceName')!='DSEPaper HK'];extra.extend(results)
    (WORK/'supplemental-saved.json').write_text(json.dumps(extra,ensure_ascii=False,indent=2)+'\n')
    print('Status',dict(collections.Counter(r['status'] for r in results)),'actual language',dict(collections.Counter(r['sourceLanguage'] for r in results)),flush=True)

if __name__=='__main__':main()
