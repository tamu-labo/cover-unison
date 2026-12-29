const STAGE_STYLE = `
:host{--side:24px;position:fixed!important;inset:0!important;background:var(--bg)!important}
.all{display:flex;flex-direction:column;height:100%}
.lr{display:inline-grid;place-items:center;flex:none;width:16px;height:16px;border-radius:50%;background:var(--text);color:var(--bg);font:600 12px/16px Roboto,Arial,sans-serif}
.names{flex:none;display:grid;grid-template-columns:50vw minmax(0,1fr)}
.names p{display:flex;align-items:center;gap:8px;padding:16px var(--side) 0}.names p+p{border-left:1px solid var(--rail)}.names b{flex:0 1 auto;font-weight:400}.names .sub{flex:1 1 0}
.top{flex:none;display:grid;align-content:center;gap:8px;min-height:128px;padding:16px var(--side);border-bottom:1px solid var(--line)}
.busy{display:grid;gap:16px;width:100%;max-width:560px;margin:0 auto;text-align:center}
.bar{position:relative;height:2px;background:var(--line);overflow:hidden}
.bar i,.row>i{position:absolute;left:0;bottom:0;width:0;height:2px;background:var(--accent)}.run>i{width:30%!important;animation:run 1.2s linear infinite}
@keyframes run{from{left:-30%}to{left:100%}}
@keyframes pulse{50%{opacity:.25}}
.pick{display:flex;align-items:center;gap:24px}.pick p{flex:1}
.lane{display:grid;grid-template-columns:16px minmax(0,1fr);gap:8px 16px;cursor:pointer;touch-action:none}
.lane .lr,.only .lr{background:var(--sub)}.only:hover .lr,.only[aria-pressed=true] .lr{background:var(--text)}
.rails{position:relative;grid-area:1/2/3/3}
.rails s{position:absolute;top:4px;height:8px;border-radius:4px;background:var(--rail);overflow:hidden}.rails s+s{top:28px}.rails s i{display:block;width:0;height:100%;background:var(--text)}
.rails u{position:absolute;top:0;bottom:0;width:2px;margin-left:-1px;background:var(--accent)}.wait u,.wait+.ctl .time{animation:pulse .8s ease-in-out infinite}
.ctl{display:grid;grid-template-columns:1fr minmax(240px,360px) 1fr;align-items:end;gap:0 32px}
.ctl>div,.set,.set>div{display:flex;align-items:center;gap:16px}.ctl>.more{justify-content:flex-end;gap:32px}
.ctl>.mid{flex-direction:column;align-items:stretch;gap:0;text-align:center}
.go,.go:hover{width:40px;height:40px;margin:-4px 0;padding:0;border-radius:50%;background:var(--text);color:var(--bg)}.go:hover{opacity:.8}.go svg{width:24px;height:24px;fill:currentColor;stroke:none}
.time,.by,.end{font-variant-numeric:tabular-nums}.time{color:var(--sub)}.time b{color:var(--text)}
.label{color:var(--sub);white-space:nowrap}.mid .label{font-size:12px;line-height:16px}
.switch{gap:8px}.switch i{position:relative;width:32px;height:16px;border-radius:8px;background:var(--rail)}.switch i::after{content:"";position:absolute;left:2px;top:2px;width:12px;height:12px;border-radius:50%;background:var(--sub);transition:transform var(--move)}
.switch[aria-checked=true]{color:var(--text)}.switch[aria-checked=true] i{background:var(--text)}.switch[aria-checked=true] i::after{background:var(--bg);transform:translateX(16px)}.switch span{width:32px;text-align:left}
.fader{position:relative;flex:1;height:32px}.fader::before,.fader::after{content:"";position:absolute;background:var(--rail)}.fader::before{left:0;right:0;top:15px;height:2px}.fader::after{left:50%;top:8px;width:2px;height:16px;margin-left:-1px}
.fader input{position:relative;z-index:1;display:block;width:100%;height:32px;margin:0;background:none;appearance:none;cursor:pointer}.fader input::-webkit-slider-thumb{appearance:none;width:16px;height:16px;border-radius:50%;background:var(--text)}
.set>.shift{gap:0}.by{width:80px}.by.on{color:var(--text)}
.pair{flex:1;display:grid;grid-template-columns:50vw minmax(0,1fr);min-height:0;overflow-y:auto;scrollbar-width:thin;scrollbar-color:var(--rail) transparent}
.col+.col{border-left:1px solid var(--line)}
.row{position:relative;display:grid;grid-template-columns:80px minmax(0,1fr) auto;align-items:center;gap:16px;height:64px;padding:0 var(--side);border-bottom:1px solid var(--line);overflow:hidden}
.row:hover,.row.want{background:var(--lift)}.row h3{font-weight:400}
.row img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:var(--round);background:var(--line)}.row img,.name,.end{pointer-events:none}
.row.far img,.row.far .name{opacity:.4}.row .lr{display:none}.row.far:not(.want) .lr{display:grid}.row.far .end .sub{color:var(--text)}
.row.here{position:sticky;top:0;bottom:0;z-index:2;background:var(--bg)}.row.here::before{content:"";position:absolute;left:0;top:0;bottom:0;width:2px;background:var(--text)}.row.here h3{font-size:16px;line-height:24px;font-weight:600}
button.hit:active{transform:none}button.hit{position:absolute;inset:0;width:100%;height:100%;border-radius:0;background:none}.hit:focus-visible{outline-offset:-2px}.row.here .hit{cursor:default}
.end{display:flex;align-items:center;gap:8px}.row.soon .end .sub{color:var(--accent)}
.acts{display:none}.row:hover .acts,.row:focus-within .acts{display:flex}.acts .icon{pointer-events:auto}
.foot{display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px;padding:16px var(--side)}.busy p,.none{text-wrap:balance}.note{position:fixed;left:50%;bottom:16px;z-index:3;width:max-content;max-width:min(560px,calc(100vw - 32px));translate:-50% 0}.none{padding:24px;color:var(--sub);text-align:center}
@media(max-height:280px){:host{overflow-y:auto!important;scrollbar-width:thin!important;scrollbar-color:var(--rail) transparent!important}.all{height:auto}.pair{flex:none;overflow:visible}}
@media(max-width:1800px){.ctl{grid-template-columns:auto minmax(0,1fr) auto}.ctl>.more{gap:24px}}
@media(max-width:1120px){.ctl{grid-template-columns:auto minmax(0,1fr);gap:8px 24px}.ctl>.more{grid-column:1/-1;flex-wrap:wrap;justify-content:space-between;gap:0 16px}}
@media(max-width:880px){:host{--side:16px}.row{grid-template-columns:64px minmax(0,1fr) auto;gap:8px}.row:not(.want):hover .end>.sub{display:none}}
`;

