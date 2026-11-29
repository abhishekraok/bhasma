// The published game is plain files: it has no server of its own to take notes or the gameplay log. Built with a
// collector's address (VITE_COLLECTOR, which the Pages workflow sets), it sends them there instead, and
// collector/worker.js keeps them until `npm run pull`. Without an address nothing is sent anywhere.
// DEVELOPMENT.md, Published game.
export const COLLECTOR = String((import.meta.env && import.meta.env.VITE_COLLECTOR) || '').replace(/\/+$/, '');
// What a log or a note sent there says of the page's address: the game's own switches, never whatever else a link carried.
export function query() {
  const q = new URLSearchParams(location.search), keep = new URLSearchParams();
  for (const k of ['level', 'go', 'demo', 'q', 'skip', 'bot', 'record', 'sim']) if (q.has(k)) keep.set(k, q.get(k).slice(0, 12));
  const s = keep.toString(); return s ? '?' + s : '';
}
export async function gzip(text) {
  return new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
}
