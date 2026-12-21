export class MiningAudio {
  constructor(settings) {
    this.settings = settings;
  }

  unlock() {
    if (this.settings.muted || !this.settings.volume) return;
    if (!this.context) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      try {
        this.context = new AudioContext();
        this.output = this.context.createGain();
        this.output.connect(this.context.destination);
        const samples = Math.floor(this.context.sampleRate * .5);
        this.noise = this.context.createBuffer(1, samples, this.context.sampleRate);
        const data = this.noise.getChannelData(0);
        let last = 0;
        for (let i = 0; i < samples; i++) {
          last = .68 * last + (Math.random() * 2 - 1) * .32;
          data[i] = last;
        }
      } catch {
        this.context = null;
        return;
      }
    }
    this.update();
    if (this.context.state === 'suspended') this.context.resume().catch(() => {});
  }

  update() {
    if (!this.output) return;
    const volume = this.settings.muted ? 0 : (this.settings.volume / 100) ** 1.4 * .54;
    this.output.gain.setTargetAtTime(volume, this.context.currentTime, .02);
  }

  play(name) {
    if (this.context?.state !== 'running' || this.settings.muted || !this.settings.volume) return;
    const now = this.context.currentTime;
    const note = (frequency, length, volume, delay = 0, end = frequency, type = 'sine') =>
      this.note(now + delay, frequency, end, length, volume, type);
    const grit = (frequency, length, volume, delay = 0) => this.grit(now + delay, frequency, length, volume);
    switch (name) {
      case 'hit':
        grit(730, .091, .7);
        grit(2600, .044, .24, .004);
        note(126, .078, .36, 0, 46, 'triangle');
        break;
      case 'critical':
        grit(900, .12, .68);
        note(165, .16, .43, 0, 48, 'triangle');
        note(960, .15, .16, .016, 480);
        note(1250, .12, .11, .047, 1100);
        break;
      case 'break':
        grit(400, .31, .75);
        grit(1900, .21, .53, .028);
        grit(3050, .13, .27, .095);
        note(108, .27, .53, 0, 38, 'triangle');
        break;
      case 'loot':
        note(587, .14, .19, .13);
        note(880, .17, .15, .19);
        break;
      case 'chain':
        grit(520, .24, .71);
        note(135, .23, .42, 0, 61, 'triangle');
        for (let i = 0; i < 3; i++) {
          grit(1300 + i * 710, .10, .25, .038 * i);
          note(392 * 1.26 ** i, .16, .14, .047 * i);
        }
        break;
      case 'buy':
        grit(1300, .07, .27);
        note(392, .15, .31, 0, 392, 'triangle');
        note(587, .21, .24, .085, 659, 'triangle');
        break;
      case 'rift':
      case 'unlock':
        note(98, .51, .49, 0, 76, 'triangle');
        note(392, .38, .20, .13);
        note(523, .45, .19, .23);
        note(659, .41, .18, .34);
        note(784, .48, .17, .43);
        break;
      case 'drone':
        note(470, .11, .13, 0, 980, 'triangle');
        break;
    }
  }

  envelope(start, length, volume) {
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(.001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + .008);
    gain.gain.exponentialRampToValueAtTime(.001, start + length);
    gain.connect(this.output);
    return gain;
  }

  note(start, frequency, end, length, volume, type) {
    const oscillator = this.context.createOscillator();
    const gain = this.envelope(start, length, volume);
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    oscillator.frequency.exponentialRampToValueAtTime(end, start + length);
    oscillator.connect(gain);
    oscillator.onended = () => gain.disconnect();
    oscillator.start(start);
    oscillator.stop(start + length + .01);
  }

  grit(start, frequency, length, volume) {
    const source = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const gain = this.envelope(start, length, volume);
    source.buffer = this.noise;
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = .65;
    source.connect(filter).connect(gain);
    source.onended = () => {
      filter.disconnect();
      gain.disconnect();
    };
    source.start(start, Math.random() * .1, length);
  }
}
