import {
  Bell,
  CalendarDays,
  ClipboardList,
  CreditCard,
  FileText,
  MessageCircle,
  Star,
  UserRound,
} from 'lucide-react'

const PRESENTATION_BY_TYPE = {
  new_message: { category: 'message', label: 'Message', Icon: MessageCircle },
  new_inquiry: { category: 'request', label: 'Inquiry', Icon: ClipboardList, requiresAction: true },
  inquiry_status: { category: 'request', label: 'Request', Icon: ClipboardList },
  new_quotation: { category: 'offer', label: 'Offer', Icon: FileText, requiresAction: true },
  quotation_revised: { category: 'offer', label: 'Offer', Icon: FileText, requiresAction: true },
  quotation_status: { category: 'offer', label: 'Offer', Icon: FileText },
  agreement_proposed: { category: 'agreement', label: 'Agreement', Icon: FileText, requiresAction: true },
  agreement_revised: { category: 'agreement', label: 'Agreement', Icon: FileText, requiresAction: true },
  agreement_approved: { category: 'agreement', label: 'Agreement', Icon: FileText },
  agreement_cancelled: { category: 'agreement', label: 'Agreement', Icon: FileText },
  booking_confirmed: { category: 'booking', label: 'Booking', Icon: CalendarDays },
  booking_status: { category: 'booking', label: 'Booking', Icon: CalendarDays },
  booking_reschedule: { category: 'booking', label: 'Schedule', Icon: CalendarDays },
  booking_reminder: { category: 'booking', label: 'Reminder', Icon: CalendarDays },
  booking_payment: { category: 'payment', label: 'Payment', Icon: CreditCard },
  new_review: { category: 'review', label: 'Review', Icon: Star },
  clerk_assignment: { category: 'account', label: 'Account', Icon: UserRound },
}

export function getNotificationPresentation(notification) {
  const type = notification?.notification_type
  const presentation = PRESENTATION_BY_TYPE[type] || {
    category: 'general',
    label: 'Update',
    Icon: Bell,
  }
  const title = notification?.title || ''
  const urgentReminder = type === 'booking_reminder' && /^(Overdue schedule:|Urgent\s+—)/i.test(title)
  const actionRequired = Boolean(presentation.requiresAction)
    || (type === 'booking_reschedule' && /^Reschedule requested/i.test(title))
    || (type === 'booking_payment' && /^Payment proof (submitted|rejected)/i.test(title))
    || urgentReminder

  return {
    ...presentation,
    priority: urgentReminder ? 'urgent' : actionRequired ? 'action' : null,
  }
}

export function getNotificationTone(notification, presentation = getNotificationPresentation(notification)) {
  const type = notification?.notification_type || ''
  const title = notification?.title || ''
  if (
    presentation.priority === 'urgent'
    || type === 'agreement_cancelled'
    || /rejected|declined|cancelled/i.test(title)
  ) {
    return 'red'
  }
  if (presentation.category === 'offer' || (presentation.category === 'agreement' && type !== 'agreement_approved')) {
    return 'orange'
  }
  if (presentation.category === 'booking' || type === 'agreement_approved') {
    return 'green'
  }
  if (presentation.category === 'payment') {
    return 'teal'
  }
  if (presentation.category === 'request') {
    return 'blue'
  }
  if (presentation.category === 'review') {
    return 'gold'
  }
  return 'olive'
}
