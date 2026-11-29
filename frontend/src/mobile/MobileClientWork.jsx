import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  CalendarDays,
  Check,
  ClipboardList,
  CreditCard,
  ImageIcon,
  MapPin,
  MessageCircle,
  Send,
  Star,
  Trash2,
} from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { requestRequirementAssistance } from '../services/ai'
import { agreementsApi } from '../services/agreements'
import {
  BOOKING_EVENT_REASON_OPTIONS,
  bookingsApi,
  formatStatusLabel,
  getStatusBadgeClass,
} from '../services/bookings'
import { communicationApi } from '../services/communication'
import {
  computeLocalPriceEstimate,
  formatEstimateRange,
  formatPeso,
  inquiriesApi,
  MATERIALS_OPTIONS,
  WORK_COMPLEXITY_OPTIONS,
} from '../services/inquiries'
import { deleteRequestImage, getRequestImageUrl, uploadRequestImage } from '../services/requestImages'
import { reviewsApi } from '../services/reviews'
import { servicesApi } from '../services/services'
import MobileBarangayField from './MobileBarangayField'
import { shortDate, shortDateTime, useMobileResource } from './mobileHelpers'
import { getNotificationPresentation, getNotificationTone } from './notificationTone'
import {
  MobileCard,
  MobileEmpty,
  MobileField,
  MobileLoading,
  MobileNotice,
  MobileScreen,
  MobileSheet,
  MobileTabs,
} from './MobileUi'

const INQUIRY_TABS = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'agreement', label: 'Agreements' },
  { id: 'closed', label: 'Closed' },
]

const BOOKING_TABS = [
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'completed', label: 'Completed' },
  { id: 'all', label: 'All' },
]

const PAYMENT_METHODS = [
  { value: 'gcash', label: 'GCash' },
  { value: 'maya', label: 'Maya' },
  { value: 'grab_pay', label: 'GrabPay' },
  { value: 'card', label: 'Card' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'cash', label: 'Cash' },
  { value: 'other', label: 'Other' },
]

const ONLINE_PAYMENT_METHODS = ['gcash', 'maya', 'grab_pay', 'card']

function normalizeInquiryTab(tab) {
  if (['active', 'open', 'responded'].includes(tab)) return 'active'
  if (['agreement', 'provider_selected', 'in_agreement', 'confirmed'].includes(tab)) return 'agreement'
  if (['closed', 'cancelled', 'expired'].includes(tab)) return 'closed'
  return 'all'
}

function InquiriesScreen({ initialTab = 'all' }) {
  const [tab, setTab] = useState(() => normalizeInquiryTab(initialTab))
  const load = useCallback(() => inquiriesApi.list(), [])
  const { data, loading, error, reload } = useMobileResource(load)

  const inquiries = useMemo(() => data?.inquiries || [], [data])
  const filtered = useMemo(() => inquiries.filter((inquiry) => {
    if (tab === 'active') return ['open', 'responded'].includes(inquiry.status)
    if (tab === 'agreement') return ['provider_selected', 'in_agreement', 'confirmed'].includes(inquiry.status)
    if (tab === 'closed') return ['closed', 'cancelled', 'expired'].includes(inquiry.status)
    return true
  }), [inquiries, tab])

  return (
    <MobileScreen
      title="Requests"
      subtitle="Your service inquiries and open offers."
      action={<Link className="mobile-primary-button is-small" to="/inquiries/new?type=general">New request</Link>}
    >
      <MobileNotice error={error} />
      <MobileTabs tabs={INQUIRY_TABS} active={tab} onChange={setTab} />

      {loading ? <MobileLoading label="Loading requests..." /> : filtered.length === 0 ? (
        <MobileEmpty
          title="Nothing here yet"
          text={tab === 'all' ? 'Describe a garden job to start receiving offers.' : 'No requests match this filter.'}
          actionLabel="Start a request"
          actionTo="/inquiries/new?type=general"
        />
      ) : (
        <div className="mobile-card-stack">
          {filtered.map((inquiry) => (
            <MobileCard
              key={inquiry.id}
              title={inquiry.subject || `Request #${inquiry.id}`}
              meta={`${inquiry.request_type === 'general' ? 'General request' : 'Direct inquiry'} · ${shortDate(inquiry.created_at)}`}
              status={formatStatusLabel(inquiry.status)}
              to={`/inquiries/${inquiry.id}`}
            >
              <p className="mobile-card-copy">{inquiry.description}</p>
              <p className="mobile-inline-note"><MapPin size={12} aria-hidden="true" /> {inquiry.location || 'Zamboanga City'}</p>
              {inquiry.my_quotation_status && <span className={getStatusBadgeClass(inquiry.my_quotation_status)}>Offer: {formatStatusLabel(inquiry.my_quotation_status)}</span>}
            </MobileCard>
          ))}
        </div>
      )}
      <button className="mobile-secondary-button" type="button" onClick={reload}>Refresh requests</button>
    </MobileScreen>
  )
}

