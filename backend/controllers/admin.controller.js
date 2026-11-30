const bcrypt = require('bcryptjs')
const { pool } = require('../config/database')
const { createNotification } = require('../services/notification.service')
const { avatarsDirectory, removeFileIfExists, serviceImagesDirectory } = require('../middleware/upload.middleware')
const {
  calculateAge,
  formatDateOnly,
  validateDateOfBirth,
  validateMobileNumber,
  validateNameParts,
} = require('../utils/userProfile')

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function formatAdminUserRow(row) {
  const dateOfBirth = formatDateOnly(row.date_of_birth)
  return {
    ...row,
    middle_name: row.middle_name || null,
    date_of_birth: dateOfBirth,
    age: calculateAge(dateOfBirth),
  }
}

async function getSummary(req, res, next) {
  try {
    const [counts] = await pool.query(`
      SELECT
        (SELECT COUNT(*) FROM users WHERE (role = 'client' OR can_act_as_client = TRUE) AND is_active = TRUE) AS clients,
        (SELECT COUNT(*) FROM users WHERE (role = 'gardener' OR can_act_as_gardener = TRUE) AND is_active = TRUE) AS gardeners,
        (SELECT COUNT(*) FROM users WHERE role = 'clerk' AND is_active = TRUE) AS clerks,
        (SELECT COUNT(*) FROM services WHERE is_active = TRUE) AS services,
        (SELECT COUNT(*) FROM bookings) AS bookings,
        (SELECT COUNT(*) FROM reports WHERE status IN ('open', 'reviewing')) AS open_reports,
        (SELECT COUNT(*) FROM gardener_profiles WHERE is_approved = FALSE) AS pending_gardeners
    `)
    const [users] = await pool.query(
      'SELECT id, email, role, can_act_as_client, can_act_as_gardener, first_name, middle_name, last_name, phone, date_of_birth, avatar_path, is_active, created_at FROM users ORDER BY created_at DESC LIMIT 100',
    )

    return res.json({ counts: counts[0], users: users.map(formatAdminUserRow) })
  } catch (error) {
    return next(error)
  }
}

async function updateUserStatus(req, res, next) {
  const userId = Number(req.params.userId)
  if (!Number.isInteger(userId) || userId < 1 || userId === req.user.id) {
    return res.status(400).json({ message: 'A valid different user is required.' })
  }

  try {
    const isActive = req.body.isActive === true || req.body.isActive === 'true'
    const [result] = await pool.execute('UPDATE users SET is_active = ? WHERE id = ?', [isActive, userId])
    if (result.affectedRows === 0) return res.status(404).json({ message: 'User was not found.' })
    return res.json({ status: 'ok' })
  } catch (error) {
    return next(error)
  }
}

async function listPendingGardeners(req, res, next) {
  try {
    const [gardeners] = await pool.execute(`
      SELECT u.id, u.email, u.first_name, u.last_name, u.is_active, u.created_at,
             gp.business_name, gp.description, gp.service_area, gp.years_of_experience,
             gp.is_approved
      FROM users u
      JOIN gardener_profiles gp ON gp.user_id = u.id
      WHERE (u.role = 'gardener' OR u.can_act_as_gardener = TRUE) AND gp.is_approved = FALSE
      ORDER BY u.created_at ASC
    `)
    return res.json({ gardeners })
  } catch (error) {
    return next(error)
  }
}

async function updateGardenerApproval(req, res, next) {
  const gardenerId = Number(req.params.userId)
  if (!Number.isInteger(gardenerId) || gardenerId < 1) {
    return res.status(400).json({ message: 'A valid gardener is required.' })
  }

  const approvalValue = req.body.isApproved
  if (approvalValue !== true && approvalValue !== false && approvalValue !== 'true' && approvalValue !== 'false') {
    return res.status(400).json({ message: 'A valid approval decision is required.' })
  }
  const isApproved = approvalValue === true || approvalValue === 'true'
  const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : ''
  if (!isApproved && reason.length > 500) {
    return res.status(400).json({ message: 'The approval feedback must be 500 characters or fewer.' })
  }
  const connection = await pool.getConnection()

  try {
    await connection.beginTransaction()
    const [result] = await connection.execute(
      `UPDATE gardener_profiles gp
       JOIN users u ON u.id = gp.user_id
       SET gp.is_approved = ?
       WHERE gp.user_id = ? AND (u.role = 'gardener' OR u.can_act_as_gardener = TRUE)`,
      [isApproved, gardenerId],
    )
    if (!result.affectedRows) {
      await connection.rollback()
      return res.status(404).json({ message: 'Gardener was not found.' })
    }

    await createNotification({
      userId: gardenerId,
      type: isApproved ? 'gardener_approved' : 'gardener_rejected',
      title: isApproved ? 'Gardener profile approved' : 'Gardener profile approval withdrawn',
      message: isApproved
        ? 'Your gardener profile has been approved. Your active services are now visible in the public marketplace.'
        : `Your gardener profile still needs approval. Update your profile and services, then contact the administrator for another review.${reason ? ` Feedback: ${reason}` : ''}`,
      entityType: 'gardener_profile',
      entityId: gardenerId,
      connection,
    })
    await connection.commit()
    return res.json({ status: 'ok', isApproved })
  } catch (error) {
    await connection.rollback()
    return next(error)
  } finally {
    connection.release()
  }
}

async function listCategories(req, res, next) {
  try {
    const [categories] = await pool.execute(
      'SELECT id, name, description, rate_per_sqm_min, rate_per_sqm_max, min_base_fee, is_active, created_at FROM service_categories ORDER BY name',
    )
    return res.json({ categories })
  } catch (error) { return next(error) }
}

async function createCategory(req, res, next) {
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : ''
  const description = typeof req.body.description === 'string' ? req.body.description.trim() : null
  const rateMin = req.body.ratePerSqmMin !== undefined && req.body.ratePerSqmMin !== '' ? Number(req.body.ratePerSqmMin) : 60
  const rateMax = req.body.ratePerSqmMax !== undefined && req.body.ratePerSqmMax !== '' ? Number(req.body.ratePerSqmMax) : Math.max(120, rateMin)
  const minBaseFee = req.body.minBaseFee !== undefined && req.body.minBaseFee !== '' ? Number(req.body.minBaseFee) : 450
  if (!name || name.length > 100) return res.status(400).json({ message: 'Category name is required and must be 100 characters or fewer.' })
  if (!Number.isFinite(rateMin) || rateMin <= 0 || !Number.isFinite(rateMax) || rateMax < rateMin || !Number.isFinite(minBaseFee) || minBaseFee < 0) {
    return res.status(400).json({ message: 'Category per-sq.m rates and minimum base fee must be valid positive numbers.' })
  }
  try {
    const [result] = await pool.execute(
      'INSERT INTO service_categories (name, description, rate_per_sqm_min, rate_per_sqm_max, min_base_fee) VALUES (?, ?, ?, ?, ?)',
      [name, description || null, rateMin, rateMax, minBaseFee],
    )
    return res.status(201).json({ id: result.insertId })
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'A category with this name already exists.' })
    return next(error)
  }
}

