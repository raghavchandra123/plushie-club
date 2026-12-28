export const GAMES = [
  { id: 'patchwork', name: 'Patchwork' },
  { id: 'oneword', name: 'Say One Word' },
  { id: 'figures', name: 'Six Figures' },
  { id: 'afterhours', name: 'After Hours', isMoving: true, isSideways: (hasTV) => !hasTV },
  { id: 'nibbles', name: 'Nibbles' },
  { id: 'rowdy', name: 'Rowdy Sudoku' },
  { id: 'blackrun', name: 'Black Run', isMoving: true, isSideways: () => true },
];

const part = (id, name) => import(`./${id}/${name}.js`);

// Called while the menu is up, so that a game opens at once. A part that does not arrive is asked for again on opening.
export const fetchAhead = (...names) => GAMES.forEach((g) => names.forEach((name) => part(g.id, name).catch(() => {})));

export const logicOf = async (id) => (await part(id, 'logic')).Game;
export const screenOf = async (id) => (await part(id, 'screen')).mount;
export const phoneOf = async (id) => (await part(id, 'phone')).mount;
