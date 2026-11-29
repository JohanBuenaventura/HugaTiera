import { useCallback, useState } from 'react'
import {
  CalendarDays,
  Check,
  Clock,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Pencil,
  Plus,
  Save,
  Trash2,
  Users,
} from 'lucide-react'
import {
  WEEKDAY_OPTIONS,
  buildProfileForm,
  initialProfile,
  profileApi,
} from '../services/profiles'
import { bookingsApi } from '../services/bookings'
import { servicesApi } from '../services/services'
import { peso, shortDate, useMobileResource } from './mobileHelpers'
import MobileScheduleCalendar from './MobileScheduleCalendar'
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

const emptyService = {
  title: '',
  description: '',
  categoryId: '',
  indicativePrice: '',
  priceUnit: '',
  serviceArea: 'Zamboanga City',
  workersRequired: 1,
}

const emptyPortfolio = { title: '', description: '', image: null }
const emptyClerk = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  password: '',
  notes: '',
}

function ServicesScreen() {
  const load = useCallback(async () => {
    const [categoryResult, serviceResult] = await Promise.all([
      servicesApi.categories(),
      servicesApi.mine(),
    ])
    return {
      categories: categoryResult.categories || [],
      services: serviceResult.services || [],
    }
  }, [])
  const { data, loading, error, reload } = useMobileResource(load)
  const [filter, setFilter] = useState('all')
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyService)
  const [imageFile, setImageFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const [hideTarget, setHideTarget] = useState(null)

  function openNew() {
    setEditing('new')
    setForm(emptyService)
    setImageFile(null)
    setActionError('')
  }

  function openEdit(service) {
    setEditing(service)
    setForm({
      title: service.title || '',
      description: service.description || '',
      categoryId: service.category_id || '',
      indicativePrice: service.indicative_price ?? '',
      priceUnit: service.price_unit || '',
      serviceArea: service.service_area || 'Zamboanga City',
      workersRequired: service.workers_required || 1,
    })
    setImageFile(null)
    setActionError('')
  }

  function closeEditor() {
    setEditing(null)
    setImageFile(null)
  }

  async function saveService(event) {
    event.preventDefault()
    setBusy(true)
    setNotice('')
    setActionError('')
    try {
      let serviceId = editing?.id || null
      if (serviceId) {
        await servicesApi.update(serviceId, form)
      } else {
        const created = await servicesApi.create(form)
        serviceId = created?.id || created?.service?.id || null
      }
      if (imageFile && serviceId) {
        await servicesApi.uploadServiceImage(serviceId, imageFile)
      }
      closeEditor()
      setNotice(serviceId && editing?.id ? 'Service updated.' : 'Service published.')
      await reload()
    } catch (saveError) {
      setActionError(saveError.message)
    } finally {
      setBusy(false)
    }
  }

  async function toggleVisibility(service) {
    setBusy(true)
    setNotice('')
    setActionError('')
    try {
      await servicesApi.updateStatus(service.id, !Number(service.is_active))
      setNotice(Number(service.is_active) ? 'Service hidden from clients.' : 'Service visible to clients again.')
      await reload()
    } catch (statusError) {
      setActionError(statusError.message)
    } finally {
      setBusy(false)
    }
  }

  async function confirmHide() {
    if (!hideTarget) return
    setBusy(true)
    setNotice('')
    setActionError('')
    try {
      await servicesApi.remove(hideTarget.id)
      setNotice('Service removed from your listings.')
      setHideTarget(null)
      await reload()
    } catch (removeError) {
      setActionError(removeError.message)
      setHideTarget(null)
    } finally {
      setBusy(false)
    }
  }

  const services = data?.services || []
  const visibleServices = services.filter((service) => {
    if (filter === 'active') return Number(service.is_active) === 1
    if (filter === 'hidden') return Number(service.is_active) !== 1
    return true
  })

  return (
    <MobileScreen
      title="My services"
      subtitle="Edit your listings and keep your offers clear."
      action={<button className="mobile-round-button" type="button" onClick={openNew} aria-label="Add a service"><Plus size={18} aria-hidden="true" /></button>}
    >
      <MobileNotice error={actionError || error} message={notice} />
      <MobileTabs
        tabs={[{ id: 'all', label: 'All' }, { id: 'active', label: 'Visible' }, { id: 'hidden', label: 'Hidden' }]}
        active={filter}
        onChange={setFilter}
      />

      {loading ? <MobileLoading label="Loading your services..." /> : visibleServices.length === 0 ? (
        <MobileEmpty
          title="No services here yet"
          text="Add a clear service listing so clients know what you can help with."
          actionLabel="Add a service"
          onAction={openNew}
        />
      ) : (
        <div className="mobile-card-stack">
          {visibleServices.map((service) => (
            <MobileCard
              key={service.id}
              title={service.title}
              meta={service.category_name || 'Gardening service'}
              status={Number(service.is_active) === 1 ? 'Visible' : 'Hidden'}
              footer={
                <div className="mobile-row-actions">
                  <button className="mobile-text-button" type="button" onClick={() => openEdit(service)}><Pencil size={14} aria-hidden="true" /> Edit</button>
                  <button className="mobile-text-button" type="button" disabled={busy} onClick={() => toggleVisibility(service)}>
                    <Eye size={14} aria-hidden="true" /> {Number(service.is_active) === 1 ? 'Hide' : 'Show'}
                  </button>
                  <button className="mobile-text-button is-danger" type="button" onClick={() => setHideTarget(service)}><Trash2 size={14} aria-hidden="true" /> Remove</button>
                </div>
              }
            >
              {service.image_path && (
                <img
                  className="mobile-card-image"
                  src={servicesApi.serviceImageUrl(service.id)}
                  alt=""
                  aria-hidden="true"
                  loading="lazy"
                />
              )}
              <p className="mobile-card-copy">{service.description || 'No description added yet.'}</p>
              <p className="mobile-inline-note">
                {service.indicative_price
                  ? `${peso(service.indicative_price)}${service.price_unit ? ` · ${service.price_unit}` : ''}`
                  : 'Custom quote'}
                {' · '}
                {service.service_area || 'Zamboanga City'}
              </p>
            </MobileCard>
          ))}
        </div>
      )}

      <MobileSheet open={Boolean(editing)} title={editing && editing !== 'new' ? 'Edit service' : 'New service'} onClose={closeEditor}>
        <form className="mobile-form" onSubmit={saveService}>
          <MobileField label="Service title">
            <input required maxLength="180" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="e.g. Weekly lawn care" />
          </MobileField>
          <MobileField label="Category">
            <select required value={form.categoryId} onChange={(event) => setForm({ ...form, categoryId: event.target.value })}>
              <option value="">Choose a category</option>
              {(data?.categories || []).map((category) => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </select>
          </MobileField>
          <MobileField label="What will you do?">
            <textarea required rows="3" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Explain the work clearly for the client." />
          </MobileField>
          <div className="mobile-form-row">
            <MobileField label="Indicative price" hint="Leave blank for a custom quote.">
              <input type="number" min="0" step="0.01" value={form.indicativePrice} onChange={(event) => setForm({ ...form, indicativePrice: event.target.value })} placeholder="0.00" />
            </MobileField>
            <MobileField label="Price unit">
              <input value={form.priceUnit} onChange={(event) => setForm({ ...form, priceUnit: event.target.value })} placeholder="per visit" />
            </MobileField>
          </div>
          <div className="mobile-form-row">
            <MobileField label="Service area">
              <input required value={form.serviceArea} onChange={(event) => setForm({ ...form, serviceArea: event.target.value })} />
            </MobileField>
            <MobileField label="Crew size">
              <input type="number" min="1" max="20" value={form.workersRequired} onChange={(event) => setForm({ ...form, workersRequired: event.target.value })} />
            </MobileField>
          </div>
          <MobileField label="Cover photo" hint="Optional. JPG, PNG, or WebP.">
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setImageFile(event.target.files?.[0] || null)} />
          </MobileField>
          <button className="mobile-primary-button" type="submit" disabled={busy}>
            <Save size={15} aria-hidden="true" /> {busy ? 'Saving...' : 'Save service'}
          </button>
        </form>
      </MobileSheet>

      <MobileSheet open={Boolean(hideTarget)} title="Remove this service?" onClose={() => setHideTarget(null)}>
        <p className="mobile-sheet-copy">“{hideTarget?.title || ''}” will be removed from your listings. Your past bookings are not affected.</p>
        <div className="mobile-sheet-actions">
          <button className="mobile-secondary-button" type="button" onClick={() => setHideTarget(null)}>Cancel</button>
          <button className="mobile-danger-button" type="button" disabled={busy} onClick={confirmHide}><Trash2 size={15} aria-hidden="true" /> Remove service</button>
        </div>
      </MobileSheet>
    </MobileScreen>
  )
}

function PortfolioScreen() {
  const load = useCallback(() => servicesApi.portfolios(), [])
  const { data, loading, error, reload } = useMobileResource(load)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyPortfolio)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)

  function openNew() {
    setEditing('new')
    setForm(emptyPortfolio)
    setActionError('')
  }

  function openEdit(item) {
    setEditing(item)
    setForm({ title: item.title || '', description: item.description || '', image: null })
    setActionError('')
  }

  function closeEditor() {
    setEditing(null)
    setForm(emptyPortfolio)
  }

  async function savePortfolio(event) {
    event.preventDefault()
    setBusy(true)
    setNotice('')
    setActionError('')
    try {
      if (editing && editing !== 'new') {
        await servicesApi.updatePortfolio(editing.id, { title: form.title, description: form.description })
        setNotice('Portfolio details updated.')
      } else {
        const payload = new FormData()
        payload.append('title', form.title)
        payload.append('description', form.description)
        if (form.image) payload.append('image', form.image)
        await servicesApi.addPortfolio(payload)
        setNotice('Work photo added.')
      }
      closeEditor()
      await reload()
    } catch (saveError) {
      setActionError(saveError.message)
    } finally {
      setBusy(false)
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    setBusy(true)
    setActionError('')
    try {
      await servicesApi.removePortfolio(deleteTarget.id)
      setNotice('Photo removed from your portfolio.')
      setDeleteTarget(null)
      await reload()
    } catch (deleteError) {
      setActionError(deleteError.message)
      setDeleteTarget(null)
    } finally {
      setBusy(false)
    }
  }

  const portfolios = data?.portfolios || []

  return (
    <MobileScreen
      title="Portfolio"
      subtitle="Show clients what your work looks like."
      action={<button className="mobile-round-button" type="button" onClick={openNew} aria-label="Add a portfolio photo"><Plus size={18} aria-hidden="true" /></button>}
    >
      <MobileNotice error={actionError || error} message={notice} />
      {loading ? <MobileLoading label="Loading your portfolio..." /> : portfolios.length === 0 ? (
        <MobileEmpty title="No work photos yet" text="Add before-and-after photos to help clients choose you with confidence." actionLabel="Add a photo" onAction={openNew} />
      ) : (
        <div className="mobile-card-stack">
          {portfolios.map((item) => (
            <MobileCard
              key={item.id}
              title={item.title}
              meta={item.description || 'Gardening work sample'}
              footer={
                <div className="mobile-row-actions">
                  <button className="mobile-text-button" type="button" onClick={() => openEdit(item)}><Pencil size={14} aria-hidden="true" /> Edit</button>
                  <button className="mobile-text-button is-danger" type="button" onClick={() => setDeleteTarget(item)}><Trash2 size={14} aria-hidden="true" /> Delete</button>
                </div>
              }
            >
              <img className="mobile-portfolio-image" src={servicesApi.imageUrl(item.id)} alt={`Work sample: ${item.title}`} loading="lazy" />
            </MobileCard>
          ))}
        </div>
      )}

      <MobileSheet open={Boolean(editing)} title={editing && editing !== 'new' ? 'Edit work photo' : 'Add work photo'} onClose={closeEditor}>
        <form className="mobile-form" onSubmit={savePortfolio}>
          <MobileField label="Title">
            <input required maxLength="180" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="e.g. Front yard cleanup" />
          </MobileField>
          <MobileField label="Description">
            <textarea rows="3" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="What did you do and what changed?" />
          </MobileField>
          {(editing === 'new' || !editing) && (
            <MobileField label="Photo" hint="JPG, PNG, or WebP.">
              <input type="file" required accept="image/jpeg,image/png,image/webp" onChange={(event) => setForm({ ...form, image: event.target.files?.[0] || null })} />
            </MobileField>
          )}
          <button className="mobile-primary-button" type="submit" disabled={busy}><Save size={15} aria-hidden="true" /> {busy ? 'Saving...' : 'Save photo'}</button>
        </form>
      </MobileSheet>

      <MobileSheet open={Boolean(deleteTarget)} title="Delete this photo?" onClose={() => setDeleteTarget(null)}>
        <p className="mobile-sheet-copy">“{deleteTarget?.title || ''}” will be removed from your portfolio. This cannot be undone.</p>
        <div className="mobile-sheet-actions">
          <button className="mobile-secondary-button" type="button" onClick={() => setDeleteTarget(null)}>Cancel</button>
          <button className="mobile-danger-button" type="button" disabled={busy} onClick={confirmDelete}><Trash2 size={15} aria-hidden="true" /> Delete photo</button>
        </div>
      </MobileSheet>
    </MobileScreen>
  )
}

