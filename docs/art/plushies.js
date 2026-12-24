export const PLUSHIES = [
  { id: 'henry', name: 'Mr. Henry', kind: 'Highland cow' },
  { id: 'dino', name: 'Mr. Green Dinosaur', kind: 'dinosaur' },
  { id: 'pugly', name: 'Pugly', kind: 'pug' },
  { id: 'brock', name: 'Brock', kind: 'bulldog' },
  { id: 'jasper', name: 'Jasper', kind: 'Chow Chow' },
  { id: 'kenny', name: 'Kenny', kind: 'koala' },
  { id: 'jeffrey', name: 'Jeffrey', kind: 'giraffe' },
  { id: 'peter', name: 'Peter', kind: 'pig' },
];

let serial = 0;

const R = (v) => Math.round(v * 10) / 10;
const num = (...v) => v.map((n, i) => { const s = String(R(n)).replace(/^(-?)0\./, '$1.'); return i && s[0] !== '-' ? ' ' + s : s; }).join('');
const rng = (seed) => { let s = seed * 7919; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
const sym = (cx, cy, half) => [...half.map(([x, y]) => [cx + x, cy + y]), ...half.slice(1, -1).reverse().map(([x, y]) => [cx - x, cy + y])];
const oval = (cx, cy, rx, ry, tilt = 0, n = 10) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2 - Math.PI / 2, t = (tilt * Math.PI) / 180, x = Math.cos(a) * rx, y = Math.sin(a) * ry;
  return [cx + x * Math.cos(t) - y * Math.sin(t), cy + x * Math.sin(t) + y * Math.cos(t)];
});

function bends(pts) {
  const at = (i) => pts[(i + pts.length) % pts.length];
  return pts.map((p, i) => {
    const a = at(i - 1), c = at(i + 1), d = at(i + 2);
    return [p, [p[0] + (c[0] - a[0]) / 6, p[1] + (c[1] - a[1]) / 6], [c[0] - (d[0] - p[0]) / 6, c[1] - (d[1] - p[1]) / 6], c];
  });
}
const blob = (pts) => `M${num(...pts[0])}C${bends(pts).map(([, a, b, c]) => num(...a, ...b, ...c)).join(' ')}Z`;

function walk(pts, count, jitter, rand) {
  const line = bends(pts).flatMap(([p, a, b, c]) => Array.from({ length: 12 }, (_, i) => {
    const t = i / 12, u = 1 - t;
    return [0, 1].map((k) => u * u * u * p[k] + 3 * u * u * t * a[k] + 3 * u * t * t * b[k] + t * t * t * c[k]);
  }));
  const far = [0];
  line.forEach((p, i) => { const q = line[(i + 1) % line.length]; far.push(far[i] + Math.hypot(q[0] - p[0], q[1] - p[1])); });
  const total = far.at(-1);
  return Array.from({ length: count }, (_, i) => {
    const d = ((i + (rand() - 0.5) * jitter + count) % count) * (total / count);
    let k = far.findIndex((f) => f > d) - 1;
    if (k < 0) k = line.length - 1;
    const p = line[k], q = line[(k + 1) % line.length], len = far[k + 1] - far[k] || 1, t = (d - far[k]) / len;
    return { x: p[0] + (q[0] - p[0]) * t, y: p[1] + (q[1] - p[1]) * t, tx: (q[0] - p[0]) / len, ty: (q[1] - p[1]) / len };
  });
}

function fur(pts, { n = 30, len = 8, fall = 0, lean = 0, seed = 1, vary = 0.5, jitter = 0.5 } = {}) {
  const rand = rng(seed), at = walk(pts, n, jitter, rand);
  let x = R(at[0].x), y = R(at[0].y), d = `M${num(x, y)}`;
  const quad = (cx, cy, ex, ey) => { d += `q${num(cx - x, cy - y, ex - x, ey - y)}`; x += R(ex - x); y += R(ey - y); };
  at.forEach((p, i) => {
    const q = at[(i + 1) % n], mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2, gap = Math.hypot(q.x - p.x, q.y - p.y);
    let dx = p.ty + lean * p.tx, dy = -p.tx + lean * p.ty + fall;
    const m = Math.hypot(dx, dy) || 1; dx /= m; dy /= m;
    const l = len * (1 - vary / 2 + rand() * vary);
    const tx = mx + dx * l, ty = my + dy * l;
    quad(p.x + dx * l * 0.6 - p.tx * gap * 0.12, p.y + dy * l * 0.6 - p.ty * gap * 0.12, tx, ty);
    quad(q.x + dx * l * 0.35, q.y + dy * l * 0.35, q.x, q.y);
  });
  return d + 'Z';
}

const hairs = (pts, n, len, color, { fall = 0.3, seed = 1, o = 0.4, w = 1 } = {}) => {
  const rand = rng(seed);
  return line(walk(pts, n, 0.9, rand).map(({ x, y, tx, ty }) => {
    const dx = ty, dy = fall - tx, m = Math.hypot(dx, dy) || 1, l = (len * (0.6 + rand() * 0.8)) / m, bow = (rand() - 0.5) * len * 0.3, a = (rand() - 0.5) * len;
    return `M${num(x + dx * a / m, y + dy * a / m)}q${num(dx * l * 0.5 + bow, dy * l * 0.5, dx * l, dy * l)}`;
  }).join(''), color, w, `opacity="${o}"`);
};

const lock = (x0, y0, x1, y1, w, bend = 0) => {
  const mx = x0 + (x1 - x0) * 0.55 + bend, my = y0 + (y1 - y0) * 0.55;
  return `M${num(x0 - w * 0.4, y0)}Q${num(mx - w * 0.75, my, x1, y1)}Q${num(mx + w * 0.75, my, x0 + w * 0.4, y0)}Q${num(x0, y0 - w * 0.55, x0 - w * 0.4, y0)}Z`;
};

