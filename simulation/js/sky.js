/* Black Hole Merger Simulation — procedural deep-sky cubemap.
 * A 1024px/face cubemap: faint nebula + ~22k stars, generated once at load.
 */
(function () {
  'use strict';
  const NS = (typeof window !== 'undefined' ? (window.BH = window.BH || {}) : (globalThis.BH = globalThis.BH || {}));

  // deterministic RNG
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash3(x, y, z, seed) {
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177) + Math.imul(seed, 69069);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  const fade = t => t * t * (3 - 2 * t);
  function noise3(x, y, z, seed) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = x - xi, yf = y - yi, zf = z - zi;
    const u = fade(xf), v = fade(yf), w = fade(zf);
    const n000 = hash3(xi, yi, zi, seed), n100 = hash3(xi + 1, yi, zi, seed);
    const n010 = hash3(xi, yi + 1, zi, seed), n110 = hash3(xi + 1, yi + 1, zi, seed);
    const n001 = hash3(xi, yi, zi + 1, seed), n101 = hash3(xi + 1, yi, zi + 1, seed);
    const n011 = hash3(xi, yi + 1, zi + 1, seed), n111 = hash3(xi + 1, yi + 1, zi + 1, seed);
    const nx00 = n000 + (n100 - n000) * u, nx10 = n010 + (n110 - n010) * u;
    const nx01 = n001 + (n101 - n001) * u, nx11 = n011 + (n111 - n011) * u;
    const nxy0 = nx00 + (nx10 - nx00) * v, nxy1 = nx01 + (nx11 - nx01) * v;
    return nxy0 + (nxy1 - nxy0) * w;
  }
  function fbm3(x, y, z, oct, seed) {
    let a = 0.5, f = 1, s = 0, n = 0;
    for (let i = 0; i < oct; i++) {
      s += a * noise3(x * f, y * f, z * f, seed + i * 17);
      n += a; a *= 0.5; f *= 2.03;
    }
    return s / n;
  }

  // direction for cubemap face + uv in [-1,1]
  function faceDir(face, sc, tc) {
    let x, y, z;
    switch (face) {
      case 0: x = 1; y = -tc; z = -sc; break;      // +X
      case 1: x = -1; y = -tc; z = sc; break;      // -X
      case 2: x = sc; y = 1; z = tc; break;        // +Y
      case 3: x = sc; y = -1; z = -tc; break;      // -Y
      case 4: x = sc; y = -tc; z = 1; break;       // +Z
      default: x = -sc; y = -tc; z = -1; break;    // -Z
    }
    const l = Math.hypot(x, y, z);
    return [x / l, y / l, z / l];
  }

  function dirToFaceUV(dx, dy, dz) {
    const ax = Math.abs(dx), ay = Math.abs(dy), az = Math.abs(dz);
    let face, sc, tc;
    if (ax >= ay && ax >= az) {
      if (dx > 0) { face = 0; sc = -dz / ax; tc = -dy / ax; }
      else { face = 1; sc = dz / ax; tc = -dy / ax; }
    } else if (ay >= ax && ay >= az) {
      if (dy > 0) { face = 2; sc = dx / ay; tc = dz / ay; }
      else { face = 3; sc = dx / ay; tc = -dz / ay; }
    } else {
      if (dz > 0) { face = 4; sc = dx / az; tc = -dy / az; }
      else { face = 5; sc = -dx / az; tc = -dy / az; }
    }
    return [face, sc, tc];
  }

  function tempToRGB(K) {
    const t = Math.min(40000, Math.max(1000, K)) / 100;
    let r, g, b;
    if (t <= 66) {
      r = 255;
      g = 99.4708025861 * Math.log(t) - 161.1195681661;
      b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
    } else {
      r = 329.698727446 * Math.pow(t - 60, -0.1332047592);
      g = 288.1221695283 * Math.pow(t - 60, -0.0755148492);
      b = 255;
    }
    return [r / 255, g / 255, b / 255];
  }

  function generateNebula(size, seed) {
    const faces = [];
    // A tilted galactic band, chosen to cross the default camera view.
    const bandN = [0.55, 0.34, -0.76];
    const bl = Math.hypot(...bandN);
    const bn = bandN.map(v => v / bl);
    const sstep = (a, b, x) => {
      const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    for (let f = 0; f < 6; f++) {
      const c = document.createElement('canvas');
      c.width = size; c.height = size;
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(size, size);
      const d = img.data;
      for (let py = 0; py < size; py++) {
        const tc = (py + 0.5) / size * 2 - 1;
        for (let px = 0; px < size; px++) {
          const sc = (px + 0.5) / size * 2 - 1;
          const [dx, dy, dz] = faceDir(f, sc, tc);
          const dotb = dx * bn[0] + dy * bn[1] + dz * bn[2];
          // broad, soft galactic band
          const band = Math.exp(-dotb * dotb / (2 * 0.115 * 0.115));
          const n1 = fbm3(dx * 1.75 + 3.2, dy * 1.75 + 1.7, dz * 1.75 + 5.4, 4, seed);
          const n2 = fbm3(dx * 4.7 - 1.3, dy * 4.7 + 4.8, dz * 4.7 + 2.1, 4, seed + 31);
          const n3 = fbm3(dx * 10.5 + 8.1, dy * 10.5 - 2.2, dz * 10.5 + 3.3, 3, seed + 77);
          const dust = sstep(0.48, 0.72, fbm3(dx * 6.1 + 8.0, dy * 6.1 - 3.0, dz * 6.1 + 1.0, 4, seed + 51));
          const clouds = sstep(0.42, 0.72, n1) * (0.20 + 0.80 * band);
          const wisps = sstep(0.50, 0.74, n2) * band;
          const grain = Math.pow(Math.max(0, n3 - 0.54) * 2.1, 1.7) * (0.15 + 0.55 * band);
          // dust lanes carve dark structure through the band
          const vis = (0.78 * clouds + 0.55 * wisps + 0.32 * grain) * (1 - 0.86 * dust);
          const warm = 0.5 + 0.5 * n3;
          // cool slate with warm dust accents — deliberately no magenta
          const r = vis * (30 + 14 * warm) + band * 2.2;
          const g = vis * (35 + 8 * warm) + band * 3.6;
          const b = vis * (43 + 12 * (1 - warm)) + band * 6.4;
          const idx = (py * size + px) * 4;
          d[idx] = Math.min(255, r);
          d[idx + 1] = Math.min(255, g);
          d[idx + 2] = Math.min(255, b);
          d[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      faces.push(c);
    }
    return faces;
  }

  function drawStars(ctx, size, seed) {
    const rng = mulberry32(seed);
    ctx.globalCompositeOperation = 'lighter';
    const N = 16000;
    for (let i = 0; i < N; i++) {
      // uniform direction, 30% concentrated around the galactic band
      let dx, dy, dz;
      const u = rng() * 2 - 1, th = rng() * Math.PI * 2;
      const rr = Math.sqrt(Math.max(0, 1 - u * u));
      dx = rr * Math.cos(th); dy = u; dz = rr * Math.sin(th);
      if (i % 100 < 30) {
        const y = (rng() + rng() + rng() - 1.5) * 0.19;
        const t2 = rng() * Math.PI * 2;
        const r2 = Math.sqrt(Math.max(0, 1 - y * y));
        dx = r2 * Math.cos(t2); dy = y; dz = r2 * Math.sin(t2);
        const cb = 0.86, sb = 0.51;
        const y2 = dy * cb - dz * sb; const z2 = dy * sb + dz * cb;
        dy = y2; dz = z2;
      }
      const [face, sc, tc] = dirToFaceUV(dx, dy, dz);
      const x = (sc + 1) * 0.5 * size;
      const y = (tc + 1) * 0.5 * size;
      // magnitude distribution: a dense dusting of faint stars, rare bright ones
      const mag = Math.pow(rng(), 4.8);
      const flare = mag > 0.998;
      const K = 3300 + Math.pow(rng(), 0.85) * 8800;
      const raw = tempToRGB(K);
      const col = [raw[0] * 0.62 + 0.38, raw[1] * 0.62 + 0.38, raw[2] * 0.62 + 0.38];
      const alpha = 0.34 + 0.62 * Math.pow(mag, 0.42);
      const rad = (flare ? 1.8 + mag * 1.8 : 0.92 + mag * 1.35) * (size / 1024);
      const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(0.5, rad));
      g.addColorStop(0, `rgba(255,251,244,${Math.min(1, alpha * 1.15)})`);
      g.addColorStop(0.30, `rgba(${col[0] * 255 | 0},${col[1] * 255 | 0},${col[2] * 255 | 0},${alpha * 0.85})`);
      g.addColorStop(0.72, `rgba(${col[0] * 255 | 0},${col[1] * 255 | 0},${col[2] * 255 | 0},${alpha * 0.12})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(0.5, rad), 0, Math.PI * 2);
      ctx.fill();
      // very rare, very subtle diffraction spikes
      if (mag > 0.9994) {
        const len = 3.5 + mag * 9;
        ctx.strokeStyle = `rgba(${col[0] * 255 | 0},${col[1] * 255 | 0},${col[2] * 255 | 0},0.10)`;
        ctx.lineWidth = 0.55;
        ctx.beginPath();
        ctx.moveTo(x - len, y); ctx.lineTo(x + len, y);
        ctx.moveTo(x, y - len); ctx.lineTo(x, y + len);
        ctx.stroke();
      }
    }
  }

  function build(gl, size = 1024, seed = 1337) {
    const t0 = performance.now();
    const nebSize = 384;
    const nebFaces = generateNebula(nebSize, seed);
    const canvases = [];
    for (let f = 0; f < 6; f++) {
      const c = document.createElement('canvas');
      c.width = size; c.height = size;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(nebFaces[f], 0, 0, size, size);
      drawStars(ctx, size, seed + f * 991);
      canvases.push(c);
    }

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    for (let f = 0; f < 6; f++) {
      gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvases[f]);
    }
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
    console.log('[sky] generated in', (performance.now() - t0).toFixed(0), 'ms');
    return tex;
  }

  NS.buildSky = build;
})();
