// Pictures of the web game from the same places as unreal/art/l<level>/shots.json, for side-by-side sheets:
//   node unreal/art/web-shots.mjs [out folder] [level]
// Serves the game as it is on disk (headless Edge, like the export). Every fire is lit, as in the Unreal shots.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { open } from '../../tools/browser.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const level = +(process.argv[3] || 1);
const out = process.argv[2] || path.join(here, '..', 'art-src', 'shots', level === 1 ? 'web' : `web-l${level}`);
fs.mkdirSync(out, { recursive: true });
const shots = JSON.parse(fs.readFileSync(path.join(here, `l${level}`, 'shots.json'), 'utf8')).shots.filter((s) => s.player && !s.eye);
const b = await open();
const page = await b.page(`?level=${level}&skip`);
await page.setViewportSize({ width: 1920, height: 1080 });
await page.waitForFunction(() => window.__g && window.__g.state === 'play', null, { timeout: 120000 });
await page.evaluate(() => { const w = window.__g; for (const s of w.level.shrines) w.level.kindle(s); w.level.setArenaFires(true); if (w.hud && w.hud.show) w.hud.show(false); });
for (const s of shots) {
  await page.evaluate(([x, z, yaw]) => { const w = window.__g; w.tp(x, z, yaw); w.step(1 / 60, 45); }, s.player);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(out, s.name + '.png') });
  console.log('wrote', s.name);
}
if (page.errors.length) console.log('page errors:', page.errors.join(' | '));
await b.close();
