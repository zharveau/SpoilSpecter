# SpoilSpecter

Scan a grocery receipt, see what to use first, cook it before it expires, and give away what you can't finish.

## Run it
- **Desktop:** double-click `index.html` (Chrome or Edge). The live webcam works from the file. You can also drag a receipt photo anywhere onto the page.
- **Phone (app version):** phones only allow the live camera on **https** pages. Upload this folder to [Netlify Drop](https://app.netlify.com/drop) or GitHub Pages, open the link on your phone, and choose **Add to Home Screen**. It then opens full-screen like an app.
- Local server for testing: `npx serve .` then open `http://localhost:3000`.

The same files give you both versions: screens 1024px and wider get the desktop layout (sidebar + right panel), smaller screens get the app layout (bottom tabs).


## How shelf life is estimated
Every food has a category (dairy, meat, fruit, jars…) with typical shelf life in the fridge, freezer and pantry, plus how long it lasts once opened, based on USDA FoodKeeper guidance. Foods only override the numbers that differ from their category. Foods that aren't on the list can be added by picking a category ("Not on the list?" in Add items). The logic is `shelfLife()` in `data.js`.

## How the trend tracker works
Every item added is logged as a purchase. When it's eaten, cooked, frozen, given away or thrown out, that outcome is linked back to the purchase. Over the last 8 weeks, a food is flagged **Buy less** when at least 2 purchases were thrown out **and** that's at least half of them. Foods used 3+ times with no waste are listed as "always used". The logic is in `buyingTrends()` in `app.js`.

## What's real vs simulated
| Feature | Status |
|---|---|
| Live camera + photo upload + drag and drop | Real (`getUserMedia`, file input) |
| Receipt reading | Real OCR in the browser (Tesseract.js, loaded from a CDN the first time, so it needs internet once). Works best on flat, well-lit receipts. |
| Shorthand decoding | Real: `ABBREV` table + typo-tolerant matching in `scan.js` |
| Shelf life | `data.js` table based on USDA FoodKeeper guidance |
| Recipes | 28 hand-written recipes, filtered so each one uses every ingredient you pick |
| Voice / typing | Real (browser speech API + the same food matcher) |
| Community drop-off points, neighbourhood total | Placeholder data |
| Store prices | Demo estimates. Store branches and distances are real (OpenStreetMap); links open each store's real search |
| Subscription and coupons | Demo only: no payment, coupons aren't real offers |
| Storage | Browser localStorage (per device) |

## Files
- `index.html`: shell (sidebar, top bar, screens, right rail, tab bar, sheet, scan dialog)
- `styles.css`: all styling; tokens at the top
- `DESIGN.md`: design rules (colour budget, type, layout, status language, copy)
- `app.js`: state, rendering, recipe matching, item actions
- `scan.js`: camera, OCR, receipt parsing, review screen
- `data.js`: foods + shelf life, receipt abbreviations, recipes, drop-off points
- `icons.js`: Lucide icons (ISC licence) used by the app
- `manifest.webmanifest`, `sw.js`, `icon*.png/svg`: installable app (PWA)
