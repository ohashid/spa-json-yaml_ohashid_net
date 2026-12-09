/**
 * ビルドで、言語別の index.html (/en/index.html など) を作る Vite のプラグイン (vite.config.ts から使う)。
 * title・description・<html lang>・canonical・hreflang をその言語にする。画面の文字は、読み込んだあと JavaScript が URL のパスから決める。
 */
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { DICTS } from './dicts';
import { LANGS } from './core';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function localize(html: string, siteUrl: string, id: (typeof LANGS)[number]['id']): string {
  const info = LANGS.find((l) => l.id === id)!;
  const m = DICTS[id];
  const url = (path: string) => `${siteUrl}/${path ? `${path}/` : ''}`;
  const links = [
    `<link rel="canonical" href="${url(info.path)}" />`,
    ...LANGS.map((l) => `<link rel="alternate" hreflang="${l.html}" href="${url(l.path)}" />`),
    `<link rel="alternate" hreflang="x-default" href="${url('')}" />`,
  ].join('\n    ');
  return html
    .replace(/<html lang="[^"]*"/, `<html lang="${info.html}"`)
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(m.metaTitle)}</title>\n    ${links}`)
    .replace(/<meta name="description" content="[^"]*"/, `<meta name="description" content="${esc(m.metaDescription)}"`);
}

export function i18nHtml(siteUrl: string): Plugin {
  let outDir = 'dist';
  return {
    name: 'ohashid-i18n-html',
    configResolved(c) {
      outDir = c.build.outDir;
    },
    transformIndexHtml(html) {
      return localize(html, siteUrl, 'ja');
    },
    closeBundle() {
      const base = readFileSync(join(outDir, 'index.html'), 'utf8');
      for (const l of LANGS) {
        if (!l.path) continue;
        mkdirSync(join(outDir, l.path), { recursive: true });
        // 日本語の index.html から作り直す (canonical・hreflang は入れ直す)
        const html = localize(base.replace(/\n\s*<link rel="(canonical|alternate)"[^>]*>/g, ''), siteUrl, l.id);
        writeFileSync(join(outDir, l.path, 'index.html'), html);
      }
    },
  };
}
