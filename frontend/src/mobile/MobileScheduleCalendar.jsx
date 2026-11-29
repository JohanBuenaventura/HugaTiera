import { useMemo, useState } from 'react'
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react'
import { formatStatusLabel } from '../services/bookings'
import { parseWorkingDaysArray } from '../services/profiles'
import { MobileLoading } from './MobileUi'

const WEEKDAY_HEADER = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const JS_DAY_TO_CODE = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]
const ACTIVE_STATUSES = ['pending', 'accepted', 'in_progress']

function toDateKey(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function dateKeyFromValue(value) {
  if (!value) return null
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return null
  return toDateKey(parsed)
}

function dateFromKey(key) {
  const [y, m, d] = String(key).split('-').map(Number)
  return new Date(y, m - 1, d)
}

function readableDate(key) {
  const parsed = dateFromKey(key)
  if (Number.isNaN(parsed.getTime())) return key
  return parsed.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
}

function timeLabel(value) {
  if (!value) return 'Time TBD'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return 'Time TBD'
  return parsed.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

function bookingTimeRange(booking) {
  const start = timeLabel(booking.scheduled_start)
  if (!booking.scheduled_end) return start
  const end = timeLabel(booking.scheduled_end)
  return start === end ? start : `${start} – ${end}`
}

export default function MobileScheduleCalendar({
  workingDays,
  blocked,
  bookings,
  loading,
  busy,
  maxConcurrentJobs,
  crewSize,
  onBlockDate,
  onRemoveBlock,
}) {
  const todayKey = useMemo(() => toDateKey(new Date()), [])
  const [open, setOpen] = useState(false)
  const [viewMonth, setViewMonth] = useState(() => {
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() }
  })
  const [selectedDate, setSelectedDate] = useState(todayKey)
  const [reason, setReason] = useState('')

  const days = useMemo(() => parseWorkingDaysArray(workingDays), [workingDays])
  const safeMaxJobs = Math.max(1, Number(maxConcurrentJobs) || 1)
  const safeCrewSize = Math.max(1, Number(crewSize) || 1, safeMaxJobs)
  const safeBlocked = useMemo(() => (Array.isArray(blocked) ? blocked : []), [blocked])
  const safeBookings = useMemo(() => (Array.isArray(bookings) ? bookings : []), [bookings])

  const bookingsByDate = useMemo(() => {
    const map = new Map()
    for (const booking of safeBookings) {
      if (['cancelled', 'declined'].includes(booking.status)) continue
      const startKey = dateKeyFromValue(booking.scheduled_start)
      if (!startKey) continue
      const endKey = dateKeyFromValue(booking.scheduled_end) || startKey
      const cursor = dateFromKey(startKey)
      const last = dateFromKey(endKey)
      let guard = 0
      while (cursor <= last && guard < 90) {
        const key = toDateKey(cursor)
        if (!map.has(key)) map.set(key, [])
        map.get(key).push(booking)
        cursor.setDate(cursor.getDate() + 1)
        guard += 1
      }
    }
    return map
  }, [safeBookings])

  const activeCount = useMemo(
    () => safeBookings.filter((booking) => ACTIVE_STATUSES.includes(booking.status)).length,
    [safeBookings],
  )

  const calendarCells = useMemo(() => {
    const first = new Date(viewMonth.year, viewMonth.month, 1)
    const cells = Array.from({ length: first.getDay() }, () => null)
    const dayCount = new Date(viewMonth.year, viewMonth.month + 1, 0).getDate()

    for (let day = 1; day <= dayCount; day += 1) {
      const date = new Date(viewMonth.year, viewMonth.month, day)
      const key = toDateKey(date)
      const dayBlocks = safeBlocked.filter((item) => item.start_date <= key && item.end_date >= key)
      const dayBookings = bookingsByDate.get(key) || []
      const activeBookings = dayBookings.filter((item) => ACTIVE_STATUSES.includes(item.status))
      const workersUsed = activeBookings.reduce((sum, item) => sum + Math.max(1, Number(item.workers_required) || 1), 0)
      cells.push({
        day,
        key,
        isToday: key === todayKey,
        isWorkingDay: days.includes(JS_DAY_TO_CODE[date.getDay()]),
        isBlocked: dayBlocks.length > 0,
        activeCount: activeBookings.length,
        reservedCount: activeBookings.filter((item) => item.booking_stage !== 'booked').length,
        completedCount: dayBookings.filter((item) => item.status === 'completed').length,
        isAtCapacity: activeBookings.length >= safeMaxJobs || workersUsed >= safeCrewSize,
      })
    }
    return cells
  }, [viewMonth, safeBlocked, bookingsByDate, todayKey, days, safeMaxJobs, safeCrewSize])

  const selectedInfo = useMemo(() => {
    const date = dateFromKey(selectedDate)
    const dayBlocks = safeBlocked.filter((item) => item.start_date <= selectedDate && item.end_date >= selectedDate)
    const dayBookings = bookingsByDate.get(selectedDate) || []
    const activeBookings = dayBookings.filter((item) => ACTIVE_STATUSES.includes(item.status))
    const workersUsed = activeBookings.reduce((sum, item) => sum + Math.max(1, Number(item.workers_required) || 1), 0)
    return {
      readable: readableDate(selectedDate),
      isWorkingDay: days.includes(JS_DAY_TO_CODE[date.getDay()]),
      isBlocked: dayBlocks.length > 0,
      dayBlocks,
      dayBookings,
      isAtCapacity: activeBookings.length >= safeMaxJobs || workersUsed >= safeCrewSize,
    }
  }, [selectedDate, safeBlocked, bookingsByDate, days, safeMaxJobs, safeCrewSize])

  function shiftMonth(delta) {
    setViewMonth((current) => {
      const next = new Date(current.year, current.month + delta, 1)
      return { year: next.getFullYear(), month: next.getMonth() }
    })
  }

  function jumpToToday() {
    const now = new Date()
    setViewMonth({ year: now.getFullYear(), month: now.getMonth() })
    setSelectedDate(todayKey)
  }

  function blockSelectedDate(event) {
    event.preventDefault()
    if (selectedInfo.isBlocked || busy) return
    onBlockDate(selectedDate, reason.trim())
    setReason('')
  }

  return (
    <section className="mobile-panel mobile-calendar-panel">
      <button
        type="button"
        className="mobile-calendar-toggle"
        aria-expanded={open}
        aria-controls="mobile-schedule-calendar-body"
        onClick={() => setOpen((current) => !current)}
      >
        <span className="mobile-calendar-toggle-icon" aria-hidden="true"><CalendarDays size={18} /></span>
        <span className="mobile-calendar-toggle-copy">
          <strong>Schedule calendar</strong>
          <small>{activeCount} active job{activeCount === 1 ? '' : 's'} · {safeBlocked.length} blocked date{safeBlocked.length === 1 ? '' : 's'}</small>
        </span>
        <span className="mobile-calendar-toggle-label">
          {open ? 'Close' : 'Open'}
          {open ? <ChevronUp size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
        </span>
      </button>

      {open && (
        <div className="mobile-calendar-body" id="mobile-schedule-calendar-body">
          {loading && <MobileLoading label="Loading calendar..." />}
          <div className="mobile-calendar-toolbar">
            <button type="button" className="mobile-round-button" aria-label="Previous month" onClick={() => shiftMonth(-1)}>
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            <strong>{MONTH_NAMES[viewMonth.month]} {viewMonth.year}</strong>
            <button type="button" className="mobile-round-button" aria-label="Next month" onClick={() => shiftMonth(1)}>
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
          <button type="button" className="mobile-text-button" onClick={jumpToToday}>Jump to today</button>

          <div className="mobile-calendar-legend" aria-label="Calendar legend">
            <span><i className="mobile-cal-dot is-booked" aria-hidden="true" /> Booked</span>
            <span><i className="mobile-cal-dot is-reserved" aria-hidden="true" /> Reserved</span>
            <span><i className="mobile-cal-dot is-completed" aria-hidden="true" /> Done</span>
            <span><i className="mobile-cal-dot is-blocked" aria-hidden="true" /> Blocked</span>
            <span><i className="mobile-cal-dot is-offday" aria-hidden="true" /> Off day</span>
          </div>

          <div className="mobile-calendar-weekdays" aria-hidden="true">
            {WEEKDAY_HEADER.map((label) => <span key={label}>{label}</span>)}
          </div>
          <div className="mobile-calendar-grid" role="group" aria-label={`${MONTH_NAMES[viewMonth.month]} ${viewMonth.year}`}>
            {calendarCells.map((cell, index) => {
              if (!cell) {
                return <div className="mobile-cal-day is-empty" key={`empty-${index}`} aria-hidden="true" />
              }
              const selected = cell.key === selectedDate
              return (
                <button
                  key={cell.key}
                  type="button"
                  aria-pressed={selected}
                  aria-label={`${cell.key}: ${cell.activeCount} active job${cell.activeCount === 1 ? '' : 's'}${cell.isBlocked ? ', blocked' : ''}${cell.isWorkingDay ? '' : ', off day'}`}
                  className={[
                    'mobile-cal-day',
                    cell.isToday ? 'is-today' : '',
                    selected ? 'is-selected' : '',
                    cell.isWorkingDay ? '' : 'is-offday',
                    cell.isBlocked ? 'is-blocked' : '',
                    cell.isAtCapacity ? 'is-full' : '',
                  ].filter(Boolean).join(' ')}
                  onClick={() => setSelectedDate(cell.key)}
                >
                  <span className="mobile-cal-day-num">{cell.day}</span>
                  {(cell.activeCount > 0 || cell.completedCount > 0) && (
                    <span className="mobile-cal-indicators" aria-hidden="true">
                      {cell.reservedCount > 0 && <i />}
                      {cell.activeCount > cell.reservedCount && <i />}
                      {cell.completedCount > 0 && <i />}
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          <div className="mobile-calendar-detail">
            <strong>{selectedInfo.readable}</strong>
            <div className="mobile-calendar-flags">
              <span>{selectedInfo.isWorkingDay ? 'Working day' : 'Off day'}</span>
              {selectedInfo.isBlocked && <span className="is-warning">Blocked</span>}
              {selectedInfo.isAtCapacity && <span>Full</span>}
            </div>

            {selectedInfo.dayBlocks.map((block) => (
              <div className="mobile-calendar-block" key={block.id}>
                <span>{block.reason || 'Unavailable'}</span>
                <button
                  type="button"
                  className="mobile-text-button is-danger"
                  disabled={busy}
                  onClick={() => onRemoveBlock(block.id)}
                >
                  Remove
                </button>
              </div>
            ))}

            {selectedInfo.dayBookings.length === 0 ? (
              <p className="mobile-muted">No jobs scheduled for this day.</p>
            ) : (
              <div className="mobile-calendar-jobs">
                {selectedInfo.dayBookings.slice(0, 4).map((booking) => (
                  <div className="mobile-calendar-job" key={booking.id}>
                    <strong>{booking.service_title || 'Gardening service'}</strong>
                    <span>{formatStatusLabel(booking.booking_stage || booking.status)}</span>
                    <small>{booking.client_name || 'Client'} · {bookingTimeRange(booking)}</small>
                  </div>
                ))}
                {selectedInfo.dayBookings.length > 4 && (
                  <small>+{selectedInfo.dayBookings.length - 4} more</small>
                )}
              </div>
            )}

            <form className="mobile-calendar-block-form" onSubmit={blockSelectedDate}>
              <input
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Reason (optional)"
                aria-label="Reason for blocking this date"
              />
              <button
                type="submit"
                className="mobile-secondary-button"
                disabled={busy || selectedInfo.isBlocked}
              >
                Block this date
              </button>
            </form>
          </div>
        </div>
      )}
    </section>
  )
}
