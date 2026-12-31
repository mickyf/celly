import { RouterProvider, createRouter } from '@tanstack/react-router'
import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import * as Sentry from '@sentry/react'
import { RouteError } from './components/RouteError'
import { reportError } from './lib/reportError'
import { instrumentRouter } from './lib/sentry'

// Import the generated route tree
import { routeTree } from './routeTree.gen'

// Create a new router instance
const router = createRouter({ routeTree, defaultErrorComponent: RouteError })

// Instrument router for Sentry
instrumentRouter(router)

// Register the router instance for type safety
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

// Queries only throw; reporting happens here. Mutations do it in showMutationError.
const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error, query) =>
      reportError(error, { source: 'query-cache-onError', query: String(query.queryKey[0]) }),
  }),
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,
      gcTime: 1000 * 60 * 30,
      retry: 1,
    },
  },
})

const App = Sentry.withProfiler(function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
})

export default App
