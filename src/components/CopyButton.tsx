'use client'

import { useEffect, useState, type MouseEvent } from 'react'
import { CheckIcon, CopyIcon } from './Icons'

export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  const [fromKeyboard, setFromKeyboard] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])

  async function copy(event: MouseEvent<HTMLButtonElement>) {
    // A keyboard-activated click has detail 0; it gets a plain state change, no crossfade.
    setFromKeyboard(event.detail === 0)
    await navigator.clipboard.writeText(text)
    setCopied(true)
  }

  return (
    <button
      type="button"
      className="code-copy"
      onClick={copy}
      aria-label={copied ? 'Copied' : 'Copy code'}
      data-copied={copied || undefined}
      data-keyboard={fromKeyboard || undefined}
    >
      <span className="code-copy-icons" aria-hidden="true">
        <CopyIcon size={14} className="code-copy-icon" />
        <CheckIcon size={14} className="code-copy-icon code-copy-check" />
      </span>
      <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
    </button>
  )
}
