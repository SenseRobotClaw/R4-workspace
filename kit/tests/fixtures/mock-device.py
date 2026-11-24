#!/usr/bin/env python3
"""File-backed device adapter for deployment tests."""

import argparse
import hashlib
import json
from pathlib import Path


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("operation")
    parser.add_argument("--target")
    parser.add_argument("--expected")
    parser.add_argument("--manifest", type=Path)
    parser.add_argument("--packages-dir", type=Path)
    parser.add_argument("--app-ipk", type=Path)
    parser.add_argument("--sha256")
    parser.add_argument("--keep-in-launcher", action="store_true")
    args = parser.parse_args()
    root = Path(__file__).parent
    state_path = root / "device.json"
    device = json.loads(state_path.read_text())
    assert device["deviceId"] == args.target
    with (root / "operations").open("a") as log:
        log.write(args.operation + "\n")

    if args.operation == "inspect":
        print(json.dumps(device))
        return
    if args.operation == "preflight":
        print(json.dumps({key: value for key, value in device.items() if key != "packages"}))
        return

    if args.operation == "launcher-support":
        print(json.dumps({"deviceId": device["deviceId"],
                          "persistentRegistration": device.get("launcherSupport", True)}))
        return
    if args.operation == "launcher-status":
        record = root / "registration.json"
        print(record.read_text() if record.exists() else "{}")
        return

    expected = json.loads(args.expected)
    assert expected["identity"] == [
        device.get(key) for key in ("deviceId", "model", "architecture", "bootId", "platformGeneration")
    ]
    assert expected["packages"] == device["packages"]
    assert not any(device[key] for key in ("busy", "outcomeUnknown", "otherController"))
    if args.operation == "sync":
        manifest = json.loads(args.manifest.read_text())
        for item in manifest["packages"]:
            assert hashlib.sha256((args.packages_dir / item["file"]).read_bytes()).hexdigest() == item["sha256"]
        device["packages"] = {item["name"]: item["version"] for item in manifest["packages"]}
        device["platformGeneration"] = manifest["release"]
        state_path.write_text(json.dumps(device))
    elif args.operation == "deploy-app":
        assert hashlib.sha256(args.app_ipk.read_bytes()).hexdigest() == args.sha256
        (root / "installed-app.ipk").write_bytes(args.app_ipk.read_bytes())
        if args.keep_in_launcher and device.get("writeRegistration", True):
            (root / "registration.json").write_text(json.dumps({
                "appSha256": args.sha256, "registered": True, "visible": True, "persistent": True,
            }))
    else:
        parser.error("unsupported operation")


if __name__ == "__main__":
    main()