const part = (cls, x, y, inner, turn = 0) => {
  const g = `<g class="${cls}" style="transform-box:view-box;transform-origin:${x}px ${y}px">${inner}</g>`;
  return turn ? `<g transform="rotate(${turn} ${x} ${y})">${g}</g>` : g;
};
const path = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
const shag = (pts, opts, fill, more = '') => path(fur(pts, opts), fill, `stroke="${fill}" stroke-width="2.2" stroke-linejoin="round" ${more}`);
const line = (d, color, w = 2, more = '') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
const plush = (d, fill, nap, w = 1.6) => `<path d="${d}" fill="${fill}" stroke="${nap}" stroke-width="${w}" stroke-dasharray=".5 .4 .8 .6 .4 .7 .6 .3"/>`;
const seam = (d, color, w = 1.3) => line(d, color, w * 2.4, 'opacity=".16"') + line(d, color, w, 'stroke-dasharray="3.2 2.8" opacity=".8"');
const thread = (d, ink, w, shine = '#fff') => line(d, ink, w) + line(d, shine, w * 0.32, 'stroke-dasharray="1.5 1.7" opacity=".34"');
const crease = (d, dark, light, w = 2) => line(d, light, w, 'opacity=".55" transform="translate(0 1.5)"') + line(d, dark, w, 'opacity=".55"');
const limb = (d, w, [light, base, dark]) => line(d, dark, w) + `<path d="${d}" fill="none" stroke="${dark}" stroke-width="${w + 1.6}" stroke-dasharray=".5 .4 .8 .6 .4 .7 .6 .3"/>`
  + line(d, base, R(w - Math.min(3.4, w * 0.3)), 'transform="translate(-.8 -.8)"') + line(d, light, w * 0.34, `opacity=".55" transform="translate(${num(-w * 0.17, -w * 0.15)})"`);

const hoof = (k, x, y, s, tones, nap) => [1, -1].map((m) => plush(blob(oval(x - m * 5.1 * s, y, 6.6 * s, 9.4 * s, m * 9, 8)), k.ball(tones), nap, 1.6)).join('');
const hug = (list) => list.map((p) => 'M' + num(...p) + 'Z').join('');

function kit(mood) {
  const uid = `plush${(++serial).toString(36)}-`, defs = [], made = new Map();
  let pairs = 0;
  const make = (key, build) => {
    if (!made.has(key)) { made.set(key, uid + made.size); defs.push(build(made.get(key))); }
    return `url(#${made.get(key)})`;
  };
  const stop = (o, c, a) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? '' : ` stop-opacity="${a}"`}/>`;
  const ball = ([light, base, dark], x = 0.36, y = 0.24, r = 0.86) => make(`b${light}${base}${dark}${x}${y}${r}`, (id) =>
    `<radialGradient id="${id}" cx="${x}" cy="${y}" r="${r}">${stop(0, light)}${stop(0.5, base)}${stop(1, dark)}</radialGradient>`);
  const fade = (stops, x2 = 0, y2 = 1) => make(`f${stops}${x2}${y2}`, (id) =>
    `<linearGradient id="${id}" x2="${x2}" y2="${y2}">${stops.map((c, i) => stop(R((i / (stops.length - 1)) * 100) / 100, c)).join('')}</linearGradient>`);
  const glow = (cx, cy, rx, ry, color, o = 0.4) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${make(`g${color}`, (id) =>
    `<radialGradient id="${id}">${stop(0.1, color)}${stop(0.55, color, 0.55)}${stop(1, color, 0)}</radialGradient>`)}" opacity="${o}"/>`;
  const clip = (d) => make(`c${d}`, (id) => `<clipPath id="${id}"><path d="${d}"/></clipPath>`);
  const pair = (inner) => {
    const id = `${uid}m${pairs += 1}`;
    return `<g id="${id}">${inner}</g><use href="#${id}" transform="matrix(-1 0 0 1 200 0)"/>`;
  };
  const fluff = (d, cx, cy, coats) => {
    const id = `${uid}m${pairs += 1}`;
    return coats.map(([tones, size, turn, drop], i) => {
      const ink = `fill="${ball(tones)}" stroke="${ball(tones)}" stroke-width="2.2" stroke-linejoin="round"`;
      return i ? `<use href="#${id}" ${ink} transform="translate(${cx} ${cy + drop}) rotate(${turn}) scale(${size}) translate(${-cx} ${-cy})"/>` : `<g ${ink}><path id="${id}" d="${d}"/></g>`;
    }).join('');
  };
  const duo = (cls, x, y, inner, turn = 0) => {
    const id = uid + cls;
    return part(`p-${cls}-l`, x, y, `<g id="${id}">${inner}</g>`, turn) + part(`p-${cls}-r`, 200 - x, y, `<use href="#${id}" transform="matrix(-1 0 0 1 200 0)"/>`, -turn);
  };
  const satin = (d, tones) => path(d, ball(tones, 0.4, 0.15, 0.8)) + path(d, make('satin', (id) =>
    `<pattern id="${id}" width="2" height="2" patternUnits="userSpaceOnUse" patternTransform="rotate(8)"><path d="M.5 0V2" stroke="#fff" stroke-width=".5" opacity=".13"/></pattern>`));

  const shine = (x, y, r) => `<circle cx="${R(x - r * 0.32)}" cy="${R(y - r * 0.38)}" r="${R(r * 0.31)}" fill="#fff"/>`;
  const bead = (x, y, r, iris, dim) => `<circle cx="${x}" cy="${y + 0.6}" r="${R(r + 1.5)}" fill="#1a0f0c" opacity=".28"/>`
    + (iris ? `<circle cx="${x}" cy="${y}" r="${r}" fill="${iris}"/>` : '')
    + `<circle cx="${x}" cy="${y}" r="${R(iris ? r * 0.76 : r)}" fill="${ball(['#5a4640', '#241815', '#0f0908'], 0.5, 0.95, 0.9)}"/>`
    + (dim ? '' : shine(x, y, r)) + `<circle cx="${R(x + r * 0.36)}" cy="${R(y + r * 0.4)}" r="${R(r * 0.14)}" fill="#fff" opacity=".7"/>`;

  function eyes({ at, r, ink = '#2a1a15', iris, brow = ink, lift = r * 1.9, w = Math.max(2.4, r * 0.42), lid }) {
    const [[lx, y], [rx]] = at, mid = (lx + rx) / 2;
    const each = (draw) => draw(lx, -1) + draw(rx, 1);
    const bw = R(w * 0.86);
    let s = '';
    if (mood === 'joy') s = each((x) => thread(`M${num(x - r * 1.15, y + r * 0.5)}Q${num(x, y - r * 1.5, x + r * 1.15, y + r * 0.5)}`, ink, R(w * 1.15)));
    else if (mood === 'sleepy') s = each((x) => thread(`M${num(x - r * 1.15, y)}Q${num(x, y + r * 1.35, x + r * 1.15, y)}`, ink, w));
    else if (mood === 'think') s = each((x) => `<circle cx="${x}" cy="${y}" r="${R(r * 1.14)}" fill="#fff8ea"/><circle cx="${x}" cy="${y}" r="${R(r * 1.14)}" fill="none" stroke="#1a0f0c" stroke-width="1" opacity=".35"/>${bead(R(x + r * 0.34), R(y - r * 0.38), R(r * 0.8), iris)}`);
    else s = each((x) => lid && mood === 'happy' ? bead(x, y, r, iris, true) + lid(x, y, r, x < mid ? -1 : 1) + shine(x, y + r * 0.45, r * 0.85) : bead(x, y, mood === 'shh' ? R(r * 1.06) : r, iris));
    if (mood === 'oops') s += each((x, k) => thread(`M${num(x - k * r, y - lift - r * 0.3)}Q${num(x + k * r * 0.2, y - lift - r * 0.25, x + k * r * 1.2, y - lift + r * 0.65)}`, brow, bw));
    if (mood === 'shh') s += each((x) => thread(`M${num(x - r, y - lift)}Q${num(x, y - lift - r * 0.8, x + r, y - lift)}`, brow, bw));
    if (mood === 'think') s += thread(`M${num(rx - r, y - lift - r * 0.3)}Q${num(rx, y - lift - r * 1.2, rx + r * 1.1, y - lift - r * 0.3)}`, brow, bw) + thread(`M${num(lx - r, y - lift)}Q${num(lx, y - lift - r * 0.55, lx + r, y - lift + r * 0.1)}`, brow, bw);
    return part('p-eyes', mid, y, s);
  }

  function mouth({ x, y, w, ink = '#3a211b', stem = 0, inside = '#7c2632', tongue = '#ee8f94', stitch = '#d2453a', t = 2.4, sew = Math.max(w, 16), happy, joy = 1.35 }) {
    const up = stem ? `M${num(x, y - stem)}V${R(y)}` : '';
    if (mood === 'joy') {
      const d = `M${num(x - w, y)}Q${num(x, y + w * 0.3, x + w, y)}C${num(x + w * 0.95, y + w * joy, x - w * 0.95, y + w * joy, x - w, y)}Z`;
      return (up ? thread(up, ink, t) : '') + path(d, inside, `stroke="${ink}" stroke-width="${R(t * 0.8)}" stroke-linejoin="round"`)
        + path(`M${num(x - w * 0.5, y + w * joy * 0.62)}Q${num(x, y + w * joy * 0.28, x + w * 0.5, y + w * joy * 0.62)}Q${num(x, y + w * joy * 0.86, x - w * 0.5, y + w * joy * 0.62)}Z`, tongue);
    }
    if (mood === 'oops') return thread(`${up}M${num(x - w * 0.72, y + w * 0.42)}q${num(w * 0.18, -w * 0.42, w * 0.48, -w * 0.2)}t${num(w * 0.48, 0)}t${num(w * 0.48, w * 0.2)}`, ink, t);
    if (mood === 'sleepy') return thread(`${up}M${num(x - w * 0.42, y)}Q${num(x, y + w * 0.5, x + w * 0.42, y)}`, ink, t);
    if (mood === 'think') return thread(`${up}M${num(x - w * 0.3, y + w * 0.2)}Q${num(x + w * 0.3, y + w * 0.25, x + w * 0.8, y - w * 0.12)}`, ink, t);
    if (mood === 'shh') {
      const c = sew * 0.17, at = [-1, -0.5, 0, 0.5, 1].map((k) => [x + k * sew, y + 1 + sew * 0.13 * (1 - k * k)]);
      return thread(`M${num(x - sew * 1.28, y - 0.6)}Q${num(x, y + sew * 0.36, x + sew * 1.28, y - 0.6)}`, ink, t)
        + line(at.map(([a, b]) => `M${num(a - c, b - c * 1.25)}l${num(2 * c, 2.5 * c)}m0${num(-2.5 * c)}l${num(-2 * c, 2.5 * c)}`).join(''), stitch, R(t * 0.8));
    }
    return happy ?? thread(stem
      ? `${up}M${num(x - w, y - w * 0.12)}Q${num(x - w * 0.5, y + w * 0.62, x, y)}Q${num(x + w * 0.5, y + w * 0.62, x + w, y - w * 0.12)}`
      : `M${num(x - w, y)}Q${num(x, y + w * 0.85, x + w, y)}`, ink, t);
  }

  return { mood, defs, pair, duo, fluff, joy: mood === 'joy', ball, fade, glow, clip, satin, bead, eyes, mouth };
}

