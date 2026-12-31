/* ============================================================
   Agenda 2027 · interacciones, modales y persistencia
   ============================================================ */

let lastFocus = null;
let notaTimer = null;
let folioTimer = null;
let currentView = 'calendario';

const VIEWS = ['calendario', 'seguimiento', 'unidades', 'minutas'];

function setView(view, { scroll = true, focusTab = false } = {}) {
  if (!VIEWS.includes(view)) view = 'calendario';
  ui.view = view;
  currentView = view;
  $$('.tab-btn').forEach(btn => {
    const on = btn.dataset.view === view;
    btn.setAttribute('aria-selected', on ? 'true' : 'false');
    btn.tabIndex = on ? 0 : -1;
    if (on && focusTab) btn.focus();
  });
  $$('.view').forEach(sec => {
    const on = sec.id === 'view-' + view;
    sec.hidden = !on;
    sec.classList.toggle('active', on);
  });
  if (view === 'calendario') { renderCalendar(); renderDay(); }
  if (view === 'seguimiento') renderSeguimiento();
  if (view === 'unidades') renderUnidades();
  if (view === 'minutas') renderMinutas();
  if (scroll) {
    const top = $('#app') ? $('#app').offsetTop : 0;
    window.scrollTo({ top, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }
}

function selectDate(ymd, { scrollDay = false } = {}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd) || !ymd.startsWith('2027-')) return;
  ui.selectedDate = ymd;
  const m = Number(ymd.slice(5, 7)) - 1;
  if (m !== ui.month) ui.month = m;
  renderCalendar();
  renderDay();
  if (scrollDay && window.matchMedia('(max-width: 1019px)').matches) {
    const panel = $('#dayPanel');
    if (panel) panel.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  }
}

function moveMonth(delta) {
  const m = Math.min(11, Math.max(0, ui.month + delta));
  if (m === ui.month) return;
  ui.month = m;
  const prefix = `2027-${pad2(ui.month + 1)}-`;
  if (!ui.selectedDate.startsWith(prefix)) {
    const firstEv = cachedEvents.filter(e => esTrack(e) && matchesFilters(e, ui.calUnit, ui.calStatus) && e.fecha.startsWith(prefix)).sort(byFechaHora)[0];
    ui.selectedDate = firstEv ? firstEv.fecha : prefix + '01';
  }
  renderCalendar();
  renderDay();
  const label = $('#calMonthLabel');
  if (label) label.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'nearest' });
}

/* ---------- Acciones rápidas ---------- */
function toggleRealizada(id) {
  const ev = cachedEvents.find(e => e.id === id);
  if (!ev || ev.contexto) return;
  const r = { ...(state.registros[id] || {}) };
  const actual = r.estatus || 'pendiente';
  if (actual === 'realizada') delete r.estatus;
  else r.estatus = 'realizada';
  setRecord(id, r);
  saveState();
  renderAll();
  if (actual !== 'realizada') {
    if (!r.minuta) showToast('Asesoría marcada como realizada. ¿Generó minuta?', { actionLabel: 'Registrar', duration: 5200, onAction: () => openEvent(id) });
    else showToast('Asesoría marcada como realizada.');
  } else {
    showToast('Asesoría devuelta a pendiente.');
  }
}

function toggleMinutaQuick(id) {
  const ev = cachedEvents.find(e => e.id === id);
  if (!ev || ev.contexto) return;
  const actual = getRecord(id).minuta;
  const nuevo = actual === 'si' ? 'no' : 'si';
  applyMinuta(id, nuevo);
  saveState();
  renderAll();
  if (nuevo === 'si') {
    showToast(ev.minutaId ? 'Minuta marcada como generada.' : 'Minuta marcada como generada. Vincúlala o agrega el folio en el detalle.', { actionLabel: 'Detalle', onAction: () => openEvent(id) });
  } else {
    showToast('Minuta marcada como no generada.');
  }
}

/* ---------- Overlays ---------- */
function openOverlay(el) {
  if (!el) return;
  lastFocus = document.activeElement;
  el.hidden = false;
  document.body.classList.add('modal-open');
  setTimeout(() => {
    const target = el.querySelector('.sheet-close, input:not([type="hidden"]), select, textarea, button');
    if (target) target.focus({ preventScroll: true });
  }, 40);
}
function closeOverlay(el) {
  if (!el) return;
  el.hidden = true;
  const anyOpen = ['eventOverlay', 'addOverlay', 'settingsOverlay'].some(id => { const o = $('#' + id); return o && !o.hidden; });
  if (!anyOpen) document.body.classList.remove('modal-open');
  if (lastFocus && typeof lastFocus.focus === 'function' && document.contains(lastFocus)) {
    try { lastFocus.focus({ preventScroll: true }); } catch (err) { /* sin foco */ }
  }
}
function topOverlay() {
  return ['settingsOverlay', 'addOverlay', 'eventOverlay'].map(id => $('#' + id)).find(o => o && !o.hidden) || null;
}

