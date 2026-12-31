/* ============================================================
   Agenda 2027 · renderizado de vistas
   ============================================================ */

const ORIGEN_LABELS = { patron: 'Patrón histórico', oficial: 'PROG2027 (oficial)', manual: 'Evento manual', calendario: 'Calendario' };

function pct(a, b) { return b > 0 ? Math.round((a / b) * 100) : 0; }
function unitOf(ev) { return UNIT_BY_ID[ev.unidadId] || { corto: 'Evento', nombre: 'Evento', color: '#2E7D5B', firestore: '' }; }
function trackEvents() { return cachedEvents.filter(esTrack); }
function visibleStatus(ev) {
  if (ev.estatus === 'realizada' && ev.minuta === 'si') return 'realizada';
  return ev.estatus;
}
function statusBadgeHtml(ev) {
  const b = STATUS_BADGES[ev.estatus] || STATUS_BADGES.pendiente;
  return `<span class="badge ${b[0]}">${esc(b[1])}</span>`;
}
function minutaBadgesHtml(ev) {
  if (ev.minuta === 'si') {
    const folio = ev.folio ? ` · ${esc(ev.folio)}` : '';
    return `<span class="badge badge-min">Minuta ✓${folio}</span>` + (ev.minutaId ? '<span class="badge badge-link">Vinculada</span>' : '');
  }
  if (ev.estatus === 'realizada' && ev.minuta === 'no') return '<span class="badge badge-soft">Sin minuta</span>';
  return '';
}
function calEventLabel(ev) {
  if (ev.tipo === 'vacaciones') return 'Vac.';
  if (ev.tipo === 'festivo') return ev.titulo;
  if (ev.tipo === 'comite') return 'CICASEP';
  if (ev.tipo === 'asesoria') return unitOf(ev).corto;
  return ev.titulo;
}
function calMark(ev) {
  if (ev.estatus === 'realizada') return '✓ ';
  if (ev.estatus === 'cancelada') return '✕ ';
  if (ev.estatus === 'reprogramada') return '↻ ';
  return '';
}
function emptyState(icon, title, text, actionHtml = '') {
  const svg = SVG[icon] || SVG.inbox;
  return `<div class="empty-state"><div class="empty-icon">${svg}</div><h4>${esc(title)}</h4><p>${esc(text)}</p>${actionHtml}</div>`;
}

/* ---------- Selects ---------- */
function fillSelect(sel, options, value) {
  if (!sel) return;
  sel.innerHTML = options.map(o => `<option value="${esc(o[0])}">${esc(o[1])}</option>`).join('');
  const ok = options.some(o => o[0] === value);
  sel.value = ok ? value : options[0][0];
}
function initSelects() {
  const unitOpts = [['todas', 'Todas'], ...FILTER_UNITS.map(u => [u.id, u.nombre])];
  fillSelect($('#calUnit'), unitOpts, ui.calUnit);
  fillSelect($('#segUnit'), unitOpts, ui.segUnit);
  const statusOpts = [
    ['todas', 'Todos los estatus'], ['pendiente', 'Por atender'], ['realizada', 'Realizadas'],
    ['reprogramada', 'Reprogramadas'], ['cancelada', 'Canceladas'],
    ['con_minuta', 'Con minuta'], ['sin_minuta', 'Realizadas sin minuta']
  ];
  fillSelect($('#calStatus'), statusOpts, ui.calStatus);
  fillSelect($('#segStatus'), statusOpts, ui.segStatus);
  const addUnits = [...FILTER_UNITS.map(u => [u.id, u.nombre]), ['coord', 'Todas las Unidades (reunión estatal)']];
  fillSelect($('#addUnit'), addUnits, 'umf37');
  fillSelect($('#addTipo'), Object.entries(TYPE_LABELS), 'asesoria');
}

function renderLegend() {
  const el = $('#calLegend');
  if (!el) return;
  el.innerHTML = FILTER_UNITS.map(u =>
    `<span class="legend-item"><span class="legend-dot" style="--c:${u.color}"></span>${esc(u.corto)}</span>`
  ).join('') + '<span class="legend-item"><span class="legend-dot ctx-vac"></span>Vacaciones</span><span class="legend-item"><span class="legend-dot ctx-fest"></span>Inhábil</span>';
}

