#!/usr/bin/env python3
"""Authenticated, bounded collection from dsepaper.hk's ordinary download API.
Runtime credentials only. Pure M1 and ambiguous M1/M2 year dumps are excluded.
"""
import concurrent.futures as cf, hashlib, json, os, re, subprocess, tempfile,unicodedata
from pathlib import Path
import requests
from pypdf import PdfReader
WORK=Path('/home/ubuntu/dse-past-papers');HOST='https://dsepaper.hk'


def choose(x):
    desc=x.get('description','').lower();subject=x.get('subject','')
    extended='延伸' in subject or bool(re.search(r'\bm[12]\b|m12',desc))
    if extended:
        if not (re.search(r'\bm2\b|m12',desc)):return None
        # Mixed M1/M2 reports require a separate M2-only page extraction stage.
        mixed=bool(re.search(r'\bm1\b|m12',desc))
        kind='performance' if re.search(r'performance|考生|report',desc) else 'marking' if re.search(r'\bms\b|answer|sol|評卷|marking',desc) else 'paper'
        return 'm2',kind,mixed
    if re.search(r'paper\s*1',desc) and re.search(r'paper\s*2',desc):kind='paper'
    elif re.search(r'paper\s*2',desc):kind='paper2'
    elif re.search(r'paper\s*1',desc):kind='paper1'
    elif re.search(r'performance|考生|report|考評',desc):kind='performance'
    elif re.search(r'answer|solution|marking|評卷|\bms\b',desc):kind='marking'
    else:return None
    return 'compulsory',kind,False


def language(text):
    text=unicodedata.normalize('NFKC',text)
    compact=re.sub(r'\s+','',text).lower()
    if re.search(r'thispapermustbeansweredinenglish|englishversion|answered?inenglish',compact):return 'en'
    if re.search(r'本試卷.*?(?:用中文|以中文|中文作答)|中文版|中國語文',compact):return 'zh'
    # Commentary and marking prose: substantive paragraphs, not a bilingual cover.
    han=len(re.findall(r'[\u4e00-\u9fff]',text));words=len(re.findall(r'\b[a-zA-Z]{3,}\b',text))
    if han>120 and han>words*2:return 'zh'
    if words>120 and han<20:return 'en'
    return None


