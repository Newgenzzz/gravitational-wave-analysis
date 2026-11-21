const assert = require('node:assert/strict');
const { test } = require('node:test');
require('../js/physics.js');

class Param {
  hold = [];
  targets = [];
  ramps = [];
  value = 0;
  cancelAndHoldAtTime(t) { this.hold.push(t); }
  setTargetAtTime(value) { this.targets.push(value); }
  setValueAtTime(value) { this.value = value; }
  linearRampToValueAtTime(value, t) { this.ramps.push([value, t]); }
  exponentialRampToValueAtTime() {}
}

class AudioNode {
  gain = new Param();
  frequency = new Param();
  threshold = {};
  knee = {};
  ratio = {};
  attack = {};
  release = {};
  connect() {}
  disconnect() {}
  start() {}
  stop(t) { this.end = t; }
}
class AudioContext {
  currentTime = 1;
  state = 'running';
  createGain() { return new AudioNode(); }
  createOscillator() { return new AudioNode(); }
  createDynamicsCompressor() { return new AudioNode(); }
}

global.window = { BH: global.BH, AudioContext };
require('../js/hud.js');

test('audio follows playback, decays on both voices, and remains silent when enabled at the end', () => {
  const hud = Object.create(BH.Hud.prototype);
  const binary = new BH.Binary();
  const element = { setAttribute() {} };
  hud.$ = () => element;
  hud.hint = () => {};
  hud.updateMassLabel = () => {};
  element.classList = { add() {} };
  hud.tourChapter = 0;
  hud.app = { binary, paused: false };

  hud.toggleSound();
  const sound = hud.sound;
  const gate = sound.master.gain;
  assert.deepEqual(gate.ramps.at(-1), [0.11, 1.06]);
  assert.equal(sound.osc1.frequency.targets.at(-1), 4 * binary.freqGWAt(binary.a));

  binary.step(binary.cutoffPlayback + 0.001 * binary.mergeSlow);
  sound.update(binary, false);
  sound.merger();
  const firstAccent = sound.accent;
  const ringGain = sound.gain1.gain.targets.at(-1);
  const overtoneGain = sound.gain2.gain.targets.at(-1);
  binary.step(0.002 * binary.mergeSlow);
  sound.update(binary, false);
  assert.equal(sound.osc1.frequency.targets.at(-1), 4 * binary.fRingPhys);
  assert.ok(sound.gain1.gain.targets.at(-1) < ringGain);
  assert.ok(sound.gain2.gain.targets.at(-1) < overtoneGain);

  hud.app.paused = true;
  hud.onPaused(true);
  assert.deepEqual(gate.ramps.at(-1), [0, 1.06]);
  assert.deepEqual(firstAccent.gain.gain.ramps.at(-1), [0, 1.04]);
  assert.equal(firstAccent.oscillator.end, 1.045);
  hud.app.paused = false;
  hud.onPaused(false);
  assert.deepEqual(gate.ramps.at(-1), [0.11, 1.06]);

  sound.merger();
  const finalAccent = sound.accent;
  binary.step(binary.ringDuration * binary.mergeSlow);
  sound.update(binary, false);
  assert.equal(binary.state, 'final');
  assert.deepEqual(gate.ramps.at(-1), [0, 1.06]);
  assert.deepEqual(finalAccent.gain.gain.ramps.at(-1), [0, 1.04]);
  const ramps = gate.ramps.length;
  hud.toggleSound();
  hud.toggleSound();
  assert.equal(gate.ramps.length, ramps);

  binary.reset();
  hud.onRestart();
  assert.deepEqual(gate.ramps.at(-1), [0.11, 1.06]);
  hud.toggleSound();
  assert.deepEqual(gate.ramps.at(-1), [0, 1.06]);
});