/* ---------- Hero ---------- */
function renderHero() {
  const track = trackEvents();
  const asesorias = track.filter(e => e.tipo === 'asesoria').length;
  const comites = track.filter(e => e.tipo === 'comite').length;
  const manuales = track.filter(e => e.manual).length;
  const otros = track.length - asesorias - comites;
  const setChip = (id, text) => { const el = $(id); if (el) el.textContent = text; };
  setChip('#chipEventos', `${track.length} eventos en agenda${manuales ? ` · ${manuales} manual${manuales === 1 ? '' : 'es'}` : ''}`);
  setChip('#chipAsesorias', `${asesorias} asesorías${otros ? ` + ${otros} otros` : ''}`);
  setChip('#chipCicasep', `${comites} CICASEP`);
  setChip('#chipMinutas', `Minutas en caché: ${state.minutasCache.length}`);

  const pend = track.filter(porAtender).sort(byFechaHora);
  const hoy = todayYMD();
  const next = pend.find(e => e.fecha >= hoy) || pend[0] || null;
  const badge = $('#nextBadge'), title = $('#nextTitle'), meta = $('#nextMeta'), eyebrow = $('#nextEyebrow'), go = $('#nextGo');
  if (!next) {
    ui.nextEventId = '';
    if (badge) badge.innerHTML = '—';
    if (eyebrow) eyebrow.textContent = 'Próxima asesoría';
    if (title) title.textContent = 'Sin asesorías por atender';
    if (meta) meta.textContent = 'Todas las asesorías ya tienen un estatus registrado.';
    if (go) go.disabled = true;
    return;
  }
  ui.nextEventId = next.id;
  const d = fromYMD(next.fecha);
  const u = unitOf(next);
  const esFuturo = next.fecha >= hoy;
  if (badge) badge.innerHTML = `${String(d.getDate()).padStart(2, '0')}<br>${esc(MESES_CORTOS[d.getMonth()].toUpperCase())}`;
  if (eyebrow) eyebrow.textContent = esFuturo ? 'Próxima asesoría por atender' : 'Asesoría pendiente más antigua';
  if (title) title.textContent = next.titulo;
  if (meta) meta.innerHTML = `${esc(diasHastaTexto(next.fecha))} · ${esc(fmtLargo(next.fecha))}${next.hora ? ` · ${esc(next.hora)} h` : ''} · ${esc(u.nombre)}${next.manual ? ' · Manual' : ''}`;
  if (go) go.disabled = false;
}

/* ---------- KPIs ---------- */
function renderKpis() {
  const track = trackEvents();
  const total = track.length;
  const pend = track.filter(porAtender).length;
  const real = track.filter(e => e.estatus === 'realizada').length;
  const conMin = track.filter(e => e.minuta === 'si').length;
  const cicasep = track.filter(e => e.tipo === 'comite').length;
  const sinMin = track.filter(e => e.estatus === 'realizada' && e.minuta !== 'si').length;
  const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
  const bar = (id, p) => { const el = $(id); if (el) el.style.width = `${Math.max(0, Math.min(100, p))}%`; };
  set('#kpiTotal', total); set('#kpiTotalSub', `${total - cicasep} asesorías y ${cicasep} CICASEP`);
  bar('#kpiTotalBar', total ? 100 : 0);
  set('#kpiPend', pend); set('#kpiPendSub', `${pct(pend, total)}% de la agenda`);
  bar('#kpiPendBar', pct(pend, total));
  set('#kpiReal', real); set('#kpiRealSub', `${pct(real, total)}% del total programado`);
  bar('#kpiRealBar', pct(real, total));
  set('#kpiMin', conMin); set('#kpiMinSub', real ? `${pct(conMin, real)}% de las realizadas` : 'Aún sin asesorías realizadas');
  bar('#kpiMinBar', pct(conMin, Math.max(real, 1)));
  set('#kpiCicasep', cicasep); set('#kpiCicasepSub', 'Fechas oficiales PROG2027');
  bar('#kpiCicasepBar', pct(cicasep, total));
  set('#kpiSinMin', sinMin); set('#kpiSinMinSub', sinMin ? 'Realizadas sin minuta registrada' : 'Nada pendiente de minuta');
  bar('#kpiSinMinBar', real ? pct(sinMin, real) : 0);

  const nCal = $('#tabNumCal'), nSeg = $('#tabNumSeg'), nMin = $('#tabNumMin');
  if (nCal) nCal.textContent = total;
  if (nSeg) nSeg.textContent = pend;
  if (nMin) nMin.textContent = state.minutasCache.length;
}

