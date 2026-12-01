import { Children, type ReactElement } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism'
import type { Components } from 'react-markdown'
import { CopyButton } from './CopyButton'

// oneDark's comment gray (#5c6370) is 2.3:1 on its background; this is 5.5:1.
const codeStyle = {
  ...oneDark,
  comment: { ...oneDark.comment, color: '#9ca3af' },
  prolog: { ...oneDark.prolog, color: '#9ca3af' },
  cdata: { ...oneDark.cdata, color: '#9ca3af' },
  'code[class*="language-"]': { ...oneDark['code[class*="language-"]'], fontFamily: 'var(--font-mono)' },
  'pre[class*="language-"]': { ...oneDark['pre[class*="language-"]'], fontFamily: 'var(--font-mono)' },
}

interface MarkdownProps {
  content: string
}

// Prevent XSS via javascript: and other dangerous URL protocols
function isSafeUrl(url: string): boolean {
  if (!url) return false
  const trimmed = url.trim().toLowerCase()
  // Block dangerous protocols
  if (trimmed.startsWith('javascript:')) return false
  if (trimmed.startsWith('vbscript:')) return false
  if (trimmed.startsWith('data:text/html')) return false
  return true
}

type HastNode = { type: string; value?: string; children?: HastNode[] }

function textOf(node: HastNode | undefined): string {
  if (!node) return ''
  if (node.type === 'text') return node.value ?? ''
  return (node.children ?? []).map(textOf).join('')
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s/g, '-')
}

export function Markdown({ content }: MarkdownProps) {
  if (!content) return null

  const usedIds = new Set<string>()
  function uniqueId(text: string): string {
    const base = slugify(text) || 'section'
    let id = base
    for (let i = 1; usedIds.has(id); i++) id = `${base}-${i}`
    usedIds.add(id)
    return id
  }

  function heading(Tag: 'h2' | 'h3' | 'h4'): Components['h2'] {
    return function Heading({ node, children, ...props }) {
      // remark-gfm's footnote label heading already carries its own id.
      if (props.id) return <Tag {...props}>{children}</Tag>
      const title = textOf(node)
      const id = uniqueId(title)
      return (
        <Tag id={id}>
          {children}
          <a className="heading-anchor" href={`#${id}`} aria-label={`Link to section: ${title}`}>
            #
          </a>
        </Tag>
      )
    }
  }

  const components: Components = {
    h2: heading('h2'),
    h3: heading('h3'),
    h4: heading('h4'),
    // Fenced blocks arrive as <pre><code>; a fence without a language has no className,
    // so the block/inline decision has to be made here rather than in `code`.
    pre({ children }) {
      const code = children as ReactElement<{ className?: string; children?: unknown }>
      const match = /language-(\w+)/.exec(code.props.className || '')
      const text = String(code.props.children).replace(/\n$/, '')
      return (
        <div className="code-block">
          <div className="code-block-bar">
            <span className="code-lang">{match ? match[1] : 'text'}</span>
            <CopyButton text={text} />
          </div>
          <SyntaxHighlighter
            style={codeStyle}
            language={match ? match[1] : 'text'}
            customStyle={{ margin: 0, borderRadius: '0 0 0.5rem 0.5rem' }}
            tabIndex={0}
          >
            {text}
          </SyntaxHighlighter>
        </div>
      )
    },
    code({ children }) {
      return <code className="inline-code">{children}</code>
    },
    a({ node: _node, href, children, ...props }) {
      // Sanitize href to prevent javascript: XSS
      const sanitizedHref = href && isSafeUrl(href) ? href : '#'
      const isExternal = sanitizedHref?.startsWith('http')
      return (
        <a
          href={sanitizedHref}
          target={isExternal ? '_blank' : undefined}
          rel={isExternal ? 'noopener noreferrer' : undefined}
          {...props}
        >
          {'data-footnote-backref' in props
            ? // U+FE0E keeps iOS from drawing the back arrow as a color emoji.
              Children.map(children, (child) => (child === '\u21a9' ? '\u21a9\ufe0e' : child))
            : children}
        </a>
      )
    },
    table({ node: _node, children, ...props }) {
      return (
        <div className="table-wrapper" tabIndex={0}>
          <table {...props}>{children}</table>
        </div>
      )
    },
    // A paragraph holding only an image would wrap the <figure> in a <p>, which is invalid HTML.
    p({ node, children }) {
      const only = node?.children.length === 1 ? node.children[0] : undefined
      if (only?.type === 'element' && only.tagName === 'img') return <>{children}</>
      return <p>{children}</p>
    },
    // ![alt](src "caption"): alt is for screen readers, the optional title is the visible caption.
    img({ src, alt, title }) {
      const srcString = typeof src === 'string' ? src : ''
      const sanitizedSrc = srcString && isSafeUrl(srcString) ? srcString : ''
      if (!sanitizedSrc) return null
      return (
        <figure className={title ? 'markdown-figure numbered' : 'markdown-figure'}>
          {/\.(mp4|webm)$/i.test(sanitizedSrc) ? (
            <video src={sanitizedSrc} aria-label={alt || undefined} controls preload="metadata" playsInline />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- dynamic markdown images
            <img src={sanitizedSrc} alt={alt || ''} loading="lazy" />
          )}
          {title && <figcaption>{title}</figcaption>}
        </figure>
      )
    },
  }

  return (
    <div className="markdown-content">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {content}
      </ReactMarkdown>
    </div>
  )
}
