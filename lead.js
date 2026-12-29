const LISTEN_UNTIL = [15, 25, 40, 80, 120];
const CHECK_LENGTH = 6;
const SPARE_FRAMES = 2;
const YOUTUBE = 'https://www.youtube.com';

const state = {
  session: {
    phase: 'empty', on: [null, null], maps: {}, lens: {}, want: null, guess: null, text: '', since: 0,
    playing: false, at: 0, stamp: 0, mode: 'split', bal: 0.5
  }
};
const lead = {
  channel: null, turn: 0, epoch: 0, watch: 0, trims: 0, clock: null, seen: { time: 0, at: 0 }, resume: null, kept: null, opened: 0, undone: 0, frames: new Map(), scout: null, videos: new Map(), heard: new Map(),
  answers: new Map(), over: new Set(), agains: [], points: [], misses: new Map(), steps: new Map(), pair: null, job: null, base: null, preparing: false, chain: Promise.resolve(), ahead: 1.2, later: 0,
  draw: () => {}, mount: () => {}, unmount: () => {}
};

const fitters = new Map();

const stopFit = (job) => {
  const now = fitters.get(job);
  if (!now) return;
  fitters.delete(job);
  now.worker.terminate();
  now.done(null);
};

const askFit = (job, ...args) => new Promise((done) => {
  stopFit(job);
  const worker = new Worker('fit.js');
  const finish = (found) => {
    if (fitters.get(job)?.worker === worker) fitters.delete(job);
    worker.terminate();
    done(found);
  };
  fitters.set(job, { worker, done });
  worker.onmessage = ({ data }) => finish(data);
  worker.onerror = () => finish(null);
  worker.postMessage({ job, args });
});

const mapOf = (id) => state.session.maps[id];
const offsetOf = (id) => mapOf(id).shift - mapOf(id).trim * mapOf(id).ratio;
const place = (id, s) => s * mapOf(id).ratio + offsetOf(id);
const startOf = (id) => -offsetOf(id) / mapOf(id).ratio;
const endOf = (id) => ((state.session.lens[id] || 0) - offsetOf(id)) / mapOf(id).ratio;
const lowest = () => Math.min(...state.session.on.map(startOf));
const highest = () => Math.max(...state.session.on.map(endOf));
const nowAt = () => {
  const { playing, at, stamp } = state.session;
  return clamp(playing ? at + Math.max(0, Date.now() - stamp) / 1000 : at, lowest(), highest());
};
const exactAt = () => lead.clock.s + (performance.now() - lead.clock.t) / 1000;
const sameGroup = (a, b) => !!mapOf(a) && !!mapOf(b) && mapOf(a).group === mapOf(b).group;
const onStage = (id) => state.session.on.includes(id);
const titleOf = (id) => lead.videos.get(id)?.title || '';
const labelOf = (id) => ['Lの動画', 'Rの動画'][state.session.on.indexOf(id)] || `「${titleOf(id)}」`;
const saveMaps = () => saveShelf({ maps: Object.fromEntries(Object.entries(state.session.maps).filter(([id]) => listed(id))) });

const share = (detail = {}) => {
  Object.assign(state.session, detail);
  lead.channel.postMessage({ to: 'all', session: state.session });
  lead.draw();
};

const order = (frame, type, detail = {}) => {
  const id = crypto.randomUUID();
  lead.channel.postMessage({ type, id, to: frame.key, ...detail });
  return id;
};

const orderAndWait = (frame, type, detail, seconds) => new Promise((done) => {
  const id = order(frame, type, detail);
  lead.answers.set(id, { done, key: frame.key });
  wait(seconds).then(() => {
    if (lead.answers.delete(id)) done({ error: `${labelOf(frame.id)}から返事がありません。画面を再読み込みしてください。` });
  });
});

const step = (id, kind, seconds = 0, round = 0) => {
  lead.steps.set(id, { kind, since: Date.now(), wait: seconds, round });
  lead.draw();
};

const stageFrames = () => state.session.on.map((id) => lead.frames.get(id));

const holdFrame = (frame) => {
  frame.turn = -1;
  order(frame, 'hold');
};

