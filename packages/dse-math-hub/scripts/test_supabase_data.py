#!/usr/bin/env python3
"""Local, dependency-free tests. Does NOT connect to external services."""
from __future__ import annotations

import base64
import copy
import hashlib
import io
import json
import os
import re
import stat
import sys
import tempfile
import unittest
from contextlib import redirect_stderr
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError, URLError

sys.path.insert(0, str(Path(__file__).resolve().parent))
import export_supabase_data as export
import import_supabase_data as importer

CATALOGUE = Path("/home/ubuntu/dse-past-papers/deliverables/DSE-Maths-library-manifest.json")
MIGRATION = export.PROJECT_ROOT / "supabase/migrations/20261207130000_hub_data.sql"


def asset_index(*, uploaded: bool = False) -> dict:
    """Contract fixture, not fabricated statistics or production assets."""
    pdf_sha, catalogue_sha = "a" * 64, "b" * 64
    assets = [{"name": f"{prefix}-{sha}.bin",
        "github_url": f"https://github.com/example/dse/releases/download/vault/{prefix}-{sha}.bin",
        "cipher_sha256": sha, "bytes": 32}
        for prefix, sha in (("pdf", pdf_sha), ("catalogue", catalogue_sha))]
    result = {"version": 1, "vault_config": {"salt": base64.b64encode(bytes(32)).decode(),
        "iterations": 600000, "catalogIv": base64.b64encode(bytes(12)).decode(),
        "catalogUrl": f"/api/cipher?asset=catalogue-{catalogue_sha}.bin"}, "assets": assets}
    if uploaded:
        result.update(repository="example/dse", tag="vault", documents=1, student_pdf_count=1, complete=True)
        assets[0].update(local="/home/ubuntu/private/not-published.bin", github_asset_id=123,
            verified_digest="sha256:" + pdf_sha)
    return result


class DataContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.raw = export.DATA_PATH.read_bytes()
        cls.data = export.load_json_bytes(cls.raw)
        cls.questions = export.project_questions(cls.data)

    def test_original_source_exact_bytes(self):
        self.assertEqual(hashlib.sha256(self.raw).hexdigest(), export.BASELINE_SHA256)
        self.assertEqual(export.DATA_PATH.read_bytes(), self.raw)

    def test_all_1776_actual_rows_preserved(self):
        self.assertEqual(len(self.questions), 1776)
        self.assertEqual({p: sum(r["paper"] == p for r in self.questions) for p in export.PAPERS},
            {"paper1": 594, "paper2": 675, "m2": 507})
        for row in self.questions:
            source = self.data[row["paper"]][str(row["year"])][row["source_index"]]
            self.assertEqual(row["original_row"], source)
            self.assertEqual(row["question"], str(source["q"]))
            if row["paper"] == "paper2":
                self.assertIsNone(row["full"])
                self.assertIsNone(row["mean"])
                self.assertEqual(row["pct"], source[source["ans"]])
                for option in "ABCD":
                    self.assertEqual(row[f"{option.lower()}_rate"], source[option])
            else:
                for field in ("full", "mean", "pct"):
                    self.assertEqual(row[field], source[field])
                self.assertIsNone(row["ans"])
            self.assertNotIn("topic", row)  # no invented mappings

    def test_extraction_does_not_mutate_statistics(self):
        before = export.compact(self.data)
        export.project_questions(self.data)
        self.assertEqual(export.compact(self.data), before)

    def test_statistics_bad_shapes_fail(self):
        for mutate in (
            lambda d: d.pop("m2"),
            lambda d: d.update(unapproved=[]),
            lambda d: d.update(paper1=[]),
            lambda d: d["paper1"].update({"not-a-year": []}),
            lambda d: d["m2"].update({"2012": []}),
            lambda d: d["paper1"]["2012"][0].update(q="bad"),
            lambda d: d["paper1"]["2012"][0].update(full=True),
            lambda d: d["paper1"]["2012"][0].update(mean=float("nan")),
            lambda d: d["paper2"]["2012"][0].update(ans="E"),
            lambda d: d["paper2"]["2012"][0].update(A=101),
            lambda d: d["paper2"]["2012"][0].update(q="1"),
            lambda d: d["paper2_summary"]["2012"]["1"].update(rate=0),
            lambda d: d["available_years"]["paper1"].reverse(),
            lambda d: d["paper1"]["2012"].append(d["paper1"]["2012"][0]),
        ):
            data = copy.deepcopy(self.data)
            mutate(data)
            with self.assertRaises(export.ValidationError):
                export.validate_statistics(data)

    def test_json_duplicates_and_nonfinite_rejected(self):
        for raw in (b'{"a":1,"a":2}', b'{"a":NaN}', b'{"a":Infinity}', b'\xff'):
            with self.assertRaises(export.ValidationError):
                export.load_json_bytes(raw)

    def test_future_authorized_year_supported(self):
        data = copy.deepcopy(self.data)
        for paper in export.PAPERS:
            data[paper]["2027"] = copy.deepcopy(data[paper]["2026"])
            data["available_years"][paper].append("2027")
        data["paper2_summary"]["2027"] = copy.deepcopy(data["paper2_summary"]["2026"])
        export.validate_statistics(data)

    def test_baseline_optional_after_sheets_updates(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "data.json"
            path.write_bytes(self.raw + b"\n")
            bundle = export.build_bundle(path)
            self.assertNotEqual(bundle["statistics"]["sha256"], export.BASELINE_SHA256)
            self.assertEqual(bundle["statistics"]["data"], self.data)
            with self.assertRaises(export.ValidationError):
                export.build_bundle(path, expected_sha256=export.BASELINE_SHA256)

    @unittest.skipUnless(CATALOGUE.exists(), "Sanitized source catalogue unavailable outside this sandbox")
    def test_real_catalogue_counts_and_exact_metadata(self):
        catalogue = export.load_json(CATALOGUE)
        rows = export.validate_catalogue(catalogue)
        self.assertEqual(len(rows), 721)
        self.assertEqual(len({r["metadata"]["sha256"] for r in rows if r["status"] == "saved"}), 450)
        self.assertEqual([row["metadata"] for row in rows], catalogue["documents"])
        # Public provenance originalFileUrl is explicitly permitted, not stripped.
        self.assertGreater(sum("originalFileUrl" in row["metadata"] for row in rows), 0)

    def test_raw_private_catalogue_rejected_without_echoing_secret(self):
        doc = {"id": "a", "subject": "m2", "language": "en", "year": "2026", "kind": "paper", "status": "external"}
        for field, value in (("path", "/home/ubuntu/private.pdf"), ("password", "secret-fixture"),
            ("evidencePath", "/tmp/evidence"), ("unknown", "x")):
            bad = {"collectedAt": "2026-12-07", "documents": [{**doc, field: value}]}
            with self.assertRaises(export.ValidationError) as raised:
                export.validate_catalogue(bad)
            self.assertNotIn(value, str(raised.exception))

    def test_private_paths_inside_notes_rejected(self):
        data = copy.deepcopy(self.data)
        data["paper1"]["2012"][0]["note"] = "private /home/ubuntu/test.pdf"
        with self.assertRaises(export.ValidationError):
            export.validate_statistics(data)

    def test_private_export_permissions_and_original_bytes(self):
        bundle = export.build_bundle(export.DATA_PATH)
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "private"
            export.export_bundle(bundle, out, self.raw)
            self.assertEqual(stat.S_IMODE(out.stat().st_mode), 0o700)
            for file in out.iterdir():
                self.assertEqual(stat.S_IMODE(file.stat().st_mode), 0o600)
            self.assertEqual((out / "dseData.source.json").read_bytes(), self.raw)
            self.assertEqual(json.loads((out / "hub_statistics.json").read_text())["data"], self.data)

    def test_repo_output_and_symlink_rejected(self):
        bundle = export.build_bundle(export.DATA_PATH)
        with self.assertRaises(export.ValidationError):
            export.export_bundle(bundle, export.PROJECT_ROOT / "forbidden-private", self.raw)
        with tempfile.TemporaryDirectory() as tmp:
            linked = Path(tmp) / "link"
            linked.symlink_to(tmp, target_is_directory=True)
            with self.assertRaises(export.ValidationError):
                export.export_bundle(bundle, linked, self.raw)

    def test_seed_contains_no_ddl_and_uses_limits(self):
        bundle = export.build_bundle(export.DATA_PATH)
        bundle["vault_config"], bundle["assets"] = export.validate_asset_index(asset_index())
        bundle["resources"] = [{"id": "test", "subject": "m2", "language": "en", "year": "TOPIC",
            "kind": "topic", "status": "external", "metadata": {}}]
        sql = export.render_seed_sql(bundle)
        self.assertNotRegex(sql, r"(?i)\b(CREATE|ALTER|DROP|TRUNCATE|GRANT|REVOKE)\b")
        self.assertEqual(sql.count("LIMIT"), 4)
        self.assertIn("ON CONFLICT (id) DO UPDATE", sql)
        self.assertIn("ON CONFLICT (name) DO UPDATE", sql)
        self.assertNotIn("local", sql)

    def test_sql_dollar_quote_collision_safe(self):
        value = {"x": "$hub_payload$ ' $$"}
        quoted = export.sql_json(value)
        self.assertTrue(quoted.startswith("$hub_payload_$"))
        self.assertIn(export.compact(value), quoted)


class AssetContractTests(unittest.TestCase):
    def test_clean_v1_index_accepted(self):
        index = asset_index()
        config, assets = export.validate_asset_index(index)
        self.assertEqual(config, {"id": "current", "config": index["vault_config"]})
        self.assertEqual(assets, index["assets"])

    def test_uploaded_private_local_is_omitted(self):
        index = asset_index(uploaded=True)
        config, assets = export.validate_asset_index(index)
        serialized = export.compact({"config": config, "assets": assets})
        self.assertNotIn("local", serialized)
        self.assertNotIn("/home/", serialized)
        self.assertNotIn("github_asset_id", serialized)
        self.assertNotIn("verified_digest", serialized)

    def test_incomplete_uploaded_plan_dry_run_only(self):
        index = asset_index(uploaded=True)
        index["complete"] = False
        with self.assertRaises(export.ValidationError):
            export.validate_asset_index(index)
        export.validate_asset_index(index, require_complete=False)

    def test_invalid_asset_config_fail_closed(self):
        mutations = (
            lambda d: d["vault_config"].update(password="not-allowed"),
            lambda d: d["vault_config"].update(iterations=600001),
            lambda d: d["vault_config"].update(catalogUrl=d["vault_config"]["catalogUrl"] + "&token=secret"),
            lambda d: d["vault_config"].update(catalogUrl="https://example.com/catalogue.bin"),
            lambda d: d["vault_config"].update(catalogIv="bad"),
            lambda d: d["assets"][0].update(name="title-of-private-paper.bin"),
            lambda d: d["assets"][0].update(cipher_sha256="c" * 64),
            lambda d: d["assets"][0].update(github_url="https://example.com/a.bin"),
            lambda d: d["assets"][0].update(github_url=d["assets"][0]["github_url"] + "?token=x"),
            lambda d: d["assets"][0].update(bytes=True),
            lambda d: d["assets"].append(d["assets"][0]),
            lambda d: d["assets"].pop(),
        )
        for mutate in mutations:
            index = asset_index()
            mutate(index)
            with self.assertRaises(export.ValidationError):
                export.validate_asset_index(index)


class ImporterTests(unittest.TestCase):
    def test_credentials_not_required_for_dry_run(self):
        with patch.object(sys, "argv", ["import_supabase_data.py", "--dry-run"]), \
            patch.object(importer, "connection_from_env", side_effect=AssertionError("must not access env")), \
            patch.object(importer, "urlopen", side_effect=AssertionError("must not call network")), \
            patch("sys.stdout", new=io.StringIO()):
            self.assertEqual(importer.main(), 0)

    def test_anon_key_rejected(self):
        claims = base64.urlsafe_b64encode(b'{"role":"anon"}').decode().rstrip("=")
        with patch.dict(os.environ, {"SUPABASE_URL": "https://example.supabase.co", "SUPABASE_SERVICE_ROLE_KEY": f"x.{claims}.x"}):
            with self.assertRaises(importer.ImportError):
                importer.connection_from_env()

    def test_secret_key_uses_apikey_not_bearer(self):
        response = unittest.mock.MagicMock()
        response.__enter__.return_value.read.return_value = b'{}'
        with patch.object(importer, "urlopen", return_value=response) as mocked:
            importer.SupabaseImporter("https://example.supabase.co", "sb_secret_fixture").post("rpc/test", {}, expect_json=True)
        request = mocked.call_args.args[0]
        self.assertEqual(request.headers["Apikey"], "sb_secret_fixture")
        self.assertNotIn("Authorization", request.headers)

    def test_transient_retry_identical_payload_no_duplicate_strategy(self):
        response = unittest.mock.MagicMock()
        response.__enter__.return_value.read.return_value = b'{}'
        with patch.object(importer, "urlopen", side_effect=[URLError("private detail"), response]) as mocked, \
            patch.object(importer.time, "sleep") as sleep, redirect_stderr(io.StringIO()):
            result = importer.SupabaseImporter("https://example.supabase.co", "secret", retries=1).post("rpc/test", {"data": 1}, expect_json=True)
        self.assertEqual(result, {})
        self.assertEqual(mocked.call_args_list[0].args[0].data, mocked.call_args_list[1].args[0].data)
        sleep.assert_called_once_with(1)

    def test_http_validation_failure_not_retried_or_logged(self):
        error = HTTPError("https://example.invalid", 400, "BAD private", {}, io.BytesIO(b"private-payload"))
        with patch.object(importer, "urlopen", side_effect=error) as mocked:
            with self.assertRaises(importer.ImportError) as raised:
                importer.SupabaseImporter("https://example.supabase.co", "secret").post("rpc/test", {})
        self.assertEqual(mocked.call_count, 1)
        self.assertNotIn("private", str(raised.exception))

    def test_upsert_order_assets_before_pointer(self):
        bundle = export.build_bundle(export.DATA_PATH)
        bundle["resources"] = []
        bundle["vault_config"], bundle["assets"] = export.validate_asset_index(asset_index())
        service = importer.SupabaseImporter("https://example.supabase.co", "secret")
        acknowledgement = {"id": "current", "sha256": bundle["statistics"]["sha256"], "questions": 1776}
        with patch.object(service, "post", return_value=acknowledgement) as mocked, redirect_stderr(io.StringIO()):
            service.import_bundle(bundle, batch_size=1)
        paths = [call.args[0] for call in mocked.call_args_list]
        self.assertEqual(paths[0], "rpc/hub_replace_statistics")
        self.assertTrue(paths[-1].startswith("hub_vault_config?"))
        self.assertTrue(all(path.startswith("hub_assets?") for path in paths[1:-1]))
        self.assertTrue(all(call.kwargs.get("prefer") == "resolution=merge-duplicates,return=minimal" for call in mocked.call_args_list[1:]))


class MigrationContractTests(unittest.TestCase):
    """Static SQL security/shape checks; actual PostgreSQL runtime remains separate."""
    @classmethod
    def setUpClass(cls):
        cls.sql = MIGRATION.read_text()

    def test_all_tables_rls_no_resource_policy_or_client_write(self):
        for table in ("hub_statistics", "hub_question_performance", "hub_resources", "hub_vault_config", "hub_assets"):
            self.assertIn(f"CREATE TABLE public.{table}", self.sql)
            self.assertIn(f"ALTER TABLE public.{table} ENABLE ROW LEVEL SECURITY", self.sql)
        self.assertEqual(len(re.findall(r"CREATE POLICY", self.sql)), 4)
        self.assertNotRegex(self.sql, r"CREATE POLICY[^;]+ON public\.hub_resources")
        self.assertNotRegex(self.sql, r"CREATE POLICY[^;]+FOR (?:ALL|INSERT|UPDATE|DELETE)")
        self.assertIn("FROM PUBLIC, anon, authenticated", self.sql)

    def test_rpc_service_only_search_path_and_atomicity(self):
        self.assertIn("SECURITY DEFINER\nSET search_path = ''", self.sql)
        self.assertIn("REVOKE ALL ON FUNCTION public.hub_replace_statistics(jsonb, text) FROM PUBLIC, anon, authenticated", self.sql)
        self.assertIn("GRANT EXECUTE ON FUNCTION public.hub_replace_statistics(jsonb, text) TO service_role", self.sql)
        self.assertIn("pg_advisory_xact_lock", self.sql)
        self.assertIn("DELETE FROM public.hub_question_performance", self.sql)
        self.assertIn("rows.value", self.sql)
        self.assertIn("LIMIT 100000", self.sql)

    def test_asset_and_config_match_parent_contract(self):
        self.assertIn("^(pdf|catalogue)-[0-9a-f]{64}\\.bin$", self.sql)
        self.assertIn("^/api/cipher\\?asset=catalogue-[0-9a-f]{64}\\.bin$", self.sql)
        self.assertIn("(config->>'iterations')::numeric = 600000", self.sql)
        self.assertIn("config - ARRAY['salt', 'iterations', 'catalogIv', 'catalogUrl']", self.sql)


if __name__ == "__main__":
    unittest.main(verbosity=2)
