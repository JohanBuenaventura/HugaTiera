import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, ClipboardList, MessageCircle, Sparkles, Wrench } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import {
  bookingsApi,
  formatStatusLabel,
  getStatusBadgeClass,
} from '../services/bookings'
import { inquiriesApi } from '../services/inquiries'
import {
  buildProfileForm,
  formatUserFullName,
  initialProfile,
  profileApi,
} from '../services/profiles'
import { servicesApi } from '../services/services'
import { shortDate, useMobileResource } from './mobileHelpers'
import { MobileCard, MobileEmpty, MobileLoading, MobileNotice, MobileScreen } from './MobileUi'

export default function MobileClientOverview() {
  const { user } = useAuth()
  const load = useCallback(async () => {
    const [profile, inquiryData, bookingData, serviceData] = await Promise.all([
      profileApi.get(),
      inquiriesApi.list(),
      bookingsApi.list(),
      servicesApi.list({ limit: 3 }).catch(() => ({ services: [], pagination: { total: 0 } })),
    ])
    return {
      counts: profile.counts || {},
      displayName: formatUserFullName(buildProfileForm(profile, initialProfile)) || user?.firstName || 'Client',
      inquiries: (inquiryData.inquiries || []).slice(0, 4),
      bookings: (bookingData.bookings || []).slice(0, 3),
      services: (serviceData.services || []).slice(0, 3),
      serviceTotal: serviceData.pagination?.total ?? (serviceData.services || []).length,
    }
  }, [user?.firstName])

  const { data, loading, error, reload } = useMobileResource(load)

  if (loading) return <MobileScreen title="Overview"><MobileLoading /></MobileScreen>
  if (error && !data) return <MobileScreen title="Overview"><MobileNotice error={error} /></MobileScreen>

  const counts = data?.counts || {}
  const firstName = String(data?.displayName || 'Client').split(' ')[0]

  return (
    <MobileScreen
      title={`Hi, ${firstName}.`}
      subtitle="Your garden work, all in one place."
      action={<Link className="mobile-avatar-link" to="/profile" aria-label="Open profile">{firstName.charAt(0)}</Link>}
    >
      <MobileNotice error={error} />

      <section className="mobile-hero-card mobile-client-hero">
        <div className="mobile-hero-copy">
          <span className="mobile-hero-kicker">Client workspace</span>
          <h2>Tell us what your garden needs.</h2>
          <p>Share a photo, compare local gardeners, and agree on the work before anything is booked.</p>
        </div>
        <Link className="mobile-primary-button" to="/inquiries/new?type=general">Describe a garden job</Link>
      </section>

      <div className="mobile-stat-grid">
        <Link className="mobile-stat-tile" to="/inquiries">
          <ClipboardList size={18} aria-hidden="true" />
          <strong>{counts.inquiries ?? data?.inquiries?.length ?? 0}</strong>
          <span>Requests</span>
        </Link>
        <Link className="mobile-stat-tile" to="/bookings">
          <CalendarDays size={18} aria-hidden="true" />
          <strong>{counts.bookings ?? data?.bookings?.length ?? 0}</strong>
          <span>Bookings</span>
        </Link>
        <Link className="mobile-stat-tile" to="/services">
          <Wrench size={18} aria-hidden="true" />
          <strong>{data?.serviceTotal ?? 0}</strong>
          <span>Services</span>
        </Link>
      </div>

      <section className="mobile-section">
        <div className="mobile-section-heading"><h2>Quick actions</h2></div>
        <div className="mobile-action-grid">
          <Link to="/inquiries/new?type=general">
            <ClipboardList size={20} aria-hidden="true" />
            <strong>Open request</strong>
            <span>Let gardeners send offers</span>
          </Link>
          <Link to="/services">
            <Wrench size={20} aria-hidden="true" />
            <strong>Find a gardener</strong>
            <span>Browse local services</span>
          </Link>
          <Link to="/assistant">
            <Sparkles size={20} aria-hidden="true" />
            <strong>Plan with AI</strong>
            <span>Ideas for your garden</span>
          </Link>
          <Link to="/messages">
            <MessageCircle size={20} aria-hidden="true" />
            <strong>Messages</strong>
            <span>Talk with providers</span>
          </Link>
        </div>
      </section>

      <section className="mobile-section">
        <div className="mobile-section-heading">
          <h2>Recent requests</h2>
          <Link to="/inquiries">See all</Link>
        </div>
        {(data?.inquiries || []).length === 0 ? (
          <MobileEmpty
            title="No requests yet"
            text="Describe a garden job and local gardeners can send you offers."
            actionLabel="Start a request"
            actionTo="/inquiries/new?type=general"
          />
        ) : (
          <div className="mobile-card-stack">
            {data.inquiries.map((inquiry) => (
              <MobileCard
                key={inquiry.id}
                title={inquiry.subject || `Request #${inquiry.id}`}
                meta={`${inquiry.request_type === 'general' ? 'General request' : 'Direct inquiry'} · ${shortDate(inquiry.created_at)}`}
                status={formatStatusLabel(inquiry.status)}
                to={`/inquiries/${inquiry.id}`}
              >
                <span className={getStatusBadgeClass(inquiry.my_quotation_status || inquiry.status)}>
                  {inquiry.my_quotation_status ? `Offer: ${formatStatusLabel(inquiry.my_quotation_status)}` : shortDate(inquiry.requested_date)}
                </span>
              </MobileCard>
            ))}
          </div>
        )}
      </section>

      <section className="mobile-section">
        <div className="mobile-section-heading">
          <h2>Upcoming bookings</h2>
          <Link to="/bookings">See all</Link>
        </div>
        {(data?.bookings || []).length === 0 ? (
          <p className="mobile-muted">Confirmed services will appear here after both parties approve an agreement.</p>
        ) : (
          <div className="mobile-card-stack">
            {data.bookings.map((booking) => (
              <MobileCard
                key={booking.id}
                title={booking.service_title || 'Gardening service'}
                meta={`${shortDate(booking.scheduled_start)} · ${booking.gardener_name || 'Gardener'}`}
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

      <button className="mobile-secondary-button" type="button" onClick={reload}>Refresh data</button>
    </MobileScreen>
  )
}
