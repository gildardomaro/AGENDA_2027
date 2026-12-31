/* ============================================================
   Agenda 2027 · generación de eventos, vínculo con minutas y Firestore
   ============================================================ */

function defaultTitleFor(tipo, u) {
  if (u.esCategoria) return u.nombre;
  if (tipo === 'asesoria') return `Asesoría ${u.corto}`;
  if (tipo === 'comite') return u.id === 'cicasep' ? 'Comité CICASEP' : `Comité ${u.corto}`;
  if (tipo === 'reunion') return `Reunión ${u.corto}`;
  if (tipo === 'capacitacion') return `Capacitación ${u.corto}`;
  return `Evento ${u.corto}`;
}

// Genera los eventos base con las preferencias indicadas (sin datos manuales
// ni seguimiento). Es una función pura para poder contar escenarios en Ajustes.
function baseEvents(prefs) {
  const evs = [];
  const rules = prefs.reglas || {};
  const pats = prefs.patrones || {};
  const blocked = (ymd) => (rules.omitirVacaciones && VAC_BY_DATE[ymd]) || (rules.omitirFestivos && HOLIDAYS[ymd]);

  const addPattern = (fecha, unidadId, tipo, patronId, extra = {}) => {
    const u = UNIT_BY_ID[unidadId];
    evs.push({
      id: `${fecha}__${unidadId}__${tipo}`,
      fecha, hora: '', unidadId, tipo, patronId,
      origen: tipo === 'comite' ? 'oficial' : 'patron',
      contexto: false, color: u.color, titulo: tipo === 'comite' ? 'CICASEP · Comité' : `Asesoría ${u.corto}`,
      detalle: u.patronTxt || '', ...extra
    });
  };

  if (pats.pat_umf37) {
    for (const d of DAYS_2027) if ((d.weekday === 2 || d.weekday === 4) && !blocked(d.ymd)) addPattern(d.ymd, 'umf37', 'asesoria', 'pat_umf37');
  }
  // Programación 2027 de las unidades a cargo (distribución de unidades):
  // UMF 37 semanal mar/jue; HGZ 49 y HGP 2 quincenales miércoles alternados;
  // UMFH 6 (Ahome) mensual lunes; UMFH 15 (Juan José Ríos) mensual jueves.
  if (pats.pat_hgz49) {
    for (let m = 1; m <= 12; m++) {
      for (const n of [1, 3]) {
        const fecha = nthWeekday(YEAR, m, 3, n); // miércoles
        if (fecha && !blocked(fecha)) addPattern(fecha, 'hgz49', 'asesoria', 'pat_hgz49');
      }
    }
  }
  if (pats.pat_hgp2) {
    for (let m = 1; m <= 12; m++) {
      for (const n of [2, 4]) {
        const fecha = nthWeekday(YEAR, m, 3, n); // miércoles
        if (fecha && !blocked(fecha)) addPattern(fecha, 'hgp2', 'asesoria', 'pat_hgp2');
      }
    }
  }
  if (pats.pat_umfh6) {
    for (let m = 1; m <= 12; m++) {
      const fecha = nthWeekday(YEAR, m, 1, 1); // 1.° lunes
      if (fecha && !blocked(fecha)) addPattern(fecha, 'umfh6', 'asesoria', 'pat_umfh6');
    }
  }
  if (pats.pat_umfh15) {
    for (let m = 1; m <= 12; m++) {
      const fecha = nthWeekday(YEAR, m, 4, 1); // 1.° jueves
      if (fecha && !blocked(fecha)) addPattern(fecha, 'umfh15', 'asesoria', 'pat_umfh15');
    }
  }
  if (pats.pat_cicasep) {
    for (let m = 1; m <= 12; m++) {
      const fecha = nthWeekday(YEAR, m, 3, 1);
      const extra = {};
      const vac = VAC_BY_DATE[fecha];
      if (vac) extra.alerta = `Coincide con ${vac.nombre.toLowerCase()} (${fmtRangoCorto(vac)}); se mantiene por ser fecha oficial del PROG2027.`;
      addPattern(fecha, 'cicasep', 'comite', 'pat_cicasep', extra);
    }
  }

  // Contexto de calendario: festivos y vacaciones.
  for (const [fecha, nombre] of Object.entries(HOLIDAYS)) {
    evs.push({
      id: `fest_${fecha}`, fecha, hora: '', unidadId: '_festivo', tipo: 'festivo', contexto: true,
      origen: 'calendario', color: colorCategoria('FESTIVOS'), titulo: nombre, detalle: 'Día inhábil'
    });
  }
  for (const v of VACACIONES) {
    for (const fecha of eachYMD(v.inicio, v.fin)) {
      evs.push({
        id: `vac_${v.id}_${fecha}`, fecha, hora: '', unidadId: '_vacaciones', tipo: 'vacaciones', contexto: true,
        origen: 'calendario', color: colorCategoria('VACACIONES'), titulo: v.nombre,
        detalle: `${fmtCortoAnio(v.inicio)} al ${fmtCortoAnio(v.fin)}`, rangoId: v.id
      });
    }
  }
  return evs;
}