/* ---------- Detalle de evento ---------- */
function openEvent(id) {
  const ev = cachedEvents.find(e => e.id === id);
  if (!ev) { showToast('El evento ya no está disponible.'); return; }
  currentEventId = id;
  fillEventDetail(ev);
  openOverlay($('#eventOverlay'));
}
function closeEvent() {
  const overlay = $('#eventOverlay');
  if (!overlay || overlay.hidden) return;
  closeOverlay(overlay);
  currentEventId = null;
  renderAll();
}

function fillEventDetail(ev) {
  const u = unitOf(ev);
  const setText = (sel, val) => { const el = $(sel); if (el) el.textContent = val; };
  setText('#evEyebrow', `${u.nombre} · ${TYPE_LABELS[ev.tipo] || 'Evento'}`);
  setText('#evTitle', ev.titulo);
  const origin = ORIGEN_LABELS[ev.origen] || '';
  setText('#evSub', `${fmtLargo(ev.fecha)}${ev.hora ? ` · ${ev.hora} h` : ''}${origin ? ` · ${origin}` : ''}`);

  const alert = $('#evAlert');
  if (alert) {
    if (ev.alerta) { alert.textContent = `⚠ ${ev.alerta}`; alert.hidden = false; }
    else { alert.hidden = true; alert.textContent = ''; }
  }

  $$('#evStatusSeg [data-estatus]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.estatus === ev.estatus)));
  const hints = {
    pendiente: 'Aún sin registrar resultado.',
    realizada: 'Asesoría realizada. No olvides indicar si generó minuta.',
    reprogramada: 'Cambia la fecha u hora en la sección siguiente; el cambio se guarda al instante.',
    cancelada: 'Asesoría cancelada; deja de contar como pendiente.'
  };
  setText('#evStatusHint', hints[ev.estatus] || '');

  const fecha = $('#evFecha'), hora = $('#evHora');
  if (fecha && fecha.value !== ev.fecha) fecha.value = ev.fecha;
  if (hora && hora.value !== ev.hora) hora.value = ev.hora;
  const fHint = $('#evFechaHint');
  if (fHint) {
    fHint.textContent = ev.hasOverride
      ? `Original: ${fmtLargo(ev.fechaOriginal)}${ev.horaOriginal ? ` · ${ev.horaOriginal} h` : ''}. Al cambiarla se ajusta el estatus a “Reprogramada”.`
      : 'Fecha original del programa. Si la cambias, el estatus pasa a “Reprogramada”.';
  }
  const resetFecha = $('#evResetFecha'); if (resetFecha) resetFecha.hidden = !ev.hasOverride;

  $$('#evMinutaSeg [data-minuta]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.minuta === ev.minuta)));
  const box = $('#evMinutaBox'); if (box) box.hidden = ev.minuta !== 'si';
  if (ev.minuta === 'si') fillMinutaBox(ev);

  const nota = $('#evNota');
  if (nota && document.activeElement !== nota && nota.value !== (ev.nota || '')) nota.value = ev.nota || '';

  const reset = $('#evReset'); if (reset) reset.disabled = Object.keys(state.registros[ev.id] || {}).length === 0;
  const del = $('#evDelete'); if (del) del.hidden = !ev.manual;
}

function fillMinutaBox(ev) {
  const linked = $('#evLinked'), suggest = $('#evSuggest'), folio = $('#evFolio'), hint = $('#evMinutaHint'), app = $('#evOpenApp');
  if (app) app.href = state.prefs.minutasUrl;
  if (linked) {
    if (ev.minutaId) {
      const m = getMinutaById(ev.minutaId);
      linked.innerHTML = `<div class="linked-card">
        <div class="lc-text"><strong>${esc(m ? m.titulo : 'Minuta vinculada')}</strong>
        <small>${m ? `${esc(fmtCortoAnio(m.fecha))} · ${esc(m.unidad)}${m.folio ? ` · Folio ${esc(m.folio)}` : ''}${m.estado ? ` · ${esc(m.estado)}` : ''}` : 'La minuta ya no está en la caché local. Sincroniza de nuevo.'}</small></div>
        <button type="button" class="btn btn-soft btn-sm" data-unlink>Desvincular</button>
      </div>`;
    } else linked.innerHTML = '';
  }
  if (suggest) {
    const sug = sugerenciasMinuta(ev).filter(m => m.id !== ev.minutaId).slice(0, 4);
    if (sug.length) {
      const prefix = ev.minutaId ? 'Otras minutas compatibles' : 'Minutas compatibles (misma fecha y unidad)';
      suggest.innerHTML = `<p class="hint" style="margin:0 0 6px">${prefix}:</p>` + sug.map(m => `<div class="linked-card suggest">
        <div class="lc-text"><strong>${esc(m.titulo)}</strong>
        <small>${esc(fmtCortoAnio(m.fecha))} · ${esc(m.unidad)}${m.folio ? ` · Folio ${esc(m.folio)}` : ''}${m.estado ? ` · ${esc(m.estado)}` : ''}</small></div>
        <button type="button" class="btn btn-primary btn-sm" data-link-minuta="${esc(m.id)}" data-event-id="${esc(ev.id)}">Vincular</button>
      </div>`).join('');
    } else if (!ev.minutaId) {
      suggest.innerHTML = `<p class="hint" style="margin:0">No hay minutas compatibles en la caché para esta fecha y unidad. Si la minuta ya existe en la app, sincroniza; si no, créala en la app y vuelve a sincronizar. También puedes anotar el folio manualmente.</p>`;
    } else suggest.innerHTML = '';
  }
  if (folio && document.activeElement !== folio && folio.value !== (ev.folio || '')) folio.value = ev.folio || '';
  if (hint) {
    const u = UNIT_BY_ID[ev.unidadId];
    hint.textContent = u && u.sinMinutas
      ? 'Esta unidad o categoría no aparece en el catálogo de minutas de la app CC: registra aquí el folio y la nota.'
      : 'Al vincular una minuta se marca “Sí” y se copia el folio automáticamente.';
  }
}

function refreshEventDetail() {
  const overlay = $('#eventOverlay');
  if (!overlay || overlay.hidden || !currentEventId) return;
  const ev = cachedEvents.find(e => e.id === currentEventId);
  if (!ev) { closeEvent(); return; }
  fillEventDetail(ev);
}

function setEventStatus(value) {
  if (!currentEventId) return;
  const r = { ...(state.registros[currentEventId] || {}) };
  if (value === 'pendiente') delete r.estatus; else r.estatus = value;
  setRecord(currentEventId, r);
  saveState();
  renderAll();
  if (value === 'realizada' && !r.minuta) showToast('Realizada. No olvides indicar si generó minuta.');
}

function onFechaHoraChange() {
  const ev = cachedEvents.find(e => e.id === currentEventId);
  if (!ev) return;
  const fechaVal = $('#evFecha').value, horaVal = $('#evHora').value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaVal) || !fechaVal.startsWith('2027-')) {
    showToast('La agenda es de 2027; elige una fecha de ese año.');
    fillEventDetail(ev);
    return;
  }
  const r = { ...(state.registros[ev.id] || {}) };
  if (fechaVal !== ev.fechaOriginal) r.fecha = fechaVal; else delete r.fecha;
  if (horaVal && horaVal !== (ev.horaOriginal || '')) r.hora = horaVal; else delete r.hora;
  const fechaOver = Object.prototype.hasOwnProperty.call(r, 'fecha');
  const horaOver = Object.prototype.hasOwnProperty.call(r, 'hora') && (r.hora || '') !== (ev.horaOriginal || '');
  const hasOver = fechaOver || horaOver;
  const est = r.estatus || 'pendiente';
  if (hasOver && est !== 'realizada') r.estatus = 'reprogramada';
  else if (!hasOver && est === 'reprogramada') delete r.estatus;
  setRecord(ev.id, r);
  saveState();
  renderAll();
  if (hasOver && est !== 'realizada') showToast('Fecha actualizada; estatus: reprogramada.', { duration: 2400 });
}

