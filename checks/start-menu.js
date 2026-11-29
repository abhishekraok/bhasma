// node tools/play.mjs --level 8 --script checks/start-menu.js --query 'norecord'
// Every page of the start menu opens and comes back: a page that throws while it draws leaves the list in place.
g.audio.muted = true;
const menu = document.getElementById('tmenu'), text = () => menu.innerText.replace(/\s+/g, ' ');
const row = (label) => { const el = [...menu.querySelectorAll('.mi')].find(e => e.innerText.trim().toLowerCase().startsWith(label)); if (!el) throw Error(`The start menu has no "${label}": ${text()}`); return el; };
for (const [label, shows] of [['choose a level', /Badami/i], ['settings', /Volume/i], ['controls', /Light attack/i], ['hints', /homa fire/i], ['about', /open source.*github\.com/i]]) {
  row(label).click(); await sleep(120);
  if (!shows.test(text())) throw Error(`"${label}" did not open: ${text().slice(0, 120)}`);
  row('back').click(); await sleep(120);
}
return 'Choose a level, Settings, Controls, Hints and About all open from the start menu.';
