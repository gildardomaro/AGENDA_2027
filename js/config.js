/* ============================================================
   Agenda 2027 · configuración, catálogo y estado base
   ============================================================ */
'use strict';

const YEAR = 2027;
const LS_KEY = 'agenda_asesorias_2027_v1';
const DEFAULT_MINUTAS_URL = 'https://gildardomaro.github.io/CC/';
const FS = {
  projectId: 'competitividad-sinaloa',
  apiKey: 'AIzaSyCKl8NjiCRPJ-KTbSFaJx4Xtr4IauvwSug',
  collection: 'asistentes_minuta',
  base: 'https://firestore.googleapis.com/v1/projects/competitividad-sinaloa/databases/(default)/documents'
};
const MAX_MINUTAS_CACHE = 300;
const MAX_FS_PAGES = 20;
const SEG_PAGE = 24;
const MIN_PAGE = 30;
const MINUTAS_PAGE_SIZE = 300;

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const SVG = {
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4.5 4.5L19 7"/></svg>',
  doc: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></svg>',
  link: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1.2 1.2"/><path d="M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1.2-1.2"/></svg>',
  external: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.6-4.7L3 8"/><path d="M3 4v4h4"/><path d="M4 13a8 8 0 0 0 14.6 4.7L21 16"/><path d="M21 20v-4h-4"/></svg>',
  search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 11h18"/></svg>',
  list: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13"/><path d="M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg>',
  building: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h2a2 2 0 0 1 2 2v10M2 21h20M8 7h4M8 11h4M8 15h4"/></svg>',
  inbox: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v16H4z"/><path d="M4 13h5l1.5 3h3L15 13h5"/></svg>',
  alert: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2.5 20h19z"/><path d="M12 9v5M12 17h.01"/></svg>'
};

// Catálogo oficial de categorías 2027, tomado tal cual de PROG2027.xlsx,
// hoja Configuracion (B5:D15): ID, Categoría y color de la columna "Relleno".
// Es el espejo en código de la pestaña; si cambia el libro, se actualiza aquí.
const CATEGORIAS_PROG2027 = [
  { id: 1, nombre: 'UMF 37', color: '#3F51B5' },
  { id: 2, nombre: 'HGZ 49', color: '#2196F3' },
  { id: 3, nombre: 'HGP 2', color: '#00BCD5' },
  { id: 4, nombre: 'UMFH 15', color: '#009788' },
  { id: 5, nombre: 'REUNIONES CC', color: '#4CAF52' },
  { id: 6, nombre: 'REUNION DEME.', color: '#8BC24A' },
  { id: 7, nombre: 'CICASEP', color: '#F1B801' },
  { id: 8, nombre: 'UMFH 6', color: '#FF9700' },
  { id: 9, nombre: 'FESTIVOS', color: '#FE5722' },
  { id: 10, nombre: 'VACACIONES', color: '#795549' },
  { id: 11, nombre: 'CAPACITACIÓN CC', color: '#AA0061' }
];
const CATEGORIA_BY_NAME = Object.fromEntries(CATEGORIAS_PROG2027.map(c => [c.nombre, c]));
function colorCategoria(nombre) {
  const c = CATEGORIA_BY_NAME[nombre];
  if (!c) throw new Error('Categoría no definida en Configuracion: ' + nombre);
  return c.color;
}

