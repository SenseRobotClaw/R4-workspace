import { t } from '../app/localization';
/** 离线图片线索；仅使用匹配义项的资源，缺图或加载失败时显示中文。 */
import { useState } from 'preact/hooks';
import type { PictureWord } from '../domain/picture/content';
import { resolveWordResource } from '../content/word-resources';
export function PictureCard({ target }: { target: PictureWord }) {
  const resource = resolveWordResource(target);
  const [failedImage, setFailedImage] = useState('');
  if (!resource.image || resource.image === failedImage) {
    return <div class="picture-art picture-meaning" role="group" aria-label={t('中文词义', 'Chinese meaning')}>
      <p>{t('中文意思', 'Chinese clue')}</p><strong lang="zh-CN">{resource.meaning}</strong>
    </div>;
  }
  return <img class="picture-art" src={resource.image} role="img"
    alt={t(`${resource.meaning}的图片`, 'Picture clue')} aria-label={t(`${resource.meaning}的图片`, 'Picture clue')}
    onError={() => setFailedImage(resource.image!)} />;
}
