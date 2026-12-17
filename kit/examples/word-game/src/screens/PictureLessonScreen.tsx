import { t, lessonTitle } from '../app/localization';
/** 主题学习与实体练习页面。共用图卡和设备端口，串行处理音频与棋盘观察。 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { PictureLessonSession, type LessonState, type PictureLesson, type PictureLessonWord } from '../domain/picture/lesson';
import { reportVisionIssue } from '../application/survival-diagnostic';
import { pointsForWord } from '../domain/survival/rules';
import type { BoardObservation, FeatureResult, MotionResult } from '../platform/ports/survival-extension';
import { PictureCard } from './PictureCard';
import { PictureSuccessIcon } from './PictureSuccessIcon';
import './picture-spelling.css';

const boardPollDelayMs = 60;
const idleDelayMs = 180;

type LessonSpeech = {
  card: PictureLessonWord;
  clips: (string | undefined)[];
  notice: string;
};

/** 创建当前词的播报，缺失资源由播放流程报告。 */
function lessonSpeech(card: PictureLessonWord, spell = false): LessonSpeech {
  return { card, clips: spell ? [card.spellingUri, card.audioUri] : [card.audioUri], notice: '' };
}

interface Props {
  lesson: PictureLesson;
  usable: boolean;
  observe: () => Promise<FeatureResult<BoardObservation>>;
  play: (uri: string) => Promise<MotionResult<{ completed: boolean }>>;
  onBack: () => void;
  onRestart: () => void;
  onAnswer?: (card: PictureLessonWord, stage: LessonState['stage'], hinted: boolean) => Promise<void>;
}