async function updateCategory(req, res, next) {
  const categoryId = Number(req.params.categoryId)
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : ''
  const description = typeof req.body.description === 'string' ? req.body.description.trim() : null
  const isActive = req.body.isActive === true || req.body.isActive === 'true'
  const hasRates = req.body.ratePerSqmMin !== undefined || req.body.ratePerSqmMax !== undefined || req.body.minBaseFee !== undefined
  if (!Number.isInteger(categoryId) || categoryId < 1 || !name || name.length > 100) return res.status(400).json({ message: 'Valid category details are required.' })
  try {
    let result
    if (hasRates) {
      const rateMin = Number(req.body.ratePerSqmMin)
      const rateMax = Number(req.body.ratePerSqmMax)
      const minBaseFee = Number(req.body.minBaseFee)
      if (!Number.isFinite(rateMin) || rateMin <= 0 || !Number.isFinite(rateMax) || rateMax < rateMin || !Number.isFinite(minBaseFee) || minBaseFee < 0) {
        return res.status(400).json({ message: 'Category per-sq.m rates and minimum base fee must be valid positive numbers.' })
      }
      ;[result] = await pool.execute(
        'UPDATE service_categories SET name = ?, description = ?, rate_per_sqm_min = ?, rate_per_sqm_max = ?, min_base_fee = ?, is_active = ? WHERE id = ?',
        [name, description || null, rateMin, rateMax, minBaseFee, isActive, categoryId],
      )
    } else {
      ;[result] = await pool.execute('UPDATE service_categories SET name = ?, description = ?, is_active = ? WHERE id = ?', [name, description || null, isActive, categoryId])
    }
    if (!result.affectedRows) return res.status(404).json({ message: 'Category was not found.' })
    return res.json({ status: 'ok' })
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'A category with this name already exists.' })
    return next(error)
  }
}

async function listServices(req, res, next) {
  try {
    const [services] = await pool.execute(`
      SELECT s.id, s.gardener_id, s.category_id, s.title, s.description,
             s.indicative_price, s.price_unit, s.service_area, s.workers_required,
             s.is_active, s.created_at,
             c.name AS category_name, gp.business_name,
             COALESCE(NULLIF(TRIM(gp.business_name), ''), CONCAT(u.first_name, ' ', u.last_name)) AS gardener_name
      FROM services s
      JOIN users u ON u.id = s.gardener_id
      LEFT JOIN gardener_profiles gp ON gp.user_id = s.gardener_id
      JOIN service_categories c ON c.id = s.category_id
      ORDER BY s.created_at DESC LIMIT 200
    `)
    return res.json({ services })
  } catch (error) { return next(error) }
}

async function updateService(req, res, next) {
  const serviceId = Number(req.params.serviceId)
  if (!Number.isInteger(serviceId) || serviceId < 1) {
    return res.status(400).json({ message: 'A valid service is required.' })
  }
  const title = typeof req.body.title === 'string' ? req.body.title.trim() : ''
  const description = typeof req.body.description === 'string' ? req.body.description.trim() : ''
  const categoryId = Number(req.body.categoryId)
  const rawPrice = req.body.indicativePrice
  const indicativePrice = rawPrice === '' || rawPrice === null || rawPrice === undefined ? null : Number(rawPrice)
  const priceUnit = typeof req.body.priceUnit === 'string' && req.body.priceUnit.trim() ? req.body.priceUnit.trim() : 'per visit'
  const serviceArea = typeof req.body.serviceArea === 'string' && req.body.serviceArea.trim() ? req.body.serviceArea.trim() : 'Zamboanga City'
  const workersRequired = req.body.workersRequired !== undefined && req.body.workersRequired !== '' ? Number(req.body.workersRequired) : 1
  const isActive = req.body.isActive === undefined ? true : (req.body.isActive === true || req.body.isActive === 'true')

  if (!title || title.length > 150) return res.status(400).json({ message: 'Service title is required and must be 150 characters or fewer.' })
  if (!description || description.length > 3000) return res.status(400).json({ message: 'Service description is required and must be 3,000 characters or fewer.' })
  if (!Number.isInteger(categoryId) || categoryId < 1) return res.status(400).json({ message: 'A valid category is required.' })
  if (indicativePrice !== null && (!Number.isFinite(indicativePrice) || indicativePrice < 0)) {
    return res.status(400).json({ message: 'Indicative price must be a non-negative number.' })
  }
  if (!Number.isInteger(workersRequired) || workersRequired < 1 || workersRequired > 50) {
    return res.status(400).json({ message: 'Workers required must be between 1 and 50.' })
  }

  try {
    const [catRows] = await pool.execute('SELECT id FROM service_categories WHERE id = ? LIMIT 1', [categoryId])
    if (!catRows[0]) return res.status(400).json({ message: 'Selected category does not exist.' })

    const [result] = await pool.execute(
      `UPDATE services
       SET title = ?, description = ?, category_id = ?, indicative_price = ?,
           price_unit = ?, service_area = ?, workers_required = ?, is_active = ?
       WHERE id = ?`,
      [title, description, categoryId, indicativePrice, priceUnit.slice(0, 50), serviceArea.slice(0, 150), workersRequired, isActive, serviceId],
    )
    if (!result.affectedRows) return res.status(404).json({ message: 'Service was not found.' })
    return res.json({ status: 'ok' })
  } catch (error) {
    return next(error)
  }
}

async function deleteService(req, res, next) {
  const serviceId = Number(req.params.serviceId)
  if (!Number.isInteger(serviceId) || serviceId < 1) {
    return res.status(400).json({ message: 'A valid service is required.' })
  }
  try {
    const [rows] = await pool.execute('SELECT id, image_path FROM services WHERE id = ? LIMIT 1', [serviceId])
    if (!rows[0]) return res.status(404).json({ message: 'Service was not found.' })

    const [[refs]] = await pool.execute(
      `SELECT
        (SELECT COUNT(*) FROM inquiries WHERE service_id = ?) AS inquiry_count,
        (SELECT COUNT(*) FROM bookings WHERE service_id = ?) AS booking_count`,
      [serviceId, serviceId],
    )
    if (Number(refs.inquiry_count) > 0 || Number(refs.booking_count) > 0) {
      return res.status(409).json({
        message: 'This service is linked to existing inquiries or bookings and cannot be deleted. Deactivate it instead.',
      })
    }

    await pool.execute('DELETE FROM services WHERE id = ?', [serviceId])
    if (rows[0].image_path && serviceImagesDirectory) {
      await removeFileIfExists(serviceImagesDirectory, rows[0].image_path).catch(() => {})
    }
    return res.status(204).send()
  } catch (error) {
    if (error.code === 'ER_ROW_IS_REFERENCED_2' || error.errno === 1451) {
      return res.status(409).json({
        message: 'This service is linked to existing records and cannot be deleted. Deactivate it instead.',
      })
    }
    return next(error)
  }
}

