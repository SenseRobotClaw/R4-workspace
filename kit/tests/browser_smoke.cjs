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
  const existingApp = options.app;
  const app = existingApp || join(root, example);
  if (!existingApp) execFileSync(cli, ['create', app, '--example', example, '--no-git'], {cwd: root});
  const child = spawn(cli, [mode, app, '--port', '0', ...(options.args || [])], {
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
    page = await browser.newPage(options.page);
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
    await withApp(browser, root, 'pomodoro', 'dev', {
      page: {locale: 'en-US', viewport: {width: 800, height: 480}},
    }, async (page) => {
      const clock = page.locator('#clock');
      const toggle = page.locator('#toggle');
      const language = page.locator('#language');
      const html = page.locator('html');
      assert.equal(await html.getAttribute('lang'), 'en');
      assert(await toggle.evaluate(button => button === document.activeElement));

      await page.keyboard.press('Enter');
      await toggle.filter({hasText: /^Pause$/}).waitFor();
      await clock.filter({hasText: '24:59'}).waitFor();
      await page.context().setOffline(true);
      await page.keyboard.press('ArrowUp');
      assert(await language.evaluate(button => button === document.activeElement));
      await page.keyboard.press('Enter');
      assert.equal(await html.getAttribute('lang'), 'zh-CN');
      await toggle.filter({hasText: /^暂停$/}).waitFor();
      await clock.filter({hasText: '24:58'}).waitFor();
      assert(await language.evaluate(button => button === document.activeElement));
      await page.keyboard.press('ArrowDown');
      assert(await toggle.evaluate(button => button === document.activeElement));
      await page.keyboard.press('Enter');
      await toggle.filter({hasText: /^继续$/}).waitFor();
      await page.keyboard.press('Enter');
      await toggle.filter({hasText: /^暂停$/}).waitFor();
      await page.getByRole('button', {name: '重置', exact: true}).click();
      await clock.filter({hasText: '25:00'}).waitFor();
      await page.context().setOffline(false);
      await page.reload();
      assert.equal(await html.getAttribute('lang'), 'zh-CN');
      await page.keyboard.press('ArrowUp');
      await page.keyboard.press('Enter');
      assert.equal(await html.getAttribute('lang'), 'en');
      const footer = await page.locator('#key-hint').boundingBox();
      assert(footer.y >= 0 && footer.y + footer.height <= 480);
    });
    await withApp(browser, root, 'move-letter-block', 'dev', {}, async (page) => {
      await page.getByRole('button', {name: '开始移棋'}).click();
      await page.getByText(/已复核/).waitFor();
      await page.getByRole('combobox').selectOption('occupied');
      await page.getByRole('button', {name: '再来一次'}).click();
      await page.getByText(/已占用，棋面保持原样/).waitFor();
    });
    await withApp(browser, root, 'camera-status', 'preview', {}, async (page) => {
      const url = page.url();
      await page.goto(url + '?fixture=frame');
      await page.getByRole('button', {name: '读取一帧'}).click();
      await page.getByRole('status').filter({hasText: 'PC 测试图已显示，会话已关闭'}).waitFor();
      const frame = page.locator('#frame');
      assert.equal(await frame.evaluate(image => image.naturalWidth), 320);

      await page.goto(url + '?fixture=unavailable');
      await page.getByRole('button', {name: '读取一帧'}).click();
      await page.getByRole('status').filter({hasText: '相机预览能力不可用'}).waitFor();
      assert(await frame.isHidden());
    });
    await withApp(browser, root, 'speech-sample', 'mock', {args: ['--fail', 'tts.speak:TIMEOUT']}, async (page) => {
      const action = page.getByRole('button', {name: '播报示例'});
      await action.click();
      await page.locator('#status').filter({hasText: /Mock.*结果未知/}).waitFor();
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
