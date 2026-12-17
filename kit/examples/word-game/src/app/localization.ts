import type { R4Capabilities, R4PreferenceConnection } from '../platform/r4/application-api';
import type { PictureLesson } from '../domain/picture/lesson';

type Localization = {
  text(zh: string, en: string): string;
  mount(options: { onChange(): void }): void;
  switchLanguage(): void;
  bindDevice(sdk: R4PreferenceConnection, catalog?: R4Capabilities): Promise<void>;
};

declare global {
  interface Window { R4I18n?: Localization }
}

export function t(zh: string, en: string): string {
  return window.R4I18n?.text(zh, en) ?? zh;
}

const themes: Record<string, string> = {
  fruit: 'Fruit', sports: 'Sports', stationery: 'Stationery',
  drinks: 'Drinks', animals: 'Animals', transport: 'Transport',
};

export function lessonTitle(lesson: PictureLesson, short = false): string {
  const theme = themes[lesson.id] ?? lesson.id;
  return t(short ? lesson.title.split(' · ')[0] : lesson.title, short ? theme : theme + ' · Lesson 1');
}
