// Shared by the export and bot scripts: serves the game with Vite and opens it in headless Edge.
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };

export async function open({ viewport = { width: 1280, height: 720 } } = {}) {
  // Its own port and no project config, so other dev servers are left alone. No file watching: a page must not
  // reload halfway through a ten-minute bot run because someone saved a file.
  // Its own dependency cache too: several of these run at once, and they must not fight the dev servers over one.
  // A random port, as several of these start at once, from 5360 up: Windows keeps 5357 and 5358 (network discovery).
  // Under WSL a server cannot have 5357 and takes the next, 5358, where the Windows Edge is refused.
  const server = await createServer({ root, configFile: false, logLevel: 'warn', cacheDir: path.join(root, 'node_modules/.vite-tools'), server: { port: 5360 + Math.floor(Math.random() * 540), strictPort: false, open: false, watch: null } });
  await server.listen();
  const url = server.resolvedUrls.local[0];
  const args = ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'];
  const launch = process.platform === 'linux' && fs.existsSync(EDGE) ? () => windowsEdge(args) : () => chromium.launch({ channel: 'msedge', headless: true, args }); // WSL: the Windows Edge
  const browsers = new Set();
  const start = async () => {
    const browser = await launch();
    browsers.add(browser); // kept after it disconnects: close() must still wait for its profile to be deleted
    return browser;
  };
  const load = async (browser, query) => {
    const p = await browser.newPage({ viewport });
    p.errors = [];
    p.on('pageerror', (e) => p.errors.push(String(e)));
    try {
      await p.goto(url + query, { waitUntil: 'commit', timeout: 120000 });
      return p;
    } catch (e) {
      await p.close().catch(() => {});
      throw e;
    }
  };
  let shared;
  // own = a browser of its own. For a shared browser, each page still gets its own context.
  const page = async (query, own = false) => {
    if (!own) return load(await (shared ??= start()), query);
    const browser = await start();
    try {
      const p = await load(browser, query);
      p.on('close', () => browser.close().catch(() => {}));
      return p;
    } catch (e) {
      await browser.close().catch(() => {});
      throw e;
    }
  };
  const levels = async () => {
    const { LEVELS } = await server.ssrLoadModule('/src/levels.js');
    return LEVELS.map(({ id, name }) => ({ id, name }));
  };
  const close = async () => {
    await Promise.allSettled(Array.from(browsers, (browser) => browser.close()));
    await server.close();
  };
  return { url, page, levels, close };
}

// Under WSL there is no Edge and Linux Chromium only renders in software, so start the Windows Edge headless and drive
// it over its debugging port. WSL's mirrored networking lets it reach this server on localhost.
const EDGE = '/mnt/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
let launches = 0;
let windowsTemp;
async function windowsEdge(args) {
  if (!windowsTemp) {
    const native = execFileSync('cmd.exe', ['/c', 'echo %TEMP%'], { cwd: '/mnt/c' }).toString().trim();
    windowsTemp = { native, wsl: execFileSync('wslpath', ['-u', native]).toString().trim() };
    sweepProfiles(path.join(windowsTemp.wsl, 'bhasma-edge'));
  }
  // A profile of its own (so it never hands off to the Edge you have open) and a port Edge picks itself, read back from
  // that profile: a port we chose could already be another run's Edge, and we would drive and then kill that one.
  const name = `${process.pid}-${++launches}-${Date.now() % 1e6}`;
  const profile = `${windowsTemp.native}\\bhasma-edge\\${name}`;
  const dir = path.join(windowsTemp.wsl, 'bhasma-edge', name);
  const portFile = path.join(dir, 'DevToolsActivePort');
  const edge = spawn(EDGE, [
    '--headless', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions',
    '--disable-background-networking', '--disable-sync', '--enable-automation',
    ...args, 'about:blank',
  ], { stdio: 'ignore' });
  let browser;
  for (let i = 0; !browser; i++) {
    try { browser = await chromium.connectOverCDP(`http://127.0.0.1:${fs.readFileSync(portFile, 'utf8').split('\n')[0]}`); }
    catch (e) { if (i > 150 || edge.exitCode !== null) throw e; await new Promise((r) => setTimeout(r, 200)); }
  }
  // A connected browser's close() only disconnects: ask Edge itself to quit. Edge also outlives this process
  // (scripts exit without awaiting a page's own browser, or crash), so kill it by its Windows pid on exit.
  const cdp = await browser.newBrowserCDPSession();
  const winPid = (await cdp.send('SystemInfo.getProcessInfo')).processInfo.find((p) => p.type === 'browser').id;
  const cleanup = () => { // on exit, so it cannot wait asynchronously
    try { execFileSync('taskkill.exe', ['/PID', String(winPid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
    for (let i = 0; i < 10 && fs.existsSync(dir); i++) try { fs.rmSync(dir, { recursive: true, force: true }); } catch { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300); }
  };
  windowsBrowsers.add(cleanup);
  const disconnect = browser.close.bind(browser);
  let closing;
  browser.close = async () => {
    closing ??= (async () => {
      try { await cdp.send('Browser.close'); } catch {}
      await disconnect().catch(() => {});
      // Edge keeps its profile open until it has quite gone, often seconds after being asked; each one left is tens of MB.
      if (edge.exitCode === null) await new Promise((r) => { edge.once('exit', r); setTimeout(r, 10000); });
      for (let i = 0; i < 20 && fs.existsSync(dir); i++) {
        if (i === 10) try { execFileSync('taskkill.exe', ['/PID', String(winPid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
        await fs.promises.rm(dir, { recursive: true, force: true }).catch(() => new Promise((r) => setTimeout(r, 500)));
      }
      windowsBrowsers.delete(cleanup); // only now: a script that exits halfway through closing still cleans up
    })();
    return closing;
  };
  return browser;
}

// Runs that were killed leave their profiles behind: clear those older than any run lasts.
function sweepProfiles(base) {
  fs.promises.readdir(base).then((names) => { for (const n of names) { const d = path.join(base, n); fs.promises.stat(d).then((st) => Date.now() - st.mtimeMs > 6 * 3600e3 && fs.promises.rm(d, { recursive: true, force: true })).catch(() => {}); } }).catch(() => {});
}

const windowsBrowsers = new Set();
process.once('exit', () => { for (const cleanup of windowsBrowsers) cleanup(); });
