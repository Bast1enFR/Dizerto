import React, { memo, useEffect, useRef } from 'react';
import type { AudioFrame, VisualPreset } from '../types/deezer';
import { DEFAULT_PALETTE, type Palette4 } from '../utils/colorPalette';
import { VERTEX_SHADER, buildFragmentShader } from '../visuals/shaders';
import { estimatePeriod } from '../visuals/tempo';
import { RetroEngine } from '../visuals/retro';

// Tempo et énergie mesurés, lus par l'app
export interface MusicStats {
  bpm: number;
  energy: number;
}

interface LavaLampCanvasProps {
  palette: Palette4;
  preset: VisualPreset;
  intensity: number;
  brightness: number;
  eco: boolean;
  low?: boolean;
  audioFrameRef: React.MutableRefObject<AudioFrame>;
  statsRef: React.MutableRefObject<MusicStats>;
  isPlaying: boolean;
}

const UNIFORMS = [
  'u_res', 'u_time', 'u_phase', 'u_intensity', 'u_playing',
  'u_c1', 'u_c2', 'u_c3', 'u_bg',
  'u_sub', 'u_bass', 'u_mid', 'u_high', 'u_kick', 'u_rms', 'u_beat', 'u_bands', 'u_shocks',
] as const;


type UniformName = (typeof UNIFORMS)[number];

interface Scene {
  program: WebGLProgram;
  loc: Record<UniformName, WebGLUniformLocation | null>;
}

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Unable to create WebGL2 shader');
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`Shader compile error: ${info}`);
  }
  return shader;
}

function createScene(gl: WebGL2RenderingContext, preset: VisualPreset): Scene {
  const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, buildFragmentShader(preset));
  const program = gl.createProgram();
  if (!program) throw new Error('Unable to create WebGL2 program');
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`Program link error: ${gl.getProgramInfoLog(program)}`);
  }
  const loc = {} as Scene['loc'];
  for (const name of UNIFORMS) loc[name] = gl.getUniformLocation(program, name);
  return { program, loc };
}

// Les shaders travaillent en lumière linéaire
const toLinear = (c: number) => Math.pow(Math.max(0, c), 2.2);

