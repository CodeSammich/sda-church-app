// Throwaway probe for #432: can a runner unfold the iPhone Duo and shoot both screens?
const { execFileSync, spawnSync } = require('node:child_process');
const { existsSync, mkdirSync, writeFileSync } = require('node:fs');
const { dirname, join } = require('node:path');
const c = require('./capture-ios-screens.cjs');
const WAIT = Number(process.env.WAIT || 12);
const [app, out] = process.argv.slice(2);
const run = (cmd, args) => {
  // The first boot and the install can take many minutes on a slow Mac.
  const slow = /^(bootstatus|install|status_bar)$/.test(args[1]);
  const r = spawnSync(cmd, args, { encoding: 'utf8', timeout: slow ? 20 * 60000 : 120000 });
  const text = `${r.stdout || ''}${r.stderr || ''}`.trim();
  if (r.status !== 0) console.log(`! ${cmd} ${args.join(' ')} -> ${r.status} ${r.error || ''}\n${text.slice(0, 1500)}`);
  return text;
};
const simctl = (...a) => run('xcrun', ['simctl', ...a]);
const PACE = Number(process.env.PACE || 1);
const sleep = (s) => new Promise((d) => setTimeout(d, s * 1000 * PACE));
(async () => {
  mkdirSync(out, { recursive: true });
  const { runtimes } = JSON.parse(execFileSync('xcrun', ['simctl', 'list', 'runtimes', '--json'], { encoding: 'utf8' }));
  for (const r of runtimes) console.log(r.name, r.buildversion, r.identifier, r.isAvailable, (r.supportedDeviceTypes || []).map((t) => t.name).filter((n) => /Duo|17 Pro Max|Pro 13-inch \(M5/.test(n)).join('|'));
  const config = c.loadConfig();
  config.duo = { device: 'iPhone Duo' };
  for (const p of ['ios', 'ipad']) { try { console.log(p, c.pickDevice(config, p)); } catch (e) { console.log(p, 'FAILED', e.message); } }
  const device = c.pickDevice(config, 'duo');
  console.log('duo', device);
  const { udid } = device;
  const bundleId = require('../app.json').expo.ios.bundleIdentifier;
  spawnSync('xcrun', ['simctl', 'boot', udid]);
  console.log(simctl('bootstatus', udid, '-b').split('\n').slice(-2).join('\n'));
  simctl('status_bar', udid, 'override', '--time', '9:41', '--batteryLevel', '100', '--batteryState', 'discharging', '--wifiBars', '3', '--cellularBars', '4');
  simctl('install', udid, app);
  const serveSim = process.env.SERVE_SIM || c.SERVE_SIM;
  // Each screen's display ID, by its width in pixels: 1398 outer, 2007 inner.
  const listing = simctl('io', udid, 'enumerate');
  const displays = {};
  for (const [, id, width] of listing.matchAll(/Screen ID: (\d+)[\s\S]*?Pixel Size: \{(\d+), \d+\}/g)) displays[width] = id;
  const DISPLAY = { outer: displays['1398'], inner: displays['2007'] };
  console.log('displays', DISPLAY);
  if (!DISPLAY.outer || !DISPLAY.inner) throw new Error('Could not find both displays.');
  const data = simctl('get_app_container', udid, bundleId, 'data');
  if (!data.startsWith('/')) throw new Error('The app is not installed.');
  console.log('serve-sim', run(serveSim, ['--detach', udid]).slice(0, 300));
  await sleep(8);
  const byName = new Map(c.planCaptures(config, 'ios').map((s) => [s.name, s]));
  let taken = 0;
  const shoot = (name, screens) => {
    for (const screen of screens) {
      const file = join(out, `${name}-${screen}.png`);
      for (let i = 0; i < 3 && !existsSync(file); i++) simctl('io', udid, 'screenshot', '--type=png', '--mask=ignored', `--display=${DISPLAY[screen]}`, file);
      if (existsSync(file)) taken += 1; else console.log('MISSING', file);
    }
  };
  const fold = async (deg) => {
    for (let i = 1; i <= 4; i++) {
      const r = spawnSync(serveSim, ['fold', String(deg), '-d', udid], { encoding: 'utf8', timeout: 60000 });
      console.log(`fold ${deg} try ${i}: exit ${r.status} ${`${r.stdout}${r.stderr}`.trim().slice(-300)}`);
      if (r.status === 0) break;
      await sleep(5);
    }
    await sleep(5);
  };
  const open = async (name, route) => {
    const shot = byName.get(name);
    if (!shot) throw new Error(`No shot ${name}`);
    spawnSync('xcrun', ['simctl', 'terminate', udid, bundleId]);
    const manifest = c.manifestPath(data, bundleId);
    mkdirSync(dirname(manifest), { recursive: true });
    writeFileSync(manifest, JSON.stringify(c.buildManifest(shot.settings, route || shot.route)));
    simctl('launch', udid, bundleId);
    await sleep(WAIT);
  };
  const bible = (id) => `bible?bookId=GEN&chapter=1&translationId=${id}`;
  // name, the shot whose settings it uses, and another route.
  const closed = [['genesis-en', 'home-default', bible('BSB')], ['genesis-zh', 'home-zh', bible('cmn_cuv')], ['bible-dual-default'],
    ['first-visit-default'], ['sabbath-and-name-default'], ['bulletin-default'], ['hymnal-default'], ['about-sda-default'], ['you-default'], ['library-default']];
  await open('home-default'); // The first launch is the slowest.
  await fold(180);
  await fold(0); // The Duo may have been left open.
  for (const [name, from, route] of closed) { await open(from || name, route); shoot(`closed-${name}`, ['outer']); }
  console.log(`${taken} of 10 shots taken`);
  if (taken < 10) process.exitCode = 1;
})().catch((e) => { console.error(e); process.exit(1); });