async function updateServiceStatus(req, res, next) {
  const serviceId = Number(req.params.serviceId)
  if (!Number.isInteger(serviceId) || serviceId < 1) return res.status(400).json({ message: 'A valid service is required.' })
  try {
    const isActive = req.body.isActive === true || req.body.isActive === 'true'
    const [result] = await pool.execute('UPDATE services SET is_active = ? WHERE id = ?', [isActive, serviceId])
    if (!result.affectedRows) return res.status(404).json({ message: 'Service was not found.' })
    return res.json({ status: 'ok' })
  } catch (error) { return next(error) }
}

async function listActivity(req, res, next) {
  try {
    const [inquiries] = await pool.execute(`
      SELECT i.id, i.request_type, i.subject, i.status, i.created_at,
             CONCAT(c.first_name, ' ', c.last_name) AS client_name,
             COALESCE(
               NULLIF(TRIM(gp.business_name), ''),
               CONCAT(gu.first_name, ' ', gu.last_name),
               CASE WHEN i.request_type = 'general' THEN 'Open Board' ELSE 'Unassigned' END
             ) AS gardener_name
      FROM inquiries i
      JOIN users c ON c.id = i.client_id
      LEFT JOIN users gu ON gu.id = i.gardener_id
      LEFT JOIN gardener_profiles gp ON gp.user_id = i.gardener_id
      ORDER BY i.created_at DESC LIMIT 100
    `)
    const [bookings] = await pool.execute(`
      SELECT b.id, b.status, b.scheduled_start, b.scheduled_end,
             s.title AS service_title,
             CONCAT(c.first_name, ' ', c.last_name) AS client_name,
             COALESCE(NULLIF(TRIM(gp.business_name), ''), CONCAT(gu.first_name, ' ', gu.last_name)) AS gardener_name
      FROM bookings b
      JOIN users c ON c.id = b.client_id
      JOIN users gu ON gu.id = b.gardener_id
      LEFT JOIN gardener_profiles gp ON gp.user_id = b.gardener_id
      LEFT JOIN services s ON s.id = b.service_id
      ORDER BY b.requested_at DESC LIMIT 100
    `)
    return res.json({ inquiries, bookings })
  } catch (error) { return next(error) }
}

async function listReports(req, res, next) {
  try {
    const [reports] = await pool.execute(`
      SELECT r.id, r.reason, r.details, r.status, r.created_at,
             CONCAT(u.first_name, ' ', u.last_name) AS reporter_name
      FROM reports r JOIN users u ON u.id = r.reporter_id
      ORDER BY r.created_at DESC LIMIT 100
    `)
    return res.json({ reports })
  } catch (error) { return next(error) }
}

async function updateReport(req, res, next) {
  const reportId = Number(req.params.reportId)
  const status = typeof req.body.status === 'string' ? req.body.status.trim() : ''
  if (!Number.isInteger(reportId) || reportId < 1 || !['reviewing', 'resolved', 'dismissed'].includes(status)) return res.status(400).json({ message: 'A valid report status is required.' })
  try {
    const [result] = await pool.execute(
      'UPDATE reports SET status = ?, resolved_by = ?, resolved_at = IF(? IN ("resolved", "dismissed"), CURRENT_TIMESTAMP, NULL) WHERE id = ?',
      [status, req.user.id, status, reportId],
    )
    if (!result.affectedRows) return res.status(404).json({ message: 'Report was not found.' })
    return res.json({ status })
  } catch (error) { return next(error) }
}

async function updateUser(req, res, next) {
  const userId = Number(req.params.userId)
  if (!Number.isInteger(userId) || userId < 1) {
    return res.status(400).json({ message: 'A valid user is required.' })
  }

  const names = validateNameParts({
    firstName: req.body.firstName,
    middleName: req.body.middleName,
    lastName: req.body.lastName,
  })
  if (names.error) {
    return res.status(400).json({ message: names.error })
  }

  const phoneResult = validateMobileNumber(req.body.phone, { required: false })
  if (phoneResult.error) {
    return res.status(400).json({ message: phoneResult.error })
  }

  const hasMiddleName = req.body.middleName !== undefined
  const hasDateOfBirth = req.body.dateOfBirth !== undefined
  let nextDobValue = null
  if (hasDateOfBirth) {
    const dobResult = validateDateOfBirth(req.body.dateOfBirth, { required: false })
    if (dobResult.error) {
      return res.status(400).json({ message: dobResult.error })
    }
    nextDobValue = dobResult.dateOfBirth
  }

  const role = typeof req.body.role === 'string' ? req.body.role.trim() : ''
  const isActive = req.body.isActive === undefined ? true : (req.body.isActive === true || req.body.isActive === 'true')

  if (!['client', 'gardener', 'clerk', 'administrator'].includes(role)) {
    return res.status(400).json({ message: 'Role must be client, gardener, clerk, or administrator.' })
  }
  if (userId === req.user.id && (role !== 'administrator' || !isActive)) {
    return res.status(400).json({ message: 'You cannot demote or deactivate your own administrator account.' })
  }

  const connection = await pool.getConnection()
  try {
    await connection.beginTransaction()
    const [existing] = await connection.execute(
      'SELECT id, middle_name, date_of_birth, can_act_as_client, can_act_as_gardener FROM users WHERE id = ? LIMIT 1',
      [userId],
    )
    if (!existing.length) {
      await connection.rollback()
      return res.status(404).json({ message: 'User was not found.' })
    }

    const finalMiddleName = hasMiddleName ? names.middleName : existing[0].middle_name
    const finalDateOfBirth = hasDateOfBirth ? nextDobValue : formatDateOnly(existing[0].date_of_birth)
    const nextCanClient = req.body.canActAsClient !== undefined
      ? Boolean(req.body.canActAsClient === true || req.body.canActAsClient === 'true')
      : ((role === 'client' || role === 'gardener') ? true : (role === 'clerk' || role === 'administrator' ? false : Boolean(existing[0].can_act_as_client)))
    const nextCanGardener = req.body.canActAsGardener !== undefined
      ? Boolean(req.body.canActAsGardener === true || req.body.canActAsGardener === 'true')
      : (role === 'gardener' ? true : (role === 'clerk' || role === 'administrator' ? false : Boolean(existing[0].can_act_as_gardener)))

    await connection.execute(
      `UPDATE users
       SET first_name = ?, middle_name = ?, last_name = ?, phone = ?, date_of_birth = ?,
           role = ?, can_act_as_client = ?, can_act_as_gardener = ?, is_active = ?
       WHERE id = ?`,
      [
        names.firstName,
        finalMiddleName,
        names.lastName,
        phoneResult.phone,
        finalDateOfBirth,
        role,
        nextCanClient ? 1 : 0,
        nextCanGardener ? 1 : 0,
        isActive,
        userId,
      ],
    )
    if (role === 'client' || nextCanClient) {
      await connection.execute('INSERT IGNORE INTO client_profiles (user_id) VALUES (?)', [userId])
    }
    if (role === 'gardener' || nextCanGardener) {
      await connection.execute('INSERT IGNORE INTO gardener_profiles (user_id) VALUES (?)', [userId])
    }

    const [rows] = await connection.execute(
      'SELECT id, email, role, can_act_as_client, can_act_as_gardener, first_name, middle_name, last_name, phone, date_of_birth, avatar_path, is_active, created_at FROM users WHERE id = ? LIMIT 1',
      [userId],
    )
    await connection.commit()
    return res.json({ user: formatAdminUserRow(rows[0]) })
  } catch (error) {
    await connection.rollback()
    return next(error)
  } finally {
    connection.release()
  }
}

