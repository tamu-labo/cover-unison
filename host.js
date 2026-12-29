const HOST_STYLE = `
:host{position:fixed!important;inset:0!important;background:#000!important}
.all{display:flex;flex-direction:column;height:100%}
.panes{position:relative;flex:none;width:100%;aspect-ratio:32/9;max-height:max(50vh,calc(100vh - 360px));overflow:hidden}
.panes iframe{position:absolute;top:0;left:0;width:50%;height:100%;border:0;opacity:0;z-index:0;pointer-events:none;transition:opacity var(--move)}
.panes iframe.seen{opacity:1;z-index:1}.panes iframe.ad{pointer-events:auto}.panes iframe.over{z-index:2}.panes iframe.right{left:50%}
.panes p{position:absolute;top:0;left:0;width:50%;height:100%;display:grid;place-items:center;padding:16px;color:#ddd;text-align:center;text-wrap:balance}.panes p.right{left:50%}
.desk{display:block;flex:1;width:100%;min-height:0;border:0}
`;

const startHost = async () => {
  if (!document.body) await new Promise((done) => document.addEventListener('DOMContentLoaded', done, { once: true }));
  document.title = 'Cover Unison';
  document.documentElement.style.cssText = 'height:100%;background:#0f0f0f';
  document.body.style.margin = '0';
  const stage = crypto.randomUUID();
  const channel = new BroadcastChannel(`cover-unison-${stage}`);
  const home = new URL(chrome.runtime.getURL('')).origin;
  const nodes = new Map();
  const covers = ['L', 'R'].map((side) => el('p', { class: side === 'R' ? 'right' : '' }, `${side}で聴く動画を、下のリストから選んでください`));
  const row = el('div', { class: 'panes', onpointerdown: () => setTimeout(() => desk.focus()) }, ...covers);
  const desk = el('iframe', { class: 'desk', title: '操作とリスト', src: chrome.runtime.getURL('stage.html'), onload: () => desk.focus() });

  const drawPanes = ({ panes, empty }) => {
    const keys = new Set(panes.map((x) => x.key));
    nodes.forEach((node, key) => {
      if (keys.has(key)) return;
      node.remove();
      nodes.delete(key);
    });
    panes.forEach(({ key, id, scout, title, look, dim }) => {
      if (!nodes.has(key)) {
        nodes.set(key, el('iframe', { allow: "autoplay; fullscreen 'none'", title, 'data-scout': String(scout), 'data-video': id, 'data-key': key, 'data-stage': stage, src: `/watch?v=${id}` }));
        row.append(nodes.get(key));
      }
      nodes.get(key).className = look;
      nodes.get(key).style.opacity = look ? dim : '';
    });
    covers.forEach((cover, k) => show(cover, empty[k]));
  };

  window.addEventListener('message', ({ source, origin, data }) => {
    if (source !== desk.contentWindow || origin !== home) return;
    if (data.to === 'host') drawPanes(data);
    else channel.postMessage(data);
  });
  channel.onmessage = ({ data }) => { if (data?.to === 'lead') desk.contentWindow.postMessage(data, home); };
  document.body.replaceChildren(makeHost('stage', HOST_STYLE, '0', row, desk));
};

if (PLACE.kind === 'stage') {
  chrome.runtime.onMessage.addListener((message, from, reply) => { if (message.ask === 'stage') reply(true); });
  chrome.runtime.sendMessage({ ask: 'came' });
  window.addEventListener('pagehide', () => { if (chrome.runtime?.id) chrome.runtime.sendMessage({ ask: 'left' }); });
  holdOpen();
  startHost();
}
