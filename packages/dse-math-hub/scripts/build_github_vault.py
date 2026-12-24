#!/usr/bin/env python3
"""Build/upload the student ciphertext vault to GitHub Releases, without publishing originals.

Runtime: PAST_PAPER_PASSWORD; GH_TOKEN or authenticated gh. Private build data stays
outside Git. --activate updates the public browser crypto config only after upload.
"""
from __future__ import annotations
import argparse
import base64
import concurrent.futures
import hashlib
import json
import os
from pathlib import Path
import subprocess
import threading
import time
from urllib.parse import quote

import requests
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from cryptography.hazmat.primitives import hashes

ROOT = Path(__file__).resolve().parents[1]
ITERATIONS = 600000


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open('rb') as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b''):
            digest.update(chunk)
    return digest.hexdigest()


def atomic_json(path: Path, obj: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix(path.suffix + '.tmp')
    temp.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + '\n')
    temp.replace(path)


def build(work: Path, repo: str, tag: str, verify: bool) -> dict:
    password = os.environ.get('PAST_PAPER_PASSWORD')
    if not password:
        raise RuntimeError('PAST_PAPER_PASSWORD is required at runtime; never commit it.')
    state_path = work / 'vault-build-state.json'
    state = json.loads(state_path.read_text())
    salt = base64.b64decode(state['salt'], validate=True)
    key = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=salt, iterations=ITERATIONS).derive(password.encode())
    aes = AESGCM(key)
    check = state.get('keyCheck')
    if not check or aes.decrypt(base64.b64decode(check['iv']), base64.b64decode(check['body']), None) != b'DSE-vault-build-check':
        raise RuntimeError('Wrong vault password; refusing to overwrite the existing vault.')
    internal = json.loads((work / 'library-manifest.json').read_text())
    portable = json.loads((work / 'deliverables/DSE-Maths-library-manifest.json').read_text())
    lookup = {doc['id']: doc for doc in internal['documents']}
    if len(lookup) != len(portable['documents']):
        raise RuntimeError('Portable catalogue is stale.')
    assets: dict[str, dict] = {}
    cipher_dir = work / 'encrypted'
    cipher_dir.mkdir(exist_ok=True)
    for doc in portable['documents']:
        source = lookup.get(doc['id'])
        if not source or source.get('status') != doc.get('status') or source.get('sha256') != doc.get('sha256'):
            raise RuntimeError('Portable catalogue does not match the private source.')
        if doc.get('status') != 'saved':
            continue
        plain_sha = doc['sha256']
        entry = state['files'].get(plain_sha)
        if not entry or not Path(entry['local']).is_file():
            original = Path(source['path'])
            if sha256(original) != plain_sha:
                raise RuntimeError('Original PDF checksum mismatch.')
            iv = os.urandom(12)
            target = cipher_dir / f'{plain_sha[:24]}.bin'
            target.write_bytes(aes.encrypt(iv, original.read_bytes(), None))
            entry = {'iv': base64.b64encode(iv).decode(), 'local': str(target)}
            state['files'][plain_sha] = entry
            atomic_json(state_path, state)
        target = Path(entry['local'])
        cipher_sha = sha256(target)
        name = f'pdf-{cipher_sha}.bin'
        if verify and name not in assets:
            raw = aes.decrypt(base64.b64decode(entry['iv']), target.read_bytes(), None)
            if not raw.startswith(b'%PDF') or hashlib.sha256(raw).hexdigest() != plain_sha:
                raise RuntimeError('Decrypted PDF does not match the original.')
        assets[name] = {
            'name': name, 'github_url': f'https://github.com/{repo}/releases/download/{tag}/{name}',
            'cipher_sha256': cipher_sha, 'bytes': target.stat().st_size, 'local': str(target),
        }
        doc['encryptedUrl'] = f'/api/cipher?asset={name}'
        doc['iv'] = entry['iv']
    # The protected catalogue must not accidentally acquire secrets or private local fields.
    # originalFileUrl is a previously audited public provenance URL, not a local acquisition path.
    forbidden = {'path', 'metadata', 'driveId', 'section', 'evidencePath', 'privateCopyPath'}
    for doc in portable['documents']:
        if forbidden.intersection(doc):
            raise RuntimeError('Unsafe field in portable catalogue.')
    plaintext = json.dumps(portable, ensure_ascii=False, separators=(',', ':')).encode()
    portable_sha = hashlib.sha256(plaintext).hexdigest()
    cache_path = work / 'source/github-catalogue-cache.json'
    cache = json.loads(cache_path.read_text()) if cache_path.exists() else {}
    if cache.get('plaintext_sha256') == portable_sha and Path(cache.get('local', '/not-found')).is_file():
        target = Path(cache['local'])
        catalog_iv = cache['iv']
    else:
        iv = os.urandom(12)
        encrypted = aes.encrypt(iv, plaintext, None)
        target = cipher_dir / f'github-catalogue-{hashlib.sha256(encrypted).hexdigest()}.bin'
        target.write_bytes(encrypted)
        catalog_iv = base64.b64encode(iv).decode()
        atomic_json(cache_path, {'plaintext_sha256': portable_sha, 'local': str(target), 'iv': catalog_iv})
    cipher_sha = sha256(target)
    name = f'catalogue-{cipher_sha}.bin'
    assets[name] = {'name': name, 'github_url': f'https://github.com/{repo}/releases/download/{tag}/{name}',
                    'cipher_sha256': cipher_sha, 'bytes': target.stat().st_size, 'local': str(target)}
    config = {'salt': state['salt'], 'iterations': ITERATIONS, 'catalogUrl': f'/api/cipher?asset={name}', 'catalogIv': catalog_iv}
    result = {'repository': repo, 'tag': tag, 'documents': len(portable['documents']),
              'student_pdf_count': len(assets) - 1, 'vault_config': config, 'assets': list(assets.values())}
    atomic_json(work / 'source/github-vault-plan.json', result)
    atomic_json(work / 'source/migration-asset-index.json', {
        'version': 1, 'vault_config': config,
        'assets': [{k: a[k] for k in ('name', 'github_url', 'cipher_sha256', 'bytes')} for a in assets.values()],
    })
    return result


