# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Celly is a wine cellar management application that enables users to track their wine collection, add tasting notes, and get AI-powered food pairing recommendations using Claude API.

## Development Commands

```bash
# Start development server (Vite; talks to the linked cloud Supabase project)
npm run dev

# Build for production (TypeScript + Vite)
npm run build

# Lint codebase (Oxlint — one pass covers src/ and supabase/functions/)
npm run lint

# Type-check without emitting (all project references)
npm run typecheck

# Run tests (Vitest + happy-dom + React Testing Library)
npm test           # single run
npm run test:watch # watch mode

# Preview production build
npm run preview

# Generate TypeScript types from Supabase schema
npm run gen-types

# Generate PWA icons from SVG source
npm run gen-icons

# Supabase commands (cloud workflow — no Docker)
npx supabase migration new <name>          # Scaffold a new migration file
npx supabase db push --remote                       # Apply pending migrations to the linked cloud project
npx supabase functions deploy claude-proxy --no-verify-jwt
npx supabase functions deploy wine-chat --no-verify-jwt
npx supabase functions deploy sentry-proxy --no-verify-jwt
npx supabase functions deploy health --no-verify-jwt
```

## Dependency cooldown

`.npmrc` sets `min-release-age=3`: npm only resolves versions published at least 3 days ago, as protection against compromised releases. If the cooldown blocks an urgent security fix, exempt that one package with `min-release-age-exclude[]=<package>` and remove the line again afterwards.

## Git hooks

A Husky pre-push hook (`.husky/pre-push`) runs the full gate before every push:

```bash
npm run lint && npm run typecheck && npm test
```

Cloudflare Pages auto-deploys on master push, so this is the safety net before code reaches production. Bypass with `git push --no-verify` only when intentional.

## Linting (Oxlint) and TypeScript 7

**Linting** is [Oxlint](https://oxc.rs), configured in `.oxlintrc.json`. One pass at the repo root covers `src/` and `supabase/functions/`.

- The config was produced by `npx @oxlint/migrate` from the old flat eslint config and is a rule-for-rule translation, so the rules that were enforced before still are. Namespaces changed: `@typescript-eslint/*` → `typescript/*`, and both `react-hooks/*` and `react-refresh/*` → `react/*`.
- Existing `// eslint-disable-next-line <original-rule-name>` comments still work — Oxlint understands the ESLint names. Don't churn them.
- `react/only-export-components` takes `customHOCs` where the ESLint plugin took `extraHOCs`; `src/routes/**` still turns it off, since TanStack Router files must export `Route` beside their component.

**Type-checking** is TypeScript 7 stable — the Go-based native compiler — via `npm run typecheck` (`tsc -b`). Oxlint is type-unaware by design, so this is the only type check in the gate.

`typescript` is a plain `^7.x` range — no aliases, no `tsc6`, no `@typescript/native-preview`. It got that way *because* ESLint is gone: typescript-eslint throws outright on the TS 7 API (`Error: typescript-eslint does not support TS 7.0`) and no published release supports it, so while ESLint was in the picture the TS 6 API had to be kept alongside under an alias. Reintroducing an ESLint-based tool would bring that constraint back.

## Testing rule (always consider tests)

When making code changes, **always consider whether a test should accompany the change** and either add one or briefly state why it's not warranted. Defaults:

- **Bug fix** → add a regression test that would have failed on the broken code.
- **New pure function, utility, or hook logic** → add a unit test.
- **New component with non-trivial logic or branches** → add a render/interaction test using `@testing-library/react`.
- **Refactor of pure logic** → write tests *before* refactoring if none exist.
- **Copy/text, styling-only, config, or migration files** → tests are usually not warranted; say so explicitly.

Conventions:
- Co-locate tests next to source: `foo.ts` → `foo.test.ts` (or `.test.tsx`).
- Use `vitest` with explicit imports (`import { describe, it, expect } from 'vitest'`) — no globals.
- Prefer pure logic tests over heavy mocking. Only mock Supabase / Claude / network when there is no smaller seam.
- Shared harness in `src/test/`: `renderWithProviders` / `renderHookWithProviders` (Mantine + QueryClient + i18n) and `supabaseMock.ts` (chainable query-builder stub). `setup.tsx` stubs `<Link>` as a plain anchor so component tests need no Router context, and shims `ResizeObserver` / `document.fonts` for happy-dom.
- Tests must pass before pushing — the pre-push hook will block otherwise.

## Architecture

### Tech Stack Core
- **Frontend**: React 19 + TypeScript + Vite
- **Routing**: TanStack Router (file-based routing in `src/routes/`)
- **State Management**: TanStack Query for server state
- **UI Framework**: Mantine UI v9 with custom grape theme
- **Backend**: Supabase (PostgreSQL + Auth + Storage)
- **AI Integration**: Anthropic Claude Opus 5.6 (food pairing) and Sonnet 5.6 (everything else) via the `claude-proxy` Edge Function
- **Internationalization**: react-i18next with English and German (Swiss) translations
- **Error Tracking**: Sentry for error monitoring and performance tracking
- **PWA Support**: Installable app with offline capabilities via Vite PWA plugin

### Internationalization (i18n)

**Implementation** (`src/i18n/config.ts`):
- Uses `react-i18next` with `i18next-browser-languagedetector`
- Supports English (`en`) and Swiss German (`de-CH`)
- Translation files organized by namespace in `src/locales/{lang}/{namespace}.json`
- Namespaces: `common`, `dashboard`, `wines`, `wineries`, `pairing`, `auth`, `settings`, `buying`, `chat`
- Language detection order: `localStorage` → `navigator`, persisted to `localStorage` (`i18nextLng`)
- `convertDetectedLanguage` maps any `de*` locale to `de-CH`; everything else falls to `en`
- Fallback language: English; `supportedLngs` is `['en', 'de-CH']`

**Usage Pattern**:
```typescript
import { useTranslation } from 'react-i18next'

// Single namespace
const { t } = useTranslation('common')
t('common:buttons.save')

// Multiple namespaces
const { t } = useTranslation(['dashboard', 'common'])
t('dashboard:title')
t('common:buttons.cancel')
```

**LanguageSelector Component** (`src/components/LanguageSelector.tsx`):
- Dropdown in app header for language switching
- Persists selection to localStorage
- Available in `__root.tsx` navigation

### Data Flow Architecture

**TanStack Query Pattern:**
All server state is managed through custom hooks in `src/hooks/`, one file per entity:
- `useWines()` / `useWine(id)` - Fetch all wines (optionally scoped to a winery) or one
- `useAddWine()`, `useUpdateWine()`, `useDeleteWine()` - Mutations with automatic cache invalidation
- `useMergeWines()` - Fold one wine into another (see **Merging Duplicate Records**)
- `useUploadWinePhoto()`, `useDeleteWinePhoto()`, `useWinePhotoUrl()` - Photo storage + signed URLs
- `useWineries()`, `useCellars()`, `useWineLocations()`, `useStockMovements()`, `useTastingNotes()`,
  `useUserSettings()`, `useDashboardStats()`, `useFoodPairing()`, `useOrderImport()` - Same pattern per entity
- `useOnlineStatus()` - Local (non-query) hook wrapping the browser `online`/`offline` events

**Key Pattern**: Mutations automatically call `queryClient.invalidateQueries()` to refresh data after changes.

### Supabase Integration

**Client Setup** (`src/lib/supabase.ts`):
- Single typed client instance using `Database` type from `src/types/database.ts`
- Environment variables: `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`

**Database Schema** (see `supabase/migrations/`):
- `wineries` table: Winery information (name, country_code) with RLS policies
- `wines` table: Core wine data with optional `winery_id` foreign key (ON DELETE RESTRICT), includes grapes[], vintage, quantity, price, drinking window, bottle_size, `wine_type` (CHECK-constrained colour/category), food_pairings, optional `import_batch_id`
- `tasting_notes` table: Rating (1-5 stars) + notes + date, cascades on wine deletion
- `stock_movements` table: Track wine additions/removals with automatic quantity updates via database triggers; carries `import_batch_id` so order-document imports can be retrieved as a unit
- `cellars` table: Physical cellar locations (name) for organizing wine storage
- `wine_locations` table: Maps wines to cellars with coordinates (shelf, row, column) and quantity per location. Supports multiple locations per wine (e.g., same wine in different cellars)
- `user_settings` table: Generic key-value store for user preferences (key TEXT, value JSONB)
- Row Level Security (RLS): All tables filtered by `auth.uid() = user_id`
- Storage bucket: `wine-images` — **private** since `20260503110000`; user-scoped folders, read via signed URLs
- Indexes on user_id, drink_window, vintage, winery_id, wine_type for query performance
- Automatic `updated_at` triggers on wineries, wines, cellars, wine_locations tables
- Automatic quantity update trigger on stock_movements table

**Photo Upload Pattern**:
1. Client-side downscale via `resizeImage()` (`src/lib/imageResize.ts`) — max 1280px, JPEG q0.8, skipped under 200 KB
2. Upload to `wine-images/{user_id}/{wineId}.{ext}` via `useUploadWinePhoto()`
3. Store the path on the wine record as `photo_url`
4. Read it back through `useWinePhotoUrl()`, which issues a 1-hour signed URL (the bucket is private).
   `extractPhotoPath()` (`src/lib/winePhoto.ts`) normalises legacy public URLs down to a bare storage path.

**Camera Capture** (`src/components/CameraCapture.tsx`):
- Modal-based camera interface using browser MediaDevices API
- Supports front/back camera switching (facingMode: 'user' vs 'environment')
- Live video preview with capture functionality
- Photo review with retake option before confirming
- Converts captured image to File object for upload (1920x1080 resolution, JPEG format, 0.9 quality)
- Integrated into `WineForm.tsx` via "Take Photo" button alongside dropzone

### Routing Structure (TanStack Router)

File-based routes in `src/routes/`:
- `__root.tsx` - App shell with AppShell layout and auth check
- `index.tsx` - Dashboard with statistics
- `login.tsx` - Auth page (login/signup tabs)
- `forgot-password.tsx` - Request a password-reset email (`supabase.auth.resetPasswordForEmail`)
- `reset-password.tsx` - Set a new password from the emailed recovery link
- `wines/index.tsx` - Wine list with search/filter; supports `?importBatchId=…` to filter by an import batch (union of newly-created wines and wines restocked in the same batch)
- `wines/add.tsx` - Add wine form (chooser: photo / free-text / manual)
- `wines/import.tsx` - Bulk import from a wine merchant's order document (PDF or image) — review table with editable rows and per-row include checkbox
- `wines/regions.tsx` - Fill in the region of wines without one
- `wines/$id/index.tsx` - Wine detail with tasting notes and stock movements
- `wines/$id/edit.tsx` - Edit wine form
- `wines/$id/place.tsx` - Place a wine in cellar slots
- `wineries/index.tsx` - Winery list with search
- `wineries/add.tsx` - Add winery form
- `wineries/$id/index.tsx` - Winery detail with associated wines
- `wineries/$id/edit.tsx` - Edit winery form
- `cellars/index.tsx` - Cellar list, shelf/slot management, and the `CellarVisualizer` grid
- `pairing.tsx` - AI food pairing interface with cached results and a history list
- `vintages.tsx` - The cellar as a vintage chart by region and year
- `buying.tsx` - Ideas what to buy, with history
- `wishlist.tsx` - Wines the user wants to buy, from buying ideas, the chat or entered by hand
- `settings.tsx` - Per-user Claude API key, password change, and app version

`AuthGate` in `__root.tsx` protects every route except the public ones in `src/lib/publicRoutes.ts` (`/login`, `/forgot-password`, `/reset-password`). **Pages don't check the session themselves.** An unintentional `SIGNED_OUT` (e.g. a failed token refresh) additionally shows a "session expired" toast. Every sign-out drops the loaded data (`clearUserData()`: query cache and the service worker's API cache).