function InquiryCreateScreen() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const serviceId = params.get('serviceId')
  const gardenerId = params.get('gardenerId')
  const isGeneral = params.get('type') === 'general' || (!serviceId && !gardenerId)

  const load = useCallback(async () => {
    const [categoryData, addonData] = await Promise.all([
      servicesApi.categories().catch(() => ({ categories: [] })),
      servicesApi.pricingAddons().catch(() => ({ addons: [] })),
    ])
    let context = null
    if (!isGeneral && serviceId && /^\d+$/.test(serviceId)) {
      context = await servicesApi.detail(serviceId).catch(() => null)
    } else if (!isGeneral && gardenerId && /^\d+$/.test(gardenerId)) {
      context = await servicesApi.gardener(gardenerId).catch(() => null)
    }
    return {
      categories: categoryData.categories || [],
      addons: addonData.addons || [],
      context,
    }
  }, [gardenerId, isGeneral, serviceId])

  const { data, loading, error } = useMobileResource(load)
  const [form, setForm] = useState({
    subject: params.get('subject') || '',
    description: params.get('description') || '',
    aiSummary: '',
    requestedDate: '',
    location: '',
    categoryId: '',
    expiresInDays: '14',
    areaSqm: '',
    lengthM: '',
    widthM: '',
    workComplexity: 'moderate',
    materialsOption: 'client_provides',
    siteVisitRequested: true,
    priceComment: '',
  })
  const [images, setImages] = useState([])
  const [aiSuggestion, setAiSuggestion] = useState(null)
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')

  const suggestedCategory = data?.context?.service?.category_id || data?.context?.gardener?.category_id || ''
  const selectedCategoryId = form.categoryId || String(suggestedCategory)
  const selectedCategory = useMemo(
    () => (data?.categories || []).find((category) => String(category.id) === String(selectedCategoryId)) || null,
    [data, selectedCategoryId],
  )
  const estimate = useMemo(() => computeLocalPriceEstimate({
    areaSqm: form.areaSqm,
    workComplexity: form.workComplexity,
    materialsOption: form.materialsOption,
    category: selectedCategory,
    service: data?.context?.service || null,
    selectedAddons: [],
  }), [data, form.areaSqm, form.materialsOption, form.workComplexity, selectedCategory])

  function change(field) {
    return (event) => setForm((current) => ({ ...current, [field]: event.target.value }))
  }

  function handleDimension(dimension, value) {
    setForm((current) => {
      const next = { ...current, [dimension]: value }
      const length = Number(next.lengthM)
      const width = Number(next.widthM)
      if (Number.isFinite(length) && length > 0 && Number.isFinite(width) && width > 0) {
        next.areaSqm = String(Math.round(length * width * 100) / 100)
      }
      return next
    })
  }

  async function uploadPhoto(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (images.length >= 5) {
      setActionError('You can attach up to 5 garden photos per request.')
      return
    }
    setBusy(true)
    setActionError('')
    try {
      const result = await uploadRequestImage(file)
      if (result?.image) setImages((current) => [...current, result.image])
    } catch (uploadError) {
      setActionError(uploadError.message)
    } finally {
      setBusy(false)
    }
  }

  async function removePhoto(imageId) {
    setBusy(true)
    setActionError('')
    try {
      await deleteRequestImage(imageId)
      setImages((current) => current.filter((image) => image.id !== imageId))
    } catch (removeError) {
      setActionError(removeError.message)
    } finally {
      setBusy(false)
    }
  }

  async function improveWithAi() {
    setBusy(true)
    setActionError('')
    setNotice('')
    try {
      const result = await requestRequirementAssistance({
        subject: form.subject,
        description: form.description,
        location: form.location,
        imageIds: images.map((image) => image.id),
      })
      const suggestion = result.suggestion || {}
      setAiSuggestion(suggestion)
      setForm((current) => ({
        ...current,
        aiSummary: suggestion.structuredSummary || current.aiSummary,
        description: suggestion.refinedDescription || current.description,
        categoryId: suggestion.suggestedCategoryId ? String(suggestion.suggestedCategoryId) : current.categoryId,
      }))
      setNotice('AI suggestions added. Review and edit before submitting.')
    } catch (aiError) {
      setActionError(aiError.message)
    } finally {
      setBusy(false)
    }
  }

  async function submit(event) {
    event.preventDefault()
    setSaving(true)
    setActionError('')
    try {
      const payload = {
        subject: form.subject,
        description: form.description,
        aiSummary: form.aiSummary,
        requestedDate: form.requestedDate,
        location: form.location,
        areaSqm: form.areaSqm ? Number(form.areaSqm) : null,
        workComplexity: form.workComplexity,
        materialsOption: form.materialsOption,
        siteVisitRequested: Boolean(form.siteVisitRequested),
        priceComment: form.priceComment,
        addonItems: [],
        requestType: isGeneral ? 'general' : 'direct',
        imageIds: images.map((image) => image.id),
      }
      if (isGeneral) {
        if (selectedCategoryId) payload.categoryId = Number(selectedCategoryId)
        payload.expiresInDays = Number(form.expiresInDays) || 14
      } else {
        if (serviceId && /^\d+$/.test(serviceId)) payload.serviceId = Number(serviceId)
        if (gardenerId && /^\d+$/.test(gardenerId)) payload.gardenerId = Number(gardenerId)
        if (!serviceId && selectedCategoryId) payload.categoryId = Number(selectedCategoryId)
      }
      const result = await inquiriesApi.create(payload)
      navigate(`/inquiries/${result.id}`)
    } catch (submitError) {
      setActionError(submitError.message)
    } finally {
      setSaving(false)
    }
  }

  if (loading && !data) return <MobileScreen title="New request" backTo="/inquiries"><MobileLoading /></MobileScreen>

  const contextTitle = data?.context?.service?.title || data?.context?.gardener?.business_name || (isGeneral ? 'Open request' : 'Direct inquiry')

  return (
    <MobileScreen
      title={isGeneral ? 'Describe your garden job' : 'Ask this gardener'}
      subtitle={contextTitle}
      backTo="/inquiries"
    >
      <MobileNotice error={actionError || error} message={notice} />

      <form className="mobile-panel-form" onSubmit={submit}>
        <section className="mobile-panel">
          <h2>The job</h2>
          <MobileField label="Title"><input required value={form.subject} onChange={change('subject')} placeholder="Front yard cleanup" /></MobileField>
          <MobileField label="What do you need?" hint="Be specific about the work and any access notes.">
            <textarea required rows="4" value={form.description} onChange={change('description')} placeholder="Tell the gardener what your garden needs..." />
          </MobileField>
          <MobileBarangayField label="Location" value={form.location} onChange={change('location')} required placeholder="Brgy. ..., Zamboanga City" />
          <MobileField label="Preferred date" hint="Optional"><input type="date" value={form.requestedDate} onChange={change('requestedDate')} /></MobileField>
          <div className="mobile-form-row">
            <MobileField label="Length (m)"><input type="number" min="0" step="0.1" value={form.lengthM} onChange={(event) => handleDimension('lengthM', event.target.value)} /></MobileField>
            <MobileField label="Width (m)"><input type="number" min="0" step="0.1" value={form.widthM} onChange={(event) => handleDimension('widthM', event.target.value)} /></MobileField>
          </div>
          <MobileField label="Garden area (m²)"><input type="number" min="0" step="0.1" value={form.areaSqm} onChange={change('areaSqm')} /></MobileField>
          <MobileField label="Category">
            <select value={selectedCategoryId} onChange={change('categoryId')}>
              <option value="">Choose a category</option>
              {(data?.categories || []).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </MobileField>
          <div className="mobile-form-row">
            <MobileField label="Work complexity">
              <select value={form.workComplexity} onChange={change('workComplexity')}>
                {WORK_COMPLEXITY_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </MobileField>
            <MobileField label="Materials">
              <select value={form.materialsOption} onChange={change('materialsOption')}>
                {MATERIALS_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </MobileField>
          </div>
          <label className="mobile-check-row">
            <input type="checkbox" checked={Boolean(form.siteVisitRequested)} onChange={(event) => setForm({ ...form, siteVisitRequested: event.target.checked })} />
            <span>Request an on-site visit before final pricing</span>
          </label>
          <MobileField label="Budget note" hint="Optional">
            <input value={form.priceComment} onChange={change('priceComment')} placeholder="Any budget or preferences to note?" />
          </MobileField>
          {isGeneral && (
            <MobileField label="Keep request open for">
              <select value={form.expiresInDays} onChange={change('expiresInDays')}>
                <option value="7">7 days</option>
                <option value="14">14 days</option>
                <option value="30">30 days</option>
              </select>
            </MobileField>
          )}
        </section>

        <section className="mobile-panel">
          <h2>Garden photos</h2>
          <p className="mobile-muted">JPEG, PNG, or WebP. Up to 5 photos. Metadata is stripped on upload.</p>
          <label className="mobile-text-button">
            <ImageIcon size={14} aria-hidden="true" /> Add photo
            <input className="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadPhoto} disabled={busy || images.length >= 5} />
          </label>
          {images.length > 0 && (
            <div className="mobile-photo-strip">
              {images.map((image) => (
                <figure key={image.id} className="mobile-photo-item">
                  <img src={getRequestImageUrl(image.id)} alt={image.ai_description ? 'Garden photo with AI notes' : 'Garden photo'} loading="lazy" />
                  <button type="button" onClick={() => removePhoto(image.id)} disabled={busy} aria-label="Remove photo"><Trash2 size={13} aria-hidden="true" /></button>
                </figure>
              ))}
            </div>
          )}
          <button className="mobile-secondary-button" type="button" onClick={improveWithAi} disabled={busy}>Improve wording with AI</button>
          {aiSuggestion?.followUpQuestions?.length > 0 && (
            <div className="mobile-inline-note">
              <strong>Suggested questions:</strong> {aiSuggestion.followUpQuestions.join(' ')}
            </div>
          )}
        </section>

        {estimate && (
          <section className="mobile-panel">
            <h2>Indicative estimate</h2>
            <p className="mobile-estimate">{formatEstimateRange(estimate.estimatedMinAmount, estimate.estimatedMaxAmount) || 'Add the garden area to see a range.'}</p>
            <p className="mobile-muted">{estimate.disclaimer}</p>
          </section>
        )}

        <button className="mobile-primary-button" type="submit" disabled={saving}>{saving ? 'Submitting...' : 'Send request'}</button>
      </form>
    </MobileScreen>
  )
}

function InquiryDetailScreen({ id }) {
  const navigate = useNavigate()
  const load = useCallback(() => inquiriesApi.get(id), [id])
  const { data, loading, error, reload } = useMobileResource(load)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const [renewDays, setRenewDays] = useState('14')
  const [sheet, setSheet] = useState(null)
  const [agreementForm, setAgreementForm] = useState(null)

  const inquiry = data?.inquiry
  const quotations = data?.quotations || []
  const images = data?.images || []
  const activeAgreement = data?.activeAgreement || null

  function openAgreementEditor() {
    if (!activeAgreement) return
    setAgreementForm({
      scopeOfWork: activeAgreement.scope_of_work || activeAgreement.scopeOfWork || '',
      amount: activeAgreement.amount || '',
      priceBasis: activeAgreement.price_basis || activeAgreement.priceBasis || '',
      scheduledStart: activeAgreement.scheduled_start || activeAgreement.scheduledStart || '',
      scheduledEnd: activeAgreement.scheduled_end || activeAgreement.scheduledEnd || '',
      location: activeAgreement.location || '',
      conditions: activeAgreement.conditions || '',
    })
    setSheet('agreement')
  }

  async function runAction(action, successMessage) {
    setBusy(true)
    setNotice('')
    setActionError('')
    try {
      await action()
      setNotice(successMessage)
      await reload()
    } catch (actionFailure) {
      setActionError(actionFailure.message)
    } finally {
      setBusy(false)
    }
  }

  async function openConversation(gardenerId) {
    try {
      const result = await communicationApi.createConversation(inquiry.id, gardenerId || null)
      navigate(`/messages?conversationId=${result.id}`)
    } catch (conversationError) {
      setActionError(conversationError.message)
    }
  }

  async function saveAgreementRevision(event) {
    event.preventDefault()
    if (!activeAgreement || !agreementForm) return
    await runAction(
      () => agreementsApi.edit(activeAgreement.id, { ...agreementForm, expectedVersion: activeAgreement.version }),
      `Agreement revised to v${Number(activeAgreement.version || 0) + 1}. Both parties must approve the new version.`,
    )
    setSheet(null)
  }

  if (loading && !data) return <MobileScreen title="Request" backTo="/inquiries"><MobileLoading /></MobileScreen>
  if (!inquiry) return <MobileScreen title="Request" backTo="/inquiries"><MobileNotice error={error || 'Request not found.'} /></MobileScreen>

  const canRenew = ['expired', 'open', 'responded'].includes(inquiry.status)
  const canClose = !['closed', 'cancelled', 'expired', 'confirmed'].includes(inquiry.status)
  const acceptedQuote = quotations.find((quote) => quote.status === 'accepted') || null

  return (
    <MobileScreen
      title={inquiry.subject || `Request #${inquiry.id}`}
      subtitle={`${inquiry.request_type === 'general' ? 'General request' : 'Direct inquiry'} · ${shortDate(inquiry.created_at)}`}
      backTo="/inquiries"
    >
      <MobileNotice error={actionError || error} message={notice} />

      <section className="mobile-panel">
        <div className="mobile-detail-heading">
          <h2>Request details</h2>
          <span className={getStatusBadgeClass(inquiry.status)}>{formatStatusLabel(inquiry.status)}</span>
        </div>
        <p className="mobile-card-copy">{inquiry.description}</p>
        <div className="mobile-detail-facts">
          <span><MapPin size={14} aria-hidden="true" /> {inquiry.location || 'Zamboanga City'}</span>
          {inquiry.area_sqm && <span>{Number(inquiry.area_sqm)} m²</span>}
          {inquiry.requested_date && <span><CalendarDays size={14} aria-hidden="true" /> {shortDate(inquiry.requested_date)}</span>}
        </div>
        {(inquiry.estimated_min_amount || inquiry.estimated_max_amount) && (
          <p className="mobile-inline-note">Indicative range: {formatEstimateRange(inquiry.estimated_min_amount, inquiry.estimated_max_amount)}</p>
        )}
      </section>

      {images.length > 0 && (
        <section className="mobile-section">
          <div className="mobile-section-heading"><h2>Garden photos</h2></div>
          <div className="mobile-photo-strip">
            {images.map((image) => (
              <a key={image.id} href={getRequestImageUrl(image.id)} target="_blank" rel="noreferrer">
                <img src={getRequestImageUrl(image.id)} alt={image.ai_description || `Garden photo #${image.id}`} loading="lazy" />
              </a>
            ))}
          </div>
        </section>
      )}

      <section className="mobile-section">
        <div className="mobile-section-heading"><h2>Offers &amp; responses</h2></div>
        {quotations.length === 0 ? (
          <p className="mobile-muted">{inquiry.request_type === 'general' ? 'Approved gardeners can see this request and send offers.' : 'Waiting for the gardener to respond.'}</p>
        ) : (
          <div className="mobile-card-stack">
            {quotations.map((quote) => (
              <MobileCard
                key={quote.id}
                title={`${quote.gardener_name || 'Gardener'} · ${formatPeso(quote.amount)}`}
                meta={`${formatStatusLabel(quote.response_type || 'offer')} · v${quote.revision_number || 1}`}
                status={formatStatusLabel(quote.status)}
              >
                {quote.details && <p className="mobile-card-copy">{quote.details}</p>}
                {quote.proposed_changes && <p className="mobile-inline-note">Changes: {quote.proposed_changes}</p>}
                <div className="mobile-row-actions">
                  {quote.status === 'sent' && ['open', 'responded'].includes(inquiry.status) && (
                    <>
                      <button className="mobile-primary-button is-small" type="button" disabled={busy} onClick={() => runAction(() => inquiriesApi.quoteStatus(quote.id, 'accepted'), 'Offer accepted. Propose an agreement to continue.')}>
                        <Check size={14} aria-hidden="true" /> Accept offer
                      </button>
                      <button className="mobile-danger-button is-small" type="button" disabled={busy} onClick={() => runAction(() => inquiriesApi.quoteStatus(quote.id, 'declined'), 'Offer declined.')}>
                        Decline
                      </button>
                    </>
                  )}
                  {quote.gardener_id && (
                    <button className="mobile-secondary-button is-small" type="button" onClick={() => openConversation(quote.gardener_id)}>
                      <MessageCircle size={14} aria-hidden="true" /> Message
                    </button>
                  )}
                </div>
              </MobileCard>
            ))}
          </div>
        )}
      </section>

      <section className="mobile-section">
        <div className="mobile-section-heading"><h2>Mutual agreement</h2></div>
        {!activeAgreement ? (
          acceptedQuote ? (
            <Link className="mobile-primary-button" to={`/bookings/new?inquiryId=${inquiry.id}&quotationId=${acceptedQuote.id}`}>
              Propose scope, price, and schedule
            </Link>
          ) : (
            <p className="mobile-muted">Accept an offer first, then propose the exact terms here. No booking is created until both parties agree.</p>
          )
        ) : (
          <MobileCard
            title={`Agreement v${activeAgreement.version || 1}`}
            meta={formatStatusLabel(activeAgreement.status)}
            status={formatStatusLabel(inquiry.status)}
          >
            <p className="mobile-card-copy"><strong>Scope:</strong> {activeAgreement.scope_of_work || activeAgreement.scopeOfWork || 'Not provided'}</p>
            <p className="mobile-inline-note"><strong>Price:</strong> {formatPeso(activeAgreement.amount)} {activeAgreement.price_basis || activeAgreement.priceBasis || ''}</p>
            <p className="mobile-inline-note"><strong>Schedule:</strong> {shortDateTime(activeAgreement.scheduled_start || activeAgreement.scheduledStart)} – {shortDateTime(activeAgreement.scheduled_end || activeAgreement.scheduledEnd)}</p>
            <p className="mobile-inline-note"><strong>Location:</strong> {activeAgreement.location || inquiry.location || 'Zamboanga City'}</p>
            {activeAgreement.conditions && <p className="mobile-card-copy">{activeAgreement.conditions}</p>}
            <div className="mobile-approval-row">
              <span className={activeAgreement.client_approved_at ? 'is-approved' : ''}>You: {activeAgreement.client_approved_at ? 'Approved' : 'Pending'}</span>
              <span className={activeAgreement.gardener_approved_at ? 'is-approved' : ''}>Gardener: {activeAgreement.gardener_approved_at ? 'Approved' : 'Pending'}</span>
            </div>
            <div className="mobile-row-actions">
              {activeAgreement.status === 'proposed' && !activeAgreement.client_approved_at && (
                <button className="mobile-primary-button is-small" type="button" disabled={busy} onClick={() => runAction(() => agreementsApi.approve(activeAgreement.id, activeAgreement.version), `Agreement v${activeAgreement.version} approved.`)}>
                  <Check size={14} aria-hidden="true" /> Approve this version
                </button>
              )}
              {activeAgreement.status === 'proposed' && (
                <button className="mobile-secondary-button is-small" type="button" onClick={openAgreementEditor}>Edit terms</button>
              )}
              {inquiry.status === 'confirmed' && <Link className="mobile-secondary-button is-small" to="/bookings">View booking</Link>}
            </div>
          </MobileCard>
        )}
      </section>

      <section className="mobile-section">
        <div className="mobile-section-heading"><h2>Manage request</h2></div>
        <div className="mobile-row-actions">
          {inquiry.gardener_id && (
            <button className="mobile-secondary-button is-small" type="button" onClick={() => openConversation(inquiry.gardener_id)}>
              <MessageCircle size={14} aria-hidden="true" /> Message gardener
            </button>
          )}
          {canRenew && (
            <div className="mobile-inline-actions">
              <select value={renewDays} onChange={(event) => setRenewDays(event.target.value)} aria-label="Renewal days">
                <option value="7">7 days</option>
                <option value="14">14 days</option>
                <option value="30">30 days</option>
              </select>
              <button className="mobile-secondary-button is-small" type="button" disabled={busy} onClick={() => runAction(() => inquiriesApi.renew(inquiry.id, Number(renewDays)), `Request renewed for ${renewDays} days.`)}>
                Renew
              </button>
            </div>
          )}
          {canClose && (
            <>
              <button className="mobile-secondary-button is-small" type="button" disabled={busy} onClick={() => runAction(() => inquiriesApi.close(inquiry.id, 'closed'), 'Request closed.')}>Close</button>
              <button className="mobile-danger-button is-small" type="button" disabled={busy} onClick={() => runAction(() => inquiriesApi.close(inquiry.id, 'cancelled'), 'Request cancelled.')}>
                <Trash2 size={14} aria-hidden="true" /> Cancel
              </button>
            </>
          )}
        </div>
      </section>

      <MobileSheet open={sheet === 'agreement'} title={`Edit agreement v${activeAgreement?.version || 1}`} onClose={() => setSheet(null)}>
        <form className="mobile-form" onSubmit={saveAgreementRevision}>
          <MobileField label="Scope of work"><textarea required rows="3" value={agreementForm?.scopeOfWork || ''} onChange={(event) => setAgreementForm({ ...(agreementForm || {}), scopeOfWork: event.target.value })} /></MobileField>
          <MobileField label="Agreed amount"><input required type="number" min="0" step="0.01" value={agreementForm?.amount || ''} onChange={(event) => setAgreementForm({ ...(agreementForm || {}), amount: event.target.value })} /></MobileField>
          <MobileField label="Price basis"><input value={agreementForm?.priceBasis || ''} onChange={(event) => setAgreementForm({ ...(agreementForm || {}), priceBasis: event.target.value })} /></MobileField>
          <div className="mobile-form-row">
            <MobileField label="Start"><input required type="datetime-local" value={agreementForm?.scheduledStart || ''} onChange={(event) => setAgreementForm({ ...(agreementForm || {}), scheduledStart: event.target.value })} /></MobileField>
            <MobileField label="End"><input required type="datetime-local" value={agreementForm?.scheduledEnd || ''} onChange={(event) => setAgreementForm({ ...(agreementForm || {}), scheduledEnd: event.target.value })} /></MobileField>
          </div>
          <MobileBarangayField label="Location" value={agreementForm?.location || ''} onChange={(event) => setAgreementForm({ ...(agreementForm || {}), location: event.target.value })} required />
          <MobileField label="Conditions"><textarea rows="2" value={agreementForm?.conditions || ''} onChange={(event) => setAgreementForm({ ...(agreementForm || {}), conditions: event.target.value })} /></MobileField>
          <button className="mobile-primary-button" type="submit" disabled={busy}>Send new version</button>
        </form>
      </MobileSheet>
    </MobileScreen>
  )
}

function BookingsScreen() {
  const [tab, setTab] = useState('upcoming')
  const load = useCallback(() => bookingsApi.list(), [])
  const { data, loading, error, reload } = useMobileResource(load)
  const bookings = useMemo(() => data?.bookings || [], [data])
  const filtered = useMemo(() => bookings.filter((booking) => {
    if (tab === 'completed') return ['completed', 'closed', 'cancelled'].includes(booking.transaction_status || booking.status || booking.booking_stage)
    if (tab === 'upcoming') return !['completed', 'closed', 'cancelled'].includes(booking.transaction_status || booking.status || booking.booking_stage)
    return true
  }), [bookings, tab])

  return (
    <MobileScreen title="Bookings" subtitle="Confirmed work and service progress.">
      <MobileNotice error={error} />
      <MobileTabs tabs={BOOKING_TABS} active={tab} onChange={setTab} />
      {loading ? <MobileLoading label="Loading bookings..." /> : filtered.length === 0 ? (
        <MobileEmpty title="No bookings here" text="Bookings appear after both parties approve the same agreement." actionLabel="Make a request" actionTo="/inquiries/new?type=general" />
      ) : (
        <div className="mobile-card-stack">
          {filtered.map((booking) => (
            <MobileCard
              key={booking.id}
              title={booking.service_title || 'Gardening service'}
              meta={`${shortDate(booking.scheduled_start)} · ${booking.gardener_name || 'Gardener'}`}
              status={formatStatusLabel(booking.booking_stage || booking.status)}
              to={`/bookings/${booking.id}`}
            >
              <span className={getStatusBadgeClass(booking.payment_status)}>{formatStatusLabel(booking.payment_status)}</span>
              {booking.remaining_balance > 0 && <p className="mobile-inline-note">{formatPeso(booking.remaining_balance)} remaining</p>}
            </MobileCard>
          ))}
        </div>
      )}
      <button className="mobile-secondary-button" type="button" onClick={reload}>Refresh bookings</button>
    </MobileScreen>
  )
}

function BookingCreateScreen() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const inquiryIdParam = Number(params.get('inquiryId'))
  const quotationIdParam = Number(params.get('quotationId'))
  const serviceIdParam = Number(params.get('serviceId'))
  const direct = Number.isInteger(serviceIdParam) && serviceIdParam > 0
  const resolvedInquiryId = Number.isInteger(inquiryIdParam) && inquiryIdParam > 0 ? inquiryIdParam : null

  const load = useCallback(async () => {
    if (direct) {
      const result = await servicesApi.detail(serviceIdParam)
      return { service: result.service || null, inquiry: null, quote: null }
    }
    if (resolvedInquiryId) {
      const result = await inquiriesApi.get(resolvedInquiryId)
      const quote = (result.quotations || []).find((item) => item.id === quotationIdParam || item.status === 'accepted') || null
      return { service: null, inquiry: result.inquiry || null, quote }
    }
    throw new Error('Open a service or an accepted offer first.')
  }, [direct, quotationIdParam, resolvedInquiryId, serviceIdParam])

  const { data, loading, error } = useMobileResource(load)
  const [form, setForm] = useState(null)
  const [saving, setSaving] = useState(false)
  const [actionError, setActionError] = useState('')

  const activeForm = useMemo(() => {
    const serviceScope = data?.service
      ? `${data.service.title || ''}: ${data.service.description || ''}`.trim()
      : ''
    return {
      scopeOfWork: data?.quote?.details || data?.inquiry?.description || serviceScope,
      amount: data?.quote?.amount || data?.service?.indicative_price || '',
      priceBasis: data?.service?.price_unit || '',
      estimatedWorkingDays: data?.quote?.estimated_working_days || '',
      location: data?.inquiry?.location || '',
      scheduledStart: '',
      scheduledEnd: '',
      requiredDepositAmount: '',
      conditions: '',
      ...(form || {}),
    }
  }, [data, form])

  function change(field) {
    return (event) => setForm({ ...activeForm, [field]: event.target.value })
  }

  async function submit(event) {
    event.preventDefault()
    setSaving(true)
    setActionError('')
    try {
      const payload = {
        ...activeForm,
        requiredDepositAmount: activeForm.requiredDepositAmount === '' ? undefined : Number(activeForm.requiredDepositAmount),
        estimatedWorkingDays: activeForm.estimatedWorkingDays === '' ? null : Number(activeForm.estimatedWorkingDays),
      }
      if (direct) {
        const result = await agreementsApi.proposeDirectService({ ...payload, serviceId: serviceIdParam })
        navigate(`/inquiries/${result.inquiryId}`)
      } else {
        await agreementsApi.propose(resolvedInquiryId, {
          ...payload,
          ...(quotationIdParam ? { quotationId: quotationIdParam } : {}),
        })
        navigate(`/inquiries/${resolvedInquiryId}`)
      }
    } catch (submitError) {
      setActionError(submitError.message)
    } finally {
      setSaving(false)
    }
  }

  if (loading && !data) return <MobileScreen title="Propose agreement" backTo="/inquiries"><MobileLoading /></MobileScreen>
  if (error) return <MobileScreen title="Propose agreement" backTo="/inquiries"><MobileNotice error={error} /></MobileScreen>

  return (
    <MobileScreen
      title="Propose an agreement"
      subtitle="Both parties must approve the same version."
      backTo={direct ? `/services/${serviceIdParam}` : `/inquiries/${resolvedInquiryId}`}
    >
      <MobileNotice error={actionError} />
      <form className="mobile-panel-form" onSubmit={submit}>
        <section className="mobile-panel">
          <h2>Scope &amp; price</h2>
          <MobileField label="Scope of work"><textarea required rows="3" value={activeForm.scopeOfWork} onChange={change('scopeOfWork')} /></MobileField>
          <div className="mobile-form-row">
            <MobileField label="Amount"><input required type="number" min="0" step="0.01" value={activeForm.amount} onChange={change('amount')} /></MobileField>
            <MobileField label="Deposit" hint="Optional"><input type="number" min="0" step="0.01" value={activeForm.requiredDepositAmount} onChange={change('requiredDepositAmount')} /></MobileField>
          </div>
          <MobileField label="Price basis"><input value={activeForm.priceBasis} onChange={change('priceBasis')} placeholder="e.g. fixed price, per square meter" /></MobileField>
          <MobileField label="Estimated working days"><input type="number" min="0" step="0.5" value={activeForm.estimatedWorkingDays} onChange={change('estimatedWorkingDays')} /></MobileField>
        </section>
        <section className="mobile-panel">
          <h2>Schedule &amp; location</h2>
          <div className="mobile-form-row">
            <MobileField label="Start"><input required type="datetime-local" value={activeForm.scheduledStart} onChange={change('scheduledStart')} /></MobileField>
            <MobileField label="End"><input required type="datetime-local" value={activeForm.scheduledEnd} onChange={change('scheduledEnd')} /></MobileField>
          </div>
          <MobileBarangayField label="Location" value={activeForm.location} onChange={change('location')} required />
          <MobileField label="Conditions"><textarea rows="3" value={activeForm.conditions} onChange={change('conditions')} placeholder="Access notes, materials, exclusions..." /></MobileField>
          <button className="mobile-primary-button" type="submit" disabled={saving}>{saving ? 'Submitting...' : 'Propose agreement v1'}</button>
        </section>
      </form>
    </MobileScreen>
  )
}

function BookingDetailScreen({ id }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const load = useCallback(async () => {
    const [result, reviewResult] = await Promise.all([
      bookingsApi.get(id),
      reviewsApi.booking(id).catch(() => ({ review: null })),
    ])
    return {
      booking: result.booking,
      payments: result.payments || [],
      rescheduleRequests: result.rescheduleRequests || [],
      review: reviewResult.review || null,
    }
  }, [id])
  const { data, loading, error, reload } = useMobileResource(load)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const [sheet, setSheet] = useState(null)
  const [checkout, setCheckout] = useState(null)
  const [cancelForm, setCancelForm] = useState({ cancellationReasonType: 'typhoon_weather', cancellationReason: '' })
  const [rescheduleForm, setRescheduleForm] = useState({ reasonType: 'typhoon_weather', reasonDetails: '', proposedStart: '', proposedEnd: '' })
  const [paymentForm, setPaymentForm] = useState({ paymentType: 'partial', paymentMethod: 'gcash', amount: '', referenceNumber: '', notes: '', receiptFile: null })
  const [closingNote, setClosingNote] = useState('')
  const [reviewForm, setReviewForm] = useState({ rating: 5, reviewText: '' })

  async function runAction(action, successMessage) {
    setBusy(true)
    setNotice('')
    setActionError('')
    try {
      await action()
      setNotice(successMessage)
      await reload()
    } catch (actionFailure) {
      setActionError(actionFailure.message)
    } finally {
      setBusy(false)
    }
  }

  async function openConversation() {
    try {
      const result = await communicationApi.createBookingConversation(Number(id))
      navigate(`/messages?conversationId=${result.id}`)
    } catch (conversationError) {
      setActionError(conversationError.message)
    }
  }

  async function submitPayment(event) {
    event.preventDefault()
    await runAction(
      () => bookingsApi.submitPayment(id, paymentForm),
      'Payment proof submitted. Waiting for verification.',
    )
    setPaymentForm({ paymentType: 'partial', paymentMethod: 'gcash', amount: '', referenceNumber: '', notes: '', receiptFile: null })
    setSheet(null)
  }

  async function startCheckout(event) {
    event.preventDefault()
    const onlineMethod = ONLINE_PAYMENT_METHODS.includes(paymentForm.paymentMethod) ? paymentForm.paymentMethod : 'gcash'
    setBusy(true)
    setActionError('')
    try {
      const result = await bookingsApi.createGatewayCheckout(id, {
        paymentType: paymentForm.paymentType,
        paymentMethod: onlineMethod,
        amount: Number(paymentForm.amount),
        notes: paymentForm.notes,
      })
      const url = result.checkout?.checkoutUrl
      if (url && !result.checkout?.demoMode) {
        if (!String(url).startsWith('https://')) throw new Error('Invalid checkout URL received.')
        window.location.href = url
        return
      }
      setCheckout({
        paymentId: result.id,
        transactionCode: result.checkout?.transactionCode || result.payment?.transaction_code || '',
        amount: result.checkout?.amount || paymentForm.amount,
      })
      await reload()
    } catch (checkoutError) {
      setActionError(checkoutError.message)
    } finally {
      setBusy(false)
    }
  }

  async function completeCheckout(outcome) {
    if (!checkout) return
    await runAction(
      () => bookingsApi.confirmGatewayPayment(id, checkout.paymentId, { demoOutcome: outcome }),
      outcome === 'paid' ? 'Online payment recorded.' : 'Checkout cancelled. No charge was made.',
    )
    setCheckout(null)
  }

  async function submitCancel(event) {
    event.preventDefault()
    await runAction(
      () => bookingsApi.status(id, 'cancelled', cancelForm),
      'Booking cancelled with a recorded reason.',
    )
    setSheet(null)
  }

  async function submitReschedule(event) {
    event.preventDefault()
    await runAction(() => bookingsApi.createRescheduleRequest(id, rescheduleForm), 'Reschedule request sent.')
    setRescheduleForm({ reasonType: 'typhoon_weather', reasonDetails: '', proposedStart: '', proposedEnd: '' })
    setSheet(null)
  }

  async function respondReschedule(requestId, decision) {
    await runAction(
      () => bookingsApi.respondRescheduleRequest(id, requestId, { decision, responseNote: '' }),
      `Reschedule request ${decision}.`,
    )
  }

  async function submitReview(event) {
    event.preventDefault()
    await runAction(
      () => reviewsApi.create({ bookingId: Number(id), ...reviewForm }),
      'Thank you! Your review has been published.',
    )
    setSheet(null)
  }

  if (loading && !data) return <MobileScreen title="Booking" backTo="/bookings"><MobileLoading /></MobileScreen>
  if (!data?.booking) return <MobileScreen title="Booking" backTo="/bookings"><MobileNotice error={error || 'Booking not found.'} /></MobileScreen>

  const booking = data.booking
  const payments = data.payments || []
  const reschedules = data.rescheduleRequests || []
  const isFullyPaid = booking.payment_status === 'fully_paid'
  const canSubmitPayment = !isFullyPaid && ['accepted', 'in_progress', 'completed'].includes(booking.status)
  const canModifyScheduleOrCancel = ['pending', 'accepted', 'in_progress'].includes(booking.status)
  const isWorkCompleted = booking.status === 'completed'
  const isTransactionClosed = booking.transaction_status === 'closed'
  const showClosing = ['in_progress', 'completed'].includes(booking.status) || isFullyPaid || booking.transaction_status !== 'open'
  const clientConfirmedClosing = Boolean(booking.client_completion_confirmed_at)

  return (
    <MobileScreen
      title={booking.service_title || 'Booking details'}
      subtitle={`Booking #${booking.id} · ${shortDate(booking.scheduled_start)}`}
      backTo="/bookings"
      action={<button className="mobile-round-button" type="button" onClick={openConversation} aria-label="Message gardener"><MessageCircle size={17} aria-hidden="true" /></button>}
    >
      <MobileNotice error={actionError || error} message={notice} />

      <section className="mobile-panel">
        <div className="mobile-detail-heading">
          <h2>Status</h2>
          <span className={getStatusBadgeClass(booking.booking_stage || booking.status)}>{formatStatusLabel(booking.booking_stage || booking.status)}</span>
        </div>
        <div className="mobile-detail-facts">
          <span><CalendarDays size={14} aria-hidden="true" /> {shortDateTime(booking.scheduled_start)} – {shortDateTime(booking.scheduled_end)}</span>
          <span><MapPin size={14} aria-hidden="true" /> {booking.location || 'Zamboanga City'}</span>
          <span><CreditCard size={14} aria-hidden="true" /> {formatPeso(booking.agreed_amount || booking.amount || 0)} agreed</span>
          {booking.amount_paid > 0 && <span>{formatPeso(booking.amount_paid)} paid · {formatPeso(booking.remaining_balance || 0)} left</span>}
        </div>
        {booking.scope_of_work && <p className="mobile-card-copy"><strong>Scope:</strong> {booking.scope_of_work}</p>}
        {booking.conditions && <p className="mobile-card-copy"><strong>Conditions:</strong> {booking.conditions}</p>}
      </section>

      {canSubmitPayment && (
        <section className="mobile-panel">
          <h2>Payment</h2>
          <button className="mobile-secondary-button" type="button" onClick={() => setSheet('payment')}>Submit payment proof</button>
          {ONLINE_PAYMENT_METHODS.includes(paymentForm.paymentMethod) && (
            <button className="mobile-primary-button" type="button" onClick={() => setSheet('checkout')}>Pay online with {PAYMENT_METHODS.find((m) => m.value === paymentForm.paymentMethod)?.label}</button>
          )}
        </section>
      )}

      <section className="mobile-section">
        <div className="mobile-section-heading"><h2>Payment history</h2></div>
        {payments.length === 0 ? <p className="mobile-muted">No payments recorded yet.</p> : (
          <div className="mobile-card-stack">
            {payments.map((payment) => (
              <MobileCard
                key={payment.id}
                title={`${formatPeso(payment.amount)} · ${payment.payment_method || 'Payment'}`}
                meta={`${payment.payment_type || 'Payment'} · ${shortDateTime(payment.created_at)}`}
                status={formatStatusLabel(payment.status)}
              >
                {payment.reference_number && <p className="mobile-inline-note">Ref: {payment.reference_number}</p>}
                {payment.notes && <p className="mobile-card-copy">{payment.notes}</p>}
                {payment.receipt_path && <a className="mobile-text-button" href={bookingsApi.receiptUrl(booking.id, payment.id)} target="_blank" rel="noreferrer">View receipt</a>}
              </MobileCard>
            ))}
          </div>
        )}
      </section>

      {reschedules.length > 0 && (
        <section className="mobile-section">
          <div className="mobile-section-heading"><h2>Schedule requests</h2></div>
          <div className="mobile-card-stack">
            {reschedules.map((request) => (
              <MobileCard
                key={request.id}
                title={`${shortDate(request.proposed_start)} → ${shortDate(request.proposed_end)}`}
                meta={request.reason_details || formatStatusLabel(request.reason_type)}
                status={formatStatusLabel(request.status)}
              >
                {request.status === 'pending' && Number(request.requested_by) !== Number(user?.id) && (
                  <div className="mobile-row-actions">
                    <button className="mobile-primary-button is-small" type="button" disabled={busy} onClick={() => respondReschedule(request.id, 'approved')}>Approve</button>
                    <button className="mobile-secondary-button is-small" type="button" disabled={busy} onClick={() => respondReschedule(request.id, 'declined')}>Decline</button>
                  </div>
                )}
              </MobileCard>
            ))}
          </div>
        </section>
      )}

      {canModifyScheduleOrCancel && (
        <div className="mobile-row-actions">
          <button className="mobile-secondary-button" type="button" onClick={() => setSheet('reschedule')}><CalendarDays size={15} aria-hidden="true" /> Request new date</button>
          <button className="mobile-danger-button" type="button" onClick={() => setSheet('cancel')}><Trash2 size={15} aria-hidden="true" /> Cancel booking</button>
        </div>
      )}

      {showClosing && !isTransactionClosed && (
        <section className="mobile-panel">
          <h2>Completion agreement</h2>
          <p className="mobile-muted">Client: {clientConfirmedClosing ? 'Signed' : 'Pending'} · Gardener: {booking.gardener_completion_confirmed_at ? 'Signed' : 'Pending'}</p>
          {!clientConfirmedClosing && (
            <form className="mobile-form" onSubmit={(event) => { event.preventDefault(); runAction(() => bookingsApi.confirmTransactionCompletion(id, { note: closingNote }), 'Closing sign-off recorded.') }}>
              <MobileField label="Closing note" hint="Optional"><input value={closingNote} onChange={(event) => setClosingNote(event.target.value)} /></MobileField>
              <button className="mobile-primary-button" type="submit" disabled={busy}><Check size={15} aria-hidden="true" /> Sign completion</button>
            </form>
          )}
        </section>
      )}

      {isWorkCompleted && data.review ? (
        <section className="mobile-panel">
          <h2>Your review</h2>
          <p className="mobile-inline-note"><Star size={13} aria-hidden="true" /> {data.review.rating} / 5</p>
          <p className="mobile-card-copy">{data.review.review_text || 'No written review.'}</p>
        </section>
      ) : isWorkCompleted && booking.can_review && !isTransactionClosed ? (
        <div className="mobile-row-actions"><button className="mobile-primary-button" type="button" onClick={() => setSheet('review')}><Star size={15} aria-hidden="true" /> Rate this service</button></div>
      ) : null}

      <MobileSheet open={sheet === 'payment'} title="Submit payment proof" onClose={() => setSheet(null)}>
        <form className="mobile-form" onSubmit={submitPayment}>
          <div className="mobile-form-row">
            <MobileField label="Payment type">
              <select value={paymentForm.paymentType} onChange={(event) => setPaymentForm({ ...paymentForm, paymentType: event.target.value })}>
                <option value="partial">Partial</option>
                <option value="full">Full</option>
                <option value="balance">Balance</option>
              </select>
            </MobileField>
            <MobileField label="Method">
              <select value={paymentForm.paymentMethod} onChange={(event) => setPaymentForm({ ...paymentForm, paymentMethod: event.target.value })}>
                {PAYMENT_METHODS.map((method) => <option key={method.value} value={method.value}>{method.label}</option>)}
              </select>
            </MobileField>
          </div>
          <MobileField label="Amount"><input required type="number" min="1" step="0.01" value={paymentForm.amount} onChange={(event) => setPaymentForm({ ...paymentForm, amount: event.target.value })} /></MobileField>
          <MobileField label="Reference number" hint="Optional"><input value={paymentForm.referenceNumber} onChange={(event) => setPaymentForm({ ...paymentForm, referenceNumber: event.target.value })} /></MobileField>
          <MobileField label="Receipt image" hint="Optional"><input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => setPaymentForm({ ...paymentForm, receiptFile: event.target.files?.[0] || null })} /></MobileField>
          <MobileField label="Notes"><textarea rows="2" value={paymentForm.notes} onChange={(event) => setPaymentForm({ ...paymentForm, notes: event.target.value })} /></MobileField>
          <button className="mobile-primary-button" type="submit" disabled={busy}>Submit proof</button>
        </form>
      </MobileSheet>

      <MobileSheet open={sheet === 'checkout'} title="Online checkout" onClose={() => setSheet(null)}>
        <form className="mobile-form" onSubmit={startCheckout}>
          <div className="mobile-form-row">
            <MobileField label="Payment type">
              <select value={paymentForm.paymentType} onChange={(event) => setPaymentForm({ ...paymentForm, paymentType: event.target.value })}>
                <option value="partial">Partial</option>
                <option value="full">Full</option>
                <option value="balance">Balance</option>
              </select>
            </MobileField>
            <MobileField label="Amount"><input required type="number" min="1" step="0.01" value={paymentForm.amount} onChange={(event) => setPaymentForm({ ...paymentForm, amount: event.target.value })} /></MobileField>
          </div>
          <button className="mobile-primary-button" type="submit" disabled={busy}>Continue to checkout</button>
        </form>
      </MobileSheet>

      <MobileSheet open={Boolean(checkout)} title="Confirm demo checkout" onClose={() => setCheckout(null)}>
        <p className="mobile-sheet-copy">Transaction {checkout?.transactionCode || 'pending'} · {formatPeso(checkout?.amount || 0)}</p>
        <div className="mobile-row-actions">
          <button className="mobile-primary-button" type="button" disabled={busy} onClick={() => completeCheckout('paid')}>Confirm paid</button>
          <button className="mobile-secondary-button" type="button" disabled={busy} onClick={() => completeCheckout('cancelled')}>Cancel payment</button>
        </div>
      </MobileSheet>

      <MobileSheet open={sheet === 'reschedule'} title="Request a new schedule" onClose={() => setSheet(null)}>
        <form className="mobile-form" onSubmit={submitReschedule}>
          <MobileField label="Reason">
            <select value={rescheduleForm.reasonType} onChange={(event) => setRescheduleForm({ ...rescheduleForm, reasonType: event.target.value })}>
              {BOOKING_EVENT_REASON_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </MobileField>
          <MobileField label="Details"><textarea rows="2" required value={rescheduleForm.reasonDetails} onChange={(event) => setRescheduleForm({ ...rescheduleForm, reasonDetails: event.target.value })} /></MobileField>
          <div className="mobile-form-row">
            <MobileField label="Proposed start"><input required type="datetime-local" value={rescheduleForm.proposedStart} onChange={(event) => setRescheduleForm({ ...rescheduleForm, proposedStart: event.target.value })} /></MobileField>
            <MobileField label="Proposed end"><input required type="datetime-local" value={rescheduleForm.proposedEnd} onChange={(event) => setRescheduleForm({ ...rescheduleForm, proposedEnd: event.target.value })} /></MobileField>
          </div>
          <button className="mobile-primary-button" type="submit" disabled={busy}>Send request</button>
        </form>
      </MobileSheet>

      <MobileSheet open={sheet === 'cancel'} title="Cancel this booking?" onClose={() => setSheet(null)}>
        <form className="mobile-form" onSubmit={submitCancel}>
          <MobileField label="Reason">
            <select value={cancelForm.cancellationReasonType} onChange={(event) => setCancelForm({ ...cancelForm, cancellationReasonType: event.target.value })}>
              {BOOKING_EVENT_REASON_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </MobileField>
          <MobileField label="Details"><textarea rows="3" required value={cancelForm.cancellationReason} onChange={(event) => setCancelForm({ ...cancelForm, cancellationReason: event.target.value })} /></MobileField>
          <button className="mobile-danger-button" type="submit" disabled={busy}>Cancel booking</button>
        </form>
      </MobileSheet>

      <MobileSheet open={sheet === 'review'} title="Rate this service" onClose={() => setSheet(null)}>
        <form className="mobile-form" onSubmit={submitReview}>
          <MobileField label="Rating">
            <select value={reviewForm.rating} onChange={(event) => setReviewForm({ ...reviewForm, rating: Number(event.target.value) })}>
              {[5, 4, 3, 2, 1].map((score) => <option key={score} value={score}>{score} star{score === 1 ? '' : 's'}</option>)}
            </select>
          </MobileField>
          <MobileField label="Review"><textarea rows="3" required value={reviewForm.reviewText} onChange={(event) => setReviewForm({ ...reviewForm, reviewText: event.target.value })} /></MobileField>
          <button className="mobile-primary-button" type="submit" disabled={busy}>Publish review</button>
        </form>
      </MobileSheet>
    </MobileScreen>
  )
}

function MessagesScreen() {
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const load = useCallback(() => communicationApi.conversations(), [])
  const { data, loading, error } = useMobileResource(load)
  const rawConversationId = params.get('conversationId')
  const parsedConversationId = rawConversationId ? Number(rawConversationId) : null
  const selectedId = Number.isInteger(parsedConversationId) && parsedConversationId > 0 ? parsedConversationId : null
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const historyRef = useRef(null)

  const conversations = useMemo(() => data?.conversations || [], [data])
  const selected = useMemo(() => conversations.find((item) => item.id === selectedId) || null, [conversations, selectedId])

  useEffect(() => {
    if (!selectedId) return undefined
    let active = true
    communicationApi.messages(selectedId)
      .then((result) => { if (active) setMessages(result.messages || []) })
      .catch((loadError) => { if (active) setActionError(loadError.message) })
    return () => { active = false }
  }, [selectedId])

  useEffect(() => {
    const container = historyRef.current
    if (container) container.scrollTop = container.scrollHeight
  }, [messages])

  async function sendMessage(event) {
    event.preventDefault()
    if (!selected || !draft.trim() || busy) return
    setBusy(true)
    setActionError('')
    try {
      await communicationApi.sendMessage(selected.id, draft.trim())
      setDraft('')
      const result = await communicationApi.messages(selected.id)
      setMessages(result.messages || [])
      setNotice('Message sent.')
    } catch (sendError) {
      setActionError(sendError.message)
    } finally {
      setBusy(false)
    }
  }

  function selectConversation(conversation) {
    setParams({ conversationId: conversation.id }, { replace: true })
    setNotice('')
    setActionError('')
  }

  if (selected) {
    return (
      <MobileScreen
        title={selected.other_party_name || 'Conversation'}
        subtitle={selected.inquiry_subject || selected.service_title || 'Gardening request'}
        backTo="/messages"
        action={<button className="mobile-round-button" type="button" onClick={() => { setMessages([]); setParams({}, { replace: true }) }} aria-label="Back to inbox"><ClipboardList size={17} aria-hidden="true" /></button>}
      >
        <MobileNotice error={actionError} message={notice} />
        <div className="mobile-thread" ref={historyRef}>
          {messages.length === 0 ? <p className="mobile-muted">No messages yet. Start the conversation.</p> : messages.map((message) => {
            const mine = Number(message.sender_id) === Number(user?.id)
            return (
              <div key={message.id} className={mine ? 'mobile-bubble is-mine' : 'mobile-bubble'}>
                <p>{message.message_text}</p>
                <small>{shortDateTime(message.created_at)}</small>
              </div>
            )
          })}
        </div>
        <form className="mobile-composer" onSubmit={sendMessage}>
          <input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Write a message..." aria-label="Message" />
          <button className="mobile-send-button" type="submit" disabled={busy || !draft.trim()} aria-label="Send message"><Send size={17} aria-hidden="true" /></button>
        </form>
      </MobileScreen>
    )
  }

  return (
    <MobileScreen title="Messages" subtitle="Conversations with gardeners.">
      <MobileNotice error={actionError || error} message={notice} />
      {loading ? <MobileLoading label="Loading conversations..." /> : conversations.length === 0 ? (
        <MobileEmpty title="No conversations yet" text="Open an inquiry or booking to start chatting." />
      ) : (
        <div className="mobile-card-stack">
          {conversations.map((conversation) => (
            <button className="mobile-conversation-card" type="button" key={conversation.id} onClick={() => selectConversation(conversation)}>
              <span className="mobile-conversation-avatar" aria-hidden="true">{(conversation.other_party_name || 'G').charAt(0)}</span>
              <span className="mobile-conversation-copy">
                <strong>{conversation.other_party_name || 'Conversation'}</strong>
                <small>{conversation.inquiry_subject || conversation.service_title || 'Gardening request'}</small>
                <span>{conversation.latest_message ? `${Number(conversation.latest_sender_id) === Number(user?.id) ? 'You: ' : ''}${conversation.latest_message}` : 'No messages yet'}</span>
              </span>
              {conversation.unread_count > 0 && <b className="mobile-unread-pill">{conversation.unread_count}</b>}
            </button>
          ))}
        </div>
      )}
    </MobileScreen>
  )
}

function NotificationsScreen() {
  const load = useCallback(() => communicationApi.notifications(), [])
  const { data, loading, error, reload } = useMobileResource(load)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')

  async function markRead(id) {
    setBusy(true)
    setActionError('')
    try {
      await communicationApi.markNotificationRead(id)
      setNotice('Notification marked as read.')
      await reload()
      window.dispatchEvent(new Event('hugatiera:notifications-updated'))
    } catch (readError) {
      setActionError(readError.message)
    } finally {
      setBusy(false)
    }
  }

  async function markAll() {
    setBusy(true)
    setActionError('')
    try {
      await communicationApi.markAllNotificationsRead()
      setNotice('All notifications marked as read.')
      await reload()
      window.dispatchEvent(new Event('hugatiera:notifications-updated'))
    } catch (readError) {
      setActionError(readError.message)
    } finally {
      setBusy(false)
    }
  }

  const notifications = data?.notifications || []

  return (
    <MobileScreen
      title="Notifications"
      subtitle="Updates about your requests and bookings."
      action={notifications.some((item) => !item.read_at) && (
        <button className="mobile-text-button" type="button" disabled={busy} onClick={markAll}><Check size={14} aria-hidden="true" /> Mark all</button>
      )}
    >
      <MobileNotice error={actionError || error} message={notice} />
      {loading && !data ? <MobileLoading label="Loading notifications..." /> : notifications.length === 0 ? (
        <MobileEmpty title="You’re all caught up" text="New offers, agreement updates, and reminders will appear here." />
      ) : (
        <div className="mobile-card-stack">
          {notifications.map((notification) => {
            const presentation = getNotificationPresentation(notification)
            const tone = getNotificationTone(notification, presentation)
            const ToneIcon = presentation.Icon
            return (
              <MobileCard
                key={notification.id}
                className={`mobile-notif-card mobile-notif-tone--${tone}`}
                title={notification.title || 'Notification'}
                meta={`${presentation.label} · ${shortDateTime(notification.created_at)}`}
                status={notification.read_at ? 'Read' : 'New'}
                footer={!notification.read_at && (
                  <button className="mobile-text-button" type="button" disabled={busy} onClick={() => markRead(notification.id)}>
                    <Check size={14} aria-hidden="true" /> Mark read
                  </button>
                )}
              >
                <div className="mobile-notif-content">
                  <span className={`mobile-notif-icon mobile-notif-icon--${tone}`} aria-hidden="true"><ToneIcon size={17} /></span>
                  <p className="mobile-card-copy">{notification.message}</p>
                </div>
              </MobileCard>
            )
          })}
        </div>
      )}
    </MobileScreen>
  )
}

export default function MobileClientWork({ screen, id, tab }) {
  if (screen === 'inquiry-create') return <InquiryCreateScreen />
  if (screen === 'inquiry-detail') return <InquiryDetailScreen id={id} />
  if (screen === 'inquiries') return <InquiriesScreen initialTab={tab} />
  if (screen === 'booking-create') return <BookingCreateScreen />
  if (screen === 'booking-detail') return <BookingDetailScreen id={id} />
  if (screen === 'bookings') return <BookingsScreen />
  if (screen === 'messages') return <MessagesScreen />
  if (screen === 'notifications') return <NotificationsScreen />
  return <InquiriesScreen />
}