const dropWant = (next) => {
  const { want } = state.session;
  const frame = want && want.id !== next && want.id !== lead.job && lead.frames.get(want.id);
  if (!frame) return;
  lead.steps.delete(want.id);
  holdFrame(frame);
};

const makeFrame = (id, scout) => {
  const frame = { id, key: crypto.randomUUID(), scout, ready: false, ad: false, problem: '', quiet: false, tuning: false, turn: -1, sounding: 0, failed: 0, played: 0, used: Date.now(), since: Date.now() };
  lead.mount(frame);
  return frame;
};

const closeFrame = (frame) => {
  lead.unmount(frame);
  lead.answers.forEach(({ done, key }, id) => {
    if (key !== frame.key) return;
    lead.answers.delete(id);
    done({ error: '動画の読み込みが途中で終わりました。もう一度押してください。' });
  });
};

const dropFrame = (id) => {
  const frame = lead.frames.get(id);
  if (!frame) return;
  lead.frames.delete(id);
  closeFrame(frame);
};

const ensureFrame = (id) => {
  if (!lead.frames.has(id)) lead.frames.set(id, makeFrame(id, false));
  const frame = lead.frames.get(id);
  frame.used = Date.now();
  const spare = [...lead.frames.values()].filter((x) => x !== frame && !onStage(x.id) && x.id !== state.session.want?.id && x.id !== lead.job).sort((a, b) => b.used - a.used);
  spare.slice(onStage(id) ? SPARE_FRAMES : SPARE_FRAMES - 1).forEach((x) => dropFrame(x.id));
  return frame;
};

const dropScout = () => {
  if (lead.scout) closeFrame(lead.scout);
  lead.scout = null;
};

const clockGap = async (frame) => {
  let best = { trip: Infinity, gap: 0 };
  for (let i = 0; i < 8; i++) {
    const sent = performance.now();
    const { time, error } = await orderAndWait(frame, 'ping', {}, 2);
    if (error) return { error };
    const trip = performance.now() - sent;
    if (trip < best.trip) best = { trip, gap: time - sent - trip / 2 };
  }
  return best;
};

const restBoth = (s, text = '') => {
  lead.resume = null;
  lead.epoch += 1;
  lead.watch += 1;
  lead.clock = null;
  const turn = ++lead.turn;
  share({ playing: false, at: s, text });
  stageFrames().forEach((frame) => {
    frame.turn = turn;
    order(frame, 'rest', { turn, pos: place(frame.id, s) });
  });
};

const learnTempo = () => {
  const { id, list } = lead.points;
  const map = id && mapOf(id);
  if (!map || map.ratio === 1 || !list || list.length < 3) return;
  const spread = Math.max(...list.map((p) => p[0])) - Math.min(...list.map((p) => p[0]));
  if (spread < 25) return;
  const [mx, my] = [0, 1].map((k) => list.reduce((sum, p) => sum + p[k], 0) / list.length);
  const ratio = list.reduce((sum, [x, y]) => sum + (x - mx) * (y - my), 0) / list.reduce((sum, [x]) => sum + (x - mx) ** 2, 0);
  if (Math.abs(ratio / map.ratio - 1) < 0.003) Object.assign(map, { ratio, shift: my - ratio * mx });
};

const catchUp = () => {
  if (!state.session.playing) return;
  stageFrames().forEach((frame) => {
    const by = (frame.played - offsetOf(frame.id)) / mapOf(frame.id).ratio;
    if (Math.abs(by) < 0.0005) return;
    frame.played = offsetOf(frame.id);
    order(frame, 'nudge', { turn: frame.turn, by });
  });
};