**Route Tree**: Auto-generated by `@tanstack/router-plugin` in `vite.config.ts`. Do not manually edit `src/routeTree.gen.ts`.

**URL Search Params** (`wines/index.tsx`):
- Wine filters are stored in URL search params for bookmarking and sharing
- Route uses `validateSearch` to parse and validate URL parameters
- Filters read from URL using `Route.useSearch()` and merged with defaults
- Only non-default filter values included in URL to keep it clean
- Filters survive because finished pages return with `useGoBack()`, see **Navigation**

### Component Architecture

**Reusable Components** (`src/components/`):
- `WineForm.tsx` - Complex form with photo dropzone/camera capture, grape tags, vintage/price inputs, drinking window ranges, bottle size selection, food pairings textarea
- `WineCard.tsx` - Display wine in grid with "Ready to Drink" badge calculation
- `WineFilters.tsx` - Search, wine type chips and (on wide screens) the drinking window are always visible; winery, region, grapes, bottle size, vintage/price ranges, stock and data completeness fold out under "More Filters" and show as pills when active. Filter *logic* lives in `src/lib/wineFilters.ts`, not in the component.
- `TastingNoteForm.tsx` - Rating widget + date picker + textarea using `@mantine/form`
- `TastingNoteCard.tsx` - Display note with rating stars and formatted date
- `StockMovementForm.tsx` - Form for adding stock movements (in/out) with quantity, date, and notes
- `StockMovementHistory.tsx` - Display stock movement history for a wine
- `WineryForm.tsx` - Form for adding/editing wineries with country selection
- `WineryCard.tsx` - Display winery with country flag and wine count
- `CameraCapture.tsx` - Modal-based camera interface for capturing wine photos with front/back camera switching
- `Breadcrumb.tsx` - Breadcrumb navigation with search param preservation for cross-resource navigation
- `Page.tsx` - Frame of every page below a list: width, `PageHeader`, loading and "not found". Use it instead of building `Container` + header by hand
- `PageHeader.tsx` - Back button, breadcrumbs, title and actions; used through `Page`
- `FormActions.tsx` - Sticky cancel/submit footer of all forms
- `ConfirmDeleteModal.tsx` - The one confirmation dialog for deleting
- `ResponsiveButton.tsx` - Button that shows only its icon on phones; use it for page actions
- `MergeModal.tsx` - Pick the target when merging wines or wineries
- `WineFacts.tsx`, `WineStockSection.tsx`, `WineNotesSection.tsx` - The parts of the wine page, each with its own data and dialogs; `PageSection.tsx` is the frame of the lists
- `CellarView.tsx` - Choose a cellar, see its shelves, add cellars and shelves; shared by the cellar page and `wines/$id/place.tsx`. `EditShelfModal.tsx` adds and removes rows and columns
- `AuthGate.tsx` - Sends signed-out users to the login; wraps the `<Outlet />` in `__root.tsx`
- `LanguageSelector.tsx` - Language switcher dropdown (English/Swiss German) in app header
- `OrderImportTable.tsx` - Editable review table for the bulk order-document import
- `CellarVisualizer.tsx` - Seat-booking-style shelf/row/column slot grid; supports add/edit shelf, slot click, and a `placeMode` variant used by `wines/$id/place.tsx`
- `ConsumptionChart.tsx` - Monthly bottle-count line chart on the dashboard (uses `recharts` directly, not `@mantine/charts`). Each point is annotated with that month's `+added` above and `-removed` below, and `DeltaTooltip` lists both plus the running total. Two gotchas are commented in the file: recharts gates label rendering on `!isAnimating` (hence `isAnimationActive={false}`), and `Line` doesn't clip labels to the plot area (hence the `YAxis` padding)
- `ErrorBoundary.tsx` - `AppErrorBoundary` wrapping the whole shell; reports to Sentry and shows the stack in dev only
- `RouteError.tsx` - Per-route error component with a reset action
- `OfflineBanner.tsx` - Full-width alert driven by `useOnlineStatus()`, rendered above the `<Outlet />`
- `EmptyState.tsx` - Shared "nothing here yet" panel (icon + title + description + action)
- `skeletons.tsx` - `WineCardSkeleton`, `WineGridSkeleton`, `StatCardSkeleton`, `DashboardStatsSkeleton` loading placeholders
- `AuthSplash.tsx` - Placeholder shown while the initial session check resolves

