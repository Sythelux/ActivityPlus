"""
Phase 1/2 evidence for the type pass: the lake at one, two and three columns, the
route captures in both themes, the 200% text-only zoom pass and one
localisation pass on the action bar and the Menubar.

Run one side at a time against a preview of that commit:

    uv run python Scripts/type-pass/evidence.py --base-url http://127.0.0.1:4198 --side before
    uv run python Scripts/type-pass/evidence.py --base-url http://127.0.0.1:4199 --side after

Port 4199 is the branch preview. Auth bypass and mock fixtures are set up in
this file (`auth_init`, `install_mocks`).
"""

from __future__ import annotations

import argparse
import json
import urllib.parse
from pathlib import Path

from playwright.sync_api import sync_playwright

SCRIPTS = Path(__file__).resolve().parents[1]
MOCK_DIR = SCRIPTS / "mock"
CHROMIUM = "/usr/bin/chromium"

OUT = SCRIPTS / ".out" / "type-pass" / "shots"

MOCK_ACCOUNT = {
	"id": "1001",
	"username": "syd",
	"acct": "syd",
	"display_name": "Syd",
	"locked": False,
	"bot": False,
	"created_at": "2021-03-14T09:12:00.000Z",
	"note": "Long bio copy, enough of it to run past the prose measure on a two-column profile layout and wrap several times over.",
	"url": "https://mastodon.social/@syd",
	"avatar": "",
	"avatar_static": "",
	"header": "",
	"header_static": "",
	"followers_count": 42,
	"following_count": 17,
	"statuses_count": 231,
	"noindex": False,
	"emojis": [],
	"fields": [],
	"moved": None,
	"suspended": False,
	"limited": False,
}

BODIES = [
	"A short status, the kind that lands on one line of a card in a three-column lake.",
	"Two sentences of ordinary copy, so the card grows a second line and the packer has a height it did not see at the first layout pass.",
	"Three lines. The packer needs height-stable tiles, and a typography pass that changes leading changes every one of them, which is exactly why this run measures the lake instead of eyeballing it.",
	"A longer post that runs on for a while so that the prose block is wide enough to show its own measure on the detail page: the reading role is 720px and the cap is 68 characters, so the two disagree by design and the text is what gets capped.",
	"One more line to make the waterfall uneven.",
	"Short again.",
]


def timeline(count: int) -> list[dict]:
	out = []
	for index in range(count):
		body = BODIES[index % len(BODIES)]
		out.append(
			{
				"id": str(900 + index),
				"uri": f"https://mastodon.social/@syd/{900 + index}",
				"url": f"https://mastodon.social/@syd/{900 + index}",
				"account": MOCK_ACCOUNT,
				"in_reply_to_id": None,
				"in_reply_to_account_id": None,
				"reblog": None,
				"content": f"<p>{body}</p>",
				"created_at": f"2026-11-0{(index % 4) + 1}T09:1{index % 10}:00.000Z",
				"edited_at": None,
				"emojis": [],
				"replies_count": index % 5,
				"reblogs_count": index * 2,
				"favourites_count": index * 7,
				"sensitive": False,
				"spoiler_text": "",
				"visibility": "public",
				"media_attachments": [],
				"mentions": [],
				"tags": [],
				"card": None,
				"poll": None,
				"application": {"name": "web", "website": None},
				"language": "en",
				"pinned": False,
				"bookmarked": False,
				"favourited": False,
				"reblogged": False,
				"muted": False,
				"filtered": [],
			}
		)
	return out


CHANNEL_ACCOUNT = {
	"id": "2010",
	"username": "videos",
	"acct": "videos@tube.example",
	"display_name": "Federated Video Channel",
	"locked": False,
	"bot": True,
	"group": True,
	"created_at": "2024-01-01T00:00:00.000Z",
	"note": "<p>A PeerTube-backed channel, so the video grid renders.</p>",
	"url": "https://tube.example/video-channels/videos",
	"avatar": "",
	"avatar_static": "",
	"header": "",
	"header_static": "",
	"followers_count": 88,
	"following_count": 1,
	"statuses_count": 12,
	"emojis": [],
	"fields": [],
	"moved": None,
	"suspended": False,
	"limited": False,
}

