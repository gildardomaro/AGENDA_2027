# Agenda de asesorías 2027

Aplicación web estática (PWA) para tablet y smartphone que da seguimiento a las asesorías de 2027 de las unidades de la OOAD Sinaloa y las vincula con las minutas de la app **CC**.

- Sin dependencias externas ni paso de compilación: HTML, CSS y JavaScript puros.
- Estilo alineado a los proyectos previos (verde institucional, dorado, paneles claros).
- Funciona sin conexión después de la primera visita (service worker) y se puede instalar en la pantalla de inicio.

## Vistas

| Vista | Qué hace |
|---|---|
| **Calendario** | Calendario anual 2027 por mes, con filtros por unidad y estatus, simbología de vacaciones/días inhábiles y panel del día con acciones rápidas. |
| **Seguimiento** | Lista cronológica filtrable por unidad, estatus y texto; paginada; acciones rápidas para marcar *Realizada* y *Minuta*; exportación a CSV. |
| **Unidades** | Tarjetas por unidad, comité y categoría de `Configuracion` con avance, próxima asesoría y avisos (sin patrón o sin catálogo de minutas). |
| **Minutas** | Lectura de Firestore, búsqueda, vinculación de minutas con asesorías compatibles (misma fecha y unidad) y acceso a la app CC. |

En el detalle de cada asesoría se puede registrar: estatus (`pendiente`, `realizada`, `reprogramada`, `cancelada`), fecha/hora reprogramada, si generó minuta (`sí`, `no`, sin registrar), folio, vínculo a una minuta de Firestore y notas.

## Catálogo oficial 2027 (`Configuracion`)

Los nombres, el orden y los colores de la agenda se toman tal cual de la hoja `Configuracion` de `PROG2027.xlsx` (`B5:D15`: ID, Categoría y columna `Relleno`). En código viven en `CATEGORIAS_PROG2027` (`js/config.js`); si cambia el libro, se actualiza esa lista.

| ID | Categoría (nombre exacto) | Relleno | Uso en la agenda |
|---:|---|---|---|
| 1 | UMF 37 | `#3F51B5` | Unidad con patrón |
| 2 | HGZ 49 | `#2196F3` | Unidad con patrón |
| 3 | HGP 2 | `#00BCD5` | Unidad con patrón |
| 4 | UMFH 15 | `#009788` | Unidad con patrón |
| 5 | REUNIONES CC | `#4CAF52` | Categoría, solo eventos manuales |
| 6 | REUNION DEME. | `#8BC24A` | Categoría, solo eventos manuales |
| 7 | CICASEP | `#F1B801` | Comité con fechas oficiales de `Diario` |
| 8 | UMFH 6 | `#FF9700` | Unidad con patrón |
| 9 | FESTIVOS | `#FE5722` | Contexto de calendario (días inhábiles) |
| 10 | VACACIONES | `#795549` | Contexto de calendario (18–30 ene y 31 jul–15 ago) |
| 11 | CAPACITACIÓN CC | `#AA0061` | Categoría, solo eventos manuales |

**Categorías retiradas:** Sub. Los Mochis, Sub. Guasave y CSS Los Mochis aparecen en los programas 2024–2026, pero ya no están en `Configuracion` de `PROG2027.xlsx`; se eliminaron de la agenda junto con sus patrones, reglas y seguimiento asociado. Al abrir la nueva versión, el estado local guardado se migra automáticamente y descarta esas claves.

## Programación base 2027

La programación base sigue la distribución de unidades a cargo para 2027 (tabla de asignación proporcionada) y las fechas oficiales de la hoja `Diario`:

| Categoría | Patrón | Eventos base |
|---|---|---|
| UMF 37 | Semanal, martes y jueves | 94 |
| HGZ 49 | Quincenal, 1.° y 3.° miércoles | 22 |
| HGP 2 | Quincenal, 2.° y 4.° miércoles (alterna con HGZ 49) | 22 |
| UMFH 6 | Mensual, 1.° lunes (Ahome) | 10 |
| UMFH 15 | Mensual, 1.° jueves (Juan José Ríos) | 11 |
| CICASEP | Primer miércoles del mes, fechas oficiales de `PROG2027.xlsx` | 12 |
| REUNIONES CC | Categoría sin patrón en el programa | Solo eventos manuales |
| REUNION DEME. | Categoría sin patrón en el programa | Solo eventos manuales |
| CAPACITACIÓN CC | Categoría sin patrón en el programa | Solo eventos manuales |
| FESTIVOS / VACACIONES | Contexto de calendario, no cuentan como eventos por atender | — |
| **Total base** | | **171** (159 asesorías + 12 CICASEP) |

Los conteos quincenales y mensuales son menores a 24 y 12 porque las reglas omiten vacaciones y días inhábiles: HGZ 49 omite 20 ene y 4 ago; HGP 2 omite 27 ene y 11 ago; UMFH 6 omite 1 feb (inhábil) y 2 ago (vacaciones); UMFH 15 omite 5 ago (vacaciones). Las visitas mensuales de UMFH 15 caen en jueves, el mismo día que UMF 37: la agenda muestra ambos eventos para que se decida cuál atender o reprogramar.

