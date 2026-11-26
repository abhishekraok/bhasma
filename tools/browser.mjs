// Shared by the export and bot scripts: serves the game with Vite and opens it in headless Edge.
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };

export async function open() {
  // Its own port and no project config, so other dev servers are left alone. No file watching: a page must not
  // reload halfway through a ten-minute bot run because someone saved a file.
  // Its own dependency cache too: several of these run at once, and they must not fight the dev servers over one.
  const server = await createServer({ root, configFile: false, logLevel: 'warn', cacheDir: path.join(root, 'node_modules/.vite-tools'), server: { port: 5200 + Math.floor(Math.random() * 700), strictPort: false, open: false, watch: null } }); // a random port: several of these start at once
  await server.listen();
  const url = server.resolvedUrls.local[0];
  const args = ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'];
  const launch = process.platform === 'linux' && fs.existsSync(EDGE) ? () => windowsEdge(args) : () => chromium.launch({ channel: 'msedge', headless: true, args }); // WSL: the Windows Edge
  let shared = null;
  // own = a browser of its own. Pages sharing one browser took turns instead of running side by side.
  const page = async (query, own = false) => {
    const browser = own ? await launch() : (shared ||= await launch());
    const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    p.errors = [];
    p.on('pageerror', (e) => p.errors.push(String(e)));
    if (own) p.on('close', () => browser.close().catch(() => {}));
    await p.goto(url + query, { waitUntil: 'commit', timeout: 120000 }); // callers wait for window.__g themselves; a loaded machine can take a while to build a level
    return p;
  };
  const close = async () => { if (shared) await shared.close(); await server.close(); };
  return { url, page, close };
}

// Under WSL there is no Edge and Linux Chromium only renders in software, so start the Windows Edge headless and drive
// it over its debugging port. WSL's mirrored networking lets it reach this server on localhost.
const EDGE = '/mnt/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
let launches = 0;
async function windowsEdge(args) {
  const temp = execFileSync('cmd.exe', ['/c', 'echo %TEMP%'], { cwd: '/mnt/c' }).toString().trim();
  // A profile of its own (so it never hands off to the Edge you have open) and a port Edge picks itself, read back from
  // that profile: a port we chose could already be another run's Edge, and we would drive and then kill that one.
  const profile = `${temp}\\bhasma-edge\\${process.pid}-${++launches}-${Date.now() % 1e6}`;
  const portFile = path.join(execFileSync('wslpath', ['-u', profile]).toString().trim(), 'DevToolsActivePort');
  const edge = spawn(EDGE, ['--headless', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', ...args, 'about:blank'], { stdio: 'ignore' });
  let browser;
  for (let i = 0; !browser; i++) {
    try { browser = await chromium.connectOverCDP(`http://127.0.0.1:${fs.readFileSync(portFile, 'utf8').split('\n')[0]}`); }
    catch (e) { if (i > 150 || edge.exitCode !== null) throw e; await new Promise((r) => setTimeout(r, 200)); }
  }
  // A connected browser's close() only disconnects: ask Edge itself to quit. Edge also outlives this process
  // (scripts exit without awaiting a page's own browser, or crash), so kill it by its Windows pid on exit.
  const cdp = await browser.newBrowserCDPSession();
  const winPid = (await cdp.send('SystemInfo.getProcessInfo')).processInfo.find((p) => p.type === 'browser').id;
  const dir = path.dirname(portFile);
  let closed = false;
  process.on('exit', () => {
    if (closed) return;
    try { execFileSync('taskkill.exe', ['/PID', String(winPid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  });
  const disconnect = browser.close.bind(browser);
  browser.close = async () => {
    try { await cdp.send('Browser.close'); } catch {}
    closed = true;
    await disconnect().catch(() => {});
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 }); } catch {}
  };
  return browser;
}
