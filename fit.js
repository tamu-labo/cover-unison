importScripts('shared.js');

const FIT_REACH = 45;
const FRAMES = 100;

const makeFft = (n) => {
  const cos = new Float64Array(n / 2);
  const sin = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) {
    cos[i] = Math.cos((-2 * Math.PI * i) / n);
    sin[i] = Math.sin((-2 * Math.PI * i) / n);
  }
  return (re, im) => {
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        const r = re[i]; re[i] = re[j]; re[j] = r;
        const m = im[i]; im[i] = im[j]; im[j] = m;
      }
    }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1;
      const step = n / size;
      for (let start = 0; start < n; start += size) {
        for (let k = 0; k < half; k++) {
          const c = cos[k * step];
          const s = sin[k * step];
          const a = start + k;
          const b = a + half;
          const x = re[b] * c - im[b] * s;
          const y = re[b] * s + im[b] * c;
          re[b] = re[a] - x;
          im[b] = im[a] - y;
          re[a] += x;
          im[a] += y;
        }
      }
    }
  };
};

const scan = (sound, size, hop, each) => {
  const fft = makeFft(size);
  const shape = Float64Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  const power = new Float64Array(size / 2);
  for (let t = 0; t * hop < sound.length; t++) {
    const from = t * hop - size / 2;
    for (let i = 0; i < size; i++) re[i] = (sound[from + i] || 0) * shape[i];
    im.fill(0);
    fft(re, im);
    for (let i = 0; i < power.length; i++) power[i] = re[i] * re[i] + im[i] * im[i];
    each(t, power);
  }
};

const evenOut = (row, reach) => {
  const n = row.length;
  const sum = new Float64Array(n + 1);
  const square = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) {
    sum[i + 1] = sum[i] + row[i];
    square[i + 1] = square[i] + row[i] * row[i];
  }
  return row.map((x, i) => {
    const from = Math.max(0, i - reach);
    const to = Math.min(n, i + reach);
    const mean = (sum[to] - sum[from]) / (to - from);
    const spread = (square[to] - square[from]) / (to - from) - mean * mean;
    return (x - mean) / Math.sqrt(spread + 1e-4);
  });
};

const listenToBeat = (sound) => {
  const length = Math.floor((sound.length / FIT_RATE) * FRAMES);
  const rows = Array.from({ length: 8 }, () => new Float32Array(length));
  const band = Int8Array.from({ length: 256 }, (_, i) => {
    const hz = (i * FIT_RATE) / 512;
    return hz < 60 || hz >= 5600 ? -1 : Math.floor((8 * Math.log(hz / 60)) / Math.log(5600 / 60));
  });
  const past = [new Float64Array(256), new Float64Array(256)];
  scan(sound, 512, FIT_RATE / FRAMES, (t, power) => {
    if (t >= length) return;
    const now = past[t % 2];
    for (let i = 0; i < 256; i++) {
      const level = Math.log1p(20 * Math.sqrt(power[i]));
      if (band[i] >= 0 && t > 1) rows[band[i]][t] += Math.max(0, level - now[i]);
      now[i] = level;
    }
  });
  return rows.map((row) => evenOut(row, 150));
};

const listenToChords = (sound) => {
  const length = Math.floor((sound.length / FIT_RATE) * FRAMES);
  const rows = Array.from({ length: 12 }, () => new Float32Array(length));
  const note = Int8Array.from({ length: 2048 }, (_, i) => {
    const hz = (i * FIT_RATE) / 4096;
    return hz < 100 || hz > 2200 ? -1 : ((Math.round(12 * Math.log2(hz / 261.63)) % 12) + 12) % 12;
  });
  scan(sound, 4096, 600, (t, power) => {
    const chord = new Float64Array(12);
    for (let i = 1; i < 2048; i++) if (note[i] >= 0) chord[note[i]] += power[i] ** 0.25 / Math.sqrt(i);
    const mean = chord.reduce((a, b) => a + b) / 12;
    const size = Math.sqrt(chord.reduce((a, b) => a + (b - mean) ** 2, 0)) + 1e-3;
    for (let k = 0; k < 12; k++) for (let j = 0; j < 5; j++) if (t * 5 + j < length) rows[k][t * 5 + j] = (chord[k] - mean) / size;
  });
  return rows.map((row) => {
    const mean = row.reduce((a, b) => a + b, 0) / row.length;
    return row.map((x) => x - mean);
  });
};

const crossPower = (a, b, re, im) => {
  const n = a.length;
  for (let i = 0; i < n; i++) {
    const j = (n - i) % n;
    const ar = (a[i] + a[j]) / 2;
    const ai = (b[i] - b[j]) / 2;
    const br = (b[i] + b[j]) / 2;
    const bi = (a[j] - a[i]) / 2;
    re[i] += ar * br + ai * bi;
    im[i] -= ar * bi - ai * br;
  }
};

