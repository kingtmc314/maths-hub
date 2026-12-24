#!/usr/bin/env python3
"""Import validated local data through Supabase service role; default is stats only.

Run after the EXISTING Sheets sync has completed. This script never edits sources.
No third-party Python dependencies. No credential values are logged.
"""
from __future__ import annotations

import argparse
import base64
import json
import os
import sys
import time
from pathlib import Path
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

from export_supabase_data import (
    DATA_PATH, ValidationError, build_bundle, bundle_summary, compact,
)


class ImportError(RuntimeError):
    """Safe, credential-free import failure."""


def connection_from_env() -> tuple[str, str]:
    url = os.environ.get("SUPABASE_URL", "").rstrip("/")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
    parsed = urlsplit(url)
    if (parsed.scheme != "https" or not parsed.netloc or parsed.path not in ("", "/")
        or parsed.username or parsed.password or parsed.query or parsed.fragment
        or any(char.isspace() for char in url)):
        raise ImportError("SUPABASE_URL must be an HTTPS origin without credentials, path, query or fragment")
    if not key or any(char.isspace() for char in key):
        raise ImportError("SUPABASE_SERVICE_ROLE_KEY is required; do not use an anon/publishable key")
    if not key.startswith("sb_secret_"):
        # This is only an early misconfiguration check. Supabase verifies the JWT.
        try:
            part = key.split(".")[1]
            claims = json.loads(base64.urlsafe_b64decode(part + "=" * (-len(part) % 4)))
            if claims.get("role") != "service_role":
                raise ValueError("wrong role")
        except (IndexError, ValueError, TypeError, AttributeError) as exc:
            raise ImportError("Expected a service_role JWT or sb_secret_ server key, never a public key") from exc
    return url, key


class SupabaseImporter:
    def __init__(self, url: str, key: str, *, retries: int = 3, timeout: float = 60):
        self.url = url
        self.key = key
        self.retries = retries
        self.timeout = timeout

    def post(self, path: str, payload: Any, *, prefer: str | None = None, expect_json: bool = False) -> Any:
        headers = {"apikey": self.key, "Content-Type": "application/json"}
        # New opaque secret API keys are not JWTs; Supabase authenticates them via apikey.
        if not self.key.startswith("sb_secret_"):
            headers["Authorization"] = f"Bearer {self.key}"
        if prefer:
            headers["Prefer"] = prefer
        encoded = compact(payload).encode("utf-8")
        for attempt in range(self.retries + 1):
            request = Request(f"{self.url}/rest/v1/{path}", data=encoded, headers=headers, method="POST")
            try:
                with urlopen(request, timeout=self.timeout) as response:
                    raw = response.read()
                if expect_json:
                    try:
                        return json.loads(raw)
                    except (ValueError, UnicodeDecodeError) as exc:
                        raise ImportError("Supabase returned an invalid RPC acknowledgement") from exc
                return None
            except HTTPError as exc:
                status = exc.code
                # Never print HTTP bodies: they can reflect private payloads.
                exc.close()
                if status not in (408, 429, 500, 502, 503, 504) or attempt >= self.retries:
                    raise ImportError(f"Supabase import failed with HTTP {status}; no credentials/payload logged") from None
            except (URLError, TimeoutError, OSError):
                if attempt >= self.retries:
                    raise ImportError("Supabase connection failed after bounded retries; retry the same validated input") from None
            delay = min(2 ** attempt, 16)
            print(f"Transient import failure; retry {attempt + 1}/{self.retries} in {delay}s", file=sys.stderr)
            time.sleep(delay)
        raise ImportError("Import retry limit reached")

    def upsert(self, table: str, conflict: str, rows: list[dict[str, Any]], batch_size: int) -> None:
        query = urlencode({"on_conflict": conflict})
        for offset in range(0, len(rows), batch_size):
            self.post(f"{table}?{query}", rows[offset:offset + batch_size],
                prefer="resolution=merge-duplicates,return=minimal")
            print(f"{table}: {min(offset + batch_size, len(rows))}/{len(rows)}", file=sys.stderr)

    def import_bundle(self, bundle: dict[str, Any], batch_size: int) -> None:
        statistics = bundle["statistics"]
        result = self.post("rpc/hub_replace_statistics", {
            "data": statistics["data"], "sha256": statistics["sha256"]}, expect_json=True)
        if (not isinstance(result, dict) or result.get("id") != "current"
            or result.get("sha256") != statistics["sha256"]
            or result.get("questions") != len(bundle["question_performance"])):
            raise ImportError("RPC acknowledgement differs from validated local snapshot")
        print("Statistics and question projection replaced atomically.", file=sys.stderr)
        if "resources" in bundle:
            self.upsert("hub_resources", "id", bundle["resources"], batch_size)
        # The catalogue pointer changes only AFTER all referenced asset index rows exist.
        if "assets" in bundle:
            self.upsert("hub_assets", "name", bundle["assets"], batch_size)
        if "vault_config" in bundle:
            self.upsert("hub_vault_config", "id", [bundle["vault_config"]], batch_size)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=DATA_PATH)
    parser.add_argument("--catalogue", type=Path, help="Optional sanitized deliverables catalogue for initial/metadata import")
    parser.add_argument("--asset-index", type=Path, help="Clean v1 migration index or uploaded complete=true; plans are dry-run only")
    parser.add_argument("--expect-sha256", help="Optional original byte-hash assertion (omit after Sheets updates)")
    parser.add_argument("--dry-run", action="store_true", help="Validate/count only; does not read credentials or contact Supabase")
    parser.add_argument("--batch-size", type=int, default=100)
    parser.add_argument("--retries", type=int, default=3)
    args = parser.parse_args()
    if not 1 <= args.batch_size <= 1000 or not 0 <= args.retries <= 8:
        raise ImportError("batch-size must be 1–1000 and retries must be 0–8")
    # Validate ALL inputs before any service connection/write.
    bundle = build_bundle(args.data, args.catalogue, args.asset_index, args.expect_sha256,
        require_complete=not args.dry_run)
    print(json.dumps(bundle_summary(bundle), ensure_ascii=False, indent=2))
    if args.dry_run:
        print("Dry run: sources unchanged; no network calls or credential access.")
        return 0
    url, key = connection_from_env()
    SupabaseImporter(url, key, retries=args.retries).import_bundle(bundle, args.batch_size)
    print("Import complete. Sources unchanged.")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (ValidationError, ImportError, OSError) as exc:
        print(f"IMPORT ERROR: {exc}", file=sys.stderr)
        raise SystemExit(1)
