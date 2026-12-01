'use client'

import { useState, useEffect, useSyncExternalStore } from 'react'

interface TypeWriterProps {
  text: string
  delay?: number
  className?: string
  style?: React.CSSProperties
}

const subscribeNever = () => () => {}

function wasPlayed(key: string) {
  try {
    return sessionStorage.getItem(key) !== null
  } catch {
    return true
  }
}

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia('(prefers-reduced-motion: reduce)')
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

export function TypeWriter({ text, delay = 100, className, style }: TypeWriterProps) {
  const key = `typewriter:${text}`
  const played = useSyncExternalStore(subscribeNever, () => wasPlayed(key), () => false)
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    () => false,
  )
  const instant = played || reducedMotion
  const [count, setCount] = useState(0)

  useEffect(() => {
    if (instant) return
    let i = 0
    const interval = setInterval(() => {
      i += 1
      setCount(i)
      if (i >= text.length) clearInterval(interval)
    }, delay)
    return () => {
      clearInterval(interval)
      // Marked on the way out rather than at mount, so it can't flip mid-animation and
      // StrictMode's discarded first run in development (no keystrokes yet) doesn't count.
      if (i > 0) {
        try {
          sessionStorage.setItem(key, '1')
        } catch {}
      }
    }
  }, [delay, text, key, instant])

  const shown = instant ? text.length : count

  // The full text is in the DOM from the first (static) render so crawlers and screen
  // readers get the real heading; the animated copy is decorative.
  return (
    <span className={className} style={style}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {text.slice(0, shown)}
        {!played && (
          <span className={`typewriter-cursor${shown >= text.length ? ' typewriter-cursor-done' : ''}`}>|</span>
        )}
      </span>
    </span>
  )
}
