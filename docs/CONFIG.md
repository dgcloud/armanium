# Configuration reference

Two JSON files configure the client at run time. Neither needs a rebuild.

- `app.config.json`: every key is listed below.
- `forms.config.json`: the property groups of the Properties tab. Its top-level keys are listed at the end; the details are in `client-next/README.md`, "Properties and forms configuration".

The rules for both files are in code: `parseConfig` in `client-next/src/core/config/config.ts` and
`parseFormsConfig` in `client-next/src/core/forms/formsConfig.ts`. How to customise a fork: [FORK-GUIDE.md](FORK-GUIDE.md).

General rules for `app.config.json`:

- Every key is optional. A missing key gets its default, with no warning.
- A key that is present but unusable gets its default, with a `console.warn` in the browser. Other keys are not affected.
- A key the client does not know is ignored without a warning.
- Names are case-sensitive. Strings are trimmed where noted.

## General

| Key | Type | Default | Allowed values | What it does | Example |
|-----|------|---------|----------------|--------------|---------|
| `appName` | string | `"Armanium"` | A non-empty string (trimmed) | Name in the header, the login heading and the browser tab title (`<page> – <appName>`) | `"appName": "Archive"` |
| `logoText` | string | `"A"` | A non-empty string (trimmed) | Text in the logo box in the header and on the login page, when `logoUrl` is not set | `"logoText": "AR"` |
| `logoUrl` | string or `null` | `null` | A non-empty string (trimmed), or `null` | Image in the logo box, instead of `logoText`. Relative to the app base path, or absolute. The URL is not checked. | `"logoUrl": "logo.svg"` |

## Languages

| Key | Type | Default | Allowed values | What it does | Example |
|-----|------|---------|----------------|--------------|---------|
| `languages` | array of strings | `["en", "sv"]` | `"en"`, `"sv"`. Entries that are not supported, and repeated entries, are dropped with a warning. If nothing valid is left, the default is used. | The languages users can choose, in this order | `"languages": ["sv", "en"]` |
| `defaultLanguage` | string | `"en"`; if `"en"` is not in `languages`, the first of `languages` | One of the configured `languages` | The language used until the user picks one. The user's choice is kept in the browser (`localStorage`), and wins while it is in `languages`. | `"defaultLanguage": "sv"` |

A new language needs a change in core: see [FORK-GUIDE.md](FORK-GUIDE.md).

## Theme

| Key | Type | Default | Allowed values | What it does | Example |
|-----|------|---------|----------------|--------------|---------|
| `theme` | object, string to string | `{}` | Keys are CSS custom property names starting with `--`; values are strings. Any other entry is dropped with a warning. | Sets each property on `<html>`. It overrides the same token in `theme.css` and in the core styles. Token names: [FORK-GUIDE.md](FORK-GUIDE.md), "Theming". | `"theme": { "--header-bg": "#003300" }` |

The value of a token is not checked. An invalid colour is ignored by the browser.

## Search

| Key | Type | Default | Allowed values | What it does | Example |
|-----|------|---------|----------------|--------------|---------|
| `searchFacets` | array of objects | The five built-in facets: `site`, `fileType`, `modified`, `creator`, `tags`, each with `size` 5 | An array, which may be empty (`[]`: no facets). Not an array: the default is used, with a warning. | The facets in the Refine panel of the search page, in this order. An invalid entry is dropped with a warning; the others stay. | `"searchFacets": [{ "type": "creator", "size": 3 }]` |
| `searchFacets[].type` | string | none (required) | `"site"`, `"fileType"`, `"modified"`, `"creator"`, `"tags"` (built in), or `"field"` | Which facet. Each built-in type may be listed once. | `{ "type": "tags" }` |
| `searchFacets[].size` | integer | `5` | A whole number from 1 to 25 | How many values show before "Show more". At most 25 values are fetched. Another value is ignored with a warning. | `{ "type": "site", "size": 10 }` |
| `searchFacets[].field` | string | none | Only for `type: "field"`, where it is required. A property name as the search writes it: letters, digits, `_`, `.`, `-`, with at most one `prefix:` | The indexed property the facet counts and filters on. Also the facet's id (it must be unique). Ignored for built-in types. | `"field": "cm:author"` |
| `searchFacets[].label` | object, language to string | none | Only for `type: "field"`, where it is required: at least one of `en`, `sv` with a non-empty text. Other languages and empty texts are dropped. | The facet's heading per language. Ignored for built-in types. | `"label": { "en": "Author", "sv": "Författare" }` |

A field facet in full:

```json
{ "type": "field", "field": "cm:author", "label": { "en": "Author", "sv": "Författare" }, "size": 10 }
```

## Forms

| Key | Type | Default | Allowed values | What it does | Example |
|-----|------|---------|----------------|--------------|---------|
| `formsConfig` | string | `"forms.config.json"` | A path to a `.json` file, relative to the app base. Letters, digits, `_`, `-`, with `.` or `/` between parts, ending in `.json`. A URL, an absolute path or `..` is refused with a warning. | The forms config file to load after this one | `"formsConfig": "forms.config.sample.json"` |

