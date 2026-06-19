// Empeo Requestly — service worker.
// Single source of truth for translating stored state into declarativeNetRequest
// dynamic rules. The popup only writes storage; all rule logic lives here.

const TARGET = { scheme: "http", host: "localhost", port: "3000" };
const RESOURCE_TYPES = ["script", "stylesheet", "sub_frame", "xmlhttprequest"];

const DEFAULT_STATE = { globalEnabled: true, modules: [] };

async function getState() {
  const stored = await chrome.storage.local.get(DEFAULT_STATE);
  return { globalEnabled: stored.globalEnabled, modules: stored.modules ?? [] };
}

function buildRule(module) {
  return {
    id: module.id,
    priority: 1,
    action: {
      type: "redirect",
      redirect: { transform: { ...TARGET } },
    },
    condition: {
      urlFilter: module.path,
      resourceTypes: RESOURCE_TYPES,
    },
  };
}

// Rebuild the whole dynamic rule set from storage. Remove-then-add is atomic, so a
// rebuild never leaves a stale rule behind.
async function syncRules() {
  const { globalEnabled, modules } = await getState();

  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = existing.map((r) => r.id);

  const addRules = globalEnabled
    ? modules.filter((m) => m.enabled && m.path).map(buildRule)
    : [];

  try {
    await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules });
  } catch (err) {
    // An invalid urlFilter rejects the whole batch; stored state is untouched so the
    // user can fix the offending entry. Surface it in the service-worker console.
    console.error("[Empeo Requestly] failed to update dynamic rules:", err);
  }
}

chrome.runtime.onInstalled.addListener(syncRules);
chrome.runtime.onStartup.addListener(syncRules);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if ("modules" in changes || "globalEnabled" in changes) syncRules();
});
