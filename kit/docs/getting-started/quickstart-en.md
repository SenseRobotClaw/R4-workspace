# R4 Web App Quickstart

Install Git, Python 3.12 via uv, and Node.js. From the workspace root, run:

```sh
uv sync --project kit --locked
./r4 app init apps/pomodoro
./r4 dev apps/pomodoro
```

Open the loopback URL printed by the command. See the [browser walkthrough](../assets/examples/pomodoro-demo.gif). Start the timer, pause it, resume it, reset it, then select the five-minute break. In another terminal from the workspace root, run:

```sh
./r4 test apps/pomodoro
./r4 package apps/pomodoro output
```

The test command reports host results. The IPK is a local artifact. Installation on a robot requires a supported profile and approved deployment path. See the [delivery guide](../delivery/README.md).

## Move a letter block

If you already have the standalone App at `apps/move-letter-block`, run `./r4 dev apps/move-letter-block` from the workspace root. Check placement and occupied-target handling in the browser. Run `./r4 simulate apps/move-letter-block` to verify the simulated arm motion. For on-device startup homing, board detection and verification, see the [Move Letter Block case study](../case-studies/move-letter-block.md).

For TypeScript, add `--template ts-vite` to the init command and choose a fresh App ID. From the new App directory, run `npm ci` and `npm run build` before starting the R4 preview. Runtime resources are packaged locally. See the [full documentation map](../README.md).