def fetch_file(x, token):
    selected=choose(x)
    if not selected:return None
    subject,kind,mixed=selected
    claimed='en' if x['language']=='英文' else 'zh'
    uid=hashlib.sha256(('dsepaper:'+str(x['id'])).encode()).hexdigest()[:16]
    source=f"{HOST}/{x['slug']}"
    folder=WORK/'dsepaper-originals'/subject/claimed/str(x['year']);folder.mkdir(parents=True,exist_ok=True)
    target=folder/f"{kind}-{x['id']}.pdf"
    row=dict(id=uid,subject=subject,language=claimed,sourceLanguage=claimed,year=str(x['year']),kind=kind,label=x['title'],url=source,source=source,sourceName='DSEPaper HK',resourceId=x['id'],status='pending',sourceClaimedLanguage=claimed,mixedM1M2=mixed,metadata={'name':f"DSE-{x['year']}-{'M2' if subject=='m2' else 'Compulsory'}-{kind}-{'EN' if claimed=='en' else 'ZH'}-dsepaper-{x['id']}.pdf"})
    if not target.exists():
        response=requests.get(f"{HOST}/api/resources/{x['id']}/download",headers={'Authorization':f'Bearer {token}','User-Agent':'Mozilla/5.0'},timeout=120)
        if response.status_code!=200 or not response.content.startswith(b'%PDF'):
            row.update(status='unavailable',note=f'Authorised original download returned HTTP {response.status_code}, not a PDF.');return row
        target.write_bytes(response.content)
    raw=target.read_bytes();reader=PdfReader(target)
    texts=[]
    for page in reader.pages:
        try:texts.append(page.extract_text() or '')
        except:texts.append('')
    alltext='\n'.join(texts)
    evidence=folder/f'{kind}-{x["id"]}.pages.json';evidence.write_text(json.dumps(texts,ensure_ascii=False)+'\n')
    actual=language('\n'.join(texts[:3]))
    cover=folder/f'{kind}-{x["id"]}.cover.txt'
    if not actual and cover.exists():
        cover_text=cover.read_text();actual=language(cover_text);alltext+='\n'+cover_text
    elif not actual:
        with tempfile.TemporaryDirectory(dir=WORK) as tmp:
            prefix=Path(tmp)/'cover'
            subprocess.run(['pdftoppm','-f','1','-singlefile','-scale-to','1800','-png',str(target),str(prefix)],capture_output=True,timeout=50)
            result=subprocess.run(['tesseract',str(prefix)+'.png','stdout','-l','eng+chi_tra','--psm','3'],capture_output=True,text=True,timeout=60,env={**os.environ,'OMP_THREAD_LIMIT':'1'})
            actual=language(result.stdout)
            (folder/f'{kind}-{x["id"]}.cover.txt').write_text(result.stdout)
            alltext+='\n'+result.stdout
    row.update(path=str(target),bytes=len(raw),sha256=hashlib.sha256(raw).hexdigest(),mime='application/pdf',pages=len(reader.pages),evidencePath=str(evidence),status='saved',languageVerified=bool(actual))
    if actual:row['sourceLanguage']=actual;row['language']=actual
    else:row['sourceLanguage']='shared';row['note']='PDF language unverified after text/cover OCR; kept outside Chinese/English collections.'
    if actual and actual!=claimed:row['note']=f'Original site language label {claimed} disagrees with PDF content {actual}; classified by PDF content.'
    if kind=='marking':
        row['provenance']='原站評卷／答案文件；官方性以原檔內容為準'
        if re.search(r'CTL\s*\(|written by|dsetreasure',alltext,re.I):row['provenance']='原站自編題解（非已核實官方評卷參考）'
        if re.search(r'should\s+not\s+be\s+given\s+to\s+students|students\s+be\s+given\s+access|teachers\s+and\s+markers\s+only|marker.{0,8}use\s+only|not\s+be\s+copied|不得.*(?:學生|複製)|教師.*閱卷員.*專用',alltext,re.I):
            row.update(status='restricted',note='Authorised account copy saved privately; source marking document restricts student distribution / copying. Not uploaded as a student PDF.',retentionNotice='原檔限制向學生提供；只列原站說明，不設學生下載。')
    elif kind=='performance':row['provenance']='原站考生表現 PDF；不是本站自編評論'
    else:row['provenance']='原站試題 PDF；已按封面／正文核對版本'
    if mixed:row.update(status='article',note='Combined M1/M2 source PDF; M2-only extraction still required. Not offered as an M2-only PDF.')
    return row


def main():
    email=os.environ['DSEPAPER_EMAIL'];password=os.environ['DSEPAPER_PASSWORD']
    response=requests.post(HOST+'/api/auth/login',json={'email':email,'password':password},timeout=30)
    data=response.json()
    if response.status_code!=200 or not data.get('success') or not data.get('token'):raise RuntimeError('Account login failed; no download attempted.')
    token=data['token']
    rows=json.loads((WORK/'source/dsepaper-maths-index.json').read_text())
    selected=[x for x in rows if choose(x)]
    print('Authorised selected resources:',len(selected),'excluded:',len(rows)-len(selected),flush=True)
    results=[]
    with cf.ThreadPoolExecutor(max_workers=4) as pool:
        futures={pool.submit(fetch_file,x,token):x for x in selected}
        for i,f in enumerate(cf.as_completed(futures),1):
            try:
                r=f.result()
                if r:results.append(r)
            except Exception as e:
                x=futures[f];print('Issue resource',x['id'],type(e).__name__,flush=True)
            if i%10==0 or i==len(selected):print('Collected',i,'/',len(selected),flush=True)
    results.sort(key=lambda r:(r['subject'],r['year'],r['resourceId']))
    (WORK/'source/dsepaper-collected.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
    # Only source metadata is persisted; login tokens and passwords are never written.
    from collections import Counter
    print('Status',dict(Counter(r['status'] for r in results)),'language',dict(Counter(r['sourceLanguage'] for r in results)),flush=True)

if __name__=='__main__':main()
