'use client'

import { useEffect, useRef, type CSSProperties } from 'react'

const REST = 'rotateX(-30deg) rotateY(-45deg)'
const SPUN = 'rotateX(-390deg) rotateY(315deg)'

// [x, y, z, tone]: a 2x2x2 stack with y up; tone picks the palette entry in globals.css.
const BLOCKS = [
  [-1, -1, -1, 0],
  [1, -1, -1, 1],
  [-1, -1, 1, 2],
  [1, -1, 1, 0],
  [-1, 1, -1, 3],
  [1, 1, -1, 4],
  [-1, 1, 1, 5],
  [1, 1, 1, 3],
]

const FACES = ['front', 'back', 'right', 'left', 'top', 'bottom']

const ASSEMBLED_KEY = 'logo-assembled'

interface Logo3DProps {
  isSpinning: boolean
  onSpinComplete: () => void
}

export function Logo3D({ isSpinning, onSpinComplete }: Logo3DProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const cubeRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = containerRef.current
    // The desktop and mobile navs each render a logo; only the visible one plays.
    if (!container || container.getClientRects().length === 0) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    try {
      if (sessionStorage.getItem(ASSEMBLED_KEY)) return
    } catch {
      return
    }

    const gap = (container.offsetWidth / 4.1) * 0.2
    let animations: Animation[] = []
    const timer = setTimeout(() => {
      try {
        sessionStorage.setItem(ASSEMBLED_KEY, '1')
      } catch {}
      const blocks = container.querySelectorAll<HTMLElement>('.logo-block')
      animations = Array.from(blocks, (block, i) => {
        const [x, y, z] = BLOCKS[i]
        const apart = `${x * gap}px ${-y * gap}px ${z * gap}px`
        // `translate` composes with the block's own transform, so this never touches the
        // resting layout or the cube-level spin.
        return block.animate(
          [
            { translate: '0px 0px 0px', easing: 'cubic-bezier(0.33, 1, 0.68, 1)' },
            { translate: apart, offset: 0.35, easing: 'cubic-bezier(0.34, 1.25, 0.64, 1)' },
            { translate: '0px 0px 0px' },
          ],
          { duration: 640, delay: (1 - y) * 30 },
        )
      })
    }, 650)
    return () => {
      clearTimeout(timer)
      animations.forEach((a) => a.cancel())
    }
  }, [])

  useEffect(() => {
    const cube = cubeRef.current
    if (!isSpinning || !cube) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onSpinComplete()
      return
    }
    const spin = cube.animate([{ transform: REST }, { transform: SPUN }], {
      duration: 1000,
      easing: 'cubic-bezier(0.33, 1, 0.67, 1)',
    })
    spin.finished.then(onSpinComplete, () => {})
    return () => spin.cancel()
  }, [isSpinning, onSpinComplete])

  return (
    <div className="logo-3d-container" aria-hidden="true" ref={containerRef}>
      <div className="logo-cube" ref={cubeRef}>
        {BLOCKS.map(([x, y, z, tone], i) => (
          <div
            key={i}
            className={`logo-block logo-tone-${tone}`}
            style={{ '--x': x, '--y': y, '--z': z } as CSSProperties}
          >
            {FACES.map((face) => (
              <span key={face} className={`logo-face logo-face-${face}`} />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
