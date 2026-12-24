#!/usr/bin/env python3
"""Validate local sources and export a PRIVATE Supabase import bundle (stdlib only)."""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import math
import os
import re
import sys
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

PROJECT_ROOT = Path(__file__).resolve().parents[1]
DATA_PATH = PROJECT_ROOT / "client/src/data/dseData.json"
BASELINE_SHA256 = "22fb6d6bc906d8c5b90dd8dd8a03ffe0dabe3372a9e7474691225a9dfe7e6c5b"
PAPERS = ("paper1", "paper2", "m2")
OBJECT_FIELDS = frozenset((*PAPERS, "paper2_summary", "paper1_topics", "paper2_topics", "m2_topics",
    "paper1_pdfs", "paper2_pdfs", "m2_pdfs", "mathseasy_links", "available_years"))
ARRAY_FIELDS = frozenset(("cutoff", "m2_cutoff", "syllabus"))
DOCUMENT_FIELDS = frozenset("alternativeNote alternativeSavedId articleUrl authorProduced bytes documentVariant edition extractedM2 fallbackNote fallbackSavedId filename generatedReport id kind label language localSaved mime mixedM1M2 note originalDownload originalFileUrl partialDocument provenance provenanceEn recovered resourceId retentionNotice sha256 source sourceClaimedLanguage sourceLanguage sourceName sourceYear status subject topic url verification year".split())
SECRET_KEYS = frozenset(("password", "passphrase", "key", "privatekey", "secret", "token", "accesstoken", "refreshtoken", "servicerolekey", "supabaseservicerolekey", "authorization", "path", "localpath", "privatecopypath", "evidencepath", "driveid", "keycheck"))
SHA_RE = re.compile(r"^[0-9a-f]{64}$")
QUESTION_RE = re.compile(r"^[1-9][0-9]*(?:\([a-z0-9]+\))*$")
ASSET_RE = re.compile(r"^(pdf|catalogue)-[0-9a-f]{64}\.bin$")


class ValidationError(ValueError):
    """Inputs failed the portable, non-secret data contract."""


def _fail(message: str) -> None:
    raise ValidationError(message)


