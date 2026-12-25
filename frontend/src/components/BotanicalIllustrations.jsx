/* ==========================================================================
   Real-Life Botanical Photography Frames
   Replaces legacy flat SVG/stickman illustrations across all pages.
   ========================================================================== */
import authGardenGate from '../assets/auth-garden-gate.jpg'
import editorialAbout from '../assets/editorial-about.jpg'
import editorialFeature from '../assets/editorial-feature.jpg'
import editorialProcess1 from '../assets/editorial-process-1.jpg'
import editorialProcess2 from '../assets/editorial-process-2.jpg'
import editorialProcess4 from '../assets/editorial-process-4.jpg'
import heroBougainvilleaGrass from '../assets/hero-bougainvillea-grass.jpg'
import terracePottedPlants from '../assets/terrace-potted-plants.jpg'

function RealPhotoFrame({ src, alt, className = '', ratio = '4 / 3' }) {
  return (
    <div
      className={`real-photo-frame ${className}`.trim()}
      style={{ aspectRatio: ratio }}
    >
      <img src={src} alt={alt} loading="lazy" />
    </div>
  )
}

export function WelcomeBotanicalScene({ className = '' }) {
  return (
    <RealPhotoFrame
      src={heroBougainvilleaGrass}
      alt="Sunlit tropical lawn with blooming bougainvillea"
      className={className}
      ratio="16 / 10"
    />
  )
}

export function PottedPlantIllustration({ variant = 'monstera', className = '' }) {
  const src = variant === 'terracotta' ? editorialProcess4 : terracePottedPlants
  return (
    <RealPhotoFrame
      src={src}
      alt="Tropical potted plants arranged on a sunlit stone terrace"
      className={`real-photo-frame-sm ${className}`.trim()}
      ratio="1 / 1"
    />
  )
}

export function GardenPlanningIllustration({ className = '' }) {
  return (
    <RealPhotoFrame
      src={terracePottedPlants}
      alt="Well-arranged tropical garden terrace and potted plants"
      className={className}
      ratio="4 / 3"
    />
  )
}

export function GardenerCareIllustration({ className = '' }) {
  return (
    <RealPhotoFrame
      src={editorialFeature}
      alt="Freshly tended tropical residential garden"
      className={className}
      ratio="4 / 3"
    />
  )
}

export function EmptyGardenIllustration({ className = '' }) {
  return (
    <RealPhotoFrame
      src={editorialAbout}
      alt="Calm sunlit garden lawn ready for your next project"
      className={className}
      ratio="16 / 10"
    />
  )
}

export function BotanicalCornerAccent() {
  return null
}

export function WateringGardenScene({ className = '' }) {
  return (
    <RealPhotoFrame
      src={editorialProcess2}
      alt="Garden maintenance and plant care"
      className={className}
      ratio="4 / 3"
    />
  )
}

export function LoginBotanicalScene({ className = '' }) {
  return (
    <RealPhotoFrame
      src={authGardenGate}
      alt="Sunlit wooden garden gate framed by olive foliage and bougainvillea"
      className={`real-photo-frame-auth ${className}`.trim()}
      ratio="4 / 3"
    />
  )
}

export function RegisterBotanicalScene({ className = '' }) {
  return (
    <RealPhotoFrame
      src={editorialProcess1}
      alt="Lush green garden entryway welcoming new members"
      className={`real-photo-frame-auth ${className}`.trim()}
      ratio="4 / 3"
    />
  )
}

export function LogoutBotanicalScene({ className = '' }) {
  return (
    <RealPhotoFrame
      src={authGardenGate}
      alt="Sunlit garden gate"
      className={`real-photo-frame-logout ${className}`.trim()}
      ratio="16 / 10"
    />
  )
}

export function BougainvilleaBranch() {
  return null
}
