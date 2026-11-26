/** 各玩法共用的离线词条解析器；义项、图片与读音成组解析，不访问设备或网络。 */
import index from './word-resources.json';
import bundledAudio from './audio-manifest.json';
import appManifest from '../../app.json';
const audioManifest: Record<string, string> = {};
for (const key of Object.keys(bundledAudio)) audioManifest[key] = (bundledAudio as Record<string, string>)[key].replace('app:///apps/word-game/', `app:///apps/${appManifest.id}/`);

export interface WordResourceRequest {
  word: string; meaning?: string; senseId?: string; pronunciationWord?: string; language?: string;
}
export interface WordResource extends WordResourceRequest {
  meaning: string; image?: string; audioUri?: string; difficulty?: number;
}
export const wordResourceEntries = index.resources;

/** 保留首段中文释义，去掉词性和括号说明；无资源的词仍可作为文字题目。 */
export function plainMeaning(meaning?: string): string {
  const value = String(meaning || '释义待补充');
  const plain = value.replace(/\([^()]*\)|（[^（）]*）/g, '');
  const part = plain.split(/[,，;；。]/).find(item => /[\u3400-\u9fff]/.test(item));
  return (part || value).replace(/^(?:(?:n|v|vt|vi|adj|adv|prep|pron|conj|int)\.\s*)+/i, '').trim();
}

/** 统一复用公共音频清单，保留 UI 片段与历史语言回退，不复制 MP3。 */
export function resourceAudioUri(text: string, language = 'en-GB'): string | undefined {
  const manifest = audioManifest as Record<string, string>;
  if (/^en(?:-|$)/i.test(language)) {
    const american = manifest[`en-US:${text.trim().toLowerCase()}`];
    if (american) return american;
  }
  return manifest[`${language}:${text}`];
}

/** 显式义项优先；词义不匹配时不配图，同形异音词不猜读音。 */
export function resolveWordResource(request: WordResourceRequest): WordResource {
  const word = request.word.trim().toUpperCase();
  const candidates = wordResourceEntries.filter(entry => entry.word === word);
  const meaning = plainMeaning(request.meaning);
  const entry = request.senseId
    ? candidates.find(item => item.id === request.senseId)
    : request.meaning
      ? candidates.find(item => [item.meaning, ...item.aliases].some(value => plainMeaning(value) === meaning))
      : candidates.find(item => item.default);
  const audio = entry
    ? entry.audioKey ? (audioManifest as Record<string, string>)[entry.audioKey] : undefined
    : request.senseId || candidates.length > 1 ? undefined
      : resourceAudioUri(request.pronunciationWord || request.word, request.language);
  return { ...request, word, meaning: entry?.meaning || meaning, senseId: entry?.id || request.senseId,
    image: entry && 'image' in entry ? entry.image : undefined, audioUri: audio, difficulty: entry?.difficulty };
}