/* ---------- Tarjeta de evento ---------- */
function evActionsHtml(ev, compact = false) {
  const real = ev.estatus === 'realizada';
  const min = ev.minuta === 'si';
  return `<div class="ev-actions">
    <button type="button" class="mini-btn${real ? ' active' : ''}" data-quick="realizada" data-id="${esc(ev.id)}" aria-pressed="${real}">${real ? '✓ Realizada' : 'Marcar realizada'}</button>
    <button type="button" class="mini-btn${min ? ' active gold' : ''}" data-quick="minuta" data-id="${esc(ev.id)}" aria-pressed="${min}">${min ? '◆ Minuta ✓' : 'Minuta'}</button>
    <button type="button" class="mini-btn" data-open-event="${esc(ev.id)}">${compact ? 'Abrir' : 'Detalle'}</button>
  </div>`;
}

function evCardHtml(ev) {
  const u = unitOf(ev);
  const sub = [];
  if (ev.hora) sub.push(`<span>${esc(ev.hora)} h</span>`);
  sub.push(`<span>${esc(ORIGEN_LABELS[ev.origen] || ev.origen || '')}</span>`);
  if (ev.folio) sub.push(`<span>Folio ${esc(ev.folio)}</span>`);
  if (ev.nota) sub.push(`<span>Nota: ${esc(ev.nota.length > 70 ? ev.nota.slice(0, 70) + '…' : ev.nota)}</span>`);
  return `<article class="ev-card" style="--c:${ev.color || u.color}">
    <button type="button" class="ev-main" data-open-event="${esc(ev.id)}" aria-label="Abrir detalle de ${esc(ev.titulo)}">
      <div class="ev-top">
        <span class="ev-unit"><span class="legend-dot" style="--c:${ev.color || u.color}"></span>${esc(u.corto)}</span>
        ${statusBadgeHtml(ev)} ${minutaBadgesHtml(ev)}
      </div>
      <div class="ev-title">${esc(ev.titulo)}</div>
      <div class="ev-sub">${sub.join('<span class="sep">·</span>')}</div>
      ${ev.alerta ? `<div class="ev-alert">⚠ ${esc(ev.alerta)}</div>` : ''}
      ${ev.hasOverride ? `<div class="ev-repro">Fecha original: ${esc(fmtCortoAnio(ev.fechaOriginal))}${ev.horaOriginal ? ` · ${esc(ev.horaOriginal)} h` : ''}</div>` : ''}
    </button>
    ${evActionsHtml(ev)}
  </article>`;
}