export const LavaLampCanvas = memo(function LavaLampCanvas({
  palette,
  preset,
  intensity,
  brightness,
  eco,
  low = false,
  audioFrameRef,
  statsRef,
  isPlaying,
}: LavaLampCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ecoRef = useRef(eco);
  const lowRef = useRef(low);

  useEffect(() => {
    ecoRef.current = eco;
    lowRef.current = low;
    window.dispatchEvent(new Event('resize'));
  }, [eco, low]);
  const targetPaletteRef = useRef<Palette4>(DEFAULT_PALETTE);
  const presetRef = useRef<VisualPreset>(preset);
  const intensityRef = useRef<number>(intensity);
  const isPlayingRef = useRef<boolean>(isPlaying);

  useEffect(() => {
    targetPaletteRef.current = palette;
  }, [palette]);

  useEffect(() => {
    presetRef.current = preset;
  }, [preset]);

  useEffect(() => {
    intensityRef.current = intensity;
  }, [intensity]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
    });
    if (!gl) return;

    // Programmes compilés à la demande, un par fond
    const scenes = new Map<VisualPreset, Scene | null>();
    const getScene = (p: VisualPreset): Scene | null => {
      if (!scenes.has(p)) {
        try {
          scenes.set(p, createScene(gl, p));
        } catch (err) {
          console.error(err);
          scenes.set(p, null);
        }
      }
      return scenes.get(p) ?? null;
    };

    // Moteur du fond Rétro, créé à la première utilisation
    let retro: RetroEngine | null | undefined;
    const getRetro = () => {
      if (retro === undefined) {
        try {
          retro = new RetroEngine(gl);
        } catch (err) {
          console.error(err);
          retro = null;
        }
      }
      return retro;
    };

    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const currentColors: Palette4 = [
      [...DEFAULT_PALETTE[0]],
      [...DEFAULT_PALETTE[1]],
      [...DEFAULT_PALETTE[2]],
      [...DEFAULT_PALETTE[3]],
    ];
    const linearColors = [new Float32Array(3), new Float32Array(3), new Float32Array(3), new Float32Array(3)];
    const smoothBands = new Float32Array(48);
    const shockArray = new Float32Array(6); // 3 * vec2(radius, power)
    const shocks = [
      { radius: 0, power: 0 },
      { radius: 0, power: 0 },
      { radius: 0, power: 0 },
    ];
    let shockCursor = 0;
    let lastShockMs = 0;

    let smoothSub = 0;
    let smoothBass = 0;
    let smoothMid = 0;
    let smoothHigh = 0;
    let smoothKick = 0;
    let smoothRms = 0;
    let smoothPlaying = 0;
    let phase = 0;
    let shownPreset: VisualPreset = presetRef.current;
    let fadeFrom: VisualPreset | null = null;
    let fade = 1;
    let lastTime = performance.now();
    let animId = 0;

    const resize = () => {
      const dpr = lowRef.current ? 0.5 : ecoRef.current ? 0.75 : Math.min(window.devicePixelRatio || 1, 1.75);
      const w = Math.max(1, Math.floor(window.innerWidth * dpr));
      const h = Math.max(1, Math.floor(window.innerHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
    };

    resize();
    window.addEventListener('resize', resize);

    const onsets: number[] = [];
    let prevKick = 0;
    let lastOnset = -1e9;
    let period = 0;
    let energy = 0;

    const frameLoop = (now: number) => {
      // Économie : 30 images par seconde, PC peu puissant : 20
      const minGap = lowRef.current ? 49 : ecoRef.current ? 31 : 0;
      if (minGap && now - lastTime < minGap) {
        animId = requestAnimationFrame(frameLoop);
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const target = targetPaletteRef.current;
      const colorRate = 1 - Math.exp(-dt * 1.8);
      for (let i = 0; i < 4; i++) {
        for (let c = 0; c < 3; c++) {
          currentColors[i][c] += (target[i][c] - currentColors[i][c]) * colorRate;
          linearColors[i][c] = toLinear(currentColors[i][c]);
        }
      }

      // Enveloppes rapides en attaque, plus lentes en relâche
      const raw = audioFrameRef.current;
      const attack = 1 - Math.exp(-dt * 58);
      const release = 1 - Math.exp(-dt * 11.5);
      const lerpEnv = (cur: number, nxt: number) =>
        cur + (nxt - cur) * (nxt > cur ? attack : release);

      smoothSub = lerpEnv(smoothSub, raw.sub);
      smoothBass = lerpEnv(smoothBass, raw.bass);
      smoothMid = lerpEnv(smoothMid, raw.mid);
      smoothHigh = lerpEnv(smoothHigh, raw.high);
      smoothKick = lerpEnv(smoothKick, raw.kick);
      smoothRms = lerpEnv(smoothRms, raw.rms);
      smoothPlaying += ((isPlayingRef.current ? 1 : 0) - smoothPlaying) * (1 - Math.exp(-dt * 3.5));

      for (let i = 0; i < 48; i++) {
        smoothBands[i] = lerpEnv(smoothBands[i], raw.bands[i] ?? 0);
      }

      const react = intensityRef.current;

      // Tempo : un battement prédit entre les kicks détectés
      if (raw.kick > 0.5 && prevKick <= 0.5 && now - lastOnset > 250) {
        onsets.push(now);
        if (onsets.length > 16) onsets.shift();
        lastOnset = now;
        period = estimatePeriod(onsets);
      }
      prevKick = raw.kick;
      const tempoActive = period > 0 && now - lastOnset < period * 8;
      const beat = tempoActive ? Math.exp(-(((now - lastOnset) % period) / 1000) * 9) : 0;
      // Densité de kicks sur ~6 s : le volume est déjà normalisé, il ne dit rien de l'ambiance
      energy += (raw.kick - energy) * (1 - Math.exp(-dt / 6));
      statsRef.current.bpm = tempoActive ? Math.round(60000 / period) : 0;
      statsRef.current.energy = energy;

      // Onde de choc sur chaque kick
      if (raw.kick > 0.38 && now - lastShockMs > 135) {
        shocks[shockCursor].radius = 0.02;
        shocks[shockCursor].power = Math.min(1.4, raw.kick * react);
        shockCursor = (shockCursor + 1) % 3;
        lastShockMs = now;
      }

      for (let i = 0; i < 3; i++) {
        const s = shocks[i];
        if (s.power > 0.004) {
          s.radius += dt * (1.45 + s.power * 0.6);
          s.power *= Math.exp(-dt * 2.4);
        } else {
          s.power = 0;
        }
        shockArray[i * 2] = s.radius;
        shockArray[i * 2 + 1] = s.power;
      }

      // Variables CSS du battement, sans rendu React
      const rootStyle = document.documentElement.style;
      rootStyle.setProperty('--beat-kick', Math.min(1.5, smoothKick * react).toFixed(3));
      rootStyle.setProperty('--beat-bass', Math.min(1.5, smoothBass * react).toFixed(3));

      const speed = 0.36 + smoothPlaying * 0.24 + (smoothBass * 1.7 + smoothKick * 2.4) * react;
      phase += dt * speed;

      if (presetRef.current !== shownPreset) {
        fadeFrom = shownPreset;
        shownPreset = presetRef.current;
        fade = 0;
      }
      fade = Math.min(1, fade + dt / 0.9);

      const drawScene = (scene: Scene | null) => {
        if (!scene) return;
        const { loc } = scene;
        gl.useProgram(scene.program);
        gl.bindVertexArray(vao);
        gl.uniform2f(loc.u_res, canvas.width, canvas.height);
        gl.uniform1f(loc.u_time, now / 1000);
        gl.uniform1f(loc.u_phase, phase);
        gl.uniform1f(loc.u_intensity, react);
        gl.uniform1f(loc.u_playing, smoothPlaying);

        gl.uniform3fv(loc.u_c1, linearColors[0]);
        gl.uniform3fv(loc.u_c2, linearColors[1]);
        gl.uniform3fv(loc.u_c3, linearColors[2]);
        gl.uniform3fv(loc.u_bg, linearColors[3]);

        gl.uniform1f(loc.u_sub, smoothSub);
        gl.uniform1f(loc.u_bass, smoothBass);
        gl.uniform1f(loc.u_mid, smoothMid);
        gl.uniform1f(loc.u_high, smoothHigh);
        gl.uniform1f(loc.u_kick, smoothKick);
        gl.uniform1f(loc.u_rms, smoothRms);
        gl.uniform1f(loc.u_beat, beat);
        gl.uniform1fv(loc.u_bands, smoothBands);
        gl.uniform2fv(loc.u_shocks, shockArray);
        if (scene === scenes.get('retro')) retro?.bindDisplay(scene.program);

        gl.drawArrays(gl.TRIANGLES, 0, 6);
      };

      // Fenêtre réduite : on ne dessine pas
      if (!document.hidden) {
        if (shownPreset === 'retro' || (fade < 1 && fadeFrom === 'retro')) {
          getRetro()?.step(vao, canvas.width, canvas.height, now / 1000, dt, {
            intensity: react, bass: smoothBass, kick: smoothKick, high: smoothHigh, bands: smoothBands,
          });
        }
        const next = getScene(shownPreset) ?? getScene('lava');
        if (fade < 1 && fadeFrom) {
          // Fondu enchaîné : ancien fond, puis nouveau par-dessus en transparence
          gl.disable(gl.BLEND);
          drawScene(getScene(fadeFrom));
          const a = fade * fade * (3 - 2 * fade);
          gl.enable(gl.BLEND);
          gl.blendColor(0, 0, 0, a);
          gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
          drawScene(next);
          gl.disable(gl.BLEND);
        } else {
          drawScene(next);
        }
      }
      animId = requestAnimationFrame(frameLoop);
    };

    animId = requestAnimationFrame(frameLoop);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      gl.deleteBuffer(vbo);
      gl.deleteVertexArray(vao);
      for (const s of scenes.values()) if (s) gl.deleteProgram(s.program);
      retro?.dispose();
    };
  }, [audioFrameRef, statsRef]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100vh',
        zIndex: 0,
        display: 'block',
        pointerEvents: 'none',
        filter: brightness < 0.999 ? `brightness(${brightness})` : undefined,
      }}
    />
  );
});