class GitHub:
    def __init__(self, repo: str, tag: str):
        self.repo, self.tag = repo, tag
        token = os.environ.get('GH_TOKEN') or subprocess.check_output(['gh', 'auth', 'token'], text=True).strip()
        self.headers = {'Authorization': f'Bearer {token}', 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28'}
        self.write_lock = threading.Lock()
        self.last_write = 0.0
        releases = self.get(f'https://api.github.com/repos/{repo}/releases?per_page=100').json()
        release = next((r for r in releases if r['tag_name'] == tag), None)
        if release is None:
            raise RuntimeError('Create the named GitHub Release draft first.')
        self.release = release
        self.upload_url = release['upload_url'].split('{', 1)[0]
        self.existing = {}
        page = 1
        while True:
            rows = self.get(f'https://api.github.com/repos/{repo}/releases/{release["id"]}/assets?per_page=100&page={page}').json()
            self.existing.update({r['name']: r for r in rows})
            if len(rows) < 100:
                break
            page += 1

    def get(self, url: str) -> requests.Response:
        response = requests.get(url, headers=self.headers, timeout=(20, 90))
        response.raise_for_status()
        return response

    def upload(self, asset: dict) -> dict:
        existing = self.existing.get(asset['name'])
        expected = 'sha256:' + asset['cipher_sha256']
        if existing:
            if existing['size'] != asset['bytes'] or existing.get('digest') != expected or existing.get('state') != 'uploaded':
                raise RuntimeError(f'Existing release asset mismatch: {asset["name"]}; will not overwrite it.')
            return {**asset, 'github_asset_id': existing['id'], 'verified_digest': existing['digest']}
        for attempt in range(4):
            with self.write_lock:
                wait = max(0.0, self.last_write + 1.05 - time.monotonic())
                time.sleep(wait)
                self.last_write = time.monotonic()
            with Path(asset['local']).open('rb') as data:
                response = requests.post(self.upload_url + '?name=' + quote(asset['name']),
                    headers={**self.headers, 'Content-Type': 'application/octet-stream', 'Content-Length': str(asset['bytes'])},
                    data=data, timeout=(30, 360))
            if response.status_code in (502, 503, 504, 429) and attempt < 3:
                time.sleep(min(30, 2 ** (attempt + 2)))
                continue
            response.raise_for_status()
            row = response.json()
            if row['size'] != asset['bytes'] or row.get('digest') != expected:
                raise RuntimeError('GitHub upload digest mismatch.')
            return {**asset, 'github_asset_id': row['id'], 'verified_digest': row['digest']}
        raise RuntimeError('Upload retry limit exceeded.')


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--work', type=Path, default=Path('/home/ubuntu/dse-past-papers'))
    parser.add_argument('--repo', default='kingtmc314/dse-math-hub')
    parser.add_argument('--tag', default='vault-2026-12-07')
    parser.add_argument('--upload', action='store_true')
    parser.add_argument('--verify', action='store_true', help='Decrypt each active ciphertext and compare original SHA256.')
    parser.add_argument('--activate', action='store_true')
    parser.add_argument('--workers', type=int, default=4)
    args = parser.parse_args()
    if args.activate and not args.upload:
        parser.error('--activate requires --upload')
    if not 1 <= args.workers <= 6:
        parser.error('--workers must be 1 through 6')
    plan = build(args.work, args.repo, args.tag, args.verify)
    print(f'Prepared {plan["documents"]} catalogue records, {plan["student_pdf_count"]} unique PDFs and one encrypted catalogue.', flush=True)
    if not args.upload:
        return
    github = GitHub(args.repo, args.tag)
    result_path = args.work / 'source/github-vault-uploaded.json'
    finished = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
        futures = [pool.submit(github.upload, asset) for asset in plan['assets']]
        for future in concurrent.futures.as_completed(futures):
            finished.append(future.result())
            atomic_json(result_path, {**plan, 'assets': finished, 'complete': len(finished) == len(plan['assets'])})
            if len(finished) % 10 == 0 or len(finished) == len(plan['assets']):
                print(f'GitHub verified {len(finished)}/{len(plan["assets"])} ciphertext assets.', flush=True)
    if args.activate:
        atomic_json(ROOT / 'client/src/data/pastPaperVault.json', plan['vault_config'])
    print('Upload complete; every remote ciphertext digest matches. No password, key or original PDF published.', flush=True)


if __name__ == '__main__':
    main()
