#!/usr/bin/env python3
"""Save publicly linked PDFs previously kept only as source entries.
No disabled Drive downloads, paywall bypass, or account credentials. Student-restricted
PDFs are saved as private reference copies, not silently offered to students.
"""
import concurrent.futures as cf,collections,hashlib,json,re,shutil
from pathlib import Path
from urllib.parse import unquote,urlsplit
import requests
from pypdf import PdfReader
from collect_dsepaper import language
from audit_dsepaper import ocr_page,RESTRICT
WORK=Path('/home/ubuntu/dse-past-papers')

def collect(row):
    row=dict(row);uid=row['id'];source=row.get('sourceName','source')
    folder=WORK/'recovery-originals'/source;folder.mkdir(parents=True,exist_ok=True)
    path=folder/f'{uid}.pdf'
    if not path.exists():
        resp=requests.get(row['url'],timeout=120,headers={'User-Agent':'Mozilla/5.0'},stream=True)
        if resp.status_code!=200:row['recoveryResult']=f'正常下載 HTTP {resp.status_code}';return row
        tmp=path.with_suffix('.part')
        with tmp.open('wb') as f:
            for chunk in resp.iter_content(1024*256):
                if chunk:f.write(chunk)
        raw=tmp.read_bytes()
        if not raw.startswith(b'%PDF'):tmp.unlink();row['recoveryResult']='原站返回非 PDF';return row
        tmp.rename(path)
    raw=path.read_bytes();reader=PdfReader(path)
    pages=[]
    for p in reader.pages:
        try:pages.append(p.extract_text() or '')
        except:pages.append('')
    evidence=path.with_suffix('.pages.json');evidence.write_text(json.dumps(pages,ensure_ascii=False)+'\n')
    text='\n'.join(pages);cover=pages[0] or ocr_page(path,1)
    actual=language(cover) or language('\n'.join(pages[:3]))
    if not actual and len(pages)>1:actual=language(pages[1] or ocr_page(path,2))
    if not actual and len(pages)>2:actual=language(pages[2] or ocr_page(path,3))
    actual=actual or 'shared'
    combined=text+'\n'+cover;compact=re.sub(r'\s+','',combined).lower()
    restricted=bool(RESTRICT.search(combined) or re.search(r'只限閱卷員使用|不得.{0,40}(?:學生|複製)',compact))
    original_status=row['status'];original_language=row.get('sourceLanguage',row['language'])
    notes=[]
    if actual!='shared' and original_language not in ['shared',actual]:notes.append(f'原列表語言為 {original_language}，文件實際為 {actual}；已重新分類。')
    if actual=='shared':notes.append('文件語言尚未確定，另放語言未核實分類。')
    original_notice=row.get('retentionNotice','')
    if source=='DSEPP':notes.append('原站有 24 小時刪除及教學用途聲明；已按本次補存要求取得原檔，不宣稱有官方再發行授權。')
    if re.search(r'practice[- ]?paper|練習卷',cover,re.I):row['year']='PP'
    elif re.search(r'sample[- ]?paper|樣本卷',cover,re.I):row['year']='SP'
    if row['subject']=='m2':
        c=re.sub(r'\s+','',cover).lower()
        if ('module1' in c or '單元一' in c) and not ('module2' in c or '單元二' in c):
            row.update(recoveryResult='原站 M2 標籤與 M1 封面不符；不收入 M2 資料庫',localSaved=True,privateCopyPath=str(path));return row
    filename=f'DSE-{row["year"]}-{"M2" if row["subject"]=="m2" else "Compulsory"}-{row["kind"]}-{actual.upper()}-{source.replace(" ","-")}-{uid}.pdf'
    row.update(path=str(path),sha256=hashlib.sha256(raw).hexdigest(),bytes=len(raw),mime='application/pdf',pages=len(reader.pages),sourceLanguage=actual,language=actual if actual in ['en','zh'] else 'en',languageVerified=actual!='shared',originalDownload=False,localSaved=True,evidencePath=str(evidence),metadata={'name':filename},previousStatus=original_status,recovered=True)
    if restricted:
        row.update(status='restricted',privateCopyPath=str(path),retentionNotice='已保存私人參考 PDF；原檔限教師／閱卷員，未放入學生下载庫。',recoveryResult='原檔已保存；教師／閱卷員限定，私人參考包提供，不設學生下載。')
        notes.append('原檔已保存為私人參考；不移除文件的學生使用／分發限制。')
    else:
        row['status']='saved';row['recoveryResult']='原始 PDF 已保存'
        target=WORK/'files'/'recovered'/row['subject']/actual/row['year']/filename;target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(path,target);row['path']=str(target)
        row['retentionNotice']='原檔保留來源條款及版權；來源可下載不代表獲官方再發行授權。' if source=='DSEPP' else ''
    row['note']=' '.join(notes)
    row['provenance']=f'{source} 原始 PDF 已補存；文件類型與官方性以實際內容為準'
    row['provenanceEn']=f'Original PDF recovered from {source}; type and official origin depend on the document.'
    return row

def main():
    before=json.loads((WORK/'source/unsaved-review-input.json').read_text())
    targets=[r for r in before if r.get('originalDownload')]
    results=[]
    with cf.ThreadPoolExecutor(max_workers=4) as pool:
        futures={pool.submit(collect,r):r for r in targets}
        for i,f in enumerate(cf.as_completed(futures),1):
            try:results.append(f.result())
            except Exception as e:
                r=dict(futures[f]);r['recoveryResult']='補存未完成：'+type(e).__name__;results.append(r);print('Recovery issue',r['id'],type(e).__name__,flush=True)
            if i%15==0 or i==len(targets):print('Source PDF recovery',i,'/',len(targets),flush=True)
    # Update only matching supplemental links; main inventory and existing saved docs remain untouched.
    extra=json.loads((WORK/'supplemental-saved.json').read_text());by_url={r['url']:r for r in results}
    extra=[by_url.get(r['url'],r) if r.get('sourceName') in ['DSEPP','DSE247'] else r for r in extra]
    (WORK/'supplemental-saved.json').write_text(json.dumps(extra,ensure_ascii=False,indent=2)+'\n')
    (WORK/'source/source-pdf-recovery-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
    print('Recovery statuses',dict(collections.Counter(r['status'] for r in results)),'local saved',sum(bool(r.get('localSaved')) for r in results),flush=True)

if __name__=='__main__':main()
