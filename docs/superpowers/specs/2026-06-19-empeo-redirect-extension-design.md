# Empeo Redirect Extension — Design

**Date:** 2026-06-19
**Status:** Approved (brainstorming complete)

## Purpose

A minimal Chrome (Manifest V3) extension that redirects Module Federation module
files from their deployed host (dev/uat/prod) to a local dev server — for several
modules **at the same time**, each with its own on/off toggle.

This replaces the manual, one-rule-at-a-time workflow in Requestly. The extension
does **one thing only**: host redirect. No header editing, no response mocking, no
scripting, no other Requestly features.

## Scope

In scope:
- A popup UI listing redirect entries, each toggleable independently.
- Add / remove entries through the UI; entries persist in `chrome.storage.local`.
- A single global on/off switch that disables all redirects without deleting the list.
- Redirect that changes only the **host** (and port), preserving the original path.

Out of scope (explicitly not built):
- Per-module port configuration (all modules share one fixed port).
- Header modification, response mocking, script injection, throttling, sessions.
- Publishing to the Chrome Web Store (loaded unpacked for team use).

## Fixed Decisions

| Decision | Value |
|---|---|
| Browser / manifest | Chrome, Manifest V3 |
| Redirect mechanism | `declarativeNetRequest` (DNR) dynamic rules + `redirect.transform` |
| Target scheme | `http` |
| Target host | `localhost` |
| Target port | `3000` (fixed; changing it means editing source) |
| Path handling | original path preserved by `transform` (only host/port change) |
| Module list source | user-managed via popup UI, stored in `chrome.storage.local` |
| Match style | host-agnostic substring match on the path (like Requestly "Contains") |

## Architecture

Load-unpacked MV3 extension. Files:

```
empeo-redirect-extension/
├── manifest.json
├── popup.html        # toolbar popup markup
├── popup.css         # popup styling
├── popup.js          # popup UI logic (read/write storage)
├── background.js     # service worker: storage → DNR rules
└── icons/            # toolbar icons (16/48/128)
```

### Components

**popup (popup.html + popup.css + popup.js)**
- What it does: renders the entry list, handles add/remove/toggle and the global switch.
- How it's used: opened from the toolbar icon.
- Depends on: `chrome.storage.local` only. It never touches DNR directly — it only
  reads and writes storage. This keeps the UI and the rule engine decoupled.

**background.js (service worker)**
- What it does: the single source of truth for translating storage state into DNR
  dynamic rules. On startup and on every `chrome.storage.onChanged`, it rebuilds the
  full rule set.
- How it's used: runs in the background; no direct user interaction.
- Depends on: `chrome.storage.local`, `chrome.declarativeNetRequest`.

### Data model (`chrome.storage.local`)

```js
{
  globalEnabled: true,
  modules: [
    { id: 1, path: "empeo-learn/main.js",   enabled: true  },
    { id: 2, path: "empeo-payroll/main.js", enabled: false }
  ]
}
```

- `id`: unique positive integer, reused as the DNR rule id. Assigned as
  `max(existing ids) + 1` on add so ids never collide with live rules.
- `path`: the substring the user typed (e.g. `empeo-learn/main.js`). Used directly
  as the DNR `urlFilter`.
- `enabled`: per-entry toggle.

### Data flow

```
popup.js  --writes-->  chrome.storage.local  --onChanged-->  background.js
                                                                  |
                                                       rebuild dynamic rules
                                                                  v
                                              chrome.declarativeNetRequest
```

The popup is intentionally "dumb": it mutates storage and nothing else. All rule
logic lives in one place (`background.js`), so the rule set can never drift from the
stored state.

### Rule generation (background.js)

On startup and on each storage change:

1. Read `getDynamicRules()`, collect all existing rule ids.
2. Build the desired rule set: if `globalEnabled`, one rule per `enabled` module;
   otherwise an empty set.
3. Call `updateDynamicRules({ removeRuleIds: <all existing ids>, addRules: <desired> })`
   in a single call (remove-then-add is atomic), so a rebuild never leaves a stale rule.

Each rule:

```js
{
  id: module.id,
  priority: 1,
  action: {
    type: "redirect",
    redirect: { transform: { scheme: "http", host: "localhost", port: "3000" } }
  },
  condition: {
    urlFilter: module.path,                                  // e.g. "empeo-learn/main.js"
    resourceTypes: ["script", "stylesheet", "sub_frame", "xmlhttprequest"]
  }
}
```

`transform` rewrites only scheme/host/port; the original path and query are kept,
so `https://uat.example.com/empeo-learn/main.js` →
`http://localhost:3000/empeo-learn/main.js`. Matching is host-agnostic, so the same
entry works against dev, uat, and prod hosts.

### Permissions (manifest.json)

```json
{
  "manifest_version": 3,
  "permissions": ["declarativeNetRequest", "storage"],
  "host_permissions": ["<all_urls>"],
  "background": { "service_worker": "background.js" },
  "action": { "default_popup": "popup.html" }
}
```

`<all_urls>` host permission is required because DNR `redirect` actions need host
access for the matched request. Acceptable for a personal/team dev tool loaded unpacked.

## Error handling & edge cases

- **Empty / whitespace path on Add** → ignored (no entry created); input is trimmed.
- **Duplicate path** → ignored (no duplicate entry); existing entry left as-is.
- **Global off** → all dynamic rules removed; list preserved in storage.
- **DNR id reuse** → ids assigned monotonically (`max+1`) and rebuild removes all
  existing ids first, so add/remove churn cannot orphan or collide rule ids.
- **`updateDynamicRules` rejects** (e.g. invalid filter) → log to the service-worker
  console; the stored list is unaffected so the user can correct the entry.

## Testing

Manual verification (no automated harness for an unpacked dev tool):
1. Load unpacked, add `empeo-learn/main.js`, toggle ON, start a local server on :3000.
2. Open a deployed page that loads that module; confirm in DevTools Network that the
   request is served from `http://localhost:3000/...`.
3. Toggle OFF → request returns to the deployed host. Toggle global OFF → all entries
   stop redirecting. Re-toggle → they resume.
4. Add a second module; confirm both redirect simultaneously and toggle independently.
