#!/usr/bin/env python3
"""Merge recovery outputs and export a truthful baseline disposition and private ZIP."""
import argparse,collections,concurrent.futures as cf,csv,hashlib,json,zipfile
from pathlib import Path
from recover_source_pdfs import collect,WORK
from package_past_papers import normalise,public_url

def identity(r):return (r.get('sourceName'),r.get('resourceId'),r.get('url'),r.get('subject'),r.get('sourceClaimedLanguage',r.get('language')),r.get('year'),r.get('kind'))

def merge():
    initial=json.loads((WORK/'source/source-pdf-recovery-results.json').read_text())
    failures=[r for r in initial if not r.get('localSaved')]
    replacements={}
    with cf.ThreadPoolExecutor(max_workers=2) as pool:
        futures={pool.submit(collect,r):r for r in failures}
        for f in cf.as_completed(futures):
            old=futures[f]
            try:replacements[old['url']]=f.result()
            except Exception as e:old['recoveryResult']='正常補存重試仍未完成：'+type(e).__name__;replacements[old['url']]=old
            print('Concrete failed-download retry:',old['id'],replacements[old['url']].get('recoveryResult'),flush=True)
    recovered=[replacements.get(r['url'],r) for r in initial]
    (WORK/'source/source-pdf-recovery-results.json').write_text(json.dumps(recovered,ensure_ascii=False,indent=2)+'\n')
    extra=json.loads((WORK/'supplemental-saved.json').read_text())
    by_url={r['url']:r for r in recovered}
    extra=[by_url.get(r['url'],r) if r.get('sourceName') in ['DSEPP','DSE247'] else r for r in extra]
    additions=json.loads((WORK/'source/recovery-additions.json').read_text())+json.loads((WORK/'source/generated-statistics-records.json').read_text())
    topic_indices=WORK/'source/generated-topic-index-records.json'
    if topic_indices.exists():additions+=json.loads(topic_indices.read_text())
    indexed={identity(r):r for r in extra}
    for r in additions:
        if r.get('localSaved') or r['status']=='saved':indexed[identity(r)]=r
    (WORK/'supplemental-saved.json').write_text(json.dumps(list(indexed.values()),ensure_ascii=False,indent=2)+'\n')
    normalise()


