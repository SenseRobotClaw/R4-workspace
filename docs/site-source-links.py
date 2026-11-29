"""Serve referenced workspace source as inert text in the offline docs site."""
from pathlib import Path
import posixpath
import re
from urllib.parse import unquote, urlsplit

from mkdocs.structure.files import File

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "kit/docs"
LINK = re.compile(r"(\[[^\]\n]+\]\()([^\s)]+)(\))")
FENCE = re.compile(r"(?ms)^(`{3,}|~{3,}).*?^\1\s*$")
SOURCE_ROOTS = (ROOT / "kit", ROOT / ".agents/skills", ROOT / "materials", ROOT / "packages",
                ROOT / ".github/workflows", ROOT / "bootstrap")
SOURCE_TYPES = {".md", ".html", ".css", ".js", ".ts", ".py", ".json", ".yml", ".yaml"}
sources = {}


def on_files(files, config):
    sources.clear()
    for page in files.documentation_pages():
        directory = (DOCS / page.src_uri).parent
        text = Path(page.abs_src_path).read_text(encoding="utf-8")
        for match in LINK.finditer(FENCE.sub("", text)):
            url = urlsplit(match[2])
            if url.scheme or url.netloc or not url.path or url.path.startswith("/"):
                continue
            source = (directory / unquote(url.path)).resolve()
            if (source.is_relative_to(DOCS) or source in sources or source.suffix not in SOURCE_TYPES
                    or not any(source.is_relative_to(base) for base in SOURCE_ROOTS)
                    or not source.is_file()):
                continue
            relative = source.relative_to(ROOT)
            if any(part.startswith(".") and part not in {".agents", ".github"} for part in relative.parts):
                continue
            uri = f"_workspace/{relative.as_posix().removeprefix('.')}.txt"
            files.append(File.generated(config, uri, abs_src_path=str(source)))
            sources[source] = uri
    return files


def on_page_markdown(markdown, page, **_):
    directory = (DOCS / page.file.src_uri).parent

    def replace(match):
        url = urlsplit(match[2])
        if url.scheme or url.netloc or not url.path or url.path.startswith("/"):
            return match[0]
        uri = sources.get((directory / unquote(url.path)).resolve())
        if not uri:
            return match[0]
        link = posixpath.relpath(uri, posixpath.dirname(page.file.src_uri) or ".")
        return match[1] + link + match[3]

    return LINK.sub(replace, markdown)
