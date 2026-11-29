import { useCallback, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Flag, MapPin, Search, Star, Users } from 'lucide-react'
import { profileApi } from '../services/profiles'
import { servicesApi } from '../services/services'
import { peso, shortDate, useMobileResource } from './mobileHelpers'
import {
  MobileCard,
  MobileEmpty,
  MobileField,
  MobileLoading,
  MobileNotice,
  MobileScreen,
  MobileSheet,
} from './MobileUi'

function ServicesScreen() {
  const [params, setParams] = useSearchParams()
  const keyword = params.get('keyword') || ''
  const categoryId = params.get('categoryId') || ''
  const sort = params.get('sort') || 'newest'

  const load = useCallback(async () => {
    const [serviceData, categoryData] = await Promise.all([
      servicesApi.list({ keyword, categoryId, sort, limit: 12 }),
      servicesApi.categories(),
    ])
    return {
      services: serviceData.services || [],
      total: serviceData.pagination?.total ?? (serviceData.services || []).length,
      categories: categoryData.categories || [],
    }
  }, [categoryId, keyword, sort])

  const { data, loading, error, reload } = useMobileResource(load)

  function updateFilter(key, value) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  return (
    <MobileScreen
      title="Marketplace"
      subtitle="Local gardening services near you."
      action={<button className="mobile-round-button" type="button" onClick={reload} aria-label="Refresh services"><Search size={17} aria-hidden="true" /></button>}
    >
      <MobileNotice error={error} />

      <section className="mobile-panel mobile-filter-panel">
        <MobileField label="Search services">
          <input
            type="search"
            value={keyword}
            onChange={(event) => updateFilter('keyword', event.target.value)}
            placeholder="Garden, landscaping, pruning..."
          />
        </MobileField>
        <div className="mobile-form-row">
          <MobileField label="Category">
            <select value={categoryId} onChange={(event) => updateFilter('categoryId', event.target.value)}>
              <option value="">All categories</option>
              {(data?.categories || []).map((category) => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </select>
          </MobileField>
          <MobileField label="Sort">
            <select value={sort} onChange={(event) => updateFilter('sort', event.target.value)}>
              <option value="newest">Newest</option>
              <option value="price_low">Price: low to high</option>
              <option value="price_high">Price: high to low</option>
            </select>
          </MobileField>
        </div>
      </section>

      {loading ? <MobileLoading label="Finding local gardeners..." /> : (data?.services || []).length === 0 ? (
        <MobileEmpty title="No services found" text="Try a different keyword or category." />
      ) : (
        <div className="mobile-card-stack">
          <p className="mobile-muted">{data.total} service{data.total === 1 ? '' : 's'} available</p>
          {data.services.map((service) => {
            const gardenerName = service.business_name || `${service.first_name || ''} ${service.last_name || ''}`.trim() || 'Gardener'
            return (
              <MobileCard
                key={service.id}
                title={service.title}
                meta={`${service.category_name || 'Gardening'} · ${gardenerName}`}
                status={service.indicative_price ? peso(service.indicative_price) : 'Quote'}
                to={`/services/${service.id}`}
              >
                {service.image_path && (
                  <img
                    className="mobile-card-image"
                    src={servicesApi.serviceImageUrl(service.id)}
                    alt={`${service.title} by ${gardenerName}`}
                    loading="lazy"
                  />
                )}
                <p className="mobile-card-copy">{service.description}</p>
                <p className="mobile-inline-note"><MapPin size={12} aria-hidden="true" /> {service.service_area || 'Zamboanga City'}</p>
              </MobileCard>
            )
          })}
        </div>
      )}
    </MobileScreen>
  )
}

function ServiceDetailScreen({ id }) {
  const [sheet, setSheet] = useState(null)
  const [reportForm, setReportForm] = useState({ reason: 'Inaccurate listing', details: '' })
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const load = useCallback(() => servicesApi.detail(id), [id])
  const { data, loading, error } = useMobileResource(load)

  async function submitReport(event) {
    event.preventDefault()
    setBusy(true)
    setActionError('')
    setNotice('')
    try {
      await profileApi.createReport({
        reportedServiceId: Number(id),
        reportedUserId: data?.service?.gardener_id,
        reason: reportForm.reason,
        details: reportForm.details,
      })
      setSheet(null)
      setReportForm({ reason: 'Inaccurate listing', details: '' })
      setNotice('Report submitted for administrator review.')
    } catch (reportError) {
      setActionError(reportError.message)
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <MobileScreen title="Service"><MobileLoading /></MobileScreen>
  if (error || !data?.service) return <MobileScreen title="Service" backTo="/services"><MobileNotice error={error || 'Service not found.'} /></MobileScreen>

  const { service, portfolios = [] } = data
  const gardenerName = service.business_name || `${service.first_name || ''} ${service.last_name || ''}`.trim() || 'Gardener'

  return (
    <MobileScreen
      title={service.title}
      subtitle={service.category_name || 'Gardening service'}
      backTo="/services"
      action={<button className="mobile-round-button" type="button" onClick={() => setSheet('report')} aria-label="Report service"><Flag size={17} aria-hidden="true" /></button>}
    >
      <MobileNotice error={actionError} message={notice} />

      {service.image_path && (
        <img className="mobile-card-image is-detail" src={servicesApi.serviceImageUrl(service.id)} alt={`${service.title} by ${gardenerName}`} />
      )}

      <section className="mobile-panel">
        <p className="mobile-card-copy">{service.description}</p>
        <div className="mobile-detail-facts">
          <span><MapPin size={14} aria-hidden="true" /> {service.service_area || 'Zamboanga City'}</span>
          <span><Users size={14} aria-hidden="true" /> {service.workers_required || 1} worker{(service.workers_required || 1) === 1 ? '' : 's'}</span>
          <span><strong>{service.indicative_price ? `${peso(service.indicative_price)} ${service.price_unit || ''}` : 'Custom quote'}</strong></span>
        </div>
      </section>

      <div className="mobile-row-actions">
        <Link className="mobile-primary-button" to={`/inquiries/new?serviceId=${service.id}`}>Ask &amp; get a quote</Link>
        {service.indicative_price !== null && service.indicative_price !== undefined && (
          <Link className="mobile-secondary-button" to={`/bookings/new?serviceId=${service.id}`}>Propose a date</Link>
        )}
      </div>
      <p className="mobile-inline-note">Nothing is booked until both parties approve the same agreement.</p>

      <section className="mobile-section">
        <div className="mobile-section-heading"><h2>About the gardener</h2></div>
        <MobileCard
          title={gardenerName}
          meta={service.gardener_id ? `View profile · ${service.service_area || 'Zamboanga City'}` : 'Local provider'}
          to={service.gardener_id ? `/gardeners/${service.gardener_id}` : undefined}
        >
          {service.gardener_bio && <p className="mobile-card-copy">{service.gardener_bio}</p>}
        </MobileCard>
      </section>

      {portfolios.length > 0 && (
        <section className="mobile-section">
          <div className="mobile-section-heading"><h2>Recent work</h2></div>
          <div className="mobile-photo-strip">
            {portfolios.map((item) => (
              <a key={item.id} href={servicesApi.imageUrl(item.id)} target="_blank" rel="noreferrer">
                <img src={servicesApi.imageUrl(item.id)} alt={item.title || 'Gardening portfolio photo'} loading="lazy" />
              </a>
            ))}
          </div>
        </section>
      )}

      <MobileSheet open={sheet === 'report'} title="Report this service" onClose={() => setSheet(null)}>
        <form className="mobile-form" onSubmit={submitReport}>
          <MobileField label="Reason">
            <select value={reportForm.reason} onChange={(event) => setReportForm({ ...reportForm, reason: event.target.value })}>
              <option value="Inaccurate listing">Inaccurate listing</option>
              <option value="Inappropriate content">Inappropriate content</option>
              <option value="Other">Other</option>
            </select>
          </MobileField>
          <MobileField label="Details">
            <textarea rows="3" required value={reportForm.details} onChange={(event) => setReportForm({ ...reportForm, details: event.target.value })} />
          </MobileField>
          <button className="mobile-secondary-button" type="submit" disabled={busy}>Submit report</button>
        </form>
      </MobileSheet>
    </MobileScreen>
  )
}

function GardenerScreen({ id }) {
  const [sheet, setSheet] = useState(null)
  const [reportForm, setReportForm] = useState({ reason: 'Inaccurate profile', details: '' })
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const load = useCallback(() => servicesApi.gardener(id), [id])
  const { data, loading, error } = useMobileResource(load)

  async function submitReport(event) {
    event.preventDefault()
    setBusy(true)
    setActionError('')
    setNotice('')
    try {
      await profileApi.createReport({
        reportedUserId: Number(id),
        reason: reportForm.reason,
        details: reportForm.details,
      })
      setSheet(null)
      setNotice('Report submitted for administrator review.')
    } catch (reportError) {
      setActionError(reportError.message)
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <MobileScreen title="Gardener"><MobileLoading /></MobileScreen>
  if (error || !data?.gardener) return <MobileScreen title="Gardener" backTo="/services"><MobileNotice error={error || 'Gardener not found.'} /></MobileScreen>

  const { gardener, services = [], portfolios = [], reviews = [] } = data
  const name = gardener.business_name || `${gardener.first_name || ''} ${gardener.last_name || ''}`.trim() || 'Gardener'

  return (
    <MobileScreen
      title={name}
      subtitle={`${Number(gardener.average_rating || 0).toFixed(1)} rating · ${gardener.review_count || 0} reviews`}
      backTo="/services"
      action={<button className="mobile-round-button" type="button" onClick={() => setSheet('report')} aria-label="Report gardener"><Flag size={17} aria-hidden="true" /></button>}
    >
      <MobileNotice error={actionError} message={notice} />

      <section className="mobile-panel">
        <p className="mobile-card-copy">{gardener.bio || gardener.description || 'Local gardening professional in Zamboanga City.'}</p>
        <div className="mobile-detail-facts">
          <span><MapPin size={14} aria-hidden="true" /> {gardener.service_area || 'Zamboanga City'}</span>
          <span><Star size={14} aria-hidden="true" /> {Number(gardener.average_rating || 0).toFixed(1)} / 5</span>
        </div>
        <Link className="mobile-primary-button" to={`/inquiries/new?gardenerId=${gardener.id}`}>Ask this gardener</Link>
      </section>

      <section className="mobile-section">
        <div className="mobile-section-heading"><h2>Services</h2></div>
        {services.length === 0 ? <p className="mobile-muted">No active services listed yet.</p> : (
          <div className="mobile-card-stack">
            {services.map((service) => (
              <MobileCard
                key={service.id}
                title={service.title}
                meta={service.category_name || 'Gardening'}
                status={service.indicative_price ? peso(service.indicative_price) : 'Quote'}
                to={`/services/${service.id}`}
              >
                <p className="mobile-card-copy">{service.description}</p>
              </MobileCard>
            ))}
          </div>
        )}
      </section>

      {portfolios.length > 0 && (
        <section className="mobile-section">
          <div className="mobile-section-heading"><h2>Portfolio</h2></div>
          <div className="mobile-photo-strip">
            {portfolios.map((item) => (
              <a key={item.id} href={servicesApi.imageUrl(item.id)} target="_blank" rel="noreferrer">
                <img src={servicesApi.imageUrl(item.id)} alt={item.title || 'Gardening portfolio photo'} loading="lazy" />
              </a>
            ))}
          </div>
        </section>
      )}

      {reviews.length > 0 && (
        <section className="mobile-section">
          <div className="mobile-section-heading"><h2>Client reviews</h2></div>
          <div className="mobile-card-stack">
            {reviews.slice(0, 4).map((review) => (
              <MobileCard
                key={review.id}
                title={`${Number(review.rating || 0)} / 5 stars`}
                meta={shortDate(review.created_at)}
              >
                <p className="mobile-card-copy">{review.review_text || 'No written review.'}</p>
              </MobileCard>
            ))}
          </div>
        </section>
      )}

      <MobileSheet open={sheet === 'report'} title="Report this gardener" onClose={() => setSheet(null)}>
        <form className="mobile-form" onSubmit={submitReport}>
          <MobileField label="Reason">
            <select value={reportForm.reason} onChange={(event) => setReportForm({ ...reportForm, reason: event.target.value })}>
              <option value="Inaccurate profile">Inaccurate profile</option>
              <option value="Inappropriate content">Inappropriate content</option>
              <option value="Other">Other</option>
            </select>
          </MobileField>
          <MobileField label="Details">
            <textarea rows="3" required value={reportForm.details} onChange={(event) => setReportForm({ ...reportForm, details: event.target.value })} />
          </MobileField>
          <button className="mobile-secondary-button" type="submit" disabled={busy}>Submit report</button>
        </form>
      </MobileSheet>
    </MobileScreen>
  )
}

export default function MobileClientMarketplace({ screen, id }) {
  if (screen === 'service-detail') return <ServiceDetailScreen id={id} />
  if (screen === 'gardener') return <GardenerScreen id={id} />
  return <ServicesScreen />
}
