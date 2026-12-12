// node tools/play.mjs --level 1 --script checks/keep-wandering.js --query 'norecord&seed=23'
// Take the onward road from Pause before the victory screen and again after Keep wandering.
g.manual = g.noRender = true;
const p = g.player;
const tick = (n = 1) => g.step(1 / 60, n);
const pause = () => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' })); tick();
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Escape' })); tick();
};
const row = (label, id = 'pmenu') => [...document.querySelectorAll('#' + id + ' .mi')].find(r => r.textContent.startsWith(label));
const chooseNext = () => { row('Choose a level').click(); row('IIKroda').click(); };
const carry = () => JSON.parse(localStorage.getItem('bhasma.carry'));
const confirm = () => {
  if (!row('Stay')?.classList.contains('on') || !row('Go on') || carry()) throw Error('Going on should ask first and default to Stay');
};
const stay = () => {
  row('Stay').click();
  if (carry()) throw Error('Stay should leave all earnings in this level');
};
const transfer = (tejas) => {
  // Intercept the navigation so the check can inspect the transfer on this page.
  window.navigation.addEventListener('navigate', e => e.preventDefault(), { once: true });
  row('Go on').click();
  const kept = carry();
  if (g.state !== 'leaving' || kept?.to !== 2 || kept.level !== p.level || kept.tejas !== tejas) {
    throw Error(`Expected to carry level ${p.level} and ${tejas} tejas to level 2, got ${JSON.stringify(kept)}`);
  }
};
row('Begin', 'tmenu').click(); g.input.wantLock = false; tick(300);
pause();
if (row('Go on')) throw Error('Offered to go on before victory');
chooseNext();
if (!row('Leave') || row('Go on')) throw Error('Offered to carry earnings before victory');
stay(); row('Back').click();
row('Resume').click();
for (const e of g.enemies) if (e !== g.boss) e.dead = e.gone = true;
const { x, z } = g.level.arena;
g.tp(x, z + 4, Math.PI); tick(15);
p.level += 4; p.tejas += 89;
const beforeWin = p.tejas, bossReward = g.boss.def.tejas;
g.boss.hp = 0; g.boss.die(p.vel.clone());
pause();
if (p.tejas !== beforeWin || row('Keep wandering', 'emenu')) throw Error('Expected the boss reward and victory screen to be pending');
chooseNext(); confirm(); stay(); row('Back').click();
row('Go on').click(); confirm(); stay();
row('Go on').click(); confirm(); transfer(beforeWin + bossReward);

// Undo the intercepted departure to exercise the same rewards after their timers settle.
localStorage.removeItem('bhasma.carry'); g.state = 'pause';
stay(); row('Resume').click(); tick(700);
if (p.tejas !== beforeWin + bossReward) throw Error('The boss reward should settle exactly once');
row('Keep wandering', 'emenu').click();
p.level++;
const foe = g.spawn('preta', x, z);
foe.die(p.vel.clone()); tick(61);
const afterWandering = beforeWin + bossReward + Math.round(foe.def.tejas * (g.tier.tejas || 1));
if (p.tejas !== afterWandering) throw Error('The reward collected while wandering should settle exactly once');
pause(); chooseNext(); confirm(); transfer(afterWandering);
return 'Both Pause routes carry current earnings from the moment the boss falls, including rewards that have yet to arrive.';
