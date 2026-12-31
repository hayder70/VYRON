# VYRON Marketplace

## What exists now (1.18.0): local, offline, no account

| Part | Where |
|---|---|
| Official catalog (ships inside the program) | `src/market/catalog.ts` |
| Install, update, turn off, restore, uninstall, dependencies | `src/market/manager.ts` |
| Publisher signatures (ECDSA P-256) | `src/market/sign.ts` |
| Package format and checks | `src/studio/packageFile.ts`, `src/studio/format.ts` |
| Window | `src/market/Market.tsx` |

**Trust.** A package holds data only, never code. Every field is checked and copied; a SHA-256 catches damage; a signature, when present, must fit, and an update to a signed package must come from the same key. A key is **not** a verified identity. Permissions are shown before installing, and previews of packages that are not installed use made-up readings.

**Not built, because it needs a server:** public ratings and reviews, "popular" lists, helpfulness votes, reporting, creator feedback, uploading, and malware scanning. Ratings are not imitated: the program keeps only a private note on this computer.

## A later online store, cheapest first

1. **Static index.** A JSON index and the `.vyronpkg` files in a public GitHub repository. Creators publish by pull request; a check in CI runs the same `check` / `read` code, a person reviews, and the index is signed with a project key kept offline. Updates and "new" come from the index. Cost: none.
2. **Client source.** The window reads a `Listing[]`. A remote source returns the same shape, so only a loader is added. It must be **off until the person turns it on**, say what address it contacts, and send nothing else. Installed items keep working offline. This changes the project's network rule and needs the owner's decision first.
3. **Reviews and reporting.** Only then, a small service: an account only for publishing and reviewing (never for using VYRON), one review per account per package, rate limits, a report queue with human moderation, and no rating shown below a minimum number of reviews.
4. **Scanning.** Packages with no code need schema checks more than antivirus. If packages ever carry other files, scan them in the publishing pipeline before they enter the index.

## Limits

Package 4 MB, 30 widgets, 2 screenshots, 10 dependencies; two earlier versions kept per installed package. Storage is the browser engine's local storage, so very many large packages can fill it; installing then refuses and changes nothing.
