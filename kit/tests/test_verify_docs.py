"""文档漂移必须失败，历史验收与当前事实分开核对；不连接设备。"""
import json
from pathlib import Path
import sys
import tempfile
import unittest

KIT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(KIT / "tools"))
import verify_docs
from ipk_archive import write_package


class DocumentationTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.app = self.root / "apps/demo"
        self.app.mkdir(parents=True)
        self.manifest = {"id": "demo", "version": "1.2.3", "entry": "index.html"}
        self.spec = {"include": ["app.json", "index.html", "main.js"]}
        self.put("app.json", json.dumps(self.manifest))
        self.put("r4.config.json", json.dumps(self.spec))
        self.put("index.html", '<script src="./main.js"></script>')
        self.put("main.js", "console.log('demo');")
        self.put("tests/example.test.cjs", "require('node:test')('works', () => {});")
        self.put("README.md", "当前版本 `1.2.3`；1 项 Node 测试。逻辑键 `Enter`。")
        files = {name: (self.app / name).read_bytes() for name in self.spec["include"]}
        self.package, digest = write_package(self.root / "output", self.manifest, files, "all", [])
        self.summary = {"appId": "demo", "appVersion": "1.2.3", "localRegressionTests": 1,
                        "artifact": {"path": "../../output/" + self.package.name, "sha256": digest}}
        self.save_summary()

    def put(self, name, content):
        path = self.app / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content)

    def save_summary(self):
        self.put("docs/validation-summary.json", json.dumps(self.summary))

    def verify(self):
        return verify_docs.verify(self.app, KIT, self.root)

    def test_current_evidence_matches_actual_tests_and_package(self):
        result = self.verify()
        self.assertEqual(result["tests"], 1)
        self.assertEqual(result["validation"], "recorded")

    def test_old_validation_count_and_version_are_not_current_claims(self):
        self.put("docs/validation.md", "当前版本 `0.1.0`；38 项 Node 测试。")
        self.assertEqual(self.verify()["status"], "passed")

    def test_readme_version_drift_is_rejected(self):
        self.put("README.md", "当前版本 `1.2.2`。")
        with self.assertRaisesRegex(verify_docs.DocumentationError, "版本声明"):
            self.verify()

    def test_readme_test_count_drift_is_rejected(self):
        self.put("README.md", "2 项 Node 测试。")
        with self.assertRaisesRegex(verify_docs.DocumentationError, "测试数量"):
            self.verify()

    def test_script_omitted_from_delivery_is_rejected(self):
        self.put("index.html", '<script src="./forgot.js"></script>')
        with self.assertRaisesRegex(verify_docs.DocumentationError, "未覆盖脚本"):
            self.verify()

    def test_modified_package_is_rejected(self):
        self.package.write_bytes(self.package.read_bytes() + b"changed")
        with self.assertRaisesRegex(verify_docs.DocumentationError, "SHA-256 不匹配"):
            self.verify()

    def test_missing_documented_package_is_rejected(self):
        self.package.unlink()
        with self.assertRaisesRegex(verify_docs.DocumentationError, "IPK 不存在"):
            self.verify()

    def test_payload_drift_is_rejected_even_with_matching_digest(self):
        self.put("main.js", "console.log('unpublished change');")
        with self.assertRaisesRegex(verify_docs.DocumentationError, "运行内容不一致"):
            self.verify()

    def test_unknown_error_and_key_names_are_rejected(self):
        for marker in ("<!-- r4-docs:errors UNKNOWN_PROBLEM -->", "逻辑键 `WrongKey`"):
            with self.subTest(marker=marker):
                self.put("README.md", marker)
                with self.assertRaisesRegex(verify_docs.DocumentationError, "未登记"):
                    self.verify()

    def test_single_word_error_names_are_checked_without_rejecting_abbreviations(self):
        self.put("README.md", "`BUSY`、`TIMEOUT`、`INTERNAL`、`APP_SCOPE_CLOSED`；`IPK`、`SDK`、`R4`、`LED`、`GPIO` 与 `IMU`。")
        self.assertEqual(self.verify()["status"], "passed")
        for name in ("BUSYY", "TIMEOUUT", "INTERNALL"):
            with self.subTest(name=name):
                self.put("README.md", "`" + name + "`")
                with self.assertRaisesRegex(verify_docs.DocumentationError, "错误码未登记"):
                    self.verify()

    def test_package_link_and_hash_claims_must_match_summary(self):
        self.put("README.md", "[包](missing.ipk)")
        with self.assertRaisesRegex(verify_docs.DocumentationError, "IPK 链接不存在"):
            self.verify()
        self.put("README.md", "SHA-256：`" + "0" * 64 + "`")
        with self.assertRaisesRegex(verify_docs.DocumentationError, "SHA-256 声明"):
            self.verify()

    def test_summary_cannot_relabel_an_old_release(self):
        self.summary["appVersion"] = "1.2.2"
        self.save_summary()
        with self.assertRaisesRegex(verify_docs.DocumentationError, "摘要版本"):
            self.verify()

    def test_app_without_evidence_is_explicitly_not_recorded(self):
        (self.app / "docs/validation-summary.json").unlink()
        self.assertEqual(self.verify()["validation"], "not-recorded")
