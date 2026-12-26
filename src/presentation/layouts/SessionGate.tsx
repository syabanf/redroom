import { useEffect } from 'react'
import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router'
import { canOpen, startPage } from '@/domain/access'
import { AccountContext } from '../hooks/useAccount'
import { useResource } from '../hooks/useResource'
import { useServices } from '../hooks/useServices'
import { buttonStyles } from '../ui/buttonStyles'
import { CardSkeleton, EmptyState, ErrorState } from '../ui/States'

/** Lets an account into the pages of its role. A visitor sees the landing page or the login instead. */
export function SessionGate() {
  const { auth } = useServices()
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const { data, error, reload } = useResource('session', async () => ({ account: await auth.current() }))
  // Signing out, here or in another tab, ends on the landing page.
  useEffect(() => auth.onChange(async () => {
    if (await auth.current()) void reload()
    else void navigate('/welcome')
  }), [auth, navigate, reload])
  if (error) return <div className="p-6"><ErrorState error={error} onRetry={reload} /></div>
  if (!data) return <div className="p-6"><CardSkeleton lines={5} /></div>
  const { account } = data
  if (!account) return <Navigate replace to={pathname === '/' ? '/welcome' : `/login?next=${encodeURIComponent(pathname + search)}`} />
  if (!canOpen(account, pathname)) {
    if (account.role === 'client') return <Navigate replace to={startPage(account, null)} />
    return (
      <main className="grid min-h-dvh place-items-center p-6">
        <h1 className="sr-only">No access</h1>
        <EmptyState title="This page is for the studio owner" action={<Link to="/" className={buttonStyles({ variant: 'accent' })}>Go to home</Link>}>You are signed in as {account.name}. Switch accounts with the name button in the menu.</EmptyState>
      </main>
    )
  }
  return <AccountContext.Provider value={account}><Outlet /></AccountContext.Provider>
}