Reglas aplicadas:

- Se omiten asesorías de patrón durante vacaciones (**18–30 ene** y **31 jul–15 ago**) y en días inhábiles (**1 ene, 1 feb, 15 mar, 25 mar, 26 mar, 1 may, 16 sep, 15 nov, 25 dic**).
- CICASEP no se omite aunque caiga en vacaciones o día inhábil; la fecha del **4 de agosto** coincide con vacaciones de verano y se muestra con alerta.
- Los patrones, reglas y el enlace a la app de minutas se pueden ajustar en **Ajustes**; al desactivar un patrón se regenera la programación base sin borrar el seguimiento ya capturado.

## Datos y privacidad

- **Seguimiento local:** estatus, minuta, folio, notas, eventos manuales y preferencias viven en `localStorage` (`agenda_asesorias_2027_v1`) de este dispositivo. No hay sincronización entre dispositivos ni backend propio.
- **Minutas (solo lectura):** se consulta la API REST de Firestore, proyecto `competitividad-sinaloa`, colección `asistentes_minuta`, con la misma `apiKey` pública de la app CC. La agenda **no escribe** en Firestore (la escritura directa con `apiKey` devuelve `403 Missing or insufficient permissions`); las minutas se crean/editan en la app CC.
- **Respaldo:** en Ajustes se puede exportar/importar el estado completo en JSON y borrar solo el seguimiento o restablecer todo.

## Límites conocidos

- **REUNIONES CC, REUNION DEME. y CAPACITACIÓN CC** no tienen patrón en `PROG2027.xlsx`; solo aceptan eventos manuales. **UMFH 15 y UMFH 6** no existen en el selector de unidades de la minuta de la app CC (`CC/index.html`), y las tres categorías de coordinación/capacitación tampoco son unidades: en esos casos no hay sugerencia automática de vínculo y se registra folio y nota en la agenda. **HGP 2** sí está en ese selector.
- Las minutas de 2026 aparecen en la vista Minutas como históricas; no tienen asesoría compatible en la agenda 2027.
- El vínculo automático de minutas requiere que la minuta tenga la misma fecha y una unidad equivalente (`unidad` en Firestore igual al nombre de la unidad en la app CC).
- Si se borra el almacenamiento del navegador se pierde el seguimiento local: conviene exportar respaldos JSON periódicamente.

## Estructura

```
AGENDA_2027/
├── index.html              Estructura de la app (hero, KPIs, 4 vistas, 3 modales)
├── styles.css              Sistema visual responsive (móvil primero, tablet, escritorio)
├── manifest.webmanifest    Metadatos PWA e iconos
├── sw.js                   Service worker (shell offline; Firestore siempre por red)
├── vercel.json             Configuración de despliegue y cabeceras
├── icons/
│   ├── icon-192.png
│   └── icon-512.png
├── img/
│   ├── logo-imss-blanco.png  Logotipo IMSS para el hero
│   └── logo-cc-blanco.png    Logotipo Coordinación de Competitividad para el hero
└── js/
    ├── config.js           Constantes, catálogo de Configuracion (categorías/colores), patrones, festivos y estado inicial
    ├── utils.js            Fechas, formato, migración/guardado de estado y toast
    ├── data.js             Generación de eventos, vínculo con minutas y lectura de Firestore
    ├── render.js           Renderizado de hero, KPIs, calendario, seguimiento, unidades y minutas
    └── app.js              Interacciones, modales, ajustes, respaldo, CSV e inicio
```

## Uso local

Desde la carpeta `AGENDA_2027`:

```powershell
python -m http.server 4173
```

Abrir `http://localhost:4173/`. El service worker solo se registra en `http://`/`https://` (no en `file://`).

## Publicación (GitHub + Vercel)

1. Crear un repositorio nuevo (por ejemplo `agenda-2027`) y subir el contenido de `AGENDA_2027/` como raíz.
2. En Vercel: *Add New → Project → Import* el repositorio. Framework preset: **Other**; no requiere build command ni output directory (o `outputDirectory: "."`).
3. Con `vercel.json` incluido, `cleanUrls` y las cabeceras se aplican automáticamente.
4. Verificar en el dominio publicado:
   - la app carga y el service worker queda activo (DevTools → Application → Service Workers);
   - al tocar el badge de minutas se leen los documentos de Firestore;
   - el enlace de Ajustes apunta a la app CC publicada (`https://gildardomaro.github.io/CC/` por omisión).
5. Para actualizar la app y forzar refresco de la caché, subir la constante `VERSION` de `sw.js`.

## Pendientes antes de publicar

- Confirmar si CICASEP del 4 de agosto de 2027 se mantiene en vacaciones (hoy se conserva con alerta) y si los días inhábiles locales/adicionales son correctos.
- Confirmar si las visitas mensuales que caen en vacaciones o días inhábiles (UMFH 6 en febrero y agosto; UMFH 15 en agosto) se reprograman manualmente o si se desea otro criterio.
- Si en el futuro se requiere seguimiento compartido entre dispositivos, haría falta un backend con autenticación (Firestore Rules con usuario autorizado o similar); hoy la escritura directa no está permitida.
