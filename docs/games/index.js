export const GAMES = [
  { id: 'patchwork', name: 'Patchwork' },
  { id: 'oneword', name: 'Say One Word' },
  { id: 'seesaw', name: 'Seesaw' },
  { id: 'afterhours', name: 'After Hours' },
];

const part = (id, name) => import(`./${id}/${name}.js`);

export const logicOf = async (id) => (await part(id, 'logic')).Game;
export const screenOf = async (id) => (await part(id, 'screen')).mount;
export const phoneOf = async (id) => (await part(id, 'phone')).mount;
