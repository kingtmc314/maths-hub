#!/usr/bin/env python3
"""Resolve author-produced marking documents and archive public commentary.
Only published DSE Treasure content is used. No restricted file is reconstructed.
"""
import hashlib, json, re
from pathlib import Path
import concurrent.futures as cf
from bs4 import BeautifulSoup
from weasyprint import HTML
from collect_past_papers import WORK, download


def year_of(text):
    m=re.search(r'(20\d\d)',text)
    if m:return m.group(1)
    if re.search(r'(\bPP\b|練習卷|Practice Paper)',text,re.I):return 'PP'
    if re.search(r'(\bSP\b|樣本試卷|Sample Paper)',text,re.I):return 'SP'


def main():
    rows=json.loads((WORK/'inventory.json').read_text())
    extra=[]
    for subject in ['compulsory','m2']:
        for kind in ['marking','performance']:
            path=WORK/'source'/f'{subject}-{kind}.html'
            if not path.exists():continue
            soup=BeautifulSoup(path.read_text(),'html.parser')
            blocks=[]
            for h in soup.select('h2'):
                text=h.get_text(' ',strip=True)
                if kind=='marking' and not any(x in text for x in ['答案','題解']):continue
                if kind=='performance' and not ('考生表現' in text and 'Q' not in text):continue
                year=year_of(text)
                if not year:continue
                p=h
                while p and not (p.name=='div' and 'e-parent' in p.get('class',[])):p=p.parent
                if p:blocks.append((year,p,text))
            unique={year:(p,text) for year,p,text in blocks}
            for year,(block,title) in unique.items():
                candidates=[r for r in rows if r['subject']==subject and r['year']==year and r['kind']==kind and r['status']=='article']
                if not candidates:continue
                if kind=='marking':
                    frames=block.select('iframe')
                    if frames:
                        url=frames[0].get('data-src') or frames[0].get('src','')
                        if 'drive.google.com/file/d/' in url:
                            for r in candidates:
                                r['articleUrl']=r['url'];r['url']=url;r['status']='pending';r['sourceLanguage']='shared';r['authorProduced']=True
                            extra.extend(candidates)
                    continue
                # Snapshot published prose only; explicit credit and dates remain visible.
                clean=BeautifulSoup(str(block),'html.parser')
                for el in clean.select('script,style,iframe,button,svg,nav,img'):el.decompose()
                for el in clean.find_all(True):
                    attrs={}
                    if el.name=='a' and el.get('href','').startswith('https://'):attrs['href']=el['href']
                    el.attrs=attrs
                source=candidates[0]['url']
                doc=f'''<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><title>{title}</title>
<style>@page{{size:A4;margin:18mm}}body{{font-family:"Noto Sans CJK TC",sans-serif;font-size:10pt;line-height:1.65;color:#172e3b}}h1{{font-size:19pt;color:#007e8a}}h2{{font-size:15pt}}h3{{font-size:12pt}}h4{{font-size:11pt}}blockquote{{border-left:3px solid #bbb;padding-left:12px;margin-left:0}}a{{overflow-wrap:anywhere}}.source{{font-size:9pt;border-bottom:1px solid #ddd;padding-bottom:10px}}details,summary{{display:block}}p,li{{orphans:3;widows:3}}</style>
<h1>{title}</h1><p class="source">來源：DSE Treasure（原站自編考生表現與評價，非官方原版報告）<br>保存日期：2026-11-29<br><a href="{source}">{source}</a></p>{clean}</html>'''
                folder=WORK/'files'/subject/'zh'/year;folder.mkdir(parents=True,exist_ok=True)
                target=folder/f'{kind}-article-{year}.pdf'
                HTML(string=doc).write_pdf(target)
                raw=target.read_bytes()
                for r in candidates:
                    r.update(status='saved',path=str(target),bytes=len(raw),sha256=hashlib.sha256(raw).hexdigest(),mime='application/pdf',sourceLanguage='zh',authorProduced=True,note='Saved PDF snapshot of DSE Treasure Chinese commentary; not an official original report or English translation.')
                print('Archived',subject,year,kind,flush=True)
    # Dedupe downloads of shared embedded marking files by Drive URL.
    grouped={}
    for r in extra:grouped.setdefault(r['url'],[]).append(r)
    with cf.ThreadPoolExecutor(max_workers=3) as pool:
        futures={pool.submit(download,group[0]):group for group in grouped.values()}
        for i,f in enumerate(cf.as_completed(futures),1):
            group=futures[f]
            try:
                result=f.result()
                for r in group[1:]:
                    for key in ['status','note','path','bytes','sha256','mime','metadata','driveId']: 
                        if key in result:r[key]=result[key]
                for r in group:r['authorProduced']=True;r['sourceLanguage']='shared'
            except Exception as e:
                for r in group:r.update(status='unavailable',note=type(e).__name__)
            if i%5==0:print('Checked embedded marking documents',i,'/',len(grouped),flush=True)
    (WORK/'inventory.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n')
    from collections import Counter
    print(dict(Counter(r['status'] for r in rows)),flush=True)

if __name__=='__main__':main()
