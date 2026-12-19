import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SUPABASE_URL, SUPABASE_ANON_KEY, ADMIN_PASSWORD } from "./src/js/config.js";
import {
  CLASSES, ROLES, BUFFS, UTILITY, RAID_CDS, TOKENS, specRole, providesAbility,
} from "./src/js/data.js";

const TABLE = "season_plan_rows";
const AUTH_KEY = "season-auth";
const SLOTS = [
  { key: "current", cls: "current_class", spec: "current_spec" },
  { key: "next",    cls: "next_class",    spec: "next_spec" },
  { key: "alt",     cls: "alt_class",     spec: "alt_spec" },
];

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const $ = (s) => document.querySelector(s);
const state = { rows: [], admin: false };

const escapeHtml = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const classColor = (cls) => CLASSES[cls]?.color || "var(--text)";

// ── Auth ──────────────────────────────────────────────────────────────────

function setAdmin(on) {
  state.admin = on;
  sessionStorage.setItem(AUTH_KEY, on ? "admin" : "user");
  document.body.classList.toggle("is-admin", on);
  $("#admin-btn").textContent = on ? "Bearbeiten beenden" : "Bearbeiten";
  $("#mode-label").textContent = on ? "Bearbeitungsmodus" : "";
  renderTable();
}

function installAdminToggle() {
  const dialog = $("#admin-dialog");
  const form = $("#admin-form");
  $("#admin-btn").addEventListener("click", () => {
    if (state.admin) return setAdmin(false);
    form.reset();
    $("#admin-error").textContent = "";
    dialog.showModal();
  });
  $("#admin-cancel").addEventListener("click", () => dialog.close());
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (form.elements.password.value !== ADMIN_PASSWORD) {
      $("#admin-error").textContent = "Falsches Passwort.";
      return;
    }
    dialog.close();
    setAdmin(true);
  });
}

// ── Data ──────────────────────────────────────────────────────────────────

const sortRows = () => state.rows.sort((a, b) => a.position - b.position);

async function load() {
  const { data, error } = await supabase.from(TABLE).select("*").order("position");
  if (error) throw error;
  state.rows = data;
  renderAll();
}

async function patchRow(id, fields) {
  const row = state.rows.find((r) => r.id === id);
  if (row) Object.assign(row, fields);
  sortRows();
  renderAll();
  const { error } = await supabase.from(TABLE).update(fields).eq("id", id);
  if (error) { alert("Speichern fehlgeschlagen: " + error.message); load(); }
}

async function insertRow(fields) {
  const position = (state.rows.at(-1)?.position ?? 0) + 1;
  const { data, error } = await supabase.from(TABLE).insert({ position, ...fields }).select().single();
  if (error) return alert("Anlegen fehlgeschlagen: " + error.message);
  upsertLocal(data);
  renderAll();
  document.querySelector(`tr[data-id="${data.id}"] input[type="text"]`)?.focus();
}

async function deleteRow(id) {
  state.rows = state.rows.filter((r) => r.id !== id);
  renderAll();
  const { error } = await supabase.from(TABLE).delete().eq("id", id);
  if (error) { alert("Löschen fehlgeschlagen: " + error.message); load(); }
}

function upsertLocal(row) {
  const i = state.rows.findIndex((r) => r.id === row.id);
  if (i >= 0) state.rows[i] = row; else state.rows.push(row);
  sortRows();
}

function subscribe() {
  let subscribedOnce = false;
  supabase
    .channel("season-plan-live")
    .on("postgres_changes", { event: "*", schema: "public", table: TABLE }, (payload) => {
      if (payload.eventType === "DELETE") state.rows = state.rows.filter((r) => r.id !== payload.old.id);
      else upsertLocal(payload.new);
      renderAll();
    })
    .subscribe((status) => {
      if (status !== "SUBSCRIBED") return;
      if (subscribedOnce) load();
      subscribedOnce = true;
    });
}

// ── Table ─────────────────────────────────────────────────────────────────

