const SIZE = 2048;

class Ear extends AudioWorkletProcessor {
  constructor() {
    super();
    this.on = true;
    this.at = 0;
    this.fill = 0;
    this.data = new Float32Array(SIZE);
    this.port.onmessage = () => { this.on = false; };
  }

  process([input]) {
    if (!this.on) return false;
    const block = input[0];
    if (!this.fill) this.at = currentTime;
    if (block) this.data.set(block, this.fill);
    this.fill += 128;
    if (this.fill >= SIZE) {
      this.port.postMessage({ at: this.at, data: this.data }, [this.data.buffer]);
      this.data = new Float32Array(SIZE);
      this.fill = 0;
    }
    return true;
  }
}

registerProcessor('cover-unison-ear', Ear);
