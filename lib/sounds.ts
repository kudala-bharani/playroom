type Cue = "pop" | "chip" | "win";
let context: AudioContext | undefined;
const buffers = new Map<Cue, AudioBuffer>();
let enabled = true;
let gain: GainNode | undefined;

export function setSound(on: boolean) {
  enabled = on;
  if (gain) gain.gain.value = on ? 0.52 : 0;
}

// Called on a real user gesture, which also unlocks sound in mobile browsers.
export function prepareAudio() {
  if (!enabled || !window.AudioContext) return;
  try {
    if (!context) {
      const ctx = context = new AudioContext();
      gain = ctx.createGain();
      gain.gain.value = .52;
      gain.connect(ctx.destination);
      for (const key of ["pop", "chip", "win"] as const) {
        fetch(import.meta.env.BASE_URL + "sounds/" + key + ".wav")
          .then(r => r.arrayBuffer())
          .then(data => ctx.decodeAudioData(data))
          .then(buffer => buffers.set(key, buffer))
          .catch(() => {}); // Audio is optional.
      }
    }
    if (context.state !== "running") void context.resume().catch(() => {});
  } catch { /* A browser without audio can still play. */ }
}

export function cue(key: Cue, rate = 1) {
  const buffer = buffers.get(key);
  if (!enabled || !context || !buffer || !gain || document.hidden || context.state !== "running") return;
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  source.connect(gain);
  source.start();
}