function classSelect(row, slot) {
  const value = row[slot.cls] || "";
  const opts = Object.keys(CLASSES)
    .map((c) => `<option value="${escapeHtml(c)}" style="color:${CLASSES[c].color}" ${c === value ? "selected" : ""}>${escapeHtml(c)}</option>`)
    .join("");
  return `<select data-field="${slot.cls}" style="color:${classColor(value)}"><option value=""></option>${opts}</select>`;
}

function specSelect(row, slot) {
  const cls = row[slot.cls];
  const value = row[slot.spec] || "";
  const specs = cls ? Object.keys(CLASSES[cls]?.specs || {}) : [];
  const opts = specs
    .map((s) => `<option value="${escapeHtml(s)}" ${s === value ? "selected" : ""}>${escapeHtml(s)}</option>`)
    .join("");
  return `<select data-field="${slot.spec}" ${cls ? "" : "disabled"}><option value=""></option>${opts}</select>`;
}

function playerRowHtml(row) {
  const nameCell = state.admin
    ? `<td><input type="text" class="sp-name" data-field="name" value="${escapeHtml(row.name)}" /></td>`
    : `<td class="sp-name-cell">${escapeHtml(row.name)}${row.fix ? '<span class="sp-tag sp-tag--fix">fix</span>' : ""}${row.helper ? '<span class="sp-tag">Aushilfe</span>' : ""}</td>`;
  const slots = SLOTS.map((s) => `<td>${classSelect(row, s)}</td><td>${specSelect(row, s)}</td>`).join("");
  const cls = ["sp-row", row.fix && "sp-row--fix", row.helper && "sp-row--helper"].filter(Boolean).join(" ");
  return `<tr class="${cls}" data-id="${row.id}">
    <td class="admin-only sp-handle" draggable="true" title="Verschieben">⠿</td>
    ${nameCell}
    ${slots}
    <td><input type="text" class="sp-note" data-field="note" value="${escapeHtml(row.note)}" /></td>
    <td class="center"><input type="checkbox" data-field="fix" ${row.fix ? "checked" : ""} title="Ändert sich nichts mehr" /></td>
    <td class="admin-only center"><input type="checkbox" data-field="helper" ${row.helper ? "checked" : ""} /></td>
    <td class="admin-only actions"><button class="action-btn danger" data-action="delete" title="Löschen">✕</button></td>
  </tr>`;
}

function headerRowHtml(row) {
  const title = state.admin
    ? `<input type="text" data-field="name" value="${escapeHtml(row.name)}" placeholder="Überschrift" />`
    : escapeHtml(row.name);
  return `<tr class="sp-header-row" data-id="${row.id}">
    <td class="admin-only sp-handle" draggable="true" title="Verschieben">⠿</td>
    <td colspan="10">${title}</td>
    <td class="admin-only actions"><button class="action-btn danger" data-action="delete" title="Löschen">✕</button></td>
  </tr>`;
}

function renderTable() {
  const body = $("#plan-body");
  if (!body) return;

  // Keep focus and in-progress typing across realtime re-renders.
  const active = document.activeElement;
  const focusRow = active?.closest?.("tr[data-id]")?.dataset.id;
  const focusField = active?.dataset?.field;
  const focusValue = active?.value;
  const selStart = active?.selectionStart;

  body.innerHTML = state.rows.map((r) => (r.kind === "header" ? headerRowHtml(r) : playerRowHtml(r))).join("");

  if (focusRow && focusField) {
    const el = body.querySelector(`tr[data-id="${focusRow}"] [data-field="${focusField}"]`);
    if (el) {
      if (el.type === "text") { el.value = focusValue; }
      el.focus();
      if (el.type === "text" && selStart != null) el.setSelectionRange(selStart, selStart);
    }
  }
}

