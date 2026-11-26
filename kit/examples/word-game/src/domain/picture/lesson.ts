/** 主题关的固定词表、流程与判题。仅消费可信棋盘数据，不访问设备或播放音频。 */
import { resolveWordResource, resourceAudioUri } from '../../content/word-resources';
import type { BoardObservation } from '../../platform/ports/survival-extension';
import { assessObservation, FRESH_OBSERVATION_POLICY, observationLetters } from '../survival/observation';
import type { PictureWord } from './content';

export type PictureLessonWord = PictureWord & { spellingUri?: string };
export type PictureLesson = { id: string; title: string; words: readonly PictureLessonWord[] };

/** 主题只引用共用义项和随包音频，不复制图片、释义或词音。 */
function lesson(id: string, title: string, senses: readonly string[]): PictureLesson {
  return { id, title, words: senses.map(senseId => {
    const word = senseId.split('.')[0];
    return { ...resolveWordResource({ word, senseId }), spellingUri: resourceAudioUri(word, 'spell') };
  }) };
}

export const fruitLesson = lesson('fruit', '水果 · 第 1 关', ['apple.n.fruit', 'pear.n.fruit', 'grape.n.fruit']);
export const pictureLessons: readonly PictureLesson[] = [
  fruitLesson,
  lesson('sports', '运动 · 第 1 关', ['run.v.exercise', 'jump.v.exercise', 'swim.v.exercise']),
  lesson('stationery', '文具 · 第 1 关', ['pen.n.writing-tool', 'pencil.n.writing-tool', 'ruler.n.measuring-tool']),
  lesson('drinks', '饮料 · 第 1 关', ['water.n.drink', 'milk.n.drink', 'juice.n.drink']),
  lesson('animals', '动物 · 第 1 关', ['cat.n.animal', 'dog.n.animal', 'duck.n.animal']),
  lesson('transport', '交通工具 · 第 1 关', ['car.n.vehicle', 'bus.n.vehicle', 'bike.n.bicycle']),
];
export type LessonPhase = 'spelling' | 'feedback' | 'complete';

export interface LessonState {
  phase: LessonPhase;
  stage: 'learning' | 'practice';
  index: number;
  word: string;
  missing: string[];
  solved: readonly PictureLessonWord[];
}

/** 只统计当前题缺少的实体字块，包括同一字母的重复数量。 */
function missingLetters(word: string, available: string[]): string[] {
  const missing: Record<string, number> = {};
  for (const letter of word) {
    const index = available.indexOf(letter);
    if (index >= 0) available.splice(index, 1);
    else missing[letter] = (missing[letter] || 0) + 1;
  }
  return Object.keys(missing).sort().map(letter => `${missing[letter]} 块 ${letter}`);
}

export class PictureLessonSession {
  private state: LessonState;
  private capturedAt = 0;

  constructor(readonly lesson: PictureLesson) {
    this.state = { phase: 'spelling', stage: 'learning', index: 0, word: '', missing: [], solved: [] };
  }

  snapshot(): LessonState { return this.state; }

  /** 学完整组后开始独立练习，复用同一词表和判题规则。 */
  startPractice(): void {
    if (this.state.stage === 'learning' && this.state.phase === 'complete') {
      this.state = { phase: 'spelling', stage: 'practice', index: 0, word: '', missing: [], solved: [] };
    }
  }

  /** 由页面在成功读音和反馈收尾后调用，自动进入下一题或完成页。 */
  finishFeedback(): void {
    if (this.state.phase === 'feedback') this.advance();
  }

  private advance(): void {
    const index = this.state.index + 1;
    this.state = { ...this.state, phase: index === this.lesson.words.length ? 'complete' : 'spelling',
      index, word: '', missing: [] };
  }

  /** 只在等待或答题阶段消费新可信帧；拒绝时保留上次结果。 */
  observe(frame: BoardObservation): boolean {
    const { phase, index } = this.state;
    if (phase !== 'spelling') return false;
    if (!assessObservation(frame, { ...FRESH_OBSERVATION_POLICY, inventory: true },
      { after: this.capturedAt, now: Date.now() }).ok) return false;
    this.capturedAt = frame.capturedAtMs!;
    const letters = observationLetters(frame);
    const word = letters.word.join('');
    const target = this.lesson.words[index];
    const correct = word === target.word;
    this.state = { ...this.state, word, phase: correct ? 'feedback' : 'spelling',
      missing: missingLetters(target.word, letters.word.concat(letters.wait)),
      solved: correct ? [...this.state.solved, target] : this.state.solved };
    return true;
  }
}
