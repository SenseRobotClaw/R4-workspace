/* Run the real browser against App output checked by the R4 CLI. */
const assert = require('node:assert/strict');
const {spawn, execFileSync} = require('node:child_process');
const {once} = require('node:events');
const {mkdtempSync, rmSync} = require('node:fs');
const {tmpdir} = require('node:os');
const {resolve, join} = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const workspace = resolve(process.env.R4_WORKSPACE || join(__dirname, '../..'));
const cli = join(workspace, 'r4');

async function withApp(browser, root, example, mode, options, test) {
  const app = join(root, example);
  execFileSync(cli, ['create', app, '--example', example, '--no-git'], {cwd: root});
  const child = spawn(cli, [mode, app, '--port', '0', ...options], {
    cwd: root, stdio: ['ignore', 'pipe', 'pipe'],
  });
  const closed = once(child, 'close');
  let output = '';
  const ready = new Promise((resolve, reject) => {
    child.stdout.on('data', chunk => {
      output += chunk;
      const url = output.match(/http:\/\/127\.0\.0\.1:\d+\/[^\s]*/);
      if (url) resolve(url[0]);
    });
    child.stderr.on('data', chunk => { output += chunk; });
    child.on('exit', (code) => reject(new Error(`Preview exited with ${code}: ${output}`)));
    child.on('error', reject);
  });
  const timeout = setTimeout(() => child.kill(), 20000);
  let page;
  try {
    const url = await ready;
    clearTimeout(timeout);
    page = await browser.newPage();
    page.setDefaultTimeout(8000);
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.goto(url);
    await test(page);
    assert.deepEqual(pageErrors, []);
    console.log(`${example}: ${mode} browser smoke passed`);
  } finally {
    clearTimeout(timeout);
    if (page) await page.close();
    child.kill();
    await closed;
  }
}

async function main() {
  const root = mkdtempSync(join(tmpdir(), 'r4-browser-'));
  let browser;
  try {
    browser = await chromium.launch({executablePath: process.env.CHROME_EXECUTABLE});
    await withApp(browser, root, 'pomodoro', 'dev', [], async (page) => {
      await page.getByRole('button', {name: '开始', exact: true}).click();
      await page.locator('#clock', {hasText: '24:59'}).waitFor();
      await page.getByRole('button', {name: '暂停', exact: true}).click();
      await page.getByRole('button', {name: '继续', exact: true}).click();
      await page.getByRole('button', {name: '暂停', exact: true}).waitFor();
      await page.getByRole('button', {name: '重置', exact: true}).click();
      await page.locator('#clock', {hasText: '25:00'}).waitFor();
    });
    await withApp(browser, root, 'move-and-verify', 'dev', [], async (page) => {
      await page.getByRole('button', {name: '执行移棋'}).click();
      await page.getByText(/复核完成/).waitFor();
      await page.getByRole('button', {name: '重置为占用目标'}).click();
      await page.getByRole('button', {name: '执行移棋'}).click();
      await page.getByText(/目标格已占用，棋面未改变/).waitFor();
    });
    await withApp(browser, root, 'speech-sample', 'mock', ['--fail', 'tts.speak:TIMEOUT'], async (page) => {
      const action = page.getByRole('button', {name: '播报示例'});
      await action.click();
      await page.getByRole('status').filter({hasText: /Mock.*结果未知/}).waitFor();
      assert(await action.isDisabled());
    });
  } finally {
    if (browser) await browser.close();
    rmSync(root, {recursive: true, force: true});
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