function installTableEvents() {
  const body = $("#plan-body");

  body.addEventListener("change", (e) => {
    const el = e.target;
    const id = el.closest("tr[data-id]")?.dataset.id;
    const field = el.dataset.field;
    if (!id || !field) return;
    if (el.type === "checkbox") return patchRow(id, { [field]: el.checked });
    if (el.type === "text") return patchRow(id, { [field]: el.value.trim() || (field === "name" ? "" : null) });
    const slot = SLOTS.find((s) => s.cls === field);
    if (slot) return patchRow(id, { [slot.cls]: el.value || null, [slot.spec]: null });
    patchRow(id, { [field]: el.value || null });
  });

  body.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.type === "text") e.target.blur();
  });

  body.addEventListener("click", (e) => {
    const btn = e.target.closest('[data-action="delete"]');
    if (!btn) return;
    const id = btn.closest("tr[data-id]").dataset.id;
    const row = state.rows.find((r) => r.id === id);
    const label = row?.name || (row?.kind === "header" ? "diese Überschrift" : "diese Zeile");
    if (confirm(`„${label}“ löschen?`)) deleteRow(id);
  });

  // Drag & drop reordering (admin only; handles are hidden otherwise).
  let dragId = null;
  const clearMarks = () =>
    body.querySelectorAll(".sp-drop-before, .sp-drop-after, .sp-dragging")
      .forEach((tr) => tr.classList.remove("sp-drop-before", "sp-drop-after", "sp-dragging"));

  body.addEventListener("dragstart", (e) => {
    const tr = e.target.closest("tr[data-id]");
    if (!tr || !state.admin) return;
    dragId = tr.dataset.id;
    tr.classList.add("sp-dragging");
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setDragImage(tr, 10, 10);
  });

  body.addEventListener("dragover", (e) => {
    if (!dragId) return;
    const tr = e.target.closest("tr[data-id]");
    if (!tr) return;
    e.preventDefault();
    const after = e.clientY > tr.getBoundingClientRect().top + tr.offsetHeight / 2;
    body.querySelectorAll(".sp-drop-before, .sp-drop-after").forEach((x) => x.classList.remove("sp-drop-before", "sp-drop-after"));
    if (tr.dataset.id !== dragId) tr.classList.add(after ? "sp-drop-after" : "sp-drop-before");
  });

  body.addEventListener("drop", (e) => {
    if (!dragId) return;
    e.preventDefault();
    const tr = e.target.closest("tr[data-id]");
    const after = tr?.classList.contains("sp-drop-after");
    const targetId = tr?.dataset.id;
    const movedId = dragId;
    dragId = null;
    clearMarks();
    if (!targetId || targetId === movedId) return;

    const others = state.rows.filter((r) => r.id !== movedId);
    const idx = others.findIndex((r) => r.id === targetId) + (after ? 1 : 0);
    const prev = others[idx - 1]?.position;
    const next = others[idx]?.position;
    const position =
      prev == null ? next - 1 :
      next == null ? prev + 1 :
      (prev + next) / 2;
    patchRow(movedId, { position });
  });

  body.addEventListener("dragend", () => { dragId = null; clearMarks(); });

  $("#add-player-btn").addEventListener("click", () => insertRow({ kind: "player", name: "" }));
  $("#add-header-btn").addEventListener("click", () => insertRow({ kind: "header", name: "" }));
}

// ── Stats ─────────────────────────────────────────────────────────────────

function statCard(title, inner) {
  return `<div class="card"><div class="card-header"><h2>${title}</h2></div>${inner}</div>`;
}

const nameList = (rows) => rows.map((r) => escapeHtml(r.name || "?")).join(", ");

function abilityTable(defs, players) {
  const body = defs.map((def) => {
    const who = players.filter((p) => providesAbility(def, p.next_class, p.next_spec));
    return `<tr>
      <td>${escapeHtml(def.label)}${def.note ? ` <span class="who">(${escapeHtml(def.note)})</span>` : ""}</td>
      <td class="num ${who.length ? "" : "zero"}">${who.length}</td>
      <td class="who">${nameList(who)}</td>
    </tr>`;
  }).join("");
  return `<table class="sp-stat-table"><tbody>${body}</tbody></table>`;
}

