const STAGE_PATH = '/cover-unison';
const BLANK_PATH = '/robots.txt#cover-unison';

const findPlace = () => {
  if (location.protocol === 'chrome-extension:') return { kind: 'own' };
  if (window === window.top) {
    if (location.pathname === STAGE_PATH) return { kind: 'detour' };
    if (location.pathname !== '/robots.txt') return { kind: 'page' };
    return { kind: location.hash === '#cover-unison' ? 'stage' : 'none' };
  }
  let frame = null;
  try { frame = window.frameElement; } catch {}
  const { scout, video, key, stage } = frame?.dataset || {};
  return stage && key && video ? { kind: 'pane', scout: scout === 'true', video, key, stage } : { kind: 'none' };
};

const PLACE = findPlace();
if (PLACE.kind === 'detour') location.replace(BLANK_PATH);
if (PLACE.kind === 'stage') history.replaceState(null, '', STAGE_PATH);

const EMPTY = { list: [], on: [], maps: {}, dock: false, dark: true, seen: 0, opened: 0, undone: { at: 0, on: [] } };
const shelf = { ...EMPTY };

const isVideo = (x) => typeof x?.id === 'string' && /^[\w-]+$/.test(x.id) && typeof x.title === 'string' && typeof x.name === 'string';
const isMap = (x) => !!x?.group && [x.ratio, x.shift, x.trim].every(Number.isFinite) && x.ratio > 0;

const clean = (detail) => {
  const { list, on, maps } = detail;
  if (list) detail.list = Array.isArray(list) ? list.filter(isVideo) : [];
  if (on) detail.on = Array.isArray(on) ? on : [];
  if (maps) detail.maps = Object.fromEntries(Object.entries(maps).filter(([, map]) => isMap(map)));
  return detail;
};

const readShelf = async () => Object.assign(shelf, clean(await chrome.storage.local.get(EMPTY)));

const turns = { last: Promise.resolve() };
const inTurn = (task) => {
  const done = turns.last.then(task);
  turns.last = done.catch(() => {});
  return done;
};

const saveShelf = (detail) => {
  Object.assign(shelf, detail);
  return chrome.storage.local.set(detail);
};

const watchShelf = (act) => chrome.storage.onChanged.addListener((changes) => {
  Object.assign(shelf, clean(Object.fromEntries(Object.entries(changes).filter(([key]) => key in EMPTY).map(([key, { newValue }]) => [key, newValue ?? EMPTY[key]]))));
  act();
});

const listed = (id) => shelf.list.some((x) => x.id === id);

const OPEN_LOCK = 'cover-unison-open';
const holdOpen = () => navigator.locks.request(OPEN_LOCK, { mode: 'shared' }, () => new Promise(() => {}));
const stageOpen = async () => (await navigator.locks.query()).held.some((x) => x.name === OPEN_LOCK);
const shownIn = (open) => (open && shelf.on.length === 2 && shelf.on.every(listed) ? shelf.on : []);
const CLEAR_AND_STOP = 'リストを空にして再生も止める';

const addToList = (video, dock) => inTurn(async () => {
  await readShelf();
  if (!listed(video.id)) await saveShelf({ list: [...shelf.list, { ...video, added: Date.now() }], dock: dock || shelf.dock });
});

const takeOut = (gone, rest) => inTurn(async () => {
  await readShelf();
  const before = { ...shelf, gone: shelf.list.map((x) => x.id).filter(gone) };
  const maps = Object.fromEntries(Object.entries(shelf.maps).filter(([id]) => !gone(id)));
  await saveShelf({ list: shelf.list.filter((x) => !gone(x.id)), maps, ...rest });
  return before;
});
const dropFromList = (id) => takeOut((x) => x === id);
const clearList = () => takeOut(() => true, { dock: false });

const putBack = ({ list, maps, on, dock, gone }) => inTurn(async () => {
  await readShelf();
  const old = list.filter((x) => gone.includes(x.id) || listed(x.id));
  const fresh = shelf.list.filter((x) => !old.some((y) => y.id === x.id));
  const back = Object.fromEntries(Object.entries(maps).filter(([id]) => gone.includes(id)));
  await saveShelf({ list: [...old, ...fresh], maps: { ...back, ...shelf.maps }, dock: dock || shelf.dock, undone: { at: Date.now(), on } });
});

const openStage = async (dark) => {
  await saveShelf({ dock: false, opened: Date.now(), ...(dark === undefined ? {} : { dark }) });
  await chrome.runtime.sendMessage({ ask: 'open' });
};
