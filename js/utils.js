/* ============================================================
   Agenda 2027 · utilidades de fecha, formato, estado y toast
   ============================================================ */

function pad2(n) { return String(n).padStart(2, '0'); }
function toYMD(d) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
function fromYMD(ymd) {
  const p = String(ymd || '').split('-').map(Number);
  return new Date(p[0], (p[1] || 1) - 1, p[2] || 1);
}
function todayYMD() { return toYMD(new Date()); }
function addDaysYMD(ymd, n) {
  const d = fromYMD(ymd); d.setDate(d.getDate() + n); return toYMD(d);
}
function eachYMD(start, end) {
  const out = []; let cur = start; let guard = 0;
  while (cur <= end && guard < 400) { out.push(cur); cur = addDaysYMD(cur, 1); guard++; }
  return out;
}
function ymdToUTC(ymd) {
  const p = String(ymd).split('-').map(Number);
  return Date.UTC(p[0], (p[1] || 1) - 1, p[2] || 1);
}
function diffDias(fromYmd, toYmd) { return Math.round((ymdToUTC(toYmd) - ymdToUTC(fromYmd)) / 86400000); }
function nthWeekday(year, month, wd, n) {
  const last = new Date(year, month, 0).getDate();
  const days = [];
  for (let d = 1; d <= last; d++) {
    const date = new Date(year, month - 1, d);
    if (date.getDay() === wd) days.push(toYMD(date));
  }
  return days[n - 1] || '';
}
const DAYS_2027 = (() => {
  const out = [];
  for (let m = 1; m <= 12; m++) {
    const last = new Date(YEAR, m, 0).getDate();
    for (let d = 1; d <= last; d++) {
      const ymd = `${YEAR}-${pad2(m)}-${pad2(d)}`;
      out.push({ ymd, weekday: new Date(YEAR, m - 1, d).getDay(), month: m - 1, day: d });
    }
  }
  return out;
})();
const VAC_BY_DATE = {};
for (const v of VACACIONES) for (const ymd of eachYMD(v.inicio, v.fin)) VAC_BY_DATE[ymd] = v;

