export function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'html') node.innerHTML = value;
    else if (key === 'style') node.style.cssText = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Things to do later, which can all be called off at once.
export function createTimers() {
  const all = new Set();
  return {
    after(ms, what) {
      const timer = setTimeout(() => { all.delete(timer); what(); }, ms);
      all.add(timer);
    },
    clear() { all.forEach(clearTimeout); },
  };
}

export const picture = (name, label = '') => h('img', { class: 'picture', src: `art/pictures/${name}.svg`, alt: label, draggable: 'false' });

// Restarts a CSS animation class, so the same reaction can play twice in a row.
export function replay(node, name) {
  node.classList.remove(name);
  void node.offsetWidth;
  node.classList.add(name);
  node.addEventListener('animationend', () => node.classList.remove(name), { once: true });
}

export function keepAwake() {
  const ask = () => { if (!document.hidden) navigator.wakeLock?.request('screen').catch(() => {}); };
  document.addEventListener('visibilitychange', ask);
  document.addEventListener('pointerdown', ask, { once: true });
  ask();
}
