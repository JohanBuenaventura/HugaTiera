import { MapPin } from 'lucide-react'

export default function PagePhotoHero({
  image,
  badge,
  title,
  subtitle,
  actions = null,
  children = null,
  compact = false,
  badgeIcon: BadgeIcon = MapPin,
}) {
  return (
    <header className={`marketplace-photo-hero${compact ? ' is-compact' : ''}`}>
      <img
        src={image}
        alt=""
        className="marketplace-photo-hero-bg"
        aria-hidden="true"
      />
      <div className="marketplace-photo-hero-scrim" aria-hidden="true" />
      <div className="marketplace-photo-hero-inner">
        <div className="marketplace-photo-hero-copy">
          {badge && (
            <span className="marketplace-photo-hero-badge">
              {BadgeIcon && <BadgeIcon size={13} aria-hidden="true" />}
              {badge}
            </span>
          )}
          <h1>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
          {children}
        </div>
        {actions && <div className="marketplace-photo-hero-actions">{actions}</div>}
      </div>
    </header>
  )
}
