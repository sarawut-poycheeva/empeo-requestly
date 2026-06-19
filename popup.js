// Empeo Requestly — popup UI.
// The popup is intentionally "dumb": it only reads and writes chrome.storage.local.
// background.js watches storage and rebuilds the redirect rules.

const DEFAULT_STATE = { globalEnabled: true, modules: [] };

const listEl = document.getElementById("list");
const emptyEl = document.getElementById("empty");
const globalToggle = document.getElementById("globalToggle");
const addForm = document.getElementById("addForm");
const pathInput = document.getElementById("pathInput");

async function getState() {
  const stored = await chrome.storage.local.get(DEFAULT_STATE);
  return { globalEnabled: stored.globalEnabled, modules: stored.modules ?? [] };
}

function saveModules(modules) {
  return chrome.storage.local.set({ modules });
}

function nextId(modules) {
  return modules.reduce((max, m) => Math.max(max, m.id), 0) + 1;
}

function render(state) {
  globalToggle.checked = state.globalEnabled;
  listEl.replaceChildren();

  emptyEl.hidden = state.modules.length > 0;

  for (const module of state.modules) {
    const li = document.createElement("li");
    li.className = "row" + (module.enabled ? "" : " off");

    const label = document.createElement("label");
    label.className = "switch";
    const toggle = document.createElement("input");
    toggle.type = "checkbox";
    toggle.checked = module.enabled;
    toggle.addEventListener("change", () => toggleModule(module.id, toggle.checked));
    const slider = document.createElement("span");
    slider.className = "slider";
    label.append(toggle, slider);

    const path = document.createElement("span");
    path.className = "path";
    path.textContent = module.path;
    path.title = module.path;

    const del = document.createElement("button");
    del.className = "delete";
    del.type = "button";
    del.textContent = "✕";
    del.title = "Remove";
    del.addEventListener("click", () => removeModule(module.id));

    li.append(label, path, del);
    listEl.appendChild(li);
  }
}

async function toggleModule(id, enabled) {
  const { modules } = await getState();
  saveModules(modules.map((m) => (m.id === id ? { ...m, enabled } : m)));
}

async function removeModule(id) {
  const { modules } = await getState();
  saveModules(modules.filter((m) => m.id !== id));
}

async function addModule(path) {
  const { modules } = await getState();
  if (modules.some((m) => m.path === path)) return; // ignore duplicates
  saveModules([...modules, { id: nextId(modules), path, enabled: true }]);
}

globalToggle.addEventListener("change", () => {
  chrome.storage.local.set({ globalEnabled: globalToggle.checked });
});

addForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const path = pathInput.value.trim();
  if (!path) return;
  addModule(path);
  pathInput.value = "";
  pathInput.focus();
});

// Keep the popup in sync if state changes while it is open.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local") getState().then(render);
});

getState().then(render);