/* ---------- Calendario ---------- */
function renderCalendar() {
  const grid = $('#calGrid');
  if (!grid) return;
  const monthLabel = $('#calMonthLabel');
  if (monthLabel) monthLabel.textContent = `${cap(MESES[ui.month])} 2027`;
  const prevBtn = $('#calPrev'), nextBtn = $('#calNext');
  if (prevBtn) prevBtn.disabled = ui.month === 0;
  if (nextBtn) nextBtn.disabled = ui.month === 11;
  const sel = (id, val) => { const el = $(id); if (el && el.value !== val) el.value = val; };
  sel('#calUnit', ui.calUnit); sel('#calStatus', ui.calStatus);

  const prefix = `2027-${pad2(ui.month + 1)}-`;
  const byDay = {};
  for (const ev of cachedEvents) {
    if (!ev.fecha.startsWith(prefix)) continue;
    if (!matchesFilters(ev, ui.calUnit, ui.calStatus)) continue;
    (byDay[ev.fecha] || (byDay[ev.fecha] = [])).push(ev);
  }
  for (const k of Object.keys(byDay)) byDay[k].sort(byFechaHora);

  const first = new Date(2027, ui.month, 1).getDay();
  const offset = (first + 6) % 7;
  const daysInMonth = new Date(2027, ui.month + 1, 0).getDate();
  const hoy = todayYMD();
  let html = '';
  for (let i = 0; i < offset; i++) html += '<div class="cal-cell empty" aria-hidden="true"></div>';
  for (let d = 1; d <= daysInMonth; d++) {
    const ymd = `${prefix}${pad2(d)}`;
    const evs = byDay[ymd] || [];
    const vac = VAC_BY_DATE[ymd];
    const fest = HOLIDAYS[ymd];
    const cls = ['cal-cell'];
    if (ui.selectedDate === ymd) cls.push('selected');
    if (hoy === ymd) cls.push('today');
    if (vac) cls.push('is-vacation');
    if (fest) cls.push('is-holiday');
    const shown = evs.slice(0, 2);
    const more = evs.length - shown.length;
    const evHtml = shown.map(ev => {
      const c = ev.contexto ? (ev.tipo === 'festivo' ? ' fest' : ' ctx') : '';
      const label = ev.contexto ? calEventLabel(ev) : calMark(ev) + calEventLabel(ev);
      return `<span class="cal-ev${c}" style="--c:${ev.color};--c-bg:${rgba(ev.color, 0.12)}">${esc(label)}</span>`;
    }).join('');
    const flag = vac ? 'Vac.' : fest ? 'Inháb.' : '';
    const aria = `${fmtLargo(ymd)}: ${evs.length} evento${evs.length === 1 ? '' : 's'}${vac ? ', vacaciones' : ''}${fest ? ', ' + fest : ''}`;
    html += `<button type="button" class="${cls.join(' ')}" data-date="${ymd}" aria-pressed="${ui.selectedDate === ymd}" aria-label="${esc(aria)}">
      <div class="cal-day"><span class="cal-num">${d}</span>${flag ? `<span class="cal-flag">${flag}</span>` : ''}</div>
      <div class="cal-events">${evHtml}${more > 0 ? `<span class="cal-more">+${more} más</span>` : ''}</div>
    </button>`;
  }
  grid.innerHTML = html;
}

function ctxRowHtml(ev) {
  const vac = ev.tipo === 'vacaciones';
  const title = vac ? ev.titulo : `Día inhábil · ${ev.titulo}`;
  const sub = vac ? `${ev.detalle}. Las asesorías de patrón se omiten; CICASEP se conserva si coincide.` : 'No se programan asesorías de patrón en esta fecha.';
  return `<div class="ctx-row${vac ? '' : ' fest'}"><div><strong>${esc(title)}</strong><span>${esc(sub)}</span></div></div>`;
}

function renderDay() {
  const title = $('#dayTitle'), count = $('#dayCount'), wrap = $('#dayEvents');
  if (!wrap) return;
  const list = cachedEvents.filter(ev => ev.fecha === ui.selectedDate && matchesFilters(ev, ui.calUnit, ui.calStatus)).sort(byFechaHora);
  if (title) title.textContent = cap(fmtLargo(ui.selectedDate));
  if (count) count.textContent = String(list.length);
  if (!list.length) {
    const puedeAgregar = ui.calUnit !== 'todas' ? ui.calUnit : 'umf37';
    wrap.innerHTML = emptyState('calendar', 'Sin eventos este día', 'No hay asesorías ni eventos con los filtros actuales. Puedes agregar una asesoría manual para esta fecha.',
      `<button type="button" class="btn btn-primary btn-sm" data-add-date="${ui.selectedDate}" data-add-unit="${esc(puedeAgregar)}">+ Agregar asesoría este día</button>`);
    return;
  }
  wrap.innerHTML = list.map(ev => ev.contexto ? ctxRowHtml(ev) : evCardHtml(ev)).join('') + `
    <button type="button" class="btn btn-ghost btn-sm" data-add-date="${ui.selectedDate}" data-add-unit="${ui.calUnit !== 'todas' ? esc(ui.calUnit) : 'umf37'}">+ Agregar evento este día</button>`;
}

