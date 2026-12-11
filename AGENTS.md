# Activity+ for agents

Read these instead of guessing; this file does not repeat them:

- [README.md](README.md): what the app is, the quick start, the repo parts.
- [STYLE_GUIDE.md](STYLE_GUIDE.md): code and design rules. Read it before any UI work.
- [RELEASING.md](RELEASING.md): branches, pull requests, versions, image tags.
- The [wiki](https://github.com/Sythelux/ActivityPlus/wiki): [How It Works](https://github.com/Sythelux/ActivityPlus/wiki/How-It-Works) for what each feature is built on, [Contributing](https://github.com/Sythelux/ActivityPlus/wiki/Contributing) for the scripts and the order to run checks in.

## Rules that are not written down elsewhere

- Use `bun run <script>`. Plain `bun build` is bun's bundler, not this project's build.
- No em dashes or en dashes anywhere: code, comments, docs, commit messages. `bun run lint:dashes` and the pre-commit hook enforce it for files.
- The product is Activity+. Say "Lists" and "Groups". Describe the look as "the 2013 design" and never name the network it recreates or its products.
- Commit messages are scoped: `<scope>: <Description>`, imperative, capitalized, no trailing period. When an agent wrote the change, add a `Co-Authored-By:` trailer naming the tool and model.
- Bugs and tasks go to [GitHub Issues](https://github.com/Sythelux/ActivityPlus/issues). Documentation goes to the wiki, not into new Markdown files here.
- Features greyed as coming soon are listed in `COMING_SOON_PATHS` in `src/lib/constants.ts`.
- README and wiki art is rendered from `.github/art/`; the wiki screenshots come from `.github/art/screenshots/shoot.mjs`. Re-render instead of editing images.

## Local maintainer notes

If a `.private/` folder exists in this checkout, read `.private/AGENTS.md` after this file and follow it. It is a separate, unpublished workspace: never copy anything from it into this repository.
