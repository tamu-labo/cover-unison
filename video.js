const own = { expect: 'hold', turn: 0, seeks: 0, lag: 0.1, idle: true, moved: 0, rate: 1, nudge: 0 };

const media = () => document.querySelector('#movie_player video');
const isAd = () => !!document.querySelector('#movie_player.ad-showing');
const inAd = () => isAd() || pane.ad;
const mean = (list) => list.reduce((sum, x) => sum + x, 0) / list.length;
const stretchLag = (rate) => (rate < 1 ? 0.018 : rate > 1 ? 0.006 : 0);
const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];

const jump = (v, to) => {
  own.seeks += 1;
  v.currentTime = to;
};

const seekAndLoad = async (v, to, turn) => {
  if (Math.abs(v.currentTime - to) > 0.001) jump(v, to);
  return until(() => own.turn !== turn || (!v.seeking && v.readyState >= 3), 20);
};

const hush = async () => {
  fade(0, 0.03);
  await wait(0.045);
};

const restVideo = async ({ turn, pos }) => {
  own.turn = turn;
  own.expect = 'stop';
  own.idle = false;
  const v = media();
  if (inAd()) return;
  await hush();
  if (own.turn !== turn || inAd()) return;
  v.pause();
  setDelay(0);
  const to = clamp(pos, 0, v.duration - 0.5);
  if (Math.abs(v.currentTime - to) > 0.001) jump(v, to);
};

const cueVideo = async ({ turn, pos, rate }) => {
  own.turn = turn;
  own.rate = rate;
  own.expect = 'work';
  own.idle = false;
  const v = media();
  if (inAd()) return { ad: true, error: '広告が流れています。終わってから、もう一度押してください。' };
  await hush();
  if (own.turn !== turn) return {};
  v.pause();
  v.preservesPitch = true;
  v.playbackRate = rate;
  v.muted = false;
  if (pos > v.duration - 0.6) {
    own.idle = true;
    return { over: true };
  }
  const loaded = await seekAndLoad(v, Math.max(0, pos - LEAD * rate), turn);
  if (inAd()) return { ad: true, error: '広告が流れています。終わってから、もう一度押してください。' };
  if (!loaded) return { error: '動画の読み込みに時間がかかっています。少し待ってから、もう一度押してください。' };
  return { early: own.lag + (pos < LEAD * rate ? 0.3 : 0.1) };
};

const measureAhead = async (v, place) => {
  const list = [];
  for (let i = 0; i < 12; i++) {
    list.push((v.currentTime - place()) / own.rate);
    await wait(0.01);
  }
  return Math.max(...list) - Math.min(...list) > 0.06 ? null : mean(list);
};

const joinVideo = async ({ turn, pos, at, early }, tell) => {
  const v = media();
  const { rate } = own;
  const place = () => pos + rate * ((performance.now() - at) / 1000 - LEAD);
  const live = () => own.turn === turn;
  const from = v.currentTime;
  own.nudge = 0;
  own.idle = true;
  await wait((from - place()) / rate - early);
  own.idle = false;
  if (!live()) return;
  try {
    await v.play();
  } catch {
    if (live()) tell('trouble', { text: `${sideName()}動画を再生できませんでした。もう一度再生してください。` });
    return;
  }
  const align = async (first, line) => {
    for (let i = 0; i < 4 && live(); i++) {
      const start = v.currentTime;
      if (!(await until(() => !live() || (!v.seeking && v.currentTime > start + 0.005), 2))) return null;
      await wait(0.04);
      const ahead = await measureAhead(v, line);
      if (!live()) return null;
      if (ahead == null) continue;
      if (first && !i) own.lag = clamp(early - ahead, 0.02, 0.6);
      if (ahead >= 0 && ahead < 0.9) return ahead;
      jump(v, Math.max(0, line() + rate * (first && !i ? own.lag + 0.15 : 0.25 + i * 0.1)));
      if (!(await until(() => !live() || (!v.seeking && v.readyState >= 3), 0.8))) return null;
    }
    return null;
  };
  let slip = 0;
  const line = () => place() + (slip - own.nudge) * rate;
  for (let first = true; live(); first = false) {
    if (!first) tell('tune', { turn, on: true });
    let ahead = await align(first, line);
    if (!live()) return;
    if (ahead == null) {
      tell('again', { turn });
      return;
    }
    setDelay(ahead + stretchLag(rate));
    await wait(first ? (Math.max(pos, 0) - place()) / rate : ahead + 0.02);
    if (!live()) return;
    own.expect = 'play';
    fade(1, 0.02);
    tell(first ? 'sound' : 'tune', { turn, on: false });
    const nudge = own.nudge;
    let last = ahead + slip - nudge;
    let odd = 0;
    let hunch = 0;
    while (live() && odd < 6) {
      const left = (v.duration - v.currentTime) / rate - 0.45;
      if (left <= 0) {
        own.expect = 'work';
        await hush();
        if (!live()) return;
        v.pause();
        own.idle = true;
        tell('over', { turn });
        return;
      }
      await wait(Math.min(left, odd ? 0.1 : 0.8));
      if (!live()) return;
      if (v.seeking || left < 1) continue;
      const seen = await measureAhead(v, place);
      if (seen == null) continue;
      if (Math.abs(seen - last) < 0.012) {
        last = seen;
        odd = 0;
        continue;
      }
      odd += 1;
      const by = seen - last;
      if (odd < 2 || Math.abs(by - hunch) > 0.012) {
        hunch = by;
        continue;
      }
      if (!(await moveDelay(by, live))) break;
      if (!live()) return;
      ahead += by;
      last = seen;
      odd = 0;
    }
    if (!live()) return;
    slip = last - ahead + nudge;
    own.expect = 'work';
    await hush();
  }
};

