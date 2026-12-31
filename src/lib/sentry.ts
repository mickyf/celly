import * as Sentry from '@sentry/react'
import { sentryConfig, isDevelopment } from '../config/environment'

export function initializeSentry() {
  // Skip initialization if no DSN provided (allows running without Sentry in dev)
  if (!sentryConfig.dsn) {
    if (isDevelopment) {
      console.warn('Sentry DSN not configured - error tracking disabled')
    }
    return
  }

  Sentry.init({
    dsn: sentryConfig.dsn,
    environment: sentryConfig.environment,
    debug: sentryConfig.debug,
    tunnel: sentryConfig.tunnel,

    // Sentry 11 collects request/response bodies and user info by default.
    // Bodies can hold the user's own Claude API key and cellar data, so keep
    // the restrictive baseline that earlier versions had.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { request: false, response: false },
      httpBodies: [],
      genAI: { inputs: false, outputs: false },
      databaseQueryData: false,
    },

    // Performance Monitoring
    tracesSampleRate: sentryConfig.tracesSampleRate,

    // Enable automatic instrumentation
    integrations: [
      // Browser performance monitoring
      Sentry.browserTracingIntegration(),

      // HTTP breadcrumbs
      Sentry.httpClientIntegration({
        failedRequestStatusCodes: [400, 599], // Track 4xx and 5xx errors
      }),
    ],

    // Release tracking (set by Vite plugin)
    release: import.meta.env.VITE_SENTRY_RELEASE,

    // Filter out localhost errors in production
    beforeSend(event, hint) {
      if (isDevelopment) {
        console.log('Sentry Event:', event, hint)
      }

      // Don't send events from localhost in production
      if (!isDevelopment && event.request?.url?.includes('localhost')) {
        return null
      }

      return event
    },

    // Ignore known errors
    ignoreErrors: [
      // Browser extensions
      'Non-Error promise rejection captured',
      // Network errors that aren't actionable
      'NetworkError',
      'Failed to fetch',
    ],
  })
}

interface RouterSubscribable {
  subscribe(event: 'onLoad', handler: (e: { toLocation: { pathname: string } }) => void): unknown
}

export function instrumentRouter(router: RouterSubscribable) {
  router.subscribe('onLoad', ({ toLocation }) => {
    Sentry.startSpan(
      {
        name: toLocation.pathname,
        op: 'navigation',
        attributes: {
          'routing.from': window.location.pathname,
          'routing.to': toLocation.pathname,
        },
      },
      () => {},
    )
  })
}
