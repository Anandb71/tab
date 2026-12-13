"""Walks the whole preview-data flow in headless Chrome and saves a screenshot per step.

Usage: build and serve the app (npm run preview), then
  APP_URL=http://127.0.0.1:8787 SHOTS_DIR=./shots python3 scripts/walkthrough.py
Needs: pip install playwright, and Google Chrome at CHROME_PATH (default /usr/bin/google-chrome).
Only meaningful on preview data: it clicks the "Credit a ... pack" button, which the live API does not show.
"""
import os
from playwright.sync_api import sync_playwright

OUT = os.environ.get("SHOTS_DIR", "./shots")
URL = os.environ.get("APP_URL", "http://127.0.0.1:3000")
ARGS = ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]

os.makedirs(OUT, exist_ok=True)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME_PATH", "/usr/bin/google-chrome"), args=ARGS)
    ctx = b.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
    page = ctx.new_page()
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))

    def shot(name, full=False):
        page.wait_for_timeout(450)
        page.screenshot(path=f"{OUT}/{name}.jpg", type="jpeg", quality=80, full_page=full)
        print("shot", name)

    page.goto(URL)
    page.wait_for_selector("text=Who is buying?")
    shot("01-welcome")
    page.click("text=Create buyer")
    page.wait_for_selector("text=Buy a pack")
    shot("02-pack")
    page.click("button:has-text('Credit a')")
    page.wait_for_selector("text=Open a tab")
    shot("03-open")
    page.click("button:has-text('Open tab with')")
    page.wait_for_selector("button:has-text('Order 2 rounds')")
    shot("04-order")
    page.click("button:has-text('Order 2 rounds')")
    page.wait_for_selector("text=was cut off before it started")
    page.wait_for_timeout(2600)
    shot("05-cutoff-pouring", full=True)
    approve_url = page.get_attribute("a:has-text('Open the approval page')", "href")
    page.wait_for_timeout(3800)
    shot("06-cutoff-waiting")

    # approval page, phone sized, same browser storage
    phone = ctx.new_page()
    phone.set_viewport_size({"width": 390, "height": 800})
    phone.goto(approve_url)
    phone.wait_for_selector("text=Another round?")
    phone.wait_for_timeout(500)
    phone.screenshot(path=f"{OUT}/07-approve-phone.jpg", type="jpeg", quality=80)
    print("shot 07-approve-phone")
    phone.click("button:has-text('Raise to')")
    phone.wait_for_selector("text=Approved")
    phone.close()

    page.wait_for_timeout(2500)
    shot("08-resumed")
    page.wait_for_selector("text=Every ordered round is done", timeout=20000)
    shot("09-ready", full=True)
    page.click("button:has-text('Run the comparison')")
    page.wait_for_selector("text=Check, then spend")
    page.click("button:has-text('Close out')")
    page.wait_for_selector("text=Settling the check")
    page.wait_for_timeout(1500)
    shot("10-settling")
    page.wait_for_selector("h1:text-is('The check')", timeout=20000)
    shot("11-check", full=True)

    page.set_viewport_size({"width": 390, "height": 844})
    shot("12-check-mobile", full=True)
    print("console errors:", errors[:10])
    b.close()