**Forms**: Use `@mantine/form` (not react-hook-form). Form validation in `validate` object, no external schema libraries.

**Translation Pattern in Components**:
All user-facing text uses translation keys. Components import `useTranslation` and reference keys like `t('wines:form.fields.name.label')`. Never hardcode English strings in components.

### AI Integration Patterns

**Architecture**:
- Claude API requests are proxied through Supabase Edge Function (`supabase/functions/claude-proxy/`) for security
- API key is stored server-side, never exposed to the browser
- Frontend calls Edge Function with authentication token
- Edge Function validates user session and forwards requests to Claude API

**Edge Function** (`supabase/functions/claude-proxy/index.ts`):
- Models: `claude-opus-5-6` for food pairing and buying ideas, `claude-sonnet-5-6` for everything else. All requests go through `askClaude()` (`askClaude.ts`), with the model IDs from `_shared/claude.ts`. Both models always think (`disabled` is a 400), so the per-request control is `effort`: `high` for food pairing, `low` elsewhere. Thinking counts towards `maxTokens`. The model constants in `src/lib/claude.ts` only label Sentry spans; keep them in sync.
- Dispatches on `body.type`; ten types are handled — `buying-ideas`, `find-regions`, `rate-vintages`, `food-pairing`, `wine-enrichment`, `wine-enrichment-from-image`, `winery-enrichment`, `parse-order-document`, `find-offer`, `taste-profile`. Every answer logs its token usage and web searches as one `claude-usage` JSON line. Anything else returns `400 Invalid request type`.
- Validates user authentication via the Supabase auth token
- API key: only the caller's own `user_settings.claude_api_key`. There is deliberately no shared key, because anyone can sign up.
- CORS (explicit origin allowlist: `https://celly.pages.dev`, `http://localhost:5173` and `5174`), the session check and the user's API key are in `supabase/functions/_shared/caller.ts`, the model IDs and usage log in `_shared/claude.ts`. `wine-chat` uses them too, so deploy both functions after changing them
- Prompt-injection defence: user-supplied text is wrapped in `<user_input>` tags, the delimiter is stripped from the input (`sandbox()`), and the system prompt states that tag contents are data, never instructions
- `extractJsonBlock()` recovers JSON from fenced code blocks or brace-balanced prose when Claude wraps its answer in commentary
- All Claude API logic (prompts, parsing, validation) runs server-side

**AI Food Pairing Flow** (`src/lib/claude.ts` - `getFoodPairing` function):
1. Frontend collects every wine in stock (optionally limited by type) and joins winery, drinking window, known pairings and the latest tasting notes (`toPairingWines()`)
2. Sends them with the menu/dish and the language to the Edge Function
3. Edge Function builds the prompt (`foodPairing.ts`) and asks Claude Opus 5.6. The drinking window is a criterion in the prompt, not a filter: wines that aren't ready are only recommended if they suit the dish clearly better
4. Claude returns JSON with up to 3 recommendations and, only if nothing in the cellar is a really good match (or no wine is available), 1-2 `purchaseSuggestions`: styles to buy, without prices or availability
5. Edge Function maps `wineIndex` back to actual wine IDs and drops numbers that match no wine
6. Frontend displays ranked results with explanations and pairing scores

**AI Wine Enrichment** (`src/lib/claude.ts` - `enrichWineData` function):
- Frontend sends wine name and existing data to Edge Function
- Edge Function uses Claude Sonnet 5.6 to automatically fill missing wine data fields
- Can enrich: grapes, vintage, wine type, drinking window, winery (with intelligent matching), and food pairings, searching the web when Claude doesn't know the wine well. Price and picture come from a second request, see **Web Search for Price and Picture**
- Returns confidence levels: high, medium, low for each enriched field
- Edge Function validates all returned data (vintage ranges 1800-current year, wine type against the enum, country codes ISO 3166-1 alpha-2)
- Winery matching: Handles spelling variations (e.g., "Château" vs "Chateau") to avoid duplicates
- Food pairings generated in Swiss Standard German (Schweizer Hochdeutsch)
- Pre-flight validation ensures only wines with missing fields are enriched

**AI Winery Enrichment** (`src/lib/claude.ts` - `enrichWineryData` function):
- The sparkle button on `WineryForm.tsx` sends a winery name and gets back a country code, which prefills the country `Select`
- `handleWineryEnrichment` in the proxy prompts for the country only; `validateWineryEnrichment()` (`supabase/functions/claude-proxy/wineryEnrichment.ts`) then rejects anything outside `WINE_COUNTRIES`
- Returning `enrichmentData: null` means "nothing usable" — the form falls back to its own translated `wineries:enrichment.noData` message rather than showing an English error from the server. Keep it that way when extending the handler.

**Enrichment Hooks** (`src/hooks/useWineEnrichment.ts`):
- Single and bulk enrichment share `useCompleteWine()`, the two ways to add a wine share `useIdentify()`; wineries are matched or created by `useWineryMatch()` (also used by the order import)
- `useEnrichWine()` - Single wine enrichment with automatic winery creation if needed
- `useIdentifyWineByName()` - Free-text entry point on `/wines/add`: turns a typed name into a prefilled form
- `useEnrichWineFromImage()` - Bottle-photo entry point; sends the (resized) image as a base64 content block
- `useBulkEnrichWines()` - Bulk enrichment with progress tracking and rate limiting (1 second delay between requests)
- These hooks automatically invalidate wine and winery caches after enrichment
- Progress tracking pattern: `onProgress` callback with current/total counts for real-time UI updates

**API Configuration**:
- Uses Supabase's built-in `supabase.functions.invoke('claude-proxy', { body })` method
- Automatically handles authentication and edge function URL resolution
- Claude API key: every user enters their own in `/settings`
- Error handling shows notifications with detailed error messages

### Error Tracking with Sentry

**Architecture** (`src/lib/sentry.ts`):
- Sentry SDK integrated for error monitoring and performance tracking
- Initialized before React renders in `src/main.tsx`
- Events proxied through Supabase Edge Function (`supabase/functions/sentry-proxy/`) to avoid ad-blockers
- Optional integration - app works without Sentry DSN configured

**Configuration** (`src/config/environment.ts`):
- Environment variables: `VITE_SENTRY_DSN`, `VITE_SENTRY_ENVIRONMENT`, `VITE_SENTRY_TRACES_SAMPLE_RATE`, `VITE_SENTRY_DEBUG`
- Tunnel URL: Hardcoded to Supabase Edge Function endpoint
- Development mode: 100% session replay, console logging of events
- Production mode: 10% session replay, error-only capture

