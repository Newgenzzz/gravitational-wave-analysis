/* Black Hole Merger Simulation — WebGL2 renderer */
(function () {
  'use strict';
  const NS = (typeof window !== 'undefined' ? (window.BH = window.BH || {}) : (globalThis.BH = globalThis.BH || {}));

  function compile(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      console.error('Shader compile error:\n' + log + '\n' + src.split('\n').map((l, i) => (i + 1) + ': ' + l).join('\n'));
      throw new Error('Shader compile failed: ' + log);
    }
    return sh;
  }
  function program(gl, vs, fs, name) {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error('Program link failed (' + name + '): ' + gl.getProgramInfoLog(p));
    }
    p._u = new Map();
    p._name = name;
    return p;
  }
  function loc(gl, p, n) {
    if (!p._u.has(n)) p._u.set(n, gl.getUniformLocation(p, n));
    return p._u.get(n);
  }

  // tileable fbm noise texture
  function buildNoise(gl, size) {
    function hash(ix, iy, seed) {
      let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 69069);
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    }
    const fade = t => t * t * (3 - 2 * t);
    function pnoise(x, y, period, seed) {
      const xi = Math.floor(x), yi = Math.floor(y);
      const xf = x - xi, yf = y - yi;
      const x0 = ((xi % period) + period) % period, y0 = ((yi % period) + period) % period;
      const x1 = (x0 + 1) % period, y1 = (y0 + 1) % period;
      const u = fade(xf), v = fade(yf);
      const a = hash(x0, y0, seed), b = hash(x1, y0, seed);
      const c = hash(x0, y1, seed), d = hash(x1, y1, seed);
      return (a + (b - a) * u) + ((c + (d - c) * u) - (a + (b - a) * u)) * v;
    }
    function fbm(x, y, period, oct, seed) {
      let s = 0, a = 0.5, n = 0, p = period, f = 1;
      for (let i = 0; i < oct; i++) {
        s += a * pnoise(x * f, y * f, p, seed + i * 113);
        n += a; a *= 0.5; f *= 2; p *= 2;
      }
      return s / n;
    }
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size, v = y / size;
        const r = fbm(u * 14, v * 14, 14, 4, 11);
        const g = fbm(u * 22 + 0.31, v * 22 + 0.77, 22, 4, 47);
        const b = fbm(u * 9 + 0.5, v * 9 + 0.2, 9, 3, 83);
        const idx = (y * size + x) * 4;
        data[idx] = r * 255;
        data[idx + 1] = g * 255;
        data[idx + 2] = b * 255;
        data[idx + 3] = 255;
      }
    }
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    return tex;
  }

  class Renderer {
    constructor(canvas) {
      const gl = canvas.getContext('webgl2', {
        alpha: false, antialias: false, depth: false, stencil: false,
        powerPreference: 'high-performance', preserveDrawingBuffer: false
      });
      if (!gl) throw new Error('WebGL2 is not available');
      this.gl = gl;
      this.canvas = canvas;
      this.floatOK = !!gl.getExtension('EXT_color_buffer_float');
      this.hdrFormat = this.floatOK ? gl.RGBA16F : gl.RGBA8;
      this.hdrType = this.floatOK ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;

      const S = NS.shaders;
      this.pScene = program(gl, S.VS_FULL, S.SCENE, 'scene');
      this.pBright = program(gl, S.VS_FULL, S.BRIGHT, 'bright');
      this.pBlur = program(gl, S.VS_FULL, S.BLUR, 'blur');
      this.pDown = program(gl, S.VS_FULL, S.DOWNSAMPLE, 'down');
      this.pComp = program(gl, S.VS_FULL, S.COMPOSITE, 'comp');
      this.pFxaa = program(gl, S.VS_FULL, S.FXAA, 'fxaa');

      this.vao = gl.createVertexArray();
      gl.bindVertexArray(this.vao);

      this.noise = buildNoise(gl, 512);
      this.sky = NS.buildSky(gl, 1024, 20261120);

      this.targets = null;
      this.internalScale = 0.7;
      this.cssW = 0; this.cssH = 0; this.dpr = 1;
      this._createTargets(1280, 720);
    }

    setViewportSize(cssW, cssH, dpr, scale) {
      const gl = this.gl;
      const cw = Math.max(320, Math.round(cssW * dpr));
      const ch = Math.max(200, Math.round(cssH * dpr));
      if (this.canvas.width !== cw || this.canvas.height !== ch) {
        this.canvas.width = cw;
        this.canvas.height = ch;
      }
      this.cssW = cssW; this.cssH = cssH; this.dpr = dpr;
      const iw = Math.max(320, Math.round(cw * scale));
      const ih = Math.max(200, Math.round(ch * scale));
      if (!this.targets || this.targets.iw !== iw || this.targets.ih !== ih) {
        this._createTargets(iw, ih);
      }
      this.internalScale = scale;
      this.gl.viewport(0, 0, cw, ch);
    }

    _makeTex(w, h, hdr, withMips) {
      const gl = this.gl;
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      const fmt = hdr ? this.hdrFormat : gl.RGBA8;
      const type = hdr ? this.hdrType : gl.UNSIGNED_BYTE;
      gl.texImage2D(gl.TEXTURE_2D, 0, fmt, w, h, 0, gl.RGBA, type, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindTexture(gl.TEXTURE_2D, null);
      return t;
    }
    _makeTarget(w, h, hdr) {
      const gl = this.gl;
      const tex = this._makeTex(w, h, hdr);
      const fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      if (status !== gl.FRAMEBUFFER_COMPLETE) console.warn('FBO incomplete', status, w, h, hdr);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return { fb, tex, w, h };
    }
    _freeTarget(t) {
      if (!t) return;
      this.gl.deleteFramebuffer(t.fb);
      this.gl.deleteTexture(t.tex);
    }
    _createTargets(iw, ih) {
      if (this.targets) {
        const t = this.targets;
        [t.scene, t.halfA, t.halfB, t.quarterA, t.quarterB, t.ldr].forEach(x => this._freeTarget(x));
      }
      const hw = Math.max(1, Math.round(iw / 2)), hh = Math.max(1, Math.round(ih / 2));
      const qw = Math.max(1, Math.round(iw / 4)), qh = Math.max(1, Math.round(ih / 4));
      this.targets = {
        iw, ih, hw, hh, qw, qh,
        scene: this._makeTarget(iw, ih, true),
        halfA: this._makeTarget(hw, hh, true),
        halfB: this._makeTarget(hw, hh, true),
        quarterA: this._makeTarget(qw, qh, true),
        quarterB: this._makeTarget(qw, qh, true),
        ldr: this._makeTarget(iw, ih, false)
      };
    }

    _draw() { this.gl.drawArrays(this.gl.TRIANGLES, 0, 3); }

    _pass(prog, target, set) {
      const gl = this.gl;
      gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fb : null);
      gl.viewport(0, 0, target ? target.w : this.canvas.width, target ? target.h : this.canvas.height);
      gl.useProgram(prog);
      set(prog);
      this._draw();
    }

    _tex(unit, tex) {
      const gl = this.gl;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
    }
    _texCube(unit, tex) {
      const gl = this.gl;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, tex);
    }

    render(p) {
      const gl = this.gl, t = this.targets;
      const ps = this.pScene;

      // ---- scene ----
      this._pass(ps, t.scene, (prog) => {
        gl.uniform2f(loc(gl, prog, 'uRes'), t.iw, t.ih);
        gl.uniform3fv(loc(gl, prog, 'uCamPos'), p.cam.pos);
        gl.uniform3fv(loc(gl, prog, 'uCamFwd'), p.cam.fwd);
        gl.uniform3fv(loc(gl, prog, 'uCamRight'), p.cam.right);
        gl.uniform3fv(loc(gl, prog, 'uCamUp'), p.cam.up);
        gl.uniform1f(loc(gl, prog, 'uTanHalfFov'), p.cam.tanHalfFov);
        gl.uniform3fv(loc(gl, prog, 'uP1'), p.bh.p1);
        gl.uniform3fv(loc(gl, prog, 'uP2'), p.bh.p2);
        gl.uniform1f(loc(gl, prog, 'uRs1'), p.bh.rs1);
        gl.uniform1f(loc(gl, prog, 'uRs2'), p.bh.rs2);
        gl.uniform4fv(loc(gl, prog, 'uDisk1'), p.bh.disk1);
        gl.uniform4fv(loc(gl, prog, 'uDisk2'), p.bh.disk2);
        gl.uniform1f(loc(gl, prog, 'uRemActive'), p.bh.remActive);
        gl.uniform1f(loc(gl, prog, 'uRemRs'), p.bh.remRs);
        gl.uniform4fv(loc(gl, prog, 'uRemDisk'), p.bh.remDisk);
        gl.uniform3fv(loc(gl, prog, 'uRemPos'), p.bh.remPos || [0, 0, 0]);
        gl.uniform1f(loc(gl, prog, 'uTime'), p.time);
        gl.uniform1f(loc(gl, prog, 'uLensing'), p.lensing);
        gl.uniform1f(loc(gl, prog, 'uMaxStepsF'), p.maxSteps);
        gl.uniform1f(loc(gl, prog, 'uStepK'), p.stepK);
        gl.uniform1f(loc(gl, prog, 'uDiskSpin'), p.diskSpin);
        gl.uniform1f(loc(gl, prog, 'uGW'), p.gw || 0);
        gl.uniform1f(loc(gl, prog, 'uGWPhase'), p.gwPhase || 0);
        this._texCube(1, this.sky);
        gl.uniform1i(loc(gl, prog, 'uSky'), 1);
        this._tex(0, this.noise);
        gl.uniform1i(loc(gl, prog, 'uNoise'), 0);
      });

      // ---- bloom prefilter ----
      this._pass(this.pBright, t.halfA, (prog) => {
        this._tex(0, t.scene.tex);
        gl.uniform1i(loc(gl, prog, 'uTex'), 0);
        gl.uniform2f(loc(gl, prog, 'uTexel'), 1 / t.iw, 1 / t.ih);
        gl.uniform1f(loc(gl, prog, 'uThreshold'), 0.95);
      });
      // ---- half blur ----
      this._pass(this.pBlur, t.halfB, (prog) => {
        this._tex(0, t.halfA.tex);
        gl.uniform1i(loc(gl, prog, 'uTex'), 0);
        gl.uniform2f(loc(gl, prog, 'uDir'), 1.15 / t.hw, 0);
      });
      this._pass(this.pBlur, t.halfA, (prog) => {
        this._tex(0, t.halfB.tex);
        gl.uniform1i(loc(gl, prog, 'uTex'), 0);
        gl.uniform2f(loc(gl, prog, 'uDir'), 0, 1.15 / t.hh);
      });
      // ---- quarter ----
      this._pass(this.pDown, t.quarterA, (prog) => {
        this._tex(0, t.halfA.tex);
        gl.uniform1i(loc(gl, prog, 'uTex'), 0);
        gl.uniform2f(loc(gl, prog, 'uTexel'), 1 / t.hw, 1 / t.hh);
      });
      this._pass(this.pBlur, t.quarterB, (prog) => {
        this._tex(0, t.quarterA.tex);
        gl.uniform1i(loc(gl, prog, 'uTex'), 0);
        gl.uniform2f(loc(gl, prog, 'uDir'), 1.6 / t.qw, 0);
      });
      this._pass(this.pBlur, t.quarterA, (prog) => {
        this._tex(0, t.quarterB.tex);
        gl.uniform1i(loc(gl, prog, 'uTex'), 0);
        gl.uniform2f(loc(gl, prog, 'uDir'), 0, 1.6 / t.qh);
      });
      // ---- composite ----
      this._pass(this.pComp, t.ldr, (prog) => {
        this._tex(0, t.scene.tex);
        gl.uniform1i(loc(gl, prog, 'uScene'), 0);
        this._tex(1, t.halfA.tex);
        gl.uniform1i(loc(gl, prog, 'uBloom1'), 1);
        this._tex(2, t.quarterA.tex);
        gl.uniform1i(loc(gl, prog, 'uBloom2'), 2);
        gl.uniform1f(loc(gl, prog, 'uExposure'), p.exposure);
        gl.uniform1f(loc(gl, prog, 'uBloom'), p.bloom);
        gl.uniform1f(loc(gl, prog, 'uFlash'), p.flash);
        gl.uniform1f(loc(gl, prog, 'uTime'), p.time);
        gl.uniform1f(loc(gl, prog, 'uVignette'), p.vignette);
        gl.uniform2f(loc(gl, prog, 'uRes'), t.iw, t.ih);
      });
      // ---- fxaa + upscale to canvas ----
      this._pass(this.pFxaa, null, (prog) => {
        this._tex(0, t.ldr.tex);
        gl.uniform1i(loc(gl, prog, 'uTex'), 0);
        gl.uniform2f(loc(gl, prog, 'uTexel'), 1 / t.iw, 1 / t.ih);
      });

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    dispose() {
      // best effort
      const gl = this.gl;
      if (this.targets) {
        const t = this.targets;
        [t.scene, t.halfA, t.halfB, t.quarterA, t.quarterB, t.ldr].forEach(x => this._freeTarget(x));
      }
      gl.deleteTexture(this.sky);
      gl.deleteTexture(this.noise);
    }
  }

  NS.Renderer = Renderer;
})();
