# SpoilSpecter design system

Rules for anyone adding UI. Tokens live at the top of `styles.css`. If something new doesn't fit these rules, change the rules here first.

## Colour: "Fresh Summer" palette
Six palette colours: `FFD5A6` `FF887E` `C2CF66` `426D5E` `FEC4AE` `AEC8A6`. Deep green leads; coral means urgency or waste; the rest are supporting tints.

| Token | Hex | Use for |
|---|---|---|
| `--green` | `#426D5E` (palette) | **Brand.** Primary buttons, selected states, links, logo, "rescued" chart bars |
| `--coral` | `#FF887E` (palette) | **Urgency/waste fills only**: life bars ≤3 days, "thrown out" chart bars, recording mic |
| `--coral-ink` | `#C2453B` | Coral darkened for **text** (≤3 days left, "Throw out"), because `#FF887E` text is unreadable on light backgrounds |
| `--lime` | `#C2CF66` (palette) | Life bars for fresh food, ghost in the logo |
| `--sage` / `--green-tint` | `#AEC8A6` (palette) / `#DCE8D8` | Neighbourhood progress bar / selected nav, newly added rows |
| `--peach` / `--peach-soft` / `--peach-tint` | `#FFD5A6`, `#FEC4AE` (palette) / `#FFF4E8` | Warm callouts only: "Suggested tonight" card, expired-items notice |
| `--paper` / `--surface` / `--sunk` | `#F4F7F1` / `#FFFFFF` / `#E8EFE5` | Page / inputs and icon boxes / hover |
| `--ink` / `--muted` / `--faint` | `#1D2B26` / `#5E6B65` / `#93A099` | Text (green-black, not pure black) |
| `--line` / `--line-strong` | `#DDE5DA` / `#C6D2C2` | Row dividers / control borders |

Never: gradients, glows, coloured shadows, blur, colours outside this table, or coral used for decoration. Text must meet 4.5:1 contrast (white on `--green` is 5.9:1).

## Type
- **Schibsted Grotesk** (700–800, tight tracking): page titles, recipe titles, big numbers (day counts, impact figures). It's an editorial grotesque made for a Scandinavian news group, chosen over the serif/Inter/Poppins defaults that make sites feel generated.
- **Public Sans** (the US government's design-system font): everything else in the UI.
- **IBM Plex Mono**: data people compare: dates, receipt lines, chart axes.
- Section headings are sentence case at 16px with a 1px ink rule underneath. No uppercase eyebrow labels.

## Space, shape, depth
- Spacing scale: 4, 8, 12, 16, 24, 32, 48 (`--s1`…`--s7`). Nothing off-scale.
- Radius: 6px for controls, 10px for panels. Circles only for the camera shutter.
- Depth comes from 1px borders, not shadows.

## Layout
- **Lists, not card grids.** Inventory, recipes and stats are rows divided by hairlines.
- **App (<1024px):** top bar, single column, bottom tab bar with Scan in the centre, bottom sheets.
- **Desktop (≥1024px):** sidebar · main column (max 760px) · right rail ("Use first" + suggestion). Sheets become a right-side drawer; scan becomes a centred modal.

## Status language
| State | Rule | Display |
|---|---|---|
| Fresh | >3 days | Muted text "6 days", lime life bar |
| Soon | 2–3 days | Coral text and life bar |
| Urgent | 0–1 day | Coral bold |
| Expired | <0 days | Faint, strikethrough name, dashed icon box, ghost icon |
| Frozen | in freezer | Ink text, "4 months" |

No pill badges.

## Icons
- Lucide only (`icons.js`, `icon(name)`), 1.75 stroke, 16–22px. Food items use Lucide food icons.
- **No emoji anywhere in the UI.** The ghost appears only as the logo mark and in empty states, and never animates.

## Motion
- 160ms ease for hover, selection, sheet slide (220ms). Nothing loops except the OCR progress bar while it's working.
- Respect `prefers-reduced-motion`.

## Copy
- Plain, specific and short. Say what happened: "Milk logged as thrown out." / "Added 11 items. Chicken breast expires first."
- Explain errors and the next step: "Camera access is blocked. Allow camera access for this site in your browser settings, or upload a photo instead."
- No jokes in system messages and no exclamation marks.

## Night mode
`[data-theme="dark"]` in `styles.css` re-balances the same palette: green-black surfaces, a lighter brand green (`#8CC4AE`) so text stays readable, and dark text on green fills (`--on-green`). Never hard-code colours in markup or SVG; charts use classes like `.c-line` and `.c-grid` so they follow the theme. The choice is saved in `localStorage` (`spoilspecter.theme`) and defaults to the system setting.

## Brand mark
The logo is a fridge whose bottom edge is a ghost's wavy hem, with two eyes and a handle, drawn in the same 1.75 px stroke as the Lucide icons (`ICONS.logo` in `app.js`, `icon.svg`). Use it for the logo and empty states only.

## Fridge view
An illustrated fridge drawn with 2 px ink lines: freezer on top, glass shelves, a crisper drawer, handles and feet, plus a counter/pantry plank beside it. Items fade as they age and show a ghost outline only once they're past their date.