export function PictureLessonScreen({ lesson, usable, observe, play, onBack, onRestart,
  onAnswer }: Props) {
  const [session] = useState(() => new PictureLessonSession(lesson));
  const [state, setState] = useState(session.snapshot());
  const [hint, setHint] = useState(false);
  const hinted = useRef(false);
  const [boardNotice, setBoardNotice] = useState('');
  const [audioNotice, setAudioNotice] = useState('');
  const [saveNotice, setSaveNotice] = useState('');
  const [leaving, setLeaving] = useState(false);
  const pending = useRef<LessonSpeech | undefined>(lessonSpeech(lesson.words[0]));
  const busy = useRef<Promise<number | void>>();
  const celebrateUntil = useRef(0);
  const exiting = useRef(false);
  const root = useRef<HTMLElement>(null);
  const { phase, index, stage } = state;
  const target = lesson.words[index];
  const solvedCount = state.solved.length;
  const score = state.solved.reduce((sum, card) => sum + pointsForWord(card.word), 0);

  /** 发布领域快照，新卡、练习出题和答对各播放一次；新题清除旧提示。 */
  const publish = (before: LessonState) => {
    const after = session.snapshot();
    if (before === after) return;
    if (before.phase !== after.phase || before.index !== after.index || before.stage !== after.stage) {
      setHint(false);
      hinted.current = false;
      pending.current = after.phase === 'complete' ? undefined
        : lessonSpeech(lesson.words[after.index], after.phase === 'feedback' && after.stage !== 'practice');
      if (after.phase === 'feedback') celebrateUntil.current = Date.now() + 2000;
    }
    setState(after);
  };

  // 每轮先处理音频，结束后才继续观察。后台丢弃旧帧，恢复时先等旧调用收尾。
  useEffect(() => {
    if (!usable) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    /** 应用一帧并返回下一轮延时。可信帧和确认有手的帧快速复测，识别失败保留重试间隔。 */
    const readBoard = async () => {
      const before = session.snapshot();
      const result = await observe().catch(() => null);
      if (!active || exiting.current || session.snapshot() !== before) return;
      const valid = result?.kind === 'available' && session.observe(result.value);
      const handPresent = result?.kind === 'available' ? result.value.handPresent : result?.code === 'HAND_PRESENT';
      const notice = valid ? '' : handPresent ? t('请把手移开，让机器人看清字块', 'Move your hands away so the robot can see the letters.')
        : result?.kind === 'available' ? t('暂时没看清字块，请摆正后稍等', 'The letters are unclear. Straighten them and wait.') : t('暂时看不到棋盘，正在重试', 'The board is out of view. Retrying.');
      if (!valid && result?.kind === 'available')
        reportVisionIssue(result.value.observationId, handPresent ? 'hand-present' : 'lesson-observation-rejected', notice);
      setBoardNotice(notice);
      const usedHint = hinted.current;
      publish(before);
      if (session.snapshot().phase === 'feedback' && onAnswer && before.stage !== 'practice') {
        try {
          await onAnswer(lesson.words[before.index], before.stage, usedHint);
        } catch {
          if (active) setSaveNotice(t('有进度未能保存，相关词条可能仍待复习', 'Some progress could not be saved. These words may still be due for review.'));
        }
      }
      return valid || handPresent ? boardPollDelayMs : idleDelayMs;
    };
    /** 发送时移除当前音频。回前台续播未发送片段，结果未知时取消该词剩余片段。 */
    const readWord = async (speech: LessonSpeech) => {
      const current = () => active && !exiting.current && pending.current === speech;
      while (current() && speech.clips.length) {
        const uri = speech.clips.shift();
        const result = uri ? await play(uri).catch(() => null) : null;
        if (result?.kind === 'outcome-unknown') {
          speech.clips.length = 0;
          speech.notice = t('播放结果未确认：', 'Playback result unknown: ') + result.reason;
        } else if (result?.kind !== 'available' || !result.value.completed) {
          speech.notice = result?.kind === 'unavailable' ? t('无法播放：', 'Playback unavailable: ') + result.reason : t('暂时无法完整播放读音', 'The pronunciation could not be played in full.');
        }
      }
      if (current()) {
        pending.current = undefined;
        setAudioNotice(speech.notice);
      }
    };
    const run = async () => {
      await busy.current;
      if (!active || exiting.current) return;
      const speech = pending.current;
      const before = session.snapshot();
      if (speech) busy.current = readWord(speech);
      else if (before.phase === 'spelling') busy.current = readBoard();
      else if (before.phase === 'feedback' && Date.now() >= celebrateUntil.current) {
        session.finishFeedback();
        publish(before);
      }
      const request = busy.current;
      const nextDelay = await request;
      if (busy.current === request) busy.current = undefined;
      if (active && !exiting.current) {
        timer = AppLifecycle.page().timeout(run, pending.current ? 0 : nextDelay ?? idleDelayMs);
      }
    };
    void run();
    return () => { active = false; AppLifecycle.page().clearTimeout(timer); };
  }, [usable, observe, play, session, lesson, onAnswer]);

  useEffect(() => {
    if (usable) root.current?.querySelector<HTMLButtonElement>('button[data-lesson-focus]')?.focus();
  }, [usable, phase, index, stage]);

  /** 退出或重开时先等已发调用结束，避免与其他玩法的调用重叠。 */
  const leave = async (action: () => void) => {
    if (exiting.current) return;
    exiting.current = true;
    setLeaving(true);
    pending.current = undefined;
    await busy.current;
    action();
  };
  const startPractice = () => {
    if (!usable || exiting.current) return;
    const before = session.snapshot();
    session.startPractice();
    publish(before);
  };
  const repeat = () => {
    if (usable && !exiting.current && pending.current?.card !== target) pending.current = lessonSpeech(target);
  };

  return <main ref={root} class="shell robot-game lesson-shell" aria-label={t('主题看图拼词', 'Picture spelling lesson')}>
    <header class="robot-game-header"><h1>{lessonTitle(lesson)}</h1></header>
    <div class="spelling-workspace lesson-workspace">
      <section class="spelling-board-column lesson-card" aria-label={t('图片和字母', 'Picture and letters')}>
        {phase === 'complete' ? <>
          <h2>{stage === 'learning' ? t('学习完成', 'Learning complete') : t('本关完成', 'Lesson complete')}</h2>
          <ul class="lesson-results">{state.solved.map(card => <li key={card.word}>
            <PictureCard target={card} /><span lang="zh-CN">{card.meaning}</span><strong>{card.word}</strong>
          </li>)}</ul>
        </> : <>
          <PictureCard target={target} />
          <strong class="lesson-meaning" lang="zh-CN">{target.meaning}</strong>
          {stage === 'learning' && <strong class="lesson-spelling">{target.word}</strong>}
          <LessonBoxes target={target.word} word={state.word} hint={hint} />
        </>}
      </section>
      <aside class="word-learning-card lesson-sidebar" aria-label={t('进度、积分与操作', 'Progress, score, and controls')}>
        <h2>{stage === 'learning' ? t('学习', 'Learn') : t('练习', 'Practice')}</h2>
        <div class="picture-score">
          <p><strong>{solvedCount}/{lesson.words.length}</strong><span>{t('已拼对', 'Solved')}</span></p>
          <p><strong>{score}</strong><span>{t('本阶段积分', 'Stage score')}</span></p>
        </div>
        <div class="picture-hint">
          {phase !== 'complete' && <p class="lesson-instruction" role="status">{phase === 'feedback'
            ? <><PictureSuccessIcon className="lesson-thumb" label={t('赞', 'Well done')} /> {t('拼对了！', 'Correct!')}</>
            : state.word.length > target.word.length ? t('拿掉多余的字母', 'Remove the extra letters.') : t('在拼词区从左往右摆字母', 'Place letters from left to right in the spelling area.')}</p>}
          {phase === 'spelling' && hint && <p>{t('首字母是 ', 'First letter: ')}{target.word[0]}</p>}
          {!!state.missing.length && <p role="status">{t('还需要 ', 'You need ')}{state.missing.map(item => t(item, item.replace(' 块 ', ' × '))).join(t('、', ', '))}</p>}
          {(boardNotice || audioNotice || !usable) && <p role="status" class="lesson-notice">
            {!usable ? t('应用已暂停', 'App paused') : boardNotice || audioNotice}
          </p>}
          {saveNotice && <p role="status" class="lesson-notice">{saveNotice}</p>}
        </div>
        <nav class="robot-game-actions lesson-actions" aria-label={t('主题关操作', 'Lesson controls')}>
          {phase === 'spelling' && <button data-lesson-focus disabled={!usable || leaving} onClick={repeat}>{t('重听', 'Listen again')}</button>}
          {phase === 'spelling' && stage !== 'learning' &&
            <button disabled={!usable || leaving || hint} onClick={() => {
              if (!exiting.current) { hinted.current = true; setHint(true); }
            }}>{t('提示', 'Hint')}</button>}
          {phase === 'complete' && (stage === 'learning'
            ? <button data-lesson-focus disabled={!usable || leaving} onClick={startPractice}>{t('开始练习', 'Start practice')}</button>
            : stage === 'practice' && <button data-lesson-focus disabled={!usable || leaving} onClick={() => void leave(onRestart)}>{t('再学一次', 'Learn again')}</button>)}
          <button data-picture-exit hidden={phase === 'feedback'} disabled={!usable || leaving}
            onClick={() => void leave(onBack)}>{leaving ? t('正在退出…', 'Exiting…') : t('退出本关', 'Exit lesson')}</button>
        </nav>
      </aside>
    </div>
    <footer class="fixed-hint" role="status">{leaving ? t('正在等待本次识别或播放结束…', 'Waiting for recognition or playback to finish…') : !usable ? t('正在连接或应用已暂停', 'Connecting or paused') : phase === 'complete' ? t('本阶段完成 · 方向键选择 · OK 确认', 'Stage complete · Arrows: Select · OK: Confirm') : phase === 'feedback' ? t('拼对了！请听拼读，稍后进入下一词', 'Correct! Listen to the spelling before the next word.') : boardNotice || audioNotice || t('从左往右摆字母，移开手后自动判断 · 方向键选择 · OK 确认 · 返回键退出', 'Place letters left to right, then move your hands away · Arrows: Select · OK: Confirm · Back: Exit')}</footer>
  </main>;
}

/** WORD ZONE 已排序序列按索引填框，空框和提示不作为识别结果。 */
function LessonBoxes({ target, word, hint }: { target: string; word: string; hint: boolean }) {
  return <div class="lesson-boxes" aria-label={t(`${target.length} 个字母框`, `${target.length} letter slots`)}>
    {[...target].map((expected, index) => {
      const letter = word[index];
      const status = !letter ? 'empty' : letter === expected ? 'correct' : 'incorrect';
      return <span key={index} class={`lesson-box ${status}`}
        aria-label={`${t(`第 ${index + 1} 格`, `Slot ${index + 1}`)} ${letter ? `${letter} ${status === 'correct' ? t('正确', 'correct') : t('请更换', 'replace it')}` : t('空', 'empty')}`}>
        {letter || (hint && index === 0 ? <i>{expected}</i> : '')}
        {letter && <small aria-hidden="true">{status === 'correct' ? '✓' : '×'}</small>}
      </span>;
    })}
  </div>;
}
