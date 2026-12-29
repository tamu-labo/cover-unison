const sound = { el: null, context: null, input: null, delay: null, gains: null, master: null, silent: null, late: 0, ear: null, sources: new WeakMap() };

const PLAIN = [1, 0, 0, 1];

const openContext = async () => {
  if (!sound.context) {
    sound.context = new AudioContext({ sampleRate: 48000 });
    sound.ear = sound.context.audioWorklet.addModule(chrome.runtime.getURL('ear.js'));
    sound.silent = new GainNode(sound.context, { gain: 0 });
    sound.silent.connect(sound.context.destination);
    sound.context.addEventListener('statechange', () => {
      if (sound.context.state !== 'running') sound.context.resume();
    });
  }
  if (sound.context.state !== 'running') await Promise.race([sound.context.resume(), new Promise((done) => setTimeout(done, 1000))]);
  return sound.context.state === 'running';
};

const connectSound = async (el) => {
  if (!(await openContext())) return 'press';
  try {
    await sound.ear;
  } catch {
    return 'ear';
  }
  if (sound.el === el) return '';
  const c = sound.context;
  if (!sound.sources.has(el)) {
    try {
      sound.sources.set(el, c.createMediaElementSource(el));
    } catch {
      return 'taken';
    }
  }
  sound.sources.get(sound.el)?.disconnect();
  sound.master?.disconnect();
  sound.input = new GainNode(c, { channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'speakers' });
  sound.delay = new DelayNode(c, { maxDelayTime: 2, delayTime: sound.late });
  sound.master = new GainNode(c, { gain: 0 });
  const splitter = new ChannelSplitterNode(c, { numberOfOutputs: 2 });
  const merger = new ChannelMergerNode(c, { numberOfInputs: 2 });
  sound.sources.get(el).connect(sound.input).connect(sound.delay).connect(splitter);
  sound.gains = [[0, 0], [0, 1], [1, 0], [1, 1]].map(([from, to], i) => {
    const gain = new GainNode(c, { gain: PLAIN[i] });
    splitter.connect(gain, from);
    gain.connect(merger, 0, to);
    return gain;
  });
  merger.connect(sound.master).connect(c.destination);
  sound.el = el;
  return '';
};

const setLevels = (levels) => {
  sound.gains?.forEach((gain, i) => gain.gain.setTargetAtTime(levels[i], sound.context.currentTime, 0.03));
};

const fade = (to, seconds) => {
  if (!sound.master) return;
  const now = sound.context.currentTime;
  const gain = sound.master.gain;
  gain.cancelScheduledValues(now);
  gain.setValueAtTime(gain.value, now);
  gain.linearRampToValueAtTime(to, now + seconds);
};

const setDelay = (seconds) => {
  sound.late = seconds;
  if (sound.delay) sound.delay.delayTime.value = seconds;
};

const moveDelay = async (by, live) => {
  const late = sound.late + by;
  if (late < 0 || late > 1.8) return false;
  sound.late = late;
  fade(0, 0.012);
  await wait(0.02);
  if (!live()) return true;
  setDelay(sound.late);
  await wait(0.01);
  if (live()) fade(1, 0.012);
  return true;
};

const wait = (seconds) => new Promise((done) => {
  if (!(seconds > 0)) {
    done();
    return;
  }
  if (sound.context?.state !== 'running') {
    setTimeout(done, seconds * 1000);
    return;
  }
  const timer = new ConstantSourceNode(sound.context, { offset: 0 });
  timer.connect(sound.silent);
  const end = () => {
    clearTimeout(spare);
    timer.disconnect();
    done();
  };
  const spare = setTimeout(end, seconds * 1000 + 500);
  timer.onended = end;
  timer.start();
  timer.stop(sound.context.currentTime + seconds);
});

const until = async (test, seconds) => {
  const end = performance.now() + seconds * 1000;
  while (!test()) {
    if (performance.now() > end) return false;
    await wait(0.02);
  }
  return true;
};

const recordSound = () => {
  const c = sound.context;
  const began = c.currentTime + 0.05;
  const ear = new AudioWorkletNode(c, 'cover-unison-ear', { channelCount: 1, channelCountMode: 'explicit' });
  const chunks = [];
  ear.port.onmessage = ({ data: { at, data } }) => { if (at >= began) chunks.push({ at: at - began, data }); };
  const { input } = sound;
  input.connect(ear);
  ear.connect(sound.silent);
  return {
    now: () => c.currentTime - began,
    stop: () => {
      ear.port.onmessage = null;
      ear.port.postMessage('stop');
      input.disconnect(ear);
      ear.disconnect();
      return chunks;
    }
  };
};