// Categorías de Configuracion que se pueden usar en la agenda, en el mismo
// orden del libro (FESTIVOS y VACACIONES son contexto de calendario, no
// unidades). Nombres y colores salen de CATEGORIAS_PROG2027; los campos extra
// (nombreLargo, firestore) solo sirven para detalle y vínculo con minutas.
// Sub. Los Mochis, Sub. Guasave y CSS Los Mochis (2026) ya no están en
// Configuracion 2027 y se retiraron.
const UNITS = [
  { id: 'umf37', categoriaId: 1, corto: 'UMF 37', nombre: 'UMF 37', nombreLargo: 'Unidad de Medicina Familiar No. 37, Los Mochis', color: colorCategoria('UMF 37'), firestore: 'UMF 37 Los Mochis', esUnidad: true, esComite: false, patronId: 'pat_umf37', patronTxt: 'Semanal (2) · martes y jueves' },
  { id: 'hgz49', categoriaId: 2, corto: 'HGZ 49', nombre: 'HGZ 49', nombreLargo: 'Hospital General de Zona No. 49, Los Mochis', color: colorCategoria('HGZ 49'), firestore: 'HGZ 49 Los Mochis', esUnidad: true, esComite: false, patronId: 'pat_hgz49', patronTxt: '1.° y 3.° miércoles del mes · quincenal' },
  { id: 'hgp2', categoriaId: 3, corto: 'HGP 2', nombre: 'HGP 2', nombreLargo: 'Hospital Gineco Pediátrico No. 2, Los Mochis', color: colorCategoria('HGP 2'), firestore: 'HGP 2 Los Mochis', esUnidad: true, esComite: false, patronId: 'pat_hgp2', patronTxt: '2.° y 4.° miércoles del mes · quincenal (alterna con HGZ 49)' },
  { id: 'umfh15', categoriaId: 4, corto: 'UMFH 15', nombre: 'UMFH 15', nombreLargo: 'Unidad de Medicina Familiar con Hospital No. 15, Juan José Ríos', color: colorCategoria('UMFH 15'), firestore: '', esUnidad: true, esComite: false, patronId: 'pat_umfh15', sinMinutas: true, patronTxt: '1.° jueves del mes · mensual' },
  { id: 'reuniones_cc', categoriaId: 5, corto: 'REUNIONES CC', nombre: 'REUNIONES CC', nombreLargo: 'Reuniones de la Coordinación de Competitividad', color: colorCategoria('REUNIONES CC'), firestore: '', esUnidad: false, esComite: false, esCategoria: true, sinPatron: true, sinMinutas: true, tipoSugerido: 'reunion', patronTxt: 'Categoría PROG2027 · sin patrón (eventos manuales)' },
  { id: 'reunion_deme', categoriaId: 6, corto: 'REUNION DEME.', nombre: 'REUNION DEME.', nombreLargo: 'Reunión DEME.', color: colorCategoria('REUNION DEME.'), firestore: '', esUnidad: false, esComite: false, esCategoria: true, sinPatron: true, sinMinutas: true, tipoSugerido: 'reunion', patronTxt: 'Categoría PROG2027 · sin patrón (eventos manuales)' },
  { id: 'cicasep', categoriaId: 7, corto: 'CICASEP', nombre: 'CICASEP', nombreLargo: 'Comité CICASEP · HGZ 49 Los Mochis', color: colorCategoria('CICASEP'), firestore: 'HGZ 49 Los Mochis', esUnidad: false, esComite: true, patronId: 'pat_cicasep', patronTxt: 'Primer miércoles del mes · fechas oficiales PROG2027' },
  { id: 'umfh6', categoriaId: 8, corto: 'UMFH 6', nombre: 'UMFH 6', nombreLargo: 'Unidad de Medicina Familiar con Hospital No. 6, Ahome', color: colorCategoria('UMFH 6'), firestore: '', esUnidad: true, esComite: false, patronId: 'pat_umfh6', sinMinutas: true, patronTxt: '1.° lunes del mes · mensual' },
  { id: 'capacitacion_cc', categoriaId: 11, corto: 'CAPACITACIÓN CC', nombre: 'CAPACITACIÓN CC', nombreLargo: 'Capacitación de la Coordinación de Competitividad', color: colorCategoria('CAPACITACIÓN CC'), firestore: '', esUnidad: false, esComite: false, esCategoria: true, sinPatron: true, sinMinutas: true, tipoSugerido: 'capacitacion', patronTxt: 'Categoría PROG2027 · sin patrón (eventos manuales)' },
  { id: 'coord', categoriaId: 0, corto: 'Todas', nombre: 'Todas las Unidades', nombreLargo: 'Coordinación / Reunión estatal', color: '#2E7D5B', firestore: 'Todas las Unidades', esUnidad: false, esComite: false, esPseudo: true, mostrarEnFiltro: false, mostrarEnUnidades: false, sinPatron: true, tipoSugerido: 'reunion', patronTxt: 'Evento manual de coordinación' }
];
const UNIT_BY_ID = Object.fromEntries(UNITS.map(u => [u.id, u]));
const FILTER_UNITS = UNITS.filter(u => u.mostrarEnFiltro !== false);

