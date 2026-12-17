# R4 Web App Quickstart

English · [简体中文](README.md) · [English documentation map](../en/README.md)

## Prepare your computer

Install Git, uv, and Node.js 22. Run these commands from the workspace root. The examples use a POSIX shell. On Windows, use a shell that can run `./r4` and the installed tools.

```sh
uv python install 3.12
uv sync --project kit --locked
```

## Choose a language

Use `./r4 --lang en COMMAND` for English CLI output. Set `R4_LANG=en` to make it the default in your shell. Use `./r4 app init ... --lang en` when you only want English project docs and the initial UI language in localized templates and examples. The App can change its language after launch. The device display name comes from `--name`.

The JavaScript and TypeScript templates include an offline language switch. Localized examples use the same convention. In the key-controlled falling-blocks example (`tetris`), pause the game to change language. The gesture-controlled example (`web-tetris-gesture`) currently has a Chinese interface. In board games and picture spelling, change language from the selection screen. The speech sample still plays Chinese, and device diagnostics can appear in their original language.

## Preview a Pomodoro timer

Use a new App directory. Run:

```sh
./r4 --lang en app init apps/pomodoro --template js --example pomodoro --name "Pomodoro"
./r4 dev apps/pomodoro
```

Open the loopback URL printed in the terminal. Start the timer, pause it, resume it, and reset it. On the timer screen, press Up to focus the language button, then press Enter. You can switch language while the timer runs.

## Test and package

Keep the preview running. Open a second terminal in the workspace root and run:

```sh
./r4 test apps/pomodoro
./r4 package apps/pomodoro output
```

The test command checks the staged files and runs host tests. The package command prints the IPK path and its SHA-256 digest. To install on a robot, use a compatible device and an approved installation path. See the [delivery guide (Chinese)](../delivery/README.md).

| If you see this | Do this |
| --- | --- |
| The App directory already exists | Choose a new App ID and use it in the remaining commands. |
| The browser cannot open the loopback URL | Keep the preview command running and open the exact URL printed in that terminal. |
| A TypeScript App is missing build output | Run `npm ci` and `npm run build` in the App directory, then start the preview again. |

## TypeScript and Vite

Create an App from the blank TypeScript template. Start in the workspace root.

```sh
./r4 --lang en app init apps/my-typescript-app --template ts-vite
cd apps/my-typescript-app
npm ci
npm run build
cd ../..
./r4 dev apps/my-typescript-app
```

## Move a letter block

Create a JavaScript App from the example:

```sh
./r4 app init apps/my-letter-block --template js --example move-letter-block
./r4 dev apps/my-letter-block
```

In the new App, change the target in `board-task.js` from `[6, 6]` to `[7, 6]`. Check normal placement and the occupied-target case in the browser. Run `./r4 simulate apps/my-letter-block` to check simulated pick, place, and homing. For the built-in MuJoCo demonstration, run `./r4 simulate` without an App path. See the [example guide (Chinese)](../../examples/move-letter-block/DEMO.md).