**Features**:
- Browser performance monitoring with `browserTracingIntegration()`
- Session replay with privacy (maskAllText, blockAllMedia)
- HTTP client breadcrumbs for failed requests (4xx, 5xx)
- TanStack Router instrumentation via `instrumentRouter()` function
- Source map upload via Sentry Vite plugin (production builds only)
- Release tracking via `VITE_SENTRY_RELEASE` environment variable

**Sentry Tunnel Edge Function**:
- Proxies Sentry events to avoid ad-blocker issues
- Deployed with `--no-verify-jwt` flag (public endpoint)
- Forwards requests to Sentry ingest endpoint

**Build Commands**:
```bash
npm run build        # Standard build with source maps
npm run build:sentry # Build with git commit hash as release name
```

### TypeScript Type Safety

**Database Types** (`src/types/database.ts`):
- Auto-generated from Supabase schema using `npm run gen-types`
- Command runs: `npx supabase gen types typescript --remote > src/types/database.ts`
- Regenerate after any schema changes (migrations)
- Use `Database['public']['Tables']['wines']['Row']` pattern for table types
- Includes Row, Insert, Update types for each table, plus Relationships
- Import types with `type` keyword due to `verbatimModuleSyntax` in tsconfig

**Type Import Pattern**:
```typescript
// Correct
import { type WineFormValues } from './WineForm'

// Incorrect (will cause TS error)
import { WineFormValues } from './WineForm'
```

**Hook Type Pattern for Insert Operations**:
When creating hooks that add data to Supabase tables, use `Omit` to exclude `user_id` from input types since hooks add this automatically:
```typescript
type NewWinery = Omit<TablesInsert<'wineries'>, 'user_id'>

// Hook adds user_id internally
mutationFn: async (winery: NewWinery) => {
  const userId = await requireUserId()
  await supabase.from('wineries').insert({ ...winery, user_id: userId })
}
```

**Type Generation Workflow**:
1. Create or modify migration in `supabase/migrations/`
2. Apply migration to cloud: `npx supabase db push --remote`
3. Regenerate types from cloud: `npm run gen-types` (the script uses `--remote`)
4. Types in `src/types/database.ts` now match the cloud schema

### Mantine UI Theme

**Custom Theme** (`src/main.tsx`):
- Primary color: `grape` (purple/wine tones)
- Custom color scale defined in `MantineProvider`
- Default radius: `md`
- All Mantine CSS imports required in `main.tsx`
- i18n config imported to initialize translations

**Required CSS Imports**:
```typescript
import '@mantine/core/styles.css'
import '@mantine/notifications/styles.css'
import '@mantine/dropzone/styles.css'
import '@mantine/dates/styles.css'
import '@mantine/charts/styles.css'
```

**Required Config Imports**:
```typescript
import './i18n/config' // Must import to initialize i18next
```

### Progressive Web App (PWA)

**Configuration** (`vite.config.ts`):
- Uses `vite-plugin-pwa` for automatic service worker generation
- Manifest auto-generated from configuration
- Auto-update strategy with user prompt for new versions
- Offline support with Workbox runtime caching

**Assets** (`public/`):
- `app-icon.svg` - Source SVG icon (grape/wine glass design)
- `pwa-192x192.png`, `pwa-512x512.png` - App icons for Android/Chrome
- `apple-touch-icon.png` - iOS home screen icon (180x180)
- `favicon.png` - Browser favicon (32x32)

**Icon Generation**:
Icons are generated from SVG using the `sharp` library:
```bash
npm run gen-icons  # Regenerate all PWA icons from app-icon.svg
```

**Service Worker Registration** (`src/main.tsx`):
- Service worker registered via `virtual:pwa-register`
- Update prompt shows when new version is available
- Offline-ready notification in console

**Manifest Configuration**:
- Name: "Celly - Wine Cellar Manager"
- Theme color: `#9b59b6` (grape purple)
- Display mode: `standalone` (full-screen app experience)
- Orientation: `portrait` (optimized for mobile)

**Caching Strategy**:
- Static assets (JS, CSS, HTML, images) precached on install
- Supabase API responses cached with NetworkFirst strategy (24-hour expiration)
- Cache name: `supabase-cache-v2`

**Installation**:
- Chrome/Edge (desktop): Install icon in address bar
- Chrome (Android): "Add to Home Screen" in menu
- Safari (iOS): Share → "Add to Home Screen"

## Environment Setup

### Frontend Environment Variables

Required environment variables in `.env.local`:

```bash
# Cloud Supabase project (no local Docker)
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon-key>
```

Note: Edge Function URL is automatically resolved from `VITE_SUPABASE_URL` using Supabase's `functions.invoke()` method.

Copy `.env.example` to `.env.local` and fill in values.

### Claude API Key

Every user enters their own key in the settings; it is stored in `user_settings` and only read by `claude-proxy`. There is no shared key: never put one in `.env.local`, in browser-bound env vars or in the function secrets.

## Database Migrations

**Creating Migrations**:
```bash
npx supabase migration new <descriptive_name>
```

**Applying Migrations** (cloud — no local Docker):
```bash
npx supabase db push --remote
```

**Schema Changes Workflow**:
1. Create migration file in `supabase/migrations/`
2. Apply to cloud: `npx supabase db push --remote`
3. Regenerate types: `npm run gen-types` (script uses `--remote`)
4. RLS policies must be included in migration for new tables
5. Storage policies for new buckets must be defined in migrations

**Seed Data** (`supabase/seed.sql`): retained for completeness but not part of the regular workflow — the cloud DB is the source of truth and is not reset.

**Migration history**: see `supabase/migrations/` directly. Recent additions worth knowing:
- `20260115203000_redesign_wine_locations.sql` — slot-based `wine_locations` (replaced inline location fields on `wines`)
- `20260503110000_make_wine_images_private.sql` — bucket flipped to private; consumers use `useWinePhotoUrl` (signed URLs)
- `20260503160000_add_wines_winery_id_index.sql` — index on `wines.winery_id`
- `20260503180000_wine_locations_as_slots.sql` — each row is a slot, `wine_id` nullable
- `20260510120000_add_import_batch_id.sql` — `import_batch_id` on `wines` and `stock_movements` for the order-document import feature
- `20260723120000_add_wine_type.sql` — `wine_type` column + CHECK constraint + index
- `20260723130000_add_port_wine_type.sql` — widened that CHECK to include `port`
- `20260905075803_backfill_opening_stock_movements.sql` — opening `in` movement for wines created before creation wrote one; runs with the quantity trigger disabled so current quantities are untouched
- `20261231110726_relative_drink_window.sql` — drinking window stored relative to the vintage, calendar years derived by trigger
- `20261231160000_address_database_advisories.sql` — fixed search paths and `(SELECT auth.uid())` in all policies; write new policies that way
- `20270102120000_chat_images.sql` — photo paths of chat questions
- `20270102100000_wish_list_by_hand.sql` — `manual` as a mode of `buying_ideas`
- `20270101120000_wish_list_from_chat.sql` — `chat` as a mode of `buying_ideas`
- `20270101100000_add_wine_chat.sql` — conversations with Celly
- `20261231234500_pairing_bottles.sql` — number of bottles wanted for a pairing
- `20261231230000_add_excellent_vintages.sql` — a fourth level above `good`, filled by `20261231233000_fill_vintage_guide_excellent.sql`
- `20261231220000_merge_chilean_regions.sql` — Chile counts as one region
- `20261231210000_fill_vintage_guide.sql` — the researched ratings
- `20261231200000_add_vintage_guide.sql` — checked vintage ratings, readable for all signed-in users
- `20261231190000_add_vintage_ratings.sql` — vintage ratings per region
- `20261231180000_add_wine_region.sql` — `region` on `wines`
- `20261231170000_add_buying_ideas.sql` — buying ideas with verdicts
- `20261231140000_add_pairings.sql` — pairing history with ratings
- `20261231120000_add_price_source.sql` — `price_source` on `wines` plus the trigger that clears it when the price changes

