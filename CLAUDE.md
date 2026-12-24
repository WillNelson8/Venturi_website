# Venturi website

Static marketing site for Venturi, an iPhone + iPad app for aircraft co-owners (cost splitting,
maintenance, logbook, AD tracking). Plain HTML/CSS/JS: no build step, no packages.

**Pushing `main` publishes to https://www.venturimx.co** through Vercel, so push only when asked.
The apex domain redirects to `www`.

## Preview

```bash
python3 -m http.server 8000
```

`/_vercel/insights/script.js` returns 404 locally. That is expected: Vercel adds it at the edge.
Redirects and headers in `vercel.json` don't apply locally either.

## Layout decisions

- `index.html`, `support.html`, `privacy.html`, `terms.html`: page styles are inline, and each page
  has its own copy of the theme and footer styles. A theme change has to be made in every copy.
- `nav.css` / `nav.js`: shared menu, used by every page except `mechanic/`.
- `forum.css`: shared base for the forum, login, premium, `clubs/`, `cpa/` and `partners/` pages.
- `mechanic/`: separate app-style page with its own CSS. It copies the iOS app's look on purpose.
  Access rules live in the database functions, not in this code.
- `clubs/`, `cpa/`, `partners/` are deliberately `noindex`. Don't advertise club pricing publicly.

## Design

Light glass theme. Brand blue `#1A6FD4` to sky `#0EA5E9`, never purple (the old `#4260FF` read as purple).
No emojis and no em dashes in copy. No animated cloud backgrounds (tried and rejected).

## Learn section, footer and videos (2026-12-23)

- `/learn/` pages, the shared footer on every page, and `sitemap.xml` are written by `python3 tools/build_site.py`. Edit lessons or the footer there, not in the output.
- Video ids live only in `video.js`. To add a lesson video: add its id there, then give the lesson `video` and `poster` in `tools/build_site.py`.
- `airplane-cost-calculator/`: the page text is `tools/calculator.html` plus `CALC_FAQ` in `tools/build_site.py`; the math is `calc.js` (even split, whole cents, runs only in the browser; it mirrors the app screen). It splits fuel; the app's balances do not, so never say they do.
- The small calculator in the homepage's `#settleup` also runs from `calc.js` (`#miniSplit`).
- `mechanic/` still copies the app's colors, not the brand blue.
- The menu says Pricing, but the file is still `premium.html` because Stripe returns to it.
- No floating pills or badges on the screenshots (removed on request). Keep the stats bar.
- The forum is not public: no menu, footer or sitemap links, and `forum.html` / `thread.html` are `noindex`.
- Plain logins open the mechanic portal, and the login page says so. `?next=premium|clubs|cpa|forum` goes elsewhere.

## Easy to break

- **Section ids in `index.html`:** the flight-path animation reads `#coowners`, `#settleup`, `#clubs`,
  `#preflight`, `#features`, `#fuel`, `#maintenance` and `#signup`. If you rename one, update `STOPS`.
- **Signup form ids:** `signup.js` needs `#signupForm`, `#signupEmail`, `#signupSubmit`,
  `#signupMessage`. It is the only signup form; the hero has a Download Today button instead.
- **Tracking:** `consent.js` owns the Google tag and asks visitors in the EU/EEA/UK first. Never paste
  a raw gtag snippet. A new marketing page needs both `consent.js` (first in `<head>`) and the Vercel
  insights script. Debug with `venturiConsent.state()`, `.preview()` and `.reset()`.
- **User content:** the forum renders it with `textContent` only, never `innerHTML`.
- **Prices in `billing.js` are display only.** Stripe sets the real charge; keep the two in sync.
- **`.well-known/apple-app-site-association`** must use team `BKHJR62K4Q`, or app links stop working.

## Backend

Same Supabase project and accounts as the iOS app. Migrations and edge functions live in the app
repo, `~/Desktop/Venturi/Venturi/supabase/`. Checkout and portal setup: `functions/_BILLING.md` there.

## Before calling a change done

Look at the page in a browser at desktop width and below 880px (where the menu collapses), and check
the console for errors.