function fmtLargo(ymd) {
  const d = fromYMD(ymd);
  return `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`;
}
function fmtCorto(ymd) {
  const d = fromYMD(ymd);
  return `${d.getDate()} ${MESES_CORTOS[d.getMonth()]}`;
}
function fmtCortoAnio(ymd) {
  const d = fromYMD(ymd);
  return `${d.getDate()} ${MESES_CORTOS[d.getMonth()]} ${d.getFullYear()}`;
}
function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
function fmtRangoCorto(v) {
  const a = fromYMD(v.inicio), b = fromYMD(v.fin);
  if (a.getMonth() === b.getMonth()) return `${a.getDate()}–${b.getDate()} ${MESES_CORTOS[a.getMonth()]}`;
  return `${fmtCorto(v.inicio)}–${fmtCorto(v.fin)}`;
}
function diasHastaTexto(fecha) {
  const n = diffDias(todayYMD(), fecha);
  if (n > 1) return `En ${n} días`;
  if (n === 1) return 'Mañana';
  if (n === 0) return 'Hoy';
  if (n === -1) return 'Pendiente desde ayer';
  return `Pendiente desde hace ${Math.abs(n)} días`;
}
function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}
function rgba(hex, alpha) {
  const h = String(hex || '').replace('#', '');
  const s = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
  const m = /^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(s);
  if (!m) return `rgba(27,77,62,${alpha})`;
  return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${alpha})`;
}
function normalizeText(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

/* ---------- Estado local ---------- */
function migrateState(raw) {
  const d = defaultState();
  if (!raw || typeof raw !== 'object') return d;
  const s = { ...d, ...raw };
  const p = (raw.prefs && typeof raw.prefs === 'object') ? raw.prefs : {};
  const urlOk = typeof p.minutasUrl === 'string' && /^https?:\/\//i.test(p.minutasUrl);
  // Solo se conservan las claves vigentes: así se descartan patrones/reglas de
  // unidades que ya no continúan (p. ej. Sub. Los Mochis, Sub. Guasave, CSS LM).
  const keepPrefs = (saved, defaults) => {
    const out = { ...defaults };
    if (saved && typeof saved === 'object') {
      for (const k of Object.keys(defaults)) if (Object.prototype.hasOwnProperty.call(saved, k)) out[k] = !!saved[k];
    }
    return out;
  };
  s.prefs = {
    minutasUrl: urlOk ? p.minutasUrl : DEFAULT_MINUTAS_URL,
    patrones: keepPrefs(p.patrones, d.prefs.patrones),
    reglas: keepPrefs(p.reglas, d.prefs.reglas)
  };
  s.registros = {};
  if (raw.registros && typeof raw.registros === 'object' && !Array.isArray(raw.registros)) {
    for (const [id, r] of Object.entries(raw.registros)) {
      const parts = id.split('__');
      if (parts.length >= 3 && !UNIT_BY_ID[parts[1]]) continue; // seguimiento de unidad retirada
      if (r && typeof r === 'object' && !Array.isArray(r)) s.registros[id] = cleanReg(r);
    }
  }
  s.manuales = Array.isArray(raw.manuales) ? raw.manuales.filter(m =>
    m && typeof m === 'object' && m.id && /^\d{4}-\d{2}-\d{2}$/.test(String(m.fecha)) && UNIT_BY_ID[m.unidadId]
  ).map(m => ({
    id: String(m.id), fecha: String(m.fecha), hora: String(m.hora || ''), unidadId: m.unidadId,
    tipo: TYPE_LABELS[m.tipo] ? m.tipo : 'asesoria', titulo: String(m.titulo || ''), createdAt: String(m.createdAt || '')
  })) : [];
  s.minutasCache = Array.isArray(raw.minutasCache) ? raw.minutasCache.filter(m =>
    m && typeof m === 'object' && m.id && m.fecha && m.unidad
  ).map(m => ({
    id: String(m.id), tipo: 'minuta', fecha: String(m.fecha).slice(0, 10), unidad: String(m.unidad),
    folio: String(m.folio || ''), titulo: String(m.titulo || 'Minuta'), lugar: String(m.lugar || ''),
    estado: String(m.estado || ''), asesor: String(m.asesor || '')
  })).slice(0, MAX_MINUTAS_CACHE) : [];
  s.minutasSync = typeof raw.minutasSync === 'string' ? raw.minutasSync : '';
  s.version = 1;
  return s;
}
function loadState() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return defaultState();
    return migrateState(JSON.parse(raw));
  } catch (err) {
    console.warn('No se pudo leer el estado local; se inicia vacío.', err);
    return defaultState();
  }
}
function saveState() {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(state));
    return true;
  } catch (err) {
    console.warn('No se pudo guardar en localStorage.', err);
    return false;
  }
}
function cleanReg(r) {
  const out = {};
  for (const [k, v] of Object.entries(r || {})) {
    if (v === undefined || v === null || v === '') continue;
    if (k === 'omitida' && !v) continue;
    if (k === 'estatus' && v === 'pendiente') continue;
    out[k] = v;
  }
  return out;
}
function getRecord(id) { return state.registros[id] || {}; }
function setRecord(id, r) {
  const clean = cleanReg(r);
  if (Object.keys(clean).length) state.registros[id] = clean;
  else delete state.registros[id];
}
function patchRecord(id, patch) {
  setRecord(id, { ...(state.registros[id] || {}), ...patch });
}
function setViewRecord(id, key, value) {
  const r = { ...(state.registros[id] || {}) };
  if (value === '' || value === undefined || value === null || value === false) delete r[key];
  else r[key] = value;
  setRecord(id, r);
}

/* ---------- Toast ---------- */
function showToast(message, opts = {}) {
  const toast = $('#toast');
  if (!toast) return;
  clearTimeout(toastTimer);
  toast.innerHTML = `<span>${esc(message)}</span>${opts.actionLabel ? `<button type="button" id="toastAction">${esc(opts.actionLabel)}</button>` : ''}`;
  toast.hidden = false;
  requestAnimationFrame(() => toast.classList.add('show'));
  if (opts.actionLabel && typeof opts.onAction === 'function') {
    const btn = $('#toastAction');
    if (btn) btn.addEventListener('click', () => { hideToast(); opts.onAction(); }, { once: true });
  }
  toastTimer = setTimeout(hideToast, opts.duration || 3600);
}
function hideToast() {
  const t = $('#toast');
  clearTimeout(toastTimer);
  if (!t) return;
  t.classList.remove('show');
  setTimeout(() => { if (!t.classList.contains('show')) t.hidden = true; }, 220);
}
function prefersReducedMotion() {
  return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