async function deleteUser(req, res, next) {
  const userId = Number(req.params.userId)
  if (!Number.isInteger(userId) || userId < 1) {
    return res.status(400).json({ message: 'A valid user is required.' })
  }
  if (userId === req.user.id) {
    return res.status(400).json({ message: 'You cannot delete your own administrator account.' })
  }

  try {
    const [rows] = await pool.execute('SELECT id, avatar_path FROM users WHERE id = ? LIMIT 1', [userId])
    if (!rows.length) {
      return res.status(404).json({ message: 'User was not found.' })
    }
    const avatarPath = rows[0].avatar_path

    await pool.execute('DELETE FROM users WHERE id = ?', [userId])
    await removeFileIfExists(avatarsDirectory, avatarPath)
    return res.status(204).send()
  } catch (error) {
    if (error.code === 'ER_ROW_IS_REFERENCED_2' || error.errno === 1451) {
      return res.status(409).json({
        message: 'This account has existing inquiries, bookings, or records and cannot be deleted. Deactivate the account instead.',
      })
    }
    return next(error)
  }
}

const ALLOWED_ADDON_TYPES = new Set(['plant', 'material', 'equipment', 'disposal'])

async function listPricingAddons(req, res, next) {
  try {
    const [addons] = await pool.execute(
      `SELECT id, name, item_type, unit, unit_price_min, unit_price_max, description, is_active, created_at, updated_at
       FROM pricing_addons
       ORDER BY FIELD(item_type, 'plant', 'material', 'equipment', 'disposal'), name`,
    )
    return res.json({ addons })
  } catch (error) { return next(error) }
}

