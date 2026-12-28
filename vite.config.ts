import { readFileSync, copyFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
const B = String(Date.now());
// react Flow always adds cards flagged "dragging" (or not yet measured) to every box selection. select only what the box really covers.
const RULE =
  'if (!node.internals.handleBounds || partiallyVisible || overlappingArea >= area || node.dragging) visibleNodes.push(node);';
const exactSelect = {
  name: 'stz-exact-select',
  enforce: 'pre' as const,
  transform(code: string, id: string) {
    if (!/@xyflow[\\/]system[\\/]dist[\\/]/.test(id) || !code.includes('const getNodesInside')) return;
    if (!code.includes(RULE)) throw new Error('getNodesInside changed: update exactSelect');
    return {
      code: code.replace(
        RULE,
        'if (partially ? (!node.internals.handleBounds || partiallyVisible || overlappingArea >= area || node.dragging) : (area > 0 && overlappingArea >= area)) visibleNodes.push(node);',
      ),
      map: null,
    };
  },
};
export default defineConfig({
  publicDir: false,
  plugins: [
    {
      name: 'flat-entry',
      transformIndexHtml: {
        order: 'pre',
        handler: (_, ctx) => ctx.path === '/index.html' || ctx.path === '/'
          ? readFileSync('entry.html', 'utf8') : _,
      },
      writeBundle() {
        for (const file of ['favicon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icons.svg', 'manifest.webmanifest', 'sw.js'])
          copyFileSync(file, 'dist/' + file);
      },
    },
    exactSelect,
    react(),
    viteSingleFile(),
    {
      name: 'stz-build',
      transformIndexHtml: () => [{ tag: 'meta', attrs: { name: 'stz-build', content: B }, injectTo: 'head' }],
    },
  ],
  base: './',
  define: { __BUILD__: JSON.stringify(B) },
});
