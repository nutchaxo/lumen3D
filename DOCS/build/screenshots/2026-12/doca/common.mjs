import * as S from '../lib/shots.mjs';
export { S };
export const REPO = 'D:/Coding/WebPlatform/DOCS/documentation';
export const outDir = (lang, ch) => `${REPO}/${lang === 'en' ? 'img-en' : 'img'}/${ch}`;
export const LANGS = (process.env.LANGS || 'en,fr').split(',');
