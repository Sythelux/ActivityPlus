"""
Compose before|after pairs for the phase 1 evidence: one image per named
surface, the pre-change build on the left and the branch on the right, with a
divider and a label bar.

    uv run python Scripts/type-pass/compose.py groups-light place-dark home-light lake-1280
"""

from __future__ import annotations

import sys
from pathlib import Path

import cv2
import numpy as np

SHOTS = Path(__file__).resolve().parents[1] / ".out" / "type-pass" / "shots"
PAIRS = SHOTS / "pairs"
PAIRS.mkdir(parents=True, exist_ok=True)


def compose(name: str) -> Path | None:
	before = SHOTS / "before" / f"{name}.png"
	after = SHOTS / "after" / f"{name}.png"
	if not before.exists() or not after.exists():
		print(f"missing: {name}")
		return None
	left = cv2.imread(str(before))
	right = cv2.imread(str(after))
	height = max(left.shape[0], right.shape[0])
	bar = 28

	def pad(image, label):
		canvas = np.full((height + bar, image.shape[1], 3), 24, dtype=np.uint8)
		canvas[bar : bar + image.shape[0]] = image
		cv2.putText(canvas, label, (8, 20), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 1, cv2.LINE_AA)
		return canvas

	left = pad(left, "BEFORE (b42062c)")
	right = pad(right, "AFTER (branch)")
	divider = np.full((left.shape[0], 4, 3), 220, dtype=np.uint8)
	composed = np.hstack([left, divider, right])
	out = PAIRS / f"{name}.png"
	cv2.imwrite(str(out), composed)
	print(out)
	return out


if __name__ == "__main__":
	names = sys.argv[1:]
	if not names:
		names = sorted({p.stem for p in (SHOTS / "after").glob("*.png")})
	for name in names:
		compose(name)
