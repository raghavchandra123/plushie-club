// Turns the sound of the TV page on and follows what the band plays from the menu into the games. Nothing is heard outside.
// Usage: node tools/guard.mjs node test/e2e/music.mjs
import { check, sleep, start, until } from './kit.mjs';

const { tv, party, open, inClub, done } = await start({ width: 1920, height: 1080 });
const phones = await party('henry', 'peter', 'kenny', 'dino');

await tv.evaluate(() => {
  window.struck = [];
  for (const type of [OscillatorNode, AudioBufferSourceNode]) {
    const { start: begin } = type.prototype;
    type.prototype.start = function strike(at) { window.struck.push(performance.now()); return begin.call(this, at); };
  }
  const { createDynamicsCompressor } = AudioContext.prototype;
  AudioContext.prototype.createDynamicsCompressor = function tap() {
    const node = createDynamicsCompressor.call(this);
    window.meter = this.createAnalyser();
    window.meter.fftSize = 32768;
    node.connect(window.meter);
    return node;
  };
});
const listen = async (ms) => {
  const from = await tv.evaluate(() => performance.now());
  await sleep(ms);
  return tv.evaluate((since) => {
    const wave = new Float32Array(window.meter.fftSize);
    window.meter.getFloatTimeDomainData(wave);
    const loud = 10 * Math.log10(wave.reduce((sum, x) => sum + x * x, 0) / wave.length + 1e-12);
    return { loud, notes: (window.struck.filter((at) => at > since).length / (performance.now() - since)) * 1000 };
  }, from);
};
const tell = ({ loud, notes }) => `${loud.toFixed(1)} dB, ${notes.toFixed(0)} notes a second`;

await tv.mouse.click(960, 30);
check('a click wakes the band', await until(() => tv.evaluate(() => window.struck.length > 20), 5000));
const menu = await listen(4000);
check('it plays on the menu', menu.loud > -36 && menu.notes > 20, tell(menu));

await open(phones, 'patchwork');
await sleep(800);
const under = await listen(4000);
check('and holds back under a game of thought', under.loud > -45 && under.loud < menu.loud - 1.5 && under.notes < menu.notes * 0.85, tell(under));
await tv.click('#home');
await phones[0].waitForSelector('.cards', { timeout: 8000 });

await open(phones, 'blackrun');
const phaseOf = () => inClub(({ club }) => club.game.state.phase);
const gate = await listen(1500);
await until(async () => (await phaseOf()) === 'run', 9000);
await sleep(700);
await tv.evaluate(() => {
  window.pictures = [];
  let last = performance.now();
  requestAnimationFrame(function count(now) { window.pictures.push(now - last); last = now; requestAnimationFrame(count); });
});
const ride = await listen(8000);
check('the race lets go on the start', ride.notes > gate.notes * 1.3 && ride.loud > -34, `${tell(gate)}, then ${tell(ride)}`);
const pictures = await tv.evaluate(() => window.pictures.slice(10).sort((a, b) => a - b));
const share = (k) => pictures[Math.floor((pictures.length - 1) * k)];
check('and the picture still moves smoothly', share(0.98) < 34, `${(1000 / share(0.5)).toFixed(0)} a second, 98 of 100 within ${share(0.98).toFixed(0)} ms, the slowest ${share(1).toFixed(0)} ms`);
await tv.click('#home');
await phones[0].waitForSelector('.cards', { timeout: 8000 });

await open(phones, 'afterhours');
await until(async () => (await phaseOf()) === 'play', 9000);
const night = await listen(3000);
await inClub(({ club }) => { club.game.state.brave = 6; });
await sleep(900);
const hunt = await listen(3000);
check('ghosts are hunted to a faster tune', hunt.notes > night.notes * 1.15, `${tell(night)}, then ${tell(hunt)}`);
await done();
