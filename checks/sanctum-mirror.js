// node tools/play.mjs --level 1 --seed 561 --script checks/sanctum-mirror.js --query 'skip&bot&sim'
const { renderer, level } = g;
const water = level.water, target = water.getRenderTarget(), gl = renderer.getContext();
const before = water.onBeforeRender, after = water.onAfterRender, setTarget = renderer.setRenderTarget;
let reflected, query;
renderer.setRenderTarget = function (rt, ...args) {
  if (rt === target) reflected++;
  return setTarget.call(this, rt, ...args);
};
// Measure the water surface itself after the optional reflected scene has finished rendering.
water.onBeforeRender = function (...args) {
  before.apply(this, args);
  query = gl.createQuery();
  gl.beginQuery(gl.ANY_SAMPLES_PASSED, query);
};
water.onAfterRender = function (...args) {
  gl.endQuery(gl.ANY_SAMPLES_PASSED);
  after.apply(this, args);
};
g.player.invuln = Infinity;
async function check(name, x, z, expected, visible) {
  g.tp(x, z);
  reflected = 0; query = null;
  g.shot(26);
  if (!query) throw Error(name + ': water outside the camera frustum');
  try {
    for (let i = 0; i < 100 && !gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE); i++) await sleep(20);
    if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) throw Error(name + ': visibility query timed out');
    const seen = gl.getQueryParameter(query, gl.QUERY_RESULT);
    if (reflected !== expected || (seen && !reflected) || (visible && !seen)) {
      throw Error(name + ': ' + reflected + ' reflection passes, visible water = ' + seen);
    }
  } finally { gl.deleteQuery(query); }
}
try {
  await check('Burning ground', 0, 5.6, 0);
  await check('Banyan path', 2, -23, 0);
  await check('Forecourt entrance', -1, -43, 0);
  await check('Sanctum', 0, -125.5, 1, true);
  await check('Forecourt exit', -1, -68, 1);
} finally {
  water.onBeforeRender = before;
  water.onAfterRender = after;
  renderer.setRenderTarget = setTarget;
}
return 'Every skipped reflection was hidden. Visible sanctum water drew its reflection.';
