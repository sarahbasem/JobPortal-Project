# JobPortal Frontend Design System (`DESIGN.md`)

## 1. Aesthetic Direction & Theme
- **Dark-mode-first** modern SaaS visual language (`[data-theme="dark"]` default) with a full **light-mode counterpart** (`[data-theme="light"]`).
- Theme selection is controlled by `src/ThemeContext.jsx`, persisted in `localStorage` under `jp_theme`, and initialized before first paint via an inline `<script>` in `index.html` to prevent flash-of-wrong-theme.
- **How to toggle or extend themes:** Add or override CSS custom properties inside `[data-theme="dark"]` / `[data-theme="light"]` in `src/styles/tokens.css`. Every surface, border, text color, shadow, and badge derives from CSS variables — no hardcoded colors in components.

## 2. Core Tokens (`src/styles/tokens.css`)
| Role | Dark Token | Light Token |
| --- | --- | --- |
| Page background | `#07090F` | `#F6F8FC` |
| Primary surface | `#0D1117` | `#FFFFFF` |
| Elevated surface | `#131A24` | `#F1F5F9` |
| Primary brand | `#6366F1` (Indigo) | `#4F46E5` (Indigo) |
| Accent gradient | `#6366F1 -> #22D3EE` | `#4F46E5 -> #0891B2` |
| Success / Salary | `#34D399` | `#059669` |
| Warning | `#FBBF24` | `#B45309` |
| Danger | `#F87171` | `#DC2626` |

- **Status & Publication Badges:** 12 distinct translucent pill palettes (`--st-*` for the 8 application statuses and `--pub-*` for the 4 publication statuses), each paired with a colored dot and WCAG AA contrast in both themes.
- **Spacing scale:** 4px base (`--s-1` = 4px through `--s-16` = 64px).
- **Radius scale:** `8px` (`--r-sm`), `12px` (`--r-md`), `16px` (`--r-lg`), `24px` (`--r-xl`), `9999px` (`--r-pill`).
- **Container:** `1200px` max-width (`--container`).

## 3. Typography (`index.html` + `src/styles/base.css`)
- **Headings / Display:** `Plus Jakarta Sans` (600–800) with `-0.02em` to `-0.03em` letter-spacing.
- **Body / UI:** `Inter` (400–700).
- **Numbers / KPIs / Salaries:** `font-variant-numeric: tabular-nums`.
- **Fluid scale:** `clamp()` tokens (`--text-hero`, `--text-2xl`, `--text-xl`) loaded with `display=swap` and `preconnect`.

## 4. Stylesheet Organization
1. `src/styles/tokens.css` — Dark & light CSS variables, type/spacing/radius scales, 12 badge palettes.
2. `src/styles/base.css` — Reset, ambient radial glows, typography, `:focus-visible` indigo glow rings, keyframes, and `@media (prefers-reduced-motion: reduce)`.
3. `src/styles/components.css` — Buttons, cards, glass surfaces, avatars, sticky glass navbar, mobile drawer, footer, form controls, badges, KPI stat cards, job cards, skeletons, empty states, error banners, and AI chat copilot.
4. `src/styles/pages.css` — Page layouts for all 11 screens (Home hero & insights, Jobs filter sidebar & mobile bottom sheet, JobDetail & sticky mobile CTA, Auth glass cards, Employer Dashboard, PostJob section cards & sticky bar, JobApplicants match rings, ApplicationReview glowing timeline).

## 5. Reusable Components (`src/components/`)
- `Avatar.jsx` — Deterministic gradient-initials badge (rounded square for companies, circle for people).
- `StatCard.jsx` — Glass KPI card with `lucide-react` icon and reduced-motion-safe count-up animation.
- `StatusBadge.jsx` — Exports `StatusBadge` (8 application states) and `PubBadge` (4 publication states).
- `EmptyState.jsx` — Glowing icon circle + title + guidance + CTA.
- `Skeleton.jsx` — Exports `SkeletonJobGrid` and `SkeletonList` shimmer loaders.
- `ErrorBanner.jsx` — Consistent inline alert banner with `AlertCircle`.
- `Navbar.jsx` & `Footer.jsx` — Global shell with theme toggle, user dropdown, and mobile slide-in drawer.
- `JobCard.jsx`, `ApplyBox.jsx`, `ChatWidget.jsx` — Upgraded feature components with `lucide-react` icons throughout.