const keepClose = async (fresh) => {
  const mark = ++lead.watch;
  const live = () => mark === lead.watch && state.session.playing;
  const { on } = state.session;
  const second = fresh || on[1];
  const first = on.find((id) => id !== second);
  const relative = mapOf(second).ratio / mapOf(first).ratio;
  if (lead.points.id !== second) lead.points = { id: second, list: [] };
  await wait(Math.max(nowAt(), startOf(first), startOf(second)) - nowAt() + 1.6);
  let calm = 0;
  let hunch = null;
  for (let pause = 0; live() && calm < 2; pause = Math.min(pause + 3, relative === 1 ? 12 : 4)) {
    const start = nowAt() + 0.6;
    if (start + CHECK_LENGTH > Math.min(endOf(first), endOf(second)) - 2 || on.some((id) => lead.over.has(id))) return;
    const { ratio, shift } = mapOf(second);
    const heard = await Promise.all([first, second].map((id) => {
      const frame = lead.frames.get(id);
      const map = mapOf(id);
      return orderAndWait(frame, 'sample', { turn: frame.turn, start: start * map.ratio + map.shift, length: CHECK_LENGTH * map.ratio }, CHECK_LENGTH + 12);
    }));
    if (!live()) return;
    if (heard.every((x) => x.heard)) {
      const found = await askFit('slip', heard[0].heard, heard[1].heard, relative, relative === 1 ? 60 : 150);
      if (!live()) return;
      if (found?.clear) {
        const slip = found.slip / mapOf(first).ratio;
        const middle = start + CHECK_LENGTH / 2;
        const close = Math.abs(slip) <= (relative === 1 ? 0.006 : 0.012);
        const again = hunch != null && Math.abs(hunch - slip) < 0.01;
        if (close || again || (relative !== 1 && Math.abs(slip) < 0.06)) {
          lead.points.list.push([middle, (middle + slip) * ratio + shift]);
          hunch = null;
          if (close) calm += relative === 1 ? 1 : 0;
          else {
            mapOf(second).shift += slip * ratio;
            share();
            saveMaps();
            catchUp();
          }
        } else hunch = slip;
        if (!close) pause = 0;
      }
    }
    await wait(pause);
  }
};

const waitForAd = (s) => {
  restBoth(s, '広告が流れています。終わったら、続きから流します。');
  lead.resume = s;
  lead.draw();
  wait(0.5).then(goOn);
};

const goOn = () => {
  if (lead.resume == null || state.session.phase !== 'ready' || stageFrames().some((frame) => frame.ad)) return;
  playBoth(lead.resume);
};

const playBoth = async (from) => {
  lead.resume = null;
  learnTempo();
  const s = clamp(from, lowest(), highest() - 1);
  const epoch = ++lead.epoch;
  const turn = ++lead.turn;
  const frames = stageFrames();
  lead.watch += 1;
  lead.clock = null;
  frames.forEach((frame) => Object.assign(frame, { turn, played: offsetOf(frame.id) }));
  share({ playing: true, at: s, stamp: Date.now() + 600000, text: '' });
  const cued = await Promise.all(frames.map((frame) => orderAndWait(frame, 'cue', { turn, pos: place(frame.id, s), rate: mapOf(frame.id).ratio }, 25)));
  if (epoch !== lead.epoch) return;
  const clocks = cued.some((x) => x.error) ? [] : await Promise.all(frames.map(clockGap));
  if (epoch !== lead.epoch) return;
  const error = [...cued, ...clocks].find((x) => x.error)?.error;
  if (cued.some((x) => x.ad)) {
    waitForAd(s);
    return;
  }
  if (error) {
    restBoth(s, error);
    return;
  }
  lead.over = new Set(frames.filter((frame, k) => cued[k].over).map((frame) => frame.id));
  if (lead.over.size === 2) {
    restBoth(lowest());
    return;
  }
  const start = performance.now() + 60 + 1000 * Math.max(...cued.map((x) => x.early || 0));
  frames.forEach((frame, k) => {
    if (!cued[k].over) order(frame, 'join', { turn, pos: place(frame.id, s), early: cued[k].early, at: start + clocks[k].gap });
  });
  lead.clock = { s, t: start + LEAD * 1000 };
  share({ stamp: Date.now() + (start - performance.now()) + LEAD * 1000 });
  keepClose();
};

const joinSounds = (parts, seconds) => {
  const all = new Float32Array(parts.reduce((sum, x) => sum + x.length, 0));
  let at = 0;
  parts.forEach((x) => {
    all.set(x, at);
    at += x.length;
  });
  return all.subarray(0, Math.round(seconds * FIT_RATE));
};

