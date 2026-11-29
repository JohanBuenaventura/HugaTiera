import { useCallback } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  CalendarDays,
  ClipboardList,
  MessageCircle,
  Sprout,
} from 'lucide-react'
import AppSidebar from '../components/AppSidebar'
import { useAuth } from '../hooks/useAuth'
import { bookingsApi, formatStatusLabel, getStatusBadgeClass } from '../services/bookings'
import { inquiriesApi } from '../services/inquiries'
import { buildProfileForm, formatUserFullName, initialProfile, profileApi } from '../services/profiles'
import { servicesApi } from '../services/services'
import { shortDate, useMobileResource } from './mobileHelpers'
import { MobileCard, MobileLoading, MobileNotice, MobileScreen } from './MobileUi'
import MobileGardenerBusiness from './MobileGardenerBusiness'
import MobileGardenerWork from './MobileGardenerWork'

function MobileOverview() {
  const { user } = useAuth()
  const load = useCallback(async () => {
    const [profile, inquiryData, bookingData, serviceData] = await Promise.all([
      profileApi.get(),
      inquiriesApi.list(),
      bookingsApi.list(),
      servicesApi.mine(),
    ])
    return {
      counts: profile.counts || {},
      displayName: formatUserFullName(buildProfileForm(profile, initialProfile)) || user?.firstName || 'Gardener',
      inquiries: (inquiryData.inquiries || []).slice(0, 4),
      bookings: (bookingData.bookings || []).slice(0, 4),
      services: (serviceData.services || []).slice(0, 3),
    }
  }, [user?.firstName])

  const { data, loading, error, reload } = useMobileResource(load)

  if (loading) return <MobileScreen title="Overview"><MobileLoading /></MobileScreen>
  if (error && !data) return <MobileScreen title="Overview"><MobileNotice error={error} /></MobileScreen>

  const counts = data?.counts || {}
  const firstName = String(data?.displayName || 'Gardener').split(' ')[0]

  return (
    <MobileScreen
      title={`Hi, ${firstName}.`}
      subtitle="Here’s what needs your attention today."
      action={<Link className="mobile-avatar-link" to="/dashboard?tab=profile" aria-label="Open profile">{firstName.charAt(0)}</Link>}
    >
      <MobileNotice error={error} />

      <section className="mobile-hero-card">
        <div className="mobile-hero-copy">
          <span className="mobile-hero-kicker">Gardener workspace</span>
          <h2>Keep the work moving.</h2>
          <p>Review new requests, confirm payments, and update today’s schedule.</p>
        </div>
        <Link className="mobile-primary-button" to="/inquiries?tab=open">Find open requests</Link>
      </section>

      <div className="mobile-stat-grid">
        <Link className="mobile-stat-tile" to="/inquiries">
          <ClipboardList size={18} aria-hidden="true" />
          <strong>{counts.inquiries ?? 0}</strong>
          <span>Inquiries</span>
        </Link>
        <Link className="mobile-stat-tile" to="/bookings">
          <CalendarDays size={18} aria-hidden="true" />
          <strong>{counts.bookings ?? 0}</strong>
          <span>Bookings</span>
        </Link>
        <Link className="mobile-stat-tile" to="/dashboard?tab=services">
          <Sprout size={18} aria-hidden="true" />
          <strong>{counts.services ?? 0}</strong>
          <span>Services</span>
        </Link>
      </div>

      <section className="mobile-section">
        <div className="mobile-section-heading">
          <h2>Quick actions</h2>
        </div>
        <div className="mobile-action-grid">
          <Link to="/inquiries?tab=open">
            <ClipboardList size={20} aria-hidden="true" />
            <strong>Send an offer</strong>
            <span>Open requests board</span>
          </Link>
          <Link to="/dashboard?tab=calendar">
            <CalendarDays size={20} aria-hidden="true" />
            <strong>Schedule</strong>
            <span>Jobs and blocked dates</span>
          </Link>
          <Link to="/dashboard?tab=services">
            <Sprout size={20} aria-hidden="true" />
            <strong>My services</strong>
            <span>Edit listings</span>
          </Link>
          <Link to="/messages">
            <MessageCircle size={20} aria-hidden="true" />
            <strong>Messages</strong>
            <span>Client conversations</span>
          </Link>
        </div>
      </section>

      <section className="mobile-section">
        <div className="mobile-section-heading">
          <h2>Next bookings</h2>
          <Link to="/bookings">See all</Link>
        </div>
        {(data?.bookings || []).length === 0 ? (
          <p className="mobile-muted">No bookings yet. Your confirmed work will appear here.</p>
        ) : (
          <div className="mobile-card-stack">
            {data.bookings.map((booking) => (
              <MobileCard
                key={booking.id}
                title={booking.service_title || 'Gardening service'}
                meta={`${shortDate(booking.scheduled_start)} · ${booking.client_name || 'Client'}`}
                status={formatStatusLabel(booking.booking_stage || booking.status)}
                to={`/bookings/${booking.id}`}
              >
                <span className={getStatusBadgeClass(booking.payment_status)}>
                  {formatStatusLabel(booking.payment_status)}
                </span>
              </MobileCard>
            ))}
          </div>
        )}
      </section>

      <section className="mobile-section">
        <div className="mobile-section-heading">
          <h2>Recent inquiries</h2>
          <Link to="/inquiries">See all</Link>
        </div>
        {(data?.inquiries || []).length === 0 ? (
          <p className="mobile-muted">No direct inquiries yet. Check the open board for new work.</p>
        ) : (
          <div className="mobile-card-stack">
            {data.inquiries.map((inquiry) => (
              <MobileCard
                key={inquiry.id}
                title={inquiry.subject || `Request #${inquiry.id}`}
                meta={`${inquiry.location || 'Zamboanga City'} · ${shortDate(inquiry.created_at)}`}
                status={formatStatusLabel(inquiry.status)}
                to={`/inquiries/${inquiry.id}`}
              >
                {inquiry.my_quotation_status && <span className="mobile-inline-note">Your offer: {formatStatusLabel(inquiry.my_quotation_status)}</span>}
              </MobileCard>
            ))}
          </div>
        )}
      </section>

      <button className="mobile-secondary-button" type="button" onClick={reload}>Refresh data</button>
    </MobileScreen>
  )
}

