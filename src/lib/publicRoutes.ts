const PUBLIC_ROUTE_PREFIXES = ['/login', '/forgot-password', '/reset-password']

/** Pages that work without being signed in. Everything else is behind `AuthGate`. */
export function isPublicPath(pathname: string): boolean {
  return PUBLIC_ROUTE_PREFIXES.some((prefix) => pathname.startsWith(prefix))
}