PEERTUBE_VIDEOS = [
	{
		"uuid": f"uuid-{index}",
		"name": name,
		"duration": 300 + index * 91,
		"views": 1200 + index * 317,
		"publishedAt": "2026-10-02T10:00:00.000Z",
		"thumbnailPath": f"/lazy-static/thumb-{index}.jpg",
		"previewPath": f"/lazy-static/preview-{index}.jpg",
		"embedPath": f"/videos/embed/uuid-{index}",
		"isLive": index == 0,
	}
	for index, name in enumerate(
		[
			"Typing the seven roles out loud",
			"A short talk on line height",
			"Building a newspaper packer",
			"Reading a card from 2013",
		]
	)
]

GROUP_NAMES = [
	"Berlin Coffee Circle",
	"Federated Photographers",
	"Board Games Tonight",
	"Long Distance Running",
	"Rust Learners",
	"Local Food Reviews",
]


SIMPLE_GROUP_ACCOUNTS = [
	{
		"id": str(2000 + index),
		"username": f"group{index}",
		"acct": f"group{index}@groups.example",
		"display_name": name,
		"locked": False,
		"bot": True,
		"group": True,
		"created_at": "2024-01-01T00:00:00.000Z",
		"note": f"<p>{name} is a group with a description long enough to wrap onto a second line.</p>",
		"url": f"https://groups.example/c/{index}",
		"avatar": "",
		"avatar_static": "",
		"header": "",
		"header_static": "",
		"followers_count": 120 + index * 37,
		"following_count": 3,
		"statuses_count": 40 + index * 11,
		"emojis": [],
		"fields": [],
		"moved": None,
		"suspended": False,
		"limited": False,
	}
	for index, name in enumerate(GROUP_NAMES)
]

GROUP_ACCOUNTS = SIMPLE_GROUP_ACCOUNTS + [CHANNEL_ACCOUNT]


def groups_registry(server_uri: str) -> tuple[str, str]:
	"""A group registry the app hydrates from, so "My groups" paints tiles."""
	key = f"activityplus.groups.registry.v1:{server_uri.rstrip('/')}:{MOCK_ACCOUNT['id']}"
	return key, json.dumps(GROUP_ACCOUNTS)


PLACE_STATUSES = [
	{
		"id": "8001",
		"uri": "https://mastodon.social/@syd/8001",
		"url": "https://mastodon.social/@syd/8001",
		"account": MOCK_ACCOUNT,
		"in_reply_to_id": None,
		"in_reply_to_account_id": None,
		"reblog": None,
		"content": "<p>📍 Kaffeehaus, Berlin</p><p>https://www.openstreetmap.org/node/240109189</p><p>#PlaceReview</p>",
		"created_at": "2026-11-01T10:00:00.000Z",
		"edited_at": None,
		"emojis": [],
		"replies_count": 2,
		"reblogs_count": 4,
		"favourites_count": 9,
		"sensitive": False,
		"spoiler_text": "",
		"visibility": "public",
		"media_attachments": [],
		"mentions": [],
		"tags": [{"name": "PlaceReview", "url": "https://mastodon.social/tags/PlaceReview"}],
		"card": None,
		"poll": None,
		"application": {"name": "web", "website": None},
		"language": "en",
		"pinned": False,
		"bookmarked": False,
		"favourited": False,
		"reblogged": False,
		"muted": False,
		"filtered": [],
	}
]

EVENT_URI = "https://events.example/events/abc-123"
EVENT_STATUS = {
	"id": "7001",
	"uri": EVENT_URI,
	"url": EVENT_URI,
	"account": MOCK_ACCOUNT,
	"in_reply_to_id": None,
	"in_reply_to_account_id": None,
	"reblog": None,
	"content": (
		"<p>Federated typography night</p>"
		"<p>A long event description, written the way a real organiser writes one: it names the venue, "
		"the two speakers, the fact that the doors open an hour early, that the courtyard is heated, and "
		"that there is a waiting list once the room is full. Copy like this is the reason the prose "
		"measure exists at all, because a line running the full width of a 720px reading column loses "
		"the reader somewhere around the middle of the second sentence.</p>"
	),
	"created_at": "2026-11-02T18:00:00.000Z",
	"edited_at": None,
	"emojis": [],
	"replies_count": 1,
	"reblogs_count": 3,
	"favourites_count": 6,
	"sensitive": False,
	"spoiler_text": "",
	"visibility": "public",
	"media_attachments": [],
	"mentions": [],
	"tags": [{"name": "Event", "url": "https://mastodon.social/tags/Event"}],
	"card": None,
	"poll": None,
	"application": {"name": "web", "website": None},
	"language": "en",
	"pinned": False,
	"bookmarked": False,
	"favourited": False,
	"reblogged": False,
	"muted": False,
	"filtered": [],
}

