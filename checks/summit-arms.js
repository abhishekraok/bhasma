// node tools/play.mjs --level 13 --script checks/summit-arms.js --query 'skip&sim&norecord' --seed 42
// Śumbha's six arms (note fb-0019): each weapon the front pair is not using is in the hand of its own arm behind
// them; a broken one is gone from every hand; in the second half all four are back, as fire.
const p = g.player, B = g.boss, X = B.arms, W = B.W;
const tick = (n = 1) => g.step(1 / 60, n);
if (!X || Object.keys(X).length !== 4) throw Error('Expected four arms behind his own two');
g.tp(0, -142, Math.PI); tick(5);
for (let i = 0; i < 900 && !(B.awake && B.state === 'fight'); i++) { p.hp = p.maxHp; tick(); }
if (B.state !== 'fight') throw Error('Śumbha did not rise: ' + B.state);
const own = { bow: X.ul.hand, sword: X.lr.hand, shield: X.ll.fo, mace: X.ur.hand }; // whose arm carries what
const front = { bow: B.rig.armL.hand, sword: B.rig.armR.hand, shield: B.rig.armL.fo, mace: B.rig.armR.hand };
const where = (k) => { const at = W[k].g.parent; return !W[k].g.visible || !at ? 'gone' : at === own[k] ? 'own arm' : at === front[k] ? 'front' : 'somewhere else'; };
const all = () => ['bow', 'sword', 'shield', 'mace'].map(where).join(', ');
const expect = (what, want) => { const got = all(); if (got !== want) throw Error(`${what}: bow, sword, shield, mace should be ${want}, are ${got}`); };
const next = () => { B._shatter(); for (let i = 0; i < 150; i++) { p.hp = p.maxHp; B.cd = 9; tick(); } };

expect('With the bow', 'front, own arm, own arm, own arm');
next(); expect('With sword and shield', 'gone, front, front, own arm');
next(); expect('With the mace', 'gone, gone, gone, front');
next(); expect('With his hands', 'gone, gone, gone, gone');
B.phase = 2; B.arm('sword'); tick(2);
expect('In the second half, sword in hand', 'own arm, front, front, own arm');
if (['bow', 'mace'].some((k) => W[k].mats.some(([m]) => m.material !== B.ghost))) throw Error('In the second half the weapons in his other arms should be fire');
const a0 = X.ur.up.rotation.z; tick(30);
if (X.ur.up.rotation.z === a0) throw Error('His other arms should never be still');
// the bow sits in its fist by the middle of its stave, not by its string
B.rig.root.updateMatrixWorld(true);
const grip = W.bow.contact.localToWorld(p.pos.clone().set(0, 0, 0.5)), fistAt = X.ul.hand.getWorldPosition(p.pos.clone());
if (grip.distanceTo(fistAt) > 0.08) throw Error(`The bow's stave should be in its fist: ${grip.distanceTo(fistAt).toFixed(2)} m away`);
return 'Śumbha carries each weapon he is not using in an arm of its own; broken ones leave every hand; in the second half all four are back as fire.';
