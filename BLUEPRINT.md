# BLUEPRINT.md

A reference for how **Karakterfordeling** is built — its architecture, styling,
fonts, colours, theming, and data flow. Use this if you ever want to rebuild the
site from scratch or onboard onto the existing codebase quickly.

> Karakterfordeling is a Norwegian-language web app for exploring grade
> distributions (karakterfordelinger) of courses at Norwegian universities,
> colleges, and upper-secondary schools (VGS), plus a GPA calculator.

---

## 1. Tech stack

| Concern            | Choice                                                        |
| ------------------ | ------------------------------------------------------------- |
| Framework          | **Next.js 14** (Pages Router, not App Router)                 |
| Language           | **TypeScript 5** (strict-ish, `@/*` path alias → repo root)   |
| UI library         | **React 18**                                                  |
| Styling            | **CSS Modules** + a global stylesheet + **Tailwind 3** (utilities only, lightly used) |
| Charts             | **Recharts 2** (bar charts + line/trend charts)               |
| Icons              | **lucide-react**                                              |
| Data fetching      | Native `fetch` + **SWR** (available) + bespoke in-memory caches |
| Fonts              | `next/font/google` — **Inter** + **Space Grotesk**            |
| Analytics          | `@vercel/analytics`                                           |
| Spreadsheet parse  | **xlsx** — **build/scripts only**, never shipped to the client |
| Hosting            | **Vercel** (primary, supports API routes) and **GitHub Pages** (static export fallback) |

Key config files: `next.config.js`, `tailwind.config.js`, `tsconfig.json`,
`postcss.config.js`.

---

## 2. Directory layout

```
pages/            Next.js routes (Pages Router)
  _app.tsx        Loads fonts, global CSS, Vercel Analytics
  _document.tsx   <html lang="no">, favicon, pre-paint theme script
  index.tsx       Home — hero search + grade-distribution card grid
  sok.tsx         /sok — single course view (multi-year + trend charts)
  katalog.tsx     /katalog — searchable catalogue of every course code
  statistikk.tsx  /statistikk — per-institution aggregate statistics
  kalkulator.tsx  /kalkulator — GPA calculator
  om.tsx          /om — about / data sources
  api/            Server routes (Vercel only): proxy.ts, courses/
components/       Reusable UI + their co-located *.module.css
lib/              Data loaders, API client, caches, normalizers, utils
styles/           Global + per-page CSS Modules + design tokens (globals.css)
types/            Shared TypeScript types (index.ts, gpa.ts, theme.ts)
data/             Source/cached JSON (course lists, grade caches, VGS stats)
public/           Static assets + the JSON the client actually fetches
  data/           Per-institution course lists, institution-statistics, VGS data
  dist.svg        Logo used in the hero title
scripts/          One-off + pipeline scripts (discovery, cache build, analytics)
```

There is **one** big page (`pages/index.tsx`) that holds most of the homepage
state machine; everything else is comparatively small.

---

## 3. Routing & pages

The site uses the **Pages Router**. Every page wraps its content in
`components/Layout.tsx`, which provides the `<Head>`, the persistent footer, the
floating search bar, the scroll-to-top button, and the home button.

| Route          | File              | Purpose                                              |
| -------------- | ----------------- | ---------------------------------------------------- |
| `/`            | `index.tsx`       | Hero search + paginated grade-distribution cards     |
| `/sok`         | `sok.tsx`         | Course detail; reads `?code=&uni=&year=` query params |
| `/katalog`     | `katalog.tsx`     | Browse/search all course codes, paginated 25 at a time |
| `/statistikk`  | `statistikk.tsx`  | Institution-level aggregates from a prebuilt JSON     |
| `/kalkulator`  | `kalkulator.tsx`  | GPA calculator (`components/GPACalculator.tsx`)       |
| `/om`          | `om.tsx`          | Static about page                                     |

`trailingSlash: true` is set, so routes are emitted with trailing slashes for
static export compatibility.

---

## 4. Data architecture

### Sources
- **University grades**: NSD / DBH (HK-dir) public statistics API
  (`https://dbh.hkdir.no/api/Tabeller/hentJSONTabellData`), NLOD 2.0 licence.
- **VGS grades**: Utdanningsdirektoratet (UDIR).

### Layers (fastest → slowest)
1. **`public/data/top-courses-*`** (via `lib/top-courses-data.ts`) — one
   representative course per institution, fully precomputed so the homepage
   paints **instantly with zero API calls**.
