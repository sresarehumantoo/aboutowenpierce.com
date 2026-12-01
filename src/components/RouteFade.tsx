'use client'

import { useState } from 'react'
import { usePathname } from 'next/navigation'

// Keyed by path so each client navigation mounts a fresh wrapper whose CSS fade-in runs.
// The page the visitor lands on isn't faded, so its first paint isn't held back.
export function RouteFade({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const [landingPath] = useState(pathname)
  const [navigated, setNavigated] = useState(false)
  if (!navigated && pathname !== landingPath) setNavigated(true)

  return (
    <div key={pathname} className={navigated ? 'route-fade' : undefined}>
      {children}
    </div>
  )
}