async function createPricingAddon(req, res, next) {
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : ''
  const itemType = typeof req.body.itemType === 'string' ? req.body.itemType.trim().toLowerCase() : 'material'
  const unit = typeof req.body.unit === 'string' && req.body.unit.trim() ? req.body.unit.trim() : 'per item'
  const unitPriceMin = Number(req.body.unitPriceMin)
  const unitPriceMax = Number(req.body.unitPriceMax)
  const description = typeof req.body.description === 'string' && req.body.description.trim() ? req.body.description.trim() : null

  if (!name || name.length > 120) return res.status(400).json({ message: 'Item name is required and must be 120 characters or fewer.' })
  if (!ALLOWED_ADDON_TYPES.has(itemType)) return res.status(400).json({ message: 'Item type must be plant, material, equipment, or disposal.' })
  if (unit.length > 40) return res.status(400).json({ message: 'Unit label must be 40 characters or fewer.' })
  if (!Number.isFinite(unitPriceMin) || unitPriceMin < 0 || !Number.isFinite(unitPriceMax) || unitPriceMax < unitPriceMin) {
    return res.status(400).json({ message: 'Valid min and max unit prices (max >= min) are required.' })
  }
  if (description && description.length > 255) return res.status(400).json({ message: 'Description must be 255 characters or fewer.' })

  try {
    const [result] = await pool.execute(
      `INSERT INTO pricing_addons (name, item_type, unit, unit_price_min, unit_price_max, description)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [name, itemType, unit, unitPriceMin, unitPriceMax, description],
    )
    return res.status(201).json({ id: result.insertId })
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'A pricing item with this name already exists.' })
    return next(error)
  }
}

async function updatePricingAddon(req, res, next) {
  const addonId = Number(req.params.addonId)
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : ''
  const itemType = typeof req.body.itemType === 'string' ? req.body.itemType.trim().toLowerCase() : 'material'
  const unit = typeof req.body.unit === 'string' && req.body.unit.trim() ? req.body.unit.trim() : 'per item'
  const unitPriceMin = Number(req.body.unitPriceMin)
  const unitPriceMax = Number(req.body.unitPriceMax)
  const description = typeof req.body.description === 'string' && req.body.description.trim() ? req.body.description.trim() : null
  const isActive = req.body.isActive === undefined ? true : (req.body.isActive === true || req.body.isActive === 'true')

  if (!Number.isInteger(addonId) || addonId < 1 || !name || name.length > 120) {
    return res.status(400).json({ message: 'Valid pricing item details are required.' })
  }
  if (!ALLOWED_ADDON_TYPES.has(itemType)) return res.status(400).json({ message: 'Item type must be plant, material, equipment, or disposal.' })
  if (unit.length > 40) return res.status(400).json({ message: 'Unit label must be 40 characters or fewer.' })
  if (!Number.isFinite(unitPriceMin) || unitPriceMin < 0 || !Number.isFinite(unitPriceMax) || unitPriceMax < unitPriceMin) {
    return res.status(400).json({ message: 'Valid min and max unit prices (max >= min) are required.' })
  }
  if (description && description.length > 255) return res.status(400).json({ message: 'Description must be 255 characters or fewer.' })

  try {
    const [result] = await pool.execute(
      `UPDATE pricing_addons
       SET name = ?, item_type = ?, unit = ?, unit_price_min = ?, unit_price_max = ?, description = ?, is_active = ?
       WHERE id = ?`,
      [name, itemType, unit, unitPriceMin, unitPriceMax, description, isActive, addonId],
    )
    if (!result.affectedRows) return res.status(404).json({ message: 'Pricing item was not found.' })
    return res.json({ status: 'ok' })
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'A pricing item with this name already exists.' })
    return next(error)
  }
}

async function listClerkAssignments(req, res, next) {
  try {
    const [clerks] = await pool.execute(
      `SELECT id, email, first_name, last_name, is_active
       FROM users
       WHERE role = 'clerk' AND is_active = TRUE
       ORDER BY first_name, last_name`,
    )
    const [gardeners] = await pool.execute(
      `SELECT u.id, u.email, u.first_name, u.last_name, gp.business_name, gp.is_approved
       FROM users u
       JOIN gardener_profiles gp ON gp.user_id = u.id
       WHERE (u.role = 'gardener' OR u.can_act_as_gardener = TRUE) AND u.is_active = TRUE
       ORDER BY COALESCE(NULLIF(TRIM(gp.business_name), ''), u.first_name)`,
    )
    const [assignments] = await pool.execute(
      `SELECT cga.id, cga.clerk_id, cga.gardener_id, cga.notes, cga.created_at,
              CONCAT(c.first_name, ' ', c.last_name) AS clerk_name, c.email AS clerk_email,
              COALESCE(NULLIF(TRIM(gp.business_name), ''), CONCAT(g.first_name, ' ', g.last_name)) AS gardener_name,
              g.email AS gardener_email
       FROM clerk_gardener_assignments cga
       JOIN users c ON c.id = cga.clerk_id
       JOIN users g ON g.id = cga.gardener_id
       LEFT JOIN gardener_profiles gp ON gp.user_id = g.id
       ORDER BY cga.created_at DESC, cga.id DESC`,
    )
    return res.json({ clerks, gardeners, assignments })
  } catch (error) {
    return next(error)
  }
}

async function createClerkAssignment(req, res, next) {
  const clerkId = Number(req.body.clerkId)
  const gardenerId = Number(req.body.gardenerId)
  const notes = typeof req.body.notes === 'string' && req.body.notes.trim() ? req.body.notes.trim() : null

  if (!Number.isInteger(clerkId) || clerkId < 1 || !Number.isInteger(gardenerId) || gardenerId < 1) {
    return res.status(400).json({ message: 'Valid clerk and gardener accounts are required.' })
  }
  if (clerkId === gardenerId) {
    return res.status(400).json({ message: 'Clerk and gardener must be different accounts.' })
  }
  if (notes && notes.length > 255) {
    return res.status(400).json({ message: 'Assignment notes must be 255 characters or fewer.' })
  }

  try {
    const [clerkRows] = await pool.execute(
      "SELECT id FROM users WHERE id = ? AND role = 'clerk' AND is_active = TRUE LIMIT 1",
      [clerkId],
    )
    if (!clerkRows[0]) {
      return res.status(400).json({ message: 'Selected account is not an active clerk.' })
    }
    const [gardenerRows] = await pool.execute(
      "SELECT u.id FROM users u JOIN gardener_profiles gp ON gp.user_id = u.id WHERE u.id = ? AND (u.role = 'gardener' OR u.can_act_as_gardener = TRUE) AND u.is_active = TRUE LIMIT 1",
      [gardenerId],
    )
    if (!gardenerRows[0]) {
      return res.status(400).json({ message: 'Selected account is not an active gardener.' })
    }

    const [ins] = await pool.execute(
      `INSERT INTO clerk_gardener_assignments (clerk_id, gardener_id, assigned_by, notes)
       VALUES (?, ?, ?, ?)`,
      [clerkId, gardenerId, req.user.id, notes],
    )

    await createNotification({
      userId: clerkId,
      type: 'clerk_assignment',
      title: 'Gardener assigned to you',
      message: 'An administrator assigned you to manage a gardener’s schedules, services, and payment verifications.',
      entityType: 'gardener_profile',
      entityId: gardenerId,
    }).catch(() => {})

    return res.status(201).json({ id: ins.insertId })
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'This clerk is already assigned to that gardener.' })
    }
    return next(error)
  }
}

async function deleteClerkAssignment(req, res, next) {
  const assignmentId = Number(req.params.assignmentId)
  if (!Number.isInteger(assignmentId) || assignmentId < 1) {
    return res.status(400).json({ message: 'A valid assignment ID is required.' })
  }
  try {
    const [resDel] = await pool.execute('DELETE FROM clerk_gardener_assignments WHERE id = ?', [assignmentId])
    if (!resDel.affectedRows) return res.status(404).json({ message: 'Clerk assignment was not found.' })
    return res.status(204).send()
  } catch (error) {
    return next(error)
  }
}

async function createUser(req, res, next) {
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : ''
  const password = typeof req.body.password === 'string' ? req.body.password : ''
  const role = typeof req.body.role === 'string' ? req.body.role.trim().toLowerCase() : ''
  const isActive = req.body.isActive === undefined ? true : (req.body.isActive === true || req.body.isActive === 'true')
  const isApproved = req.body.isApproved === true || req.body.isApproved === 'true'
  const businessName = typeof req.body.businessName === 'string' && req.body.businessName.trim() ? req.body.businessName.trim().slice(0, 150) : null
  const serviceArea = typeof req.body.serviceArea === 'string' && req.body.serviceArea.trim() ? req.body.serviceArea.trim().slice(0, 150) : 'Zamboanga City'
  const address = typeof req.body.address === 'string' && req.body.address.trim() ? req.body.address.trim().slice(0, 255) : null

  if (!EMAIL_PATTERN.test(email) || email.length > 255) {
    return res.status(400).json({ message: 'A valid email address is required.' })
  }
  if (password.length < 8 || password.length > 72) {
    return res.status(400).json({ message: 'Password must be between 8 and 72 characters.' })
  }
  if (!['client', 'gardener', 'clerk', 'administrator'].includes(role)) {
    return res.status(400).json({ message: 'Role must be client, gardener, clerk, or administrator.' })
  }

  const names = validateNameParts({
    firstName: req.body.firstName,
    middleName: req.body.middleName,
    lastName: req.body.lastName,
  })
  if (names.error) return res.status(400).json({ message: names.error })

  const phoneResult = validateMobileNumber(req.body.phone, { required: false })
  if (phoneResult.error) return res.status(400).json({ message: phoneResult.error })

  let dateOfBirth = null
  if (req.body.dateOfBirth !== undefined && req.body.dateOfBirth !== '') {
    const dobResult = validateDateOfBirth(req.body.dateOfBirth, { required: false })
    if (dobResult.error) return res.status(400).json({ message: dobResult.error })
    dateOfBirth = dobResult.dateOfBirth
  }

  const canActAsClient = req.body.canActAsClient !== undefined
    ? Boolean(req.body.canActAsClient === true || req.body.canActAsClient === 'true')
    : role === 'client'
  const canActAsGardener = req.body.canActAsGardener !== undefined
    ? Boolean(req.body.canActAsGardener === true || req.body.canActAsGardener === 'true')
    : role === 'gardener'

  const connection = await pool.getConnection()
  try {
    await connection.beginTransaction()
    const [existing] = await connection.execute('SELECT id FROM users WHERE email = ? LIMIT 1', [email])
    if (existing.length) {
      await connection.rollback()
      return res.status(409).json({ message: 'An account with this email already exists.' })
    }

    const passwordHash = await bcrypt.hash(password, 10)
    const [ins] = await connection.execute(
      `INSERT INTO users
       (email, password_hash, role, can_act_as_client, can_act_as_gardener, first_name, middle_name, last_name, phone, date_of_birth, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        email,
        passwordHash,
        role,
        canActAsClient ? 1 : 0,
        canActAsGardener ? 1 : 0,
        names.firstName,
        names.middleName,
        names.lastName,
        phoneResult.phone,
        dateOfBirth,
        isActive ? 1 : 0,
      ],
    )
    const userId = ins.insertId

    if (role === 'client' || canActAsClient) {
      await connection.execute(
        'INSERT IGNORE INTO client_profiles (user_id, address, city) VALUES (?, ?, ?)',
        [userId, address, 'Zamboanga City'],
      )
    }
    if (role === 'gardener' || canActAsGardener) {
      await connection.execute(
        'INSERT IGNORE INTO gardener_profiles (user_id, business_name, service_area, is_approved) VALUES (?, ?, ?, ?)',
        [userId, businessName, serviceArea, isApproved ? 1 : 0],
      )
    }

    const [rows] = await connection.execute(
      'SELECT id, email, role, can_act_as_client, can_act_as_gardener, first_name, middle_name, last_name, phone, date_of_birth, avatar_path, is_active, created_at FROM users WHERE id = ? LIMIT 1',
      [userId],
    )
    await connection.commit()
    return res.status(201).json({ user: formatAdminUserRow(rows[0]) })
  } catch (error) {
    await connection.rollback()
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'An account with this email already exists.' })
    }
    return next(error)
  } finally {
    connection.release()
  }
}

