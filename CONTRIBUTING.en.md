# Contribute to R4 Workspace

English · [简体中文](CONTRIBUTING.md)

Use English or Chinese in issues and pull requests. Include the goal, first failure, command to reproduce it, and execution mode. State what you observed in the browser, simulation, or on a robot. Share only the relevant redacted log lines.

Read the [workspace overview](README.md) and the [development instructions (Chinese)](AGENTS.md). Test workspace changes with a bundled example or a temporary App. Keep SDK reference changes aligned with the locked platform snapshot.

For a documentation change, run:

```sh
python3 -m unittest kit.tests.test_docs_links
uv run --no-project --with-requirements docs/requirements.txt mkdocs build --strict
git diff --check
```

When you change behavior described in both Quickstarts, update both pages in the same pull request. Follow the [testing guide (Chinese)](kit/docs/guides/testing.md) for code changes.