2. **`public/data/*-all-courses.json`** (per institution, via
   `lib/all-courses.ts` → `lib/course-loader.ts`) — the full course-code lists
   used for search and the catalogue. Loaded lazily and memoized in module-level
   `Map` caches (`courseDataCache`, `loadingPromises`) so each file is fetched at
   most once per session.
3. **`public/data/grade-cache-optimized/`** (via `lib/grade-data-cache.ts`) —
   cached grade results so course detail pages avoid the network when possible.
4. **Live API** (via `lib/api.ts` `fetchAllYearsData`) — only on cache miss.

### The CORS proxy (Vercel vs GitHub Pages)
The NSD API does not send CORS headers, so browser calls are routed through
`/api/proxy` (a Next.js serverless function, **Vercel only**). On GitHub Pages
there is no serverless runtime, so the homepage and search **skip live API calls
entirely** and rely on the prebuilt JSON. `lib/api.ts` detects the host at
runtime (`github.io`, `*.vercel.app`, `localhost`) to decide the strategy.

### `basePath` handling
- **Vercel**: `basePath = ''`.
- **GitHub Pages**: `basePath = '/gpa'` and `output: 'export'` (static export).
- Detection lives in both `next.config.js` (build time) and a `getBasePath()`
  helper in `pages/index.tsx` (runtime), which force-empties the basePath on
  Vercel hostnames so assets are never wrongly prefixed with `/gpa`.

### Core types (`types/index.ts`)
```ts
interface GradeDistribution { grade: string; count: number; percentage: number }
interface CourseStats {
  courseCode: string; year: number; institution: string;
  totalStudents: number; distributions: GradeDistribution[]; averageGrade?: number;
}
interface University { code: string; name: string; shortName: string }
```
`UNIVERSITIES` (in `lib/api.ts`) is the canonical map of ~36 institution keys →
`{ code, name, shortName }`. `INSTITUTION_DATA_FILES` (in `lib/all-courses.ts`)
maps each key to its JSON file. `VGS` is a special pseudo-institution backed by
grade-statistics rather than a course list.

---

## 5. Component catalogue

| Component                     | Role                                                            |
| ----------------------------- | --------------------------------------------------------------- |
| `Layout`                      | Page shell: Head meta, theme state, footer, search bar, scroll-to-top |
| `BottomSearchBar`             | The primary search input. Floating on subpages, inline in the home hero. Autocomplete, animated typewriter placeholder, keyboard nav, fades near the footer |
| `CourseDistributionCard`      | Memoized card with a Recharts bar chart of A–F / pass-fail / VGS grades + quick stats; clicking routes to `/sok` |
| `MultiYearChart` / `GradeChart` | Course-detail charts (combined + per-year)                    |
| `TrendChart`                  | Small line chart for average / fail-rate over time              |
| `GPACalculator`               | Standalone GPA/ECTS calculator                                  |
| `Footer`                      | Data attributions, nav links, **theme toggle** (light/blackout) |
| `HomeButton` / `ScrollToTop`  | Floating affordances (hidden on home / above the fold)          |
| `LoadingSkeleton`             | Shimmer placeholders (`GridSkeleton`) while data loads          |
| Autocomplete variants         | `CourseAutocomplete`, `CourseNameAutocomplete`, `VGSCourseAutocomplete` |

`CourseDistributionCard` is wrapped in `React.memo` and memoizes its chart data —
important because the homepage can render up to ~36 of them.

---

## 6. Styling system

Three layers, in increasing specificity:

1. **`styles/globals.css`** — design tokens (CSS custom properties), element
   resets, base typography, utility classes (`.container`, `.card`,
   `.btn-primary`, `.input`), keyframes, the mobile/responsive base rules, and
   `prefers-reduced-motion` handling.
2. **CSS Modules** — every page has `styles/<Page>.module.css`; every component
   has a co-located `<Component>.module.css`. Class names are locally scoped.
   Components reach the global tokens via `var(--…)`.
3. **Tailwind** — configured (`tailwind.config.js`) and available, but used
   sparingly for layout utilities (e.g. `min-h-screen flex flex-col` in Layout).
   Most visual styling is hand-written CSS Modules driven by the tokens.

> When editing CSS Modules, reach **only** through the design tokens
> (`var(--bg-primary)`, `var(--text-secondary)`, …) so both themes keep working.
> Never hard-code `#fff`/`#000` for theme-dependent surfaces.

### Design tokens (`:root` in `globals.css`)

