const el = (tag, props = {}, ...children) => {
  const node = document.createElement(tag);
  Object.entries(props).forEach(([key, value]) => {
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (value !== false && value != null) node.setAttribute(key, value);
  });
  node.append(...children);
  return node;
};

const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
const show = (node, on) => { if (node.hidden === on) node.hidden = !on; };
const button = (text, act, cls) => el('button', { type: 'button', class: cls, onclick: (e) => { if (e.detail) e.currentTarget.blur(); act(); } }, text);
const icon = (path) => {
  const [svg, line] = ['svg', 'path'].map((tag) => document.createElementNS('http://www.w3.org/2000/svg', tag));
  svg.setAttribute('viewBox', '0 0 20 20');
  svg.setAttribute('aria-hidden', 'true');
  line.setAttribute('d', path);
  svg.append(line);
  return svg;
};
const CROSS = 'M5 5l10 10M15 5L5 15';
const TRASH = 'M4 6h12M8 6V4h4v2M5.5 6l.8 10h7.4l.8-10';
const thumbnail = (id) => el('img', { src: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`, alt: '', referrerpolicy: 'no-referrer', onerror: (e) => { e.currentTarget.style.visibility = 'hidden'; } });
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const BASE_STYLE = `
:host{--move:.2s cubic-bezier(.2,0,0,1);--bg:#fff;--lift:#f5f5f5;--face:#ebebeb;--line:#ddd;--rail:#ccc;--sub:#606060;--text:#0f0f0f;--accent:#065fd4;--round:8px;color-scheme:light}
:host(.dark){--bg:#0f0f0f;--lift:#181818;--face:#272727;--line:#272727;--rail:#3d3d3d;--sub:#aaa;--text:#f1f1f1;--accent:#3ea6ff;color-scheme:dark}
*{box-sizing:border-box;margin:0;min-width:0}[hidden]{display:none!important}
.all{color:var(--text);font:400 14px/20px Roboto,Arial,"Yu Gothic UI",sans-serif;user-select:none}
.sub{color:var(--sub);font-size:12px;line-height:16px}
.cut{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
h1,h3,b{font-size:14px;line-height:20px;font-weight:600}
button{position:relative;display:inline-flex;flex:none;align-items:center;justify-content:center;gap:8px;height:32px;padding:0 16px;border:0;border-radius:var(--round);background:var(--face);color:var(--text);font:inherit;white-space:nowrap;cursor:pointer}
button:hover{background:var(--rail)}button:disabled{background:var(--face);color:var(--sub);cursor:default}
button[aria-pressed=true],button.main{background:var(--text);color:var(--bg);font-weight:600}
button.main{height:40px}button.main:hover{opacity:.8}button.main:disabled{background:var(--face);color:var(--sub);opacity:1}
button,.icon{transition:transform .1s cubic-bezier(.2,0,0,1)}button:active:not(:disabled){transform:scale(.97)}button.icon:active,a.icon:active,button.go:active{transform:scale(.9)}
button.text,.icon{padding:0;background:none;color:var(--sub)}button.text:hover,button.text[aria-pressed=true],.icon:hover{background:none;color:var(--text)}
button.text[aria-pressed=true]::after{content:"";position:absolute;left:0;right:0;bottom:0;height:2px;background:var(--text)}
.icon{position:relative;display:grid;place-items:center;flex:none;width:32px;height:32px}
svg{display:block;width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.note{display:flex;align-items:center;gap:24px;height:48px;padding:0 16px;border-radius:var(--round);background:var(--text);color:var(--bg);animation:rise var(--move)}
.note p{flex:1}.note button.text,.note button.text:hover{color:inherit;font-weight:600}
@keyframes rise{from{opacity:0;transform:translateY(8px)}}
@media(prefers-reduced-motion:reduce){*,*::after{transition:none!important}button:active,.icon:active{transform:none!important}.note{animation:none}}
`;

const isDark = () => document.documentElement.hasAttribute('dark');

const makeHost = (id, style, margin, ...children) => {
  const host = el('div', { 'data-cover-unison': id });
  [['all', 'initial'], ['display', 'block'], ['margin', margin], ['padding', '0']].forEach(([key, value]) => host.style.setProperty(key, value, 'important'));
  host.attachShadow({ mode: 'open' }).append(el('style', {}, BASE_STYLE + style), el('div', { class: 'all' }, ...children));
  return host;
};

const makeUndo = (draw) => {
  const undo = { words: '', back: null };
  let timer = 0;
  const set = (words, back) => {
    clearTimeout(timer);
    Object.assign(undo, { words, back });
    draw();
    if (words) timer = setTimeout(() => set('', null), 6000);
  };
  undo.offer = async (words, change) => {
    const before = await change;
    if (before.gone.length) set(words, before);
  };
  undo.press = () => {
    const { back } = undo;
    set('', null);
    return putBack(back);
  };
  undo.drop = (id) => undo.offer('リストから外しました', dropFromList(id));
  undo.clear = () => undo.offer('リストを空にしました', clearList());
  return undo;
};

const makeNote = (undo) => {
  const words = el('p', { class: 'cut', role: 'status' });
  const box = el('div', { class: 'note' }, words, button('元に戻す', undo.press, 'text'));
  const drawNote = () => {
    if (undo.words) setText(words, undo.words);
    show(box, !!undo.words);
  };
  drawNote();
  return { box, drawNote };
};

const makeClear = (act) => {
  const word = el('span');
  const node = button('', act);
  node.append(icon(TRASH), word);
  return { node, word };
};