function ScheduleScreen() {
  const load = useCallback(async () => {
    const [profileResult, datesResult, bookingsResult] = await Promise.all([
      profileApi.get(),
      profileApi.listUnavailableDates(),
      bookingsApi.list().catch(() => ({ bookings: [] })),
    ])
    return {
      form: buildProfileForm(profileResult, initialProfile),
      blocked: datesResult.unavailableDates || [],
      bookings: bookingsResult.bookings || [],
    }
  }, [])
  const { data, loading, error, reload } = useMobileResource(load)
  const [form, setForm] = useState(null)
  const [blockForm, setBlockForm] = useState({ startDate: '', endDate: '', reason: '' })
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const [removeTarget, setRemoveTarget] = useState(null)

  const activeForm = form || data?.form
  const blocked = data?.blocked || []

  function toggleDay(code) {
    if (!activeForm) return
    const current = Array.isArray(activeForm.workingDays) ? activeForm.workingDays : []
    const next = current.includes(code) ? current.filter((day) => day !== code) : [...current, code]
    setForm({ ...activeForm, workingDays: next })
  }

  async function saveHours(event) {
    event.preventDefault()
    if (!activeForm) return
    setBusy(true)
    setNotice('')
    setActionError('')
    try {
      await profileApi.update({
        ...activeForm,
        workingDays: activeForm.workingDays || [],
      })
      setNotice('Work schedule saved.')
      await reload()
      setForm(null)
    } catch (saveError) {
      setActionError(saveError.message)
    } finally {
      setBusy(false)
    }
  }

  async function addBlockedDate(event) {
    event.preventDefault()
    if (!blockForm.startDate) return
    setBusy(true)
    setNotice('')
    setActionError('')
    try {
      await profileApi.addUnavailableDate({
        startDate: blockForm.startDate,
        endDate: blockForm.endDate || blockForm.startDate,
        reason: blockForm.reason,
      })
      setBlockForm({ startDate: '', endDate: '', reason: '' })
      setNotice('Unavailable date added.')
      await reload()
    } catch (blockError) {
      setActionError(blockError.message)
    } finally {
      setBusy(false)
    }
  }

  async function confirmRemoveBlock() {
    if (!removeTarget) return
    setBusy(true)
    setActionError('')
    try {
      await profileApi.deleteUnavailableDate(removeTarget.id)
      setRemoveTarget(null)
      setNotice('Blocked date removed.')
      await reload()
    } catch (removeError) {
      setActionError(removeError.message)
      setRemoveTarget(null)
    } finally {
      setBusy(false)
    }
  }

  async function blockCalendarDate(dateKey, reason) {
    setBusy(true)
    setNotice('')
    setActionError('')
    try {
      await profileApi.addUnavailableDate({
        startDate: dateKey,
        endDate: dateKey,
        reason: reason || 'Blocked from schedule calendar',
      })
      setNotice(`${dateKey} marked unavailable.`)
      await reload()
    } catch (blockError) {
      setActionError(blockError.message)
    } finally {
      setBusy(false)
    }
  }

  async function removeCalendarBlock(blockId) {
    setBusy(true)
    setNotice('')
    setActionError('')
    try {
      await profileApi.deleteUnavailableDate(blockId)
      setNotice('Blocked date removed.')
      await reload()
    } catch (removeError) {
      setActionError(removeError.message)
    } finally {
      setBusy(false)
    }
  }

  if (loading && !data) return <MobileScreen title="Schedule"><MobileLoading label="Loading your schedule..." /></MobileScreen>

  return (
    <MobileScreen title="Schedule" subtitle="Set your working hours and blocked dates.">
      <MobileNotice error={actionError || error} message={notice} />
      <MobileScheduleCalendar
        workingDays={activeForm?.workingDays || []}
        blocked={blocked}
        bookings={data?.bookings || []}
        loading={loading}
        busy={busy}
        maxConcurrentJobs={activeForm?.maxConcurrentJobs || 1}
        crewSize={activeForm?.crewSize || 1}
        onBlockDate={blockCalendarDate}
        onRemoveBlock={removeCalendarBlock}
      />
      <form className="mobile-panel-form" onSubmit={saveHours}>
        <section className="mobile-panel">
          <h2>Working days</h2>
          <div className="mobile-day-grid">
            {WEEKDAY_OPTIONS.map((day) => {
              const selected = (activeForm?.workingDays || []).includes(day.code)
              return (
                <button
                  key={day.code}
                  type="button"
                  className={selected ? 'mobile-day is-active' : 'mobile-day'}
                  aria-pressed={selected}
                  onClick={() => toggleDay(day.code)}
                >
                  {day.short}
                </button>
              )
            })}
          </div>
        </section>
        <section className="mobile-panel">
          <h2>Daily hours</h2>
          <div className="mobile-form-row">
            <MobileField label="Start">
              <input type="time" value={activeForm?.workStartTime || '08:00'} onChange={(event) => setForm({ ...activeForm, workStartTime: event.target.value })} />
            </MobileField>
            <MobileField label="End">
              <input type="time" value={activeForm?.workEndTime || '17:00'} onChange={(event) => setForm({ ...activeForm, workEndTime: event.target.value })} />
            </MobileField>
          </div>
          <MobileField label="Availability notes">
            <textarea rows="2" value={activeForm?.availabilityNotes || ''} onChange={(event) => setForm({ ...activeForm, availabilityNotes: event.target.value })} placeholder="Optional notes for clients" />
          </MobileField>
          <button className="mobile-primary-button" type="submit" disabled={busy || !activeForm}><Check size={15} aria-hidden="true" /> {busy ? 'Saving...' : 'Save work schedule'}</button>
        </section>
      </form>

      <section className="mobile-section">
        <div className="mobile-section-heading"><h2>Blocked dates</h2></div>
        <form className="mobile-panel-form" onSubmit={addBlockedDate}>
          <div className="mobile-form-row">
            <MobileField label="From">
              <input type="date" required value={blockForm.startDate} onChange={(event) => setBlockForm({ ...blockForm, startDate: event.target.value })} />
            </MobileField>
            <MobileField label="To">
              <input type="date" min={blockForm.startDate || undefined} value={blockForm.endDate} onChange={(event) => setBlockForm({ ...blockForm, endDate: event.target.value })} />
            </MobileField>
          </div>
          <MobileField label="Reason">
            <input value={blockForm.reason} onChange={(event) => setBlockForm({ ...blockForm, reason: event.target.value })} placeholder="Optional" />
          </MobileField>
          <button className="mobile-secondary-button" type="submit" disabled={busy}><CalendarDays size={15} aria-hidden="true" /> Block these dates</button>
        </form>

        {blocked.length === 0 ? (
          <p className="mobile-muted">No blocked dates yet.</p>
        ) : (
          <div className="mobile-card-stack">
            {blocked.map((item) => (
              <MobileCard
                key={item.id}
                title={`${shortDate(item.start_date)}${item.end_date && item.end_date !== item.start_date ? ` – ${shortDate(item.end_date)}` : ''}`}
                meta={item.reason || 'Unavailable'}
                footer={<button className="mobile-text-button is-danger" type="button" onClick={() => setRemoveTarget(item)}><Trash2 size={14} aria-hidden="true" /> Remove</button>}
              />
            ))}
          </div>
        )}
      </section>

      <MobileSheet open={Boolean(removeTarget)} title="Remove blocked date?" onClose={() => setRemoveTarget(null)}>
        <p className="mobile-sheet-copy">{removeTarget?.start_date === removeTarget?.end_date ? removeTarget?.start_date : `${removeTarget?.start_date} – ${removeTarget?.end_date}`} will become available again.</p>
        <div className="mobile-sheet-actions">
          <button className="mobile-secondary-button" type="button" onClick={() => setRemoveTarget(null)}>Cancel</button>
          <button className="mobile-danger-button" type="button" disabled={busy} onClick={confirmRemoveBlock}><Trash2 size={15} aria-hidden="true" /> Remove block</button>
        </div>
      </MobileSheet>
    </MobileScreen>
  )
}

