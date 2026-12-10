// node tools/play.mjs --level 9 --script checks/record-summons.js --seed 7 --query 'skip&sim&norecord'
// Record the real summon in memory. Its first sample may come much later than its arrival.
const { Recorder } = await import('/src/record.js');
const recorder = new Recorder(g, { manual: true });
recorder.tick();
const start = g.enemies.length;
g.boss._summon();
const arrivals = recorder.lines.map((s) => JSON.parse(s)).filter((r) => r.e === 'spawn');
if (arrivals.length !== 2) throw Error('Expected both new dust-wraiths in the recording');
for (const [offset, r] of arrivals.entries()) {
  const e = g.enemies[start + offset];
  if (r.i !== start + offset || r.kind !== 'dhuli' || r.hp !== e.hp || e.hp !== e.def.hp * 0.6) {
    throw Error('Summoned enemy disagrees with the recording: ' + JSON.stringify(r));
  }
}
return arrivals;
