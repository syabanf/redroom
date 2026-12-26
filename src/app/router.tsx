import { createBrowserRouter } from 'react-router'
import { HomePage } from '@/presentation/features/home/HomePage'
import { NotFoundPage } from '@/presentation/features/NotFoundPage'
import { ProjectsPage } from '@/presentation/features/projects/ProjectsPage'
import { AppShell } from '@/presentation/layouts/AppShell'
import { SessionGate } from '@/presentation/layouts/SessionGate'
import { CardSkeleton } from '@/presentation/ui/States'
import { RouteError } from './RouteError'

export const router = createBrowserRouter([
  {
    element: <SessionGate />,
    errorElement: <RouteError />,
    hydrateFallbackElement: <CardSkeleton lines={5} />,
    children: [
      {
        element: <AppShell />,
        errorElement: <RouteError />,
        children: [
          { index: true, element: <HomePage /> },
          { path: 'projects', element: <ProjectsPage /> },
          { path: 'projects/:id', lazy: async () => ({ Component: (await import('@/presentation/features/projects/ProjectPage')).ProjectPage }) },
          { path: 'projects/:id/budget', lazy: async () => ({ Component: (await import('@/presentation/features/budget/BudgetPage')).BudgetPage }) },
          { path: 'projects/:id/quotation/:revisionId', lazy: async () => ({ Component: (await import('@/presentation/features/review/QuotationPage')).QuotationPage }) },
          { path: 'catalog', lazy: async () => ({ Component: (await import('@/presentation/features/catalog/CatalogPage')).CatalogPage }) },
          { path: 'master', lazy: async () => ({ Component: (await import('@/presentation/features/master/MasterPage')).MasterPage }) },
          { path: 'import', lazy: async () => ({ Component: (await import('@/presentation/features/import/ImportPage')).ImportPage }) },
          { path: 'projects/:id/versions', lazy: async () => ({ Component: (await import('@/presentation/features/versions/VersionsPage')).VersionsPage }) },
          { path: 'projects/:id/render', lazy: async () => ({ Component: (await import('@/presentation/features/render/RenderPage')).RenderPage }) },
          { path: 'projects/:id/drawings', lazy: async () => ({ Component: (await import('@/presentation/features/drawings/DrawingsPage')).DrawingsPage }) },
          { path: 'finance', lazy: async () => ({ Component: (await import('@/presentation/features/finance/FinancePage')).FinancePage }) },
          { path: 'contracts/:id', lazy: async () => ({ Component: (await import('@/presentation/features/finance/ContractPage')).ContractPage }) },
          { path: 'invoices/:id', lazy: async () => ({ Component: (await import('@/presentation/features/finance/InvoicePage')).InvoicePage }) },
          { path: 'guide', lazy: async () => ({ Component: (await import('@/presentation/features/guide/GuidePage')).GuidePage }) },
          { path: 'settings', lazy: async () => ({ Component: (await import('@/presentation/features/settings/SettingsPage')).SettingsPage }) },
        ],
      },
      { path: 'projects/new', lazy: async () => ({ Component: (await import('@/presentation/features/projects/NewProjectPage')).NewProjectPage }) },
      { path: 'projects/:id/studio', lazy: async () => ({ Component: (await import('@/presentation/features/studio/StudioPage')).StudioPage }) },
      { path: 'projects/:id/bim', lazy: async () => ({ Component: (await import('@/presentation/features/bim/BimPage')).BimPage }) },
      { path: 'portal/:clientId', lazy: async () => ({ Component: (await import('@/presentation/features/portal/PortalPage')).PortalPage }) },
      { path: 'review/:id/:revisionId', lazy: async () => ({ Component: (await import('@/presentation/features/review/ReviewPage')).ReviewPage }) },
    ],
  },
  {
    errorElement: <RouteError />,
    hydrateFallbackElement: <CardSkeleton lines={5} />,
    children: [
      { path: 'welcome', lazy: async () => ({ Component: (await import('@/presentation/features/landing/LandingPage')).LandingPage }) },
      { path: 'login', lazy: async () => ({ Component: (await import('@/presentation/features/login/LoginPage')).LoginPage }) },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
