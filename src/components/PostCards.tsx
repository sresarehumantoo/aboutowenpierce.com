import Link from 'next/link'
import Image from 'next/image'
import type { Post } from '@/lib/content'
import { formatDate } from '@/lib/format'

// Upper bounds of the rendered card width for the grids in globals.css.
export const CARD_SIZES = {
  2: '(min-width: 1200px) 660px, (min-width: 700px) 50vw, 100vw',
  3: '(min-width: 1200px) 440px, (min-width: 640px) 50vw, 100vw',
}

interface Props {
  posts: Post[]
  columns?: 2 | 3
}

export function PostCards({ posts, columns = 3 }: Props) {
  if (posts.length === 0) {
    return (
      <p style={{ gridColumn: '1 / -1', textAlign: 'center', color: 'var(--color-text-secondary)' }}>
        No posts yet. Check back soon!
      </p>
    )
  }

  return (
    <div className={`card-grid cols-${columns}`}>
      {posts.map((post) => (
        <Link key={post.slug} href={`/blog/${post.slug}`} className="card">
          <div className="card-image">
            <Image
              src={post.featuredImage || '/images/code-screen.jpg'}
              alt={`${post.title} - blog post thumbnail`}
              width={1200}
              height={630}
              sizes={CARD_SIZES[columns]}
            />
          </div>
          <div className="card-content">
            {columns === 2 ? (
              <h2 className="card-title">{post.title}</h2>
            ) : (
              <h3 className="card-title">{post.title}</h3>
            )}
            {post.excerpt && <p className="card-excerpt">{post.excerpt}</p>}
            <div className="card-meta">
              <time dateTime={post.publishedAt}>{formatDate(post.publishedAt, columns === 2 ? 'long' : 'short')}</time>
            </div>
          </div>
        </Link>
      ))}
    </div>
  )
}
