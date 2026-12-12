/**
 * Google AI-Era Energy UI Module (google-energy-ui.js)
 * Zero-dependency Web Components & Canvas/CSS engine inspired by
 * "Designing Google for the AI Era" (Designing for Intelligence).
 *
 * Components:
 *  - <energy-orb>   : Model-first / dialogue ambient energy presence
 *  - <energy-bar>   : Utility-first glowing prompt / container surface
 *  - <energy-pulse> : Compact bioluminescent waiting / micro-interaction indicator
 *
 * States: "idle" | "listening" | "thinking" | "responding"
 * Modes : "dialogue" | "utility"
 */

export const ENERGY_PALETTES = {
  blue: {
    name: 'Blue -> Periwinkle',
    primary: '#2B7FFF',
    shift: '#78A6FF',
    glow: '#B5B8FF',
    spark: '#7B61FF', // "1 + 1 = 3" additive intersection hue
  },
  red: {
    name: 'Red -> Coral Magenta',
    primary: '#FF2E3B',
    shift: '#FF4D8D',
    glow: '#FF94C2',
    spark: '#FF6B4A',
  },
  yellow: {
    name: 'Yellow -> Blush Pink',
    primary: '#FFCA0A',
    shift: '#FFB347',
    glow: '#FFC2E2',
    spark: '#FF7EA8',
  },
  green: {
    name: 'Green -> Mint Cyan',
    primary: '#0FBC5F',
    shift: '#2CE39B',
    glow: '#7EE8FA',
    spark: '#00D2FF',
  },
  platform: {
    name: '4-Color Platform',
    primary: '#2B7FFF',
    shift: '#0FBC5F',
    glow: '#FFCE0A',
    spark: '#FF4B55',
  },
  rainbow: {
    name: 'Google AI Mode Rainbow Wave',
    primary: '#4285F4',
    shift: '#34A853',
    glow: '#FBBC05',
    spark: '#EA4335',
  },
};

function hexToRgb(hex) {
  const clean = (hex || '#2B7FFF').replace('#', '').trim();
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h *= 60;
  }
  return { h, s: s * 100, l: l * 100 };
}