const waitReady = (frame, live) => until(() => !live() || frame.ready || frame.problem || (!frame.ad && Date.now() - frame.since > 40000), 600)
  .then(() => (frame.ready ? '' : `${labelOf(frame.id)}を読み込めませんでした。${PROBLEMS[frame.problem] ? `${PROBLEMS[frame.problem]}。` : ''}`));

const listenerFor = async (id, live) => {
  let frame = null;
  if (state.session.phase === 'ready' && onStage(id)) {
    if (lead.scout?.id !== id) {
      dropScout();
      lead.scout = makeFrame(id, true);
    }
    frame = lead.scout;
  } else frame = ensureFrame(id);
  return { frame, error: await waitReady(frame, live) };
};

const hearUpTo = async (id, last, live, job) => {
  if (!lead.heard.has(id)) lead.heard.set(id, { parts: [], until: 0 });
  const store = lead.heard.get(id);
  if (store.until >= last) return '';
  const { frame, error } = await listenerFor(id, live);
  if (error || !live()) return error;
  const ask = () => {
    const turn = ++lead.turn;
    frame.turn = turn;
    return orderAndWait(frame, 'hear', { turn, first: store.until, last }, 70);
  };
  let got = await ask();
  for (let i = 0; i < 4 && got.ad && live(); i++) {
    step(job, 'ad');
    await wait(0.5);
    await until(() => !live() || !frame.ad, 300);
    if (!live()) return '';
    step(job, 'hear', (last - store.until) / LISTEN_RATE + 1.2, 0);
    got = await ask();
  }
  if (got.error || !got.heard) return got.error || '聴き取りが途中で止まりました。';
  store.parts.push(got.heard);
  store.until = last;
  return '';
};

const matchTo = async (id, base, least, live) => {
  const from = { ...mapOf(base) };
  const heardOf = (x) => lead.heard.get(x)?.until || 0;
  let found = null;
  let before = Math.min(heardOf(id), heardOf(base));
  for (let round = 0; round < LISTEN_UNTIL.length && !found?.sure; round++) {
    if (LISTEN_UNTIL[round] < least) continue;
    step(id, 'load', 0, found ? 1 : 0);
    const ears = await Promise.all([base, id].filter((x) => heardOf(x) < LISTEN_UNTIL[round]).map((x) => listenerFor(x, live)));
    if (!live()) return null;
    const trouble = ears.find((x) => x.error)?.error;
    if (trouble) return { error: trouble };
    const most = Math.min(...[id, base].map((x) => state.session.lens[x] || Infinity)) - 5;
    const last = Math.min(most, LISTEN_UNTIL[round]);
    if (found && last <= before) break;
    step(id, 'hear', Math.max(0, last - Math.min(heardOf(id), heardOf(base))) / LISTEN_RATE + 1.2, found ? 1 : 0);
    const errors = await Promise.all([base, id].map((x) => hearUpTo(x, last, live, id)));
    if (!live()) return null;
    const error = errors.find(Boolean);
    if (error) return { error };
    const enough = Math.min(last, ...[id, base].map((x) => state.session.lens[x] - 5));
    step(id, 'fit');
    found = await askFit('shift', joinSounds(lead.heard.get(base).parts, enough), joinSounds(lead.heard.get(id).parts, enough));
    if (!live()) return null;
    if (!found) return { error: '合う位置を計算できませんでした。画面を再読み込みしてください。' };
    before = last;
  }
  return { sure: found.sure, map: { group: from.group, ratio: from.ratio * found.ratio, shift: found.ratio * from.shift + found.shift, trim: 0 } };
};

const dropUnlisted = () => {
  const { maps } = state.session;
  const gone = (id) => !listed(id) && lead.base !== id;
  [...lead.heard.keys()].filter(gone).forEach((id) => lead.heard.delete(id));
  [...lead.frames.keys()].filter(gone).forEach(dropFrame);
  Object.keys(maps).filter(gone).forEach((id) => { delete maps[id]; });
};