## Features

| Key | Type | Default | Allowed values | What it does | Example |
|-----|------|---------|----------------|--------------|---------|
| `onlineEdit` | object | `{ "enabled": false }` | An object with a boolean `enabled`. Anything else (also `{}`) is refused with a warning. | Online editing with the repository's OnlyOffice plugin. | `"onlineEdit": { "enabled": true }` |
| `onlineEdit.enabled` | boolean | `false` | `true`, `false` | On: Edit online, Convert format, Download as and Create > Document, Spreadsheet, Presentation, PDF form are offered when the plugin knows the format. Off: the plugin is never called. The plugin itself is installed in the repository, not by the client. | `"enabled": true` |
| `sites` | object | `{ "createGroup": "GROUP_ALFRESCO_ADMINISTRATORS" }` | An object. `{}` keeps the default. Anything else is refused with a warning. | Site administration settings | `"sites": { "createGroup": "GROUP_SITE_CREATORS" }` |
| `sites.createGroup` | string or `null` | `"GROUP_ALFRESCO_ADMINISTRATORS"` | A group id; `GROUP_` is added when left out. `""`, blank or `null`: nobody gets Create site. Another type: refused with a warning. | The members of this group are offered **Create site**. A repository administrator is offered it too, unless the value is empty or `null`. The repository itself lets anyone create a site; this is the client's choice. | `"createGroup": "site_creators"` |
| `roots` | object | `{ "sharedFiles": true, "myFiles": true }` | An object. Anything else is refused with a warning. | The **Shared Files** and **My Files** rows above the sites list | `"roots": { "myFiles": false }` |
| `roots.sharedFiles` | boolean | `true` | `true`, `false`. Another type: the default, with a warning. | The repository's Shared folder: browse, search scope, destination of Copy, Move and Restore. Off: it is never requested. | `"sharedFiles": false` |
| `roots.myFiles` | boolean | `true` | `true`, `false`. Another type: the default, with a warning. | The user's home folder, used like `sharedFiles` | `"myFiles": false` |

## Login

| Key | Type | Default | Allowed values | What it does | Example |
|-----|------|---------|----------------|--------------|---------|
| `auth` | object | `{ "type": "basic" }` | `{ "type": "basic" }` or `{ "type": "oidc", "oidc": { ... } }`. Anything else, or an unusable `oidc` block, is refused with a warning and password login is used. | How users sign in | `"auth": { "type": "basic" }` |
| `auth.type` | string | `"basic"` | `"basic"`, `"oidc"` | `basic`: the username and password form. `oidc`: one button, **Sign in with single sign-on**, and no password form. | `"type": "oidc"` |
| `auth.oidc.issuer` | string | none (required for `oidc`) | An `https` URL. `http` only for `localhost` and `127.0.0.1`. Write it without a trailing slash, exactly as the provider and the repository know it. | The provider's issuer. The client reads `<issuer>/.well-known/openid-configuration`. | `"issuer": "https://idp.example.com/realms/acme"` |
| `auth.oidc.clientId` | string | none (required for `oidc`) | A non-empty string (trimmed) | The id of the client (a public client, no secret) registered with the provider | `"clientId": "my-client-id"` |
| `auth.oidc.scope` | string | `"openid profile email"` | A non-empty string (trimmed). Another value: the default, with a warning. | The scopes requested at sign-in | `"scope": "openid profile email"` |
| `auth.oidc.logout` | string | `"local"` | `"local"`, `"idp"`. Another value: the default, with a warning. | `local`: logout ends the Alfresco session only. `idp`: it ends the provider's session too. | `"logout": "idp"` |

If `issuer` or `clientId` is missing or invalid, the whole `auth` block is refused and password login is used.
The flow, the provider setup and the repository setup are in `client-next/README.md`, "Login with OpenID Connect".

OpenID Connect in full:

```json
{
  "auth": {
    "type": "oidc",
    "oidc": {
      "issuer": "https://idp.example.com/realms/acme",
      "clientId": "my-client-id",
      "scope": "openid profile email",
      "logout": "local"
    }
  }
}
```

## Complete example

This is the shipped `client-next/public/app.config.json`. It lists the defaults, except for `auth`, which is left out (password login).

```json
{
  "appName": "Armanium",
  "logoText": "A",
  "logoUrl": null,
  "languages": ["en", "sv"],
  "defaultLanguage": "en",
  "theme": {},
  "searchFacets": [
    { "type": "site" },
    { "type": "fileType" },
    { "type": "modified" },
    { "type": "creator" },
    { "type": "tags" }
  ],
  "formsConfig": "forms.config.json",
  "sites": { "createGroup": "GROUP_ALFRESCO_ADMINISTRATORS" },
  "roots": { "sharedFiles": true, "myFiles": true },
  "onlineEdit": { "enabled": false }
}
```

The local stack's `docker/client/app.config.json` differs in two keys: `formsConfig` is `"forms.config.sample.json"` and `onlineEdit.enabled` is `true`.

