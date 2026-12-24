#!/usr/bin/env python3
"""Reindex local account-authorised PDFs after installing optional PDF crypto support.
No network or credentials. Missing source files stay unavailable, never fetched here.
"""
import collections,concurrent.futures as cf,hashlib,json
from pathlib import Path
from collect_dsepaper import choose,fetch_file,WORK

def main():
    index=json.loads((WORK/'source/dsepaper-maths-index.json').read_text())
    selected=[x for x in index if choose(x)];results=[]
    jobs=[]
    for x in selected:
        subject,kind,mixed=choose(x);claimed='en' if x['language']=='英文' else 'zh'
        p=WORK/'dsepaper-originals'/subject/claimed/str(x['year'])/f'{kind}-{x["id"]}.pdf'
        if p.exists():jobs.append(x)
        else:
            source='https://dsepaper.hk/'+x['slug']
            results.append(dict(id=hashlib.sha256(('dsepaper:'+str(x['id'])).encode()).hexdigest()[:16],subject=subject,kind=kind,year=str(x['year']),language=claimed,sourceLanguage=claimed,sourceClaimedLanguage=claimed,label=x['title'],resourceId=x['id'],url=source,source=source,sourceName='DSEPaper HK',status='unavailable',note='原站正常授權下載未能取得 PDF；沒有本機原檔。'))
    with cf.ThreadPoolExecutor(max_workers=4) as pool:
        futures={pool.submit(fetch_file,x,None):x for x in jobs}
        for i,f in enumerate(cf.as_completed(futures),1):
            try:results.append(f.result())
            except Exception as e:
                x=futures[f];subject,kind,mixed=choose(x);claimed='en' if x['language']=='英文' else 'zh';source='https://dsepaper.hk/'+x['slug']
                results.append(dict(id=hashlib.sha256(('dsepaper:'+str(x['id'])).encode()).hexdigest()[:16],subject=subject,kind=kind,year=str(x['year']),language=claimed,sourceLanguage='shared',sourceClaimedLanguage=claimed,label=x['title'],resourceId=x['id'],url=source,source=source,sourceName='DSEPaper HK',status='article',note='原檔已取得，但未能完成 PDF 驗證；只列原站入口。'))
                print('Reindex issue',x['id'],type(e).__name__,flush=True)
            if i%20==0 or i==len(jobs):print('Reindexed',i,'/',len(jobs),flush=True)
    results.sort(key=lambda r:(r['subject'],r['year'],r['resourceId']))
    (WORK/'source/dsepaper-collected.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
    print('Offline reindex',len(results),'resources',dict(collections.Counter(r['status'] for r in results)),flush=True)

if __name__=='__main__':main()