const slide = (first, second, weigh) => {
  let n = 1;
  while (n < first[0].length + second[0].length) n <<= 1;
  const fft = makeFft(n);
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let row = 0; row < first.length; row++) {
    const a = new Float64Array(n);
    const b = new Float64Array(n);
    a.set(first[row]);
    b.set(second[row]);
    fft(a, b);
    crossPower(a, b, re, im);
  }
  if (weigh) {
    for (let i = 0; i < n; i++) {
      const size = weigh((Math.min(i, n - i) / n) * FIT_RATE, Math.hypot(re[i], im[i]));
      re[i] *= size;
      im[i] *= size;
    }
  }
  fft(re, im);
  return (lag) => re[((lag % n) + n) % n];
};

const findPeak = (at, reach, apart) => {
  let best = -reach;
  for (let lag = -reach; lag <= reach; lag++) if (at(lag) > at(best)) best = lag;
  let next = -Infinity;
  for (let lag = -reach; lag <= reach; lag++) if (Math.abs(lag - best) > apart) next = Math.max(next, at(lag));
  const bend = at(best - 1) - 2 * at(best) + at(best + 1);
  return { lag: best + (bend ? (at(best - 1) - at(best + 1)) / (2 * bend) : 0), top: at(best), next };
};

const fitByWave = (first, second) => {
  const at = slide([first], [second], (hz, size) => (hz < 60 || hz > 5500 ? 0 : 1 / (size ** 0.8 + 1e-9)));
  const { lag, top, next } = findPeak(at, FIT_REACH * FIT_RATE, FIT_RATE / 100);
  return { shift: lag / FIT_RATE, sharp: top / next };
};

const fitByMusic = (first, second) => {
  const reach = Math.floor(Math.min(FIT_REACH, (Math.min(first.length, second.length) / FIT_RATE) * 0.7) * FRAMES);
  const score = (a, b) => {
    const at = slide(a, b);
    return Float64Array.from({ length: 2 * reach + 3 }, (_, i) => {
      const lag = i - reach - 1;
      return at(lag) / Math.sqrt(Math.min(a[0].length, b[0].length - lag) - Math.max(0, -lag));
    });
  };
  const beat = score(listenToBeat(first), listenToBeat(second));
  const mean = beat.reduce((x, y) => x + y) / beat.length;
  const spread = Math.sqrt(beat.reduce((x, y) => x + (y - mean) ** 2, 0) / beat.length) || 1;
  const chords = [listenToChords(first), listenToChords(second)];
  const keys = [];
  for (let key = 0; key < 12; key++) keys.push(score(chords[0], chords[1].map((_, k) => chords[1][(k + key) % 12])));
  const size = Math.sqrt(keys.reduce((sum, row) => sum + row.reduce((x, y) => x + y * y, 0), 0) / (12 * beat.length)) || 1;
  return keys.map((row) => {
    const total = row.map((x, i) => x / size + (beat[i] - mean) / spread);
    const { lag, top, next } = findPeak((k) => total[k + reach + 1], reach, 15);
    return { shift: lag / FRAMES, score: top, lead: top - next };
  }).reduce((best, x) => (x.score > best.score ? x : best));
};

const listenToHits = (sound) => {
  const length = Math.floor(sound.length / 12);
  const rows = Array.from({ length: 4 }, () => new Float32Array(length));
  const edges = [1, 4, 14, 45, 120];
  const past = Array.from({ length: 8 }, () => new Float64Array(4));
  scan(sound, 256, 12, (t, power) => {
    if (t >= length) return;
    const before = past[t % 8];
    for (let k = 0; k < 4; k++) {
      let sum = 1e-4;
      for (let i = edges[k]; i < edges[k + 1]; i++) sum += power[i];
      const level = Math.log(sum);
      if (t > 7) rows[k][t] = Math.max(0, level - before[k]);
      before[k] = level;
    }
  });
  return rows.map((row) => evenOut(row, 4000));
};

const sharpen = (first, second, shift) => {
  const skip = Math.round(shift * FIT_RATE);
  const begin = Math.max(0, -skip);
  const end = Math.min(first.length, second.length - skip);
  const from = Math.max(begin, end - 45 * FIT_RATE);
  const a = listenToHits(first.subarray(from, end));
  const b = listenToHits(second.subarray(from + skip, end + skip));
  const { lag } = findPeak(slide(a, b), 60, 0);
  return skip / FIT_RATE + lag / 1000;
};

const TEMPO_FRAMES = 20;

const stretchRow = (row, ratio, length) => Float32Array.from({ length }, (_, i) => {
  const at = i * ratio;
  const k = Math.floor(at);
  if (k + 1 >= row.length) return 0;
  return row[k] + (row[k + 1] - row[k]) * (at - k);
});
const thin = (rows, by) => rows.map((row) => Float32Array.from({ length: Math.floor(row.length / by) }, (_, i) => row[i * by]));

