// Fond « Rétro » façon visus des années 2000 : l'image précédente est reprise et déformée,
// des formes liées au son sont dessinées par-dessus, puis une palette tournante colore le tout.
import { VERTEX_SHADER } from './shaders';

const FEEDBACK_SHADER = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform sampler2D u_prev;
uniform vec2 u_res;
uniform float u_time;
uniform float u_intensity;
uniform float u_bass;
uniform float u_kick;
uniform float u_high;
uniform float u_bands[48];
uniform int u_motion;
uniform vec4 u_m;
uniform int u_ink1;
uniform int u_ink2;
uniform vec4 u_i;
uniform int u_mirror;
uniform float u_decay;

#define PI 3.14159265359
#define TAU 6.28318530718

float band(float t) {
  float idx = clamp(t, 0.0, 1.0) * 47.0;
  int i0 = int(floor(idx));
  return mix(u_bands[i0], u_bands[min(i0 + 1, 47)], fract(idx));
}
vec2 rot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }

// Déformation de l'image précédente
vec2 motion(vec2 p) {
  float r = length(p);
  float a = atan(p.y, p.x);
  float z = 1.0 + u_m.y + u_kick * 0.025 * u_intensity;
  if (u_motion == 0) return rot(p, u_m.x) / z;                                   // zoom + rotation
  if (u_motion == 1) return rot(p, u_m.x * 3.0 * (1.0 - min(r, 1.0))) / z;        // tourbillon
  if (u_motion == 2) return rot(p, u_m.x * 2.0 * sin(r * u_m.z * 12.0)) / z;      // anneaux qui tournent
  if (u_motion == 3) return p / vec2(1.0 + u_m.x, 1.0 + u_m.y);                   // étirement
  if (u_motion == 4) return p / (1.0 + u_m.y * (0.6 + 0.6 * sin(a * u_m.z + u_time))); // étoile
  if (u_motion == 5) return p - vec2(u_m.x, u_m.y) * 0.5;                         // défilement
  return rot(p, u_m.x * 0.5) / z;
}

float ink(int kind, vec2 p) {
  float react = u_intensity;
  float r = length(p);
  float a = atan(p.y, p.x);
  if (kind == 1) {
    // Spectre en cercle
    float a01 = abs(a) / PI;
    float sh = u_i.x * (1.0 + band(a01 * 0.8 + 0.02) * 0.9 * react);
    return exp(-abs(r - sh) / 0.006);
  }
  if (kind == 2) {
    // Ligne de spectre qui traverse l'écran
    float x01 = clamp(abs(p.x) / 1.6, 0.0, 1.0);
    float y = u_i.y + (band(x01 * 0.85) - 0.3) * 0.6 * react * (p.x < 0.0 ? 1.0 : -1.0);
    return exp(-abs(p.y - y) / 0.006);
  }
  if (kind == 3) {
    // Gribouillis : points qui courent, leurs traces dessinent les formes
    float v = 0.0;
    for (int k = 0; k < 4; k++) {
      float fk = float(k);
      vec2 c = vec2(sin(u_time * (0.9 + fk * 0.37) * u_i.z + fk * 2.1), cos(u_time * (1.3 + fk * 0.23) * u_i.z + fk * 1.3))
             * (0.35 + 0.35 * u_bass * react + 0.1 * fk);
      v = max(v, exp(-length(p - c) * 90.0));
    }
    return v;
  }
  if (kind == 4) {
    // Grille de points qui s'allume sur les kicks
    vec2 g = fract(p * u_i.w) - 0.5;
    return smoothstep(0.12, 0.05, length(g)) * min(1.0, u_kick * 1.4 * react);
  }
  if (kind == 5) {
    // Rayons sur les kicks
    float n = floor(5.0 + u_i.w);
    float d = abs(fract(a / TAU * n + u_time * 0.05) - 0.5) * r;
    return exp(-d * 260.0) * smoothstep(0.05, 0.2, r) * min(1.0, u_kick * 1.3 * react);
  }
  return 0.0;
}

