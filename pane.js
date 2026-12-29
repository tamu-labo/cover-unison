const PANE_STYLE = `
html, body { overflow: hidden !important; background: #000 !important; }
body *:not(#movie_player, #movie_player *) { visibility: hidden !important; }
#masthead-container, #guide, #secondary, #below, #comments, ytd-mini-guide-renderer, tp-yt-app-drawer { display: none !important; }
.ytp-ce-element, .ytp-endscreen-content, .ytp-fullscreen-button, .ytp-size-button, .ytp-miniplayer-button { display: none !important; }
#movie_player:not(.ad-showing) :is(.ytp-chrome-bottom, .ytp-chrome-top, .ytp-gradient-bottom, .ytp-gradient-top, .ytp-large-play-button, .ytp-bezel, .ytp-bezel-text-wrapper, .ytp-pause-overlay, .ytp-cards-teaser, .ytp-cards-button, .iv-branding, .ytp-tooltip) { display: none !important; }
#movie_player { visibility: visible !important; position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100vh !important; z-index: 2020 !important; border-radius: 0 !important; background: #000 !important; }
#movie_player .html5-video-container { width: 100% !important; height: 100% !important; }
#movie_player video { left: 0 !important; top: 0 !important; width: 100vw !important; height: 100vh !important; object-fit: contain !important; }`;

const pane = { quiet: false, tried: 0, session: null, channel: null, style: null, ready: false, near: 0, ad: false, adLeft: 0, length: 0, blocked: '', busy: false };

const sideOf = () => (PLACE.scout || !pane.session ? -1 : pane.session.on.indexOf(PLACE.video));
const sideName = () => ['Lの', 'Rの'][sideOf()] || '';
const tell = (type, detail = {}) => pane.channel.postMessage({ to: 'lead', type, key: PLACE.key, ...detail });
const paneAsk = (action, value) => tell('ask', { action, value });
const answer = (id, detail) => tell('answer', { id, detail });

const applyLevels = () => {
  const s = pane.session;
  if (!s) return;
  const side = sideOf();
  const level = Math.min(1, 2 * (side ? s.bal : 1 - s.bal)) ** 2;
  if (side < 0) setLevels([0, 0, 0, 0]);
  else if (pane.ad) setLevels(PLAIN);
  else if (s.mode === 'mix') setLevels([level * 0.7, 0, 0, level * 0.7]);
  else setLevels(side === 0 ? [level / 2, 0, level / 2, 0] : [0, level / 2, 0, level / 2]);
};

const holdVideo = () => {
  own.turn = -1;
  own.expect = 'hold';
  own.rate = 1;
  setDelay(0);
  fade(0, 0.03);
  const v = media();
  if (!v || isAd()) return;
  v.pause();
  v.playbackRate = 1;
};

const connectPane = async (v) => {
  if (pane.busy || sound.el === v) return;
  pane.busy = true;
  const before = sound.el;
  const problem = await connectSound(v);
  pane.busy = false;
  if (before && sound.el !== before) {
    applyLevels();
    if (pane.ad) fade(1, 0.03);
    if (own.expect === 'play') tell('replay', { turn: own.turn });
  }
  if (problem !== pane.blocked) {
    pane.blocked = problem;
    if (problem) tell('blocked', { problem });
  }
};

const obey = async (message) => {
  const { type, id } = message;
  if (type === 'ping') answer(id, { time: performance.now() });
  if (type === 'hold') holdVideo();
  if (type === 'rest') restVideo(message);
  if (type === 'cue') answer(id, await cueVideo(message));
  if (type === 'join') joinVideo(message, tell);
  if (type === 'nudge') nudgeVideo(message, tell);
  if (type === 'sample') answer(id, await sampleVideo(message));
  if (type === 'hear') answer(id, await hearVideo(message));
  if (type === 'wake') {
    sound.context?.resume();
    pane.blocked = '';
    const v = media();
    if (v) connectPane(v);
  }
};

const songTime = (v) => {
  const { shift, trim, ratio } = pane.session.maps[PLACE.video];
  return (v.currentTime - shift) / ratio + trim;
};