/* ---------- Seguimiento ---------- */
function eventHaystack(ev) {
  const u = unitOf(ev);
  return normalizeText([ev.titulo, u.nombre, u.corto, ev.folio, ev.nota, ev.fecha, TYPE_LABELS[ev.tipo], ORIGEN_LABELS[ev.origen], ev.id].join(' '));
}
function renderSeguimiento() {
  const wrap = $('#segList');
  if (!wrap) return;
  const sel = (id, val) => { const el = $(id); if (el && el.value !== val) el.value = val; };
  sel('#segUnit', ui.segUnit); sel('#segStatus', ui.segStatus);
  const q = normalizeText(ui.segSearch || '');
  const filtered = cachedEvents.filter(ev => esTrack(ev) && matchesFilters(ev, ui.segUnit, ui.segStatus) && (!q || eventHaystack(ev).includes(q))).sort(byFechaHora);
  const shown = filtered.slice(0, ui.segLimit);
  const meta = $('#segMeta');
  if (meta) meta.textContent = filtered.length ? `Mostrando ${shown.length} de ${filtered.length} evento${filtered.length === 1 ? '' : 's'} · orden cronológico` : 'Sin resultados con los filtros actuales';

  if (!filtered.length) {
    wrap.innerHTML = emptyState('search', 'Sin eventos que mostrar', 'Ajusta los filtros o limpia la búsqueda para ver más asesorías.',
      '<button type="button" class="btn btn-soft btn-sm" data-clear-seg>Limpiar filtros de seguimiento</button>');
  } else {
    const monthCounts = {};
    for (const ev of filtered) monthCounts[ev.fecha.slice(0, 7)] = (monthCounts[ev.fecha.slice(0, 7)] || 0) + 1;
    let lastMonth = '';
    let html = '';
    for (const ev of shown) {
      const ym = ev.fecha.slice(0, 7);
      if (ym !== lastMonth) {
        lastMonth = ym;
        const [y, m] = ym.split('-');
        html += `<div class="month-sep">${esc(MESES[Number(m) - 1])} ${y} <span>${monthCounts[ym]} evento${monthCounts[ym] === 1 ? '' : 's'}</span></div>`;
      }
      html += segCardHtml(ev);
    }
    wrap.innerHTML = html;
  }
  const moreWrap = $('#segMoreWrap'), moreBtn = $('#segMore');
  if (moreWrap) moreWrap.hidden = shown.length >= filtered.length;
  if (moreBtn) moreBtn.textContent = `Mostrar más (${Math.max(0, filtered.length - shown.length)} restantes)`;
}

function segCardHtml(ev) {
  const u = unitOf(ev);
  const d = fromYMD(ev.fecha);
  const sub = [];
  sub.push(`<span>${esc(fmtLargo(ev.fecha))}</span>`);
  if (ev.hora) sub.push(`<span>${esc(ev.hora)} h</span>`);
  if (ev.folio) sub.push(`<span>Folio ${esc(ev.folio)}</span>`);
  if (ev.nota) sub.push(`<span>Nota: ${esc(ev.nota.length > 60 ? ev.nota.slice(0, 60) + '…' : ev.nota)}</span>`);
  return `<article class="ev-card seg-card" style="--c:${ev.color || u.color}">
    <button type="button" class="ev-main" data-open-event="${esc(ev.id)}" aria-label="Abrir detalle de ${esc(ev.titulo)}">
      <span class="seg-date" aria-hidden="true"><strong>${d.getDate()}</strong><span>${esc(MESES_CORTOS[d.getMonth()])}</span></span>
      <span class="seg-body">
        <span class="ev-top">
          <span class="ev-unit"><span class="legend-dot" style="--c:${ev.color || u.color}"></span>${esc(u.corto)}</span>
          ${statusBadgeHtml(ev)} ${minutaBadgesHtml(ev)}
        </span>
        <span class="ev-title" style="display:block">${esc(ev.titulo)}</span>
        <span class="ev-sub">${sub.join('<span class="sep">·</span>')}</span>
        ${ev.alerta ? `<span class="ev-alert" style="display:block">⚠ ${esc(ev.alerta)}</span>` : ''}
        ${ev.hasOverride ? `<span class="ev-repro" style="display:block">Original: ${esc(fmtCortoAnio(ev.fechaOriginal))}${ev.horaOriginal ? ` · ${esc(ev.horaOriginal)} h` : ''}</span>` : ''}
      </span>
    </button>
    ${evActionsHtml(ev, true)}
  </article>`;
}

