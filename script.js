"use strict";

// Cosa, dove in garage — app indipendente, dati solo su questo dispositivo (localStorage).
const STORAGE_KEY = "garageInventarioV1";
let items = load();

const $ = id => document.getElementById(id);
const searchInput = $("searchInput"), categoryFilter = $("categoryFilter"),
      placeFilter = $("placeFilter"), resultsEl = $("results"),
      resultCount = $("resultCount"), importStatus = $("importStatus"),
      dialog = $("itemDialog");

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}
function save() { localStorage.setItem(STORAGE_KEY, JSON.stringify(items)); }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function esc(s) { return String(s ?? ""); }

function render() {
  // Statistiche
  $("statItems").textContent = items.length;
  $("statPieces").textContent = items.reduce((n, i) => n + (Number(i.quantita) || 0), 0);
  $("statPlaces").textContent = new Set(items.map(i => i.dove).filter(Boolean)).size;

  // Filtri (preserva la selezione)
  fillFilter(categoryFilter, items.map(i => i.categoria), "Tutte le categorie");
  fillFilter(placeFilter, items.map(i => i.dove), "Tutte le posizioni");

  const q = searchInput.value.trim().toLowerCase();
  const cat = categoryFilter.value, place = placeFilter.value;
  const visible = items
    .filter(i => !q || [i.cosa, i.dove, i.categoria, i.note, i.extra ? Object.values(i.extra).join(" ") : ""].join(" ").toLowerCase().includes(q))
    .filter(i => !cat || i.categoria === cat)
    .filter(i => !place || i.dove === place)
    .sort((a, b) => a.cosa.localeCompare(b.cosa, "it"));

  resultCount.textContent = items.length === 0 ? "" :
    `${visible.length} di ${items.length} oggetti`;

  resultsEl.innerHTML = "";
  if (!items.length) {
    resultsEl.innerHTML = `<div class="empty">L'inventario è vuoto.<br>Aggiungi il primo oggetto con “＋ Aggiungi” oppure importa il tuo file Excel qui sotto.</div>`;
    return;
  }
  if (!visible.length) {
    resultsEl.innerHTML = `<div class="empty">Nessun oggetto trovato con questa ricerca.</div>`;
    return;
  }
  for (const item of visible) resultsEl.appendChild(itemRow(item));
}

function fillFilter(select, values, allLabel) {
  const current = select.value;
  const unique = [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, "it"));
  select.innerHTML = "";
  select.append(new Option(allLabel, ""));
  for (const v of unique) select.append(new Option(v, v));
  select.value = unique.includes(current) ? current : "";
}

function itemRow(item) {
  const row = document.createElement("div");
  row.className = "item";

  const main = document.createElement("div");
  main.className = "item-main";
  const name = document.createElement("div");
  name.className = "item-name"; name.textContent = esc(item.cosa);
  const meta = document.createElement("div");
  meta.className = "item-meta";
  const extra = item.extra ? Object.entries(item.extra)
    .filter(([, v]) => String(v).trim() !== "")
    .map(([k, v]) => `${k}: ${v}`).join(" · ") : "";
  meta.textContent = [
    item.dove ? "📍 Dove: " + item.dove : "📍 Dove: non indicato",
    item.categoria, item.note, extra
  ].filter(Boolean).join(" · ");
  main.append(name, meta);

  const qty = document.createElement("div");
  qty.className = "qty";
  const minus = document.createElement("button"); minus.textContent = "−"; minus.title = "Diminuisci";
  const num = document.createElement("strong"); num.textContent = item.quantita ?? 0;
  const plus = document.createElement("button"); plus.textContent = "+"; plus.title = "Aumenta";
  minus.onclick = () => changeQty(item.id, -1);
  plus.onclick = () => changeQty(item.id, +1);
  qty.append(minus, num, plus);

  const edit = document.createElement("button");
  edit.className = "icon-btn"; edit.textContent = "✏️"; edit.title = "Modifica";
  edit.onclick = () => openDialog(item);

  const del = document.createElement("button");
  del.className = "icon-btn danger"; del.textContent = "🗑️"; del.title = "Elimina";
  del.onclick = () => {
    if (confirm(`Eliminare “${item.cosa}”?`)) {
      items = items.filter(i => i.id !== item.id);
      save(); render();
    }
  };

  row.append(main, qty, edit, del);
  return row;
}

function changeQty(id, delta) {
  const item = items.find(i => i.id === id);
  if (!item) return;
  item.quantita = Math.max(0, (Number(item.quantita) || 0) + delta);
  save(); render();
}

