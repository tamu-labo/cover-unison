const POPUP_STYLE = `
.all{width:360px;padding:16px;background:var(--bg)}
section+section{margin-top:16px;border-top:1px solid var(--line)}
section>button{width:100%;margin-top:16px}
.head{display:flex;align-items:center;justify-content:space-between;height:48px}
.list{max-height:280px;margin:0 -16px;border-bottom:1px solid var(--line);overflow-y:auto;scrollbar-width:thin;scrollbar-color:var(--rail) transparent}
.note{margin-top:16px}
.item{display:grid;grid-template-columns:64px minmax(0,1fr) auto auto;align-items:center;gap:8px;height:56px;padding:0 8px 0 16px;border-top:1px solid var(--line)}.item:hover{background:var(--lift)}
.item img{display:block;width:64px;height:36px;object-fit:cover;border-radius:var(--round);background:var(--line)}
`;

const askPage = async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return chrome.tabs.sendMessage(tab.id, { ask: 'video' }, { frameId: 0 }).catch(() => null);
};

const startPopup = async () => {
  await readShelf();
  let page = await askPage();
  const open = await stageOpen();
  const shown = () => shownIn(open);
  const video = page?.video;
  const dark = page ? page.dark : shelf.dark;
  const undo = makeUndo(() => drawNote());
  const { box: note, drawNote } = makeNote(undo);
  const add = button('', () => (listed(video.id) ? undo.drop(video.id) : addToList(video, false)));
  const [title, name] = [el('p', { class: 'cut' }), el('p', { class: 'sub cut' })];
  const here = video
    ? el('section', {}, title, name, add)
    : el('section', {}, el('p', { class: 'sub' }, 'YouTubeの動画ページでこのアイコンを押すと、その動画をリストに追加できます。動画ページなのにこの表示のときは、ページを再読み込みしてください。'));
  const count = el('h1');
  const clear = makeClear(undo.clear);
  const items = el('div', { class: 'list' });
  const start = button('', async () => {
    await openStage(page?.dark);
    window.close();
  }, 'main');
  const host = makeHost('popup', POPUP_STYLE, '0', here, el('section', {}, el('div', { class: 'head' }, count, clear.node), items, start), note);
  host.classList.toggle('dark', dark);
  const draw = () => {
    if (video) {
      setText(title, video.title);
      setText(name, video.name);
      add.disabled = page.loading && !listed(video.id);
      setText(add, shown().includes(video.id) ? 'この動画をリストから外して再生も止める' : listed(video.id) ? 'この動画をリストから外す' : page.loading ? '動画の題名を読み込んでいます' : 'この動画をリストに追加');
    }
    setText(count, `聴き比べリスト ${shelf.list.length}本`);
    const at = items.scrollTop;
    items.replaceChildren(...shelf.list.map((x) => {
      const on = shown().includes(x.id);
      const drop = el('button', { type: 'button', class: 'icon', title: on ? 'リストから外して再生も止める' : 'リストから外す', 'aria-label': `${x.title}をリストから外す`, onclick: () => undo.drop(x.id) }, icon(CROSS));
      return el('div', { class: 'item' }, thumbnail(x.id), el('div', {}, el('p', { class: 'cut', title: x.title }, x.title), el('p', { class: 'sub cut' }, x.name)), el('span', { class: 'sub' }, on ? '表示中' : ''), drop);
    }));
    items.scrollTop = at;
    show(items, shelf.list.length > 0);
    setText(clear.word, shown().length ? '空にして止める' : 'リストを空にする');
    show(clear.node, shelf.list.length > 0);
    start.disabled = shelf.list.length < 2;
    setText(start, start.disabled ? `あと${2 - shelf.list.length}本追加すると聴き比べられます` : '聴き比べの画面を開く');
  };
  watchShelf(draw);
  draw();
  document.body.style.margin = '0';
  document.body.append(host);
  for (let i = 0; page?.loading && i < 15; i++) {
    await new Promise((done) => setTimeout(done, 200));
    const next = await askPage();
    if (next?.video?.id !== video.id) break;
    page = next;
    Object.assign(video, next.video);
    draw();
  }
  if (page?.loading) {
    page.loading = false;
    draw();
  }
};

startPopup();
