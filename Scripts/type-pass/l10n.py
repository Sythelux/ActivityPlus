"""
Localisation pass : would the Menubar and the action bar
survive German?

The German catalog covers 783 of 1128 keys, so several of these labels fall back
to English today and the real German string never reaches the row. Mutating the
DOM to try one does not survive Svelte's next update, so this pass *measures*
instead: for every chrome label it reads the rendered text, its box and its
available room, then measures the German equivalent in the same computed font on
a canvas. A label whose German width exceeds its room is the risk the story
names; a label that already clips is a defect this pass can see today.

    uv run python Scripts/type-pass/l10n.py --base-url http://127.0.0.1:4199 --side after
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from evidence import auth_init, install_mocks, timeline  # noqa: E402

from playwright.sync_api import sync_playwright  # noqa: E402

GERMAN = {
	"Home": "Startseite",
	"Profile": "Profil",
	"Explore": "Entdecken",
	"Events": "Veranstaltungen",
	"Groups": "Gruppen",
	"Notifications": "Benachrichtigungen",
	"Settings": "Einstellungen",
	"Following": "Folge ich",
	"Local": "Lokal",
	"Public": "Öffentlich",
	"Family": "Familie",
	"Ciri": "Kreise",
	"Circles": "Kreise",
	"More": "Mehr",
	"Add a comment...": "Kommentieren…",
	"Comment": "Kommentieren",
	"Share": "Teilen",
	"Text": "Text",
	"Photos": "Fotos",
	"Link": "Link",
	"Video": "Video",
	"Thread": "Thread",
	"Upcoming": "Anstehend",
	"Past": "Vergangen",
	"About": "Info",
	"Posts": "Beiträge",
	"Photos ": "Fotos ",
}

MEASURE = """
(mapping) => {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const rows = [...document.querySelectorAll('.menubar .tab, .topbar-nav a, .topbar .share-btn, .status-card .action-btn, .status-card .person-action, .collapsed-action')];
  const strip = document.querySelector('.menubar .strip');
  const out = [];
  for (const el of rows) {
    const clone = el.cloneNode(true);
    clone.querySelectorAll('.material-symbols-outlined, .material-icons').forEach((n) => n.remove());
    const text = clone.textContent.trim();
    if (!text) continue;
    const style = getComputedStyle(el);
    ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const current = ctx.measureText(text).width;
    const german = mapping[text] ?? mapping[text + ' '] ?? null;
    const germanWidth = german ? ctx.measureText(german).width : null;
    const room = el.getBoundingClientRect().width;
    out.push({
      text,
      german,
      current: Math.round(current * 10) / 10,
      germanWidth: germanWidth === null ? null : Math.round(germanWidth * 10) / 10,
      room: Math.round(room * 10) / 10,
      clipsToday: el.scrollWidth > el.clientWidth + 1,
      germanFits: germanWidth === null ? null : germanWidth <= Math.max(room, current) + 1
    });
  }
  return {
    labels: out,
    germanTooWide: out.filter((o) => o.germanFits === false),
    clipsToday: out.filter((o) => o.clipsToday),
    strip: strip
      ? { scrollWidth: strip.scrollWidth, clientWidth: strip.clientWidth, scrolls: strip.scrollWidth > strip.clientWidth + 1 }
      : null,
    docScrolls: document.documentElement.scrollWidth > document.documentElement.clientWidth
  };
}
"""


def main() -> int:
	parser = argparse.ArgumentParser()
	parser.add_argument("--base-url", default="http://127.0.0.1:4199")
	parser.add_argument("--side", default="after")
	args = parser.parse_args()

	report: dict[str, object] = {}
	outdir = Path(__file__).resolve().parents[1] / ".out" / "type-pass" / "shots" / args.side
	outdir.mkdir(parents=True, exist_ok=True)

	with sync_playwright() as pw:
		browser = pw.chromium.launch(executable_path="/usr/bin/chromium")
		for zoom in (1, 2):
			context = browser.new_context(viewport={"width": 1280, "height": 1000})
			context.add_init_script(auth_init(args.base_url, "Light", "de"))
			page = context.new_page()
			page.emulate_media(reduced_motion="reduce")
			install_mocks(page, args.base_url, timeline(12))
			if zoom == 2:
				page.add_init_script(
					"document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = 'html{font-size:32px}'; document.head.appendChild(s); })"
				)
			page.goto(args.base_url + "/", wait_until="networkidle")
			page.wait_for_timeout(1000)
			report[f"home-{zoom}x"] = page.evaluate(MEASURE, GERMAN)
			page.screenshot(path=str(outdir / f"de-home-{zoom}x.png"))
			page.goto(args.base_url + "/statuses/904", wait_until="networkidle")
			page.wait_for_timeout(800)
			report[f"status-{zoom}x"] = page.evaluate(MEASURE, GERMAN)
			page.screenshot(path=str(outdir / f"de-status-{zoom}x.png"))
			context.close()
		browser.close()

	(Path(__file__).resolve().parent / "results" / f"l10n-{args.side}.json").write_text(json.dumps(report, indent=1), encoding="utf-8")
	for key, value in report.items():
		print(
			key,
			"| clips today:", len(value["clipsToday"]),
			"| german too wide:", len(value["germanTooWide"]),
			"| strip:", value["strip"],
			"| doc scrolls:", value["docScrolls"],
		)
		for row in value["germanTooWide"][:6]:
			print("    ", row)
	return 0


if __name__ == "__main__":
	raise SystemExit(main())