/* ---------- Unidades ---------- */
function unitNotices(u) {
  const notes = [];
  if (u.esCategoria) notes.push('Categoría de la hoja Configuracion que no es una unidad: agrega sus eventos manualmente con el botón de abajo.');
  else if (u.sinPatron) notes.push('Unidad agregada para 2027 sin patrón en PROG2027. Agrega sus asesorías manualmente con el botón de abajo.');
  if (u.sinMinutas) notes.push('No aparece en el catálogo de unidades de la app de minutas; registra folio y nota en la agenda.');
  if (u.id === 'cicasep') notes.push('La fecha del 4 de agosto de 2027 cae en vacaciones de verano; se conserva por ser oficial y se muestra con alerta.');
  return notes.map(n => `<div class="unit-empty">${esc(n)}</div>`).join('');
}
function renderUnidades() {
  const wrap = $('#unitsGrid');
  if (!wrap) return;
  const hoy = todayYMD();
  const units = UNITS.filter(u => u.mostrarEnUnidades !== false);
  wrap.innerHTML = units.map(u => {
    const evs = cachedEvents.filter(e => esTrack(e) && e.unidadId === u.id);
    const total = evs.length;
    const real = evs.filter(e => e.estatus === 'realizada').length;
    const min = evs.filter(e => e.minuta === 'si').length;
    const pend = evs.filter(porAtender).length;
    const pctReal = pct(real, total);
    const pendientes = evs.filter(porAtender).sort(byFechaHora);
    const next = pendientes.find(e => e.fecha >= hoy) || pendientes[0] || null;
    const nextHtml = next
      ? `Próxima por atender: <strong>${esc(fmtCortoAnio(next.fecha))}</strong> · ${esc(next.titulo)}${next.alerta ? ' ⚠' : ''}`
      : (total ? 'Sin eventos por atender.' : 'Sin eventos programados.');
    return `<article class="unit-card" style="--c:${u.color};--c-bg:${rgba(u.color, 0.12)}">
      <div class="unit-top">
        <div class="unit-id">
          <span class="unit-dot" aria-hidden="true"></span>
          <div>
            <div class="unit-name">${esc(u.nombre)}</div>
            <div class="unit-meta">${esc(u.patronTxt || '')}</div>
          </div>
        </div>
      </div>
      <div class="unit-stats">
        <div class="ustat"><strong>${total}</strong><span>Total</span></div>
        <div class="ustat"><strong>${real}</strong><span>Real.</span></div>
        <div class="ustat"><strong>${min}</strong><span>Con min.</span></div>
        <div class="ustat"><strong>${pend}</strong><span>Por atender</span></div>
      </div>
      <div class="unit-progress"><div class="bar"><i style="width:${pctReal}%"></i></div><small>${pctReal}%</small></div>
      <div class="unit-next">${nextHtml}</div>
      ${unitNotices(u)}
      <div class="unit-actions">
        <button type="button" class="btn btn-primary btn-sm" data-add-unit="${u.id}">+ Agregar</button>
        ${total ? `<button type="button" class="btn btn-soft btn-sm" data-unit-seg="${u.id}">Seguimiento</button><button type="button" class="btn btn-soft btn-sm" data-unit-cal="${u.id}">Calendario</button>` : ''}
      </div>
    </article>`;
  }).join('');
  const nUni = $('#tabNumUni'); if (nUni) nUni.textContent = units.length;
}