// --- Aggiungi / modifica ---
function openDialog(item) {
  $("dialogTitle").textContent = item ? "Modifica oggetto" : "Aggiungi oggetto";
  $("fId").value = item?.id ?? "";
  $("fCosa").value = item?.cosa ?? "";
  $("fDove").value = item?.dove ?? "";
  $("fCategoria").value = item?.categoria ?? "";
  $("fQuantita").value = item?.quantita ?? 1;
  $("fNote").value = item?.note ?? "";
  dialog.showModal();
  $("fCosa").focus();
}
$("addButton").onclick = () => openDialog(null);
$("cancelButton").onclick = () => dialog.close();
$("itemForm").addEventListener("submit", e => {
  e.preventDefault();
  const data = {
    cosa: $("fCosa").value.trim(),
    dove: $("fDove").value.trim(),
    categoria: $("fCategoria").value.trim(),
    quantita: Math.max(0, parseInt($("fQuantita").value, 10) || 0),
    note: $("fNote").value.trim(),
  };
  if (!data.cosa) return;
  const id = $("fId").value;
  if (id) Object.assign(items.find(i => i.id === id), data);
  else items.push({ id: uid(), ...data });
  save(); render(); dialog.close();
});

searchInput.addEventListener("input", render);
categoryFilter.addEventListener("change", render);
placeFilter.addEventListener("change", render);

// --- Import / export ---
function normalizeRow(row) {
  const get = (...keys) => {
    for (const k of Object.keys(row))
      if (keys.includes(k.trim().toLowerCase())) return row[k];
    return "";
  };
  const cosa = String(get("cosa", "oggetto", "nome") ?? "").trim();
  if (!cosa) return null;
  return {
    id: uid(),
    cosa,
    dove: String(get("dove", "dove sta", "dove si trova", "dove è", "posizione", "posto",
      "ubicazione", "collocazione", "luogo", "zona", "scaffale", "ripiano",
      "cassetto", "magazzino", "location", "where") ?? "").trim(),
    categoria: String(get("categoria", "tipo") ?? "").trim(),
    quantita: Math.max(0, parseInt(get("quantità", "quantita", "qta", "pezzi"), 10) || 0),
    note: String(get("note", "nota") ?? "").trim(),
    extra: Object.fromEntries(Object.entries(row).filter(([k]) =>
      !["cosa","oggetto","nome","dove","dove sta","dove si trova","dove è","posizione","posto",
        "ubicazione","collocazione","luogo","zona","scaffale","ripiano","cassetto","magazzino",
        "location","where","categoria","tipo","quantità","quantita","qta","pezzi","note","nota"]
        .includes(k.trim().toLowerCase()))),
  };
}

function applyImport(newItems, sourceName) {
  if (!newItems.length) {
    importStatus.textContent = `Nessun oggetto valido in ${sourceName}: serve una colonna “Cosa”.`;
    return;
  }
  let replace = false;
  if (items.length) {
    replace = confirm(
      `Trovati ${newItems.length} oggetti in ${sourceName}.\n\n` +
      `OK = sostituisci l'inventario attuale (${items.length} oggetti)\n` +
      `Annulla = aggiungili a quelli esistenti`);
  }
  items = replace ? newItems : items.concat(newItems);
  save(); render();
  importStatus.textContent = `Importati ${newItems.length} oggetti da ${sourceName}` +
    (replace ? " (inventario sostituito)." : " (aggiunti).");
}

$("importInput").addEventListener("change", async e => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    if (file.name.toLowerCase().endsWith(".json")) {
      const parsed = JSON.parse(await file.text());
      const rows = Array.isArray(parsed) ? parsed : parsed.items;
      applyImport((rows || []).map(normalizeRow).filter(Boolean), file.name);
    } else {
      if (typeof XLSX === "undefined") throw new Error("libreria Excel non caricata (serve internet la prima volta)");
      const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" });
      applyImport(rows.map(normalizeRow).filter(Boolean), file.name);
    }
  } catch (err) {
    importStatus.textContent = `Errore importando ${file.name}: ${err.message}`;
  }
});

function download(name, blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function exportRows() {
  return items.map(i => ({
    Cosa: i.cosa, Dove: i.dove, Categoria: i.categoria,
    "Quantità": i.quantita, Note: i.note,
  }));
}
$("exportXlsx").onclick = () => {
  if (typeof XLSX === "undefined") { importStatus.textContent = "Libreria Excel non caricata: serve internet la prima volta."; return; }
  const ws = XLSX.utils.json_to_sheet(exportRows());
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Inventario");
  XLSX.writeFile(wb, "cosa-dove-in-garage.xlsx");
};
$("exportCsv").onclick = () => {
  if (typeof XLSX === "undefined") { importStatus.textContent = "Libreria Excel non caricata: serve internet la prima volta."; return; }
  const ws = XLSX.utils.json_to_sheet(exportRows());
  download("cosa-dove-in-garage.csv",
    new Blob(["\ufeff" + XLSX.utils.sheet_to_csv(ws)], { type: "text/csv;charset=utf-8" }));
};
$("exportJson").onclick = () =>
  download("cosa-dove-in-garage-backup.json",
    new Blob([JSON.stringify(items, null, 2)], { type: "application/json" }));

render();

// PWA: funzionamento offline
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () =>
    navigator.serviceWorker.register("sw.js").catch(() => {}));
}
