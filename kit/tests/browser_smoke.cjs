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
  if (!existingApp) execFileSync(cli, ['create', app, '--example', example, '--no-git', ...(options.lang ? ['--lang', options.lang] : [])], {cwd: root});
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
      lang: 'en', page: {locale: 'en-US', viewport: {width: 800, height: 480}},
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
    for (const [kind, app, heading, chinese, direction] of [
      ['localized-js', process.env.R4_LOCALIZED_JS, 'Device dashboard', '运行状态台', 'ArrowLeft'],
      ['localized-ts', process.env.R4_LOCALIZED_TS, 'R4 App status', 'R4 应用状态', 'ArrowUp'],
    ]) {
      if (!app) continue;
      await withApp(browser, root, kind, 'dev', {app}, async (page) => {
        await page.getByRole('heading', {name: heading, exact: true}).waitFor();
        if (kind === 'localized-js') await page.locator('#refresh, [data-action="refresh"]').focus();
        else await page.locator('#refresh:not(:disabled)').waitFor();
        await page.keyboard.press(direction);
        await page.keyboard.press('Enter');
        await page.getByRole('heading', {name: chinese, exact: true}).waitFor();
        await page.reload();
        assert.equal(await page.locator('html').getAttribute('lang'), 'zh-CN');
      });
    }
    await withApp(browser, root, 'detect-objects', 'dev', {lang: 'en'}, async (page) => {
      await page.getByRole('button', {name: 'Detect once'}).click();
      await page.getByRole('status').filter({hasText: 'Observation displayed'}).waitFor();
      await page.keyboard.press('ArrowUp');
      await page.keyboard.press('Enter');
      await page.getByRole('status').filter({hasText: '同一观察已显示'}).waitFor();
    });
    await withApp(browser, root, 'tetris', 'dev', {lang: 'en'}, async (page) => {
      await page.getByRole('button', {name: 'Start', exact: true}).press('Enter');
      await page.getByRole('button', {name: 'Pause', exact: true}).waitFor();
      assert(await page.locator('#language').isHidden());
      await page.keyboard.press('Escape');
      await page.keyboard.press('ArrowUp');
      await page.keyboard.press('Enter');
      await page.getByRole('button', {name: '继续', exact: true}).waitFor();
    });
    await withApp(browser, root, 'gesture-demo', 'dev', {lang: 'en'}, async (page) => {
      const url = page.url();
      await page.goto(url + '?demo=1');
      await page.getByRole('heading', {name: 'Gesture recognition'}).waitFor();
      await page.getByText('Demo data · no live recognition', {exact: true}).waitFor();
      await page.locator('#language').click();
      await page.getByRole('heading', {name: '手势识别'}).waitFor();
    });
    await withApp(browser, root, 'pose-demo', 'dev', {lang: 'en'}, async (page) => {
      await page.getByRole('button', {name: 'Show example'}).click();
      await page.getByRole('status').filter({hasText: 'Synthetic skeleton · Demo data'}).waitFor();
      await page.locator('#language').click();
      await page.getByRole('heading', {name: '人体姿态识别'}).waitFor();
    });
    await withApp(browser, root, 'play-chess', 'dev', {lang: 'en'}, async (page) => {
      await page.goto(page.url() + '?mock=1');
      await page.getByRole('heading', {name: 'Board games · Choose a game'}).waitFor();
      await page.locator('#app[data-connection-state="ready"]').waitFor();
      await page.locator('[data-action="language"]').click();
      await page.getByRole('heading', {name: '对弈游戏·选择棋种'}).waitFor();
      await page.locator('[data-action="language"]').click();
      await page.getByRole('button', {name: 'Go', exact: true}).click();
      await page.getByRole('heading', {name: 'Choose board size'}).waitFor();
    });
    if (process.env.R4_LOCALIZED_WORD_GAME) {
      await withApp(browser, root, 'word-game', 'dev', {app: process.env.R4_LOCALIZED_WORD_GAME}, async (page) => {
        await page.getByRole('heading', {name: 'Picture spelling'}).waitFor();
        await page.getByRole('button', {name: 'Fruit', exact: true}).waitFor();
        await page.getByRole('button', {name: '简体中文'}).click();
        await page.getByRole('heading', {name: '看图拼词'}).waitFor();
        await page.getByRole('button', {name: '水果', exact: true}).waitFor();
      });
    }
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
      await page.keyboard.press('ArrowUp');
      await page.keyboard.press('Enter');
      await page.getByRole('status').filter({hasText: 'Camera preview is unavailable'}).waitFor();
    });
    await withApp(browser, root, 'speech-sample', 'mock', {args: ['--fail', 'tts.speak:TIMEOUT']}, async (page) => {
      const action = page.getByRole('button', {name: '播报示例'});
      await action.click();
      await page.locator('#status').filter({hasText: /Mock.*结果未知/}).waitFor();
      assert(await action.isDisabled());
      await page.locator('#language').click();
      await page.locator('#status').filter({hasText: /TIMEOUT.*Result unknown/}).waitFor();
      assert(await page.getByRole('button', {name: 'Play sample'}).isDisabled());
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
