import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SUPABASE_URL, SUPABASE_ANON_KEY, ADMIN_PASSWORD } from "./src/js/config.js";
import {
  CLASSES, ROLES, BUFFS, UTILITY, RAID_CDS, TOKENS, specRole, providesAbility,
} from "./src/js/data.js";

const TABLE = "season_plan_rows";
const HISTORY = "season_plan_history";
const EDITOR_KEY = "season-editor";
const AUTH_KEY = "season-auth";
const SLOTS = [
  { key: "current", cls: "current_class", spec: "current_spec" },
  { key: "next",    cls: "next_class",    spec: "next_spec" },
  { key: "alt",     cls: "alt_class",     spec: "alt_spec" },
];

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const $ = (s) => document.querySelector(s);
const state = { rows: [], admin: false, sort: null, statsSlot: "next" };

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

// Optional self-chosen name, stored only in this browser, logged with each change.
const editor = () => localStorage.getItem(EDITOR_KEY)?.trim() || null;

async function patchRow(id, fields) {
  fields = { ...fields, edited_by: editor() };
  const row = state.rows.find((r) => r.id === id);
  if (row) Object.assign(row, fields);
  sortRows();
  renderAll();
  const { error } = await supabase.from(TABLE).update(fields).eq("id", id);
  if (error) { alert("Speichern fehlgeschlagen: " + error.message); load(); }
}

async function insertRow(fields) {
  const position = (state.rows.at(-1)?.position ?? 0) + 1;
  const { data, error } = await supabase.from(TABLE).insert({ position, ...fields, edited_by: editor() }).select().single();
  if (error) return alert("Anlegen fehlgeschlagen: " + error.message);
  upsertLocal(data);
  renderAll();
  document.querySelector(`tr[data-id="${data.id}"] input[type="text"]`)?.focus();
}

