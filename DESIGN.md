# FileSure Design System

All current and future pages in this repository must follow this visual language (derived from `filesure.in`).

## Color Palette
- **Primary Brand Purple (Orchid / Amethyst):**
  - `brand-500` (primary buttons, logo, headline accent): `#9B4DB3`
  - `brand-600` (hover): `#873E9E`
  - `brand-700` (active text / links): `#6F3182`
  - `brand-50` / `brand-100` (soft fills, highlights, chips): `#FAF5FC` / `#F3E6F8`
  - `brand-200` / `brand-300` (soft borders, hover rings): `#E4C8EE` / `#D1A2E0`
- **Neutrals:**
  - Primary Ink (headings): `#18181B`
  - Body Text: `#3F3F46`
  - Muted Labels / Placeholders: `#71717A`
  - Borders / Hairlines: `#E4E4E7`
  - Page Canvas: `#FAFAFA`
  - Cards / Navbar: `#FFFFFF`
- **Semantic Status Pills (unchanged for instant scannability):**
  - Active: emerald (`emerald-50` / `emerald-700`)
  - Amalgamated: sky/blue (`sky-50` / `sky-700`)
  - Under Liquidation: amber (`amber-50` / `amber-800`)
  - Strike Off: rose (`rose-50` / `rose-700`)

## Typography
- **Display Headings (`h1`, `h2`):** `Plus Jakarta Sans` (weight `700`/`800`, tight tracking `-0.03em`)
- **UI & Body:** `Inter` (weights `400`–`700`)
- **CIN / SQL / Tabular Identifiers:** `JetBrains Mono`

## Signature Patterns
- **Hero Surface (`.fs-hero-surface`):** Crisp white canvas with a subtle `+` SVG grid (`36px × 36px`) and soft radial lavender (`#D8AFE8`) + warm peach (`#F8CEB0`) washes.
- **Headline Treatment:** Bold `#18181B` text with a single punchy accent word/phrase in `#9B4DB3`.
- **Navbar:** Clean white bar with a `1px` `#E4E4E7` bottom border, geometric purple **F** block logo mark + uppercase **`FILESURE`** wordmark on the left, neutral navigation tabs in the center.
- **Buttons:** Use `.fs-btn-primary` (`#9B4DB3` solid, rounded-lg/xl) and `.fs-btn-secondary` (white with `#E4E4E7` border).
- **Search Card:** Crisp white bordered container with subtle top strip (`bg-zinc-50/80 border-b border-zinc-100`), leading search icon, right-aligned solid `#9B4DB3` action button, and clean white bordered `Try` pills below.
- **Cards & Tables:** Pure white, `1px` `#E4E4E7` border, soft hover transition to `#D1A2E0` border and `#6F3182` heading.
