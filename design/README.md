# Armanium – UI design

Design reference for the client. Source of truth for layout and behaviour until the
real components exist. Live, clickable canvas (Claude Design):
https://claude.ai/code/artifact/eb601aa3-00ca-4d75-92ed-11e8de7c4678

The `*.dc.html` files are design mockups, **not production code**. Markup and inline
styles show layout and tokens; the sample data and interaction logic live in the
`<script type="text/x-dc">` block (`renderVals()`). Names, numbers and documents are
invented sample data.

## Terminology (UI label → Alfresco concept)

| Swedish UI      | English UI        | Alfresco                         |
|-----------------|-------------------|----------------------------------|
| Samarbetsytor   | Sites             | Sites (`SitesApi`)               |
| Mappar          | Folders           | documentLibrary tree (`NodesApi`)|
| Favoriter       | Favourites        | `FavoritesApi`                   |
| Egenskaper      | Properties        | node properties / aspects        |
| Versioner       | Versions          | `VersionsApi`                    |
| Kommentarer     | Comments          | `CommentsApi`                    |
| Papperskorg     | Trashcan          | deleted nodes (`TrashcanApi`)    |
| Behörigheter    | Permissions       | node `permissions` (`locallySet`, `inherited`, `isInheritanceEnabled`) |
| Satta på det här objektet / Ärvda | Set on this item / Inherited | `locallySet` / `inherited` |
| Alla            | Everyone          | `GROUP_EVERYONE`                 |
| Regler          | Rules             | folder rules (rule web scripts; aspects `rule:rules`, `rule:ignoreInheritedRules`) |
| Ärv regler från överordnade mappar | Inherit rules from parent folders | absence of `rule:ignoreInheritedRules` |
| Utcheckad       | Checked out/locked| lock / working copy              |
| Huvud-/delversion | Major/minor     | `majorVersion` on upload         |

## Views (files)

| File | View |
|------|------|
| `Main.dc.html` | Desktop browse: header, left nav panel, folder/document list, right document panel |
| `Dokumentvy.dc.html` | Desktop document view: preview + right panel (Versions, Properties, Permissions, Activity) |
| `Sokresultat.dc.html` | Desktop search results across all sites, facets left, selected hit right |
| `MobilBladdra.dc.html` | Mobile browse (390px): drawer nav, list/grid, upload FAB + sheet |
| `MobilDokument.dc.html` | Mobile document: full-screen preview, action bar, info bottom sheet, edit actions in ⋯ menu |
| `MobilSok.dc.html` | Mobile search: scope chips, filter sheet, hit cards |
| `canvas.json` | Canvas layout index (only needed to reopen in Claude Design) |

## Layout – desktop

- **Login**: a centred card with logo, app name and the username and password form; with single sign-on (`auth.type: "oidc"`)
  the form is replaced by one button, *Logga in med SSO* / *Sign in with single sign-on*, and errors from the provider show in
  the same alert.
