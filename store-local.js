// Paikallinen tallennus (localStorage). Käytetään, kun Firebasea ei ole asetettu.
export const COLORS = ['#2f6fed', '#e5484d', '#30a46c', '#f5a524', '#8e4ec6', '#12a594', '#e93d82', '#6e6e6e'];

const KEY = 'kalenteri.v1';
const uid = () => Math.random().toString(36).slice(2, 10);

export function createStore() {
  let notify = () => {};
  let data = load();

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || { groups: [], events: [] }; }
    catch { return { groups: [], events: [] }; }
  }
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); }
    catch { data = load(); throw new Error('Tallennustila täynnä. Poista kuvia tai tapahtumia.'); }
    notify();
  }

  return {
    mode: 'local',
    needsAuth: false,
    user: { uid: 'local', name: 'Minä' },
    get groups() { return data.groups; },
    get events() { return data.events; },

    async start(cb) {
      notify = cb;
      if (!data.groups.length) {
        data.groups.push({ id: uid(), name: 'Perhe', color: COLORS[0], code: null });
        persist();
      } else notify();
    },
    async addGroup(name, color) {
      data.groups.push({ id: uid(), name, color, code: null });
      persist();
    },
    async joinGroup() {
      throw new Error('Ryhmään liittyminen vaatii Firebase-asetukset (katso README.md).');
    },
    async saveEvent(ev) {
      if (!ev.id) { ev.id = uid(); data.events.push(ev); }
      else data.events = data.events.map(e => (e.id === ev.id ? ev : e));
      persist();
    },
    async deleteEvent(ev) {
      data.events = data.events.filter(e => e.id !== ev.id);
      persist();
    },
    async deleteGroup(g) {
      data.groups = data.groups.filter(x => x.id !== g.id);
      data.events = data.events.filter(e => e.groupId !== g.id);
      persist();
    },
  };
}
