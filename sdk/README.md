# VYRON SDK

For people who make widgets and themes. Nothing here needs an account or a network connection.

| What | Where |
|---|---|
| Widget API | [docs/STUDIO-API.md](../docs/STUDIO-API.md) |
| Starting points | [templates/](templates) |
| Check a file | `node sdk/vyron-validate.mjs my-widget.json my-package.vyronpkg` |
| Packages and the Marketplace | [docs/MARKETPLACE.md](../docs/MARKETPLACE.md) |

## Theme API

A theme travels in a package of kind `theme` (Studio → Themes → Export). It is a name, a `theme` object and optional `panel` colours.
The accepted settings and their ranges are the `RULES` table in [`src/studio/themeStore.ts`](../src/studio/themeStore.ts); anything else is dropped on import.

## Plugins

VYRON has no code plugins, on purpose: an add-on cannot run a program, read a file or open a web address. A widget asks only for the permissions listed in the Widget API.

## Versions

- **Formats** (`vyron.widget`, `vyron.package`, `vyron.workspace`, `vyron.backup`, `vyron.language`) carry a whole number. It changes only when an older program could not read the file; a newer number is refused, never guessed at.
- **Packages** use `major.minor.patch`: patch for fixes, minor for additions, major when something a person relied on changes. Keep the same `id` to publish an update, and sign it with the same key.

## Compatibility

| Feature | Needs VYRON |
|---|---|
| `vyron.widget` 1, `vyron.package` 1 | 1.17.0 |
| Package kind `desktop`, signatures | 1.18.0 |
| `vyron.workspace`, `vyron.backup`, `vyron.language` 1 | 1.19.0 |
