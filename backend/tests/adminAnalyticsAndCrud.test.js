const path = require('node:path')
require('dotenv').config({ path: path.join(__dirname, '..', '.env') })
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-for-suite'

const { after, before, describe, it } = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const bcrypt = require('bcryptjs')
const app = require('../app')
const { pool } = require('../config/database')

let server
let baseUrl
let adminCookie
let clientCookie
let adminId
let clientId
let gardenerId
let createdUserIds = []
let createdCategoryIds = []
let createdAddonIds = []
let createdServiceIds = []
let createdInquiryIds = []
let createdBookingIds = []
let createdReviewIds = []
let createdReportIds = []
let baseCategoryId

async function api(urlPath, options = {}) {
  const response = await fetch(`${baseUrl}${urlPath}`, options)
  const text = await response.text()
  let data = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = text
  }
  return { status: response.status, headers: response.headers, data }
}

function cookieFrom(res) {
  return res.headers.get('set-cookie').split(';')[0]
}

describe('Admin Real-DB Analytics & Complete Safe CRUD', () => {
  before(async () => {
    const [[dbRow]] = await pool.query('SELECT DATABASE() AS db')
    assert.equal(dbRow.db, 'hugatiera_db_migration_test', 'Must run against hugatiera_db_migration_test')

    server = http.createServer(app)
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    baseUrl = `http://127.0.0.1:${server.address().port}/api`

    const stamp = Date.now()
    const hash = await bcrypt.hash('TestPass123!', 10)

    const [adminRes] = await pool.execute(
      'INSERT INTO users (email, password_hash, role, first_name, last_name) VALUES (?, ?, "administrator", "Admin", "Analytics")',
      [`admin.crud.${stamp}@hugatiera.test`, hash],
    )
    adminId = adminRes.insertId

    const [clientRes] = await pool.execute(
      'INSERT INTO users (email, password_hash, role, first_name, last_name) VALUES (?, ?, "client", "Client", "Analytics")',
      [`client.crud.${stamp}@hugatiera.test`, hash],
    )
    clientId = clientRes.insertId
    await pool.execute('INSERT INTO client_profiles (user_id, city) VALUES (?, "Zamboanga City")', [clientId])

    const [gardenerRes] = await pool.execute(
      'INSERT INTO users (email, password_hash, role, first_name, last_name) VALUES (?, ?, "gardener", "Gardener", "Analytics")',
      [`gardener.crud.${stamp}@hugatiera.test`, hash],
    )
    gardenerId = gardenerRes.insertId
    await pool.execute(
      'INSERT INTO gardener_profiles (user_id, business_name, service_area, is_approved) VALUES (?, "Zambo Green Crew", "Tetuan, Zamboanga City", TRUE)',
      [gardenerId],
    )

    const [cats] = await pool.execute('SELECT id FROM service_categories WHERE is_active = TRUE LIMIT 1')
    baseCategoryId = cats[0].id

    const loginAdmin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: `admin.crud.${stamp}@hugatiera.test`, password: 'TestPass123!' }),
    })
    adminCookie = cookieFrom(loginAdmin)

    const loginClient = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: `client.crud.${stamp}@hugatiera.test`, password: 'TestPass123!' }),
    })
    clientCookie = cookieFrom(loginClient)
  })

  after(async () => {
    try {
      for (const id of createdReviewIds) await pool.execute('DELETE FROM reviews WHERE id = ?', [id]).catch(() => {})
      for (const id of createdReportIds) await pool.execute('DELETE FROM reports WHERE id = ?', [id]).catch(() => {})
      for (const id of createdBookingIds) await pool.execute('DELETE FROM bookings WHERE id = ?', [id]).catch(() => {})
      for (const id of createdInquiryIds) await pool.execute('DELETE FROM inquiries WHERE id = ?', [id]).catch(() => {})
      for (const id of createdServiceIds) await pool.execute('DELETE FROM services WHERE id = ?', [id]).catch(() => {})
      for (const id of createdAddonIds) await pool.execute('DELETE FROM pricing_addons WHERE id = ?', [id]).catch(() => {})
      for (const id of createdCategoryIds) await pool.execute('DELETE FROM service_categories WHERE id = ?', [id]).catch(() => {})
      const allUsers = [adminId, clientId, gardenerId, ...createdUserIds].filter(Boolean)
      if (allUsers.length) {
        await pool.execute(`DELETE FROM notifications WHERE user_id IN (${allUsers.map(() => '?').join(', ')})`, allUsers).catch(() => {})
        await pool.execute(`DELETE FROM users WHERE id IN (${allUsers.map(() => '?').join(', ')})`, allUsers).catch(() => {})
      }
    } finally {
      if (server) await new Promise((resolve) => server.close(resolve))
      await pool.end()
    }
  })

  it('serves real database-wide analytics to administrators and blocks non-admins', async () => {
    const forbidden = await api('/admin/analytics', { headers: { Cookie: clientCookie } })
    assert.equal(forbidden.status, 403)

    const res = await api('/admin/analytics', { headers: { Cookie: adminCookie } })
    assert.equal(res.status, 200)
    assert.ok(res.data.generatedAt)
    assert.equal(typeof res.data.users.totalUsers, 'number')
    assert.equal(typeof res.data.funnel.inquiryToBookingRate, 'number')
    assert.equal(typeof res.data.payments.verifiedVolumePhp, 'number')
    assert.equal(typeof res.data.reviews.avgRating, 'number')
    assert.equal(typeof res.data.aiUsage.total30d, 'number')
    assert.ok(Array.isArray(res.data.topCategories))
    assert.ok(Array.isArray(res.data.topAreas))
    assert.equal(res.data.monthlyTrend.length, 6)
  })

  it('creates new accounts via POST /api/admin/users with duplicate and validation guards', async () => {
    const stamp = Date.now()
    const badPw = await api('/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        email: `short.pw.${stamp}@hugatiera.test`,
        password: '123',
        role: 'client',
        firstName: 'Short',
        lastName: 'Pass',
      }),
    })
    assert.equal(badPw.status, 400)

    const createClient = await api('/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        email: `new.client.${stamp}@hugatiera.test`,
        password: 'Password123!',
        role: 'client',
        firstName: 'Maria',
        lastName: 'Santos',
      }),
    })
    assert.equal(createClient.status, 201)
    assert.equal(createClient.data.user.role, 'client')
    assert.equal(Boolean(createClient.data.user.can_act_as_client), true)
    assert.equal(Boolean(createClient.data.user.can_act_as_gardener), false)
    createdUserIds.push(createClient.data.user.id)

    const dup = await api('/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        email: `new.client.${stamp}@hugatiera.test`,
        password: 'Password123!',
        role: 'client',
        firstName: 'Maria',
        lastName: 'Santos',
      }),
    })
    assert.equal(dup.status, 409)

    const createGardener = await api('/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        email: `new.gardener.${stamp}@hugatiera.test`,
        password: 'Password123!',
        role: 'gardener',
        firstName: 'Juan',
        lastName: 'Cruz',
        businessName: 'Cruz Landscapes',
        serviceArea: 'Sta. Maria, Zamboanga City',
        isApproved: true,
      }),
    })
    assert.equal(createGardener.status, 201)
    assert.equal(createGardener.data.user.role, 'gardener')
    createdUserIds.push(createGardener.data.user.id)

    const [[gp]] = await pool.execute('SELECT business_name, is_approved FROM gardener_profiles WHERE user_id = ?', [createGardener.data.user.id])
    assert.equal(gp.business_name, 'Cruz Landscapes')
    assert.equal(Boolean(gp.is_approved), true)
  })

  it('supports Category, Pricing Add-On, and Service full edit/delete CRUD with FK protection', async () => {
    const stamp = Date.now()
    // Category create & delete (unused)
    const catCreate = await api('/admin/categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ name: `Temp Cat ${stamp}`, description: 'Temporary test category' }),
    })
    assert.equal(catCreate.status, 201)
    const tempCatId = catCreate.data.id
    createdCategoryIds.push(tempCatId)

    const catDel = await api(`/admin/categories/${tempCatId}`, {
      method: 'DELETE',
      headers: { Cookie: adminCookie },
    })
    assert.equal(catDel.status, 204)

    // Pricing Add-On create, edit, delete
    const addonCreate = await api('/admin/pricing-addons', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        name: `Temp Mulch ${stamp}`,
        itemType: 'material',
        unit: 'per bag',
        unitPriceMin: 120,
        unitPriceMax: 200,
      }),
    })
    assert.equal(addonCreate.status, 201)
    const addonId = addonCreate.data.id
    createdAddonIds.push(addonId)

    const addonDel = await api(`/admin/pricing-addons/${addonId}`, {
      method: 'DELETE',
      headers: { Cookie: adminCookie },
    })
    assert.equal(addonDel.status, 204)

    // Service edit & delete
    const [svcIns] = await pool.execute(
      'INSERT INTO services (gardener_id, category_id, title, description, indicative_price, price_unit, service_area, workers_required) VALUES (?, ?, "Old Title", "Old desc", 500, "per visit", "Tetuan", 1)',
      [gardenerId, baseCategoryId],
    )
    const svcId = svcIns.insertId
    createdServiceIds.push(svcId)

    // Referenced category cannot be deleted
    const refCatDel = await api(`/admin/categories/${baseCategoryId}`, {
      method: 'DELETE',
      headers: { Cookie: adminCookie },
    })
    assert.equal(refCatDel.status, 409)

    const svcEdit = await api(`/admin/services/${svcId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        title: 'Updated Lawn Care',
        description: 'Updated mowing and leaf blowing',
        categoryId: baseCategoryId,
        indicativePrice: 850,
        priceUnit: 'per visit',
        serviceArea: 'Sta. Maria, Zamboanga City',
        workersRequired: 2,
        isActive: true,
      }),
    })
    assert.equal(svcEdit.status, 200)

    const [[svcRow]] = await pool.execute('SELECT title, indicative_price, workers_required FROM services WHERE id = ?', [svcId])
    assert.equal(svcRow.title, 'Updated Lawn Care')
    assert.equal(Number(svcRow.indicative_price), 850)
    assert.equal(Number(svcRow.workers_required), 2)

    const svcDel = await api(`/admin/services/${svcId}`, {
      method: 'DELETE',
      headers: { Cookie: adminCookie },
    })
    assert.equal(svcDel.status, 204)
  })

  it('supports Reviews moderation (list, hide, restore, delete) and Report deletion', async () => {
    const [bkgIns] = await pool.execute(
      `INSERT INTO bookings (client_id, gardener_id, scheduled_start, scheduled_end, location, status)
       VALUES (?, ?, NOW(), DATE_ADD(NOW(), INTERVAL 2 HOUR), 'Tetuan, Zamboanga City', 'completed')`,
      [clientId, gardenerId],
    )
    const completedBookingId = bkgIns.insertId
    createdBookingIds.push(completedBookingId)

    const [revIns] = await pool.execute(
      'INSERT INTO reviews (booking_id, client_id, gardener_id, rating, review_text, is_visible) VALUES (?, ?, ?, 5, "Great lawn work!", TRUE)',
      [completedBookingId, clientId, gardenerId],
    )
    const reviewId = revIns.insertId
    createdReviewIds.push(reviewId)

    const listRev = await api('/admin/reviews', { headers: { Cookie: adminCookie } })
    assert.equal(listRev.status, 200)
    assert.ok(listRev.data.reviews.some((r) => r.id === reviewId))

    const hideRev = await api(`/admin/reviews/${reviewId}/visibility`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ isVisible: false }),
    })
    assert.equal(hideRev.status, 200)
    assert.equal(hideRev.data.isVisible, false)

    const restoreRev = await api(`/admin/reviews/${reviewId}/visibility`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ isVisible: true }),
    })
    assert.equal(restoreRev.status, 200)
    assert.equal(restoreRev.data.isVisible, true)

    const delRev = await api(`/admin/reviews/${reviewId}`, {
      method: 'DELETE',
      headers: { Cookie: adminCookie },
    })
    assert.equal(delRev.status, 204)

    // Report deletion
    const [repIns] = await pool.execute(
      'INSERT INTO reports (reporter_id, reported_user_id, reason, details, status) VALUES (?, ?, "Spam test", "Testing report deletion", "open")',
      [clientId, gardenerId],
    )
    const reportId = repIns.insertId
    createdReportIds.push(reportId)

    const delRep = await api(`/admin/reports/${reportId}`, {
      method: 'DELETE',
      headers: { Cookie: adminCookie },
    })
    assert.equal(delRep.status, 204)
  })

  it('supports safe Admin force-cancellation on Inquiries and Bookings with required reason & audit guard', async () => {
    const [inqIns] = await pool.execute(
      `INSERT INTO inquiries (client_id, gardener_id, request_type, subject, description, location, status)
       VALUES (?, ?, 'direct', 'Force-cancel test inquiry', 'Trim bushes along fence', 'Tetuan', 'open')`,
      [clientId, gardenerId],
    )
    const inqId = inqIns.insertId
    createdInquiryIds.push(inqId)

    // Missing reason -> 400
    const badInqCancel = await api(`/admin/inquiries/${inqId}/cancel`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ reason: 'no' }),
    })
    assert.equal(badInqCancel.status, 400)

    // Valid reason -> 200
    const okInqCancel = await api(`/admin/inquiries/${inqId}/cancel`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ reason: 'Duplicate request verified by administrator.' }),
    })
    assert.equal(okInqCancel.status, 200)
    assert.equal(okInqCancel.data.status, 'cancelled')

    // Cancelling again -> 409
    const dupInqCancel = await api(`/admin/inquiries/${inqId}/cancel`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ reason: 'Second attempt should conflict.' }),
    })
    assert.equal(dupInqCancel.status, 409)

    // Booking force-cancel
    const [bkgIns] = await pool.execute(
      `INSERT INTO bookings (client_id, gardener_id, scheduled_start, scheduled_end, location, status)
       VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 3 DAY), DATE_ADD(NOW(), INTERVAL 74 HOUR), 'Tetuan, Zamboanga City', 'accepted')`,
      [clientId, gardenerId],
    )
    const bkgId = bkgIns.insertId
    createdBookingIds.push(bkgId)

    const okBkgCancel = await api(`/admin/bookings/${bkgId}/cancel`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ reason: 'Mutual dispute resolved by admin cancellation.' }),
    })
    assert.equal(okBkgCancel.status, 200)
    assert.equal(okBkgCancel.data.status, 'cancelled')

    const [[bkgRow]] = await pool.execute(
      'SELECT status, cancellation_reason, cancelled_by FROM bookings WHERE id = ?',
      [bkgId],
    )
    assert.equal(bkgRow.status, 'cancelled')
    assert.ok(bkgRow.cancellation_reason.startsWith('[Admin] '))
    assert.equal(bkgRow.cancelled_by, adminId)

    // Already cancelled -> 409
    const dupBkgCancel = await api(`/admin/bookings/${bkgId}/cancel`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ reason: 'Second cancel should be blocked.' }),
    })
    assert.equal(dupBkgCancel.status, 409)
  })
})