function ProfileScreen() {
  const load = useCallback(() => profileApi.get(), [])
  const { data, loading, error, reload } = useMobileResource(load)
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')

  const activeForm = form || (data ? buildProfileForm(data, initialProfile) : null)

  async function saveProfile(event) {
    event.preventDefault()
    if (!activeForm) return
    setBusy(true)
    setNotice('')
    setActionError('')
    try {
      await profileApi.update(activeForm)
      setNotice('Profile saved.')
      setForm(null)
      await reload()
    } catch (saveError) {
      setActionError(saveError.message)
    } finally {
      setBusy(false)
    }
  }

  async function uploadAvatar(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setBusy(true)
    setNotice('')
    setActionError('')
    try {
      const result = await profileApi.uploadAvatar(file)
      setForm((current) => ({ ...(current || buildProfileForm(data, initialProfile)), avatarPath: result.avatarPath }))
      setNotice('Profile picture updated.')
      await reload()
    } catch (uploadError) {
      setActionError(uploadError.message)
    } finally {
      setBusy(false)
    }
  }

  if (loading && !data) return <MobileScreen title="Profile"><MobileLoading label="Loading your profile..." /></MobileScreen>

  return (
    <MobileScreen title="Profile" subtitle="Your business details clients will see.">
      <MobileNotice error={actionError || error} message={notice} />
      <form className="mobile-panel-form" onSubmit={saveProfile}>
        <section className="mobile-panel mobile-profile-summary">
          <div className="mobile-avatar-large" aria-hidden="true">{(activeForm?.firstName || 'G').charAt(0)}</div>
          <div>
            <strong>{[activeForm?.firstName, activeForm?.lastName].filter(Boolean).join(' ') || 'Gardener'}</strong>
            <span>{activeForm?.businessName || 'Your gardening business'}</span>
          </div>
          <label className="mobile-text-button">
            <ImageIcon size={14} aria-hidden="true" /> Photo
            <input className="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadAvatar} />
          </label>
        </section>
        <section className="mobile-panel">
          <h2>Basic details</h2>
          <div className="mobile-form-row">
            <MobileField label="First name"><input required value={activeForm?.firstName || ''} onChange={(event) => setForm({ ...activeForm, firstName: event.target.value })} /></MobileField>
            <MobileField label="Last name"><input required value={activeForm?.lastName || ''} onChange={(event) => setForm({ ...activeForm, lastName: event.target.value })} /></MobileField>
          </div>
          <MobileField label="Mobile number"><input type="tel" value={activeForm?.phone || ''} onChange={(event) => setForm({ ...activeForm, phone: event.target.value })} /></MobileField>
        </section>
        <section className="mobile-panel">
          <h2>Gardening business</h2>
          <MobileField label="Business name"><input value={activeForm?.businessName || ''} onChange={(event) => setForm({ ...activeForm, businessName: event.target.value })} /></MobileField>
          <MobileField label="Short bio"><textarea rows="3" value={activeForm?.description || ''} onChange={(event) => setForm({ ...activeForm, description: event.target.value })} placeholder="Tell clients about your approach and experience." /></MobileField>
          <div className="mobile-form-row">
            <MobileField label="Service area"><input value={activeForm?.serviceArea || ''} onChange={(event) => setForm({ ...activeForm, serviceArea: event.target.value })} /></MobileField>
            <MobileField label="Years of experience"><input type="number" min="0" value={activeForm?.yearsOfExperience || ''} onChange={(event) => setForm({ ...activeForm, yearsOfExperience: event.target.value })} /></MobileField>
          </div>
          <button className="mobile-primary-button" type="submit" disabled={busy || !activeForm}><Save size={15} aria-hidden="true" /> {busy ? 'Saving...' : 'Save profile'}</button>
        </section>
      </form>
    </MobileScreen>
  )
}

