import Image from 'next/image'

type PageHeroProps = {
  title: string
  subtitle: string
  image?: string
}

export function PageHero({ title, subtitle, image }: PageHeroProps) {
  return (
    <section
      className="hero hero-page"
      style={image ? undefined : { background: 'linear-gradient(135deg, #2563eb 0%, #7c3aed 100%)' }}
    >
      {image && <HeroImage src={image} />}
      <div className="container">
        <h1 style={{ color: '#fff' }}>{title}</h1>
        <p style={{ color: 'rgba(255, 255, 255, 0.9)' }}>{subtitle}</p>
      </div>
    </section>
  )
}

// An <img> rather than a CSS background so the preload scanner finds it, it gets a srcset,
// and it can be preloaded as the page's LCP element.
export function HeroImage({ src }: { src: string }) {
  return (
    <div className="hero-media">
      <Image src={src} alt="" fill sizes="100vw" preload fetchPriority="high" />
    </div>
  )
}
