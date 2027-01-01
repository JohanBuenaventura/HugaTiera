import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ChevronDown, Leaf, MapPin, Search, X } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import AppSidebar from '../components/AppSidebar'
import PagePhotoHero from '../components/PagePhotoHero'
import { EmptyGardenIllustration, PottedPlantIllustration } from '../components/BotanicalIllustrations'
import terracePottedPlants from '../assets/terrace-potted-plants.jpg'
import { useAuth } from '../hooks/useAuth'
import { servicesApi } from '../services/services'
import { ZAMBOANGA_BARANGAYS } from '../utils/zamboangaAddress'

const POPULAR_BARANGAYS = ['Tetuan', 'Guiwan', 'Tumaga', 'Sta. Maria', 'Putik', 'Pasonanca']

function BarangayFilterDropdown({ value, onChange }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const wrapperRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    function handleClickOutside(event) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setOpen(false)
      }
    }
    function handleEscape(event) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [open])

  const trimmed = query.trim().toLowerCase()
  const filteredBarangays = trimmed
    ? ZAMBOANGA_BARANGAYS.filter((b) => b.toLowerCase().includes(trimmed)).slice(0, 12)
    : POPULAR_BARANGAYS.filter((b) => ZAMBOANGA_BARANGAYS.includes(b))

  function selectArea(nextValue) {
    onChange(nextValue)
    setOpen(false)
    setQuery('')
  }

  return (
    <div className="brgy-dropdown" ref={wrapperRef}>
      <button
        type="button"
        className="brgy-dropdown-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <MapPin size={15} strokeWidth={1.75} className="brgy-dropdown-pin" aria-hidden="true" />
        <span className={`brgy-dropdown-label${value ? ' has-value' : ''}`}>
          {value || 'All barangays'}
        </span>
        {value ? (
          <span
            key="clear"
            role="button"
            tabIndex={0}
            className="brgy-dropdown-clear icon-swap"
            aria-label="Clear barangay filter"
            onClick={(e) => {
              e.stopPropagation()
              selectArea('')
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.stopPropagation()
                e.preventDefault()
                selectArea('')
              }
            }}
          >
            <X size={13} strokeWidth={2} />
          </span>
        ) : (
          <ChevronDown
            key="chevron"
            size={15}
            strokeWidth={1.75}
            className={`brgy-dropdown-chevron icon-swap${open ? ' is-open' : ''}`}
            aria-hidden="true"
          />
        )}
      </button>

      {open && (
        <div className="brgy-dropdown-popover" role="listbox" aria-label="Choose barangay">
          <div className="brgy-dropdown-search">
            <Search size={14} strokeWidth={2} aria-hidden="true" />
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search barangay..."
              aria-label="Search barangay"
            />
          </div>
          <div className="brgy-dropdown-list">
            <button
              type="button"
              role="option"
              aria-selected={!value}
              className={`brgy-dropdown-option${!value ? ' is-selected' : ''}`}
              onClick={() => selectArea('')}
            >
              All barangays
            </button>
            {filteredBarangays.length === 0 ? (
              <p className="brgy-dropdown-empty">No barangay found.</p>
            ) : (
              filteredBarangays.map((brgy) => (
                <button
                  key={brgy}
                  type="button"
                  role="option"
                  aria-selected={value === brgy}
                  className={`brgy-dropdown-option${value === brgy ? ' is-selected' : ''}`}
                  onClick={() => selectArea(brgy)}
                >
                  {brgy}
                </button>
              ))
            )}
          </div>
          {!trimmed && (
            <p className="brgy-dropdown-hint">Type above to search all barangays.</p>
          )}
        </div>
      )}
    </div>
  )
}

function PublicHeader() {
  return (
    <header className="dashboard-header public-header">
      <div className="container public-header-inner">
        <Link className="brand" to="/">
          <span className="brand-mark" aria-hidden="true"><Leaf size={18} /></span>
          <span>Huga<span>Tiera</span></span>
        </Link>
        <div className="inline-actions">
          <Link className="text-link" to="/assistant">Garden assistant</Link>
          <Link className="button button-outline" to="/login">Sign in</Link>
        </div>
      </div>
    </header>
  )
}

