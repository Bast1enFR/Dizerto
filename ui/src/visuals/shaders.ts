import type { VisualPreset } from '../types/deezer';

export const VISUAL_PRESET_IDS: VisualPreset[] = [
  'lava', 'mesh', 'halo', 'aurora', 'dunes', 'bokeh', 'rain', 'ocean', 'synth', 'mist',
  'fireworks', 'inferno', 'storm', 'laser', 'woofer', 'retro',
];

export const VERTEX_SHADER = `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

// Palette uniforms (u_c1, u_c2, u_c3, u_bg) are uploaded in LINEAR space.
// Scenes return linear HDR colour; main() tonemaps, converts to sRGB and adds film grain.
const HEADER = `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 fragColor;

uniform vec2 u_res;
uniform float u_time;
uniform float u_phase;
uniform float u_intensity;
uniform float u_playing;

uniform vec3 u_c1;
uniform vec3 u_c2;
uniform vec3 u_c3;
uniform vec3 u_bg;

uniform float u_sub;
uniform float u_bass;
uniform float u_mid;
uniform float u_high;
uniform float u_kick;
uniform float u_rms;
uniform float u_beat;
uniform float u_bands[48];
uniform vec2 u_shocks[3];

#define PI 3.14159265359
#define TAU 6.28318530718

float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

float band(float t) {
  float idx = clamp(t, 0.0, 1.0) * 47.0;
  int i0 = int(floor(idx));
  int i1 = min(i0 + 1, 47);
  return mix(u_bands[i0], u_bands[i1], fract(idx));
}

float bandSmooth(float t) {
  return (band(t - 0.035) + band(t) * 2.0 + band(t + 0.035)) * 0.25;
}

float shoulder(float x) {
  const float a = 0.72;
  return x < a ? x : a + (1.0 - a) * (1.0 - exp(-(x - a) / (1.0 - a)));
}

