# SpoilSpecter

Scan a grocery receipt, see what to use first, cook it before it expires, and give away what you can't finish.

## Run it
- **Desktop:** double-click `index.html` (Chrome or Edge). The live webcam works from the file. You can also drag a receipt photo anywhere onto the page.
- **Phone (app version):** phones only allow the live camera on **https** pages. Upload this folder to [Netlify Drop](https://app.netlify.com/drop) or GitHub Pages, open the link on your phone, and choose **Add to Home Screen**. It then opens full-screen like an app.
- Local server for testing: `npx serve .` then open `http://localhost:3000`.

The same files give you both versions: screens 1024px and wider get the desktop layout (sidebar + right panel), smaller screens get the app layout (bottom tabs).

## Demo script (~2 min)
0. **Before the pitch:** press **Reset**, then **Sample history** (sidebar, or Impact → Demo controls on a phone). This loads 4 weeks of past shops so buying patterns have something to show.
1. **Scan**: point the camera at a real receipt (or press **Sample**). Text recognition runs in the browser, expands shorthand like `ORG BNLS CHKN BRST`, and skips toilet paper and soap.
2. **Check the items**: spinach, strawberries and yogurt show "You threw out 3 of the last 4. Freeze some today?" **Add 11 items.**
3. **Use first**: the big red numbers show what expires soonest. Press **Skip a day** (sidebar, or the date in the top bar) to show items ageing.
4. **Recipes** next to chicken: every recipe shown actually uses chicken. Select strawberries too, and it says no recipe uses both and shows options for each separately.
5. **Impact → Buying patterns**: each flagged food shows its purchase history (green = used, coral = thrown out), how much money went in the bin, and a specific suggestion ("Buy baby spinach half as often… freeze some the day you buy it").
6. **Give away → Post an item**: pick something from the fridge or type anything ("half a lasagna") and choose a community fridge (the city angle).
7. **Open the milk**: the **Stored in** picker shows how long it keeps in the fridge, freezer or pantry. Switch on **Opened today** and it drops from 7 to 5 days. Try salsa: it lives in the pantry for a year, but opening it moves it to the fridge with 2 weeks left.
8. **Haunt level**: the meter on each item slides from lime (fresh) through peach and coral to grey ("haunting the back of the fridge"). Press **Skip a day** and watch the bars move.
9. **Fridge view**: on the Fridge page switch **Everything** from List to **Fridge**. Items sit on their real shelves in a drawn fridge, fade as they age, and turn into ghosts once past their date. **Drag** food between shelves, into the freezer or onto the counter (press and hold on a phone), or drop it on **Ate it / Give away / Throw out**. Try dragging eggs onto the counter: it refuses, because eggs need the fridge.
10. **Cook → This week's plan**: five dinners planned around what expires first, with "Cooked it", "Swap", what won't fit (freeze it or give it away) and a shopping list.
11. **Night mode**: the moon button next to the logo.
12. **Buy missing ingredients**: open any recipe (or the plan's shopping list → Compare prices). Each missing ingredient is priced at Metro, Walmart, No Frills, Adonis and Costco, with distance from the school, a "cheapest single store" basket, and a link to that store's real search page.
13. **Plus tab**: subscribe to Specter Plus (demo checkout, nothing charged) to get 4 store coupons. They're taken off automatically in the price comparison. Rescue 5 kg in a month to unlock a bonus coupon; new coupons arrive every 30 days (skip days to show it).
14. **Finale: Skip a week** with **Simulated household** on. The household uses, freezes, opens, buys and sometimes forgets food each day, and the kg rescued, money saved and CO₂e numbers count up live (side panel on desktop, Impact page on phones).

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
