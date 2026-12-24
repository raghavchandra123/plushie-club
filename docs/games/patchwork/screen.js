export function mount(root) {
  root.textContent = 'patchwork';
  return { update() {}, event() {}, close() {} };
}
