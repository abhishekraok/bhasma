// Shared by the headless tools. runBot is evaluated inside the page.
export const botReady = (page) => page.waitForFunction(() => window.__g?.bot?.ready, null, { timeout: 120000 });

export async function runBot(opt) {
  const g = window.__g;
  g.audio.muted = true;
  let raw = g.runSync(opt || { skill: 'average' }, 6000);
  while (raw.startsWith('running')) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    raw = g.runSync(null, 6000);
  }
  return JSON.parse(raw);
}