const DRAW = { henry, dino, pugly, brock, jasper, kenny, jeffrey, peter };
const TILT = { sleepy: 4, think: -5 };

export function plushie(id, mood = 'happy') {
  const k = kit(mood), t = DRAW[id](k, false);
  const inner = (t.tail?.() ?? '') + part('p-body', 100, 212, t.body()) + t.arms() + part('p-head', ...t.neck, t.head(), (TILT[mood] ?? 0) * (t.sway ?? 1));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 220" aria-hidden="true"><defs>${k.defs.join('')}</defs>${inner}</svg>`;
}

export function plushieHead(id, mood = 'happy') {
  const k = kit(mood), t = DRAW[id](k, true), [x, y, size] = t.crop, s = 100 / size;
  const inner = `<g transform="scale(${Math.round(s * 1000) / 1000}) translate(${-x} ${-y})">${t.under?.() ?? ''}${part('p-head', ...t.neck, t.head())}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" aria-hidden="true"><defs>${k.defs.join('')}</defs>${inner}</svg>`;
}

function henry(k, icon) {
  const coat = ['#f3a557', '#d4722c', '#96441a'], under = ['#d97f38', '#b95a22', '#7d3512'];
  const horny = ['#94705a', '#61443a', '#39251f'], cream = ['#fdeacb', '#efcb9c', '#c8935d'];
  const locks = (list, tones) => path(list.flatMap(([x, y, a, b, w, c]) => [lock(100 - x, y, 100 - a, b, w, -c), lock(100 + x, y + 0.5, 100 + a, b - 1, w, c)]).join(''), k.fade(tones));
  return {
    neck: [100, 134], crop: [33, 20, 134], sway: 0.6,
    tail: () => part('p-tail', 146, 180, line('M142 173Q165 167 173 186', '#a94e1c', 5.5)
      + shag(oval(175, 192, 7, 9, -12), { n: 11, len: 11, fall: 1.2, seed: 4 }, k.ball(coat))),
    body: () => shag(sym(100, 160, [[0, -46], [32, -38], [47, -8], [50, 22], [40, 40], [0, 44]]), { n: 32, len: 9, fall: 0.9, seed: 3 }, k.ball(under))
      + locks([[14, 144, 17, 178, 10, 1], [5, 152, 6, 194, 10, 1], [17, 164, 19, 200, 9, 1]], ['#cf7430', '#e79245'])
      + k.glow(100, 146, 46, 18, '#5e230a', 0.6)
      + k.pair(shag(oval(56, 187, 21, 18), { n: 20, len: 8, fall: 0.6, seed: 9 }, k.ball(coat)) + hairs(oval(56, 180, 14, 7), 9, 8, '#8a3b14', { fall: 0.8, seed: 6 }) + hoof(k, 51, 200, 1.22, horny, '#3a251e')),
    arms: () => k.duo('arm', 62, 140, hoof(k, 73, 177, 0.95, horny, '#3a251e')
      + shag([[62, 130], [76, 140], [84, 156], [84, 170], [68, 172], [56, 162], [51, 144]], { n: 20, len: 7, fall: 1, seed: 12 }, k.ball(coat)) + hairs(oval(68, 153, 11, 13), 11, 9, '#8a3b14', { fall: 2, seed: 3 }), k.joy ? 122 : 0),
    head: () => {
      const horn = icon
        ? 'M82 60C64 66 46 60 42 44C41 36 44 31 49 28C49 38 54 45 64 46C72 46 78 45 84 46Z'
        : 'M82 61C62 67 34 69 20 55C10 45 7 30 9 17C17 32 27 43 42 46C56 48 70 46 84 45Z';
      const rings = icon ? 'M68 47Q65 54 68 62M58 46Q54 52 55 58' : 'M66 48Q62 55 65 63M54 48.5Q50 55 52 63M42 47.5Q37 53 37 60';
      return k.pair(plush(horn, k.fade(['#5c4334', '#e3c493', '#fdf0d2'], 1, 0.35), '#cba674', 1.2) + line(rings, '#a97f50', 1.4, 'opacity=".5"'))
        + k.duo('ear', 66, 78, `<g${icon ? ' transform="translate(18 15) scale(.78)"' : ''}>` + shag([[72, 68], [68, 86], [50, 97], [32, 96], [30, 86], [48, 72]], { n: 18, len: 8, fall: 1, seed: 21 }, k.ball(coat))
            + path(blob([[62, 78], [58, 87], [44, 92], [38, 88], [48, 79]]), '#f0b9a0', 'opacity=".85"') + '</g>')
        + path([[92, 56, 82, 42, 11, 2], [98, 55, 95, 37, 12, 2], [105, 55, 107, 39, 12, -1], [110, 57, 119, 44, 11, -2]].map((a) => lock(...a)).join(''), '#d4722c')
        + shag(sym(100, 98, [[0, -47], [18, -43], [34, -28], [40, -4], [36, 20], [24, 33], [0, 36]]), { n: 30, len: 7, fall: 0.8, seed: 6 }, k.ball(coat))
        + plush(blob(sym(100, 122, [[0, -17], [18, -15.5], [29, -1], [25, 14], [12, 20], [0, 21]])), k.ball(cream), '#dcb07e')
        + k.pair(path('M85 116C82 112 85 109 89 111C92 113 91 118 88 118C86 118 86 117 85 116Z', '#6b3a2b') + k.glow(66, 115, 9, 6.5, '#f0603c', 0.3))
        + k.mouth({ x: 100, y: 127, w: 12, ink: '#6b3a2b' })
        + k.eyes({ at: [[77, 100], [123, 100]], r: 7.6, brow: '#6b2a0c', lift: 11 })
        + locks([[20, 57, 46, 98, 15, 7], [24, 62, 50, 84, 13, 5]], ['#d4722c', '#a94e1c'])
        + locks([[15, 53, 35, 97, 15, 7], [11, 51, 24, 95, 13, 4]], ['#e38a3e', '#c9682a'])
        + locks([[6, 50, 14, 101, 13, 3]], ['#f0a04f', '#dc7d34'])
        + path(lock(100, 49, 98, 110, 13, -2) + lock(103, 50, 106, 104, 9, 1), k.fade(['#f7ae62', '#e38a3e']))
        + line('M90 58Q80 76 75 92M97 60Q95 80 96 98M106 62Q109 80 111 94M114 60Q124 78 130 92', '#9a4517', 1, 'opacity=".45"');
    },
  };
}