function decorateEvent(ev) {
  if (ev.contexto) {
    return { ...ev, r: {}, estatus: 'contexto', minuta: '', minutaId: '', folio: '', nota: '', fechaOriginal: ev.fecha, horaOriginal: '', hasOverride: false, oculto: false };
  }
  const r = state.registros[ev.id] || {};
  const fecha = (typeof r.fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.fecha)) ? r.fecha : ev.fecha;
  const hora = Object.prototype.hasOwnProperty.call(r, 'hora') ? String(r.hora || '') : String(ev.hora || '');
  const estatus = r.estatus || 'pendiente';
  const minuta = r.minuta || '';
  const hasFechaOverride = Object.prototype.hasOwnProperty.call(r, 'fecha') && r.fecha !== ev.fecha;
  const hasHoraOverride = Object.prototype.hasOwnProperty.call(r, 'hora') && (r.hora || '') !== (ev.hora || '');
  const hasOverride = hasFechaOverride || hasHoraOverride;
  let alerta = ev.alerta || '';
  if (hasFechaOverride) {
    const vac = VAC_BY_DATE[fecha];
    const fest = HOLIDAYS[fecha];
    if (vac) alerta = `Fecha reprogramada dentro de ${vac.nombre.toLowerCase()} (${fmtRangoCorto(vac)}).`;
    else if (fest) alerta = `Fecha reprogramada en día inhábil (${fest}).`;
    else alerta = '';
  }
  return {
    ...ev, r, fecha, hora, estatus, minuta, minutaId: r.minutaId || '', folio: r.folio || '', nota: r.nota || '',
    fechaOriginal: ev.fecha, horaOriginal: ev.hora || '', hasOverride, alerta, oculto: !!r.omitida
  };
}

function computeEvents() {
  const base = baseEvents(state.prefs);
  const manual = state.manuales.map(m => {
    const u = UNIT_BY_ID[m.unidadId];
    if (!u) return null;
    const tipo = TYPE_LABELS[m.tipo] ? m.tipo : 'asesoria';
    return {
      id: m.id, fecha: m.fecha, hora: m.hora || '', unidadId: m.unidadId, tipo,
      titulo: (m.titulo && m.titulo.trim()) ? m.titulo.trim() : defaultTitleFor(tipo, u),
      detalle: `${TYPE_LABELS[tipo]} · evento manual`, patronId: null, origen: 'manual', manual: true,
      contexto: false, color: u.color
    };
  }).filter(Boolean);
  return base.concat(manual).map(decorateEvent).filter(e => !e.oculto);
}

function porAtender(ev) { return ev.estatus === 'pendiente' || ev.estatus === 'reprogramada'; }
function esTrack(ev) { return !ev.contexto; }
function byFechaHora(a, b) {
  return a.fecha.localeCompare(b.fecha) || (a.hora || '').localeCompare(b.hora || '') || a.titulo.localeCompare(b.titulo, 'es');
}
function matchesFilters(ev, unit, status) {
  if (ev.contexto) return unit === 'todas' && status === 'todas';
  if (unit !== 'todas' && ev.unidadId !== unit) return false;
  switch (status) {
    case 'todas': return true;
    case 'pendiente': return porAtender(ev);
    case 'reprogramada': return ev.estatus === 'reprogramada';
    case 'con_minuta': return ev.minuta === 'si';
    case 'sin_minuta': return ev.estatus === 'realizada' && ev.minuta !== 'si';
    default: return ev.estatus === status;
  }
}