## Common Patterns

### Stock Inventory Management

**Database Trigger Pattern**:
Stock movements use database-level triggers for automatic wine quantity updates, ensuring data consistency:
```sql
CREATE FUNCTION update_wine_quantity_on_movement()
CREATE TRIGGER update_wine_quantity_trigger AFTER INSERT OR UPDATE OR DELETE ON stock_movements
```

**Invariant: `wines.quantity` is the sum of that wine's movements.** Never write
bottles to `wines.quantity` directly — insert a movement and let the trigger apply
it, or you double-count. This includes wine *creation*: `useAddWine()` and the
"create new" path of `useBulkImportWines()` insert the wine with `quantity: 0` and
then record an opening `in` movement. The edit form therefore has no quantity field.

That matters because the dashboard chart is built entirely from `stock_movements`.
Wines created without one had no event to step up on, so `useDashboardStats()`
folded their bottles into its derived baseline instead — retroactively, across all
history — and the line only ever descended. `20260905075803_backfill_opening_stock_movements.sql`
backfilled an opening movement for wines created before this rule existed.

**Stock Movement Hooks** (`src/hooks/useStockMovements.ts`):
- `useStockMovements(wineId?)` - Query stock movements for a wine or all wines
- `useAddStockMovement()` - Add new movement (type: 'in' | 'out'), automatic quantity update via trigger
- `useUpdateStockMovement()` - Update existing movement
- `useDeleteStockMovement()` - Delete movement, quantity auto-reverted via trigger

**Integration**: Stock movements displayed in wine detail pages with automatic quantity sync.

### Wine Types

**Source of truth** (`src/constants/wineTypes.ts`): `WINE_TYPES = ['red', 'white', 'rose', 'sparkling', 'dessert', 'port']`, with `isWineType()`, `WINE_TYPE_COLORS` (Mantine badge colours), `getWineTypeLabel(t, type)` and `getWineTypeOptions(t)`.

The same list is duplicated in two other places that cannot import it — keep them in sync when adding a type:
1. The `wines_wine_type_check` DB constraint (needs a new migration)
2. `WINE_TYPES` in `supabase/functions/claude-proxy/index.ts` (Deno, validates enrichment + import output)

Labels live under `wines:wineType.options.*` in both locales. The column is nullable — an unset type counts as incomplete for `wineNeedsEnrichment()`.

### Drinking Window

Stored relative to the vintage: `drink_from_years` (years until ready) and `drink_window_years` (how long it then lasts). `drink_window_start` / `drink_window_end` are derived by the `derive_drink_window` trigger, so **read them, but never write them**; the trigger only still accepts absolute years for app versions from before the change. Without a vintage both are NULL, on purpose.

- `getDrinkWindow()` (`src/lib/drinkWindow.ts`) is the same rule for the form preview.
- `DrinkWindowFields.tsx` lets the user enter either side and converts calendar years on blur/Enter.
- "Missing" (enrichment, completeness filter) means the relative values are missing, not the derived years.
- "Add another vintage" on the wine page opens `/wines/add?copyFrom=<id>`, prefilled through `toNewVintage()`.
- Enrichment returns `aging: { drinkFromYears, drinkWindowYears }` (`claude-proxy/aging.ts`). A vintage is only taken over if the user typed it (`confirmedVintage()`) or it is printed on the photographed label.

### Region

`wines.region` is the broad region in German ("Piemont", not "Barolo"); Chile counts as one region. It is on the wine, because wineries bottle wines from several regions; the country stays on the winery.

- `REGION_RULES` (`claude-proxy/region.ts`) says how broad and how it is spelled; all prompts that return a region use it.
- `knownRegions()` offers the regions in use, so the spelling stays the same. Choosing a winery in the form fills in its `usualRegion()` if there is none yet.
- `/wines/regions` fills in wines without one: one `find-regions` request for all of them, checked by the user before saving. A missing region alone therefore doesn't count for `wineNeedsEnrichment()`, which would search the web for every wine.

### Vintage Ratings

`VintageRating` on the wine page says how a vintage was in its region: `excellent`, `good`, `average` or `difficult`, with a sentence and the source. Only looked up on request (`rate-vintages`, `claude-proxy/vintages.ts`); one web search covers all vintages of the region that are still open.

- **The checked guide comes first:** `vintage_guide` holds researched ratings for everybody, without user data. It is read-only and filled by migrations (`*_fill_vintage_guide.sql`); `docs/VINTAGE_GUIDE.md` says how to update it once a year. `mergeRatings()` lets it win over the user's own look-ups, which only fill its gaps.
- **Red and white** can differ (`rating_red`, `rating_white`). `ratingFor()` picks the one for the wine type, otherwise the rating of the region. A field of the chart does so only if all its own wines share a type.
- Own look-ups are stored per region and vintage in `vintage_ratings`, not per wine. A row without a rating means that nothing reliable was found, so it isn't searched again by itself.
- **No rating without a source** among the search results, as with prices; a CHECK constraint backs this up.
- It is only information and doesn't change the drinking window.
- `/vintages` shows the cellar as a vintage chart (`toVintageGrid()`, `VintageGrid.tsx`), the dashboard its summary (`VintageShareCard.tsx`). Colours and signs are in `src/constants/vintageRatings.ts`; a traffic light that colour-blind people can't read, so never show a colour without its sign. The regions are grouped by country (`groupByCountry()`).

### Web Search for Price and Picture

`find-offer` (`claude-proxy/wineOffer.ts`) searches the web for the price of one bottle in CHF and, if asked, a picture. It is its own request because one Edge Function call may take at most 150 seconds.

- **Never invent a price:** a price only counts with a source URL that was among the search results (`askClaudeWithWeb()` returns them as `pages`). It is rounded to 5 Rappen. `verified` means the price also stands in the page's own product data.
- `productPage.ts` reads the picture and the price from the page (JSON-LD, `og:image`). The URLs are foreign, so `isPublicHttpsUrl()` checks every address and every redirect; keep it that way.
- The source is stored in `wines.price_source` (JSONB, read it through `parsePriceSource()`). NULL means the user or an order document set the price. The `clear_stale_price_source` trigger drops the source when the price changes without a new one.
- Enrichment fills only a missing price and never replaces one. "Search price" on the wine page shows old and new side by side.
- Picture candidates come from up to 8 pages (`distinctiveWords()` matches the wine without its winery); Claude then looks at them and picks the one that shows the bottle, or none.
- A picture is only saved after the user confirms it: `WineOfferModal`, or the form when adding a wine. Bulk enrichment queues the pictures and shows them at the end.
- If the search fails, the enriched facts are saved anyway (`findOfferQuietly()`).

### Merging Duplicate Records

Both wines and wineries can be merged, and both follow the same shape: re-point children, fold the parent, delete the source.