const stopBackground = () => {
  if (!lead.job) return;
  stopFit('shift');
  [...lead.frames.values(), lead.scout].forEach((frame) => { if (frame && (frame.scout || !onStage(frame.id))) holdFrame(frame); });
};

const wakeAll = () => {
  const frames = [...lead.frames.values(), lead.scout].filter((frame) => frame?.quiet || frame?.problem === 'press');
  frames.forEach((frame) => order(frame, 'wake'));
};

const preload = (video) => {
  const s = state.session;
  if (s.phase !== 'ready' || s.want || onStage(video.id) || !sameGroup(video.id, s.on[0])) return;
  ensureFrame(video.id);
};

const queue = (task) => {
  lead.chain = lead.chain.then(task, task);
  return lead.chain;
};

const missKey = (id) => `${id} ${mapOf(state.session.on[0])?.group}`;

const matchNew = (id, live) => queue(async () => {
  if (!live() || sameGroup(id, state.session.on[0])) return;
  const { group } = mapOf(state.session.on[0]);
  const score = (x) => (lead.heard.get(x)?.until || 0) * 2 + (onStage(x) ? 0 : 1);
  const base = Object.keys(state.session.maps).filter((x) => mapOf(x).group === group && x !== id).sort((a, b) => score(b) - score(a))[0];
  Object.assign(lead, { job: id, base });
  lead.draw();
  const result = await matchTo(id, base, 0, live).finally(() => Object.assign(lead, { job: null, base: null }));
  lead.steps.delete(id);
  dropUnlisted();
  if (result && listed(id) && mapOf(state.session.on[0])?.group === group) {
    if (result.sure) {
      state.session.maps[id] = result.map;
      saveMaps();
    } else lead.misses.set(missKey(id), result);
  }
  lead.draw();
});

const prepare = async () => {
  if (lead.preparing) return;
  lead.preparing = true;
  const s = state.session;
  const next = () => shelf.list.find((x) => !onStage(x.id) && !sameGroup(x.id, s.on[0]) && !lead.misses.has(missKey(x.id)));
  while (s.phase === 'ready' && !s.want && next()) {
    const { id } = next();
    await matchNew(id, () => s.phase === 'ready' && listed(id) && (!s.want || s.want.id === id));
    if (!s.want) await wait(0.5);
  }
  if (!s.want) dropScout();
  lead.preparing = false;
  if (s.phase !== 'ready' || s.want) return;
  shelf.list.filter((x) => !onStage(x.id) && sameGroup(x.id, s.on[0])).slice(0, SPARE_FRAMES).forEach((x) => ensureFrame(x.id));
};

const prepareLater = () => {
  const mark = ++lead.later;
  wait(4).then(() => { if (mark === lead.later && state.session.phase === 'ready') prepare(); });
};

const commit = (want) => {
  const s = state.session;
  const old = lead.frames.get(s.on[want.side]);
  const on = s.on.map((id, k) => (k === want.side ? want.id : id));
  lead.over.delete(old?.id);
  lead.steps.delete(want.id);
  share({ on, want: null, text: '' });
  saveShelf({ on, seen: Date.now() });
  saveMaps();
  const turn = old?.turn;
  wait(0.4).then(() => { if (old && !onStage(old.id) && old.turn === turn) holdFrame(old); });
  prepareLater();
};

