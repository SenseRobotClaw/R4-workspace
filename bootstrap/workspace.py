"""Inspect, update or archive the R4 Workspace as a single versioned project."""

import argparse
import copy
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
from uuid import uuid4
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[1]
TAG = re.compile(r"v\d+\.\d+\.\d+(?:-[A-Za-z0-9]+(?:[.-][A-Za-z0-9]+)*)?")
PROTECTED = {"apps", "references", "output", ".r4"}


def git(*arguments, env=None):
    result = subprocess.run(["git", "-C", str(ROOT), *arguments],
                            capture_output=True, text=True, env=env)
    if result.returncode:
        raise ValueError(result.stderr.strip() or result.stdout.strip()
                         or f"Git 操作失败 {arguments[0]}")
    return result.stdout


def require(condition, message):
    if not condition:
        raise ValueError(message)


def check_root():
    require(Path(git("rev-parse", "--show-toplevel").strip()).resolve() == ROOT,
            "请使用工作区自身的 Git 仓库")


def check_tag(tag):
    require(TAG.fullmatch(tag), "发布 Tag 须为 vX.Y.Z 或 vX.Y.Z-preview.N")


def check_tree(revision):
    for item in git("ls-tree", "-rz", revision).split("\0"):
        if item:
            metadata, path = item.split("\t", 1)
            root_path = path.split("/", 1)[0].rstrip(". ").casefold()
            components = [part.rstrip(". ").casefold() for part in path.split("/")]
            local_example = components[:3] == ["kit", "examples", "local"]
            require(root_path not in PROTECTED and not local_example, f"工作区版本跟踪了受保护路径 {path}")
            require(not metadata.startswith("160000 "), f"工作区发行不能包含 Git submodule {path}")


def verify(tag, ref):
    git("verify-tag", ref)
    payload = git("cat-file", "tag", ref)
    headers = payload.split("\n\n", 1)[0].splitlines()
    require(f"tag {tag}" in headers, "签名 Tag 名称与请求的发布版本不一致")
    return git("rev-parse", f"{ref}^{{commit}}").strip()


def current_commit():
    result = subprocess.run(["git", "-C", str(ROOT), "rev-parse", "--verify", "--quiet", "HEAD"],
                            capture_output=True, text=True)
    require(result.returncode in (0, 1), result.stderr.strip() or "无法读取工作区 HEAD")
    return result.stdout.strip() or None


def status():
    revision = current_commit()
    tags = git("tag", "--points-at", revision).splitlines() if revision else []
    print(json.dumps({"commit": revision, "tags": tags}))


def update(tag):
    """Fast-forward to an approved release after checking both workspace trees."""
    check_tag(tag)
    require(not git("status", "--porcelain=v1", "--untracked-files=no"),
            "工作区有未提交的受跟踪改动，请先处理")
    before = current_commit()
    require(before, "工作区尚无 Git 提交，请先获取正式发布版本")
    check_tree(before)
    fetched = f"refs/r4-workspace-update/{uuid4().hex}"
    release_ref = f"refs/tags/{tag}"
    try:
        git("fetch", "--no-tags", "--no-write-fetch-head", "origin", f"{release_ref}:{fetched}")
        tag_object = git("rev-parse", fetched).strip()
        revision = verify(tag, tag_object)
        check_tree(revision)
        local_tags = git("for-each-ref", "--format=%(objectname) %(refname)", release_ref).splitlines()
        local = next((line.split()[0] for line in local_tags if line.split()[1] == release_ref), None)
        require(local in (None, tag_object), "本地同名 Tag 与发行 Tag 不一致")
        require(git("merge-base", before, revision).strip() == before,
                "发布版本无法快进，请保留当前工作区并检查分支历史")
        require(git("rev-parse", "HEAD").strip() == before
                and not git("status", "--porcelain=v1", "--untracked-files=no"),
                "工作区在更新期间发生变化，请重新检查")
        with TemporaryDirectory(prefix="r4-no-git-hooks-") as hooks:
            git("-c", f"core.hooksPath={hooks}", "-c", "submodule.recurse=false",
                "merge", "--ff-only", "--no-overwrite-ignore", revision)
        if local is None:
            git("update-ref", release_ref, tag_object, "")
        print(f"工作区版本 {tag} ({revision})")
    finally:
        git("update-ref", "-d", fetched)


