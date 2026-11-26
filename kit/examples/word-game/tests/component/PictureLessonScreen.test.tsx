/** 水果主题关流程回归，使用合成棋盘和音频回执。 */
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fruitLesson } from '../../src/domain/picture/lesson';
import { PictureLessonScreen } from '../../src/screens/PictureLessonScreen';
import { boardFrame } from '../fixtures/game-board';
import type { MotionResult } from '../../src/platform/ports/survival-extension';

beforeEach(() => vi.useFakeTimers());
afterEach(() => { render(null, document.body); vi.useRealTimers(); });
const tick = (ms = 200) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const click = (text: string) => act(async () => {
  const button = Array.from(document.querySelectorAll('button')).find(item => item.textContent === text);
  expect(button).toBeDefined();
  button!.click();
});
const boxes = () => Array.from(document.querySelectorAll('.lesson-box')).map(box => box.textContent);

it('可信帧和有手提示后在 60 ms 复测，保留旧字母框，读取失败后等 180 ms', async () => {
  const tiles = [{ letter: 'A', x: 7, y: 1 }];
  const observe = vi.fn()
    .mockImplementationOnce(async () => ({ kind: 'available', value: boardFrame({
      tiles, gameTiles: tiles, capturedAtMs: Date.now(), boardComplete: true, recognitionTrusted: true, handPresent: false,
    }) }))
    .mockResolvedValueOnce({ kind: 'unavailable', code: 'HAND_PRESENT', reason: '手部遮挡' })
    .mockResolvedValue({ kind: 'unavailable', reason: '读取失败' });
  const play = async () => ({ kind: 'available' as const, value: { completed: true } });
  await act(async () => render(<PictureLessonScreen usable lesson={fruitLesson} observe={observe} play={play}
    onBack={() => {}} onRestart={() => {}} />, document.body));
  await tick(180);
  expect(observe).toHaveBeenCalledTimes(1);
  expect(boxes()[0]).toBe('A✓');
  await tick(59);
  expect(observe).toHaveBeenCalledTimes(1);
  await tick(1);
  expect(observe).toHaveBeenCalledTimes(2);
  expect(boxes()[0]).toBe('A✓');
  expect(document.body.textContent).toContain('请把手移开');
  await tick(60);
  expect(observe).toHaveBeenCalledTimes(3);
  await tick(179);
  expect(observe).toHaveBeenCalledTimes(3);
  await tick(1);
  expect(observe).toHaveBeenCalledTimes(4);
});

