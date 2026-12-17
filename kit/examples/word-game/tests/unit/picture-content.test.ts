import { expect, it } from 'vitest';
import { pictureLessons, PictureLessonSession } from '../../src/domain/picture/lesson';
import manifest from '../../src/content/audio-manifest.json';
import app from '../../app.json';
const audioRoot = `app:///apps/${app.id}/audio/`;
it('6 个主题的 18 个题目都有对应图片、发音和拼读且不带其他音频', () => {
  expect(pictureLessons).toHaveLength(6);
  const words = pictureLessons.flatMap(lesson => lesson.words);
  expect(words).toHaveLength(18);
  const used = words.flatMap(word => {
    expect(word.image).toMatch(/^\.\/images\/words\//);
    expect(word.audioUri?.startsWith(audioRoot)).toBe(true);
    expect(word.spellingUri?.startsWith(audioRoot)).toBe(true);
    return [word.audioUri, word.spellingUri];
  });
  expect(new Set(used)).toEqual(new Set(Object.values(manifest).map(uri => audioRoot + uri.split('/').pop())));
});
it('每个主题均以学习阶段开始，不能跳过学习直接练习', () => {
  for (const lesson of pictureLessons) {
    const session = new PictureLessonSession(lesson);
    session.startPractice();
    expect(session.snapshot()).toMatchObject({phase:'spelling',stage:'learning',index:0,solved:[]});
  }
});
