"""为已校验的静态资源写入可重复的 R4 IPK。"""
import gzip
import hashlib
import io
import os
from pathlib import Path, PurePosixPath
import tarfile
import tempfile


def archive(files):
    directory_names = {
        str(parent) for name in files for parent in PurePosixPath(name).parents if str(parent) != "."
    }
    stream = io.BytesIO()
    with gzip.GzipFile(fileobj=stream, mode="wb", mtime=0) as compressed:
        with tarfile.open(fileobj=compressed, mode="w", format=tarfile.GNU_FORMAT) as tar:
            for name in sorted(directory_names):
                info = tarfile.TarInfo(f"./{name}/")
                info.type = tarfile.DIRTYPE
                info.mode = 0o755
                tar.addfile(info)
            for name, body in sorted(files.items()):
                info = tarfile.TarInfo(f"./{name}")
                info.size = len(body)
                info.mode = 0o644
                tar.addfile(info, io.BytesIO(body))
    return stream.getvalue()


def write_package(output_dir, app, files, architecture, dependencies):
    """原子发布包，拒绝覆盖输出目录中的同名文件。"""
    name = "web-app-" + app["id"]
    version = app["version"]
    size = (sum(map(len, files.values())) + 1023) // 1024
    control = (
        f"Package: {name}\nVersion: {version}\nArchitecture: {architecture}\n"
        f"Depends: {', '.join(dependencies)}\nSection: application\nPriority: optional\n"
        f"Installed-Size: {size}\nDescription: {app['id']} Web App\n"
    ).encode()
    payload = archive({
        "debian-binary": b"2.0\n",
        "control.tar.gz": archive({"control": control}),
        "data.tar.gz": archive({f"usr/share/web-apps/{app['id']}/{path}": body for path, body in files.items()}),
    })
    if len(payload) > 72 * 1024 * 1024:
        raise ValueError("IPK 超过 72 MiB")
    output_dir.mkdir(parents=True, exist_ok=True)
    output = output_dir / f"{name}_{version}_{architecture}.ipk"
    descriptor, name = tempfile.mkstemp(dir=output_dir, prefix=".r4-app-")
    temp = Path(name)
    try:
        with os.fdopen(descriptor, "wb") as stream:
            stream.write(payload)
            stream.flush()
            os.fsync(stream.fileno())
        os.link(temp, output)
    finally:
        temp.unlink(missing_ok=True)
    return output, hashlib.sha256(payload).hexdigest()
