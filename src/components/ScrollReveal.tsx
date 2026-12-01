'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'

const UNITS = '.card-grid > *, .card-list-wide > *'

// Cards that start below the fold fade up once as they scroll into view. Anything already
// on screen is left alone, so nothing the visitor can see is ever hidden.
export function ScrollReveal() {
  const pathname = usePathname()

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return

    const pending = [...document.querySelectorAll<HTMLElement>(UNITS)].filter(
      (el) => el.getBoundingClientRect().top > window.innerHeight,
    )
    const observer = new IntersectionObserver(
      (entries) => {
        entries
          .filter((entry) => entry.isIntersecting)
          .forEach((entry, i) => {
            const el = entry.target as HTMLElement
            observer.unobserve(el)
            el.style.setProperty('--reveal-delay', `${Math.min(i, 6) * 70}ms`)
            el.dataset.reveal = 'shown'
            const done = (event: TransitionEvent) => {
              if (event.target !== el || event.propertyName !== 'opacity') return
              el.removeEventListener('transitionend', done)
              el.style.removeProperty('--reveal-delay')
              delete el.dataset.reveal
            }
            el.addEventListener('transitionend', done)
          })
      },
      { rootMargin: '0px 0px -8% 0px' },
    )
    for (const el of pending) {
      el.dataset.reveal = 'pending'
      observer.observe(el)
    }
    return () => {
      observer.disconnect()
      for (const el of pending) delete el.dataset.reveal
    }
  }, [pathname])

  return null
}