def reports():
    before=json.loads((WORK/'source/unsaved-review-input.json').read_text())
    docs=json.loads((WORK/'library-manifest.json').read_text())['documents'];current={identity(r):r for r in docs};by_id={r['id']:r for r in docs}
    outputs=[];out=WORK/'deliverables';out.mkdir(exist_ok=True)
    for old in before:
        r=current.get(identity(old))
        if not r and old.get('url'):
            # Corrected kind/year classifications still refer to the same source file.
            matches=[d for d in docs if d.get('sourceName')==old.get('sourceName') and d.get('url')==old['url'] and d['subject']==old['subject']]
            if matches:r=matches[0]
        if not r:
            # Unavailable placeholders are removed only when a matching original type is saved.
            exact=[d for d in docs if d['subject']==old['subject'] and d['year']==old['year'] and d['kind']==old['kind'] and d['sourceLanguage']==old['sourceLanguage'] and d['status']=='saved']
            r=old
            if exact:r={**old,'alternativeSavedId':exact[0]['id']}
        alt=by_id.get(r.get('alternativeSavedId'));fallback=by_id.get(r.get('fallbackSavedId'))
        same_file=old.get('path') and Path(old['path']).exists()
        if r['status']=='saved':disposition='本次原站 PDF 已保存';pdf=r;note=r.get('recoveryResult','')
        elif r.get('localSaved') or same_file:
            disposition='先前已存私人原檔' if same_file else '本次已存私人原檔';pdf=r;note='限教師／閱卷員，另收入私人參考包，不設學生下載。'
        elif alt:disposition='原站未能下載，已有替代 PDF';pdf=alt;note='同年／科目／語言／同類文件；版本或涵蓋卷別可能不同，不算取回原站檔。'
        elif fallback:disposition='原版未取得，另存補充 PDF';pdf=fallback;note=r.get('fallbackNote','示例包含考生作答；或為本站統計，均不冒充空白試卷／官方完整報告。')
        else:disposition='仍未取得 PDF';pdf={};note=r.get('recoveryResult') or r.get('note','')
        outputs.append(dict(baselineId=old['id'],baselineLabel=old.get('label',''),baselineTopic=old.get('topic',''),subject=old['subject'],year=old['year'],kind=old['kind'],sourceName=old.get('sourceName'),sourceClaimedLanguage=old.get('sourceClaimedLanguage',old['language']),previousLanguage=old.get('sourceLanguage'),actualLanguage=r.get('sourceLanguage'),disposition=disposition,note=note,sourceUrl=public_url(old['url']),pdfRecordId=pdf.get('id',''),pdfSourceName=pdf.get('sourceName',''),pdfFilename=pdf.get('filename') or pdf.get('metadata',{}).get('name',''),pdfSha256=pdf.get('sha256',''),pdfBytes=pdf.get('bytes',''),pdfLanguage=pdf.get('sourceLanguage',''),pdfVariant=pdf.get('documentVariant',''),pdfSourceUrl=public_url(pdf.get('url',''))))
    assert len(outputs)==382 and len({r['baselineId'] for r in outputs})==382
    fields=list(outputs[0]);
    with (out/'DSE-Maths-unsaved-recovery.csv').open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.DictWriter(f,fieldnames=fields);w.writeheader();w.writerows(outputs)
    (out/'DSE-Maths-unsaved-recovery.json').write_text(json.dumps({'baselineCount':len(before),'reviewedAt':'2026-11-29','records':outputs},ensure_ascii=False,indent=2)+'\n')
    counts=collections.Counter(r['disposition'] for r in outputs)
    unique_saved={r['sha256'] for r in docs if r['status']=='saved'}
    private=[r for r in docs if r.get('localSaved') and r['status']!='saved' and r.get('path')]
    private_unique={r['sha256']:r for r in private if r.get('sha256')}
    with zipfile.ZipFile(out/'DSE-Maths-Private-Teacher-Reference.zip','w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
        z.writestr('README.txt','這是已正常取得的教師／閱卷員私人參考檔。原檔限制仍保留，不能作為普通學生下載包或公開分發。不是未能下載的文件。\n')
        with (out/'DSE-Maths-private-reference-list.csv').open('w',encoding='utf-8-sig',newline='') as f:
            w=csv.writer(f);w.writerow(['id','科目','年份','實際語言','類型','檔名','SHA256','來源'])
            for sha,r in private_unique.items():
                name=Path(r['path']).name;member=f'{r["subject"]}/{r["sourceLanguage"]}/{r["year"]}/{sha[:12]}-{name}';z.write(r['path'],member)
                w.writerow([r['id'],r['subject'],r['year'],r['sourceLanguage'],r['kind'],name,sha,public_url(r['url'])])
        z.write(out/'DSE-Maths-private-reference-list.csv','private-reference-list.csv')
    lines=[f'# 未保存文件再檢查結果\n\n原來未列為學生庫已保存的 **382 項**已逐一核對。學生庫現在有 **{len(unique_saved)} 份不重複可下載 PDF**；教師／閱卷員私人包另有 **{len(private_unique)} 份不重複 PDF**，不計入學生下載數。\n']
    for name,count in counts.items():lines.append(f'「{name}」：{count} 項。')
    lines.append('\n「原站未能下載，已有替代 PDF」表示別的來源同年同語言文件已保存，不表示原站禁下載文件已取回。「補充 PDF」是考生作答示例、考官簡介、本站真實統計報告或課題題目索引，不是缺失的空白卷、官方完整版報告或原站課題試題集。原來源與實際保存檔的 SHA256、語言和類型均在 CSV 逐項列明。')
    lines.append('\n## 2026 補存\n\n從公開鏡像正常取得英文 P1 24 頁及英文 P2 15 頁。中文 P2 掃描有題 1–45、原卷第 2–15 頁，缺封面；保留原始 14 頁並明確標示，不補造封面。英文卷一首題已與考評局官方示例核對一致。中文 P1 與中文 M2 空白原卷仍未取得，另存考評局中文作答示例。已保存考評局中英文必修與 M2 的五級示例及前言，另有中文 P1／P2 與英文 M2 考官簡介。這些保留原始 PDF，並在網站另列類型。[1] [2]')
    lines.append('\n四份本站 2026 年度題目統計報告以中英文分開保存，涵蓋必修 P1/P2 和 M2。數據沿用網站現有已同步資料；P1/M2 使用平均分得分率，P2 使用選中正確答案的百分比，不捏造缺失的官方定性評論。')
    indices={r['sha256'] for r in docs if r['status']=='saved' and r['kind']=='topicindex'}
    if indices:lines.append(f'\n## 課題索引補充\n\n另存 {len(indices)} 份課題題目索引及得分率 PDF。內容按網站現有 2012–2026 年課題矩陣整理真實題號及表現，需配合年度原試卷練習；不含被鎖定原站試題集的全文，沒有冒充取回原站試題集。未能可靠配對的課題仍保留為缺檔，不產生空白索引。')
    lines.append('\n## 仍未取得的項目\n')
    for r in outputs:
        if r['disposition']=='仍未取得 PDF':lines.append(f'- {r["subject"]} · {r["year"]} · {r["baselineTopic"] or r["baselineLabel"] or r["kind"]} · {r["previousLanguage"]} · {r["sourceName"]}：{r["note"]} [原站]({r["sourceUrl"]})')
    lines.append('\n原站有些 Google Drive 文件停用下載，Scribd 下載需要授權；没有繞過這些控制。公開下載取得不代表獲官方再發行授權。DSEPP 的 24 小時刪除聲明、原作者版權及教師文件限制仍保留，私人參考檔不加入學生庫。\n\n完整 382 項逐一去向見 DSE-Maths-unsaved-recovery.csv；更新全庫清單見 DSE-Maths-resource-list.csv。\n\n## References\n\n[1]: https://github.com/Lucasyh/dse.life-mirror/pull/4 "Public mirror PR with 2026 Mathematics papers"\n[2]: https://www.hkeaa.edu.hk/en/HKDSE/assessment/subject_information/category_a_subjects/math/or/PowerPoint_MATH_2026.html "Official HKEAA 2026 Mathematics briefing PDFs"\n')
    (out/'DSE-Maths-recovery-report.md').write_text('\n\n'.join(lines)+'\n')
    summary={'baseline':len(before),'dispositions':dict(counts),'studentUniquePDFs':len(unique_saved),'privateUniquePDFs':len(private_unique),'catalogRecords':len(docs)}
    (WORK/'source/recovery-summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n');print(json.dumps(summary,ensure_ascii=False),flush=True)

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--reports-only',action='store_true');a=p.parse_args()
    if not a.reports_only:merge()
    reports()