NOMINATIM_PLACE = {
	"osm_type": "node",
	"osm_id": 240109189,
	"lat": "52.5200",
	"lon": "13.4050",
	"name": "Kaffeehaus",
	"display_name": "Kaffeehaus, Torstraße 1, Berlin, 10119, Deutschland",
	"category": "amenity",
	"type": "cafe",
	"address": {"city": "Berlin", "country": "Deutschland", "road": "Torstraße 1"},
	"extratags": {"description": "A corner cafe with a long, unhurried description that runs well past a comfortable measure, the kind of copy the prose cap exists for, mentioning the roastery, the courtyard seating and the fact that the owner still remembers every regular.", "phone": "+49 30 1234", "website": "https://kaffeehaus.example", "opening_hours": "Mo-Fr 08:00-18:00"},
}


def auth_init(server_uri: str, theme: str, locale: str | None) -> str:
	sets = {
		"accessToken": "mock-access-token",
		"clientId": "mock-client-id",
		"clientSecret": "mock-client-secret",
		"code": "",
		"mastodonServerUri": server_uri,
		"activityTheme": theme,
		"activityMapsSearchProvider": "nominatim.openstreetmap.org",
		"activityMapsHomeArea": json.dumps({"name": "Berlin", "latitude": 52.52, "longitude": 13.405}),
	}
	if locale:
		sets["activityLocale"] = locale
	key, registry = groups_registry(server_uri)
	sets[key] = registry
	js = "".join(f"localStorage.setItem({json.dumps(k)}, {json.dumps(v)});" for k, v in sets.items())
	return js + (
		f"localStorage.setItem('currentUserAccount', "
		f"JSON.stringify({json.dumps(MOCK_ACCOUNT)}));"
	)


def read_mock(name: str) -> str:
	path = MOCK_DIR / f"{name}.json"
	return path.read_text(encoding="utf-8") if path.exists() else "[]"


def install_mocks(page, base_url: str, statuses: list[dict]) -> None:
	root = base_url.rstrip("/")

	def handle(route) -> None:
		path = urllib.parse.urlparse(route.request.url).path
		if "/api/v2/search" in path or path.endswith("/search"):
			body, ctype = json.dumps({"accounts": [], "statuses": [EVENT_STATUS], "hashtags": []}), "application/json"
		elif "/timelines/tag/" in path:
			body, ctype = json.dumps(PLACE_STATUSES + statuses), "application/json"
		elif "/timelines/" in path or ("/accounts/" in path and "/statuses" in path):
			body, ctype = json.dumps(statuses), "application/json"
		elif "/api/v1/groups" in path:
			body, ctype = "", "text/plain"
		elif "/.well-known/webfinger" in path:
			body, ctype = read_mock("webfinger"), "application/jrd+json"
		elif "/notifications" in path:
			body, ctype = read_mock("notifications"), "application/json"
		elif "/accounts/relationships" in path:
			body, ctype = read_mock("relationships"), "application/json"
		elif "/accounts/" in path:
			wanted = path.rstrip("/").rsplit("/", 1)[-1]
			hit = next((a for a in GROUP_ACCOUNTS if a["id"] == wanted), None)
			body, ctype = json.dumps(hit or MOCK_ACCOUNT), "application/json"
		elif "/lists" in path:
			body, ctype = read_mock("lists"), "application/json"
		elif "/preferences" in path:
			body, ctype = read_mock("preferences"), "application/json"
		elif "/statuses/" in path and "/context" in path:
			body, ctype = '{"ancestors":[],"descendants":[]}', "application/json"
		elif "/statuses/" in path:
			wanted = path.rstrip("/").rsplit("/", 1)[-1]
			hit = next((s for s in statuses if s["id"] == wanted), None)
			body, ctype = json.dumps(hit or (statuses[0] if statuses else {})), "application/json"
		else:
			body, ctype = (
				("[]", "application/json")
				if route.request.method == "GET"
				else ("{}", "application/json")
			)
		route.fulfill(status=200, content_type=ctype, body=body)

	def nominatim(route) -> None:
		route.fulfill(
			status=200,
			content_type="application/json",
			headers={"access-control-allow-origin": "*"},
			body=json.dumps([NOMINATIM_PLACE]),
		)

	page.route(f"{root}/api/v1/**", handle)
	page.route(f"{root}/api/v2/**", handle)
	page.route(f"{root}/.well-known/**", handle)
	page.route("**nominatim.openstreetmap.org/**", nominatim)
	page.route("**events.example/**", lambda route: route.abort())

	def peertube(route) -> None:
		url = urllib.parse.urlparse(route.request.url)
		if "nodeinfo" in url.path and url.path.endswith("2.0"):
			body = {"software": {"name": "peertube", "version": "6.0.0"}}
		elif "/.well-known/nodeinfo" in url.path:
			body = {
				"links": [
					{
						"rel": "http://nodeinfo.diaspora.software/ns/schema/2.0",
						"href": "https://tube.example/nodeinfo/2.0",
					}
				]
			}
		elif "/video-channels/" in url.path:
			body = {"data": PEERTUBE_VIDEOS, "total": len(PEERTUBE_VIDEOS)}
		else:
			body = {}
		route.fulfill(
			status=200,
			content_type="application/json",
			headers={"access-control-allow-origin": "*"},
			body=json.dumps(body),
		)

	page.route("**tube.example/**", peertube)


