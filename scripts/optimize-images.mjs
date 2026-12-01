#!/usr/bin/env node
// Writes resized WebP variants of the site's raster images to public/_img/, which
// src/lib/image-loader.ts points next/image at. Runs before `next build` and `next dev`;
// a variant newer than its source is left alone.
//
//   node scripts/optimize-images.mjs

import { readdirSync, statSync, mkdirSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { IMAGE_WIDTHS } from '../src/lib/image-widths.mjs'

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public')
const SOURCE = join(PUBLIC, 'images')
const OUT = join(PUBLIC, '_img')

function* rasters(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) yield* rasters(path)
    else if (/\.(png|jpe?g)$/i.test(entry.name)) yield path
  }
}

const mtime = (path) => {
  try {
    return statSync(path).mtimeMs
  } catch {
    return 0
  }
}

let written = 0
const jobs = []
for (const source of rasters(SOURCE)) {
  const base = join(OUT, relative(PUBLIC, source).replace(/\.\w+$/, ''))
  const sourceTime = mtime(source)
  for (const width of IMAGE_WIDTHS) {
    const target = `${base}-${width}.webp`
    if (mtime(target) > sourceTime) continue
    mkdirSync(dirname(target), { recursive: true })
    // Every width gets a file, even past the source's size, so the loader never needs to
    // know an image's dimensions; withoutEnlargement keeps those at the source size.
    jobs.push(
      sharp(source)
        .resize({ width, withoutEnlargement: true })
        .webp({ quality: 78, effort: 5 })
        .toFile(target)
        .then(() => written++),
    )
  }
}
await Promise.all(jobs)
console.log(`optimize-images: ${written} variant(s) written`)
