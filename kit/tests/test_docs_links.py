"""Check that maintained Markdown links and capability-card contract versions stay current."""

import json
from pathlib import Path
import re
import subprocess
import sys
import unittest
from urllib.parse import unquote, urlsplit


ROOT = Path(__file__).resolve().parents[2]
KIT = ROOT / "kit"
CAPABILITY_CARDS = [
    KIT / "docs/sdk/guides/camera.md",
    KIT / "docs/sdk/guides/speech.md",
    KIT / "docs/sdk/guides/system.md",
    KIT / "docs/sdk/guides/vision-detection.md",
    KIT / "docs/sdk/guides/game-engine.md",
    KIT / "docs/sdk/guides/audio-storage.md",
    KIT / "docs/sdk/guides/tile-game-motion.md",
    KIT / "docs/sdk/guides/tile-game-observation.md",
    KIT / "docs/sdk/guides/mcu-control.md",
]
LINK_DOCUMENTS = [
    ROOT / "README.md",
    ROOT / "README.zh-CN.md",
    ROOT / "CONTRIBUTING.md",
    ROOT / "CONTRIBUTING.en.md",
    ROOT / ".agents/skills/README.md",
    ROOT / "AGENTS.md",
    KIT / "README.md",
    KIT / "AGENTS.md",
    *sorted((ROOT / "docs").rglob("*.md")),
    *sorted((KIT / "docs").rglob("*.md")),
    *sorted((ROOT / ".agents/skills").rglob("SKILL.md")),
]
CODE_FENCE = re.compile(r"(?ms)^(`{3,}|~{3,}).*?^\1\s*$")
INLINE_CODE = re.compile(r"`[^`]*`")
LINK = re.compile(r"\[[^\]]+\]\(([^)]+)\)")


def local_links(path):
    text = CODE_FENCE.sub("", path.read_text(encoding="utf-8"))
    text = INLINE_CODE.sub("", text)
    for raw in LINK.findall(text):
        url = urlsplit(raw)
        target = unquote(url.path)
        if url.scheme or url.netloc or not target or target.startswith("/") or "{" in target or "}" in target:
            continue
        yield raw, (path.parent / target).resolve()


