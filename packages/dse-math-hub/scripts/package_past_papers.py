#!/usr/bin/env python3
"""Normalise acquired resources; export honest manifests and separated PDF archives."""
import argparse, collections, csv, hashlib, json, re, zipfile
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

WORK=Path('/home/ubuntu/dse-past-papers')
LABELS={'paper1':'卷一試題','paper2':'卷二試題','paper':'試題 PDF／合併試卷','marking':'評卷參考／題解','performance':'考生表現','topic':'課題試題集','topicindex':'本站課題題目索引（非原試題集）','exemplar':'官方考生作答示例','briefing':'官方考官簡介／表現評論','statistics':'本站年度題目統計報告'}
STATUS={'saved':'已保存','restricted':'只可原站閱讀','external':'只可原站閱讀','article':'只可原站閱讀','unavailable':'來源未提供／未能取得'}
def state(r):return '已保存私人參考（限制學生分發）' if r.get('localSaved') and r['status']!='saved' else '原站 PDF（未長期保存）' if r.get('originalDownload') else STATUS[r['status']]

LANG={'zh':'中文','en':'英文','shared':'共用／未能單一語言分類'}
# Only explicitly public, scalar metadata is portable. Private acquisition evidence,
# local paths, raw metadata, cookies, headers and future internal fields stay local.
PUBLIC_FIELDS={
    'id','subject','language','sourceLanguage','sourceClaimedLanguage','sourceName',
    'year','kind','label','filename','provenance','note','url','source','sha256',
    'bytes','mime','status','authorProduced','articleUrl','topic','originalDownload',
    'originalFileUrl','retentionNotice','verification','resourceId','mixedM1M2',
    'provenanceEn','extractedM2','sourceYear',
    'documentVariant','edition','generatedReport','localSaved','alternativeSavedId',
    'alternativeNote','fallbackSavedId','fallbackNote','recovered',
    'partialDocument',
}
URL_FIELDS={'url','source','articleUrl','originalFileUrl'}
SENSITIVE_KEY=re.compile(r'password|passwd|credential|secret|token|cookie|authorization|session|signature|api.?key|access.?key|private.?key|auth|^key$',re.I)
LOCAL_PATH=re.compile(r'file://[^\s<>\"\']+|(?<![\w:/])/(?!/)[^\s<>\"\']+|(?<!\w)[A-Za-z]:[\\/][^\s<>\"\']+|(?<!\w)(?:~[/\\]|\\\\)[^\s<>\"\']+')
CREDENTIAL_TEXT=re.compile(r'(?i)\b(?:authorization\s*:\s*(?:bearer|basic)\s+[^\s,;]+|(?:password|passwd|api[_-]?key|access[_-]?token|refresh[_-]?token|token|secret|cookie|session[_-]?id)\s*[:=]\s*[^\s,;]+)')


def source_name(r):
    if r.get('sourceName'):return r['sourceName']
    host=urlsplit(r.get('source') or r.get('url') or '').hostname or ''
    for domain,name in [('dsetreasure.com','DSE Treasure'),('dsepaper.com','DSEPaper HK'),('dsepaper.hk','DSEPaper HK'),('dsepp.com','DSEPP'),('dse247.com','DSE247')]:
        if host==domain or host.endswith('.'+domain):return name
    return '其他來源'


def actual_language(r):
    actual=r.get('sourceLanguage',r['language'])
    # One author-solution English PDF is linked in both Treasure language lists.
    if actual=='shared' and re.search(r'\bP1 E\.pdf$',r.get('metadata',{}).get('name','')):actual='en'
    return actual


def public_url(value):
    try:
        u=urlsplit(value)
        if u.scheme not in ('http','https') or not u.hostname:return ''
        # Never expose HTTP userinfo, signed/authenticated query parameters or fragments.
        host=u.hostname
        if ':' in host:host='['+host+']'
        if u.port:host+=':'+str(u.port)
        query=urlencode([(k,v) for k,v in parse_qsl(u.query,keep_blank_values=True) if not SENSITIVE_KEY.search(k) and not LOCAL_PATH.search(v)])
        path=u.path.replace('(','%28').replace(')','%29')
        return urlunsplit((u.scheme,host,path,query,''))
    except (ValueError,TypeError):return ''


