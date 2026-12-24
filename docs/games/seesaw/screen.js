export function mount(root) {
  root.textContent = 'seesaw';
  return { update() {}, event() {}, close() {} };
}
