import { useEffect, useRef, useState } from 'preact/hooks';
import { initializePlatform, platformSnapshot, subscribePlatform, subscribeRobotKey, getR4Sdk } from '../platform/r4/client';
import { pictureLessons } from '../domain/picture/lesson';
import { PictureLessonScreen } from '../screens/PictureLessonScreen';
import { PictureCard } from '../screens/PictureCard';
import { observePictureBoard, playPictureAudio } from './AppContext';
import '../styles/global.css';

export function App() {
  const [platform, setPlatform] = useState(platformSnapshot);
  const [selected, select] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [round, setRound] = useState(0);
  const [notice, setNotice] = useState('');
  const navigating = useRef(false);
  const usable = platform.connection === 'ready' && !['background', 'shutdown'].includes(platform.runtime);
  useEffect(() => { const stop = subscribePlatform(setPlatform); void initializePlatform(); return stop; }, []);
  useEffect(() => {
    for (const side of ['top', 'right', 'bottom', 'left'] as const)
      document.documentElement.style.setProperty(`--r4-safe-${side}`, `${platform.display?.safeArea?.[side] || 0}px`);
  }, [platform.display]);
  useEffect(() => {
    if (!playing) document.querySelector<HTMLButtonElement>('[data-theme]')?.focus();
    const handle = (key: string) => {
      if (['background', 'shutdown'].includes(platformSnapshot().runtime)) return;
      if (key === 'Back' || key === 'Home') {
        if (playing) document.querySelector<HTMLButtonElement>('[data-picture-exit]:not(:disabled)')?.click();
        else if (usable && !navigating.current) {
          navigating.current = true;
          void getR4Sdk().then(sdk => sdk.navigation?.showLauncher()).then(ok => {
            if (ok !== true) setNotice('无法返回桌面，请从机器人桌面打开本应用。');
          }).catch(() => setNotice('返回桌面失败，请稍后重试。')).finally(() => { navigating.current = false; });
        }
        return;
      }
      const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('main button:not(:disabled):not([hidden])'));
      if (key.startsWith('Arrow')) {
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const step = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1;
        buttons[(index + step + buttons.length) % buttons.length]?.focus();
      } else if (key === 'Enter' && document.activeElement instanceof HTMLButtonElement) document.activeElement.click();
    };
    const stop = subscribeRobotKey(handle);
    const dom = (event: KeyboardEvent) => {
      if (platformSnapshot().capabilities?.runtimeMode === 'local') return;
      if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Enter', 'Home', 'Backspace', 'Escape'].includes(event.key)) {
        event.preventDefault(); if (event.repeat && event.key === 'Enter') return;
        handle(['Backspace', 'Escape'].includes(event.key) ? 'Back' : event.key);
      }
    };
    window.addEventListener('keydown', dom);
    return () => { stop(); window.removeEventListener('keydown', dom); };
  }, [playing, usable]);
  if (playing) return <PictureLessonScreen key={round} lesson={pictureLessons[selected]} usable={usable}
    observe={observePictureBoard} play={playPictureAudio} onBack={() => setPlaying(false)} onRestart={() => setRound(value => value + 1)} />;
  return <main class="shell picture-menu">
    <header><h1>看图拼词</h1></header>
    <div class="spelling-workspace">
      <section class="lesson-card"><PictureCard target={pictureLessons[selected].words[0]} />
        <h2>{pictureLessons[selected].title}</h2><p>看图片、听发音，在棋盘拼词区从左往右摆字母。</p><p>先学 3 个词，再遮住答案练习。本游戏不移动机械臂。</p></section>
      <aside class="word-learning-card theme-actions"><nav aria-label="主题选择">{pictureLessons.map((lesson, index) =>
        <button data-theme aria-pressed={selected === index} onFocus={() => select(index)} onClick={() => { select(index); if (usable) setPlaying(true); else setNotice('请连接机器人后开始实体拼词。'); }}>{lesson.title.split(' · ')[0]}</button>)}</nav>
        <p role="status">{notice || (usable ? '选择主题后按 OK 开始' : platform.connection === 'unavailable' ? '未连接机器人，可预览主题图片。' : '正在连接机器人…')}</p></aside>
    </div>
    <footer class="fixed-hint">方向键选择 · OK 确认 · 返回键退出 · 摆好字母后移开手</footer>
  </main>;
}