async function deleteCategory(req, res, next) {
  const categoryId = Number(req.params.categoryId)
  if (!Number.isInteger(categoryId) || categoryId < 1) {
    return res.status(400).json({ message: 'A valid category is required.' })
  }
  try {
    const [result] = await pool.execute('DELETE FROM service_categories WHERE id = ?', [categoryId])
    if (!result.affectedRows) return res.status(404).json({ message: 'Category was not found.' })
    return res.status(204).send()
  } catch (error) {
    if (error.code === 'ER_ROW_IS_REFERENCED_2' || error.errno === 1451) {
      return res.status(409).json({
        message: 'This category is used by existing services or inquiries and cannot be deleted. Deactivate it instead.',
      })
    }
    return next(error)
  }
}

async function deletePricingAddon(req, res, next) {
  const addonId = Number(req.params.addonId)
  if (!Number.isInteger(addonId) || addonId < 1) {
    return res.status(400).json({ message: 'A valid pricing item is required.' })
  }
  try {
    const [result] = await pool.execute('DELETE FROM pricing_addons WHERE id = ?', [addonId])
    if (!result.affectedRows) return res.status(404).json({ message: 'Pricing item was not found.' })
    return res.status(204).send()
  } catch (error) {
    if (error.code === 'ER_ROW_IS_REFERENCED_2' || error.errno === 1451) {
      return res.status(409).json({
        message: 'This pricing add-on is referenced by existing inquiries and cannot be deleted. Disable it instead.',
      })
    }
    return next(error)
  }
}

async function deleteReport(req, res, next) {
  const reportId = Number(req.params.reportId)
  if (!Number.isInteger(reportId) || reportId < 1) {
    return res.status(400).json({ message: 'A valid report is required.' })
  }
  try {
    const [result] = await pool.execute('DELETE FROM reports WHERE id = ?', [reportId])
    if (!result.affectedRows) return res.status(404).json({ message: 'Report was not found.' })
    return res.status(204).send()
  } catch (error) {
    return next(error)
  }
}

async function listReviews(req, res, next) {
  try {
    const [reviews] = await pool.execute(`
      SELECT r.id, r.booking_id, r.rating, r.review_text, r.is_visible, r.created_at,
             CONCAT(c.first_name, ' ', c.last_name) AS client_name,
             COALESCE(NULLIF(TRIM(gp.business_name), ''), CONCAT(g.first_name, ' ', g.last_name)) AS gardener_name,
             s.title AS service_title
      FROM reviews r
      JOIN users c ON c.id = r.client_id
      JOIN users g ON g.id = r.gardener_id
      LEFT JOIN gardener_profiles gp ON gp.user_id = r.gardener_id
      LEFT JOIN bookings b ON b.id = r.booking_id
      LEFT JOIN services s ON s.id = b.service_id
      ORDER BY r.created_at DESC LIMIT 100
    `)
    return res.json({ reviews })
  } catch (error) {
    return next(error)
  }
}

async function updateReviewVisibility(req, res, next) {
  const reviewId = Number(req.params.reviewId)
  if (!Number.isInteger(reviewId) || reviewId < 1) {
    return res.status(400).json({ message: 'A valid review is required.' })
  }
  const isVisible = req.body.isVisible === true || req.body.isVisible === 'true'
  try {
    const [result] = await pool.execute('UPDATE reviews SET is_visible = ? WHERE id = ?', [isVisible ? 1 : 0, reviewId])
    if (!result.affectedRows) return res.status(404).json({ message: 'Review was not found.' })
    return res.json({ status: 'ok', isVisible })
  } catch (error) {
    return next(error)
  }
}

async function deleteReview(req, res, next) {
  const reviewId = Number(req.params.reviewId)
  if (!Number.isInteger(reviewId) || reviewId < 1) {
    return res.status(400).json({ message: 'A valid review is required.' })
  }
  try {
    const [result] = await pool.execute('DELETE FROM reviews WHERE id = ?', [reviewId])
    if (!result.affectedRows) return res.status(404).json({ message: 'Review was not found.' })
    return res.status(204).send()
  } catch (error) {
    return next(error)
  }
}

async function cancelInquiryByAdmin(req, res, next) {
  const inquiryId = Number(req.params.inquiryId)
  const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : ''
  if (!Number.isInteger(inquiryId) || inquiryId < 1) {
    return res.status(400).json({ message: 'A valid inquiry is required.' })
  }
  if (reason.length < 5 || reason.length > 300) {
    return res.status(400).json({ message: 'Please provide an administrative reason (5–300 characters).' })
  }
  const connection = await pool.getConnection()
  try {
    await connection.beginTransaction()
    const [rows] = await connection.execute(
      'SELECT id, client_id, gardener_id, subject, status FROM inquiries WHERE id = ? LIMIT 1 FOR UPDATE',
      [inquiryId],
    )
    const inquiry = rows[0]
    if (!inquiry) {
      await connection.rollback()
      return res.status(404).json({ message: 'Inquiry was not found.' })
    }
    if (['confirmed', 'cancelled', 'closed'].includes(inquiry.status)) {
      await connection.rollback()
      return res.status(409).json({ message: `This inquiry is already ${inquiry.status} and cannot be force-cancelled.` })
    }
    await connection.execute("UPDATE inquiries SET status = 'cancelled' WHERE id = ?", [inquiryId])
    const notifyMsg = `An administrator closed inquiry "${inquiry.subject}". Reason: ${reason}`
    await createNotification({
      userId: inquiry.client_id,
      type: 'inquiry_status',
      title: 'Inquiry cancelled by administrator',
      message: notifyMsg,
      entityType: 'inquiry',
      entityId: inquiryId,
      connection,
    })
    if (inquiry.gardener_id) {
      await createNotification({
        userId: inquiry.gardener_id,
        type: 'inquiry_status',
        title: 'Inquiry cancelled by administrator',
        message: notifyMsg,
        entityType: 'inquiry',
        entityId: inquiryId,
        connection,
      })
    }
    await connection.commit()
    return res.json({ status: 'cancelled' })
  } catch (error) {
    await connection.rollback()
    return next(error)
  } finally {
    connection.release()
  }
}

