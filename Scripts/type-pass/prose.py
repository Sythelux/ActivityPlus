"""
Prose-measure check (phase 2): for each long-form block, what the
68ch cap computes to and whether the block is wider than it.

    uv run python Scripts/type-pass/prose.py --base-url http://127.0.0.1:4199 --side after
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import urllib.parse  # noqa: E402

from evidence import EVENT_URI, auth_init, install_mocks, timeline  # noqa: E402

from playwright.sync_api import sync_playwright  # noqa: E402

MEASURE = """
(selector) => {
  const el = document.querySelector(selector);
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  const probe = document.createElement('span');
  probe.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;font-size:' + getComputedStyle(el).fontSize;
  probe.textContent = '0'.repeat(68);
  document.body.appendChild(probe);
  const cap = probe.getBoundingClientRect().width;
  probe.remove();
  return {
    selector,
    width: Math.round(rect.width),
    fontSize: getComputedStyle(el).fontSize,
    cap: Math.round(cap),
    maxInlineSize: getComputedStyle(el).maxInlineSize,
    binds: rect.width <= cap + 1
  };
}
"""

TARGETS = [
    ("/statuses/904", ".status-card .content"),
    ("/statuses/904", ".status-card.detail .content"),
    ("/statuses/904", ".status-card.detail .content-body"),
    ("/accounts/syd", ".story"),
    ("/groups/suggested", ".explainer-body"),
    ("/places/node/240109189", ".description"),
    ("/events/" + urllib.parse.quote(EVENT_URI, safe=""), ".description-block"),
]


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base-url", default="http://127.0.0.1:4199")
    parser.add_argument("--side", default="after")
    args = parser.parse_args()

    rows = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path="/usr/bin/chromium")
        context = browser.new_context(viewport={"width": 1280, "height": 1000})
        context.add_init_script(auth_init(args.base_url, "Light", None))
        page = context.new_page()
        page.emulate_media(reduced_motion="reduce")
        install_mocks(page, args.base_url, timeline(12))
        for route, selector in TARGETS:
            page.goto(args.base_url + route, wait_until="networkidle")
            page.wait_for_timeout(1500)
            result = page.evaluate(MEASURE, selector)
            rows.append({"route": route, **(result or {"selector": selector, "missing": True})})
        browser.close()

    (Path(__file__).resolve().parent / "results" / f"prose-{args.side}.json").write_text(
        json.dumps(rows, indent=1), encoding="utf-8"
    )
    for row in rows:
        print(json.dumps(row))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
