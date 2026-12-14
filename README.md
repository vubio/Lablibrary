# Lab Library

A browser-based research inventory and experiment checkout at **https://vubio.github.io/Lablibrary/**.

## What it does

- One shared schema for cell lines, antibodies, probes, chemicals, and custom categories.
- Category-aware field ordering and a clickable ▾ picker beside every detail field. The menu offers all distinct previously used values (not just the first 15), prioritizes values from the selected category, includes alternatives from other categories, supports typing to filter, and works with arrow keys. New values remain free-form.
- Click-to-edit table cells, custom fields, versioning by case-insensitive item name, and collapsed histories.
- **Gone / used up** status on each individual material version: reversible checkbox in All materials and item editor, faded appearance in the library/checkout, retained history and saved checkouts. A newly duplicated version starts available. JSON and CSV exports preserve the status.
- Experiment checkout defaults to the newest version, with independent checkboxes for selecting additional or older versions of the same material. The main item checkbox clears all its selected versions when unchecked.
- **Save as new** always creates a separate named experiment record; **Update opened** explicitly overwrites only the currently open saved experiment. Open, update, or delete saved plans without affecting inventory rows.
- Remove a single material version directly in the lab-note preview via × beside its drag handle, without unchecking it in the picker; the control is excluded from clipboard output and updates only the working checkout until explicitly saved.
- Filter checkout items instantly using category chips or the same category sidebar as the library. The picker offers Edit and + Version buttons for each item, plus individual Edit controls for earlier versions, using the existing library dialog.
- Compare materials with multiple versions directly from the checkout picker. A compact popup shows every version but only fields whose saved values differ, using dates only to identify versions.
- Click any **All materials** column heading to sort ascending/descending (including categories, numbers, and dates). Search/filter and expand items without losing the chosen sort. **Copy current view** exports the table in its displayed order, including expanded version rows, as plain TSV plus simple 11-point HTML; the Actions column is excluded.
- Rename any custom database column by clicking the small pencil next to its heading. Only the display label changes: the underlying stable ID, all existing values, checkouts, and category-specific ordering remain intact. Concurrent conflicting renames are detected during GitHub sync.
- Category-grouped lab-note tables, per-category remembered column choices, drag-to-order rows/tables, and smaller (9 pt) rich-text clipboard tables for OneNote.
- CSV/TSV import, CSV export, and complete JSON backups.
- **Download Excel (.xlsx) by category** exports the entire current inventory locally in the browser: one worksheet per populated category, including all historical versions, only columns with at least one entered value in that category, and bold headers with otherwise plain-text cells. Category is represented by its worksheet name; empty categories are omitted. Long IDs, dates, and values beginning with `=` are kept as literal text. No external Excel library or data upload is needed.
- GitHub API persistence for cross-device use, with browser-local drafts and safe detection of simultaneous conflicting edits.

## One-time deployment

1. In the GitHub repository, open **Settings → Pages**.
2. Under *Build and deployment*, choose **GitHub Actions** as the source.
3. Open **Actions → Deploy Lab Library to GitHub Pages** and run the workflow if it has not run automatically.
4. Visit `https://vubio.github.io/Lablibrary/`.

### Direct GitHub database

All inventory records, category preferences, and saved experiment checkout plans are saved in `data/library.json` on the `main` branch. The browser reads the latest file directly from the GitHub API; it does **not** use a third-party database. The repository is public, so **all records committed here are public**, including notes and storage locations. Never store secrets, patient data, confidential protocols, or unpublished sensitive work in it.

The website and committed library records are readable from any computer with internet access. **Edits made without GitHub connection are only saved to that browser**, not published to the shared repository. To enable cross-device saving, open **GitHub sync settings** inside the app and enter a [fine-grained personal access token](https://github.com/settings/personal-access-tokens/new) with access only to `vubio/Lablibrary` and **Contents: Read and write**. By default, tokens are retained in *sessionStorage* for the current browser tab session. On a trusted personal computer, checking **Remember on this device** additionally saves the token in that browser's local storage, so the site can reconnect after restarting Chrome. **Never enable this on a shared computer:** browser-stored tokens can be accessed by scripts running on the site or someone with access to that browser profile. The **Forget token** button clears both storage locations. Tokens are never committed to GitHub. Do not put them in source code or database fields. Reconnect if the token expires, is revoked, or the browser's site data is cleared.

Edits are immediately backed up in this browser and uploaded after a short debounce when authenticated. A GitHub write token must be supplied separately to each browser where edits will be made; the trusted-device option reduces repeated entry on that browser only. Saved checkouts preserve all selected inventory versions (including multiple versions of one material), category and row ordering, and visible-column choices; temporary preview cell edits and rich-text formatting are not preserved when reopening a saved plan. Simultaneous non-overlapping edits can merge. Conflicting edits to the same row are stopped so nothing is silently overwritten; export a JSON backup and reconcile them before continuing.

## Development

The project uses plain HTML, CSS and JavaScript modules—no build step or package installation. For local development, serve the directory with any static HTTP server and open `index.html` (ES modules require HTTP, not a local `file://` URL).

The JSON format is versioned (`schemaVersion: 1`) and keeps item data separate from checkout presentation preferences. `enteredAt` is immutable when an existing record is edited; a copied version gets a new timestamp and ID.