const enter = async (want) => {
  const s = state.session;
  const frame = ensureFrame(want.id);
  const live = () => s.want === want && s.phase === 'ready';
  for (let tries = 0; live() && tries < 8; tries++) {
    if (!s.playing) {
      const at = nowAt();
      const { resume } = lead;
      commit(want);
      restBoth(clamp(at, lowest(), highest() - 1));
      lead.resume = resume;
      goOn();
      return '';
    }
    if (!(await until(() => !live() || !s.playing || lead.clock, 30))) break;
    if (!live()) return '';
    if (!s.playing) continue;
    const { epoch } = lead;
    const began = performance.now();
    const at = exactAt() + lead.ahead;
    const turn = ++lead.turn;
    Object.assign(frame, { turn, played: offsetOf(want.id) });
    const cued = await orderAndWait(frame, 'cue', { turn, pos: place(want.id, at), rate: mapOf(want.id).ratio }, 25);
    if (!live()) return '';
    if (epoch !== lead.epoch) continue;
    if (cued.error) {
      if (!frame.ad && !cued.ad) return cued.error;
      step(want.id, 'ad');
      await wait(0.5);
      await until(() => !live() || !frame.ad, 200);
      continue;
    }
    if (cued.over) {
      lead.over.add(want.id);
      commit(want);
      if (s.on.every((id) => lead.over.has(id))) restBoth(lowest());
      return '';
    }
    const { gap, error } = await clockGap(frame);
    if (error) return error;
    if (!live()) return '';
    if (epoch !== lead.epoch) continue;
    const start = lead.clock.t + (at - lead.clock.s - LEAD) * 1000;
    if (performance.now() > start - cued.early * 1000 - 40) {
      lead.ahead = Math.min(8, ((performance.now() - began) / 1000) * 1.3 + LEAD + cued.early + 0.2);
      continue;
    }
    order(frame, 'join', { turn, pos: place(want.id, at), early: cued.early, at: start + gap });
    if (place(want.id, at) >= 0) {
      await until(() => !live() || epoch !== lead.epoch || frame.sounding === turn || frame.failed === turn, 15);
      if (!live()) return '';
      if (epoch !== lead.epoch || frame.sounding !== turn) continue;
    }
    commit(want);
    keepClose(want.id);
    return '';
  }
  return live() ? `${labelOf(want.id)}に切り替えられませんでした。もう一度押してください。` : '';
};

const pursue = async (want) => {
  const s = state.session;
  const live = () => s.want === want && s.phase === 'ready';
  const giveUp = (text) => {
    if (s.want !== want) return;
    holdFrame(ensureFrame(want.id));
    lead.steps.delete(want.id);
    share({ want: null, text });
    prepareLater();
  };
  if (lead.job !== want.id) step(want.id, 'load');
  const error = await waitReady(ensureFrame(want.id), live);
  if (!live()) return;
  if (error) {
    giveUp(error);
    return;
  }
  if (!sameGroup(want.id, s.on[1 - want.side])) {
    lead.misses.delete(missKey(want.id));
    if (lead.job !== want.id) step(want.id, 'queue');
    await matchNew(want.id, () => s.phase === 'ready' && (s.want ? s.want.id === want.id : listed(want.id)));
    if (!live()) return;
    const miss = lead.misses.get(missKey(want.id));
    if (miss) {
      giveUp(miss.error || `「${titleOf(want.id)}」は、いま流している動画と合うところを見つけられませんでした。`);
      return;
    }
  }
  step(want.id, 'join');
  const trouble = await enter(want);
  if (trouble) giveUp(trouble);
};

const startBoth = () => {
  share({ phase: 'ready', text: '', guess: null, want: null });
  saveMaps();
  const { kept } = lead;
  lead.kept = null;
  const same = kept?.group === mapOf(state.session.on[0]).group;
  if (same && kept.rest) restBoth(clamp(kept.at, lowest(), highest() - 1));
  else playBoth(same ? kept.at : Math.max(...state.session.on.map(startOf)));
  prepareLater();
};

const backToPick = (text, guess = null) => {
  share({ phase: 'pick', playing: false, text, guess });
  stageFrames().forEach((frame) => frame && holdFrame(frame));
};

const fitBoth = (least = 0) => {
  const s = state.session;
  const epoch = ++lead.epoch;
  const on = s.on;
  const live = () => epoch === lead.epoch;
  lead.watch += 1;
  lead.clock = null;
  lead.resume = null;
  stopBackground();
  dropWant();
  share({ phase: 'busy', playing: false, text: '', guess: null, want: null });
  queue(async () => {
    if (!live()) return;
    const base = mapOf(on[0]) || least || !mapOf(on[1]) ? on[0] : on[1];
    const other = on.find((id) => id !== base);
    if (mapOf(base) && least) mapOf(base).trim = 0;
    if (!mapOf(base)) s.maps[base] = { group: crypto.randomUUID(), ratio: 1, shift: 0, trim: 0 };
    lead.pair = other;
    const result = await matchTo(other, base, least, live);
    lead.steps.delete(other);
    if (!result) return;
    if (result.error) {
      backToPick(result.error);
      return;
    }
    if (!result.sure) {
      backToPick('合うところを見つけられませんでした。途中で速さが変わるカバーや、曲の作りが大きく違うカバーでは合わないことがあります。', { id: other, map: result.map });
      return;
    }
    s.maps[other] = result.map;
    startBoth();
  });
};

