import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  MapPin,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  Users,
  X,
  XCircle,
} from 'lucide-react'
import AppSidebar from './AppSidebar'
import Modal from './Modal'
import TransientSuccess from './TransientSuccess'
import { GardenerCareIllustration } from './BotanicalIllustrations'
import { useAuth } from '../hooks/useAuth'
import { formatPHP } from '../utils/currency'
import { clerkApi } from '../services/clerk'
import { servicesApi } from '../services/services'
import {
  WEEKDAY_OPTIONS,
  formatWorkingDaysLabel,
  parseWorkingDaysArray,
} from '../services/profiles'
import {
  GATEWAY_PROVIDER_LABELS,
  bookingsApi,
  formatStatusLabel,
  getStatusBadgeClass,
} from '../services/bookings'

const emptyNewService = {
  title: '',
  description: '',
  categoryId: '',
  indicativePrice: '',
  priceUnit: 'per visit',
  serviceArea: 'Zamboanga City',
  workersRequired: 1,
}

const WEEKDAY_PRESETS = [
  { label: 'Mon–Fri', days: ['mon', 'tue', 'wed', 'thu', 'fri'] },
  { label: 'Mon–Sat', days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'] },
  { label: 'Daily', days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] },
]

export default function ClerkDashboard({ activeTab = 'overview' }) {
  const { user } = useAuth()
  const [workspace, setWorkspace] = useState({ gardeners: [], services: [], bookings: [], pendingPayments: [] })
  const [categories, setCategories] = useState([])
  const [selectedGardenerId, setSelectedGardenerId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [paymentFilter, setPaymentFilter] = useState('all')
  const [serviceFormOpen, setServiceFormOpen] = useState(false)
  const [scheduleForm, setScheduleForm] = useState({
    workingDays: WEEKDAY_OPTIONS.map((d) => d.code),
    workStartTime: '08:00',
    workEndTime: '17:00',
    maxConcurrentJobs: 1,
    crewSize: 1,
    availabilityNotes: '',
  })
  const [blockForm, setBlockForm] = useState({ startDate: '', endDate: '', reason: '' })
  const [serviceForm, setServiceForm] = useState(emptyNewService)
  const [rejectTarget, setRejectTarget] = useState(null)
  const [rejectReason, setRejectReason] = useState('')
  const [busyAction, setBusyAction] = useState('')

  const applyGardenerForms = useCallback((gardener, catList) => {
    if (!gardener) return
    setScheduleForm({
      workingDays: parseWorkingDaysArray(gardener.working_days),
      workStartTime: gardener.work_start_time || '08:00',
      workEndTime: gardener.work_end_time || '17:00',
      maxConcurrentJobs: gardener.max_concurrent_jobs || 1,
      crewSize: gardener.crew_size || 1,
      availabilityNotes: gardener.availability_notes || '',
    })
    setServiceForm((prev) => ({
      ...prev,
      serviceArea: gardener.service_area || 'Zamboanga City',
      categoryId: prev.categoryId || (catList?.[0]?.id ? String(catList[0].id) : ''),
    }))
  }, [])

  const fetchWorkspaceData = useCallback(async (preferredGardenerId = null) => {
    const [ws, catRes] = await Promise.all([
      clerkApi.workspace(),
      servicesApi.categories().catch(() => ({ categories: [] })),
    ])
    const catList = catRes?.categories || []
    setWorkspace(ws)
    setCategories(catList)
    const nextGardener = (preferredGardenerId && ws.gardeners.find((g) => g.id === preferredGardenerId))
      || ws.gardeners[0]
      || null
    setSelectedGardenerId(nextGardener?.id || null)
    applyGardenerForms(nextGardener, catList)
    return ws
  }, [applyGardenerForms])

  const loadWorkspace = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      await fetchWorkspaceData(selectedGardenerId)
    } catch (loadErr) {
      setError(loadErr.message)
    } finally {
      setLoading(false)
    }
  }, [fetchWorkspaceData, selectedGardenerId])

  useEffect(() => {
    let active = true
    Promise.all([
      clerkApi.workspace(),
      servicesApi.categories().catch(() => ({ categories: [] })),
    ])
      .then(([ws, catRes]) => {
        if (!active) return
        const catList = catRes?.categories || []
        setWorkspace(ws)
        setCategories(catList)
        const first = ws.gardeners[0] || null
        setSelectedGardenerId(first?.id || null)
        applyGardenerForms(first, catList)
      })
      .catch((loadErr) => {
        if (active) setError(loadErr.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [applyGardenerForms])

  const selectedGardener = workspace.gardeners.find((g) => g.id === selectedGardenerId) || workspace.gardeners[0] || null

  function selectGardener(gardener) {
    setSelectedGardenerId(gardener.id)
    setNotice('')
    setError('')
    applyGardenerForms(gardener, categories)
  }

  const gardenerServices = selectedGardener
    ? workspace.services.filter((s) => s.gardener_id === selectedGardener.id)
    : []
  const gardenerBookings = selectedGardener
    ? workspace.bookings.filter((b) => b.gardener_id === selectedGardener.id)
    : []
  const gardenerPayments = selectedGardener
    ? workspace.pendingPayments.filter((p) => p.gardener_id === selectedGardener.id)
    : []
  const gardenerPendingPayments = gardenerPayments.filter((p) => p.status === 'pending')
  const totalPendingPayments = workspace.pendingPayments.filter((p) => p.status === 'pending').length
  const activeServicesCount = workspace.services.filter((s) => s.is_active).length

  const filteredPayments = paymentFilter === 'all'
    ? gardenerPayments
    : gardenerPayments.filter((p) => p.status === paymentFilter)

  function toggleWorkingDay(code) {
    const current = parseWorkingDaysArray(scheduleForm.workingDays)
    const exists = current.includes(code)
    if (exists && current.length <= 1) {
      setError('Select at least one working day.')
      return
    }
    setError('')
    setScheduleForm({
      ...scheduleForm,
      workingDays: exists ? current.filter((d) => d !== code) : [...current, code],
    })
  }

  async function handleSaveSchedule(event) {
    event.preventDefault()
    if (!selectedGardener) return
    setBusyAction('schedule'); setError(''); setNotice('')
    try {
      await clerkApi.updateSchedule(selectedGardener.id, {
        workingDays: scheduleForm.workingDays,
        workStartTime: scheduleForm.workStartTime,
        workEndTime: scheduleForm.workEndTime,
        maxConcurrentJobs: Number(scheduleForm.maxConcurrentJobs) || 1,
        crewSize: Number(scheduleForm.crewSize) || 1,
        availabilityNotes: scheduleForm.availabilityNotes,
      })
      setNotice(`Updated schedule & crew capacity for ${selectedGardener.display_name}.`)
      await loadWorkspace()
    } catch (saveErr) {
      setError(saveErr.message)
    } finally {
      setBusyAction('')
    }
  }

  async function handleAddBlock(event) {
    event.preventDefault()
    if (!selectedGardener || !blockForm.startDate) {
      setError('Please pick a start date to mark unavailable.')
      return
    }
    setBusyAction('block'); setError(''); setNotice('')
    try {
      await clerkApi.addUnavailableDate(selectedGardener.id, {
        startDate: blockForm.startDate,
        endDate: blockForm.endDate || blockForm.startDate,
        reason: blockForm.reason,
      })
      setBlockForm({ startDate: '', endDate: '', reason: '' })
      setNotice(`Blocked date(s) added for ${selectedGardener.display_name}.`)
      await loadWorkspace()
    } catch (blockErr) {
      setError(blockErr.message)
    } finally {
      setBusyAction('')
    }
  }

  async function handleRemoveBlock(blockId) {
    if (!selectedGardener) return
    setBusyAction(`del-block-${blockId}`); setError(''); setNotice('')
    try {
      await clerkApi.removeUnavailableDate(selectedGardener.id, blockId)
      setNotice('Unavailable date block removed.')
      await loadWorkspace()
    } catch (delErr) {
      setError(delErr.message)
    } finally {
      setBusyAction('')
    }
  }

  async function handleCreateService(event) {
    event.preventDefault()
    if (!selectedGardener) return
    setBusyAction('create-service'); setError(''); setNotice('')
    try {
      await clerkApi.createService(selectedGardener.id, {
        title: serviceForm.title,
        description: serviceForm.description,
        categoryId: Number(serviceForm.categoryId),
        indicativePrice: serviceForm.indicativePrice === '' ? null : Number(serviceForm.indicativePrice),
        priceUnit: serviceForm.priceUnit,
        serviceArea: serviceForm.serviceArea,
        workersRequired: Number(serviceForm.workersRequired) || 1,
      })
      setServiceForm({
        ...emptyNewService,
        categoryId: categories[0]?.id ? String(categories[0].id) : '',
        serviceArea: selectedGardener.service_area || 'Zamboanga City',
      })
      setServiceFormOpen(false)
      setNotice(`New service created for ${selectedGardener.display_name}.`)
      await loadWorkspace()
    } catch (svcErr) {
      setError(svcErr.message)
    } finally {
      setBusyAction('')
    }
  }

  async function handleToggleService(service) {
    if (!selectedGardener) return
    setBusyAction(`svc-${service.id}`); setError(''); setNotice('')
    try {
      await clerkApi.toggleServiceStatus(selectedGardener.id, service.id, !service.is_active)
      setNotice(`Service "${service.title}" marked ${!service.is_active ? 'Active' : 'Inactive'}.`)
      await loadWorkspace()
    } catch (svcErr) {
      setError(svcErr.message)
    } finally {
      setBusyAction('')
    }
  }

  async function handlePaymentDecision(payment, decision, reasonOverride = '') {
    if (!selectedGardener) return
    const rejectionReason = reasonOverride.trim()
    if (decision === 'rejected' && !rejectionReason) {
      setError('Please enter a short rejection reason before rejecting a payment proof.')
      return
    }
    setBusyAction(`pay-${payment.id}`); setError(''); setNotice('')
    try {
      const res = await clerkApi.verifyPayment(selectedGardener.id, payment.booking_id, payment.id, {
        decision,
        rejectionReason: decision === 'rejected' ? rejectionReason : undefined,
      })
      const paymentLabel = payment.transaction_code || 'Payment submission'
      setNotice(
        decision === 'verified'
          ? `${paymentLabel} verified! Booking stage is now ${formatStatusLabel(res.booking?.booking_stage || 'booked')}.`
          : `${paymentLabel} rejected and both parties notified.`,
      )
      setRejectTarget(null)
      setRejectReason('')
      await loadWorkspace()
    } catch (payErr) {
      setError(payErr.message)
    } finally {
      setBusyAction('')
    }
  }

  const pageHeading = activeTab === 'schedules'
    ? 'Schedules & crew.'
    : activeTab === 'payments'
      ? 'Payment verifications.'
      : activeTab === 'services'
        ? 'Managed services.'
        : `Welcome, ${user?.firstName || 'Staff'}.`

  const pageLead = activeTab === 'schedules'
    ? 'Update working days, daily hours, crew capacity, and blocked dates for your assigned gardener.'
    : activeTab === 'payments'
      ? 'Review client receipts and verify or reject reservation deposits and balance payments.'
      : activeTab === 'services'
        ? 'Create, activate, or pause gardening service listings on behalf of your assigned gardener.'
        : 'Stay on top of pending payment checks, upcoming bookings, schedules, and service listings for your assigned gardener.'

  const renderPaymentCard = (payment) => {
    const paymentLabel = payment.transaction_code || 'Manual payment submission'
    return (
      <article className="clerk-payment-card" key={payment.id}>
        <div className="clerk-payment-head">
          <div className="clerk-payment-summary">
            <div className="clerk-payment-amount-row">
              <strong className="clerk-payment-amount">{formatPHP(payment.amount)}</strong>
              <span className="clerk-payment-code">{paymentLabel}</span>
              {payment.gateway_provider && (
                <span className="gateway-provider-badge">
                  {GATEWAY_PROVIDER_LABELS[payment.gateway_provider] || payment.gateway_provider}
                </span>
              )}
            </div>
            <p className="clerk-payment-meta">
              <strong>{payment.service_title || 'Gardening service'}</strong> · Client: {payment.client_name}
            </p>
            <div className="clerk-payment-tags">
              <span>{formatStatusLabel(payment.payment_type)}</span>
              <span>{formatStatusLabel(payment.payment_method)}</span>
              {payment.reference_number && <span>Ref: {payment.reference_number}</span>}
            </div>
          </div>
          <span className={getStatusBadgeClass(payment.status === 'verified' ? 'confirmed' : payment.status === 'rejected' ? 'cancelled' : 'pending')}>
            {formatStatusLabel(payment.status)}
          </span>
        </div>
        <div className="clerk-payment-actions">
          {payment.receipt_path && (
            <a
              className="button button-outline button-sm"
              href={bookingsApi.receiptUrl(payment.booking_id, payment.id)}
              target="_blank"
              rel="noreferrer"
            >
              <ExternalLink size={14} /> View receipt
            </a>
          )}
          {payment.status === 'pending' && (
            <>
              <button
                className="button button-sm"
                type="button"
                disabled={busyAction === `pay-${payment.id}`}
                onClick={() => handlePaymentDecision(payment, 'verified')}
              >
                <CheckCircle2 size={14} /> {busyAction === `pay-${payment.id}` ? 'Verifying...' : 'Verify payment'}
              </button>
              <button
                className="table-action table-action-danger"
                type="button"
                disabled={busyAction === `pay-${payment.id}`}
                onClick={() => { setRejectTarget(payment); setRejectReason('') }}
              >
                <XCircle size={14} /> Reject
              </button>
            </>
          )}
        </div>
      </article>
    )
  }

  return (
    <main className="dashboard-page member-workspace" data-workspace="clerk">
      <AppSidebar />
      <section id="main-content" className="container dashboard-content">
        <div className="botanical-hero-banner">
          <div>
            <p className="eyebrow" style={{ marginBottom: '4px' }}>Staff Operations Desk</p>
            <h1>{pageHeading}</h1>
            <p>{pageLead}</p>
            <div className="inline-actions" style={{ marginTop: '14px' }}>
              {activeTab === 'overview' && (
                <>
                  <Link className="button" to="/dashboard?tab=payments">
                    <CreditCard size={15} />
                    {totalPendingPayments > 0 ? `Review payments (${totalPendingPayments})` : 'Payment desk'}
                  </Link>
                  <Link className="button button-outline" to="/dashboard?tab=schedules">
                    <CalendarDays size={15} /> Manage schedule
                  </Link>
                </>
              )}
              {activeTab === 'services' && selectedGardener && (
                <button
                  type="button"
                  className="button"
                  onClick={() => { setServiceFormOpen((open) => !open); setError('') }}
                >
                  {serviceFormOpen ? <><X size={15} /> Close form</> : <><Plus size={15} /> Add service listing</>}
                </button>
              )}
            </div>
          </div>
          <div className="botanical-hero-art">
            <GardenerCareIllustration />
          </div>
        </div>

        {error && <div className="form-error" role="alert" style={{ marginBottom: '16px' }}>{error}</div>}
        {notice && <TransientSuccess key={notice} message={notice} onDismiss={() => setNotice('')} style={{ marginBottom: '16px' }} />}

        {activeTab === 'overview' && (
          <div className="clerk-stat-grid" role="region" aria-label="Staff summary metrics">
            <Link className={`clerk-stat-card${totalPendingPayments > 0 ? ' is-attention' : ''}`} to="/dashboard?tab=payments">
              <div className="clerk-stat-top">
                <span className="clerk-stat-label">Pending payments</span>
                <CreditCard size={17} aria-hidden="true" />
              </div>
              <strong>{loading ? '—' : totalPendingPayments}</strong>
              <span className="clerk-stat-sub">
                {totalPendingPayments > 0 ? 'Receipts waiting review' : 'All caught up'}
              </span>
            </Link>
            <div className="clerk-stat-card">
              <div className="clerk-stat-top">
                <span className="clerk-stat-label">Assigned gardeners</span>
                <Users size={17} aria-hidden="true" />
              </div>
              <strong>{loading ? '—' : workspace.gardeners.length}</strong>
              <span className="clerk-stat-sub">Managed provider account{workspace.gardeners.length === 1 ? '' : 's'}</span>
            </div>
            <Link className="clerk-stat-card" to="/dashboard?tab=schedules">
              <div className="clerk-stat-top">
                <span className="clerk-stat-label">Managed bookings</span>
                <CalendarDays size={17} aria-hidden="true" />
              </div>
              <strong>{loading ? '—' : workspace.bookings.length}</strong>
              <span className="clerk-stat-sub">View schedule &amp; crew</span>
            </Link>
            <Link className="clerk-stat-card" to="/dashboard?tab=services">
              <div className="clerk-stat-top">
                <span className="clerk-stat-label">Active services</span>
                <Briefcase size={17} aria-hidden="true" />
              </div>
              <strong>{loading ? '—' : activeServicesCount}</strong>
              <span className="clerk-stat-sub">{workspace.services.length} total listing{workspace.services.length === 1 ? '' : 's'}</span>
            </Link>
          </div>
        )}

        {loading ? (
          <div className="dashboard-panel skeleton-stack" aria-busy="true" role="status" aria-label="Loading staff workspace">
            <div className="skeleton-line" />
            <div className="skeleton-line short" />
            <div className="skeleton-line" />
          </div>
        ) : workspace.gardeners.length === 0 ? (
          <div className="dashboard-panel clerk-empty-state">
            <p className="eyebrow">No gardeners assigned yet</p>
            <h2>Waiting for a gardener or administrator assignment</h2>
            <p className="field-note" style={{ margin: '8px 0 0', maxWidth: '62ch' }}>
              Your staff account (<strong>{user?.email}</strong>) is active. Share this email with a Gardener so they can link you under <strong>Dashboard → My Staff → Add existing clerk account</strong>, or ask an Administrator to assign you under <strong>Admin → Accounts</strong>. Once linked, their schedules, payments, and services will appear here automatically.
            </p>
          </div>
        ) : (
          <>
            <section className="dashboard-panel clerk-gardener-bar">
              <div className="clerk-gardener-bar-top">
                <div>
                  <p className="eyebrow" style={{ marginBottom: '2px' }}>
                    {workspace.gardeners.length > 1 ? 'Assigned gardeners' : 'Assigned gardener'}
                  </p>
                  <h2 style={{ margin: 0 }}>
                    {workspace.gardeners.length > 1 ? 'Select a gardener to manage' : selectedGardener?.display_name}
                  </h2>
                </div>
                {selectedGardener && (
                  <span className={`status-badge ${selectedGardener.is_approved ? 'status-confirmed' : 'status-pending'}`}>
                    <ShieldCheck size={13} /> {selectedGardener.is_approved ? 'Approved' : 'Pending approval'}
                  </span>
                )}
              </div>

              {workspace.gardeners.length > 1 && (
                <div className="clerk-gardener-pills">
                  {workspace.gardeners.map((gardener) => (
                    <button
                      key={gardener.id}
                      type="button"
                      className={`clerk-gardener-pill${selectedGardener?.id === gardener.id ? ' is-selected' : ''}`}
                      onClick={() => selectGardener(gardener)}
                    >
                      <Users size={15} />
                      <span>
                        <strong>{gardener.display_name}</strong>
                        <small>{gardener.service_area || 'Zamboanga City'} · Crew: {gardener.crew_size}</small>
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {selectedGardener && (
                <div className="clerk-selected-meta">
                  <span><MapPin size={14} /> {selectedGardener.service_area || 'Zamboanga City'}</span>
                  <span><Clock size={14} /> {formatWorkingDaysLabel(selectedGardener.working_days)} · {selectedGardener.work_start_time}–{selectedGardener.work_end_time}</span>
                  <span><Users size={14} /> {selectedGardener.crew_size} worker{selectedGardener.crew_size === 1 ? '' : 's'}/day · Max {selectedGardener.max_concurrent_jobs} concurrent</span>
                  {selectedGardener.assignment_notes && <span className="clerk-meta-note">Note: {selectedGardener.assignment_notes}</span>}
                </div>
              )}
            </section>

            {/* OVERVIEW TAB: Actionable Pending Payments + Recent Bookings */}
            {activeTab === 'overview' && selectedGardener && (
              <>
                <section className="dashboard-panel" style={{ marginTop: '20px' }}>
                  <div className="activity-heading">
                    <div>
                      <p className="eyebrow">Action needed</p>
                      <h2>Pending payment verifications</h2>
                    </div>
                    <Link className="text-link" to="/dashboard?tab=payments">
                      View all payments ({gardenerPayments.length}) <ArrowRight size={14} style={{ verticalAlign: 'middle' }} />
                    </Link>
                  </div>
                  {gardenerPendingPayments.length === 0 ? (
                    <div className="clerk-caught-up">
                      <CheckCircle2 size={18} />
                      <span>No pending payment proofs waiting for {selectedGardener.display_name}.</span>
                    </div>
                  ) : (
                    <div className="clerk-payment-list">
                      {gardenerPendingPayments.slice(0, 5).map(renderPaymentCard)}
                    </div>
                  )}
                </section>

                <section className="dashboard-panel" style={{ marginTop: '20px' }}>
                  <div className="activity-heading">
                    <div>
                      <p className="eyebrow">Upcoming &amp; recent jobs</p>
                      <h2>Bookings for {selectedGardener.display_name}</h2>
                    </div>
                    <span className="panel-count">{gardenerBookings.length} booking{gardenerBookings.length === 1 ? '' : 's'}</span>
                  </div>
                  {gardenerBookings.length === 0 ? (
                    <p className="field-note" style={{ margin: 0 }}>No bookings recorded for this gardener yet.</p>
                  ) : (
                    <>
                      <div className="user-table-wrap clerk-bookings-desktop">
                        <table className="clerk-bookings-table">
                          <thead>
                            <tr>
                              <th>Service</th>
                              <th>Client</th>
                              <th>Schedule</th>
                              <th>Payment</th>
                              <th>Stage / Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {gardenerBookings.slice(0, 15).map((b) => (
                              <tr key={b.id}>
                                <td>
                                  <strong>{b.service_title || 'Gardening service'}</strong>
                                  <small>{b.workers_required || 1} worker{(b.workers_required || 1) === 1 ? '' : 's'} · {b.location || 'Zamboanga City'}</small>
                                </td>
                                <td>{b.client_name}</td>
                                <td>{b.scheduled_start ? new Date(b.scheduled_start).toLocaleString() : 'TBD'}</td>
                                <td>
                                  <strong>{formatPHP(b.amount_paid || 0)}</strong> / {formatPHP(b.agreed_amount || 0)}
                                  <small>{formatStatusLabel(b.payment_status)}</small>
                                </td>
                                <td>
                                  <span className={getStatusBadgeClass(b.status === 'completed' || b.status === 'cancelled' ? b.status : b.booking_stage)}>
                                    {formatStatusLabel(b.booking_stage)} · {formatStatusLabel(b.status)}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div className="clerk-bookings-mobile">
                        {gardenerBookings.slice(0, 15).map((b) => (
                          <article className="clerk-booking-card" key={b.id}>
                            <div className="clerk-booking-card-head">
                              <div>
                                <strong>{b.service_title || 'Gardening service'}</strong>
                                <small>{b.client_name} · {b.location || 'Zamboanga City'}</small>
                              </div>
                              <span className={getStatusBadgeClass(b.status === 'completed' || b.status === 'cancelled' ? b.status : b.booking_stage)}>
                                {formatStatusLabel(b.status)}
                              </span>
                            </div>
                            <div className="clerk-booking-card-meta">
                              <span><CalendarDays size={13} /> {b.scheduled_start ? new Date(b.scheduled_start).toLocaleString() : 'Schedule TBD'}</span>
                              <span><CreditCard size={13} /> {formatPHP(b.amount_paid || 0)} / {formatPHP(b.agreed_amount || 0)} ({formatStatusLabel(b.payment_status)})</span>
                            </div>
                          </article>
                        ))}
                      </div>
                    </>
                  )}
                </section>
              </>
            )}

            {/* PAYMENTS TAB */}
            {activeTab === 'payments' && selectedGardener && (
              <section className="dashboard-panel" style={{ marginTop: '20px' }}>
                <div className="activity-heading">
                  <div>
                    <p className="eyebrow">Payment desk</p>
                    <h2>Receipts &amp; payment proofs for {selectedGardener.display_name}</h2>
                  </div>
                  <div className="clerk-payment-filters" role="tablist" aria-label="Filter payments by status">
                    {[
                      { key: 'all', label: 'All', count: gardenerPayments.length },
                      { key: 'pending', label: 'Pending', count: gardenerPendingPayments.length },
                      { key: 'verified', label: 'Verified', count: gardenerPayments.filter((p) => p.status === 'verified').length },
                      { key: 'rejected', label: 'Rejected', count: gardenerPayments.filter((p) => p.status === 'rejected').length },
                    ].map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        role="tab"
                        aria-selected={paymentFilter === tab.key}
                        className={`clerk-filter-pill${paymentFilter === tab.key ? ' is-active' : ''}`}
                        onClick={() => setPaymentFilter(tab.key)}
                      >
                        {tab.label} <span>{tab.count}</span>
                      </button>
                    ))}
                  </div>
                </div>
                {filteredPayments.length === 0 ? (
                  <p className="field-note" style={{ margin: '6px 0 0' }}>
                    {paymentFilter === 'all'
                      ? 'No payment submissions recorded for this gardener yet.'
                      : `No ${paymentFilter} payments found for ${selectedGardener.display_name}.`}
                  </p>
                ) : (
                  <div className="clerk-payment-list">
                    {filteredPayments.map(renderPaymentCard)}
                  </div>
                )}
              </section>
            )}

            {/* SCHEDULES TAB */}
            {activeTab === 'schedules' && selectedGardener && (
              <div className="dashboard-grid clerk-two-col" style={{ marginTop: '20px' }}>
                <section className="dashboard-panel">
                  <p className="eyebrow">Working hours &amp; crew capacity</p>
                  <h2>Schedule for {selectedGardener.display_name}</h2>
                  <form className="profile-form" onSubmit={handleSaveSchedule}>
                    <div className="clerk-weekday-presets">
                      <span className="field-note" style={{ margin: 0 }}>Quick presets:</span>
                      {WEEKDAY_PRESETS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          className="table-action"
                          onClick={() => setScheduleForm({ ...scheduleForm, workingDays: preset.days })}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                    <div className="weekday-toggle-grid" role="group" aria-label="Working days">
                      {WEEKDAY_OPTIONS.map((day) => {
                        const checked = parseWorkingDaysArray(scheduleForm.workingDays).includes(day.code)
                        return (
                          <button
                            key={day.code}
                            type="button"
                            className={`weekday-pill${checked ? ' is-selected' : ''}`}
                            onClick={() => toggleWorkingDay(day.code)}
                            aria-pressed={checked}
                          >
                            {day.short}
                          </button>
                        )
                      })}
                    </div>
                    <div className="form-row">
                      <label>
                        Work start
                        <input
                          type="time"
                          required
                          value={scheduleForm.workStartTime}
                          onChange={(e) => setScheduleForm({ ...scheduleForm, workStartTime: e.target.value })}
                        />
                      </label>
                      <label>
                        Work end
                        <input
                          type="time"
                          required
                          value={scheduleForm.workEndTime}
                          onChange={(e) => setScheduleForm({ ...scheduleForm, workEndTime: e.target.value })}
                        />
                      </label>
                    </div>
                    <div className="form-row">
                      <label>
                        Daily crew size (workers/day)
                        <input
                          type="number"
                          min="1"
                          max="50"
                          required
                          value={scheduleForm.crewSize}
                          onChange={(e) => setScheduleForm({ ...scheduleForm, crewSize: e.target.value })}
                        />
                      </label>
                      <label>
                        Max concurrent jobs
                        <input
                          type="number"
                          min="1"
                          max="10"
                          required
                          value={scheduleForm.maxConcurrentJobs}
                          onChange={(e) => setScheduleForm({ ...scheduleForm, maxConcurrentJobs: e.target.value })}
                        />
                      </label>
                    </div>
                    <label>
                      Availability notes
                      <input
                        maxLength="255"
                        placeholder="e.g., Sunday bookings by arrangement only"
                        value={scheduleForm.availabilityNotes}
                        onChange={(e) => setScheduleForm({ ...scheduleForm, availabilityNotes: e.target.value })}
                      />
                    </label>
                    <button className="button" type="submit" disabled={busyAction === 'schedule'}>
                      <Save size={15} /> {busyAction === 'schedule' ? 'Saving...' : 'Save schedule & crew'}
                    </button>
                  </form>
                </section>

                <section className="dashboard-panel">
                  <p className="eyebrow">Blocked dates &amp; holidays</p>
                  <h2>Mark unavailable dates</h2>
                  <form className="profile-form" onSubmit={handleAddBlock}>
                    <div className="form-row">
                      <label>
                        Start date
                        <input
                          type="date"
                          required
                          value={blockForm.startDate}
                          onChange={(e) => setBlockForm({ ...blockForm, startDate: e.target.value })}
                        />
                      </label>
                      <label>
                        End date
                        <input
                          type="date"
                          value={blockForm.endDate}
                          min={blockForm.startDate || undefined}
                          onChange={(e) => setBlockForm({ ...blockForm, endDate: e.target.value })}
                        />
                      </label>
                    </div>
                    <label>
                      Reason (optional)
                      <input
                        maxLength="255"
                        placeholder="e.g., Rest day / Out-of-town project"
                        value={blockForm.reason}
                        onChange={(e) => setBlockForm({ ...blockForm, reason: e.target.value })}
                      />
                    </label>
                    <button className="button button-outline" type="submit" disabled={busyAction === 'block'}>
                      <Plus size={15} /> {busyAction === 'block' ? 'Blocking...' : 'Add blocked date(s)'}
                    </button>
                  </form>

                  <div className="managed-list" style={{ marginTop: '18px' }}>
                    <h3 style={{ margin: '0 0 8px', fontSize: '0.95rem' }}>
                      Scheduled days off ({(selectedGardener.unavailable_dates || []).length})
                    </h3>
                    {(selectedGardener.unavailable_dates || []).length === 0 ? (
                      <p className="field-note" style={{ margin: 0 }}>No blocked dates set for this gardener.</p>
                    ) : (
                      selectedGardener.unavailable_dates.map((block) => (
                        <div className="managed-item" key={block.id}>
                          <div>
                            <strong>{block.start_date === block.end_date ? block.start_date : `${block.start_date} → ${block.end_date}`}</strong>
                            <span>{block.reason || 'Unavailable'}</span>
                          </div>
                          <button
                            type="button"
                            className="table-action table-action-danger"
                            disabled={busyAction === `del-block-${block.id}`}
                            onClick={() => handleRemoveBlock(block.id)}
                          >
                            <Trash2 size={14} /> Remove
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              </div>
            )}

            {/* SERVICES TAB */}
            {activeTab === 'services' && selectedGardener && (
              <section className="dashboard-panel" style={{ marginTop: '20px' }}>
                <div className="activity-heading">
                  <div>
                    <p className="eyebrow">Service catalog</p>
                    <h2>Listings for {selectedGardener.display_name}</h2>
                  </div>
                  <span className="panel-count">{gardenerServices.length} total</span>
                </div>

                {serviceFormOpen && (
                  <div className="managed-form-drawer" style={{ marginBottom: '20px' }}>
                    <form className="profile-form" onSubmit={handleCreateService}>
                      <h3 style={{ marginTop: 0 }}>Add a service listing</h3>
                      <label>
                        Service title
                        <input
                          required
                          maxLength="150"
                          placeholder="e.g., Full Lawn Mowing & Edging"
                          value={serviceForm.title}
                          onChange={(e) => setServiceForm({ ...serviceForm, title: e.target.value })}
                        />
                      </label>
                      <div className="form-row">
                        <label>
                          Category
                          <select
                            required
                            value={serviceForm.categoryId}
                            onChange={(e) => setServiceForm({ ...serviceForm, categoryId: e.target.value })}
                          >
                            <option value="">Select category</option>
                            {categories.map((cat) => (
                              <option key={cat.id} value={cat.id}>{cat.name}</option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Workers required
                          <input
                            type="number"
                            min="1"
                            max="20"
                            required
                            value={serviceForm.workersRequired}
                            onChange={(e) => setServiceForm({ ...serviceForm, workersRequired: e.target.value })}
                          />
                        </label>
                      </div>
                      <div className="form-row form-row-3">
                        <label>
                          Indicative price (PHP)
                          <input
                            type="number"
                            min="0"
                            step="1"
                            placeholder="e.g., 1500"
                            value={serviceForm.indicativePrice}
                            onChange={(e) => setServiceForm({ ...serviceForm, indicativePrice: e.target.value })}
                          />
                        </label>
                        <label>
                          Price unit
                          <input
                            maxLength="50"
                            placeholder="per visit"
                            value={serviceForm.priceUnit}
                            onChange={(e) => setServiceForm({ ...serviceForm, priceUnit: e.target.value })}
                          />
                        </label>
                        <label>
                          Service area
                          <input
                            required
                            maxLength="150"
                            value={serviceForm.serviceArea}
                            onChange={(e) => setServiceForm({ ...serviceForm, serviceArea: e.target.value })}
                          />
                        </label>
                      </div>
                      <label>
                        Description
                        <textarea
                          required
                          rows="3"
                          placeholder="Describe what is included in this service..."
                          value={serviceForm.description}
                          onChange={(e) => setServiceForm({ ...serviceForm, description: e.target.value })}
                        />
                      </label>
                      <div className="inline-actions">
                        <button className="button" type="submit" disabled={busyAction === 'create-service'}>
                          <Plus size={15} /> {busyAction === 'create-service' ? 'Publishing...' : 'Publish service'}
                        </button>
                        <button className="button button-outline" type="button" onClick={() => setServiceFormOpen(false)}>
                          Cancel
                        </button>
                      </div>
                    </form>
                  </div>
                )}

                {gardenerServices.length === 0 ? (
                  <p className="field-note" style={{ margin: '6px 0 0' }}>
                    No service listings yet for this gardener. Click <strong>Add service listing</strong> above to create the first one.
                  </p>
                ) : (
                  <div className="clerk-service-list">
                    {gardenerServices.map((svc) => (
                      <article className={`clerk-service-card${svc.is_active ? '' : ' is-inactive'}`} key={svc.id}>
                        <div className="clerk-service-copy">
                          <div className="clerk-service-title-row">
                            <strong>{svc.title}</strong>
                            <span className={`status-badge ${svc.is_active ? 'status-confirmed' : 'status-cancelled'}`}>
                              {svc.is_active ? 'Active' : 'Inactive'}
                            </span>
                          </div>
                          <p className="clerk-service-meta">
                            {svc.category_name} · {svc.workers_required || 1} worker{(svc.workers_required || 1) === 1 ? '' : 's'}
                            {svc.indicative_price != null ? ` · ${formatPHP(svc.indicative_price)} ${svc.price_unit || ''}` : ' · Quote-based'}
                          </p>
                        </div>
                        <button
                          type="button"
                          className={`button button-sm ${svc.is_active ? 'button-outline' : ''}`}
                          disabled={busyAction === `svc-${svc.id}`}
                          onClick={() => handleToggleService(svc)}
                        >
                          {busyAction === `svc-${svc.id}` ? 'Updating...' : svc.is_active ? 'Pause listing' : 'Activate'}
                        </button>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        )}

        <Modal
          open={Boolean(rejectTarget)}
          onClose={() => {
            if (!busyAction) {
              setRejectTarget(null)
              setRejectReason('')
            }
          }}
          closeDisabled={Boolean(busyAction)}
          eyebrow="Payment verification"
          title="Reject payment proof?"
        >
          {rejectTarget && (
            <>
              <p className="field-note">
                Provide a clear reason for rejecting {rejectTarget.transaction_code || 'this payment submission'}. Both client and gardener will be notified.
              </p>
              <form
                className="profile-form"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!rejectReason.trim()) return
                  handlePaymentDecision(rejectTarget, 'rejected', rejectReason)
                }}
              >
                <label>
                  Rejection reason
                  <textarea
                    required
                    rows="3"
                    maxLength="300"
                    placeholder="e.g., Reference number does not match statement or receipt photo is unreadable."
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                  />
                </label>
                <div className="gateway-demo-actions">
                  <button
                    type="submit"
                    className="button button-danger"
                    disabled={busyAction === `pay-${rejectTarget.id}` || !rejectReason.trim()}
                  >
                    {busyAction === `pay-${rejectTarget.id}` ? 'Rejecting...' : 'Confirm rejection'}
                  </button>
                  <button
                    type="button"
                    className="button button-outline button-sm"
                    disabled={busyAction === `pay-${rejectTarget.id}`}
                    onClick={() => { setRejectTarget(null); setRejectReason('') }}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </>
          )}
        </Modal>
      </section>
    </main>
  )
}