it('学习卡同时显示拼写和空框，拼对后重读并自动换词，学完整组再隐藏拼写练习', async () => {
  let word = 'AL';
  let wait = 'PERG';
  let handPresent = false;
  const observe = vi.fn(async () => {
    // 检测数组特意逆序，横坐标对应实际左右位置。
    const tiles = [...word].map((letter, order) => ({ letter, x: 7 - order * .6, y: 1 })).reverse();
    return { kind: 'available' as const, value: boardFrame({
      tiles, gameTiles: [...tiles, ...[...wait].map((letter, index) => ({ letter, x: 7 - index * .6, y: 6 }))],
      capturedAtMs: Date.now(), boardComplete: true, recognitionTrusted: !handPresent, handPresent,
    }) };
  });
  const completed = { kind: 'available' as const, value: { completed: true } };
  let finishSpelling!: (result: typeof completed) => void;
  const play = vi.fn(async (uri: string) => uri === fruitLesson.words[0].spellingUri
    ? new Promise<typeof completed>(resolve => { finishSpelling = resolve; }) : completed);
  const onBack = vi.fn();
  expect(fruitLesson.words.every(card => card.image && card.audioUri)).toBe(true);
  await act(async () => render(<PictureLessonScreen usable lesson={fruitLesson} observe={observe} play={play}
    onBack={onBack} onRestart={() => {}} />, document.body));
  expect(document.querySelector('.lesson-spelling')?.textContent).toBe('APPLE');
  expect(boxes()).toEqual(['', '', '', '', '']);
  expect(play).toHaveBeenCalledWith(fruitLesson.words[0].audioUri);
  expect(Array.from(document.querySelectorAll('button')).some(button => button.textContent === '开始练习')).toBe(false);
  await tick(400);
  expect(document.body.textContent).toContain('还需要 1 块 P');
  expect(boxes()).toEqual(['A✓', 'L×', '', '', '']);

  word = 'APPLE'; wait = 'RG'; handPresent = true; await tick();
  expect(boxes()).toEqual(['A✓', 'L×', '', '', '']);
  expect(document.querySelector('svg[aria-label="赞"]')).toBeNull();
  handPresent = false;
  word = 'APPLEX'; await tick();
  expect(document.body.textContent).toContain('拿掉多余的字母');
  const beforeSuccess = play.mock.calls.length;
  word = 'APPLE'; await tick(400);
  expect(boxes()).toEqual(['A✓', 'P✓', 'P✓', 'L✓', 'E✓']);
  expect(document.querySelector('svg[aria-label="赞"] path')).not.toBeNull();
  expect(document.querySelector('[data-picture-exit]')?.hasAttribute('hidden')).toBe(true);
  expect(document.querySelector('.lesson-sidebar .picture-score')?.textContent).toContain('1/3');
  expect(play.mock.calls.slice(beforeSuccess)).toEqual([[fruitLesson.words[0].spellingUri]]);
  await tick(2400);
  expect(document.querySelector('.lesson-meaning')?.textContent).toBe('苹果');
  expect(play.mock.calls.slice(beforeSuccess)).toEqual([[fruitLesson.words[0].spellingUri]]);
  await act(async () => finishSpelling(completed));
  await tick(400);
  expect(document.querySelector('.lesson-meaning')?.textContent).toBe('梨');
  expect(document.querySelector('.lesson-spelling')?.textContent).toBe('PEAR');
  expect(play).toHaveBeenLastCalledWith(fruitLesson.words[1].audioUri);
  expect(play.mock.calls.slice(beforeSuccess)).toEqual([
    [fruitLesson.words[0].spellingUri], [fruitLesson.words[0].audioUri], [fruitLesson.words[1].audioUri],
  ]);
  expect(boxes()).toHaveLength(4);
  word = 'PEAR'; wait = 'PLG'; await tick(400);
  word = ''; wait = 'APPELRG'; await tick(2400);
  expect(document.querySelector('.lesson-meaning')?.textContent).toBe('葡萄');
  word = 'GRAPE'; wait = 'PL'; await tick(400);
  word = ''; wait = 'APPELRG'; await tick(2400);
  expect(document.querySelector('h2')?.textContent).toBe('学习完成');
  await click('开始练习');
  expect(document.querySelector('.lesson-spelling')).toBeNull();
  expect(boxes()).toHaveLength(5);
  for (const target of fruitLesson.words) {
    word = target.word;
    wait = '';
    await tick(400);
    expect(document.querySelector('svg[aria-label="赞"] path')).not.toBeNull();
    word = '';
    wait = 'APPELRG';
    await tick(2400);
  }
  expect(document.querySelector('h2')?.textContent).toBe('本关完成');
  expect(document.querySelectorAll('.lesson-results li')).toHaveLength(3);
  await click('退出本关');
  expect(onBack).toHaveBeenCalledOnce();
});


it.each(['保存中', '字母录音已发送', '字母录音结果未知'] as const)(
  '成功反馈在%s切到后台，回前台只发送可续播的录音',
  async pausedAt => {
    const tiles = [...'APPLE'].map((letter, order) => ({ letter, x: 7 - order * .6, y: 1 }));
    const observe = async () => ({ kind: 'available' as const, value: boardFrame({
      tiles, gameTiles: tiles, capturedAtMs: Date.now(), boardComplete: true, recognitionTrusted: true, handPresent: false,
    }) });
    const completed = { kind: 'available' as const, value: { completed: true } };
    const [apple, pear] = fruitLesson.words;
    let finishSave!: () => void;
    let finishClip!: (result: MotionResult<{ completed: boolean }>) => void;
    const onAnswer = vi.fn(() => pausedAt === '保存中'
      ? new Promise<void>(resolve => { finishSave = resolve; }) : Promise.resolve());
    const play = vi.fn(async (uri: string) => pausedAt !== '保存中' && uri === apple.spellingUri
      ? new Promise<MotionResult<{ completed: boolean }>>(resolve => { finishClip = resolve; }) : completed);
    const props = { lesson: fruitLesson, observe, play, onAnswer, onBack() {}, onRestart() {} };
    const show = (usable: boolean) => act(async () => render(<PictureLessonScreen usable={usable} {...props} />, document.body));
    await show(true);
    await tick(500);
    expect(onAnswer).toHaveBeenCalledOnce();
    expect(document.body.textContent).toContain('拼对了');
    await show(false);
    await act(async () => {
      if (pausedAt === '保存中') finishSave();
      else finishClip(pausedAt === '字母录音结果未知' ? { kind: 'outcome-unknown', reason: '设备返回结果未知' } : completed);
    });
    await tick(2200);
    const started = pausedAt === '保存中' ? [apple.audioUri] : [apple.audioUri, apple.spellingUri];
    expect(play.mock.calls.map(([uri]) => uri)).toEqual(started);
    await show(true);
    await tick(600);
    expect(document.querySelector('.lesson-meaning')?.textContent).toBe('梨');
    const feedback = pausedAt === '字母录音结果未知' ? [apple.spellingUri] : [apple.spellingUri, apple.audioUri];
    expect(play.mock.calls.map(([uri]) => uri)).toEqual([apple.audioUri, ...feedback, pear.audioUri]);
  },
);
