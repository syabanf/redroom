import { createContext, useContext } from 'react'
import type { Account } from '@/domain/access'

export const AccountContext = createContext<Account | null>(null)

/** The signed-in account. `SessionGate` provides it to every page behind the login. */
export function useAccount(): Account {
  const account = useContext(AccountContext)
  if (!account) throw new Error('useAccount needs a <SessionGate> above it')
  return account
}

/** Only the owner sees costs, margin and the money pages. */
export const useIsOwner = () => useAccount().role === 'owner'
