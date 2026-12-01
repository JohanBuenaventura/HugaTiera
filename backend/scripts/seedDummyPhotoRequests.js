const fsp = require('node:fs/promises')
const path = require('node:path')
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true })
const { pool } = require('../config/database')
const { processAndSaveRequestImage } = require('../middleware/upload.middleware')

const UPLOAD_DIR = 'C:/Users/ASUS TUF/.gemini/antigravity/brain/bf217581-4e55-4255-b65b-a42e42e3288d/.user_uploaded'

async function attachPhoto(inquiryId, userId, filename, aiDescription) {
  const buf = await fsp.readFile(path.join(UPLOAD_DIR, filename))
  const saved = await processAndSaveRequestImage(buf, userId, 'original')
  await pool.execute(
    `INSERT INTO request_images (inquiry_id, uploaded_by, kind, file_path, mime_type, file_size, ai_description)
     VALUES (?, ?, 'original', ?, ?, ?, ?)`,
    [inquiryId, userId, saved.relativePath, saved.mimeType, saved.fileSize, aiDescription],
  )
}

async function run() {
  const [users] = await pool.execute(
    "SELECT id, email FROM users WHERE email IN ('dummy1@hugatiera.local', 'dummy2@hugatiera.local', 'dummy3@hugatiera.local')",
  )
  const idByEmail = Object.fromEntries(users.map((u) => [u.email, u.id]))
  const dummy1Id = idByEmail['dummy1@hugatiera.local']
  const dummy2Id = idByEmail['dummy2@hugatiera.local']
  const dummy3Id = idByEmail['dummy3@hugatiera.local']
  if (!dummy1Id || !dummy2Id || !dummy3Id) {
    throw new Error('dummy1, dummy2, or dummy3 user not found.')
  }

  const [cats] = await pool.query('SELECT id, name FROM service_categories WHERE is_active = TRUE ORDER BY id ASC')
  const catByName = (kw) => (cats.find((c) => c.name.toLowerCase().includes(kw)) || cats[0]).id

  const [svc2Rows] = await pool.execute('SELECT id FROM services WHERE gardener_id = ? LIMIT 1', [dummy2Id])
  const [svc3Rows] = await pool.execute('SELECT id FROM services WHERE gardener_id = ? LIMIT 1', [dummy3Id])
  const svc2Id = svc2Rows[0]?.id || null
  const svc3Id = svc3Rows[0]?.id || null

  const specs = [
    {
      requestType: 'general',
      gardenerId: null,
      serviceId: null,
      categoryId: catByName('landscap'),
      subject: 'Ivy Wall Trim & Flowering Border Refresh',
      description: 'Looking to neatly trim the climbing ivy along the stone wall, prune the flowering shrubs in front, and edge the lawn border.',
      aiSummary: 'AI Summary: Stone garden wall with dense climbing ivy and foreground flowering beds; needs selective ivy trimming and shrub shaping.',
      location: 'Brgy. Tetuan, Zamboanga City',
      areaSqm: 35,
      complexity: 'moderate',
      materials: 'provider_supplied',
      minAmt: 5500,
      maxAmt: 9000,
      status: 'open',
      photos: [
        {
          file: 'media_1796045586380_84bb4436.jpg',
          note: 'Ivy-covered stone wall with foreground perennial border and lawn edge.',
        },
      ],
    },
    {
      requestType: 'general',
      gardenerId: null,
      serviceId: null,
      categoryId: catByName('clean'),
      subject: 'Overgrown Stone Courtyard Clearing & Moss Removal',
      description: 'Need full clearing of overgrown weeds, moss scrubbing on stone steps and monument base, and green-waste hauling.',
      aiSummary: 'AI Summary: Sunken stone courtyard with heavy weed growth and moss on steps; requires brush clearing and pressure/manual moss cleanup.',
      location: 'Brgy. Pasonanca, Zamboanga City',
      areaSqm: 60,
      complexity: 'complex',
      materials: 'client_provides',
      minAmt: 7500,
      maxAmt: 13000,
      status: 'open',
      photos: [
        {
          file: 'media_1796045592524_a4135e4b.jpg',
          note: 'Mossy stone centerpiece with overgrown perimeter shrubs and stone steps.',
        },
      ],
    },
    {
      requestType: 'general',
      gardenerId: null,
      serviceId: null,
      categoryId: catByName('landscap'),
      subject: 'Walled Garden Raised Beds & Gravel Path Tidying',
      description: 'Prepping the soil mounds for planting, clearing weeds along the gravel walkway, and tidying the area around the brick arch.',
      aiSummary: 'AI Summary: Brick-walled garden with gravel path, bench, and newly mounded planting beds ready for turfing and border plants.',
      location: 'Brgy. Guiwan, Zamboanga City',
      areaSqm: 50,
      complexity: 'moderate',
      materials: 'provider_supplied',
      minAmt: 6000,
      maxAmt: 10500,
      status: 'responded',
      offerFrom: { gardenerId: dummy2Id, amount: 7800, details: 'Includes soil conditioning, gravel weeding, and ornamental border planting.' },
      photos: [
        {
          file: 'media_1796045597007_c206f6a2.jpg',
          note: 'Brick garden arch, gravel path, bench, and prepared soil mounds.',
        },
        {
          file: 'media_1796045604494_1be63ae4.jpg',
          note: 'Secondary angle showing full walled garden bed layout.',
        },
      ],
    },
    {
      requestType: 'direct',
      gardenerId: dummy2Id,
      serviceId: svc2Id,
      categoryId: catByName('maint'),
      subject: 'Wall Shrub Pruning, Netting Removal & Lawn Mowing',
      description: 'Direct request for Dummy2: remove old garden netting along the brick wall, prune the large shrub by the doorway, and mow the grass.',
      aiSummary: 'AI Summary: Weathered brick wall with dense wall shrub, old netting, and uneven lawn needing mowing and debris clearing.',
      location: 'Brgy. Tumaga, Zamboanga City',
      areaSqm: 28,
      complexity: 'simple',
      materials: 'client_provides',
      minAmt: 2200,
      maxAmt: 3800,
      status: 'open',
      photos: [
        {
          file: 'media_1796045601058_41022b74.jpg',
          note: 'Brick wall with overgrown shrub, garden netting, and grassy foreground.',
        },
      ],
    },
    {
      requestType: 'general',
      gardenerId: null,
      serviceId: null,
      categoryId: catByName('clean'),
      subject: 'Brick Wall Rubble Clearing & Border Shrub Planting',
      description: 'Clear fallen brick/stone debris along the wall base, level the gravel edge, and plant low-maintenance shrubs.',
      aiSummary: 'AI Summary: Brick garden wall with fallen masonry rubble at the base and climbing rose/ivy on the left.',
      location: 'Brgy. Putik, Zamboanga City',
      areaSqm: 22,
      complexity: 'moderate',
      materials: 'provider_supplied',
      minAmt: 3500,
      maxAmt: 6000,
      status: 'open',
      photos: [
        {
          file: 'media_1796045608733_a1e8aad7.jpg',
          note: 'Fallen brick debris along garden wall with flowering shrub on the left.',
        },
      ],
    },
    {
      requestType: 'direct',
      gardenerId: dummy3Id,
      serviceId: svc3Id,
      categoryId: catByName('lawn'),
      subject: 'Courtyard Topiary Shaping & Hedge Maintenance',
      description: 'Direct request for Dummy3: shape the round topiary trees, trim the courtyard hedges, and sweep the stone basin walkway.',
      aiSummary: 'AI Summary: Formal courtyard garden with sculpted spherical topiaries, side hedges, and stone water channel.',
      location: 'Brgy. Sta. Maria, Zamboanga City',
      areaSqm: 42,
      complexity: 'moderate',
      materials: 'client_provides',
      minAmt: 3000,
      maxAmt: 5200,
      status: 'responded',
      offerFrom: { gardenerId: dummy3Id, amount: 3800, details: '2-person crew for precision topiary shaping and courtyard sweep.' },
      photos: [
        {
          file: 'media_1796045611838_326f5df5.jpg',
          note: 'Courtyard topiary trees flanking central stone basin.',
        },
      ],
    },
  ]

  for (const item of specs) {
    const [existing] = await pool.execute(
      'SELECT id FROM inquiries WHERE client_id = ? AND subject = ? LIMIT 1',
      [dummy1Id, item.subject],
    )
    if (existing[0]) {
      console.log(`Skipping existing: ${item.subject} (#${existing[0].id})`)
      continue
    }

    const [ins] = await pool.execute(
      `INSERT INTO inquiries
        (client_id, gardener_id, service_id, category_id, request_type, subject, description, ai_summary,
         location, area_sqm, work_complexity, materials_option, site_visit_requested,
         estimated_min_amount, estimated_max_amount, status, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE, ?, ?, ?, DATE_ADD(NOW(), INTERVAL 14 DAY))`,
      [
        dummy1Id,
        item.gardenerId,
        item.serviceId,
        item.categoryId,
        item.requestType,
        item.subject,
        item.description,
        item.aiSummary,
        item.location,
        item.areaSqm,
        item.complexity,
        item.materials,
        item.minAmt,
        item.maxAmt,
        item.status,
      ],
    )
    const inquiryId = ins.insertId

    for (const p of item.photos) {
      await attachPhoto(inquiryId, dummy1Id, p.file, p.note)
    }

    if (item.offerFrom) {
      await pool.execute(
        `INSERT INTO quotations
          (inquiry_id, gardener_id, amount, labor_amount, materials_amount, details,
           availability_start, availability_end, estimated_working_days, estimated_hours, status, response_type, revision_number, active_flag)
         VALUES (?, ?, ?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL 3 DAY), DATE_ADD(NOW(), INTERVAL 4 DAY), 1, 6, 'pending', 'offer', 1, TRUE)`,
        [
          inquiryId,
          item.offerFrom.gardenerId,
          item.offerFrom.amount,
          Math.round(item.offerFrom.amount * 0.6),
          Math.round(item.offerFrom.amount * 0.4),
          item.offerFrom.details,
        ],
      )
    }

    console.log(`Created inquiry #${inquiryId}: ${item.subject} (${item.requestType}, ${item.status}, ${item.photos.length} photo(s))`)
  }
}

run()
  .then(() => pool.end())
  .catch((err) => {
    console.error('Failed:', err)
    pool.end().finally(() => process.exit(1))
  })
