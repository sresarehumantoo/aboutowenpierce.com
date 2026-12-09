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