function hslToHex(h, s, l) {
  h = ((h % 360) + 360) % 360;
  s = Math.max(0, Math.min(100, s)) / 100;
  l = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  const toHex = (v) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Derive a hue-shifted luminous palette from any key HEX color.
 * Rotates hue into a neighboring spectrum as luminance rises (avoiding chalky tints).
 */
export function derivePaletteFromHex(hex, shiftHex) {
  const { r, g, b } = hexToRgb(hex);
  const { h, s, l } = rgbToHsl(r, g, b);
  const baseSat = Math.max(s, 72);
  const baseLum = Math.max(44, Math.min(58, l));
  if (shiftHex && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(shiftHex.trim())) {
    const cleanShift = shiftHex.trim();
    const sRgb = hexToRgb(cleanShift);
    const sHsl = rgbToHsl(sRgb.r, sRgb.g, sRgb.b);
    const deltaH = ((sHsl.h - h + 540) % 360) - 180;
    return {
      name: `Custom Shift (${hex.toUpperCase()} -> ${cleanShift.toUpperCase()})`,
      primary: hex,
      shift: cleanShift,
      glow: hslToHex(sHsl.h + 12, Math.min(98, Math.max(sHsl.s, 72)), Math.min(86, Math.max(sHsl.l + 18, 72))),
      spark: hslToHex(h + deltaH * 0.55, Math.min(100, Math.max(sHsl.s + 8, 82)), Math.min(68, Math.max(sHsl.l + 6, 56))),
    };
  }
  // Hue-shift direction tailored per spectral region
  const shiftDeg = (h >= 180 && h <= 270) ? 28 : (h < 70 ? -24 : 34);
  return {
    name: `Custom (${hex.toUpperCase()})`,
    primary: hex,
    shift: hslToHex(h + shiftDeg * 0.65, Math.min(98, baseSat + 6), Math.min(68, baseLum + 12)),
    glow: hslToHex(h + shiftDeg * 1.35, Math.min(96, baseSat + 4), Math.min(82, baseLum + 24)),
    spark: hslToHex(h - shiftDeg * 0.9, Math.min(100, baseSat + 10), Math.min(66, baseLum + 10)),
  };
}

export function resolvePalette(paletteName, keyColor, shiftColor) {
  if (paletteName === 'rainbow') {
    return ENERGY_PALETTES.rainbow;
  }
  if (keyColor && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(keyColor.trim())) {
    return derivePaletteFromHex(keyColor.trim(), shiftColor);
  }
  const base = ENERGY_PALETTES[paletteName] || ENERGY_PALETTES.blue;
  if (shiftColor && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(shiftColor.trim())) {
    return derivePaletteFromHex(base.primary, shiftColor);
  }
  return base;
}

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ============================================================================
 * 1. <energy-orb>
 *    Canvas-driven translucent luminous orb with "1 + 1 = 3" additive blending.
 *    Expresses the full conversational cadence: idle -> listening -> thinking -> responding.
 * ========================================================================== */
const BaseHTMLElement = typeof HTMLElement !== 'undefined' ? HTMLElement : class {};

export class EnergyOrb extends BaseHTMLElement {
  static get observedAttributes() {
    return ['state', 'mode', 'palette', 'key-color', 'shift-color', 'size', 'audio-level'];
  }

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._state = 'idle';
    this._mode = 'dialogue';
    this._paletteName = 'blue';
    this._keyColor = '';
    this._shiftColor = '';
    this._size = 160;
    this._audioLevel = 0;
    this._targetAudio = 0;
    this._raf = null;
    this._t = 0;
    this._lastTs = 0;
    this._respondProgress = 0;
    this._listenElapsed = 0;

    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: inline-grid;
          place-items: center;
          position: relative;
          vertical-align: middle;
          user-select: none;
        }
        canvas {
          display: block;
          width: var(--orb-size, 160px);
          height: var(--orb-size, 160px);
        }
      </style>
      <canvas aria-hidden="true"></canvas>
    `;
    this._canvas = this.shadowRoot.querySelector('canvas');
    this._ctx = this._canvas.getContext('2d');
  }

  connectedCallback() {
    this._syncAttributes();
    this._resizeCanvas();
    // 待機状態（idle）ではアニメーションループを回さず静止フレームのみ描画する
    if (this._state === 'idle') {
      this._render(0);
    } else {
      this._start();
    }
  }

  disconnectedCallback() {
    this._stop();
  }

  attributeChangedCallback(name, oldVal, newVal) {
    if (oldVal === newVal) return;
    if (name === 'state') {
      this._state = newVal || 'idle';
      if (this._state === 'responding') this._respondProgress = 0;
      if (this._state === 'listening') this._listenElapsed = 0;
      if (this._state === 'idle') {
        this._stop();
        this._render(0);
      } else {
        this._start();
      }
      return;
    } else if (name === 'mode') {
      this._mode = newVal || 'dialogue';
    } else if (name === 'palette') {
      this._paletteName = newVal || 'blue';
    } else if (name === 'key-color') {
      this._keyColor = newVal || '';
    } else if (name === 'shift-color') {
      this._shiftColor = newVal || '';
    } else if (name === 'size') {
      this._size = Math.max(48, parseInt(newVal, 10) || 160);
      this._resizeCanvas();
    } else if (name === 'audio-level') {
      this._targetAudio = Math.max(0, Math.min(1, parseFloat(newVal) || 0));
      if (this._state === 'listening' && this._targetAudio > 0.02 && !this._raf) {
        this._start();
        return;
      }
    }
    if (!this._raf) this._render(0);
  }

  setState(state) { this.setAttribute('state', state); }
  setMode(mode) { this.setAttribute('mode', mode); }
  setPalette(name) { this.removeAttribute('key-color'); this.setAttribute('palette', name); }
  setKeyColor(hex) { this.setAttribute('key-color', hex); }
  setAudioLevel(level) {
    this._targetAudio = Math.max(0, Math.min(1, Number(level) || 0));
    if (this._state === 'listening' && this._targetAudio > 0.02 && !this._raf) {
      this._start();
    }
  }

  _syncAttributes() {
    this._state = this.getAttribute('state') || 'idle';
    this._mode = this.getAttribute('mode') || 'dialogue';
    this._paletteName = this.getAttribute('palette') || 'blue';
    this._keyColor = this.getAttribute('key-color') || '';
    this._shiftColor = this.getAttribute('shift-color') || '';
    this._size = Math.max(48, parseInt(this.getAttribute('size'), 10) || 160);
    this._targetAudio = Math.max(0, Math.min(1, parseFloat(this.getAttribute('audio-level')) || 0));
  }

  _resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.style.setProperty('--orb-size', `${this._size}px`);
    this._canvas.width = Math.round(this._size * dpr);
    this._canvas.height = Math.round(this._size * dpr);
    this._ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  _start() {
    if (this._raf) cancelAnimationFrame(this._raf);
    this._lastTs = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, (now - this._lastTs) / 1000);
      this._lastTs = now;
      const shouldContinue = this._render(dt);
      if (shouldContinue) {
        this._raf = requestAnimationFrame(tick);
      } else {
        this._raf = null;
      }
    };
    this._raf = requestAnimationFrame(tick);
  }

  _stop() {
    if (this._raf) {
      cancelAnimationFrame(this._raf);
      this._raf = null;
    }
  }

  _render(dt) {
    const reduced = prefersReducedMotion();
    const speedMap = { idle: 0, listening: 1.85, thinking: 2.8, responding: 1.3 };
    const speed = (reduced || this._state === 'idle') ? 0 : (speedMap[this._state] || 0);
    this._t += dt * speed;
    this._audioLevel += (this._targetAudio - this._audioLevel) * Math.min(1, dt * 10);

    if (this._state === 'listening') {
      this._listenElapsed += dt;
    } else {
      this._listenElapsed = 0;
    }

    if (this._state === 'responding') {
      this._respondProgress = Math.min(1, this._respondProgress + dt * 0.9);
    } else {
      this._respondProgress = 0;
    }

    const ctx = this._ctx;
    const S = this._size;
    const cx = S / 2;
    const cy = S / 2;
    ctx.clearRect(0, 0, S, S);

    const pal = resolvePalette(this._paletteName, this._keyColor, this._shiftColor);
    const isUtility = this._mode === 'utility';
    const baseOpacity = isUtility ? 0.78 : 1.0;

    // Recede smoothly during responding so content stays king
    const recedeScale = this._state === 'responding'
      ? 1 - 0.34 * (1 - Math.pow(1 - this._respondProgress, 3))
      : 1;
    const recedeAlpha = this._state === 'responding'
      ? 1 - 0.58 * (1 - Math.pow(1 - this._respondProgress, 2))
      : 1;

    // 待機状態（idle）では呼吸・回転を行わず静かに静止する
    const listenPulseEnv = this._state === 'listening'
      ? Math.sin(Math.min(1, this._listenElapsed / 1.45) * Math.PI)
      : 0;
    const breath = this._state === 'idle'
      ? 1
      : this._state === 'listening'
        ? 1 + 0.14 * this._audioLevel + 0.06 * listenPulseEnv
        : this._state === 'thinking'
          ? 1.02 + 0.06 * Math.sin(this._t * 2.6)
          : 1;

    const R = S * 0.27 * breath * recedeScale;

    // 1. Soft outer ambient aura
    const auraR = R * (this._state === 'listening' ? 1.65 + 0.2 * listenPulseEnv + this._audioLevel * 0.35 : 1.65);
    const aura = ctx.createRadialGradient(cx, cy, R * 0.1, cx, cy, auraR);
    aura.addColorStop(0, this._rgba(pal.primary, 0.32 * baseOpacity * recedeAlpha));
    aura.addColorStop(0.55, this._rgba(pal.shift, 0.14 * baseOpacity * recedeAlpha));
    aura.addColorStop(1, this._rgba(pal.glow, 0));
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy, auraR, 0, Math.PI * 2);
    ctx.fill();

    // 2. Listening ripple (アクション直後のワンショット波紋、または実音声入力中のみ)
    if (this._state === 'listening' && !reduced && (this._listenElapsed < 1.45 || this._audioLevel > 0.02)) {
      const phase = this._audioLevel > 0.02
        ? (this._t * 0.65) % 1
        : Math.min(1, this._listenElapsed / 1.45);
      const ringR = R * (1.75 - phase * 0.82) + this._audioLevel * 8;
      const ringAlpha = Math.sin(phase * Math.PI) * (0.26 + 0.32 * this._audioLevel) * baseOpacity;
      ctx.strokeStyle = this._rgba(pal.glow, ringAlpha);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 3. Layered translucent lobes with "1 + 1 = 3" additive luminance ('lighter')
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const orbit = this._state === 'thinking'
      ? R * 0.36
      : this._state === 'listening'
        ? R * (0.14 + this._audioLevel * 0.14)
        : R * 0.14;

    const lobes = [
      { color: pal.primary, angle: this._t * 0.9, dist: orbit * 0.9, rad: R * 0.95, alpha: 0.72 },
      { color: pal.shift,   angle: this._t * 1.15 + 2.1, dist: orbit * 1.05, rad: R * 0.86, alpha: 0.66 },
      { color: pal.glow,    angle: -this._t * 0.85 + 4.2, dist: orbit * 0.95, rad: R * 0.78, alpha: 0.58 },
      { color: pal.spark,   angle: this._t * 1.55 + 1.05, dist: orbit * (this._state === 'thinking' ? 1.15 : 0.6), rad: R * 0.62, alpha: this._state === 'thinking' ? 0.62 : 0.34 },
    ];

    for (const lobe of lobes) {
      const lx = cx + Math.cos(lobe.angle) * lobe.dist;
      const ly = cy + Math.sin(lobe.angle) * lobe.dist;
      const grad = ctx.createRadialGradient(lx, ly, lobe.rad * 0.05, lx, ly, lobe.rad);
      const a = lobe.alpha * baseOpacity * recedeAlpha;
      grad.addColorStop(0, this._rgba(lobe.color, a));
      grad.addColorStop(0.55, this._rgba(lobe.color, a * 0.48));
      grad.addColorStop(1, this._rgba(lobe.color, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(lx, ly, lobe.rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Crisp inner luminous core (sharp leading energy point)
    const coreR = R * (this._state === 'thinking' ? 0.42 : 0.36);
    const core = ctx.createRadialGradient(cx - coreR * 0.25, cy - coreR * 0.25, 1, cx, cy, coreR);
    core.addColorStop(0, `rgba(255,255,255,${0.75 * baseOpacity * recedeAlpha})`);
    core.addColorStop(0.5, this._rgba(pal.glow, 0.35 * baseOpacity * recedeAlpha));
    core.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    if (reduced || this._state === 'idle') return false;
    if (this._state === 'listening' && this._listenElapsed >= 1.45 && this._targetAudio <= 0.02 && this._audioLevel <= 0.02) {
      return false;
    }
    if (this._state === 'responding' && this._respondProgress >= 1) {
      return false;
    }
    return true;
  }

  _rgba(hex, a) {
    const { r, g, b } = hexToRgb(hex);
    return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
  }
}

/* ============================================================================
 * 2. <energy-bar>
 *    Utility-first glowing prompt / input surface ("Content is always king").
 *    Stays calm in idle, gathers glow on listening, sweeps smoothly while thinking,
 *    and recedes the moment an answer is ready.
 * ========================================================================== */
export class EnergyBar extends BaseHTMLElement {
  static get observedAttributes() {
    return ['state', 'mode', 'palette', 'key-color', 'shift-color'];
  }

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: block;
          overflow: visible;
          --e-primary: #2B7FFF;
          --e-shift: #78A6FF;
          --e-glow: #B5B8FF;
          --e-spark: #7B61FF;
          --e-surface: #1e1f20;
          --e-border: rgba(255, 255, 255, 0.12);
          --e-radius: 9999px;
          --e-shadow: 0 2px 10px rgba(0, 0, 0, 0.14);
        }
        .wrap {
          position: relative;
          border-radius: var(--e-radius);
          padding: 1px;
          background: var(--e-border);
          box-shadow: var(--e-shadow);
          transition: box-shadow 0.55s cubic-bezier(0.22, 1, 0.36, 1),
                      background 0.55s cubic-bezier(0.22, 1, 0.36, 1);
          isolation: isolate;
        }
        /* ピルの縁に沿って柔らかく滲む光の芯（硬い二重境界を作らず blur で溶け込ませる） */
        .energy-ring {
          position: absolute;
          inset: -1.5px;
          border-radius: calc(var(--e-radius) + 1.5px);
          filter: blur(2.5px);
          opacity: 0;
          transition: opacity 0.55s cubic-bezier(0.22, 1, 0.36, 1);
          z-index: -1;
          pointer-events: none;
        }
        .ring-clip {
          position: absolute;
          inset: 0;
          border-radius: inherit;
          overflow: hidden;
        }
        /* 外側へ控えめな幅（約 14px 以内）でふっくら滲むオーラ（親コンテナの左端等で切れないサイズ） */
        .energy-halo {
          position: absolute;
          inset: -3px;
          border-radius: calc(var(--e-radius) + 3px);
          filter: blur(8px) saturate(1.24);
          opacity: 0;
          transition: opacity 0.55s cubic-bezier(0.22, 1, 0.36, 1);
          z-index: -2;
          pointer-events: none;
        }
        .halo-clip {
          position: absolute;
          inset: 0;
          border-radius: inherit;
          overflow: hidden;
        }
        /* 上辺の左側から始まり、上辺→右カーブを流れて右下で終わる光の帯（コメット） */
        .ring-comet,
        .halo-comet {
          position: absolute;
          left: 16%;
          top: -8%;
          width: 44%;
          min-width: 140px;
          max-width: 280px;
          height: 68%;
          border-radius: 9999px;
          transform: translate(-50%, -50%) rotate(0deg);
          background: linear-gradient(
            90deg,
            transparent 0%,
            color-mix(in srgb, var(--e-primary) 72%, transparent) 18%,
            var(--e-primary) 36%,
            var(--e-spark) 56%,
            var(--e-shift) 76%,
            var(--e-glow) 90%,
            transparent 100%
          );
          will-change: left, top, transform, opacity;
        }
        .inner {
          position: relative;
          border-radius: calc(var(--e-radius) - 1px);
          background: var(--e-surface);
          overflow: hidden;
        }
        .inner::after {
          content: "";
          position: absolute;
          inset: 0;
          background: linear-gradient(
            90deg,
            transparent 0%,
            color-mix(in srgb, var(--e-glow) 22%, transparent) 46%,
            color-mix(in srgb, var(--e-shift) 16%, transparent) 60%,
            transparent 100%
          );
          transform: translateX(-100%);
          opacity: 0;
          pointer-events: none;
        }

        /* Google AI Mode 準拠の虹色ウェーブ（googlize -p PATH） */
        :host([palette="rainbow"]) .ring-comet,
        :host([palette="rainbow"]) .halo-comet {
          width: 56%;
          min-width: 170px;
          max-width: 340px;
          background: linear-gradient(
            90deg,
            transparent 0%,
            rgba(66, 133, 244, 0.86) 14%,
            #4285F4 26%,
            #34A853 42%,
            #FBBC05 56%,
            #EA4335 72%,
            #A142F4 86%,
            transparent 100%
          );
        }
        :host([palette="rainbow"]) .energy-halo {
          filter: blur(10px) saturate(1.32);
        }
        :host([palette="rainbow"]) .inner::after {
          background: linear-gradient(
            90deg,
            transparent 0%,
            rgba(66, 133, 244, 0.16) 22%,
            rgba(52, 168, 83, 0.14) 40%,
            rgba(251, 188, 5, 0.14) 56%,
            rgba(234, 67, 53, 0.15) 72%,
            rgba(161, 66, 244, 0.16) 86%,
            transparent 100%
          );
        }

        /* Idle: Content is always king — 待機時は静かで落ち着いたピル面のみ（常時発光・無限ループなし） */
        :host([mode="dialogue"]) .energy-ring,
        :host([mode="utility"]) .energy-ring  { opacity: 0; animation: none; }
        :host([mode="dialogue"]) .energy-halo,
        :host([mode="utility"]) .energy-halo  { opacity: 0; animation: none; }
        :host([state="idle"]) .ring-comet,
        :host([state="idle"]) .halo-comet     { animation: none; }

        /* Listening: ゆっくり開始→右側へ加速→右の丸で大きく減速→右下へ消える 1 本の連続物理モーション（1.75s・linear 補間） */
        :host([state="listening"]) .energy-ring {
          animation: energyBarListenRing 1.75s linear forwards;
        }
        :host([state="listening"]) .energy-halo {
          animation: energyBarListenHalo 1.75s linear forwards;
        }
        :host([mode="utility"][state="listening"]) .energy-ring {
          animation: energyBarListenRingUtility 1.75s linear forwards;
        }
        :host([mode="utility"][state="listening"]) .energy-halo {
          animation: energyBarListenHaloUtility 1.75s linear forwards;
        }
        :host([state="listening"]) .ring-comet,
        :host([state="listening"]) .halo-comet {
          animation: energyEdgeSweepOnce 1.75s linear forwards;
        }

        /* Thinking: AI が実際に処理中であることを明瞭に伝える連続軌跡スイープ＋内部シマー */
        :host([state="thinking"]) .energy-ring { opacity: 0.94; }
        :host([state="thinking"]) .energy-halo { opacity: 0.72; }
        :host([mode="utility"][state="thinking"]) .energy-halo { opacity: 0.6; }
        :host([state="thinking"]) .ring-comet,
        :host([state="thinking"]) .halo-comet {
          animation: energyEdgeSweepLoop 1.85s linear infinite;
        }
        :host([state="thinking"]) .inner::after { opacity: 1; animation: sweep 1.75s cubic-bezier(0.4, 0, 0.2, 1) infinite; }

        /* Responding: 回答の準備ができた瞬間に優雅に完全退潮（recede） */
        :host([state="responding"]) .energy-ring { opacity: 0; transition: opacity 0.6s cubic-bezier(0.22, 1, 0.36, 1); }
        :host([state="responding"]) .energy-halo { opacity: 0; transition: opacity 0.6s cubic-bezier(0.22, 1, 0.36, 1); }

        /* 5% 刻み 21 点の C2 連続速度プロファイル（linear 補間によりキーフレーム間の減速・停止を完全排除） */
        @keyframes energyEdgeSweepOnce {
          0%   { left: 14.00%; top:  -6.00%; transform: translate(-50%, -50%) rotate( 0.0deg) scale(1.00, 1.00); }
          5%   { left: 15.79%; top:  -6.00%; transform: translate(-50%, -50%) rotate( 0.0deg) scale(1.00, 1.00); }
          10%  { left: 17.87%; top:  -6.00%; transform: translate(-50%, -50%) rotate( 0.0deg) scale(1.00, 1.00); }
          15%  { left: 20.84%; top:  -6.00%; transform: translate(-50%, -50%) rotate( 0.0deg) scale(1.00, 1.00); }
          20%  { left: 25.82%; top:  -6.00%; transform: translate(-50%, -50%) rotate( 0.0deg) scale(1.00, 1.00); }
          25%  { left: 34.21%; top:  -6.00%; transform: translate(-50%, -50%) rotate( 0.0deg) scale(1.00, 1.00); }
          30%  { left: 46.82%; top:  -6.00%; transform: translate(-50%, -50%) rotate( 0.0deg) scale(1.00, 1.00); }
          35%  { left: 62.79%; top:  -6.00%; transform: translate(-50%, -50%) rotate( 0.0deg) scale(1.00, 1.00); }
          40%  { left: 79.56%; top:  -6.00%; transform: translate(-50%, -50%) rotate( 0.0deg) scale(1.00, 1.00); }
          45%  { left: 93.24%; top:  -4.01%; transform: translate(-50%, -50%) rotate( 6.9deg) scale(0.91, 1.09); }
          50%  { left: 98.86%; top:  28.65%; transform: translate(-50%, -50%) rotate(24.0deg) scale(0.69, 1.31); }
          55%  { left: 99.30%; top:  62.11%; transform: translate(-50%, -50%) rotate(25.4deg) scale(0.67, 1.33); }
          60%  { left: 97.90%; top:  82.74%; transform: translate(-50%, -50%) rotate(21.1deg) scale(0.72, 1.28); }
          65%  { left: 96.12%; top:  94.70%; transform: translate(-50%, -50%) rotate(15.7deg) scale(0.80, 1.20); }
          70%  { left: 94.30%; top: 101.60%; transform: translate(-50%, -50%) rotate(10.1deg) scale(0.87, 1.13); }
          75%  { left: 92.57%; top: 105.04%; transform: translate(-50%, -50%) rotate( 4.8deg) scale(0.94, 1.06); }
          80%  { left: 91.01%; top: 106.00%; transform: translate(-50%, -50%) rotate( 0.0deg) scale(1.00, 1.00); }
          85%  { left: 88.86%; top: 106.92%; transform: translate(-50%, -50%) rotate( 0.0deg) scale(1.00, 1.00); }
          90%  { left: 87.03%; top: 107.70%; transform: translate(-50%, -50%) rotate( 0.0deg) scale(1.00, 1.00); }
          95%  { left: 85.43%; top: 108.39%; transform: translate(-50%, -50%) rotate( 0.0deg) scale(1.00, 1.00); }
          100% { left: 84.00%; top: 109.00%; transform: translate(-50%, -50%) rotate( 0.0deg) scale(1.00, 1.00); }
        }
        @keyframes energyEdgeSweepLoop {
          0%   { left: 14.00%; top:  -6.00%; opacity: 0.00; transform: translate(-50%, -50%) rotate( 0.0deg) scale(1.00, 1.00); }
          5%   { left: 15.79%; top:  -6.00%; opacity: 0.45; transform: translate(-50%, -50%) rotate( 0.0deg) scale(1.00, 1.00); }
          10%  { left: 17.87%; top:  -6.00%; opacity: 0.85; transform: translate(-50%, -50%) rotate( 0.0deg) scale(1.00, 1.00); }
          15%  { left: 20.84%; top:  -6.00%; opacity: 1.00; transform: translate(-50%, -50%) rotate( 0.0deg) scale(1.00, 1.00); }
          20%  { left: 25.82%; top:  -6.00%; opacity: 1.00; transform: translate(-50%, -50%) rotate( 0.0deg) scale(1.00, 1.00); }
          25%  { left: 34.21%; top:  -6.00%; opacity: 1.00; transform: translate(-50%, -50%) rotate( 0.0deg) scale(1.00, 1.00); }
          30%  { left: 46.82%; top:  -6.00%; opacity: 1.00; transform: translate(-50%, -50%) rotate( 0.0deg) scale(1.00, 1.00); }
          35%  { left: 62.79%; top:  -6.00%; opacity: 1.00; transform: translate(-50%, -50%) rotate( 0.0deg) scale(1.00, 1.00); }
          40%  { left: 79.56%; top:  -6.00%; opacity: 1.00; transform: translate(-50%, -50%) rotate( 0.0deg) scale(1.00, 1.00); }
          45%  { left: 93.24%; top:  -4.01%; opacity: 1.00; transform: translate(-50%, -50%) rotate( 6.9deg) scale(0.91, 1.09); }
          50%  { left: 98.86%; top:  28.65%; opacity: 0.98; transform: translate(-50%, -50%) rotate(24.0deg) scale(0.69, 1.31); }
          55%  { left: 99.30%; top:  62.11%; opacity: 0.94; transform: translate(-50%, -50%) rotate(25.4deg) scale(0.67, 1.33); }
          60%  { left: 97.90%; top:  82.74%; opacity: 0.88; transform: translate(-50%, -50%) rotate(21.1deg) scale(0.72, 1.28); }
          65%  { left: 96.12%; top:  94.70%; opacity: 0.78; transform: translate(-50%, -50%) rotate(15.7deg) scale(0.80, 1.20); }
          70%  { left: 94.30%; top: 101.60%; opacity: 0.64; transform: translate(-50%, -50%) rotate(10.1deg) scale(0.87, 1.13); }
          75%  { left: 92.57%; top: 105.04%; opacity: 0.48; transform: translate(-50%, -50%) rotate( 4.8deg) scale(0.94, 1.06); }
          80%  { left: 91.01%; top: 106.00%; opacity: 0.34; transform: translate(-50%, -50%) rotate( 0.0deg) scale(1.00, 1.00); }
          85%  { left: 88.86%; top: 106.92%; opacity: 0.22; transform: translate(-50%, -50%) rotate( 0.0deg) scale(1.00, 1.00); }
          90%  { left: 87.03%; top: 107.70%; opacity: 0.12; transform: translate(-50%, -50%) rotate( 0.0deg) scale(1.00, 1.00); }
          95%  { left: 85.43%; top: 108.39%; opacity: 0.05; transform: translate(-50%, -50%) rotate( 0.0deg) scale(1.00, 1.00); }
          100% { left: 84.00%; top: 109.00%; opacity: 0.00; transform: translate(-50%, -50%) rotate( 0.0deg) scale(1.00, 1.00); }
        }
        @keyframes energyBarListenRing {
          0%   { opacity: 0.00; }
          10%  { opacity: 0.72; }
          20%  { opacity: 0.96; }
          55%  { opacity: 0.94; }
          70%  { opacity: 0.72; }
          85%  { opacity: 0.30; }
          100% { opacity: 0.00; }
        }
        @keyframes energyBarListenRingUtility {
          0%   { opacity: 0.00; }
          10%  { opacity: 0.68; }
          20%  { opacity: 0.92; }
          55%  { opacity: 0.88; }
          70%  { opacity: 0.66; }
          85%  { opacity: 0.26; }
          100% { opacity: 0.00; }
        }
        @keyframes energyBarListenHalo {
          0%   { opacity: 0.00; }
          10%  { opacity: 0.58; }
          20%  { opacity: 0.80; }
          55%  { opacity: 0.76; }
          70%  { opacity: 0.56; }
          85%  { opacity: 0.22; }
          100% { opacity: 0.00; }
        }
        @keyframes energyBarListenHaloUtility {
          0%   { opacity: 0.00; }
          10%  { opacity: 0.48; }
          20%  { opacity: 0.68; }
          55%  { opacity: 0.64; }
          70%  { opacity: 0.46; }
          85%  { opacity: 0.18; }
          100% { opacity: 0.00; }
        }
        @keyframes sweep {
          0%   { transform: translateX(-100%); }
          100% { transform: translateX(100%); }
        }
        @media (prefers-reduced-motion: reduce) {
          .energy-ring, .energy-halo, .ring-comet, .halo-comet, .inner::after { animation: none !important; }
        }
      </style>
      <div class="wrap">
        <div class="energy-halo"><div class="halo-clip"><div class="halo-comet"></div></div></div>
        <div class="energy-ring"><div class="ring-clip"><div class="ring-comet"></div></div></div>
        <div class="inner"><slot></slot></div>
      </div>
    `;
  }

  connectedCallback() { this._applyPalette(); }
  attributeChangedCallback() { this._applyPalette(); }

  setState(state) { this.setAttribute('state', state); }
  setMode(mode) { this.setAttribute('mode', mode); }
  setPalette(name) { this.removeAttribute('key-color'); this.setAttribute('palette', name); }
  setKeyColor(hex) { this.setAttribute('key-color', hex); }

  _applyPalette() {
    const pal = resolvePalette(
      this.getAttribute('palette') || 'blue',
      this.getAttribute('key-color'),
      this.getAttribute('shift-color'),
    );
    this.style.setProperty('--e-primary', pal.primary);
    this.style.setProperty('--e-shift', pal.shift);
    this.style.setProperty('--e-glow', pal.glow);
    this.style.setProperty('--e-spark', pal.spark);
  }
}