/* ---------- Vínculo con minutas ---------- */
function getMinutaById(id) { return state.minutasCache.find(m => m.id === id) || null; }
function getLinkedEventId(minutaId) {
  if (!minutaId) return null;
  for (const [eid, r] of Object.entries(state.registros)) {
    if (r && r.minutaId === minutaId) return eid;
  }
  return null;
}
function minutaMatchesEvent(m, ev) {
  if (!m || !ev || ev.contexto || !m.fecha || m.fecha !== ev.fecha) return false;
  const u = UNIT_BY_ID[ev.unidadId];
  if (u && u.firestore && m.unidad === u.firestore) return true;
  if (ev.unidadId === 'cicasep' && m.unidad === 'HGZ 49 Los Mochis') return true;
  return false;
}
function minutasCompatibles(ev) {
  return state.minutasCache.filter(m => minutaMatchesEvent(m, ev))
    .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || (a.folio || '').localeCompare(b.folio || ''));
}
function sugerenciasMinuta(ev) {
  if (!ev || ev.contexto) return [];
  return minutasCompatibles(ev).filter(m => {
    const linked = getLinkedEventId(m.id);
    return !linked || linked === ev.id;
  });
}
function applyMinuta(id, val) {
  const r = { ...(state.registros[id] || {}) };
  if (val === 'si') {
    r.minuta = 'si';
  } else if (val === 'no') {
    r.minuta = 'no'; delete r.minutaId; delete r.folio;
  } else {
    delete r.minuta; delete r.minutaId; delete r.folio;
  }
  setRecord(id, r);
}
function linkMinuta(eventId, minutaId) {
  const m = getMinutaById(minutaId);
  if (!m) { showToast('La minuta ya no está en la caché local. Sincroniza de nuevo.'); return false; }
  const linked = getLinkedEventId(minutaId);
  if (linked && linked !== eventId) { showToast('Esa minuta ya está vinculada a otra asesoría.'); return false; }
  const r = { ...(state.registros[eventId] || {}) };
  r.minuta = 'si';
  r.minutaId = m.id;
  if (m.folio) r.folio = m.folio;
  setRecord(eventId, r);
  return true;
}
function unlinkMinuta(eventId) {
  const r = { ...(state.registros[eventId] || {}) };
  delete r.minutaId;
  setRecord(eventId, r);
}
function restoreEventDate(id) {
  const r = { ...(state.registros[id] || {}) };
  delete r.fecha; delete r.hora;
  if (r.estatus === 'reprogramada') delete r.estatus;
  setRecord(id, r);
}

/* ---------- Firestore (solo lectura) ---------- */
function parseMinutaDoc(doc) {
  const id = String(doc.name || '').split('/').pop();
  const f = doc.fields || {};
  const val = (k) => {
    const v = f[k];
    if (!v) return '';
    if ('stringValue' in v) return v.stringValue;
    if ('integerValue' in v) return String(v.integerValue);
    if ('doubleValue' in v) return String(v.doubleValue);
    if ('booleanValue' in v) return String(v.booleanValue);
    if ('timestampValue' in v) return String(v.timestampValue);
    return '';
  };
  const tipo = val('tipo');
  if (!(tipo === 'minuta' || id.startsWith('minuta_'))) return null;
  return {
    id, tipo: 'minuta', fecha: String(val('fecha') || '').slice(0, 10),
    unidad: String(val('unidad') || 'Sin unidad'), folio: String(val('folio') || ''),
    titulo: String(val('titulo') || 'Minuta sin título'), lugar: String(val('lugar') || ''),
    estado: String(val('estado') || ''), asesor: String(val('asesor') || '')
  };
}
function fmtSyncTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return d.toLocaleString('es-MX', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  } catch (err) {
    return d.toISOString().slice(0, 16).replace('T', ' ');
  }
}
function cloudStatusClass() {
  return cloudState.status === 'ok' ? 'ok' : cloudState.status === 'loading' ? 'loading' : cloudState.status === 'error' ? 'error' : 'idle';
}
function updateCloudUi() {
  const cls = cloudStatusClass();
  const dot = $('#cloudDot'); if (dot) dot.className = 'dot ' + cls;
  const text = $('#cloudText');
  if (text) {
    if (cloudState.status === 'loading') text.textContent = 'Sincronizando minutas…';
    else if (cloudState.status === 'ok') text.textContent = `Minutas: ${cloudState.count}`;
    else if (cloudState.status === 'error') text.textContent = state.minutasCache.length ? `Minutas: ${state.minutasCache.length} (local)` : 'Minutas sin conexión';
    else text.textContent = 'Minutas: por sincronizar';
  }
  const badge = $('#cloudBadge');
  if (badge) {
    badge.title = cloudState.status === 'error'
      ? `Sin conexión con Firestore. ${cloudState.error || ''} Se conserva la caché local.`
      : cloudState.status === 'ok' ? `Firestore en línea · última sincronización ${fmtSyncTime(state.minutasSync)}` : 'Sincronizar minutas desde Firestore';
  }
  const dock = $('#dockSync');
  if (dock) { dock.classList.toggle('spin', cloudState.status === 'loading'); dock.disabled = cloudState.status === 'loading'; }
  const mbtn = $('#minSyncBtn');
  if (mbtn) {
    mbtn.disabled = cloudState.status === 'loading';
    const lbl = $('#minSyncLabel'); if (lbl) lbl.textContent = cloudState.status === 'loading' ? 'Sincronizando…' : 'Sincronizar';
  }
  const info = $('#minSyncInfo');
  if (info) {
    let msg = '';
    if (cloudState.status === 'loading') msg = 'Consultando Firestore…';
    else if (cloudState.status === 'ok') msg = `Firestore en línea · ${cloudState.count} minutas · última sincronización ${fmtSyncTime(state.minutasSync)}`;
    else if (cloudState.status === 'error') msg = `Sin conexión con Firestore${state.minutasCache.length ? ` · se muestran ${state.minutasCache.length} minutas en caché` : ''}. ${cloudState.error || ''}`;
    else msg = 'Aún no se han sincronizado las minutas. Pulsa Sincronizar.';
    info.innerHTML = `<span class="dot ${cls}"></span><span>${esc(msg)}</span>`;
  }
}
let syncController = null;
let syncSeq = 0;
let syncWarned = false;
// Solo se piden los campos que la agenda usa: reduce mucho el peso de la respuesta
// (la colección incluye asistentes y otros campos que la agenda no necesita).
const MINUTAS_FIELDS = ['tipo', 'titulo', 'unidad', 'fecha', 'folio', 'lugar', 'estado', 'asesor'];
const MINUTAS_FIELD_MASK = MINUTAS_FIELDS.map(f => `&mask.fieldPaths=${encodeURIComponent(f)}`).join('');
const MINUTAS_TIMEOUT_MS = 25000;

