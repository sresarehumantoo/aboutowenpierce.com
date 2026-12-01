import type { ImageLoaderProps } from 'next/image'

// Raster images under /images/ have WebP variants at each IMAGE_WIDTHS entry, written by
// scripts/optimize-images.mjs. next.config limits requested widths to that list.
export default function imageLoader({ src, width }: ImageLoaderProps) {
  if (!/^\/images\/.+\.(png|jpe?g)$/i.test(src)) return src
  return `/_img${src.replace(/\.\w+$/, '')}-${width}.webp`
}