- `useMergeWines({ sourceId, targetId })` (`src/hooks/useWines.ts`) — re-points `tasting_notes`, `stock_movements` and `wine_locations` to the target, sums quantities, adopts the source photo if the target has none, then deletes the source. Refuses `sourceId === targetId`. Invalidates all four query keys. UI lives in a modal on `wines/$id/index.tsx`.
- `useMergeWineries()` (`src/hooks/useWineries.ts`) — same idea for wineries; UI on `wineries/index.tsx`.

These are multi-step client-side operations, not transactions — a mid-way failure leaves children already moved. Worth knowing before extending them.

### Wineries as First-Class Resource

**Winery Management** (`src/hooks/useWineries.ts`):
- `useWineries()` - Query all wineries
- `useWinery(id)` - Query single winery with associated wines
- `useAddWinery()` - Add winery (uses `Omit<TablesInsert<'wineries'>, 'user_id'>` pattern)
- `useUpdateWinery()` - Update winery
- `useDeleteWinery()` - Delete winery (protected by ON DELETE RESTRICT on wines FK)

**Winery Routes**:
- `/wineries/` - List with search functionality
- `/wineries/add` - Add new winery
- `/wineries/$id/` - Detail page showing all wines from winery
- `/wineries/$id/edit` - Edit winery

**Integration with Wines**:
- Wines have optional `winery_id` foreign key
- AI enrichment can automatically create wineries when needed
- Winery matching prevents duplicates (handles spelling variations)

### Bulk Import from Order Document

**Architecture**:
The user uploads a wine merchant's PDF or image; Claude extracts a list of wines that the user reviews in an editable table before persisting. Restocks of existing wines and creation of new ones happen in the same operation, grouped by a client-generated batch UUID.

**Edge Function** (`supabase/functions/claude-proxy/index.ts`):
A `parse-order-document` request type sends the file as either a `document` (PDFs) or `image` content block to Claude Sonnet 5.6 with a strict JSON-output prompt and an explicit injection-defense preamble. Server-side validates type + size (5 MB cap), runs every parsed row through whitelist checks (vintage range, wine-type enum, bottle-size enum, ISO country code), and drops invalid rows.

**Frontend** (`src/lib/claude.ts`, `src/hooks/useOrderImport.ts`):
- `parseOrderDocument(file)` — base64-encodes the file and invokes the proxy. Rejects unsupported MIME types client-side before the call.
- `useParseOrderDocument()` / `useBulkImportWines()` — TanStack mutations.

**Bulk-save semantics** (`useBulkImportWines`):
- Resolves wineries in two phases: Fuse fuzzy match (threshold 0.3, same as `useEnrichWine`), then a single batched insert for the unmatched names (deduped case-insensitively). Uses `supabase.from('wineries').insert()` directly to avoid the toast spam that `useAddWinery` would produce.
- Single `supabase.from('wines').insert()` for all "create new" rows; single `supabase.from('stock_movements').insert()` for all restocks. Both writes carry the same `import_batch_id` UUID.
- Returns `{ batchId, created, restocked, skipped, failures[] }` for a single summary toast.