async function fetchMinutas({ silent = false, force = false } = {}) {
  // Una sincronización nueva invalida la anterior (p. ej. tras "Restablecer todo").
  if (syncing && !force) return false;
  const seq = ++syncSeq;
  if (syncController) { try { syncController.abort(); } catch (err) { /* ya abortado */ } }
  const controller = new AbortController();
  syncController = controller;
  let timedOut = false;
  // Tiempo máximo total: si la red se estanca, se libera el botón y se conserva
  // la caché local en lugar de dejar la app "Sincronizando…" indefinidamente.
  const timer = setTimeout(() => { timedOut = true; try { controller.abort(); } catch (err) { /* nada */ } }, MINUTAS_TIMEOUT_MS);
  syncing = true;
  cloudState.status = 'loading'; cloudState.error = '';
  updateCloudUi();
  try {
    const docs = [];
    let token = '';
    for (let page = 0; page < MAX_FS_PAGES; page++) {
      const url = `${FS.base}/${FS.collection}?key=${encodeURIComponent(FS.apiKey)}&pageSize=${MINUTAS_PAGE_SIZE}${MINUTAS_FIELD_MASK}` + (token ? `&pageToken=${encodeURIComponent(token)}` : '');
      let res;
      try {
        res = await fetch(url, { cache: 'no-store', signal: controller.signal });
      } catch (err) {
        if (seq !== syncSeq) return false;
        throw new Error(timedOut ? `tiempo de espera agotado (${Math.round(MINUTAS_TIMEOUT_MS / 1000)} s)` : 'sin conexión con Firestore');
      }
      if (seq !== syncSeq) return false;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (seq !== syncSeq) return false;
      if (Array.isArray(data.documents)) docs.push(...data.documents);
      token = data.nextPageToken || '';
      if (!token) break;
    }
    if (seq !== syncSeq) return false;
    const minutas = docs.map(parseMinutaDoc).filter(Boolean)
      .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || b.id.localeCompare(a.id));
    state.minutasCache = minutas.slice(0, MAX_MINUTAS_CACHE);
    state.minutasSync = new Date().toISOString();
    saveState();
    syncWarned = false;
    cloudState.status = 'ok'; cloudState.count = state.minutasCache.length; cloudState.error = '';
    cachedEvents = computeEvents();
    renderAll();
    if (!$('#settingsOverlay').hidden) refreshSettings();
    if (!silent) showToast(`Minutas sincronizadas: ${state.minutasCache.length}`);
    return true;
  } catch (err) {
    if (seq !== syncSeq) return false;
    cloudState.status = 'error';
    cloudState.count = state.minutasCache.length;
    cloudState.error = (err && err.message) ? err.message : 'Error de red';
    if (!syncWarned) { console.warn('Firestore no disponible:', err); syncWarned = true; }
    cachedEvents = computeEvents();
    renderAll();
    if (!$('#settingsOverlay').hidden) refreshSettings();
    if (!silent) showToast('No se pudieron cargar las minutas. Se conserva la caché local.');
    return false;
  } finally {
    clearTimeout(timer);
    if (seq === syncSeq) { syncing = false; syncController = null; updateCloudUi(); }
  }
}
