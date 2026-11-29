import { useCallback, useState } from 'react'
import { ImageIcon, Save } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { buildProfileForm, initialProfile, profileApi } from '../services/profiles'
import { useMobileResource } from './mobileHelpers'
import { MobileField, MobileLoading, MobileNotice, MobileScreen } from './MobileUi'

export default function MobileClientProfile() {
  const { user } = useAuth()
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
      setForm(null)
      setNotice('Profile saved.')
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

  const displayName = [activeForm?.firstName, activeForm?.lastName].filter(Boolean).join(' ') || 'Client'
  const avatarUrl = activeForm?.avatarPath ? profileApi.avatarUrl(user?.id) : null

  return (
    <MobileScreen title="Profile" subtitle="Details gardeners see when you contact them.">
      <MobileNotice error={actionError || error} message={notice} />

      <form className="mobile-panel-form" onSubmit={saveProfile}>
        <section className="mobile-panel mobile-profile-summary">
          {avatarUrl ? (
            <img className="mobile-avatar-large is-image" src={avatarUrl} alt={`${displayName}'s profile photo`} />
          ) : (
            <div className="mobile-avatar-large" aria-hidden="true">{displayName.charAt(0)}</div>
          )}
          <div>
            <strong>{displayName}</strong>
            <span>{activeForm?.city || 'Zamboanga City'}</span>
          </div>
          <label className="mobile-text-button">
            <ImageIcon size={14} aria-hidden="true" /> Photo
            <input className="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadAvatar} disabled={busy} />
          </label>
        </section>

        <section className="mobile-panel">
          <h2>Basic details</h2>
          <div className="mobile-form-row">
            <MobileField label="First name"><input required value={activeForm?.firstName || ''} onChange={(event) => setForm({ ...activeForm, firstName: event.target.value })} /></MobileField>
            <MobileField label="Last name"><input required value={activeForm?.lastName || ''} onChange={(event) => setForm({ ...activeForm, lastName: event.target.value })} /></MobileField>
          </div>
          <MobileField label="Mobile number"><input type="tel" value={activeForm?.phone || ''} onChange={(event) => setForm({ ...activeForm, phone: event.target.value })} /></MobileField>
          <MobileField label="Address"><input value={activeForm?.address || ''} onChange={(event) => setForm({ ...activeForm, address: event.target.value })} placeholder="Street and barangay" /></MobileField>
          <MobileField label="City"><input value={activeForm?.city || ''} onChange={(event) => setForm({ ...activeForm, city: event.target.value })} /></MobileField>
          <MobileField label="About your garden" hint="Optional">
            <textarea rows="3" value={activeForm?.bio || ''} onChange={(event) => setForm({ ...activeForm, bio: event.target.value })} placeholder="Tell gardeners what kind of help you usually need." />
          </MobileField>
          <button className="mobile-primary-button" type="submit" disabled={busy || !activeForm}>
            <Save size={15} aria-hidden="true" /> {busy ? 'Saving...' : 'Save profile'}
          </button>
        </section>
      </form>
    </MobileScreen>
  )
}
