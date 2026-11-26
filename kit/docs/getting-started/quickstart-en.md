# R4 Web App Quickstart

Install Git, Python 3.12 via uv, and Node.js. From the workspace root, run:

```sh
uv sync --project kit --locked
./r4 app init apps/pomodoro
./r4 dev apps/pomodoro
```

Open the loopback URL printed by the command. See the [historical browser walkthrough](../assets/examples/pomodoro-demo.gif) for the earlier UI, or the [current gallery](../gallery.md) for the updated layout. Start the timer, pause it, resume it, reset it, then select the five-minute break. In another terminal from the workspace root, run:

```sh
./r4 test apps/pomodoro
./r4 package apps/pomodoro output
```

The test command reports host results. The IPK is a local artifact. Installation on a robot requires a supported profile and approved deployment path. See the [delivery guide](../delivery/README.md).

## Move a letter block

Create the recommended first robot App with `./r4 app init apps/my-letter-block --template js --example move-letter-block`. In the new App, change the target in `board-task.js` from `[6, 6]` to `[7, 6]`. Run `./r4 dev apps/my-letter-block` and check placement and occupied-target handling. Then run `./r4 simulate apps/my-letter-block` to verify simulated pick, place and homing. See the [example guide](../../examples/move-letter-block/DEMO.md) for checks and packaging. Run `./r4 simulate` without an App path to check SDK connectivity and homing in the [built-in MuJoCo demo](../../simulation/mujoco/README.md).

For TypeScript, add `--template ts-vite` to the init command and choose a fresh App ID. From the new App directory, run `npm ci` and `npm run build` before starting the R4 preview. Runtime resources are packaged locally. See the [full documentation map](../README.md).
