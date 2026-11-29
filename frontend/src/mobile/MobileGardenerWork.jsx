import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  Bell,
  CalendarDays,
  Check,
  ClipboardList,
  Clock,
  MapPin,
  MessageCircle,
  Pencil,
  Send,
  Sprout,
  Trash2,
} from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { agreementsApi } from '../services/agreements'
import {
  BOOKING_EVENT_REASON_OPTIONS,
  bookingsApi,
  formatStatusLabel,
  getStatusBadgeClass,
} from '../services/bookings'
import { communicationApi } from '../services/communication'
import { formatPeso, inquiriesApi } from '../services/inquiries'
import { getRequestImageUrl } from '../services/requestImages'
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

const RESPONSE_TYPES = [
  { value: 'offer', label: 'Offer' },
  { value: 'interest', label: 'Expression of interest' },
  { value: 'feasible', label: 'Feasible' },
  { value: 'modifications', label: 'Feasible with modifications' },
  { value: 'cannot_do', label: 'Cannot do' },
]

const emptyOffer = {
  responseType: 'offer',
  amount: '',
  details: '',
  proposedChanges: '',
  requiresSiteVisit: false,
  availabilityStart: '',
  estimatedWorkingDays: '',
  validUntil: '',
}

const emptyAgreement = {
  scopeOfWork: '',
  amount: '',
  priceBasis: '',
  scheduledStart: '',
  scheduledEnd: '',
  location: '',
  conditions: '',
}

function formatDateInput(value) {
  if (!value) return ''
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return ''
  const pad = (number) => String(number).padStart(2, '0')
  return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}`
}

function formatDateTimeInput(value) {
  if (!value) return ''
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return ''
  const pad = (number) => String(number).padStart(2, '0')
  return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}T${pad(parsed.getHours())}:${pad(parsed.getMinutes())}`
}

function InquiriesScreen({ initialTab = 'mine' }) {
  const [tab, setTab] = useState(initialTab === 'open' ? 'open' : 'mine')
  const load = useCallback(async () => {
    if (tab === 'open') {
      const result = await inquiriesApi.listOpen()
      return { inquiries: result.requests || result.inquiries || [] }
    }
    const result = await inquiriesApi.list()
    return { inquiries: result.inquiries || [] }
  }, [tab])
  const { data, loading, error, reload } = useMobileResource(load)

  return (
    <MobileScreen title="Inquiries" subtitle="Work requests and open opportunities.">
      <MobileNotice error={error} />
      <MobileTabs
        tabs={[{ id: 'mine', label: 'My requests' }, { id: 'open', label: 'Open board' }]}
        active={tab}
        onChange={setTab}
      />
      {loading ? <MobileLoading label="Loading inquiries..." /> : (data?.inquiries || []).length === 0 ? (
        <MobileEmpty
          title={tab === 'open' ? 'No open requests right now' : 'No direct inquiries yet'}
          text={tab === 'open' ? 'Check back soon or review your saved offers for updates.' : 'Your client requests and offers will appear here.'}
        />
      ) : (
        <div className="mobile-card-stack">
          {(data?.inquiries || []).map((inquiry) => (
            <MobileCard
              key={inquiry.id}
              title={inquiry.subject || `Request #${inquiry.id}`}
              meta={`${inquiry.location || 'Zamboanga City'} · ${shortDate(inquiry.created_at)}`}
              status={formatStatusLabel(inquiry.status)}
              to={`/inquiries/${inquiry.id}`}
            >
              <p className="mobile-card-copy">{inquiry.description || 'No description provided.'}</p>
              {inquiry.my_quotation_status && <span className="mobile-inline-note">Your offer: {formatStatusLabel(inquiry.my_quotation_status)}</span>}
              {inquiry.expires_at && <span className="mobile-inline-note"><Clock size={12} aria-hidden="true" /> Ends {shortDate(inquiry.expires_at)}</span>}
            </MobileCard>
          ))}
        </div>
      )}
      <button className="mobile-secondary-button" type="button" onClick={reload}>Refresh list</button>
    </MobileScreen>
  )
}

