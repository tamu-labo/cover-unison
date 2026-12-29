const STAGE_URL = 'https://www.youtube.com/robots.txt#cover-unison';

const made = { id: 0, at: 0, busy: null };

const isStage = (tab) => Promise.race([
  chrome.tabs.sendMessage(tab.id, { ask: 'stage' }, { frameId: 0 }).then((x) => x === true, () => false),
  new Promise((done) => setTimeout(() => done(null), 400))
]);

const openStage = async () => {
  const tabs = await chrome.tabs.query({ discarded: false });
  const found = await Promise.all(tabs.map(isStage));
  const { stage } = await chrome.storage.session.get('stage');
  const tab = tabs[found.indexOf(true)] || tabs.find((x, i) => x.id === stage && found[i] === null) || tabs.find((x) => x.id === made.id && Date.now() - made.at < 5000);
  if (!tab) {
    Object.assign(made, { id: (await chrome.tabs.create({ url: STAGE_URL })).id, at: Date.now() });
    await chrome.storage.session.set({ stage: made.id });
    return;
  }
  await chrome.tabs.update(tab.id, { active: true });
  await chrome.windows.update(tab.windowId, { focused: true });
};

const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const stageOpen = async () => (await navigator.locks.query()).held.some((x) => x.name === 'cover-unison-open');

const stageCame = async (id) => {
  await chrome.storage.session.set({ stage: id });
  await chrome.storage.local.set({ live: true });
};

const stageLeft = async (id) => {
  await pause(700);
  const { stage } = await chrome.storage.session.get('stage');
  if (stage !== id || !(await chrome.tabs.get(id).catch(() => null)) || await stageOpen()) return;
  await chrome.storage.session.remove('stage');
  await chrome.storage.local.set({ live: false });
};

const endList = () => chrome.storage.local.set({ list: [], on: [], maps: {}, dock: false, live: false });

chrome.tabs.onRemoved.addListener(async (id) => {
  const { stage } = await chrome.storage.session.get('stage');
  if (stage !== id) return;
  await chrome.storage.session.remove('stage');
  await pause(300);
  if (!(await stageOpen())) await endList();
});

const endAfterQuit = async () => {
  const { awake } = await chrome.storage.session.get('awake');
  if (awake) return;
  await chrome.storage.session.set({ awake: true });
  const { live } = await chrome.storage.local.get('live');
  if (live && !(await stageOpen())) await endList();
};
chrome.runtime.onStartup.addListener(() => {});
endAfterQuit();

chrome.runtime.onMessage.addListener((message, from, reply) => {
  if (message.ask === 'came') stageCame(from.tab.id);
  if (message.ask === 'left') stageLeft(from.tab.id);
  if (message.ask !== 'open') return false;
  made.busy ||= openStage().finally(() => { made.busy = null; });
  made.busy.then(() => reply(true), () => reply(false));
  return true;
});
