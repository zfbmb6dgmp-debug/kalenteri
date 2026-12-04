// Jaettu tallennus Firebasella (Auth + Firestore). Kuvat tallennetaan pakattuina
// suoraan tapahtumadokumenttiin, jotta Storagea (maksullinen) ei tarvita.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword,
  createUserWithEmailAndPassword, updateProfile, signOut,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  collection, doc, setDoc, addDoc, updateDoc, deleteDoc, onSnapshot,
  query, where, arrayUnion,
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

export { COLORS } from './store-local.js';

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const makeCode = () => Array.from({ length: 8 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');

export function createStore(config) {
  const app = initializeApp(config);
  const auth = getAuth(app);
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });

  let notify = () => {};
  let groups = [];
  const eventsByGroup = new Map();   // groupId -> events[]
  const evUnsubs = new Map();        // groupId -> unsubscribe
  let groupsUnsub = null;

  function reset() {
    groupsUnsub?.(); groupsUnsub = null;
    evUnsubs.forEach(u => u()); evUnsubs.clear();
    eventsByGroup.clear(); groups = [];
  }

  function watch(user) {
    reset();
    if (!user) return notify();
    const q = query(collection(db, 'groups'), where('members', 'array-contains', user.uid));
    groupsUnsub = onSnapshot(q, snap => {
      groups = snap.docs.map(d => ({ id: d.id, code: d.id, ...d.data() }));
      const ids = new Set(groups.map(g => g.id));
      for (const [id, un] of evUnsubs) {
        if (!ids.has(id)) { un(); evUnsubs.delete(id); eventsByGroup.delete(id); }
      }
      // Älä aloita tapahtumien lukua ennen kuin jäsenyys on vahvistettu palvelimella
      // (muuten säännöt hylkäävät luvan juuri liittymisen jälkeen).
      for (const d of snap.docs) {
        if (!d.metadata.hasPendingWrites) attachEvents(d.id);
      }
      notify();
    }, err => report('groups', err));
  }

  function report(what, err) {
    console.error(what, err);
    store.error = `${what}: ${err.code || err.message}`;
    notify();
  }

  // Tapahtumien luku. Jos se epäonnistuu, yritetään uudelleen muutaman kerran.
  function attachEvents(id, attempt = 0) {
    if (evUnsubs.has(id)) return;
    const un = onSnapshot(collection(db, 'groups', id, 'events'), es => {
      store.error = null;
      eventsByGroup.set(id, es.docs.map(d => ({ ...d.data(), id: d.id, groupId: id })));
      notify();
    }, err => {
      evUnsubs.delete(id);
      if (attempt < 4) setTimeout(() => { if (groups.some(g => g.id === id)) attachEvents(id, attempt + 1); }, 1500 * (attempt + 1));
      else report('tapahtumien luku', err);
    });
    evUnsubs.set(id, un);
  }

  const store = {
    mode: 'cloud',
    needsAuth: true,
    user: null,
    error: null,
    get groups() { return groups; },
    get events() { return [...eventsByGroup.values()].flat(); },

    async start(cb) {
      notify = cb;
      onAuthStateChanged(auth, user => {
        store.user = user ? { uid: user.uid, name: user.displayName || user.email } : null;
        store.needsAuth = !user;
        watch(user);
      });
    },
    async signIn(email, pw) { await signInWithEmailAndPassword(auth, email, pw); },
    async signUp(email, pw, name) {
      const c = await createUserWithEmailAndPassword(auth, email, pw);
      if (name) await updateProfile(c.user, { displayName: name });
      store.user = { uid: c.user.uid, name: name || email };
    },
    async signOut() { await signOut(auth); },

    async addGroup(name, color) {
      const code = makeCode();
      await setDoc(doc(db, 'groups', code), { name, color, members: [store.user.uid], createdBy: store.user.uid });
    },
    async joinGroup(code) {
      code = code.trim().toUpperCase();
      try { await updateDoc(doc(db, 'groups', code), { members: arrayUnion(store.user.uid) }); }
      catch { throw new Error('Koodilla ei löytynyt ryhmää.'); }
    },
    async saveEvent(ev) {
      const { id, groupId, ...rest } = ev;
      rest.createdBy = rest.createdBy || store.user.uid;
      rest.createdByName = rest.createdByName || store.user.name;
      if (id) await setDoc(doc(db, 'groups', groupId, 'events', id), rest);
      else await addDoc(collection(db, 'groups', groupId, 'events'), rest);
    },
    async deleteEvent(ev) { await deleteDoc(doc(db, 'groups', ev.groupId, 'events', ev.id)); },
    async deleteGroup() {
      throw new Error('Ryhmän poistoa ei ole vielä tuettu jaetussa tilassa.');
    },
  };
  return store;
}