/* ============================================================================
 * 3. <energy-pulse>
 *    Compact inline waiting / bioluminescent intersection indicator.
 *    Two translucent planes intersect with screen/plus-lighter blending to spark
 *    an unexpected luminous third hue ("1 + 1 = 3").
 * ========================================================================== */
export class EnergyPulse extends BaseHTMLElement {
  static get observedAttributes() {
    return ['state', 'palette', 'key-color', 'shift-color', 'size'];
  }

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          --p-size: 32px;
          --p-primary: #2B7FFF;
          --p-shift: #78A6FF;
          --p-spark: #7B61FF;
        }
        .stage {
          position: relative;
          width: var(--p-size);
          height: var(--p-size);
          display: grid;
          place-items: center;
          isolation: isolate;
        }
        .plane {
          position: absolute;
          width: 58%;
          height: 58%;
          border-radius: 36%;
          mix-blend-mode: screen;
          transition: opacity 0.4s ease, transform 0.4s ease;
        }
        .a {
          background: linear-gradient(135deg, var(--p-primary), var(--p-shift));
          transform: translate(-18%, -10%) rotate(12deg);
        }
        .b {
          background: linear-gradient(135deg, var(--p-spark), var(--p-shift));
          transform: translate(18%, 10%) rotate(-12deg);
        }

        /* Idle: 待機状態ではアニメーションを完全停止し、静かに静止する */
        :host([state="idle"]) .a { animation: none; opacity: 0.72; }
        :host([state="idle"]) .b { animation: none; opacity: 0.62; }

        /* Listening: アクション直後に 1 回だけ反応して静止へ戻るワンショット動作 */
        :host([state="listening"]) .a { animation: listenOnceA 1.35s cubic-bezier(0.22, 1, 0.36, 1) forwards; opacity: 0.92; }
        :host([state="listening"]) .b { animation: listenOnceB 1.35s cubic-bezier(0.22, 1, 0.36, 1) forwards; opacity: 0.86; }

        :host([state="thinking"]) .a { animation: thinkA 1.6s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite; opacity: 1; }
        :host([state="thinking"]) .b { animation: thinkB 1.6s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite; opacity: 1; }

        :host([state="responding"]) .a { transform: translate(0, 0) scale(0.75) rotate(45deg); opacity: 0.45; }
        :host([state="responding"]) .b { transform: translate(0, 0) scale(0.75) rotate(45deg); opacity: 0.35; }

        @keyframes listenOnceA {
          0%   { transform: translate(-18%, -10%) rotate(12deg) scale(1); }
          42%  { transform: translate(-4%, -2%) rotate(22deg) scale(1.1); }
          100% { transform: translate(-18%, -10%) rotate(12deg) scale(1); }
        }
        @keyframes listenOnceB {
          0%   { transform: translate(18%, 10%) rotate(-12deg) scale(1); }
          42%  { transform: translate(4%, 2%) rotate(-22deg) scale(1.1); }
          100% { transform: translate(18%, 10%) rotate(-12deg) scale(1); }
        }
        @keyframes thinkA {
          0%   { transform: translate(-20%, -10%) rotate(0deg) scale(1); }
          50%  { transform: translate(18%, 10%) rotate(180deg) scale(1.08); }
          100% { transform: translate(-20%, -10%) rotate(360deg) scale(1); }
        }
        @keyframes thinkB {
          0%   { transform: translate(20%, 10%) rotate(0deg) scale(1); }
          50%  { transform: translate(-18%, -10%) rotate(-180deg) scale(1.08); }
          100% { transform: translate(20%, 10%) rotate(-360deg) scale(1); }
        }
        @media (prefers-reduced-motion: reduce) {
          .plane { animation: none !important; }
        }
      </style>
      <div class="stage" aria-hidden="true">
        <div class="plane a"></div>
        <div class="plane b"></div>
      </div>
    `;
  }

  connectedCallback() { this._sync(); }
  attributeChangedCallback() { this._sync(); }

  setState(state) { this.setAttribute('state', state); }
  setPalette(name) { this.removeAttribute('key-color'); this.setAttribute('palette', name); }
  setKeyColor(hex) { this.setAttribute('key-color', hex); }

  _sync() {
    const pal = resolvePalette(
      this.getAttribute('palette') || 'blue',
      this.getAttribute('key-color'),
      this.getAttribute('shift-color'),
    );
    this.style.setProperty('--p-primary', pal.primary);
    this.style.setProperty('--p-shift', pal.shift);
    this.style.setProperty('--p-spark', pal.spark);
    const sz = parseInt(this.getAttribute('size'), 10);
    if (sz) this.style.setProperty('--p-size', `${sz}px`);
  }
}

export function registerEnergyUI() {
  if (typeof customElements === 'undefined') return false;
  if (!customElements.get('energy-orb')) customElements.define('energy-orb', EnergyOrb);
  if (!customElements.get('energy-bar')) customElements.define('energy-bar', EnergyBar);
  if (!customElements.get('energy-pulse')) customElements.define('energy-pulse', EnergyPulse);
  return true;
}

registerEnergyUI();