void main() {
  float aspect = u_res.x / max(u_res.y, 1.0);
  vec2 p = (v_uv - 0.5) * vec2(aspect, 1.0) * 2.0;
  vec2 q = motion(p) / vec2(aspect, 1.0) * 0.5 + 0.5;
  // Hors de l'écran : on boucle en miroir, comme les tuiles d'origine
  q = 1.0 - abs(1.0 - mod(q, 2.0));
  float prev = texture(u_prev, q).r * u_decay - 1.5 / 255.0;

  vec2 ip = p;
  if (u_mirror >= 1) ip.x = abs(ip.x);
  if (u_mirror >= 2) ip.y = abs(ip.y);
  if (u_mirror == 3) {
    float seg = TAU / 6.0;
    float ka = abs(mod(atan(ip.y, ip.x), seg) - seg * 0.5);
    ip = vec2(cos(ka), sin(ka)) * length(ip);
  }
  float v = max(ink(u_ink1, ip), ink(u_ink2, ip) * 0.85);
  fragColor = vec4(max(prev, v * (0.85 + 0.3 * u_high)), 0.0, 0.0, 1.0);
}
`;


type Vec3 = [number, number, number];
interface Look {
  motion: number;
  m: [number, number, number, number];
  ink1: number;
  ink2: number;
  i: [number, number, number, number];
  mirror: number;
  decay: number;
  pa: Vec3; pb: Vec3; pc: Vec3; pd: Vec3;
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
const v3 = (a: number, b: number): Vec3 => [rnd(a, b), rnd(a, b), rnd(a, b)];

// Un préréglage au hasard : une déformation, une ou deux formes, une symétrie, une palette
function randomLook(): Look {
  const motion = Math.floor(Math.random() * 6);
  const sign = Math.random() < 0.5 ? -1 : 1;
  const m: Look['m'] =
    motion === 3 ? [rnd(-0.02, 0.03), rnd(-0.02, 0.03), 0, 0]
    : motion === 5 ? [rnd(-0.012, 0.012), rnd(-0.012, 0.012), 0, 0]
    : [sign * rnd(0.004, 0.03), rnd(0.004, 0.03), rnd(0.5, 2.5), 0];
  if (motion === 4) m[2] = Math.floor(rnd(3, 9));
  const ink1 = pick([1, 1, 2, 3, 3]);
  const ink2 = pick([0, 0, 3, 4, 5, 1, 2].filter((k) => k !== ink1));
  return {
    motion, m, ink1, ink2,
    i: [rnd(0.18, 0.4), rnd(-0.3, 0.3), rnd(0.6, 1.6), rnd(4, 9)],
    mirror: pick([0, 1, 2, 3, 3]),
    decay: rnd(0.955, 0.985),
    pa: v3(0.45, 0.55), pb: v3(0.4, 0.55), pc: [rnd(0.6, 1.4), rnd(0.6, 1.4), rnd(0.6, 1.4)], pd: v3(0, 1),
  };
}

export class RetroEngine {
  private gl: WebGL2RenderingContext;
  private program: WebGLProgram;
  private loc: Record<string, WebGLUniformLocation | null> = {};
  private tex: WebGLTexture[] = [];
  private fbo: WebGLFramebuffer[] = [];
  private w = 0;
  private h = 0;
  private cur = 0;
  private look = randomLook();
  private palette: Look;
  private timer = 0;
  private nextChange = rnd(7, 12);
  private hue = 0;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`Retro shader: ${gl.getShaderInfoLog(s)}`);
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VERTEX_SHADER));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FEEDBACK_SHADER));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`Retro link: ${gl.getProgramInfoLog(p)}`);
    this.program = p;
    for (const n of ['u_prev', 'u_res', 'u_time', 'u_intensity', 'u_bass', 'u_kick', 'u_high', 'u_bands',
      'u_motion', 'u_m', 'u_ink1', 'u_ink2', 'u_i', 'u_mirror', 'u_decay']) {
      this.loc[n] = gl.getUniformLocation(p, n);
    }
    this.palette = structuredClone(this.look);
  }

  // Deux textures à mi-résolution qui s'échangent à chaque image
  private ensureSize(w: number, h: number) {
    if (w === this.w && h === this.h) return;
    const gl = this.gl;
    this.disposeTargets();
    for (let k = 0; k < 2; k++) {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const f = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      this.tex.push(t);
      this.fbo.push(f);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.w = w;
    this.h = h;
  }

  step(
    vao: WebGLVertexArrayObject | null,
    canvasW: number,
    canvasH: number,
    time: number,
    dt: number,
    a: { intensity: number; bass: number; kick: number; high: number; bands: Float32Array }
  ) {
    const gl = this.gl;
    this.ensureSize(Math.max(1, canvasW >> 1), Math.max(1, canvasH >> 1));

    // Nouveau préréglage au hasard, de préférence sur un gros kick
    this.timer += dt;
    if (this.timer > this.nextChange || (this.timer > 6 && a.kick > 0.85)) {
      this.look = randomLook();
      this.timer = 0;
      this.nextChange = rnd(7, 13);
    }
    // La palette glisse vers la nouvelle au lieu de sauter
    const k = 1 - Math.exp(-dt * 0.8);
    for (const key of ['pa', 'pb', 'pc', 'pd'] as const) {
      for (let c = 0; c < 3; c++) this.palette[key][c] += (this.look[key][c] - this.palette[key][c]) * k;
    }
    this.hue = (this.hue + dt * (0.03 + a.bass * 0.1)) % 1;

    const src = this.cur;
    const dst = 1 - src;
    const L = this.look;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo[dst]);
    gl.viewport(0, 0, this.w, this.h);
    gl.disable(gl.BLEND);
    gl.useProgram(this.program);
    gl.bindVertexArray(vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex[src]);
    gl.uniform1i(this.loc.u_prev, 0);
    gl.uniform2f(this.loc.u_res, this.w, this.h);
    gl.uniform1f(this.loc.u_time, time);
    gl.uniform1f(this.loc.u_intensity, a.intensity);
    gl.uniform1f(this.loc.u_bass, a.bass);
    gl.uniform1f(this.loc.u_kick, a.kick);
    gl.uniform1f(this.loc.u_high, a.high);
    gl.uniform1fv(this.loc.u_bands, a.bands);
    gl.uniform1i(this.loc.u_motion, L.motion);
    gl.uniform4fv(this.loc.u_m, L.m);
    gl.uniform1i(this.loc.u_ink1, L.ink1);
    gl.uniform1i(this.loc.u_ink2, L.ink2);
    gl.uniform4fv(this.loc.u_i, L.i);
    gl.uniform1i(this.loc.u_mirror, L.mirror);
    gl.uniform1f(this.loc.u_decay, L.decay);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvasW, canvasH);
    this.cur = dst;
  }

  // Uniformes de la partie affichage
  bindDisplay(program: WebGLProgram) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex[this.cur] ?? null);
    gl.uniform1i(gl.getUniformLocation(program, 'u_fb'), 0);
    const P = this.palette;
    gl.uniform3fv(gl.getUniformLocation(program, 'u_pa'), P.pa);
    gl.uniform3fv(gl.getUniformLocation(program, 'u_pb'), P.pb);
    gl.uniform3fv(gl.getUniformLocation(program, 'u_pc'), P.pc);
    gl.uniform3fv(gl.getUniformLocation(program, 'u_pd'), [P.pd[0] + this.hue, P.pd[1] + this.hue, P.pd[2] + this.hue]);
  }

  private disposeTargets() {
    const gl = this.gl;
    this.tex.forEach((t) => gl.deleteTexture(t));
    this.fbo.forEach((f) => gl.deleteFramebuffer(f));
    this.tex = [];
    this.fbo = [];
    this.w = this.h = 0;
  }

  dispose() {
    this.disposeTargets();
    this.gl.deleteProgram(this.program);
  }
}