function dino(k) {
  const skin = ['#b4e080', '#6fb54c', '#347a3b'], cream = ['#fdf7cc', '#f0e6a2', '#cbbd6c'], felt = ['#ffcf7a', '#f3a043', '#cb6d24'], nap = '#569a44', green = '#2c6532', gold = '#a99a4a';
  const spike = (x, y, w, h, a) => `<g transform="translate(${x} ${y}) rotate(${a})">${plush(`M${num(-w, 4)}C${num(-w * 0.9, -h * 0.4, -w * 0.45, -h, 0, -h)}C${num(w * 0.45, -h, w * 0.9, -h * 0.4, w, 4)}Z`, k.ball(felt), '#dc8733', 1.5)}</g>`;
  const pad = blob(oval(59, 196, 11, 9.5, -6));
  return {
    neck: [100, 132], crop: [45, 27, 110],
    tail: () => part('p-tail', 140, 190, spike(140, 143, 8, 12, 62) + spike(148, 159, 9, 14, 52) + spike(158, 173, 9, 15, 24) + spike(172, 169, 8, 13, 4) + spike(184, 158, 6, 10, -14)
      + plush('M126 160C148 180 164 180 176 164C182 155 192 155 194 164C196 186 172 212 130 211Z', k.ball(skin, 0.4, 0.2), nap) + seam('M140 204Q170 202 187 168', green)),
    body: () => plush(blob(sym(100, 164, [[0, -46], [20, -41], [34, -20], [46, 10], [46, 34], [26, 47], [0, 48]])), k.ball(skin), nap)
      + plush(blob(sym(100, 168, [[0, -40], [15, -34], [27, -8], [32, 16], [22, 35], [0, 39]])), k.ball(cream), '#ddd088')
      + line('M77 157Q100 164 123 157M72 172Q100 180 128 172M72 188Q100 196 128 188', gold, 1.3, 'stroke-dasharray="3.2 2.8" opacity=".75"')
      + k.glow(100, 136, 36, 13, '#1f5229', 0.5)
      + k.pair(plush(blob(oval(61, 192, 21, 20, -8)), k.ball(skin), nap) + plush(pad, k.ball(cream), '#ddd088') + seam(blob(oval(59, 196, 8.5, 7, -6)), gold, 0.9)
        + path([[47.5, 184], [57.5, 179], [68, 181]].map(([x, y]) => blob(oval(x, y, 3.6, 4.6, 0, 6))).join(''), '#fbf4c4')),
    arms: () => k.duo('arm', 72, 142, plush('M74 134C64 132 56 141 53 151C51 161 58 167 65 163C73 159 80 151 80 142C80 137 78 135 74 134Z', k.ball(skin), nap)
      + path([[54.5, 160, 24], [60, 163.5, 4], [66, 162, -18]].map(([x, y, a]) => blob(oval(x, y, 2.5, 4, a, 6))).join(''), '#fbf4c4', 'stroke="#c9bb68" stroke-width=".7"'), k.joy ? 95 : 0),
    head: () => spike(82, 53, 9, 13, -30) + spike(118, 53, 9, 13, 30) + spike(100, 50, 11, 20, 0)
      + plush(blob(sym(100, 92, [[0, -45], [18, -41], [32, -27], [41, -6], [46, 14], [37, 33], [18, 41], [0, 42]])), k.ball(skin, 0.38, 0.18), nap)
      + k.glow(100, 110, 36, 20, '#dcf5a0', 0.6)
      + seam('M100 49V82', green, 1.1)
      + k.pair(path(blob(oval(89, 101, 2.6, 3.4, 14, 6)), '#2c5a30') + k.glow(65, 107, 9.5, 7, '#ffb494', 0.85))
      + k.mouth({ x: 100, y: 114, w: 19, ink: '#234a2a' })
      + k.eyes({ at: [[74, 86], [126, 86]], r: 8.8, ink: '#1e3a22', lift: 15 }),
  };
}