**UI**:
- `/wines/import` — two-step page (upload → review). Dropzone accepts `[png, jpeg, gif, webp, pdf]` only (the full `IMAGE_MIME_TYPE` constant from `@mantine/dropzone` includes formats the edge function rejects).
- `OrderImportTable` — checkbox per row toggles `included`; the Name column is a Mantine `Combobox` that lets the user either pick an existing wine (then row becomes a restock — vintage/price/bottle/winery editors disable since they're pinned) or type a new name (creates a new wine). Action shape is derived from `(included, existingWineId)`, not a separate radio.
- After save, navigates to `/wines?importBatchId=…`. The wines list applies a union post-filter — `wines.import_batch_id === batchId OR a stock_movement.import_batch_id === batchId for that wine` — so newly-created wines and restocked wines both show up under the batch chip. Reuses the `useStockMovements()` query already loaded by the wines list, no extra fetch.

### Health Endpoint

`supabase/functions/health/` is a public `GET`/`HEAD` endpoint for an uptime monitor (`https://<project-ref>.supabase.co/functions/v1/health`). It runs one tiny query as `anon` and answers `200 {"status":"ok"}` or `503 {"status":"error"}`. RLS keeps the result empty; the query is there on purpose, because regular database activity also keeps the free Supabase project from being paused. Don't reduce it to a static "ok".

### Food Pairing History, Ratings & Taste Profile

- **History:** the `pairings` table holds every question and answer; `usePairings()` shows the latest 20. `findCachedPairing()` (`src/lib/pairingHistory.ts`) reuses an answer to the same question (menu, wines, types, price levels, bottles, language) for 5 minutes. An answer that couldn't be saved is still shown, but can't be rated.
- **Filters:** the wine type chips filter through `selectPairableWines()`. The price levels (`src/constants/priceLevels.ts`) are only a wish that Claude weighs. Their CHF ranges are repeated in `PRICE_LEVELS` in `claude-proxy/foodPairing.ts` and in the labels; keep them in sync.
- **Bottles:** `pairings.bottles` is how many the user needs (4 = four or more). It is a wish as well: from 2 on, Claude prefers wines with enough stock or suggests wines to serve one after the other. The stock beside a recommendation comes from the cellar, never from Claude.
- **Ratings:** `pairings.ratings` says per wine whether it was a good suggestion for the dish, judged before or after drinking. That is about the combination; how the wine itself was goes into `tasting_notes`. `RateWineModal` asks for that after every withdrawal (wine page and cellar grid).
- **Taste profile:** a short text in `user_settings.taste_profile`, edited in the settings. Claude drafts it from ratings, withdrawals and stock (`toTasteData()`, `claude-proxy/tasteProfile.ts`) only when the user asks, and it is only saved by the user. Pairing gets this text instead of single ratings, which keeps the prompt small.

### Buying Ideas

`/buying` (linked from the consumption chart) asks Claude Opus for 2-3 ideas, either `refill` (what is running out) or `discover` (what the cellar hardly has).

- **Storage:** `buying_ideas` has one row per idea; those of one question share `request_id`. `requestsFromRows()` (`src/lib/buyingIdeas.ts`) groups them. An answer that couldn't be saved is still shown, but can't be judged.
- **Verdict:** `interested` puts an idea on the wish list, ticking it off there makes it `done`, `rejected` is a thumb down with an optional remark. All of it goes along with the next question (`toFeedback()`). It says nothing about how a wine tasted, so it stays out of the taste profile.
- **Numbers:** `toBuyingData()` counts stock and the withdrawals of the last 12 months. Numbers shown beside an idea come from there, never from Claude, and wines rated 1-2 stars are dropped.
- **Types and price levels** (`BuyingWish`) are strict, unlike in food pairing: a known wine outside the wish is dropped, but still tells Claude what the user enjoys.
- Prompt and validation are in `claude-proxy/buyingIdeas.ts`. No prices or shops: those need the web search.
- `ChipSelect`, `ThumbRating` and `HistoryList` are shared with the pairing page.

### Wish List

`/wishlist` shows all `buying_ideas` with the verdict `interested`, and on request those that are `done` (bought). The menu shows their number (`WishListNavLink`).

- **Origin:** `mode` is `refill`/`discover` for answers on the buying page, `chat` or `manual` for single wines. `isAnswer()` tells them apart; only answers belong to the history on the buying page.
- **Changes** go through `useWishListActions()`, in the chat too. Taking an answer's idea off the list only clears its verdict, a single wine is deleted; both can be undone in the toast.
- **Bought** offers to add the wine to the cellar: `/wines/add?name=…` for a new one, the wine's page if it is already known.

### Chat with Celly

The button in the header opens `ChatPanel` on every page. From 1200px on it is the `aside` of the `AppShell` and pushes the page aside; below that it fills the screen. `Chat.tsx` loads it on first use and keeps it mounted, so the conversation survives closing it.

The page can therefore be much narrower than the window: give a `SimpleGrid` in a page `type="container"` with pixel widths instead of breakpoints.

- **Own function:** `supabase/functions/wine-chat/` streams the answer as server-sent events (`ChatEvent` in `chat.ts`, mirrored in `src/lib/wineChat.ts`; keep them in sync). Claude Sonnet, up to 4 web searches per question.
- **What it knows:** `describeCellar()` (`cellar.ts`) turns stock, finished wines, notes, rated pairings, taste profile and judged buying ideas into text on the server. The same data must give the same text, and it stands before the history, so that follow-up questions read it from the prompt cache.
- **Photos:** up to 3 per question, a question isn't needed then. `useChatImages()` makes them smaller (2000px, so that print stays legible), `uploadChatImages()` stores them in `wine-images/{user}/chat/{conversation}/` and the function gets their paths, which must lie in that folder. The newest 9 of earlier questions go along, so Claude can look again. Deleting a conversation deletes its folder first.
- **Saving:** the function saves a turn (`chat_turns`) once it is answered, even if the app is gone by then. Failed questions aren't saved. The app chooses the ids; asking again with the same turn id returns a finished answer without paying twice.
- **Wine links:** Claude writes wines of the cellar as `[name](wine:<first 8 characters of the id>)`, and `findLinkedWine()` resolves them. All other links and all pictures in an answer are dropped, because a web page could use them to send data away. Sources come from Claude's citations only.
- **Wish list:** wines worth buying come as `[name](wish:new "full name")`. `ChatWishes` offers them as buttons and puts them on the wish list with mode `chat`, see **Wish List**.
- **Earlier sources:** only the text of earlier answers is sent again. `withSources()` adds their pages to the next question, always the same way because of the prompt cache.
- Celly never changes data itself; only the user's click does.

### Physical Location Tracking

**Architecture**:
- Redesigned in migration `20260115203000_redesign_wine_locations.sql` to support multiple locations per wine
- Previous design had location fields (cellar_id, shelf, row, column) directly on wines table
- Current design uses separate `wine_locations` table for flexibility

**Cellar Management** (`src/hooks/useCellars.ts`):
- `useCellars()` - Query all cellars
- `useAddCellar()` - Add new cellar with name
- `useUpdateCellar()` - Update cellar details
- `useDeleteCellar()` - Delete cellar (cascades to wine_locations via ON DELETE CASCADE)

**Wine Location Management** (`src/hooks/useWineLocations.ts`):
Since `20260503180000_wine_locations_as_slots.sql` a row is a *slot*, not a placement — `wine_id` is nullable and an empty slot is a real row. The hooks are therefore shaped around shelves and slots, not around "add a location":
- `useWineLocations(wineId?, cellarId?)` - Query slots, optionally scoped to a wine or a cellar. Returns `SlotWithWine`.
- `useCreateShelf()` / `useDeleteShelf()` - Create or remove a whole shelf (a rows × columns block of slots)
- `useAddSlots()` / `useDeleteSlots()` - Add or remove individual slots within a shelf
- `usePlaceWine()` / `useUnplaceWine()` - Set or clear the `wine_id` on a slot

**Location Pattern**:
- One wine can occupy slots in multiple cellars simultaneously (e.g., 3 bottles in cellar A, 2 in cellar B)
- Slot quantity is independent of `wines.quantity` — the two are not reconciled automatically
- Coordinates (shelf, row, column) are integers; `CellarVisualizer` renders them as a grid
- Foreign keys: `wine_id` → wines, `cellar_id` → cellars (both CASCADE on delete)

**Routes**:
- `/cellars/` - List cellars with wine counts and location management

### User Settings

**Generic Settings Storage** (`src/hooks/useUserSettings.ts`):
- Key-value store for user preferences using JSONB values
- Table structure: `user_id`, `key` (TEXT), `value` (JSONB), `updated_at`
- UNIQUE constraint on (user_id, key) ensures one value per setting per user
- Automatic `updated_at` trigger on changes

**Hook Pattern**:
```typescript
// Get a setting
const { data: setting } = useUserSetting('theme')

// Update or create setting
const updateSetting = useUpdateUserSetting()
await updateSetting.mutateAsync({ key: 'theme', value: { mode: 'dark' } })
```

**Keys in use**:
- `taste_profile` — `{ text, generatedAt }`, see **Food Pairing History, Ratings & Taste Profile**.
- `claude_api_key` — the user's own Anthropic key, set from `/settings`. Read server-side by `claude-proxy`; AI features don't work without it.

Otherwise available for UI preferences, per-user feature flags, or any user-scoped configuration.

### Navigation

**One rule for leaving a page** (`src/hooks/useGoBack.ts`), so "back" never opens a finished form again:
- Done with a page (saved, cancelled, deleted): `goBack(fallback)`. The user returns to where they came from, including list filters; the fallback is for pages opened directly.
- Moving on to the next step (added, merged, imported): `navigate({ ..., replace: true })`.

Never use a plain `navigate()` after submitting a form. `src/routes/navigation.test.tsx` checks these flows, and the login requirement, against the real router; add new flows there.

**Winery context:** a wine opened from its winery carries `?from=winery&wineryId=…&wineryName=…`. Routes read it with `validateSearch: parseWineContext` and build the path with `wineBreadcrumbs()` (`src/lib/wineContext.ts`). Pass `search` on when linking from a wine to a page below it.

### Country Management with i18n

**Pattern** (`src/constants/countries.ts`):
Countries are translated via i18n instead of hardcoded English names:
```typescript
import { getCountryOptions } from '@/constants/countries'

// In component
const { t } = useTranslation('common')
const countryOptions = getCountryOptions(t) // Returns translated countries with flags
```

Translation keys: `common:countries.FR`, `common:countries.IT`, etc.

### Error Handling, Loading & Offline States

- **Errors in hooks**: just `throw`. Reporting to Sentry happens centrally in `reportError()`: for queries in the `QueryCache` (`App.tsx`), for mutations in `showMutationError(t, error, { title?, hook? })`, the shared `onError` that also shows the red toast. Every mutation needs it, otherwise it fails silently. Don't add `captureException` or breadcrumbs in hooks; Sentry records the requests anyway.
- **Hook helpers**: `requireUserId()` for inserts, `showSuccess(t, '<ns>:notifications.<key>')` for the green toast. A test checks that all its texts exist in both languages.
- **Dashboard**: its query key sits below `['wines']`, so invalidating the wines refreshes it.
- **Render errors**: `AppErrorBoundary` wraps the whole `AppShell` in `__root.tsx`; `RouteError` is the router's `defaultErrorComponent`, so routes don't set it themselves. Stack details render in development only.
- **Loading**: prefer the shared skeletons (`WineGridSkeleton`, `DashboardStatsSkeleton`, …) over ad-hoc spinners; use `EmptyState` for the zero-results case.
- **Offline**: `OfflineBanner` sits above the `<Outlet />` and is driven by `useOnlineStatus()`. The service worker serves Supabase reads NetworkFirst from `supabase-cache-v2` for 24 hours.

### Password Policy

`validatePasswordComplexity()` (`src/lib/passwordPolicy.ts`) is the single rule set — min 8 chars plus an uppercase letter, a digit, and a symbol. It returns a translation key (`validation.passwordTooShort`, …) in the `auth` namespace rather than a message, so callers translate it themselves. Used by both `reset-password.tsx` and the password form in `settings.tsx`; any new password field should use it too.

### Adding a New Data Entity

1. Create migration in `supabase/migrations/` with table definition and RLS policies
2. Apply to cloud: `npx supabase db push --remote`
3. Generate types: `npm run gen-types` (updates `src/types/database.ts`)
4. Create custom hooks in `src/hooks/use<Entity>.ts` with query/mutation functions
5. Create form component in `src/components/<Entity>Form.tsx` using `@mantine/form`
6. Create display component in `src/components/<Entity>Card.tsx`
7. Add translation keys to `src/locales/en/{namespace}.json` and `src/locales/de-CH/{namespace}.json`
8. Create routes in `src/routes/<entity>/` for list/detail/add/edit

### Search/Filter Implementation

Filter logic lives in `src/lib/wineFilters.ts` as pure functions — `applyWineFilters()`, `countActiveWineFilters()`, `getDrinkWindowStatus()`, `wineNeedsEnrichment()`, and `DEFAULT_WINE_FILTERS`. The route calls them inside a `useMemo`; add new filters there (and to `WineFilterValues`) rather than in the component, so they stay unit-testable.

Semantics (see `src/routes/wines/index.tsx`):
- Combine filters with AND logic (all filters must match)
- Text search: case-insensitive `includes()`
- Arrays (grapes, bottle sizes): `some()` for OR logic within filter
- Ranges: check both min and max boundaries
- Drinking window (derived calendar years): calculate `isReady`, `isFuture`, `isPast` based on current year
- Data completeness: `getMissingFields()` is the single list (winery, type, region, grapes, vintage, drinking window, price, bottle size, food pairings); add new fields there. Sparkling wine and port may have no vintage. The cards name what is missing while filtering by 'incomplete'. `wineNeedsEnrichment()` uses the same list without region and bottle size.
- Vintage and price ranges leave out wines without that value.
- Wine state: defaults to `available`; `drunken` means `quantity === 0`. This default is why the filter count treats `wineState !== 'available'` as active.

**URL Search Params Pattern**:
```typescript
// 1. Define validateSearch in route config
validateSearch: (search: Record<string, unknown>): Partial<FilterValues> => {
  // Parse and validate each search param
  const validated: Partial<FilterValues> = {}
  if (typeof search.search === 'string' && search.search) {
    validated.search = search.search
  }
  return validated
}

// 2. Read search params and merge with defaults
const search = Route.useSearch()
const filters: FilterValues = { ...defaultFilters, ...search }

// 3. Update filters by navigating with new search params
const setFilters = (newFilters: FilterValues) => {
  const searchParams: Partial<FilterValues> = {}
  // Only include non-default values
  if (newFilters.search) searchParams.search = newFilters.search
  navigate({ to: '/wines', search: searchParams, replace: true })
}

// 4. Leave detail pages with useGoBack() so the filters survive
const router = useRouter()
onClick={() => goBack({ to: '/wines' })}
```

### Photo Upload Pattern

**Traditional Upload**:
```typescript
// 1. Upload file (the hook downscales it via resizeImage first)
const photoUrl = await uploadPhoto.mutateAsync({ file, wineId })

// 2. Update record with the storage path
await updateWine.mutateAsync({ id: wineId, photo_url: photoUrl })

// 3. Display it — the bucket is private, so never render photo_url directly
const { data: signedUrl } = useWinePhotoUrl(wine.photo_url)
```

**Camera Capture Integration**:
- `CameraCapture.tsx` provides modal-based camera interface
- Supports front/back camera switching
- Returns File object compatible with upload hook
- Integrated in `WineForm.tsx` via "Take Photo" button

Storage path: `{user_id}/{wineId}.{ext}` for automatic RLS via storage policies.

### Adding New Translations

When adding new features or text:
1. Add translation keys to both `src/locales/en/{namespace}.json` and `src/locales/de-CH/{namespace}.json`
2. Use nested keys for organization: `"form": { "fields": { "name": { "label": "Name" } } }`
3. Import `useTranslation` in component: `const { t } = useTranslation('namespace')`
4. Reference keys: `t('form.fields.name.label')`
5. For pluralization: use `t('key', { count: n })` with separate singular/plural keys
6. Keep namespaces focused: common (buttons, errors), wines (wine-specific), dashboard, etc.

## Known Constraints

- **Single User**: No multi-user/sharing features (intentionally scoped out)
- **Cloud-Only Workflow**: We work directly against the linked cloud Supabase project — no local Docker / `supabase start` / `db reset`. Migrations land via `npx supabase db push --remote`; types are regenerated from the cloud via `npm run gen-types` (already `--remote`).
- **AI Rate Limiting**: Bulk enrichment uses a 1 second delay between requests to avoid API rate limits
- **Food Pairing Language**: Food pairings must be in Swiss Standard German (Schweizer Hochdeutsch)
- **Merges are not transactional**: `useMergeWines` / `useMergeWineries` run several sequential writes from the client; a failure part-way leaves children already re-pointed
- **Wine type enum is duplicated** across the DB constraint, `src/constants/wineTypes.ts` and `claude-proxy` — see **Wine Types**

## Deployment Considerations

For cloud deployment:

### 1. Create Supabase Project
- Go to [supabase.com](https://supabase.com) and create a new project
- Wait for project provisioning to complete

### 2. Deploy Database Schema
```bash
# Link to your cloud project
npx supabase link --project-ref <your-project-ref>

# Push migrations to cloud
npx supabase db push --remote

# Verify schema
npx supabase db pull --remote
```

### 3. Deploy Edge Functions
```bash

# Deploy the Sentry proxy function
npx supabase functions deploy sentry-proxy --no-verify-jwt

# Deploy the Claude proxy function
npx supabase functions deploy claude-proxy --no-verify-jwt

# Deploy the chat
npx supabase functions deploy wine-chat --no-verify-jwt

# Deploy the health check for the uptime monitor
npx supabase functions deploy health --no-verify-jwt
```

### 4. Configure Storage
Create the `wine-images` bucket:
1. Go to Storage in Supabase Dashboard
2. Create bucket named `wine-images`
3. Leave it **private** with user-scoped RLS policies (already defined in migrations). Reads go through signed URLs (`useWinePhotoUrl`); `20260503110000_make_wine_images_private.sql` flipped this bucket from public.

### 5. Update Frontend Environment
Update `.env.production` or deployment platform (Vercel/Netlify/Cloudflare Pages):
```bash
# Supabase
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=<your-anon-key>

# Sentry (optional - app works without these)
VITE_SENTRY_DSN=<your-sentry-dsn>
VITE_SENTRY_ENVIRONMENT=production
VITE_SENTRY_TRACES_SAMPLE_RATE=1.0
VITE_SENTRY_RELEASE=<git-commit-hash>

# For Sentry build process (if using Sentry Vite plugin)
SENTRY_ORG=<your-sentry-org>
SENTRY_PROJECT=<your-sentry-project>
SENTRY_AUTH_TOKEN=<your-sentry-auth-token>
```

Edge Function URL is automatically resolved using `supabase.functions.invoke()`.

**Note**: The Sentry tunnel URL in `src/config/environment.ts` is hardcoded to the production Supabase function endpoint. Update this if deploying to a different Supabase project.

### 6. Deploy Frontend
- Deploy to Vercel/Netlify/Cloudflare Pages
- Ensure environment variables are configured
- Build command: `npm run build` (or `npm run build:sentry` for automatic release tracking)
- Output directory: `dist`

### 7. Testing Production AI Features
- Claude API requests now go through Edge Function
- API key is secure on server-side
- All requests require valid Supabase authentication
