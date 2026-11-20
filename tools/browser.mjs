// Shared by the export and bot scripts: serves the game with Vite and opens it in headless Edge.
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };

export async function open() {
  // Its own port and no project config, so other dev servers are left alone. No file watching: a page must not
  // reload halfway through a ten-minute bot run because someone saved a file.
  const server = await createServer({ root, configFile: false, logLevel: 'warn', server: { port: 5197, strictPort: false, open: false, watch: null } });
  await server.listen();
  const url = server.resolvedUrls.local[0];
  const launch = () => chromium.launch({
    channel: 'msedge', headless: true,
    args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11',
      '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
  });
  let shared = null;
  // own = a browser of its own. Pages sharing one browser took turns instead of running side by side.
  const page = async (query, own = false) => {
    const browser = own ? await launch() : (shared ||= await launch());
    const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    p.errors = [];
    p.on('pageerror', (e) => p.errors.push(String(e)));
    if (own) p.on('close', () => browser.close().catch(() => {}));
    await p.goto(url + query);
    return p;
  };
  const close = async () => { if (shared) await shared.close(); await server.close(); };
  return { url, page, close };
}