def public_document(r):
    result={}
    for key,value in r.items():
        if key not in PUBLIC_FIELDS or not isinstance(value,(str,int,float,bool,type(None))):continue
        if isinstance(value,str):
            if key in URL_FIELDS:value=public_url(value)
            else:
                # URLs inside human-readable notes must obey the same credential rules.
                value=re.sub(r'https?://[^\s<>\"\']+',lambda m:public_url(m.group()),value)
                value=LOCAL_PATH.sub('[本機路徑已隱去]',value)
                value=CREDENTIAL_TEXT.sub('[憑證已隱去]',value)
        result[key]=value
    return result


def student_pdf(r):
    # A private path is not download permission. Extracted M2-only PDFs must be
    # separate records with mixedM1M2 false; do not reinterpret status or kind.
    return r['status']=='saved' and r['subject'] in ('compulsory','m2') and not r.get('mixedM1M2')


def archive_members(rows):
    """Return unique (record, member-name) pairs for ONE subject/language archive."""
    unique={}
    for r in rows:
        if student_pdf(r):unique.setdefault(r['sha256'].lower(),r)
    entries=[(r,f"{r['year']}/{r['kind']}-{r['filename']}") for r in unique.values()]
    counts=collections.Counter(name.casefold() for _,name in entries)
    reserved={name.casefold() for _,name in entries}
    used=set();members=[]
    for r,name in entries:
        candidate=name
        if counts[name.casefold()]>1:
            p=Path(name);digest=r['sha256'].lower()
            # Include a SHA suffix for every distinct document sharing a filename.
            # Reserve unsuffixed source names too, so a generated name cannot hide one.
            width=12;serial=0
            while True:
                suffix=digest[:width]+(f'-{serial}' if serial else '')
                candidate=str(p.with_name(f'{p.stem}-{suffix}{p.suffix}'))
                if candidate.casefold() not in reserved|used:break
                if width<len(digest):width=min(width+4,len(digest))
                else:serial+=1
        used.add(candidate.casefold());members.append((r,candidate))
    return members