const fitDeeper = () => {
  const heard = Math.min(...state.session.on.map((id) => lead.heard.get(id)?.until || 0));
  fitBoth(LISTEN_UNTIL.find((x) => x > Math.max(heard, 25)) || LISTEN_UNTIL.at(-1));
};

const begin = () => {
  const { phase, on } = state.session;
  if (phase !== 'load' || !on.every((id) => id && lead.frames.get(id)?.ready)) return;
  if (sameGroup(...on)) startBoth();
  else fitBoth();
};

const chooseSide = (side, video) => {
  const s = state.session;
  if (s.phase === 'busy') return;
  dropWant(video.id);
  if (s.on[side] === video.id) {
    if (s.want) share({ want: null });
    prepareLater();
    return;
  }
  if (s.on[1 - side] === video.id) {
    const on = [s.on[1], s.on[0]];
    share({ on, want: null });
    if (on.every(Boolean)) saveShelf({ on, seen: Date.now() });
    prepareLater();
    return;
  }
  if (s.phase === 'ready') {
    const want = { side, id: video.id };
    if (lead.job !== video.id) stopBackground();
    share({ want, text: '' });
    pursue(want);
    return;
  }
  const on = s.on.map((id, k) => (k === side ? video.id : id));
  lead.epoch += 1;
  share({ on, phase: 'load', playing: false, text: '', guess: null, since: Date.now() });
  if (on.every(Boolean)) saveShelf({ on, seen: Date.now() });
  ensureFrame(video.id);
  begin();
};

const leaveGone = () => {
  const s = state.session;
  if (s.want && !listed(s.want.id)) {
    lead.steps.delete(s.want.id);
    share({ want: null });
  }
  if (s.on.every((id) => !id || listed(id))) return;
  if (s.phase === 'ready') lead.kept = { group: mapOf(s.on[0]).group, at: nowAt(), still: !s.playing && lead.resume == null, rest: false };
  lead.epoch += 1;
  lead.watch += 1;
  lead.clock = null;
  lead.resume = null;
  stopBackground();
  dropWant();
  stageFrames().forEach((frame) => frame && holdFrame(frame));
  const on = s.on.map((id) => (listed(id) ? id : null));
  share({ on, phase: on.some(Boolean) ? 'load' : 'empty', playing: false, want: null, guess: null, text: '', since: Date.now() });
  saveShelf({ on });
};

const takeMaps = () => Object.entries(shelf.maps).forEach(([id, map]) => { if (listed(id)) state.session.maps[id] ||= { ...map }; });

const bringBack = ({ at, on }) => {
  lead.undone = at;
  const s = state.session;
  if (lead.kept) lead.kept.rest = lead.kept.still;
  on.forEach((id, side) => { if (!s.on[side] && listed(id) && !onStage(id)) chooseSide(side, { id }); });
};