const keepLoud = () => {
  const v = media();
  if (own.expect !== 'play' || isAd() || (!v.muted && v.volume)) return;
  v.muted = false;
  if (!v.volume) v.volume = 1;
};

const nudgeVideo = async ({ turn, by }, tell) => {
  if (own.turn !== turn) return;
  own.nudge += by;
  const live = () => own.turn === turn && own.expect === 'play';
  if (!live() || !(await moveDelay(by, live))) tell('replay', { turn });
};

const thinOut = (chunks, base, rate, from, length) => {
  const sum = new Float32Array(Math.round(length * FIT_RATE));
  const count = new Uint16Array(sum.length);
  chunks.forEach(({ at, data }) => {
    for (let i = 0; i < data.length; i++) {
      const k = Math.floor((base + rate * (at + i / 48000) - from) * FIT_RATE);
      if (k >= 0 && k < sum.length) {
        sum[k] += data[i];
        count[k] += 1;
      }
    }
  });
  for (let i = 0; i < sum.length; i++) if (count[i]) sum[i] /= count[i];
  return sum;
};

const sampleVideo = async ({ turn, start, length }) => {
  const v = media();
  const { rate } = own;
  const live = () => own.turn === turn && own.expect === 'play' && !v.seeking;
  const record = recordSound();
  const marks = [];
  while (live() && v.currentTime < start + length + 0.15 * rate) {
    if (record.now() > 0) marks.push(v.currentTime - rate * record.now());
    await wait(0.05);
  }
  const chunks = record.stop();
  if (!live() || marks.length < 20 || Math.max(...marks) - Math.min(...marks) > 0.05) return {};
  return { heard: thinOut(chunks, median(marks) + rate * stretchLag(rate), rate, start, length) };
};

const hearVideo = async ({ turn, first: from, last: to }) => {
  own.turn = turn;
  own.expect = 'work';
  own.idle = false;
  const v = media();
  if (inAd()) return { ad: true, error: '広告が流れています。終わってから、もう一度押してください。' };
  const before = { volume: v.volume, pitch: v.preservesPitch };
  await hush();
  v.pause();
  const start = Math.max(0, from - 1);
  if (!(await seekAndLoad(v, start, turn))) return { error: '動画の読み込みに時間がかかっています。少し待ってから、もう一度押してください。' };
  const live = () => own.turn === turn;
  if (!live()) return {};
  v.preservesPitch = false;
  v.playbackRate = LISTEN_RATE;
  v.muted = false;
  if (!v.volume) v.volume = 0.5;
  const record = recordSound();
  const end = Math.min(to + 1.6, v.duration - 0.3);
  const marks = [];
  let error = '';
  try {
    await v.play();
    const limit = performance.now() + ((end - start) / LISTEN_RATE + 20) * 1000;
    while (live() && v.currentTime < end && !error) {
      if (v.currentTime > start + 0.5) marks.push(v.currentTime - LISTEN_RATE * record.now());
      if (inAd()) error = '途中で広告が入りました。終わってから、もう一度押してください。';
      else if (v.paused) error = '聴き取っている間に動画が止まりました。もう一度押してください。';
      else if (performance.now() > limit) error = '動画の読み込みに時間がかかっています。少し待ってから、もう一度押してください。';
      await wait(0.05);
    }
  } catch {
    error = `${sideName()}動画を再生できませんでした。もう一度再生してください。`;
  }
  const chunks = record.stop();
  own.idle = true;
  if (!inAd()) v.pause();
  v.playbackRate = 1;
  v.preservesPitch = before.pitch;
  v.volume = before.volume || 1;
  if (!live()) return {};
  if (error && !inAd()) await wait(0.4);
  if (error) return { error, ad: inAd() };
  const base = median(marks);
  if (marks.filter((x) => Math.abs(x - base) > 0.06).length > marks.length / 10) return { error: '聴き取っている間に読み込みで止まりました。もう一度押してください。' };
  const sum = thinOut(chunks, base, LISTEN_RATE, from, to - from);
  if (!from && !sum.some((x) => Math.abs(x) > 0.001)) return { error: `${sideName()}動画の音を聴き取れませんでした。画面を再読み込みしてください。` };
  return { heard: sum };
};