function InquiryDetailScreen({ id }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const load = useCallback(() => inquiriesApi.get(id), [id])
  const { data, loading, error, reload } = useMobileResource(load)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const [offerOpen, setOfferOpen] = useState(false)
  const [offerForm, setOfferForm] = useState(emptyOffer)
  const [editingQuoteId, setEditingQuoteId] = useState(null)
  const [agreementOpen, setAgreementOpen] = useState(false)
  const [agreementForm, setAgreementForm] = useState(emptyAgreement)

  const inquiry = data?.inquiry
  const quotations = data?.quotations || []
  const activeAgreement = data?.activeAgreement || null
  const myActiveQuote = quotations.find((quote) => Number(quote.gardener_id) === Number(user?.id) && quote.status === 'sent' && !quote.locked_at)
  const myAcceptedQuote = quotations.find((quote) => Number(quote.gardener_id) === Number(user?.id) && quote.status === 'accepted')
  const canRespond = ['open', 'responded'].includes(inquiry?.status)
    && !myAcceptedQuote
    && (!myActiveQuote || Number(editingQuoteId) === Number(myActiveQuote.id))

  function openAgreementEditor() {
    if (!activeAgreement) return
    setAgreementForm({
      scopeOfWork: activeAgreement.scope_of_work || '',
      amount: activeAgreement.amount ?? '',
      priceBasis: activeAgreement.price_basis || '',
      scheduledStart: formatDateTimeInput(activeAgreement.scheduled_start),
      scheduledEnd: formatDateTimeInput(activeAgreement.scheduled_end),
      location: activeAgreement.location || '',
      conditions: activeAgreement.conditions || '',
    })
    setActionError('')
    setAgreementOpen(true)
  }

  function openNewOffer() {
    setEditingQuoteId(null)
    setOfferForm(emptyOffer)
    setActionError('')
    setOfferOpen(true)
  }

  function openReviseOffer() {
    if (!myActiveQuote) return
    setEditingQuoteId(myActiveQuote.id)
    setOfferForm({
      responseType: myActiveQuote.response_type || 'offer',
      amount: myActiveQuote.amount ?? '',
      details: myActiveQuote.details || '',
      proposedChanges: myActiveQuote.proposed_changes || '',
      requiresSiteVisit: Boolean(myActiveQuote.requires_site_visit),
      availabilityStart: formatDateInput(myActiveQuote.availability_start),
      estimatedWorkingDays: myActiveQuote.estimated_working_days ?? '',
      validUntil: formatDateInput(myActiveQuote.valid_until),
    })
    setActionError('')
    setOfferOpen(true)
  }

  async function sendOffer(event) {
    event.preventDefault()
    setBusy(true)
    setNotice('')
    setActionError('')
    try {
      if (editingQuoteId) {
        await inquiriesApi.reviseQuote(editingQuoteId, offerForm)
        setNotice('Offer revised. The previous version is saved in history.')
      } else {
        await inquiriesApi.quote(id, offerForm)
        setNotice('Your response was sent to the client.')
      }
      setOfferOpen(false)
      setEditingQuoteId(null)
      setOfferForm(emptyOffer)
      await reload()
    } catch (saveError) {
      setActionError(saveError.message)
    } finally {
      setBusy(false)
    }
  }

  async function withdrawOffer() {
    if (!myActiveQuote) return
    setBusy(true)
    setNotice('')
    setActionError('')
    try {
      await inquiriesApi.withdrawQuote(myActiveQuote.id)
      setNotice('Your offer was withdrawn.')
      await reload()
    } catch (withdrawError) {
      setActionError(withdrawError.message)
    } finally {
      setBusy(false)
    }
  }

  async function approveAgreement() {
    if (!activeAgreement) return
    setBusy(true)
    setNotice('')
    setActionError('')
    try {
      const result = await agreementsApi.approve(activeAgreement.id, activeAgreement.version)
      setNotice(result?.confirmed && result?.booking?.id
        ? `Agreement v${activeAgreement.version} confirmed. Booking #${result.booking.id} is now active.`
        : `You approved agreement v${activeAgreement.version}. Waiting for the client.`)
      await reload()
    } catch (approveError) {
      setActionError(approveError.message)
    } finally {
      setBusy(false)
    }
  }

  async function saveAgreement(event) {
    event.preventDefault()
    if (!activeAgreement) return
    setBusy(true)
    setNotice('')
    setActionError('')
    try {
      const result = await agreementsApi.edit(activeAgreement.id, {
        ...agreementForm,
        expectedVersion: activeAgreement.version,
      })
      setAgreementOpen(false)
      setNotice(`Agreement updated to v${result?.agreement?.version || activeAgreement.version + 1}. Both parties must approve the new version.`)
      await reload()
    } catch (saveError) {
      setActionError(saveError.message)
    } finally {
      setBusy(false)
    }
  }

  async function openConversation() {
    setActionError('')
    try {
      const result = await communicationApi.createConversation(Number(id))
      navigate(`/messages?conversationId=${result.id}`)
    } catch (conversationError) {
      setActionError(conversationError.message)
    }
  }

  if (loading && !data) return <MobileScreen title="Request" backTo="/inquiries"><MobileLoading label="Loading request..." /></MobileScreen>

  return (
    <MobileScreen title="Request details" subtitle={inquiry ? `Request #${inquiry.id}` : ''} backTo="/inquiries">
      <MobileNotice error={actionError || error} message={notice} />
      {!inquiry ? <MobileEmpty title="Request unavailable" text="This request could not be loaded." /> : (
        <>
          <section className="mobile-panel">
            <div className="mobile-detail-heading">
              <h2>{inquiry.subject || 'Gardening request'}</h2>
              <span className={getStatusBadgeClass(inquiry.status)}>{formatStatusLabel(inquiry.status)}</span>
            </div>
            <p className="mobile-card-copy">{inquiry.description || 'No description provided.'}</p>
            <p className="mobile-inline-note"><MapPin size={12} aria-hidden="true" /> {inquiry.location || 'Zamboanga City'}</p>
            {inquiry.requested_date && <p className="mobile-inline-note"><CalendarDays size={12} aria-hidden="true" /> {shortDate(inquiry.requested_date)}</p>}
            {(inquiry.estimated_min_amount || inquiry.estimated_max_amount) && (
              <p className="mobile-inline-note">
                Client indicative budget: {formatPeso(inquiry.estimated_min_amount)} – {formatPeso(inquiry.estimated_max_amount)}
              </p>
            )}
            <p className="mobile-rule-note">An offer or acceptance is not a booking. A booking exists only after both parties approve the same agreement version.</p>
          </section>

          {(data?.images || []).length > 0 && (
            <section className="mobile-section">
              <div className="mobile-section-heading"><h2>Garden photos</h2></div>
              <div className="mobile-photo-strip">
                {(data.images || []).map((image) => (
                  <img key={image.id} src={image.url || getRequestImageUrl(image.id)} alt={image.ai_description || 'Client garden photo'} loading="lazy" />
                ))}
              </div>
            </section>
          )}

          {activeAgreement && (
            <section className="mobile-panel mobile-highlight-panel">
              <div className="mobile-detail-heading">
                <h2>Agreement v{activeAgreement.version}</h2>
                <span className={getStatusBadgeClass(activeAgreement.status)}>{formatStatusLabel(activeAgreement.status)}</span>
              </div>
              <p className="mobile-card-copy">{activeAgreement.scope_of_work}</p>
              <p className="mobile-inline-note">{formatPeso(activeAgreement.amount)}{activeAgreement.price_basis ? ` · ${activeAgreement.price_basis}` : ''}</p>
              <p className="mobile-inline-note"><CalendarDays size={12} aria-hidden="true" /> {shortDateTime(activeAgreement.scheduled_start)} – {shortDateTime(activeAgreement.scheduled_end)}</p>
              <p className="mobile-inline-note"><MapPin size={12} aria-hidden="true" /> {activeAgreement.location}</p>
              <div className="mobile-approval-row">
                <span className={activeAgreement.gardener_approved_at ? 'is-approved' : ''}>You: {activeAgreement.gardener_approved_at ? 'Approved' : 'Waiting'}</span>
                <span className={activeAgreement.client_approved_at ? 'is-approved' : ''}>Client: {activeAgreement.client_approved_at ? 'Approved' : 'Waiting'}</span>
              </div>
              <div className="mobile-row-actions">
                {activeAgreement.status === 'proposed' && !activeAgreement.gardener_approved_at && (
                  <button className="mobile-primary-button is-small" type="button" disabled={busy} onClick={approveAgreement}><Check size={14} aria-hidden="true" /> Approve v{activeAgreement.version}</button>
                )}
                {activeAgreement.status === 'proposed' && (
                  <button className="mobile-text-button" type="button" onClick={openAgreementEditor}><Pencil size={14} aria-hidden="true" /> Propose revision</button>
                )}
                {activeAgreement.booking_id && (
                  <Link className="mobile-text-button" to={`/bookings/${activeAgreement.booking_id}`}>View booking <ArrowRight size={14} aria-hidden="true" /></Link>
                )}
              </div>
            </section>
          )}

          <section className="mobile-section">
            <div className="mobile-section-heading"><h2>Your response</h2></div>
            {myAcceptedQuote ? (
              <MobileCard title="Offer accepted" status="Accepted" meta={`Amount: ${formatPeso(myAcceptedQuote.amount)}`}>
                <p className="mobile-inline-note">Wait for the client’s agreement proposal. Offer terms are locked after acceptance.</p>
              </MobileCard>
            ) : myActiveQuote ? (
              <MobileCard title="Your active offer" status="Sent" meta={`Amount: ${formatPeso(myActiveQuote.amount)}`}>
                <p className="mobile-card-copy">{myActiveQuote.details}</p>
                <div className="mobile-row-actions">
                  <button className="mobile-text-button" type="button" onClick={openReviseOffer}><Pencil size={14} aria-hidden="true" /> Revise offer</button>
                  <button className="mobile-text-button is-danger" type="button" disabled={busy} onClick={withdrawOffer}><Trash2 size={14} aria-hidden="true" /> Withdraw</button>
                </div>
              </MobileCard>
            ) : (
              <p className="mobile-muted">You have not sent a response yet.</p>
            )}
            {canRespond && (
              <button className="mobile-primary-button" type="button" onClick={openNewOffer}><Send size={15} aria-hidden="true" /> Send an offer</button>
            )}
            <button className="mobile-secondary-button" type="button" onClick={openConversation}><MessageCircle size={15} aria-hidden="true" /> Message client</button>
          </section>
        </>
      )}

      <MobileSheet open={offerOpen} title={editingQuoteId ? 'Revise your response' : 'Send your response'} onClose={() => setOfferOpen(false)}>
        <form className="mobile-form" onSubmit={sendOffer}>
          <MobileField label="Response type">
            <select value={offerForm.responseType} onChange={(event) => setOfferForm({ ...offerForm, responseType: event.target.value })}>
              {RESPONSE_TYPES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </MobileField>
          {offerForm.responseType !== 'cannot_do' && (
            <MobileField label="Amount" hint="Leave blank if you only want to express interest.">
              <input type="number" min="0" step="0.01" value={offerForm.amount} onChange={(event) => setOfferForm({ ...offerForm, amount: event.target.value })} placeholder="0.00" />
            </MobileField>
          )}
          {offerForm.responseType === 'modifications' && (
            <MobileField label="Proposed modifications" hint="Required for this response type.">
              <textarea rows="3" required value={offerForm.proposedChanges} onChange={(event) => setOfferForm({ ...offerForm, proposedChanges: event.target.value })} />
            </MobileField>
          )}
          <MobileField label="Details">
            <textarea rows="4" required value={offerForm.details} onChange={(event) => setOfferForm({ ...offerForm, details: event.target.value })} placeholder="Explain what is included, materials, and any important conditions." />
          </MobileField>
          <label className="mobile-check-row">
            <input type="checkbox" checked={offerForm.requiresSiteVisit} onChange={(event) => setOfferForm({ ...offerForm, requiresSiteVisit: event.target.checked })} />
            <span>A site visit is needed before finalizing the agreement.</span>
          </label>
          <div className="mobile-form-row">
            <MobileField label="Available from"><input type="date" value={offerForm.availabilityStart} onChange={(event) => setOfferForm({ ...offerForm, availabilityStart: event.target.value })} /></MobileField>
            <MobileField label="Working days"><input type="number" min="0.5" max="90" step="0.5" value={offerForm.estimatedWorkingDays} onChange={(event) => setOfferForm({ ...offerForm, estimatedWorkingDays: event.target.value })} /></MobileField>
          </div>
          <MobileField label="Offer valid until"><input type="date" value={offerForm.validUntil} onChange={(event) => setOfferForm({ ...offerForm, validUntil: event.target.value })} /></MobileField>
          <button className="mobile-primary-button" type="submit" disabled={busy}><Send size={15} aria-hidden="true" /> {busy ? 'Sending...' : editingQuoteId ? 'Save revision' : 'Send response'}</button>
        </form>
      </MobileSheet>

      <MobileSheet open={agreementOpen} title={`Revise agreement v${activeAgreement?.version || ''}`} onClose={() => setAgreementOpen(false)}>
        <form className="mobile-form" onSubmit={saveAgreement}>
          <MobileField label="Scope of work"><textarea rows="3" required value={agreementForm.scopeOfWork} onChange={(event) => setAgreementForm({ ...agreementForm, scopeOfWork: event.target.value })} /></MobileField>
          <div className="mobile-form-row">
            <MobileField label="Amount"><input type="number" min="0" step="0.01" required value={agreementForm.amount} onChange={(event) => setAgreementForm({ ...agreementForm, amount: event.target.value })} /></MobileField>
            <MobileField label="Price basis"><input value={agreementForm.priceBasis} onChange={(event) => setAgreementForm({ ...agreementForm, priceBasis: event.target.value })} placeholder="e.g. per visit" /></MobileField>
          </div>
          <MobileField label="Scheduled start"><input type="datetime-local" required value={agreementForm.scheduledStart} onChange={(event) => setAgreementForm({ ...agreementForm, scheduledStart: event.target.value })} /></MobileField>
          <MobileField label="Scheduled end"><input type="datetime-local" required value={agreementForm.scheduledEnd} onChange={(event) => setAgreementForm({ ...agreementForm, scheduledEnd: event.target.value })} /></MobileField>
          <MobileBarangayField label="Location" value={agreementForm.location} onChange={(event) => setAgreementForm({ ...agreementForm, location: event.target.value })} required />
          <MobileField label="Conditions"><textarea rows="3" value={agreementForm.conditions} onChange={(event) => setAgreementForm({ ...agreementForm, conditions: event.target.value })} /></MobileField>
          <p className="mobile-rule-note">Saving creates a new version and resets both approvals.</p>
          <button className="mobile-primary-button" type="submit" disabled={busy}><Pencil size={15} aria-hidden="true" /> {busy ? 'Saving...' : 'Save new version'}</button>
        </form>
      </MobileSheet>
    </MobileScreen>
  )
}

function BookingsScreen() {
  const load = useCallback(() => bookingsApi.list(), [])
  const { data, loading, error, reload } = useMobileResource(load)
  const [tab, setTab] = useState('active')

  const bookings = data?.bookings || []
  const filtered = bookings.filter((booking) => {
    if (tab === 'active') return !['completed', 'cancelled'].includes(booking.status)
    if (tab === 'done') return booking.status === 'completed'
    if (tab === 'cancelled') return booking.status === 'cancelled'
    return true
  })

  return (
    <MobileScreen title="Bookings" subtitle="Confirmed work, payments, and progress.">
      <MobileNotice error={error} />
      <MobileTabs
        tabs={[{ id: 'active', label: 'Active' }, { id: 'done', label: 'Completed' }, { id: 'cancelled', label: 'Cancelled' }, { id: 'all', label: 'All' }]}
        active={tab}
        onChange={setTab}
      />
      {loading ? <MobileLoading label="Loading bookings..." /> : filtered.length === 0 ? (
        <MobileEmpty title="No bookings here" text="Confirmed service arrangements will appear here after mutual agreement." />
      ) : (
        <div className="mobile-card-stack">
          {filtered.map((booking) => (
            <MobileCard
              key={booking.id}
              title={booking.service_title || `Booking #${booking.id}`}
              meta={`${shortDate(booking.scheduled_start)} · ${booking.client_name || 'Client'}`}
              status={formatStatusLabel(booking.booking_stage || booking.status)}
              to={`/bookings/${booking.id}`}
            >
              <span className={getStatusBadgeClass(booking.payment_status)}>{formatStatusLabel(booking.payment_status)}</span>
            </MobileCard>
          ))}
        </div>
      )}
      <button className="mobile-secondary-button" type="button" onClick={reload}>Refresh list</button>
    </MobileScreen>
  )
}

function BookingDetailScreen({ id }) {
  const navigate = useNavigate()
  const load = useCallback(() => bookingsApi.get(id), [id])
  const { data, loading, error, reload } = useMobileResource(load)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const [sheet, setSheet] = useState(null)
  const [cancelForm, setCancelForm] = useState({ cancellationReasonType: 'typhoon_weather', cancellationReason: '' })
  const [rescheduleForm, setRescheduleForm] = useState({ reasonType: 'typhoon_weather', reasonDetails: '', proposedStart: '', proposedEnd: '' })
  const [closingNote, setClosingNote] = useState('')

  const booking = data?.booking
  const payments = data?.payments || []
  const isCompleted = booking?.status === 'completed'
  const isFullyPaid = booking?.payment_status === 'fully_paid'
  const isClosed = booking?.transaction_status === 'closed'
  const canModify = ['pending', 'accepted', 'in_progress'].includes(booking?.status)

  async function updateStatus(status, extra = {}) {
    setBusy(true)
    setNotice('')
    setActionError('')
    try {
      await bookingsApi.status(id, status, extra)
      setNotice(`Booking status updated to ${formatStatusLabel(status).toLowerCase()}.`)
      setSheet(null)
      await reload()
    } catch (statusError) {
      setActionError(statusError.message)
    } finally {
      setBusy(false)
    }
  }

  async function verifyPayment(paymentId, decision, rejectionReason = '') {
    setBusy(true)
    setNotice('')
    setActionError('')
    try {
      await bookingsApi.verifyPayment(id, paymentId, { decision, rejectionReason })
      setNotice(decision === 'verified' ? 'Payment verified.' : 'Payment proof rejected and the client was notified.')
      await reload()
    } catch (verifyError) {
      setActionError(verifyError.message)
    } finally {
      setBusy(false)
    }
  }

  async function submitReschedule(event) {
    event.preventDefault()
    setBusy(true)
    setNotice('')
    setActionError('')
    try {
      await bookingsApi.createRescheduleRequest(id, rescheduleForm)
      setRescheduleForm({ reasonType: 'typhoon_weather', reasonDetails: '', proposedStart: '', proposedEnd: '' })
      setSheet(null)
      setNotice('Reschedule request sent. The client must approve the new schedule.')
      await reload()
    } catch (requestError) {
      setActionError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  async function signClosing(event) {
    event.preventDefault()
    setBusy(true)
    setNotice('')
    setActionError('')
    try {
      const result = await bookingsApi.confirmTransactionCompletion(id, { note: closingNote })
      setClosingNote('')
      setNotice(result?.closed ? 'Transaction closed. Rating is now unlocked for the client.' : 'Your closing agreement sign-off was recorded.')
      await reload()
    } catch (closingError) {
      setActionError(closingError.message)
    } finally {
      setBusy(false)
    }
  }

  async function openConversation() {
    setActionError('')
    try {
      const result = await communicationApi.createBookingConversation(Number(id))
      navigate(`/messages?conversationId=${result.id}`)
    } catch (conversationError) {
      setActionError(conversationError.message)
    }
  }

  if (loading && !data) return <MobileScreen title="Booking" backTo="/bookings"><MobileLoading label="Loading booking..." /></MobileScreen>

  return (
    <MobileScreen title="Booking details" subtitle={booking ? `Booking #${booking.id}` : ''} backTo="/bookings">
      <MobileNotice error={actionError || error} message={notice} />
      {!booking ? <MobileEmpty title="Booking unavailable" text="This booking could not be loaded." /> : (
        <>
          <section className="mobile-panel">
            <div className="mobile-detail-heading">
              <h2>{booking.service_title || 'Gardening service'}</h2>
              <span className={getStatusBadgeClass(booking.booking_stage || booking.status)}>{formatStatusLabel(booking.booking_stage || booking.status)}</span>
            </div>
            <p className="mobile-inline-note"><CalendarDays size={12} aria-hidden="true" /> {shortDateTime(booking.scheduled_start)} – {shortDateTime(booking.scheduled_end)}</p>
            <p className="mobile-inline-note"><MapPin size={12} aria-hidden="true" /> {booking.location || 'Zamboanga City'}</p>
            <p className="mobile-inline-note"><span className={getStatusBadgeClass(booking.payment_status)}>{formatStatusLabel(booking.payment_status)}</span></p>
            {booking.agreed_amount && <p className="mobile-inline-note">Agreed amount: {formatPeso(booking.agreed_amount)}</p>}
            {booking.agreed_scope && <p className="mobile-card-copy">{booking.agreed_scope}</p>}
            <p className="mobile-rule-note">Payments are recorded for tracking only. HugaTiera does not process or settle funds here.</p>
          </section>

          <section className="mobile-section">
            <div className="mobile-section-heading"><h2>Progress</h2></div>
            <div className="mobile-row-actions">
              {booking.status === 'pending' && (
                <>
                  <button className="mobile-primary-button is-small" type="button" disabled={busy} onClick={() => updateStatus('accepted')}><Check size={14} aria-hidden="true" /> Accept</button>
                  <button className="mobile-text-button is-danger" type="button" disabled={busy} onClick={() => updateStatus('declined')}>Decline</button>
                </>
              )}
              {booking.status === 'accepted' && (
                <button className="mobile-primary-button is-small" type="button" disabled={busy || booking.booking_stage !== 'booked'} onClick={() => updateStatus('in_progress')}><Sprout size={14} aria-hidden="true" /> Start service</button>
              )}
              {booking.status === 'in_progress' && (
                <button className="mobile-primary-button is-small" type="button" disabled={busy} onClick={() => updateStatus('completed')}><Check size={14} aria-hidden="true" /> Mark completed</button>
              )}
              {canModify && (
                <>
                  <button className="mobile-text-button" type="button" onClick={() => setSheet('reschedule')}><CalendarDays size={14} aria-hidden="true" /> Move date</button>
                  <button className="mobile-text-button is-danger" type="button" onClick={() => setSheet('cancel')}><Trash2 size={14} aria-hidden="true" /> Cancel booking</button>
                </>
              )}
              <button className="mobile-secondary-button" type="button" onClick={openConversation}><MessageCircle size={15} aria-hidden="true" /> Message client</button>
            </div>
          </section>

          <section className="mobile-section">
            <div className="mobile-section-heading"><h2>Payment proofs</h2></div>
            {payments.length === 0 ? <p className="mobile-muted">No payment proofs submitted yet.</p> : (
              <div className="mobile-card-stack">
                {payments.map((payment) => (
                  <MobileCard
                    key={payment.id}
                    title={`${formatPeso(payment.amount)} · ${payment.payment_method || 'Payment'}`}
                    meta={`${payment.payment_type || 'Payment'}${payment.receipt_path ? ' · Proof attached' : ''}`}
                    status={formatStatusLabel(payment.status)}
                    footer={payment.status === 'pending_verification' || payment.status === 'pending' ? (
                      <div className="mobile-row-actions">
                        <button className="mobile-text-button" type="button" disabled={busy} onClick={() => verifyPayment(payment.id, 'verified')}><Check size={14} aria-hidden="true" /> Verify</button>
                        <button className="mobile-text-button is-danger" type="button" disabled={busy} onClick={() => verifyPayment(payment.id, 'rejected', 'Receipt could not be verified. Please resubmit.')}>Reject</button>
                        {payment.receipt_path && <a className="mobile-text-button" href={bookingsApi.receiptUrl(id, payment.id)} target="_blank" rel="noreferrer">View receipt</a>}
                      </div>
                    ) : (payment.receipt_path ? <a className="mobile-text-button" href={bookingsApi.receiptUrl(id, payment.id)} target="_blank" rel="noreferrer">View receipt</a> : null)}
                  >
                    {payment.reference_number && <p className="mobile-inline-note">Ref: {payment.reference_number}</p>}
                    {payment.notes && <p className="mobile-card-copy">{payment.notes}</p>}
                  </MobileCard>
                ))}
              </div>
            )}
          </section>

          {isCompleted && isFullyPaid && !isClosed && (
            <section className="mobile-panel">
              <h2>Transaction completion</h2>
              {booking.gardener_completion_confirmed_at ? (
                <p className="mobile-inline-note"><Check size={12} aria-hidden="true" /> You have signed. Waiting for the client.</p>
              ) : (
                <form className="mobile-form" onSubmit={signClosing}>
                  <MobileField label="Closing note" hint="Optional">
                    <input value={closingNote} onChange={(event) => setClosingNote(event.target.value)} placeholder="Work inspected and payment settled" />
                  </MobileField>
                  <button className="mobile-primary-button" type="submit" disabled={busy}><Check size={15} aria-hidden="true" /> Sign completion agreement</button>
                </form>
              )}
            </section>
          )}
        </>
      )}

      <MobileSheet open={sheet === 'cancel'} title="Cancel this booking?" onClose={() => setSheet(null)}>
        <form className="mobile-form" onSubmit={(event) => { event.preventDefault(); updateStatus('cancelled', cancelForm) }}>
          <MobileField label="Reason">
            <select value={cancelForm.cancellationReasonType} onChange={(event) => setCancelForm({ ...cancelForm, cancellationReasonType: event.target.value })}>
              {BOOKING_EVENT_REASON_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </MobileField>
          <MobileField label="Details"><textarea rows="3" required value={cancelForm.cancellationReason} onChange={(event) => setCancelForm({ ...cancelForm, cancellationReason: event.target.value })} /></MobileField>
          <button className="mobile-danger-button" type="submit" disabled={busy}><Trash2 size={15} aria-hidden="true" /> Cancel booking</button>
        </form>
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
            <MobileField label="Proposed start"><input type="datetime-local" required value={rescheduleForm.proposedStart} onChange={(event) => setRescheduleForm({ ...rescheduleForm, proposedStart: event.target.value })} /></MobileField>
            <MobileField label="Proposed end"><input type="datetime-local" required value={rescheduleForm.proposedEnd} onChange={(event) => setRescheduleForm({ ...rescheduleForm, proposedEnd: event.target.value })} /></MobileField>
          </div>
          <button className="mobile-primary-button" type="submit" disabled={busy}><CalendarDays size={15} aria-hidden="true" /> Send request</button>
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
    <MobileScreen title="Messages" subtitle="Client conversations for your requests.">
      <MobileNotice error={actionError || error} message={notice} />
      {loading ? <MobileLoading label="Loading conversations..." /> : conversations.length === 0 ? (
        <MobileEmpty title="No conversations yet" text="Open a request or booking to start chatting with a client." />
      ) : (
        <div className="mobile-card-stack">
          {conversations.map((conversation) => (
            <button className="mobile-conversation-card" type="button" key={conversation.id} onClick={() => selectConversation(conversation)}>
              <span className="mobile-conversation-avatar" aria-hidden="true">{(conversation.other_party_name || 'C').charAt(0)}</span>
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
    <MobileScreen title="Notifications" subtitle="Updates from your requests and bookings.">
      <MobileNotice error={actionError || error} message={notice} />
      {notifications.length > 0 && (
        <button className="mobile-secondary-button" type="button" disabled={busy} onClick={markAll}><Bell size={15} aria-hidden="true" /> Mark all as read</button>
      )}
      {loading ? <MobileLoading label="Loading notifications..." /> : notifications.length === 0 ? (
        <MobileEmpty title="You’re all caught up" text="New updates about offers, agreements, and bookings will appear here." />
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
                footer={!notification.read_at && <button className="mobile-text-button" type="button" disabled={busy} onClick={() => markRead(notification.id)}><Check size={14} aria-hidden="true" /> Mark read</button>}
              >
                <div className="mobile-notif-content">
                  <span className={`mobile-notif-icon mobile-notif-icon--${tone}`} aria-hidden="true">
                    <ToneIcon size={17} />
                  </span>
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

export default function MobileGardenerWork({ screen, id, tab }) {
  if (screen === 'inquiries') return <InquiriesScreen initialTab={tab} />
  if (screen === 'inquiry-detail') return <InquiryDetailScreen id={id} />
  if (screen === 'bookings') return <BookingsScreen />
  if (screen === 'booking-detail') return <BookingDetailScreen id={id} />
  if (screen === 'messages') return <MessagesScreen />
  if (screen === 'notifications') return <NotificationsScreen />
  return <InquiriesScreen />
}
