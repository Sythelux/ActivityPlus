#!/usr/bin/env sh
# Render the README art to PNG with headless Chromium (needs `chromium` on PATH).
#   .github/art/render.sh
set -eu
ART="$(cd "$(dirname "$0")" && pwd)"
OUT="$(dirname "$ART")"
CHROME="${CHROME:-chromium}"

shot() { # shot <page+query> <width> <height> <out.png>
	"$CHROME" --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files \
		--force-device-scale-factor=1 --virtual-time-budget=3000 \
		--window-size="$2,$3" --screenshot="$4" "file://$ART/$1" >/dev/null 2>&1
	echo "wrote $4"
}

shot 'banner.html?w=1280&h=320' 1280 320 "$OUT/banner.png"
shot 'banner.html?w=1280&h=320&dark' 1280 320 "$OUT/banner-dark.png"
shot 'banner.html?w=1280&h=640' 1280 640 "$OUT/social-preview.png"
shot 'tour.html' 1280 "${TOUR_HEIGHT:-880}" "$OUT/tour.png"
shot 'how-it-works.html' 1280 "${HOW_HEIGHT:-690}" "$OUT/how-it-works.png"
