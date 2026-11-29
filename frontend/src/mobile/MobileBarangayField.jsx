import { useMemo, useState } from 'react'
import { Check, MapPin, Search } from 'lucide-react'
import { ZAMBOANGA_BARANGAYS } from '../utils/zamboangaAddress'
import { MobileField, MobileSheet } from './MobileUi'

function formatLocation(name) {
  const clean = String(name || '').replace(/\s+/g, ' ').trim()
  return clean ? `Brgy. ${clean}, Zamboanga City` : ''
}

function parseBarangay(value) {
  const withoutCity = String(value || '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/,\s*Zamboanga City\s*$/i, '')
    .replace(/^(?:Brgy\.?|Barangay)\s*/i, '')
  return ZAMBOANGA_BARANGAYS.find((name) => name.toLowerCase() === withoutCity.toLowerCase()) || ''
}

export default function MobileBarangayField({
  label = 'Location',
  value,
  onChange,
  required = false,
  placeholder = 'Brgy. ..., Zamboanga City',
  hint,
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [custom, setCustom] = useState('')
  const [showCustom, setShowCustom] = useState(false)

  const activeBarangay = parseBarangay(value)
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return ZAMBOANGA_BARANGAYS
    return ZAMBOANGA_BARANGAYS.filter((name) => name.toLowerCase().includes(needle))
  }, [query])

  function pick(name) {
    onChange({ target: { value: formatLocation(name) } })
    setOpen(false)
    setQuery('')
    setShowCustom(false)
    setCustom('')
  }

  return (
    <>
      <MobileField label={label} hint={hint}>
        <div className="mobile-location-control">
          <input
            required={required}
            value={value || ''}
            onChange={(event) => onChange(event.target.value)}
            placeholder={placeholder}
          />
          <button
            className="mobile-location-pick"
            type="button"
            onClick={() => setOpen(true)}
            aria-label={`Choose ${label.toLowerCase()} from barangay list`}
          >
            <MapPin size={16} aria-hidden="true" />
          </button>
        </div>
        {activeBarangay && <small className="mobile-location-selected">Selected: {activeBarangay}</small>}
      </MobileField>

      <MobileSheet open={open} title={`Choose ${label.toLowerCase()}`} onClose={() => setOpen(false)}>
        <div className="mobile-barangay-picker">
          <label className="mobile-barangay-search">
            <Search size={16} aria-hidden="true" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search barangay"
              aria-label="Search barangay"
            />
          </label>

          <div className="mobile-barangay-list" role="listbox" aria-label="Zamboanga City barangays">
            {filtered.map((name) => (
              <button
                key={name}
                type="button"
                role="option"
                aria-selected={activeBarangay === name}
                className={`mobile-barangay-option${activeBarangay === name ? ' is-selected' : ''}`}
                onClick={() => pick(name)}
              >
                <span>{name}</span>
                {activeBarangay === name && <Check size={15} aria-hidden="true" />}
              </button>
            ))}
            {filtered.length === 0 && (
              <p className="mobile-muted">No matching barangay. Use “Other barangay” below.</p>
            )}
            <button
              type="button"
              className="mobile-barangay-option is-other"
              onClick={() => setShowCustom(true)}
            >
              <span>Other barangay</span>
            </button>
          </div>

          {showCustom && (
            <div className="mobile-barangay-custom">
              <label>
                <span>Type the barangay name</span>
                <input
                  maxLength={80}
                  value={custom}
                  onChange={(event) => setCustom(event.target.value)}
                  placeholder="e.g., Camino Nuevo"
                />
              </label>
              <button
                className="mobile-primary-button"
                type="button"
                disabled={!custom.trim()}
                onClick={() => pick(custom)}
              >
                Use this barangay
              </button>
            </div>
          )}
        </div>
      </MobileSheet>
    </>
  )
}
