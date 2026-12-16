# Design System: ENARM V2

Extracted from `src/v2/styles/v2-theme.css` (Material Design 3 tokens).
Stitch project: `6526373873470249380` (mobile, dark, Lexend, custom `#159e93`).

## 1. Visual Theme & Atmosphere

Clinical, calm, and focused study environment for medical exam prep (ENARM).
Light theme by default: mint-white canvas (`#f6fdfa`) with cool emerald-tinted
neutrals; dark theme (`:root[theme='dark']`) swaps to near-black green-tinted
surfaces (`#191c1b`). Surface tones over harsh shadows — elevation is expressed
with MD3 tonal layers and soft 1–2px shadows. Dense but airy: 8px spacing
rhythm, generous card padding, mobile-first with a desktop navigation rail.

## 2. Color Palette & Roles

Source: `--md-sys-color-*` tokens in `v2-theme.css`.

### Primary Foundation
- **Refined Emerald (`#0fa397`)**: Primary actions, active states, focus rings, progress.
- **Emerald Container (`#d2e8e5`)**: Selected cards, icon boxes, success surfaces.
- **Mint Canvas (`#f6fdfa`)**: App background and card surface (light).
- **Midnight Clinic (`#191c1b`)**: App background and card surface (dark).
- **Surface Variant (`#dae5e1` light / `#3f4946` dark)**: Table headers, skeletons, disabled fills.

### Accent & Interactive
- **Sage Secondary (`#4a6360`)**: Tonal buttons on `#cce8e4` secondary container.
- **Clinical Blue Tertiary (`#456179`)**: Tertiary containers (`#cbe5ff`), AI panels, info banners.
- **Dark Emerald (`#81d3c9`)**: Primary in dark mode (on `#003733`).

### Typography & Text Hierarchy
- **Ink (`#191c1b` light / `#e1e3e0` dark)**: Primary text on surface.
- **Slate Variant (`#3f4946` light / `#dae5e1` dark)**: Secondary text, nav labels.
- **Outline (`#6f7976` light / `#89938f` dark)**: Muted text, input borders; outline-variant `#bec9c6` for hairlines.

### Functional States
- **Alert Red (`#ba1a1a` on `#ffdad6`)**: Errors, destructive actions, form errors.
- **Primary Tint (`rgba(15,163,151,0.1)`)**: Subtle correct-answer / review backgrounds.
- **Error Tint (`rgba(186,26,26,0.1)`)**: Subtle wrong-answer backgrounds.

## 3. Typography Rules

Lexend throughout (`.v2-app-container { font-family: 'Lexend' }`), clean grotesk
with wide letterforms, readable at study-session lengths.

- **Display Large:** 57px/64px, weight 400 (hero/landing only)
- **Headline Large:** 32px/40px, 600 · **Medium:** 28px/36px, 600 · **Small:** 24px/32px, 600 (page titles)
- **Title Large:** 22px/28px, 500 · **Medium:** 16px/24px, 500 · **Small:** 14px/20px, 500
- **Body Large:** 16px/24px, 400, 0.5px tracking · **Medium:** 14px/20px, 0.4–0.5px · **Small:** 12px/16px, 0.4px
- **Label Large:** 14px/20px, 500–600, 0.1px · **Medium:** 12px/16px, 500, 0.5px · **Small:** 11px/16px, 500 (nav labels, badges)

## 4. Component Stylings

Space scale: `4 / 8 / 12 / 16 / 28 / 1000px` corner tokens; buttons fully pill-shaped.

- **Buttons**: Filled emerald (`#0fa397`, white text) for primary; tonal sage (`#cce8e4`) for secondary; outlined 1px for tertiary; destructive = transparent with red border/text (filled red for high-emphasis danger). Pill radius, `12px 24px` padding, 600 weight, active press scales to 0.97, disabled at 50% opacity. Ghost = borderless for navigation. Minimum 44×44px touch targets, 3px emerald `:focus-visible` ring.
- **Cards**: Surface fill, `28px` extra-large radius (16px tonal/outlined), `24px` padding (16px compact/small screens), soft shadow-1; hover raises to shadow-2. Selectable cards get emerald border + primary-container fill when selected.
- **Inputs**: Outlined fields, 2px outline-variant border, `12px` radius, floating label above in primary on the background color; focus turns the border emerald. Selects add a right chevron.
- **Navigation**: 80px fixed left rail on desktop (icons in 16px-radius pills, active = secondary container); collapses to a 72px bottom bar under 600px with labels hidden.
- **Badges/Chips**: 8px radius pills, `4px 12px` padding; primary/secondary/error container variants. Unread dots are 20px emerald circles.
- **Flashcard & AI Panel (domain)**: AI panel is a 135° gradient from primary-container to tertiary-container; flashcard preview is a 3-column front/divider/back layout on surface-variant halves.

## 5. Layout Principles

- **Grid & Spacing**: 8px baseline (4px micro-steps). Content wrapper: 32px padding desktop (48–64px at 1400px+), 16px mobile. Page containers: narrow 600px, default 900px, wide 1000–1200px, hero 1200px. Grid gaps 24–32px; auto-fit cards at 300px min (250px small).
- **Responsive Behavior**: `≥1400px` large desktop → container 1000px/wide 1200px; `1024–1399px` desktop → 900/1100px; `768–1023px` tablet → 720/840px; `<600px` mobile → bottom nav bar, 16px padding; `<360px` → 12px padding, 13px buttons. Touch targets never below 44px.

## 6. Design System Notes for Stitch Generation

- **Atmosphere keywords**: Refined emerald MD3, mint canvas `#f6fdfa`, midnight clinic `#191c1b` dark mode, tonal surfaces over harsh shadows, Lexend typography.
- **Canonical colors**: Primary `#0fa397` (dark `#81d3c9`), secondary container `#cce8e4`, tertiary container `#cbe5ff`, error `#ba1a1a` on `#ffdad6`, surface variant `#dae5e1`.
- **Component prompts**:
  1. Pill-shaped emerald filled button (`#0fa397`, 12×24px padding) beside a tonal sage button on a `#f6fdfa` mint canvas.
  2. Extra-large-radius (28px) white card with soft shadow, Lexend headline, and 8px-radius status badges.
  3. Mobile screen with 72px bottom navigation bar, emerald active icon pill, and a flashcard preview panel grading from emerald to clinical blue.