def normalise():
    originals=json.loads((WORK/'inventory.json').read_text())
    extra=WORK/'supplemental-saved.json'
    records=originals+(json.loads(extra.read_text()) if extra.exists() else [])
    audit_path=WORK/'source/remaining-language-audit.json'
    if audit_path.exists():
        corrections={a['sha256']:a for a in json.loads(audit_path.read_text())['records'] if a.get('confidence')=='verified' and a.get('suggestedLanguage') in ['zh','en','shared']}
        records=[dict(r,sourceLanguage=corrections[r['sha256']]['suggestedLanguage'],note=' '.join([r.get('note',''),'PDF 內容／OCR 再核實實際語言：'+corrections[r['sha256']].get('evidence','')])) if r.get('sha256') in corrections else r for r in records]
    verified_hash_languages=collections.defaultdict(set)
    for raw in records:
        if raw.get('sha256') and actual_language(raw) in ['zh','en']:
            verified_hash_languages[raw['sha256']].add(actual_language(raw))
    docs={}
    for raw in records:
        # Pure M1 remains in the source audit but is outside this maths library.
        if raw['subject']=='m1':continue
        r=dict(raw)
        actual=actual_language(r)
        known=verified_hash_languages.get(r.get('sha256'),set())
        if actual=='shared' and len(known)==1:
            actual=next(iter(known))
            r['note']=' '.join([r.get('note',''),'相同 SHA256 PDF 已在另一來源核實實際語言；分類沿用相同檔案的核實結果。'])
        r['sourceName']=source_name(r)
        r['sourceClaimedLanguage']=r.get('sourceClaimedLanguage',r['language'])
        r['sourceLanguage']=actual
        r['language']=actual if actual in ['zh','en'] else 'en'
        if r.get('sha256')=='76e2499534952c7452193a6d609fec2d309089baaaf485bc88f392eda9cb3ee1':
            r['kind']='paper'
            r['documentVariant']='combinedQuestionPaper'
            r['provenance']='中文 P1／P2 合併練習卷（39 頁）；不是獨立卷一或卷二。'
            r['provenanceEn']='Chinese combined P1/P2 practice paper (39 pages), not a standalone P1 or P2.'
            if r.get('sourceName')=='DSEPaper HK':r['metadata']={'name':f'DSE-PP-Compulsory-P1-P2-combined-ZH-dsepaper-{r["resourceId"]}.pdf'}
        if r.get('sha256')=='f4cc82217225c3567d4ea75656ae58e14fbb8fdc321c37365e0b92906afe9884':
            r['documentVariant']='singlePagePerformanceOverview'
            r['provenance']='練習卷考生表現概覽及改善建議（單頁；含必修、M1／M2 簡介）；不含文中提及附件得分率，不是完整科目報告。'
            r['provenanceEn']='One-page practice-paper performance overview and improvement advice covering Compulsory and M1/M2; the referenced performance-table attachment is not included. Not a full subject report.'
        key=(r['subject'],actual,r['year'],r['kind'],r['url'])
        # API resources may share a listing/endpoint URL; retain their identity.
        if r.get('resourceId') is not None:key+=(r['resourceId'],)
        r['id']=hashlib.sha256('|'.join(map(str,key)).encode()).hexdigest()[:16]
        if r['status']=='saved':
            p=Path(r['path']);assert p.exists(),str(p)
            with p.open('rb') as f:assert f.read(4)==b'%PDF',str(p)
            if not r.get('sha256'):
                digest=hashlib.sha256()
                with p.open('rb') as f:
                    for block in iter(lambda:f.read(1024*1024),b''):digest.update(block)
                r['sha256']=digest.hexdigest()
            name=r.get('metadata',{}).get('name') or r.get('filename') or f"DSE-{r['year']}-{r['subject']}-{r['kind']}-{actual}.pdf"
            if actual!='shared':name=name.replace('SHARED',actual.upper())
            r['filename']=re.sub(r'[\\/:*?"<>|\r\n]','_',name)
        if r.get('authorProduced'):
            if r['kind']=='performance' and r['sourceName']=='DSE Treasure':
                r['provenance']='DSE Treasure 自編中文考生表現／評價文章快照（非考評局官方原版報告）'
            else:r['provenance']=f"{r['sourceName']} 自編題解（第三方作者製作，非考評局官方評卷參考）"
        elif r.get('provenance'):pass
        elif r.get('note','').startswith('Source labels this as a public candidate exemplar'):
            r['provenance']='來源標示為考生示例，可能包含考生作答'
        elif r['sourceName']=='DSEPaper HK':
            r['provenance']='DSEPaper HK 原站資源（不單憑來源認定為考評局官方版本）；以文件封面及原站說明為準'
        else:r['provenance']='原始來源文件；以文件封面及原站說明為準'
        if key not in docs or r['status']=='saved':docs[key]=r
    result=list(docs.values())
    # Only distributable supplementary PDFs can replace unavailable source slots.
    saved_slots={(r['subject'],r['sourceLanguage'],r['year'],r['kind']) for r in result if student_pdf(r) and not r.get('partialDocument')}
    result=[r for r in result if not (r['status']=='unavailable' and (r['subject'],r['sourceLanguage'],r['year'],r['kind']) in saved_slots)]
    # Existing private originals were already saved; they are not download failures.
    for r in result:
        if r['status']!='saved' and r.get('path') and Path(r['path']).exists():
            r['localSaved']=True
    available=[r for r in result if student_pdf(r)]
    for r in result:
        if student_pdf(r):continue
        alternatives=[a for a in available if a['subject']==r['subject'] and a['sourceLanguage']==r['sourceLanguage'] and a['year']==r['year'] and a['kind']==r['kind']]
        alternatives.sort(key=lambda a:(bool(a.get('authorProduced')),bool(a.get('generatedReport')),a.get('sourceName')!='DSEPaper HK',-a.get('pages',0)))
        if alternatives:
            r['alternativeSavedId']=alternatives[0]['id']
            r['alternativeNote']='同年、同科目及同語言的同類 PDF 已保存；來源版本或涵蓋卷別可能不同，不表示已取得本原站檔案。'
        elif r['kind']=='topic':
            indices=[a for a in available if a['subject']==r['subject'] and a['sourceLanguage']==r['sourceLanguage'] and a['kind']=='topicindex' and a.get('topic')==r.get('topic')]
            if indices:
                r['fallbackSavedId']=indices[0]['id']
                r['fallbackNote']='原站課題試題集仍未取得；另存同課題真實題號及得分率索引 PDF，需配合年度試卷使用，不含原站試題集全文。'
        elif r['year']=='2026' and r['sourceLanguage'] in ['zh','en']:
            fallback_kinds=['statistics','exemplar','briefing'] if r['kind']=='performance' else ['exemplar'] if r['kind'] in ['paper1','paper'] else []
            fallbacks=[a for a in available if a['subject']==r['subject'] and a['sourceLanguage']==r['sourceLanguage'] and a['year']==r['year'] and a['kind'] in fallback_kinds]
            fallbacks.sort(key=lambda a:(fallback_kinds.index(a['kind']),a.get('edition','')!='Level 5'))
            if fallbacks:
                r['fallbackSavedId']=fallbacks[0]['id']
                r['fallbackNote']='已另存清楚標示的考生作答示例／本站統計 PDF 作補充；不是缺失的空白試卷或完整官方報告。'
    result.sort(key=lambda r:(r['subject'],r['sourceLanguage'],r['year'],r['kind'],r.get('filename','')))
    # The internal manifest intentionally retains local paths for the private vault.
    (WORK/'library-manifest.json').write_text(json.dumps({'collectedAt':'2026-11-29','documents':result},ensure_ascii=False,indent=2)+'\n')
    return records,result


