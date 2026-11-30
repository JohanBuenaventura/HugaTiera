const express = require('express')
const {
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
  listActivity,
  listCategories,
  listClerkAssignments,
  listPendingGardeners,
  listPricingAddons,
  listReports,
  listReviews,
  listServices,
  updateCategory,
  updateGardenerApproval,
  updatePricingAddon,
  updateReport,
  updateReviewVisibility,
  updateService,
  updateServiceStatus,
  updateUser,
  updateUserStatus,
} = require('../controllers/admin.controller')
const { requireAuth, requireRole } = require('../middleware/auth.middleware')

const router = express.Router()

router.use(requireAuth, requireRole('administrator'))
router.get('/summary', getSummary)
router.get('/analytics', getAnalytics)

router.post('/users', createUser)
router.patch('/users/:userId', updateUser)
router.patch('/users/:userId/status', updateUserStatus)
router.delete('/users/:userId', deleteUser)

router.get('/clerk-assignments', listClerkAssignments)
router.post('/clerk-assignments', createClerkAssignment)
router.delete('/clerk-assignments/:assignmentId', deleteClerkAssignment)

router.get('/gardeners/pending', listPendingGardeners)
router.patch('/gardeners/:userId/approval', updateGardenerApproval)

router.get('/categories', listCategories)
router.post('/categories', createCategory)
router.patch('/categories/:categoryId', updateCategory)
router.delete('/categories/:categoryId', deleteCategory)

router.get('/pricing-addons', listPricingAddons)
router.post('/pricing-addons', createPricingAddon)
router.patch('/pricing-addons/:addonId', updatePricingAddon)
router.delete('/pricing-addons/:addonId', deletePricingAddon)

router.get('/services', listServices)
router.patch('/services/:serviceId', updateService)
router.patch('/services/:serviceId/status', updateServiceStatus)
router.delete('/services/:serviceId', deleteService)

router.get('/activity', listActivity)
router.patch('/inquiries/:inquiryId/cancel', cancelInquiryByAdmin)
router.patch('/bookings/:bookingId/cancel', cancelBookingByAdmin)

router.get('/reports', listReports)
router.patch('/reports/:reportId', updateReport)
router.delete('/reports/:reportId', deleteReport)

router.get('/reviews', listReviews)
router.patch('/reviews/:reviewId/visibility', updateReviewVisibility)
router.delete('/reviews/:reviewId', deleteReview)

module.exports = router
