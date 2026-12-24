export function mount(root) {
  root.textContent = 'oneword';
  return { update() {}, event() {}, close() {} };
}
