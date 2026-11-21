const assert = require('node:assert/strict');
const { test } = require('node:test');
require('../js/physics.js');
const { Binary, physConst: { G, C, MSUN } } = globalThis.BH;

function close(actual, expected, tolerance = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)),
    `${actual} differs from ${expected}`);
}

test('masses, finite cutoff time, and chirp follow independent analytical relations', () => {
  for (const q of [1, 1.24, 4, 6]) {
    const b = new Binary({ q });
    close(b.m1Msun + b.m2Msun, 65);
    close(b.m1Msun / b.m2Msun, q);
    close(b.eta, q / (1 + q) ** 2);
    close(b.RsTot, 2 * G * 65 * MSUN / C ** 2);

    // Integrate df/dt in frequency space using the chirp mass.
    const f0 = b.freqGWAt(b.a0);
    const ff = b.freqGWAt(b.af);
    const chirpMass = 65 * MSUN * b.eta ** (3 / 5);
    const coefficient = 5 / 256 * (G * chirpMass / C ** 3) ** (-5 / 3) * Math.PI ** (-8 / 3);
    const expectedDuration = coefficient * (f0 ** (-8 / 3) - ff ** (-8 / 3));
    close(b.tMergePhys, expectedDuration);
    assert.equal(b.timeToMerge(b.af), 0);

    const t = expectedDuration / 2;
    const [ , strain, frequency, separation ] = b.sampleAt(t);
    const expectedF = (f0 ** (-8 / 3) - t / coefficient) ** (-3 / 8);
    close(frequency, expectedF);
    close(frequency, 2 * b.freqOrbAt(separation));
    const gwPhase = 2 * Math.PI * coefficient * 8 / 5 * (f0 ** (-5 / 3) - expectedF ** (-5 / 3));
    close(strain, (expectedF / ff) ** (2 / 3) * Math.cos(gwPhase) / b.normalization);
  }
});

test('CSV is deterministic, uniformly sampled, and leaves ringdown separation empty', () => {
  const b = new Binary();
  const csv = b.exportCSV();
  const [header, ...rows] = csv.trimEnd().split('\r\n');
  assert.equal(header, 'time_s,strain_normalized,gw_frequency_hz,separation_m,phase,metadata_json');
  assert.equal(rows.length, b.waveform.samples.length);
  const first = rows[0];
  const metadata = JSON.parse(first.slice(first.indexOf(',"') + 2, -1).replace(/""/g, '"'));
  assert.equal(metadata.units.strain_normalized, 'dimensionless');
  assert.equal(metadata.units.gw_frequency_hz, 'Hz');
  assert.match(metadata.units.separation_m, /^m /);
  assert.match(metadata.units.time_s, /^s /);
  assert.equal(metadata.sample_interval_s, b.waveform.dt);
  assert.equal(metadata.cutoff_separation_m, b.af);

  let previousTime = -Infinity, previousSeparation = Infinity, previousFrequency = 0;
  let countRingdown = 0;
  rows.forEach((row, i) => {
    const [t, h, f, a, phase] = row.split(',');
    const [time, strain, freq] = [t, h, f].map(Number);
    assert.ok([time, strain, freq].every(Number.isFinite));
    assert.ok(time > previousTime && freq > 0 && Math.abs(strain) <= 1);
    close(time, i * b.waveform.dt);
    previousTime = time;
    assert.deepEqual([time, strain, freq, a === '' ? null : Number(a), phase], b.waveform.samples[i]);
    if (phase === 'inspiral') {
      assert.equal(countRingdown, 0);
      assert.ok(Number(a) > b.af && Number(a) < previousSeparation);
      assert.ok(freq > previousFrequency);
      previousSeparation = Number(a);
      previousFrequency = freq;
    } else {
      assert.equal(phase, 'illustrative_ringdown');
      assert.equal(a, '');
      assert.equal(freq, b.fRingPhys);
      countRingdown++;
    }
  });
  assert.ok(countRingdown > 16);
  assert.ok(b.waveform.dt <= 1 / (16 * Math.max(b.fRingPhys, b.freqGWAt(b.af))));
  close(previousTime, b.tMergePhys + b.ringDuration);
  assert.equal(new Binary().exportCSV(), csv);
  b.speed = 2.2;
  b.step(30);
  assert.equal(b.exportCSV(), csv);
  b.reset();
  assert.equal(b.exportCSV(), csv);
});

test('strain and its time derivative match at the illustrative splice', () => {
  for (const q of [1, 1.24, 4, 6]) {
    const b = new Binary({ q });
    const t = b.tMergePhys;
    const h = 1e-7;
    const center = b.sampleAt(t)[1];
    close(center, b.inspiralStrain(b.af, b.orbitalPhaseAt(b.af)));
    const left = (3 * center - 4 * b.sampleAt(t - h)[1] + b.sampleAt(t - 2 * h)[1]) / (2 * h);
    const right = (-3 * center + 4 * b.sampleAt(t + h)[1] - b.sampleAt(t + 2 * h)[1]) / (2 * h);
    close(left, right, 2e-6);
  }
});

test('playback agrees with physical samples across the cutoff at different frame sizes', () => {
  const a = new Binary();
  const b = new Binary();
  const target = a.cutoffPlayback + 0.002 * a.mergeSlow;
  a.step(target);
  for (let i = 0; i < 600; i++) b.step(target / 600);
  for (const model of [a, b]) {
    assert.equal(model.state, 'ringdown');
    close(model.tPhys, model.tMergePhys + 0.002);
    close(model.strainNow(), model.sampleAt(model.tPhys)[1]);
    assert.equal(model.readout().fOrb, null);
    assert.equal(model.readout().separationKm, null);
  }
  b.reset();
  b.step(b.cutoffPlayback / 2);
  const sample = b.sampleAt(b.tPhys);
  close(b.a, sample[3]);
  close(b.strainNow(), sample[1]);
  b.step(target);
  assert.equal(b.state, 'final');
  assert.equal(b.readout().fGW, null);
});
