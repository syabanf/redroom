import { Link } from 'react-router'
import { buttonStyles } from '../ui/buttonStyles'
import { EmptyState } from '../ui/States'

export const NotFoundPage = () => (
  <main className="grid min-h-dvh place-items-center p-6">
    <h1 className="sr-only">Page not found</h1>
    <EmptyState title="Page not found" action={<Link to="/" className={buttonStyles({ variant: 'accent' })}>Go to home</Link>}>The address is wrong or the page has moved.</EmptyState>
  </main>
)
