// Sound, made in the browser with Web Audio so there are no clips to load or license.
// Named slots like the Spark build's sound hub: tap, seat, graft, refuse, cut, harvest, seal, thunder.
// Nothing plays until the player clicks (browsers require that), and every call is safe without audio.

export class Sound {
  constructor() {
    this.ctx = null;
    this.master = null;
  }

  // Call from a click.
  start() {
    if (this.ctx) return;
    try {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.6;
      this.master.connect(this.ctx.destination);
      this.noise = this.makeNoise();
      this.rain();
    } catch {
      this.ctx = null;
    }
  }

  makeNoise() {
    const ctx = this.ctx;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  noiseBurst({ duration, freq, q = 0.7, gain = 0.4, type = "lowpass", delay = 0, attack = 0.01, loop = false }) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = loop;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = ctx.createGain();
    const t = ctx.currentTime + delay;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    if (!loop) g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(filter).connect(g).connect(this.master);
    src.start(t);
    if (!loop) src.stop(t + duration + 0.05);
    return g;
  }

  tone({ freq, to = freq, duration = 0.15, type = "sine", gain = 0.2, delay = 0 }) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const t = ctx.currentTime + delay;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + duration);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  }

  rain() {
    this.noiseBurst({ duration: 1, freq: 1400, q: 0.3, gain: 0.07, type: "bandpass", loop: true, attack: 2 });
    this.noiseBurst({ duration: 1, freq: 300, q: 0.4, gain: 0.05, type: "lowpass", loop: true, attack: 3 });
  }

  play(name) {
    if (!this.ctx) return;
    switch (name) {
      case "tap": this.tone({ freq: 880, to: 660, duration: 0.08, type: "triangle", gain: 0.12 }); break;
      case "seat": this.tone({ freq: 523, duration: 0.5, type: "sine", gain: 0.12 }); this.tone({ freq: 784, duration: 0.6, type: "sine", gain: 0.06 }); break;
      case "graft":
        this.tone({ freq: 196, to: 392, duration: 0.5, type: "triangle", gain: 0.18 });
        this.noiseBurst({ duration: 0.4, freq: 600, gain: 0.15 });
        break;
      case "refuse": this.tone({ freq: 220, to: 160, duration: 0.18, type: "square", gain: 0.06 }); break;
      case "cut":
        this.noiseBurst({ duration: 0.12, freq: 3500, type: "highpass", gain: 0.3 });
        this.tone({ freq: 140, to: 70, duration: 0.4, type: "sawtooth", gain: 0.08, delay: 0.05 });
        break;
      case "harvest": this.tone({ freq: 660, to: 990, duration: 0.25, type: "sine", gain: 0.14 }); break;
      case "seal": this.noiseBurst({ duration: 1.5, freq: 500, gain: 0.2, attack: 0.3 }); this.tone({ freq: 330, duration: 0.8, gain: 0.1 }); break;
      case "hurt": this.tone({ freq: 90, to: 60, duration: 0.3, type: "sawtooth", gain: 0.12 }); break;
      case "thunder": {
        const delay = 0.4 + Math.random() * 1.6;
        this.noiseBurst({ duration: 3.5, freq: 120, q: 0.5, gain: 0.6, delay, attack: 0.15 });
        this.noiseBurst({ duration: 1.2, freq: 400, gain: 0.2, delay, attack: 0.05 });
        break;
      }
      default: break;
    }
  }
}
