import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { i18nHtml } from './src/i18n/html';

export default defineConfig({
  // 言語別のページ (/en/ など) からも読めるよう、アセットは / からのパスにする
  base: '/',
  plugins: [react(), i18nHtml('https://spa-json-yaml.ohashid.net')],
  build: {
    // how-to-deploy.md の前提: ハッシュ付きのファイルは dist/assets/ に出力する
    assetsDir: 'assets',
    sourcemap: false,
  },
});
