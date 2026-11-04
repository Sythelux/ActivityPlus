# NOTICE

Activity+ was originally based on **Cuckoo.Plus** by **Morse_Guo** (MIT License,
© 2018). Parts carried over in the rewrite (for example translation strings) and the
project's git history keep that code, so the upstream copyright notice is retained in
[LICENSE](./LICENSE) as the MIT License requires. The visual design is an original
recreation of the 2013-era social-network look.

## Bundled fonts

Both faces the app sets its type and its glyphs in are vendored as binary files in
[`static/fonts/`](./static/fonts/) and served by the app itself. Neither is fetched
at build time and neither is requested from a font CDN at runtime.

### Roboto Flex: SIL Open Font License 1.1

- **File:** `static/fonts/roboto-flex-latin.woff2` (variable, `opsz` 8-144 and
  `wght` 100-1000; the latin subset, 84 KB).
- **Upstream:** Roboto Flex, the Roboto Flex Project Authors:
  <https://github.com/googlefonts/roboto-flex>.
- **Licence:** SIL Open Font License, Version 1.1
  (<https://openfontlicense.org>), © 2017 The Roboto Flex Project Authors.
  The OFL permits bundling and redistribution, including in a modified or
  subsetted form, provided the font is not sold on its own and the licence
  accompanies it; this notice is that accompaniment.
- **Where it came from:** the file Google Fonts serves for
  `family=Roboto+Flex:opsz,wght@8..144,100..1000` to a modern browser, i.e. the
  upstream project's own `latin` subset web build
  (`fonts.gstatic.com/s/robotoflex/v30/…-latin.woff2`), downloaded once and
  committed. Not re-subset, not re-encoded.

### Material Symbols Outlined: Apache License 2.0

- **File:** `static/fonts/material-symbols-outlined.woff2` (variable, `wght`
  100-700 and `FILL` 0-1; the whole icon set, 1.1 MB).
- **Upstream:** Material Symbols, part of Google's Material Design Icons:
  <https://github.com/google/material-design-icons>.
- **Licence:** Apache License, Version 2.0
  (<https://www.apache.org/licenses/LICENSE-2.0>), © 2022 Google LLC.
- **Where it came from:** the file Google Fonts serves for
  `family=Material+Symbols+Outlined:wght,FILL@100..700,0..1` to a modern browser
  (`fonts.gstatic.com/s/materialsymbolsoutlined/v383/…woff2`), downloaded once
  and committed. Not re-subset, not re-encoded.

### Why these two, and only these two

The app carries exactly one text family and exactly one icon face. The legacy
Material Icons face was removed with this change: it drew the same glyphs as
Material Symbols Outlined and cost a second copy of the icon set. The three
Open Sans faces in `static/fonts/` before this change were referenced by nothing
and were deleted.

