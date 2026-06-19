# Empeo Requestly

A minimal Chrome (Manifest V3) extension that redirects Module Federation module
files from their deployed host (dev/uat/prod) to a local dev server —
**several modules at once**, each with its own on/off toggle.

It does one thing only: host redirect (`https://<any-host>/<path>` →
`http://localhost:3000/<path>`). No header editing, response mocking, or scripting.

## Install (load unpacked)

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select this folder.
4. Pin the **Empeo Requestly** icon to the toolbar.

## Usage

1. Start your local dev server on **port 3000**.
2. Click the toolbar icon to open the popup.
3. Type a module path (e.g. `empeo-learn/main.js`) and click **Add**.
4. Toggle each entry on/off independently. Use the header switch to disable
   everything at once without losing the list.
5. Reload the deployed page — matching requests are served from
   `http://localhost:3000/...`. Confirm in DevTools → Network.

## How it works

- The popup writes the entry list to `chrome.storage.local`.
- `background.js` watches storage and rebuilds `declarativeNetRequest` dynamic
  rules. Each enabled entry becomes one rule that rewrites only the scheme/host/port
  via `redirect.transform`, preserving the original path. Matching is host-agnostic
  (substring match on the path), so the same entry works on dev, uat, and prod.

## Configuration

The target is fixed at `http://localhost:3000`. To change it, edit `TARGET` in
[`background.js`](background.js).

See [`docs/superpowers/specs/`](docs/superpowers/specs) for the full design.