- **Header** (62px, accent bg): logo, site name + id + description, global search
  (→ search results), a small **⌘K** button (*Kommandon*, Ctrl K off macOS) opening the command palette, the language
  (none for one configured language, SV/EN side by side for two, a dropdown of the languages' own names for more),
  user, logout. The scope list beside the search field offers *Alla samarbetsytor* and, inside
  a site or inside *Delade filer* or *Mina filer*, that one (on the search page: the one searched); the mobile chips offer the same.
  *Alla samarbetsytor* never includes the two folders. On the results page the line next to the count says *i Delade filer* /
  *i Mina filer*, the Site facet is hidden as for a site, a hit shows the root's name and the folders below it, and *Plats* in a
  folder's details reads e.g. *Delade filer / Policies*.
- **Search Refine panel**: quick filters, then *Kategorier* (open when the search has a category, the path to it expanded and
  it marked current; picking another lists its items like moving between folders) with *Inkludera underkategorier* (checked by
  default) under the tree, then the facets. The active category is a chip *Kategori: <namn>* with the full path as tooltip;
  the heading reads e.g. *5 träffar i kategorin General / Regions*. Same in the mobile Filter sheet. Not in the mockups.
- **Left panel** (nav + filter): first two rows **Delade filer** and **Mina filer** (the repository's Shared folder and the
  user's home folder; no heading and no pin, styled and marked current like a site row; each is left out when switched off in
  the config or not readable; inside one of them no site is current, Mappar shows its tree and Filter searches it, titled
  *Sök i Delade filer* / *Sök i Mina filer*), then the
  sections Samarbetsytor, Mappar (tree), Favoriter
  (collapsible), Filter (free text, quick filters *Mina dokument / Ändrade senaste veckan /
  Utcheckade*, a *Tagg* field with suggestions and *Hitta taggade*, and *Kategorier*, a disclosure closed by default with
  the category tree whose categories open the search for them), and last **Papperskorg** (Trashcan): one sentence
  that deleted documents and folders are kept and can be restored, and the link *Visa papperskorgen*
  to the trashcan page. Also in the mobile drawer. No count.
  The *Samarbetsytor* heading has a small plus icon, **Skapa samarbetsyta** (tooltip and name), for those who may create sites
  (also in the mobile drawer): a dialog with Namn, Kortnamn (suggested from the name, permanent, a-z, 0-9 and dashes),
  Beskrivning and radios **Synlighet** Offentlig / Privat (Privat chosen), each with a line of what it means.
- **Site page heading**: the site title, a pen (*Redigera information om samarbetsytan*: Namn, Beskrivning, Synlighet radios) and,
  for a site manager, a people icon, **Hantera medlemmar**: a large dialog *Medlemmar i "<site>"* with two lists, Användare (name,
  e-mail) and Grupper, each row a role select (saves at once) and a remove button, Visa fler and a filter over what is loaded, an
  explanation that people who are members only through a group are not listed, and *Lägg till person eller grupp* (a second
  dialog: search, role). Changing or removing oneself asks first.
- **Main**: breadcrumb, toolbar (*Skapa* menu, *Ladda upp*, sort, folder list/compact, document list/grid/large preview), folder cards,
  document table (checkbox, type chip, name + title, modified/by, version, size, ⋯), drop zone.
  When ≥1 row is checked the toolbar becomes a dark selection bar (download, copy, move, delete, clear).
  The third view (*Stor förhandsvisning*, expand-frame icon) shows one document at a time: the `imgpreview` image,
  centred and fully visible (never enlarged) on a dark rounded panel (`--stage-bg`) across the section's width,
  height `min(60vh, 720px)` (60vh on mobile); a round ‹ and › at the middle of the panel's left and right edges;
  below it one row with the name in bold, the badges beside it and the title muted under them on the left, "2 / 7" in
  muted monospace and the ⋯ menu on the right. Previous and Next follow `?sel=` like the other views; Next on the last loaded document loads
  the next page. After the shown document is deleted or moved away, the one in its place is shown and selected. No
  checkboxes on documents in this view; the Folders section above is unchanged.
  The Folders section has its own two-button switch left of the document one (*Mappvy*: list icon, and a compact icon of
  three stacked bars), saved per browser. *Kompakta mappar* (default) are the cards above. *Mapplista* is a table in the
  document table's style: checkbox, folder icon, name (title under it), modified (by under it), ⋯; the current and
  checked rows are shaded as in the document table, a very long name is cut with an ellipsis. On mobile there is no
  switch: folders are always the one-column cards.
  **Configured columns and status indicators** (`listings` in the app config, per view): in the document table the property
  columns come after Storlek (in the folder list after Ändrad), headed by their label, and the indicators get a column with
  no visible heading right of the type chip (folder icon); a column shows only when a loaded item matches it. On the grid
  cards, the compact folder cards, the large preview's caption and the phone list each column is a muted line
  "Etikett: värde" and the indicators sit beside the badges or the name. An indicator is a 15px icon in its tone's colour
  (label as tooltip and text alternative) or a small chip in the badge style with its label; the icon shape or text
  carries the meaning, not the colour.
- **Right panel** (document functions):
  - One document: header (type, name, size, version, favourite), quick actions
    (Visa, Ladda ner, Ladda ner som zip for a folder, then one **Mer** menu with every other action the user may do, in
    the order of the row menu: Ladda ner som…, Redigera online, Checka ut, Ladda upp ny version, Konvertera format,
    Kopiera till…, Flytta till…, Hantera aspekter…, Ta bort; no Mer when nothing is left), tabs **Egenskaper / Behörigheter / Versioner / Kommentarer** (Properties / Permissions / Versions / Comments; Egenskaper replaces Detaljer).
    Behörigheter: the read tab of `Dokumentvy.dc.html`; with the right to change, a role select and a remove button per
    row, the inheritance checkbox (off asks first) and *Lägg till person eller grupp* (dialog: role, search, suggestions).
    A folder has **Regler** after Behörigheter: the switch *Ärv regler från överordnade mappar* (a sentence without
    the right to change), the folder's own rules (or "Mappen använder reglerna i <mapp>" for a linked folder) and
    *Ärvda* with the folder each comes from as a link; per rule its title, *Inaktiverad*, *Körs när*, *Villkor*,
    *Åtgärder*, subfolders and background. With the right to change permissions: *Ny regel*, and per own rule
    *Redigera*, *Inaktivera*/*Aktivera* and *Ta bort* (asks first). *Ny regel*/*Redigera* open the rule dialog (wide):
    *Titel*, *Beskrivning*, *Körs när* (three checkboxes), *Villkor* (rows with type, *Inte* and parameter fields;
    none means all items), *Åtgärder* (at least one row), *Alternativ*; each row has *Ta bort*, each group *Lägg till*.
    Value lists are combo boxes that filter as you type; folders and categories open their pickers. A site's document
    library, Shared Files and My Files get two tabs, Egenskaper and Regler. Folders in the browse listing get a rules icon (a bolt,
    filled for own rules, with an arrow from above for inherited ones; *Har regler*, *Ärver regler*, *Har egna och
    ärvda regler* as tooltip and text alternative) beside the status indicators. Not in the mockups.
    Properties tab starts with a read-only summary, then **Taggar** and **Kategorier** (chips; a tag chip links to the
    search for that tag, a category chip shows the name and the muted parent path; with the right to change, an ×
    per chip, a *Lägg till tagg* field with suggestions and *Lägg till kategori*, a dialog with the category tree where
    several can be chosen), then the groups from the forms config; view mode and edit mode (form, Spara/Avbryt). Each
    group heading is a disclosure button with a chevron (open by default, closed ones remembered); in edit mode all
    property groups are open. Not in the mockups.
  - Several checked: bulk panel (shared tag/status update, zip download, start workflow).
- **Command palette** (⌘K / Ctrl+K, or the header button): a modal near the top with a text field *Skriv ett kommando eller
  sök* over a list grouped as *Gå till*, *Samarbetsytor* (server matches from 2 characters), *Åtgärder* (the current folder's
  Skapa actions and Ladda upp, the selected item's panel actions as "<åtgärd> – <namn>"), *Övrigt* (language, Logga ut) and
  last *Sök efter ”…”*. The active option has the tint and the 3px accent bar of current items. Not in the mockups.
- Not everything shown at once: extra metadata, version history and comments live in tabs.
- **Trashcan page** (`/trashcan`, heading *Papperskorg*): the user's deleted items, newest first, 50 at a time
  (*Visa fler*): type chip or folder icon, name, original location (path from the site's title; "Den ursprungliga
  mappen finns inte längre" when its folder is gone), deleted date and by whom, size, and a ⋯ menu with
  *Återställ* (not when the folder is gone), *Återställ till…* (the Copy/Move destination picker) and
  *Ta bort permanent* (asks first; cannot be undone). A filter field above the list filters on the name
  among the items loaded so far and says so while more are left. On a phone the rows are stacked: name,
  location, "date · by · size", and the ⋯ menu; at least 44px targets. Not designed in the mockups.

### Resizable / hideable side panels

| Panel | Default | Min | Max |
|-------|---------|-----|-----|
| Left (browse/search) | 264px | 200px | 440px |
| Right (browse/search) | 360px | 280px | 600px |
| Right (document view) | 380px | 280px | 640px |

- 6px drag handle between panel and main with a centred 2×32px grip in `--border-strong` (`role="separator"`,
  keyboard: ←/→ 16px, Shift 48px, Home/End min/max, Enter or double-click resets).
- Hide button in panel header collapses to a 44px rail with a "show" button and vertical label.
- Persist width + open state per user (e.g. localStorage).

## Layout – mobile (< ~768px)

Focus on browsing and viewing; editing is secondary.

- Bottom nav: Bläddra, Sök, Favoriter, Senaste.
- Browse: hamburger → drawer (sites, folder tree, favourites, trashcan, language, logout); quick-filter chips;
  list (≥60px rows) or grid with thumbnails; **Ladda upp** FAB → sheet (Ta foto, Bilder och
  videor, Välj fil, Ny mapp) showing the target folder; upload progress toast.
- Document: dark full-screen preview, page pager, action bar (Ladda ner, Dela, Favorit, Info);
  Info opens bottom sheet (Egenskaper, Versioner – download only, Kommentarer).
  Edit actions in ⋯ menu: Redigera egenskaper, Ladda upp ny version, Visa i mapp, Flytta/kopiera, Ta bort.
- Touch targets ≥ 44px.

## Theme tokens

Accent is the customer-overridable lever; keep everything else as CSS variables too.

```
--bg #eef0f3        --surface #ffffff     --surface-2 #f4f6f9
--header-bg #1565c0 (accent)              --header-text #ffffff
--text #18222f      --muted #5b6573       --faint #9aa4b0 (decor only, fails contrast)
--border #e4e8ee    --primary #1565c0     --primary-soft #e8f1fb   --primary-text #0d47a1
--chip-bg #eef2f7   --chip-text #3a4756   --radius 8–10px
Font: IBM Plex Sans (UI), IBM Plex Mono (ids, versions, mimetypes)
```

File-type chips (text / background): PDF `#b71c1c/#fdecea`, Word `#0d47a1/#e3eefb`,
Excel `#1b5e20/#e6f4e7`, PowerPoint `#9a3d00/#fdeee2`, Image `#5b2fa0/#efe8fa`.
Status "Godkänd" `#1b5e20/#e6f4e7`, locked `#8a4b00/#fff1dc`, search highlight `#fff1b8`.
Status indicator tones (`--indicator-<tone>-text` / `-bg`, text on background, and the text colour alone on every row,
card and page background, 5.7:1 or more): neutral `#3a4756/#eef2f7`, info `#0d47a1/#e3eefb`, success `#1b5e20/#e6f4e7`,
warning `#8a4b00/#fff1dc`, danger `#b71c1c/#fdecea`.

## Accessibility notes (WCAG 2.1)

Real `<button>`/`<a>`/`<input>` + labels throughout, `aria-label` on icon-only buttons,
tabs with `role="tab"`/`aria-selected`, checkboxes as `role="checkbox"`/`aria-checked`,
separators keyboard-operable, text contrast ≥ 4.5:1 (the `--faint` grey is decoration only).
The current document row, the selected search hit and the current site or root carry a 3px `--primary` bar on the
left, the selected list/grid/preview button one at the bottom, besides the `--primary-soft` tint (not colour alone);
in forced colours they, the selected language button and the focused separator get a `Highlight` outline.

## Open points

- Desktop pages are not yet responsive in the mockups; switch to mobile layout below ~768px.
- Favoriter / Senaste views (mobile) not designed.
- Multi-file upload queue, dialogs for Skapa / Flytta till / Dela not designed. The Copy/Move destination picker (not in the
  mockups) has two columns: first *Delade filer* and *Mina filer* (a short list, only those enabled and readable), then the
  *Samarbetsyta* list with its filter; the second column is the folder tree of what is chosen, its first row named as the
  site or root. It starts in the site or root the item is in.
- Configurable forms: the Egenskaper tab groups are where per-installation form config renders.