/* ---------- Minutas ---------- */
function renderMinutas() {
  const wrap = $('#minList');
  if (!wrap) return;
  const total = state.minutasCache.length;
  const linkedIds = new Set(Object.values(state.registros).map(r => r && r.minutaId).filter(Boolean));
  const linked = state.minutasCache.filter(m => linkedIds.has(m.id)).length;
  const free = total - linked;
  const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
  set('#minStatTotal', total); set('#minStatLinked', linked); set('#minStatFree', free);
  const q = normalizeText(ui.minutasQuery || '');
  const list = state.minutasCache.filter(m => !q || normalizeText([m.titulo, m.unidad, m.folio, m.fecha, m.lugar, m.asesor, m.estado].join(' ')).includes(q));
  const shown = list.slice(0, ui.minutasLimit);
  const count = $('#minCount'); if (count) count.textContent = `${list.length} de ${total}`;

  if (!state.minutasCache.length) {
    wrap.innerHTML = emptyState('doc', 'Aún no hay minutas en caché', 'Pulsa Sincronizar para leer las minutas de Firestore. La primera vez necesitas conexión a internet.',
      '<button type="button" class="btn btn-primary btn-sm" data-sync-minutas>Sincronizar ahora</button>');
  } else if (!list.length) {
    wrap.innerHTML = emptyState('search', 'Sin minutas que coincidan', 'Prueba con otro título, unidad, folio o fecha.',
      '<button type="button" class="btn btn-soft btn-sm" data-clear-min>Limpiar búsqueda</button>');
  } else {
    wrap.innerHTML = shown.map(minCardHtml).join('');
  }
  const moreWrap = $('#minMoreWrap'), moreBtn = $('#minMore');
  if (moreWrap) moreWrap.hidden = shown.length >= list.length;
  if (moreBtn) moreBtn.textContent = `Mostrar más minutas (${Math.max(0, list.length - shown.length)} restantes)`;

  const notice = $('#minNotice');
  if (notice) {
    if (cloudState.status === 'error') {
      notice.innerHTML = `<strong>Sin conexión con Firestore.</strong> Se muestran las minutas guardadas en la caché local del dispositivo (${total}). El seguimiento y los vínculos siguen funcionando sin conexión.`;
    } else {
      notice.innerHTML = '<strong>Solo lectura.</strong> La agenda consulta la colección <code>asistentes_minuta</code> del proyecto <code>competitividad-sinaloa</code>; no escribe en Firestore. Los vínculos, folios y notas se guardan en este dispositivo.';
    }
  }
}

function minCardHtml(m) {
  const linkedEventId = getLinkedEventId(m.id);
  const linkedEv = linkedEventId ? cachedEvents.find(e => e.id === linkedEventId) : null;
  const unitDef = m.unidad ? UNITS.find(u => u.firestore && u.firestore === m.unidad) : null;
  const color = unitDef ? unitDef.color : '#5d7169';
  const year = m.fecha.slice(0, 4);
  const badges = [];
  if (m.folio) badges.push(`<span class="badge badge-min">Folio ${esc(m.folio)}</span>`);
  if (year && year !== '2027') badges.push(`<span class="badge badge-soft">${esc(year)}</span>`);
  if (linkedEv) badges.push('<span class="badge badge-link">Vinculada</span>');
  else if (linkedEventId) badges.push('<span class="badge badge-detect">Vinculada a evento no visible</span>');

  let box = '';
  if (linkedEv) {
    box = `<div class="min-link-box linked">
      <div class="ml-text"><strong>Vinculada a:</strong> ${esc(linkedEv.titulo)} · ${esc(fmtCortoAnio(linkedEv.fecha))}${linkedEv.hora ? ` · ${esc(linkedEv.hora)} h` : ''}</div>
      <button type="button" class="btn btn-soft btn-sm" data-open-event="${esc(linkedEv.id)}">Ver asesoría</button>
    </div>`;
  } else if (linkedEventId) {
    box = '<div class="min-link-box"><div class="ml-text">La asesoría vinculada ya no está en la agenda actual (patrón desactivado o evento eliminado).</div></div>';
  } else {
    const cands = cachedEvents.filter(e => esTrack(e) && minutaMatchesEvent(m, e)).sort(byFechaHora);
    const cand = cands.find(e => !getRecord(e.id).minutaId) || cands[0] || null;
    if (cand) {
      box = `<div class="min-link-box detect">
        <div class="ml-text"><strong>Posible coincidencia:</strong> ${esc(cand.titulo)} del ${esc(fmtCortoAnio(cand.fecha))} (${esc(unitOf(cand).corto)}).</div>
        <button type="button" class="btn btn-primary btn-sm" data-link-minuta="${esc(m.id)}" data-event-id="${esc(cand.id)}">Vincular y abrir</button>
      </div>`;
    } else {
      const text = year && year !== '2027'
        ? `Minuta de ${year}: fuera de la agenda 2027, sin asesoría compatible.`
        : 'Sin asesoría compatible en la agenda (misma fecha y unidad).';
      box = `<div class="min-link-box"><div class="ml-text">${esc(text)}</div></div>`;
    }
  }

  const meta = [];
  meta.push(`<span class="m-unit"><span class="m-dot" style="--c:${color}"></span>${esc(m.unidad)}</span>`);
  if (m.lugar) meta.push(`<span>${esc(m.lugar)}</span>`);
  if (m.asesor) meta.push(`<span>Asesor: ${esc(m.asesor)}</span>`);
  if (m.estado) meta.push(`<span>Estado: ${esc(m.estado)}</span>`);

  return `<article class="min-card">
    <div class="min-top">
      <span class="min-date">${esc(fmtCortoAnio(m.fecha))}</span>
      ${badges.join(' ')}
    </div>
    <div class="min-title">${esc(m.titulo)}</div>
    <div class="min-meta">${meta.join('')}</div>
    ${box}
    <div class="min-actions">
      <a class="btn btn-soft btn-sm" href="${esc(state.prefs.minutasUrl)}" target="_blank" rel="noopener">Abrir app de minutas ↗</a>
      ${linkedEv ? `<button type="button" class="btn btn-soft btn-sm" data-open-event="${esc(linkedEv.id)}">Ver asesoría</button>` : ''}
    </div>
  </article>`;
}

