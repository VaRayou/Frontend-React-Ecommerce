# STEAV Design System (`DESIGN.md`)

> Official visual and interaction direction for **STEAV** (`youngsteav.site`) — Luxury Fashion Storefront & Operations Console.

## 1. Brand & Theme Direction
- **Storefront**: High-contrast editorial minimalism (inspired by COS, SSENSE, and modern Parisian lookbooks). Photography leads; UI chrome stays quiet.
- **Admin Console**: High-density operational console supporting both **Light Mode** (`#F8F8F8` canvas, `#FFFFFF` cards) and **Executive Night Mode** (`.admin-night-mode`).

## 2. Color Tokens
| Token | Value | Role |
|---|---|---|
| `--canvas` | `#F6F6F4` | Page background (Storefront) |
| `--surface` | `#FFFFFF` | Cards, drawers, modals, inputs |
| `--ink` | `#0A0A0A` | Primary text, dark editorial sections |
| `--ink-muted` | `#6B7280` | Secondary copy, captions, metadata |
| `--hairline` | `#E5E7EB` | Subtle 1px structural dividers |
| `--accent` | `#D6FF00` | **Single deliberate accent** — reserved strictly for the primary CTA per view and active markers |
| `--accent-hover` | `#C5EB00` | Hover state for primary accent buttons |
| `--status-success` | `#059669` | Paid / In Stock / Verified states |
| `--status-warn` | `#D97706` | Low Stock / Pending states |
| `--status-danger` | `#E11D48` | Out of Stock / Critical Alerts / Errors |

## 3. Typography
- **Display & UI Sans**: `Plus Jakarta Sans`, `Inter`, system-ui, sans-serif.
- **Monospace (Data Only)**: Used strictly for Order IDs, SKUs, IP addresses, and Correlation IDs — never as decorative headlines.
- **Tabular Numerals**: Apply `tabular-nums` to all prices (`USD` / `KHR`), inventory counts, order totals, and dashboard KPIs.

## 4. Radii & Elevation Discipline
- **Editorial Media & Product Cards**: `rounded-lg` (`8px`) or `rounded-xl` (`12px`) — clean architectural edges, no bubbly `rounded-3xl` wrappers around catalog items.
- **Inputs & Admin Cards**: `rounded-lg` (`8px`) to `rounded-xl` (`12px`).
- **Primary Conversion CTAs**: `rounded-full` (Storefront hero/bag CTAs) or `rounded-lg` (Admin/Checkout actions).
- **Elevation**: Flat by default with 1px hairlines. Reserve shadows for elevated drawers, modals, and floating quick-add bars.
- **Glassmorphism Cap**: `backdrop-blur` is reserved strictly for the sticky storefront `Navbar` and modal/drawer backdrops.

## 5. Layout Standards
- **Hero**: Full-bleed photography with 1 headline, 1 concise subtitle, and 1 primary CTA (+ 1 quiet secondary link). No floating cards covering the hero photo.
- **Product Grid**: Uniform `3:4` portrait image containers, 2nd-photo hover crossfade, inline desktop quick-size bar (`S M L XL`) for 1-click Add to Bag.
- **Product Detail**: Sticky desktop photo gallery on left, sticky purchase column on right with collapsible accordions (`Details & Material`, `Size & Fit`, `Shipping & 30-Day Returns`).
- **Checkout**: Distraction-free layout (minimal header with logo + secure lock + return to bag; no announcement bar, full navbar, or full footer).
- **Admin Screens**: Decision-first triage strip at top (actionable counts with direct filter links), unified filter + table + pagination inside one `.admin-card`, actionable empty/error states, and full keyboard/ARIA hygiene.
