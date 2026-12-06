import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    // how-to-deploy.md の前提: ハッシュ付きのファイルは dist/assets/ に出力する
    assetsDir: 'assets',
    sourcemap: false,
  },
});