export default function ServicesPage() {
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const [services, setServices] = useState([])
  const [categories, setCategories] = useState([])
  const [filters, setFilters] = useState({
    keyword: searchParams.get('keyword') || '',
    categoryId: searchParams.get('categoryId') || '',
    serviceArea: searchParams.get('serviceArea') || '',
    sort: 'newest',
  })
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    servicesApi.categories()
      .then((result) => setCategories(result.categories))
      .catch((loadError) => setError(loadError.message))
  }, [])

  useEffect(() => {
    let active = true
    const timer = setTimeout(() => {
      if (!active) return
      servicesApi.list({ ...filters, page: pagination.page })
        .then((result) => {
          if (!active) return
          setServices(result.services)
          setPagination(result.pagination)
        })
        .catch((loadError) => { if (active) setError(loadError.message) })
        .finally(() => { if (active) setLoading(false) })
    }, 220)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [filters, pagination.page])

  function changeFilter(field) {
    return (event) => {
      setLoading(true)
      setPagination((current) => ({ ...current, page: 1 }))
      setFilters((current) => ({ ...current, [field]: event.target.value }))
    }
  }

  return (
    <main className={`marketplace-page${user ? ' protected-page' : ''}${['client', 'gardener', 'clerk'].includes(user?.role) ? ' member-workspace' : ''}`} data-workspace={user?.role || 'public'}>
      {user ? <AppSidebar /> : <PublicHeader />}
      <section className="container marketplace-content">
        <PagePhotoHero
          image={terracePottedPlants}
          badge="Explore local help · Zamboanga City"
          title="Gardening services for your space."
          subtitle="Search active services from approved gardeners in Zamboanga City. Browse provider portfolios or start with an inquiry."
        />

        <form className="marketplace-filters" role="search" aria-label="Filter gardening services" onSubmit={(event) => event.preventDefault()}>
          <label className="search-field">
            <Search size={17} strokeWidth={1.75} aria-hidden="true" />
            <input aria-label="Search services, gardeners, or keywords" placeholder="Search services, gardeners, or keywords" value={filters.keyword} onChange={changeFilter('keyword')} />
            {filters.keyword && (
              <button
                type="button"
                className="inq-hub-search-clear"
                aria-label="Clear search"
                onClick={() => {
                  setLoading(true)
                  setPagination((current) => ({ ...current, page: 1 }))
                  setFilters((current) => ({ ...current, keyword: '' }))
                }}
              >
                ×
              </button>
            )}
          </label>
          <select aria-label="Filter by category" value={filters.categoryId} onChange={changeFilter('categoryId')}>
            <option value="">All categories</option>
            {categories.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}
          </select>
          <BarangayFilterDropdown
            value={filters.serviceArea}
            onChange={(nextArea) => {
              setLoading(true)
              setPagination((current) => ({ ...current, page: 1 }))
              setFilters((current) => ({ ...current, serviceArea: nextArea }))
            }}
          />
          <select aria-label="Sort services" value={filters.sort} onChange={changeFilter('sort')}>
            <option value="newest">Newest first</option>
            <option value="price_low">Lowest price</option>
            <option value="price_high">Highest price</option>
          </select>
        </form>

        {error && <div className="form-error" role="alert">{error}</div>}
        {loading && (
          <div className="marketplace-grid marketplace-card-grid" aria-busy="true" role="status" aria-label="Loading services">
            {[1, 2, 3].map((idx) => (
              <div className="dashboard-panel skeleton-stack" key={idx}>
                <div className="skeleton-line" style={{ height: '140px' }} />
                <div className="skeleton-line" />
                <div className="skeleton-line short" />
              </div>
            ))}
          </div>
        )}
        {!loading && !error && services.length === 0 && (
          <div className="botanical-empty-state" role="status">
            <EmptyGardenIllustration />
            <strong>No matching services yet</strong>
            <p>Try another keyword or category, or check back after more gardeners in Zamboanga City are approved.</p>
          </div>
        )}
        {!loading && (
          <div className="marketplace-results-bar">
            <p className="result-count" role="status" style={{ margin: 0 }}>
              {pagination.total} service{pagination.total === 1 ? '' : 's'} available
            </p>
            {(filters.keyword || filters.categoryId || filters.serviceArea || filters.sort !== 'newest') && (
              <button
                type="button"
                className="table-action"
                onClick={() => {
                  setLoading(true)
                  setPagination((current) => ({ ...current, page: 1 }))
                  setFilters({ keyword: '', categoryId: '', serviceArea: '', sort: 'newest' })
                }}
              >
                Clear filters
              </button>
            )}
          </div>
        )}

        <div className="marketplace-grid marketplace-card-grid">
          {services.map((service, idx) => {
            const coverUrl = service.image_path
              ? servicesApi.serviceImageUrl(service.id)
              : (service.first_portfolio_id ? servicesApi.imageUrl(service.first_portfolio_id) : null)
            const gardenerName = service.business_name || `${service.first_name} ${service.last_name}`
            return (
              <article className="marketplace-card visual-market-card" key={service.id} aria-labelledby={`service-title-${service.id}`}>
                <Link className="marketplace-card-media card-media-link" to={`/services/${service.id}`} aria-label={`View ${service.title}`}>
                  {coverUrl ? (
                    <img src={coverUrl} alt={`${service.title} by ${gardenerName}`} loading="lazy" />
                  ) : (
                    <div className="marketplace-card-placeholder" aria-hidden="true" style={{ padding: '10px' }}>
                      <div style={{ width: '92px', height: '92px' }}>
                        <PottedPlantIllustration variant={idx % 2 === 0 ? 'monstera' : 'orange'} />
                      </div>
                      <span>{service.category_name}</span>
                    </div>
                  )}
                  <span className="category-pill media-badge">{service.category_name}</span>
                </Link>
                <div className="marketplace-card-body">
                  <h2 id={`service-title-${service.id}`}>
                    <Link className="card-title-link" to={`/services/${service.id}`}>{service.title}</Link>
                  </h2>
                  <p>{service.description}</p>
                  <div className="service-meta">
                    <Link to={`/gardeners/${service.gardener_id}`}>{gardenerName}</Link>
                    <strong className="card-price">
                      {service.indicative_price ? `From ₱${Number(service.indicative_price).toLocaleString()}` : 'Quotation available'}
                    </strong>
                  </div>
                  <div className="marketplace-card-footer">
                    <span className="card-area"><MapPin size={13} strokeWidth={2} aria-hidden="true" /> {service.service_area}</span>
                    <Link className="card-cta" to={`/services/${service.id}`}>
                      View service <ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </article>
            )
          })}
        </div>

        {pagination.pages > 1 && (
          <nav className="pagination" aria-label="Services pagination">
            <button type="button" aria-label="Previous page" disabled={pagination.page <= 1} onClick={() => setPagination((current) => ({ ...current, page: current.page - 1 }))}>
              Previous
            </button>
            <span aria-live="polite">Page {pagination.page} of {pagination.pages}</span>
            <button type="button" aria-label="Next page" disabled={pagination.page >= pagination.pages} onClick={() => setPagination((current) => ({ ...current, page: current.page + 1 }))}>
              Next
            </button>
          </nav>
        )}
      </section>
    </main>
  )
}
