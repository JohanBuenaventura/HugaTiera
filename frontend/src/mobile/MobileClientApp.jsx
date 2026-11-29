import { useLocation } from 'react-router-dom'
import AppSidebar from '../components/AppSidebar'
import MobileClientAssistant from './MobileClientAssistant'
import MobileClientMarketplace from './MobileClientMarketplace'
import MobileClientOverview from './MobileClientOverview'
import MobileClientProfile from './MobileClientProfile'
import MobileClientWork from './MobileClientWork'

export default function MobileClientApp() {
  const location = useLocation()
  const params = new URLSearchParams(location.search)
  const path = location.pathname

  const serviceMatch = path.match(/^\/services\/([^/]+)$/)
  const gardenerMatch = path.match(/^\/gardeners\/([^/]+)$/)
  const inquiryMatch = path.match(/^\/inquiries\/([^/]+)$/)
  const bookingMatch = path.match(/^\/bookings\/([^/]+)$/)

  let screen = <MobileClientOverview />
  if (path === '/assistant') {
    screen = <MobileClientAssistant />
  } else if (path === '/services') {
    screen = <MobileClientMarketplace screen="services" />
  } else if (serviceMatch) {
    screen = <MobileClientMarketplace screen="service-detail" id={decodeURIComponent(serviceMatch[1])} />
  } else if (gardenerMatch) {
    screen = <MobileClientMarketplace screen="gardener" id={decodeURIComponent(gardenerMatch[1])} />
  } else if (path === '/inquiries/new') {
    screen = <MobileClientWork screen="inquiry-create" />
  } else if (inquiryMatch) {
    screen = <MobileClientWork screen="inquiry-detail" id={decodeURIComponent(inquiryMatch[1])} />
  } else if (path === '/inquiries') {
    screen = <MobileClientWork screen="inquiries" tab={params.get('tab') || 'all'} />
  } else if (path === '/bookings/new') {
    screen = <MobileClientWork screen="booking-create" />
  } else if (bookingMatch) {
    screen = <MobileClientWork screen="booking-detail" id={decodeURIComponent(bookingMatch[1])} />
  } else if (path === '/bookings') {
    screen = <MobileClientWork screen="bookings" />
  } else if (path === '/messages') {
    screen = <MobileClientWork screen="messages" />
  } else if (path === '/notifications') {
    screen = <MobileClientWork screen="notifications" />
  } else if (path === '/profile' || params.get('tab') === 'profile') {
    screen = <MobileClientProfile />
  }

  return (
    <>
      <AppSidebar />
      <main className="mobile-app mobile-client-app" id="main-content">
        {screen}
      </main>
    </>
  )
}