const fitByTempo = (first, second) => {
  const a = thin(listenToChords(first), 5);
  const b = thin(listenToChords(second), 5);
  const length = a[0].length;
  const reach = Math.floor(Math.min(FIT_REACH, (length / TEMPO_FRAMES) * 0.7) * TEMPO_FRAMES);
  let n = 1;
  while (n < 2.3 * length) n <<= 1;
  const fft = makeFft(n);
  const turn = (rows) => rows.map((row) => {
    const re = new Float64Array(n);
    const im = new Float64Array(n);
    re.set(row);
    fft(re, im);
    return [re, im];
  });
  const A = turn(a);
  let best = { top: -Infinity };
  let sum = 0;
  let count = 0;
  for (let step = -60; step <= 60; step++) {
    const ratio = Math.exp(step * 0.0025);
    const size = Math.min(length, Math.floor(b[0].length / ratio));
    const B = turn(b.map((row) => stretchRow(row, ratio, size)));
    for (let key = 0; key < 12; key++) {
      const re = new Float64Array(n);
      const im = new Float64Array(n);
      for (let k = 0; k < 12; k++) {
        const [ar, ai] = A[k];
        const [br, bi] = B[(k + key) % 12];
        for (let i = 0; i < n; i++) {
          re[i] += ar[i] * br[i] + ai[i] * bi[i];
          im[i] -= ar[i] * bi[i] - ai[i] * br[i];
        }
      }
      fft(re, im);
      for (let l = -reach; l <= reach; l++) {
        const x = re[(l + n) % n] / Math.sqrt(Math.min(length, size - l) - Math.max(0, -l));
        sum += x * x;
        count += 1;
        if (x > best.top) best = { top: x, ratio, lag: l / TEMPO_FRAMES };
      }
    }
  }
  const size = Math.sqrt(sum / count);
  return { ...best, score: best.top / size };
};

const lineUp = (first, second, { ratio, lag }) => {
  const even = stretchRow(second, ratio, Math.floor(second.length / ratio) - 1);
  const points = [];
  const last = Math.min(first.length, even.length - Math.round(lag * FIT_RATE)) / FIT_RATE - 10.3;
  for (let at = Math.max(0.3, 0.3 - lag); at < last; at += 5) {
    const cut = (sound, from) => sound.subarray(Math.round(from * FIT_RATE), Math.round((from + 10) * FIT_RATE));
    const a = listenToHits(cut(first, at));
    const b = listenToHits(cut(even, at + lag));
    const { lag: off } = findPeak(slide(a, b), 200, 0);
    points.push([at + 5, off / 1000]);
  }
  if (points.length < 4) return null;
  let best = null;
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      if (points[j][0] - points[i][0] < 15) continue;
      const slope = (points[j][1] - points[i][1]) / (points[j][0] - points[i][0]);
      if (Math.abs(slope) > 0.004) continue;
      const base = points[i][1] - slope * points[i][0];
      const near = points.filter(([x, y]) => Math.abs(y - base - slope * x) < 0.012);
      if (near.length > (best?.length || 0)) best = near;
    }
  }
  if (!best) return null;
  const [mx, my] = [0, 1].map((k) => best.reduce((sum, p) => sum + p[k], 0) / best.length);
  const slope = best.reduce((sum, [x, y]) => sum + (x - mx) * (y - my), 0) / best.reduce((sum, [x]) => sum + (x - mx) ** 2, 0);
  return { ratio: ratio * (1 + slope), shift: ratio * (lag + my - slope * mx), agree: best.length / points.length };
};

const findShift = (first, second) => {
  const heard = Math.min(first.length, second.length) / FIT_RATE;
  const music = fitByMusic(first, second);
  if (music.score >= 10 && music.lead >= 2) return { ...music, ratio: 1, shift: sharpen(first, second, music.shift), sure: true };
  if (heard < 24) return { ...music, ratio: 1, sure: false };
  if (heard >= 38) {
    const wave = fitByWave(first, second);
    if (wave.sharp >= 3) return { shift: wave.shift, ratio: 1, sure: true };
  }
  const tempo = fitByTempo(first, second);
  if (tempo.score < 8) return { ...music, ratio: 1, shift: sharpen(first, second, music.shift), sure: false };
  if (Math.abs(tempo.ratio - 1) < 0.001) {
    return { ratio: 1, shift: sharpen(first, second, tempo.lag), sure: tempo.score >= 10 };
  }
  const line = tempo.score >= 10 ? lineUp(first, second, tempo) : null;
  if (!line || line.agree < 0.5) return { ...tempo, shift: tempo.ratio * tempo.lag, sure: tempo.score >= 11 && heard >= 55 };
  return { shift: line.shift, ratio: line.ratio, sure: true };
};

const findSlip = (first, second, ratio, reach) => {
  const even = ratio === 1 ? second : stretchRow(second, ratio, first.length);
  const a = listenToHits(first);
  const b = listenToHits(even);
  const at = slide(a, b);
  const { lag, top, next } = findPeak(at, reach, 12);
  return { slip: lag / 1000, clear: top / (4 * a[0].length) > 0.085 && top > next * 1.6 && Math.abs(lag) < reach - 3 };
};

self.onmessage = ({ data: { job, args } }) => self.postMessage((job === 'slip' ? findSlip : findShift)(...args));
