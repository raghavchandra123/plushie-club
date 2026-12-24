import { plushie, warm } from '../art/plushies.js';
import { h, replay } from './ui.js';

// The two players' plushies, sitting at the bottom left and bottom right of the TV during a game.
export function createCast(players) {
  const all = new Map(players.map((p) => {
    const toy = h('div', { class: 'cast-toy' });
    const bubble = h('div', { class: 'cast-bubble', hidden: true });
    const node = h('div', { class: `cast cast-${p.seat ? 'right' : 'left'} seat${p.seat}` }, bubble, toy, h('div', { class: 'cast-cushion' }));
    warm(p.plushie);
    return [p.id, { ...p, toy, bubble, node, mood: 'happy', shown: '' }];
  }));

  function draw(one) {
    const mood = one.online ? one.mood : 'sleepy';
    if (one.shown === mood) return;
    one.shown = mood;
    one.toy.innerHTML = plushie(one.plushie, mood);
  }
  all.forEach(draw);

  return {
    nodes: [...all.values()].map((one) => one.node),
    el: (id) => all.get(id).node,
    mood(id, mood) {
      const one = all.get(id);
      one.mood = mood;
      draw(one);
    },
    turn(id) {
      for (const one of all.values()) {
        one.node.classList.toggle('on', one.id === id);
        one.node.classList.toggle('off', Boolean(id) && one.id !== id);
      }
    },
    hop: (id) => replay(all.get(id).toy, 'hop'),
    shake: (id) => replay(all.get(id).toy, 'shake'),
    say(id, content) {
      const { bubble } = all.get(id);
      bubble.hidden = content === null || content === undefined;
      if (!bubble.hidden) bubble.replaceChildren(content);
    },
    online(list) {
      for (const p of list) {
        const one = all.get(p.id);
        if (!one || one.online === p.online) continue;
        one.online = p.online;
        draw(one);
      }
    },
  };
}
