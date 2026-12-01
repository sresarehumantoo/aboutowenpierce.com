import { ViewTransition } from 'react'

const PAGE_CLASSES = {
  'nav-forward': 'page-forward',
  'nav-back': 'page-back',
  default: 'page',
}

// Lives in each page rather than the layout: layouts persist across navigations, so
// enter and exit would never fire there.
export function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter={PAGE_CLASSES} exit={PAGE_CLASSES} default="none">
      {children}
    </ViewTransition>
  )
}