function pugly(k) {
  const fawn = ['#fce7c0', '#ebc896', '#b98c55'], black = ['#6f5b55', '#3a2c29', '#1d1312'], nap = '#d6ac75', toe = '#a5733c';
  return {
    neck: [100, 130], crop: [30, 20, 140],
    tail: () => part('p-tail', 136, 176, '<circle cx="146" cy="156" r="16" fill="#b98c55"/>' + limb('M130 178C156 178 168 154 152 143C139 136 129 149 138 156C144 160 151 155 148 149', 12, fawn)),
    body: () => plush(blob(sym(100, 162, [[0, -44], [22, -39], [34, -14], [42, 18], [38, 42], [0, 48]])), k.ball(fawn), nap)
      + k.pair(plush(blob(oval(62, 184, 20, 25, 12)), k.ball(fawn), nap) + seam('M74 164Q84 180 76 202', toe))
      + shag(sym(100, 164, [[0, -42], [16, -36], [13, 12], [0, 34]]), { n: 18, len: 5, fall: 0.9, seed: 3 }, '#fdeccb', 'opacity=".8"')
      + k.glow(100, 138, 36, 13, '#7a4c20', 0.5)
      + k.pair(plush(blob(oval(52, 204, 17, 8.5)), k.ball(fawn), nap) + line('M43 201v6M50 200v8', toe, 1.4)),
    arms: () => k.duo('arm', 80, 150, plush('M68 158C66 142 76 136 86 141C95 147 94 166 91 184C90 192 97 196 97 203C97 210 91 212 81 212C71 212 65 209 66 202C67 196 72 192 72 184C72 174 69 168 68 158Z', k.ball(fawn, 0.3, 0.3), nap)
      + line('M76 204v6M82 203v8M88.5 204v6', toe, 1.4)),
    head: () => plush(blob(sym(100, 90, [[0, -44], [20, -41], [38, -30], [50, -10], [51, 12], [40, 32], [20, 41], [0, 43]])), k.ball(fawn), nap)
      + k.glow(100, 102, 46, 30, '#5a3b2a', 0.6)
      + k.pair(k.glow(71, 92, 20, 19, '#33231f', k.joy || k.mood === 'sleepy' ? 0.75 : 1))
      + crease('M80 61Q100 53 120 61M85 70Q100 64 115 70', '#9c6a38', '#fff0d0', 2) + crease('M92 81Q89 75 93 69M108 81Q111 75 107 69', '#7d5230', '#fff0d0', 2)
      + plush(blob(sym(100, 110, [[0, -23], [13, -20], [22, -8], [30, 6], [25, 19], [12, 22], [0, 19]])), k.ball(black, 0.4, 0.12), '#2a1d1b', 1.6)
      + k.duo('ear', 66, 56, plush('M70 51C56 46 40 50 35 62C31 74 34 92 42 97C50 95 60 78 74 62C76 57 75 53 70 51Z', k.ball(black, 0.5, 0.1), '#2a1d1b') + line('M66 57Q52 64 44 86', '#94796f', 1.1, 'stroke-dasharray="3 2.6" opacity=".7"'))
      + line('M82 113h.1M77 118h.1M84 121h.1M118 113h.1M123 118h.1M116 121h.1', '#94796f', 2)
      + k.mouth({ x: 100, y: 115, w: 13, stem: 8, ink: '#e2bd96', inside: '#6d2230', stitch: '#ff7f66', t: 2.3 })
      + k.satin('M100 92C108 92 112 95 111 99C110 104 104 107 100 107C96 107 90 104 89 99C88 95 92 92 100 92Z', ['#6a5856', '#1d1413', '#0b0706'])
      + k.eyes({ at: [[72, 92], [128, 92]], r: 10.2, iris: '#94603a', ink: '#f6d8ab', brow: '#7d5230', lift: 17, w: 3.4 }),
  };
}

