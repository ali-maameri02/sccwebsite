import fintechHero from '../assets/fintech-hero.webp'
import './hero-artwork.css'

/** Approved AI × FinTech artwork, kept uncropped and unmirrored in every locale. */
export function HeroArtwork() {
  return <div className="hero-artwork" aria-hidden="true">
    <img
      src={fintechHero}
      width="1536"
      height="1024"
      alt=""
      loading="eager"
      fetchPriority="high"
      decoding="async"
    />
  </div>
}
