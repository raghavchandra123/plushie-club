import { nameOf, plushie, plushieHead } from '../../art/plushies.js';
import { mulberry32, shuffle } from '../../shared/rng.js';
import { h, replay } from '../../shared/ui.js';
import { createEnd } from './end.js';
import { ICONS } from './icons.js';
import { FLIGHT_MS, createTicker, playThrow, soundOf } from './moments.js';
import { cards, createRow } from './row.js';
import { DIFFICULTIES, FRUIT, ICE_TAPS, ITEMS, MAX_EFFECTS, POCKETS, REACTIONS, clockFace, ordinal } from './rules.js';

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const TOAST_MS = 2400;
const INK_GRID = 14;
// So much of the ink has to be rubbed off before the rest goes by itself.
const CLEAN = 0.72;
const boxOf = (c) => Math.floor(c / 27) * 3 + Math.floor((c % 9) / 3);
const near = (a, b) => Math.floor(a / 9) === Math.floor(b / 9) || a % 9 === b % 9 || boxOf(a) === boxOf(b);

const NOTES = 'plushies.rowdy-notes';
const drawer = {
  read() { try { return JSON.parse(localStorage.getItem(NOTES)); } catch { return null; } },
  write(value) { try { localStorage.setItem(NOTES, JSON.stringify(value)); } catch { /* private mode */ } },
};

// A small Sudoku with as many holes as there are squares to fill.
const MIXED = shuffle([...Array(81).keys()], mulberry32(3));
function preview(blanks) {
  const holes = new Set(MIXED.slice(0, blanks));
  const at = (n) => 1.5 + n * 5 + Math.floor(n / 3) * 1.5;
  return `<svg viewBox="0 0 50 50" aria-hidden="true">${[...Array(81).keys()].map((c) => `<rect class="${holes.has(c) ? 'hole' : ''}" x="${at(c % 9)}" y="${at(Math.floor(c / 9))}" width="4.3" height="4.3" rx=".7"/>`).join('')}</svg>`;
}

