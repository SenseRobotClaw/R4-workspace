# R4 Workspace

English · [简体中文](README.zh-CN.md) · [R4 product page](https://robot.sensetime.com/r4/)

R4 is the SenseRobot all-in-one board game robot. R4 Workspace contains the SDK, examples, templates, and tools for building Web Apps for R4. Create your own Apps under `apps/`. Each App can have its own Git repository.

Start with the [English Quickstart](kit/docs/getting-started/quickstart-en.md) to create, preview, test, and package a Pomodoro timer. For a workspace extracted from the offline ZIP, open [START-HERE.html](START-HERE.html) and select English. You can also open the [English start page](START-HERE.en.html) directly.

The v0.1.1 release includes continuous hand gestures, pose recognition, and a gesture-controlled falling-blocks example. See the [release notes (Chinese)](docs/release-notes.md) and [example index (Chinese)](kit/examples/README.md).

## Develop and test on your computer

Use browser preview for the interface and offline logic. Use the built-in MuJoCo simulation to test supported robot behavior. The SDK, local tools, examples, and package builder are included in this workspace. The local workflow requires no access to the internal R4 source repositories.

The [English documentation map](kit/docs/en/README.md) connects the Quickstart to testing and packaging. The [Chinese documentation map](docs/README.md) covers SDK capabilities, simulation, device delivery, and troubleshooting.

## Install on a robot

A local IPK is an installation artifact. Device installation requires a compatible target and an approved deployment path. A Launcher card and persistent installation require the platform's registration flow. See the [device delivery guide (Chinese)](kit/docs/delivery/README.md) and [workspace releases (Chinese)](bootstrap/README.md).

## Contribute

Report the goal, first failure, exact reproduction command, and whether the issue occurs in preview, simulation, or on a robot. Include only relevant, redacted logs. See the [contribution guide](CONTRIBUTING.en.md) and the [中文贡献指南](CONTRIBUTING.md).