async function cancelBookingByAdmin(req, res, next) {
  const bookingId = Number(req.params.bookingId)
  const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : ''
  if (!Number.isInteger(bookingId) || bookingId < 1) {
    return res.status(400).json({ message: 'A valid booking is required.' })
  }
  if (reason.length < 5 || reason.length > 300) {
    return res.status(400).json({ message: 'Please provide an administrative reason (5–300 characters).' })
  }
  const connection = await pool.getConnection()
  try {
    await connection.beginTransaction()
    const [rows] = await connection.execute(
      'SELECT id, client_id, gardener_id, status, transaction_status FROM bookings WHERE id = ? LIMIT 1 FOR UPDATE',
      [bookingId],
    )
    const booking = rows[0]
    if (!booking) {
      await connection.rollback()
      return res.status(404).json({ message: 'Booking was not found.' })
    }
    if (booking.status === 'completed' || booking.status === 'cancelled' || booking.transaction_status === 'closed') {
      await connection.rollback()
      return res.status(409).json({ message: `This booking is already ${booking.status} and cannot be force-cancelled.` })
    }
    await connection.execute(
      `UPDATE bookings
       SET status = 'cancelled',
           cancellation_reason_type = 'other',
           cancellation_reason = ?,
           cancelled_by = ?,
           cancelled_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [`[Admin] ${reason}`.slice(0, 500), req.user.id, bookingId],
    )
    const notifyMsg = `An administrator cancelled this booking. Reason: ${reason}`
    for (const targetUserId of [booking.client_id, booking.gardener_id]) {
      await createNotification({
        userId: targetUserId,
        type: 'booking_cancelled',
        title: 'Booking cancelled by administrator',
        message: notifyMsg,
        entityType: 'booking',
        entityId: bookingId,
        connection,
      })
    }
    await connection.commit()
    return res.json({ status: 'cancelled' })
  } catch (error) {
    await connection.rollback()
    return next(error)
  } finally {
    connection.release()
  }
}

async function getAnalytics(req, res, next) {
  try {
    const [[userStats]] = await pool.query(`
      SELECT
        COUNT(*) AS total_users,
        SUM(is_active = TRUE) AS active_users,
        SUM((role = 'client' OR can_act_as_client = TRUE) AND is_active = TRUE) AS clients,
        SUM((role = 'gardener' OR can_act_as_gardener = TRUE) AND is_active = TRUE) AS gardeners,
        SUM(role = 'clerk' AND is_active = TRUE) AS clerks,
        SUM(role = 'administrator' AND is_active = TRUE) AS admins,
        SUM(created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)) AS new_signups_30d,
        SUM(created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)) AS new_signups_7d
      FROM users
    `)
    const [[gardenerStats]] = await pool.query(`
      SELECT
        SUM(is_approved = TRUE) AS approved_gardeners,
        SUM(is_approved = FALSE) AS pending_gardeners
      FROM gardener_profiles
    `)
    const [[inquiryStats]] = await pool.query(`
      SELECT
        COUNT(*) AS total_inquiries,
        SUM(request_type = 'general') AS general_inquiries,
        SUM(request_type = 'direct') AS direct_inquiries,
        SUM(status IN ('open', 'responded')) AS active_inquiries,
        SUM(status IN ('provider_selected', 'in_agreement')) AS in_agreement_inquiries,
        SUM(status IN ('confirmed', 'accepted')) AS confirmed_inquiries,
        SUM(status IN ('cancelled', 'expired', 'closed', 'declined')) AS closed_or_cancelled_inquiries
      FROM inquiries
    `)
    const [[quoteAgreementStats]] = await pool.query(`
      SELECT
        (SELECT COUNT(*) FROM quotations) AS total_quotations,
        (SELECT COUNT(*) FROM quotations WHERE status = 'accepted') AS accepted_quotations,
        (SELECT COUNT(*) FROM agreements) AS total_agreements,
        (SELECT COUNT(*) FROM agreements WHERE status = 'agreed') AS agreed_agreements
    `)
    const [[bookingStats]] = await pool.query(`
      SELECT
        COUNT(*) AS total_bookings,
        SUM(booking_stage = 'reserved' AND status NOT IN ('cancelled', 'declined')) AS reserved_bookings,
        SUM(booking_stage = 'booked' AND status NOT IN ('cancelled', 'declined')) AS booked_bookings,
        SUM(status = 'in_progress') AS in_progress_bookings,
        SUM(status = 'completed') AS completed_bookings,
        SUM(status IN ('cancelled', 'declined')) AS cancelled_bookings,
        SUM(transaction_status = 'closed') AS closed_transactions
      FROM bookings
    `)
    const [[paymentStats]] = await pool.query(`
      SELECT
        COUNT(*) AS total_payments,
        SUM(status = 'verified') AS verified_count,
        SUM(status = 'pending') AS pending_count,
        SUM(status = 'rejected') AS rejected_count,
        COALESCE(SUM(CASE WHEN status = 'verified' THEN amount ELSE 0 END), 0) AS verified_volume_php,
        COALESCE(SUM(CASE WHEN status = 'pending' THEN amount ELSE 0 END), 0) AS pending_volume_php,
        SUM(gateway_provider = 'manual') AS manual_count,
        SUM(gateway_provider IN ('paymongo', 'sandbox_demo')) AS gateway_count
      FROM booking_payments
    `)
    const [[avgBookingVal]] = await pool.query(`
      SELECT COALESCE(AVG(a.amount), 0) AS avg_booking_value_php
      FROM bookings b
      JOIN agreements a ON a.id = b.agreement_id
      WHERE b.status NOT IN ('cancelled', 'declined')
    `)
    const [[reviewStats]] = await pool.query(`
      SELECT
        COUNT(*) AS total_reviews,
        SUM(is_visible = TRUE) AS visible_reviews,
        SUM(is_visible = FALSE) AS hidden_reviews,
        COALESCE(ROUND(AVG(CASE WHEN is_visible = TRUE THEN rating END), 2), 0) AS avg_rating
      FROM reviews
    `)
    const [[reportStats]] = await pool.query(`
      SELECT
        COUNT(*) AS total_reports,
        SUM(status IN ('open', 'reviewing')) AS open_reports,
        SUM(status IN ('resolved', 'dismissed')) AS resolved_reports
      FROM reports
    `)
    const [aiRows] = await pool.query(`
      SELECT
        feature,
        COUNT(*) AS count_30d,
        SUM(created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)) AS count_7d
      FROM ai_usage_log
      WHERE created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
      GROUP BY feature
    `)
    const [topCategories] = await pool.query(`
      SELECT
        sc.id, sc.name, sc.is_active,
        (SELECT COUNT(*) FROM services s WHERE s.category_id = sc.id AND s.is_active = TRUE) AS active_services,
        (SELECT COUNT(*) FROM inquiries i WHERE i.category_id = sc.id) AS inquiry_count
      FROM service_categories sc
      ORDER BY inquiry_count DESC, active_services DESC, sc.name ASC
      LIMIT 8
    `)
    const [topAreas] = await pool.query(`
      SELECT
        TRIM(location) AS area,
        COUNT(*) AS inquiry_count
      FROM inquiries
      WHERE location IS NOT NULL AND TRIM(location) <> ''
      GROUP BY TRIM(location)
      ORDER BY inquiry_count DESC, area ASC
      LIMIT 6
    `)
    const [monthlyInquiries] = await pool.query(`
      SELECT DATE_FORMAT(created_at, '%Y-%m') AS month, COUNT(*) AS count
      FROM inquiries
      WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH)
      GROUP BY month
      ORDER BY month ASC
    `)
    const [monthlyBookings] = await pool.query(`
      SELECT DATE_FORMAT(requested_at, '%Y-%m') AS month, COUNT(*) AS count
      FROM bookings
      WHERE requested_at >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH)
      GROUP BY month
      ORDER BY month ASC
    `)
    const [monthlyPayments] = await pool.query(`
      SELECT DATE_FORMAT(created_at, '%Y-%m') AS month, COALESCE(SUM(amount), 0) AS volume
      FROM booking_payments
      WHERE status = 'verified' AND created_at >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH)
      GROUP BY month
      ORDER BY month ASC
    `)

    const aiByFeature = {
      garden_plan: 0,
      requirements_assist: 0,
      photo_analysis: 0,
      image_generation: 0,
    }
    let aiTotal30d = 0
    let aiTotal7d = 0
    for (const row of aiRows) {
      const c30 = Number(row.count_30d || 0)
      const c7 = Number(row.count_7d || 0)
      aiTotal30d += c30
      aiTotal7d += c7
      if (row.feature in aiByFeature) aiByFeature[row.feature] = c30
    }

    // Build chronological last-6-months trend table
    const trendMap = new Map()
    const now = new Date()
    for (let offset = 5; offset >= 0; offset -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - offset, 1)
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      trendMap.set(key, {
        month: key,
        label: d.toLocaleDateString(undefined, { month: 'short', year: '2-digit' }),
        inquiries: 0,
        bookings: 0,
        verifiedVolumePhp: 0,
      })
    }
    for (const r of monthlyInquiries) {
      if (trendMap.has(r.month)) trendMap.get(r.month).inquiries = Number(r.count || 0)
    }
    for (const r of monthlyBookings) {
      if (trendMap.has(r.month)) trendMap.get(r.month).bookings = Number(r.count || 0)
    }
    for (const r of monthlyPayments) {
      if (trendMap.has(r.month)) trendMap.get(r.month).verifiedVolumePhp = Number(r.volume || 0)
    }

    const totalInq = Number(inquiryStats.total_inquiries || 0)
    const totalBkg = Number(bookingStats.total_bookings || 0)
    const completedBkg = Number(bookingStats.completed_bookings || 0)

    return res.json({
      generatedAt: new Date().toISOString(),
      users: {
        totalUsers: Number(userStats.total_users || 0),
        activeUsers: Number(userStats.active_users || 0),
        clients: Number(userStats.clients || 0),
        gardeners: Number(userStats.gardeners || 0),
        approvedGardeners: Number(gardenerStats.approved_gardeners || 0),
        pendingGardeners: Number(gardenerStats.pending_gardeners || 0),
        clerks: Number(userStats.clerks || 0),
        admins: Number(userStats.admins || 0),
        newSignups30d: Number(userStats.new_signups_30d || 0),
        newSignups7d: Number(userStats.new_signups_7d || 0),
      },
      funnel: {
        totalInquiries: totalInq,
        generalInquiries: Number(inquiryStats.general_inquiries || 0),
        directInquiries: Number(inquiryStats.direct_inquiries || 0),
        activeInquiries: Number(inquiryStats.active_inquiries || 0),
        inAgreementInquiries: Number(inquiryStats.in_agreement_inquiries || 0),
        confirmedInquiries: Number(inquiryStats.confirmed_inquiries || 0),
        closedOrCancelledInquiries: Number(inquiryStats.closed_or_cancelled_inquiries || 0),
        totalQuotations: Number(quoteAgreementStats.total_quotations || 0),
        acceptedQuotations: Number(quoteAgreementStats.accepted_quotations || 0),
        totalAgreements: Number(quoteAgreementStats.total_agreements || 0),
        agreedAgreements: Number(quoteAgreementStats.agreed_agreements || 0),
        totalBookings: totalBkg,
        reservedBookings: Number(bookingStats.reserved_bookings || 0),
        bookedBookings: Number(bookingStats.booked_bookings || 0),
        inProgressBookings: Number(bookingStats.in_progress_bookings || 0),
        completedBookings: completedBkg,
        cancelledBookings: Number(bookingStats.cancelled_bookings || 0),
        closedTransactions: Number(bookingStats.closed_transactions || 0),
        inquiryToBookingRate: totalInq > 0 ? Math.round((totalBkg / totalInq) * 100) : 0,
        bookingCompletionRate: totalBkg > 0 ? Math.round((completedBkg / totalBkg) * 100) : 0,
      },
      payments: {
        totalPayments: Number(paymentStats.total_payments || 0),
        verifiedCount: Number(paymentStats.verified_count || 0),
        pendingCount: Number(paymentStats.pending_count || 0),
        rejectedCount: Number(paymentStats.rejected_count || 0),
        verifiedVolumePhp: Number(paymentStats.verified_volume_php || 0),
        pendingVolumePhp: Number(paymentStats.pending_volume_php || 0),
        manualCount: Number(paymentStats.manual_count || 0),
        gatewayCount: Number(paymentStats.gateway_count || 0),
        avgBookingValuePhp: Number(Number(avgBookingVal.avg_booking_value_php || 0).toFixed(2)),
      },
      reviews: {
        totalReviews: Number(reviewStats.total_reviews || 0),
        visibleReviews: Number(reviewStats.visible_reviews || 0),
        hiddenReviews: Number(reviewStats.hidden_reviews || 0),
        avgRating: Number(reviewStats.avg_rating || 0),
      },
      reports: {
        totalReports: Number(reportStats.total_reports || 0),
        openReports: Number(reportStats.open_reports || 0),
        resolvedReports: Number(reportStats.resolved_reports || 0),
      },
      aiUsage: {
        total30d: aiTotal30d,
        last7d: aiTotal7d,
        byFeature: aiByFeature,
      },
      topCategories: topCategories.map((c) => ({
        id: c.id,
        name: c.name,
        isActive: Boolean(c.is_active),
        activeServices: Number(c.active_services || 0),
        inquiryCount: Number(c.inquiry_count || 0),
      })),
      topAreas: topAreas.map((a) => ({
        area: a.area,
        inquiryCount: Number(a.inquiry_count || 0),
      })),
      monthlyTrend: Array.from(trendMap.values()),
    })
  } catch (error) {
    return next(error)
  }
}

module.exports = {
  cancelBookingByAdmin,
  cancelInquiryByAdmin,
  createCategory,
  createClerkAssignment,
  createPricingAddon,
  createUser,
  deleteCategory,
  deleteClerkAssignment,
  deletePricingAddon,
  deleteReport,
  deleteReview,
  deleteService,
  deleteUser,
  getAnalytics,
  getSummary,
  listClerkAssignments,
  listPendingGardeners,
  listActivity,
  listCategories,
  listPricingAddons,
  listReports,
  listReviews,
  listServices,
  updateUser,
  updateUserStatus,
  updateCategory,
  updateGardenerApproval,
  updatePricingAddon,
  updateReport,
  updateReviewVisibility,
  updateService,
  updateServiceStatus,
}
