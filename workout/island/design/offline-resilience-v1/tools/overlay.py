"""Build a temporary response overlay. Only detached copies receive the patch."""
from contextlib import contextmanager
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory


@contextmanager
def candidate_overlay(root, patch):
    prefix = "workout/island/"
    names = [
        line.removeprefix("+++ b/") for line in patch.read_text().splitlines()
        if line.startswith("+++ b/")
    ]
    assert names and all(name.startswith(prefix) and ".." not in Path(name).parts for name in names)
    with TemporaryDirectory(prefix="island-overlay-") as location:
        detached = Path(location)
        for name in names:
            target = detached / name
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(root / name, target)
        subprocess.run(["git", "apply", str(patch.resolve())], cwd=detached, check=True)
        responses = {"/" + name: (detached / name).read_bytes() for name in names}
        manifest = json.loads((root / prefix / "offline-manifest.json").read_text())
        for name, body in responses.items():
            path = name.removeprefix("/" + prefix)
            if path in manifest["files"]:
                width = len(manifest["files"][path][0])
                manifest["files"][path] = [hashlib.sha256(body).hexdigest()[:width], len(body)]
        responses["/" + prefix + "offline-manifest.json"] = json.dumps(
            manifest, ensure_ascii=False
        ).encode()
        yield responses