export default function MobileGardenerApp() {
  const location = useLocation()
  const params = new URLSearchParams(location.search)
  const tab = params.get('tab') || 'overview'
  const path = location.pathname
  const inquiryMatch = path.match(/^\/inquiries\/([^/]+)$/)
  const bookingMatch = path.match(/^\/bookings\/([^/]+)$/)

  let screen = <MobileOverview />
  if (inquiryMatch) {
    screen = <MobileGardenerWork screen="inquiry-detail" id={decodeURIComponent(inquiryMatch[1])} />
  } else if (path === '/inquiries') {
    screen = <MobileGardenerWork screen="inquiries" tab={params.get('tab') || 'mine'} />
  } else if (bookingMatch) {
    screen = <MobileGardenerWork screen="booking-detail" id={decodeURIComponent(bookingMatch[1])} />
  } else if (path === '/bookings') {
    screen = <MobileGardenerWork screen="bookings" />
  } else if (path === '/messages') {
    screen = <MobileGardenerWork screen="messages" />
  } else if (path === '/notifications') {
    screen = <MobileGardenerWork screen="notifications" />
  } else if (tab === 'services') {
    screen = <MobileGardenerBusiness screen="services" />
  } else if (tab === 'portfolio') {
    screen = <MobileGardenerBusiness screen="portfolio" />
  } else if (tab === 'clerks') {
    screen = <MobileGardenerBusiness screen="clerks" />
  } else if (tab === 'calendar') {
    screen = <MobileGardenerBusiness screen="schedule" />
  } else if (path === '/profile' || tab === 'profile') {
    screen = <MobileGardenerBusiness screen="profile" />
  }

  return (
    <>
      <AppSidebar />
      <main className="mobile-app mobile-gardener-app" id="main-content">
        {screen}
      </main>
    </>
  )
}
