#!/usr/bin/env python3
"""Build a DSE-only source inventory and download files when permitted.
No source permissions are changed and restricted downloads are never bypassed.
Source HTML snapshots are provided separately in WORK/source.
"""
import concurrent.futures as cf
import hashlib
import json
import re
import subprocess
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from bs4 import BeautifulSoup

WORK = Path('/home/ubuntu/dse-past-papers')
SOURCES = {'compulsory': 'https://dsetreasure.com/dse-math-past-paper/', 'm2': 'https://dsetreasure.com/dse-m2-past-paper/'}
LABELS = {'Paper 1':'paper1','Paper 2':'paper2','卷一':'paper1','卷二':'paper2','Question Paper':'paper','試卷':'paper','Marking Scheme':'marking','評卷參考':'marking','評分參考':'marking','Candidate Performance':'performance','考生表現':'performance','PP 考生表現分析':'performance','PP 報告 PPT':'performance'}

def inventory():
    out=[]
    for subject, source in SOURCES.items():
        soup=BeautifulSoup((WORK/'source'/f'{subject}.html').read_text(), 'html.parser')
        section=''; year=''; topic=''; language='en'
        for el in soup.select('h2,h3,a[href]'):
            text=el.get_text(' ',strip=True)
            if el.name in ('h2','h3'):
                if 'Past Paper By' in text:
                    section=text; year=''; topic=''; language='zh' if '(中)' in text else 'en'
                elif section.startswith('HKDSE'):
                    if re.match(r'^20\d\d\s+DSE', text): year=re.search(r'20\d\d',text).group(); topic=''
                    elif re.match(r'^(Practice Paper|練習卷).*DSE',text): year='PP'; topic=''
                    elif re.match(r'^(Sample Paper|樣本試卷).*DSE',text): year='SP'; topic=''
                    elif 'By Topic' in section and el.name=='h2': topic=text
                continue
            if not section.startswith('HKDSE'): continue
            url=el.get('href','')
            if 'By Year' in section and year and text in LABELS:
                kind=LABELS[text]
                out.append(dict(subject=subject, language=language, year=year, kind=kind, label=text, url=url, source=source, section=section, topic=''))
            elif 'By Topic' in section and topic and 'drive.google.com' in url:
                # DSE-only compiled papers. Exclude navigation and unrelated embedded widgets.
                if text != topic: continue
                out.append(dict(subject=subject,language=language,year='TOPIC',kind='topic',label=text,url=url,source=source,section=section,topic=topic))
    seen=set(); unique=[]
    for row in out:
        key=(row['subject'],row['language'],row['year'],row['kind'],row['url'],row['topic'])
        if key in seen: continue
        seen.add(key); row['id']=hashlib.sha256('|'.join(key).encode()).hexdigest()[:16]
        if row['url']==row['source'] or row['url'].startswith('#') or not row['url'].startswith('https://'):
            row['status']='unavailable'; row['note']='Source has no usable file link.'
        elif 'scribd.com' in row['url']:
            row['status']='external';row['note']='Scribd source; download requires provider authorisation.'
        elif 'drive.google.com' in row['url']:
            row['status']='pending'
        else:
            row['status']='article'; row['note']='DSE Treasure original solution/commentary, not an official marking scheme.'
        unique.append(row)
    return unique

def run_gws(params, output=None):
    cmd=['gws','drive','files','get','--params',json.dumps(params)]
    if output: cmd+=['--output', str(output.relative_to(WORK))]
    p=subprocess.run(cmd,cwd=WORK,text=True,capture_output=True,timeout=100)
    try: data=json.loads(p.stdout)
    except Exception: data={}
    return p.returncode,data

def download(row):
    fid=parse_qs(urlparse(row['url']).query).get('id',[None])[0]
    if not fid:
        m=re.search(r'/d/([^/]+)',row['url']);fid=m.group(1) if m else None
    if not fid:
        row.update(status='unavailable',note='File ID missing.');return row
    row['driveId']=fid
    code, meta=run_gws({'fileId':fid,'fields':'id,name,mimeType,size,capabilities(canDownload)'})
    row['metadata']=meta
    if code:
        row.update(status='unavailable',note='Source file not accessible with the authorised account.');return row
    if not meta.get('capabilities',{}).get('canDownload',False):
        row.update(status='restricted',note='Google Drive owner has disabled downloads; original-view link only.');return row
    ext='.pdf' if meta.get('mimeType')=='application/pdf' else Path(meta.get('name','file')).suffix
    if ext.lower() not in ['.pdf','.ppt','.pptx']:
        row.update(status='unavailable',note='Not a supported examination document.');return row
    folder=WORK/'files'/row['subject']/row['language']/row['year']
    folder.mkdir(parents=True,exist_ok=True)
    target=folder/f"{row['kind']}-{row['id']}{ext}"
    if not target.exists():
        code,_=run_gws({'fileId':fid,'alt':'media'}, target)
        if code:
            if target.exists(): target.unlink()
            row.update(status='unavailable',note='Permitted download failed; original link retained.');return row
    raw=target.read_bytes()
    if ext=='.pdf' and not raw.startswith(b'%PDF'):
        target.unlink();row.update(status='unavailable',note='Download did not return a PDF.');return row
    row.update(status='saved',path=str(target),bytes=len(raw),sha256=hashlib.sha256(raw).hexdigest(),mime=meta.get('mimeType','application/pdf'))
    # The source expressly calls these public candidate exemplars, not blank official papers.
    if row['kind'] in ['paper','paper1'] and row['year'].isdigit():
        row['note']='Source labels this as a public candidate exemplar; may contain candidate answers.'
    else: row['note']='Permitted original file saved.'
    return row

def main():
    rows=inventory()
    (WORK/'inventory-initial.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n')
    print('Inventory:',len(rows),'entries; Drive files:',sum(r['status']=='pending' for r in rows),flush=True)
    pending=[r for r in rows if r['status']=='pending']
    with cf.ThreadPoolExecutor(max_workers=3) as pool:
        futures={pool.submit(download,r):r for r in pending}
        for i,f in enumerate(cf.as_completed(futures),1):
            r=futures[f]
            try: f.result()
            except Exception as e:r.update(status='unavailable',note=f'Download error: {type(e).__name__}')
            if i%10==0 or i==len(pending):print('Checked',i,'/',len(pending),flush=True)
    (WORK/'inventory.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n')
    from collections import Counter
    print(json.dumps(dict(Counter(r['status'] for r in rows)),indent=2),flush=True)

if __name__=='__main__':main()