def _no_duplicates(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    result: dict[str, Any] = {}
    for key, value in pairs:
        if key in result:
            _fail("JSON contains a duplicate object key")
        result[key] = value
    return result


def load_json_bytes(raw: bytes) -> Any:
    try:
        return json.loads(raw.decode("utf-8"), object_pairs_hook=_no_duplicates,
            parse_constant=lambda _: _fail("JSON must not contain NaN or Infinity"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ValidationError("Input is not valid UTF-8 JSON") from exc


def load_json(path: Path) -> Any:
    return load_json_bytes(path.read_bytes())


def reject_private_values(value: Any) -> None:
    """Fail closed on acquisition paths / credential fields; never echo their values."""
    if isinstance(value, dict):
        for key, item in value.items():
            normalized = re.sub(r"[^a-z0-9]", "", key.lower())
            if normalized in SECRET_KEYS or any(word in normalized for word in ("password", "passphrase", "privatekey", "servicerole", "secret")):
                _fail("Input contains a forbidden private/credential field")
            reject_private_values(item)
    elif isinstance(value, list):
        for item in value:
            reject_private_values(item)
    elif isinstance(value, str):
        if re.search(r"(?:/home/|/Users/|/tmp/|/var/|file://|(?:^|[\s\"'(])[A-Za-z]:[\\/]|-----BEGIN .*PRIVATE KEY)", value):
            _fail("Input contains a private filesystem path or key material")
        if re.search(r"[?&](?:password|token|secret|key|access_token|api_key)=", value, re.I):
            _fail("Input contains a credential-bearing URL")


def _number(value: Any, context: str, low: float, high: float | None = None) -> None:
    if type(value) not in (int, float) or (type(value) is float and not math.isfinite(value)) or value < low or (high is not None and value > high):
        _fail(f"Invalid numeric metric: {context}")


def validate_statistics(data: Any) -> None:
    if not isinstance(data, dict) or set(data) != OBJECT_FIELDS | ARRAY_FIELDS:
        _fail("Statistics must contain exactly the current 15 root fields")
    reject_private_values(data)
    for field in OBJECT_FIELDS:
        if not isinstance(data[field], dict):
            _fail(f"Statistics {field} must be an object")
    for field in ARRAY_FIELDS:
        if not isinstance(data[field], list) or len(data[field]) > 100000 or any(not isinstance(row, dict) for row in data[field]):
            _fail(f"Statistics {field} must be an array of objects (max 100000)")
    total = 0
    if set(data["available_years"]) != set(PAPERS) or set(data["paper2_summary"]) != set(data["paper2"]):
        _fail("Unexpected available_years/paper2_summary keys")
    for paper in PAPERS:
        years = data[paper]
        if not years or len(years) > 100:
            _fail(f"Statistics {paper} must have 1–100 years")
        if any(not re.fullmatch(r"20[0-9]{2}", year) for year in years):
            _fail(f"Invalid year in {paper}")
        if data["available_years"][paper] != sorted(years):
            _fail(f"available_years disagrees with {paper}")
        for year, rows in years.items():
            if not isinstance(rows, list) or not 1 <= len(rows) <= 10000:
                _fail(f"Invalid question array in {paper}/{year}")
            seen: set[str] = set()
            expected_summary: dict[str, Any] = {}
            for row in rows:
                if not isinstance(row, dict):
                    _fail(f"Question must be an object in {paper}/{year}")
                q = row.get("q")
                if paper == "paper2":
                    if type(q) is not int or q <= 0 or row.get("ans") not in ("A", "B", "C", "D"):
                        _fail(f"Invalid MC question/answer in {year}")
                    for option in "ABCD":
                        _number(row.get(option), f"paper2/{year}/{option}", 0, 100)
                    expected_summary[str(q)] = {"ans": row["ans"], "rate": row[row["ans"]]}
                else:
                    if not isinstance(q, str) or not QUESTION_RE.fullmatch(q):
                        _fail(f"Invalid scored question label in {paper}/{year}")
                    _number(row.get("full"), f"{paper}/{year}/full", 0)
                    if row["full"] <= 0:
                        _fail("Full marks must be positive")
                    _number(row.get("mean"), f"{paper}/{year}/mean", 0, row["full"])
                    _number(row.get("pct"), f"{paper}/{year}/pct", 0, 100)
                if str(q) in seen:
                    _fail(f"Duplicate question in {paper}/{year}")
                seen.add(str(q))
            if paper == "paper2" and data["paper2_summary"][year] != expected_summary:
                _fail(f"paper2_summary disagrees with source rows in {year}")
            total += len(rows)
    if total > 100000:
        _fail("Statistics exceed 100000 questions")


def project_questions(data: dict[str, Any]) -> list[dict[str, Any]]:
    """Mirror RPC projection without normalizing/mutating original rows or topic maps."""
    validate_statistics(data)
    result = []
    for paper in PAPERS:
        for year in sorted(data[paper]):
            for index, row in enumerate(data[paper][year]):
                mc = paper == "paper2"
                result.append({"paper": paper, "year": int(year), "question": str(row["q"]),
                    "source_index": index, "original_row": row,
                    "full": None if mc else row["full"], "mean": None if mc else row["mean"],
                    "pct": row[row["ans"]] if mc else row["pct"],
                    "ans": row["ans"] if mc else None,
                    **{f"{option.lower()}_rate": row[option] if mc else None for option in "ABCD"}})
    return result


def validate_catalogue(catalogue: Any) -> list[dict[str, Any]]:
    if not isinstance(catalogue, dict) or set(catalogue) != {"collectedAt", "documents"} or not isinstance(catalogue["collectedAt"], str):
        _fail("Use the sanitized deliverables catalogue only: collectedAt/documents")
    reject_private_values(catalogue)
    documents = catalogue["documents"]
    if not isinstance(documents, list) or not 1 <= len(documents) <= 100000:
        _fail("Catalogue documents must be a nonempty array (max 100000)")
    seen: set[str] = set()
    result = []
    core = ("id", "subject", "language", "year", "kind", "status")
    for doc in documents:
        if not isinstance(doc, dict) or set(doc) - DOCUMENT_FIELDS:
            _fail("Catalogue document has unknown/private fields; use sanitized catalogue")
        if any(not isinstance(doc.get(key), str) or not doc[key] for key in core):
            _fail("Catalogue core fields must be nonempty strings")
        if doc["id"] in seen:
            _fail("Catalogue document IDs must be unique")
        seen.add(doc["id"])
        if "sha256" in doc and (not isinstance(doc["sha256"], str) or not SHA_RE.fullmatch(doc["sha256"])):
            _fail("Invalid catalogue content SHA-256")
        if "bytes" in doc and (type(doc["bytes"]) is not int or doc["bytes"] < 0):
            _fail("Invalid catalogue byte count")
        if doc["status"] == "saved" and "sha256" not in doc:
            _fail("Saved document requires its existing source SHA-256")
        result.append({**{key: doc[key] for key in core}, "metadata": doc})
    return result


def _base64(value: Any, context: str, sizes: tuple[int, ...]) -> None:
    if not isinstance(value, str):
        _fail(f"{context} must be base64")
    try:
        raw = base64.b64decode(value, validate=True)
    except (ValueError, TypeError) as exc:
        raise ValidationError(f"{context} must be valid base64") from exc
    if len(raw) not in sizes or base64.b64encode(raw).decode("ascii") != value:
        _fail(f"Invalid {context} byte length/encoding")


def validate_asset_index(index: Any, *, require_complete: bool = True) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    allowed = {"version", "repository", "tag", "documents", "student_pdf_count", "vault_config", "assets", "complete"}
    if not isinstance(index, dict) or set(index) - allowed or not {"vault_config", "assets"} <= set(index):
        _fail("Asset index has unknown fields or is missing vault_config/assets")
    if "version" in index and (type(index["version"]) is not int or index["version"] != 1):
        _fail("Unsupported asset index version")
    clean_v1 = set(index) == {"version", "vault_config", "assets"} and index.get("version") == 1
    if require_complete and not clean_v1 and index.get("complete") is not True:
        _fail("Activation requires github-vault-uploaded.json complete=true; a plan is dry-run only")
    if "complete" in index and type(index["complete"]) is not bool:
        _fail("Asset index complete must be a boolean")
    # Parent acquisition metadata (documents/local) is NEVER copied to exported rows.
    # Only the explicit asset/config allowlist below crosses this boundary.
    config = index["vault_config"]
    if not isinstance(config, dict) or set(config) != {"salt", "iterations", "catalogIv", "catalogUrl"}:
        _fail("Vault config permits salt/iterations/catalogIv/catalogUrl only")
    reject_private_values(config)
    _base64(config["salt"], "salt", tuple(range(16, 65)))
    _base64(config["catalogIv"], "catalogIv", (12,))
    if type(config["iterations"]) is not int or config["iterations"] != 600000:
        _fail("iterations must be exactly 600000 to match the existing vault runtime")
    url = config["catalogUrl"]
    if not isinstance(url, str) or not re.fullmatch(r"/api/cipher\?asset=catalogue-[0-9a-f]{64}\.bin", url):
        _fail("catalogUrl must be /api/cipher?asset=catalogue-<cipher SHA-256>.bin only")
    assets = index["assets"]
    if not isinstance(assets, list) or not 1 <= len(assets) <= 100000:
        _fail("Asset index requires 1–100000 ciphertext assets")
    names: set[str] = set()
    public_assets = []
    public_keys = {"name", "github_url", "cipher_sha256", "bytes"}
    for asset in assets:
        if not isinstance(asset, dict) or set(asset) - (public_keys | {"local", "github_asset_id", "verified_digest"}) or not public_keys <= set(asset):
            _fail("Asset has unknown fields or missing public ciphertext fields")
        public = {key: asset[key] for key in ("name", "github_url", "cipher_sha256", "bytes")}
        reject_private_values(public)
        name, sha = asset["name"], asset["cipher_sha256"]
        if not isinstance(name, str) or not ASSET_RE.fullmatch(name) or name in names:
            _fail("Asset names must be unique pdf-/catalogue-<cipher SHA-256>.bin identifiers")
        names.add(name)
        if not isinstance(sha, str) or not SHA_RE.fullmatch(sha) or name.split("-", 1)[1] != sha + ".bin":
            _fail("Asset name must match its ciphertext SHA-256, never plaintext SHA-256")
        if "verified_digest" in asset and asset["verified_digest"] not in (sha, "sha256:" + sha):
            _fail("GitHub verified digest does not match ciphertext SHA-256")
        if type(asset["bytes"]) is not int or asset["bytes"] < 16:
            _fail("Ciphertext must include at least its 16-byte GCM tag")
        if not isinstance(asset["github_url"], str):
            _fail("Ciphertext requires a GitHub URL")
        location = urlsplit(asset["github_url"])
        if (location.scheme != "https" or location.netloc not in ("github.com", "raw.githubusercontent.com")
            or location.query or location.fragment or location.path.rsplit("/", 1)[-1] != name):
            _fail("github_url must identify the same opaque .bin on GitHub, without credentials/query")
        public_assets.append(public)
    catalog_name = url.split("=", 1)[1]
    if catalog_name not in names or sum(name.startswith("catalogue-") for name in names) != 1:
        _fail("Asset index must contain exactly its one referenced encrypted catalogue")
    if "student_pdf_count" in index:
        count = index["student_pdf_count"]
        if type(count) is not int or count != sum(name.startswith("pdf-") for name in names):
            _fail("student_pdf_count disagrees with ciphertext assets")
    return {"id": "current", "config": config}, public_assets


def compact(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def sql_json(value: Any) -> str:
    text = compact(value)
    tag = "hub_payload"
    while f"${tag}$" in text:
        tag += "_"
    return f"${tag}${text}${tag}$::jsonb"


def render_seed_sql(bundle: dict[str, Any]) -> str:
    statements = ["-- PRIVATE: sanitized catalogue metadata. Never commit this generated seed.", "BEGIN;"]
    stats = bundle["statistics"]
    statements.append(f"SELECT public.hub_replace_statistics({sql_json(stats['data'])}, '{stats['sha256']}') LIMIT 1;")
    resources = bundle.get("resources")
    if resources is not None:
        statements.append("INSERT INTO public.hub_resources (id, subject, language, year, kind, status, metadata)\n"
            "SELECT id, subject, language, year, kind, status, metadata\n"
            f"FROM jsonb_to_recordset({sql_json(resources)}) AS r(id text, subject text, language text, year text, kind text, status text, metadata jsonb)\n"
            f"LIMIT {len(resources)}\nON CONFLICT (id) DO UPDATE SET subject=EXCLUDED.subject, language=EXCLUDED.language, year=EXCLUDED.year, kind=EXCLUDED.kind, status=EXCLUDED.status, metadata=EXCLUDED.metadata;")
    config = bundle.get("vault_config")
    if config is not None:
        statements.append("INSERT INTO public.hub_vault_config (id, config, updated_at)\n"
            f"SELECT 'current', {sql_json(config['config'])}, now() LIMIT 1\n"
            "ON CONFLICT (id) DO UPDATE SET config=EXCLUDED.config, updated_at=EXCLUDED.updated_at;")
    assets = bundle.get("assets")
    if assets is not None:
        statements.append("INSERT INTO public.hub_assets (name, github_url, cipher_sha256, bytes)\n"
            "SELECT name, github_url, cipher_sha256, bytes\n"
            f"FROM jsonb_to_recordset({sql_json(assets)}) AS a(name text, github_url text, cipher_sha256 text, bytes bigint)\n"
            f"LIMIT {len(assets)}\nON CONFLICT (name) DO UPDATE SET github_url=EXCLUDED.github_url, cipher_sha256=EXCLUDED.cipher_sha256, bytes=EXCLUDED.bytes;")
    return "\n\n".join(statements + ["COMMIT;"]) + "\n"


def build_bundle(data_path: Path, catalogue_path: Path | None = None,
                 asset_index_path: Path | None = None, expected_sha256: str | None = None,
                 *, require_complete: bool = True) -> dict[str, Any]:
    raw = data_path.read_bytes()
    sha = hashlib.sha256(raw).hexdigest()
    if expected_sha256 is not None and (not SHA_RE.fullmatch(expected_sha256) or sha != expected_sha256):
        _fail("Statistics source-byte SHA-256 does not match --expect-sha256")
    data = load_json_bytes(raw)
    questions = project_questions(data)
    bundle: dict[str, Any] = {"statistics": {"id": "current", "data": data, "sha256": sha},
        "question_performance": questions}
    if catalogue_path is not None:
        bundle["resources"] = validate_catalogue(load_json(catalogue_path))
    if asset_index_path is not None:
        bundle["vault_config"], bundle["assets"] = validate_asset_index(load_json(asset_index_path), require_complete=require_complete)
        if "resources" in bundle:
            saved_count = len({row["metadata"]["sha256"] for row in bundle["resources"] if row["status"] == "saved"})
            if saved_count != sum(asset["name"].startswith("pdf-") for asset in bundle["assets"]):
                _fail("Ciphertext PDF count differs from sanitized catalogue saved unique PDF count")
    return bundle


def bundle_summary(bundle: dict[str, Any]) -> dict[str, Any]:
    return {"sha256": bundle["statistics"]["sha256"], "questions": len(bundle["question_performance"]),
        "questions_by_paper": {paper: sum(row["paper"] == paper for row in bundle["question_performance"]) for paper in PAPERS},
        "resources": len(bundle.get("resources", [])),
        "saved_unique_pdfs": len({row["metadata"]["sha256"] for row in bundle.get("resources", []) if row["status"] == "saved"}),
        "ciphertext_assets": len(bundle.get("assets", [])), "has_vault_config": "vault_config" in bundle}


def export_bundle(bundle: dict[str, Any], output_dir: Path, raw_statistics: bytes) -> None:
    resolved = output_dir.resolve()
    if resolved == PROJECT_ROOT or PROJECT_ROOT in resolved.parents:
        _fail("Export output must be OUTSIDE the Git repository (private directory only)")
    if output_dir.is_symlink():
        _fail("Export directory must not be a symlink")
    os.umask(0o077)
    output_dir.mkdir(parents=True, mode=0o700, exist_ok=True)
    output_dir.chmod(0o700)
    artifacts = {f"hub_{key}.json": (compact(value) + "\n").encode("utf-8") for key, value in bundle.items()}
    artifacts.update({"dseData.source.json": raw_statistics,
        "seed.private.sql": render_seed_sql(bundle).encode("utf-8"),
        "summary.json": (json.dumps(bundle_summary(bundle), ensure_ascii=False, indent=2) + "\n").encode("utf-8")})
    for name, content in artifacts.items():
        target = output_dir / name
        if target.is_symlink():
            _fail("Refusing to overwrite a symlink in private export")
        target.write_bytes(content)
        target.chmod(0o600)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=DATA_PATH)
    parser.add_argument("--catalogue", type=Path, required=True, help="Sanitized deliverables catalogue, NOT raw library-manifest")
    parser.add_argument("--asset-index", type=Path, help="Clean migration-asset-index.json v1, or github-vault-uploaded.json complete=true")
    parser.add_argument("--output-dir", type=Path, required=True, help="Private directory OUTSIDE the repository")
    parser.add_argument("--expect-sha256", help="Optional baseline byte-hash check; omit after authorized Sheets updates")
    args = parser.parse_args()
    bundle = build_bundle(args.data, args.catalogue, args.asset_index, args.expect_sha256)
    raw = args.data.read_bytes()
    if hashlib.sha256(raw).hexdigest() != bundle["statistics"]["sha256"]:
        _fail("Statistics changed during export; retry after Sheets sync has finished")
    export_bundle(bundle, args.output_dir, raw)
    print(json.dumps(bundle_summary(bundle), ensure_ascii=False, indent=2))
    print("Private export complete. Do not publish or commit generated JSON/SQL.")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (ValidationError, OSError) as exc:
        print(f"EXPORT ERROR: {exc}", file=sys.stderr)
        raise SystemExit(1)
