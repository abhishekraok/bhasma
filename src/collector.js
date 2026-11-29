// The published game is plain files: it has no server of its own to take notes or the gameplay log. Built with a
// collector's address (VITE_COLLECTOR, which the Pages workflow sets), it sends them there instead, and
// collector/worker.js keeps them until `npm run pull`. Without an address nothing is sent anywhere.
// DEVELOPMENT.md, Published game.
export const COLLECTOR = String((import.meta.env && import.meta.env.VITE_COLLECTOR) || '').replace(/\/+$/, '');
export async function gzip(text) {
  return new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
}