function brock(k) {
  const white = ['#fffaf0', '#f6e9d6', '#cbb091'], shade = ['#f6e6cf', '#e2c9a9', '#a98863'], tan = ['#eab072', '#cd8542', '#93541f'], nap = '#e0cbad', toe = '#a88561', ink = '#4a2c20';
  const skull = blob(sym(100, 104, [[0, -34], [22, -36], [43, -28], [54, -8], [60, 16], [52, 35], [28, 41], [0, 40]]));
  const lip = 'M72 134Q74 143 84 143Q94 142 100 132Q106 142 116 143Q126 143 128 134';
  return {
    neck: [100, 146], crop: [28, 36, 144],
    tail: () => part('p-tail', 164, 184, limb('M158 184Q176 184 178 174', 9, tan)),
    body: () => k.pair(plush(blob(oval(42, 188, 21, 22, 14)), k.ball(shade), nap) + plush(blob(oval(31, 204, 16, 8.5)), k.ball(white), nap) + line('M23 201v6M30 200v8', toe, 1.4))
      + plush(blob(sym(100, 166, [[0, -44], [40, -42], [60, -22], [54, 14], [40, 40], [0, 44]])), k.ball(shade), nap)
      + k.pair(path('M66 126C46 122 36 138 40 158C50 154 62 146 72 138Z', k.ball(tan)))
      + shag(sym(100, 170, [[0, -24], [18, -18], [16, 10], [0, 26]]), { n: 18, len: 5, fall: 0.9, seed: 3 }, '#fffaf0', 'opacity=".8"')
      + k.glow(100, 148, 52, 16, '#6b431f', 0.55),
    arms: () => k.duo('arm', 58, 154, plush('M42 158C40 142 60 138 71 148C80 160 75 178 77 189C80 196 84 200 83 205C81 212 72 212 60 212C48 212 40 211 39 204C39 198 44 194 45 186C46 176 43 168 42 158Z', k.ball(white, 0.35, 0.2), nap)
      + line('M52 204v6M60 203v8M69 204v6', toe, 1.6)),
    head: () => k.duo('ear', 60, 74, plush('M70 69C60 58 44 58 36 68C31 76 30 86 34 89C43 89 52 84 60 80Z', k.ball(tan), '#b87334') + path('M64 71C54 65 46 67 42 73C40 78 39 82 41 83C48 82 56 78 62 76Z', '#e79c84', 'opacity=".9"'))
      + plush(skull, k.ball(white), nap)
      + `<g clip-path="${k.clip(skull)}">${k.pair(path('M91 60C93 80 90 98 78 112C66 124 48 124 34 116L34 60Z', k.ball(tan, 0.6, 0.2)))}</g>`
      + k.pair(seam('M90 71C91 84 88 100 78 111C67 122 54 123 43 119', '#8a4d1c', 1.1))
      + crease('M86 93Q100 84 114 93', '#a07a55', '#fff', 2.2) + crease('M95 82Q97 77 95 72M105 82Q103 77 105 72', '#c4a27c', '#fff', 1.6)
      + k.pair(plush('M100 106C84 104 62 110 53 126C47 141 54 155 67 154C80 153 92 144 100 132Z', k.ball(white, 0.4, 0.2), nap) + line('M70 127h.1M63 133h.1M66 141h.1', toe, 2.2))
      + (k.joy ? k.mouth({ x: 100, y: 134, w: 25, stem: 14, ink, joy: 1.1 })
        : plush(`${lip}C128 152 116 159 100 159C84 159 72 152 72 134Z`, k.ball(white, 0.5, 0), nap)
          + (k.mood === 'shh' ? '' : path(k.mood === 'oops' ? 'M79.5 138.6C79 132 81 127 84 127C87 127 89 132 88.5 139.5ZM111.5 139.5C111 132 113 127 116 127C119 127 121 132 120.5 138.6Z' : 'M80.5 142C80.5 136 82 131 85 131C88 131 90 136 89.5 142ZM110.5 142C110 136 112 131 115 131C118 131 119.5 136 119.5 142Z', '#fff', `stroke="${ink}" stroke-width=".9" stroke-opacity=".45"`))
          + (k.mood === 'shh' ? k.mouth({ x: 100, y: 136, w: 20, stem: 18, ink }) : thread(k.mood === 'oops'
            ? 'M100 118V132M70 145Q75 138 84 140Q94 142 100 135Q106 142 116 140Q125 138 130 145'
            : `M100 118V132${k.mood === 'sleepy' ? lip : k.mood === 'think' ? `${lip}M128 134Q129 130 133 128` : `${lip}M72 134Q71 131 68 130M128 134Q129 131 132 130`}`, ink, 2.6)))
      + k.satin('M100 98C112 98 119 102 117 108C115 115 107 119 100 119C93 119 85 115 83 108C81 102 88 98 100 98Z', ['#7b645d', '#2b1d1a', '#120a09'])
      + k.eyes({ at: [[69, 98], [131, 98]], r: 8.6, brow: '#6d3a13', lift: 13 }),
  };
}

function jasper(k) {
  const coat = ['#efa562', '#d07c42', '#9a5229'], ruff = ['#e0904f', '#bd6833', '#864119'], face = ['#fac78c', '#e09a5a', '#b9682f'], pale = ['#fddcae', '#eebb86', '#c58750'], dark = '#7a3a18', tip = '#ffd9a8';
  return {
    neck: [100, 140], crop: [18, 18, 164],
    tail: () => part('p-tail', 146, 168, shag(oval(152, 146, 20, 26, 24), { n: 19, len: 9, lean: -0.5, seed: 7 }, k.ball(['#f6bd80', '#dd9656', '#b06634']))),
    body: () => shag(sym(100, 170, [[0, -40], [36, -34], [52, -4], [52, 24], [38, 36], [0, 38]]), { n: 23, len: 6, fall: 0.6, seed: 5 }, k.ball(ruff))
      + k.glow(100, 164, 40, 18, '#5a230c', 0.5)
      + k.pair(shag(oval(54, 188, 20, 18), { n: 18, len: 4, fall: 0.5, seed: 3 }, k.ball(coat)) + plush(blob(oval(50, 200, 16, 12)), k.ball(pale), '#d59a62') + path(blob(oval(50, 203.5, 7, 5, 0, 8)) + [[40, 197], [50, 193], [60, 197]].map(([x, y]) => blob(oval(x, y, 2.5, 2.8, 0, 5))).join(''), '#6a5468')),
    arms: () => k.duo('arm', 78, 160, shag([[80, 150], [92, 158], [93, 182], [91, 200], [70, 200], [67, 182], [66, 160]], { n: 17, len: 5, fall: 0.9, seed: 4 }, k.ball(coat))
      + plush(blob(oval(80, 204, 14, 8.5)), k.ball(pale), '#d59a62') + line('M75 201v6M81 201v7M87 202v5', '#8f5426', 1.4)),
    head: () => k.fluff(fur(sym(100, 100, [[0, -38], [30, -40], [54, -30], [69, -4], [71, 22], [58, 46], [30, 60], [0, 64]]), { n: 54, len: 9, fall: 0.45, seed: 23, vary: 0.9, jitter: 0.7 }), 100, 100, [
      [ruff, 1], [['#e79a58', '#c67038', '#8f481e'], 0.91, 4, 1], [coat, 0.81, -4, 2], [['#f6b878', '#d98a4c', '#a55a2c'], 0.72, 3, 4]])
      + k.duo('ear', 68, 52, shag([[54, 64], [53, 49], [58, 38], [67, 36], [78, 46], [78, 62]], { n: 20, len: 3, seed: 6 }, k.ball(coat)) + path(blob([[59.5, 60], [59, 50], [63, 43], [70, 48], [73, 58]]), '#8a4a30', 'opacity=".75"'))
      + shag(sym(100, 96, [[0, -45], [22, -43], [41, -28], [48, -4], [43, 20], [25, 34], [0, 38]]), { n: 40, len: 4, fall: 0.3, seed: 14, vary: 0.8 }, k.ball(face))
      + crease('M96 84Q93 77 97 68M104 84Q107 77 103 68', dark, tip, 2)
      + plush(blob(sym(100, 117, [[0, -19], [18, -17], [33, -4], [32, 12], [18, 20], [0, 20]])), k.ball(pale), '#e2a96f') + seam('M100 137.5C117 138 128 134 129.5 122M100 137.5C83 138 72 134 70.5 122', '#a5662f', 0.9)
      + (k.mood === 'happy' ? path('M91 127C91 140 95 146 101 146C107 146 110 140 110 127Z', k.ball(['#7684b4', '#434d7c', '#262b4c'])) + line('M100.5 129V139', '#1c2038', 1.3) : k.mood === 'sleepy' ? path('M95.5 126.5Q100 129 105 126.5C105 134 103.5 137 100.3 137C97 137 95.5 134 95.5 126.5Z', '#434d7c') : '')
      + k.mouth({ x: 100, y: 124, w: 16, stem: 9, ink: '#43201a', inside: '#2a2036', tongue: '#5f6ea6' })
      + k.satin('M100 99C112 99 118 102 117 108C115 114 107 118 100 118C93 118 85 114 83 108C82 102 88 99 100 99Z', ['#76666a', '#271c20', '#100a0c'])
      + k.eyes({ at: [[74, 95], [126, 95]], r: 7.2, ink: '#43201a', brow: '#6b3014', lift: 12, w: 3 })
      + (k.mood === 'happy' || k.mood === 'shh' || k.mood === 'sleepy' ? k.pair(crease('M62 85Q75 79.5 87 86.5', dark, tip, 2.6)) : ''),
  };
}