**Spacing** (8px base): `--space-2xs` (2px) · `--space-xs` (4px) · `--space-sm`
(8px) · `--space-md` (16px) · `--space-lg` (24px) · `--space-xl` (32px) ·
`--space-2xl` (48px) … up to `--space-7xl` (128px).

**Text sizes**: `--text-xs` (.75rem) · `--text-sm` (.875) · `--text-base` (1) ·
`--text-lg` (1.125) · `--text-xl` (1.25) · `--text-2xl` (1.5) · `--text-3xl`
(1.875).

**Layout**: `--max-width` 1200px · `--max-width-content` / `--content-max-width`
800px.

### Border radius & motion
Cards use generous radii (`1.5rem`); inputs/buttons `0.5–0.75rem`. The signature
easing is `cubic-bezier(0.4, 0, 0.2, 1)` for UI transitions and
`cubic-bezier(0.16, 1, 0.3, 1)` for entrance animations (`fadeUp`). Transitions
are short (0.2s). Spinners/skeletons use GPU-friendly transforms
(`translateZ(0)`, `will-change`). All of this collapses to near-instant when the
user requests reduced motion.

---

## 7. Colours & theming

Two themes, switched by a `data-theme` attribute on `<html>` plus
`theme-light` / `theme-blackout` body classes. Theme state lives in `Layout`
and is persisted to `localStorage` under the key `theme`. The footer's radio
toggle drives it.

### Light theme (default)
| Token              | Value     | Use                         |
| ------------------ | --------- | --------------------------- |
| `--bg-primary`     | `#ffffff` | Page background             |
| `--bg-secondary`   | `#f8f8f8` | Subtle panels / scrollbar   |
| `--bg-tertiary`    | `#f0f0f0` | Chips / code blocks         |
| `--surface`        | `#ffffff` | Cards, inputs               |
| `--surface-hover`  | `#f5f5f5` | Hover state                 |
| `--border`         | `#e5e5e5` | Borders                     |
| `--border-hover`   | `#d4d4d4` | Hover borders               |
| `--text-primary`   | `#000000` | Headings / primary text     |
| `--text-secondary` | `#525252` | Body text                   |
| `--text-muted`     | `#737373` | Placeholders / hints        |
| `--accent`         | `#000000` | Primary buttons / focus     |
| `--logo-filter`    | `none`    | Logo tint                   |

### Blackout (dark) theme — `:root[data-theme='blackout']`
| Token              | Value     |
| ------------------ | --------- |
| `--bg-primary`     | `#000000` |
| `--bg-secondary`   | `#050505` |
| `--bg-tertiary`    | `#0f0f0f` |
| `--surface`        | `#050505` |
| `--surface-hover`  | `#0f0f0f` |
| `--border`         | `#1a1a1a` |
| `--border-hover`   | `#333333` |
| `--text-primary`   | `#ffffff` |
| `--text-secondary` | `#d4d4d4` |
| `--text-muted`     | `#a3a3a3` |
| `--accent`         | `#ffffff` |
| `--logo-filter`    | `invert(1)` (the black logo flips to white) |

The palette is intentionally a near-monochrome black/white/grey system — the
"accent" is just black (light) or white (dark), not a brand hue.

### Anti-FOUC theme script
`pages/_document.tsx` injects a tiny blocking script in `<Head>` that reads
`localStorage.theme` (falling back to `prefers-color-scheme`) and sets
`data-theme` + `color-scheme` **before first paint**. `Layout` then lazily
initialises its React state from that same attribute, so dark-mode users never
see a white flash and there is no post-hydration re-flip.

### Chart / grade colours (`CourseDistributionCard.tsx`)
Grades render as a greyscale ramp with red for failure:
`A #000 · B #262626 · C #525252 · D #737373 · E #a3a3a3 · F #ef4444`,
`Bestått #000`, `Ikke bestått #ef4444`. VGS (1–6) uses a red→green ramp
(`1 #ef4444 … 6 #22c55e`).

---

## 8. Typography

Loaded via `next/font/google` in `pages/_app.tsx` and exposed as CSS variables:

- **Inter** → `--font-inter` (weights 300/400/500/600). The workhorse for body,
  headings, UI, and even code (`code` is deliberately set to Inter, not a mono).
- **Space Grotesk** → `--font-space` (weights 400/500/600). Available as the
  Tailwind `font-heading` family / `--font-space`.

