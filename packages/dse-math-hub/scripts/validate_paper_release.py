#!/usr/bin/env python3
"""Offline, read-only gate for a fully packaged past-paper release.

Run after finalization, packaging, vault generation and the frontend build:
    PAST_PAPER_PASSWORD=<runtime secret> python3 scripts/validate_paper_release.py
Use --skip-build before rebuilding dist/public (this is NOT a final release pass).
This script never builds, uploads, downloads, changes originals or prints secrets.
Its only output file is WORK/source/release-validation.json. Optional runtime
DSEPAPER/DSE credential environment variables are checked for literal leakage.
Dependencies for authenticated local decryption: cryptography; pypdf for the
known partial scan and independent M1-cover checks.
"""
from __future__ import annotations

import argparse
import base64
import collections
import csv
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path, PurePosixPath
import re
import subprocess
import sys
import time
from urllib.parse import parse_qsl, unquote, urlsplit
import zipfile

# Imports must not create or update other scripts' bytecode in the shared tree.
sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[1]
DEFAULT_WORK = Path('/home/ubuntu/dse-past-papers')
DATA_SHA = '29f018f2b76dda7c324761d7101cc92e354bb6e0ee2757a927e232898208e6dd'
PARTIAL_SHA = 'bcc2d83b84e16ca8dcd0f9890944e4d8beea26367d4e964d528f674f79da0ef5'
HEX_SHA = re.compile(r'^[0-9a-f]{64}$')
EMAIL = re.compile(r'(?i)(?<![\w.+-])[\w.+-]+@[a-z0-9.-]+\.[a-z]{2,}(?![\w.-])')
LOCAL = re.compile(r'file://|/home/[^\s<>\"\']+|/Users/[^\s<>\"\']+|[A-Za-z]:\\(?:Users|home)\\')
BAD_KEY = re.compile(r'(?i)(?:password|passwd|credential|secret|token|cookie|session|signature|api.?key|access.?key|private.?key|raw.?metadata|local.?path|evidence.?path|private.?copy.?path|^(?:path|metadata|driveId|section|auth|authentication|authorization|headers)$)')
AUTH_TEXT = re.compile(r'(?i)(?:\b(?:authorization\s*:\s*(?:bearer|basic)\s+\S+)|\b(?:password|passwd|api[_-]?key|access[_-]?token|refresh[_-]?token|secret|cookie|session[_-]?id)\s*[:=]\s*[^\s,;]+)')
# Require an assignment/property and a nonempty quoted value, not a prose
# message mentioning password, a type annotation or an environment-variable read.
LITERAL_SECRET = re.compile(r'''(?ix)(?:["']?\b(?:password|passwd|passphrase|secret|credential|credentials|email|token|api[_-]?key|access[_-]?token|refresh[_-]?token|auth[_-]?token|dse(?:paper|_paper)?[_-]?(?:email|password)|past[_-]?paper[_-]?password)\b["']?\s*[:=]\s*)(["'`])([^\r\n"'`]+)\1''')
RAW_TOKEN = re.compile(r'(?i)(?:\bAKIA[0-9A-Z]{16}\b|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b|["\'](?:Bearer|Basic)\s+[A-Za-z0-9+/=_-]{12,}["\'])')
TEACHER = re.compile(r'students\s+be\s+given\s+access|should\s+not\s+be\s+given\s+to\s+students|teachers\s+and\s+markers\s+only|for\s+teachers[’\']?\s+use\s+only|should\s+it\s+be\s+given\s+to\s+students|marker.{0,10}use\s+only|must\s+not\s+be\s+copied', re.I)
TEACHER_ZH = re.compile(r'只限?(?:教師|閱卷員)參閱|只供(?:教師|閱卷員)|不得.{0,40}(?:學生|複製)|只限閱卷員使用|forteachers[’\']?useonly', re.I)


class InvalidRelease(Exception):
    """Evidence is deliberately limited to paths, IDs, hashes and field names."""