## forms.config.json

The forms config sets which properties the Properties tab shows, in which groups, with which labels and checks,
and which aspects users may add. A group shows for a node whose type or aspect is in its `appliesTo`.
Types and aspects of your own content model that no group names get an automatic group.

| Key | Type | Default | What it does |
|-----|------|---------|--------------|
| `groups` | array of groups | One group `general` for `cm:content` and `cm:folder` with `cm:name`, `cm:title` and `cm:description` (textarea) | The groups, in this order. A group needs `id`, a non-empty `appliesTo` (prefixed type or aspect names) and `properties` (an array). A group that lacks one is dropped with a warning. `[]` means no configured groups. |
| `hidden` | array of strings | `[]` | Properties (prefixed names) that are never shown |
| `autoGroups.excludePrefixes` | array of strings | The repository's own namespaces (`sys`, `cm`, `app`, `rn`, `exif`, `audio`, `webdav`, `usr`, `st`, `smf`, `fm`, `imap`, `ver2`, `bpm`, `rule`, `dl`, `lnk`, `ia`, `blg`, `trx`, `srft`, `qshare`, `emailserver`, `act`, `cmis`, `cmisext`) | Namespace prefixes that get no automatic group |
| `aspects.addable` | array of strings | `[]` | Aspects users may add and remove with **Manage aspects**. `[]` hides the action. |

A property entry in a group has `name` (required), `label`, `readOnly`, `widget` (`textarea`), `options`,
`pattern`, `patternMessage`, `min`, `max`, `minLength`, `maxLength` and `validator` (`email` or `digits`).
All keys, the way groups are resolved and the validation are in `client-next/README.md`,
section "Properties and forms configuration". A file that uses every key is `client-next/public/forms.config.sample.json`.

Validation is as for `app.config.json`: a missing key gets its default; an invalid entry is dropped with
a `console.warn` (`forms config: ignoring "<path>" (<reason>)`); nothing throws.

## How the files are loaded

At start, before the first screen is drawn (`loadConfig` in `client-next/src/core/config/config.ts`, called from `client-next/src/main.tsx`):

1. The client fetches `app.config.json` from the app base path, with `cache: 'no-cache'` (the browser asks the server whether the file changed).
2. The answer is validated field by field (`parseConfig`). Then the theme is applied to `<html>` and the browser tab title is set to `appName`.
3. The client fetches the file named by `formsConfig` the same way and validates it (`parseFormsConfig`).
4. The app is drawn.

The files are read once per page load. Reload the page after a change.

| Situation | What happens |
|-----------|--------------|
| `app.config.json` cannot be fetched (network error), is not valid JSON, or the server answers with an error status | `console.warn`; all defaults are used. The app still starts. |
| `app.config.json` is JSON but not an object | `console.warn`; all defaults are used |
| A key is invalid | `console.warn` naming the key; that key gets its default; the others are used |
| A key is missing | Its default, without a warning |
| The forms config file is missing, cannot be read, or is not valid JSON | `console.warn`; the built-in forms config is used (it equals the shipped `forms.config.json`) |
| The forms config is JSON but not an object | `console.warn`; the built-in forms config is used |
| An entry of the forms config is invalid | `console.warn`; the entry is dropped; the rest is used |

Warnings are written to the browser console only. The app shows nothing about them.

In the container, nginx answers a path it has no file for with `index.html` (the single-page-app fallback in `nginx.conf.template`).
A missing config file therefore comes back as HTML, which is not JSON, so it is handled as "not valid JSON" above.

## How the files are mounted

The image serves `/usr/share/nginx/html`. It contains the shipped defaults from `client-next/public/`:
`app.config.json`, `forms.config.json`, `forms.config.sample.json` and `theme.css`.
Mount your files read-only over them, or add files next to them:

| Mount over | When |
|------------|------|
| `/usr/share/nginx/html/app.config.json` | Always, for your `app.config.json` |
| `/usr/share/nginx/html/forms.config.json` | When `formsConfig` is the default name |
| `/usr/share/nginx/html/<name>.json` | When `formsConfig` names another file (a path with folders needs the folders in the mount path too) |
| `/usr/share/nginx/html/theme.css` | For your `theme.css` |
| `/usr/share/nginx/html/favicon.svg`, `favicon.png` (32 × 32), `apple-touch-icon.png` (180 × 180) | For your own browser tab icon; replace all three |
| `/usr/share/nginx/html/<logo file>` | For `logoUrl` |

```yaml
volumes:
  - ./deploy/app.config.json:/usr/share/nginx/html/app.config.json:ro
  - ./deploy/forms.config.json:/usr/share/nginx/html/forms.config.json:ro
```

nginx sends `Cache-Control: no-cache` for `/app.config.json`, `/forms.config.json` and `/theme.css`.
A forms config with another name has no such header, but the client asks the server whether it changed on every load.

When the app is served under a sub-path (`BASE_PATH`, for example `/client/`), all these files are fetched from under that path.
The mount paths do not change.