function kenny(k, icon) {
  const grey = ['#e3dfde', '#b1abae', '#746d75'], white = ['#ffffff', '#f5efe9', '#d3c8c2'], nap = '#9a9398', dark = '#3b3238', pad = '#6f5d66';
  return {
    neck: [100, 134], crop: [27, 20, 146],
    body: () => plush(blob(sym(100, 164, [[0, -42], [22, -38], [38, -14], [46, 16], [38, 40], [0, 48]])), k.ball(grey), nap)
      + shag(sym(100, 166, [[0, -30], [18, -24], [26, 6], [18, 28], [0, 34]]), { n: 34, len: 4, fall: 0.5, seed: 3 }, k.ball(white))
      + k.glow(100, 138, 38, 13, '#4a4048', 0.5)
      + k.pair(plush(blob(oval(60, 192, 20, 20, -10)), k.ball(grey), nap) + path(blob(oval(58, 197, 9, 7.5)) + [[46, 186], [57, 181], [68, 185]].map(([x, y]) => blob(oval(x, y, 3.6, 4, 0, 6))).join(''), pad) + seam(blob(oval(58, 197, 6.6, 5.2, 0, 8)), '#cbb7bf', 0.8)),
    arms: () => k.duo('arm', 66, 142, plush('M70 134C58 134 50 146 52 158C54 170 68 176 80 171C87 168 88 160 81 158C76 156 78 150 79 144C80 138 76 134 70 134Z', k.ball(grey), nap) + line('M80 160.5l5 .6M80 164.8l4.6 1.8M77.5 168.5l3.5 3', dark, 2), k.joy ? 128 : 0),
    head: () => k.duo('ear', 62, 82, `<g${icon ? ' transform="translate(17 10) scale(.82)"' : ''}>` + shag(oval(45, 75, 24, 25), { n: 44, len: 7, seed: 3, vary: 0.8 }, k.ball(grey)) + hairs(oval(45, 75, 21, 22), 20, 7, '#6a636b', { seed: 4, o: 0.35 }) + shag(oval(46, 78, 13, 14), { n: 26, len: 9, fall: 0.3, seed: 8, vary: 0.8 }, k.ball(white)) + '</g>')
      + plush(blob(sym(100, 97, [[0, -41], [20, -37], [37, -24], [47, -2], [44, 18], [30, 33], [14, 39], [0, 40]])), k.ball(grey), nap)
      + shag(sym(100, 121, [[0, -14], [16, -10], [21, 2], [12, 12], [0, 14]]), { n: 26, len: 2.5, fall: 0.3, seed: 5 }, k.ball(white))
      + k.pair(k.glow(65, 109, 10, 7.5, '#f08f95', 0.6))
      + k.mouth({ x: 100, y: 122, w: 9, ink: dark, stem: 5, sew: 12.5 }) + seam('M100 58V74', '#5f575f', 1)
      + k.satin(blob(sym(100, 99, [[0, -20], [10, -16], [14, 0], [12, 13], [0, 18]])), ['#85757c', '#3b3238', '#1f181c'])
      + '<ellipse cx="95.5" cy="89" rx="3" ry="5.5" fill="#fff" opacity=".4" transform="rotate(14 95 89)"/>'
      + k.eyes({ at: [[72, 96], [128, 96]], r: 8, ink: dark, lift: 14, lid: (x, y, r, m) => `<g transform="rotate(${m * 10} ${x} ${y})">` + path(`M${num(x - r - 1.5, y + 0.5)}A${num(r + 1.5, r + 1.5)} 0 0 1 ${num(x + r + 1.5, y + 0.5)}Q${num(x, y - r * 0.75, x - r - 1.5, y + 0.5)}Z`, '#c3bcbf') + line(`M${num(x - r - 1.5, y + 0.5)}Q${num(x, y - r * 0.75, x + r + 1.5, y + 0.5)}`, dark, 1.6) + '</g>' }),
  };
}

