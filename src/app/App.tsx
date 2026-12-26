import { RouterProvider } from 'react-router'
import { ServicesContext } from '@/presentation/hooks/useServices'
import { ToastProvider } from '@/presentation/ui/Toast'
import { services } from './container'
import { router } from './router'

export const App = () => (
  <ServicesContext.Provider value={services}>
    <ToastProvider>
      <RouterProvider router={router} />
    </ToastProvider>
  </ServicesContext.Provider>
)
