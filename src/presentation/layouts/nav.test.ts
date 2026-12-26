import { expect, it } from 'vitest'
import { childrenOf, currentLeaf, isInside, NAV } from './nav'

const at = (address: string) => {
  const { pathname, search, hash } = new URL(address, 'http://x')
  const item = NAV.find((n) => isInside(n, pathname))
  return [item?.label, item && currentLeaf(childrenOf(item, pathname), { pathname, search, hash })?.label]
}

it.each([
  ['/', 'Home', 'All work'],
  ['/?discipline=plumbing&year=2026', 'Home', 'Plumbing'],
  ['/projects?q=senopati', 'Projects', 'All projects'],
  ['/projects?stage=review', 'Projects', 'Waiting for client'],
  ['/projects/prj-1', 'Projects', 'Overview'],
  ['/projects/prj-1/budget?view=shopping', 'Projects', 'Estimate'],
  ['/finance?tab=invoices', 'Finance', 'Invoices'],
  ['/finance?tab=invoices&status=overdue', 'Finance', 'Overdue invoices'],
  ['/catalog?view=paints&q=blue', 'Catalog', 'Paint colors'],
  ['/master?kind=clients', 'Master data', 'Clients'],
  ['/master?kind=skills', 'Master data', 'Skills'],
  ['/import?kind=paints', 'Master data', 'Import CSV'],
  ['/settings#data', 'Settings', 'Browser data'],
  ['/guide#money', 'Guide', 'Finance'],
  ['/guide#contracts', 'Guide', 'All topics'],
])('%s opens %s, %s', (address, menu, leaf) => {
  expect(at(address)).toEqual([menu, leaf])
})

it('keeps the menu open on a contract, where no submenu link fits', () => {
  expect(at('/contracts/ktr-1')).toEqual(['Finance', undefined])
})
