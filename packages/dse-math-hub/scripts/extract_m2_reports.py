#!/usr/bin/env python3
"""Conservatively extract independently headed M2 pages from combined reports.
Page-based copies only, no rewriting of source questions or performance data.
If separate M2 pages cannot be established, retain the original source-only entry.
"""
import collections,concurrent.futures as cf,hashlib,json,re
from pathlib import Path
from pypdf import PdfReader,PdfWriter
from pypdf.constants import UserAccessPermissions
from audit_dsepaper import ocr_page,language,RESTRICT
WORK=Path('/home/ubuntu/dse-past-papers')

def split(row):
    path=Path(row['path']);reader=PdfReader(path)
    if reader.is_encrypted and not (reader.user_access_permissions & UserAccessPermissions.ASSEMBLE_DOC):
        return None
    existing=json.loads(Path(row['evidencePath']).read_text())
    selected=[];evidence=[];restricted=False;module=None;section=None
    for i,page in enumerate(reader.pages,1):
        text=existing[i-1] or ocr_page(path,i)
        compact=re.sub(r'\s+','',text).lower()
        m1=bool(re.search(r'module1|單元一|ep\(m1\)|epm1',compact))
        m2=bool(re.search(r'module2|單元二|ep\(m2\)|epm2',compact))
        heading=re.sub(r'\s+','',text[:1500]).lower()
        if re.search(r'candidates?.{0,3}performance|考生表現',heading):section='performance'
        elif re.search(r'markingscheme|generalmarkinginstructions|評卷參考|一般閱卷原則',heading):section='marking'
        elif re.search(r'question[-‐–]?answerbook|答題簿|試題答題簿|thispapermustbeanswered',heading):section='paper'
        if m1 and m2:module=None
        elif m1:module=1
        elif m2:module=2
        if re.search(r'appendix|examinationstatistics|考試統計|成績統計',heading) and not m2:
            module=None;section=None
        evidence.append({'page':i,'m1':m1,'m2':m2,'moduleSection':module,'documentSection':section})
        if RESTRICT.search(text):restricted=True
        if module==2 and section==row['kind'] and not m1:selected.append((i,page,text))
    report=WORK/'source'/f'dsepaper-m2-extraction-{row["resourceId"]}.json'
    report.write_text(json.dumps({'sourceId':row['resourceId'],'pages':evidence,'selectedPages':[x[0] for x in selected]},ensure_ascii=False,indent=2)+'\n')
    # Restricted marking bundles must not become downloadable via extraction.
    if not selected or restricted:return None
    actual=language('\n'.join(x[2] for x in selected))
    if not actual:return None
    out=WORK/'files'/'dsepaper'/'m2'/actual/row['year'];out.mkdir(parents=True,exist_ok=True)
    filename=f'DSE-{row["year"]}-M2-{row["kind"]}-{actual.upper()}-extracted-dsepaper-{row["resourceId"]}.pdf'
    target=out/filename;writer=PdfWriter()
    for _,page,_ in selected:writer.add_page(page)
    writer.write(target)
    raw=target.read_bytes();result=dict(row)
    result.update(status='saved',path=str(target),bytes=len(raw),sha256=hashlib.sha256(raw).hexdigest(),pages=len(selected),sourceLanguage=actual,language=actual,extractedM2=True,mixedM1M2=False,label=f'DSE {row["year"]} M2 {row["kind"]} — extracted source pages',sourcePages=[x[0] for x in selected],note=f'原檔合併 M1/M2；抽取明確 M2 段及其同類續頁：{", ".join(str(x[0]) for x in selected)}。不包含共用前言、M1 頁面或其他文件類型。',provenance=f'原站 M2 {"考生表現" if row["kind"]=="performance" else "試題"}頁面節錄；不是整份合併資料或本站自編內容',provenanceEn='M2-only section and continuation pages extracted from a combined source file; other document types, shared introductory and M1 pages excluded.',metadata={'name':filename})
    return result

def main():
    rows=json.loads((WORK/'source/dsepaper-audited.json').read_text())
    mixed=[r for r in rows if r.get('mixedM1M2') and r['status']!='restricted' and r.get('path')]
    unique={r['sha256']:r for r in mixed};results={}
    with cf.ThreadPoolExecutor(max_workers=3) as pool:
        futures={pool.submit(split,row):sha for sha,row in unique.items()}
        for i,f in enumerate(cf.as_completed(futures),1):
            sha=futures[f]
            try:results[sha]=f.result()
            except Exception as e:results[sha]=None;print('Extraction issue',type(e).__name__,flush=True)
            print('M2 section scan',i,'/',len(unique),flush=True)
    updates=[]
    for row in rows:
        extracted=results.get(row.get('sha256'))
        if row.get('mixedM1M2') and extracted:
            copy=dict(extracted);copy.update(id=row['id'],url=row['url'],source=row['source'],resourceId=row['resourceId']);updates.append(copy)
        else:updates.append(row)
    (WORK/'source/dsepaper-audited.json').write_text(json.dumps(updates,ensure_ascii=False,indent=2)+'\n')
    extra=json.loads((WORK/'supplemental-saved.json').read_text());extra=[r for r in extra if r.get('sourceName')!='DSEPaper HK'];extra.extend(updates)
    (WORK/'supplemental-saved.json').write_text(json.dumps(extra,ensure_ascii=False,indent=2)+'\n')
    print('Extracted M2 source entries',sum(bool(r.get('extractedM2')) for r in updates),flush=True)

if __name__=='__main__':main()
