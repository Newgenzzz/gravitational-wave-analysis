# Coalescence

Open `index.html` in a browser with WebGL2. In **Controls**, adjust the mass ratio and select **Export CSV**. The total mass is 65 solar masses. Identical simulation parameters produce identical CSV contents regardless of the playback speed, frame rate, or export position. The first data row contains a quoted JSON metadata field. Use a CSV parser to read it. Later metadata cells are empty.

## Model

For a quasi-circular, nonspinning binary with total mass `M` and separation `a`, the circular [Peters model](https://doi.org/10.1103/PhysRev.136.B1224) gives `da/dt = -k/a³`, where `k = 64 G³ m₁ m₂ M / (5 c⁵)`. With the initial separation `a₀` and finite stopping separation `a_f`, the model uses

- `a(t)⁴ = a₀⁴ − 4kt` and `t_cutoff = (a₀⁴ − a_f⁴)/(4k)`.
- `φ(a) = 2√(GM)(a₀^(5/2) − a^(5/2))/(5k)` and `f_GW = √(GM/a³)/π = 2 f_orb`.
- An inspiral strain proportional to `(a_f/a) cos(2φ)`. A common envelope bound scales both waveform segments to dimensionless values between −1 and 1.

Playback uses the same separation and phase as the waveform, with a separate analytically integrated slowdown. The animation starts at nine total Schwarzschild radii and switches to the remnant at one. The shading below three total Schwarzschild radii is a teaching marker for strong-field extrapolation. The approximation degrades gradually as orbital speeds and gravitational fields increase.

The illustrative ringdown uses `exp(−u/τ) [A cos(ωu) + B sin(ωu)]`, where `u = t − t_cutoff`. Continuity gives `A = h_cutoff` and `B = (h'_cutoff + A/τ)/ω` before normalization. The chosen mode frequency can jump at the splice. The model has no relativistic plunge and uses fixed dimensionless ringdown frequency and damping scaled by the estimated remnant mass. The ringdown is shown in a close-up on the same physical time origin. Separation is empty during ringdown because the toy model then has one remnant.

The CSV uses a uniform sample interval and starts at zero physical seconds. Read the interval from the metadata. For the separate GW150914 analysis, use calibrated LIGO measurements and an appropriate waveform template. Coalescence supplies a synthetic example to demonstrate why a shrinking orbit produces a chirp. [GW150914 discovery paper](https://arxiv.org/abs/1602.03837)

## Verify the implementation

Run `node --test tests/physics.test.cjs`. The tests check the leading-order model against its frequency-domain evolution, and exercise playback, the strain splice, the CSV format and repeatability. They verify implementation of the approximation. Review `js/physics.js` for the equations and export, `js/viz.js` for the plot, and `js/hud.js` for wiring before independently reproducing or adopting the AI-assisted changes for coursework.