async function deleteRow(id) {
  state.rows = state.rows.filter((r) => r.id !== id);
  renderAll();
  // Stamp the name first so the delete trigger can log who removed the row.
  await supabase.from(TABLE).update({ edited_by: editor() }).eq("id", id);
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

const slotLabel = (cls, spec) => (cls ? (spec ? `${spec} ${cls}` : cls) : "");

// One select per slot: options grouped by class, value "Class|Spec" ("Class|" = spec open).
function slotSelect(row, slot) {
  const cls = row[slot.cls] || "";
  const spec = row[slot.spec] || "";
  const current = cls ? `${cls}|${spec}` : "";
  const opt = (value, text, color) =>
    `<option value="${escapeHtml(value)}" style="color:${color}" ${value === current ? "selected" : ""}>${escapeHtml(text)}</option>`;
  const groups = Object.entries(CLASSES).map(([c, def]) =>
    `<optgroup label="${escapeHtml(c)}">${opt(`${c}|`, `${c} (Spec offen)`, def.color)}${
      Object.keys(def.specs).map((s) => opt(`${c}|${s}`, `${s} ${c}`, def.color)).join("")
    }</optgroup>`).join("");
  return `<select data-slot="${slot.key}" style="color:${classColor(cls)}"><option value=""></option>${groups}</select>`;
}

function slotCell(row, slot) {
  // "Aktuell" is only editable in edit mode.
  if (slot.key === "current" && !state.admin) {
    return `<td class="sp-static" style="color:${classColor(row[slot.cls])}">${escapeHtml(slotLabel(row[slot.cls], row[slot.spec]))}</td>`;
  }
  return `<td>${slotSelect(row, slot)}</td>`;
}

function playerRowHtml(row) {
  const nameCell = state.admin
    ? `<td><input type="text" class="sp-name" data-field="name" value="${escapeHtml(row.name)}" /></td>`
    : `<td class="sp-name-cell">${escapeHtml(row.name)}${row.fix ? '<span class="sp-tag sp-tag--fix">fix</span>' : ""}${row.helper ? '<span class="sp-tag">Aushilfe</span>' : ""}</td>`;
  const cls = ["sp-row", row.fix && "sp-row--fix", row.helper && "sp-row--helper"].filter(Boolean).join(" ");
  return `<tr class="${cls}" data-id="${row.id}">
    <td class="admin-only sp-handle" draggable="true" title="Verschieben">⠿</td>
    ${nameCell}
    ${SLOTS.map((s) => slotCell(row, s)).join("")}
    <td class="sp-note-td"><input type="text" class="sp-note" data-field="note" value="${escapeHtml(row.note)}" /></td>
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
    <td colspan="7">${title}</td>
    <td class="admin-only actions"><button class="action-btn danger" data-action="delete" title="Löschen">✕</button></td>
  </tr>`;
}

// Sorting is view-only and happens within each header section. Drag is off while sorted.
function sortKey(row, key) {
  if (key === "name") return row.name?.toLowerCase() || null;
  if (key === "fix") return row.fix ? 0 : 1;
  const slot = SLOTS.find((s) => s.key === key);
  return row[slot.cls] ? `${row[slot.cls]} ${row[slot.spec] || ""}`.toLowerCase() : null;
}

function visibleRows() {
  if (!state.sort) return state.rows;
  const { key, dir } = state.sort;
  const compare = (a, b) => {
    const ka = sortKey(a, key), kb = sortKey(b, key);
    if (ka == null && kb == null) return 0;
    if (ka == null) return 1;   // empty always last
    if (kb == null) return -1;
    const c = typeof ka === "number" ? ka - kb : ka.localeCompare(kb, "de");
    return dir === "asc" ? c : -c;
  };
  const out = [];
  let section = [];
  const flush = () => { out.push(...section.sort(compare)); section = []; };
  for (const r of state.rows) {
    if (r.kind === "header") { flush(); out.push(r); } else section.push(r);
  }
  flush();
  return out;
}

function renderSortHeaders() {
  document.body.classList.toggle("is-sorted", !!state.sort);
  document.querySelectorAll(".sp-sortable").forEach((th) => {
    const on = state.sort?.key === th.dataset.sort;
    th.classList.toggle("sorted", on);
    th.classList.toggle("desc", on && state.sort.dir === "desc");
  });
}

function renderTable() {
  const body = $("#plan-body");
  if (!body) return;

  // Keep focus and in-progress typing across realtime re-renders.
  const active = document.activeElement;
  const focusRow = active?.closest?.("tr[data-id]")?.dataset.id;
  const focusField = active?.dataset?.field || active?.dataset?.slot;
  const focusValue = active?.value;
  const selStart = active?.selectionStart;

  body.innerHTML = visibleRows().map((r) => (r.kind === "header" ? headerRowHtml(r) : playerRowHtml(r))).join("");
  renderSortHeaders();

  if (focusRow && focusField) {
    const el = body.querySelector(`tr[data-id="${focusRow}"] [data-field="${focusField}"], tr[data-id="${focusRow}"] [data-slot="${focusField}"]`);
    if (el) {
      if (el.type === "text") { el.value = focusValue; }
      el.focus();
      if (el.type === "text" && selStart != null) el.setSelectionRange(selStart, selStart);
    }
  }
}

function installTableEvents() {
  const body = $("#plan-body");

  document.querySelectorAll(".sp-sortable").forEach((th) => th.addEventListener("click", () => {
    const key = th.dataset.sort;
    const cur = state.sort?.key === key ? state.sort.dir : null;
    // asc -> desc -> manual order
    state.sort = cur === null ? { key, dir: "asc" } : cur === "asc" ? { key, dir: "desc" } : null;
    renderTable();
  }));

  body.addEventListener("change", (e) => {
    const el = e.target;
    const id = el.closest("tr[data-id]")?.dataset.id;
    if (!id) return;
    if (el.dataset.slot) {
      const slot = SLOTS.find((s) => s.key === el.dataset.slot);
      const [cls, spec] = el.value ? el.value.split("|") : [null, null];
      return patchRow(id, { [slot.cls]: cls || null, [slot.spec]: spec || null });
    }
    const field = el.dataset.field;
    if (!field) return;
    if (el.type === "checkbox") return patchRow(id, { [field]: el.checked });
    if (el.type === "text") return patchRow(id, { [field]: el.value.trim() || (field === "name" ? "" : null) });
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

  // Drag & drop reordering (admin only, manual order only).
  let dragId = null;
  const clearMarks = () =>
    body.querySelectorAll(".sp-drop-before, .sp-drop-after, .sp-dragging")
      .forEach((tr) => tr.classList.remove("sp-drop-before", "sp-drop-after", "sp-dragging"));

  body.addEventListener("dragstart", (e) => {
    const tr = e.target.closest("tr[data-id]");
    if (!tr || !state.admin || state.sort) return;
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

  $("#add-player-btn").addEventListener("click", () => { state.sort = null; insertRow({ kind: "player", name: "" }); });
  $("#add-header-btn").addEventListener("click", () => { state.sort = null; insertRow({ kind: "header", name: "" }); });
}

// ── Stats ─────────────────────────────────────────────────────────────────

const ROLE_COLORS = { Tank: "#3b82f6", Healer: "#22c55e", Melee: "#f97316", Ranged: "#a855f7" };

// Picks class/spec of one column for each counted player.
function lineup(slotKey) {
  const slot = SLOTS.find((s) => s.key === slotKey);
  return state.rows
    .filter((r) => r.kind === "player" && !r.helper)
    .map((r) => ({ name: r.name || "?", cls: r[slot.cls], spec: r[slot.spec] }));
}

function countStats(players) {
  const role = Object.fromEntries(ROLES.map((r) => [r, []]));
  for (const p of players) { const r = specRole(p.cls, p.spec); if (r) role[r].push(p); }
  const byClass = Object.fromEntries(Object.keys(CLASSES).map((c) => [c, players.filter((p) => p.cls === c)]));
  const ability = (def) => players.filter((p) => providesAbility(def, p.cls, p.spec));
  const tokens = TOKENS.map((t) => players.filter((p) => t.classes.includes(p.cls)));
  return { role, byClass, ability, tokens, withClass: players.filter((p) => p.cls) };
}

const names = (list) => escapeHtml(list.map((p) => p.name).join(", "));

function delta(n, base) {
  if (base == null || n === base) return "";
  const d = n - base;
  return `<span class="sp-delta ${d > 0 ? "up" : "down"}" title="gegenüber Aktuell">${d > 0 ? "+" : "−"}${Math.abs(d)}</span>`;
}

const panel = (title, inner, extra = "") => `<div class="sp-panel"><h3><span>${title}</span>${extra}</h3>${inner}</div>`;

function bars(items, max) {
  return `<div class="sp-bars">${items.map((it) => `
    <span class="lbl ${it.n ? "" : "dim"}" style="color:${it.color || "var(--text)"}" title="${names(it.list)}">${escapeHtml(it.label)}</span>
    <span class="track ${it.n ? "" : "dim"}" title="${names(it.list)}"><span style="width:${max ? (it.n / max) * 100 : 0}%;background:${it.color || "var(--muted)"}"></span></span>
    <span class="val">${it.n}${it.delta || ""}</span>`).join("")}</div>`;
}

// Which classes/specs can bring an ability, e.g. "Hunter (Beast Mastery, Survival)".
const providerText = (def) =>
  def.providers.map(([c, specs]) => (specs ? `${c} (${specs.join(", ")})` : c)).join(", ");

function chips(defs, stats, base) {
  return `<div class="sp-chips">${defs.map((def) => {
    const who = stats.ability(def);
    const classes = [...new Set(def.providers.map(([c]) => c))];
    // Single-class abilities take that class color; shared ones stay neutral and show who via dots.
    const color = classes.length === 1 ? CLASSES[classes[0]].color : "var(--text)";
    const dots = who.map((p) => `<i style="background:${CLASSES[p.cls].color}"></i>`).join("");
    const tip = `${def.label}${def.note ? ` (${def.note})` : ""}\n`
      + (who.length ? `Dabei: ${who.map((p) => slotLabel(p.cls, p.spec) ? `${p.name} (${slotLabel(p.cls, p.spec)})` : p.name).join(", ")}` : "Fehlt!")
      + `\nMöglich: ${providerText(def)}`;
    return `<span class="sp-chip ${who.length ? "ok" : "miss"}" title="${escapeHtml(tip)}">
      ${dots ? `<span class="dots">${dots}</span>` : ""}<span class="lbl" style="color:${color}">${escapeHtml(def.label)}</span><b>${who.length}</b>${base ? delta(who.length, base.ability(def).length) : ""}</span>`;
  }).join("")}</div>`;
}

function renderStats() {
  const slotKey = state.statsSlot;
  const players = lineup(slotKey);
  const s = countStats(players);
  // In the Season 3 view, show the difference to the current column.
  const base = slotKey === "next" ? countStats(lineup("current")) : null;
  const helpers = state.rows.filter((r) => r.kind === "player" && r.helper);
  const open = players.filter((p) => !p.cls || !p.spec);

  const total = ROLES.reduce((n, r) => n + s.role[r].length, 0);
  const stack = ROLES.map((r) => s.role[r].length
    ? `<span style="width:${(s.role[r].length / Math.max(total, 1)) * 100}%;background:${ROLE_COLORS[r]}" title="${r}: ${names(s.role[r])}"></span>` : "").join("");
  const legend = ROLES.map((r) =>
    `<div title="${names(s.role[r])}"><b>${s.role[r].length}${base ? delta(s.role[r].length, base.role[r].length) : ""}</b><i style="background:${ROLE_COLORS[r]}"></i>${r}</div>`).join("");
  const rolesHtml = `<div class="sp-stack">${stack}</div><div class="sp-legend">${legend}</div>
    ${open.length ? `<p class="sp-open">Ohne Klasse/Spec (${open.length}): ${names(open)}</p>` : ""}`;

  const classItems = Object.entries(CLASSES).map(([c, def]) => ({
    label: c, color: def.color, list: s.byClass[c], n: s.byClass[c].length,
    delta: base ? delta(s.byClass[c].length, base.byClass[c].length) : "",
  }));
  const classMax = Math.max(...classItems.map((i) => i.n), 1);

  const tokenItems = TOKENS.map((t, i) => ({
    label: t.name, list: s.tokens[i], n: s.tokens[i].length,
    delta: base ? delta(s.tokens[i].length, base.tokens[i].length) : "",
  }));
  const tokenMax = Math.max(...tokenItems.map((i) => i.n), 1);

  const helperHtml = helpers.length
    ? `<div class="sp-helpers">${helpers.map((p) => {
        const cls = p.next_class || p.current_class;
        const spec = p.next_class ? p.next_spec : p.current_spec;
        return `<span>${escapeHtml(p.name)}</span><span style="color:${classColor(cls)}">${escapeHtml(slotLabel(cls, spec))}</span>`;
      }).join("")}</div>`
    : `<span class="muted small">Keine.</span>`;

  $("#stats-hint").textContent = slotKey === "next" ? "+/− gegenüber Aktuell" : "";
  $("#stats").innerHTML = [
    panel("Rollen", rolesHtml, `<span class="mono">${s.withClass.length}${base ? delta(s.withClass.length, base.withClass.length) : ""}</span>`),
    panel("Raidbuffs", chips(BUFFS, s, base)),
    panel("Utility", chips(UTILITY, s, base)),
    panel("Raid-Cooldowns", chips(RAID_CDS, s, base)),
    panel("Klassen", bars(classItems, classMax)),
    panel("Tier-Tokens", bars(tokenItems, tokenMax)),
    panel(`Aushilfen (${helpers.length})`, helperHtml, `<span class="muted small" style="text-transform:none;letter-spacing:0">zählen nicht mit</span>`),
  ].join("");
}

function installStatsSwitch() {
  $("#stats-switch").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-slot]");
    if (!btn) return;
    state.statsSlot = btn.dataset.slot;
    document.querySelectorAll("#stats-switch button").forEach((b) => b.classList.toggle("active", b === btn));
    renderStats();
  });
}

function renderAll() {
  renderTable();
  renderStats();
}

// ── History ───────────────────────────────────────────────────────────────

const FIELD_LABELS = { name: "Name", current: "Aktuell", next: "Season 3", alt: "Alternative", note: "Notiz", fix: "Fix", helper: "Aushilfe" };

function levenshtein(a, b) {
  const m = a.length, n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

// A note edit that only touches a few characters counts as a typo fix.
function isMinor(e) {
  if (e.field !== "note" || !e.old_value || !e.new_value) return false;
  return levenshtein(e.old_value, e.new_value) <= Math.max(2, Math.round(e.old_value.length * 0.15));
}

function historyWhat(e) {
  if (e.action === "insert") return `<span class="what">${e.row_kind === "header" ? "Überschrift" : "Spieler"} angelegt</span>`;
  if (e.action === "delete") return `<span class="what">gelöscht${e.old_value ? ` <span class="muted">(${escapeHtml(e.old_value)})</span>` : ""}</span>`;
  const label = `<span class="fld">${FIELD_LABELS[e.field] || e.field}</span>`;
  if (e.field === "fix" || e.field === "helper") return `${label}${e.new_value === "true" ? "gesetzt" : "entfernt"}`;
  const old = e.old_value ? `<span class="old">${escapeHtml(e.old_value)}</span>` : `<span class="muted">leer</span>`;
  const neu = e.new_value ? escapeHtml(e.new_value) : `<span class="muted">leer</span>`;
  return `${label}${old}<span class="arrow">→</span>${neu}`;
}

async function renderHistory() {
  const list = $("#history-list");
  const { data, error } = await supabase.from(HISTORY).select("*").order("changed_at", { ascending: false }).limit(500);
  if (error) { list.innerHTML = `<p class="muted small">Verlauf nicht verfügbar: ${escapeHtml(error.message)}</p>`; return; }
  // Rows are created empty and named afterwards: fall back to the newest known name.
  const latestName = {};
  for (const e of data) if (e.row_name && !latestName[e.row_id]) latestName[e.row_id] = e.row_name;
  const showMinor = $("#history-minor").checked;
  const entries = data.filter((e) => showMinor || !isMinor(e));
  if (!entries.length) { list.innerHTML = `<p class="muted small">Noch keine Änderungen.</p>`; return; }

  const dayFmt = new Intl.DateTimeFormat("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" });
  const timeFmt = new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit" });
  let lastDay = "";
  list.innerHTML = entries.map((e) => {
    const d = new Date(e.changed_at);
    const day = dayFmt.format(d);
    const head = day !== lastDay ? `<div class="sp-history-day">${day}</div>` : "";
    lastDay = day;
    const cls = e.action === "insert" ? "ins" : e.action === "delete" ? "del" : "";
    return `${head}<div class="sp-history-entry ${cls}">
      <span class="t">${timeFmt.format(d)}</span>
      <span class="who" title="${escapeHtml(e.edited_by || "")}">${escapeHtml(e.edited_by || "–")}</span>
      <span class="row" title="${escapeHtml(e.row_name || "")}">${escapeHtml(e.row_name || latestName[e.row_id] || (e.row_kind === "header" ? "Überschrift" : "?"))}</span>
      <span>${historyWhat(e)}</span>
    </div>`;
  }).join("");
}

function installHistory() {
  const dialog = $("#history-dialog");
  $("#history-btn").addEventListener("click", () => { dialog.showModal(); renderHistory(); });
  $("#history-close").addEventListener("click", () => dialog.close());
  $("#history-minor").addEventListener("change", renderHistory);

  const input = $("#editor-name");
  input.value = localStorage.getItem(EDITOR_KEY) || "";
  input.addEventListener("change", () => {
    const v = input.value.trim();
    if (v) localStorage.setItem(EDITOR_KEY, v); else localStorage.removeItem(EDITOR_KEY);
  });
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") input.blur(); });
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
installStatsSwitch();
installHistory();
setAdmin(sessionStorage.getItem(AUTH_KEY) === "admin");
start();
