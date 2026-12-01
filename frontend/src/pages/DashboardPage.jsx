import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom'
import {
  ArrowLeftRight,
  ArrowRight,
  Award,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  ExternalLink,
  ImagePlus,
  Leaf,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import TransientSuccess from '../components/TransientSuccess'
import {
  MIN_REGISTRATION_AGE,
  WEEKDAY_OPTIONS,
  buildProfileForm,
  calculateAgeFromDob,
  formatUserFullName,
  formatWorkingDaysLabel,
  getMaxBirthDateForAge,
  initialProfile,
  parseWorkingDaysArray,
  profileApi,
  resolveDashboardTab,
} from '../services/profiles'
import { servicesApi } from '../services/services'
import { formatEstimateRange, inquiriesApi } from '../services/inquiries'
import {
  bookingsApi,
  formatStatusLabel,
  getStatusBadgeClass,
} from '../services/bookings'
import { reviewsApi } from '../services/reviews'
import { fetchSmartRecommendations, requestRecommendationSummary } from '../services/ai'
import { getRequestImageUrl } from '../services/requestImages'
import AppSidebar from '../components/AppSidebar'
import Modal from '../components/Modal'
import { formatPHP } from '../utils/currency'
import {
  EmptyGardenIllustration,
  GardenPlanningIllustration,
  GardenerCareIllustration,
} from '../components/BotanicalIllustrations'
import ClerkDashboard from '../components/ClerkDashboard'
import GardenerClerksPanel from '../components/GardenerClerksPanel'
import GardenerScheduleCalendar from '../components/GardenerScheduleCalendar'
import StructuredAddressFields from '../components/StructuredAddressFields'
import {
  ZAMBOANGA_BARANGAYS,
  composeStructuredAddress,
  parseStructuredAddress,
  validateStructuredAddress,
} from '../utils/zamboangaAddress'

function ProfileForm({ role, profile, userId, onSaved }) {
  const [form, setForm] = useState(profile)
  const [addressParts, setAddressParts] = useState(() => parseStructuredAddress(profile.address, profile.city))
  const [avatarVersion, setAvatarVersion] = useState(0)
  const [avatarBusy, setAvatarBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [unavailableDates, setUnavailableDates] = useState(() => (Array.isArray(profile.unavailableDates) ? profile.unavailableDates : []))
  const [blockForm, setBlockForm] = useState({ startDate: '', endDate: '', reason: '' })
  const [blockBusy, setBlockBusy] = useState(false)
  const [profileSection, setProfileSection] = useState('basic')

  const change = (field) => (event) => setForm({ ...form, [field]: event.target.value })

  function toggleWorkingDay(code) {
    const current = parseWorkingDaysArray(form.workingDays)
    const exists = current.includes(code)
    if (exists && current.length <= 1) {
      setError('Select at least one working day.')
      return
    }
    setError('')
    const next = exists ? current.filter((d) => d !== code) : [...current, code]
    setForm({ ...form, workingDays: next })
  }

  async function handleAddUnavailableDate() {
    if (!blockForm.startDate) {
      setError('Please pick a start date to mark unavailable.')
      return
    }
    setBlockBusy(true); setMessage(''); setError('')
    try {
      const res = await profileApi.addUnavailableDate({
        startDate: blockForm.startDate,
        endDate: blockForm.endDate || blockForm.startDate,
        reason: blockForm.reason,
      })
      if (res?.unavailableDate) {
        setUnavailableDates((prev) => [...prev, res.unavailableDate].sort((a, b) => a.start_date.localeCompare(b.start_date)))
      }
      setBlockForm({ startDate: '', endDate: '', reason: '' })
      setMessage('Unavailable date added to your schedule.')
    } catch (blockErr) {
      setError(blockErr.message)
    } finally {
      setBlockBusy(false)
    }
  }

  async function handleRemoveUnavailableDate(blockId) {
    setBlockBusy(true); setMessage(''); setError('')
    try {
      await profileApi.deleteUnavailableDate(blockId)
      setUnavailableDates((prev) => prev.filter((item) => item.id !== blockId))
      setMessage('Unavailable date removed.')
    } catch (blockErr) {
      setError(blockErr.message)
    } finally {
      setBlockBusy(false)
    }
  }
  function handleAddressPartsChange(nextParts) {
    setError('')
    setAddressParts(nextParts)
    setForm((current) => ({
      ...current,
      address: composeStructuredAddress(nextParts),
      city: (nextParts.city || '').trim(),
    }))
  }

  async function submit(event) {
    event.preventDefault()
    setMessage(''); setError('')

    let payload = form
    if (role === 'client') {
      const hasAnyAddressInput = Boolean(
        addressParts.street?.trim()
        || addressParts.barangay?.trim()
        || addressParts.customBarangay?.trim()
        || addressParts.landmark?.trim(),
      )
      const addrError = validateStructuredAddress(addressParts, { requireFields: hasAnyAddressInput })
      if (addrError) {
        setError(addrError)
        return
      }
      payload = {
        ...form,
        address: hasAnyAddressInput ? composeStructuredAddress(addressParts) : '',
        city: (addressParts.city || 'Zamboanga City').trim(),
      }
    }

    setSaving(true)
    try {
      const result = await profileApi.update(payload)
      onSaved(result)
      setMessage('Profile saved successfully.')
    } catch (saveError) { setError(saveError.message) } finally { setSaving(false) }
  }

  async function handleAvatarChange(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setAvatarBusy(true); setMessage(''); setError('')
    try {
      const result = await profileApi.uploadAvatar(file)
      const nextForm = { ...form, avatarPath: result.avatarPath }
      setForm(nextForm)
      setAvatarVersion((v) => v + 1)
      onSaved({ user: { ...nextForm, avatarPath: result.avatarPath } })
      setMessage('Profile picture updated.')
    } catch (uploadError) {
      setError(uploadError.message)
    } finally {
      setAvatarBusy(false)
    }
  }

  async function handleRemoveAvatar() {
    setAvatarBusy(true); setMessage(''); setError('')
    try {
      await profileApi.deleteAvatar()
      const nextForm = { ...form, avatarPath: null }
      setForm(nextForm)
      setAvatarVersion((v) => v + 1)
      onSaved({ user: { ...nextForm, avatarPath: null } })
      setMessage('Profile picture removed.')
    } catch (deleteError) {
      setError(deleteError.message)
    } finally {
      setAvatarBusy(false)
    }
  }

  const initials = `${(form.firstName || 'U')[0] || ''}${(form.lastName || '')[0] || ''}`.toUpperCase()
  const maxBirthDate = getMaxBirthDateForAge(MIN_REGISTRATION_AGE)
  const computedAge = calculateAgeFromDob(form.dateOfBirth)
  const isUnderage = computedAge !== null && computedAge < MIN_REGISTRATION_AGE

  const completenessChecks = role === 'gardener'
    ? [
      { label: 'photo', done: Boolean(form.avatarPath) },
      { label: 'name', done: Boolean(form.firstName?.trim() && form.lastName?.trim()) },
      { label: 'mobile number', done: Boolean(form.phone?.trim()) },
      { label: 'business name', done: Boolean(form.businessName?.trim()) },
      { label: 'service area', done: Boolean(form.serviceArea?.trim()) },
      { label: 'bio', done: Boolean(form.description?.trim()) },
    ]
    : [
      { label: 'photo', done: Boolean(form.avatarPath) },
      { label: 'name', done: Boolean(form.firstName?.trim() && form.lastName?.trim()) },
      { label: 'mobile number', done: Boolean(form.phone?.trim()) },
      { label: 'address', done: Boolean(form.address?.trim() || addressParts.barangay?.trim()) },
      { label: 'garden bio', done: Boolean(form.bio?.trim()) },
    ]
  const doneCount = completenessChecks.filter((c) => c.done).length
  const completenessPct = Math.round((doneCount / completenessChecks.length) * 100)
  const nextMissing = completenessChecks.find((c) => !c.done)

  const profileTabs = role === 'gardener'
    ? [
      { id: 'basic', label: '1. Personal & Contact' },
      { id: 'business', label: '2. Business & Bio' },
      { id: 'schedule', label: '3. Work Schedule' },
    ]
    : [
      { id: 'basic', label: '1. Personal & Contact' },
      { id: 'address', label: '2. Address & Garden Notes' },
    ]

  function applyDayPreset(codes) {
    setError('')
    setForm({ ...form, workingDays: codes })
  }

  return <form className="profile-form" onSubmit={submit}>
    <div className="profile-completeness-card">
      <div className="profile-completeness-top">
        <div>
          <strong>Profile completeness: {completenessPct}%</strong>
          <small>
            {nextMissing
              ? `Tip: Add your ${nextMissing.label} to make your profile easier to trust.`
              : 'Great job! Your profile is complete and ready.'}
          </small>
        </div>
        <span className="inquiry-status status-accepted">{doneCount}/{completenessChecks.length} done</span>
      </div>
      <div className="analytics-bar-track" aria-hidden="true">
        <div className="analytics-bar-fill" style={{ width: `${completenessPct}%` }} />
      </div>
    </div>

    {message && <TransientSuccess key={message} message={message} onDismiss={() => setMessage('')} />}
    {error && <div className="form-error" role="alert">{error}</div>}

    <div className="profile-subtabs" role="tablist" aria-label="Profile sections">
      {profileTabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={profileSection === tab.id}
          className={`booking-filter-pill${profileSection === tab.id ? ' is-active' : ''}`}
          onClick={() => setProfileSection(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </div>

    {profileSection === 'basic' && (
      <div className="profile-section-card">
        <div className="avatar-upload-row">
          <div className="avatar-preview">
            {form.avatarPath ? (
              <img src={`${profileApi.avatarUrl(userId)}?v=${avatarVersion}`} alt="Profile" />
            ) : (
              <span>{initials}</span>
            )}
          </div>
          <div className="avatar-upload-controls">
            <strong>Profile picture</strong>
            <span className="field-note">JPEG, PNG, or WebP up to 5 MB</span>
            <div className="inline-actions">
              <label className="button button-outline avatar-file-label">
                <ImagePlus size={15} />
                {avatarBusy ? 'Uploading...' : (form.avatarPath ? 'Change photo' : 'Upload photo')}
                <input type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={avatarBusy} onChange={handleAvatarChange} />
              </label>
              {form.avatarPath && (
                <button className="table-action" type="button" disabled={avatarBusy} onClick={handleRemoveAvatar}>
                  Remove
                </button>
              )}
            </div>
          </div>
        </div>
        <div className="form-row form-row-3">
          <label>First name<input required maxLength="100" value={form.firstName} onChange={change('firstName')} /></label>
          <label>Middle name <span className="label-note">(Optional)</span><input maxLength="100" placeholder="Optional" value={form.middleName || ''} onChange={change('middleName')} /></label>
          <label>Last name<input required maxLength="100" value={form.lastName} onChange={change('lastName')} /></label>
        </div>
        <div className="form-row">
          <label>
            Birthday <span className="label-note">(18+ required)</span>
            <input type="date" max={maxBirthDate} value={form.dateOfBirth || ''} onChange={change('dateOfBirth')} />
          </label>
          <label>
            Age <span className="label-note">(Auto-calculated)</span>
            <div className={`age-readonly-box${isUnderage ? ' is-invalid' : computedAge !== null ? ' is-valid' : ''}`}>
              {computedAge === null ? (
                <span className="age-placeholder">Not set</span>
              ) : isUnderage ? (
                <span>{computedAge} yrs old — Must be 18 or older</span>
              ) : (
                <span>{computedAge} years old</span>
              )}
            </div>
          </label>
        </div>
        <div className="form-row"><label>Mobile number<input type="tel" maxLength="30" placeholder="0917 123 4567" value={form.phone || ''} onChange={change('phone')} /></label><label>Email<input value={form.email || ''} disabled /><span className="field-note">Email cannot be changed here</span></label></div>
      </div>
    )}
    {role === 'client' && profileSection === 'address' && (
      <div className="profile-section-card">
        <div className="auth-form-section" style={{ borderTop: 0, paddingTop: 0 }}>
          <p className="auth-section-title">Home address in Zamboanga City</p>
          <StructuredAddressFields
            value={addressParts}
            onChange={handleAddressPartsChange}
            required={false}
          />
        </div>
        <label>
          About your garden or yard <span className="label-note">(Optional)</span>
          <textarea
            value={form.bio || ''}
            onChange={change('bio')}
            rows="4"
            placeholder="Share your yard size, favorite plants, or what kind of gardening help you usually need..."
          />
        </label>
      </div>
    )}
    {role === 'gardener' && profileSection === 'business' && (
      <div className="profile-section-card">
        <div className="form-row"><label>Business or display name<input placeholder="e.g. BuenHardino Lawn Care" value={form.businessName || ''} onChange={change('businessName')} /></label><label>Years of experience<input type="number" min="0" max="100" value={form.yearsOfExperience ?? ''} onChange={change('yearsOfExperience')} /></label></div>
        <label>Service area <span className="label-note">(Barangays or areas you cover)</span><input required value={form.serviceArea || ''} onChange={change('serviceArea')} /></label>
        <label>About your gardening work<textarea placeholder="Tell homeowners what you specialize in..." value={form.description || ''} onChange={change('description')} rows="4" /></label>
      </div>
    )}
    {role === 'gardener' && profileSection === 'schedule' && (
      <div className="schedule-settings-box">
        <div className="schedule-preset-head">
          <p className="auth-section-title" style={{ margin: 0 }}>Days &amp; hours you accept work</p>
          <div className="inline-actions" style={{ gap: '6px' }}>
            <button type="button" className="table-action" onClick={() => applyDayPreset(['mon', 'tue', 'wed', 'thu', 'fri'])}>Mon–Fri</button>
            <button type="button" className="table-action" onClick={() => applyDayPreset(['mon', 'tue', 'wed', 'thu', 'fri', 'sat'])}>Mon–Sat</button>
            <button type="button" className="table-action" onClick={() => applyDayPreset(WEEKDAY_OPTIONS.map((d) => d.code))}>Every day</button>
          </div>
        </div>
          <div className="weekday-toggle-grid" role="group" aria-label="Working days">
            {WEEKDAY_OPTIONS.map((day) => {
              const checked = parseWorkingDaysArray(form.workingDays).includes(day.code)
              return (
                <label className={`weekday-pill${checked ? ' is-selected' : ''}`} key={day.code}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleWorkingDay(day.code)}
                  />
                  <span>{day.short}</span>
                </label>
              )
            })}
          </div>
          <div className="form-row">
            <label>
              Work starts
              <input type="time" required value={form.workStartTime || '08:00'} onChange={change('workStartTime')} />
            </label>
            <label>
              Work ends
              <input type="time" required value={form.workEndTime || '17:00'} onChange={change('workEndTime')} />
            </label>
          </div>
          <div className="form-row">
            <label>
              How many workers do you have per day?
              <input
                type="number"
                min="1"
                max="50"
                required
                value={form.crewSize ?? form.maxConcurrentJobs ?? 1}
                onChange={(e) => setForm({ ...form, crewSize: Number(e.target.value) })}
              />
              <span className="field-note">When all workers are booked for a day, clients see that date as full.</span>
            </label>
            <label>
              How many jobs can you do at the same time?
              <select
                value={String(form.maxConcurrentJobs || 1)}
                onChange={(e) => {
                  const nextMax = Number(e.target.value)
                  setForm({ ...form, maxConcurrentJobs: nextMax, crewSize: Math.max(Number(form.crewSize || 1), nextMax) })
                }}
              >
                <option value="1">1 — Solo (one job at a time)</option>
                <option value="2">2 — Up to 2 jobs at once</option>
                <option value="3">3 — Up to 3 jobs at once</option>
                <option value="4">4 — Up to 4 jobs at once</option>
                <option value="5">5 — Team / up to 5 jobs at once</option>
              </select>
            </label>
          </div>
          <label>
            Schedule note for clients <span className="label-note">(Optional)</span>
            <input
              maxLength="255"
              placeholder="e.g., Closed on major holidays; 2-person crew available on weekends"
              value={form.availabilityNotes || ''}
              onChange={change('availabilityNotes')}
            />
          </label>

          <details className="unavailable-dates-section">
            <summary className="unavailable-dates-summary">
              <span><strong>Days off / blocked dates</strong> ({unavailableDates.length})</span>
              <span className="field-note">Or manage visually in <Link className="text-link" to="/dashboard?tab=calendar">Schedule</Link></span>
            </summary>
            <div style={{ marginTop: '12px', display: 'grid', gap: '12px' }}>
              <span className="field-note">Block dates when you are not available so clients cannot book those days.</span>
              <div className="form-row form-row-3">
                <label>
                  Start date
                  <input
                    type="date"
                    value={blockForm.startDate}
                    onChange={(e) => setBlockForm({ ...blockForm, startDate: e.target.value })}
                  />
                </label>
                <label>
                  End date <span className="label-note">(Optional)</span>
                  <input
                    type="date"
                    min={blockForm.startDate || undefined}
                    value={blockForm.endDate}
                    onChange={(e) => setBlockForm({ ...blockForm, endDate: e.target.value })}
                  />
                </label>
                <label>
                  Reason <span className="label-note">(Optional)</span>
                  <input
                    maxLength="255"
                    placeholder="e.g., Holiday, family event"
                    value={blockForm.reason}
                    onChange={(e) => setBlockForm({ ...blockForm, reason: e.target.value })}
                  />
                </label>
              </div>
              <div>
                <button className="button button-outline" type="button" disabled={blockBusy || !blockForm.startDate} onClick={handleAddUnavailableDate}>
                  {blockBusy ? 'Saving...' : 'Block date'}
                </button>
              </div>
              {unavailableDates.length > 0 && (
                <ul className="unavailable-list">
                  {unavailableDates.map((item) => (
                    <li key={item.id}>
                      <span>
                        <strong>{item.start_date === item.end_date ? item.start_date : `${item.start_date} to ${item.end_date}`}</strong>
                        {item.reason ? ` — ${item.reason}` : ''}
                      </span>
                      <button className="table-action" type="button" disabled={blockBusy} onClick={() => handleRemoveUnavailableDate(item.id)}>
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </details>
        </div>
    )}
    <div className="profile-save-bar">
      <button className="button" type="submit" disabled={saving || isUnderage}><Save size={16} />{saving ? 'Saving...' : 'Save profile changes'}</button>
      {role === 'client' && profileSection === 'basic' && (
        <button className="button button-outline" type="button" onClick={() => setProfileSection('address')}>
          Next: Address &amp; Garden Notes <ArrowRight size={15} />
        </button>
      )}
      {role === 'gardener' && profileSection === 'basic' && (
        <button className="button button-outline" type="button" onClick={() => setProfileSection('business')}>
          Next: Business &amp; Bio <ArrowRight size={15} />
        </button>
      )}
      {role === 'gardener' && profileSection === 'business' && (
        <button className="button button-outline" type="button" onClick={() => setProfileSection('schedule')}>
          Next: Work Schedule <ArrowRight size={15} />
        </button>
      )}
    </div>
  </form>
}

function Stats({ role, counts }) {
  const values = role === 'client'
    ? [['Inquiries', counts.inquiries], ['Bookings', counts.bookings], ['Notifications', counts.notifications]]
    : [['Services', counts.services], ['Inquiries', counts.inquiries], ['Bookings', counts.bookings]]
  return <div className="stat-grid">{values.map(([label, value], index) => <div className={`stat-card${index === 0 ? ' stat-card-primary' : ''}`} key={label}><strong>{value ?? 0}</strong><span>{label}</span></div>)}</div>
}

const PRICE_UNIT_PRESETS = ['per visit', 'per day', 'per sqm', 'per project']

function GardenerTools({ isApproved, section = 'services' }) {
  const emptyService = { title: '', description: '', categoryId: '', indicativePrice: '', priceUnit: '', serviceArea: 'Zamboanga City', workersRequired: 1 }
  const [serviceForm, setServiceForm] = useState(emptyService)
  const [serviceImageFile, setServiceImageFile] = useState(null)
  const [serviceImageVersion, setServiceImageVersion] = useState(0)
  const [categories, setCategories] = useState([])
  const [services, setServices] = useState([])
  const [portfolios, setPortfolios] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [serviceFormOpen, setServiceFormOpen] = useState(false)
  const [serviceFilter, setServiceFilter] = useState('active')
  const [editId, setEditId] = useState(null)
  const [viewingService, setViewingService] = useState(null)
  const [hideConfirmService, setHideConfirmService] = useState(null)

  const [portfolioFormOpen, setPortfolioFormOpen] = useState(false)
  const [portfolioEditId, setPortfolioEditId] = useState(null)
  const [imageForm, setImageForm] = useState({ title: '', description: '', image: null })
  const [viewingPortfolio, setViewingPortfolio] = useState(null)
  const [deleteConfirmPortfolio, setDeleteConfirmPortfolio] = useState(null)

  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const formPanelRef = useRef(null)

  const servicePreviewUrl = useMemo(
    () => (serviceImageFile ? URL.createObjectURL(serviceImageFile) : ''),
    [serviceImageFile],
  )
  const portfolioPreviewUrl = useMemo(
    () => (imageForm.image ? URL.createObjectURL(imageForm.image) : ''),
    [imageForm.image],
  )

  useEffect(() => {
    let active = true
    Promise.all([servicesApi.categories(), servicesApi.mine(), servicesApi.portfolios()])
      .then(([categoryResult, serviceResult, portfolioResult]) => {
        if (!active) return
        setCategories(categoryResult.categories || [])
        setServices(serviceResult.services || [])
        setPortfolios(portfolioResult.portfolios || [])
      })
      .catch((loadError) => { if (active) setError(loadError.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!servicePreviewUrl) return undefined
    return () => URL.revokeObjectURL(servicePreviewUrl)
  }, [servicePreviewUrl])

  useEffect(() => {
    if (!portfolioPreviewUrl) return undefined
    return () => URL.revokeObjectURL(portfolioPreviewUrl)
  }, [portfolioPreviewUrl])

  useEffect(() => {
    const anyModal = viewingService || hideConfirmService || viewingPortfolio || deleteConfirmPortfolio
    if (!anyModal) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setViewingService(null)
        setHideConfirmService(null)
        setViewingPortfolio(null)
        setDeleteConfirmPortfolio(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [viewingService, hideConfirmService, viewingPortfolio, deleteConfirmPortfolio])

  const scrollToForm = () => {
    requestAnimationFrame(() => {
      formPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    })
  }

  const serviceChange = (field) => (event) => setServiceForm({ ...serviceForm, [field]: event.target.value })

  function openNewServiceForm() {
    setEditId(null)
    setServiceForm(emptyService)
    setServiceImageFile(null)
    setError('')
    setServiceFormOpen(true)
    scrollToForm()
  }

  function openEditServiceForm(service) {
    setViewingService(null)
    setEditId(service.id)
    setServiceImageFile(null)
    setServiceForm({
      title: service.title,
      description: service.description,
      categoryId: service.category_id,
      indicativePrice: service.indicative_price ?? '',
      priceUnit: service.price_unit || '',
      serviceArea: service.service_area || 'Zamboanga City',
      workersRequired: service.workers_required || 1,
    })
    setError('')
    setServiceFormOpen(true)
    scrollToForm()
  }

  function closeServiceForm() {
    setServiceFormOpen(false)
    setEditId(null)
    setServiceForm(emptyService)
    setServiceImageFile(null)
  }

  async function saveService(event) {
    event.preventDefault(); setMessage(''); setError(''); setSaving(true)
    try {
      let targetServiceId = editId
      if (editId) {
        await servicesApi.update(editId, serviceForm)
      } else {
        const created = await servicesApi.create(serviceForm)
        targetServiceId = created.id
      }
      if (serviceImageFile && targetServiceId) {
        await servicesApi.uploadServiceImage(targetServiceId, serviceImageFile)
        setServiceImageVersion((v) => v + 1)
      }
      setServices((await servicesApi.mine()).services || [])
      closeServiceForm()
      setMessage(editId ? 'Service updated.' : 'New service published.')
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  async function removeServiceImage(id) {
    setMessage(''); setError('')
    try {
      await servicesApi.deleteServiceImage(id)
      const refreshed = (await servicesApi.mine()).services || []
      setServices(refreshed)
      setServiceImageVersion((v) => v + 1)
      if (viewingService?.id === id) {
        setViewingService(refreshed.find((s) => s.id === id) || null)
      }
      setMessage('Cover photo removed.')
    } catch (removeError) { setError(removeError.message) }
  }

  async function confirmHideService() {
    if (!hideConfirmService) return
    const targetId = hideConfirmService.id
    setMessage(''); setError(''); setSaving(true)
    try {
      await servicesApi.remove(targetId)
      setServices((current) => current.map((service) => (service.id === targetId ? { ...service, is_active: 0 } : service)))
      if (viewingService?.id === targetId) setViewingService(null)
      setHideConfirmService(null)
      setMessage('Service hidden from clients. You can show it again anytime.')
    } catch (removeError) {
      setError(removeError.message)
      setHideConfirmService(null)
    } finally {
      setSaving(false)
    }
  }

  async function reactivateService(id) {
    setMessage(''); setError('')
    try {
      await servicesApi.updateStatus(id, true)
      setServices((current) => current.map((service) => (service.id === id ? { ...service, is_active: 1 } : service)))
      setMessage('Service is visible to clients again.')
    } catch (reactivateError) {
      setError(reactivateError.message)
    }
  }

  function openNewPortfolioForm() {
    setPortfolioEditId(null)
    setImageForm({ title: '', description: '', image: null })
    setError('')
    setPortfolioFormOpen(true)
    scrollToForm()
  }

  function openEditPortfolioForm(portfolio) {
    setViewingPortfolio(null)
    setPortfolioEditId(portfolio.id)
    setImageForm({ title: portfolio.title, description: portfolio.description || '', image: null })
    setError('')
    setPortfolioFormOpen(true)
    scrollToForm()
  }

  function closePortfolioForm() {
    setPortfolioFormOpen(false)
    setPortfolioEditId(null)
    setImageForm({ title: '', description: '', image: null })
  }

  async function savePortfolio(event) {
    event.preventDefault(); setMessage(''); setError(''); setSaving(true)
    try {
      if (portfolioEditId) {
        await servicesApi.updatePortfolio(portfolioEditId, { title: imageForm.title, description: imageForm.description })
        setPortfolios((await servicesApi.portfolios()).portfolios || [])
        closePortfolioForm()
        setMessage('Portfolio details updated.')
      } else {
        const data = new FormData()
        data.append('title', imageForm.title); data.append('description', imageForm.description); data.append('image', imageForm.image)
        await servicesApi.addPortfolio(data)
        setPortfolios((await servicesApi.portfolios()).portfolios || [])
        closePortfolioForm()
        setMessage('Work photo added to your portfolio.')
      }
    } catch (uploadError) {
      setError(uploadError.message)
    } finally {
      setSaving(false)
    }
  }

  async function confirmRemovePortfolio() {
    if (!deleteConfirmPortfolio) return
    const targetId = deleteConfirmPortfolio.id
    setSaving(true); setError('')
    try {
      await servicesApi.removePortfolio(targetId)
      setPortfolios((current) => current.filter((portfolio) => portfolio.id !== targetId))
      if (viewingPortfolio?.id === targetId) setViewingPortfolio(null)
      setDeleteConfirmPortfolio(null)
      setMessage('Photo removed from portfolio.')
    } catch (removeError) {
      setError(removeError.message)
      setDeleteConfirmPortfolio(null)
    } finally {
      setSaving(false)
    }
  }

  if (section === 'portfolio') {
    return (
      <section className="profile-settings-panel">
        <div className="dashboard-panel">
          <div className="activity-heading">
            <div>
              <h2>Your work photos ({portfolios.length})</h2>
              <p className="field-note" style={{ margin: '4px 0 0' }}>
                Click any photo to view it full size. Clear before-and-after garden photos help homeowners choose you.
              </p>
            </div>
            <div className="inline-actions">
              <button
                type="button"
                className="button"
                onClick={() => (portfolioFormOpen && !portfolioEditId ? closePortfolioForm() : openNewPortfolioForm())}
              >
                {portfolioFormOpen && !portfolioEditId ? <><X size={16} /> Close form</> : <><ImagePlus size={16} /> Add work photo</>}
              </button>
            </div>
          </div>

          {message && <TransientSuccess key={message} message={message} onDismiss={() => setMessage('')} />}
          {error && <div className="form-error" role="alert">{error}</div>}

          {portfolioFormOpen && (
            <div className="managed-form-drawer" ref={formPanelRef}>
              <div className="managed-form-drawer-head">
                <strong>{portfolioEditId ? 'Edit photo details' : 'Upload a finished garden photo'}</strong>
                <button type="button" className="table-action" onClick={closePortfolioForm}>
                  <X size={14} /> Cancel
                </button>
              </div>
              <form className="profile-form" onSubmit={savePortfolio}>
                <label>
                  Photo title
                  <input required placeholder="e.g. Tropical patio makeover in Tetuan" value={imageForm.title} onChange={(event) => setImageForm({ ...imageForm, title: event.target.value })} />
                </label>
                <label>
                  Short description <span className="label-note">(Optional)</span>
                  <textarea rows="2" placeholder="Describe what you cleaned, planted, or built" value={imageForm.description} onChange={(event) => setImageForm({ ...imageForm, description: event.target.value })} />
                </label>
                {!portfolioEditId && (
                  <label>
                    Choose photo
                    <input required type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setImageForm({ ...imageForm, image: event.target.files?.[0] || null })} />
                    <span className="field-note">JPEG, PNG, or WebP up to 5 MB</span>
                  </label>
                )}
                {portfolioPreviewUrl && (
                  <div className="managed-photo-preview">
                    <img src={portfolioPreviewUrl} alt="Preview before upload" />
                    <span className="field-note">Photo preview</span>
                  </div>
                )}
                <div className="inline-actions">
                  <button className="button" type="submit" disabled={saving}>
                    {portfolioEditId ? <><Save size={16} /> {saving ? 'Saving...' : 'Save changes'}</> : <><ImagePlus size={16} /> {saving ? 'Uploading...' : 'Upload photo'}</>}
                  </button>
                  <button className="button button-outline" type="button" onClick={closePortfolioForm}>Cancel</button>
                </div>
              </form>
            </div>
          )}

          {loading ? (
            <div className="skeleton-stack" aria-busy="true" style={{ marginTop: '18px' }}>
              <div className="skeleton-line" />
              <div className="skeleton-line short" />
            </div>
          ) : portfolios.length === 0 ? (
            <div className="empty-state managed-empty-state">
              <ImagePlus size={28} aria-hidden="true" />
              <strong>No work photos uploaded yet</strong>
              <p>Upload photos of gardens you&apos;ve trimmed, cleaned, or landscaped so clients can trust your work.</p>
              {!portfolioFormOpen && (
                <button type="button" className="button" onClick={openNewPortfolioForm}>
                  <Plus size={16} /> Upload your first photo
                </button>
              )}
            </div>
          ) : (
            <div className="managed-card-grid">
              {portfolios.map((portfolio) => (
                <article className="managed-visual-card" key={portfolio.id}>
                  <button
                    type="button"
                    className="managed-visual-media-btn"
                    onClick={() => setViewingPortfolio(portfolio)}
                    aria-label={`View ${portfolio.title}`}
                  >
                    <img src={servicesApi.imageUrl(portfolio.id)} alt={portfolio.title} loading="lazy" />
                  </button>
                  <div className="managed-visual-body">
                    <button
                      type="button"
                      className="managed-visual-title-btn"
                      onClick={() => setViewingPortfolio(portfolio)}
                    >
                      {portfolio.title}
                    </button>
                    <p className="managed-visual-desc">{portfolio.description || 'No description added yet.'}</p>
                    <div className="managed-visual-actions">
                      <button type="button" className="button button-outline button-sm" onClick={() => setViewingPortfolio(portfolio)}>
                        <Eye size={14} /> View
                      </button>
                      <button type="button" className="button button-outline button-sm" onClick={() => openEditPortfolioForm(portfolio)}>
                        <Pencil size={14} /> Edit
                      </button>
                      <button type="button" className="table-action table-action-danger" onClick={() => setDeleteConfirmPortfolio(portfolio)}>
                        <Trash2 size={14} /> Delete
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>

        {viewingPortfolio && (
          <div className="gateway-demo-backdrop" role="dialog" aria-modal="true" aria-labelledby="view-portfolio-title" onClick={(e) => { if (e.target === e.currentTarget) setViewingPortfolio(null) }}>
            <div className="gateway-demo-modal managed-preview-modal">
              <div className="managed-preview-head">
                <h2 id="view-portfolio-title">{viewingPortfolio.title}</h2>
                <button type="button" className="table-action" onClick={() => setViewingPortfolio(null)} aria-label="Close preview">
                  <X size={16} />
                </button>
              </div>
              <div className="managed-preview-image-wrap">
                <img src={servicesApi.imageUrl(viewingPortfolio.id)} alt={viewingPortfolio.title} />
              </div>
              <p className="field-note" style={{ margin: '10px 0 0', fontSize: '14px', color: 'var(--workspace-ink)' }}>
                {viewingPortfolio.description || 'No description provided.'}
              </p>
              <div className="gateway-demo-actions">
                <button type="button" className="button button-sm" onClick={() => openEditPortfolioForm(viewingPortfolio)}>
                  <Pencil size={14} /> Edit details
                </button>
                <button type="button" className="table-action" onClick={() => setViewingPortfolio(null)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {deleteConfirmPortfolio && (
          <div className="gateway-demo-backdrop" role="dialog" aria-modal="true" aria-labelledby="delete-portfolio-title" onClick={(e) => { if (e.target === e.currentTarget) setDeleteConfirmPortfolio(null) }}>
            <div className="gateway-demo-modal">
              <h2 id="delete-portfolio-title">Delete this photo?</h2>
              <p className="field-note">
                <strong>{deleteConfirmPortfolio.title}</strong> will be permanently removed from your public portfolio.
              </p>
              <div className="gateway-demo-actions">
                <button type="button" className="button button-danger" disabled={saving} onClick={confirmRemovePortfolio}>
                  {saving ? 'Deleting...' : 'Yes, delete photo'}
                </button>
                <button type="button" className="table-action" disabled={saving} onClick={() => setDeleteConfirmPortfolio(null)}>
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    )
  }

  const activeServices = services.filter((s) => Boolean(s.is_active))
  const hiddenServices = services.filter((s) => !s.is_active)
  const visibleServices = serviceFilter === 'all'
    ? services
    : serviceFilter === 'hidden'
      ? hiddenServices
      : activeServices
  const editingServiceObj = editId ? services.find((s) => s.id === editId) : null

  return (
    <section className="profile-settings-panel">
      <div className="dashboard-panel">
        <div className="activity-heading">
          <div>
            <h2>Your services ({activeServices.length} active)</h2>
            <p className="field-note" style={{ margin: '4px 0 0' }}>
              {isApproved
                ? 'Click any service to preview how clients see it, or use Edit to update details and pricing.'
                : 'Your services are saved, and will appear in the public marketplace once an administrator approves your profile.'}
            </p>
          </div>
          <div className="inline-actions">
            <button
              type="button"
              className="button"
              onClick={() => (serviceFormOpen && !editId ? closeServiceForm() : openNewServiceForm())}
            >
              {serviceFormOpen && !editId ? <><X size={16} /> Close form</> : <><Plus size={16} /> Add new service</>}
            </button>
          </div>
        </div>

        {message && <TransientSuccess key={message} message={message} onDismiss={() => setMessage('')} />}
        {error && <div className="form-error" role="alert">{error}</div>}

        {serviceFormOpen && (
          <div className="managed-form-drawer" ref={formPanelRef}>
            <div className="managed-form-drawer-head">
              <strong>{editId ? `Editing: ${editingServiceObj?.title || 'Service'}` : 'Add a new gardening service'}</strong>
              <button type="button" className="table-action" onClick={closeServiceForm}>
                <X size={14} /> Cancel
              </button>
            </div>
            <form className="profile-form" onSubmit={saveService}>
              <div className="form-row">
                <label>
                  Service name
                  <input required placeholder="e.g. Weekly lawn & hedge care" value={serviceForm.title} onChange={serviceChange('title')} />
                </label>
                <label>
                  Type of work
                  <select required value={serviceForm.categoryId} onChange={serviceChange('categoryId')}>
                    <option value="">Choose a category</option>
                    {categories.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}
                  </select>
                </label>
              </div>
              <label>
                What is included
                <textarea required rows="3" placeholder="Explain clearly what you will do for the client (trimming, cleanup, hauling leaves, etc.)" value={serviceForm.description} onChange={serviceChange('description')} />
              </label>
              <div className="form-row">
                <label>
                  Starting price (₱) <span className="label-note">(Optional)</span>
                  <input type="number" min="0" step="0.01" placeholder="Leave blank for custom quote" value={serviceForm.indicativePrice} onChange={serviceChange('indicativePrice')} />
                  <span className="field-note">Clients see this as a starting estimate, not a locked final price.</span>
                </label>
                <label>
                  Charged per <span className="label-note">(Optional)</span>
                  <input placeholder="e.g. per visit, per day, per sqm" value={serviceForm.priceUnit} onChange={serviceChange('priceUnit')} />
                  <div className="unit-preset-row">
                    {PRICE_UNIT_PRESETS.map((unit) => (
                      <button
                        key={unit}
                        type="button"
                        className={`unit-preset-chip${serviceForm.priceUnit === unit ? ' is-selected' : ''}`}
                        onClick={() => setServiceForm((prev) => ({ ...prev, priceUnit: unit }))}
                      >
                        {unit}
                      </button>
                    ))}
                  </div>
                </label>
              </div>
              <div className="form-row">
                <label>
                  Service area
                  <input required placeholder="e.g. Zamboanga City or Tetuan, Sta. Maria" value={serviceForm.serviceArea} onChange={serviceChange('serviceArea')} />
                </label>
                <label>
                  Workers needed for this job
                  <input type="number" required min="1" max="20" value={serviceForm.workersRequired ?? 1} onChange={serviceChange('workersRequired')} />
                  <span className="field-note">How many people from your team do this job (e.g., 1 for lawn care, 3 for landscaping).</span>
                </label>
              </div>
              <label>
                Cover photo <span className="label-note">(Optional — helps your listing stand out)</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setServiceImageFile(event.target.files?.[0] || null)} />
                <span className="field-note">JPEG, PNG, or WebP up to 5 MB.</span>
              </label>
              {(servicePreviewUrl || editingServiceObj?.image_path) && (
                <div className="managed-photo-preview">
                  <img
                    src={servicePreviewUrl || `${servicesApi.serviceImageUrl(editingServiceObj.id)}?v=${serviceImageVersion}`}
                    alt="Service cover preview"
                  />
                  <div>
                    <span className="field-note">{servicePreviewUrl ? 'New photo selected' : 'Current cover photo'}</span>
                    {!servicePreviewUrl && editingServiceObj?.image_path && (
                      <button type="button" className="table-action" style={{ marginTop: '6px' }} onClick={() => removeServiceImage(editingServiceObj.id)}>
                        Remove photo
                      </button>
                    )}
                  </div>
                </div>
              )}
              <div className="inline-actions">
                <button className="button" type="submit" disabled={saving}>
                  <Save size={16} /> {saving ? 'Saving...' : (editId ? 'Save changes' : 'Publish service')}
                </button>
                <button className="button button-outline" type="button" onClick={closeServiceForm}>Cancel</button>
              </div>
            </form>
          </div>
        )}

        {hiddenServices.length > 0 && (
          <div className="booking-filter-bar" role="tablist" aria-label="Filter your services" style={{ marginTop: '14px', marginBottom: '4px' }}>
            {[
              { key: 'active', label: 'Active', count: activeServices.length },
              { key: 'hidden', label: 'Hidden', count: hiddenServices.length },
              { key: 'all', label: 'All', count: services.length },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={serviceFilter === tab.key}
                className={`booking-filter-pill${serviceFilter === tab.key ? ' is-active' : ''}`}
                onClick={() => setServiceFilter(tab.key)}
              >
                <span>{tab.label}</span>
                <span className="booking-filter-count">{tab.count}</span>
              </button>
            ))}
          </div>
        )}

        {loading ? (
          <div className="skeleton-stack" aria-busy="true" style={{ marginTop: '18px' }}>
            <div className="skeleton-line" />
            <div className="skeleton-line short" />
          </div>
        ) : services.length === 0 ? (
          <div className="empty-state managed-empty-state">
            <Briefcase size={28} aria-hidden="true" />
            <strong>You haven&apos;t listed any services yet</strong>
            <p>Add the gardening jobs you offer—like lawn mowing, tree trimming, or yard cleanup—so homeowners can find and contact you.</p>
            {!serviceFormOpen && (
              <button type="button" className="button" onClick={openNewServiceForm}>
                <Plus size={16} /> Add your first service
              </button>
            )}
          </div>
        ) : visibleServices.length === 0 ? (
          <div className="empty-state" style={{ marginTop: '14px' }}>
            No {serviceFilter} services right now. Switch tabs above to see your other services.
          </div>
        ) : (
          <div className="managed-card-grid">
            {visibleServices.map((service) => {
              const hasPrice = service.indicative_price !== null && service.indicative_price !== undefined
              const statusLabel = !service.is_active
                ? 'Hidden'
                : (isApproved ? 'Active' : 'Pending approval')
              const statusClass = !service.is_active
                ? 'inquiry-status status-cancelled'
                : (isApproved ? 'inquiry-status status-accepted' : 'inquiry-status status-pending')
              return (
                <article className={`managed-visual-card${service.is_active ? '' : ' is-inactive'}`} key={service.id}>
                  <button
                    type="button"
                    className="managed-visual-media-btn"
                    onClick={() => setViewingService(service)}
                    aria-label={`Preview ${service.title}`}
                  >
                    {service.image_path ? (
                      <img
                        src={`${servicesApi.serviceImageUrl(service.id)}?v=${serviceImageVersion}`}
                        alt={service.title}
                        loading="lazy"
                      />
                    ) : (
                      <div className="managed-visual-placeholder" aria-hidden="true">
                        <Leaf size={24} />
                        <span>{service.category_name || 'Gardening service'}</span>
                      </div>
                    )}
                    <span className="category-pill media-badge">{service.category_name}</span>
                    <span className={`${statusClass} managed-visual-status`}>{statusLabel}</span>
                  </button>
                  <div className="managed-visual-body">
                    <button
                      type="button"
                      className="managed-visual-title-btn"
                      onClick={() => setViewingService(service)}
                    >
                      {service.title}
                    </button>
                    <p className="managed-visual-desc">{service.description}</p>
                    <div className="managed-visual-meta">
                      <strong className="card-price">
                        {hasPrice
                          ? `From ₱${Number(service.indicative_price).toLocaleString()}${service.price_unit ? ` ${service.price_unit}` : ''}`
                          : 'Quote on request'}
                      </strong>
                      <span>
                        <Users size={13} aria-hidden="true" /> {service.workers_required || 1} worker{(service.workers_required || 1) === 1 ? '' : 's'}
                      </span>
                    </div>
                    <div className="managed-visual-area">
                      <MapPin size={13} aria-hidden="true" /> {service.service_area || 'Zamboanga City'}
                    </div>
                    <div className="managed-visual-actions">
                      <button type="button" className="button button-outline button-sm" onClick={() => setViewingService(service)}>
                        <Eye size={14} /> View
                      </button>
                      {service.is_active ? (
                        <>
                          <button type="button" className="button button-sm" onClick={() => openEditServiceForm(service)}>
                            <Pencil size={14} /> Edit
                          </button>
                          <button type="button" className="table-action table-action-danger" onClick={() => setHideConfirmService(service)}>
                            <EyeOff size={14} /> Hide
                          </button>
                        </>
                      ) : (
                        <button type="button" className="button button-sm" onClick={() => reactivateService(service.id)}>
                          <RotateCcw size={14} /> Show again
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>

      {viewingService && (
        <div className="gateway-demo-backdrop" role="dialog" aria-modal="true" aria-labelledby="view-service-title" onClick={(e) => { if (e.target === e.currentTarget) setViewingService(null) }}>
          <div className="gateway-demo-modal managed-preview-modal">
            <div className="managed-preview-head">
              <div>
                <span className="category-pill">{viewingService.category_name}</span>
                <h2 id="view-service-title" style={{ marginTop: '6px' }}>{viewingService.title}</h2>
              </div>
              <button type="button" className="table-action" onClick={() => setViewingService(null)} aria-label="Close preview">
                <X size={16} />
              </button>
            </div>
            {viewingService.image_path && (
              <div className="managed-preview-image-wrap">
                <img src={`${servicesApi.serviceImageUrl(viewingService.id)}?v=${serviceImageVersion}`} alt={viewingService.title} />
              </div>
            )}
            <p style={{ margin: '12px 0', color: 'var(--workspace-ink)', lineHeight: 1.6 }}>
              {viewingService.description}
            </p>
            <div className="detail-facts" style={{ margin: '10px 0' }}>
              <span>
                <strong>Starting price</strong>
                {viewingService.indicative_price !== null && viewingService.indicative_price !== undefined
                  ? `₱${Number(viewingService.indicative_price).toLocaleString()} ${viewingService.price_unit || ''}`
                  : 'Custom quote on request'}
              </span>
              <span>
                <strong>Service area</strong>
                {viewingService.service_area || 'Zamboanga City'}
              </span>
              <span>
                <strong>Workers needed</strong>
                {viewingService.workers_required || 1} worker{(viewingService.workers_required || 1) === 1 ? '' : 's'}
              </span>
              <span>
                <strong>Visibility</strong>
                {!viewingService.is_active ? 'Hidden from clients' : (isApproved ? 'Live in marketplace' : 'Waiting for admin approval')}
              </span>
            </div>
            <div className="gateway-demo-actions">
              {Boolean(viewingService.is_active) && isApproved && (
                <Link className="button button-outline button-sm" to={`/services/${viewingService.id}`}>
                  <ExternalLink size={14} /> Open client view
                </Link>
              )}
              {Boolean(viewingService.is_active) && (
                <button type="button" className="button button-sm" onClick={() => openEditServiceForm(viewingService)}>
                  <Pencil size={14} /> Edit service
                </button>
              )}
              <button type="button" className="table-action" onClick={() => setViewingService(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {hideConfirmService && (
        <div className="gateway-demo-backdrop" role="dialog" aria-modal="true" aria-labelledby="hide-service-title" onClick={(e) => { if (e.target === e.currentTarget) setHideConfirmService(null) }}>
          <div className="gateway-demo-modal">
            <h2 id="hide-service-title">Hide this service?</h2>
            <p className="field-note">
              <strong>{hideConfirmService.title}</strong> will no longer appear to homeowners in the marketplace. Your past bookings stay safe, and you can show it again anytime from the <strong>Hidden</strong> tab.
            </p>
            <div className="gateway-demo-actions">
              <button type="button" className="button button-danger" disabled={saving} onClick={confirmHideService}>
                {saving ? 'Hiding...' : 'Yes, hide service'}
              </button>
              <button type="button" className="table-action" disabled={saving} onClick={() => setHideConfirmService(null)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

function formatInquirySubtitle(inquiry, role) {
  const parts = [
    inquiry.request_type === 'general'
      ? (role === 'gardener' ? 'Open request' : 'General request')
      : 'Direct inquiry',
    inquiry.service_title || inquiry.category_name || 'Service inquiry',
  ]
  if (role === 'client') {
    if (Number(inquiry.offer_count) > 0) {
      parts.push(`${inquiry.offer_count} offer${Number(inquiry.offer_count) === 1 ? '' : 's'}`)
    }
    if (inquiry.status === 'in_agreement') {
      parts.push('Agreement in progress')
    } else if (inquiry.status === 'provider_selected') {
      parts.push('Provider selected')
    }
  } else if (inquiry.my_quotation_id) {
    const offerStatus = formatStatusLabel(inquiry.my_quotation_status || 'sent')
    const amountLabel = inquiry.my_quotation_amount != null
      ? ` (${formatPHP(inquiry.my_quotation_amount)})`
      : ''
    parts.push(`Offer ${offerStatus}${amountLabel}`)
  }
  return parts.join(' · ')
}

function ClientDiscoveryShowcase({ defaultLocation = 'Zamboanga City' }) {
  const [services, setServices] = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [referenceLocation, setReferenceLocation] = useState(defaultLocation || 'Zamboanga City')
  const [locationInput, setLocationInput] = useState(defaultLocation || '')
  const [selectedCategoryId, setSelectedCategoryId] = useState('')
  const [sortBy, setSortBy] = useState('smart_ai')
  const [nearbyOnly, setNearbyOnly] = useState(false)
  const [minRating, setMinRating] = useState(0)
  const [goodConductOnly, setGoodConductOnly] = useState(false)
  const [aiSummary, setAiSummary] = useState('')
  const [aiSummarySource, setAiSummarySource] = useState('')
  const [loadingSummary, setLoadingSummary] = useState(false)

  useEffect(() => {
    let active = true
    servicesApi.categories()
      .then((catRes) => {
        if (!active) return
        setCategories(catRes?.categories || [])
      })
      .catch(() => {})
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    const timer = setTimeout(() => {
      if (!active) return
      setLoading(true)
      fetchSmartRecommendations({
        mode: 'services',
        location: locationInput.trim() || defaultLocation || 'Zamboanga City',
        categoryId: selectedCategoryId || undefined,
        sortBy,
        nearbyOnly,
        minRating: minRating || undefined,
        goodConductOnly,
        limit: 6,
      })
        .then((res) => {
          if (!active) return
          setServices(res?.recommendations || [])
          if (res?.referenceLocation) setReferenceLocation(res.referenceLocation)
        })
        .catch(() => {
          if (!active) return
          servicesApi.list({ categoryId: selectedCategoryId || undefined, limit: 6 }).then((fallback) => {
            if (active) setServices(fallback?.services || [])
          }).catch(() => {})
        })
        .finally(() => {
          if (active) setLoading(false)
        })
    }, 180)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [defaultLocation, locationInput, selectedCategoryId, sortBy, nearbyOnly, minRating, goodConductOnly])

  async function handleExplainTopPicks() {
    if (services.length === 0) return
    setLoadingSummary(true)
    try {
      const res = await requestRecommendationSummary({
        mode: 'services',
        referenceLocation,
        items: services.slice(0, 3).map((s) => ({
          title: s.title,
          gardenerName: s.business_name || `${s.first_name || ''} ${s.last_name || ''}`.trim(),
          matchScore: s.ai_match?.matchScore,
          price: s.indicative_price,
          reasons: s.ai_match?.reasons || [],
        })),
      })
      setAiSummary(res?.summary || '')
      setAiSummarySource(res?.source || 'smart_ranking')
    } catch {
      setAiSummary('')
    } finally {
      setLoadingSummary(false)
    }
  }

  return (
    <section className="dashboard-showcase-full" aria-label="AI recommended gardening services">
      <div className="dashboard-panel showcase-panel">
        <div className="showcase-header">
          <div>
            <p className="eyebrow" style={{ marginBottom: '6px' }}>AI smart recommendations · nearby &amp; high conduct</p>
            <h2 style={{ marginBottom: '4px' }}>Recommended gardening services near you</h2>
            <p className="field-note" style={{ margin: 0 }}>
              Ranked by Zamboanga City barangay proximity ({referenceLocation}), verified review scores, and clean service conduct. Advisory only—you always choose who to inquire or book.
            </p>
          </div>
          <div className="inline-actions showcase-header-actions">
            {services.length > 0 && (
              <button
                type="button"
                className="button button-outline button-sm"
                disabled={loadingSummary}
                onClick={handleExplainTopPicks}
              >
                <Sparkles size={14} /> {loadingSummary ? 'Summarizing...' : 'AI Explain Top Picks'}
              </button>
            )}
            <Link className="button button-outline button-sm" to="/services">
              View all services <ArrowRight size={15} />
            </Link>
          </div>
        </div>

        <div className="ai-filter-bar" role="region" aria-label="AI service filters">
          <div className="ai-filter-inputs">
            <label>
              <span className="ai-filter-label-text">Your barangay / area</span>
              <input
                list="zamboanga-barangays-client"
                maxLength="120"
                placeholder="e.g., Tetuan, Sta. Maria, Pasonanca"
                value={locationInput}
                onChange={(e) => setLocationInput(e.target.value)}
              />
              <datalist id="zamboanga-barangays-client">
                {ZAMBOANGA_BARANGAYS.map((brgy) => <option key={brgy} value={brgy} />)}
              </datalist>
            </label>
            <label>
              <span className="ai-filter-label-text">
                What do you need? <span className="label-note">(Category)</span>
              </span>
              <select
                value={selectedCategoryId}
                onChange={(e) => setSelectedCategoryId(e.target.value)}
              >
                <option value="">All gardening categories</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>{cat.name}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="ai-filter-controls">
            <div className="ai-filter-pills" role="group" aria-label="Sort recommendations">
              {[
                { key: 'smart_ai', label: 'AI Smart Match' },
                { key: 'nearby', label: 'Nearest First' },
                { key: 'top_rated', label: 'Highest Rated' },
                { key: 'best_conduct', label: 'Best Conduct' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  className={`booking-filter-pill${sortBy === opt.key ? ' is-active' : ''}`}
                  onClick={() => setSortBy(opt.key)}
                >
                  {opt.key === 'smart_ai' && <Sparkles size={13} />}
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="ai-filter-toggles">
              <label className="ai-toggle-chip">
                <input type="checkbox" checked={nearbyOnly} onChange={(e) => setNearbyOnly(e.target.checked)} />
                <span>Nearby only</span>
              </label>
              <details className="ai-filter-more">
                <summary className="ai-toggle-chip ai-filter-more-summary">More filters</summary>
                <div className="ai-filter-more-body">
                  <label className="ai-toggle-chip">
                    <input type="checkbox" checked={minRating >= 4} onChange={(e) => setMinRating(e.target.checked ? 4 : 0)} />
                    <span>4.0★+ rated</span>
                  </label>
                  <label className="ai-toggle-chip">
                    <input type="checkbox" checked={goodConductOnly} onChange={(e) => setGoodConductOnly(e.target.checked)} />
                    <span>Clean conduct only</span>
                  </label>
                </div>
              </details>
            </div>
          </div>
        </div>

        {aiSummary && (
          <div className="ai-summary-callout" role="status">
            <div className="ai-summary-head">
              <strong><Sparkles size={15} /> AI Advisory Comparison {aiSummarySource === 'gemini' ? '(Gemini)' : '(Smart Match)'}</strong>
              <button type="button" className="table-action" onClick={() => setAiSummary('')}>Dismiss</button>
            </div>
            <p style={{ whiteSpace: 'pre-line', margin: 0 }}>{aiSummary}</p>
          </div>
        )}

        {loading ? (
          <p className="field-note">Finding top-rated and nearby gardening services...</p>
        ) : services.length === 0 ? (
          <div className="botanical-empty-state">
            <EmptyGardenIllustration />
            <strong>No services match your active filters</strong>
            <p>Try turning off &ldquo;4.0★+ rated&rdquo; or &ldquo;Nearby only&rdquo;, or post an open general request with your garden photos.</p>
          </div>
        ) : (
          <div className="marketplace-card-grid dashboard-service-grid">
            {services.slice(0, 6).map((service) => {
              const providerName = service.business_name || `${service.first_name || ''} ${service.last_name || ''}`.trim()
              const ratingCount = Number(service.review_count || 0)
              const avgRating = service.average_rating != null ? Number(service.average_rating).toFixed(1) : null
              const hasPrice = service.indicative_price !== null && service.indicative_price !== undefined
              const ai = service.ai_match
              return (
                <article className="marketplace-card visual-market-card showcase-card" key={service.id}>
                  <Link className="marketplace-card-media card-media-link" to={`/services/${service.id}`} aria-label={`View ${service.title}`}>
                    {service.image_path ? (
                      <img src={servicesApi.serviceImageUrl(service.id)} alt={service.title} loading="lazy" />
                    ) : (
                      <div className="marketplace-card-placeholder" aria-hidden="true">
                        <Leaf size={22} />
                      </div>
                    )}
                    <span className="category-pill media-badge">{service.category_name || 'Gardening'}</span>
                    <span className="showcase-rating-pill" aria-label={ai ? `${ai.matchScore}% AI match` : 'Verified gardener'}>
                      {ai ? (
                        <><Sparkles size={12} /> {ai.matchScore}% Match</>
                      ) : ratingCount > 0 ? (
                        <><Star size={12} fill="currentColor" /> {avgRating} ({ratingCount})</>
                      ) : (
                        <><CheckCircle2 size={12} /> Verified</>
                      )}
                    </span>
                  </Link>
                  <div className="marketplace-card-body">
                    <div className="ai-card-badges">
                      {ai?.conduct?.cleanConduct && (
                        <span className="conduct-pill">
                          <ShieldCheck size={12} /> {ai.conduct.tierLabel}
                        </span>
                      )}
                      {ratingCount > 0 && (
                        <span className="rating-inline-pill">
                          <Star size={12} fill="currentColor" /> {avgRating} ({ratingCount})
                        </span>
                      )}
                    </div>
                    <h3><Link className="card-title-link" to={`/services/${service.id}`}>{service.title}</Link></h3>
                    <p>{service.description}</p>
                    {ai?.reasons?.length > 0 && (
                      <div className="ai-reason-chips">
                        {ai.reasons.slice(0, 3).map((reason) => (
                          <span key={reason}>{reason}</span>
                        ))}
                      </div>
                    )}
                    <div className="service-meta">
                      <Link className="showcase-provider-link" to={`/gardeners/${service.gardener_id}`}>
                        {providerName}
                        {service.years_of_experience ? ` · ${service.years_of_experience} yr exp` : ''}
                      </Link>
                      <strong className="card-price">
                        {hasPrice
                          ? `₱${Number(service.indicative_price).toLocaleString()}${service.price_unit ? ` ${service.price_unit}` : ''}`
                          : 'Quote on request'}
                      </strong>
                    </div>
                    <div className="marketplace-card-footer showcase-card-footer">
                      <span className="card-area">
                        <MapPin size={13} /> {ai?.proximity?.label || service.service_area || 'Zamboanga City'}
                      </span>
                      <div className="showcase-card-actions">
                        <Link className="button button-outline button-sm" to={`/inquiries/new?serviceId=${service.id}`}>
                          Inquire
                        </Link>
                        <Link className="button button-sm" to={`/services/${service.id}`}>
                          View &amp; Book
                        </Link>
                      </div>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}

        <div className="showcase-cta-strip">
          <div>
            <strong>Not sure which gardener to pick?</strong>
            <p>Upload a photo of your yard, get an instant estimate, and let nearby verified gardeners compete with offers.</p>
          </div>
          <div className="inline-actions">
            <Link className="button button-sm" to="/inquiries/new?type=general">
              Post a General Request <ArrowRight size={15} />
            </Link>
            <Link className="button button-outline button-sm" to="/assistant">
              <Sparkles size={15} /> Plan with AI
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}

function ClientReviewsPanel() {
  const [reviews, setReviews] = useState([])

  useEffect(() => {
    let active = true
    reviewsApi.recent(4)
      .then((res) => { if (active) setReviews(res?.reviews || []) })
      .catch(() => {})
    return () => { active = false }
  }, [])

  return (
    <section className="dashboard-panel showcase-reviews-panel">
      <div className="activity-heading">
        <div>
          <p className="eyebrow">Trusted by Zamboanga homeowners</p>
          <h2>Recent verified client reviews</h2>
        </div>
        <Link className="button button-outline button-sm" to="/services">
          Browse gardeners <ArrowRight size={14} />
        </Link>
      </div>

      {reviews.length === 0 ? (
        <div className="trust-highlights-grid">
          <div className="trust-highlight-card">
            <Award size={18} />
            <strong>Verified Local Gardeners</strong>
            <p>Every public gardener profile is approved by the administrator before listing services.</p>
          </div>
          <div className="trust-highlight-card">
            <CheckCircle2 size={18} />
            <strong>Mutual Service Agreements</strong>
            <p>Lock in scope, price, schedule, and deposit terms together before work begins.</p>
          </div>
        </div>
      ) : (
        <div className="showcase-reviews-grid">
          {reviews.map((rev) => (
            <article className="showcase-review-card" key={rev.id}>
              <div className="showcase-review-top">
                <span className="showcase-stars" aria-label={`${rev.rating} out of 5 stars`}>
                  {'★'.repeat(rev.rating)}{'☆'.repeat(5 - rev.rating)}
                </span>
                <small>{new Date(rev.created_at).toLocaleDateString()}</small>
              </div>
              <p className="showcase-review-quote">
                &ldquo;{rev.review_text || 'Great gardening work and smooth transaction!'}&rdquo;
              </p>
              <div className="showcase-review-footer">
                <div>
                  <strong>{rev.client_name}</strong>
                  <small>
                    for {rev.gardener_name}{rev.service_title ? ` · ${rev.service_title}` : ''}
                  </small>
                </div>
                <Link className="button button-outline button-sm" to={rev.service_id ? `/services/${rev.service_id}` : `/gardeners/${rev.gardener_id}`}>
                  View
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

function GardenerReviewsPanel({ userId }) {
  const [reviews, setReviews] = useState([])

  useEffect(() => {
    let active = true
    reviewsApi.gardener(userId)
      .then((revRes) => {
        if (active) setReviews(revRes?.reviews || [])
      })
      .catch(() => {})
    return () => { active = false }
  }, [userId])

  const avgRating = reviews.length > 0
    ? (reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / reviews.length).toFixed(1)
    : null

  return (
    <section className="dashboard-panel showcase-reviews-panel">
      <div className="activity-heading">
        <div>
          <p className="eyebrow">Your reputation &amp; social proof</p>
          <h2>
            Client reviews {avgRating ? `· ★ ${avgRating} (${reviews.length})` : ''}
          </h2>
        </div>
        <Link className="button button-outline button-sm" to={`/gardeners/${userId}`}>
          Public profile <ArrowRight size={14} />
        </Link>
      </div>
      {reviews.length === 0 ? (
        <p className="form-note" style={{ margin: 0 }}>
          No client reviews yet. Once you complete a paid booking and close the Transaction Completion Agreement, your client&apos;s rating and testimonial will appear here and boost your AI recommendation rank.
        </p>
      ) : (
        <div className="showcase-reviews-grid">
          {reviews.slice(0, 4).map((rev) => (
            <article className="showcase-review-card" key={rev.id}>
              <div className="showcase-review-top">
                <span className="showcase-stars" aria-label={`${rev.rating} out of 5 stars`}>
                  {'★'.repeat(rev.rating)}{'☆'.repeat(5 - rev.rating)}
                </span>
                <small>{new Date(rev.created_at).toLocaleDateString()}</small>
              </div>
              <p className="showcase-review-quote">
                &ldquo;{rev.review_text || 'Rated 5 stars by client.'}&rdquo;
              </p>
              <div className="showcase-review-footer">
                <strong>{rev.client_name}</strong>
                <small>Verified completed booking</small>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

function GardenerOpportunityShowcase({ isApproved, defaultArea = 'Zamboanga City' }) {
  const [openRequests, setOpenRequests] = useState([])
  const [categories, setCategories] = useState([])
  const [selectedCategoryId, setSelectedCategoryId] = useState('')
  const [loading, setLoading] = useState(true)
  const [areaInput, setAreaInput] = useState(defaultArea || '')
  const [sortBy, setSortBy] = useState('smart_ai')
  const [nearbyOnly, setNearbyOnly] = useState(false)
  const [goodConductOnly, setGoodConductOnly] = useState(false)

  useEffect(() => {
    let active = true
    servicesApi.categories()
      .then((catRes) => { if (active) setCategories(catRes?.categories || []) })
      .catch(() => {})
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!isApproved) {
      return undefined
    }
    let active = true
    const timer = setTimeout(() => {
      if (!active) return
      setLoading(true)
      fetchSmartRecommendations({
        mode: 'leads',
        location: areaInput.trim() || defaultArea || 'Zamboanga City',
        categoryId: selectedCategoryId || undefined,
        sortBy,
        nearbyOnly,
        goodConductOnly,
        limit: 3,
      })
        .then((res) => {
          if (active) setOpenRequests(res?.recommendations || [])
        })
        .catch(() => {
          if (!active) return
          inquiriesApi.listOpen({ categoryId: selectedCategoryId || undefined }).then((fallback) => {
            if (active) setOpenRequests((fallback?.requests || fallback?.inquiries || []).slice(0, 3))
          }).catch(() => {})
        })
        .finally(() => {
          if (active) setLoading(false)
        })
    }, 180)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [isApproved, defaultArea, areaInput, selectedCategoryId, sortBy, nearbyOnly, goodConductOnly])

  return (
    <section className="dashboard-showcase-full" aria-label="AI filtered open client leads">
      <div className="dashboard-panel showcase-panel">
        <div className="showcase-header">
          <div>
            <p className="eyebrow" style={{ marginBottom: '6px' }}>AI nearby client lead matching</p>
            <h2 style={{ marginBottom: '4px' }}>Open client service requests near your area</h2>
            <p className="field-note" style={{ margin: 0 }}>
              Top nearby client leads ranked by proximity, matching services, and low competition.
            </p>
          </div>
          <Link className="button button-outline button-sm" to="/inquiries?tab=open">
            Open full requests board <ArrowRight size={15} />
          </Link>
        </div>

        {isApproved && (
          <div className="ai-filter-bar ai-filter-bar-compact" role="region" aria-label="AI open lead filters">
            <div className="ai-filter-controls">
              <div className="ai-filter-pills" role="group" aria-label="Sort client leads">
                {[
                  { key: 'smart_ai', label: 'AI Best Lead' },
                  { key: 'nearby', label: 'Nearest First' },
                  { key: 'category_match', label: 'My Services' },
                  { key: 'low_competition', label: 'Low Competition' },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    className={`booking-filter-pill${sortBy === opt.key ? ' is-active' : ''}`}
                    onClick={() => setSortBy(opt.key)}
                  >
                    {opt.key === 'smart_ai' && <Sparkles size={13} />}
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="ai-filter-toggles">
                <select
                  className="ai-filter-inline-select"
                  aria-label="Filter open leads by category"
                  value={selectedCategoryId}
                  onChange={(e) => setSelectedCategoryId(e.target.value)}
                >
                  <option value="">All categories</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                  ))}
                </select>
                <input
                  className="ai-filter-inline-input"
                  list="zamboanga-barangays-gardener"
                  aria-label="Filter near barangay or service area"
                  maxLength="120"
                  placeholder="Area (e.g., Tetuan)"
                  value={areaInput}
                  onChange={(e) => setAreaInput(e.target.value)}
                />
                <datalist id="zamboanga-barangays-gardener">
                  {ZAMBOANGA_BARANGAYS.map((brgy) => <option key={brgy} value={brgy} />)}
                </datalist>
                <label className="ai-toggle-chip">
                  <input type="checkbox" checked={nearbyOnly} onChange={(e) => setNearbyOnly(e.target.checked)} />
                  <span>Nearby only</span>
                </label>
                <label className="ai-toggle-chip">
                  <input type="checkbox" checked={goodConductOnly} onChange={(e) => setGoodConductOnly(e.target.checked)} />
                  <span>Clean record</span>
                </label>
              </div>
            </div>
          </div>
        )}

        {!isApproved ? (
          <div className="empty-state">
            Your gardener account is awaiting administrator approval. Once approved, AI-matched nearby client requests in Zamboanga City will appear right here so you can submit offers.
          </div>
        ) : loading ? (
          <p className="field-note">Scanning open client requests near your service area...</p>
        ) : openRequests.length === 0 ? (
          <div className="botanical-empty-state">
            <EmptyGardenIllustration />
            <strong>No open requests match right now</strong>
            <p>Try turning off &ldquo;Nearby only&rdquo; or clearing the area filter.</p>
          </div>
        ) : (
          <div className="marketplace-card-grid dashboard-service-grid">
            {openRequests.map((req) => {
              const firstImg = req.images?.[0]
              const estRange = formatEstimateRange(req.estimated_min_amount, req.estimated_max_amount)
              const hasMyOffer = Boolean(req.my_quotation_id)
              const ai = req.ai_match
              return (
                <article className="marketplace-card visual-market-card showcase-card" key={req.id}>
                  <Link className="marketplace-card-media card-media-link" to={`/inquiries/${req.id}`} aria-label={`View ${req.subject}`}>
                    {firstImg ? (
                      <img src={getRequestImageUrl(firstImg.id)} alt={req.subject} loading="lazy" />
                    ) : (
                      <div className="marketplace-card-placeholder" aria-hidden="true">
                        <Briefcase size={20} />
                      </div>
                    )}
                    <span className="category-pill media-badge">{req.category_name || 'General request'}</span>
                    <span className="showcase-rating-pill">
                      {ai ? <><Sparkles size={12} /> {ai.matchScore}% Fit</> : (hasMyOffer ? 'Offer Sent' : 'Open Lead')}
                    </span>
                  </Link>
                  <div className="marketplace-card-body">
                    <div className="ai-card-badges">
                      {ai?.clientConductLabel && (
                        <span className="conduct-pill">
                          <ShieldCheck size={12} /> {ai.clientConductLabel}
                        </span>
                      )}
                      {hasMyOffer && <span className="inquiry-status status-accepted">Offer Sent</span>}
                    </div>
                    <h3><Link className="card-title-link" to={`/inquiries/${req.id}`}>{req.subject}</Link></h3>
                    <p>{req.ai_summary || req.description}</p>
                    {ai?.reasons?.length > 0 && (
                      <div className="ai-reason-chips">
                        {ai.reasons.slice(0, 3).map((reason) => (
                          <span key={reason}>{reason}</span>
                        ))}
                      </div>
                    )}
                    <div className="service-meta">
                      <span>
                        {req.client_first_name || 'Client'}
                        {req.area_sqm ? ` · ${Number(req.area_sqm)} m²` : ''}
                      </span>
                      <strong className="card-price">
                        {estRange ? `Est. ${estRange}` : 'Send quote'}
                      </strong>
                    </div>
                    <div className="marketplace-card-footer showcase-card-footer">
                      <span className="card-area">
                        <MapPin size={13} /> {ai?.proximity?.label || req.location || 'Zamboanga City'}
                      </span>
                      <Link className="button button-sm" to={`/inquiries/${req.id}`}>
                        {hasMyOffer ? 'Manage Offer' : 'Send Offer'} <ArrowRight size={14} />
                      </Link>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}

function DashboardActivity({ role }) {
  const [inquiries, setInquiries] = useState([])
  const [allBookings, setAllBookings] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([inquiriesApi.list(), bookingsApi.list()])
      .then(([inquiryData, bookingData]) => {
        setInquiries(inquiryData.inquiries.slice(0, 5))
        setAllBookings(bookingData.bookings || [])
      })
      .catch((loadError) => setError(loadError.message))
  }, [])

  const bookings = allBookings.slice(0, 5)
  const gardenerEarnings = useMemo(() => {
    if (role !== 'gardener') return null
    const activeNonCancelled = allBookings.filter((b) => b.status !== 'cancelled' && b.status !== 'declined')
    const verifiedPaid = activeNonCancelled.reduce((sum, b) => sum + Number(b.amount_paid || 0), 0)
    const pendingBalance = activeNonCancelled.reduce((sum, b) => sum + Math.max(0, Number(b.remaining_balance ?? (Number(b.agreed_amount || 0) - Number(b.amount_paid || 0)))), 0)
    const awaitingPaymentCount = activeNonCancelled.filter((b) => b.payment_status !== 'fully_paid').length
    return { verifiedPaid, pendingBalance, awaitingPaymentCount, totalJobs: activeNonCancelled.length }
  }, [allBookings, role])

  const offersWaitingCount = role === 'client'
    ? inquiries.filter((inq) => Number(inq.offer_count || 0) > 0 && ['open', 'responded', 'provider_selected', 'in_agreement'].includes(inq.status)).length
    : inquiries.filter((inq) => inq.status === 'open' && !inq.my_quotation_id).length

  return (
    <section className="dashboard-activity">
      <div className="dashboard-panel">
        <div className="activity-heading">
          <div>
            <p className="eyebrow">{role === 'gardener' ? 'Direct inquiries & submitted offers' : 'Incoming offers & requests'}</p>
            <h2>{role === 'gardener' ? 'Client inquiries & offers.' : 'Your offers & service requests.'}</h2>
          </div>
          <div className="inline-actions">
            {role === 'gardener' && (
              <Link className="button button-outline button-sm" to="/inquiries?tab=open">Open board</Link>
            )}
            <Link className="button button-outline button-sm" to="/inquiries">View all</Link>
          </div>
        </div>
        {offersWaitingCount > 0 && (
          <div className="dashboard-highlight-pill">
            {role === 'client'
              ? `You have ${offersWaitingCount} active request${offersWaitingCount === 1 ? '' : 's'} with gardener offers ready to compare!`
              : `${offersWaitingCount} direct client inquir${offersWaitingCount === 1 ? 'y is' : 'ies are'} waiting for your response!`}
          </div>
        )}
        {error && <div className="form-error" role="alert">{error}</div>}
        {!error && inquiries.length === 0 && (
          <p className="form-note">
            {role === 'gardener'
              ? 'No direct inquiries or submitted offers yet. Send an offer on an open client request above to get started.'
              : 'No service requests yet. Click "View & Book" on any featured service above or post a general request.'}
          </p>
        )}
        {inquiries.map((inquiry) => (
          <Link className="activity-row" to={`/inquiries/${inquiry.id}`} key={inquiry.id}>
            <span>
              <strong>{inquiry.subject}</strong>
              <small>{formatInquirySubtitle(inquiry, role)}</small>
            </span>
            <span className={getStatusBadgeClass(inquiry.status)}>
              {formatStatusLabel(inquiry.status)}
            </span>
          </Link>
        ))}
      </div>
      <div className="dashboard-panel">
        <div className="activity-heading">
          <div>
            <p className="eyebrow">Schedule &amp; payments</p>
            <h2>{role === 'gardener' ? 'Reservations & bookings.' : 'Your reservations & bookings.'}</h2>
          </div>
          <Link className="button button-outline button-sm" to="/bookings">View all</Link>
        </div>
        {gardenerEarnings && gardenerEarnings.totalJobs > 0 && (
          <div className="earnings-snapshot-strip" aria-label="Earnings and payments snapshot">
            <div>
              <small>Verified paid</small>
              <strong>{formatPHP(gardenerEarnings.verifiedPaid)}</strong>
            </div>
            <div>
              <small>Pending balance</small>
              <strong>{formatPHP(gardenerEarnings.pendingBalance)}</strong>
            </div>
            <div>
              <small>Awaiting payment</small>
              <strong>{gardenerEarnings.awaitingPaymentCount} job{gardenerEarnings.awaitingPaymentCount === 1 ? '' : 's'}</strong>
            </div>
          </div>
        )}
        {!error && bookings.length === 0 && (
          <p className="form-note">
            No reservations or bookings yet. Reservations are created automatically when both parties approve a mutual service agreement.
          </p>
        )}
        {bookings.map((booking) => {
          const badgeKey = booking.transaction_status === 'closed'
            ? 'closed'
            : booking.transaction_status === 'pending_closure'
              ? 'pending_closure'
              : (booking.status === 'completed' || booking.status === 'cancelled'
                ? booking.status
                : (booking.booking_stage || 'reserved'))
          const badgeLabel = booking.transaction_status === 'closed'
            ? 'Transaction Closed'
            : formatStatusLabel(badgeKey)
          return (
            <Link className="activity-row" to={`/bookings/${booking.id}`} key={booking.id}>
              <span>
                <strong>{booking.service_title || 'Gardening service'}</strong>
                <small>
                  <CalendarDays size={12} style={{ verticalAlign: 'text-bottom', marginRight: '4px' }} />
                  {[
                    role === 'gardener' ? booking.client_name : booking.gardener_name,
                    booking.scheduled_start ? new Date(booking.scheduled_start).toLocaleDateString() : 'Schedule TBD',
                    formatStatusLabel(booking.payment_status),
                    Number(booking.pending_reschedule_count) > 0 ? 'Reschedule Pending' : null,
                  ].filter(Boolean).join(' · ')}
                </small>
              </span>
              <span className={getStatusBadgeClass(badgeKey)}>
                {badgeLabel}
              </span>
            </Link>
          )
        })}
      </div>
    </section>
  )
}

function OnboardingGuide({ role, form, counts }) {
  const isClient = role === 'client'
  const profileReady = Boolean(
    form.phone && (isClient ? (form.address || form.city) : (form.serviceArea || form.city))
  )
  const hasRequests = Number(counts.inquiries || 0) > 0
  const hasBookings = Number(counts.bookings || 0) > 0
  const hasServices = Number(counts.services || 0) > 0

  const flow = isClient
    ? [
      { num: 1, title: 'Send a request', text: 'Post a general request or a direct inquiry, with photos.' },
      { num: 2, title: 'Compare offers', text: 'Approved gardeners send their price and proposed scope.' },
      { num: 3, title: 'Agree together', text: 'Both approve the same scope, price, and schedule.' },
      { num: 4, title: 'Get booked', text: 'A booking is created only after both approve.' },
    ]
    : [
      { num: 1, title: 'Find requests', text: 'Browse open requests or reply to direct inquiries.' },
      { num: 2, title: 'Send an offer', text: 'Share your price, scope, and availability.' },
      { num: 3, title: 'Agree together', text: 'Both approve the same scope, price, and schedule.' },
      { num: 4, title: 'Get booked', text: 'A booking is created only after both approve.' },
    ]

  const checklist = isClient
    ? [
      { label: 'Complete your profile', to: '/dashboard?tab=profile', cta: 'Set up', done: profileReady },
      { label: 'Send your first request or inquiry', to: '/services', cta: 'Start', done: hasRequests },
      { label: 'Confirm your first booking', to: '/bookings', cta: 'View', done: hasBookings },
    ]
    : [
      { label: 'Complete your provider profile', to: '/dashboard?tab=profile', cta: 'Set up', done: profileReady },
      { label: 'Get approved and list a service', to: '/dashboard?tab=services', cta: 'Manage', done: Boolean(form.is_approved) && hasServices },
      { label: 'Respond to a request or send an offer', to: '/inquiries?tab=open', cta: 'Find work', done: hasRequests },
      { label: 'Get your first booking', to: '/bookings', cta: 'View', done: hasBookings },
    ]

  const completedSteps = checklist.filter((item) => item.done).length
  const allComplete = completedSteps === checklist.length

  if (allComplete) {
    return (
      <details className="workspace-onboarding-panel workspace-onboarding-compact">
        <summary className="workspace-onboarding-summary">
          <span className="workspace-onboarding-summary-copy">
            <span className="workspace-onboarding-marker is-done-inline" aria-hidden="true">✓</span>
            <strong>You&apos;re all set</strong>
            <span className="field-note">All {checklist.length} onboarding steps complete — click to review workflow guide</span>
          </span>
          <span className="workspace-onboarding-progress">
            {completedSteps} of {checklist.length} complete
          </span>
        </summary>
        <div className="how-it-works-body" style={{ paddingTop: '14px' }}>
          <p>
            {isClient
              ? 'HugaTiera connects you with gardeners in Zamboanga City. Here is the whole journey — an inquiry or offer is never a booking on its own.'
              : 'Here is how work reaches you on HugaTiera — a client request or offer is never a booking on its own.'}
          </p>
          <ol className="booking-stepper" aria-label="How HugaTiera works">
            {flow.map((step) => (
              <li className="booking-step" key={step.num}>
                <span className="booking-step-num" aria-hidden="true">{step.num}</span>
                <span className="booking-step-copy">
                  <strong>{step.title}</strong>
                  <small>{step.text}</small>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </details>
    )
  }

  return (
    <section className="workspace-onboarding-panel" aria-labelledby="workspace-onboarding-title">
      <div className="workspace-onboarding-heading">
        <div>
          <p className="eyebrow">Getting started</p>
          <h2 id="workspace-onboarding-title">Your next steps</h2>
        </div>
        <span className="workspace-onboarding-progress">
          {completedSteps} of {checklist.length} complete
        </span>
      </div>
      <ul className="onboarding-checklist workspace-onboarding-list" aria-label="Getting started checklist">
        {checklist.map((item, index) => (
          <li className={`workspace-onboarding-item${item.done ? ' is-done' : ''}`} key={item.label}>
            <div className="workspace-onboarding-item-top">
              <span className="workspace-onboarding-marker" aria-hidden="true">{item.done ? '✓' : index + 1}</span>
              <span className="workspace-onboarding-status">{item.done ? 'Complete' : 'To do'}</span>
            </div>
            <strong className="workspace-onboarding-label">{item.label}</strong>
            {!item.done && <Link className="workspace-onboarding-action" to={item.to}>{item.cta}</Link>}
          </li>
        ))}
      </ul>
      <details className="how-it-works-guide workspace-workflow-guide">
        <summary>How the request-to-booking flow works</summary>
        <div className="how-it-works-body">
          <p>
            {isClient
              ? 'HugaTiera connects you with gardeners in Zamboanga City. Here is the whole journey — an inquiry or offer is never a booking on its own.'
              : 'Here is how work reaches you on HugaTiera — a client request or offer is never a booking on its own.'}
          </p>
          <ol className="booking-stepper" aria-label="How HugaTiera works">
            {flow.map((step) => (
              <li className="booking-step" key={step.num}>
                <span className="booking-step-num" aria-hidden="true">{step.num}</span>
                <span className="booking-step-copy">
                  <strong>{step.title}</strong>
                  <small>{step.text}</small>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </details>
    </section>
  )
}

function UserDashboard({ user, profileData, loading = false, onSaved, activeTab }) {
  const { switchRole, enableDualRole } = useAuth()
  const [roleBusy, setRoleBusy] = useState(false)
  const [switchingTargetRole, setSwitchingTargetRole] = useState('')
  const [roleNotice, setRoleNotice] = useState('')
  const [roleError, setRoleError] = useState('')
  const role = user.role
  const roleLabel = role === 'gardener' ? 'Gardener' : 'Client'
  const counts = profileData.counts || {}
  const form = profileData.form || initialProfile
  const isProfileView = activeTab === 'profile'
  const fullPersonName = formatUserFullName({
    firstName: form.firstName || user.firstName,
    middleName: form.middleName ?? user.middleName,
    lastName: form.lastName || user.lastName,
  })
  const displayName = role === 'gardener' ? (form.businessName || fullPersonName) : fullPersonName
  const summaryAge = calculateAgeFromDob(form.dateOfBirth || user.dateOfBirth)

  if (role === 'client' && !isProfileView && !switchingTargetRole) {
    return <Navigate to="/services" replace />
  }

  async function handleQuickSwitchRole() {
    if (!user.isDualRole || roleBusy) return
    const nextRole = role === 'client' ? 'gardener' : 'client'
    setRoleBusy(true); setSwitchingTargetRole(nextRole); setRoleError(''); setRoleNotice('')
    try {
      await Promise.all([
        switchRole(nextRole),
        new Promise((resolve) => setTimeout(resolve, 480)),
      ])
      setRoleNotice(`Switched workspace to ${nextRole === 'gardener' ? 'Gardener' : 'Client'} Mode.`)
    } catch (err) {
      setRoleError(err.message)
    } finally {
      setRoleBusy(false)
      setSwitchingTargetRole('')
    }
  }

  async function handleEnableDualRole() {
    if (roleBusy) return
    setRoleBusy(true); setRoleError(''); setRoleNotice('')
    try {
      await enableDualRole({
        address: form.address || '',
        city: form.city || 'Zamboanga City',
        businessName: form.businessName || '',
        serviceArea: form.serviceArea || 'Zamboanga City',
      })
      setRoleNotice('Dual Role enabled! You can now switch anytime between Client Mode and Gardener Mode.')
    } catch (err) {
      setRoleError(err.message)
    } finally {
      setRoleBusy(false)
    }
  }

  return (
    <main className="dashboard-page member-workspace" data-workspace={role}>
      <AppSidebar />
      <section className="container dashboard-content">
        {switchingTargetRole && (
          <div className="workspace-switch-overlay" role="status" aria-live="polite">
            <div className="workspace-switch-card">
              <div className="auth-login-badge" aria-hidden="true">
                <ArrowLeftRight size={24} />
              </div>
              <h2>
                Switching to {switchingTargetRole === 'gardener' ? 'Gardener' : 'Client'} Mode
              </h2>
              <p className="muted">Updating your HugaTiera workspace...</p>
              <div className="auth-login-progress" aria-hidden="true">
                <span />
              </div>
            </div>
          </div>
        )}
        <div className="dashboard-hero-row">
          <div>
            <h1>{isProfileView ? 'Profile & settings.' : activeTab === 'calendar' ? 'Schedule.' : activeTab === 'services' ? 'My services.' : activeTab === 'portfolio' ? 'Portfolio.' : activeTab === 'clerks' ? 'My Staff.' : `Welcome, ${user.firstName}.`}</h1>
            <p className="dashboard-lead" style={{ marginBottom: 0 }}>
              {isProfileView
                ? 'Review and update your contact details and public profile information.'
                : activeTab === 'services'
                  ? 'View, add, and update the gardening services you offer.'
                  : activeTab === 'calendar'
                    ? 'Review upcoming jobs, manage working hours, and block days off.'
                  : activeTab === 'portfolio'
                    ? 'Showcase photos of your finished garden projects to build client trust.'
                    : activeTab === 'clerks'
                      ? 'Add or remove trusted staff members who help manage your schedule, services, and payment checks.'
                      : role === 'gardener'
                        ? 'Manage open client requests, submitted offers, mutual agreements, and bookings.'
                        : 'Track your service requests, compare provider offers, review mutual agreements, and manage upcoming bookings.'}
            </p>
          </div>
          {activeTab === 'overview' && (
            <div className="inline-actions dashboard-hero-actions">
              {role === 'client' ? (
                <>
                  <Link className="button" to="/services">Explore services</Link>
                  <Link className="button button-outline" to="/inquiries/new?type=general">Post general request</Link>
                  <Link className="button button-outline" to="/assistant"><Sparkles size={15} /> AI Garden Assistant</Link>
                </>
              ) : (
                <>
                  <Link className="button" to="/inquiries?tab=open">Browse open requests</Link>
                  <Link className="button button-outline" to="/dashboard?tab=services">My services</Link>
                </>
              )}
            </div>
          )}
        </div>
        {roleError && <div className="form-error" role="alert" style={{ marginBottom: '12px' }}>{roleError}</div>}
        {roleNotice && <TransientSuccess key={roleNotice} message={roleNotice} onDismiss={() => setRoleNotice('')} style={{ marginBottom: '12px' }} />}

        {activeTab === 'overview' && !loading && (
          <>
            <div className="botanical-hero-banner">
              <div>
                <p className="eyebrow">Zamboanga City · {roleLabel} Workspace</p>
                <h2>{role === 'gardener' ? 'Grow your local gardening business.' : 'Your garden companion is ready.'}</h2>
                <p>
                  {role === 'gardener'
                    ? 'Review open client leads, manage your working schedule, and confirm mutual service agreements.'
                    : 'Compare offers from verified local gardeners, get AI garden ideas, and track every booking.'}
                </p>
                <div className="botanical-hero-meta">
                  <div className="botanical-hero-meta-item">
                    <strong>{counts.inquiries ?? 0}</strong>
                    <span>Requests</span>
                  </div>
                  <div className="botanical-hero-meta-item">
                    <strong>{counts.bookings ?? 0}</strong>
                    <span>Bookings</span>
                  </div>
                  <div className="botanical-hero-meta-item">
                    <strong>{role === 'gardener' ? (counts.services ?? 0) : (counts.unread_notifications ?? 0)}</strong>
                    <span>{role === 'gardener' ? 'Services' : 'Alerts'}</span>
                  </div>
                </div>
              </div>
              <div className="botanical-hero-art">
                {role === 'gardener' ? <GardenerCareIllustration /> : <GardenPlanningIllustration />}
              </div>
            </div>

            <div className="botanical-feature-tiles">
              {role === 'client' ? (
                <>
                  <Link className="botanical-tile is-sage" to="/services">
                    <div className="botanical-tile-copy">
                      <strong>Browse Gardeners</strong>
                      <span>Find verified services in Zamboanga City</span>
                    </div>
                    <span className="botanical-tile-icon"><Leaf size={22} /></span>
                  </Link>
                  <Link className="botanical-tile is-orange" to="/assistant">
                    <div className="botanical-tile-copy">
                      <strong>AI Garden Assistant</strong>
                      <span>Plan layouts, plants &amp; care tips</span>
                    </div>
                    <span className="botanical-tile-icon"><Sparkles size={22} /></span>
                  </Link>
                </>
              ) : (
                <>
                  <Link className="botanical-tile is-sage" to="/inquiries?tab=open">
                    <div className="botanical-tile-copy">
                      <strong>Open Client Requests</strong>
                      <span>Send offers on nearby garden leads</span>
                    </div>
                    <span className="botanical-tile-icon"><Briefcase size={22} /></span>
                  </Link>
                  <Link className="botanical-tile is-orange" to="/dashboard?tab=services">
                    <div className="botanical-tile-copy">
                      <strong>Manage My Services</strong>
                      <span>Update listings, pricing &amp; portfolio</span>
                    </div>
                    <span className="botanical-tile-icon"><Leaf size={22} /></span>
                  </Link>
                </>
              )}
            </div>
          </>
        )}

        {loading && (isProfileView || activeTab === 'overview') ? (
          <div className="dashboard-panel skeleton-stack" aria-busy="true" role="status" aria-label="Loading dashboard details">
            <div className="skeleton-line" />
            <div className="skeleton-line short" />
            <div className="skeleton-line" />
          </div>
        ) : isProfileView ? (
          <>
            {role === 'gardener' && (
              <div className={`gardener-approval-status${form.is_approved ? ' is-approved' : ''}`} role="status">
                <strong>{form.is_approved ? 'Profile approved' : 'Approval pending'}</strong>
                <span>
                  {form.is_approved
                    ? 'Your active services are visible publicly.'
                    : 'Your active services stay hidden until approval.'}
                </span>
              </div>
            )}
            <section className="dashboard-panel dual-role-card" style={{ marginBottom: '20px' }}>
              <div className="activity-heading">
                <div>
                  <p className="eyebrow">Account capabilities</p>
                  <h2>{user.isDualRole ? 'Dual Role Active (Client & Gardener)' : 'Use HugaTiera as Both Client & Gardener'}</h2>
                </div>
                {user.isDualRole ? (
                  <button
                    className="button"
                    type="button"
                    disabled={roleBusy}
                    onClick={handleQuickSwitchRole}
                  >
                    <ArrowLeftRight size={15} />
                    {roleBusy ? 'Switching...' : `Switch to ${role === 'client' ? 'Gardener' : 'Client'} Mode`}
                  </button>
                ) : (
                  <button
                    className="button"
                    type="button"
                    disabled={roleBusy}
                    onClick={handleEnableDualRole}
                  >
                    <UserPlus size={15} />
                    {roleBusy ? 'Enabling...' : 'Enable Dual Role'}
                  </button>
                )}
              </div>
              <p className="field-note" style={{ margin: 0 }}>
                {user.isDualRole
                  ? `You are currently in ${roleLabel} Mode. Switch modes anytime here in Profile. Your approved gardener services remain visible publicly even while browsing in Client Mode, and self-booking your own service is automatically prevented.`
                  : role === 'gardener'
                    ? 'Want to also hire other gardeners for your own yard on this same account? Enable Dual Role to switch between Gardener and Client modes here in Profile anytime.'
                    : 'Want to also offer gardening services on this same account? Enable Dual Role to switch between Client and Gardener modes here in Profile anytime (new gardener profiles require administrator approval before appearing publicly).'}
              </p>
            </section>
            <section className="dashboard-panel profile-settings-panel">
              <div className="activity-heading">
                <div>
                  <p className="eyebrow">Your profile</p>
                  <h2>Update your {roleLabel.toLowerCase()} information.</h2>
                </div>
                <Link className="text-link" to="/dashboard">Back to overview</Link>
              </div>
              <ProfileForm key={`${form.id || user.id}-${form.email || ''}-${form.businessName || ''}`} role={role} profile={form} userId={user.id} onSaved={onSaved} />
            </section>
          </>
        ) : role === 'gardener' && activeTab === 'calendar' ? (
          <GardenerScheduleCalendar
            standalone
            profileForm={form}
            onUnavailableDatesChange={(nextDates) => onSaved({ profile: { ...form, unavailableDates: nextDates } })}
          />
        ) : role === 'gardener' && activeTab === 'clerks' ? (
          <GardenerClerksPanel />
        ) : role === 'gardener' && (activeTab === 'services' || activeTab === 'portfolio') ? (
          <GardenerTools isApproved={form.is_approved} section={activeTab} />
        ) : (
          <>
            <OnboardingGuide role={role} form={form} counts={counts} />
            <Stats role={role} counts={counts} />
            {role === 'gardener' && (
              <GardenerScheduleCalendar
                profileForm={form}
                onUnavailableDatesChange={(nextDates) => onSaved({ profile: { ...form, unavailableDates: nextDates } })}
              />
            )}
            {role === 'client' ? (
              <ClientDiscoveryShowcase defaultLocation={[form.address, form.city].filter(Boolean).join(', ') || 'Zamboanga City'} />
            ) : (
              <GardenerOpportunityShowcase
                isApproved={Boolean(form.is_approved)}
                defaultArea={form.serviceArea || 'Zamboanga City'}
              />
            )}
            <DashboardActivity role={role} />
            <div className="dashboard-activity dashboard-bottom-pair">
              {role === 'client' ? (
                <ClientReviewsPanel />
              ) : (
                <GardenerReviewsPanel userId={user.id} />
              )}
              <aside className="dashboard-panel profile-summary-card">
                <div className="activity-heading">
                  <div>
                    <p className="eyebrow">Account &amp; profile</p>
                    <h2>{displayName || 'Your profile'}</h2>
                  </div>
                  <Link className="button button-outline button-sm" to="/dashboard?tab=profile">
                    <Pencil size={14} /> Edit profile
                  </Link>
                </div>
                <dl className="profile-summary-list">
                  <div>
                    <dt>Email</dt>
                    <dd>{form.email || user.email}</dd>
                  </div>
                  <div>
                    <dt>Mobile</dt>
                    <dd>{form.phone || 'Not set'}</dd>
                  </div>
                  <div>
                    <dt>Birthday / Age</dt>
                    <dd>
                      {form.dateOfBirth
                        ? `${form.dateOfBirth}${summaryAge !== null ? ` (${summaryAge} yrs old)` : ''}`
                        : 'Not set'}
                    </dd>
                  </div>
                  {role === 'client' ? (
                    <div>
                      <dt>Location</dt>
                      <dd>{[form.address, form.city].filter(Boolean).join(', ') || 'Zamboanga City'}</dd>
                    </div>
                  ) : (
                    <>
                      <div>
                        <dt>Service area</dt>
                        <dd>{form.serviceArea || 'Zamboanga City'}</dd>
                      </div>
                      <div>
                        <dt>Experience</dt>
                        <dd>{form.yearsOfExperience !== '' && form.yearsOfExperience !== null ? `${form.yearsOfExperience} yr(s)` : 'Not set'}</dd>
                      </div>
                      <div>
                        <dt>Working schedule</dt>
                        <dd>{formatWorkingDaysLabel(form.workingDays)} · {form.workStartTime || '08:00'}–{form.workEndTime || '17:00'}</dd>
                      </div>
                      <div>
                        <dt>Jobs at once</dt>
                        <dd>{Number(form.maxConcurrentJobs) > 1 ? `Up to ${form.maxConcurrentJobs} jobs at once` : 'Solo (1 job at a time)'}</dd>
                      </div>
                    </>
                  )}
                </dl>
              </aside>
            </div>
          </>
        )}
      </section>
    </main>
  )
}

function AdminDashboard({ summary, summaryLoading = false, onStatusChange, onUserCreated, onUserUpdated, onUserDeleted, activeTab }) {
  const counts = summary.counts || {}
  const [adminLoading, setAdminLoading] = useState(true)
  const [analytics, setAnalytics] = useState(null)
  const [categories, setCategories] = useState([])
  const [pricingAddons, setPricingAddons] = useState([])
  const [addonForm, setAddonForm] = useState({
    name: '',
    itemType: 'plant',
    unit: 'per plant',
    unitPriceMin: '',
    unitPriceMax: '',
    description: '',
  })
  const [editingCategoryRate, setEditingCategoryRate] = useState(null)
  const [editingAddon, setEditingAddon] = useState(null)
  const [pricingSaving, setPricingSaving] = useState(false)
  const [services, setServices] = useState([])
  const [editingService, setEditingService] = useState(null)
  const [serviceSaving, setServiceSaving] = useState(false)
  const [pendingGardeners, setPendingGardeners] = useState([])
  const [activity, setActivity] = useState({ inquiries: [], bookings: [] })
  const [activitySearch, setActivitySearch] = useState('')
  const [cancelTarget, setCancelTarget] = useState(null)
  const [cancelReason, setCancelReason] = useState('')
  const [cancelBusy, setCancelBusy] = useState(false)
  const [reports, setReports] = useState([])
  const [reviews, setReviews] = useState([])
  const [clerkAssignments, setClerkAssignments] = useState([])
  const [clerkAssignForm, setClerkAssignForm] = useState({ clerkId: '', gardenerId: '', notes: '' })
  const [clerkAssignBusy, setClerkAssignBusy] = useState(false)
  const [categoryForm, setCategoryForm] = useState({ name: '', description: '' })
  const [createAccountOpen, setCreateAccountOpen] = useState(false)
  const [createAccountForm, setCreateAccountForm] = useState({
    firstName: '',
    middleName: '',
    lastName: '',
    email: '',
    password: '',
    phone: '',
    role: 'client',
    businessName: '',
    serviceArea: 'Zamboanga City',
    isApproved: true,
    isActive: true,
  })
  const [editingAccount, setEditingAccount] = useState(null)
  const [deleteAccountTarget, setDeleteAccountTarget] = useState(null)
  const [confirmDeleteItem, setConfirmDeleteItem] = useState(null)
  const [accountSaving, setAccountSaving] = useState(false)
  const [adminError, setAdminError] = useState('')
  const [adminMessage, setAdminMessage] = useState('')
  const [approvalInProgress, setApprovalInProgress] = useState(null)
  const [approvalModal, setApprovalModal] = useState(null)
  const [approvalReason, setApprovalReason] = useState('')
  const [reportFilter, setReportFilter] = useState('all')
  const [accountSearch, setAccountSearch] = useState('')
  const [accountRoleFilter, setAccountRoleFilter] = useState('all')
  const [accountStatusFilter, setAccountStatusFilter] = useState('all')
  const [accountPage, setAccountPage] = useState(1)

  async function submitCreateAccount(event) {
    event.preventDefault()
    setAccountSaving(true); setAdminError(''); setAdminMessage('')
    try {
      const result = await profileApi.adminCreateUser(createAccountForm)
      if (result?.user && onUserCreated) onUserCreated(result.user)
      setCreateAccountForm({
        firstName: '',
        middleName: '',
        lastName: '',
        email: '',
        password: '',
        phone: '',
        role: 'client',
        businessName: '',
        serviceArea: 'Zamboanga City',
        isApproved: true,
        isActive: true,
      })
      setCreateAccountOpen(false)
      setAdminMessage(`Account created for ${result?.user?.email || 'new user'}.`)
      await loadAdminData()
    } catch (createErr) {
      setAdminError(createErr.message)
    } finally {
      setAccountSaving(false)
    }
  }

  async function saveAccountEdit(event) {
    event.preventDefault()
    if (!editingAccount) return
    setAccountSaving(true); setAdminError(''); setAdminMessage('')
    try {
      const result = await profileApi.adminUpdateUser(editingAccount.id, {
        firstName: editingAccount.firstName,
        middleName: editingAccount.middleName,
        lastName: editingAccount.lastName,
        phone: editingAccount.phone,
        dateOfBirth: editingAccount.dateOfBirth,
        role: editingAccount.role,
        isActive: editingAccount.isActive,
      })
      onUserUpdated(result.user)
      setEditingAccount(null)
      setAdminMessage('Account updated successfully.')
    } catch (saveError) {
      setAdminError(saveError.message)
    } finally {
      setAccountSaving(false)
    }
  }

  async function confirmDeleteAccount() {
    if (!deleteAccountTarget) return
    setAccountSaving(true); setAdminError(''); setAdminMessage('')
    try {
      await profileApi.adminDeleteUser(deleteAccountTarget.id)
      onUserDeleted(deleteAccountTarget.id)
      if (editingAccount?.id === deleteAccountTarget.id) setEditingAccount(null)
      setDeleteAccountTarget(null)
      setAdminMessage('Account deleted successfully.')
    } catch (deleteError) {
      setAdminError(deleteError.message)
      setDeleteAccountTarget(null)
    } finally {
      setAccountSaving(false)
    }
  }

  const loadAdminData = useCallback(() => Promise.all([
    profileApi.adminCategories(),
    profileApi.adminPricingAddons(),
    profileApi.adminServices(),
    profileApi.adminActivity(),
    profileApi.adminReports(),
    profileApi.adminPendingGardeners(),
    profileApi.adminClerkAssignments().catch(() => ({ assignments: [] })),
    profileApi.adminAnalytics().catch(() => null),
    profileApi.adminReviews().catch(() => ({ reviews: [] })),
  ]).then(([categoryData, addonData, serviceData, activityData, reportData, gardenerData, clerkData, analyticsData, reviewData]) => {
    setCategories(categoryData.categories)
    setPricingAddons(addonData.addons || [])
    setServices(serviceData.services)
    setActivity(activityData)
    setReports(reportData.reports)
    setPendingGardeners(gardenerData.gardeners)
    setClerkAssignments(clerkData.assignments || [])
    if (analyticsData) setAnalytics(analyticsData)
    setReviews(reviewData.reviews || [])
  }).catch((error) => setAdminError(error.message)).finally(() => setAdminLoading(false)), [])

  async function saveServiceEdit(event) {
    event.preventDefault()
    if (!editingService) return
    setServiceSaving(true); setAdminError(''); setAdminMessage('')
    try {
      await profileApi.adminUpdateService(editingService.id, {
        title: editingService.title,
        description: editingService.description,
        categoryId: Number(editingService.categoryId),
        indicativePrice: editingService.indicativePrice === '' ? null : Number(editingService.indicativePrice),
        priceUnit: editingService.priceUnit,
        serviceArea: editingService.serviceArea,
        workersRequired: Number(editingService.workersRequired) || 1,
        isActive: editingService.isActive,
      })
      setEditingService(null)
      setAdminMessage('Service listing updated.')
      await loadAdminData()
    } catch (err) {
      setAdminError(err.message)
    } finally {
      setServiceSaving(false)
    }
  }

  async function executeConfirmedDelete() {
    if (!confirmDeleteItem) return
    setAccountSaving(true); setAdminError(''); setAdminMessage('')
    try {
      const { type, id, label } = confirmDeleteItem
      if (type === 'category') await profileApi.deleteCategory(id)
      else if (type === 'addon') await profileApi.deletePricingAddon(id)
      else if (type === 'service') await profileApi.adminDeleteService(id)
      else if (type === 'report') await profileApi.deleteReport(id)
      else if (type === 'review') await profileApi.deleteReview(id)
      setConfirmDeleteItem(null)
      setAdminMessage(`Deleted ${label}.`)
      await loadAdminData()
    } catch (delErr) {
      setAdminError(delErr.message)
      setConfirmDeleteItem(null)
    } finally {
      setAccountSaving(false)
    }
  }

  async function toggleReviewVisibility(review) {
    setAdminError(''); setAdminMessage('')
    try {
      await profileApi.updateReviewVisibility(review.id, !review.is_visible)
      setAdminMessage(review.is_visible ? 'Review hidden from public view.' : 'Review restored to public view.')
      await loadAdminData()
    } catch (err) {
      setAdminError(err.message)
    }
  }

  async function submitAdminForceCancel(event) {
    event.preventDefault()
    if (!cancelTarget || cancelReason.trim().length < 5) return
    setCancelBusy(true); setAdminError(''); setAdminMessage('')
    try {
      if (cancelTarget.type === 'inquiry') {
        await profileApi.adminCancelInquiry(cancelTarget.id, cancelReason.trim())
        setAdminMessage(`Inquiry "${cancelTarget.label}" force-cancelled and parties notified.`)
      } else {
        await profileApi.adminCancelBooking(cancelTarget.id, cancelReason.trim())
        setAdminMessage(`Booking "${cancelTarget.label}" force-cancelled and parties notified.`)
      }
      setCancelTarget(null)
      setCancelReason('')
      await loadAdminData()
    } catch (err) {
      setAdminError(err.message)
    } finally {
      setCancelBusy(false)
    }
  }

  function exportAnalyticsCsv() {
    if (!analytics) return
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const rows = [
      ['Section', 'Metric', 'Value'],
      ['Users', 'Total Accounts', analytics.users.totalUsers],
      ['Users', 'Active Accounts', analytics.users.activeUsers],
      ['Users', 'Clients', analytics.users.clients],
      ['Users', 'Approved Gardeners', analytics.users.approvedGardeners],
      ['Users', 'Pending Gardeners', analytics.users.pendingGardeners],
      ['Users', 'Clerks', analytics.users.clerks],
      ['Users', 'New Signups (30d)', analytics.users.newSignups30d],
      ['Funnel', 'Total Inquiries', analytics.funnel.totalInquiries],
      ['Funnel', 'General Requests', analytics.funnel.generalInquiries],
      ['Funnel', 'Direct Inquiries', analytics.funnel.directInquiries],
      ['Funnel', 'Total Quotations', analytics.funnel.totalQuotations],
      ['Funnel', 'Signed Agreements', analytics.funnel.agreedAgreements],
      ['Funnel', 'Total Bookings', analytics.funnel.totalBookings],
      ['Funnel', 'Completed Bookings', analytics.funnel.completedBookings],
      ['Funnel', 'Closed Transactions', analytics.funnel.closedTransactions],
      ['Funnel', 'Inquiry-to-Booking Conversion (%)', analytics.funnel.inquiryToBookingRate],
      ['Funnel', 'Booking Completion Rate (%)', analytics.funnel.bookingCompletionRate],
      ['Payments', 'Verified Volume (PHP)', analytics.payments.verifiedVolumePhp],
      ['Payments', 'Pending Volume (PHP)', analytics.payments.pendingVolumePhp],
      ['Payments', 'Verified Count', analytics.payments.verifiedCount],
      ['Payments', 'Pending Count', analytics.payments.pendingCount],
      ['Payments', 'Average Booking Value (PHP)', analytics.payments.avgBookingValuePhp],
      ['AI Usage (30d)', 'Total AI Requests', analytics.aiUsage.total30d],
      ['AI Usage (30d)', 'Garden Chat Plans', analytics.aiUsage.byFeature.garden_plan],
      ['AI Usage (30d)', 'Requirements Assist', analytics.aiUsage.byFeature.requirements_assist],
      ['AI Usage (30d)', 'Photo Analysis', analytics.aiUsage.byFeature.photo_analysis],
      ['AI Usage (30d)', 'Visual Concept Previews', analytics.aiUsage.byFeature.image_generation],
      ['Trust', 'Average Rating', analytics.reviews.avgRating],
      ['Trust', 'Visible Reviews', analytics.reviews.visibleReviews],
      ['Trust', 'Hidden Reviews', analytics.reviews.hiddenReviews],
      ['Trust', 'Open Reports', analytics.reports.openReports],
      ...analytics.monthlyTrend.map((m) => ['Monthly Trend', `${m.month} (Inquiries / Bookings / Verified PHP)`, `${m.inquiries} / ${m.bookings} / ${m.verifiedVolumePhp}`]),
      ...analytics.topCategories.map((c) => ['Top Categories', c.name, `${c.inquiryCount} inquiries · ${c.activeServices} active services`]),
      ...analytics.topAreas.map((a) => ['Top Areas', a.area, `${a.inquiryCount} inquiries`]),
    ]
    const csv = rows.map((r) => r.map(esc).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `hugatiera-analytics-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  async function handleAssignClerk(event) {
    event.preventDefault()
    if (!clerkAssignForm.clerkId || !clerkAssignForm.gardenerId) {
      setAdminError('Please choose both a clerk account and a gardener account.')
      return
    }
    setClerkAssignBusy(true); setAdminError(''); setAdminMessage('')
    try {
      await profileApi.adminCreateClerkAssignment({
        clerkId: Number(clerkAssignForm.clerkId),
        gardenerId: Number(clerkAssignForm.gardenerId),
        notes: clerkAssignForm.notes,
      })
      setClerkAssignForm({ clerkId: '', gardenerId: '', notes: '' })
      setAdminMessage('Clerk assigned to gardener successfully.')
      await loadAdminData()
    } catch (assignErr) {
      setAdminError(assignErr.message)
    } finally {
      setClerkAssignBusy(false)
    }
  }

  async function handleRemoveClerkAssignment(assignmentId) {
    setClerkAssignBusy(true); setAdminError(''); setAdminMessage('')
    try {
      await profileApi.adminDeleteClerkAssignment(assignmentId)
      setAdminMessage('Clerk assignment removed.')
      await loadAdminData()
    } catch (delErr) {
      setAdminError(delErr.message)
    } finally {
      setClerkAssignBusy(false)
    }
  }

  useEffect(() => { loadAdminData() }, [loadAdminData])

  async function addCategory(event) { event.preventDefault(); try { await profileApi.createCategory(categoryForm); setCategoryForm({ name: '', description: '' }); loadAdminData() } catch (error) { setAdminError(error.message) } }
  async function toggleCategory(category) { try { await profileApi.updateCategory(category.id, { name: category.name, description: category.description, isActive: !category.is_active }); loadAdminData() } catch (error) { setAdminError(error.message) } }
  async function saveCategoryRate(event) {
    event.preventDefault()
    if (!editingCategoryRate) return
    setPricingSaving(true); setAdminError(''); setAdminMessage('')
    try {
      await profileApi.updateCategory(editingCategoryRate.id, {
        name: editingCategoryRate.name,
        description: editingCategoryRate.description,
        isActive: editingCategoryRate.isActive,
        ratePerSqmMin: Number(editingCategoryRate.ratePerSqmMin),
        ratePerSqmMax: Number(editingCategoryRate.ratePerSqmMax),
        minBaseFee: Number(editingCategoryRate.minBaseFee),
      })
      setEditingCategoryRate(null)
      setAdminMessage('Category labor rates updated.')
      await loadAdminData()
    } catch (error) {
      setAdminError(error.message)
    } finally {
      setPricingSaving(false)
    }
  }
  async function addPricingAddon(event) {
    event.preventDefault()
    setPricingSaving(true); setAdminError(''); setAdminMessage('')
    try {
      await profileApi.createPricingAddon({
        name: addonForm.name,
        itemType: addonForm.itemType,
        unit: addonForm.unit,
        unitPriceMin: Number(addonForm.unitPriceMin),
        unitPriceMax: Number(addonForm.unitPriceMax),
        description: addonForm.description,
      })
      setAddonForm({ name: '', itemType: 'plant', unit: 'per plant', unitPriceMin: '', unitPriceMax: '', description: '' })
      setAdminMessage('Plant/material pricing item added.')
      await loadAdminData()
    } catch (error) {
      setAdminError(error.message)
    } finally {
      setPricingSaving(false)
    }
  }
  async function savePricingAddonEdit(event) {
    event.preventDefault()
    if (!editingAddon) return
    setPricingSaving(true); setAdminError(''); setAdminMessage('')
    try {
      await profileApi.updatePricingAddon(editingAddon.id, {
        name: editingAddon.name,
        itemType: editingAddon.itemType,
        unit: editingAddon.unit,
        unitPriceMin: Number(editingAddon.unitPriceMin),
        unitPriceMax: Number(editingAddon.unitPriceMax),
        description: editingAddon.description,
        isActive: editingAddon.isActive,
      })
      setEditingAddon(null)
      setAdminMessage('Pricing item updated.')
      await loadAdminData()
    } catch (error) {
      setAdminError(error.message)
    } finally {
      setPricingSaving(false)
    }
  }
  async function togglePricingAddon(addon) {
    setAdminError(''); setAdminMessage('')
    try {
      await profileApi.updatePricingAddon(addon.id, {
        name: addon.name,
        itemType: addon.item_type,
        unit: addon.unit,
        unitPriceMin: Number(addon.unit_price_min),
        unitPriceMax: Number(addon.unit_price_max),
        description: addon.description || '',
        isActive: !addon.is_active,
      })
      await loadAdminData()
    } catch (error) {
      setAdminError(error.message)
    }
  }
  async function toggleService(service) { try { await profileApi.updateServiceStatus(service.id, !service.is_active); loadAdminData() } catch (error) { setAdminError(error.message) } }
  async function updateReport(id, status) {
    setAdminError(''); setAdminMessage('')
    try {
      await profileApi.updateReport(id, status)
      await loadAdminData()
      setAdminMessage(`Report #${id} marked as ${formatStatusLabel(status)}.`)
    } catch (error) { setAdminError(error.message) }
  }
  function updateGardenerApproval(userId, isApproved) {
    const gardener = pendingGardeners.find((item) => item.id === userId)
    if (!gardener) return
    setApprovalReason('')
    setApprovalModal({ gardener, isApproved })
  }
  async function confirmGardenerApproval(event) {
    event?.preventDefault()
    if (!approvalModal) return
    const { gardener, isApproved } = approvalModal
    setApprovalInProgress(gardener.id); setAdminError(''); setAdminMessage('')
    try {
      await profileApi.updateGardenerApproval(gardener.id, isApproved, isApproved ? '' : approvalReason.trim())
      setApprovalModal(null)
      setApprovalReason('')
      await loadAdminData()
      setAdminMessage(isApproved ? 'Gardener approved successfully.' : 'Feedback sent. The gardener remains pending.')
    } catch (error) { setAdminError(error.message) } finally { setApprovalInProgress(null) }
  }

  const sectionMeta = {
    overview: {
      title: 'Platform overview.',
      lead: 'Monitor accounts, marketplace content, reports, and platform activity.',
    },
    analytics: {
      title: 'Analytics & summary reports.',
      lead: 'Review platform conversion metrics, marketplace supply health, and structured operational logs.',
    },
    approvals: {
      title: 'Approvals & catalog.',
      lead: 'Review pending gardener applications, manage service categories, and moderate marketplace listings.',
    },
    pricing: {
      title: 'Pricing settings.',
      lead: 'Configure per-sq.m labor rates and separate reference prices for plants, soil, turf, equipment, and hauling used by the Inquiry Amount Predictor.',
    },
    activity: {
      title: 'Platform activity.',
      lead: 'Inspect recent client inquiries, provider offers, and booking statuses across Zamboanga City.',
    },
    reports: {
      title: 'Reported content.',
      lead: 'Review and resolve flagged listings, profiles, or messages.',
    },
    accounts: {
      title: 'Account management.',
      lead: 'Review registered clients and gardeners and update account access status.',
    },
  }[activeTab] || {
    title: 'Platform overview.',
    lead: 'Monitor accounts, marketplace content, reports, and platform activity.',
  }

  return (
    <main className="dashboard-page">
      <AppSidebar />
      <section className="container dashboard-content">
        <div className="dashboard-topbar">
          <p className="eyebrow" style={{ margin: 0 }}>Administrator dashboard</p>
          <div className="dashboard-tabs dashboard-tabs-top" role="tablist" aria-label="Administrator sections">
            <Link className={`dashboard-tab${activeTab === 'overview' ? ' is-active' : ''}`} role="tab" aria-selected={activeTab === 'overview'} to="/dashboard">Overview</Link>
            <Link className={`dashboard-tab${activeTab === 'analytics' ? ' is-active' : ''}`} role="tab" aria-selected={activeTab === 'analytics'} to="/dashboard?tab=analytics">Analytics</Link>
            <Link className={`dashboard-tab${activeTab === 'approvals' ? ' is-active' : ''}`} role="tab" aria-selected={activeTab === 'approvals'} to="/dashboard?tab=approvals">Approvals</Link>
            <Link className={`dashboard-tab${activeTab === 'pricing' ? ' is-active' : ''}`} role="tab" aria-selected={activeTab === 'pricing'} to="/dashboard?tab=pricing">Pricing</Link>
            <Link className={`dashboard-tab${activeTab === 'activity' ? ' is-active' : ''}`} role="tab" aria-selected={activeTab === 'activity'} to="/dashboard?tab=activity">Activity</Link>
            <Link className={`dashboard-tab${activeTab === 'reports' ? ' is-active' : ''}`} role="tab" aria-selected={activeTab === 'reports'} to="/dashboard?tab=reports">Reports</Link>
            <Link className={`dashboard-tab${activeTab === 'accounts' ? ' is-active' : ''}`} role="tab" aria-selected={activeTab === 'accounts'} to="/dashboard?tab=accounts">Accounts</Link>
          </div>
        </div>
        <div className="dashboard-hero-row">
          <div>
            <h1>{sectionMeta.title}</h1>
            <p className="dashboard-lead" style={{ marginBottom: 0 }}>{sectionMeta.lead}</p>
          </div>
          {activeTab === 'overview' && (
            <div className="inline-actions dashboard-hero-actions">
              <Link className="button" to="/dashboard?tab=approvals">Review approvals</Link>
              <Link className="button button-outline" to="/dashboard?tab=analytics">Analytics & reports</Link>
              <Link className="button button-outline" to="/dashboard?tab=accounts">Manage accounts</Link>
            </div>
          )}
        </div>

        {adminError && <div className="form-error" role="alert">{adminError}</div>}
        {adminMessage && <div className="form-success" role="status">{adminMessage}</div>}

        {activeTab === 'overview' && (summaryLoading || adminLoading ? (
          <div className="dashboard-panel skeleton-stack" aria-busy="true" role="status" aria-label="Loading platform overview">
            <div className="skeleton-line" />
            <div className="skeleton-line short" />
            <div className="skeleton-line" />
          </div>
        ) : (
          <>
            <div className="botanical-hero-banner">
              <div>
                <p className="eyebrow">Platform Stewardship · Zamboanga City</p>
                <h2>Keep the HugaTiera marketplace flourishing.</h2>
                <p>Review pending gardener profiles, monitor inquiries and bookings, and keep community reports resolved.</p>
              </div>
              <div className="botanical-hero-art">
                <GardenPlanningIllustration />
              </div>
            </div>
            <div className="stat-grid admin-stats">
              {[
                ['Clients', counts.clients],
                ['Gardeners', counts.gardeners],
                ['Pending gardeners', counts.pending_gardeners],
                ['Services', counts.services],
                ['Bookings', counts.bookings],
                ['Open reports', counts.open_reports],
              ].map(([label, value], index) => (
                <div className={`stat-card${index === 0 ? ' stat-card-primary' : ''}`} key={label}>
                  <strong>{value ?? 0}</strong>
                  <span>{label}</span>
                </div>
              ))}
            </div>
            <section className="dashboard-overview-grid">
              <div className="dashboard-panel">
                <div className="activity-heading">
                  <div>
                    <p className="eyebrow">Moderation queue</p>
                    <h2>Pending approvals & reports.</h2>
                  </div>
                  <Link className="text-link" to="/dashboard?tab=approvals">Open approvals</Link>
                </div>
                {pendingGardeners.length === 0 ? (
                  <p className="form-note">No gardener profiles are waiting for approval.</p>
                ) : (
                  pendingGardeners.slice(0, 4).map((gardener) => (
                    <Link className="activity-row" to="/dashboard?tab=approvals" key={gardener.id}>
                      <span>
                        <strong>{gardener.business_name || `${gardener.first_name} ${gardener.last_name}`}</strong>
                        <small>{gardener.first_name} {gardener.last_name} · {gardener.service_area}</small>
                      </span>
                      <span className={getStatusBadgeClass('pending')}>Pending</span>
                    </Link>
                  ))
                )}
                <div className="inline-actions dashboard-action-wrap">
                  <Link className="button button-outline" to="/dashboard?tab=reports">
                    Review reports ({reports.filter((r) => r.status === 'open').length} open)
                  </Link>
                  <Link className="text-link" to="/dashboard?tab=accounts">Manage accounts ({summary.users.length})</Link>
                </div>
              </div>
              <div className="dashboard-panel">
                <div className="activity-heading">
                  <div>
                    <p className="eyebrow">Activity snapshot</p>
                    <h2>Recent inquiries & bookings.</h2>
                  </div>
                  <Link className="text-link" to="/dashboard?tab=activity">View all activity</Link>
                </div>
                {activity.inquiries.length === 0 && activity.bookings.length === 0 && (
                  <p className="form-note">No inquiries or bookings recorded yet.</p>
                )}
                {activity.inquiries.slice(0, 4).map((item) => (
                  <Link className="activity-row" to={`/inquiries/${item.id}`} key={`inq-${item.id}`}>
                    <span>
                      <strong>{item.subject}</strong>
                      <small>{item.client_name} → {item.gardener_name}</small>
                    </span>
                    <span className={getStatusBadgeClass(item.status)}>{formatStatusLabel(item.status)}</span>
                  </Link>
                ))}
              </div>
            </section>
          </>
        ))}

        {activeTab === 'analytics' && (summaryLoading || adminLoading ? (
          <div className="dashboard-panel skeleton-stack" aria-busy="true" role="status" aria-label="Loading analytics">
            <div className="skeleton-line" />
            <div className="skeleton-line short" />
            <div className="skeleton-line" />
          </div>
        ) : (() => {
          const f = analytics?.funnel || {
            totalInquiries: activity.inquiries.length,
            generalInquiries: activity.inquiries.filter((i) => i.request_type === 'general').length,
            directInquiries: activity.inquiries.filter((i) => i.request_type !== 'general').length,
            activeInquiries: activity.inquiries.filter((i) => i.status === 'open' || i.status === 'responded').length,
            inAgreementInquiries: activity.inquiries.filter((i) => ['provider_selected', 'in_agreement'].includes(i.status)).length,
            confirmedInquiries: activity.inquiries.filter((i) => i.status === 'confirmed' || i.status === 'accepted').length,
            closedOrCancelledInquiries: 0,
            totalQuotations: 0,
            acceptedQuotations: 0,
            totalAgreements: 0,
            agreedAgreements: 0,
            totalBookings: activity.bookings.length,
            reservedBookings: 0,
            bookedBookings: 0,
            inProgressBookings: 0,
            completedBookings: activity.bookings.filter((b) => b.status === 'completed').length,
            cancelledBookings: activity.bookings.filter((b) => b.status === 'cancelled').length,
            closedTransactions: 0,
            inquiryToBookingRate: 0,
            bookingCompletionRate: 0,
          }
          const pay = analytics?.payments || {
            totalPayments: 0,
            verifiedCount: 0,
            pendingCount: 0,
            rejectedCount: 0,
            verifiedVolumePhp: 0,
            pendingVolumePhp: 0,
            manualCount: 0,
            gatewayCount: 0,
            avgBookingValuePhp: 0,
          }
          const usr = analytics?.users || {
            totalUsers: summary.users.length,
            activeUsers: summary.users.filter((u) => u.is_active).length,
            clients: counts.clients ?? 0,
            gardeners: counts.gardeners ?? 0,
            approvedGardeners: counts.gardeners ?? 0,
            pendingGardeners: pendingGardeners.length,
            clerks: counts.clerks ?? 0,
            admins: 1,
            newSignups30d: 0,
            newSignups7d: 0,
          }
          const ai = analytics?.aiUsage || {
            total30d: 0,
            last7d: 0,
            byFeature: { garden_plan: 0, requirements_assist: 0, photo_analysis: 0, image_generation: 0 },
          }
          const rev = analytics?.reviews || { totalReviews: reviews.length, visibleReviews: reviews.length, hiddenReviews: 0, avgRating: 0 }
          const rep = analytics?.reports || {
            totalReports: reports.length,
            openReports: reports.filter((r) => r.status === 'open' || r.status === 'reviewing').length,
            resolvedReports: reports.filter((r) => r.status === 'resolved' || r.status === 'dismissed').length,
          }
          const topCats = analytics?.topCategories || []
          const topAreas = analytics?.topAreas || []
          const trend = analytics?.monthlyTrend || []
          const maxTrendCount = Math.max(1, ...trend.map((m) => Math.max(m.inquiries, m.bookings)))
          const activeServices = services.filter((s) => s.is_active).length
          const activeCategories = categories.filter((c) => c.is_active).length
          const pct = (part, total) => (total > 0 ? Math.round((part / total) * 100) : 0)

          const summaryRows = [
            { metric: 'Total Inquiries (General / Direct)', count: f.totalInquiries, total: f.totalInquiries, note: `${f.generalInquiries} open board · ${f.directInquiries} direct provider` },
            { metric: 'Active Inquiries (Open / Responded)', count: f.activeInquiries, total: f.totalInquiries, note: `${f.inAgreementInquiries} currently in mutual agreement` },
            { metric: 'Accepted Quotations', count: f.acceptedQuotations, total: f.totalQuotations, note: `${f.agreedAgreements} / ${f.totalAgreements} agreements signed by both parties` },
            { metric: 'Confirmed Bookings Completed', count: f.completedBookings, total: f.totalBookings, note: `${f.bookingCompletionRate}% completion · ${f.closedTransactions} transactions closed` },
            { metric: 'Verified Payments', count: pay.verifiedCount, total: pay.totalPayments, note: `${formatPHP(pay.verifiedVolumePhp)} verified · ${formatPHP(pay.pendingVolumePhp)} pending (${pay.pendingCount})` },
            { metric: 'Active Services & Categories', count: activeServices, total: services.length, note: `${activeCategories} / ${categories.length} categories active` },
            { metric: 'Active Accounts', count: usr.activeUsers, total: usr.totalUsers, note: `${usr.clients} clients · ${usr.approvedGardeners} approved gardeners · ${usr.clerks} clerks` },
            { metric: 'Moderation Reports Resolved', count: rep.resolvedReports, total: rep.totalReports, note: `${rep.openReports} open/reviewing · ${rev.hiddenReviews} hidden reviews` },
          ]

          return (
            <>
              <div className="admin-analytics-topbar">
                <div>
                  <p className="eyebrow" style={{ margin: 0 }}>Database-wide intelligence</p>
                  <h2 style={{ margin: '2px 0 0' }}>Platform KPIs &amp; performance</h2>
                </div>
                <div className="inline-actions">
                  <button className="button button-outline button-sm" type="button" onClick={loadAdminData}>
                    <RotateCcw size={14} /> Refresh metrics
                  </button>
                  <button className="button button-sm" type="button" disabled={!analytics} onClick={exportAnalyticsCsv}>
                    <Download size={14} /> Export CSV report
                  </button>
                </div>
              </div>

              <section className="stat-grid admin-kpi-grid" aria-label="Executive KPIs">
                <div className="stat-card stat-card-primary">
                  <strong>{formatPHP(pay.verifiedVolumePhp)}</strong>
                  <span>Verified volume ({pay.verifiedCount} payments)</span>
                  <small className="admin-kpi-sub">
                    {pay.pendingCount > 0 ? `${formatPHP(pay.pendingVolumePhp)} pending (${pay.pendingCount})` : `Avg booking ${formatPHP(pay.avgBookingValuePhp)}`}
                  </small>
                </div>
                <div className="stat-card">
                  <strong>{f.inquiryToBookingRate}%</strong>
                  <span>Request → Booking conversion</span>
                  <small className="admin-kpi-sub">{f.totalBookings} bookings from {f.totalInquiries} inquiries · {f.bookingCompletionRate}% completed</small>
                </div>
                <div className="stat-card">
                  <strong>{ai.total30d}</strong>
                  <span>AI requests (last 30 days)</span>
                  <small className="admin-kpi-sub">{ai.last7d} this week · {ai.byFeature.image_generation} visual previews</small>
                </div>
                <div className="stat-card">
                  <strong>{rev.avgRating > 0 ? `${rev.avgRating} ★` : '—'}</strong>
                  <span>Avg gardener rating ({rev.visibleReviews} reviews)</span>
                  <small className="admin-kpi-sub">+{usr.newSignups30d} new accounts (30d) · {rep.openReports} open reports</small>
                </div>
              </section>

              {trend.length > 0 && (
                <section className="dashboard-panel" style={{ marginBottom: '20px' }}>
                  <div className="activity-heading">
                    <div>
                      <p className="eyebrow">6-month velocity</p>
                      <h2>Monthly inquiries, bookings &amp; verified volume.</h2>
                    </div>
                    <div className="admin-trend-legend">
                      <span><i className="legend-dot is-sage" /> Inquiries</span>
                      <span><i className="legend-dot is-forest" /> Bookings</span>
                    </div>
                  </div>
                  <div className="admin-trend-chart" role="img" aria-label="6-month inquiries and bookings bar chart">
                    {trend.map((m) => (
                      <div className="admin-trend-col" key={m.month}>
                        <div className="admin-trend-bars">
                          <div
                            className="admin-trend-bar is-sage"
                            style={{ height: `${Math.max(6, Math.round((m.inquiries / maxTrendCount) * 100))}%` }}
                            title={`${m.label}: ${m.inquiries} inquiries`}
                          >
                            <span>{m.inquiries}</span>
                          </div>
                          <div
                            className="admin-trend-bar is-forest"
                            style={{ height: `${Math.max(6, Math.round((m.bookings / maxTrendCount) * 100))}%` }}
                            title={`${m.label}: ${m.bookings} bookings`}
                          >
                            <span>{m.bookings}</span>
                          </div>
                        </div>
                        <strong className="admin-trend-label">{m.label}</strong>
                        <small className="admin-trend-vol">{m.verifiedVolumePhp > 0 ? formatPHP(m.verifiedVolumePhp) : '₱0'}</small>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <section className="admin-analytics-grid" aria-label="Platform analytics breakdown">
                <div className="dashboard-panel admin-analytics-card">
                  <div className="activity-heading">
                    <div>
                      <p className="eyebrow">Conversion funnel</p>
                      <h2>Request to completion.</h2>
                    </div>
                    <span className="panel-count">{f.bookingCompletionRate}% completed</span>
                  </div>
                  <div className="analytics-meter-list">
                    <div className="analytics-meter-row">
                      <div className="analytics-meter-label"><span>Open / responded inquiries</span><strong>{f.activeInquiries} / {f.totalInquiries}</strong></div>
                      <div className="analytics-bar-track"><div className="analytics-bar-fill is-amber" style={{ width: `${pct(f.activeInquiries, f.totalInquiries)}%` }} /></div>
                    </div>
                    <div className="analytics-meter-row">
                      <div className="analytics-meter-label"><span>Mutual agreements signed</span><strong>{f.agreedAgreements} / {f.totalAgreements}</strong></div>
                      <div className="analytics-bar-track"><div className="analytics-bar-fill" style={{ width: `${pct(f.agreedAgreements, f.totalAgreements)}%` }} /></div>
                    </div>
                    <div className="analytics-meter-row">
                      <div className="analytics-meter-label"><span>Confirmed paid bookings</span><strong>{f.bookedBookings} / {f.totalBookings}</strong></div>
                      <div className="analytics-bar-track"><div className="analytics-bar-fill" style={{ width: `${pct(f.bookedBookings, f.totalBookings)}%` }} /></div>
                    </div>
                    <div className="analytics-meter-row">
                      <div className="analytics-meter-label"><span>Completed &amp; closed</span><strong>{f.completedBookings} ({f.closedTransactions} closed)</strong></div>
                      <div className="analytics-bar-track"><div className="analytics-bar-fill" style={{ width: `${pct(f.completedBookings, f.totalBookings)}%` }} /></div>
                    </div>
                  </div>
                </div>

                <div className="dashboard-panel admin-analytics-card">
                  <div className="activity-heading">
                    <div>
                      <p className="eyebrow">AI assistant &amp; payments</p>
                      <h2>Feature &amp; channel mix.</h2>
                    </div>
                    <span className="panel-count">{ai.total30d} AI calls</span>
                  </div>
                  <div className="analytics-meter-list">
                    <div className="analytics-meter-row">
                      <div className="analytics-meter-label"><span>AI Garden Chat</span><strong>{ai.byFeature.garden_plan}</strong></div>
                      <div className="analytics-bar-track"><div className="analytics-bar-fill" style={{ width: `${pct(ai.byFeature.garden_plan, ai.total30d)}%` }} /></div>
                    </div>
                    <div className="analytics-meter-row">
                      <div className="analytics-meter-label"><span>AI Requirements &amp; Photo Analysis</span><strong>{ai.byFeature.requirements_assist + ai.byFeature.photo_analysis}</strong></div>
                      <div className="analytics-bar-track"><div className="analytics-bar-fill" style={{ width: `${pct(ai.byFeature.requirements_assist + ai.byFeature.photo_analysis, ai.total30d)}%` }} /></div>
                    </div>
                    <div className="analytics-meter-row">
                      <div className="analytics-meter-label"><span>Cloudflare Visual Previews</span><strong>{ai.byFeature.image_generation}</strong></div>
                      <div className="analytics-bar-track"><div className="analytics-bar-fill is-amber" style={{ width: `${pct(ai.byFeature.image_generation, ai.total30d)}%` }} /></div>
                    </div>
                    <div className="analytics-meter-row">
                      <div className="analytics-meter-label"><span>Payment Proofs (Manual vs Gateway)</span><strong>{pay.manualCount} / {pay.gatewayCount}</strong></div>
                      <div className="analytics-bar-track"><div className="analytics-bar-fill" style={{ width: `${pct(pay.verifiedCount, pay.totalPayments)}%` }} /></div>
                    </div>
                  </div>
                </div>

                <div className="dashboard-panel admin-analytics-card">
                  <div className="activity-heading">
                    <div>
                      <p className="eyebrow">Zamboanga demand</p>
                      <h2>Top categories &amp; areas.</h2>
                    </div>
                    <Link className="text-link" to="/dashboard?tab=approvals">Catalog</Link>
                  </div>
                  <div className="analytics-meter-list">
                    {topCats.slice(0, 4).map((cat) => (
                      <div className="analytics-meter-row" key={cat.id}>
                        <div className="analytics-meter-label">
                          <span>{cat.name}</span>
                          <strong>{cat.inquiryCount} req · {cat.activeServices} svc</strong>
                        </div>
                        <div className="analytics-bar-track">
                          <div className="analytics-bar-fill" style={{ width: `${pct(cat.inquiryCount, Math.max(1, topCats[0]?.inquiryCount || 1))}%` }} />
                        </div>
                      </div>
                    ))}
                    {topAreas.length > 0 && (
                      <div className="admin-top-areas">
                        <small style={{ color: 'var(--muted)', fontWeight: 700, textTransform: 'uppercase', fontSize: '10.5px' }}>Top requested locations</small>
                        <div className="inline-actions" style={{ marginTop: '6px', gap: '6px' }}>
                          {topAreas.map((a) => (
                            <span className="inq-hub-tag" key={a.area}>{a.area} ({a.inquiryCount})</span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </section>

              <section className="dashboard-panel user-management">
                <div className="activity-heading">
                  <div>
                    <p className="eyebrow">Summary log</p>
                    <h2>Operational breakdown report.</h2>
                  </div>
                  <Link className="text-link" to="/dashboard?tab=activity">Inspect activity log</Link>
                </div>
                <div className="user-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Metric</th>
                        <th>Count</th>
                        <th>Share</th>
                        <th>Notes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summaryRows.map((row) => (
                        <tr key={row.metric}>
                          <td><strong>{row.metric}</strong></td>
                          <td>{row.count} / {row.total}</td>
                          <td>{pct(row.count, row.total)}%</td>
                          <td><small>{row.note}</small></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )
        })())}

        {activeTab === 'approvals' && (
          <section className="admin-management-grid" id="admin-approvals">
            <section className="dashboard-panel">
              <p className="eyebrow">Gardener approval</p>
              <h2>Review pending gardeners</h2>
              {pendingGardeners.length === 0 && <p className="form-note">No gardener profiles are waiting for approval.</p>}
              <div className="admin-item-list">
                {pendingGardeners.map((gardener) => (
                  <div className="admin-item" key={gardener.id}>
                    <span>
                      <strong>{gardener.business_name || `${gardener.first_name} ${gardener.last_name}`}</strong>
                      <small>{gardener.first_name} {gardener.last_name} · {gardener.service_area}</small>
                    </span>
                    <div className="inline-actions">
                      <button className="button" type="button" disabled={approvalInProgress === gardener.id} onClick={() => updateGardenerApproval(gardener.id, true)}>
                        {approvalInProgress === gardener.id ? 'Saving...' : 'Approve'}
                      </button>
                      <button className="table-action" type="button" disabled={approvalInProgress === gardener.id} onClick={() => updateGardenerApproval(gardener.id, false)}>
                        Request changes
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
            <section className="dashboard-panel">
              <p className="eyebrow">Categories</p>
              <h2>Manage service categories</h2>
              <form className="profile-form admin-category-form" onSubmit={addCategory}>
                <input required placeholder="Category name" value={categoryForm.name} onChange={(event) => setCategoryForm({ ...categoryForm, name: event.target.value })} />
                <input placeholder="Description" value={categoryForm.description} onChange={(event) => setCategoryForm({ ...categoryForm, description: event.target.value })} />
                <button className="button" type="submit">Add category</button>
              </form>
              <div className="admin-item-list">
                {categories.map((category) => (
                  <div className="admin-item" key={category.id}>
                    <span>
                      <strong>{category.name}</strong>
                      <small>{category.is_active ? 'Active' : 'Inactive'}</small>
                    </span>
                    <div className="inline-actions">
                      <button className="table-action" type="button" onClick={() => toggleCategory(category)}>
                        {category.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                      <button
                        className="table-action table-action-danger"
                        type="button"
                        onClick={() => setConfirmDeleteItem({ type: 'category', id: category.id, label: `category "${category.name}"` })}
                      >
                        <Trash2 size={13} /> Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
            <section className="dashboard-panel">
              <p className="eyebrow">Service listings</p>
              <h2>Monitor &amp; edit marketplace content</h2>
              {editingService && (
                <form className="profile-form admin-account-edit-form" onSubmit={saveServiceEdit} style={{ marginBottom: '16px' }}>
                  <div className="activity-heading">
                    <h3>Edit service: {editingService.title}</h3>
                    <button className="table-action" type="button" onClick={() => setEditingService(null)}>Cancel</button>
                  </div>
                  <label>Service title<input required maxLength="150" value={editingService.title} onChange={(e) => setEditingService({ ...editingService, title: e.target.value })} /></label>
                  <div className="form-row form-row-3">
                    <label>Category
                      <select required value={editingService.categoryId} onChange={(e) => setEditingService({ ...editingService, categoryId: e.target.value })}>
                        {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </label>
                    <label>Indicative price (₱)<input type="number" min="0" step="1" value={editingService.indicativePrice} onChange={(e) => setEditingService({ ...editingService, indicativePrice: e.target.value })} /></label>
                    <label>Price unit<input maxLength="50" value={editingService.priceUnit} onChange={(e) => setEditingService({ ...editingService, priceUnit: e.target.value })} /></label>
                  </div>
                  <div className="form-row">
                    <label>Service area<input required maxLength="150" value={editingService.serviceArea} onChange={(e) => setEditingService({ ...editingService, serviceArea: e.target.value })} /></label>
                    <label>Workers required<input type="number" min="1" max="50" value={editingService.workersRequired} onChange={(e) => setEditingService({ ...editingService, workersRequired: e.target.value })} /></label>
                  </div>
                  <label>Description<textarea required rows="3" value={editingService.description} onChange={(e) => setEditingService({ ...editingService, description: e.target.value })} /></label>
                  <button className="button" type="submit" disabled={serviceSaving}><Save size={15} /> {serviceSaving ? 'Saving...' : 'Save service'}</button>
                </form>
              )}
              <div className="admin-item-list">
                {services.map((service) => (
                  <div className="admin-item" key={service.id}>
                    <span>
                      <strong>{service.title}</strong>
                      <small>{service.gardener_name} · {service.category_name}{service.indicative_price != null ? ` · ${formatPHP(service.indicative_price)}` : ''} · {service.is_active ? 'Active' : 'Inactive'}</small>
                    </span>
                    <div className="inline-actions">
                      <button
                        className="table-action"
                        type="button"
                        onClick={() => setEditingService({
                          id: service.id,
                          title: service.title || '',
                          description: service.description || '',
                          categoryId: String(service.category_id || categories[0]?.id || ''),
                          indicativePrice: service.indicative_price ?? '',
                          priceUnit: service.price_unit || 'per visit',
                          serviceArea: service.service_area || 'Zamboanga City',
                          workersRequired: service.workers_required || 1,
                          isActive: Boolean(service.is_active),
                        })}
                      >
                        <Pencil size={13} /> Edit
                      </button>
                      <button className="table-action" type="button" onClick={() => toggleService(service)}>
                        {service.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                      <button
                        className="table-action table-action-danger"
                        type="button"
                        onClick={() => setConfirmDeleteItem({ type: 'service', id: service.id, label: `service "${service.title}"` })}
                      >
                        <Trash2 size={13} /> Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </section>
        )}

        {activeTab === 'pricing' && (
          <div className="dashboard-grid" id="admin-pricing">
            <section className="dashboard-panel">
              <p className="eyebrow">Labor baseline rates (per sq.m)</p>
              <h2>Service category rates</h2>
              <p className="field-note">Used by the Inquiry Amount Predictor to estimate labor separately from plants and materials.</p>
              {editingCategoryRate && (
                <form className="profile-form admin-account-edit-form" onSubmit={saveCategoryRate} style={{ marginBottom: '14px' }}>
                  <div className="activity-heading">
                    <h3>Edit {editingCategoryRate.name}</h3>
                    <button className="table-action" type="button" onClick={() => setEditingCategoryRate(null)}>Cancel</button>
                  </div>
                  <div className="form-row form-row-3">
                    <label>Min ₱/m²<input type="number" required min="1" step="0.5" value={editingCategoryRate.ratePerSqmMin} onChange={(e) => setEditingCategoryRate({ ...editingCategoryRate, ratePerSqmMin: e.target.value })} /></label>
                    <label>Max ₱/m²<input type="number" required min="1" step="0.5" value={editingCategoryRate.ratePerSqmMax} onChange={(e) => setEditingCategoryRate({ ...editingCategoryRate, ratePerSqmMax: e.target.value })} /></label>
                    <label>Min base fee (₱)<input type="number" required min="0" step="10" value={editingCategoryRate.minBaseFee} onChange={(e) => setEditingCategoryRate({ ...editingCategoryRate, minBaseFee: e.target.value })} /></label>
                  </div>
                  <button className="button" type="submit" disabled={pricingSaving}><Save size={15} /> {pricingSaving ? 'Saving...' : 'Save rates'}</button>
                </form>
              )}
              <div className="managed-list">
                {categories.map((cat) => (
                  <div className="managed-item" key={cat.id}>
                    <div>
                      <strong>{cat.name}</strong>
                      <small>₱{Number(cat.rate_per_sqm_min).toFixed(0)}–₱{Number(cat.rate_per_sqm_max).toFixed(0)} / m² · Min base ₱{Number(cat.min_base_fee).toFixed(0)}</small>
                    </div>
                    <button
                      className="table-action"
                      type="button"
                      onClick={() => setEditingCategoryRate({
                        id: cat.id,
                        name: cat.name,
                        description: cat.description || '',
                        isActive: Boolean(cat.is_active),
                        ratePerSqmMin: Number(cat.rate_per_sqm_min),
                        ratePerSqmMax: Number(cat.rate_per_sqm_max),
                        minBaseFee: Number(cat.min_base_fee),
                      })}
                    >
                      Edit rates
                    </button>
                  </div>
                ))}
              </div>
            </section>

            <section className="dashboard-panel">
              <p className="eyebrow">Separate plant &amp; material pricing</p>
              <h2>Plants, soil, turf &amp; add-ons</h2>
              <p className="field-note">Reference prices clients can add to inquiries (e.g., plants, grass turf, soil, fertilizer, equipment, or hauling).</p>
              {editingAddon ? (
                <form className="profile-form admin-account-edit-form" onSubmit={savePricingAddonEdit} style={{ marginBottom: '14px' }}>
                  <div className="activity-heading">
                    <h3>Edit {editingAddon.name}</h3>
                    <button className="table-action" type="button" onClick={() => setEditingAddon(null)}>Cancel</button>
                  </div>
                  <label>Item name<input required maxLength="120" value={editingAddon.name} onChange={(e) => setEditingAddon({ ...editingAddon, name: e.target.value })} /></label>
                  <div className="form-row">
                    <label>Type
                      <select value={editingAddon.itemType} onChange={(e) => setEditingAddon({ ...editingAddon, itemType: e.target.value })}>
                        <option value="plant">Plant / Grass</option>
                        <option value="material">Soil / Material</option>
                        <option value="equipment">Equipment</option>
                        <option value="disposal">Hauling / Disposal</option>
                      </select>
                    </label>
                    <label>Unit<input required maxLength="40" value={editingAddon.unit} onChange={(e) => setEditingAddon({ ...editingAddon, unit: e.target.value })} /></label>
                  </div>
                  <div className="form-row">
                    <label>Min price (₱)<input type="number" required min="0" step="1" value={editingAddon.unitPriceMin} onChange={(e) => setEditingAddon({ ...editingAddon, unitPriceMin: e.target.value })} /></label>
                    <label>Max price (₱)<input type="number" required min="0" step="1" value={editingAddon.unitPriceMax} onChange={(e) => setEditingAddon({ ...editingAddon, unitPriceMax: e.target.value })} /></label>
                  </div>
                  <label>Description<input maxLength="255" value={editingAddon.description} onChange={(e) => setEditingAddon({ ...editingAddon, description: e.target.value })} /></label>
                  <button className="button" type="submit" disabled={pricingSaving}><Save size={15} /> {pricingSaving ? 'Saving...' : 'Save item'}</button>
                </form>
              ) : (
                <form className="profile-form" onSubmit={addPricingAddon} style={{ marginBottom: '14px' }}>
                  <div className="form-row">
                    <label>New item name<input required maxLength="120" placeholder="e.g., Palm tree sapling" value={addonForm.name} onChange={(e) => setAddonForm({ ...addonForm, name: e.target.value })} /></label>
                    <label>Type
                      <select value={addonForm.itemType} onChange={(e) => setAddonForm({ ...addonForm, itemType: e.target.value })}>
                        <option value="plant">Plant / Grass</option>
                        <option value="material">Soil / Material</option>
                        <option value="equipment">Equipment</option>
                        <option value="disposal">Hauling / Disposal</option>
                      </select>
                    </label>
                  </div>
                  <div className="form-row form-row-3">
                    <label>Unit<input required maxLength="40" placeholder="per plant" value={addonForm.unit} onChange={(e) => setAddonForm({ ...addonForm, unit: e.target.value })} /></label>
                    <label>Min ₱<input type="number" required min="0" step="1" placeholder="100" value={addonForm.unitPriceMin} onChange={(e) => setAddonForm({ ...addonForm, unitPriceMin: e.target.value })} /></label>
                    <label>Max ₱<input type="number" required min="0" step="1" placeholder="300" value={addonForm.unitPriceMax} onChange={(e) => setAddonForm({ ...addonForm, unitPriceMax: e.target.value })} /></label>
                  </div>
                  <button className="button" type="submit" disabled={pricingSaving}>Add pricing item</button>
                </form>
              )}
              <div className="managed-list">
                {pricingAddons.map((addon) => (
                  <div className="managed-item" key={addon.id}>
                    <div>
                      <strong>{addon.name}</strong>
                      <small>{addon.item_type} · ₱{Number(addon.unit_price_min).toFixed(0)}–₱{Number(addon.unit_price_max).toFixed(0)} {addon.unit} · {addon.is_active ? 'Active' : 'Inactive'}</small>
                    </div>
                    <div className="inline-actions">
                      <button
                        className="table-action"
                        type="button"
                        onClick={() => setEditingAddon({
                          id: addon.id,
                          name: addon.name,
                          itemType: addon.item_type,
                          unit: addon.unit,
                          unitPriceMin: Number(addon.unit_price_min),
                          unitPriceMax: Number(addon.unit_price_max),
                          description: addon.description || '',
                          isActive: Boolean(addon.is_active),
                        })}
                      >
                        Edit
                      </button>
                      <button className="table-action" type="button" onClick={() => togglePricingAddon(addon)}>
                        {addon.is_active ? 'Disable' : 'Enable'}
                      </button>
                      <button
                        className="table-action table-action-danger"
                        type="button"
                        onClick={() => setConfirmDeleteItem({ type: 'addon', id: addon.id, label: `pricing item "${addon.name}"` })}
                      >
                        <Trash2 size={13} /> Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {activeTab === 'activity' && (() => {
          const actQ = activitySearch.trim().toLowerCase()
          const filteredInquiries = !actQ ? activity.inquiries : activity.inquiries.filter((i) =>
            `${i.subject || ''} ${i.client_name || ''} ${i.gardener_name || ''} ${i.status || ''}`.toLowerCase().includes(actQ),
          )
          const filteredBookings = !actQ ? activity.bookings : activity.bookings.filter((b) =>
            `${b.service_title || ''} ${b.client_name || ''} ${b.gardener_name || ''} ${b.status || ''}`.toLowerCase().includes(actQ),
          )
          return (
            <section className="dashboard-panel user-management" id="admin-activity">
              <div className="activity-heading">
                <div>
                  <p className="eyebrow">Activity &amp; intervention</p>
                  <h2>Inquiries and bookings</h2>
                </div>
                <label className="admin-accounts-search" style={{ maxWidth: '280px' }}>
                  <Search size={15} aria-hidden="true" />
                  <input
                    type="search"
                    aria-label="Filter inquiries and bookings"
                    placeholder="Filter by title, client, status..."
                    value={activitySearch}
                    onChange={(e) => setActivitySearch(e.target.value)}
                  />
                </label>
              </div>
              <div className="admin-activity-grid">
                <div className="admin-activity-column">
                  <div className="admin-activity-colhead">
                    <h3>Inquiries</h3>
                    <span className="panel-count">{filteredInquiries.length}</span>
                  </div>
                  {filteredInquiries.length === 0 && <p className="form-note">No matching inquiries.</p>}
                  {filteredInquiries.slice(0, 40).map((item) => {
                    const canForceCancel = !['confirmed', 'cancelled', 'closed'].includes(item.status)
                    return (
                      <div className="admin-activity-row" key={item.id}>
                        <Link className="admin-activity-link" to={`/inquiries/${item.id}`} style={{ flex: 1, minWidth: 0, textDecoration: 'none', color: 'inherit' }}>
                          <strong>{item.subject}</strong>
                          <span>{item.client_name} → {item.gardener_name}</span>
                        </Link>
                        <div className="inline-actions" style={{ gap: '6px' }}>
                          <span className={getStatusBadgeClass(item.status)}>{formatStatusLabel(item.status)}</span>
                          {canForceCancel && (
                            <button
                              type="button"
                              className="table-action table-action-danger"
                              onClick={() => { setCancelTarget({ type: 'inquiry', id: item.id, label: item.subject }); setCancelReason('') }}
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
                <div className="admin-activity-column">
                  <div className="admin-activity-colhead">
                    <h3>Bookings</h3>
                    <span className="panel-count">{filteredBookings.length}</span>
                  </div>
                  {filteredBookings.length === 0 && <p className="form-note">No matching bookings.</p>}
                  {filteredBookings.slice(0, 40).map((item) => {
                    const canForceCancel = !['completed', 'cancelled', 'declined'].includes(item.status)
                    return (
                      <div className="admin-activity-row" key={item.id}>
                        <div>
                          <strong>{item.service_title || 'Service booking'}</strong>
                          <span>{item.client_name} → {item.gardener_name}</span>
                        </div>
                        <div className="inline-actions" style={{ gap: '6px' }}>
                          <span className={getStatusBadgeClass(item.status)}>{formatStatusLabel(item.status)}</span>
                          {canForceCancel && (
                            <button
                              type="button"
                              className="table-action table-action-danger"
                              onClick={() => { setCancelTarget({ type: 'booking', id: item.id, label: item.service_title || 'Service booking' }); setCancelReason('') }}
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </section>
          )
        })()}

        {activeTab === 'reports' && (() => {
          const reportStatuses = ['all', 'open', 'reviewing', 'resolved', 'dismissed']
          const filteredReports = reportFilter === 'all'
            ? reports
            : reports.filter((r) => r.status === reportFilter)
          return (
            <>
              <section className="dashboard-panel user-management" id="admin-reports">
                <div className="activity-heading">
                  <div>
                    <p className="eyebrow">Reports</p>
                    <h2>Review reported content</h2>
                  </div>
                  <span className="panel-count">{filteredReports.length} of {reports.length}</span>
                </div>
                {reports.length > 0 && (
                  <div className="booking-filter-bar" role="tablist" aria-label="Filter reports by status" style={{ marginBottom: '14px' }}>
                    {reportStatuses.map((key) => {
                      const count = key === 'all' ? reports.length : reports.filter((r) => r.status === key).length
                      return (
                        <button
                          key={key}
                          type="button"
                          role="tab"
                          aria-selected={reportFilter === key}
                          className={`booking-filter-pill${reportFilter === key ? ' is-active' : ''}`}
                          onClick={() => setReportFilter(key)}
                        >
                          <span>{key === 'all' ? 'All' : formatStatusLabel(key)}</span>
                          <span className="booking-filter-count">{count}</span>
                        </button>
                      )
                    })}
                  </div>
                )}
                <div className="admin-item-list">
                  {reports.length === 0 && <p className="form-note">No reports have been submitted.</p>}
                  {reports.length > 0 && filteredReports.length === 0 && (
                    <p className="form-note">No reports with status &ldquo;{formatStatusLabel(reportFilter)}&rdquo;.</p>
                  )}
                  {filteredReports.map((report) => (
                    <div className="admin-item admin-report" key={report.id}>
                      <span>
                        <strong>{report.reason}</strong>
                        <small>{report.reporter_name} · <span className={getStatusBadgeClass(report.status)}>{formatStatusLabel(report.status)}</span></small>
                        {report.details && <em>{report.details}</em>}
                      </span>
                      <div className="inline-actions" style={{ gap: '8px' }}>
                        <select aria-label={`Status for report ${report.id}`} value={report.status} onChange={(event) => updateReport(report.id, event.target.value)}>
                          <option value="open" disabled>Open</option>
                          <option value="reviewing">Reviewing</option>
                          <option value="resolved">Resolved</option>
                          <option value="dismissed">Dismissed</option>
                        </select>
                        <button
                          type="button"
                          className="table-action table-action-danger"
                          onClick={() => setConfirmDeleteItem({ type: 'report', id: report.id, label: `report "${report.reason}"` })}
                        >
                          <Trash2 size={13} /> Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="dashboard-panel user-management" id="admin-reviews">
                <div className="activity-heading">
                  <div>
                    <p className="eyebrow">Reviews moderation</p>
                    <h2>Manage published client reviews</h2>
                  </div>
                  <span className="panel-count">{reviews.length} total</span>
                </div>
                <div className="admin-item-list">
                  {reviews.length === 0 && <p className="form-note">No client reviews submitted yet.</p>}
                  {reviews.map((revItem) => (
                    <div className="admin-item admin-report" key={revItem.id}>
                      <span>
                        <strong>{revItem.rating} ★ — {revItem.gardener_name}</strong>
                        <small>
                          By {revItem.client_name}{revItem.service_title ? ` · ${revItem.service_title}` : ''} ·{' '}
                          <span className={`status-badge ${revItem.is_visible ? 'status-confirmed' : 'status-cancelled'}`}>
                            {revItem.is_visible ? 'Visible' : 'Hidden'}
                          </span>
                        </small>
                        {revItem.review_text && <em>{revItem.review_text}</em>}
                      </span>
                      <div className="inline-actions" style={{ gap: '8px' }}>
                        <button type="button" className="table-action" onClick={() => toggleReviewVisibility(revItem)}>
                          {revItem.is_visible ? <><EyeOff size={13} /> Hide</> : <><Eye size={13} /> Restore</>}
                        </button>
                        <button
                          type="button"
                          className="table-action table-action-danger"
                          onClick={() => setConfirmDeleteItem({ type: 'review', id: revItem.id, label: `review by ${revItem.client_name}` })}
                        >
                          <Trash2 size={13} /> Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )
        })()}

        {activeTab === 'accounts' && (() => {
          const PAGE_SIZE = 10
          const query = accountSearch.trim().toLowerCase()
          const filteredUsers = summary.users.filter((account) => {
            if (accountRoleFilter !== 'all' && account.role !== accountRoleFilter) return false
            if (accountStatusFilter === 'active' && !account.is_active) return false
            if (accountStatusFilter === 'inactive' && account.is_active) return false
            if (!query) return true
            const fullName = formatUserFullName({
              firstName: account.first_name,
              middleName: account.middle_name,
              lastName: account.last_name,
            }).toLowerCase()
            return fullName.includes(query) || String(account.email || '').toLowerCase().includes(query)
          })
          const totalAccountPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE))
          const safeAccountPage = Math.min(accountPage, totalAccountPages)
          const pagedUsers = filteredUsers.slice((safeAccountPage - 1) * PAGE_SIZE, safeAccountPage * PAGE_SIZE)

          return (
            <section className="dashboard-panel user-management" id="admin-accounts">
              <div className="activity-heading">
                <div>
                  <p className="eyebrow">Account management</p>
                  <h2>Manage accounts</h2>
                </div>
                <div className="inline-actions">
                  <span className="panel-count">{filteredUsers.length} of {summary.users.length}</span>
                  <button
                    type="button"
                    className="button button-sm"
                    onClick={() => { setCreateAccountOpen((open) => !open); setAdminError('') }}
                  >
                    {createAccountOpen ? <><X size={14} /> Close form</> : <><UserPlus size={14} /> Create account</>}
                  </button>
                </div>
              </div>

              {createAccountOpen && (
                <form className="profile-form admin-account-edit-form" onSubmit={submitCreateAccount} style={{ marginBottom: '18px' }}>
                  <div className="activity-heading">
                    <h3>Create new user account</h3>
                    <button className="table-action" type="button" onClick={() => setCreateAccountOpen(false)}>Cancel</button>
                  </div>
                  <div className="form-row form-row-3">
                    <label>First name<input required maxLength="100" value={createAccountForm.firstName} onChange={(e) => setCreateAccountForm({ ...createAccountForm, firstName: e.target.value })} /></label>
                    <label>Middle name <span className="label-note">(Optional)</span><input maxLength="100" value={createAccountForm.middleName} onChange={(e) => setCreateAccountForm({ ...createAccountForm, middleName: e.target.value })} /></label>
                    <label>Last name<input required maxLength="100" value={createAccountForm.lastName} onChange={(e) => setCreateAccountForm({ ...createAccountForm, lastName: e.target.value })} /></label>
                  </div>
                  <div className="form-row form-row-3">
                    <label>Email<input type="email" required maxLength="255" value={createAccountForm.email} onChange={(e) => setCreateAccountForm({ ...createAccountForm, email: e.target.value })} /></label>
                    <label>Temporary password <span className="label-note">(8+ chars)</span><input type="password" required minLength="8" maxLength="72" value={createAccountForm.password} onChange={(e) => setCreateAccountForm({ ...createAccountForm, password: e.target.value })} /></label>
                    <label>Role
                      <select value={createAccountForm.role} onChange={(e) => setCreateAccountForm({ ...createAccountForm, role: e.target.value })}>
                        <option value="client">Client</option>
                        <option value="gardener">Gardener</option>
                        <option value="clerk">Clerk (Staff)</option>
                        <option value="administrator">Administrator</option>
                      </select>
                    </label>
                  </div>
                  <div className="form-row">
                    <label>Mobile number <span className="label-note">(Optional)</span><input type="tel" maxLength="30" placeholder="0917 123 4567" value={createAccountForm.phone} onChange={(e) => setCreateAccountForm({ ...createAccountForm, phone: e.target.value })} /></label>
                    {createAccountForm.role === 'gardener' ? (
                      <label>Business name <span className="label-note">(Optional)</span><input maxLength="150" placeholder="e.g., GreenThumb Zamboanga" value={createAccountForm.businessName} onChange={(e) => setCreateAccountForm({ ...createAccountForm, businessName: e.target.value })} /></label>
                    ) : (
                      <label>Service area / Address <span className="label-note">(Optional)</span><input maxLength="255" placeholder="Zamboanga City" value={createAccountForm.address || ''} onChange={(e) => setCreateAccountForm({ ...createAccountForm, address: e.target.value })} /></label>
                    )}
                  </div>
                  {createAccountForm.role === 'gardener' && (
                    <label className="notif-unread-toggle" style={{ width: 'fit-content' }}>
                      <input type="checkbox" checked={createAccountForm.isApproved} onChange={(e) => setCreateAccountForm({ ...createAccountForm, isApproved: e.target.checked })} />
                      <span>Approve gardener profile immediately</span>
                    </label>
                  )}
                  <button className="button" type="submit" disabled={accountSaving}>
                    <UserPlus size={15} /> {accountSaving ? 'Creating...' : 'Create account'}
                  </button>
                </form>
              )}

              <div className="admin-accounts-toolbar">
                <label className="admin-accounts-search">
                  <Search size={15} aria-hidden="true" />
                  <input
                    type="search"
                    aria-label="Search accounts by name or email"
                    placeholder="Search by name or email..."
                    value={accountSearch}
                    onChange={(e) => { setAccountSearch(e.target.value); setAccountPage(1) }}
                  />
                </label>
                <div className="admin-accounts-role-pills" role="tablist" aria-label="Filter accounts by role">
                  {[
                    { key: 'all', label: 'All' },
                    { key: 'client', label: 'Clients' },
                    { key: 'gardener', label: 'Gardeners' },
                    { key: 'clerk', label: 'Clerks' },
                    { key: 'administrator', label: 'Admins' },
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      role="tab"
                      aria-selected={accountRoleFilter === opt.key}
                      className={`booking-filter-pill${accountRoleFilter === opt.key ? ' is-active' : ''}`}
                      onClick={() => { setAccountRoleFilter(opt.key); setAccountPage(1) }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <select
                  className="admin-accounts-status-select"
                  aria-label="Filter accounts by status"
                  value={accountStatusFilter}
                  onChange={(e) => { setAccountStatusFilter(e.target.value); setAccountPage(1) }}
                >
                  <option value="all">All statuses</option>
                  <option value="active">Active only</option>
                  <option value="inactive">Inactive only</option>
                </select>
              </div>

              {editingAccount && (
                <form className="profile-form admin-account-edit-form" onSubmit={saveAccountEdit}>
                  <div className="activity-heading">
                    <h3>Edit {editingAccount.email}</h3>
                    <button className="table-action" type="button" onClick={() => setEditingAccount(null)}>Cancel</button>
                  </div>
                  <div className="form-row form-row-3">
                    <label>First name<input required maxLength="100" value={editingAccount.firstName} onChange={(e) => setEditingAccount({ ...editingAccount, firstName: e.target.value })} /></label>
                    <label>Middle name <span className="label-note">(Optional)</span><input maxLength="100" placeholder="Optional" value={editingAccount.middleName || ''} onChange={(e) => setEditingAccount({ ...editingAccount, middleName: e.target.value })} /></label>
                    <label>Last name<input required maxLength="100" value={editingAccount.lastName} onChange={(e) => setEditingAccount({ ...editingAccount, lastName: e.target.value })} /></label>
                  </div>
                  <div className="form-row form-row-3">
                    <label>Mobile number<input type="tel" maxLength="30" value={editingAccount.phone} onChange={(e) => setEditingAccount({ ...editingAccount, phone: e.target.value })} /></label>
                    <label>Birthday <span className="label-note">(18+ if set)</span><input type="date" max={getMaxBirthDateForAge(MIN_REGISTRATION_AGE)} value={editingAccount.dateOfBirth || ''} onChange={(e) => setEditingAccount({ ...editingAccount, dateOfBirth: e.target.value })} /></label>
                    <label>
                      Role
                      <select value={editingAccount.role} onChange={(e) => setEditingAccount({ ...editingAccount, role: e.target.value })}>
                        <option value="client">Client</option>
                        <option value="gardener">Gardener</option>
                        <option value="clerk">Clerk (Assigned Gardener Manager)</option>
                        <option value="administrator">Administrator</option>
                      </select>
                    </label>
                  </div>
                  <div className="inline-actions">
                    <button className="button" type="submit" disabled={accountSaving}>
                      <Save size={15} /> {accountSaving ? 'Saving...' : 'Save changes'}
                    </button>
                  </div>
                </form>
              )}
              <div className="user-table-wrap admin-responsive-table-wrap">
                <table className="admin-responsive-table">
                  <thead>
                    <tr><th>Name</th><th>Role</th><th>Status</th><th>Action</th></tr>
                  </thead>
                  <tbody>
                    {pagedUsers.length === 0 ? (
                      <tr>
                        <td colSpan="4" className="admin-empty-cell">No accounts match your search or filters.</td>
                      </tr>
                    ) : pagedUsers.map((account) => {
                      const accountFullName = formatUserFullName({
                        firstName: account.first_name,
                        middleName: account.middle_name,
                        lastName: account.last_name,
                      })
                      return (
                        <tr key={account.id}>
                          <td data-label="Name">
                            {accountFullName}
                            <small>{account.email}{account.age !== null && account.age !== undefined ? ` · Age ${account.age}` : ''}</small>
                          </td>
                          <td data-label="Role">
                            {account.role}
                            {Boolean(account.can_act_as_client) && Boolean(account.can_act_as_gardener) && (
                              <small>Dual role (Client + Gardener)</small>
                            )}
                          </td>
                          <td data-label="Status"><span className={account.is_active ? 'status-active' : 'status-inactive'}>{account.is_active ? 'Active' : 'Inactive'}</span></td>
                          <td data-label="Action">
                            <div className="inline-actions">
                              <button
                                className="table-action"
                                type="button"
                                onClick={() => setEditingAccount({
                                  id: account.id,
                                  email: account.email,
                                  firstName: account.first_name,
                                  middleName: account.middle_name || '',
                                  lastName: account.last_name,
                                  phone: account.phone || '',
                                  dateOfBirth: account.date_of_birth ? String(account.date_of_birth).slice(0, 10) : '',
                                  role: account.role,
                                  isActive: Boolean(account.is_active),
                                })}
                              >
                                Edit
                              </button>
                              <button className="table-action" type="button" onClick={() => onStatusChange(account.id, !account.is_active)}>
                                {account.is_active ? 'Deactivate' : 'Activate'}
                              </button>
                              <button className="table-action table-action-danger" type="button" onClick={() => setDeleteAccountTarget(account)}>
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              {totalAccountPages > 1 && (
                <nav className="pagination" aria-label="Accounts pagination" style={{ marginTop: '14px' }}>
                  <button type="button" disabled={safeAccountPage <= 1} onClick={() => setAccountPage((p) => Math.max(1, p - 1))}>
                    Previous
                  </button>
                  <span aria-live="polite">Page {safeAccountPage} of {totalAccountPages}</span>
                  <button type="button" disabled={safeAccountPage >= totalAccountPages} onClick={() => setAccountPage((p) => Math.min(totalAccountPages, p + 1))}>
                    Next
                  </button>
                </nav>
              )}

            <div className="admin-clerk-assignments" style={{ marginTop: '28px', paddingTop: '22px', borderTop: '1px solid var(--border-subtle, #e2e8f0)' }}>
              <p className="eyebrow">Assigned clerks</p>
              <h2>Link clerks to specific gardeners</h2>
              <p className="field-note">
                First set a user&apos;s role to <strong>Clerk</strong> above, then assign them to one or more gardener accounts they are authorized to manage (schedules, blocked dates, services, and payment verifications).
              </p>
              {(() => {
                const clerkUsers = summary.users.filter((u) => u.role === 'clerk' && u.is_active)
                const gardenerUsers = summary.users.filter((u) => (u.role === 'gardener' || Boolean(u.can_act_as_gardener)) && u.is_active)
                return (
                  <form className="profile-form" onSubmit={handleAssignClerk} style={{ marginBottom: '16px' }}>
                    <div className="form-row form-row-3">
                      <label>
                        Clerk account
                        <select
                          required
                          value={clerkAssignForm.clerkId}
                          onChange={(e) => setClerkAssignForm({ ...clerkAssignForm, clerkId: e.target.value })}
                        >
                          <option value="">Select clerk...</option>
                          {clerkUsers.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.first_name} {c.last_name} ({c.email})
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Gardener to manage
                        <select
                          required
                          value={clerkAssignForm.gardenerId}
                          onChange={(e) => setClerkAssignForm({ ...clerkAssignForm, gardenerId: e.target.value })}
                        >
                          <option value="">Select gardener...</option>
                          {gardenerUsers.map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.first_name} {g.last_name} ({g.email})
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Assignment note <span className="label-note">(Optional)</span>
                        <input
                          maxLength="255"
                          placeholder="e.g., Handles weekday schedules & GCash checks"
                          value={clerkAssignForm.notes}
                          onChange={(e) => setClerkAssignForm({ ...clerkAssignForm, notes: e.target.value })}
                        />
                      </label>
                    </div>
                    <button className="button" type="submit" disabled={clerkAssignBusy || clerkUsers.length === 0 || gardenerUsers.length === 0}>
                      <UserPlus size={15} /> {clerkAssignBusy ? 'Assigning...' : 'Assign clerk to gardener'}
                    </button>
                    {clerkUsers.length === 0 && (
                      <span className="field-note" style={{ marginLeft: '10px' }}>
                        Tip: Click &ldquo;Edit&rdquo; on any account above and set its Role to &ldquo;Clerk&rdquo; first.
                      </span>
                    )}
                  </form>
                )
              })()}
              <div className="managed-list">
                {clerkAssignments.length === 0 ? (
                  <p className="form-note">No clerk-to-gardener assignments created yet.</p>
                ) : (
                  clerkAssignments.map((item) => (
                    <div className="managed-item" key={item.id}>
                      <div>
                        <strong>
                          Clerk: {item.clerk_name || `${item.clerk_first_name || ''} ${item.clerk_last_name || ''}`.trim()} ({item.clerk_email})
                          {' → '}
                          Gardener: {item.gardener_name || item.gardener_business_name || `${item.gardener_first_name || ''} ${item.gardener_last_name || ''}`.trim()}
                        </strong>
                        <span>
                          {item.notes || 'Authorized for schedule, crew capacity, services, and payment verifications.'}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="table-action table-action-danger"
                        disabled={clerkAssignBusy}
                        onClick={() => handleRemoveClerkAssignment(item.id)}
                      >
                        Unassign
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <Modal
              open={Boolean(deleteAccountTarget)}
              onClose={() => { if (!accountSaving) setDeleteAccountTarget(null) }}
              closeDisabled={accountSaving}
              eyebrow="Permanent action"
              title="Delete user account?"
            >
              {deleteAccountTarget && (
                <>
                  <p className="field-note">
                    Delete <strong>{deleteAccountTarget.first_name} {deleteAccountTarget.last_name}</strong> ({deleteAccountTarget.email})? This cannot be undone. Accounts with existing inquiries or bookings are protected and must be deactivated instead.
                  </p>
                  <div className="gateway-demo-actions">
                    <button type="button" className="button button-danger" disabled={accountSaving} onClick={confirmDeleteAccount}>
                      {accountSaving ? 'Deleting...' : 'Yes, delete account'}
                    </button>
                    <button type="button" className="table-action" disabled={accountSaving} onClick={() => setDeleteAccountTarget(null)}>
                      Cancel
                    </button>
                  </div>
                </>
              )}
            </Modal>
          </section>
          )
        })()}

        <Modal
          open={Boolean(approvalModal)}
          onClose={() => { if (!approvalInProgress) { setApprovalModal(null); setApprovalReason('') } }}
          closeDisabled={Boolean(approvalInProgress)}
          eyebrow="Gardener approval"
          title={approvalModal?.isApproved ? 'Approve gardener profile?' : 'Request profile changes?'}
        >
          {approvalModal && (
            <form className="profile-form" onSubmit={confirmGardenerApproval}>
              <p className="field-note">
                {approvalModal.isApproved
                  ? <>Approve <strong>{approvalModal.gardener.business_name || `${approvalModal.gardener.first_name} ${approvalModal.gardener.last_name}`}</strong> and publish their active services to the marketplace?</>
                  : <>Keep <strong>{approvalModal.gardener.business_name || `${approvalModal.gardener.first_name} ${approvalModal.gardener.last_name}`}</strong> pending and send optional feedback?</>}
              </p>
              {!approvalModal.isApproved && (
                <label>
                  Feedback for the gardener <span className="label-note">(Optional)</span>
                  <textarea
                    rows="3"
                    maxLength="500"
                    placeholder="e.g., Please add a clear business description and at least one service area."
                    value={approvalReason}
                    onChange={(e) => setApprovalReason(e.target.value)}
                  />
                </label>
              )}
              <div className="gateway-demo-actions">
                <button type="submit" className="button" disabled={Boolean(approvalInProgress)}>
                  {approvalInProgress
                    ? 'Saving...'
                    : (approvalModal.isApproved ? 'Yes, approve gardener' : 'Send feedback')}
                </button>
                <button
                  type="button"
                  className="table-action"
                  disabled={Boolean(approvalInProgress)}
                  onClick={() => { setApprovalModal(null); setApprovalReason('') }}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </Modal>

        <Modal
          open={Boolean(confirmDeleteItem)}
          onClose={() => { if (!accountSaving) setConfirmDeleteItem(null) }}
          closeDisabled={accountSaving}
          eyebrow="Confirm deletion"
          title={`Delete ${confirmDeleteItem?.label || 'item'}?`}
        >
          {confirmDeleteItem && (
            <>
              <p className="field-note">
                This permanently removes {confirmDeleteItem.label}. Records referenced by existing inquiries or bookings are automatically protected and cannot be deleted.
              </p>
              <div className="gateway-demo-actions">
                <button type="button" className="button button-danger" disabled={accountSaving} onClick={executeConfirmedDelete}>
                  {accountSaving ? 'Deleting...' : 'Yes, delete'}
                </button>
                <button type="button" className="table-action" disabled={accountSaving} onClick={() => setConfirmDeleteItem(null)}>
                  Cancel
                </button>
              </div>
            </>
          )}
        </Modal>

        <Modal
          open={Boolean(cancelTarget)}
          onClose={() => { if (!cancelBusy) { setCancelTarget(null); setCancelReason('') } }}
          closeDisabled={cancelBusy}
          eyebrow="Admin intervention"
          title={`Force-cancel ${cancelTarget?.type || 'record'}?`}
        >
          {cancelTarget && (
            <form className="profile-form" onSubmit={submitAdminForceCancel}>
              <p className="field-note">
                Force-cancelling <strong>{cancelTarget.label}</strong> preserves the audit trail and notifies both client and gardener with your administrative reason.
              </p>
              <label>
                Administrative reason <span className="label-note">(Required, 5–300 chars)</span>
                <textarea
                  required
                  minLength="5"
                  maxLength="300"
                  rows="3"
                  placeholder="e.g., Duplicate request confirmed with both parties, or unresolved dispute."
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                />
              </label>
              <div className="gateway-demo-actions">
                <button type="submit" className="button button-danger" disabled={cancelBusy || cancelReason.trim().length < 5}>
                  {cancelBusy ? 'Cancelling...' : 'Confirm force-cancel'}
                </button>
                <button type="button" className="table-action" disabled={cancelBusy} onClick={() => { setCancelTarget(null); setCancelReason('') }}>
                  Back
                </button>
              </div>
            </form>
          )}
        </Modal>
      </section>
    </main>
  )
}

export default function DashboardPage({ profileView = false }) {
  const { user, updateUser } = useAuth()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const hashTab = location.hash?.startsWith('#admin-') ? location.hash.replace('#admin-', '') : ''
  const activeTab = resolveDashboardTab(searchParams.get('tab') || hashTab, profileView, user.role)
  const [profileData, setProfileData] = useState({ form: initialProfile, counts: {} })
  const [summary, setSummary] = useState({ counts: {}, users: [] })
  const [loadedRole, setLoadedRole] = useState(null)
  const [error, setError] = useState('')
  const profileLoading = user.role !== 'administrator' && user.role !== 'clerk' && loadedRole !== user.role
  const summaryLoading = user.role === 'administrator' && loadedRole !== 'administrator'

  useEffect(() => {
    if (!location.hash) {
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    const target = document.getElementById(location.hash.slice(1))
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [location.hash, summary])

  useEffect(() => {
    let active = true
    if (user.role === 'administrator') {
      profileApi.adminSummary()
        .then((result) => {
          if (active) setSummary(result)
        })
        .catch((loadError) => {
          if (active) setError(loadError.message)
        })
        .finally(() => {
          if (active) setLoadedRole('administrator')
        })
    } else if (user.role !== 'clerk' || activeTab === 'profile') {
      profileApi.get()
        .then((result) => {
          if (!active) return
          setProfileData({
            form: buildProfileForm(result, initialProfile),
            counts: result.counts || {},
          })
        })
        .catch((loadError) => {
          if (active) setError(loadError.message)
        })
        .finally(() => {
          if (active) setLoadedRole(user.role)
        })
    }
    return () => { active = false }
  }, [user.role, activeTab])

  async function changeStatus(userId, isActive) {
    try {
      await profileApi.updateUserStatus(userId, isActive)
      setSummary((current) => ({ ...current, users: current.users.map((account) => account.id === userId ? { ...account, is_active: isActive } : account) }))
    } catch (statusError) { setError(statusError.message) }
  }

  function handleUserCreated(createdUser) {
    setSummary((current) => ({
      ...current,
      users: [createdUser, ...current.users],
    }))
  }

  function handleUserUpdated(updatedUser) {
    setSummary((current) => ({
      ...current,
      users: current.users.map((account) => (account.id === updatedUser.id ? updatedUser : account)),
    }))
  }

  function handleUserDeleted(deletedUserId) {
    setSummary((current) => ({
      ...current,
      users: current.users.filter((account) => account.id !== deletedUserId),
    }))
  }

  if (error) return <main className="dashboard-page"><AppSidebar /><section className="container dashboard-content"><div className="form-error" role="alert">{error}</div></section></main>
  if (user.role === 'administrator') return <AdminDashboard summary={summary} summaryLoading={summaryLoading} onStatusChange={changeStatus} onUserCreated={handleUserCreated} onUserUpdated={handleUserUpdated} onUserDeleted={handleUserDeleted} activeTab={activeTab} />
  if (user.role === 'clerk') {
    if (activeTab === 'profile') {
      const form = profileData.form || initialProfile
      return (
        <main className="dashboard-page member-workspace" data-workspace="clerk">
          <AppSidebar />
          <section id="main-content" className="container dashboard-content">
            <div className="dashboard-hero-row">
              <div>
                <h1>Profile &amp; settings.</h1>
                <p className="dashboard-lead" style={{ marginBottom: 0 }}>
                  Update your personal name, mobile number, and profile photo.
                </p>
              </div>
              <Link className="button button-outline button-sm" to="/dashboard">Back to desk</Link>
            </div>
            {loadedRole !== 'clerk' ? (
              <div className="dashboard-panel skeleton-stack" aria-busy="true" role="status" aria-label="Loading profile details">
                <div className="skeleton-line" />
                <div className="skeleton-line short" />
              </div>
            ) : (
              <section className="dashboard-panel profile-settings-panel">
                <ProfileForm
                  key={`${form.id || user.id}-${form.email || ''}`}
                  role="clerk"
                  profile={form}
                  userId={user.id}
                  onSaved={(result) => {
                    setProfileData((current) => ({ ...current, form: buildProfileForm(result, current.form) }))
                    if (result?.user) {
                      updateUser({
                        firstName: result.user.firstName ?? result.user.first_name ?? user.firstName,
                        middleName: result.user.middleName ?? result.user.middle_name ?? user.middleName,
                        lastName: result.user.lastName ?? result.user.last_name ?? user.lastName,
                        avatarPath: result.user.avatarPath ?? result.user.avatar_path ?? user.avatarPath,
                      })
                    }
                  }}
                />
              </section>
            )}
          </section>
        </main>
      )
    }
    return <ClerkDashboard activeTab={activeTab} />
  }
  return (
    <UserDashboard
      user={user}
      profileData={profileData}
      loading={profileLoading}
      activeTab={activeTab}
      onSaved={(result) => {
        setProfileData((current) => ({ ...current, form: buildProfileForm(result, current.form) }))
        if (result?.user) {
          updateUser({
            firstName: result.user.firstName ?? result.user.first_name ?? user.firstName,
            middleName: result.user.middleName ?? result.user.middle_name ?? user.middleName,
            lastName: result.user.lastName ?? result.user.last_name ?? user.lastName,
            avatarPath: result.user.avatarPath ?? result.user.avatar_path ?? user.avatarPath,
          })
        }
      }}
    />
  )
}
