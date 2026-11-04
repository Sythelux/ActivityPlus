# Type pass harness

The tooling that produced the visible half of the type pass, and the numbers it
recorded. Everything here is reproducible; the screenshots land in
a gitignored output directory rather than in the tree.

Run the Python scripts with `uv` and a Playwright install:

```sh
uv run python Scripts/type-pass/prose.py --base-url http://127.0.0.1:4199 --side after
```

`detect.mjs` and `sweep.mjs` are plain Node and need no venv:

```sh
node Scripts/type-pass/detect.mjs
```

`detect.mjs` is wired into the repo's check: `bun run check` runs it as
`check:type` after `svelte-check`, so a literal size the ramp does not explain
(a pixel value smuggled through a custom property, the ramp's remaining hole)
fails the check instead of waiting for someone to remember to run it.

## What each script does

| Script | Job |
|---|---|
| `sweep.mjs` | Maps every literal size onto a role (`--type-<role>-size`) or an icon step (`--icon-<step>`), per CSS rule block, and normalises weight and leading. Decisions are two keyword tables plus an override map keyed by `file:line`. Prints the plan; `--apply` writes it. |
| `inherit.mjs` | The rule blocks that declare a weight but no size (they inherit one), so the weight rule reaches them too. |
| `detect.mjs` | The mechanical detector, second net. Every type declaration split into "the ramp explains it" and "unexplained"; exits non-zero on any unexplained. |
| `evidence.py` | Route captures in both themes, the lake at 1/2/3 columns with an overlap measurement, the 200% text-only zoom pass, the German localisation pass. Seeds auth, the group registry, the maps provider and its home area; mocks `/api/v1/**`, `/api/v2/**`, the tag timeline, Nominatim, NodeInfo and a PeerTube video channel. |
| `prose.py` | What the 68ch cap computes to on each long-form block, and whether the block is wider than it. |
| `l10n.py` | Would the Menubar and the action bar survive German? Measures the German equivalent in the same computed font instead of mutating the DOM (Svelte reverts a `textContent` write on its next update). |
| `compose.py` | before\|after composites for a named capture. |

## The numbers this pass recorded

`results/detect.txt`: 499 `font-size` declarations, 13 distinct values (7 role
tokens, 6 icon steps), 86 leadings in 10 forms, 199 weights in 3 values,
**0 unexplained**.

`results/prose-*.json`: 68ch at 13px computes to **501.6px**.

| Block | before | after |
|---|---|---|
| event description (`.description-block`) | 720px | 502px |
| explanatory prose (`.explainer-body`) | 686px | 502px |
| place description (`.description`) | 347px | 347px |
| status detail body (`.status-card .content`) | 528px | 502px (cap 501.57) |

`results/l10n-*.json`: no Menubar or action-bar label clips in `de` at 100% or
200%, and the document never scrolls horizontally. `Veranstaltungen` and
`Öffentlich` would be wider than the room the English label occupies today; the
Menubar is a scrolling strip (`white-space: nowrap`) so those scroll rather than
truncate.

Lake (`evidence.py` `lake` block, 13 tiles): 1 column at 520px, 2 at 900, 3 at
1280, on both sides. Overlapping tile pairs **0** at every width, before and
after. Card heights move by 2-4px (131/199/244/264/284 after vs
133/197/240/260/280 before) because the leading and the title step changed.

200% text-only zoom: text doubles, the three-column lake holds, no horizontal
scroll. One box clips identically on both sides: the collapsed composer's
action row (`.expanded-overflow`), pre-existing and unrelated to type.