`display: 'swap'` is set for both. Base body is Inter 400 / 1.6 line-height.
Headings are 500–600 weight with tight tracking (`letter-spacing: -0.01em`),
fluidly scaled down at the 768px and 480px breakpoints. The hero title is 3rem
desktop → 1.75rem mobile.

---

## 9. The homepage state machine (`pages/index.tsx`)

This is the most complex file. Mental model:

- **Instant paint** from `top-courses-data` (1 course per institution) populates
  the card grid immediately with no API calls.
- The full course list (`loadAllCourses`) loads in the background to power
  **search** and **filter** (by institution).
- A default ("top") view shows one representative course per institution; once
  the user searches or filters, it switches to filtering the full list.
- Courses paginate in increments (12 in the default view, 9 elsewhere) via
  "Last inn flere".
- Sorting is centralised in a single `compareCourses(a, b, sortBy)` helper
  (`most-students`, `most-a`, `highest-avg`, A–Z, etc.). The default sort is
  `DEFAULT_SORT = 'most-students'`.
- Course data is held in a `Map` keyed `"<institution>-<code>"`; `useRef`
  mirrors of the data/loading maps avoid stale closures inside async loaders.

When extending: keep all ordering logic in `compareCourses`, keep the
institution dropdown order in the module-level `SORTED_INSTITUTIONS` constant,
and remember that course codes are normalised (suffixes like `-1` stripped) via
`lib/course-code-normalizer.ts` / `stripCourseCodeSuffix`.

---

## 10. Performance practices

- **Precomputed JSON first** — the homepage and search render from static JSON
  before (or instead of) hitting the API.
- **Memoized module caches** — each institution's course JSON is fetched once
  and cached in a `Map`; in-flight promises are deduped.
- **Scroll handlers are throttled** with `requestAnimationFrame` and registered
  as `{ passive: true }` (see `ScrollToTop` and the footer-fade in
  `BottomSearchBar`) so scrolling stays jank-free and avoids forced reflows.
- **Memoized components** — `CourseDistributionCard` is `React.memo`'d and
  memoizes its derived chart data.
- **Static work hoisted out of render** — e.g. `SORTED_INSTITUTIONS` is sorted
  once at module load, not per render.
- **Debounced search** (~200–300ms) with immediate cache feedback and capped
  result sets (max 100 filtered, batched concurrent fetches).
- **Images unoptimized** (`images.unoptimized`) because of static export; the
  logo is an inline SVG background.

---

## 11. Deployment

- **Vercel (primary)**: SSR/serverless enabled, `/api/proxy` works, `basePath`
  empty. Just connect the repo — `npm run build`.
- **GitHub Pages (fallback)**: `output: 'export'`, `basePath: '/gpa'`. Live API
  calls are disabled; the site serves entirely from prebuilt JSON. A custom
  proxy can be wired via `public/proxy-config.json` /
  `NEXT_PUBLIC_PROXY_URL` if live data is wanted (see `docs/`).
- `npm run prebuild` copies NHH data + the optimized grade cache into `public/`
  before `next build`.

---

## 12. Rebuilding from scratch — checklist

1. `create-next-app` with TypeScript, **Pages Router**, the `@/*` alias.
2. Add `globals.css` with the token `:root` (and `[data-theme='blackout']`),
   resets, and the `prefers-reduced-motion` block. Establish the spacing/text
   token scales first — everything else references them.
3. Wire fonts in `_app.tsx` (Inter + Space Grotesk via `next/font/google`) and
   the anti-FOUC theme script in `_document.tsx`.
4. Build `Layout` (Head + theme state + footer + floating search + scroll-to-top).
5. Define `UNIVERSITIES` and the per-institution data-file map; write the
   layered data loaders (top-courses → all-courses → grade-cache → API) with
   module-level `Map` caches and host-aware proxy logic.
6. Build `BottomSearchBar` (autocomplete + animated placeholder) and
   `CourseDistributionCard` (Recharts bar chart, greyscale grade colours).
7. Compose the homepage: instant top-courses paint, background full-list load,
   one `compareCourses` comparator, incremental pagination.
8. Add the remaining pages (`/sok`, `/katalog`, `/statistikk`, `/kalkulator`,
   `/om`).
9. Configure `next.config.js` for the Vercel/GitHub-Pages split.

---

_Last updated as part of a UI/UX + performance optimisation sweep: added the
pre-paint theme script, reduced-motion support, rAF-throttled passive scroll
listeners, a single shared sort comparator, hoisted static work, fixed
silently-broken CSS variables, and removed ~375 lines of dead/conflicting CSS._