const doAsk = (action, value) => {
  const s = state.session;
  if (action === 'mode' && ['split', 'mix'].includes(value)) share({ mode: value });
  if (action === 'bal' && Number.isFinite(value)) share({ bal: clamp(value, 0, 1) });
  if (s.phase === 'busy' || !s.on.every((id) => id && lead.frames.get(id)?.ready)) return;
  if (action === 'fit') fitDeeper();
  if (action === 'accept' && s.guess) {
    s.maps[s.guess.id] = s.guess.map;
    startBoth();
    return;
  }
  if (s.phase !== 'ready') return;
  if (action === 'play') playBoth(Number.isFinite(value) ? value : nowAt());
  if (action === 'stop') restBoth(nowAt(), typeof value === 'string' ? value : '');
  if (action === 'seek' && Number.isFinite(value)) {
    const to = clamp(value, lowest(), highest() - 1);
    if (s.playing) playBoth(to);
    else restBoth(to);
  }
  if (action === 'reset' || (action === 'late' && [0, 1].includes(value))) {
    const [one, two] = [value || 0, 1 - (value || 0)].map((k) => mapOf(s.on[k]));
    const tidy = (x) => Math.round(x * 100) / 100;
    if (action === 'reset') [one, two].forEach((map) => { map.trim = 0; });
    else if (two.trim >= 0.01) two.trim = tidy(two.trim - 0.01);
    else one.trim = tidy(Math.min(1.5, one.trim + 0.01));
    share();
    const mark = ++lead.trims;
    wait(0.25).then(() => {
      if (mark !== lead.trims) return;
      saveMaps();
      catchUp();
    });
  }
};

const fromPane = (message) => {
  wakeUp();
  const { type, key } = message;
  const s = state.session;
  const frame = [...lead.frames.values(), lead.scout].find((x) => x?.key === key);
  if (!frame) return;
  const current = message.turn === frame.turn;
  if (type === 'hello') share();
  if (type === 'ad') {
    Object.assign(frame, { ad: message.on, since: Date.now() });
    if (onStage(frame.id) && !frame.scout) {
      if (message.on && s.playing) waitForAd(nowAt());
      if (!message.on) goOn();
    }
    lead.draw();
  }
  if (type === 'blocked') {
    frame.problem = message.problem;
    lead.draw();
  }
  if (type === 'ready' && !frame.ready) {
    if (message.live) frame.problem = 'live';
    else {
      Object.assign(frame, { ready: true, problem: '' });
      s.lens[frame.id] = message.length;
    }
    share();
    begin();
  }
  if (type === 'answer') {
    const asked = lead.answers.get(message.id);
    lead.answers.delete(message.id);
    asked?.done(message.detail);
  }
  if (type === 'sound' && current) Object.assign(frame, { sounding: message.turn, tuning: false });
  if (type === 'tune' && current) frame.tuning = message.on;
  if (type === 'quiet') {
    frame.quiet = message.on;
    lead.draw();
    if (!message.on && s.playing && onStage(frame.id) && !frame.scout) playBoth(nowAt());
  }
  if (type === 'trouble' && !onStage(frame.id)) frame.failed = message.turn;
  if (type === 'again' && current && !onStage(frame.id)) frame.failed = message.turn;
  if (frame.scout || !onStage(frame.id)) return;
  if (type === 'ask') doAsk(message.action, message.value);
  if (!s.playing) return;
  if (type === 'trouble') restBoth(nowAt(), message.text);
  if (type === 'replay' && current) playBoth(nowAt());
  if (type === 'again' && current) {
    lead.agains = [...lead.agains.filter((at) => Date.now() - at < 40000), Date.now()];
    if (lead.agains.length < 5) playBoth(nowAt());
    else {
      lead.agains = [];
      restBoth(nowAt(), '動画の読み込みが何度も止まるので、止めました。少し待ってから、もう一度再生してください。');
    }
  }
  if (type === 'over' && current) {
    lead.over.add(frame.id);
    if (s.on.every((id) => lead.over.has(id))) restBoth(lowest());
  }
};

const wakeUp = () => {
  const { seen } = lead;
  const time = Date.now();
  const slept = seen.time && time - seen.time > 70000;
  if (slept && state.session.playing) restBoth(seen.at, 'パソコンが休止していたので、止めました。');
  Object.assign(seen, { time, at: state.session.phase === 'ready' ? nowAt() : 0 });
};

const startLead = ({ draw, mount, unmount }) => {
  Object.assign(lead, { draw, mount, unmount });
  lead.channel = { postMessage: (message) => window.parent.postMessage(message, YOUTUBE) };
  window.addEventListener('message', ({ source, origin, data }) => { if (source === window.parent && origin === YOUTUBE && data?.to === 'lead') fromPane(data); });
  setInterval(wakeUp, 1000);
};
