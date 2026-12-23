# Design Brief

## Direction

Pool — a calm, Apple-grade carpooling product where finding a shared ride feels as effortless as booking a flight.

## Tone

Refined minimalism with editorial confidence: warm ivory paper, deep ink type, one petrol-teal accent, and restraint everywhere else.

## Differentiation

Oversized tightly-tracked display headlines floating over a frosted-glass header and a single soft-shadowed search pill — quiet luxury instead of marketplace clutter.

## Color Palette

| Token      | OKLCH           | Role                                   |
| ---------- | --------------- | -------------------------------------- |
| background | 0.972 0.006 85  | warm ivory page canvas                 |
| foreground | 0.185 0.012 80  | deep ink text and headings             |
| card       | 0.995 0.003 85  | near-white raised surfaces             |
| primary    | 0.375 0.058 195 | petrol-teal CTAs, active nav, focus    |
| accent     | 0.375 0.058 195 | same petrol-teal for links and markers |
| muted      | 0.935 0.008 85  | chips, dividers, secondary sections    |

Support: `success` 0.55 0.11 155 (verified badges), `destructive` 0.545 0.19 27, `warning` 0.72 0.13 80.

## Typography

- Display: Space Grotesk — hero and section headings, tight tracking, medium-to-bold weight
- Body: Satoshi — paragraphs, labels, buttons, card metadata
- Mono: JetBrains Mono — prices, times, seat counts, small data labels
- Scale: hero `text-5xl md:text-7xl font-bold tracking-tighter`, h2 `text-3xl md:text-5xl font-semibold tracking-tight`, label `text-xs font-semibold tracking-[0.18em] uppercase text-muted-foreground`, body `text-base md:text-lg leading-relaxed`

## Elevation & Depth

Flat ivory base; depth comes only from near-white cards with hairline borders and one diffuse soft shadow tier — no glows, no heavy drop shadows.

## Structural Zones

| Zone    | Background        | Border                     | Notes                                              |
| ------- | ----------------- | -------------------------- | -------------------------------------------------- |
| Header  | `bg-card/80` blur | `border-b border-border`   | sticky, frosted-glass, compact pill sign-in right  |
| Content | `bg-background`   | —                          | alternate `bg-muted/40` bands between sections     |
| Footer  | `bg-muted/50`     | `border-t border-border`   | copyright left, small legal links right            |

## Spacing & Rhythm

Max-width 1200px centered; section gaps `py-20 md:py-28`; card padding `p-6 md:p-8`; micro-spacing in 4/8/12/16 steps.

## Component Patterns

- Buttons: full-radius pills; primary petrol-teal solid, secondary hairline outline, ghost text; hover lifts to `shadow-elevated` with 300ms ease
- Cards: `rounded-3xl` near-white, 1px hairline border, `shadow-subtle`, hover `shadow-elevated` and `-translate-y-0.5`
- Badges: pill chips; seats-left on `bg-muted`, verified on pale `success` tint with check icon
- Route map: `.map-frame` (rounded-3xl, hairline, `shadow-subtle`); height `h-72 md:h-[420px]` on detail, `h-64` in publish/confirmation
- Map loading: `.map-placeholder` shimmer layer sized identically to the map, fades out as map `animate-map-reveal`s in
- Map empty state: `.map-grid` dotted canvas, centered muted pin icon, "Add an origin and destination to preview your route"
- Map overlays: `.map-overlay-pill` frosted chip (duration/distance top-left); "Open in Google Maps" secondary pill button with external-link icon
- Route color: `--map-route` petrol-teal for polylines/markers (literal OKLCH allowed in Maps JS options only)

## Motion

- Entrance: staggered `fade-up` 500ms ease-out on hero and first card row
- Hover: 200–300ms transitions on background, border, shadow, translate
- Decorative: slow floating ambient orb behind hero, `animate-float` 12s
- Map: shimmer 1.8s loop while loading; `animate-map-reveal` 600ms fade+scale on load

## Constraints

- Semantic tokens only — no raw hex, rgb, or arbitrary color classes
- One accent hue; teal reserved for primary actions and active states
- Rounded surfaces and generous whitespace over dense information
- Maps only on ride detail, publish form preview, and publish confirmation; no in-app messaging surfaces

## Signature Detail

A single floating search pill with hairline field dividers and a petrol-teal circular search button — the calm centerpiece of the page.