function ClerksScreen() {
  const load = useCallback(() => profileApi.listMyClerks(), [])
  const { data, loading, error, reload } = useMobileResource(load)
  const [mode, setMode] = useState('create')
  const [createForm, setCreateForm] = useState(emptyClerk)
  const [assignForm, setAssignForm] = useState({ email: '', notes: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const [revokeTarget, setRevokeTarget] = useState(null)

  async function createClerk(event) {
    event.preventDefault()
    setBusy(true)
    setNotice('')
    setActionError('')
    try {
      await profileApi.createMyClerk(createForm)
      setCreateForm(emptyClerk)
      setNotice('Staff login created.')
      await reload()
    } catch (saveError) {
      setActionError(saveError.message)
    } finally {
      setBusy(false)
    }
  }

  async function assignClerk(event) {
    event.preventDefault()
    setBusy(true)
    setNotice('')
    setActionError('')
    try {
      await profileApi.assignExistingClerk(assignForm)
      setAssignForm({ email: '', notes: '' })
      setNotice('Staff member added to your team.')
      await reload()
    } catch (saveError) {
      setActionError(saveError.message)
    } finally {
      setBusy(false)
    }
  }

  async function confirmRevoke() {
    if (!revokeTarget) return
    setBusy(true)
    setActionError('')
    try {
      await profileApi.revokeMyClerk(revokeTarget.assignment_id)
      setRevokeTarget(null)
      setNotice('Staff access removed.')
      await reload()
    } catch (removeError) {
      setActionError(removeError.message)
      setRevokeTarget(null)
    } finally {
      setBusy(false)
    }
  }

  const clerks = data?.clerks || []

  return (
    <MobileScreen title="My staff" subtitle="Trusted helpers can manage your workspace.">
      <MobileNotice error={actionError || error} message={notice} />
      <section className="mobile-panel">
        <h2>Add staff</h2>
        <MobileTabs
          tabs={[{ id: 'create', label: 'Create login' }, { id: 'assign', label: 'Existing clerk' }]}
          active={mode}
          onChange={(tab) => { setMode(tab); setActionError('') }}
        />
        {mode === 'create' ? (
          <form className="mobile-form" onSubmit={createClerk}>
            <div className="mobile-form-row">
              <MobileField label="First name"><input required maxLength="100" value={createForm.firstName} onChange={(event) => setCreateForm({ ...createForm, firstName: event.target.value })} /></MobileField>
              <MobileField label="Last name"><input required maxLength="100" value={createForm.lastName} onChange={(event) => setCreateForm({ ...createForm, lastName: event.target.value })} /></MobileField>
            </div>
            <MobileField label="Email"><input type="email" required maxLength="255" value={createForm.email} onChange={(event) => setCreateForm({ ...createForm, email: event.target.value })} /></MobileField>
            <MobileField label="Mobile number"><input type="tel" maxLength="30" value={createForm.phone} onChange={(event) => setCreateForm({ ...createForm, phone: event.target.value })} /></MobileField>
            <MobileField label="Starting password" hint="8–72 characters. Share it with your staff member.">
              <span className="mobile-password-field">
                <input type={showPassword ? 'text' : 'password'} required minLength="8" maxLength="72" value={createForm.password} onChange={(event) => setCreateForm({ ...createForm, password: event.target.value })} />
                <button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
                  {showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                </button>
              </span>
            </MobileField>
            <MobileField label="What do they help with?"><input value={createForm.notes} onChange={(event) => setCreateForm({ ...createForm, notes: event.target.value })} /></MobileField>
            <button className="mobile-primary-button" type="submit" disabled={busy}><Users size={15} aria-hidden="true" /> {busy ? 'Creating...' : 'Create staff login'}</button>
          </form>
        ) : (
          <form className="mobile-form" onSubmit={assignClerk}>
            <MobileField label="Existing clerk email"><input type="email" required value={assignForm.email} onChange={(event) => setAssignForm({ ...assignForm, email: event.target.value })} /></MobileField>
            <MobileField label="What do they help with?"><input value={assignForm.notes} onChange={(event) => setAssignForm({ ...assignForm, notes: event.target.value })} /></MobileField>
            <button className="mobile-primary-button" type="submit" disabled={busy}><Users size={15} aria-hidden="true" /> {busy ? 'Adding...' : 'Add to my team'}</button>
          </form>
        )}
      </section>

      <section className="mobile-section">
        <div className="mobile-section-heading"><h2>Your team ({clerks.length})</h2></div>
        {loading ? <MobileLoading label="Loading your team..." /> : clerks.length === 0 ? (
          <p className="mobile-muted">No staff members added yet.</p>
        ) : (
          <div className="mobile-card-stack">
            {clerks.map((clerk) => (
              <MobileCard
                key={clerk.assignment_id}
                title={clerk.clerk_name || 'Staff member'}
                meta={`${clerk.email || ''}${clerk.phone ? ` · ${clerk.phone}` : ''}`}
                status="Active"
                footer={<button className="mobile-text-button is-danger" type="button" onClick={() => setRevokeTarget(clerk)}><Trash2 size={14} aria-hidden="true" /> Remove access</button>}
              >
                <p className="mobile-inline-note"><Clock size={12} aria-hidden="true" /> {clerk.notes || 'Schedule, services, and payment checks.'}</p>
              </MobileCard>
            ))}
          </div>
        )}
      </section>

      <MobileSheet open={Boolean(revokeTarget)} title="Remove staff access?" onClose={() => setRevokeTarget(null)}>
        <p className="mobile-sheet-copy">{revokeTarget?.clerk_name || 'This staff member'} will stop managing your schedule, services, and payment checks immediately.</p>
        <div className="mobile-sheet-actions">
          <button className="mobile-secondary-button" type="button" onClick={() => setRevokeTarget(null)}>Cancel</button>
          <button className="mobile-danger-button" type="button" disabled={busy} onClick={confirmRevoke}><Trash2 size={15} aria-hidden="true" /> Remove access</button>
        </div>
      </MobileSheet>
    </MobileScreen>
  )
}

export default function MobileGardenerBusiness({ screen }) {
  if (screen === 'portfolio') return <PortfolioScreen />
  if (screen === 'clerks') return <ClerksScreen />
  if (screen === 'schedule') return <ScheduleScreen />
  if (screen === 'profile') return <ProfileScreen />
  return <ServicesScreen />
}
