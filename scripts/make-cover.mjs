#!/usr/bin/env node
// Generates the 1200x630 covers (card thumbnail + og:image) for posts and projects.
// Each cover's motif, palette and seed live in scripts/covers.json.
//
//   node scripts/make-cover.mjs <slug>... [--no-png]
//   node scripts/make-cover.mjs --all [--no-png]
//   node scripts/make-cover.mjs --list
//
// Writes public/images/covers/<slug>.svg and, unless --no-png, <slug>.png via
// rsvg-convert (quantized with ImageMagick and recompressed with optipng when present).

import { readFileSync, writeFileSync, mkdirSync, statSync, renameSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const W = 1200
const H = 630
const CX = 600
const CY = 315
const HERE = dirname(fileURLToPath(import.meta.url))
const OUT_DIR = join(HERE, '..', 'public', 'images', 'covers')
const MANIFEST = join(HERE, 'covers.json')

const dark = {
  glowOpacity: 0.45,
  dotOpacity: 0.07,
  dot: '#ffffff',
  vignette: ['#000000', 0.45],
}

const light = {
  glowOpacity: 0.22,
  dotOpacity: 0.09,
  vignette: ['#5b4a2e', 0.14],
}

// Covers deliberately don't all share the site's blue-purple-pink, so a grid of cards
// reads as a set of distinct pieces rather than more site chrome.
const PALETTES = {
  site: {
    ...dark,
    bg: ['#0d1328', '#18181b', '#1d1433'],
    glow: ['#2563eb', '#7c3aed'],
    sweep: ['#60a5fa', '#a78bfa', '#f472b6'],
    fill: ['#2563eb', '#7c3aed', '#db2777'],
    hi: '#a78bfa',
    alert: '#f472b6',
    soft: '#a78bfa',
    tint: '#7c3aed',
    ink: '#a1a1aa',
    strong: '#f4f4f5',
    well: '#141418',
    panel: '#1c1c22',
    raised: '#27272a',
    shadeL: '#23232b',
    shadeR: '#1a1a21',
    face: ['#2e2e36', '#1c1c22'],
    line: '#3f3f46',
  },
  ember: {
    ...dark,
    bg: ['#1f0f08', '#17110d', '#2a0f0a'],
    glow: ['#c2410c', '#b91c1c'],
    sweep: ['#fde047', '#fb923c', '#f43f5e'],
    fill: ['#ca8a04', '#ea580c', '#be123c'],
    hi: '#fbbf24',
    alert: '#f43f5e',
    soft: '#fdba74',
    tint: '#ea580c',
    ink: '#a8a29e',
    strong: '#fafaf9',
    well: '#14100d',
    panel: '#1c1714',
    raised: '#2a221d',
    shadeL: '#2a211b',
    shadeR: '#1d1713',
    face: ['#352a23', '#1c1714'],
    line: '#44403c',
  },
  lagoon: {
    ...dark,
    bg: ['#03181f', '#0b1416', '#062b2a'],
    glow: ['#0891b2', '#0d9488'],
    sweep: ['#67e8f9', '#2dd4bf', '#bef264'],
    fill: ['#0891b2', '#0d9488', '#65a30d'],
    hi: '#5eead4',
    alert: '#fb7185',
    soft: '#99f6e4',
    tint: '#0d9488',
    ink: '#94a3b8',
    strong: '#f0fdfa',
    well: '#0a1517',
    panel: '#0f1c1f',
    raised: '#17292c',
    shadeL: '#15262a',
    shadeR: '#0e1a1d',
    face: ['#1d3337', '#0f1c1f'],
    line: '#2d4549',
  },
  forest: {
    ...dark,
    bg: ['#0b1a10', '#0f140f', '#1a2410'],
    glow: ['#15803d', '#4d7c0f'],
    sweep: ['#bbf7d0', '#4ade80', '#facc15'],
    fill: ['#16a34a', '#65a30d', '#ca8a04'],
    hi: '#a3e635',
    alert: '#fb923c',
    soft: '#86efac',
    tint: '#16a34a',
    ink: '#a1a89c',
    strong: '#f7fee7',
    well: '#0d130e',
    panel: '#131b14',
    raised: '#1e2a1f',
    shadeL: '#1c271d',
    shadeR: '#141c15',
    face: ['#26352a', '#131b14'],
    line: '#36463a',
  },
  dusk: {
    ...dark,
    bg: ['#1e1038', '#1a1024', '#3a0f2e'],
    glow: ['#7e22ce', '#be185d'],
    sweep: ['#fde68a', '#fb923c', '#ec4899'],
    fill: ['#d97706', '#ea580c', '#db2777'],
    hi: '#fde68a',
    alert: '#f472b6',
    soft: '#fdba74',
    tint: '#a21caf',
    ink: '#b4a7c6',
    strong: '#fff7ed',
    well: '#170d22',
    panel: '#1f1430',
    raised: '#2e1f45',
    shadeL: '#2a1c40',
    shadeR: '#1d132e',
    face: ['#382850', '#1f1430'],
    line: '#4a3a63',
  },
  noir: {
    ...dark,
    bg: ['#0a0a0a', '#0d0d0d', '#121410'],
    glow: ['#3f6212', '#262626'],
    sweep: ['#ecfccb', '#d9f99d', '#a3e635'],
    fill: ['#65a30d', '#4d7c0f', '#84cc16'],
    hi: '#bef264',
    alert: '#f43f5e',
    soft: '#d9f99d',
    tint: '#65a30d',
    ink: '#a3a3a3',
    strong: '#fafafa',
    well: '#0f0f0f',
    panel: '#161616',
    raised: '#222222',
    shadeL: '#1f1f1f',
    shadeR: '#151515',
    face: ['#2a2a2a', '#161616'],
    line: '#3a3a3a',
  },
  crimson: {
    ...dark,
    bg: ['#1f070c', '#160b0e', '#2d0a1a'],
    glow: ['#9f1239', '#7f1d1d'],
    sweep: ['#fecdd3', '#fb7185', '#e11d48'],
    fill: ['#be123c', '#9f1239', '#e11d48'],
    hi: '#fda4af',
    alert: '#fbbf24',
    soft: '#fda4af',
    tint: '#be123c',
    ink: '#a8a0a2',
    strong: '#fff1f2',
    well: '#140a0c',
    panel: '#1d1013',
    raised: '#2c1a1e',
    shadeL: '#2a181c',
    shadeR: '#1d1013',
    face: ['#362226', '#1d1013'],
    line: '#4a3035',
  },
  blueprint: {
    ...dark,
    dotOpacity: 0.16,
    vignette: ['#020617', 0.35],
    bg: ['#0e3a8a', '#0c2f6e', '#13306b'],
    glow: ['#3b82f6', '#1e40af'],
    sweep: ['#ffffff', '#dbeafe', '#93c5fd'],
    fill: ['#60a5fa', '#3b82f6', '#93c5fd'],
    hi: '#fde047',
    alert: '#fb923c',
    soft: '#bfdbfe',
    tint: '#93c5fd',
    ink: '#bfdbfe',
    strong: '#ffffff',
    well: '#0b2a63',
    panel: '#0f3477',
    raised: '#1d4a94',
    shadeL: '#183f85',
    shadeR: '#0f3170',
    face: ['#1f4c96', '#0f3477'],
    line: '#3b67b0',
  },
  paper: {
    ...light,
    dot: '#1c1917',
    bg: ['#f7f1e3', '#f3ecdc', '#ece2cc'],
    glow: ['#f59e0b', '#ef4444'],
    sweep: ['#1e3a5f', '#9a3412', '#c2410c'],
    fill: ['#1e3a5f', '#c2410c', '#ea580c'],
    hi: '#ea580c',
    alert: '#dc2626',
    soft: '#b45309',
    tint: '#c2410c',
    ink: '#78716c',
    strong: '#1c1917',
    well: '#fffdf7',
    panel: '#fffaf0',
    raised: '#ede4d1',
    shadeL: '#e7dcc6',
    shadeR: '#d8cab0',
    face: ['#fffdf7', '#e6dac2'],
    line: '#d6c9b0',
  },
  mint: {
    ...light,
    dot: '#0f172a',
    vignette: ['#0f3b36', 0.12],
    bg: ['#e6f4ef', '#eef6f3', '#dcebf7'],
    glow: ['#14b8a6', '#3b82f6'],
    sweep: ['#0f766e', '#0e7490', '#4338ca'],
    fill: ['#14b8a6', '#0891b2', '#6366f1'],
    hi: '#0d9488',
    alert: '#e11d48',
    soft: '#0891b2',
    tint: '#14b8a6',
    ink: '#64748b',
    strong: '#0f172a',
    well: '#ffffff',
    panel: '#fbfefd',
    raised: '#dcefe9',
    shadeL: '#d3e8e2',
    shadeR: '#bcd9d2',
    face: ['#f4fbf9', '#bfdcd4'],
    line: '#c3dcd5',
  },
}

const n = (v) => Math.round(v * 10) / 10

function hashSeed(str) {
  let h = 2166136261
  for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return h >>> 0
}

function mulberry32(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function makeRng(seed) {
  const r = mulberry32(seed)
  r.range = (lo, hi) => lo + r() * (hi - lo)
  r.int = (lo, hi) => Math.floor(r.range(lo, hi + 1))
  r.pick = (arr) => arr[Math.floor(r() * arr.length)]
  return r
}

function glowStops(color, inner, outer) {
  return `<stop offset="0" stop-color="${color}" stop-opacity="${inner}"/>
    <stop offset="0.6" stop-color="${color}" stop-opacity="${outer}"/>
    <stop offset="1" stop-color="${color}" stop-opacity="0"/>`
}

function defs(p) {
  const g = p.glowOpacity
  return `<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="${p.bg[0]}"/>
    <stop offset="0.55" stop-color="${p.bg[1]}"/>
    <stop offset="1" stop-color="${p.bg[2]}"/>
  </linearGradient>
  <linearGradient id="sweep" gradientUnits="userSpaceOnUse" x1="140" y1="0" x2="1060" y2="0">
    <stop offset="0" stop-color="${p.sweep[0]}"/>
    <stop offset="0.5" stop-color="${p.sweep[1]}"/>
    <stop offset="1" stop-color="${p.sweep[2]}"/>
  </linearGradient>
  <linearGradient id="sweepFill" gradientUnits="userSpaceOnUse" x1="140" y1="0" x2="1060" y2="0">
    <stop offset="0" stop-color="${p.fill[0]}"/>
    <stop offset="0.5" stop-color="${p.fill[1]}"/>
    <stop offset="1" stop-color="${p.fill[2]}"/>
  </linearGradient>
  <linearGradient id="face" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${p.face[0]}"/>
    <stop offset="1" stop-color="${p.face[1]}"/>
  </linearGradient>
  <radialGradient id="glowA" cx="0.5" cy="0.5" r="0.5">
    ${glowStops(p.glow[0], g, g * 0.22)}
  </radialGradient>
  <radialGradient id="glowB" cx="0.5" cy="0.5" r="0.5">
    ${glowStops(p.glow[1], g, g * 0.22)}
  </radialGradient>
  <radialGradient id="glowAccent" cx="0.5" cy="0.5" r="0.5">
    ${glowStops(p.fill[1], g * 1.2, g * 0.33)}
  </radialGradient>
  <radialGradient id="vignette" cx="0.5" cy="0.5" r="0.75">
    <stop offset="0.55" stop-color="${p.vignette[0]}" stop-opacity="0"/>
    <stop offset="1" stop-color="${p.vignette[0]}" stop-opacity="${p.vignette[1]}"/>
  </radialGradient>
  <pattern id="dots" width="30" height="30" patternUnits="userSpaceOnUse">
    <circle cx="15" cy="15" r="1.1" fill="${p.dot}" fill-opacity="${p.dotOpacity}"/>
  </pattern>
  <filter id="glow" filterUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}" color-interpolation-filters="sRGB">
    <feGaussianBlur in="SourceGraphic" stdDeviation="7" result="b1"/>
    <feGaussianBlur in="SourceGraphic" stdDeviation="2.5" result="b2"/>
    <feMerge><feMergeNode in="b1"/><feMergeNode in="b2"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>
</defs>`
}

function background(rng) {
  const sparks = []
  for (let i = 0; i < 26; i++) {
    const x = 15 + 30 * rng.int(0, 39)
    const y = 15 + 30 * rng.int(0, 20)
    sparks.push(`<circle cx="${x}" cy="${y}" r="${n(rng.range(1.3, 2.2))}" fill="url(#sweep)" fill-opacity="${n(rng.range(0.25, 0.6))}"/>`)
  }
  const gx = rng.range(180, 380)
  const gy = rng.range(120, 260)
  const px = rng.range(820, 1020)
  const py = rng.range(370, 510)
  return `<rect width="${W}" height="${H}" fill="url(#bg)"/>
<ellipse cx="${n(gx)}" cy="${n(gy)}" rx="420" ry="300" fill="url(#glowA)"/>
<ellipse cx="${n(px)}" cy="${n(py)}" rx="440" ry="320" fill="url(#glowB)"/>
<ellipse cx="${CX}" cy="${CY}" rx="300" ry="230" fill="url(#glowAccent)" opacity="0.55"/>
<rect width="${W}" height="${H}" fill="url(#dots)"/>
<g>${sparks.join('')}</g>`
}

function seriesMark(p) {
  return `<g transform="translate(1046 560)" fill="none" stroke="${p.ink}" stroke-opacity="0.45" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M0 0 L9 7.5 L0 15"/><path d="M15 16 H28"/></g>`
}

function isoCube(p, x, y, hw, hh, ht, { fill = true, dashed = false, opacity = 1 } = {}) {
  const top = `M${n(x)} ${n(y - hh)} L${n(x + hw)} ${n(y)} L${n(x)} ${n(y + hh)} L${n(x - hw)} ${n(y)} Z`
  const left = `M${n(x - hw)} ${n(y)} L${n(x)} ${n(y + hh)} L${n(x)} ${n(y + hh + ht)} L${n(x - hw)} ${n(y + ht)} Z`
  const right = `M${n(x + hw)} ${n(y)} L${n(x)} ${n(y + hh)} L${n(x)} ${n(y + hh + ht)} L${n(x + hw)} ${n(y + ht)} Z`
  const dash = dashed ? ' stroke-dasharray="5 6"' : ''
  if (!fill) {
    return `<g fill="none" stroke="url(#sweep)" stroke-width="1.6" stroke-linejoin="round" opacity="${opacity}"${dash}><path d="${left}"/><path d="${right}"/><path d="${top}"/></g>`
  }
  return `<g stroke="url(#sweep)" stroke-width="1.6" stroke-linejoin="round" opacity="${opacity}"${dash}>
<path d="${left}" fill="${p.shadeL}"/><path d="${right}" fill="${p.shadeR}"/><path d="${top}" fill="url(#sweepFill)" fill-opacity="0.55"/></g>`
}

function cylinder(p, cx, cy, rx, ry, h, platters, { opacity = 1 } = {}) {
  const body = `M${cx - rx} ${cy} L${cx - rx} ${cy + h} A${rx} ${ry} 0 0 0 ${cx + rx} ${cy + h} L${cx + rx} ${cy} Z`
  const lines = []
  for (let i = 1; i < platters; i++) {
    const y = n(cy + (h * i) / platters)
    lines.push(`<path d="M${cx - rx} ${y} A${rx} ${ry} 0 0 0 ${cx + rx} ${y}" fill="none" stroke-opacity="0.6"/>`)
  }
  return `<g stroke="url(#sweep)" stroke-width="2" opacity="${opacity}">
<path d="${body}" fill="url(#face)"/>${lines.join('')}
<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${p.raised}"/>
<ellipse cx="${cx}" cy="${cy}" rx="${n(rx * 0.55)}" ry="${n(ry * 0.55)}" fill="url(#sweepFill)" fill-opacity="0.35" stroke="none"/></g>`
}

function shieldPath(cx, cy, h) {
  const w = h * 0.8
  const hw = w / 2
  return `M${n(cx)} ${n(cy - 0.5 * h)} L${n(cx + hw)} ${n(cy - 0.34 * h)} L${n(cx + hw)} ${n(cy + 0.02 * h)} Q${n(cx + hw)} ${n(cy + 0.32 * h)} ${n(cx)} ${n(cy + 0.5 * h)} Q${n(cx - hw)} ${n(cy + 0.32 * h)} ${n(cx - hw)} ${n(cy + 0.02 * h)} L${n(cx - hw)} ${n(cy - 0.34 * h)} Z`
}

function globe(p, x, y, r) {
  const a = n(r * 0.86)
  const b = n(r / 2)
  return `<g fill="none" stroke="url(#sweep)" stroke-width="2"><circle cx="${x}" cy="${y}" r="${r}" fill="${p.panel}"/><ellipse cx="${x}" cy="${y}" rx="${n(r * 0.44)}" ry="${r}"/><path d="M${x - r} ${y} L${x + r} ${y} M${x - a} ${y - b} L${x + a} ${y - b} M${x - a} ${y + b} L${x + a} ${y + b}" stroke-opacity="0.6"/></g>`
}

// A chevron pointing along deg. Takes a flat color: a userSpaceOnUse gradient would shift under the transform.
function arrow(x, y, deg, color, size = 9) {
  return `<path d="M${-size} ${-size} L0 0 L${-size} ${size}" transform="translate(${n(x)} ${n(y)}) rotate(${n(deg)})" fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`
}

function prompt(p, x, y, color, s = 1) {
  return `<path d="M${n(x - 12 * s)} ${n(y - 9 * s)} L${n(x - 2 * s)} ${y} L${n(x - 12 * s)} ${n(y + 9 * s)} M${n(x + 3 * s)} ${n(y + 10 * s)} H${n(x + 15 * s)}" fill="none" stroke="${color}" stroke-width="${n(2.6 * s)}" stroke-linecap="round" stroke-linejoin="round"/>`
}

const motifs = {
  layers: {
    about: 'Nested shields with probes stopped at the outer layers (defense in depth)',
    draw(rng, p) {
      const cy = 322
      const heights = [500, 424, 348, 272, 196, 124]
      const out = []
      heights.forEach((h, i) => {
        const dash = i < 2 ? ' stroke-dasharray="3 9"' : ''
        out.push(`<path d="${shieldPath(CX, cy, h)}" fill="${p.panel}" fill-opacity="${n(0.12 + i * 0.05)}" stroke="url(#sweep)" stroke-width="${n(1.4 + i * 0.35)}" stroke-opacity="${n(0.3 + i * 0.13)}" stroke-linecap="round"${dash}/>`)
      })
      const core = `<g filter="url(#glow)"><path d="${shieldPath(CX, cy, heights[5])}" fill="url(#sweepFill)" fill-opacity="0.3" stroke="${p.hi}" stroke-width="2.6"/></g>
<g fill="${p.strong}"><circle cx="${CX}" cy="${cy - 12}" r="11"/><path d="M${CX - 6} ${cy - 6} L${CX + 6} ${cy - 6} L${CX + 9} ${cy + 22} L${CX - 9} ${cy + 22} Z"/></g>`
      const probes = []
      for (const side of [-1, 1]) {
        const used = new Set()
        for (let k = 0; k < 3; k++) {
          const layer = [0, 1, 2][k]
          const h = heights[layer]
          let y
          let tries = 0
          do y = n(cy + rng.range(-0.3, 0.0) * h)
          while ([...used].some((u) => Math.abs(u - y) < 34) && ++tries < 200)
          // A short layer can't fit every probe 34px apart; skip the extra one.
          if (tries >= 200) continue
          used.add(y)
          const stopX = CX + side * (h * 0.4 + 8)
          const startX = side < 0 ? rng.range(110, 170) : rng.range(1030, 1090)
          probes.push(`<path d="M${n(startX)} ${y} L${n(stopX)} ${y}" stroke="${p.alert}" stroke-opacity="0.7" stroke-width="2" stroke-dasharray="2 8" stroke-linecap="round"/>
<path d="M${n(stopX)} ${y - 11} L${n(stopX)} ${y + 11}" stroke="${p.alert}" stroke-width="3" stroke-linecap="round" filter="url(#glow)"/>`)
        }
      }
      return out.join('\n') + '\n' + probes.join('\n') + '\n' + core
    },
  },

  backup: {
    about: '3-2-1: two local copies on different media, one offsite, with a retention timeline',
    draw(rng, p) {
      const out = []
      out.push(`<rect x="770" y="140" width="250" height="300" rx="22" fill="${p.tint}" fill-opacity="0.06" stroke="url(#sweep)" stroke-width="1.6" stroke-dasharray="4 9" stroke-linecap="round"/>`)
      out.push(cylinder(p, 330, 215, 88, 26, 160, 4))
      const bx = 600
      out.push(`<g stroke="url(#sweep)" stroke-width="2">
<path d="M${bx - 88} 222 L${bx - 66} 372 Q${bx} 396 ${bx + 66} 372 L${bx + 88} 222 Z" fill="url(#face)"/>
<path d="M${bx - 78} 290 Q${bx} 312 ${bx + 78} 290" fill="none" stroke-opacity="0.55"/>
<ellipse cx="${bx}" cy="222" rx="88" ry="24" fill="${p.raised}"/></g>`)
      out.push(`<g filter="url(#glow)">${cylinder(p, 895, 215, 80, 24, 150, 3)}</g>`)
      out.push(`<path d="M430 300 L500 300" stroke="url(#sweep)" stroke-width="2.6" stroke-linecap="round"/><path d="M490 291 L501 300 L490 309" fill="none" stroke="url(#sweep)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`)
      out.push(`<path d="M600 185 C 640 70, 820 70, 880 168" fill="none" stroke="url(#sweep)" stroke-width="2.4" stroke-dasharray="2 9" stroke-linecap="round"/><path d="M870 160 L882 172 L886 155" fill="none" stroke="${p.alert}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`)
      out.push(`<g fill="none" stroke="${p.hi}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" filter="url(#glow)"><path d="M 182 274 A 28 28 0 1 1 184 296"/><path d="M174 266 L182 274 L190 264"/></g>`)
      const ty = 500
      out.push(`<path d="M170 ${ty} L1030 ${ty}" stroke="${p.ink}" stroke-opacity="0.25" stroke-width="1.5"/>`)
      for (let i = 0; i < 12; i++) {
        const x = 190 + i * 36
        out.push(`<circle cx="${x}" cy="${ty}" r="5" fill="${p.soft}" fill-opacity="${n(0.25 + i * 0.04)}"/>`)
      }
      for (let i = 0; i < 30; i++) {
        const x = 640 + i * 13
        out.push(`<rect x="${x - 1.5}" y="${ty - 9}" width="3" height="18" rx="1.5" fill="url(#sweep)" fill-opacity="${n(0.3 + (i / 29) * 0.7)}"/>`)
      }
      out.push(`<circle cx="1024" cy="${ty}" r="7" fill="${p.alert}" filter="url(#glow)"/>`)
      return out.join('\n')
    },
  },

  environments: {
    about: 'Three identical stacked planes (dev, preprod, prod) with a gated promotion pipeline',
    draw(rng, p) {
      const cx = 540
      const ha = 240
      const hb = 92
      const levels = [470, 318, 166]
      const layout = [[-120, 6], [-20, -26], [70, 10], [10, 34]]
      const heights = layout.map(() => rng.int(26, 52))
      const out = []
      levels.forEach((cy, i) => {
        const op = [0.5, 0.75, 1][i]
        out.push(`<path d="M${cx - ha} ${cy} L${cx} ${cy - hb} L${cx + ha} ${cy} L${cx} ${cy + hb} Z" fill="${p.raised}" fill-opacity="${[0.45, 0.6, 0.75][i]}" stroke="url(#sweep)" stroke-width="${[1.4, 1.8, 2.4][i]}" stroke-opacity="${op}" stroke-linejoin="round"${i === 2 ? ' filter="url(#glow)"' : ''}/>`)
        const cubes = layout
          .map(([dx, dy], k) => ({ x: cx + dx, y: cy + dy - 8, ht: heights[k] }))
          .sort((p, q) => p.y - q.y)
          .map((c) => isoCube(p, c.x, c.y - c.ht, 24, 13, c.ht, { opacity: op }))
        out.push(cubes.join('\n'))
        if (i < 2) {
          out.push(`<path d="M${cx - ha} ${cy} L${cx - ha} ${levels[i + 1]}" stroke="${p.ink}" stroke-opacity="0.2" stroke-width="1.4" stroke-dasharray="3 7"/>`)
        }
      })
      const px = 900
      out.push(`<path d="M${px} ${levels[0]} L${px} ${levels[2]}" stroke="url(#sweep)" stroke-width="3" stroke-linecap="round"/>`)
      levels.forEach((cy, i) => {
        out.push(`<path d="M${cx + ha + 14} ${cy} L${px - 22} ${cy}" stroke="url(#sweep)" stroke-opacity="0.55" stroke-width="1.8" stroke-dasharray="2 8" stroke-linecap="round"/>`)
        const glow = i === 2 ? ' filter="url(#glow)"' : ''
        out.push(`<circle cx="${px}" cy="${cy}" r="${[11, 13, 16][i]}" fill="${i === 2 ? p.hi : p.raised}" stroke="url(#sweep)" stroke-width="2.4"${glow}/>`)
      })
      for (const y of [400, 248]) {
        out.push(`<path d="M${px - 8} ${y + 5} L${px} ${y - 4} L${px + 8} ${y + 5}" fill="none" stroke="${p.strong}" stroke-opacity="0.8" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`)
      }
      out.push(`<path d="M${px - 26} 214 L${px + 26} 214" stroke="${p.alert}" stroke-width="4" stroke-linecap="round" filter="url(#glow)"/>`)
      return out.join('\n')
    },
  },

  iac: {
    about: 'A declared grid of infrastructure (some still planned) configured from a central playbook',
    draw(rng, p) {
      const out = []
      const hub = { x: CX, y: 118 }
      out.push(`<g filter="url(#glow)"><rect x="${hub.x - 82}" y="${hub.y - 50}" width="164" height="100" rx="14" fill="${p.panel}" stroke="url(#sweep)" stroke-width="2.4"/></g>`)
      const bars = [[0, 70], [16, 58], [16, 40], [0, 64], [16, 50]]
      bars.forEach(([ind, len], i) => {
        out.push(`<rect x="${hub.x - 60 + ind}" y="${hub.y - 34 + i * 15}" width="${len}" height="6" rx="3" fill="${i === 0 ? p.hi : p.ink}" fill-opacity="${i === 0 ? 0.95 : 0.5}"/>`)
      })
      const dx = 82
      const dy = 47
      const cells = []
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 3; j++) cells.push({ i, j, x: CX + (i - j) * dx, y: 300 + (i + j) * dy })
      const planned = new Set()
      while (planned.size < 2) planned.add(rng.int(0, 8))
      cells.forEach((c, k) => (c.planned = planned.has(k)))
      cells.forEach((c) => {
        if (c.planned) return
        out.push(`<path d="M${hub.x} ${hub.y + 50} C ${hub.x} ${n(hub.y + 120)}, ${n(c.x)} ${n(c.y - 120)}, ${n(c.x)} ${n(c.y - 52)}" fill="none" stroke="url(#sweep)" stroke-opacity="0.4" stroke-width="1.6"/>`)
      })
      out.push(`<path d="M${CX} ${300 - 60} L${CX + 3 * dx} ${300 - 60 + 3 * dy} L${CX} ${300 - 60 + 6 * dy} L${CX - 3 * dx} ${300 - 60 + 3 * dy} Z" fill="${p.tint}" fill-opacity="0.05" stroke="${p.ink}" stroke-opacity="0.22" stroke-width="1.4" stroke-dasharray="4 8"/>`)
      cells
        .sort((p, q) => p.y - q.y)
        .forEach((c) => {
          const ht = 40
          out.push(c.planned ? isoCube(p, c.x, c.y - ht, 44, 25, ht, { fill: false, dashed: true, opacity: 0.6 }) : isoCube(p, c.x, c.y - ht, 44, 25, ht))
          if (!c.planned) out.push(`<circle cx="${n(c.x)}" cy="${n(c.y - ht)}" r="4" fill="${p.strong}" fill-opacity="0.85"/>`)
        })
      return out.join('\n')
    },
  },

  terminal: {
    about: 'A shell window speaking to a remote host through a sealed, self-healing channel',
    draw(rng, p) {
      const out = []
      const wx = 170
      const wy = 160
      const ww = 390
      const wh = 310
      out.push(`<g filter="url(#glow)"><rect x="${wx}" y="${wy}" width="${ww}" height="${wh}" rx="16" fill="${p.well}" stroke="url(#sweep)" stroke-width="2.4"/></g>`)
      out.push(`<path d="M${wx} ${wy + 40} L${wx + ww} ${wy + 40}" stroke="${p.line}" stroke-width="1.5"/>`)
      ;[0.35, 0.55, 0.75].forEach((o, i) => out.push(`<circle cx="${wx + 24 + i * 20}" cy="${wy + 20}" r="6" fill="${p.ink}" fill-opacity="${o}"/>`))
      let y = wy + 78
      for (let line = 0; line < 6; line++) {
        const isPrompt = line === 0 || line === 3
        let x = wx + 26
        if (isPrompt) {
          out.push(`<path d="M${x} ${y - 8} L${x + 10} ${y} L${x} ${y + 8}" fill="none" stroke="${p.hi}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`)
          x += 24
        } else x += 12
        const segs = rng.int(2, 4)
        for (let s = 0; s < segs; s++) {
          const len = rng.int(24, 76)
          if (x + len > wx + ww - 30) break
          const fill = isPrompt && s === 0 ? p.strong : p.ink
          out.push(`<rect x="${x}" y="${y - 4}" width="${len}" height="8" rx="4" fill="${fill}" fill-opacity="${isPrompt ? 0.85 : 0.4}"/>`)
          x += len + 10
        }
        y += 34
      }
      out.push(`<path d="M${wx + 26} ${y - 8} L${wx + 36} ${y} L${wx + 26} ${y + 8}" fill="none" stroke="${p.hi}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`)
      out.push(`<rect x="${wx + 48}" y="${y - 10}" width="12" height="20" rx="2" fill="${p.hi}" filter="url(#glow)"/>`)

      const hx = 820
      const hy = 190
      out.push(`<rect x="${hx}" y="${hy}" width="200" height="250" rx="16" fill="${p.panel}" stroke="url(#sweep)" stroke-width="2.4"/>`)
      for (let s = 0; s < 4; s++) {
        const sy = hy + 30 + s * 54
        out.push(`<rect x="${hx + 22}" y="${sy}" width="156" height="34" rx="8" fill="${p.raised}" stroke="${p.line}" stroke-width="1.4"/>`)
        out.push(`<circle cx="${hx + 44}" cy="${sy + 17}" r="5" fill="${s === 1 ? p.alert : p.soft}" fill-opacity="${s === 1 ? 1 : 0.6}"/>`)
        out.push(`<rect x="${hx + 62}" y="${sy + 13}" width="${rng.int(50, 96)}" height="8" rx="4" fill="${p.ink}" fill-opacity="0.35"/>`)
      }

      const t0 = wx + ww
      const t1 = hx
      const gap = [668, 708]
      const pipe = (x0, x1) => `<path d="M${x0} 300 L${x1} 300 M${x0} 330 L${x1} 330" stroke="url(#sweep)" stroke-width="2.4" stroke-linecap="round"/>`
      out.push(pipe(t0, gap[0]), pipe(gap[1], t1))
      for (const x of [600, 640, 740, 780]) {
        out.push(`<ellipse cx="${x}" cy="315" rx="7" ry="22" fill="none" stroke="url(#sweep)" stroke-width="2.2"/>`)
      }
      out.push(`<rect x="612" y="309" width="18" height="12" rx="6" fill="${p.strong}" fill-opacity="0.9"/><rect x="750" y="309" width="18" height="12" rx="6" fill="${p.hi}" filter="url(#glow)"/>`)
      out.push(`<path d="M${gap[0] - 6} 288 C ${gap[0]} 236, ${gap[1]} 236, ${gap[1] + 6} 288" fill="none" stroke="${p.alert}" stroke-width="2.4" stroke-dasharray="2 7" stroke-linecap="round"/><path d="M${gap[1] - 3} 278 L${gap[1] + 6} 289 L${gap[1] + 14} 277" fill="none" stroke="${p.alert}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`)
      return out.join('\n')
    },
  },

  ast: {
    about: 'Obfuscated noise resolving into a syntax tree, dead branches faded and suspicious leaves flagged',
    draw(rng, p) {
      const out = []
      out.push(`<path d="M820 70 C 1090 150, 1110 430, 900 575" fill="none" stroke="url(#sweep)" stroke-opacity="0.12" stroke-width="22" stroke-linecap="round"/>`)
      const root = { depth: 0, children: [] }
      const grow = (node, depth) => {
        if (depth >= 4) return
        const kids = depth === 0 ? 3 : rng.int(depth >= 3 ? 1 : 2, 3)
        for (let k = 0; k < kids; k++) {
          const child = { depth: depth + 1, children: [], dead: node.dead || (depth >= 1 && rng() < 0.16) }
          node.children.push(child)
          if (depth < 3 && rng() < 0.85) grow(child, depth + 1)
        }
      }
      grow(root, 0)
      const leaves = []
      const collect = (nd) => (nd.children.length ? nd.children.forEach(collect) : leaves.push(nd))
      collect(root)
      const y0 = 110
      const y1 = 520
      leaves.forEach((l, i) => (l.y = y0 + ((y1 - y0) * (i + 0.5)) / leaves.length))
      const place = (nd) => {
        nd.x = 390 + nd.depth * 150
        if (nd.children.length) {
          nd.children.forEach(place)
          nd.y = nd.children.reduce((s, c) => s + c.y, 0) / nd.children.length
        }
      }
      place(root)
      const edges = []
      const nodes = []
      let flags = 0
      const walk = (nd) => {
        for (const c of nd.children) {
          const mx = (nd.x + c.x) / 2
          const style = c.dead ? 'stroke-opacity="0.22" stroke-dasharray="3 7"' : 'stroke-opacity="0.7"'
          edges.push(`<path d="M${n(nd.x)} ${n(nd.y)} C ${n(mx)} ${n(nd.y)}, ${n(mx)} ${n(c.y)}, ${n(c.x)} ${n(c.y)}" fill="none" stroke="url(#sweep)" stroke-width="2" ${style}/>`)
          walk(c)
        }
        const leaf = !nd.children.length
        if (leaf && !nd.dead && flags < 3 && rng() < 0.3) {
          flags++
          nodes.push(`<circle cx="${n(nd.x)}" cy="${n(nd.y)}" r="13" fill="none" stroke="${p.alert}" stroke-width="2.4" filter="url(#glow)"/><circle cx="${n(nd.x)}" cy="${n(nd.y)}" r="5" fill="${p.alert}"/>`)
        } else {
          const r = nd.depth === 0 ? 14 : leaf ? 5 : 7
          const fill = nd.depth === 0 ? p.hi : nd.dead ? p.panel : p.raised
          const op = nd.dead ? 0.3 : 1
          nodes.push(`<circle cx="${n(nd.x)}" cy="${n(nd.y)}" r="${r}" fill="${fill}" stroke="url(#sweep)" stroke-width="2" opacity="${op}"${nd.depth === 0 ? ' filter="url(#glow)"' : ''}/>`)
        }
      }
      walk(root)
      const noise = []
      for (let row = 0; row < 16; row++) {
        const y = 140 + row * 23
        let x = 140 + rng.range(0, 16)
        while (x < 330) {
          const len = rng.pick([6, 6, 10, 14, 20, 28])
          const t = (x - 140) / 190
          const op = n(0.55 - t * 0.35)
          const fill = rng() < 0.12 ? p.alert : p.ink
          noise.push(`<rect x="${n(x)}" y="${y - 3}" width="${len}" height="6" rx="3" fill="${fill}" fill-opacity="${op}"/>`)
          x += len + rng.range(5, 12)
        }
      }
      for (const yy of [190, 260, 370, 440]) {
        edges.push(`<path d="M335 ${yy} C 360 ${yy}, 360 ${n(root.y)}, ${n(root.x)} ${n(root.y)}" fill="none" stroke="${p.ink}" stroke-opacity="0.3" stroke-width="1.5"/>`)
      }
      return noise.join('') + '\n' + edges.join('\n') + '\n' + nodes.join('\n')
    },
  },

  records: {
    about: 'A config file with one delimited, managed block mapped out to hosts, snapshots stacked behind',
    draw(rng, p) {
      const out = []
      const dx = 250
      const dy = 110
      const dw = 360
      const dh = 420
      for (let k = 2; k >= 1; k--) {
        out.push(`<rect x="${dx - k * 22}" y="${dy + k * 18}" width="${dw}" height="${dh}" rx="16" fill="${p.well}" stroke="url(#sweep)" stroke-width="1.6" stroke-opacity="${n(0.5 - k * 0.15)}"/>`)
      }
      out.push(`<rect x="${dx}" y="${dy}" width="${dw}" height="${dh}" rx="16" fill="${p.well}" stroke="url(#sweep)" stroke-width="2.4"/>`)
      const bt = dy + 150
      const bb = dy + 330
      const line = (y, w, op, fill = p.ink) => `<rect x="${dx + 30}" y="${y - 4}" width="${w}" height="8" rx="4" fill="${fill}" fill-opacity="${op}"/>`
      for (const y of [dy + 40, dy + 70, dy + 100]) out.push(line(y, rng.int(120, 220), 0.3))
      for (const y of [dy + dh - 50]) out.push(line(y, rng.int(120, 200), 0.3))
      out.push(`<rect x="${dx + 16}" y="${bt - 18}" width="${dw - 32}" height="${bb - bt + 36}" rx="10" fill="${p.tint}" fill-opacity="0.12"/>`)
      out.push(`<g filter="url(#glow)" fill="none" stroke="${p.hi}" stroke-width="2.6" stroke-linecap="round"><path d="M${dx + 16} ${bt - 6} L${dx + 16} ${bt - 18} L${dx + dw - 16} ${bt - 18} L${dx + dw - 16} ${bt - 6}"/><path d="M${dx + 16} ${bb + 6} L${dx + 16} ${bb + 18} L${dx + dw - 16} ${bb + 18} L${dx + dw - 16} ${bb + 6}"/></g>`)
      const rows = []
      for (let y = bt + 14; y <= bb - 10; y += 34) rows.push(y)
      const hosts = rows.map((_, i) => ({ x: 900, y: 150 + (i * 330) / Math.max(1, rows.length - 1) }))
      rows.forEach((y, i) => {
        out.push(`<rect x="${dx + 30}" y="${y - 4}" width="64" height="8" rx="4" fill="${p.strong}" fill-opacity="0.8"/>`)
        out.push(`<rect x="${dx + 106}" y="${y - 4}" width="${rng.int(90, 150)}" height="8" rx="4" fill="url(#sweep)" fill-opacity="0.75"/>`)
        out.push(`<path d="M${dx + dw + 4} ${y} C ${dx + dw + 120} ${y}, ${hosts[i].x - 140} ${n(hosts[i].y)}, ${hosts[i].x - 24} ${n(hosts[i].y)}" fill="none" stroke="url(#sweep)" stroke-opacity="0.5" stroke-width="1.8"/>`)
        const hot = i === 1
        out.push(`<rect x="${hosts[i].x - 24}" y="${n(hosts[i].y - 18)}" width="48" height="36" rx="9" fill="${hot ? p.hi : p.panel}" fill-opacity="${hot ? 0.9 : 1}" stroke="url(#sweep)" stroke-width="2"${hot ? ' filter="url(#glow)"' : ''}/>`)
      })
      return out.join('\n')
    },
  },

  topology: {
    about: 'Internet to an HA edge pair, an inspection hop, and segmented zones for app, database, and storage',
    draw(rng, p) {
      const out = []
      const g = { x: 200, y: 315 }
      const routers = [{ x: 380, y: 230 }, { x: 380, y: 400 }]
      const fw = { x: 545, y: 315 }
      const link = (p, q, extra = '') => `<path d="M${p.x} ${p.y} L${q.x} ${q.y}" stroke="url(#sweep)" stroke-width="2" stroke-opacity="0.6"${extra}/>`
      routers.forEach((r) => out.push(link(g, r), link(r, fw)))
      out.push(globe(p, g.x, g.y, 50))
      out.push(`<path d="M380 262 L380 368" stroke="${p.alert}" stroke-width="2.2" stroke-dasharray="2 7" stroke-linecap="round"/>`)
      routers.forEach((r, i) => {
        const glow = i === 0 ? ' filter="url(#glow)"' : ''
        out.push(`<g${glow}><rect x="${r.x - 30}" y="${r.y - 30}" width="60" height="60" rx="14" fill="${p.panel}" stroke="url(#sweep)" stroke-width="2.4"/></g><path d="M${r.x - 14} ${r.y - 6} L${r.x + 14} ${r.y - 6} M${r.x + 6} ${r.y - 13} L${r.x + 14} ${r.y - 6} L${r.x + 6} ${r.y + 1} M${r.x + 14} ${r.y + 8} L${r.x - 14} ${r.y + 8} M${r.x - 6} ${r.y + 1} L${r.x - 14} ${r.y + 8} L${r.x - 6} ${r.y + 15}" fill="none" stroke="${i === 0 ? p.hi : p.ink}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`)
      })
      const hex = []
      for (let k = 0; k < 6; k++) {
        const ang = (Math.PI / 3) * k
        hex.push(`${n(fw.x + 40 * Math.cos(ang))} ${n(fw.y + 40 * Math.sin(ang))}`)
      }
      out.push(`<g filter="url(#glow)"><path d="M${hex.join(' L')} Z" fill="${p.panel}" stroke="url(#sweep)" stroke-width="2.6"/></g><circle cx="${fw.x}" cy="${fw.y}" r="10" fill="${p.hi}"/>`)
      const zones = [
        { y: 110, h: 130 },
        { y: 260, h: 110 },
        { y: 390, h: 130 },
      ]
      const zx = 700
      const zw = 320
      zones.forEach((z, i) => {
        const my = z.y + z.h / 2
        out.push(`<path d="M${fw.x + 40} ${fw.y} C ${fw.x + 90} ${fw.y}, ${zx - 60} ${my}, ${zx} ${my}" fill="none" stroke="url(#sweep)" stroke-width="2" stroke-opacity="0.6"/>`)
        out.push(`<rect x="${zx}" y="${z.y}" width="${zw}" height="${z.h}" rx="18" fill="${p.tint}" fill-opacity="0.05" stroke="url(#sweep)" stroke-width="1.6" stroke-dasharray="4 8" stroke-linecap="round"/>`)
        const ccx = zx + zw / 2
        if (i === 0) {
          for (const dx of [-70, 70]) {
            out.push(`<rect x="${ccx + dx - 48}" y="${my - 30}" width="96" height="60" rx="10" fill="${p.panel}" stroke="url(#sweep)" stroke-width="2"/>`)
            for (let s = 0; s < 3; s++) out.push(`<rect x="${ccx + dx - 34}" y="${my - 18 + s * 14}" width="${rng.int(36, 68)}" height="6" rx="3" fill="${p.ink}" fill-opacity="0.45"/>`)
          }
        } else if (i === 1) {
          out.push(cylinder(p, ccx, my - 30, 46, 13, 58, 3))
        } else {
          out.push(`<g stroke="url(#sweep)" stroke-width="2"><path d="M${ccx - 50} ${my - 36} L${ccx - 38} ${my + 36} Q${ccx} ${my + 48} ${ccx + 38} ${my + 36} L${ccx + 50} ${my - 36} Z" fill="url(#face)"/><ellipse cx="${ccx}" cy="${my - 36}" rx="50" ry="13" fill="${p.raised}"/></g>`)
        }
      })
      return out.join('\n')
    },
  },
  mesh: {
    about: 'Zigbee bulbs meshed around a coordinator inside an isolated VLAN whose uplink is cut',
    draw(rng, p) {
      const out = []
      out.push(`<rect x="120" y="90" width="790" height="450" rx="26" fill="${p.tint}" fill-opacity="0.05" stroke="url(#sweep)" stroke-width="1.8" stroke-dasharray="5 9" stroke-linecap="round"/>`)
      const hub = { x: 290, y: 315 }
      const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
      const bulbs = []
      for (let tries = 0; bulbs.length < 9 && tries < 4000; tries++) {
        const b = { x: rng.range(450, 850), y: rng.range(150, 480), lit: rng() < 0.6 }
        if (bulbs.every((o) => dist(o, b) > 110)) bulbs.push(b)
      }
      const links = new Set()
      bulbs.forEach((b, i) => {
        bulbs
          .map((o, j) => [j, dist(b, o)])
          .filter(([j]) => j !== i)
          .sort((x, y) => x[1] - y[1])
          .slice(0, 2)
          .forEach(([j]) => links.add(i < j ? `${i}-${j}` : `${j}-${i}`))
      })
      for (const key of links) {
        const [i, j] = key.split('-').map(Number)
        out.push(`<path d="M${n(bulbs[i].x)} ${n(bulbs[i].y)} L${n(bulbs[j].x)} ${n(bulbs[j].y)}" stroke="url(#sweep)" stroke-opacity="0.4" stroke-width="1.6"/>`)
      }
      bulbs
        .map((b) => [b, dist(hub, b)])
        .sort((x, y) => x[1] - y[1])
        .slice(0, 3)
        .forEach(([b]) => out.push(`<path d="M${hub.x} ${hub.y} L${n(b.x)} ${n(b.y)}" stroke="url(#sweep)" stroke-opacity="0.75" stroke-width="2.2"/>`))
      out.push(`<g filter="url(#glow)"><rect x="${hub.x - 46}" y="${hub.y - 46}" width="92" height="92" rx="20" fill="${p.panel}" stroke="url(#sweep)" stroke-width="2.6"/></g>`)
      const wy = hub.y + 16
      out.push(`<circle cx="${hub.x}" cy="${wy}" r="6" fill="${p.hi}"/>`)
      for (const r of [16, 28]) {
        const d = n(r * 0.7)
        out.push(`<path d="M${n(hub.x - d)} ${n(wy - d)} A ${r} ${r} 0 0 1 ${n(hub.x + d)} ${n(wy - d)}" fill="none" stroke="${p.hi}" stroke-width="3" stroke-linecap="round"/>`)
      }
      for (const b of bulbs) {
        if (b.lit) out.push(`<circle cx="${n(b.x)}" cy="${n(b.y)}" r="40" fill="${p.hi}" fill-opacity="0.13"/>`)
        out.push(`<rect x="${n(b.x - 7)}" y="${n(b.y + 13)}" width="14" height="13" rx="3" fill="${p.ink}" fill-opacity="0.7"/><path d="M${n(b.x - 7)} ${n(b.y + 18)} H${n(b.x + 7)} M${n(b.x - 7)} ${n(b.y + 22)} H${n(b.x + 7)}" stroke="${p.panel}" stroke-width="1.4"/>`)
        out.push(`<circle cx="${n(b.x)}" cy="${n(b.y)}" r="17" fill="${b.lit ? p.hi : p.panel}" stroke="url(#sweep)" stroke-width="2"${b.lit ? ' filter="url(#glow)"' : ''}/>`)
      }
      out.push(globe(p, 1052, 170, 44))
      out.push(`<path d="M910 214 L948 202 M972 194 L1008 182" stroke="url(#sweep)" stroke-opacity="0.6" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round"/>`)
      out.push(`<path d="M951 189 L969 207 M969 189 L951 207" stroke="${p.alert}" stroke-width="3.4" stroke-linecap="round" filter="url(#glow)"/>`)
      return out.join('\n')
    },
  },

  swarm: {
    about: 'Three agents taking separate claimed paths through one shared attack graph to the same target',
    draw(rng, p) {
      const out = []
      const colors = p.sweep
      const cols = [440, 590, 740].map((x) => [170, 315, 460].map((y) => ({ x: x + rng.range(-15, 15), y: y + rng.range(-30, 30) })))
      const target = { x: 925, y: 315 }
      const agents = [160, 315, 470].map((y) => ({ x: 185, y }))
      const curve = (a, b) => {
        const mx = n((a.x + b.x) / 2)
        return `M${n(a.x)} ${n(a.y)} C ${mx} ${n(a.y)}, ${mx} ${n(b.y)}, ${n(b.x)} ${n(b.y)}`
      }
      for (let c = 0; c < 2; c++) for (const a of cols[c]) for (const b of cols[c + 1]) out.push(`<path d="${curve(a, b)}" fill="none" stroke="url(#sweep)" stroke-opacity="0.16" stroke-width="1.5"/>`)
      for (const a of cols[2]) out.push(`<path d="${curve(a, target)}" fill="none" stroke="url(#sweep)" stroke-opacity="0.16" stroke-width="1.5"/>`)
      const offs = cols.map(() => rng.int(0, 2))
      const flags = []
      agents.forEach((ag, i) => {
        const pts = [{ x: ag.x + 42, y: ag.y }, ...cols.map((col, c) => col[(i + offs[c]) % 3]), { x: target.x - 50, y: target.y }]
        const reached = rng.int(1, 3)
        for (let k = 0; k < pts.length - 1; k++) {
          const done = k < reached
          out.push(`<path d="${curve(pts[k], pts[k + 1])}" fill="none" stroke="${colors[i]}" stroke-width="${done ? 2.8 : 1.8}" stroke-opacity="${done ? 0.9 : 0.45}"${done ? '' : ' stroke-dasharray="2 8" stroke-linecap="round"'}/>`)
        }
        flags.push({ ...pts[reached], color: colors[i] })
      })
      for (const col of cols) for (const nd of col) out.push(`<circle cx="${n(nd.x)}" cy="${n(nd.y)}" r="9" fill="${p.panel}" stroke="url(#sweep)" stroke-width="2"/>`)
      for (const f of flags) {
        out.push(`<g filter="url(#glow)"><circle cx="${n(f.x)}" cy="${n(f.y)}" r="9" fill="${f.color}"/><path d="M${n(f.x)} ${n(f.y - 9)} L${n(f.x)} ${n(f.y - 40)}" stroke="${f.color}" stroke-width="2.4" stroke-linecap="round"/><path d="M${n(f.x)} ${n(f.y - 40)} L${n(f.x + 22)} ${n(f.y - 33)} L${n(f.x)} ${n(f.y - 26)} Z" fill="${f.color}"/></g>`)
      }
      agents.forEach((ag, i) => {
        out.push(`<g filter="url(#glow)"><rect x="${ag.x - 42}" y="${ag.y - 32}" width="84" height="64" rx="14" fill="${p.panel}" stroke="${colors[i]}" stroke-width="2.4"/></g>`)
        out.push(prompt(p, ag.x - 2, ag.y - 2, colors[i]))
      })
      out.push(`<circle cx="${target.x}" cy="${target.y}" r="84" fill="none" stroke="${p.ink}" stroke-opacity="0.35" stroke-width="1.6" stroke-dasharray="3 9" stroke-linecap="round"/>`)
      out.push(`<rect x="${target.x - 48}" y="${target.y - 58}" width="96" height="116" rx="14" fill="${p.raised}" stroke="${p.strong}" stroke-width="2.4"/>`)
      for (let s = 0; s < 3; s++) {
        const sy = target.y - 36 + s * 28
        out.push(`<rect x="${target.x - 32}" y="${sy}" width="64" height="16" rx="5" fill="${p.panel}"/><circle cx="${target.x - 20}" cy="${sy + 8}" r="3.5" fill="${p.strong}" fill-opacity="0.8"/>`)
      }
      return out.join('\n')
    },
  },

  recall: {
    about: 'Short sessions along a timeline, each writing into one persistent engagement graph',
    draw(rng, p) {
      const out = []
      const ty = 138
      const box = { x: 150, y: 250, w: 900, h: 300 }
      out.push(`<rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" rx="24" fill="${p.tint}" fill-opacity="0.06" stroke="url(#sweep)" stroke-width="1.8"/>`)
      out.push(cylinder(p, 245, 330, 52, 15, 140, 3))
      const nodes = []
      for (let r = 0; r < 3; r++)
        for (let c = 0; c < 6; c++) {
          const kind = rng()
          nodes.push({ r, c, x: 400 + c * 118 + rng.range(-22, 22), y: 312 + r * 88 + rng.range(-16, 16), kind: kind < 0.16 ? 'finding' : kind < 0.36 ? 'cred' : 'host' })
        }
      const at = (r, c) => nodes[r * 6 + c]
      const edge = (a, b, op = 0.45) => out.push(`<path d="M${n(a.x)} ${n(a.y)} L${n(b.x)} ${n(b.y)}" stroke="url(#sweep)" stroke-opacity="${op}" stroke-width="1.6"/>`)
      for (const nd of nodes) {
        if (nd.c < 5 && rng() < 0.75) edge(nd, at(nd.r, nd.c + 1))
        if (nd.r < 2 && rng() < 0.45) edge(nd, at(nd.r + 1, nd.c + (rng() < 0.5 ? 0 : nd.c < 5 ? 1 : 0)))
      }
      for (let r = 0; r < 3; r++) edge({ x: 297, y: 370 + (r - 1) * 30 }, at(r, 0), 0.3)
      out.push(`<path d="M150 ${ty} L1050 ${ty}" stroke="${p.ink}" stroke-opacity="0.25" stroke-width="1.5"/>`)
      const slot = 180
      for (let i = 0; i < 5; i++) {
        const w = rng.int(112, 150)
        const cx = 150 + slot * (i + 0.5)
        const last = i === 4
        const op = n(0.4 + i * 0.13)
        const tgt = nodes.filter((nd) => nd.r === 0).reduce((a, b) => (Math.abs(b.x - cx) < Math.abs(a.x - cx) ? b : a))
        out.push(`<path d="M${cx} ${ty + 22} C ${cx} ${ty + 90}, ${n(tgt.x)} ${n(tgt.y - 90)}, ${n(tgt.x)} ${n(tgt.y - 12)}" fill="none" stroke="${last ? p.hi : p.ink}" stroke-opacity="${last ? 0.9 : 0.35}" stroke-width="${last ? 2.4 : 1.6}" stroke-linecap="round"${last ? ' filter="url(#glow)"' : ' stroke-dasharray="2 7"'}/>`)
        out.push(`<g opacity="${op}"${last ? ' filter="url(#glow)"' : ''}><rect x="${n(cx - w / 2)}" y="${ty - 22}" width="${w}" height="44" rx="22" fill="${p.panel}" stroke="${last ? p.hi : 'url(#sweep)'}" stroke-width="2.2"/></g>`)
        out.push(`<g opacity="${op}">${prompt(p, n(cx - w / 2 + 28), ty - 1, last ? p.hi : p.ink, 0.7)}<rect x="${n(cx - w / 2 + 46)}" y="${ty - 4}" width="${rng.int(36, w - 66)}" height="8" rx="4" fill="${p.ink}" fill-opacity="0.5"/></g>`)
        if (i < 4) {
          const gx = 150 + slot * (i + 1)
          out.push(`<path d="M${gx - 7} ${ty + 9} L${gx - 1} ${ty - 9} M${gx + 1} ${ty + 9} L${gx + 7} ${ty - 9}" stroke="${p.ink}" stroke-opacity="0.6" stroke-width="2" stroke-linecap="round"/>`)
        }
      }
      for (const nd of nodes) {
        const x = n(nd.x)
        const y = n(nd.y)
        if (nd.kind === 'finding') out.push(`<circle cx="${x}" cy="${y}" r="13" fill="none" stroke="${p.alert}" stroke-width="2.4" filter="url(#glow)"/><circle cx="${x}" cy="${y}" r="5" fill="${p.alert}"/>`)
        else if (nd.kind === 'cred') out.push(`<path d="M${x} ${y - 11} L${n(nd.x + 11)} ${y} L${x} ${n(nd.y + 11)} L${n(nd.x - 11)} ${y} Z" fill="${p.hi}" fill-opacity="0.85"/>`)
        else out.push(`<rect x="${n(nd.x - 10)}" y="${n(nd.y - 10)}" width="20" height="20" rx="5" fill="${p.panel}" stroke="url(#sweep)" stroke-width="2"/>`)
      }
      return out.join('\n')
    },
  },

  scopedkey: {
    about: 'A vault mints a short-lived, path-scoped token; the agent only ever receives a file path',
    draw(rng, p) {
      const out = []
      const v = { x: 265, y: 315 }
      out.push(`<g filter="url(#glow)"><circle cx="${v.x}" cy="${v.y}" r="130" fill="${p.panel}" stroke="url(#sweep)" stroke-width="3"/></g>`)
      out.push(`<circle cx="${v.x}" cy="${v.y}" r="100" fill="none" stroke="url(#sweep)" stroke-opacity="0.45" stroke-width="1.6" stroke-dasharray="3 8" stroke-linecap="round"/>`)
      for (let k = 0; k < 12; k++) {
        const a = (Math.PI / 6) * k
        out.push(`<circle cx="${n(v.x + 116 * Math.cos(a))}" cy="${n(v.y + 116 * Math.sin(a))}" r="4.5" fill="${p.line}"/>`)
      }
      const rot = rng.range(0, Math.PI / 3)
      for (let k = 0; k < 3; k++) {
        const a = rot + ((Math.PI * 2) / 3) * k
        const [c, s] = [Math.cos(a), Math.sin(a)]
        out.push(`<path d="M${n(v.x + 30 * c)} ${n(v.y + 30 * s)} L${n(v.x + 74 * c)} ${n(v.y + 74 * s)}" stroke="${p.strong}" stroke-opacity="0.8" stroke-width="7" stroke-linecap="round"/><circle cx="${n(v.x + 80 * c)}" cy="${n(v.y + 80 * s)}" r="9" fill="${p.strong}" fill-opacity="0.8"/>`)
      }
      out.push(`<circle cx="${v.x}" cy="${v.y}" r="28" fill="${p.hi}" filter="url(#glow)"/>`)
      const t = { x: 615, y: 315 }
      for (let k = 2; k >= 1; k--) {
        out.push(`<rect x="${t.x - 110 + k * 16}" y="${t.y - 62 - k * 16}" width="220" height="124" rx="16" fill="none" stroke="url(#sweep)" stroke-opacity="${n(0.4 - k * 0.12)}" stroke-width="1.6" stroke-dasharray="4 7"/>`)
      }
      out.push(`<rect x="${t.x - 110}" y="${t.y - 62}" width="220" height="124" rx="16" fill="${p.panel}" stroke="url(#sweep)" stroke-width="2.4"/>`)
      const rc = { x: t.x - 58, y: t.y }
      const circ = 2 * Math.PI * 32
      const frac = rng.range(0.55, 0.8)
      out.push(`<circle cx="${rc.x}" cy="${rc.y}" r="32" fill="none" stroke="${p.line}" stroke-width="6"/>`)
      out.push(`<circle cx="${rc.x}" cy="${rc.y}" r="32" fill="none" stroke="${p.hi}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${n(circ * frac)} ${n(circ)}" transform="rotate(-90 ${rc.x} ${rc.y})" filter="url(#glow)"/>`)
      out.push(`<rect x="${t.x - 12}" y="${t.y - 30}" width="90" height="9" rx="4.5" fill="${p.hi}" fill-opacity="0.9"/>`)
      for (const dy of [0, 26]) out.push(`<rect x="${t.x - 12}" y="${t.y - 4 + dy}" width="${rng.int(44, 80)}" height="8" rx="4" fill="${p.ink}" fill-opacity="0.4"/>`)
      out.push(`<path d="M${v.x + 140} ${v.y} L${t.x - 122} ${t.y}" stroke="url(#sweep)" stroke-width="2.6" stroke-linecap="round"/>`)
      out.push(arrow(t.x - 121, t.y, 0, p.sweep[1]))
      const f = { x: 850, y: 140, w: 124, h: 160 }
      out.push(`<path d="M${t.x + 112} ${t.y - 30} C ${t.x + 170} ${t.y - 30}, ${f.x - 60} ${f.y + 80}, ${f.x - 10} ${f.y + 80}" fill="none" stroke="url(#sweep)" stroke-width="2.2" stroke-dasharray="2 8" stroke-linecap="round"/>`)
      out.push(arrow(f.x - 9, f.y + 80, 0, p.sweep[2]))
      out.push(`<g filter="url(#glow)"><path d="M${f.x} ${f.y} H${f.x + f.w - 30} L${f.x + f.w} ${f.y + 30} V${f.y + f.h} H${f.x} Z" fill="${p.panel}" stroke="url(#sweep)" stroke-width="2.4" stroke-linejoin="round"/></g>`)
      out.push(`<path d="M${f.x + f.w - 30} ${f.y} V${f.y + 30} H${f.x + f.w}" fill="none" stroke="url(#sweep)" stroke-width="2" stroke-linejoin="round"/>`)
      out.push(`<rect x="${f.x + 20}" y="${f.y + 52}" width="78" height="9" rx="4.5" fill="${p.hi}" fill-opacity="0.9"/>`)
      for (const dy of [80, 104, 128]) out.push(`<rect x="${f.x + 20}" y="${f.y + dy}" width="${rng.int(40, 84)}" height="7" rx="3.5" fill="${p.ink}" fill-opacity="0.35"/>`)
      const ag = { x: 912, y: 455 }
      const hex = []
      for (let k = 0; k < 6; k++) hex.push(`${n(ag.x + 46 * Math.cos((Math.PI / 3) * k + Math.PI / 6))} ${n(ag.y + 46 * Math.sin((Math.PI / 3) * k + Math.PI / 6))}`)
      out.push(`<path d="M${ag.x} ${f.y + f.h + 8} L${ag.x} ${ag.y - 54}" stroke="url(#sweep)" stroke-width="2.4" stroke-dasharray="2 8" stroke-linecap="round"/>`)
      out.push(arrow(ag.x, ag.y - 53, 90, p.sweep[2]))
      out.push(`<path d="M${hex.join(' L')} Z" fill="${p.panel}" stroke="url(#sweep)" stroke-width="2.4"/>`)
      out.push(prompt(p, ag.x - 2, ag.y - 2, p.strong))
      const a0 = { x: ag.x - 50, y: ag.y - 4 }
      const a1 = { x: t.x + 60, y: t.y + 66 }
      const stop = { x: a0.x + (a1.x - a0.x) * 0.5, y: a0.y + (a1.y - a0.y) * 0.5 }
      const len = Math.hypot(a1.x - a0.x, a1.y - a0.y)
      const [ux, uy] = [-(a1.y - a0.y) / len, (a1.x - a0.x) / len]
      out.push(`<path d="M${n(a0.x)} ${n(a0.y)} L${n(stop.x)} ${n(stop.y)}" stroke="${p.alert}" stroke-opacity="0.9" stroke-width="2.6" stroke-dasharray="3 8" stroke-linecap="round"/>`)
      out.push(`<path d="M${n(stop.x - ux * 12)} ${n(stop.y - uy * 12)} L${n(stop.x + ux * 12)} ${n(stop.y + uy * 12)}" stroke="${p.alert}" stroke-width="3.4" stroke-linecap="round" filter="url(#glow)"/>`)
      return out.join('\n')
    },
  },

  finder: {
    about: 'A fuzzy search bar resolving to one highlighted path in a file tree',
    draw(rng, p) {
      const out = []
      const rows = [{ depth: 0, dir: true }]
      while (rows.length < 11) {
        const prev = rows[rows.length - 1]
        const depth = prev.dir ? prev.depth + 1 : rng.int(1, prev.depth)
        rows.push({ depth, dir: depth < 4 && rng() < 0.45 })
      }
      const x0 = 610
      const ix = 42
      rows.forEach((r, i) => {
        r.y = 110 + i * 41
        r.x = x0 + r.depth * ix
        for (let j = i - 1; j >= 0 && r.depth > 0; j--) {
          if (rows[j].depth === r.depth - 1) {
            r.parent = rows[j]
            break
          }
        }
      })
      const leaves = rows.filter((r) => !r.dir && r.depth >= 2)
      const sel = leaves.length ? rng.pick(leaves) : rows[rows.length - 1]
      for (let r = sel; r; r = r.parent) r.onPath = true
      out.push(`<rect x="${x0 - 26}" y="${sel.y - 18}" width="${1060 - x0 + 26}" height="36" rx="10" fill="${p.tint}" fill-opacity="0.22" stroke="${p.hi}" stroke-width="1.6" filter="url(#glow)"/>`)
      for (const r of rows) {
        if (!r.parent) continue
        const on = r.onPath
        out.push(`<path d="M${r.parent.x} ${r.parent.y + 12} V${r.y} H${r.x - 15}" fill="none" stroke="${on ? p.hi : p.line}" stroke-width="${on ? 2.4 : 1.6}"/>`)
      }
      for (const r of rows) {
        const on = r.onPath
        const stroke = on ? p.hi : 'url(#sweep)'
        if (r.dir) out.push(`<path d="M${r.x - 12} ${r.y - 8} h9 l3 3 h12 v14 h-24 z" fill="${on ? p.hi : p.raised}" fill-opacity="${on ? 0.35 : 1}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/>`)
        else out.push(`<path d="M${r.x - 9} ${r.y - 11} h12 l6 6 v16 h-18 z" fill="${p.panel}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/>`)
        if (r === sel) {
          let cx = r.x + 22
          const count = rng.int(8, 12)
          const hits = new Set()
          while (hits.size < 4) hits.add(rng.int(0, count - 1))
          for (let k = 0; k < count; k++) {
            const hit = hits.has(k)
            out.push(`<rect x="${cx}" y="${r.y - 7}" width="9" height="14" rx="2.5" fill="${hit ? p.hi : p.strong}" fill-opacity="${hit ? 1 : 0.55}"/>`)
            cx += 13
          }
        } else {
          out.push(`<rect x="${r.x + 22}" y="${r.y - 4}" width="${rng.int(60, 150)}" height="8" rx="4" fill="${p.ink}" fill-opacity="${r.onPath ? 0.75 : 0.4}"/>`)
        }
      }
      const sb = { x: 140, y: 258, w: 370, h: 58 }
      out.push(`<g filter="url(#glow)"><rect x="${sb.x}" y="${sb.y}" width="${sb.w}" height="${sb.h}" rx="29" fill="${p.panel}" stroke="url(#sweep)" stroke-width="2.4"/></g>`)
      const my = sb.y + sb.h / 2
      out.push(`<circle cx="${sb.x + 36}" cy="${my - 3}" r="10" fill="none" stroke="${p.hi}" stroke-width="3"/><path d="M${sb.x + 43} ${my + 4} L${sb.x + 52} ${my + 13}" stroke="${p.hi}" stroke-width="3.4" stroke-linecap="round"/>`)
      let cx = sb.x + 72
      for (let k = 0; k < 4; k++) {
        out.push(`<rect x="${cx}" y="${my - 8}" width="11" height="16" rx="2.5" fill="${p.strong}" fill-opacity="0.9"/>`)
        cx += 16
      }
      out.push(`<rect x="${cx + 2}" y="${my - 13}" width="3" height="26" rx="1.5" fill="${p.hi}" filter="url(#glow)"/>`)
      for (let k = 0; k < 3; k++) {
        const y = sb.y + 100 + k * 40
        out.push(`<rect x="${sb.x + 24}" y="${y - 7}" width="14" height="14" rx="3" fill="${p.raised}" opacity="${n(0.7 - k * 0.18)}"/><rect x="${sb.x + 50}" y="${y - 4}" width="${rng.int(120, 240)}" height="8" rx="4" fill="${p.ink}" fill-opacity="${n(0.4 - k * 0.1)}"/>`)
      }
      out.push(`<path d="M${sb.x + sb.w + 6} ${my} C ${sb.x + sb.w + 50} ${my}, ${x0 - 80} ${sel.y}, ${x0 - 34} ${sel.y}" fill="none" stroke="${p.hi}" stroke-opacity="0.8" stroke-width="2.2" stroke-dasharray="2 8" stroke-linecap="round"/>`)
      out.push(arrow(x0 - 33, sel.y, 0, p.hi))
      return out.join('\n')
    },
  },

  mintfence: {
    about: 'A read-only identity mints scoped, expiring tokens; a deny fence stops the one aimed at the crown jewels',
    draw(rng, p) {
      const out = []
      const P = { x: 205, y: 315 }
      out.push(`<g filter="url(#glow)"><rect x="${P.x - 80}" y="${P.y - 80}" width="160" height="160" rx="30" fill="${p.panel}" stroke="url(#sweep)" stroke-width="3"/></g>`)
      out.push(`<path d="M${P.x - 48} ${P.y} Q${P.x} ${P.y - 44} ${P.x + 48} ${P.y} Q${P.x} ${P.y + 44} ${P.x - 48} ${P.y} Z" fill="none" stroke="${p.strong}" stroke-opacity="0.85" stroke-width="4" stroke-linejoin="round"/>`)
      out.push(`<circle cx="${P.x}" cy="${P.y}" r="15" fill="${p.hi}" filter="url(#glow)"/>`)
      out.push(`<rect x="${P.x - 34}" y="${P.y + 50}" width="68" height="8" rx="4" fill="${p.ink}" fill-opacity="0.45"/>`)
      const cardX = 515
      const rows = [160, 315, 470]
      const circ = 2 * Math.PI * 22
      for (const y of rows) {
        out.push(`<path d="M${P.x + 90} ${P.y} C ${P.x + 170} ${P.y}, ${cardX - 190} ${y}, ${cardX - 108} ${y}" fill="none" stroke="url(#sweep)" stroke-width="2.4" stroke-linecap="round"/>`)
        out.push(arrow(cardX - 107, y, 0, p.sweep[1]))
        out.push(`<rect x="${cardX - 95}" y="${y - 46}" width="190" height="92" rx="14" fill="${p.panel}" stroke="url(#sweep)" stroke-width="2.2"/>`)
        const rc = { x: cardX - 52, y }
        const frac = rng.range(0.35, 0.85)
        out.push(`<circle cx="${rc.x}" cy="${rc.y}" r="22" fill="none" stroke="${p.line}" stroke-width="5"/>`)
        out.push(`<circle cx="${rc.x}" cy="${rc.y}" r="22" fill="none" stroke="${p.hi}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${n(circ * frac)} ${n(circ)}" transform="rotate(-90 ${rc.x} ${rc.y})"/>`)
        out.push(`<rect x="${cardX - 14}" y="${y - 18}" width="${rng.int(58, 86)}" height="8" rx="4" fill="${p.hi}" fill-opacity="0.85"/>`)
        out.push(`<rect x="${cardX - 14}" y="${y + 6}" width="${rng.int(36, 70)}" height="7" rx="3.5" fill="${p.ink}" fill-opacity="0.4"/>`)
      }
      const tx = 960
      for (const y of [rows[0], rows[2]]) {
        out.push(`<path d="M${cardX + 105} ${y} L${tx - 72} ${y}" stroke="url(#sweep)" stroke-width="2.4" stroke-dasharray="2 8" stroke-linecap="round"/>`)
        out.push(arrow(tx - 71, y, 0, p.sweep[2]))
        out.push(`<path d="M${tx - 58} ${y - 34} h38 l10 12 h68 v58 h-116 z" fill="${p.raised}" stroke="url(#sweep)" stroke-width="2.2" stroke-linejoin="round"/>`)
        out.push(`<rect x="${tx - 40}" y="${y - 2}" width="${rng.int(44, 72)}" height="7" rx="3.5" fill="${p.ink}" fill-opacity="0.45"/>`)
      }
      const j = { x: tx, y: rows[1] }
      out.push(`<g filter="url(#glow)"><path d="M${j.x - 46} ${j.y - 14} L${j.x - 26} ${j.y - 38} H${j.x + 26} L${j.x + 46} ${j.y - 14} L${j.x} ${j.y + 42} Z" fill="url(#sweepFill)" fill-opacity="0.6" stroke="${p.hi}" stroke-width="2.4" stroke-linejoin="round"/></g>`)
      out.push(`<path d="M${j.x - 46} ${j.y - 14} H${j.x + 46} M${j.x - 26} ${j.y - 38} L${j.x - 14} ${j.y - 14} L${j.x} ${j.y + 42} M${j.x + 26} ${j.y - 38} L${j.x + 14} ${j.y - 14} L${j.x} ${j.y + 42}" fill="none" stroke="${p.strong}" stroke-opacity="0.55" stroke-width="1.6" stroke-linejoin="round"/>`)
      const fx = 820
      const posts = []
      for (let k = 0; k < 5; k++) posts.push(`<rect x="${fx - 34 + k * 16}" y="${j.y - 70}" width="8" height="140" rx="4"/>`)
      out.push(`<g fill="${p.alert}" fill-opacity="0.9">${posts.join('')}</g>`)
      out.push(`<path d="M${fx - 44} ${j.y - 34} H${fx + 46} M${fx - 44} ${j.y + 34} H${fx + 46}" stroke="${p.alert}" stroke-width="5" stroke-linecap="round" filter="url(#glow)"/>`)
      const stop = fx - 60
      out.push(`<path d="M${cardX + 105} ${j.y} L${stop} ${j.y}" stroke="${p.alert}" stroke-opacity="0.9" stroke-width="2.6" stroke-dasharray="3 8" stroke-linecap="round"/>`)
      out.push(`<path d="M${stop} ${j.y - 14} L${stop} ${j.y + 14}" stroke="${p.alert}" stroke-width="3.4" stroke-linecap="round" filter="url(#glow)"/>`)
      return out.join('\n')
    },
  },

  symlinks: {
    about: 'One dotfiles repo linked out to three machines, with a dry-run ghost link and a rollback loop',
    draw(rng, p) {
      const out = []
      const r = { x: 160, y: 140, w: 240, h: 310 }
      const rowY = Array.from({ length: 6 }, (_, k) => r.y + 82 + k * 38)
      const targets = [150, 315, 480].map((y) => ({ x: 900, y }))
      const links = [
        [0, 0],
        [1, 1],
        [3, 1],
        [5, 2],
      ]
      for (const [ri, ti] of links) {
        const a = { x: r.x + r.w + 4, y: rowY[ri] }
        const b = { x: targets[ti].x - 96, y: targets[ti].y }
        out.push(`<path d="M${a.x} ${a.y} C ${a.x + 160} ${a.y}, ${b.x - 160} ${b.y}, ${b.x} ${b.y}" fill="none" stroke="url(#sweep)" stroke-opacity="0.7" stroke-width="2.2"/>`)
        out.push(arrow(b.x + 1, b.y, 0, p.sweep[2]))
      }
      const ghost = { a: { x: r.x + r.w + 4, y: rowY[4] }, b: { x: targets[2].x - 96, y: targets[2].y + 24 } }
      out.push(`<path d="M${ghost.a.x} ${ghost.a.y} C ${ghost.a.x + 160} ${ghost.a.y}, ${ghost.b.x - 160} ${ghost.b.y}, ${ghost.b.x} ${ghost.b.y}" fill="none" stroke="${p.ink}" stroke-opacity="0.45" stroke-width="1.8" stroke-dasharray="3 8" stroke-linecap="round"/>`)
      out.push(`<rect x="${r.x}" y="${r.y}" width="110" height="44" rx="12" fill="${p.raised}" stroke="url(#sweep)" stroke-width="2"/>`)
      out.push(`<g filter="url(#glow)"><rect x="${r.x}" y="${r.y + 24}" width="${r.w}" height="${r.h - 24}" rx="18" fill="${p.panel}" stroke="url(#sweep)" stroke-width="2.6"/></g>`)
      rowY.forEach((y, k) => {
        const linked = links.some(([ri]) => ri === k)
        out.push(`<circle cx="${r.x + 32}" cy="${y}" r="5" fill="${linked ? p.hi : p.soft}" fill-opacity="${linked ? 1 : 0.5}"/>`)
        out.push(`<rect x="${r.x + 48}" y="${y - 4}" width="${rng.int(70, 150)}" height="8" rx="4" fill="${p.ink}" fill-opacity="${linked ? 0.75 : 0.35}"/>`)
      })
      const screen = (x, y, w, h) => {
        let s = `<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="9" fill="${p.panel}" stroke="url(#sweep)" stroke-width="2.4"/>`
        for (let k = 0; k < 2; k++) s += `<rect x="${x - w / 2 + 18}" y="${y - 10 + k * 18}" width="${rng.int(36, w - 44)}" height="7" rx="3.5" fill="${p.ink}" fill-opacity="0.45"/>`
        return s
      }
      const [t0, t1, t2] = targets
      out.push(screen(t0.x, t0.y - 8, 128, 80) + `<path d="M${t0.x - 82} ${t0.y + 38} H${t0.x + 82} L${t0.x + 70} ${t0.y + 50} H${t0.x - 70} Z" fill="${p.raised}" stroke="url(#sweep)" stroke-width="2" stroke-linejoin="round"/>`)
      out.push(screen(t1.x, t1.y + 6, 132, 96) + `<path d="M${t1.x - 66} ${t1.y - 22} H${t1.x + 66}" stroke="${p.line}" stroke-width="1.5"/>` + prompt(p, t1.x - 40, t1.y - 32, p.hi, 0.5))
      out.push(screen(t2.x, t2.y - 10, 138, 84) + `<path d="M${t2.x} ${t2.y + 32} V${t2.y + 50} M${t2.x - 32} ${t2.y + 52} H${t2.x + 32}" stroke="url(#sweep)" stroke-width="2.4" stroke-linecap="round"/>`)
      for (const t of targets) {
        out.push(`<g filter="url(#glow)"><circle cx="${t.x + 74}" cy="${t.y - 46}" r="13" fill="${p.hi}"/></g><path d="M${t.x + 68} ${t.y - 46} L${t.x + 72} ${t.y - 41} L${t.x + 80} ${t.y - 51}" fill="none" stroke="${p.panel}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`)
      }
      const u = { x: r.x + r.w / 2, y: 520 }
      out.push(`<path d="M${u.x + 26} ${u.y} A 26 26 0 1 1 ${u.x + 18} ${u.y - 18}" fill="none" stroke="${p.alert}" stroke-width="3" stroke-linecap="round" filter="url(#glow)"/>`)
      out.push(arrow(u.x + 19, u.y - 17, -30, p.alert, 7))
      for (let k = 0; k < 3; k++) {
        out.push(`<rect x="${u.x + 60 + k * 10}" y="${u.y - 20 - k * 8}" width="64" height="40" rx="8" fill="${p.panel}" stroke="url(#sweep)" stroke-width="1.6" stroke-opacity="${n(0.35 + k * 0.25)}"/>`)
      }
      return out.join('\n')
    },
  },

  heartbeat: {
    about: 'A laptop asleep, a healthcheck restarting in a loop, and the 22-hour lockout it held open',
    draw(rng, p) {
      const out = []
      const y = 300
      const m = { x: 190, y: 140 }
      out.push(`<path d="M${m.x} ${m.y - 38} A 38 38 0 1 0 ${m.x} ${m.y + 38} A 22 38 0 0 1 ${m.x} ${m.y - 38} Z" fill="${p.soft}" filter="url(#glow)"/>`)
      for (const [dx, dy, r] of [[70, -20, 2.4], [52, 34, 1.8], [104, 14, 1.6]]) out.push(`<circle cx="${m.x + dx}" cy="${m.y + dy}" r="${r}" fill="${p.strong}" fill-opacity="0.7"/>`)
      let d = `M130 ${y}`
      for (let b = 0; b < 3; b++) {
        const bx = 170 + b * 96
        const amp = 1 - b * 0.28
        d += ` H${bx} L${bx + 10} ${n(y - 22 * amp)} L${bx + 22} ${n(y + 34 * amp)} L${bx + 36} ${n(y - 76 * amp)} L${bx + 50} ${n(y + 22 * amp)} L${bx + 60} ${y}`
      }
      d += ' H500'
      out.push(`<path d="${d}" fill="none" stroke="url(#sweep)" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round" filter="url(#glow)"/>`)
      out.push(`<path d="M500 ${y} H930" stroke="url(#sweep)" stroke-width="2.2" stroke-linecap="round"/>`)
      for (let i = 0; i < 4; i++) {
        const cx = 548 + i * 96
        out.push(`<circle cx="${cx}" cy="${y - 32}" r="32" fill="none" stroke="url(#sweep)" stroke-width="2.4" stroke-opacity="${n(0.45 + i * 0.17)}"/>`)
        out.push(arrow(cx + 2, y - 64, 0, p.sweep[1], 7))
      }
      const lk = { x: 968, y }
      out.push(`<path d="M${lk.x - 20} ${lk.y - 18} V${lk.y - 40} A 20 20 0 0 1 ${lk.x + 20} ${lk.y - 40} V${lk.y - 18}" fill="none" stroke="${p.alert}" stroke-width="5" filter="url(#glow)"/>`)
      out.push(`<g filter="url(#glow)"><rect x="${lk.x - 38}" y="${lk.y - 20}" width="76" height="60" rx="11" fill="${p.panel}" stroke="${p.alert}" stroke-width="2.6"/></g>`)
      out.push(`<circle cx="${lk.x}" cy="${lk.y + 4}" r="6" fill="${p.alert}"/><path d="M${lk.x} ${lk.y + 8} V${lk.y + 22}" stroke="${p.alert}" stroke-width="4" stroke-linecap="round"/>`)
      const ticks = 32
      const t0 = 150
      const step = 900 / (ticks - 1)
      const first = 9
      const last = first + 21
      for (let k = 0; k < ticks; k++) {
        const x = n(t0 + k * step)
        const on = k >= first && k <= last
        out.push(`<rect x="${n(x - 2)}" y="${on ? 486 : 492}" width="4" height="${on ? 24 : 12}" rx="2" fill="${on ? p.alert : p.ink}" fill-opacity="${on ? n(0.35 + ((k - first) / 21) * 0.6) : 0.3}"/>`)
      }
      const bx0 = n(t0 + first * step)
      const bx1 = n(t0 + last * step)
      out.push(`<path d="M${bx0} 470 V460 H${bx1} V470" fill="none" stroke="${p.alert}" stroke-opacity="0.7" stroke-width="2" stroke-linejoin="round"/>`)
      out.push(`<path d="M${bx0} 440 C ${bx0} 400, 548 380, 548 ${y + 6}" fill="none" stroke="${p.ink}" stroke-opacity="0.35" stroke-width="1.6" stroke-dasharray="2 7" stroke-linecap="round"/>`)
      return out.join('\n')
    },
  },

  failover: {
    about: 'One WAN cable through an isolated switch segment, following whichever router of a VRRP pair is active',
    draw(rng, p) {
      const out = []
      const g = { x: 600, y: 98 }
      const sw = { x: 600, y: 228 }
      const R = [{ x: 410, y: 380 }, { x: 790, y: 380 }]
      const act = rng.int(0, 1)
      const bus = 528
      out.push(`<path d="M250 ${bus} H950" stroke="${p.ink}" stroke-opacity="0.4" stroke-width="2.2" stroke-linecap="round"/>`)
      R.forEach((r, i) => {
        const on = i === act
        out.push(`<path d="M${r.x} ${r.y + 45} V${bus}" stroke="${on ? p.hi : p.ink}" stroke-opacity="${on ? 0.9 : 0.4}" stroke-width="${on ? 2.6 : 1.8}"${on ? '' : ' stroke-dasharray="3 8"'} stroke-linecap="round"/>`)
        const a = { x: sw.x + (i ? 50 : -50), y: sw.y + 24 }
        out.push(`<path d="M${a.x} ${a.y} C ${a.x} ${a.y + 70}, ${r.x} ${r.y - 120}, ${r.x} ${r.y - 46}" fill="none" stroke="${on ? p.hi : p.ink}" stroke-opacity="${on ? 1 : 0.45}" stroke-width="${on ? 3.2 : 1.8}"${on ? ' filter="url(#glow)"' : ' stroke-dasharray="3 8" stroke-linecap="round"'}/>`)
      })
      for (let k = 0; k < 6; k++) {
        const x = 300 + k * 120
        out.push(`<rect x="${x - 16}" y="${bus - 13}" width="32" height="26" rx="7" fill="${p.panel}" stroke="url(#sweep)" stroke-width="1.8"/>`)
      }
      out.push(`<rect x="462" y="184" width="276" height="90" rx="18" fill="${p.tint}" fill-opacity="0.06" stroke="url(#sweep)" stroke-width="1.6" stroke-dasharray="4 8" stroke-linecap="round"/>`)
      out.push(`<path d="M${g.x} ${g.y + 44} V${sw.y - 24}" stroke="${p.hi}" stroke-width="4.4" stroke-linecap="round" filter="url(#glow)"/>`)
      out.push(globe(p, g.x, g.y, 44))
      out.push(`<rect x="${sw.x - 96}" y="${sw.y - 24}" width="192" height="48" rx="11" fill="${p.panel}" stroke="url(#sweep)" stroke-width="2.2"/>`)
      for (let k = 0; k < 6; k++) {
        const lit = k === 0 || k === (act ? 5 : 1)
        out.push(`<rect x="${sw.x - 78 + k * 28}" y="${sw.y - 6}" width="16" height="12" rx="2.5" fill="${lit ? p.hi : p.line}"/>`)
      }
      out.push(`<path d="M${R[0].x + 60} ${R[0].y} H${R[1].x - 60}" stroke="${p.alert}" stroke-width="2.2" stroke-dasharray="2 8" stroke-linecap="round"/>`)
      out.push(arrow(R[1].x - 60, R[1].y, 0, p.alert, 7) + arrow(R[0].x + 60, R[0].y, 180, p.alert, 7))
      R.forEach((r, i) => {
        const on = i === act
        out.push(`<g${on ? ' filter="url(#glow)"' : ''} opacity="${on ? 1 : 0.6}"><rect x="${r.x - 45}" y="${r.y - 45}" width="90" height="90" rx="18" fill="${p.panel}" stroke="url(#sweep)" stroke-width="2.4"/></g>`)
        out.push(`<path d="M${r.x - 20} ${r.y - 9} L${r.x + 20} ${r.y - 9} M${r.x + 9} ${r.y - 19} L${r.x + 20} ${r.y - 9} L${r.x + 9} ${r.y + 1} M${r.x + 20} ${r.y + 11} L${r.x - 20} ${r.y + 11} M${r.x - 9} ${r.y + 1} L${r.x - 20} ${r.y + 11} L${r.x - 9} ${r.y + 21}" fill="none" stroke="${on ? p.hi : p.ink}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" opacity="${on ? 1 : 0.6}"/>`)
        const side = i ? 1 : -1
        const tx = r.x + side * 122
        const ty = r.y - 62
        const tag = `M${tx - side * 40} ${ty} L${tx - side * 26} ${ty - 17} H${tx + side * 40} V${ty + 17} H${tx - side * 26} Z`
        out.push(`<path d="M${r.x + side * 45} ${r.y - 40} L${tx - side * 34} ${ty}" stroke="${on ? p.hi : p.ink}" stroke-opacity="${on ? 0.8 : 0.35}" stroke-width="1.6"/>`)
        out.push(on ? `<path d="${tag}" fill="${p.hi}" filter="url(#glow)"/>` : `<path d="${tag}" fill="none" stroke="${p.ink}" stroke-opacity="0.45" stroke-width="1.6" stroke-dasharray="3 6"/>`)
        out.push(`<circle cx="${tx - side * 24}" cy="${ty}" r="4" fill="${on ? p.panel : 'none'}" stroke="${on ? 'none' : p.ink}" stroke-opacity="0.45"/>`)
        if (on) for (let k = 0; k < 3; k++) out.push(`<rect x="${n(tx - side * 10 + (side > 0 ? 0 : -12) + side * k * 16)}" y="${ty - 4}" width="12" height="8" rx="2" fill="${p.panel}" fill-opacity="0.7"/>`)
      })
      return out.join('\n')
    },
  },

  ledger: {
    about: 'A cloud bill stacked six times taller than the homelab rack beside it',
    draw(rng, p) {
      const out = []
      const base = 540
      const tall = 300
      const short = Math.round(tall / 6.4)
      const L = { x: 410, w: 150 }
      const R = { x: 790, w: 150 }
      for (let k = 1; k <= 5; k++) out.push(`<path d="M230 ${base - k * 60} H1000" stroke="${p.ink}" stroke-opacity="0.1" stroke-width="1.4" stroke-dasharray="3 9"/>`)
      out.push(`<path d="M220 ${base} H1010" stroke="${p.ink}" stroke-opacity="0.45" stroke-width="2" stroke-linecap="round"/>`)
      const parts = Array.from({ length: 5 }, () => rng.range(0.6, 1.4))
      const sum = parts.reduce((a, b) => a + b, 0)
      let y = base
      parts.forEach((part, k) => {
        const h = (tall * part) / sum
        out.push(`<rect x="${L.x - L.w / 2}" y="${n(y - h + 3)}" width="${L.w}" height="${n(h - 3)}" rx="6" fill="${p.alert}" fill-opacity="${n(0.85 - k * 0.13)}"/>`)
        y -= h
      })
      const c = { x: L.x, y: base - tall - 80 }
      out.push(`<g filter="url(#glow)"><path d="M${c.x - 110} ${c.y + 40} A 38 38 0 0 1 ${c.x - 80} ${c.y - 12} A 52 52 0 0 1 ${c.x + 10} ${c.y - 40} A 46 46 0 0 1 ${c.x + 82} ${c.y - 2} A 34 34 0 0 1 ${c.x + 110} ${c.y + 40} Z" fill="${p.panel}" stroke="url(#sweep)" stroke-width="2.6" stroke-linejoin="round"/></g>`)
      out.push(`<g filter="url(#glow)"><rect x="${R.x - R.w / 2}" y="${base - short + 3}" width="${R.w}" height="${short - 3}" rx="6" fill="${p.hi}"/></g>`)
      const rk = { x: R.x, top: base - short - 190, h: 170 }
      out.push(`<rect x="${rk.x - 62}" y="${rk.top}" width="124" height="${rk.h}" rx="12" fill="${p.panel}" stroke="url(#sweep)" stroke-width="2.4"/>`)
      for (let s = 0; s < 4; s++) {
        const sy = rk.top + 16 + s * 37
        out.push(`<rect x="${rk.x - 46}" y="${sy}" width="92" height="27" rx="6" fill="${p.raised}"/><circle cx="${rk.x - 32}" cy="${sy + 13.5}" r="4" fill="${s === 0 ? p.hi : p.soft}" fill-opacity="${s === 0 ? 1 : 0.55}"/><rect x="${rk.x - 20}" y="${sy + 10}" width="${rng.int(30, 52)}" height="7" rx="3.5" fill="${p.ink}" fill-opacity="0.45"/>`)
      }
      const top = base - tall
      const bx = 1000
      out.push(`<path d="M${L.x + L.w / 2 + 8} ${top} H${bx - 6} M${R.x + R.w / 2 + 8} ${base - short} H${bx - 6}" stroke="${p.ink}" stroke-opacity="0.4" stroke-width="1.6" stroke-dasharray="3 7" stroke-linecap="round"/>`)
      out.push(`<path d="M${bx} ${top + 4} V${base - short - 4}" stroke="${p.hi}" stroke-width="2.6" stroke-linecap="round" filter="url(#glow)"/>`)
      out.push(arrow(bx, top + 3, -90, p.hi, 8) + arrow(bx, base - short - 3, 90, p.hi, 8))
      return out.join('\n')
    },
  },

  bucket: {
    about: 'Objects dropping into an S3-compatible bucket from a local client',
    draw(rng, p) {
      const out = []
      const b = { x: 770, top: 300, bot: 520, rt: 165, rb: 122, ry: 36 }
      const cw = { x: 140, y: 225, w: 250, h: 170 }
      out.push(`<g filter="url(#glow)"><rect x="${cw.x}" y="${cw.y}" width="${cw.w}" height="${cw.h}" rx="16" fill="${p.well}" stroke="url(#sweep)" stroke-width="2.4"/></g>`)
      out.push(`<path d="M${cw.x} ${cw.y + 36} H${cw.x + cw.w}" stroke="${p.line}" stroke-width="1.5"/>`)
      ;[0.35, 0.55, 0.75].forEach((o, i) => out.push(`<circle cx="${cw.x + 22 + i * 18}" cy="${cw.y + 18}" r="5" fill="${p.ink}" fill-opacity="${o}"/>`))
      for (let k = 0; k < 3; k++) {
        const y = cw.y + 66 + k * 34
        out.push(prompt(p, cw.x + 34, y - 1, k === 2 ? p.hi : p.ink, 0.6) + `<rect x="${cw.x + 52}" y="${y - 4}" width="${rng.int(60, 150)}" height="8" rx="4" fill="${k === 2 ? p.strong : p.ink}" fill-opacity="${k === 2 ? 0.85 : 0.4}"/>`)
      }
      out.push(`<path d="M${cw.x + cw.w + 8} ${cw.y + 40} C ${cw.x + cw.w + 120} ${cw.y - 130}, ${b.x - 260} 60, ${b.x - 190} 120" fill="none" stroke="url(#sweep)" stroke-width="2.4" stroke-dasharray="2 8" stroke-linecap="round"/>`)
      out.push(arrow(b.x - 192, 118, 40, p.sweep[1]))
      out.push(`<path d="M${b.x - b.rt + 4} ${b.top + 110} C ${b.x - b.rt - 90} ${b.top + 110}, ${cw.x + cw.w + 90} ${cw.y + cw.h - 30}, ${cw.x + cw.w + 10} ${cw.y + cw.h - 30}" fill="none" stroke="${p.ink}" stroke-opacity="0.45" stroke-width="1.8" stroke-dasharray="3 8" stroke-linecap="round"/>`)
      out.push(arrow(cw.x + cw.w + 9, cw.y + cw.h - 30, 180, p.ink, 7))
      out.push(`<g stroke="url(#sweep)" stroke-width="2.4"><path d="M${b.x - b.rt} ${b.top} L${b.x - b.rb} ${b.bot} A ${b.rb} ${n(b.ry * 0.85)} 0 0 0 ${b.x + b.rb} ${b.bot} L${b.x + b.rt} ${b.top} Z" fill="url(#face)"/></g>`)
      for (const t of [0.36, 0.7]) {
        const yy = n(b.top + (b.bot - b.top) * t)
        const rx = n(b.rt - (b.rt - b.rb) * t)
        out.push(`<path d="M${n(b.x - rx)} ${yy} A ${rx} ${n(b.ry * 0.85)} 0 0 0 ${n(b.x + rx)} ${yy}" fill="none" stroke="url(#sweep)" stroke-opacity="0.5" stroke-width="2"/>`)
      }
      out.push(`<ellipse cx="${b.x}" cy="${b.top}" rx="${b.rt}" ry="${b.ry}" fill="${p.raised}" stroke="url(#sweep)" stroke-width="2.6"/>`)
      out.push(`<ellipse cx="${b.x}" cy="${b.top + 4}" rx="${b.rt - 22}" ry="${b.ry - 10}" fill="url(#sweepFill)" fill-opacity="0.35"/>`)
      const cubes = []
      for (let tries = 0; cubes.length < 5 && tries < 2000; tries++) {
        const c = { x: rng.range(b.x - 120, b.x + 120), y: rng.range(70, 220) }
        if (cubes.every((o) => Math.abs(o.x - c.x) > 58 || Math.abs(o.y - c.y) > 70)) cubes.push(c)
      }
      cubes.sort((a, c) => a.y - c.y)
      const hot = rng.int(0, cubes.length - 1)
      cubes.forEach((c, i) => {
        out.push(`<path d="M${n(c.x)} ${n(c.y - 80)} L${n(c.x)} ${n(c.y - 30)}" stroke="${p.ink}" stroke-opacity="0.3" stroke-width="1.6" stroke-dasharray="2 7" stroke-linecap="round"/>`)
        const cube = isoCube(p, c.x, c.y, 24, 13, 24)
        out.push(i === hot ? `<g filter="url(#glow)">${cube}</g>` : cube)
      })
      return out.join('\n')
    },
  },

  toolrack: {
    about: "An agent driving a CMS through an MCP server's rack of 29 tools",
    draw(rng, p) {
      const out = []
      const ag = { x: 190, y: 315 }
      const s = { x: 370, y: 115, w: 390, h: 400 }
      const pg = { x: 840, y: 165, w: 180, h: 300 }
      const cols = 5
      const sw = 56
      const sh = 40
      const gx = (s.w - 44 - cols * sw) / (cols - 1)
      const gy = (s.h - 86 - 6 * sh) / 5
      const lit = new Set()
      while (lit.size < 6) lit.add(rng.int(0, 28))
      const slots = []
      for (let k = 0; k < 29; k++) {
        const c = k % cols
        const r = Math.floor(k / cols)
        slots.push({ k, x: n(s.x + 22 + c * (sw + gx)), y: n(s.y + 64 + r * (sh + gy)), on: lit.has(k) })
      }
      const rowsOn = [...new Set(slots.filter((sl) => sl.on).map((sl) => sl.y))]
      rowsOn.forEach((y, i) => {
        const ty = n(pg.y + 60 + (i * (pg.h - 120)) / Math.max(1, rowsOn.length - 1))
        out.push(`<path d="M${s.x + s.w} ${y + sh / 2} C ${s.x + s.w + 50} ${y + sh / 2}, ${pg.x - 50} ${ty}, ${pg.x} ${ty}" fill="none" stroke="url(#sweep)" stroke-opacity="0.55" stroke-width="1.8"/>`)
      })
      for (let k = 2; k >= 1; k--) out.push(`<rect x="${pg.x + k * 18}" y="${pg.y - k * 16}" width="${pg.w}" height="${pg.h}" rx="14" fill="${p.panel}" stroke="url(#sweep)" stroke-width="1.6" stroke-opacity="${n(0.5 - k * 0.15)}"/>`)
      out.push(`<g filter="url(#glow)"><rect x="${pg.x}" y="${pg.y}" width="${pg.w}" height="${pg.h}" rx="14" fill="${p.panel}" stroke="url(#sweep)" stroke-width="2.4"/></g>`)
      const im = { x: pg.x + 18, y: pg.y + 20, w: pg.w - 36, h: 96 }
      out.push(`<rect x="${im.x}" y="${im.y}" width="${im.w}" height="${im.h}" rx="8" fill="${p.raised}"/>`)
      out.push(`<path d="M${im.x + 10} ${im.y + im.h - 10} L${im.x + 52} ${im.y + 44} L${im.x + 80} ${im.y + 70} L${im.x + 104} ${im.y + 52} L${im.x + im.w - 10} ${im.y + im.h - 10} Z" fill="url(#sweepFill)" fill-opacity="0.6"/><circle cx="${im.x + im.w - 30}" cy="${im.y + 26}" r="10" fill="${p.hi}"/>`)
      out.push(`<rect x="${pg.x + 18}" y="${pg.y + 136}" width="110" height="10" rx="5" fill="${p.strong}" fill-opacity="0.85"/>`)
      for (let k = 0; k < 5; k++) out.push(`<rect x="${pg.x + 18}" y="${pg.y + 166 + k * 24}" width="${rng.int(80, pg.w - 40)}" height="7" rx="3.5" fill="${p.ink}" fill-opacity="0.4"/>`)
      out.push(`<path d="M${ag.x + 64} 300 H${s.x - 12} M${s.x - 4} 330 H${ag.x + 72}" stroke="url(#sweep)" stroke-width="2.4" stroke-linecap="round"/>`)
      out.push(arrow(s.x - 10, 300, 0, p.sweep[1]) + arrow(ag.x + 70, 330, 180, p.sweep[0]))
      out.push(`<g filter="url(#glow)"><circle cx="${ag.x}" cy="${ag.y}" r="60" fill="${p.panel}" stroke="url(#sweep)" stroke-width="2.6"/></g>`)
      const star = (x, y, r) => `M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r} Z`
      out.push(`<path d="${star(ag.x - 4, ag.y + 4, 28)}" fill="${p.hi}"/><path d="${star(ag.x + 24, ag.y - 24, 10)}" fill="${p.strong}" fill-opacity="0.8"/>`)
      out.push(`<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" rx="20" fill="${p.well}" stroke="url(#sweep)" stroke-width="2.4"/>`)
      out.push(`<path d="M${s.x} ${s.y + 44} H${s.x + s.w}" stroke="${p.line}" stroke-width="1.5"/>`)
      ;[0.35, 0.55, 0.75].forEach((o, i) => out.push(`<circle cx="${s.x + 24 + i * 18}" cy="${s.y + 22}" r="5" fill="${p.ink}" fill-opacity="${o}"/>`))
      out.push(`<rect x="${s.x + s.w - 120}" y="${s.y + 18}" width="96" height="8" rx="4" fill="${p.ink}" fill-opacity="0.35"/>`)
      for (const sl of slots) {
        out.push(`<rect x="${sl.x}" y="${sl.y}" width="${sw}" height="${sh}" rx="8" fill="${sl.on ? p.tint : p.raised}" fill-opacity="${sl.on ? 0.35 : 1}" stroke="${sl.on ? p.hi : 'none'}" stroke-width="1.8"${sl.on ? ' filter="url(#glow)"' : ''}/>`)
        out.push(`<circle cx="${n(sl.x + 13)}" cy="${n(sl.y + sh / 2)}" r="4" fill="${sl.on ? p.hi : p.soft}" fill-opacity="${sl.on ? 1 : 0.45}"/><rect x="${n(sl.x + 22)}" y="${n(sl.y + sh / 2 - 2.5)}" width="${rng.int(14, 24)}" height="5" rx="2.5" fill="${p.ink}" fill-opacity="${sl.on ? 0.8 : 0.4}"/>`)
      }
      return out.join('\n')
    },
  },

  sunset: {
    about: 'A heavy stack of VMs coming apart, replaced by one static page',
    draw(rng, p) {
      const out = []
      const c = { x: 360, y: 290 }
      const dx = 64
      const dy = 37
      const ht = 36
      const cells = []
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) cells.push({ x: c.x + (i - j) * dx, y: c.y + (i + j) * dy })
      const gone = new Set()
      while (gone.size < 3) gone.add(rng.int(0, 8))
      const stacked = new Set()
      while (stacked.size < 2) {
        const k = rng.int(0, 8)
        if (!gone.has(k)) stacked.add(k)
      }
      out.push(`<path d="M${c.x} ${c.y - 46} L${c.x + 3 * dx + 10} ${c.y + 3 * dy - 46 + 6} L${c.x} ${c.y + 6 * dy - 34} L${c.x - 3 * dx - 10} ${c.y + 3 * dy - 46 + 6} Z" fill="${p.tint}" fill-opacity="0.04" stroke="${p.ink}" stroke-opacity="0.2" stroke-width="1.4" stroke-dasharray="4 8"/>`)
      const items = []
      cells.forEach((cell, k) => {
        items.push({ y: cell.y, svg: gone.has(k) ? isoCube(p, cell.x, cell.y - ht, 38, 22, ht, { fill: false, dashed: true, opacity: 0.4 }) : isoCube(p, cell.x, cell.y - ht, 38, 22, ht, { opacity: 0.75 }) })
        if (stacked.has(k)) items.push({ y: cell.y + 0.5, svg: isoCube(p, cell.x, cell.y - 2 * ht, 38, 22, ht, { opacity: 0.6 }) })
      })
      items.sort((a, b) => a.y - b.y).forEach((it) => out.push(it.svg))
      const drift = [
        { x: 170, y: 130, s: 0.8 },
        { x: 280, y: 78, s: 0.62 },
        { x: 470, y: 108, s: 0.7 },
      ]
      for (const d of drift) {
        const hw = n(38 * d.s)
        out.push(`<path d="M${d.x + 10} ${n(d.y + 70 * d.s)} L${d.x + 24} ${n(d.y + 120 * d.s)}" stroke="${p.ink}" stroke-opacity="0.3" stroke-width="1.6" stroke-dasharray="2 7" stroke-linecap="round"/>`)
        out.push(isoCube(p, d.x, d.y, hw, n(22 * d.s), n(ht * d.s), { fill: false, dashed: true, opacity: 0.45 }))
      }
      out.push(`<path d="M610 320 C 660 260, 710 260, 760 300" fill="none" stroke="url(#sweep)" stroke-width="3" stroke-linecap="round"/>`)
      out.push(arrow(762, 302, 40, p.sweep[2], 10))
      const pg = { x: 800, y: 150, w: 210, h: 290 }
      out.push(`<g filter="url(#glow)"><rect x="${pg.x}" y="${pg.y}" width="${pg.w}" height="${pg.h}" rx="16" fill="${p.panel}" stroke="url(#sweep)" stroke-width="2.6"/></g>`)
      out.push(`<rect x="${pg.x + 22}" y="${pg.y + 30}" width="120" height="12" rx="6" fill="${p.hi}"/>`)
      for (let k = 0; k < 7; k++) out.push(`<rect x="${pg.x + 22}" y="${pg.y + 70 + k * 28}" width="${k === 6 ? 70 : rng.int(110, pg.w - 44)}" height="7" rx="3.5" fill="${p.ink}" fill-opacity="0.45"/>`)
      out.push(`<g filter="url(#glow)"><circle cx="${pg.x + pg.w}" cy="${pg.y}" r="20" fill="${p.hi}"/></g><path d="M${pg.x + pg.w - 9} ${pg.y} L${pg.x + pg.w - 3} ${pg.y + 7} L${pg.x + pg.w + 9} ${pg.y - 7}" fill="none" stroke="${p.panel}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`)
      return out.join('\n')
    },
  },
  remote: {
    about: 'An always-on box running sessions that a phone, a laptop and a browser can each pick up',
    draw(rng, p) {
      const out = []
      const bx = { x: 470, y: 205, w: 260, h: 230 }
      const ph = { x: 215, y: 330 }
      const lap = { x: 975, y: 215 }
      const web = { x: 975, y: 445 }
      const live = rng.int(0, 2)
      const rowY = [0, 1, 2].map((k) => bx.y + 82 + k * 46)
      const link = (a, b, on) =>
        `<path d="M${a.x} ${a.y} C ${n((a.x + b.x) / 2)} ${a.y}, ${n((a.x + b.x) / 2)} ${b.y}, ${b.x} ${b.y}" fill="none" stroke="${on ? p.hi : 'url(#sweep)'}" stroke-opacity="${on ? 0.95 : 0.55}" stroke-width="${on ? 2.8 : 2}"${on ? ' filter="url(#glow)"' : ' stroke-dasharray="2 8" stroke-linecap="round"'}/>`
      out.push(link({ x: ph.x + 62, y: ph.y }, { x: bx.x - 6, y: rowY[live] }, true))
      out.push(link({ x: bx.x + bx.w + 6, y: rowY[(live + 1) % 3] }, { x: lap.x - 96, y: lap.y }, false))
      out.push(link({ x: bx.x + bx.w + 6, y: rowY[(live + 2) % 3] }, { x: web.x - 100, y: web.y }, false))
      out.push(`<path d="M${lap.x - 40} ${lap.y - 70} C ${lap.x - 140} 40, ${ph.x + 120} 40, ${ph.x + 10} ${ph.y - 112}" fill="none" stroke="${p.alert}" stroke-opacity="0.85" stroke-width="2.2" stroke-dasharray="3 8" stroke-linecap="round"/>`)
      out.push(arrow(ph.x + 10, ph.y - 111, 110, p.alert))
      out.push(`<g filter="url(#glow)"><rect x="${bx.x}" y="${bx.y}" width="${bx.w}" height="${bx.h}" rx="18" fill="${p.well}" stroke="url(#sweep)" stroke-width="2.6"/></g>`)
      out.push(`<path d="M${bx.x} ${bx.y + 42} H${bx.x + bx.w}" stroke="${p.line}" stroke-width="1.5"/>`)
      ;[0.35, 0.55, 0.75].forEach((o, i) => out.push(`<circle cx="${bx.x + 22 + i * 18}" cy="${bx.y + 21}" r="5" fill="${p.ink}" fill-opacity="${o}"/>`))
      rowY.forEach((y, k) => {
        const on = k === live
        out.push(`<rect x="${bx.x + 18}" y="${y - 17}" width="${bx.w - 36}" height="34" rx="17" fill="${on ? p.tint : p.raised}" fill-opacity="${on ? 0.3 : 1}" stroke="${on ? p.hi : 'none'}" stroke-width="1.8"/>`)
        out.push(prompt(p, bx.x + 44, y - 1, on ? p.hi : p.ink, 0.6) + `<rect x="${bx.x + 62}" y="${y - 4}" width="${rng.int(70, 130)}" height="8" rx="4" fill="${on ? p.strong : p.ink}" fill-opacity="${on ? 0.85 : 0.4}"/>`)
        out.push(`<circle cx="${bx.x + bx.w - 36}" cy="${y}" r="5" fill="${on ? p.hi : p.soft}" fill-opacity="${on ? 1 : 0.45}"/>`)
      })
      const u = { x: bx.x + bx.w - 30, y: bx.y + bx.h + 34 }
      out.push(`<path d="M${u.x + 16} ${u.y} A 16 16 0 1 1 ${u.x + 11} ${u.y - 11}" fill="none" stroke="${p.soft}" stroke-width="2.4" stroke-linecap="round"/>`)
      out.push(arrow(u.x + 12, u.y - 10, -30, p.soft, 6))
      out.push(`<g filter="url(#glow)"><rect x="${ph.x - 60}" y="${ph.y - 108}" width="120" height="216" rx="24" fill="${p.panel}" stroke="url(#sweep)" stroke-width="2.6"/></g>`)
      out.push(`<rect x="${ph.x - 18}" y="${ph.y - 96}" width="36" height="7" rx="3.5" fill="${p.line}"/>`)
      out.push(`<rect x="${ph.x - 40}" y="${ph.y - 66}" width="66" height="26" rx="10" fill="${p.raised}"/><rect x="${ph.x - 22}" y="${ph.y - 28}" width="62" height="40" rx="10" fill="${p.tint}" fill-opacity="0.35" stroke="${p.hi}" stroke-width="1.6"/><rect x="${ph.x - 40}" y="${ph.y + 24}" width="52" height="26" rx="10" fill="${p.raised}"/>`)
      out.push(`<rect x="${ph.x - 40}" y="${ph.y + 72}" width="80" height="18" rx="9" fill="none" stroke="${p.ink}" stroke-opacity="0.5" stroke-width="1.6"/>`)
      out.push(`<rect x="${lap.x - 86}" y="${lap.y - 62}" width="172" height="106" rx="10" fill="${p.panel}" stroke="url(#sweep)" stroke-width="2.4"/>`)
      out.push(prompt(p, lap.x - 52, lap.y - 24, p.ink, 0.7) + `<rect x="${lap.x - 34}" y="${lap.y - 28}" width="${rng.int(50, 90)}" height="7" rx="3.5" fill="${p.ink}" fill-opacity="0.45"/><rect x="${lap.x - 64}" y="${lap.y - 4}" width="${rng.int(60, 120)}" height="7" rx="3.5" fill="${p.ink}" fill-opacity="0.3"/>`)
      out.push(`<path d="M${lap.x - 104} ${lap.y + 52} H${lap.x + 104} L${lap.x + 90} ${lap.y + 64} H${lap.x - 90} Z" fill="${p.raised}" stroke="url(#sweep)" stroke-width="2" stroke-linejoin="round"/>`)
      out.push(`<rect x="${web.x - 92}" y="${web.y - 62}" width="184" height="124" rx="12" fill="${p.panel}" stroke="url(#sweep)" stroke-width="2.4"/>`)
      out.push(`<path d="M${web.x - 92} ${web.y - 30} H${web.x + 92}" stroke="${p.line}" stroke-width="1.5"/><rect x="${web.x - 40}" y="${web.y - 53}" width="112" height="14" rx="7" fill="${p.raised}"/>`)
      ;[0.35, 0.55, 0.75].forEach((o, i) => out.push(`<circle cx="${web.x - 74 + i * 13}" cy="${web.y - 46}" r="4" fill="${p.ink}" fill-opacity="${o}"/>`))
      for (let k = 0; k < 3; k++) out.push(`<rect x="${web.x - 70}" y="${web.y - 12 + k * 22}" width="${rng.int(70, 140)}" height="7" rx="3.5" fill="${p.ink}" fill-opacity="0.4"/>`)
      return out.join('\n')
    },
  },

  usagebars: {
    about: 'A terminal with three usage bars, each marked with how much of its window has passed, repeated small in a status bar',
    draw(rng, p) {
      const out = []
      const w = { x: 250, y: 110, w: 700, h: 400 }
      out.push(`<g filter="url(#glow)"><rect x="${w.x}" y="${w.y}" width="${w.w}" height="${w.h}" rx="18" fill="${p.well}" stroke="url(#sweep)" stroke-width="2.6"/></g>`)
      out.push(`<path d="M${w.x} ${w.y + 42} H${w.x + w.w}" stroke="${p.line}" stroke-width="1.5"/>`)
      ;[0.35, 0.55, 0.75].forEach((o, i) => out.push(`<circle cx="${w.x + 26 + i * 20}" cy="${w.y + 21}" r="6" fill="${p.ink}" fill-opacity="${o}"/>`))
      out.push(prompt(p, w.x + 46, w.y + 76, p.hi, 0.9) + `<rect x="${w.x + 74}" y="${w.y + 72}" width="120" height="8" rx="4" fill="${p.strong}" fill-opacity="0.85"/>`)
      const bx = w.x + 150
      const bw = 400
      const rows = [
        { used: 0.78, passed: 0.4, label: 84, hot: true },
        { used: 0.36, passed: 0.58, label: 64 },
        { used: 0.16, passed: 0.58, label: 92 },
      ]
      rows.forEach((r, i) => {
        const y = w.y + 118 + i * 66
        const tick = n(bx + bw * r.passed)
        out.push(`<rect x="${w.x + 34}" y="${y + 13}" width="${r.label}" height="8" rx="4" fill="${p.ink}" fill-opacity="0.5"/>`)
        out.push(`<rect x="${bx}" y="${y}" width="${bw}" height="34" rx="6" fill="${p.raised}"/>`)
        out.push(`<rect x="${bx}" y="${y}" width="${n(bw * r.used)}" height="34" rx="6" fill="${r.hot ? p.alert : 'url(#sweepFill)'}" fill-opacity="${r.hot ? 0.85 : 0.9}"/>`)
        out.push(`<path d="M${tick} ${y - 8} V${y + 42}" stroke="${p.strong}" stroke-width="4" stroke-linecap="round" filter="url(#glow)"/>`)
        out.push(`<rect x="${bx + bw + 28}" y="${y + 13}" width="${rng.int(56, 88)}" height="8" rx="4" fill="${r.hot ? p.alert : p.ink}" fill-opacity="${r.hot ? 0.9 : 0.5}"/>`)
      })
      const sy = w.y + w.h - 52
      out.push(`<path d="M${w.x + 1.3} ${sy} H${w.x + w.w - 1.3} V${w.y + w.h - 18} a16.7 16.7 0 0 1 -16.7 16.7 H${w.x + 18} a16.7 16.7 0 0 1 -16.7 -16.7 Z" fill="${p.tint}" fill-opacity="0.28"/>`)
      out.push(`<rect x="${w.x + 34}" y="${sy + 22}" width="96" height="8" rx="4" fill="${p.ink}" fill-opacity="0.45"/>`)
      let x = w.x + w.w - 250
      for (const [len, fill] of [[26, p.ink], [46, p.alert], [54, p.ink], [26, p.ink], [40, p.hi]]) {
        out.push(`<rect x="${x}" y="${sy + 21}" width="${len}" height="10" rx="5" fill="${fill}" fill-opacity="${fill === p.ink ? 0.5 : 1}"/>`)
        x += len + 9
      }
      return out.join('\n')
    },
  },

  retrywait: {
    about: 'Three clients hammering an API on every tick, then one shared retry whose wait keeps doubling',
    draw(rng, p) {
      const out = []
      const x0 = 190
      const xl = 560
      const xr = 1040
      const ys = [170, 230, 290]
      ys.forEach((y) => {
        out.push(`<rect x="${x0 - 70}" y="${y - 20}" width="52" height="40" rx="8" fill="${p.panel}" stroke="url(#sweep)" stroke-width="2"/>` + prompt(p, x0 - 46, y, p.ink, 0.6))
        out.push(`<path d="M${x0} ${y} H${xl - 40}" stroke="${p.line}" stroke-width="1.6"/>`)
        for (let x = x0 + 10; x <= xl - 50; x += 18) out.push(`<rect x="${x - 3}" y="${y - 14}" width="6" height="28" rx="3" fill="${p.alert}" fill-opacity="${n(rng.range(0.6, 1))}"/>`)
      })
      ys.forEach((y) => out.push(`<path d="M${xl - 34} ${y} C ${xl + 10} ${y}, ${xl - 20} 400, ${xl + 28} 420" fill="none" stroke="url(#sweep)" stroke-opacity="0.7" stroke-width="2.2"/>`))
      const lk = { x: xl + 62, y: 420 }
      out.push(`<path d="M${lk.x - 17} ${lk.y - 18} V${lk.y - 36} A 17 17 0 0 1 ${lk.x + 17} ${lk.y - 36} V${lk.y - 18}" fill="none" stroke="${p.hi}" stroke-width="5"/>`)
      out.push(`<g filter="url(#glow)"><rect x="${lk.x - 32}" y="${lk.y - 20}" width="64" height="52" rx="10" fill="${p.panel}" stroke="${p.hi}" stroke-width="2.6"/></g>`)
      out.push(`<circle cx="${lk.x}" cy="${lk.y + 2}" r="5" fill="${p.hi}"/><path d="M${lk.x} ${lk.y + 6} V${lk.y + 18}" stroke="${p.hi}" stroke-width="3.6" stroke-linecap="round"/>`)
      const s0 = lk.x + 54
      const unit = (xr - 12 - s0) / 15
      out.push(`<path d="M${lk.x + 34} ${lk.y} H${xr}" stroke="${p.line}" stroke-width="1.8"/>`)
      const at = [0, 1, 3, 7, 15].map((k) => n(s0 + k * unit))
      at.forEach((x, i) => {
        if (i > 0) {
          const h = n(18 + (x - at[i - 1]) * 0.42)
          out.push(`<path d="M${at[i - 1]} ${lk.y - 22} Q ${n((at[i - 1] + x) / 2)} ${n(lk.y - 22 - h)} ${x} ${lk.y - 22}" fill="none" stroke="${p.soft}" stroke-width="2.2" stroke-dasharray="3 7" stroke-linecap="round"/>`)
        }
        out.push(`<rect x="${n(x - 4)}" y="${lk.y - 17}" width="8" height="34" rx="4" fill="${p.hi}" filter="url(#glow)"/>`)
      })
      const api = { x: 830, y: 150, w: 190, h: 120 }
      out.push(`<rect x="${api.x}" y="${api.y}" width="${api.w}" height="${api.h}" rx="14" fill="${p.panel}" stroke="${p.alert}" stroke-width="2.6"/>`)
      out.push(`<text x="${api.x + api.w / 2}" y="${api.y + 78}" text-anchor="middle" font-family="monospace" font-weight="700" font-size="50" fill="${p.alert}">429</text>`)
      out.push(`<path d="M${xl + 24} 210 H${api.x - 16}" stroke="${p.alert}" stroke-width="2.4" stroke-dasharray="2 8" stroke-linecap="round"/>` + arrow(api.x - 12, 210, 0, p.alert, 9))
      return out.join('\n')
    },
  },
}