const TYPE_LABELS = { asesoria: 'Asesoría', comite: 'Comité', reunion: 'Reunión', capacitacion: 'Capacitación', otro: 'Evento' };
const STATUS_BADGES = {
  pendiente: ['badge-pend', 'Pendiente'],
  realizada: ['badge-real', 'Realizada'],
  cancelada: ['badge-cancel', 'Cancelada'],
  reprogramada: ['badge-repro', 'Reprogramada']
};
const STATUS_LABELS = {
  todas: 'Todas', pendiente: 'Por atender', realizada: 'Realizadas', reprogramada: 'Reprogramadas',
  cancelada: 'Canceladas', con_minuta: 'Con minuta', sin_minuta: 'Sin minuta'
};

const PATTERN_META = [
  { key: 'pat_umf37', title: 'UMF 37 · martes y jueves', desc: 'Asesoría semanal (2 veces por semana: martes y jueves).' },
  { key: 'pat_hgz49', title: 'HGZ 49 · 1.° y 3.° miércoles', desc: 'Asesoría quincenal; el 1.° miércoles coincide con CICASEP.' },
  { key: 'pat_hgp2', title: 'HGP 2 · 2.° y 4.° miércoles', desc: 'Asesoría quincenal, alternada con HGZ 49.' },
  { key: 'pat_umfh6', title: 'UMFH 6 · 1.° lunes (Ahome)', desc: 'Asesoría mensual.' },
  { key: 'pat_umfh15', title: 'UMFH 15 · 1.° jueves (Juan José Ríos)', desc: 'Asesoría mensual.' },
  { key: 'pat_cicasep', title: 'CICASEP · primer miércoles en HGZ 49', desc: 'Fechas oficiales contenidas en PROG2027.xlsx.' }
];
const RULE_META = [
  { key: 'omitirVacaciones', title: 'Omitir asesorías en vacaciones', desc: '18–30 ene y 31 jul–15 ago de 2027 (PROG2027). CICASEP no se omite.' },
  { key: 'omitirFestivos', title: 'Omitir asesorías en días inhábiles', desc: 'Festivos oficiales de 2027 y Jueves/Viernes Santo.' }
];

const VACACIONES = [
  { id: 'vac-invierno', nombre: 'Vacaciones de invierno', inicio: '2027-01-18', fin: '2027-01-30' },
  { id: 'vac-verano', nombre: 'Vacaciones de verano', inicio: '2027-07-31', fin: '2027-08-15' }
];
const HOLIDAYS = {
  '2027-01-01': 'Año Nuevo',
  '2027-02-01': 'Día de la Constitución',
  '2027-03-15': 'Natalicio de Benito Juárez',
  '2027-03-25': 'Jueves Santo',
  '2027-03-26': 'Viernes Santo',
  '2027-05-01': 'Día del Trabajo',
  '2027-09-16': 'Día de la Independencia',
  '2027-11-15': 'Día de la Revolución Mexicana',
  '2027-12-25': 'Navidad'
};

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

const ui = {
  view: 'calendario',
  month: 0,
  selectedDate: '2027-01-04',
  calUnit: 'todas',
  calStatus: 'todas',
  segUnit: 'todas',
  segStatus: 'pendiente',
  segLimit: SEG_PAGE,
  minutasQuery: '',
  minutasLimit: MIN_PAGE,
  nextEventId: ''
};

let state = defaultState();
let cachedEvents = [];
let currentEventId = null;
let syncing = false;
let toastTimer = null;
const cloudState = { status: 'idle', count: 0, error: '' };

function defaultPrefs() {
  return {
    minutasUrl: DEFAULT_MINUTAS_URL,
    patrones: { pat_umf37: true, pat_hgz49: true, pat_hgp2: true, pat_umfh6: true, pat_umfh15: true, pat_cicasep: true },
    reglas: { omitirVacaciones: true, omitirFestivos: true }
  };
}

function defaultState() {
  return { version: 1, prefs: defaultPrefs(), registros: {}, manuales: [], minutasCache: [], minutasSync: '' };
}