LAKE_JS = """
() => {
  const items = [...document.querySelectorAll('.status-card-container, .masonry-item')];
  const rects = items.map((el) => {
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
  });
  const columns = [...new Set(rects.map((r) => r.x))].sort((a, b) => a - b);
  let worst = 0;
  let pairs = 0;
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i], b = rects[j];
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (ox > 1 && oy > 1) { pairs++; worst = Math.max(worst, Math.round(ox * oy)); }
    }
  }
  return {
    items: rects.length,
    columns: columns.length,
    columnXs: columns,
    heights: rects.map((r) => r.h),
    overlapPairs: pairs,
    worstOverlapPx2: worst,
    gridWidth: Math.round(document.querySelector('.status-cards-container, .masonry-grid')?.getBoundingClientRect().width ?? 0)
  };
}
"""

OVERFLOW_JS = """
() => {
  const clipped = [];
  for (const el of document.querySelectorAll('*')) {
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') continue;
    const hides = /hidden|clip/.test(style.overflowX) || /hidden|clip/.test(style.overflow);
    if (!hides) continue;
    if (el.scrollWidth > el.clientWidth + 1 && el.textContent.trim().length > 0) {
      clipped.push({
        tag: el.tagName.toLowerCase(),
        cls: (el.className || '').toString().slice(0, 60),
        lost: el.scrollWidth - el.clientWidth,
        text: el.textContent.trim().slice(0, 40)
      });
    }
  }
  const doc = document.documentElement;
  const labels = [...document.querySelectorAll('.menu-bar a, .menu-bar button, .status-card .action-btn, .status-card .operate-btn-group *, .status-card .person-action')]
    .filter((el) => el.textContent.trim().length > 0)
    .map((el) => ({
      text: el.textContent.trim().slice(0, 24),
      scroll: el.scrollWidth,
      client: el.clientWidth
    }));
  return {
    horizontalScroll: doc.scrollWidth > doc.clientWidth,
    scrollWidth: doc.scrollWidth,
    clientWidth: doc.clientWidth,
    clipped: clipped.slice(0, 12),
    clippedCount: clipped.length,
    labelsOverflowing: labels.filter((l) => l.scroll > l.client + 1)
  };
}
"""