def hydrate_release_zip(source, target):
    """Embed locally cached LFS tarballs from the selected tree, never HEAD's files."""
    media = None
    pointer_pattern = re.compile(
        rb"version https://git-lfs.github.com/spec/v1\noid sha256:([a-f0-9]{64})\nsize ([0-9]+)\n"
    )
    with ZipFile(source) as original, ZipFile(target, "w") as hydrated:
        hydrated.comment = original.comment
        for info in original.infolist():
            pointer = None
            if info.filename.startswith("R4-Workspace/packages/releases/") and info.filename.endswith(".tar.gz") and info.file_size <= 1024:
                body = original.read(info)
                pointer = pointer_pattern.fullmatch(body)
                require(pointer or not body.startswith(b"version https://git-lfs.github.com/spec/v1"),
                        "发行包 LFS 指针无效")
            member = copy.copy(info)
            if pointer:
                oid, expected_size = pointer[1].decode(), int(pointer[2])
                if media is None:
                    try:
                        locations = [line.removeprefix("LocalMediaDir=") for line in git("lfs", "env").splitlines()
                                     if line.startswith("LocalMediaDir=")]
                    except ValueError as error:
                        raise ValueError("离线打包需要 Git LFS；请先安装并运行 git lfs pull") from error
                    require(len(locations) == 1, "无法确定本地 Git LFS 对象目录")
                    media = Path(locations[0])
                    require(media.is_absolute(), "Git LFS 对象目录必须为绝对路径")
                cached = media / oid[:2] / oid[2:4] / oid
                require(cached.is_file() and not cached.is_symlink() and cached.stat().st_size == expected_size,
                        "缺少所选发行的完整 LFS 对象，请先运行 git lfs fetch origin <签名Tag>")
                member.file_size = expected_size
                digest = hashlib.sha256()
                count = 0
                with cached.open("rb") as content, hydrated.open(member, "w", force_zip64=True) as output:
                    for block in iter(lambda: content.read(1024 * 1024), b""):
                        digest.update(block)
                        count += len(block)
                        output.write(block)
                require(count == expected_size and digest.hexdigest() == oid, "Git LFS 对象摘要不匹配，未生成离线发行")
            else:
                with original.open(info) as content, hydrated.open(member, "w") as output:
                    shutil.copyfileobj(content, output)


def archive_release(tag, output):
    """Create a complete offline ZIP, hydrating LFS objects locked by the tagged tree."""
    check_tag(tag)
    revision = git("rev-parse", f"refs/tags/{tag}^{{commit}}").strip()
    check_tree(revision)
    output.mkdir(parents=True, exist_ok=True)
    archive = output / f"r4-workspace-{tag.removeprefix('v')}.zip"
    with TemporaryDirectory(prefix=".workspace-archive-", dir=output) as temporary:
        source = Path(temporary) / "source.zip"
        complete = Path(temporary) / "complete.zip"
        git("archive", "--format=zip", "--prefix=R4-Workspace/", f"--output={source}", revision,
            env={**os.environ, "GIT_LFS_SKIP_SMUDGE": "1"})
        hydrate_release_zip(source, complete)
        with complete.open("rb") as stream:
            digest = hashlib.file_digest(stream, "sha256").hexdigest()
        complete.replace(archive)
    archive.with_suffix(".zip.sha256").write_text(f"{digest}  {archive.name}\n", encoding="utf-8")
    print(archive)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="operation", required=True)
    commands.add_parser("status", help="显示 Git 工作区版本")
    update_args = commands.add_parser("update", help="快进到指定签名发布 Tag")
    update_args.add_argument("tag")
    archive_args = commands.add_parser("archive", help="从发布 Tag 生成离线工作区 ZIP")
    archive_args.add_argument("tag")
    archive_args.add_argument("--output", required=True, type=lambda p: Path(p).resolve())
    args = parser.parse_args()
    try:
        check_root()
        if args.operation == "status":
            status()
        elif args.operation == "update":
            update(args.tag)
        else:
            archive_release(args.tag, args.output)
    except (ValueError, OSError) as error:
        print(error, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