function jeffrey(k) {
  const coat = ['#ffe6a8', '#f5c86c', '#cb9239'], cream = ['#fff6dd', '#f8e4ba', '#d6b075'], spot = ['#dc9049', '#bd6c2c', '#8a4417'], toe = ['#94705a', '#61443a', '#39251f'], nap = '#dda94c', brown = '#bd6c2c';
  const patch = (list) => path(hug(list), brown, `stroke="${brown}" stroke-width="4" stroke-linejoin="round"`);
  const d = 'M86 62C87 92 87 114 79 134C66 146 61 166 61 184C61 203 74 212 100 212C126 212 139 203 139 184C139 166 134 146 121 134C113 114 113 92 114 62Z', tum = blob(sym(100, 185, [[0, -26], [14, -20], [21, 2], [15, 20], [0, 25]]));
  return {
    neck: [100, 78], crop: [40, 0, 120],
    under: () => plush('M85 62C87 92 86 112 80 130H120C114 112 113 92 115 62Z', k.fade(['#e6b152', '#fbd785', '#f3c264', '#cf9740'], 1, 0.25), nap) + patch([[88, 92, 95, 92, 93, 101, 88, 103], [105, 90, 111, 92, 111, 101, 104, 100], [96, 106, 104, 109, 100, 118, 93, 115]]) + k.glow(100, 88, 15, 11, '#7a4a12', 0.55),
    tail: () => part('p-tail', 132, 188, limb('M130 186Q152 184 159 168', 5.5, coat) + path(lock(159, 168, 152, 151, 8, -1) + lock(160, 168, 161, 145, 9, 0) + lock(161, 168, 169, 153, 8, 1), '#a5521f')),
    body: () => shag([[108, 80], [117, 87], [119, 104], [126, 134], [114, 136], [106, 104]], { n: 20, len: 7, fall: 0.3, seed: 3 }, '#a5521f')
      + plush(d, k.fade(['#e6b152', '#fbd785', '#f3c264', '#cf9740'], 1, 0.25), nap)
      + `<g clip-path="${k.clip(d)}">${patch([[84, 86, 93, 84, 95, 92, 87, 97], [104, 90, 112, 86, 117, 96, 107, 101], [90, 105, 99, 103, 101, 112, 92, 116], [109, 110, 118, 110, 120, 120, 110, 121], [80, 122, 90, 124, 90, 133, 79, 134], [100, 122, 105, 131, 98, 138, 94, 128], [115, 130, 126, 134, 122, 144, 112, 141], [84, 143, 92, 148, 84, 156, 75, 152], [103, 147, 111, 151, 103, 154], [64, 162, 74, 163, 73, 174, 62, 176], [128, 158, 138, 164, 135, 175, 126, 171]])}</g>`
      + plush(tum, k.ball(cream), '#e8cc94') + seam(tum, '#a87635', 1.1) + k.glow(100, 88, 15, 11, '#7a4a12', 0.55)
      + k.pair(limb('M76 197Q56 192 38 200', 17, coat) + patch([[58, 189, 66, 190, 64, 197, 57, 196]]) + hoof(k, 33, 201, 1.12, toe, '#4a2e22')),
    arms: () => k.duo('arm', 76, 150, limb('M76 150Q60 160 61 180', 14, coat) + patch([[66, 158, 71, 157, 69, 165, 64, 166]]) + hoof(k, 61, 185, 0.8, toe, '#4a2e22'), k.joy ? 95 : 0),
    head: () => k.duo('ear', 72, 36, plush('M76 30C64 20 48 20 42 28C46 40 62 46 76 42Z', k.ball(coat), nap) + path('M70 32C62 27 53 26 49 29C53 36 62 39 70 38Z', '#f0ab8e'))
      + k.pair(limb('M88 28L84 12', 7, coat) + plush(blob(oval(83.5, 8, 6, 5.5, 0, 8)), k.ball(spot), '#8a4417', 1.4))
      + plush(blob(sym(100, 50, [[0, -31], [16, -28], [28, -16], [31, 0], [26, 18], [14, 30], [0, 34]])), k.ball(coat), nap)
      + path('M91 28C87 21 89 14 94 11C94 15 95 17 97 18C97 12 99 7 104 4C103 9 104 14 106 17C108 15 111 14 113 14C112 20 113 25 109 29C109 33 107 36 105 39C104 36 103 34 101 33C100 36 98 38 95 39C96 35 94 32 91 28Z', k.ball(['#c96a30', '#a5521f', '#7d3a14']))
      + patch([[78, 31, 83, 29, 82, 34], [122, 31, 117, 29, 118, 34]])
      + plush(blob(sym(100, 72, [[0, -13], [17, -11], [26, 1], [21, 13], [10, 17], [0, 18]])), k.ball(cream), '#e8cc94')
      + k.pair(path(blob(oval(89, 66, 2.2, 3, 20, 6)), '#7a4a2a') + k.glow(80, 73, 7, 5, '#f0805a', 0.45))
      + k.mouth({ x: 100, y: 74, w: 12, ink: '#5b3a2a' })
      + k.eyes({ at: [[79, 49], [121, 49]], r: 7.2, brow: '#8a4417', lift: 11 })
      + (k.joy || k.mood === 'sleepy' ? '' : k.pair(line('M72 44l-5-3M71 49l-5.5-.5', '#2a1a15', 1.8))),
  };
}

function peter(k) {
  const pink = ['#ffdad4', '#f8adad', '#cf7080'], rose = ['#ffb9b8', '#ee8c95', '#c05c6f'], nap = '#ea939a', ink = '#7a2f40', toe = '#cf6d7c';
  return {
    neck: [100, 150], crop: [43, 52, 114],
    tail: () => part('p-tail', 150, 200, limb('M148 197C160 204 176 198 175 187C173 178 162 181 164 190C167 199 182 197 185 182', 6.6, pink)),
    body: () => plush(blob(sym(100, 164, [[0, -44], [32, -36], [52, -10], [57, 18], [44, 40], [20, 47], [0, 48]])), k.ball(pink), nap)
      + k.glow(100, 180, 36, 32, '#fff0e8', 0.75) + seam('M100 156V208', '#b95468', 1.1)
      + k.glow(100, 152, 46, 14, '#a5405a', 0.45)
      + k.pair(plush(blob(oval(65, 192, 18, 17)), k.ball(pink), nap) + hoof(k, 62, 201, 1.05, rose, toe)),
    arms: () => k.duo('arm', 58, 154, hoof(k, 41, 174, 0.78, rose, toe) + plush('M64 146C52 143 38 153 33 166C34 175 45 179 53 175C62 169 71 160 70 151C69 148 67 147 64 146Z', k.ball(pink), nap), k.joy ? 78 : 0),
    head: () => plush(blob(sym(100, 112, [[0, -46], [22, -42], [42, -28], [54, -4], [52, 20], [38, 38], [18, 45], [0, 46]])), k.ball(pink), nap)
      + k.duo('ear', 72, 78, plush('M85 71C73 59 57 57 48 63C43 76 45 91 53 99C62 93 75 84 85 71Z', k.ball(rose, 0.5, 0.1), toe) + seam('M79 72Q62 77 53.5 92', '#9c4256', 1))
      + k.pair(k.glow(62, 126, 12, 9, '#f25c6e', 0.6))
      + k.mouth({ x: 100, y: 138, w: 13, ink })
      + plush(blob(oval(100, 120, 21, 14.5)), k.ball(rose, 0.4, 0.12), toe, 1.1) + seam(blob(oval(100, 120, 17.5, 11.2)), '#a54a5e', 0.9)
      + path(blob(oval(93, 120, 3, 5, 0, 8)) + blob(oval(107, 120, 3, 5, 0, 8)), '#7a2f40')
      + k.eyes({ at: [[71, 107], [129, 107]], r: 8, ink: '#4a1f2a', brow: ink, lift: 14 }),
  };
}