const clockText = (seconds) => {
  const all = Math.max(0, Math.floor(seconds + 1e-6));
  return `${Math.floor(all / 60)}:${String(all % 60).padStart(2, '0')}`;
};

const PROBLEMS = {
  press: '下の「押して始める」を押してください',
  taken: 'この動画の音を、ほかの拡張機能が使っています。その拡張機能をオフにしてから、画面を再読み込みしてください',
  ear: '音を取り出す準備ができませんでした。画面を再読み込みしてください',
  live: '生配信は聴き比べに使えません'
};
const ARROWS = ['M12 5l-5 5 5 5', 'M8 5l5 5-5 5'];
const OUTSIDE = 'M8 4H4v12h12v-4M11 4h5v5M16 4l-7 7';
const PLAY = 'M6.5 3.5v13L17 10z';
const STOP = 'M5 4h3.5v12H5zM11.5 4H15v12h-3.5z';

const makeStage = () => {
  const view = { drag: false, at: 0, listKey: '', paneKey: '', live: [], frames: new Map(), hover: 0 };
  const s = state.session;
  const sideWord = (k) => (k ? 'R' : 'L');
  const mark = (k) => el('em', { class: 'lr' }, sideWord(k));

  const busyText = el('p', { role: 'status' });
  const busyFill = el('i');
  const busyBar = el('div', { class: 'bar' }, busyFill);
  const pressButton = button('押して始める', () => wakeAll(), 'main');
  const busyRow = el('div', { class: 'busy' }, busyText, busyBar, el('div', {}, pressButton));

  const pickText = el('p', { role: 'status' });
  const acceptButton = button('この位置のまま聴く', () => doAsk('accept'), 'text');
  const pickRow = el('div', { class: 'pick' }, pickText, acceptButton, button('もう一度自動補正', () => doAsk('fit'), 'main'));

  const alertText = el('p', { role: 'status' });
  const going = () => s.playing || lead.resume != null;
  const toggle = () => doAsk(going() ? 'stop' : 'play');
  const playButton = button('', toggle, 'go');
  const strips = [0, 1].map(() => {
    const fill = el('i');
    return { box: el('s', {}, fill), fill };
  });
  const needle = el('u');
  const rails = el('div', { class: 'rails' }, ...strips.map((x) => x.box), needle);
  const lane = el('div', { class: 'lane', role: 'slider', tabindex: '0', 'aria-label': '再生位置', 'aria-valuemin': '0' }, mark(0), mark(1), rails);
  const [now, all] = [el('b'), el('span')];

  const setBalance = (value) => doAsk('bal', value / 100);
  const getBalance = () => Math.round(s.bal * 100);
  const toggleOnly = (value) => setBalance(getBalance() === value ? 50 : value);
  const balance = el('input', { type: 'range', min: '0', max: '100', 'aria-label': 'LとRの音量のバランス', title: 'ダブルクリックで真ん中に戻る' });
  const fader = el('div', { class: 'fader' }, balance);
  const [onlyLeft, onlyRight] = [0, 1].map((k) => {
    const node = button('', () => toggleOnly(k * 100), 'text only');
    node.append(mark(k), 'だけ');
    node.setAttribute('aria-label', `${sideWord(k)}だけ`);
    return node;
  });
  const drawBalance = (value) => {
    balance.value = value;
    balance.setAttribute('aria-valuetext', value === 50 ? '真ん中' : `${sideWord(value > 50)}寄り`);
    onlyLeft.setAttribute('aria-pressed', String(value === 0));
    onlyRight.setAttribute('aria-pressed', String(value === 100));
  };
  balance.addEventListener('input', () => {
    const value = Math.abs(balance.value - 50) < 4 ? 50 : Number(balance.value);
    drawBalance(value);
    setBalance(value);
  });
  balance.addEventListener('change', () => balance.blur());
  balance.addEventListener('dblclick', () => setBalance(50));

  const delayButton = (k) => {
    let timer = 0;
    const push = () => doAsk('late', k);
    const end = () => clearTimeout(timer);
    window.addEventListener('blur', end);
    const repeat = (pause) => {
      push();
      timer = setTimeout(() => repeat(90), pause);
    };
    return el('button', {
      type: 'button', class: 'icon', title: `${sideWord(k)}を0.01秒遅らせる`, 'aria-label': `${sideWord(k)}を0.01秒遅らせる`,
      onpointerdown: (e) => { if (!e.button) repeat(400); },
      onpointerup: end, onpointerleave: end, onpointercancel: end,
      onclick: (e) => {
        if (e.detail) e.currentTarget.blur();
        else push();
      }
    }, icon(ARROWS[k]));
  };
  const lateButton = button('', () => doAsk('reset'), 'text by');
  const lateMarks = [mark(0), mark(1)];
  const lateWord = el('span');
  lateButton.append(...lateMarks, lateWord);
  const splitWord = el('span');
  const splitButton = el('button', {
    type: 'button', class: 'text switch', role: 'switch', 'aria-label': 'オーディオLR分離',
    onclick: (e) => {
      if (e.detail) e.currentTarget.blur();
      doAsk('mode', s.mode === 'mix' ? 'split' : 'mix');
    }
  }, el('i'), splitWord);
  const group = (word, cls, ...nodes) => el('div', { class: `set ${cls}`, role: 'group', 'aria-label': word }, el('span', { class: 'label', 'aria-hidden': 'true' }, word), el('div', {}, ...nodes));
  const shiftSet = group('タイミング補正', '', delayButton(0), lateButton, delayButton(1));
  shiftSet.lastChild.className = 'shift';
  const readyRows = [lane, el('div', { class: 'ctl' },
    el('div', {}, playButton, el('span', { class: 'time' }, now, all)),
    group('オーディオバランス', 'mid', onlyLeft, fader, onlyRight),
    el('div', { class: 'more' }, group('オーディオLR分離', '', splitButton), shiftSet, button('自動補正', () => doAsk('fit'), 'text')))];
  const box = el('section', { class: 'top', 'aria-label': '操作' }, busyRow, pickRow, alertText, ...readyRows);

  const cols = [0, 1].map((k) => el('div', { class: 'col', role: 'group', 'aria-label': `${sideWord(k)}で聴く動画` }));
  const undo = makeUndo(() => drawNote());
  const { box: note, drawNote } = makeNote(undo);
  const clear = makeClear(undo.clear);
  const clearRow = el('div', { class: 'foot' }, clear.node, el('p', { class: 'sub' }, 'この画面を閉じると、リストも空になります'));
  const none = el('p', { class: 'none' }, 'YouTubeの検索結果で「聴き比べリストに追加」を押すと、ここに並びます');
  const pair = el('div', { class: 'pair' }, ...cols);
  const names = [0, 1].map((k) => {
    const [title, name] = [el('b', { class: 'cut' }), el('span', { class: 'sub cut' })];
    return { row: el('p', {}, mark(k), title, name), title, name };
  });
  const nameRow = el('div', { class: 'names' }, ...names.map((x) => x.row));
  const drawNames = () => {
    names.forEach(({ row, title, name }, k) => {
      const video = lead.videos.get(s.on[k]);
      setText(title, video?.title || '');
      setText(name, video?.name || '');
      row.title = video?.title || '';
      show(row.firstChild, !!video);
    });
    show(nameRow, s.on.some(Boolean));
  };
  const host = makeHost('desk', STAGE_STYLE, '0', nameRow, box, none, pair, note);

  const loudness = (k) => Math.min(1, 2 * (k ? s.bal : 1 - s.bal));
  const lookOf = (frame) => {
    const waiting = s.want?.id === frame.id && frame.ad;
    const k = frame.scout ? -1 : waiting ? s.want.side : s.on.indexOf(frame.id);
    return k < 0 ? '' : `seen${k ? ' right' : ''}${waiting ? ' over' : ''}${frame.ad ? ' ad' : ''}`;
  };
  const drawPanes = () => {
    const panes = [...view.frames.values()].map((frame) => ({ key: frame.key, id: frame.id, scout: frame.scout, title: titleOf(frame.id), look: lookOf(frame), dim: frame.ad || !onStage(frame.id) ? 1 : Math.max(0.35, loudness(s.on.indexOf(frame.id))) }));
    const empty = s.on.map((id) => !id);
    const key = JSON.stringify([panes, empty]);
    if (key === view.paneKey) return;
    view.paneKey = key;
    lead.channel.postMessage({ to: 'host', panes, empty });
  };
  const mount = (frame) => {
    view.frames.set(frame.key, frame);
    drawPanes();
  };
  const unmount = (frame) => {
    view.frames.delete(frame.key);
    drawPanes();
  };

  const progressOf = (id) => {
    const step = lead.steps.get(id);
    if (!step) return { text: '準備しています', brief: '準備しています', part: null };
    const { kind, since, wait: long, round } = step;
    const gone = (Date.now() - since) / 1000;
    if (kind === 'hear' && gone < long) {
      const left = Math.ceil(long - gone);
      return { text: `${round ? 'まだはっきりしないので、続きを' : '音を'}聴き取っています（残り約${left}秒）`, brief: `合わせています　あと${left}秒`, part: gone / long, left };
    }
    const words = { queue: '順番を待っています', load: '動画を読み込んでいます', hear: '聴き取りを終えるところです', fit: '合う位置を計算しています', join: '切り替えています', ad: '広告が終わるのを待っています' };
    return { text: words[kind], brief: words[kind], part: null };
  };

  const drawBar = (bar, fill, progress) => {
    bar.classList.toggle('run', progress.part == null);
    fill.style.width = progress.part == null ? '' : `${clamp(progress.part * 100, 0, 100)}%`;
  };

  const statusOf = (id, k) => {
    const long = s.lens[id] ? clockText(s.lens[id]) : '';
    const want = s.want?.id === id && s.want.side === k;
    if (!want && s.on[1 - k] === id && s.on[k] !== id) return 'に表示中';
    if (s.phase !== 'ready') return long;
    if (want) return progressOf(id).brief;
    if (s.on[k] === id) {
      const early = startOf(id) - nowAt();
      if (early > 0.2) return `あと${Math.ceil(early)}秒で始まります`;
      if (s.playing && lead.frames.get(id)?.tuning) return '音を合わせ直しています';
      return nowAt() > endOf(id) - 0.5 ? '終わりました' : long;
    }
    if (onStage(id) || sameGroup(id, s.on[0])) return long;
    if (lead.job === id) {
      const { left } = progressOf(id);
      return left ? `準備中　あと${left}秒` : '準備中';
    }
    const miss = lead.misses.get(missKey(id));
    if (miss) return miss.error ? '準備できませんでした' : '合いませんでした';
    return '準備待ち';
  };

  const drawLive = () => view.live.forEach(({ id, k, row, hit, fill, status, drop }) => {
    const want = s.want?.id === id && s.want.side === k;
    const here = s.on[k] === id;
    const { part } = want ? progressOf(id) : { part: 0 };
    row.classList.toggle('want', want);
    row.classList.toggle('here', here);
    row.classList.toggle('far', s.on[1 - k] === id);
    row.classList.toggle('run', part == null);
    fill.style.width = `${clamp((part || 0) * 100, 0, 100)}%`;
    row.classList.toggle('soon', here && s.phase === 'ready' && startOf(id) - nowAt() > 0.2);
    hit.setAttribute('aria-pressed', String(here));
    hit.disabled = s.phase === 'busy';
    const word = onStage(id) && s.on.every(Boolean) ? 'リストから外して再生も止める' : 'リストから外す';
    if (drop.title !== word) drop.title = word;
    show(drop, s.phase !== 'busy');
    setText(status, statusOf(id, k));
  });

  const makeRow = (video, k) => {
    const status = el('span', { class: 'sub' });
    const fill = el('i');
    const hit = el('button', {
      type: 'button', class: 'hit', 'aria-label': `${video.title}を${sideWord(k)}で聴く`,
      onclick: (e) => {
        if (e.detail) e.currentTarget.blur();
        if (s.phase !== 'busy') chooseSide(k, video);
      },
      onpointerenter: () => { view.hover = setTimeout(() => preload(video), 150); },
      onpointerleave: () => clearTimeout(view.hover)
    });
    const acts = el('div', { class: 'acts' }, el('a', { class: 'icon', href: `${YOUTUBE}/watch?v=${video.id}`, target: '_blank', rel: 'noopener', title: 'YouTubeで開く', 'aria-label': `${video.title}をYouTubeで開く` }, icon(OUTSIDE)));
    const drop = el('button', { type: 'button', class: 'icon', 'aria-label': `${video.title}をリストから外す`, onclick: () => undo.drop(video.id) }, icon(CROSS));
    acts.append(drop);
    const row = el('div', { class: 'row', 'data-id': video.id, 'data-k': String(k) }, hit, thumbnail(video.id),
      el('div', { class: 'name' }, el('h3', { class: 'cut' }, video.title), el('p', { class: 'sub cut' }, video.name)),
      el('div', { class: 'end' }, acts, mark(1 - k), status), fill);
    hit.title = video.title;
    view.live.push({ id: video.id, k, row, hit, fill, status, drop });
    return row;
  };

  const drawList = () => {
    const videos = shelf.list;
    const key = JSON.stringify(videos.map((x) => x.id));
    if (key !== view.listKey) {
      view.listKey = key;
      view.live = [];
      const at = pair.scrollTop;
      cols.forEach((col, k) => col.replaceChildren(...videos.map((x) => makeRow(x, k)), ...(k ? [] : [clearRow])));
      pair.scrollTop = at;
    }
    drawLive();
    setText(clear.word, s.on.every(Boolean) ? CLEAR_AND_STOP : 'リストを空にする');
    show(none, !videos.length);
    show(pair, videos.length > 0);
    cols.forEach((col, k) => { col.style.opacity = s.phase === 'ready' ? Math.max(0.6, loudness(k)) : 1; });
  };

  const pointAt = (e) => {
    const at = rails.getBoundingClientRect();
    return lowest() + clamp((e.clientX - at.left) / at.width, 0, 1) * (highest() - lowest());
  };
  lane.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    lane.setPointerCapture(e.pointerId);
    Object.assign(view, { drag: true, at: pointAt(e) });
    drawTime();
  });
  lane.addEventListener('pointermove', (e) => {
    if (!view.drag) return;
    view.at = pointAt(e);
    drawTime();
  });
  lane.addEventListener('pointerup', () => {
    if (!view.drag) return;
    view.drag = false;
    lane.blur();
    doAsk('seek', view.at);
  });
  lane.addEventListener('pointercancel', () => { view.drag = false; });
  window.addEventListener('pointerdown', wakeAll, true);
  window.addEventListener('keydown', (e) => {
    if (e.repeat && [' ', 'Enter'].includes(e.key)) {
      e.preventDefault();
      return;
    }
    wakeAll();
    const at = host.shadowRoot.activeElement;
    if (s.phase !== 'ready' || e.ctrlKey || e.altKey || e.metaKey || at === balance) return;
    const by = { ArrowLeft: -5, ArrowRight: 5 }[e.key];
    if (by) doAsk('seek', nowAt() + by);
    else if (e.key === ' ' && !['BUTTON', 'A'].includes(at?.tagName)) toggle();
    else return;
    e.preventDefault();
  });

  const drawTime = () => {
    if (s.phase === 'busy') {
      const progress = progressOf(lead.pair);
      setText(busyText, `2本を合わせています：${progress.text}`);
      drawBar(busyBar, busyFill, progress);
    }
    drawLive();
    if (s.phase !== 'ready') return;
    const low = lowest();
    const long = highest() - low;
    const at = (view.drag ? view.at : nowAt()) - low;
    needle.style.left = `${(at / long) * 100}%`;
    strips.forEach(({ box: strip, fill }, k) => {
      const [from, to] = [startOf(s.on[k]) - low, endOf(s.on[k]) - low];
      strip.style.left = `${(from / long) * 100}%`;
      strip.style.width = `${((to - from) / long) * 100}%`;
      fill.style.width = `${clamp((at - from) / (to - from), 0, 1) * 100}%`;
    });
    const starting = s.playing && Date.now() < s.stamp;
    lane.classList.toggle('wait', starting);
    setText(now, starting ? '読み込み中' : clockText(at));
    setText(all, starting ? '' : ` / ${clockText(long)}`);
    lane.setAttribute('aria-valuenow', Math.round(at));
    lane.setAttribute('aria-valuemax', Math.round(long));
  };

  const loadWords = () => {
    if (s.phase === 'empty' || !s.on.every(Boolean)) return shelf.list.length < 2 ? 'リストに2本以上入れると聴き比べられます。' : '聴き比べる動画を、下のリストから選んでください。';
    const stuck = [0, 1].filter((k) => !lead.frames.get(s.on[k])?.ready);
    const frame = (k) => lead.frames.get(s.on[k]);
    const ad = stuck.find((k) => frame(k)?.ad);
    if (ad !== undefined) return `${sideWord(ad)}の動画で広告が流れています。終わると、自動で合わせます。`;
    if (stuck.some((k) => frame(k)?.problem === 'press')) return 'ブラウザが音の再生を止めています。押すと始まります。';
    const other = stuck.find((k) => frame(k)?.problem);
    if (other !== undefined) return `${sideWord(other)}：${PROBLEMS[frame(other).problem]}。`;
    if (stuck.length && Date.now() - s.since > 25000) return `${stuck.map(sideWord).join('と')}の動画を読み込めていません。別の動画を選ぶか、画面を再読み込みしてください。`;
    return '動画を読み込んでいます';
  };

  const draw = () => {
    const loading = s.phase === 'load' || s.phase === 'empty';
    const ready = s.phase === 'ready';
    host.classList.toggle('dark', shelf.dark);
    drawPanes();
    show(busyRow, loading || s.phase === 'busy');
    show(pressButton.parentElement, loading && [...lead.frames.values()].some((x) => x.problem === 'press'));
    if (loading) {
      const words = loadWords();
      setText(busyText, words);
      show(busyBar, words === '動画を読み込んでいます');
      drawBar(busyBar, busyFill, { part: null });
    } else show(busyBar, true);
    show(pickRow, s.phase === 'pick');
    readyRows.forEach((row) => show(row, ready));
    const quiet = ready && s.playing && stageFrames().some((frame) => frame?.quiet);
    const words = quiet ? '音が止められています。画面のどこかを押すと戻ります。' : s.text;
    show(alertText, ready && !!words);
    setText(alertText, words);
    setText(pickText, s.text);
    show(acceptButton, !!s.guess);
    if (ready) {
      const act = going() ? '停止' : '再生';
      if (playButton.title !== act) {
        playButton.title = act;
        playButton.setAttribute('aria-label', act);
        playButton.replaceChildren(icon(going() ? STOP : PLAY));
      }
      if (host.shadowRoot.activeElement !== balance) drawBalance(getBalance());
      const [left, right] = s.on.map((id) => mapOf(id).trim);
      const late = Math.round((right - left) * 100) / 100;
      setText(lateWord, late ? `${Math.abs(late).toFixed(2)}秒` : 'なし');
      lateMarks.forEach((node, k) => show(node, k ? late > 0 : late < 0));
      lateButton.title = late ? `${sideWord(late > 0)}を遅らせています。押すと0に戻ります` : 'LとRのずれ';
      lateButton.classList.toggle('on', !!late);
      lateButton.disabled = !late;
      const split = s.mode !== 'mix';
      setText(splitWord, split ? 'オン' : 'オフ');
      splitButton.setAttribute('aria-checked', String(split));
      splitButton.title = split ? 'Lの動画は左耳、Rの動画は右耳から聴こえます' : '2本とも両耳から聴こえます';
    }
    drawNames();
    drawList();
    drawTime();
  };

  const choose = () => {
    const { list, on, seen } = shelf;
    const kept = on.map((id) => list.find((x) => x.id === id)).filter(Boolean);
    const fresh = list.some((x) => x.added > seen);
    return kept.length === 2 && !fresh ? kept : list.slice(-2);
  };

  return { host, draw, drawTime, mount, unmount, choose };
};

const startStage = async () => {
  await readShelf();
  holdOpen();
  const stage = makeStage();
  startLead(stage);
  document.body.append(stage.host);
  shelf.list.forEach((x) => lead.videos.set(x.id, x));
  takeMaps();
  const start = () => {
    Object.assign(lead, { opened: shelf.opened, undone: shelf.undone.at });
    stage.choose().forEach((video, side) => chooseSide(side, video));
  };
  start();
  watchShelf(() => {
    leaveGone();
    shelf.list.forEach((x) => lead.videos.set(x.id, x));
    dropUnlisted();
    takeMaps();
    if (shelf.undone.at !== lead.undone) bringBack(shelf.undone);
    if (state.session.phase === 'empty' && shelf.opened !== lead.opened) start();
    lead.opened = shelf.opened;
    stage.draw();
    prepareLater();
  });
  stage.draw();
  setInterval(() => { if (state.session.phase === 'load') stage.draw(); }, 1000);
  const frame = () => {
    if (state.session.playing || state.session.want || lead.job || state.session.phase === 'busy') stage.drawTime();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
};

startStage();