def export(records,docs):
    out=WORK/'deliverables';out.mkdir(exist_ok=True)
    public_docs=[public_document(r) for r in docs]
    fields=['狀態','科目','實際文件語言','年份','文件類型','文件名稱','來源分類','原因','原始連結','來源網頁','SHA256']
    with (out/'DSE-Maths-resource-list.csv').open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f);w.writerow(fields)
        for r in public_docs:
            reason=' '.join(filter(None,[r.get('note',''),r.get('alternativeNote',''),r.get('fallbackNote','')]))
            w.writerow([state(r),'必修' if r['subject']=='compulsory' else 'M2',LANG[r['sourceLanguage']],r['year'],LABELS[r['kind']],r.get('filename') or r.get('label',''),r.get('provenance',''),reason,r['url'],r['source'],r.get('sha256','')])
    with (out/'DSE-Maths-source-audit.csv').open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f);w.writerow(['來源列 ID','sourceName','科目','sourceClaimedLanguage','實際文件語言','年份','類型','取得狀態','原因','原始連結'])
        for raw in records:
            r=public_document(dict(raw,sourceName=source_name(raw),sourceClaimedLanguage=raw.get('sourceClaimedLanguage',raw['language']),sourceLanguage=actual_language(raw)))
            w.writerow([r.get('id') or r.get('resourceId',''),r['sourceName'],r['subject'],r['sourceClaimedLanguage'],r['sourceLanguage'],r['year'],r['kind'],state(r),r.get('note',''),r['url']])
    (out/'DSE-Maths-library-manifest.json').write_text(json.dumps({'collectedAt':'2026-11-29','documents':public_docs},ensure_ascii=False,indent=2)+'\n')
    counts=collections.Counter(state(r) for r in docs)
    unique={r['sha256'].lower() for r in docs if r['status']=='saved'}
    archive_groups={}
    for s in ['compulsory','m2']:
        for lang in ['zh','en','shared']:
            matching=[r for r in docs if r['subject']==s and r['sourceLanguage']==lang and student_pdf(r)]
            if matching:archive_groups[s,lang]=archive_members(matching)
    archive_unique={r['sha256'].lower() for members in archive_groups.values() for r,_ in members}
    original_unique={r['sha256'].lower() for members in archive_groups.values() for r,_ in members if not r.get('authorProduced')}
    snapshot_unique={r['sha256'].lower() for members in archive_groups.values() for r,_ in members if r.get('authorProduced') and r['kind']=='performance'}
    excerpt_unique={r['sha256'].lower() for members in archive_groups.values() for r,_ in members if r.get('extractedM2')}
    generated_unique={r['sha256'].lower() for members in archive_groups.values() for r,_ in members if r.get('generatedReport')}
    source_original_unique=archive_unique-snapshot_unique-excerpt_unique-generated_unique
    raw_treasure_count=sum(source_name(r)=='DSE Treasure' for r in records)
    raw_inventory_count=len(json.loads((WORK/'inventory.json').read_text()))
    supplemental_count=len(records)-raw_inventory_count
    source_counts=collections.Counter(source_name(r) for r in records)
    intro=f'''# DSE 數學資料庫文件清單

已整理 {len(docs)} 項資源：學生庫已保存 {counts['已保存']} 項、已保存私人參考 {counts['已保存私人參考（限制學生分發）']} 項、只可原站閱讀 {counts['只可原站閱讀']} 項、原站 PDF 入口 {counts['原站 PDF（未長期保存）']} 項、來源未提供／未能取得 {counts['來源未提供／未能取得']} 項。學生庫已保存項目按 SHA256 對應 {len(unique)} 份不重複 PDF：原站 PDF {len(source_original_unique)} 份、中文文章快照 {len(snapshot_unique)} 份、M2 頁面節錄 {len(excerpt_unique)} 份、本站統計／課題索引 {len(generated_unique)} 份。原站 PDF 包括試卷、考生示例及考官簡介，亦可能是第三方作者題解，不代表全屬空白試卷或官方完整報告。收集日期：2026-11-29。

「已保存」包含本次正常取得並補存的原始 PDF，亦包含已明確標示的 DSE Treasure 中文考生表現／評價文章 PDF 快照。文章快照是第三方文章保存版本，不是考評局（HKEAA）官方原版報告，也不是英文翻譯。官方考生示例含實際考生作答，不是空白卷；考官簡介 PDF 不是完整原版考試報告；本站統計報告由現有題目資料產生，不冒充官方報告。原站自編題解屬第三方作者作品，不是官方評卷參考。DSEPP 有下載後 24 小時內刪除的原站聲明；本次已按補存要求取得其公開原檔，保留來源說明，不宣稱獲官方再發行授權。

本站課題題目索引按現有已同步的課題矩陣及題目得分率產生，列出真實年份、題號及表現，需配合年度試卷使用。它不含原站課題試題集全文，不算取回被鎖定的原試題集，並與原站試題集分開列示。

DSEPaper HK 補充來源使用獲授權帳戶登入後的正常 API 下載流程，不繞過原站權限；實際文件語言以 PDF 文字抽取或 OCR 核實，不單憑列表語言、檔名或下載入口推定。尚未核實的文件維持「共用來源」，不冒稱中文、英文或雙語版。登入憑證、私人取得證據與本機路徑不會收入可攜式匯出清單或學生壓縮包。

DSEPaper 首頁展示考評局的侵權警示，並說明公眾上載作品會在接獲申索後移除；帳戶可下載不等於獲考評局授權再發行。本站不宣稱來源已取得官方再發行許可，使用者仍須遵守版權及來源條款。

本資料庫只涵蓋必修及 M2，純 M1 文件不收入學生資料庫。合併 M1/M2 文件保留為原站來源紀錄，不收入學生壓縮包；須另行抽取並核實 M2 部分、產生獨立且獲准保存的紀錄後，才可提供 M2 PDF。教師／閱卷員限定分發文件即使取得私人檔案或核實證據，仍屬 restricted 原站來源紀錄，不向學生提供該私人檔案。「只可原站閱讀」亦包括禁止下載的 Google Drive 文件及須提供者授權的 Scribd 連結，不保證原站免登入。

中文及英文版本分開。來源在兩個語言欄位提供同一文件時，以已核實的實際文件語言為準；既有 Treasure 共用題解採用檔名中的明確 E 語言標示。沒有核實語言的資料另放「共用來源」，不稱作雙語版，也不放入中／英文試卷壓縮包。每個科目／實際語言壓縮包按 SHA256 去重；同名但內容不同的 PDF 加上 SHA256 檔名後綴，避免覆蓋或遺漏。

「來源未提供／未能取得」會列明沒有可用連結、無權存取或下載失敗等不同原因。補充來源若找到同年份、科目、卷別及實際文件語言的可提供 PDF，資料庫會保留其來源標示。來源紀錄數、已保存項目數與按 SHA256 去重的 PDF 數不同；同一 PDF 可有多筆來源紀錄，但每個壓縮包只存一份。

網站只在進入試題庫時要求密碼，之後每次下載不再要求密碼；離開頁面或登出後重新鎖定。網站目錄及文件以 PBKDF2-SHA256 / AES-256-GCM 加密，密碼與解密金鑰不置於前端／公開儲存庫。使用者已下載的 PDF 不可撤回。

## PDF 壓縮包

按「科目／實際文件語言／年份」整理，保留可提供的 PDF。每包附 CSV 清單與說明，清單亦列出只可原站閱讀及未能取得的資源，不代表包內含有該等文件。課題試題集為來源提供的 HKDSE 補充練習，與年度統計分開，不把練習卷／樣本卷誤配為 2012 年。

'''
    for (s,lang),members in archive_groups.items():
        intro+=f"- {'必修' if s=='compulsory' else 'M2'} · {LANG[lang]}：{len(members)} 份不重複 PDF。\n"
    lines=[intro]
    for category in ['已保存','已保存私人參考（限制學生分發）','只可原站閱讀','原站 PDF（未長期保存）','來源未提供／未能取得']:
        lines.append(f'## {category}\n')
        for s in ['compulsory','m2']:
            for lang in ['zh','en','shared']:
                matching=[r for r in public_docs if state(r)==category and r['subject']==s and r['sourceLanguage']==lang]
                if not matching:continue
                lines.append(f"### {'必修' if s=='compulsory' else 'M2'} · {LANG[lang]}\n")
                for r in matching:
                    name=r.get('filename') or r.get('topic') or r.get('label','')
                    url=r['source'] if r['status']=='unavailable' else r['url']
                    source_only='；M1/M2 合併檔，只保留原站來源，不收入學生壓縮包' if r.get('mixedM1M2') else ''
                    lines.append(f"- **{r['year']} {LABELS[r['kind']]}** — {name}。{r.get('provenance','')}；{r.get('note','')}{source_only} [來源]({url})\n")
    source_summary='、'.join(f'{name} {count} 列' for name,count in sorted(source_counts.items()))
    lines.append(f'''\n## 原始來源紀錄

DSE Treasure 原始來源紀錄共 {raw_treasure_count} 列；本次原始 inventory 清單共 {raw_inventory_count} 列，supplemental-saved 補充清單共 {supplemental_count} 列，合計 {len(records)} 列。按來源：{source_summary}。同一中文評價或共用題解在中英文欄位重複出現的紀錄已去重，故資料庫總數不是原始列數；純 M1 不收入資料庫。未將中文評論冒充英文版。完整來源審核使用 DSE-Maths-source-audit.csv，保留 sourceName、sourceClaimedLanguage 與實際文件語言，以分辨原站宣稱與核實結果。

來源：

- [DSE Treasure 必修](https://dsetreasure.com/dse-math-past-paper/)
- [DSE Treasure M2](https://dsetreasure.com/dse-m2-past-paper/)
- [DSEPP](https://dsepp.com/)
- [DSE247](https://dse247.com/)
''')
    if any(r.get('sourceName')=='DSEPaper HK' for r in public_docs):
        lines.append('- [DSEPaper HK](https://dsepaper.hk/)；逐項原站分享連結已列於上方文件清單。\n')
    lines.append('\n下載程序使用 [Requests](https://github.com/psf/requests)，文章快照以 [WeasyPrint](https://github.com/Kozea/WeasyPrint) 轉為 PDF。DSEPaper 的 PDF 文字／OCR 核實用於辨認實際語言及文件範圍，不將教師限定文件轉為學生下載。所有版權仍屬原作者與考評局，請遵守來源使用條款。\n')
    (out/'DSE-Maths-resource-list.md').write_text('\n'.join(lines)+'\n')
    # Do not leave an obsolete generated ZIP when every file in a group has
    # become restricted/source-only. Only these six known outputs are removed.
    for s in ['compulsory','m2']:
        for lang in ['zh','en','shared']:
            if (s,lang) not in archive_groups:
                archive=out/f"DSE-{'Compulsory' if s=='compulsory' else 'M2'}-{'Chinese' if lang=='zh' else 'English' if lang=='en' else 'Shared'}.zip"
                if archive.exists():archive.unlink()
    for (s,lang),members in archive_groups.items():
        archive=out/f"DSE-{'Compulsory' if s=='compulsory' else 'M2'}-{'Chinese' if lang=='zh' else 'English' if lang=='en' else 'Shared'}.zip"
        with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
            z.write(out/'DSE-Maths-resource-list.csv','resource-list.csv')
            z.writestr('README.txt',intro)
            for r,filename in members:z.write(r['path'],filename)
        print('Archive',archive.name,archive.stat().st_size,'unique PDF',len(members),flush=True)
    print('Resources',len(docs),'unique PDF',len(unique),'archive unique PDF',len(archive_unique),'counts',dict(counts),flush=True)

if __name__=='__main__':
    a=argparse.ArgumentParser();a.add_argument('--archives',action='store_true');args=a.parse_args()
    records,docs=normalise()
    if args.archives:export(records,docs)
    else:print('Normalised',len(docs),'resources',flush=True)