class Validator:
    def __init__(self, args):
        self.args = args
        self.root = args.root.resolve()
        self.work = args.work.resolve()
        self.out = self.work / 'deliverables'
        self.report_path = self.work / 'source/release-validation.json'
        self.checks = []
        self.hash_cache = {}
        self.snapshots = {}
        self.pdf_stats = {}
        self.private = {}
        self.active = {}
        self.docs = []
        self.public_docs = []
        self.known_secrets = []
        for name, value in os.environ.items():
            upper = name.upper()
            if name == 'PAST_PAPER_PASSWORD' or (
                upper.startswith(('DSE', 'DSE_PAPER', 'PAST_PAPER')) and
                any(word in upper for word in ('PASSWORD', 'PASSWD', 'EMAIL', 'TOKEN', 'SECRET', 'CREDENTIAL', 'API_KEY'))
            ):
                if value:
                    self.known_secrets.append((name, value.encode()))
        spec = importlib.util.spec_from_file_location('release_packaging', self.root / 'scripts/package_past_papers.py')
        self.packaging = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.packaging)

    def require(self, condition, evidence):
        if not condition:
            raise InvalidRelease(evidence)

    def load(self, path):
        self.require(path.is_file(), f'Missing required artifact: {self.rel(path)}')
        raw = path.read_bytes()
        self.snapshots[path] = hashlib.sha256(raw).hexdigest()
        try:
            return json.loads(raw)
        except (ValueError, UnicodeError):
            raise InvalidRelease(f'Invalid JSON: {self.rel(path)}') from None

    def rel(self, path):
        path = Path(path)
        for root, label in ((self.work, 'WORK'), (self.root, 'ROOT')):
            try:
                return label + '/' + str(path.relative_to(root))
            except ValueError:
                pass
        return path.name

    def sha(self, path):
        path = Path(path)
        self.require(path.is_file(), f'Missing local file: {self.rel(path)}')
        stat = path.stat()
        fingerprint = (stat.st_size, stat.st_mtime_ns)
        cached = self.hash_cache.get(path)
        if cached and cached[:2] == fingerprint:
            return cached[2]
        digest = hashlib.sha256()
        with path.open('rb') as stream:
            for block in iter(lambda: stream.read(1024 * 1024), b''):
                digest.update(block)
        result = digest.hexdigest()
        self.hash_cache[path] = (*fingerprint, result)
        return result

    def pdf(self, row, label):
        path = Path(row.get('path') or row.get('privateCopyPath') or '')
        self.require(path.is_file(), f'{label}: missing saved PDF path')
        sha = str(row.get('sha256', '')).lower()
        self.require(bool(HEX_SHA.fullmatch(sha)), f'{label}: missing/invalid SHA256')
        with path.open('rb') as stream:
            self.require(stream.read(5) == b'%PDF-', f'{label}: saved original has non-PDF first bytes')
        actual = self.sha(path)
        self.require(actual == sha, f'{label}: original SHA mismatch expected={sha} actual={actual}')
        size = path.stat().st_size
        self.require(isinstance(row.get('bytes'), int) and row['bytes'] == size,
                     f'{label}: bytes mismatch metadata={row.get("bytes")} actual={size}')
        self.pdf_stats[sha] = {'bytes': size, 'path': path}
        return sha

    def student(self, row):
        return self.packaging.student_pdf(row)

    def check(self, name, callback):
        start = time.monotonic()
        try:
            details = callback() or {}
            record = {'name': name, 'status': 'pass', 'details': details}
            print(f'PASS {name}', flush=True)
        except InvalidRelease as exc:
            record = {'name': name, 'status': 'fail', 'evidence': str(exc)}
            print(f'FAIL {name}: {exc}', flush=True)
        except zipfile.BadZipFile:
            record = {'name': name, 'status': 'fail', 'evidence': 'ZIP structure/CRC validation failed while reading a member; rebuild archives and rerun'}
            print(f'FAIL {name}: ZIP structure/CRC validation failed', flush=True)
        except Exception as exc:
            # Raw exception strings can contain decoded private data or credentials.
            record = {'name': name, 'status': 'fail', 'evidence': f'Unexpected {type(exc).__name__}; no raw exception text emitted'}
            print(f'FAIL {name}: unexpected {type(exc).__name__}', flush=True)
        record['seconds'] = round(time.monotonic() - start, 3)
        self.checks.append(record)

    def metadata(self):
        data = self.root / 'client/src/data/dseData.json'
        self.require(self.sha(data) == DATA_SHA, 'User-supplied dseData.json changed; immutable SHA256 mismatch')
        self.snapshots[data] = DATA_SHA
        private_manifest = self.load(self.work / 'library-manifest.json')
        public_manifest = self.load(self.out / 'DSE-Maths-library-manifest.json')
        self.docs = private_manifest['documents']
        self.public_docs = public_manifest['documents']
        self.require(len(self.docs) == len(self.public_docs), 'Portable manifest count differs from internal manifest')
        self.require(all(isinstance(r.get('id'), str) and r['id'] for r in self.docs), 'Internal record has missing ID')
        self.require(len({r['id'] for r in self.docs}) == len(self.docs), 'Duplicate internal record IDs')
        self.require(len({r.get('id') for r in self.public_docs}) == len(self.public_docs), 'Duplicate portable record IDs')
        public_by_id = {r['id']: r for r in self.public_docs}
        self.require(set(public_by_id) == {r['id'] for r in self.docs}, 'Portable IDs do not match internal IDs 1:1')
        for row in self.docs:
            portable = public_by_id[row['id']]
            self.require(portable.get('status') == row['status'] and portable.get('sha256') == row.get('sha256'),
                         f'{row["id"]}: portable status/SHA differs from private record')
            self.require(portable == self.packaging.public_document(row),
                         f'{row["id"]}: portable metadata differs from current allowlisted export')
            self.require(row['subject'] in ('compulsory', 'm2'), f'{row["id"]}: M1/out-of-scope internal record')
            self.require(row.get('sourceLanguage') in ('zh', 'en', 'shared'), f'{row["id"]}: invalid actual language')
            if row['sourceLanguage'] in ('zh', 'en'):
                self.require(row.get('language') == row['sourceLanguage'], f'{row["id"]}: language contradicts actual language')
            if row['status'] == 'saved':
                self.require(self.student(row), f'{row["id"]}: saved record is restricted/mixed/out-of-scope')
                self.active.setdefault(row['sha256'].lower(), row)
            elif row.get('localSaved') and row.get('path'):
                self.private[row['sha256'].lower()] = row
        self.require(not set(self.active) & set(self.private), 'Teacher/private original SHA also appears in student set')
        return {'catalogRecords': len(self.docs), 'studentUniquePDFs': len(self.active),
                'privateUniquePDFs': len(self.private), 'immutableUserDataSha256': DATA_SHA}

    def files(self):
        self.require(bool(self.docs), 'Manifest validation must load documents first')
        checked = 0
        original_comparisons = 0
        languages = collections.defaultdict(set)
        for row in self.docs:
            if row.get('sha256'):
                languages[row['sha256'].lower()].add(row['sourceLanguage'])
            if row['status'] != 'saved' and not row.get('localSaved'):
                continue
            sha = self.pdf(row, row['id'])
            checked += 1
            evidence_path = row.get('evidencePath')
            derived = row.get('authorProduced') or row.get('extractedM2') or row.get('generatedReport')
            if evidence_path and not derived:
                evidence = Path(evidence_path)
                original = evidence.with_name(evidence.name.replace('.pages.json', '.pdf'))
                if evidence.name.endswith('.pages.json') and original.is_file():
                    self.require(self.sha(original) == sha, f'{row["id"]}: saved PDF was changed from exact acquisition original')
                    original_comparisons += 1
            if self.student(row):
                self.require(not re.search(r'(?i)(?:^|[-_ /])(?:M1|private|teacher)(?:[-_ /.]|$)', row.get('filename', '')),
                             f'{row["id"]}: student filename identifies M1/private/teacher content')
                if evidence_path and not derived:
                    evidence = Path(evidence_path)
                    if evidence.is_file() and evidence.suffix == '.json':
                        pages = json.loads(evidence.read_text())
                        text = '\n'.join(pages)
                        compact = re.sub(r'\s+', '', text)
                        self.require(not TEACHER.search(text) and not TEACHER_ZH.search(compact),
                                     f'{row["id"]}: student original PDF evidence has teacher/student distribution restriction')
                if row['subject'] == 'm2' and row['kind'] in ('paper', 'paper1', 'paper2'):
                    from pypdf import PdfReader
                    reader = PdfReader(row['path'])
                    cover = re.sub(r'\s+', '', reader.pages[0].extract_text() or '').lower()
                    only_m1 = ('module1' in cover or '單元一' in cover) and not ('module2' in cover or '單元二' in cover)
                    self.require(not only_m1, f'{row["id"]}: actual M2 saved-file cover identifies M1 only')
        for sha, langs in languages.items():
            self.require(not {'zh', 'en'} <= langs, f'{sha}: identical PDF bytes claimed as both Chinese and English')
        raw_count = 0
        for name in ('inventory.json', 'supplemental-saved.json'):
            rows = self.load(self.work / name)
            for row in rows:
                if (row.get('status') == 'saved' or row.get('localSaved')) and row.get('path'):
                    self.pdf(row, f'{name}: {row.get("id", row.get("resourceId", "source row"))}')
                    raw_count += 1
        originals = 0
        for directory in ('dsepaper-originals', 'recovery-originals'):
            for path in (self.work / directory).rglob('*.pdf'):
                with path.open('rb') as stream:
                    self.require(stream.read(5) == b'%PDF-', f'{self.rel(path)}: acquired original not PDF')
                originals += 1
        return {'manifestSavedRowsChecked': checked, 'rawSavedRowsChecked': raw_count,
                'exactAcquisitionOriginalComparisons': original_comparisons, 'originalFirstByteChecks': originals}

    def language_audit(self):
        path = self.work / 'source/remaining-language-audit.json'
        self.require(path.is_file(), 'Final content-language audit is missing')
        audit = self.load(path)
        rows = audit['records']
        by_sha = collections.defaultdict(list)
        for row in self.docs:
            if row.get('sha256'):
                by_sha[row['sha256'].lower()].append(row)
        verified = 0
        for result in rows:
            sha = result['sha256'].lower()
            self.require(result.get('bytesUnchanged') is True, f'{sha}: language audit did not verify unchanged bytes')
            for original, expected_sha in result.get('checkedPaths', {}).items():
                self.require(expected_sha == sha and self.sha(Path(original)) == sha,
                             f'{sha}: audited language evidence no longer corresponds to original bytes')
            if result.get('confidence') == 'verified' and result.get('suggestedLanguage') in ('zh', 'en'):
                target = result['suggestedLanguage']
                self.require(all(row['sourceLanguage'] == target for row in by_sha[sha]),
                             f'{sha}: verified {target} audit not applied to every identical-byte manifest record')
                verified += 1
        manual_path = self.work / 'source/recovery-manual-audit.json'
        if manual_path.is_file():
            for row in self.load(manual_path):
                sha = row['sha256'].lower()
                if sha in by_sha:
                    self.require(all(r['sourceLanguage'] == row['actualLanguage'] for r in by_sha[sha]),
                                 f'{sha}: manual PDF language verification contradicted')
        return {'auditedUniqueSHAs': len(rows), 'verifiedZhEnApplied': verified,
                'unresolvedSharedAllowed': sum(r.get('confidence') == 'unresolved' for r in rows)}

    def safe_text(self, raw, label, public=False):
        for name, secret in self.known_secrets:
            self.require(secret not in raw, f'{label}: literal runtime credential detected ({name}; value redacted)')
        text = raw.decode('utf-8', errors='replace')
        self.require(not RAW_TOKEN.search(text), f'{label}: raw token/private-key pattern detected; value redacted')
        if public:
            self.require(not LOCAL.search(text), f'{label}: local filesystem path leaked')
            self.require(not EMAIL.search(text), f'{label}: email address leaked; value redacted')
            self.require(not AUTH_TEXT.search(text), f'{label}: credential assignment/header leaked; value redacted')
            for value in re.findall(r'https?://[^\s<>\"\']+', text):
                try:
                    url = urlsplit(value)
                    self.require(not url.username and not url.password, f'{label}: HTTP URL contains userinfo')
                    for key, val in parse_qsl(url.query, keep_blank_values=True):
                        self.require(not self.packaging.SENSITIVE_KEY.search(key), f'{label}: sensitive URL query key; value redacted')
                        self.require(not LOCAL.search(unquote(val)), f'{label}: URL query contains local path')
                except ValueError:
                    raise InvalidRelease(f'{label}: malformed public URL') from None
        else:
            for match in LITERAL_SECRET.finditer(text):
                value = match.group(2)
                # TypeScript object annotations and ordinary placeholders are not
                # credentials; string-literal assignments with actual data are.
                if value.lower() in ('', 'string', 'password', 'token', 'secret', 'redacted', '<redacted>', '[redacted]', 'placeholder'):
                    continue
                # Fetch RequestCredentials is a browser mode, not a credential.
                if re.match(r'''(?i)["']?credentials["']?\s*[:=]''', match.group(0)) and value in ('omit', 'include', 'same-origin'):
                    continue
                self.require(False, f'{label}: hard-coded credential assignment near line {text.count(chr(10), 0, match.start()) + 1}; value redacted')
            defaults = re.compile(r'''(?ix)(?:os\.(?:getenv|environ\.get)|process\.env\.[A-Z_]*(?:PASSWORD|TOKEN|SECRET))\s*\([^\r\n)]*?(?:PASSWORD|PASSWD|SECRET|TOKEN)[^\r\n)]*?,\s*["']([^"'\r\n]+)["']''')
            self.require(not defaults.search(text), f'{label}: nonempty hard-coded fallback for credential environment variable; value redacted')

    def safe_json(self, value, label, allowed=None):
        if isinstance(value, dict):
            for key, child in value.items():
                self.require(not BAD_KEY.search(key), f'{label}: forbidden portable key {key}')
                if allowed is not None:
                    self.require(key in allowed, f'{label}: unexpected portable key {key}')
                self.safe_json(child, label)
        elif isinstance(value, list):
            for child in value:
                self.safe_json(child, label)

    def exports(self):
        count = 0
        for path in sorted(self.out.iterdir()):
            if path.suffix.lower() not in ('.csv', '.json', '.md', '.txt'):
                continue
            self.safe_text(path.read_bytes(), self.rel(path), public=True)
            if path.suffix == '.json':
                obj = self.load(path)
                self.safe_json(obj, self.rel(path))
            count += 1
        for row in self.public_docs:
            self.safe_json(row, f'portable record {row["id"]}', allowed=self.packaging.PUBLIC_FIELDS)
        return {'publicTextExportsScanned': count, 'runtimeCredentialValuesAvailable': len(self.known_secrets)}

    def archive(self, path, expected, extras):
        self.require(path.is_file(), f'Missing ZIP: {self.rel(path)}')
        start_stat = path.stat()
        with zipfile.ZipFile(path) as archive:
            infos = archive.infolist()
            names = [info.filename for info in infos]
            self.require(len({n.casefold() for n in names}) == len(names), f'{path.name}: same-case filename collision/duplicate member')
            for name in names:
                p = PurePosixPath(name)
                self.require(not p.is_absolute() and '..' not in p.parts and '\\' not in name,
                             f'{path.name}: unsafe ZIP member path')
            expected_names = set(expected) | set(extras)
            self.require(set(names) == expected_names,
                         f'{path.name}: member names/count differ; missing={len(expected_names - set(names))} unexpected={len(set(names) - expected_names)}')
            pdf_hashes = set()
            for info in infos:
                # Reading through ZipExtFile to EOF checks each member's CRC.
                digest = hashlib.sha256()
                prefix = b''
                with archive.open(info) as stream:
                    for block in iter(lambda: stream.read(1024 * 1024), b''):
                        if not prefix:
                            prefix = block[:5]
                        digest.update(block)
                if info.filename in expected:
                    row = expected[info.filename]
                    sha = row['sha256'].lower()
                    actual = digest.hexdigest()
                    self.require(prefix == b'%PDF-', f'{path.name}: member is not PDF ({row["id"]})')
                    self.require(actual == sha and self.sha(Path(row['path'])) == actual,
                                 f'{path.name}: member/original SHA mismatch ({row["id"]}) expected={sha} actual={actual}')
                    self.require(sha not in pdf_hashes, f'{path.name}: duplicate PDF SHA {sha}')
                    self.require(info.file_size == row['bytes'], f'{path.name}: PDF member size mismatch ({row["id"]})')
                    pdf_hashes.add(sha)
                else:
                    raw = archive.read(info)
                    self.safe_text(raw, f'{path.name}/{info.filename}', public=True)
                    if extras[info.filename] is not None:
                        self.require(raw == extras[info.filename], f'{path.name}: stale embedded {info.filename}')
            self.require(len(pdf_hashes) == len(expected), f'{path.name}: incorrect unique PDF count')
        end_stat = path.stat()
        self.require((start_stat.st_size, start_stat.st_mtime_ns) == (end_stat.st_size, end_stat.st_mtime_ns),
                     f'{path.name}: archive changed while validation ran; rerun after packaging completes')
        return len(expected)

    def archives(self):
        self.require(bool(self.docs), 'Manifest not loaded')
        counts = {}
        global_student = set()
        for subject, label in (('compulsory', 'Compulsory'), ('m2', 'M2')):
            for lang, language_label in (('zh', 'Chinese'), ('en', 'English'), ('shared', 'Shared')):
                rows = [r for r in self.docs if r['subject'] == subject and r['sourceLanguage'] == lang and self.student(r)]
                members = self.packaging.archive_members(rows)
                expected = {name: row for row, name in members}
                name = f'DSE-{label}-{language_label}.zip'
                self.require(len(expected) == len(members), f'{name}: expected filename collision')
                for row in expected.values():
                    self.require(self.student(row) and row['subject'] == subject and row['sourceLanguage'] == lang,
                                 f'{name}: private/M1/mixed/wrong-language expected row')
                    self.require(row['sha256'].lower() not in self.private, f'{name}: teacher/private SHA included')
                counts[name] = self.archive(self.out / name, expected,
                    {'README.txt': None, 'resource-list.csv': (self.out / 'DSE-Maths-resource-list.csv').read_bytes()})
                global_student.update(row['sha256'].lower() for row in expected.values())
        self.require(global_student == set(self.active), 'Six student archives do not cover all unique allowed saved PDFs')
        expected_private = {}
        for sha, row in self.private.items():
            name = f'{row["subject"]}/{row["sourceLanguage"]}/{row["year"]}/{sha[:12]}-{Path(row["path"]).name}'
            expected_private[name] = row
        teacher_name = 'DSE-Maths-Private-Teacher-Reference.zip'
        counts[teacher_name] = self.archive(self.out / teacher_name, expected_private,
            {'README.txt': None, 'private-reference-list.csv': (self.out / 'DSE-Maths-private-reference-list.csv').read_bytes()})
        with (self.out / 'DSE-Maths-private-reference-list.csv').open(encoding='utf-8-sig', newline='') as stream:
            rows = list(csv.DictReader(stream))
        self.require(len(rows) == len(self.private) and {r['SHA256'].lower() for r in rows} == set(self.private),
                     'Private CSV count/hash set differs from private unique originals')
        for row in rows:
            original = self.private[row['SHA256'].lower()]
            self.require(row['id'] == original['id'] and row['實際語言'] == original['sourceLanguage'],
                         'Private CSV ID/language differs from private original')
        return {'zipCRCsAndAllMemberHashesVerified': True, 'uniquePDFCounts': counts,
                'totalStudentUniquePDFs': len(global_student), 'privateCountIsCurrentManifestCount': len(self.private)}

    @staticmethod
    def identity(row):
        return (row.get('sourceName'), row.get('resourceId'), row.get('url'), row.get('subject'),
                row.get('sourceClaimedLanguage', row.get('language')), row.get('year'), row.get('kind'))

    def recovery(self):
        before = self.load(self.work / 'source/unsaved-review-input.json')
        obj = self.load(self.out / 'DSE-Maths-unsaved-recovery.json')
        rows = obj['records']
        self.require(len(before) == len(rows) == obj.get('baselineCount') == 382, 'Recovery must retain exactly all 382 baseline rows')
        self.require(len({r['baselineId'] for r in rows}) == 382 and {r['baselineId'] for r in rows} == {r['id'] for r in before},
                     'Recovery baseline ID set is missing, duplicated or fabricated')
        by_baseline = {r['baselineId']: r for r in rows}
        current = {self.identity(r): r for r in self.docs}
        by_id = {r['id']: r for r in self.docs}
        dispositions = collections.Counter()
        for old in before:
            result = by_baseline[old['id']]
            row = current.get(self.identity(old))
            if not row and old.get('url'):
                matches = [r for r in self.docs if r.get('sourceName') == old.get('sourceName') and r.get('url') == old['url'] and r['subject'] == old['subject']]
                if matches:
                    row = matches[0]
            if not row:
                exact = [r for r in self.docs if r['subject'] == old['subject'] and r['year'] == old['year'] and r['kind'] == old['kind'] and r['sourceLanguage'] == old['sourceLanguage'] and r['status'] == 'saved']
                row = dict(old)
                if exact:
                    row['alternativeSavedId'] = exact[0]['id']
            alt = by_id.get(row.get('alternativeSavedId'))
            fallback = by_id.get(row.get('fallbackSavedId'))
            same_file = old.get('path') and Path(old['path']).is_file()
            if row['status'] == 'saved':
                disposition, pdf = '本次原站 PDF 已保存', row
                self.require(not row.get('generatedReport') and row['kind'] != 'topicindex',
                             f'{old["id"]}: generated fallback claimed as recovered original')
                self.require(row.get('url') == old.get('url'), f'{old["id"]}: replacement PDF claimed as source original')
            elif row.get('localSaved') or same_file:
                disposition, pdf = ('先前已存私人原檔' if same_file else '本次已存私人原檔'), row
                self.require(not self.student(row), f'{old["id"]}: teacher/private recovery unexpectedly student-downloadable')
            elif alt:
                disposition, pdf = '原站未能下載，已有替代 PDF', alt
                self.require(self.student(alt), f'{old["id"]}: alternative is not saved/allowed')
                self.require(all(alt[k] == row[k] for k in ('subject', 'year', 'kind', 'sourceLanguage')),
                             f'{old["id"]}: alternative has wrong subject/year/kind/actual language')
            elif fallback:
                disposition, pdf = '原版未取得，另存補充 PDF', fallback
                self.require(self.student(fallback) and fallback['subject'] == row['subject'] and fallback['sourceLanguage'] == row['sourceLanguage'],
                             f'{old["id"]}: fallback has wrong subject/actual language/status')
            else:
                disposition, pdf = '仍未取得 PDF', {}
            self.require(result['disposition'] == disposition, f'{old["id"]}: stale/untruthful recovery disposition')
            fields = {'subject': old['subject'], 'year': old['year'], 'kind': old['kind'],
                      'sourceName': old.get('sourceName'), 'sourceClaimedLanguage': old.get('sourceClaimedLanguage', old['language']),
                      'previousLanguage': old.get('sourceLanguage'), 'actualLanguage': row.get('sourceLanguage'),
                      'sourceUrl': self.packaging.public_url(old['url']), 'pdfRecordId': pdf.get('id', ''),
                      'pdfSourceName': pdf.get('sourceName', ''), 'pdfFilename': pdf.get('filename') or pdf.get('metadata', {}).get('name', ''),
                      'pdfSha256': pdf.get('sha256', ''), 'pdfBytes': pdf.get('bytes', ''),
                      'pdfLanguage': pdf.get('sourceLanguage', ''), 'pdfVariant': pdf.get('documentVariant', ''),
                      'pdfSourceUrl': self.packaging.public_url(pdf.get('url', ''))}
            for key, expected in fields.items():
                self.require(result.get(key) == expected, f'{old["id"]}: recovery {key} disagrees with actual referenced PDF/source')
            if pdf:
                self.require(pdf['id'] in by_id, f'{old["id"]}: dangling PDF record ID')
                self.pdf(pdf, f'recovery {old["id"]}')
            dispositions[disposition] += 1
        with (self.out / 'DSE-Maths-unsaved-recovery.csv').open(encoding='utf-8-sig', newline='') as stream:
            csv_rows = list(csv.DictReader(stream))
        self.require(len(csv_rows) == 382 and {r['baselineId'] for r in csv_rows} == set(by_baseline), 'Recovery CSV loses baseline rows')
        for row in csv_rows:
            for key, value in row.items():
                expected = by_baseline[row['baselineId']].get(key)
                self.require(value == ('' if expected is None else str(expected)), f'{row["baselineId"]}: CSV/JSON recovery mismatch in {key}')
        return {'baselineRowsVerified': len(rows), 'dispositions': dict(dispositions)}

    def provenance(self):
        generated = 0
        indices = []
        by_sha = collections.defaultdict(list)
        for row in self.docs:
            if row.get('sha256'):
                by_sha[row['sha256'].lower()].append(row)
            if row.get('generatedReport'):
                generated += 1
                self.require(row.get('sourceDataSha256') == DATA_SHA, f'{row["id"]}: generated PDF is not tied to immutable source data SHA')
                self.require(row['kind'] in ('statistics', 'topicindex'), f'{row["id"]}: generated PDF masquerades as original document kind')
                text = ' '.join(str(row.get(k, '')) for k in ('provenance', 'provenanceEn', 'note'))
                self.require(bool(re.search(r'不是|非官方|非原|not\b|non.official', text, re.I)), f'{row["id"]}: generated provenance lacks nonofficial/original disclaimer')
            if row['kind'] == 'topicindex':
                indices.append(row)
                self.require(row.get('generatedReport') is True and row['status'] == 'saved' and bool(row.get('topic')),
                             f'{row["id"]}: topic index lacks generated flag/topic/saved status')
                self.require(row.get('documentVariant', '').lower().startswith('hub'), f'{row["id"]}: topic index lacks generated document variant')
                text = ' '.join(str(row.get(k, '')) for k in ('provenance', 'provenanceEn', 'note'))
                self.require(bool(re.search(r'不含|不包含|不是原|非原|not.*(?:original|full)|does not contain', text, re.I)),
                             f'{row["id"]}: topic index could be mistaken for source full-text topic collection')
            if row.get('fallbackSavedId'):
                target = next((r for r in self.docs if r['id'] == row['fallbackSavedId']), None)
                self.require(target is not None and self.student(target) and not self.student(row), f'{row["id"]}: invalid fallback linkage')
                self.require(bool(row.get('fallbackNote')), f'{row["id"]}: fallback has no explicit original-missing note')
            if row.get('extractedM2'):
                self.require(row['subject'] == 'm2' and not row.get('mixedM1M2') and bool(row.get('sourcePages')),
                             f'{row["id"]}: M2 excerpt not separately scoped/provenanced')
        topic_file = self.work / 'source/generated-topic-index-records.json'
        self.require(topic_file.is_file(), 'Final generated-topic-index record file is missing')
        source_indices = self.load(topic_file)
        self.require(bool(source_indices) and bool(indices), 'Generated topic-index PDFs not merged into release')
        for row in source_indices:
            self.require(any(r['kind'] == 'topicindex' and r.get('topic') == row.get('topic') and r['sourceLanguage'] == row['sourceLanguage'] for r in by_sha[row['sha256'].lower()]),
                         f'{row.get("id")}: generated topic index absent/stale in final manifest')
            self.pdf(row, f'generated topic index {row.get("id")}')
        partials = [r for r in self.docs if r['subject'] == 'compulsory' and r['year'] == '2026' and r['kind'] == 'paper2' and r['sourceLanguage'] == 'zh' and r.get('partialDocument')]
        self.require(len(partials) == 1, '2026 Chinese P2 must retain the single genuine partial scan record')
        partial = partials[0]
        self.require(partial['status'] == 'saved' and partial['sha256'].lower() == PARTIAL_SHA and partial.get('documentVariant') == 'questionPaperPartial',
                     '2026 Chinese P2 partial scan SHA/variant/status changed or cover fabricated')
        from pypdf import PdfReader
        reader = PdfReader(partial['path'])
        self.require(len(reader.pages) == partial.get('pages') == 14, '2026 Chinese P2 partial scan must remain original 14 pages, no fabricated cover')
        text = ' '.join(str(partial.get(k, '')) for k in ('edition', 'provenance', 'provenanceEn', 'note'))
        self.require(bool(re.search(r'缺封面|cover.*missing|missing.*cover', text, re.I)), '2026 Chinese P2 missing-cover warning absent')
        missing_full = [r for r in self.docs if r['subject'] == 'compulsory' and r['year'] == '2026' and r['kind'] == 'paper2' and r['sourceLanguage'] == 'zh' and r['status'] == 'unavailable' and not r.get('partialDocument')]
        self.require(bool(missing_full), 'Partial 2026 Chinese P2 incorrectly removed full-original missing record')
        return {'generatedPDFRecords': generated, 'topicIndexRecords': len(indices), 'partialChinese2026P2Pages': 14,
                'partialChinese2026P2OriginalSha256': PARTIAL_SHA, 'missingFullRecordCoexists': True}

    def sources(self):
        command = ['git', '-C', str(self.root), 'ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', 'client', 'scripts', 'public']
        result = subprocess.run(command, capture_output=True, check=True)
        paths = {self.root / name.decode() for name in result.stdout.split(b'\0') if name}
        for directory in (self.root / 'client/public', self.root / 'public'):
            if directory.is_dir():
                paths.update(p for p in directory.rglob('*') if p.is_file())
        count = 0
        for path in sorted(paths):
            if not path.is_file():
                continue  # Deleted Git-tracked file is not a publication artifact.
            self.require(path.suffix.lower() not in ('.pdf', '.zip', '.pem', '.p12', '.pfx'),
                         f'{self.rel(path)}: plaintext PDF/archive/private-key artifact in release sources')
            with path.open('rb') as stream:
                raw = stream.read()
            self.require(not raw.startswith(b'%PDF'), f'{self.rel(path)}: plaintext PDF disguised as another extension')
            if path.suffix.lower() in ('.pyc', '.woff', '.woff2', '.ttf', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.ico', '.mp4'):
                for name, secret in self.known_secrets:
                    self.require(secret not in raw, f'{self.rel(path)}: runtime credential in binary source ({name}; value redacted)')
            else:
                self.safe_text(raw, self.rel(path), public=False)
            count += 1
        return {'trackedAndToBeAddedSourceFilesScanned': count, 'runtimeCredentialValuesAvailable': len(self.known_secrets),
                'scope': 'git cached + unignored untracked client/scripts/public; all public static files'}

    def decode64(self, value, size, label):
        try:
            raw = base64.b64decode(value, validate=True)
        except Exception:
            raise InvalidRelease(f'{label}: invalid base64') from None
        self.require(len(raw) == size, f'{label}: wrong decoded byte length expected={size} actual={len(raw)}')
        return raw

    def vault(self):
        self.require(bool(self.active), 'No active student PDF set available')
        config = self.load(self.root / 'client/src/data/pastPaperVault.json')
        state = self.load(self.work / 'vault-build-state.json')
        self.require(set(config) == {'salt', 'iterations', 'catalogUrl', 'catalogIv'}, 'Unexpected vault public configuration keys')
        self.require(config['salt'] == state['salt'], 'Public config/state PBKDF2 salt mismatch')
        salt = self.decode64(config['salt'], 32, 'PBKDF2 salt')
        self.require(config['iterations'] == 600000, 'Vault PBKDF2-SHA256 iteration count changed')
        ivs = {}
        locations = {}
        urls = {}
        def register(iv, owner):
            self.decode64(iv, 12, f'{owner}: AES-GCM IV')
            self.require(iv not in ivs or ivs[iv] == owner, f'AES-GCM IV reused between different encrypted artifacts: {ivs.get(iv)} and {owner}')
            ivs[iv] = owner
        register(state['keyCheck']['iv'], 'key-check')
        register(config['catalogIv'], 'active-catalogue')
        for sha, asset in state['files'].items():
            self.require(bool(HEX_SHA.fullmatch(sha)), 'Invalid vault state SHA key')
            register(asset['iv'], 'PDF ' + sha)
            if asset.get('local'):
                self.require(asset['local'] not in locations, f'{sha}: different raw SHA keys reuse local ciphertext file')
                locations[asset['local']] = sha
            if asset.get('url'):
                self.require(asset['url'] not in urls, f'{sha}: different raw SHA keys reuse encrypted URL')
                urls[asset['url']] = sha
        catalogue_files = list((self.work / 'encrypted').glob('catalogue-*.bin'))
        self.require(bool(catalogue_files), 'No local encrypted catalogue files available')
        def stamp(path):
            match = re.fullmatch(r'catalogue-(\d+)\.bin', path.name)
            return int(match.group(1)) if match else -1
        latest = max(catalogue_files, key=stamp)
        url_name = unquote(Path(urlsplit(config['catalogUrl']).path).name)
        self.require(urlsplit(config['catalogUrl']).scheme == 'https', 'Active catalogue URL is not HTTPS')
        self.require(bool(re.fullmatch(re.escape(latest.stem) + r'(?:_[A-Za-z0-9_-]+)?\.bin', url_name)),
                     f'Public config catalogUrl does not refer to latest timestamp-sorted local catalogue ({latest.name})')
        for sha in self.active:
            asset = state['files'].get(sha)
            self.require(asset is not None and asset.get('url') and asset.get('local'), f'{sha}: active PDF missing uploaded/local encrypted state')
            self.require(urlsplit(asset['url']).scheme == 'https' and Path(urlsplit(asset['url']).path).suffix == '.bin',
                         f'{sha}: active encrypted PDF URL is not HTTPS .bin')
            local = Path(asset['local'])
            self.require(local.is_file(), f'{sha}: active cached ciphertext missing')
            self.require(local.resolve().parent == (self.work / 'encrypted').resolve(), f'{sha}: active cache is outside encrypted directory')
            remote_name = unquote(Path(urlsplit(asset['url']).path).name)
            self.require(bool(re.fullmatch(re.escape(local.stem) + r'(?:_[A-Za-z0-9_-]+)?\.bin', remote_name)),
                         f'{sha}: encrypted URL filename differs from exact cached ciphertext filename')
        password = os.environ.get('PAST_PAPER_PASSWORD')
        self.require(bool(password), 'Authenticated local vault validation requires runtime PAST_PAPER_PASSWORD; no secret value logged')
        from cryptography.exceptions import InvalidTag
        from cryptography.hazmat.primitives.ciphers.aead import AESGCM
        key = hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), salt, config['iterations'], dklen=32)
        cipher = AESGCM(key)
        def decrypt(raw, iv, label):
            self.require(len(raw) >= 16, f'{label}: ciphertext missing AES-GCM authentication tag')
            try:
                return cipher.decrypt(self.decode64(iv, 12, label), raw, None)
            except InvalidTag:
                raise InvalidRelease(f'{label}: AES-GCM authentication failed (wrong runtime password/IV or changed ciphertext)') from None
        check = decrypt(base64.b64decode(state['keyCheck']['body'], validate=True), state['keyCheck']['iv'], 'vault key-check')
        self.require(check == b'DSE-vault-build-check', 'Vault key-check plaintext mismatch')
        raw_catalogue = decrypt(latest.read_bytes(), config['catalogIv'], 'latest active catalogue')
        self.safe_text(raw_catalogue, 'decrypted active catalogue', public=True)
        try:
            catalogue = json.loads(raw_catalogue)
        except ValueError:
            raise InvalidRelease('Decrypted active catalogue is not JSON') from None
        self.safe_json(catalogue, 'decrypted active catalogue')
        cat_docs = catalogue['documents']
        cat_by_id = {r['id']: r for r in cat_docs}
        self.require(len(cat_docs) == len(self.public_docs) == len(cat_by_id), 'Decrypted catalogue count/unique IDs differ from final portable manifest')
        self.require(set(cat_by_id) == {r['id'] for r in self.public_docs}, 'Decrypted catalogue stale/different record IDs')
        active_urls = set()
        for portable in self.public_docs:
            row = cat_by_id[portable['id']]
            expected = dict(portable)
            if row.get('status') == 'saved':
                self.require(self.student(row), f'{row["id"]}: active encrypted catalogue offers teacher/M1/mixed content')
                asset = state['files'].get(row.get('sha256', '').lower())
                self.require(asset is not None, f'{row["id"]}: active catalogue references unknown encrypted SHA')
                expected.update(encryptedUrl=asset['url'], iv=asset['iv'])
                active_urls.add(asset['url'])
            else:
                self.require('encryptedUrl' not in row and 'iv' not in row, f'{row["id"]}: private/source-only record has active ciphertext')
            self.require(row == expected, f'{row["id"]}: decrypted catalogue metadata/URL/IV differs from final portable manifest and exact saved state')
            self.safe_json(row, f'active catalogue {row["id"]}', allowed=self.packaging.PUBLIC_FIELDS | {'encryptedUrl', 'iv'})
        teacher_urls = {asset['url'] for sha, asset in state['files'].items() if sha in self.private and asset.get('url')}
        self.require(not active_urls & teacher_urls, 'Teacher ciphertext present in active student catalogue')
        encrypted_hashes = set()
        total_bytes = 0
        for index, (sha, row) in enumerate(sorted(self.active.items()), 1):
            asset = state['files'][sha]
            local = Path(asset['local'])
            raw = decrypt(local.read_bytes(), asset['iv'], 'encrypted PDF ' + sha)
            actual = hashlib.sha256(raw).hexdigest()
            self.require(raw.startswith(b'%PDF-') and actual == sha and actual == self.sha(Path(row['path'])),
                         f'{sha}: locally decrypted PDF is not exact hashed saved original; actual={actual}')
            self.require(len(raw) == row['bytes'], f'{sha}: decrypted saved PDF byte-count mismatch')
            encrypted_sha = self.sha(local)
            self.require(encrypted_sha not in encrypted_hashes, f'{sha}: different PDFs have identical cached encrypted bytes')
            encrypted_hashes.add(encrypted_sha)
            total_bytes += len(raw)
            if index % 50 == 0:
                print(f'  Authenticated local PDF decrypts {index}/{len(self.active)}', flush=True)
        return {'activeCatalogFile': latest.name, 'activeCatalogCiphertextSha256': self.sha(latest),
                'activeCatalogPlaintextSha256': hashlib.sha256(raw_catalogue).hexdigest(),
                'activeEncryptedPDFsAuthenticated': len(self.active), 'decryptedPDFBytesChecked': total_bytes,
                'distinctStateIVsIncludingKeyCheckAndActiveCatalogue': len(ivs), 'historicalStateFiles': len(state['files']),
                'noTeacherCiphertextInActiveCatalogue': True, 'networkRequests': 0}

    def build(self):
        public = self.root / 'dist/public'
        self.require((public / 'index.html').is_file(), 'Frontend dist/public/index.html missing; build release before final validation')
        config = self.load(self.root / 'client/src/data/pastPaperVault.json')
        files = [p for p in public.rglob('*') if p.is_file()]
        bundle_text = []
        for path in files:
            raw = path.read_bytes()
            self.require(path.suffix.lower() not in ('.pdf', '.zip', '.pem', '.p12', '.pfx'), f'{self.rel(path)}: plaintext PDF/archive/credentials in build public output')
            self.require(not raw.startswith(b'%PDF'), f'{self.rel(path)}: disguised plaintext PDF in public build output')
            if path.suffix.lower() in ('.js', '.json', '.html', '.txt', '.css', '.map', '.md', '.csv'):
                self.safe_text(raw, self.rel(path), public=False)
                # Build sources and maps may legitimately contain local tool paths;
                # public release metadata itself is checked more strictly above.
                if path.suffix == '.js':
                    bundle_text.append(raw.decode('utf-8', errors='replace'))
                self.require(not LOCAL.search(raw.decode('utf-8', errors='replace')), f'{self.rel(path)}: local acquisition/build path leaked into public output')
            else:
                for name, secret in self.known_secrets:
                    self.require(secret not in raw, f'{self.rel(path)}: runtime credential in public binary ({name}; value redacted)')
        joined = '\n'.join(bundle_text)
        for field in ('catalogUrl', 'catalogIv', 'salt'):
            self.require(config[field] in joined, f'Built frontend has stale/missing active vault {field}')
        number = r'\d+(?:\.\d+)?(?:[eE][+-]?\d+)?'
        tokens = re.findall(r'''["']?iterations["']?\s*:\s*(''' + number + r'''|[A-Za-z_$][\w$]*)''', joined)
        iteration_values = []
        for token in tokens:
            if re.fullmatch(number, token):
                iteration_values.append(float(token))
            else:
                assignments = re.findall(r'(?<![\w$])' + re.escape(token) + r'\s*=\s*(' + number + r')\b', joined)
                iteration_values.extend(float(value) for value in assignments)
        self.require(config['iterations'] in iteration_values, 'Built frontend missing current PBKDF2 iterations')
        config_time = (self.root / 'client/src/data/pastPaperVault.json').stat().st_mtime_ns
        latest_source = max(p.stat().st_mtime_ns for p in (self.root / 'client/src').rglob('*') if p.is_file())
        newest_bundle = max(p.stat().st_mtime_ns for p in files if p.suffix == '.js')
        self.require(newest_bundle >= max(config_time, latest_source), 'Frontend build predates current client/vault changes; rebuild before final validation')
        return {'publicBuildFilesScanned': len(files), 'activeVaultConfigPresentInBundle': True, 'buildFreshRelativeToClient': True}

    def unchanged(self):
        for path, expected in self.snapshots.items():
            self.require(hashlib.sha256(path.read_bytes()).hexdigest() == expected,
                         f'{self.rel(path)}: artifact changed during validation; rerun after finalization finishes')
        for path, (size, mtime, _) in self.hash_cache.items():
            stat = path.stat()
            self.require((stat.st_size, stat.st_mtime_ns) == (size, mtime),
                         f'{self.rel(path)}: checked bytes changed during validation')
        return {'jsonAndUserDataSnapshotsStable': len(self.snapshots), 'hashedLocalFilesStable': len(self.hash_cache)}

    def run(self):
        started = time.time()
        stages = [('manifest_and_immutable_user_data', self.metadata), ('saved_original_pdf_bytes_and_restrictions', self.files),
                  ('content_language_audit_applied', self.language_audit), ('portable_exports_no_private_data_or_credentials', self.exports),
                  ('six_student_zips_and_private_teacher_zip', self.archives), ('all_382_recovery_rows', self.recovery),
                  ('generated_and_partial_document_provenance', self.provenance), ('git_tracked_and_to_be_added_source_security', self.sources),
                  ('active_vault_local_aes_gcm_authentication', self.vault)]
        for name, callback in stages:
            self.check(name, callback)
        if self.args.skip_build:
            self.checks.append({'name': 'built_public_output', 'status': 'skipped', 'evidence': '--skip-build: pre-build checks only; NOT final release approval'})
            print('SKIP built_public_output (--skip-build; not a final release pass)', flush=True)
        else:
            self.check('built_public_output', self.build)
        self.check('artifacts_unchanged_during_validation', self.unchanged)
        failures = sum(r['status'] == 'fail' for r in self.checks)
        final_pass = failures == 0 and not self.args.skip_build
        report = {'schemaVersion': 1, 'validator': 'validate_paper_release.py',
                  'checkedAt': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
                  'readOnlyExceptThisReport': True, 'networkRequests': 0,
                  'finalReleasePass': final_pass, 'checksPass': failures == 0,
                  'mode': 'pre-build' if self.args.skip_build else 'final-release',
                  'checks': self.checks, 'failedChecks': failures, 'elapsedSeconds': round(time.time() - started, 3)}
        self.report_path.parent.mkdir(parents=True, exist_ok=True)
        self.report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
        print(f'{"FINAL PASS" if final_pass else "CHECKS PASS (pre-build only)" if failures == 0 else "FAILED"}: {len(self.checks) - failures} nonfailed checks; {failures} failed. Report: {self.report_path}', flush=True)
        return 0 if failures == 0 else 1


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--root', type=Path, default=ROOT, help='Application root (default: parent of scripts directory)')
    parser.add_argument('--work', type=Path, default=DEFAULT_WORK, help='Private packaging work directory')
    parser.add_argument('--skip-build', action='store_true', help='Skip dist/public freshness/security checks; not final release approval')
    args = parser.parse_args()
    try:
        return Validator(args).run()
    except Exception as exc:
        # Do not emit raw tracebacks or credential-bearing exception strings.
        evidence = str(exc) if isinstance(exc, InvalidRelease) else f'Validator setup failed: {type(exc).__name__}'
        print(f'FAILED: {evidence}', file=sys.stderr)
        report_path = args.work / 'source/release-validation.json'
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.write_text(json.dumps({'schemaVersion': 1, 'finalReleasePass': False, 'checksPass': False,
                                          'failedChecks': 1, 'checks': [{'name': 'setup', 'status': 'fail', 'evidence': evidence}]}, indent=2) + '\n')
        return 1


if __name__ == '__main__':
    sys.exit(main())