class DocumentationLinksTest(unittest.TestCase):
    def test_markdown_links_resolve(self):
        broken = []
        for path in LINK_DOCUMENTS:
            if not path.is_file():
                continue
            for raw, resolved in local_links(path):
                if any(resolved.is_relative_to(base) for base in (ROOT / "apps", ROOT / "references", KIT / "examples/local")):
                    if path.is_relative_to(KIT / "docs"):
                        broken.append(f"{path.relative_to(ROOT)} -> {raw}（非随套件交付路径）")
                        continue
                if not resolved.exists():
                    broken.append(f"{path.relative_to(ROOT)} -> {raw}")
        self.assertEqual(broken, [], "Markdown 链接不存在：\n" + "\n".join(broken))

    def test_documentation_is_reachable_from_index(self):
        docs = KIT / "docs"
        compatibility_redirect = docs / "reference/documentation.md"
        required = set(docs.rglob("*.md")) - {compatibility_redirect}
        visited = set()
        pending = [docs / "README.md"]
        while pending:
            path = pending.pop()
            if path in visited:
                continue
            visited.add(path)
            pending.extend(target for _, target in local_links(path) if target in required)
        missing = sorted(str(path.relative_to(ROOT)) for path in required - visited)
        self.assertEqual(missing, [], "文档地图无法到达：\n" + "\n".join(missing))

        workspace_index = ROOT / "docs/README.md"
        self.assertIn(workspace_index, {target for _, target in local_links(ROOT / "README.md")})
        self.assertIn(docs / "README.md", {target for _, target in local_links(workspace_index)})

    def test_language_entry_points(self):
        pairs = [
            (ROOT / "README.md", ROOT / "README.zh-CN.md"),
            (ROOT / "CONTRIBUTING.md", ROOT / "CONTRIBUTING.en.md"),
            (KIT / "docs/README.md", KIT / "docs/en/README.md"),
            (KIT / "docs/getting-started/README.md", KIT / "docs/getting-started/quickstart-en.md"),
        ]
        for left, right in pairs:
            self.assertIn(right, {target for _, target in local_links(left)})
            self.assertIn(left, {target for _, target in local_links(right)})

        for page, other, locale in (
            ("START-HERE.html", "START-HERE.en.html", "zh-CN"),
            ("START-HERE.en.html", "START-HERE.html", "en"),
        ):
            html = (ROOT / page).read_text(encoding="utf-8")
            self.assertIn(f'<html lang="{locale}">', html)
            links = re.findall(r'href="([^"]+)"', html)
            self.assertIn(other, links)
            for link in links:
                if urlsplit(link).scheme:
                    continue
                self.assertTrue((ROOT / link).is_file(), f"{page} -> {link}")

    def test_task_skill_index_matches_inventory(self):
        skills = ROOT / ".agents/skills"
        actual = {path.parent.name for path in skills.glob("*/SKILL.md")}
        expected = {"setup", "develop", "test-app", "debug", "pc-debug",
                    "screen-capture-analysis", "deliver", "deploy-platform-release"}
        self.assertEqual(actual, expected)
        indexed = {target.parent.name for _, target in local_links(skills / "README.md")
                   if target.name == "SKILL.md"}
        self.assertEqual(indexed, actual)

    def test_task_skill_commands_exist(self):
        cli = KIT / "tools/r4-app.py"
        for name in ("setup", "develop", "test-app", "debug", "pc-debug",
                     "screen-capture-analysis", "deliver", "deploy-platform-release"):
            skill = ROOT / ".agents/skills" / name / "SKILL.md"
            text = skill.read_text(encoding="utf-8")
            commands = set(re.findall(r"\./r4 (--help|[a-z][a-z-]*(?: init)?)\b", text))
            if name in ("pc-debug", "screen-capture-analysis"):
                # These workflows use ADB or a dedicated HTTP adapter.
                continue
            self.assertTrue(commands, name)
            for command in sorted(commands):
                with self.subTest(skill=name, command=command):
                    args = [str(cli), *command.split()]
                    if command != "--help":
                        args.append("--help")
                    if command in ("deploy", "platform"):
                        args = [str(KIT / "tools/deploy-app.py"), "--help"]
                    result = subprocess.run([sys.executable, "-B", *args],
                                            capture_output=True, text=True, timeout=10)
                    self.assertEqual(result.returncode, 0, result.stderr)

    def test_method_index_matches_locked_catalog(self):
        catalog = json.loads((KIT / "sdk/capabilities.json").read_text(encoding="utf-8"))
        index = (KIT / "docs/sdk/api-index.md").read_text(encoding="utf-8")
        actual = re.findall(r"^\| `([^`]+)` \| (.*?) \| (.*?) \|$", index, re.MULTILINE)
        expected = [
            (name, method.get("permission") or "目录未声明", method.get("provider") or "目录未声明")
            for name, method in sorted(catalog["methods"].items())
        ]
        self.assertEqual([(name, permission.strip("`"), provider.strip("`"))
                          for name, permission, provider in actual], expected)

    def test_capability_cards_match_platform_contract(self):
        lock = json.loads((KIT / "platform.lock.json").read_text(encoding="utf-8"))
        version = lock["contract"]["version"]
        stale = []
        for path in CAPABILITY_CARDS:
            text = path.read_text(encoding="utf-8")
            contract = re.search(r"^\*\*契约\*\*：.*$", text, re.MULTILINE)
            if not contract or f"（当前 {version}）" not in contract.group():
                stale.append(f"{path.relative_to(ROOT)} 未声明契约 {version}")
        self.assertEqual(stale, [], "\n".join(stale))

        # The host protocol is independent of the locked plugin contract version.
        assistant = (KIT / "docs/sdk/guides/voice-assistant.md").read_text(encoding="utf-8")
        self.assertIn("**契约**：宿主协议，非插件契约。", assistant)


if __name__ == "__main__":
    unittest.main()
