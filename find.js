const PAGE_STYLE = `
:host{--tonal:rgba(0,0,0,.05);--press:rgba(0,0,0,.1);--float:#fff}
:host(.dark){--tonal:rgba(255,255,255,.1);--press:rgba(255,255,255,.2);--float:#282828}
b{font-weight:500}
button{height:32px;padding:0 12px;border-radius:16px;background:var(--tonal);font-size:12px;font-weight:500}button:hover{background:var(--press)}
button[aria-pressed=true],button.main{font-weight:500}button[aria-pressed=true]:hover{background:var(--text);opacity:.8}
.dock{position:fixed;left:50%;bottom:16px;z-index:2100;display:flex;align-items:center;gap:8px;width:min(720px,calc(100vw - 32px));padding:12px 12px 12px 16px;border-radius:12px;background:var(--float);box-shadow:0 4px 32px rgba(0,0,0,.1);transform:translateX(-50%)}
.dock div{flex:1}.dock button{height:40px;padding:0 16px;border-radius:20px;font-size:14px}
.dock button.text{color:var(--text)}.dock button.text:hover,.dock button:disabled{background:var(--tonal)}
@media(max-width:640px){.dock{flex-wrap:wrap}.dock div{flex:0 0 100%}}
`;

const find = { open: false, rows: new WeakMap() };

const videoIn = (url) => {
  try {
    const at = new URL(url, location.origin);
    return at.pathname === '/watch' ? at.searchParams.get('v') || '' : '';
  } catch {
    return '';
  }
};
const tidy = (text) => (text || '').replace(/\s+/g, ' ').trim();
const pageTitle = () => tidy(document.querySelector('ytd-watch-metadata #title h1')?.textContent);
const tabTitle = () => document.title.replace(/^\(\d+\)\s*/, '').replace(/( - )?YouTube$/, '');
const pageChannel = () => ['ytd-channel-name a', '#upload-info a'].map((x) => tidy(document.querySelector(`ytd-watch-metadata ${x}`)?.textContent)).find(Boolean) || '';

const needReload = () => {
  if (!chrome.runtime?.id) location.reload();
};

const setToggle = (node, id) => {
  const on = listed(id);
  setText(node, shownIn(find.open).includes(id) ? '聴き比べリストから外して再生も止める' : on ? '聴き比べリストから外す' : '聴き比べリストに追加');
  node.setAttribute('aria-pressed', String(on));
};

const videoHere = () => {
  const id = videoIn(location.href);
  if (!id) return { dark: isDark(), video: null };
  const shown = document.querySelector('ytd-watch-metadata')?.getAttribute('video-id');
  const fresh = !shown || shown === id;
  const title = (fresh && pageTitle()) || tabTitle() || `動画 ${id}`;
  return { dark: isDark(), loading: !fresh || !pageTitle() || !pageChannel(), video: { id, title, name: (fresh && pageChannel()) || title } };
};

const makeDock = (undo) => {
  const count = el('b');
  const who = el('p', { class: 'sub cut' });
  const open = button('', () => openStage(isDark()).catch(needReload), 'main');
  const clear = button('', () => undo.clear().catch(needReload), 'text');
  const back = button('元に戻す', () => undo.press().catch(needReload), 'text');
  const host = makeHost('dock', PAGE_STYLE, '0', el('div', { class: 'dock' }, el('div', {}, count, who), back, clear, open));
  return { host, count, who, back, clear, open };
};

const drawResult = (item, undo) => {
  const id = videoIn(item.querySelector('a#thumbnail')?.getAttribute('href') || '');
  let row = find.rows.get(item);
  if (!id || !item.querySelector('#video-title')) {
    row?.host.remove();
    return;
  }
  if (!row) {
    const add = button('', () => {
      const now = videoIn(item.querySelector('a#thumbnail')?.getAttribute('href') || '');
      const title = tidy(item.querySelector('#video-title')?.textContent);
      const name = tidy(item.querySelector('#channel-info ytd-channel-name a')?.textContent) || title;
      if (now) (listed(now) ? undo.drop(now) : addToList({ id: now, title, name }, true)).catch(needReload);
    });
    const host = makeHost('result', PAGE_STYLE, '0 0 8px', add);
    ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'keydown'].forEach((type) => host.addEventListener(type, (e) => e.stopPropagation()));
    row = { host, add };
    find.rows.set(item, row);
  }
  const box = item.querySelector('.text-wrapper');
  if (box && row.host.parentElement !== box) box.append(row.host);
  row.host.classList.toggle('dark', isDark());
  setToggle(row.add, id);
};

const startFind = async () => {
  await readShelf();
  const undo = makeUndo(() => draw());
  const dock = makeDock(undo);
  const draw = () => {
    if (!document.body) return;
    const searching = location.pathname === '/results';
    if (searching) document.querySelectorAll('ytd-video-renderer').forEach((item) => drawResult(item, undo));
    const some = shelf.list.length > 0;
    const wanted = searching && ((shelf.dock && some) || !!undo.words);
    if (!wanted) dock.host.remove();
    else if (!dock.host.isConnected) document.body.append(dock.host);
    dock.host.classList.toggle('dark', isDark());
    setText(dock.count, `聴き比べリスト ${shelf.list.length}本`);
    setText(dock.who, undo.words || shelf.list.map((x) => x.name).join('、'));
    show(dock.back, !!undo.words);
    [dock.clear, dock.open].forEach((node) => show(node, some));
    setText(dock.clear, shownIn(find.open).length ? CLEAR_AND_STOP : 'リストを空にする');
    dock.open.disabled = shelf.list.length < 2;
    setText(dock.open, shelf.list.length < 2 ? 'あと1本追加してください' : '聴き比べの画面を開く');
  };
  const look = async () => {
    find.open = await stageOpen();
    draw();
  };
  watchShelf(draw);
  document.addEventListener('yt-navigate-finish', draw);
  setInterval(() => { if (!document.hidden) look(); }, 600);
  look();
};

if (PLACE.kind === 'page') {
  chrome.runtime.onMessage.addListener((message, from, reply) => { if (message.ask === 'video') reply(videoHere()); });
  startFind();
}
