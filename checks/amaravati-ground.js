// node tools/play.mjs --level 13 --script checks/amaravati-ground.js --query 'skip&sim&norecord' --seed 42
// Level 13's floor is a mesh cut along the edge of the walkable ground. Wherever you can stand there must be deck
// under you (at the walking height, or the 0.35 m lower where slabs and steps are laid on it), and the land far
// below must follow the world when it sinks and turns under the last duel.
const L = g.level, P = L.groundMesh.geometry.attributes.position, fails = [];
const cell = 2, grid = new Map(), key = (i, j) => i * 4096 + j;
for (let t = 0; t < P.count; t += 3) { // triangles by the cells of xz they touch
  const xs = [P.getX(t), P.getX(t + 1), P.getX(t + 2)], zs = [P.getZ(t), P.getZ(t + 1), P.getZ(t + 2)];
  for (let i = Math.floor(Math.min(...xs) / cell); i <= Math.floor(Math.max(...xs) / cell); i++) for (let j = Math.floor(Math.min(...zs) / cell); j <= Math.floor(Math.max(...zs) / cell); j++) { const k = key(i + 2048, j + 2048); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(t); }
}
const deckAt = (x, z) => { // height of the deck over (x, z), or null where there is none
  for (const t of grid.get(key(Math.floor(x / cell) + 2048, Math.floor(z / cell) + 2048)) || []) {
    const ax = P.getX(t), az = P.getZ(t), bx = P.getX(t + 1), bz = P.getZ(t + 1), cx = P.getX(t + 2), cz = P.getZ(t + 2);
    const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(d) < 1e-9) continue;
    const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d, w = 1 - u - v;
    if (u >= -1e-4 && v >= -1e-4 && w >= -1e-4) return u * P.getY(t) + v * P.getY(t + 1) + w * P.getY(t + 2);
  }
  return null;
};
let n = 0, bare = 0, off = 0;
for (let z = 12; z > -168; z -= 0.37) for (let x = -14; x < 14; x += 0.37) {
  if (!L.inside(x, z)) continue; n++;
  const y = deckAt(x, z), h = L.height(x, z);
  if (y == null) { if (bare++ < 5) fails.push(`no deck under ${x.toFixed(2)}, ${z.toFixed(2)}`); }
  else if (y > h + 0.02 || y < h - 0.37) { if (off++ < 5) fails.push(`deck at ${y.toFixed(2)} where you walk at ${h.toFixed(2)} (${x.toFixed(2)}, ${z.toFixed(2)})`); }
}
if (n < 4000) fails.push(`only ${n} points of walkable ground were tried`);
// off the way there is no deck: one step past the edge of the paving you are over cloud
let over = 0;
for (let z = 12; z > -168; z -= 0.9) for (let x = -20; x < 20; x += 0.9) if (L.walkSd(x, z) > 1.1 && deckAt(x, z) != null) over++;
if (over) fails.push(`${over} points more than 1.1 m off the way have deck under them`);
// the land: at rest it lies where it was put; when the world has sunk and turned, the land has too
const U = L.U, rest = U.uLandY.value;
L.startRise(); g.player.invuln = 1e9; g.step(1 / 60, 60 * 9);
if (!(L.drop() > 20)) fails.push(`the world had sunk only ${L.drop().toFixed(1)} m after nine seconds`);
if (Math.abs(U.uLandY.value - (rest - L.drop())) > 0.01) fails.push(`the land is at ${U.uLandY.value.toFixed(1)}, the world sank ${L.drop().toFixed(1)} from ${rest}`);
if (Math.abs(U.uSpin.value - L.spin) > 1e-6 || !(L.spin > 0)) fails.push('the land does not turn with the world');
if (L.treeLight.on) fails.push('the light in the tree still burns over the court after the city has fallen away');
if (fails.length) throw Error(fails.join('; '));
return `Deck lies under all ${n} points of walkable ground and nowhere off it; the land sinks and turns with the world (${L.drop().toFixed(1)} m in nine seconds).`;
