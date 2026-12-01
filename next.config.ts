import type { NextConfig } from 'next'
import { IMAGE_WIDTHS } from './src/lib/image-widths.mjs'

const nextConfig: NextConfig = {
  output: 'export',
  trailingSlash: true,
  images: {
    loader: 'custom',
    loaderFile: './src/lib/image-loader.ts',
    deviceSizes: IMAGE_WIDTHS,
    imageSizes: [],
  },
}

export default nextConfig
