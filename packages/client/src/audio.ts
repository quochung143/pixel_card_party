/**
 * Tiny chiptune sound engine using WebAudio - no audio files needed.
 * Every sound is synthesized so the art style stays consistent and original.
 */
type Sfx = 'click' | 'card' | 'draw' | 'shuffle' | 'turn' | 'win' | 'lose' | 'error' | 'chip' | 'boom' | 'flip' | 'join';

let ctx: AudioContext | null = null;
let enabled = true;
let musicOn = false;
let musicTimer: number | null = null;

function ac() {
  if (!ctx) {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(freq: number, dur: number, type: OscillatorType = 'square', vol = 0.06, when = 0, slide = 0) {
  const c = ac();
  if (!c) return;
  const t = c.currentTime + when;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, vol = 0.05, when = 0) {
  const c = ac();
  if (!c) return;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const g = c.createGain();
  g.gain.value = vol;
  src.connect(g).connect(c.destination);
  src.start(c.currentTime + when);
}

export function sfx(name: Sfx) {
  if (!enabled) return;
  switch (name) {
    case 'click':
      return tone(660, 0.05, 'square', 0.04);
    case 'card':
      return (noise(0.06, 0.06), tone(320, 0.05, 'triangle', 0.05));
    case 'draw':
      return tone(420, 0.06, 'triangle', 0.05, 0, 200);
    case 'flip':
      return (noise(0.04, 0.05), tone(880, 0.04, 'square', 0.03, 0.03));
    case 'shuffle':
      for (let i = 0; i < 6; i++) noise(0.04, 0.04, i * 0.05);
      return;
    case 'turn':
      tone(523, 0.08, 'square', 0.05);
      return tone(784, 0.12, 'square', 0.05, 0.09);
    case 'chip':
      return (tone(1200, 0.04, 'square', 0.03), tone(1600, 0.04, 'square', 0.03, 0.04));
    case 'join':
      return (tone(392, 0.07, 'triangle', 0.05), tone(523, 0.1, 'triangle', 0.05, 0.07));
    case 'win':
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, 'square', 0.05, i * 0.12));
      return;
    case 'lose':
      [392, 330, 262].forEach((f, i) => tone(f, 0.2, 'triangle', 0.06, i * 0.16));
      return;
    case 'error':
      return tone(180, 0.12, 'square', 0.05, 0, -60);
    case 'boom':
      noise(0.5, 0.12);
      return tone(110, 0.4, 'sawtooth', 0.08, 0, -80);
  }
}

const MELODY = [262, 330, 392, 330, 294, 349, 440, 349, 262, 330, 392, 523, 494, 392, 330, 294];
function startMusic() {
  if (musicTimer !== null) return;
  let i = 0;
  musicTimer = window.setInterval(() => {
    if (!musicOn) return;
    tone(MELODY[i % MELODY.length], 0.22, 'triangle', 0.022);
    if (i % 4 === 0) tone(MELODY[i % MELODY.length] / 2, 0.4, 'sine', 0.025);
    i++;
  }, 280);
}

export function configureAudio(opts: { sound: boolean; music: boolean }) {
  enabled = opts.sound;
  musicOn = opts.music;
  if (musicOn) startMusic();
  else if (musicTimer !== null) {
    clearInterval(musicTimer);
    musicTimer = null;
  }
}

/** browsers require a user gesture before audio can start */
export function unlockAudio() {
  ac();
}
