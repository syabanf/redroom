import { useResource } from '../../hooks/useResource'
import { useServices } from '../../hooks/useServices'

export function useFinance() {
  const { finance } = useServices()
  return useResource('finance', finance.load)
}

export type FinanceData = NonNullable<ReturnType<typeof useFinance>['data']>