function render(slug, { motif, palette, seed = 1 }) {
  const rng = makeRng(hashSeed(`${slug}:${seed}`))
  const p = PALETTES[palette]
  const body = motifs[motif].draw(rng, p)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
${defs(p)}
${background(rng)}
${body}
<rect width="${W}" height="${H}" fill="url(#vignette)"/>
${seriesMark(p)}
</svg>
`
}

function has(cmd) {
  try {
    execFileSync('which', [cmd], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}

function rasterize(svgPath, pngPath) {
  execFileSync('rsvg-convert', ['-w', String(W), '-h', String(H), '-o', pngPath, svgPath])
  const magick = has('magick') ? 'magick' : has('convert') ? 'convert' : null
  if (magick) {
    const tmp = `${pngPath}.q.png`
    execFileSync(magick, [pngPath, '-strip', '-dither', 'Riemersma', '-colors', '256', `PNG8:${tmp}`])
    renameSync(tmp, pngPath)
  }
  if (has('optipng')) execFileSync('optipng', ['-quiet', '-o2', pngPath])
  return statSync(pngPath).size
}

function usage(code) {
  const list = Object.entries(motifs).map(([k, v]) => `  ${k.padEnd(13)} ${v.about}`).join('\n')
  console.log(`usage: node scripts/make-cover.mjs <slug>... | --all [--no-png]

Each slug needs an entry in scripts/covers.json: { "motif": ..., "palette": ..., "seed": 1 }.

palettes: ${Object.keys(PALETTES).join(', ')}

motifs:
${list}`)
  process.exit(code)
}

const args = process.argv.slice(2)
if (args.includes('--list') || args.includes('-h') || args.includes('--help')) usage(0)
const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'))
const slugs = args.includes('--all') ? Object.keys(manifest) : args.filter((x) => !x.startsWith('--'))
if (!slugs.length) usage(1)
for (const slug of slugs) {
  const entry = manifest[slug]
  if (!entry) throw new Error(`${slug}: no entry in scripts/covers.json`)
  if (!motifs[entry.motif]) throw new Error(`${slug}: unknown motif ${entry.motif}`)
  if (!PALETTES[entry.palette]) throw new Error(`${slug}: unknown palette ${entry.palette}`)
}

mkdirSync(OUT_DIR, { recursive: true })
for (const slug of slugs) {
  const svgPath = join(OUT_DIR, `${slug}.svg`)
  writeFileSync(svgPath, render(slug, manifest[slug]))
  console.log(`${svgPath} (${statSync(svgPath).size} B)`)
  if (!args.includes('--no-png')) {
    const pngPath = join(OUT_DIR, `${slug}.png`)
    rmSync(pngPath, { force: true })
    console.log(`${pngPath} (${rasterize(svgPath, pngPath)} B)`)
  }
}
