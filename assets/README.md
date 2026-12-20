# Assets

- `og-home-v4.png`, `og-simulations-v4.png`: link-preview cards (1200 × 630) referenced by the `og:image` and `twitter:image` tags; the portfolio page uses the simulations card. They are rendered from `tools/og-cards.html` by `tools/make_cards.py`, with the site's fonts and colours and figures computed from the models of Simulations 1 and 5. A changed card takes a new version number in its file name, because link previews are cached against the image URL.
- `og-banner-v3.png` and older: previous cards, kept so that previews cached before the redesign still resolve.
- `icons/`: the mark (a ring around a point: the electron pocket centred on Γ) as home-screen icons for the web app manifest (`/site.webmanifest`), 192 and 512 px, plus a maskable version with the mark inside the safe zone. `/favicon.svg` (follows the system theme), `/favicon.ico` (16, 32 and 48 px) and `/apple-touch-icon.png` (180 px) sit at the root, where browsers look for them.
- `fonts/`: self-hosted web fonts and the CV fonts (see `fonts/README.md`).
- `logo-bordeaux.png`, `logo-msu.png`: university logos (96 × 96, transparent) shown in the Education list in the light theme; `logo-*-dark.png` are light monochrome versions for the dark theme. Both are derived from `edu-bordeaux.png` and `edu-msu.png`.
- `talk-thumb.jpg`: used by the previous design; the current pages do not reference it.
