// The published game is plain files: it has no server of its own to take notes or the gameplay log. Built with a
// collector's address (VITE_COLLECTOR, which the Pages workflow sets), it sends them there instead, and
// collector/worker.js keeps them until `npm run pull`. Without an address nothing is sent anywhere.
// DEVELOPMENT.md, Published game.
export const COLLECTOR = String((import.meta.env && import.meta.env.VITE_COLLECTOR) || '').replace(/\/+$/, '');
// What a log or a note sent there says of the page's address: the game's own switches with the values it reads,
// never whatever else a link carried.
export function query() {
  const q = new URLSearchParams(location.search), keep = [];
  const lv = parseInt(q.get('level'), 10); if (lv > 0 && lv < 100) keep.push('level=' + lv);
  if (q.has('demo')) keep.push(['novice', 'average', 'good', 'owner'].includes(q.get('demo')) ? 'demo=' + q.get('demo') : 'demo');
  if (['low', 'high'].includes(q.get('q'))) keep.push('q=' + q.get('q'));
  for (const k of ['go', 'skip', 'bot', 'record', 'sim']) if (q.has(k)) keep.push(k);
  return keep.length ? '?' + keep.join('&') : '';
}
export async function gzip(text) {
  return new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
}