// Hue-preserving highlight compression (keeps colours rich, cores glow softly to white)
vec3 tonemap(vec3 c) {
  float m = max(max(c.r, c.g), c.b);
  if (m <= 0.0) return c;
  c = mix(c, vec3(m), smoothstep(1.0, 4.0, m) * 0.55);
  m = max(max(c.r, c.g), c.b);
  return c * (shoulder(m) / m);
}
`;

const MAIN = `
void main() {
  vec2 uv = v_uv;
  float aspect = u_res.x / max(u_res.y, 1.0);
  vec2 p = (uv * 2.0 - 1.0) * vec2(aspect, 1.0);
  vec3 col = scene(p, uv);

  vec2 q = uv - 0.5;
  col *= 1.0 - dot(q, q) * 0.6;
  // Légère respiration calée sur le tempo
  col *= 1.0 + u_beat * 0.07 * u_intensity;

  col = pow(tonemap(max(col, 0.0)), vec3(1.0 / 2.2));
  float g = hash21(gl_FragCoord.xy + fract(u_time * 7.13) * 173.0) - 0.5;
  col += g * 0.022;
  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

// ---------------------------------------------------------------------------
// LAMPE A LAVE : wax blobs rising & falling in a backlit liquid
// ---------------------------------------------------------------------------
const LAVA = `
vec4 gB[7];

float lavaSDF(vec2 p, float t) {
  float d = p.y + 0.90 - 0.05 * sin(p.x * 2.1 + t * 0.55) - 0.025 * sin(p.x * 4.7 - t * 0.9);
  for (int i = 0; i < 7; i++) {
    vec4 b = gB[i];
    vec2 q = p - b.xy;
    q.y /= b.w;
    d = smin(d, length(q) - b.z, 0.26);
  }
  return d;
}

float dome(float d, float w) {
  float s = clamp(-d / w, 0.0, 1.0);
  return w * sqrt(1.0 - (1.0 - s) * (1.0 - s));
}

vec3 scene(vec2 p, vec2 uv) {
  float t = u_phase;
  float react = u_intensity;
  float aspect = u_res.x / max(u_res.y, 1.0);
  float px = 2.0 / u_res.y;
  p /= 1.0 + u_kick * 0.035 * react;

  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    float h1 = hash11(fi * 7.31 + 1.7);
    float h2 = hash11(fi * 3.17 + 5.3);
    float h3 = hash11(fi * 11.71 + 2.9);
    float arg = t * (0.16 + 0.10 * h2) + h3 * TAU;
    float cyc = 0.5 - 0.5 * cos(arg);
    float y = mix(-1.0, 0.92, cyc);
    float x = ((fi + 0.5) / 7.0 * 2.0 - 1.0) * aspect * 0.78 + (h1 - 0.5) * 0.25
            + 0.10 * sin(t * 0.23 * (0.6 + h2) + fi * 2.1);
    float bi = band(0.03 + fi * 0.09);
    float r = (0.12 + 0.09 * h3) * (1.0 + (bi * 0.30 + u_bass * 0.12 + u_kick * 0.10) * react);
    float stretch = 1.0 + 0.35 * abs(sin(arg));
    gB[i] = vec4(x, y, r, stretch);
  }

  float d = lavaSDF(p, t);
  float vgrad = smoothstep(-1.0, 1.0, p.y + 0.12 * sin(p.x * 1.4 + t * 0.2));
  vec3 wax = mix(u_c2, u_c1, vgrad);

  vec3 liquid = u_bg * 1.1;
  liquid += mix(u_c3, u_c2, 0.4) * 0.10 * smoothstep(1.1, -1.2, p.y);
  liquid += mix(u_c1, u_c3, 0.5) * 0.22 * exp(-length(vec2(p.x * 0.6, p.y + 1.25)) * 1.6);
  float glow = exp(-max(d, 0.0) * 4.5);
  liquid += wax * glow * (0.10 + (0.22 * u_bass + 0.30 * u_kick + 0.10 * u_rms) * react);
  vec3 sheenCol = mix(wax, vec3(1.0), 0.5);
  liquid += sheenCol * 0.012 * exp(-pow((p.x + aspect * 0.80) * 7.0, 2.0));
  liquid += sheenCol * 0.006 * exp(-pow((p.x - aspect * 0.86) * 10.0, 2.0));

  if (d > px * 2.0) return liquid;

  const float W = 0.18;
  const float e = 0.004;
  float h0 = dome(d, W);
  float hx = dome(lavaSDF(p + vec2(e, 0.0), t), W);
  float hy = dome(lavaSDF(p + vec2(0.0, e), t), W);
  vec3 n = normalize(vec3(-(hx - h0) / e, -(hy - h0) / e, 1.0));

  float s = clamp(-d / W, 0.0, 1.0);
  vec3 L = normalize(vec3(-0.45, 0.55, 0.70));
  vec3 Hh = normalize(L + vec3(0.0, 0.0, 1.0));
  float diff = clamp(dot(n, L), 0.0, 1.0);
  float spec = pow(max(dot(n, Hh), 0.0), 70.0);
  float sheen = pow(max(dot(n, Hh), 0.0), 10.0);
  float trans = pow(1.0 - s, 1.6);
  float under = smoothstep(0.6, -1.0, p.y);

  float energy = (0.20 * u_rms + 0.55 * u_kick + 0.15 * u_high) * react;
  vec3 waxCol = wax * (0.30 + 0.50 * diff + 0.55 * trans + 0.25 * under);
  waxCol *= 1.0 + energy * 0.45;
  waxCol += vec3(1.0, 0.97, 0.93) * (spec * (0.55 + u_high * 0.6 * react) + sheen * 0.06);

  float m = smoothstep(px, -px, d);
  return mix(liquid, waxCol, m);
}
`;

// ---------------------------------------------------------------------------
// DEGRADE APPLE : soft blurred colour fields from the album art
// ---------------------------------------------------------------------------
const MESH = `
vec3 scene(vec2 p, vec2 uv) {
  float t = u_phase * 0.55;
  float react = u_intensity;
  float aspect = u_res.x / max(u_res.y, 1.0);
  vec2 q = p;
  q += 0.20 * vec2(sin(q.y * 1.6 + t * 0.9), cos(q.x * 1.3 - t * 0.7));
  q += 0.07 * vec2(sin(q.y * 3.3 - t * 1.4), cos(q.x * 2.9 + t * 1.2)) * (1.0 + u_mid * react);

  vec3 cols[5];
  cols[0] = u_c1;
  cols[1] = u_c2;
  cols[2] = u_c3;
  cols[3] = mix(u_c1, u_c3, 0.5);
  cols[4] = mix(u_c2, u_c1, 0.35);

  vec3 acc = u_bg * 0.7;
  float wsum = 0.7;
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    float h1 = hash11(fi * 4.13 + 0.7);
    float h2 = hash11(fi * 9.71 + 3.1);
    vec2 c = vec2(sin(t * (0.21 + 0.13 * h1) + fi * 1.9) * aspect * 0.62,
                  cos(t * (0.17 + 0.11 * h2) + fi * 2.7) * 0.62);
    float bi = band(0.04 + fi * 0.16);
    float sig = (0.48 + 0.22 * h2) * (1.0 + (u_bass * 0.22 + bi * 0.18) * react);
    vec2 dd = q - c;
    float w = exp(-dot(dd, dd) / (sig * sig));
    w *= 0.8 + bi * 0.6 * react;
    acc += cols[i] * w;
    wsum += w;
  }
  vec3 col = acc / wsum;
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = max(mix(vec3(lum), col, 1.18), 0.0);
  col *= 0.60 + (0.22 * u_rms + 0.24 * u_kick) * react;
  float sweep = exp(-pow(dot(p, normalize(vec2(0.8, 0.6))) - 1.2 * sin(t * 0.35), 2.0) * 3.0);
  col += mix(u_c1, vec3(1.0), 0.3) * sweep * 0.06;
  return col;
}
`;

// ---------------------------------------------------------------------------
// HALO SPECTRAL : glowing spectrum ring around the cover + kick ripples
// ---------------------------------------------------------------------------
const HALO = `
vec3 scene(vec2 p, vec2 uv) {
  float t = u_phase;
  float react = u_intensity;
  float px = 2.0 / u_res.y;
  float r = length(p);
  float ta = smoothstep(0.0, 1.0, abs(atan(p.x, p.y)) / PI);

  vec3 col = u_bg * 0.9;
  col += u_c2 * 0.12 * exp(-r * 1.3);
  col += u_c3 * 0.05 * smoothstep(1.4, 0.0, length(p - vec2(0.0, -1.0)));

  float b1 = bandSmooth(ta * 0.9);
  float b2 = bandSmooth(0.15 + ta * 0.7);
  float pulse = (u_sub * 0.05 + u_kick * 0.05) * react;

  float R1 = 0.47 + pulse + b1 * 0.20 * react + 0.004 * sin(ta * 14.0 + t * 1.5);
  float R2 = 0.40 + pulse * 0.6 + b2 * 0.10 * react;

  vec3 ring1 = mix(u_c1, u_c3, smoothstep(0.0, 1.0, ta));
  vec3 ring2 = mix(u_c2, u_c1, 0.4);

  float d1 = r - R1;
  float d2 = r - R2;
  float w = px * 1.2;

  col += ring1 * exp(-max(d1, 0.0) * 8.0) * smoothstep(-0.02, 0.0, d1) * (0.22 + (b1 * 0.40 + u_kick * 0.30) * react);
  col += ring1 * 0.06 * smoothstep(0.0, -0.08, d1) * smoothstep(-0.25, -0.05, d1);
  col += mix(ring1, vec3(1.0), 0.35) * exp(-d1 * d1 / (w * w + 0.000012)) * (0.9 + u_kick * 0.6 * react);
  col += ring1 * exp(-abs(d1) * 38.0) * 0.45;
  col += ring2 * exp(-d2 * d2 / (w * w + 0.00001)) * (0.35 + u_high * 0.5 * react);
  col += ring2 * exp(-abs(d2) * 30.0) * 0.18;

  for (int i = 0; i < 3; i++) {
    float sp = u_shocks[i].y;
    if (sp > 0.003) {
      float ds = r - (R1 + u_shocks[i].x);
      col += mix(ring1, vec3(1.0), 0.2) * exp(-ds * ds * 900.0) * sp * 0.35;
      col += ring1 * exp(-abs(ds) * 14.0) * sp * 0.08;
    }
  }

  col = mix(col, col * 0.55, smoothstep(R2, R2 - 0.08, r));
  col += u_c1 * exp(-r * r * 10.0) * (0.05 + u_sub * 0.25 * react);
  return col;
}
`;

// ---------------------------------------------------------------------------
// AURORE BOREALE : light curtains over a starry sky & mountains
// ---------------------------------------------------------------------------
const AURORA = `
vec3 scene(vec2 p, vec2 uv) {
  float t = u_phase * 0.45;
  float react = u_intensity;
  float px = 2.0 / u_res.y;

  vec3 col = mix(u_bg * 1.5 + u_c3 * 0.025, u_bg * 0.45, smoothstep(-0.7, 1.0, p.y));

  vec2 sg = p * 60.0;
  vec2 id = floor(sg);
  vec2 f = fract(sg) - 0.5;
  float hs = hash21(id);
  if (hs > 0.968) {
    vec2 o = (hash22(id) - 0.5) * 0.55;
    float dd = length(f - o);
    float tw = 0.55 + 0.45 * sin(u_time * (0.8 + hs * 2.5) + hs * 60.0);
    float star = smoothstep(0.14, 0.0, dd) * tw;
    col += vec3(0.85, 0.9, 1.0) * star * (0.25 + u_high * 0.5 * react) * smoothstep(-0.45, 0.3, p.y);
  }

  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float x = p.x * (0.85 + fi * 0.22) + fi * 1.9;
    float base = -0.12 + fi * 0.10
      + 0.15 * sin(x * 0.85 + t * (0.55 + fi * 0.18))
      + 0.06 * sin(x * 2.2 - t * (0.9 + fi * 0.12) + fi);
    base -= (u_bass * 0.05 + u_kick * 0.03) * react;
    float y = p.y - base;
    float lower = smoothstep(-0.01, 0.035, y);
    float height = 0.40 + 0.18 * sin(x * 0.55 + t * 0.35 + fi * 1.3) + u_mid * 0.22 * react;
    float upper = exp(-max(y, 0.0) / max(height, 0.1) * 2.0);
    float fold = x * 24.0 + 6.0 * sin(x * 1.7 + t * 0.8 + fi) + 2.5 * sin(x * 3.1 + t * 1.2) + y * 3.0;
    float rays = 0.5 + 0.5 * sin(fold + fi * 4.0) * (0.6 + 0.4 * sin(x * 5.3 - t * 0.6));
    rays = mix(1.0, rays * rays, 0.55);
    float bnd = bandSmooth(0.45 + 0.4 * sin(p.x * 0.9 + fi * 1.7));
    float inten = lower * upper * rays * (0.45 + (bnd * 0.8 + u_kick * 0.35) * react);
    vec3 cLow = (i == 1) ? u_c1 : u_c3;
    vec3 cHigh = (i == 2) ? u_c1 : u_c2;
    vec3 cc = mix(cLow * 1.4, cHigh * 0.9, smoothstep(0.0, height, y));
    float edge = exp(-abs(y - 0.012) * 40.0) * lower;
    float layerFade = 1.0 - fi * 0.22;
    col += (cc * inten * 0.50 + cLow * edge * rays * (0.22 + u_kick * 0.45 * react)) * layerFade;
  }

  float m1 = -0.60 + 0.09 * sin(p.x * 1.25 + 0.5) + 0.045 * sin(p.x * 3.6 + 1.2) + 0.015 * sin(p.x * 9.3);
  float m2 = -0.76 + 0.06 * sin(p.x * 1.8 + 2.0) + 0.03 * sin(p.x * 5.1) + 0.01 * sin(p.x * 13.0);
  col = mix(col, u_bg * 0.75 + u_c3 * 0.015, smoothstep(px, -px, p.y - m1));
  col = mix(col, u_bg * 0.30, smoothstep(px, -px, p.y - m2));
  return col;
}
`;

// ---------------------------------------------------------------------------
// ONDULATIONS : layered hills dancing on the spectrum under a glowing sun
// ---------------------------------------------------------------------------
const DUNES = `
vec3 scene(vec2 p, vec2 uv) {
  float t = u_phase;
  float react = u_intensity;
  float px = 2.0 / u_res.y;

  vec3 skyTop = u_bg * 0.6;
  vec3 skyLow = u_bg + mix(u_c1, u_c2, 0.5) * 0.18;
  vec3 col = mix(skyLow, skyTop, smoothstep(-0.3, 1.0, p.y));

  vec2 sp = vec2(0.0, 0.12);
  float sd = length(p - sp);
  float sunR = 0.16 + (u_sub * 0.025 + u_kick * 0.02) * react;
  col += u_c1 * exp(-sd * 2.6) * (0.30 + (u_kick * 0.45 + u_rms * 0.25) * react);
  col = mix(col, mix(u_c1, vec3(1.0), 0.35) * 1.2, smoothstep(sunR + px, sunR - px, sd));

  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    float k = fi / 4.0;
    float speed = 0.12 + k * 0.30;
    float b0 = bandSmooth(0.06 + k * 0.62);
    float amp = (0.045 + 0.03 * k) * (1.0 + b0 * 1.5 * react);
    float y0 = 0.02 - k * 0.19
      + amp * sin(p.x * (1.3 + k * 0.7) + t * speed + fi * 1.3)
      + amp * 0.45 * sin(p.x * (3.0 + k * 1.2) - t * speed * 1.5 + fi * 2.2)
      + 0.010 * sin(p.x * 8.0 + t * speed * 2.2 + fi) * (0.4 + band(0.55 + k * 0.4) * react);
    float dd = p.y - y0;
    vec3 lc = mix(u_c2, u_c3, k);
    vec3 layer = lc * mix(0.30, 0.10, k);
    layer = mix(layer, skyLow, (1.0 - k) * 0.35);
    layer *= mix(1.0, 0.6, smoothstep(0.0, -0.35, dd));
    float rim = exp(min(dd, 0.0) * 20.0) * (0.18 + (b0 * 0.45 + u_kick * 0.25) * react);
    layer += mix(lc, u_c1, 0.5) * rim;
    col = mix(col, layer, smoothstep(px, -px, dd));
    col += mix(lc, vec3(1.0), 0.5) * exp(-dd * dd / (px * px * 2.5 + 0.000004)) * (0.20 + b0 * 0.5 * react);
  }
  return col;
}
`;

// ---------------------------------------------------------------------------
// BOKEH : out-of-focus lights drifting and pulsing with the spectrum
// ---------------------------------------------------------------------------
const BOKEH = `
vec3 scene(vec2 p, vec2 uv) {
  float t = u_phase * 0.5;
  float react = u_intensity;
  float aspect = u_res.x / max(u_res.y, 1.0);

  vec3 col = u_bg + u_c2 * 0.06 * smoothstep(1.2, -1.2, p.y);
  col += u_c1 * 0.10 * exp(-length(p - vec2(-aspect * 0.5, 0.4)) * 1.5);
  col += u_c3 * 0.08 * exp(-length(p - vec2(aspect * 0.6, -0.5)) * 1.5);

  for (int i = 0; i < 26; i++) {
    float fi = float(i);
    float h1 = hash11(fi * 1.37 + 0.1);
    float h2 = hash11(fi * 7.91 + 2.3);
    float h3 = hash11(fi * 3.33 + 7.7);
    float h4 = hash11(fi * 5.55 + 1.1);
    float r = mix(0.05, 0.22, h3 * h3);
    float bnd = band(0.03 + h4 * 0.8);
    r *= 1.0 + (bnd * 0.25 + u_kick * 0.08) * react;
    float sp = 0.03 + 0.05 * (1.0 - h3);
    vec2 c = vec2((h1 * 2.0 - 1.0) * (aspect + 0.3) + 0.15 * sin(t * 0.3 + fi),
                  mod(h2 * 2.9 + t * sp, 2.9) - 1.45);
    c.x += 0.08 * sin(t * 0.5 * (0.5 + h2) + fi * 1.7);
    float d = length(p - c);
    float blur = mix(0.012, 0.06, h3);
    float disc = smoothstep(r, r - blur, d);
    float rim = smoothstep(r - blur * 1.5, r - blur * 0.3, d) * disc;
    float halo = exp(-max(d - r, 0.0) * 9.0) * (1.0 - disc);
    vec3 bc = h1 < 0.33 ? u_c1 : (h1 < 0.66 ? u_c2 : u_c3);
    bc = mix(bc, vec3(1.0), 0.18);
    float a = mix(0.35, 0.95, 1.0 - h3) * (0.55 + (bnd * 1.6 + u_kick * 0.9) * react);
    col += bc * (disc * 0.55 + rim * 0.9 + halo * 0.18) * a;  }
  return col;
}
`;

// ---------------------------------------------------------------------------
// PLUIE SUR LA VITRE : gouttes qui glissent devant des lumières de ville floues
// ---------------------------------------------------------------------------
const RAIN = `
vec3 rainBg(vec2 p) {
  float react = u_intensity;
  vec3 col = mix(u_bg * 1.7 + u_c2 * 0.05, u_bg * 0.45, smoothstep(-1.0, 1.0, p.y));
  for (int i = 0; i < 16; i++) {
    float fi = float(i);
    float h1 = hash11(fi * 3.71 + 1.3);
    float h2 = hash11(fi * 5.37 + 2.1);
    float h3 = hash11(fi * 9.13 + 3.9);
    vec2 c = vec2((h1 * 2.0 - 1.0) * 1.9 + 0.04 * sin(u_time * 0.07 + fi), (h2 * 2.0 - 1.0) * 0.75 - 0.15);
    float r = mix(0.09, 0.26, h3);
    vec3 lc = h3 < 0.33 ? u_c1 : (h3 < 0.66 ? u_c3 : mix(u_c2, vec3(1.0, 0.75, 0.45), 0.45));
    float d = length(p - c);
    float flick = 0.8 + 0.2 * sin(u_time * (0.4 + h1) + fi * 2.0);
    col += lc * exp(-d * d / (r * r)) * 0.5 * flick * (0.75 + band(0.04 + h2 * 0.6) * 0.9 * react);
  }
  return col;
}

vec3 scene(vec2 p, vec2 uv) {
  float react = u_intensity;
  float t = u_time;
  vec3 col = rainBg(p);
  vec3 fogged = col * 0.72 + u_bg * 0.25 + mix(u_c2, vec3(1.0), 0.6) * 0.012;

  // Petites gouttes posées : apparaissent puis s'évaporent
  vec2 refr = vec2(0.0);
  float wet = 0.0;
  for (int k = 0; k < 2; k++) {
    float sc = k == 0 ? 11.0 : 19.0;
    vec2 g = p * sc + float(k) * 7.3;
    vec2 id = floor(g);
    vec2 st = fract(g) - 0.5;
    float h = hash21(id + float(k) * 13.0);
    if (h > 0.66) {
      vec2 o = (hash22(id) - 0.5) * 0.6;
      float life = fract(t * (0.03 + 0.04 * h) + h * 7.0);
      float r = mix(0.10, 0.26, hash21(id + 5.0)) * smoothstep(0.0, 0.04, life) * smoothstep(1.0, 0.55, life);
      vec2 v = st - o;
      float d = length(v);
      float m = smoothstep(r, r * 0.75, d);
      refr += v / max(r, 0.001) * m / sc * 2.2;
      wet = max(wet, m);
    }
  }

  // Gouttes qui glissent, avec leur traînée
  float trail = 0.0;
  float aspect = u_res.x / max(u_res.y, 1.0);
  for (int i = 0; i < 12; i++) {
    float fi = float(i);
    float h1 = hash11(fi * 2.17 + 0.3);
    float h2 = hash11(fi * 6.91 + 1.7);
    float speed = 0.06 + 0.10 * h2;
    float cyc = fract(t * speed + h1 * 3.0);
    float y = 1.25 - cyc * 2.6 + 0.03 * sin(t * 2.0 + fi);
    float x = (h1 * 2.0 - 1.0) * aspect * 0.95 + 0.015 * sin(p.y * 9.0 + fi * 3.0);
    vec2 v = (p - vec2(x, y)) / vec2(0.042, 0.055);
    float d = length(v);
    float m = smoothstep(1.0, 0.8, d);
    refr += v * m * 0.035;
    wet = max(wet, m);
    float above = p.y - y;
    float tw = smoothstep(0.022, 0.006, abs(p.x - x)) * smoothstep(0.0, 0.02, above) * exp(-above * 2.2);
    trail = max(trail, tw);
    float bead = smoothstep(0.35, 0.15, length(vec2((p.x - x) / 0.010, fract(above * 18.0) - 0.5)));
    float bm = bead * tw * step(0.5, hash11(floor(above * 18.0) + fi * 31.0));
    refr += vec2(p.x - x, 0.0) * bm * 2.0;
    wet = max(wet, bm);
  }

  vec3 glass = mix(fogged, col, clamp(trail * 0.85, 0.0, 1.0));
  vec3 through = rainBg(p - refr * 6.0) * 1.15;
  col = mix(glass, through, wet);
  col += mix(u_c3, vec3(1.0), 0.6) * smoothstep(0.03, 0.09, -refr.y - refr.x * 0.5) * wet * (0.10 + u_kick * 0.25 * react);
  col *= 1.0 - wet * smoothstep(0.02, 0.08, refr.y) * 0.35;
  return col;
}
`;

// ---------------------------------------------------------------------------
// OCEAN DE NUIT : lune, étoiles et reflets sur la houle
// ---------------------------------------------------------------------------
const OCEAN = `
vec3 scene(vec2 p, vec2 uv) {
  float t = u_phase * 0.6;
  float react = u_intensity;
  float px = 2.0 / u_res.y;
  float aspect = u_res.x / max(u_res.y, 1.0);
  float hz = -0.10;
  vec2 moon = vec2(aspect * 0.32, 0.42);
  vec3 moonCol = mix(u_c1, vec3(1.0, 0.96, 0.88), 0.7);
  float mr = 0.11 + u_sub * 0.01 * react;

  vec3 sky = mix(u_bg * 1.5 + u_c2 * 0.08, u_bg * 0.35, smoothstep(hz, 1.0, p.y));
  float dm = length(p - moon);
  sky += moonCol * exp(-dm * 4.5) * (0.14 + u_kick * 0.10 * react);

  vec3 col;
  if (p.y > hz) {
    col = sky;
    vec2 sg = p * 55.0;
    vec2 id = floor(sg);
    float hs = hash21(id);
    if (hs > 0.972) {
      vec2 o = (hash22(id) - 0.5) * 0.5;
      float tw = 0.5 + 0.5 * sin(u_time * (0.7 + hs * 2.0) + hs * 50.0);
      col += vec3(0.85, 0.9, 1.0) * smoothstep(0.13, 0.0, length(fract(sg) - 0.5 - o)) * tw * (0.3 + u_high * 0.5 * react);
    }
    float crater = 0.88 + 0.12 * sin((p.x - moon.x) * 60.0) * sin((p.y - moon.y) * 55.0);
    col = mix(col, moonCol * 1.6 * crater, smoothstep(mr + px, mr - px, dm));
  } else {
    float depth = hz - p.y;
    float z = 0.22 / max(depth, 0.003);
    float wx = p.x * z;
    float swell = 1.0 + u_bass * 0.6 * react;
    float a1 = wx * 1.3 + z * 2.0 - t * 1.4;
    float a2 = wx * 2.7 - z * 3.1 + t * 1.1;
    float a3 = wx * 5.3 + z * 5.7 - t * 2.3;
    float w = (sin(a1) * 0.5 + sin(a2) * 0.3 + sin(a3) * 0.2) * swell;
    float slope = (cos(a1) * 0.5 + cos(a2) * 0.3 + cos(a3) * 0.2) * swell;

    vec3 water = u_bg * 0.55 + u_c2 * 0.025;
    water += mix(u_c3, u_c2, 0.5) * 0.05 * (0.5 + 0.5 * slope);
    float dx = p.x - moon.x;
    float pathW = 0.03 + depth * 0.45;
    float path = exp(-dx * dx / (pathW * pathW));
    float glint = pow(max(0.0, sin(wx * 13.0 + w * 6.0 - t * 2.6) * sin(z * 19.0 + w * 4.0 + t * 1.7)), 7.0);
    col = water + moonCol * path * (0.03 + glint * (1.4 + u_high * 1.8 * react));
    col = mix(col, sky, exp(-depth * 22.0) * 0.85);
  }
  return col;
}
`;

// ---------------------------------------------------------------------------
// SYNTHWAVE : soleil rayé, montagnes du spectre et grille qui défile
// ---------------------------------------------------------------------------
const SYNTH = `
vec3 scene(vec2 p, vec2 uv) {
  float t = u_phase;
  float react = u_intensity;
  float px = 2.0 / u_res.y;
  float aspect = u_res.x / max(u_res.y, 1.0);
  float hz = -0.18;

  vec3 col = mix(mix(u_c1, u_c2, 0.5) * 0.35 + u_bg, u_bg * 0.4, smoothstep(hz, 1.0, p.y));

  // Soleil
  vec2 sp = vec2(0.0, 0.18);
  float sr = 0.42 + (u_sub * 0.02 + u_kick * 0.015) * react;
  float sd = length(p - sp);
  col += u_c1 * exp(-max(sd - sr, 0.0) * 4.0) * (0.25 + u_kick * 0.25 * react);
  float sy = (p.y - sp.y) / sr;
  vec3 sunCol = mix(u_c1 * 1.6, mix(u_c3, vec3(1.0, 0.85, 0.4), 0.6) * 1.6, smoothstep(-0.8, 0.9, sy));
  float stripes = sy < 0.15 ? step(0.5 + 0.45 * smoothstep(0.15, -1.0, sy), fract(sy * 7.0 - t * 0.25)) : 1.0;
  col = mix(col, sunCol, smoothstep(sr + px, sr - px, sd) * stripes);

  // Montagnes du spectre
  float mx = abs(p.x) / aspect;
  float mh = hz + 0.04 + bandSmooth(0.05 + mx * 0.8) * (0.10 + 0.22 * react) * smoothstep(0.02, 0.35, mx)
           + 0.03 * sin(p.x * 9.0) * smoothstep(0.1, 0.4, mx);
  float md = p.y - mh;
  col = mix(col, u_bg * 0.6 + u_c2 * 0.05, smoothstep(px, -px, md) * step(hz, p.y));
  col += mix(u_c2, u_c1, 0.4) * exp(-abs(md) * 140.0) * 0.6 * step(hz, p.y);

  // Grille au sol
  if (p.y < hz) {
    float depth = hz - p.y;
    float z = 0.35 / depth;
    vec2 g = vec2(p.x * z, z + t * 1.6);
    vec2 gf = abs(fract(g) - 0.5);
    vec2 gw = fwidth(g);
    float line = max(smoothstep(gw.x * 1.5, 0.0, 0.5 - gf.x), smoothstep(gw.y * 1.5, 0.0, 0.5 - gf.y));
    float fade = smoothstep(0.0, 0.25, depth);
    col = u_bg * 0.35 + mix(u_c2, u_c1, 0.3) * 0.04 * fade;
    col += mix(u_c2, u_c1, 0.35) * line * fade * (0.9 + (u_kick * 0.9 + u_bass * 0.4) * react);
    col += mix(u_c1, u_c2, 0.5) * exp(-depth * 18.0) * 0.5;
  }
  return col;
}
`;

// ---------------------------------------------------------------------------
// BRUME : nappes de brouillard lentes, discret pour le bureau
// ---------------------------------------------------------------------------
const MIST = `
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}

float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    s += a * vnoise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p;
    a *= 0.5;
  }
  return s;
}

vec3 scene(vec2 p, vec2 uv) {
  float t = u_time * 0.035 + u_phase * 0.02;
  float react = u_intensity;
  vec3 col = mix(u_bg * 1.3 + u_c2 * 0.04, u_bg * 0.6, smoothstep(-1.0, 1.0, p.y));
  float f1 = fbm(p * 1.1 + vec2(t * 1.3, t * 0.4));
  float f2 = fbm(p * 1.7 - vec2(t * 0.9, -t * 0.6) + f1 * 1.5);
  col += mix(u_c2, u_c3, f1) * smoothstep(0.25, 0.9, f2) * 0.13;
  col += mix(u_c1, vec3(1.0), 0.3) * smoothstep(0.55, 0.95, f1 * f2 * 1.6) * 0.07;
  col *= 1.0 + u_rms * 0.15 * react;
  return col;
}
`;


// ---------------------------------------------------------------------------
// FEU D'ARTIFICE : gerbes de perles de verre lumineuses, plus nombreuses sur les basses
// ---------------------------------------------------------------------------
const FIREWORKS = `
vec3 glassLit(vec3 base, vec3 n, float thick) {
  vec3 L = normalize(vec3(-0.45, 0.55, 0.70));
  vec3 Hh = normalize(L + vec3(0.0, 0.0, 1.0));
  float diff = clamp(dot(n, L), 0.0, 1.0);
  float spec = pow(max(dot(n, Hh), 0.0), 70.0);
  float sheen = pow(max(dot(n, Hh), 0.0), 10.0);
  vec3 c = base * (0.30 + 0.50 * diff + 0.55 * pow(1.0 - thick, 1.6));
  return c + vec3(1.0, 0.97, 0.93) * (spec * (0.55 + u_high * 0.6 * u_intensity) + sheen * 0.06);
}
vec3 liquidBg(vec2 p) {
  vec3 c = u_bg * 1.1 + mix(u_c3, u_c2, 0.4) * 0.10 * smoothstep(1.1, -1.2, p.y);
  return c + mix(u_c1, u_c3, 0.5) * 0.18 * exp(-length(vec2(p.x * 0.6, p.y + 1.25)) * 1.6);
}
vec3 scene(vec2 p, vec2 uv) {
  float react = u_intensity;
  float aspect = u_res.x / max(u_res.y, 1.0);
  vec3 col = liquidBg(p) * 0.8;
  col += mix(u_c1, u_c2, 0.5) * u_kick * 0.05 * react;

  for (int b = 0; b < 4; b++) {
    float fb = float(b);
    float per = 2.6 + hash11(fb * 3.1) * 1.0;
    float tt = u_phase * 0.9 + fb * 1.53;
    float cyc = floor(tt / per);
    float age = fract(tt / per) * per;
    float seed = fb * 17.0 + cyc * 3.7;
    vec2 center = vec2((hash11(seed) * 2.0 - 1.0) * aspect * 0.7, 0.05 + hash11(seed + 1.3) * 0.55);
    float hc = hash11(seed + 2.1);
    vec3 bc = hc < 0.33 ? u_c1 : (hc < 0.66 ? u_c2 : u_c3);
    bc = mix(bc, vec3(1.0, 0.9, 0.75), 0.2);
    const float launch = 0.5;
    if (age < launch) {
      float k = age / launch;
      vec2 d = p - vec2(center.x, mix(-1.1, center.y, 1.0 - (1.0 - k) * (1.0 - k)));
      float tail = d.y < 0.0 && d.y > -0.25 ? exp(-abs(d.x) * 200.0) * (1.0 + d.y / 0.25) : 0.0;
      col += bc * (exp(-length(d) * 60.0) * 1.4 + tail * 0.4);
      continue;
    }
    float a = age - launch;
    float fade = pow(1.0 - clamp(a / (per - launch), 0.0, 1.0), 1.4);
    float R = (0.48 + 0.3 * hash11(seed + 4.0)) * (1.0 - exp(-a * 3.0)) * (1.0 + u_bass * 0.12 * react);
    vec2 d = p - center;
    d.y += 0.1 * a * a;
    float dl = length(d);
    // Halo de la gerbe
    col += bc * exp(-dl * 3.0) * (0.12 + 0.5 * exp(-a * 5.0)) * fade;
    // Hors de la gerbe : pas de perles à dessiner
    if (dl > R + 0.08) continue;
    float br = 0.032 * (1.0 - 0.35 * clamp(a / per, 0.0, 1.0));
    const float NS = 24.0;
    float k0 = floor(atan(d.y, d.x) / TAU * NS + 0.5);
    for (int j = -1; j <= 1; j++) {
      float fi = mod(k0 + float(j), NS);
      float ang = fi / NS * TAU + (hash11(seed + fi) - 0.5) * 0.12;
      vec2 dir = vec2(cos(ang), sin(ang));
      vec2 q = d - dir * R * (0.85 + 0.15 * hash11(seed * 1.7 + fi));
      float ql = length(q);
      float tw = 0.75 + 0.25 * sin(u_time * 20.0 + fi * 2.3);
      col += bc * exp(-ql * 30.0) * 0.4 * fade * tw * (0.8 + (u_high * 0.6 + u_kick * 0.5) * react);
      if (ql < br) {
        // Perle de verre : dôme éclairé
        vec3 n = normalize(vec3(q / br, sqrt(max(1.0 - dot(q, q) / (br * br), 0.0)) + 0.001));
        col = mix(col, glassLit(bc * 1.4, n, ql / br), smoothstep(br, br * 0.8, ql) * fade);
      }
    }
  }
  return col;
}
`;

// ---------------------------------------------------------------------------
// BRASIER : magma, des bulles en fusion qui jaillissent avec les basses (métal)
// ---------------------------------------------------------------------------
const INFERNO = `
vec3 glassLit(vec3 base, vec3 n, float thick) {
  vec3 L = normalize(vec3(-0.45, 0.55, 0.70));
  vec3 Hh = normalize(L + vec3(0.0, 0.0, 1.0));
  float diff = clamp(dot(n, L), 0.0, 1.0);
  float spec = pow(max(dot(n, Hh), 0.0), 70.0);
  float sheen = pow(max(dot(n, Hh), 0.0), 10.0);
  vec3 c = base * (0.30 + 0.50 * diff + 0.55 * pow(1.0 - thick, 1.6));
  return c + vec3(1.0, 0.97, 0.93) * (spec * (0.55 + u_high * 0.6 * u_intensity) + sheen * 0.06);
}
vec3 liquidBg(vec2 p) {
  vec3 c = u_bg * 1.1 + mix(u_c3, u_c2, 0.4) * 0.10 * smoothstep(1.1, -1.2, p.y);
  return c + mix(u_c1, u_c3, 0.5) * 0.18 * exp(-length(vec2(p.x * 0.6, p.y + 1.25)) * 1.6);
}
vec4 mB[6];
float magmaSDF(vec2 p, float t) {
  float d = p.y + 0.72 - 0.06 * sin(p.x * 3.1 + t * 1.4) - 0.04 * sin(p.x * 7.3 - t * 2.1)
          - bandSmooth(0.04 + abs(p.x) * 0.25) * 0.18 * u_intensity;
  for (int i = 0; i < 6; i++) {
    vec2 q = p - mB[i].xy;
    q.y /= mB[i].w;
    d = smin(d, length(q) - mB[i].z, 0.22);
  }
  return d;
}
float dome(float d, float w) {
  float s = clamp(-d / w, 0.0, 1.0);
  return w * sqrt(1.0 - (1.0 - s) * (1.0 - s));
}
vec3 scene(vec2 p, vec2 uv) {
  float react = u_intensity;
  float t = u_phase;
  float aspect = u_res.x / max(u_res.y, 1.0);
  float px = 2.0 / u_res.y;
  p /= 1.0 + u_kick * 0.04 * react;
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float h1 = hash11(fi * 7.31 + 1.7), h2 = hash11(fi * 3.17 + 5.3), h3 = hash11(fi * 11.71 + 2.9);
    // Jet rapide vers le haut, retombée plus lente
    float cyc = fract(t * (0.22 + 0.12 * h2) + h3);
    float y = -0.85 + 1.75 * (1.0 - (1.0 - cyc) * (1.0 - cyc)) * (1.0 - cyc * cyc * 0.9);
    float x = ((fi + 0.5) / 6.0 * 2.0 - 1.0) * aspect * 0.8 + (h1 - 0.5) * 0.3;
    float r = (0.08 + 0.07 * h3) * (1.0 + (band(0.03 + fi * 0.1) * 0.35 + u_kick * 0.15) * react);
    mB[i] = vec4(x, y, r, 1.0 + 0.5 * (1.0 - cyc));
  }
  float d = magmaSDF(p, t);
  float heat = smoothstep(0.6, -0.9, p.y);
  vec3 hot = mix(vec3(0.32, 0.025, 0.004), vec3(0.75, 0.17, 0.015), heat);
  hot = mix(hot, u_c1 * 0.6, 0.12);

  vec3 bg = u_bg * 0.6 + vec3(0.12, 0.02, 0.01) * smoothstep(0.8, -1.0, p.y);
  float glow = exp(-max(d, 0.0) * 4.0);
  bg += hot * glow * (0.10 + (0.2 * u_bass + 0.35 * u_kick) * react);
  // Braises
  for (int i = 0; i < 10; i++) {
    float fi = float(i);
    float yy = mod(hash11(fi * 4.77) * 2.4 + t * (0.3 + 0.3 * hash11(fi * 9.1)), 2.4) - 1.2;
    float xx = (hash11(fi * 1.31) * 2.0 - 1.0) * aspect + 0.1 * sin(t + fi * 2.1 + yy * 3.0);
    bg += vec3(1.6, 0.55, 0.12) * exp(-length(p - vec2(xx, yy)) * 90.0) * smoothstep(1.2, 0.0, yy);
  }
  if (d > px * 2.0) return bg;

  const float W = 0.16;
  const float e = 0.004;
  float h0 = dome(d, W);
  vec3 n = normalize(vec3(-(dome(magmaSDF(p + vec2(e, 0.0), t), W) - h0) / e,
                          -(dome(magmaSDF(p + vec2(0.0, e), t), W) - h0) / e, 1.0));
  float s = clamp(-d / W, 0.0, 1.0);
  vec3 lit = glassLit(hot, n, s);
  lit += vec3(0.9, 0.3, 0.03) * pow(1.0 - s, 3.0) * 0.35 * (1.0 + u_kick * react);
  return mix(bg, lit, smoothstep(px, -px, d));
}
`;

// ---------------------------------------------------------------------------
// ORAGE : ciel de verre fumé, éclairs sur chaque kick (rock)
// ---------------------------------------------------------------------------
const STORM = `
vec3 glassLit(vec3 base, vec3 n, float thick) {
  vec3 L = normalize(vec3(-0.45, 0.55, 0.70));
  vec3 Hh = normalize(L + vec3(0.0, 0.0, 1.0));
  float diff = clamp(dot(n, L), 0.0, 1.0);
  float spec = pow(max(dot(n, Hh), 0.0), 70.0);
  float sheen = pow(max(dot(n, Hh), 0.0), 10.0);
  vec3 c = base * (0.30 + 0.50 * diff + 0.55 * pow(1.0 - thick, 1.6));
  return c + vec3(1.0, 0.97, 0.93) * (spec * (0.55 + u_high * 0.6 * u_intensity) + sheen * 0.06);
}
vec3 liquidBg(vec2 p) {
  vec3 c = u_bg * 1.1 + mix(u_c3, u_c2, 0.4) * 0.10 * smoothstep(1.1, -1.2, p.y);
  return c + mix(u_c1, u_c3, 0.5) * 0.18 * exp(-length(vec2(p.x * 0.6, p.y + 1.25)) * 1.6);
}
float vnoise(vec2 x) {
  vec2 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec3 scene(vec2 p, vec2 uv) {
  float react = u_intensity;
  float t = u_phase;
  float aspect = u_res.x / max(u_res.y, 1.0);
  // Nuages : trois octaves seulement
  vec2 cp = p * vec2(1.1, 1.8) + vec2(t * 0.12, 0.0);
  float c = vnoise(cp) * 0.55 + vnoise(cp * 2.1 + 3.7) * 0.3 + vnoise(cp * 4.3 - t * 0.2) * 0.15;
  vec3 col = liquidBg(p) * 0.6 + mix(u_c2, u_c3, c) * 0.16 * c * smoothstep(-0.5, 0.9, p.y);
  float flash = min(1.5, u_kick * react);
  col += mix(u_c1, vec3(0.8, 0.85, 1.0), 0.6) * flash * 0.3 * c * smoothstep(-0.5, 1.0, p.y);

  // Éclair : calculé seulement pendant un flash
  if (flash > 0.02) {
    float sd = floor(u_phase * 0.9) * 3.1;
    float x0 = (hash11(sd) * 2.0 - 1.0) * aspect * 0.75;
    float bottom = -0.25 - hash11(sd + 2.0) * 0.6;
    float bx = x0 + (1.1 - p.y) * 0.2 * (hash11(sd + 5.0) - 0.5);
    float a = 0.18, f = 2.2;
    for (int i = 0; i < 4; i++) { bx += a * (vnoise(vec2(p.y * f, sd + float(i) * 7.0)) - 0.5); a *= 0.55; f *= 2.2; }
    float dd = abs(p.x - bx);
    float inside = smoothstep(bottom, bottom + 0.08, p.y);
    col += (vec3(1.6, 1.7, 2.2) * exp(-dd * 600.0) * 2.0 + mix(u_c1, vec3(0.6, 0.7, 1.0), 0.5) * exp(-dd * 24.0) * 0.4)
         * inside * flash;
  }
  // Pluie fine
  vec2 rp = vec2(p.x * 60.0 + p.y * 9.0, p.y * 4.0 + t * 8.0);
  col += mix(u_c3, vec3(0.7, 0.8, 1.0), 0.6) * step(0.96, hash21(floor(rp))) * smoothstep(0.0, 1.0, fract(rp.y)) * 0.045;
  // Collines en verre sombre, découpées par le spectre
  float ground = -0.8 + 0.05 * sin(p.x * 3.0) + 0.03 * sin(p.x * 7.0 + 1.0)
               + bandSmooth(abs(p.x) / aspect * 0.7) * 0.12 * react;
  float gd = p.y - ground;
  col = mix(col, u_bg * 0.25 + mix(u_c2, u_c1, 0.5) * 0.05, smoothstep(0.006, -0.006, gd));
  col += mix(u_c1, vec3(0.8, 0.85, 1.0), 0.5) * exp(-abs(gd) * 90.0) * (0.15 + flash * 0.5);
  return col;
}
`;

// ---------------------------------------------------------------------------
// LASER SHOW : faisceaux doux dans la brume, strobo sur les gros kicks (club)
// ---------------------------------------------------------------------------
const LASER = `
vec3 glassLit(vec3 base, vec3 n, float thick) {
  vec3 L = normalize(vec3(-0.45, 0.55, 0.70));
  vec3 Hh = normalize(L + vec3(0.0, 0.0, 1.0));
  float diff = clamp(dot(n, L), 0.0, 1.0);
  float spec = pow(max(dot(n, Hh), 0.0), 70.0);
  float sheen = pow(max(dot(n, Hh), 0.0), 10.0);
  vec3 c = base * (0.30 + 0.50 * diff + 0.55 * pow(1.0 - thick, 1.6));
  return c + vec3(1.0, 0.97, 0.93) * (spec * (0.55 + u_high * 0.6 * u_intensity) + sheen * 0.06);
}
vec3 liquidBg(vec2 p) {
  vec3 c = u_bg * 1.1 + mix(u_c3, u_c2, 0.4) * 0.10 * smoothstep(1.1, -1.2, p.y);
  return c + mix(u_c1, u_c3, 0.5) * 0.18 * exp(-length(vec2(p.x * 0.6, p.y + 1.25)) * 1.6);
}
vec3 scene(vec2 p, vec2 uv) {
  float react = u_intensity;
  float t = u_phase;
  float aspect = u_res.x / max(u_res.y, 1.0);
  vec3 col = liquidBg(p) * 0.7;
  for (int s = 0; s < 2; s++) {
    float side = s == 0 ? 1.0 : -1.0;
    vec2 o = vec2(-side * aspect * 0.6, -0.92);
    vec2 d = p - o;
    float ang = atan(d.x, d.y);
    float r = length(d);
    float fadeR = smoothstep(0.0, 0.08, r) * exp(-r * 0.4);
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      float a = side * 0.45 + (fi - 2.0) * 0.18 + 0.45 * sin(t * 0.6 + fi * 0.5 + float(s) * 2.0) * side;
      float dist = abs(ang - a) * r;
      float w = 0.005 + 0.003 * r;
      vec3 bc = i == 0 || i == 3 ? u_c1 : (i == 1 || i == 4 ? u_c2 : u_c3);
      float amp = 0.55 + (band(0.05 + fi * 0.15) * 1.3 + u_kick * 0.7) * react;
      col += mix(bc, vec3(1.0), 0.3) * 1.3 * (exp(-dist / w) + 0.07 * exp(-dist / (w * 7.0))) * amp * fadeR;
    }
    // Source : une lentille de verre qui brille
    vec2 lq = d / 0.07;
    float ll = length(lq);
    if (ll < 1.0) {
      vec3 n = normalize(vec3(lq, sqrt(1.0 - ll * ll)));
      col = mix(col, glassLit(mix(u_c1, u_c2, 0.5) * (1.0 + u_kick * react), n, ll), smoothstep(1.0, 0.85, ll));
    }
  }
  col += mix(u_c1, u_c2, 0.5) * smoothstep(0.2, -1.0, p.y) * 0.05 * (0.5 + u_bass * react);
  col += vec3(1.0) * 0.18 * pow(u_kick, 3.0) * react;
  return col;
}
`;

// ---------------------------------------------------------------------------
// CAISSON DE BASSES : membrane de verre qui pompe, ondes de choc, spectre en cercle
// ---------------------------------------------------------------------------
const WOOFER = `
vec3 glassLit(vec3 base, vec3 n, float thick) {
  vec3 L = normalize(vec3(-0.45, 0.55, 0.70));
  vec3 Hh = normalize(L + vec3(0.0, 0.0, 1.0));
  float diff = clamp(dot(n, L), 0.0, 1.0);
  float spec = pow(max(dot(n, Hh), 0.0), 70.0);
  float sheen = pow(max(dot(n, Hh), 0.0), 10.0);
  vec3 c = base * (0.30 + 0.50 * diff + 0.55 * pow(1.0 - thick, 1.6));
  return c + vec3(1.0, 0.97, 0.93) * (spec * (0.55 + u_high * 0.6 * u_intensity) + sheen * 0.06);
}
vec3 liquidBg(vec2 p) {
  vec3 c = u_bg * 1.1 + mix(u_c3, u_c2, 0.4) * 0.10 * smoothstep(1.1, -1.2, p.y);
  return c + mix(u_c1, u_c3, 0.5) * 0.18 * exp(-length(vec2(p.x * 0.6, p.y + 1.25)) * 1.6);
}
vec3 scene(vec2 p, vec2 uv) {
  float react = u_intensity;
  float pump = 1.0 + (u_sub * 0.08 + u_kick * 0.12) * react;
  vec2 q = p / pump;
  float r = length(q);
  float a = atan(q.y, q.x);
  vec3 col = liquidBg(p) * 0.8 + mix(u_c2, u_c1, 0.5) * 0.06 * exp(-r * 1.2);
  for (int i = 0; i < 3; i++) {
    vec2 s = u_shocks[i];
    col += mix(u_c1, u_c3, float(i) * 0.5) * exp(-abs(length(p) - s.x * 1.3) * 40.0) * s.y * 0.8;
  }
  // Spectre en cercle
  float ang01 = abs(a) / PI;
  float bv = bandSmooth(ang01 * 0.85 + 0.02) * 0.45 * react;
  float bar = smoothstep(0.62, 0.63, r) * smoothstep(0.64 + bv, 0.63 + bv, r);
  float seg = smoothstep(0.38, 0.28, abs(fract(a / TAU * 96.0) - 0.5));
  col += mix(u_c1, u_c2, ang01) * 1.3 * bar * seg;
  col += mix(u_c1, u_c2, ang01) * exp(-max(r - 0.63, 0.0) * 12.0) * 0.08 * step(0.6, r);
  if (r > 0.53) return col;

  // Bord en caoutchouc : tore éclairé
  float tr = (r - 0.5) / 0.03;
  vec3 tn = normalize(vec3(q / max(r, 1e-4) * tr, sqrt(max(1.0 - tr * tr, 0.0)) + 0.001));
  vec3 rim = glassLit(u_bg * 0.6 + mix(u_c2, u_c1, 0.3) * 0.25, tn, abs(tr));
  // Membrane : cône peu profond, comme du verre teinté
  float ridges = 0.06 * sin(r * 70.0) * smoothstep(0.47, 0.2, r);
  vec3 cn = normalize(vec3(q * (0.9 + ridges * 4.0), 1.0));
  vec3 cone = glassLit(mix(u_c2, u_c1, 0.3) * (0.35 + 0.3 * smoothstep(0.5, 0.15, r)), cn, 0.6);
  vec3 c = mix(cone, rim, smoothstep(0.465, 0.48, r));
  // Cache-noyau : dôme brillant qui s'allume sur les basses
  float cr = r / 0.17;
  if (cr < 1.0) {
    vec3 dn = normalize(vec3(q / 0.17, sqrt(1.0 - cr * cr)));
    vec3 cap = glassLit(mix(u_c1, vec3(1.0), 0.15) * (0.6 + 0.9 * (u_sub + u_kick) * react), dn, cr);
    c = mix(c, cap, smoothstep(1.0, 0.94, cr));
  }
  col = mix(col, c, smoothstep(0.53, 0.52, r));
  col += u_c1 * exp(-r * 4.0) * u_kick * 0.5 * react;
  return col;
}
`;

// ---------------------------------------------------------------------------
// RÉTRO : la partie affichage ; l'image elle-même est calculée par RetroEngine (retro.ts)
// ---------------------------------------------------------------------------
const RETRO = `
uniform sampler2D u_fb;
uniform vec3 u_pa;
uniform vec3 u_pb;
uniform vec3 u_pc;
uniform vec3 u_pd;
vec3 scene(vec2 p, vec2 uv) {
  float v = texture(u_fb, uv).r;
  vec3 c = u_pa + u_pb * cos(TAU * (u_pc * v + u_pd));
  c = mix(c, mix(u_c2, u_c1, v), 0.2);
  c *= smoothstep(0.0, 0.12, v);
  return pow(max(c, 0.0), vec3(2.2)) * 1.25 + u_bg * 0.3;
}
`;

const SCENES: Record<VisualPreset, string> = {
  lava: LAVA,
  mesh: MESH,
  halo: HALO,
  aurora: AURORA,
  dunes: DUNES,
  bokeh: BOKEH,
  rain: RAIN,
  ocean: OCEAN,
  synth: SYNTH,
  mist: MIST,
  fireworks: FIREWORKS,
  inferno: INFERNO,
  storm: STORM,
  laser: LASER,
  woofer: WOOFER,
  retro: RETRO,
};

// Fonds calmes ou énergiques, pour le choix automatique
export const CALM_PRESETS: VisualPreset[] = ['mesh', 'aurora', 'bokeh', 'rain', 'ocean', 'mist'];
export const ENERGETIC_PRESETS: VisualPreset[] = [
  'lava', 'halo', 'dunes', 'synth', 'fireworks', 'inferno', 'storm', 'laser', 'woofer', 'retro',
];

export function buildFragmentShader(preset: VisualPreset): string {
  return HEADER + (SCENES[preset] ?? LAVA) + MAIN;
}