function renderStats() {
  const players = state.rows.filter((r) => r.kind === "player");
  const counted = players.filter((p) => !p.helper);
  const helpers = players.filter((p) => p.helper);
  const withClass = counted.filter((p) => p.next_class);
  const open = counted.filter((p) => !p.next_class || !p.next_spec);

  // Roles
  const roleCount = Object.fromEntries(ROLES.map((r) => [r, 0]));
  for (const p of counted) {
    const role = specRole(p.next_class, p.next_spec);
    if (role) roleCount[role]++;
  }
  const roleRows = ROLES.map((r) => `<tr><td>${r}</td><td class="num">${roleCount[r]}</td></tr>`).join("");
  const rolesHtml = `<table class="sp-stat-table"><tbody>${roleRows}</tbody>
    <tfoot><tr><td>Gesamt</td><td class="num">${ROLES.reduce((n, r) => n + roleCount[r], 0)}</td></tr></tfoot></table>
    ${open.length ? `<p class="muted small">Season 3 noch offen (Klasse oder Spec fehlt): ${nameList(open)}</p>` : ""}`;

  // Class × role matrix
  const matrixRows = Object.entries(CLASSES).map(([cls, def]) => {
    const roles = new Set(Object.values(def.specs).map((s) => s.role));
    const cells = ROLES.map((role) => {
      if (!roles.has(role)) return `<td class="na">·</td>`;
      const n = counted.filter((p) => p.next_class === cls && specRole(cls, p.next_spec) === role).length;
      return `<td class="num">${n || ""}</td>`;
    }).join("");
    const total = counted.filter((p) => p.next_class === cls).length;
    return `<tr><td style="color:${def.color}">${escapeHtml(cls)}</td>${cells}<td class="num">${total || ""}</td></tr>`;
  }).join("");
  const matrixHtml = `<table class="sp-stat-table">
    <thead><tr><th>Klasse</th>${ROLES.map((r) => `<th class="num">${r.slice(0, 4)}</th>`).join("")}<th class="num">Σ</th></tr></thead>
    <tbody>${matrixRows}</tbody>
    <tfoot><tr><td>Gesamt</td>${ROLES.map((r) => `<td class="num">${roleCount[r]}</td>`).join("")}<td class="num">${withClass.length}</td></tr></tfoot>
  </table>`;

  // Tier tokens are grouped by armor type in Midnight, so the class is enough.
  const tokenRows = TOKENS.map((t) => {
    const n = withClass.filter((p) => t.classes.includes(p.next_class)).length;
    return `<tr><td>${escapeHtml(t.name)} <span class="who">(${t.classes.join(", ")})</span></td><td class="num">${n}</td></tr>`;
  }).join("");

  const helperRows = helpers.map((p) => {
    const cls = p.next_class || p.current_class;
    const spec = p.next_class ? p.next_spec : p.current_spec;
    return `<tr><td>${escapeHtml(p.name)}</td><td style="color:${classColor(cls)}">${escapeHtml([spec, cls].filter(Boolean).join(" "))}</td></tr>`;
  }).join("");

  $("#stats").innerHTML = [
    statCard("Rollen", rolesHtml),
    statCard("Klassen", matrixHtml),
    statCard("Raidbuffs", abilityTable(BUFFS, counted)),
    statCard("Utility", abilityTable(UTILITY, counted)),
    statCard("Raid-Cooldowns", abilityTable(RAID_CDS, counted)),
    statCard("Tier-Tokens", `<table class="sp-stat-table"><tbody>${tokenRows}</tbody></table>`),
    statCard(`Aushilfen (${helpers.length})`, helpers.length
      ? `<table class="sp-stat-table"><tbody>${helperRows}</tbody></table>`
      : `<p class="muted small">Keine.</p>`),
  ].join("");
}

function renderAll() {
  renderTable();
  renderStats();
}

// ── Boot ──────────────────────────────────────────────────────────────────

let started = false;
async function start() {
  if (started) return;
  started = true;
  installTableEvents();
  try { await load(); } catch (e) { alert("Laden fehlgeschlagen: " + e.message); }
  subscribe();
}

installAdminToggle();
setAdmin(sessionStorage.getItem(AUTH_KEY) === "admin");
start();
