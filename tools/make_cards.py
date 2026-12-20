"""Render the link-preview cards (1200 x 630 px) from tools/og-cards.html.

Usage, from the repository root:
    python3 -m http.server 8000 &        # any static server
    python3 tools/make_cards.py http://localhost:8000

Writes assets/og-home-v4.png and assets/og-simulations-v4.png. When a card
changes, raise the version in the file name and in the og:image tags:
link previews are cached against the image URL.
"""
import os
import sys
from playwright.sync_api import sync_playwright

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000").rstrip("/")
CARDS = {"home": "assets/og-home-v4.png", "simulations": "assets/og-simulations-v4.png"}

with sync_playwright() as p:
    # CHROME=/path/to/chrome uses an installed browser instead of Playwright's own
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME") or None,
                                args=["--no-sandbox"] if os.environ.get("CHROME") else [])
    page = browser.new_page(viewport={"width": 1200, "height": 630}, device_scale_factor=1)
    for key, out in CARDS.items():
        page.goto(f"{BASE}/tools/og-cards.html?card={key}")
        page.wait_for_selector("body[data-ready='1']")
        page.locator("#card").screenshot(path=out)
        print("wrote", out)
    browser.close()