def main() -> int:
	parser = argparse.ArgumentParser()
	parser.add_argument("--base-url", default="http://127.0.0.1:4199")
	parser.add_argument("--side", default="after")
	parser.add_argument("--locale", default=None)
	args = parser.parse_args()

	statuses = timeline(12)
	report: dict[str, object] = {"base_url": args.base_url, "side": args.side, "lake": {}, "routes": {}, "zoom": {}, "locale": {}}
	target = OUT / args.side
	target.mkdir(parents=True, exist_ok=True)

	with sync_playwright() as pw:
		browser = pw.chromium.launch(executable_path=CHROMIUM, args=["--force-device-scale-factor=1"])

		# --- routes, both themes --------------------------------------------
		for theme in ("Light", "Dark"):
			context = browser.new_context(viewport={"width": 1280, "height": 1000})
			context.add_init_script(auth_init(args.base_url, theme, args.locale))
			page = context.new_page()
			page.emulate_media(reduced_motion="reduce")
			install_mocks(page, args.base_url, statuses)
			for name, route in (
				("home", "/"),
				("channel", "/groups/2010"),
				("places", "/places"),
				("place", "/places/node/240109189"),
				("event", "/events/" + urllib.parse.quote(EVENT_URI, safe="")),
				("groups", "/groups"),
				("groups-suggested", "/groups/suggested"),
				("status", "/statuses/901"),
				("status-long", "/statuses/904"),
				("profile", "/accounts/syd"),
			):
				page.goto(args.base_url + route, wait_until="networkidle")
				page.wait_for_timeout(900)
				page.screenshot(
					path=str(target / f"{name}-{theme.lower()}.png"),
					full_page=name == "channel",
				)
				if name == "status-long":
					report["prose"] = page.evaluate("""() => {
						const content = document.querySelector('.status-card.detail .content');
						const body = document.querySelector('.status-card.detail .content-body');
						const card = document.querySelector('.status-card');
						if (!content) return null;
						const measure = document.createElement('span');
						measure.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;font:inherit';
						measure.textContent = 'x'.repeat(68);
						content.appendChild(measure);
						const ch = measure.getBoundingClientRect().width;
						measure.remove();
						return {
							contentWidth: Math.round(content.getBoundingClientRect().width),
							bodyWidth: Math.round(body.getBoundingClientRect().width),
							cardWidth: Math.round(card.getBoundingClientRect().width),
							sixEightCh: Math.round(ch),
							maxInlineSize: getComputedStyle(content).maxInlineSize
						};
					}""")
			context.close()

		# --- the lake at one, two and three columns -------------------------
		for width in (520, 900, 1280):
			context = browser.new_context(viewport={"width": width, "height": 1000})
			context.add_init_script(auth_init(args.base_url, "Light", args.locale))
			page = context.new_page()
			page.emulate_media(reduced_motion="reduce")
			install_mocks(page, args.base_url, statuses)
			page.goto(args.base_url + "/", wait_until="networkidle")
			page.wait_for_timeout(1200)
			report["lake"][str(width)] = page.evaluate(LAKE_JS)
			page.screenshot(path=str(target / f"lake-{width}.png"))
			context.close()

		# --- 200% text-only zoom -------------------------------------------
		context = browser.new_context(viewport={"width": 1280, "height": 1000})
		context.add_init_script(auth_init(args.base_url, "Light", args.locale))
		page = context.new_page()
		page.emulate_media(reduced_motion="reduce")
		install_mocks(page, args.base_url, statuses)
		page.goto(args.base_url + "/", wait_until="networkidle")
		page.wait_for_timeout(900)
		page.add_style_tag(content="html{font-size:32px}")
		page.wait_for_timeout(1200)
		report["zoom"] = page.evaluate(OVERFLOW_JS)
		page.screenshot(path=str(target / "zoom-200-home.png"))
		page.goto(args.base_url + "/statuses/901", wait_until="networkidle")
		page.wait_for_timeout(1200)
		report["zoom"]["status"] = page.evaluate(OVERFLOW_JS)
		page.screenshot(path=str(target / "zoom-200-status.png"))
		context.close()

		# --- one localisation pass (German is the long one) ----------------
		context = browser.new_context(viewport={"width": 1280, "height": 1000})
		context.add_init_script(auth_init(args.base_url, "Light", args.locale or "de"))
		page = context.new_page()
		page.emulate_media(reduced_motion="reduce")
		install_mocks(page, args.base_url, statuses)
		page.goto(args.base_url + "/", wait_until="networkidle")
		page.wait_for_timeout(900)
		report["locale"] = page.evaluate(OVERFLOW_JS)
		page.screenshot(path=str(target / "de-home.png"))
		page.goto(args.base_url + "/statuses/901", wait_until="networkidle")
		page.wait_for_timeout(900)
		page.screenshot(path=str(target / "de-status.png"))
		context.close()

		browser.close()

	(OUT / f"{args.side}.json").write_text(json.dumps(report, indent=1), encoding="utf-8")
	print(json.dumps(report, indent=1)[:4000])
	return 0


if __name__ == "__main__":
	raise SystemExit(main())
