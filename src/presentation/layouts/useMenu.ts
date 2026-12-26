import { canOpen } from '@/domain/access'
import { useAccount } from '../hooks/useAccount'
import { NAV } from './nav'

/** The menu of the signed-in account. */
export function useMenu() {
  const account = useAccount()
  return NAV.filter((n) => canOpen(account, n.to)).map((n) => ({ ...n, children: n.children.filter((c) => canOpen(account, c.needs ?? n.to)) }))
}