export function mount(root, { me, players, send, buzz, now, hasTV, play }) {
  const seatOf = (id) => players.find((p) => p.id === id);
  const called = (id) => nameOf(seatOf(id).plushie);
  const stage = h('div', { class: 'rw-stage' });
  const toastEl = h('div', { class: 'rw-toast', role: 'status' });
  const cover = h('div', { class: 'rw-pause display', hidden: true }, 'Waiting for company');
  root.append(stage, toastEl, cover);
  const tick = createTicker(play);

  let state = null;
  let you = null;
  let view = '';
  let ui = {};
  let selected = null;
  let noting = false;
  let notes = new Map();
  let notesFor = null;
  let sheet = null;
  let ice = null;
  let ink = null;
  let hush = null;
  let isOpen = true;
  const scrambles = new Map();

  const mine = () => state.seats[me.seat];
  const effect = (type) => you.effects.find((e) => e.type === type && (e.until === null || e.until > now()));

  function toast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(hush);
    hush = setTimeout(() => toastEl.classList.remove('show'), TOAST_MS);
  }

  function show(name, build) {
    if (view === name) return;
    view = name;
    ui = {};
    closeSheet();
    ice?.node.remove();
    ice = null;
    ink = null;
    stage.className = `rw-stage rw-${name}`;
    stage.replaceChildren();
    build();
  }

  // ---- before the race ----

  // Anybody may choose, but it is somebody's turn to.
  function buildPicker() {
    const { seat, plushie: toy } = players[state.first];
    return h('p', { class: `rw-picker seat${seat}` }, h('span', { html: plushieHead(toy, 'think') }), h('b', { class: 'display' }, seat === me.seat ? 'Your pick' : `${nameOf(toy)} picks`));
  }

  function buildChoose() {
    if (!hasTV) stage.append(buildPicker());
    stage.append(...Object.entries(DIFFICULTIES).map(([level, { name, blanks }]) => (
      h('button', { class: 'card rw-level', type: 'button', 'data-level': level, onclick: () => { buzz(15); send({ do: 'choose', level }); } },
        h('i', { html: preview(blanks) }),
        h('span', {}, h('b', {}, name), h('small', {}, `${blanks} to fill`)))
    )));
  }

  function buildCountdown() {
    ui.count = h('b', { class: 'display brass-text' });
    stage.append(ui.count);
  }

  // ---- the race ----

  function buildRace() {
    selected = null;
    ui.rank = h('b', { class: 'rw-rank display' });
    ui.left = h('span');
    ui.time = h('b', { class: 'rw-time' });
    ui.runners = players.map((p) => h('i', { class: `seat${p.seat}${p.id === me.id ? ' me' : ''}`, html: plushieHead(p.plushie) }));
    ui.cells = Array.from({ length: 81 }, (_, c) => h('div', { class: 'rw-cell', role: 'button', 'data-cell': c }));
    ui.board = h('div', { class: 'rw-board' }, ui.cells);
    ui.news = h('div', { class: 'rw-news' });
    ui.board.addEventListener('pointerdown', (e) => {
      const cell = e.target.closest('.rw-cell');
      if (cell) select(Number(cell.dataset.cell));
    });
    ui.wrap = h('div', { class: 'rw-wrap' }, ui.board);
    ui.pockets = h('div', { class: 'rw-pockets' });
    ui.keys = new Map(DIGITS.map((d) => {
      const key = h('button', { type: 'button', 'data-digit': d }, h('span'), h('small'));
      key.addEventListener('pointerdown', (e) => { e.preventDefault(); press(d); });
      return [d, key];
    }));
    ui.notes = h('button', { type: 'button', class: 'rw-notes-key' }, 'Notes');
    ui.notes.addEventListener('pointerdown', (e) => { e.preventDefault(); noting = !noting; draw(); });
    ui.lock = h('div', { class: 'rw-locked', hidden: true }, h('b', { class: 'display' }));
    ui.pad = h('div', { class: 'rw-pad' });
    ui.order = '';
    stage.append(h('div', { class: 'rw-top' }, ui.rank, ui.left, ui.time), h('div', { class: 'rw-strip', 'aria-hidden': 'true' }, ui.runners, ui.news), ui.wrap, ui.pockets, ui.pad);
  }

  // The notes belong to one puzzle, and outlive a reload of the page.
  function loadNotes() {
    const race = state.givens.join('');
    if (notesFor === race) return;
    notesFor = race;
    const saved = drawer.read();
    notes = new Map(saved?.race === race ? saved.notes.map(([c, list]) => [c, new Set(list)]) : []);
  }
  const saveNotes = () => drawer.write({ race: notesFor, notes: [...notes].map(([c, set]) => [c, [...set]]) });

  function scramble(uid, list) {
    if (!scrambles.has(uid)) {
      const out = [...list];
      do {
        for (let i = out.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [out[i], out[j]] = [out[j], out[i]];
        }
      } while (out.every((x, i) => x === list[i]));
      scrambles.set(uid, out);
    }
    return scrambles.get(uid);
  }

  const value = (c) => state.givens[c] || you.filled[c];

  function drawCells(symbol) {
    const active = selected === null ? 0 : value(selected);
    ui.cells.forEach((cell, c) => {
      const digit = value(c);
      const jotted = !digit && notes.get(c)?.size ? DIGITS.map((d) => (notes.get(c).has(d) ? symbol(d) : '')) : null;
      const face = jotted ? `n${jotted.join()}` : digit ? symbol(digit) : '';
      if (cell.dataset.face !== face) {
        const isFresh = digit && you.filled[c] && cell.dataset.digit === '0';
        cell.dataset.face = face;
        cell.replaceChildren(jotted ? h('div', { class: 'rw-jots' }, jotted.map((n) => h('span', {}, n))) : face);
        if (isFresh) replay(cell, 'pop');
      }
      cell.dataset.digit = digit;
      cell.setAttribute('aria-label', `Row ${Math.floor(c / 9) + 1}, column ${(c % 9) + 1}, ${digit || 'empty'}`);
      cell.classList.toggle('mine', Boolean(you.filled[c]));
      cell.classList.toggle('near', selected !== null && !you.filled[c] && near(c, selected));
      cell.classList.toggle('same', Boolean(active) && digit === active);
      cell.classList.toggle('gold', state.gold?.cell === c && !digit);
      cell.classList.toggle('sel', c === selected);
    });
  }

  function drawKeys(symbol) {
    const jumble = effect('jumble');
    const order = jumble ? scramble(jumble.uid, DIGITS) : DIGITS;
    if (ui.order !== order.join()) {
      ui.order = order.join();
      ui.pad.replaceChildren(...order.map((d) => ui.keys.get(d)), ui.notes, ui.lock);
    }
    ui.pad.classList.toggle('jumble', Boolean(jumble));
    for (const [d, key] of ui.keys) {
      const remaining = 9 - state.givens.filter((_, c) => value(c) === d).length;
      key.firstChild.textContent = symbol(d);
      key.lastChild.textContent = remaining || '';
      key.classList.toggle('done', remaining === 0);
      key.setAttribute('aria-label', `${d}, ${remaining} left`);
    }
    ui.notes.classList.toggle('on', noting);
    ui.notes.setAttribute('aria-pressed', noting);
  }

  // A frame around every box that somebody else can no longer be the first to fill.
  function drawFrames() {
    state.flags.forEach((seat, box) => {
      if (seat === null || ui.board.querySelector(`[data-box="${box}"]`)) return;
      ui.board.append(h('i', { class: `rw-claimed seat${seat}`, 'data-box': box, style: `--x:${box % 3};--y:${Math.floor(box / 3)}` }));
    });
  }

  function drawRace() {
    loadNotes();
    if (!hasTV) drawFrames();
    const fruit = effect('fruit');
    const symbols = fruit && scramble(fruit.uid, FRUIT);
    const symbol = (d) => (symbols ? symbols[d - 1] : String(d));
    ui.rank.textContent = ordinal(mine().rank);
    ui.left.textContent = `${mine().left} to go`;
    state.seats.forEach(({ left }, seat) => ui.runners[seat].style.setProperty('--at', 1 - left / state.blanks));
    drawCells(symbol);
    ui.board.classList.toggle('flip', Boolean(effect('flip')));
    drawKeys(symbol);
    drawPockets();
    drawInk();
    drawIce();
  }

  function select(c) {
    selected = c;
    draw();
  }

  function press(d) {
    if (view !== 'race' || selected === null || state.isPaused || value(selected) || now() < you.lockedUntil) return;
    buzz(8);
    if (noting) {
      const jot = notes.get(selected) ?? new Set();
      if (!jot.delete(d)) jot.add(d);
      notes.set(selected, jot);
      saveNotes();
      draw();
      return;
    }
    for (const [c, jot] of notes) if (near(c, selected)) jot.delete(d);
    saveNotes();
    send({ do: 'place', cell: selected, digit: d });
  }

  // ---- after finishing, or when the time is up ----

  const reactions = () => h('div', { class: 'rw-reactions' }, REACTIONS.map((emoji) => (
    h('button', { type: 'button', 'aria-label': `Send ${emoji}`, onclick: () => { buzz(8); send({ do: 'react', emoji }); } }, emoji)
  )));

  function buildDone() {
    const { place, finishedMs } = mine();
    ui.more = h('p', {}, 'Now bother the others');
    ui.pockets = h('div', { class: 'rw-pockets' });
    stage.append(
      h('div', { class: 'me', html: plushie(me.plushie, place ? 'joy' : 'oops') }),
      h('h1', { class: 'brass-text' }, place ? ordinal(place) : 'Time’s up'),
      h('p', { class: 'rw-took', hidden: !place }, clockFace(finishedMs)),
      ui.more,
      ui.pockets,
      reactions(),
    );
  }

  // Without a TV whoever is done watches the others here.
  function buildWatch() {
    const { place, finishedMs } = mine();
    ui.time = h('b', { class: 'rw-time' });
    ui.news = h('div', { class: 'rw-news' });
    ui.me = h('div', { class: 'me', html: plushie(me.plushie, place ? 'joy' : 'oops') });
    ui.rows = players.map(createRow);
    ui.pockets = h('div', { class: 'rw-pockets' });
    stage.append(
      h('div', { class: 'rw-top' }, h('span'), ui.time),
      h('div', { class: 'rw-mine' }, ui.me, h('h1', { class: 'brass-text' }, place ? ordinal(place) : 'Time’s up'), h('p', { class: 'rw-took', hidden: !place }, clockFace(finishedMs)), ui.news),
      h('div', { class: 'rw-rows' }, ui.rows.filter((_, seat) => seat !== me.seat).map((row) => row.node)),
      ui.pockets,
      reactions(),
    );
  }

  function drawWatch() {
    ui.rows.forEach(({ node, draw: drawRow }, seat) => {
      node.style.order = state.seats[seat].rank;
      drawRow(state.seats[seat], state.blanks);
    });
    drawPockets();
  }

  // ---- items ----

  function drawPockets() {
    const print = you.items.map((i) => i.uid).join();
    if (ui.pocketed !== print) {
      ui.pocketed = print;
      const old = new Map([...ui.pockets.children].map((node) => [node.dataset.uid, node]));
      ui.pockets.replaceChildren(...Array.from({ length: POCKETS }, (_, i) => {
        const item = you.items[i];
        if (!item) return h('div', { class: 'rw-pocket' });
        return old.get(String(item.uid)) ?? h('button', { 'data-uid': item.uid, type: 'button', 'data-item': item.type, class: `rw-pocket full${item.type === 'mirror' ? ' passive' : ''}`, onclick: () => use(item) },
          h('i', { html: ICONS[item.type] }), h('span', {}, ITEMS[item.type].name));
      }));
      for (const node of ui.pockets.children) if (node.dataset.uid && !old.has(node.dataset.uid)) replay(node, 'arrive');
    }
    if (sheet) drawSheet();
  }

  function use(item) {
    if (item.type === 'mirror') toast('Works by itself');
    else if (item.type === 'gift') send({ do: 'use', uid: item.uid, target: null, cell: selected });
    else openSheet(item);
  }

  function closeSheet() {
    sheet?.node.remove();
    sheet = null;
  }

  function openSheet(item) {
    closeSheet();
    const others = players.filter((p) => p.id !== me.id).sort((a, b) => state.seats[a.seat].rank - state.seats[b.seat].rank);
    const targets = others.map(({ seat, plushie: toy }) => {
      const status = h('small');
      const held = h('span', { class: 'rw-held' });
      const button = h('button', { type: 'button', class: `seat${seat}`, 'data-seat': seat, 'aria-label': nameOf(toy), onclick: () => { buzz(15); send({ do: 'use', uid: item.uid, target: seat, cell: null }); closeSheet(); } },
        h('i', { html: plushieHead(toy) }), status, !hasTV && held);
      return { seat, button, status, held };
    });
    const node = h('div', { class: 'rw-sheet', role: 'dialog', 'aria-label': 'Pick somebody' },
      h('h2', { class: 'display' }, h('i', { html: ICONS[item.type] }), ITEMS[item.type].name),
      h('p', {}, ITEMS[item.type].does),
      h('div', { class: 'rw-targets' }, targets.map((t) => t.button)),
      h('button', { type: 'button', class: 'rw-later', onclick: closeSheet }, 'Later'));
    sheet = { item, targets, node };
    root.append(node);
    drawSheet();
  }

  function drawSheet() {
    const { item, targets } = sheet;
    if (!you.items.some((i) => i.uid === item.uid)) return closeSheet();
    for (const { seat, button, status, held } of targets) {
      const { place, effects, rank, pockets } = state.seats[seat];
      const isBusy = effects.length >= MAX_EFFECTS || effects.includes(item.type);
      button.disabled = Boolean(place) || isBusy;
      status.textContent = place ? 'Done' : isBusy ? 'Busy' : ordinal(rank);
      if (held.childElementCount !== pockets) held.replaceChildren(...cards(pockets));
    }
  }

  // ---- what others do to you ----

  function drawInk() {
    const hit = effect('ink');
    if (ink?.uid === hit?.uid) return;
    ink?.nodes.forEach((n) => n.remove());
    ink = null;
    if (!hit) return;
    const size = ui.wrap.clientWidth;
    const canvas = h('canvas', { class: 'rw-ink', width: size * 2, height: size * 2 });
    const tip = h('div', { class: 'rw-ink-tip display' }, 'Rub it off!');
    const g = canvas.getContext('2d');
    g.scale(2, 2);
    g.fillStyle = '#1b1730';
    g.fillRect(0, 0, size, size);
    g.fillStyle = '#3a3260';
    for (let i = 0; i < 14; i++) {
      g.beginPath();
      g.ellipse(Math.random() * size, Math.random() * size, 6 + Math.random() * 26, 5 + Math.random() * 16, Math.random() * 3, 0, 7);
      g.fill();
    }
    g.globalCompositeOperation = 'destination-out';
    g.lineCap = 'round';
    g.lineWidth = size * 0.17;
    const wiped = new Set();
    let last = null;
    const at = (e) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const spot = ({ x, y }) => Math.floor((y / size) * INK_GRID) * INK_GRID + Math.floor((x / size) * INK_GRID);
    const wipe = (p) => {
      g.beginPath();
      g.moveTo(last.x, last.y);
      g.lineTo(p.x + 0.1, p.y);
      g.stroke();
      const steps = Math.ceil(Math.hypot(p.x - last.x, p.y - last.y) / 8) + 1;
      const reach = size * 0.075;
      for (let s = 0; s <= steps; s++) {
        const x = last.x + ((p.x - last.x) * s) / steps;
        const y = last.y + ((p.y - last.y) * s) / steps;
        for (const dx of [-reach, 0, reach]) {
          for (const dy of [-reach, 0, reach]) {
            const [px, py] = [x + dx, y + dy];
            if (px >= 0 && py >= 0 && px < size && py < size) wiped.add(spot({ x: px, y: py }));
          }
        }
      }
      last = p;
      tip.style.opacity = 0;
      if (wiped.size > INK_GRID * INK_GRID * CLEAN) send({ do: 'clear', effect: 'ink' });
    };
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      last = at(e);
      if (wiped.has(spot(last))) {
        canvas.style.pointerEvents = 'none';
        const cell = document.elementFromPoint(e.clientX, e.clientY)?.closest('.rw-cell');
        canvas.style.pointerEvents = '';
        if (cell) select(Number(cell.dataset.cell));
      }
      wipe(last);
    });
    canvas.addEventListener('pointermove', (e) => { if (last) wipe(at(e)); });
    for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { last = null; });
    ui.wrap.append(canvas, tip);
    ink = { uid: hit.uid, nodes: [canvas, tip] };
  }

  function drawIce() {
    const hit = effect('ice');
    if (ice?.uid === hit?.uid) return;
    ice?.node.remove();
    ice = null;
    if (!hit) return;
    const cracks = h('div', { class: 'rw-cracks', html: '<svg aria-hidden="true"><path/></svg>' });
    const cube = h('i', { class: 'rw-cube', html: ICONS.ice });
    const node = h('div', { class: 'rw-ice' }, cracks, cube, h('b', { class: 'display' }, 'Smash the ice!'));
    ice = { uid: hit.uid, node, taps: 0 };
    let d = '';
    node.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      buzz(15);
      ice.taps++;
      const box = node.getBoundingClientRect();
      for (let i = 0; i < 5; i++) {
        let [x, y, turn] = [e.clientX - box.left, e.clientY - box.top, Math.random() * 6.28];
        d += `M${x} ${y}`;
        for (let s = 0; s < 4; s++) {
          turn += (Math.random() - 0.5) * 1.1;
          x += Math.cos(turn) * 34;
          y += Math.sin(turn) * 34;
          d += `L${x.toFixed(0)} ${y.toFixed(0)}`;
        }
      }
      cracks.querySelector('path').setAttribute('d', d);
      cube.style.setProperty('--left', Math.max(0, 1 - ice.taps / ICE_TAPS));
      replay(cube, 'hit');
      if (ice.taps >= ICE_TAPS) send({ do: 'clear', effect: 'ice' });
    });
    root.append(node);
  }

  // ---- clocks ----

  function tell() {
    if (!state) return;
    tick(state, now());
    if (state.isPaused) return;
    if (view === 'countdown') ui.count.textContent = Math.max(1, Math.min(3, Math.ceil((state.startsAt - now()) / 1000)));
    if (!ui.time) return;
    const isClosing = state.deadline !== null;
    ui.time.textContent = state.phase === 'over' ? '' : clockFace(isClosing ? state.deadline - now() + 999 : now() - state.raceAt);
    ui.time.classList.toggle('hurry', isClosing);
    if (view !== 'race') return;
    const locked = you.lockedUntil - now();
    ui.lock.hidden = locked <= 0;
    if (locked > 0) ui.lock.firstChild.textContent = Math.ceil(locked / 1000);
  }
  const timer = setInterval(tell, 100);

  function draw() {
    const { phase } = state;
    cover.hidden = !state.isPaused;
    if (phase === 'choose') show('choose', buildChoose);
    else if (phase === 'countdown') show('countdown', buildCountdown);
    else if (!hasTV && (phase === 'over' || mine().place)) {
      show('watch', buildWatch);
      drawWatch();
    } else if (phase === 'over' || mine().place) {
      show('done', buildDone);
      ui.more.hidden = ui.pockets.hidden = phase === 'over';
      drawPockets();
    } else {
      show('race', buildRace);
      drawRace();
    }
    tell();
  }

  // ---- what the TV would show ----

  // Who throws what at whom, on a small ribbon.
  function report(thrown) {
    const face = (id, mood) => plushieHead(seatOf(id).plushie, mood);
    const [thrower, target] = [thrown.from, thrown.target].map((id) => h('span', { class: `seat${seatOf(id).seat}`, html: face(id) }));
    const heads = { [thrown.from]: thrower, [thrown.target]: target };
    const item = h('i', { html: ICONS[thrown.item] });
    ui.news.replaceChildren(h('p', {}, thrower, h('b', {}, item), target));
    playThrow(thrown, {
      play,
      isOpen: () => isOpen,
      fly: (from) => item.animate([{ left: 0 }, { left: '100%' }], { duration: FLIGHT_MS, fill: 'forwards', direction: from === thrown.from ? 'normal' : 'reverse' }).finished,
      mirror: () => target.append(h('i', { html: ICONS.mirror })),
      hit(id) {
        heads[id].innerHTML = face(id, 'oops');
        replay(heads[id], 'hit');
      },
    });
  }

  function react({ by, emoji }) {
    const { seat } = seatOf(by);
    const head = (view === 'race' ? ui.runners[seat] : seat === me.seat ? ui.me : ui.rows[seat].face).getBoundingClientRect();
    const box = root.getBoundingClientRect();
    const node = h('div', { class: 'rw-emoji', style: `left:${head.left + head.width / 2 - box.left}px;top:${head.top + head.height / 2 - box.top}px` }, emoji);
    node.addEventListener('animationend', () => node.remove());
    root.append(node);
  }

  function attacked({ from, target, to, item, bounced, landed }) {
    const { verb } = ITEMS[item];
    if (to === me.id && landed) {
      buzz([90, 40, 90]);
      toast(bounced && from === me.id ? `${called(target)} had a mirror!` : `${called(from)} ${verb} you!`);
    } else if (target === me.id && bounced) toast(`Your mirror got ${called(from)}!`);
  }

  return {
    update(next, own) {
      state = next;
      you = own;
      draw();
    },

    event(e) {
      const isMe = e.by === me.id;
      const sound = soundOf(e, players);
      if (sound) play(...sound);
      if (!hasTV && ui.news) {
        if (e.type === 'attack') report(e);
        if (e.type === 'react') react(e);
      }
      if (e.type === 'go') buzz(80);
      if (e.type === 'attack') attacked(e);
      if (e.type === 'busy' && isMe) toast('Busy. Pick somebody else.');
      if (e.type === 'wrong' && isMe) {
        buzz([60, 40, 120]);
        if (ui.cells) replay(ui.cells[e.cell], 'bad');
      }
      if (e.type === 'gold') toast('Golden square!');
      if (e.type === 'gold-won') toast(isMe ? 'The golden square is yours!' : `${called(e.by)} got the golden square`);
      if (e.type === 'flag' && isMe) toast('First to fill that box!');
      if (e.type === 'lastcall' && !isMe) toast(`${called(e.by)} is done. Hurry!`);
    },

    sheet: () => h('div', { class: 'rw-end' }, createEnd(players, state)),

    close() {
      isOpen = false;
      clearInterval(timer);
      clearTimeout(hush);
    },
  };
}