/* ---------- Ajustes ---------- */
function switchRowHtml(kind, item) {
  const checked = !!state.prefs[kind][item.key];
  return `<label class="switch-row">
    <span class="sw-text"><strong>${esc(item.title)}</strong><small>${esc(item.desc)}</small></span>
    <span class="switch"><input type="checkbox" data-pref-kind="${kind}" data-pref-key="${esc(item.key)}" ${checked ? 'checked' : ''} aria-label="${esc(item.title)}"><span class="slider"></span></span>
  </label>`;
}
function buildSwitchLists() {
  const pat = $('#patList'), rule = $('#ruleList');
  if (pat) pat.innerHTML = PATTERN_META.map(i => switchRowHtml('patrones', i)).join('');
  if (rule) rule.innerHTML = RULE_META.map(i => switchRowHtml('reglas', i)).join('');
}
function refreshSettings() {
  $$('#patList input[data-pref-key], #ruleList input[data-pref-key]').forEach(inp => {
    const kind = inp.dataset.prefKind, key = inp.dataset.prefKey;
    inp.checked = !!state.prefs[kind][key];
  });
  const summary = $('#prefSummary');
  if (summary) {
    const base = baseEvents(state.prefs).filter(e => !e.contexto);
    const byUnit = {};
    for (const ev of base) byUnit[ev.unidadId] = (byUnit[ev.unidadId] || 0) + 1;
    const parts = Object.entries(byUnit).map(([id, n]) => `${unitOf({ unidadId: id }).corto}: ${n}`);
    summary.textContent = `Programación base actual: ${base.length} eventos (${base.filter(e => e.tipo === 'asesoria').length} asesorías + ${base.filter(e => e.tipo === 'comite').length} CICASEP). ${parts.join(' · ')}.`;
  }
  const urlInput = $('#minutasUrlInput');
  if (urlInput && document.activeElement !== urlInput) urlInput.value = state.prefs.minutasUrl;
}

/* ---------- Render global ---------- */
function renderAll() {
  cachedEvents = computeEvents();
  renderHero();
  renderKpis();
  renderCalendar();
  renderDay();
  renderSeguimiento();
  renderUnidades();
  renderMinutas();
  updateCloudUi();
  if (typeof refreshEventDetail === 'function') refreshEventDetail();
}