const onPlayer = (e) => {
  const v = media();
  if (!v || e.target !== v || isAd() || pane.ad) return;
  if (e.type === 'seeking' && own.seeks > 0) {
    own.seeks -= 1;
    return;
  }
  const fromAd = performance.now() - pane.adLeft < 5000;
  if (e.type === 'play' && (own.expect === 'hold' || (own.expect === 'work' && own.idle) || (own.expect === 'stop' && fromAd))) {
    v.pause();
    return;
  }
  if (e.type === 'waiting' && own.expect === 'play' && !v.seeking) {
    const { turn } = own;
    wait(0.3).then(() => { if (own.turn === turn && own.expect === 'play' && v.readyState < 3) tell('again', { turn }); });
  }
  if (sideOf() < 0 || pane.session?.phase !== 'ready' || own.expect === 'hold') return;
  if (e.type === 'ratechange' && v.playbackRate !== own.rate) v.playbackRate = own.rate;
  if (e.type === 'play' && own.expect === 'stop') paneAsk('play', songTime(v));
  if (e.type === 'pause' && own.expect === 'play' && !v.seeking && !v.ended) {
    const { turn } = own;
    wait(0.3).then(() => { if (own.turn === turn && own.expect === 'play' && media()?.paused && !isAd() && !pane.ad) paneAsk('stop'); });
  }
  if (e.type === 'seeking' && !(own.expect === 'stop' && fromAd)) {
    if (own.expect === 'play') fade(0, 0.02);
    clearTimeout(own.moved);
    own.moved = setTimeout(() => { if (pane.session?.phase === 'ready' && !isAd() && !pane.ad) paneAsk('seek', songTime(v)); }, 250);
  }
};

const watchSound = () => {
  if (!sound.el) return;
  const quiet = sound.context.state !== 'running';
  if (quiet && performance.now() - pane.tried > 1000) {
    pane.tried = performance.now();
    sound.context.resume();
  }
  if (quiet === pane.quiet) return;
  pane.quiet = quiet;
  tell('quiet', { on: quiet });
};

const watchAd = (v) => {
  if (isAd()) {
    pane.adLeft = 0;
    if (pane.ad) return;
    pane.ad = true;
    applyLevels();
    fade(1, 0.03);
    tell('ad', { on: true });
    return;
  }
  if (!pane.ad) return;
  if (!pane.adLeft) {
    pane.adLeft = performance.now();
    fade(0, 0.03);
  }
  const back = v.readyState >= 1 && (!pane.length || Math.abs(v.duration - pane.length) < 2);
  if (!back && performance.now() - pane.adLeft < 8000) return;
  pane.ad = false;
  pane.adLeft = performance.now();
  applyLevels();
  own.seeks = 0;
  v.pause();
  tell('ad', { on: false });
};

const paneTick = () => {
  if (!pane.style.isConnected && document.documentElement) {
    document.documentElement.append(pane.style);
    window.dispatchEvent(new Event('resize'));
  }
  const v = media();
  if (!v) return;
  if (!pane.blocked || pane.blocked === 'press') connectPane(v);
  watchSound();
  keepLoud();
  watchAd(v);
  if (pane.ready || pane.ad || sound.el !== v || v.readyState < 1 || !(v.duration > 0)) {
    pane.near = 0;
    return;
  }
  pane.near += 1;
  if (pane.near < 2) return;
  pane.ready = true;
  pane.length = v.duration;
  tell('ready', { length: v.duration, live: !Number.isFinite(v.duration) });
};

const startPane = () => {
  pane.style = el('style', {}, PANE_STYLE);
  pane.channel = new BroadcastChannel(`cover-unison-${PLACE.stage}`);
  pane.channel.onmessage = ({ data }) => {
    if (data?.to === PLACE.key) obey(data);
    if (data?.to === 'all') {
      pane.session = data.session;
      applyLevels();
    }
  };
  document.addEventListener('volumechange', () => { if (media()) keepLoud(); }, true);
  ['play', 'pause', 'seeking', 'ratechange', 'waiting'].forEach((type) => document.addEventListener(type, onPlayer, true));
  ['loadstart', 'loadedmetadata'].forEach((type) => document.addEventListener(type, () => { if (media() && !pane.blocked) connectPane(media()); }, true));
  setInterval(paneTick, 200);
  paneTick();
  tell('hello');
};

if (PLACE.kind === 'pane') startPane();