function resetCurrentRecord() {
  if (!currentEventId) return;
  if (!confirm('¿Restablecer el seguimiento de esta asesoría? Se borrarán estatus, minuta, folio, notas y fecha reprogramada.')) return;
  delete state.registros[currentEventId];
  saveState();
  renderAll();
  showToast('Seguimiento restablecido.');
}

function deleteCurrentManual() {
  if (!currentEventId) return;
  const ev = cachedEvents.find(e => e.id === currentEventId);
  if (!ev || !ev.manual) return;
  if (!confirm('¿Eliminar este evento manual de la agenda? Esta acción no se puede deshacer.')) return;
  state.manuales = state.manuales.filter(m => m.id !== ev.id);
  delete state.registros[ev.id];
  saveState();
  closeEvent();
  renderAll();
  showToast('Evento manual eliminado.');
}

/* ---------- Alta manual ---------- */
function updateAddHint(autoTipo = false) {
  const sel = $('#addUnit'); if (!sel) return;
  const u = UNIT_BY_ID[sel.value];
  const hint = $('#addHint'), title = $('#addTitulo'), tipoSel = $('#addTipo');
  if (!u) return;
  if (autoTipo && tipoSel && u.tipoSugerido) tipoSel.value = u.tipoSugerido;
  if (u.id === 'coord') {
    if (hint) hint.textContent = 'Evento de coordinación o reunión estatal (sin patrón).';
    if (title) title.placeholder = 'Ej. Reunión estatal de coordinación';
  } else if (u.esCategoria) {
    if (hint) hint.textContent = `${u.nombre} es una categoría de Configuracion (no una unidad): el evento quedará como manual.`;
    if (title) title.placeholder = `Ej. ${u.nombre}`;
  } else if (u.sinPatron) {
    if (hint) hint.textContent = `${u.nombre} no tiene patrón histórico: el evento quedará como manual.`;
    if (title) title.placeholder = `Ej. Asesoría ${u.corto}`;
  } else {
    if (hint) hint.textContent = `Se agregará como evento manual además de las asesorías de patrón de ${u.corto}.`;
    if (title) title.placeholder = `Ej. Asesoría extraordinaria ${u.corto}`;
  }
}
function openAdd(opts = {}) {
  const unitSel = $('#addUnit'), tipoSel = $('#addTipo'), fecha = $('#addFecha'), hora = $('#addHora'), titulo = $('#addTitulo');
  if (!unitSel) return;
  const unitId = opts.unidad && UNIT_BY_ID[opts.unidad] ? opts.unidad : 'umf37';
  unitSel.value = unitId;
  const u = UNIT_BY_ID[unitId] || {};
  tipoSel.value = opts.tipo && TYPE_LABELS[opts.tipo] ? opts.tipo : (u.tipoSugerido || 'asesoria');
  const f = opts.fecha || ui.selectedDate;
  fecha.value = /^\d{4}-\d{2}-\d{2}$/.test(f) && f.startsWith('2027-') ? f : '2027-01-04';
  hora.value = '';
  titulo.value = '';
  updateAddHint();
  openOverlay($('#addOverlay'));
}
function submitAdd(e) {
  if (e) e.preventDefault();
  const fecha = $('#addFecha').value;
  const unidadId = $('#addUnit').value;
  const tipo = $('#addTipo').value;
  const hora = $('#addHora').value;
  const titulo = $('#addTitulo').value.trim().slice(0, 90);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !fecha.startsWith('2027-')) { showToast('Indica una fecha válida de 2027.'); $('#addFecha').focus(); return; }
  if (!UNIT_BY_ID[unidadId]) { showToast('Selecciona una unidad válida.'); return; }
  if (!TYPE_LABELS[tipo]) { showToast('Selecciona un tipo de evento válido.'); return; }
  const id = `man_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  state.manuales.push({ id, fecha, hora, unidadId, tipo, titulo, createdAt: new Date().toISOString() });
  if (ui.calUnit !== 'todas' && ui.calUnit !== unidadId) ui.calUnit = 'todas';
  if (ui.calStatus !== 'todas' && ui.calStatus !== 'pendiente') ui.calStatus = 'todas';
  ui.selectedDate = fecha;
  ui.month = Number(fecha.slice(5, 7)) - 1;
  saveState();
  closeOverlay($('#addOverlay'));
  renderAll();
  setView('calendario', { scroll: false });
  const grid = $('#view-calendario'); if (grid) grid.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  showToast('Evento agregado a la agenda.', { actionLabel: 'Ver detalle', duration: 5200, onAction: () => openEvent(id) });
}

/* ---------- Ajustes, respaldo y CSV ---------- */
function openSettings() {
  refreshSettings();
  openOverlay($('#settingsOverlay'));
}
function exportBackup() {
  const payload = { app: 'Agenda 2027 · Asesorías y Minutas', version: 1, exportadoEn: new Date().toISOString(), state };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `agenda_asesorias_2027_${todayYMD().replace(/-/g, '')}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  showToast('Respaldo JSON exportado.');
}
function importBackupFile(file) {
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) { showToast('El archivo es demasiado grande para ser un respaldo de la agenda.'); return; }
  const reader = new FileReader();
  reader.onerror = () => showToast('No se pudo leer el archivo.');
  reader.onload = () => {
    let parsed;
    try { parsed = JSON.parse(String(reader.result)); } catch (err) { showToast('El archivo no es un JSON válido.'); return; }
    const raw = parsed && typeof parsed === 'object' && parsed.state && typeof parsed.state === 'object' ? parsed.state : parsed;
    const looksValid = raw && typeof raw === 'object' && !Array.isArray(raw) && ('registros' in raw || 'prefs' in raw || 'manuales' in raw);
    if (!looksValid) { showToast('El archivo no parece un respaldo de la agenda.'); return; }
    if (!confirm('¿Importar este respaldo? Se reemplazarán las preferencias, el seguimiento, los eventos manuales y la caché de minutas actuales.')) return;
    state = migrateState(raw);
    saveState();
    ui.segLimit = SEG_PAGE; ui.minutasLimit = MIN_PAGE; ui.segSearch = ''; ui.minutasQuery = '';
    const si = $('#segSearch'); if (si) si.value = '';
    const mi = $('#minSearch'); if (mi) mi.value = '';
    renderAll();
    refreshSettings();
    showToast(`Respaldo importado: ${Object.keys(state.registros).length} registros de seguimiento y ${state.manuales.length} eventos manuales.`);
  };
  reader.readAsText(file);
}
function exportCsv() {
  const q = normalizeText(ui.segSearch || '');
  const rows = cachedEvents.filter(ev => esTrack(ev) && matchesFilters(ev, ui.segUnit, ui.segStatus) && (!q || eventHaystack(ev).includes(q))).sort(byFechaHora);
  const qcell = v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
  const head = ['Fecha', 'Hora', 'Unidad', 'Tipo', 'Titulo', 'Estatus', 'Minuta', 'Folio', 'MinutaID', 'FechaOriginal', 'Nota', 'Origen', 'ID'];
  const lines = [head.map(qcell).join(',')];
  for (const ev of rows) {
    const u = unitOf(ev);
    const minuta = ev.minuta === 'si' ? 'Sí' : ev.minuta === 'no' ? 'No' : 'Sin registrar';
    lines.push([ev.fecha, ev.hora, u.nombre, TYPE_LABELS[ev.tipo] || ev.tipo, ev.titulo, ev.estatus, minuta, ev.folio, ev.minutaId, ev.hasOverride ? ev.fechaOriginal : '', ev.nota, ORIGEN_LABELS[ev.origen] || ev.origen, ev.id].map(qcell).join(','));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `agenda_2027_seguimiento_${todayYMD().replace(/-/g, '')}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  showToast(`${rows.length} evento${rows.length === 1 ? '' : 's'} exportado${rows.length === 1 ? '' : 's'} a CSV.`);
}

/* ---------- Eventos de interfaz ---------- */
function handleDocumentClick(e) {
  const t = e.target.closest('[data-open-event],[data-quick],[data-add-date],[data-add-unit],[data-unit-seg],[data-unit-cal],[data-link-minuta],[data-sync-minutas],[data-clear-seg],[data-clear-min],[data-unlink]');
  if (!t) return;
  if (t.dataset.openEvent) { openEvent(t.dataset.openEvent); return; }
  if (t.dataset.quick) {
    if (t.dataset.quick === 'realizada') toggleRealizada(t.dataset.id);
    else if (t.dataset.quick === 'minuta') toggleMinutaQuick(t.dataset.id);
    return;
  }
  if (t.dataset.addDate) { openAdd({ fecha: t.dataset.addDate, unidad: t.dataset.addUnit }); return; }
  if (t.dataset.addUnit) { openAdd({ unidad: t.dataset.addUnit, fecha: ui.selectedDate }); return; }
  if (t.dataset.unitSeg) {
    ui.segUnit = t.dataset.unitSeg; ui.segStatus = 'todas'; ui.segLimit = SEG_PAGE;
    setView('seguimiento');
    return;
  }
  if (t.dataset.unitCal) {
    ui.calUnit = t.dataset.unitCal; ui.calStatus = 'todas';
    const first = cachedEvents.filter(ev => esTrack(ev) && ev.unidadId === ui.calUnit).sort(byFechaHora)[0];
    if (first) { ui.selectedDate = first.fecha; ui.month = Number(first.fecha.slice(5, 7)) - 1; }
    setView('calendario');
    return;
  }
  if (t.dataset.linkMinuta) {
    if (linkMinuta(t.dataset.eventId, t.dataset.linkMinuta)) {
      saveState();
      renderAll();
      showToast('Minuta vinculada a la asesoría.');
      openEvent(t.dataset.eventId);
    }
    return;
  }
  if (t.dataset.syncMinutas !== undefined) { fetchMinutas(); return; }
  if (t.dataset.clearSeg !== undefined) {
    ui.segUnit = 'todas'; ui.segStatus = 'todas'; ui.segSearch = ''; ui.segLimit = SEG_PAGE;
    const s = $('#segSearch'); if (s) s.value = '';
    renderSeguimiento();
    return;
  }
  if (t.dataset.clearMin !== undefined) {
    ui.minutasQuery = ''; ui.minutasLimit = MIN_PAGE;
    const s = $('#minSearch'); if (s) s.value = '';
    renderMinutas();
    return;
  }
  if (t.dataset.unlink !== undefined && currentEventId) {
    unlinkMinuta(currentEventId);
    saveState();
    renderAll();
    showToast('Minuta desvinculada. Puedes vincular otra o anotar el folio.');
  }
}

function bindEvents() {
  document.addEventListener('click', handleDocumentClick);

  // Tabs
  $$('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => setView(btn.dataset.view));
    btn.addEventListener('keydown', e => {
      const i = VIEWS.indexOf(btn.dataset.view);
      let next = null;
      if (e.key === 'ArrowRight') next = VIEWS[(i + 1) % VIEWS.length];
      else if (e.key === 'ArrowLeft') next = VIEWS[(i - 1 + VIEWS.length) % VIEWS.length];
      else if (e.key === 'Home') next = VIEWS[0];
      else if (e.key === 'End') next = VIEWS[VIEWS.length - 1];
      if (next) { e.preventDefault(); setView(next, { scroll: true, focusTab: true }); }
    });
  });

  // Calendario
  const grid = $('#calGrid');
  if (grid) {
    grid.addEventListener('click', e => {
      const cell = e.target.closest('[data-date]');
      if (cell) selectDate(cell.dataset.date, { scrollDay: true });
    });
    grid.addEventListener('keydown', e => {
      const cell = e.target.closest('[data-date]');
      if (!cell) return;
      const deltas = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
      if (!(e.key in deltas)) return;
      e.preventDefault();
      const next = addDaysYMD(cell.dataset.date, deltas[e.key]);
      if (!next.startsWith('2027-')) return;
      ui.selectedDate = next; ui.month = Number(next.slice(5, 7)) - 1;
      renderCalendar(); renderDay();
      const target = $(`#calGrid [data-date="${next}"]`);
      if (target) target.focus({ preventScroll: true });
    });
  }
  const calPrev = $('#calPrev'), calNext = $('#calNext');
  if (calPrev) calPrev.addEventListener('click', () => moveMonth(-1));
  if (calNext) calNext.addEventListener('click', () => moveMonth(1));
  const backCal = $('#backCal');
  if (backCal) backCal.addEventListener('click', () => {
    const panel = $('.cal-panel'); if (panel) panel.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
    const current = $('#calGrid .cal-cell.selected'); if (current) current.focus({ preventScroll: true });
  });
  const calUnit = $('#calUnit'), calStatus = $('#calStatus');
  if (calUnit) calUnit.addEventListener('change', () => { ui.calUnit = calUnit.value; renderCalendar(); renderDay(); });
  if (calStatus) calStatus.addEventListener('change', () => { ui.calStatus = calStatus.value; renderCalendar(); renderDay(); });

  // Seguimiento
  const segUnit = $('#segUnit'), segStatus = $('#segStatus'), segSearch = $('#segSearch');
  if (segUnit) segUnit.addEventListener('change', () => { ui.segUnit = segUnit.value; ui.segLimit = SEG_PAGE; renderSeguimiento(); });
  if (segStatus) segStatus.addEventListener('change', () => { ui.segStatus = segStatus.value; ui.segLimit = SEG_PAGE; renderSeguimiento(); });
  if (segSearch) segSearch.addEventListener('input', () => { ui.segSearch = segSearch.value; ui.segLimit = SEG_PAGE; renderSeguimiento(); });
  const segMore = $('#segMore');
  if (segMore) segMore.addEventListener('click', () => { ui.segLimit += SEG_PAGE; renderSeguimiento(); });
  const segExport = $('#segExport');
  if (segExport) segExport.addEventListener('click', exportCsv);

  // Minutas
  const minSearch = $('#minSearch');
  if (minSearch) minSearch.addEventListener('input', () => { ui.minutasQuery = minSearch.value; ui.minutasLimit = MIN_PAGE; renderMinutas(); });
  const minMore = $('#minMore');
  if (minMore) minMore.addEventListener('click', () => { ui.minutasLimit += MIN_PAGE; renderMinutas(); });
  ['#minSyncBtn', '#dockSync', '#cloudBadge'].forEach(sel => {
    const el = $(sel); if (el) el.addEventListener('click', () => fetchMinutas());
  });

  // FAB y agregar
  ['#fabAdd', '#dockAdd'].forEach(sel => { const el = $(sel); if (el) el.addEventListener('click', () => openAdd()); });
  const addForm = $('#addForm');
  if (addForm) addForm.addEventListener('submit', submitAdd);
  const addUnit = $('#addUnit');
  if (addUnit) addUnit.addEventListener('change', () => updateAddHint(true));
  ['#addClose', '#addCancel'].forEach(sel => { const el = $(sel); if (el) el.addEventListener('click', () => closeOverlay($('#addOverlay'))); });

  // Hero
  const nextGo = $('#nextGo');
  if (nextGo) nextGo.addEventListener('click', () => { if (ui.nextEventId) openEvent(ui.nextEventId); });
  const openSettingsBtn = $('#openSettings');
  if (openSettingsBtn) openSettingsBtn.addEventListener('click', openSettings);

  // Detalle de evento
  const overlay = $('#eventOverlay');
  if (overlay) overlay.addEventListener('click', e => { if (e.target === overlay) closeEvent(); });
  const evClose = $('#evClose'), evDone = $('#evDone');
  if (evClose) evClose.addEventListener('click', closeEvent);
  if (evDone) evDone.addEventListener('click', closeEvent);
  const evStatusSeg = $('#evStatusSeg');
  if (evStatusSeg) evStatusSeg.addEventListener('click', e => { const b = e.target.closest('[data-estatus]'); if (b) setEventStatus(b.dataset.estatus); });
  const evMinutaSeg = $('#evMinutaSeg');
  if (evMinutaSeg) evMinutaSeg.addEventListener('click', e => {
    const b = e.target.closest('[data-minuta]');
    if (!b || !currentEventId) return;
    applyMinuta(currentEventId, b.dataset.minuta);
    saveState();
    renderAll();
  });
  const evFecha = $('#evFecha'), evHora = $('#evHora');
  if (evFecha) evFecha.addEventListener('change', onFechaHoraChange);
  if (evHora) evHora.addEventListener('change', onFechaHoraChange);
  const evResetFecha = $('#evResetFecha');
  if (evResetFecha) evResetFecha.addEventListener('click', () => {
    if (!currentEventId) return;
    restoreEventDate(currentEventId);
    saveState(); renderAll();
    showToast('Fecha original restablecida.');
  });
  const evReset = $('#evReset'); if (evReset) evReset.addEventListener('click', resetCurrentRecord);
  const evDelete = $('#evDelete'); if (evDelete) evDelete.addEventListener('click', deleteCurrentManual);
  const evNota = $('#evNota');
  if (evNota) {
    evNota.addEventListener('input', () => {
      if (!currentEventId) return;
      clearTimeout(notaTimer);
      const id = currentEventId, val = evNota.value.trim().slice(0, 1200);
      notaTimer = setTimeout(() => {
        setViewRecord(id, 'nota', val); saveState();
      }, 500);
    });
    evNota.addEventListener('blur', () => {
      if (!currentEventId) return;
      clearTimeout(notaTimer);
      setViewRecord(currentEventId, 'nota', evNota.value.trim().slice(0, 1200));
      saveState();
    });
  }
  const evFolio = $('#evFolio');
  if (evFolio) {
    evFolio.addEventListener('input', () => {
      if (!currentEventId) return;
      clearTimeout(folioTimer);
      const id = currentEventId, val = evFolio.value.trim().slice(0, 30);
      folioTimer = setTimeout(() => {
        setViewRecord(id, 'folio', val); saveState();
      }, 450);
    });
    evFolio.addEventListener('blur', () => {
      if (!currentEventId) return;
      clearTimeout(folioTimer);
      setViewRecord(currentEventId, 'folio', evFolio.value.trim().slice(0, 30));
      saveState();
    });
  }

  // Ajustes
  const settingsOverlay = $('#settingsOverlay');
  if (settingsOverlay) {
    settingsOverlay.addEventListener('click', e => { if (e.target === settingsOverlay) closeOverlay(settingsOverlay); });
    settingsOverlay.addEventListener('change', e => {
      const inp = e.target.closest('input[data-pref-key]');
      if (!inp) return;
      const kind = inp.dataset.prefKind, key = inp.dataset.prefKey;
      if (!state.prefs[kind] || !(key in state.prefs[kind])) return;
      state.prefs[kind][key] = inp.checked;
      saveState();
      renderAll();
      refreshSettings();
      showToast('Programación actualizada.', { duration: 1800 });
    });
  }
  ['#settingsClose', '#settingsDone'].forEach(sel => { const el = $(sel); if (el) el.addEventListener('click', () => closeOverlay($('#settingsOverlay'))); });
  const resetPrefs = $('#resetPrefs');
  if (resetPrefs) resetPrefs.addEventListener('click', () => {
    const d = defaultPrefs();
    state.prefs.patrones = d.patrones; state.prefs.reglas = d.reglas;
    saveState(); renderAll(); refreshSettings();
    showToast('Patrones y reglas restablecidos a la propuesta inicial.');
  });
  const urlForm = $('#minutasUrlForm');
  if (urlForm) urlForm.addEventListener('submit', e => {
    e.preventDefault();
    const inp = $('#minutasUrlInput');
    let val = (inp.value || '').trim();
    let ok = false;
    try { const u = new URL(val); ok = u.protocol === 'http:' || u.protocol === 'https:'; } catch (err) { ok = false; }
    if (!ok) { showToast('Escribe una URL válida que empiece con http:// o https://'); inp.focus(); return; }
    state.prefs.minutasUrl = val;
    saveState(); refreshSettings(); renderAll();
    showToast('Enlace a la app de minutas guardado.');
  });
  const exportBtn = $('#exportBtn'); if (exportBtn) exportBtn.addEventListener('click', exportBackup);
  const importBtn = $('#importBtn'), importFile = $('#importFile');
  if (importBtn && importFile) {
    importBtn.addEventListener('click', () => { importFile.value = ''; importFile.click(); });
    importFile.addEventListener('change', () => { const f = importFile.files && importFile.files[0]; importBackupFile(f); });
  }
  const clearTracking = $('#clearTracking');
  if (clearTracking) clearTracking.addEventListener('click', () => {
    const n = Object.keys(state.registros).length;
    if (!n) { showToast('No hay seguimiento capturado.'); return; }
    if (!confirm(`¿Borrar todo el seguimiento capturado (${n} registros)? Se conservarán preferencias, eventos manuales y minutas en caché.`)) return;
    state.registros = {};
    saveState(); renderAll(); refreshSettings();
    showToast('Seguimiento borrado.');
  });
  const resetAll = $('#resetAll');
  if (resetAll) resetAll.addEventListener('click', () => {
    if (!confirm('¿Restablecer todo? Se borrarán preferencias, seguimiento, eventos manuales y la caché de minutas de este dispositivo.')) return;
    state = defaultState();
    saveState();
    ui.calUnit = 'todas'; ui.calStatus = 'todas'; ui.segUnit = 'todas'; ui.segStatus = 'pendiente';
    ui.segSearch = ''; ui.minutasQuery = ''; ui.segLimit = SEG_PAGE; ui.minutasLimit = MIN_PAGE;
    const s = $('#segSearch'); if (s) s.value = '';
    const mi = $('#minSearch'); if (mi) mi.value = '';
    cloudState.status = 'idle'; cloudState.count = 0; cloudState.error = '';
    renderAll(); refreshSettings();
    showToast('Agenda restablecida.');
    if (navigator.onLine !== false) fetchMinutas({ silent: true, force: true });
  });

  // Teclado global y conectividad
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') { const top = topOverlay(); if (top) { if (top.id === 'eventOverlay') closeEvent(); else closeOverlay(top); } }
  });
  window.addEventListener('online', () => { if (cloudState.status === 'error') fetchMinutas({ silent: true }); });
}

/* ---------- Service worker ---------- */
function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  if (!/^https?:$/.test(location.protocol)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(err => console.warn('Service worker no registrado:', err));
  });
}

/* ---------- Inicio ---------- */
function init() {
  // Cargar el estado guardado antes de cualquier render o sincronización:
  // sin esto, cada recarga arrancaría vacía y sobrescribiría el seguimiento.
  state = loadState();
  saveState();
  initSelects();
  renderLegend();
  buildSwitchLists();
  const hoy = todayYMD();
  if (hoy.startsWith('2027-')) {
    ui.selectedDate = hoy;
    ui.month = Number(hoy.slice(5, 7)) - 1;
  }
  bindEvents();
  setView('calendario', { scroll: false });
  renderAll();
  refreshSettings();
  if (navigator.onLine !== false) fetchMinutas({ silent: true });
  registerSW();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
