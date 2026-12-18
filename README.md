# Dashboard Campaña 26/27 · Del Sur

Dashboard de seguimiento de campaña agrícola (Campo La Teresa). Es una web estática (HTML/CSS/JS vanilla, sin build step) que al cargar descarga tres archivos de datos publicados en este mismo repo, todos bajo **`data/`**:

- **`data/datosCampania2627.xlsx`** — 3 hojas: `consultaOT`, `consultaCultivos`, `consultaInsumos`.
- **`data/presupuesto-infraestructura-26-27.json`** — 10 ítems con el presupuesto de infraestructura usado en la pestaña Auditoría (`especificacion`, `cantidadPresupuestada`, `unidadMedida`, `costo`, `importeTotal`).
- **`data/recetas-insumos-26-27.json`** — 239 registros con la dosis por hectárea recomendada por cultivo e insumo. Es una versión **reducida** del presupuesto de insumos: solo dosis, sin costos ni volúmenes. Alimenta el seguimiento de receta de Auditoría de Insumos por Parcela.

- **`data/campanias-cerradas.json`** — las filas de `consultaOT` de las campañas **ya cerradas** (25/26, 24/25, Zafriña25, Zafriña26), sacadas del `.xlsx` para que no pesen en cada subida. Ver **Campañas cerradas**.

- **`data/receta-labores-25-26.json`** — cuántas labores distintas lleva cada cultivo en cada estadio, derivado del export de la campaña 25/26. Es el **divisor** del avance de campo: sin él, la primera labor confirmada sobre un lote lo dejaba en 100 % del estadio (ver **El divisor del avance**).

El `.xlsx` se parsea en el navegador con SheetJS; los JSON **no** pasan por SheetJS (`resp.json()`). A partir de ellos se renderizan KPIs, tablas y alertas.

> **El presupuesto de infraestructura pasó de Excel a JSON.** Antes se descargaba y parseaba un segundo `.xlsx` (`PRESUPUESTO ALISON INFRAESTRUTURA 26-27.xlsx`, hoja `INFRAESTRUTURA 26-27`) solo para leer 10 filas. El JSON se generó a partir de él con la misma lógica de parseo (mismo rango de filas, mismas columnas, mismos números pasados por `num()`), y se verificó que los indicadores de Auditoría salen **idénticos** con una fuente y con la otra. **Ese `.xlsx` ya no está en el repo** (se quitó a pedido del usuario una vez migrado el dato): el JSON es ahora la única fuente del presupuesto de infraestructura, y para actualizarlo se lo edita directamente. Si alguna vez hay un Excel nuevo, la sección Auditoría documenta qué filas y columnas hay que leer para regenerarlo.

> **La carpeta `data/`.** Los archivos de datos vivían en la raíz del repo y se movieron a `data/`. La ruta se arma una sola vez en `config.js` (`SRC_DATA`), de donde salen `SRC_XLSX`, `INFRA_SRC_JSON` y `RECETAS_SRC_JSON` con sus respectivos respaldos de GitHub.

## Cómo arrancar un servidor local

El navegador bloquea `fetch()` sobre `file://`, así que hay que servir la carpeta por HTTP. Cualquiera de estas opciones funciona (parado en la carpeta del proyecto):

```bash
python -m http.server 8080
```

```bash
npx serve .
```

Luego abrir `http://localhost:8080` (o el puerto que indique el comando).

La app descarga ambos `.xlsx` en tiempo real (con `cache:'no-store'`, para no servir una copia vieja del navegador), así que hace falta servirla desde un servidor; sin acceso al archivo se muestra la pantalla de error con reintento.

**De dónde salen los archivos de datos:** del **propio sitio**, por ruta relativa (`data/datosCampania2627.xlsx`). Cloudflare despliega el repo completo como assets estáticos (`wrangler.jsonc`: `assets.directory: "."`), así que el Excel que está en el repo se sirve desde el dominio del dashboard, por el CDN de Cloudflare. Si esa descarga falla, `loader.js` reintenta **una vez** contra `raw.githubusercontent.com` como respaldo (ver `SRC_XLSX` / `SRC_XLSX_RESPALDO` en `config.js`) — eso cubre el caso de abrir `index.html` directo desde el disco, donde `fetch` de una ruta relativa no funciona.

> Antes se leía siempre desde `raw.githubusercontent.com`. Se cambió el 17/08/2026: `raw` no es un CDN para tráfico de usuarios y limita conexiones — devolvió `503 Backend.max_conn reached` y `429 Too Many Requests` de forma sostenida desde el nodo de Buenos Aires, dejando el dashboard sin cargar (afectaba por igual al presupuesto de infraestructura, que no se había tocado).

**⚠️ Editar el Excel no alcanza:** el dashboard lee el `.xlsx` **publicado**, no el archivo local. Después de editar `datosCampania2627.xlsx` (o el presupuesto de infraestructura) en Excel hay que **commitear y pushear** ese archivo a `main` — si no, el sitio en vivo sigue mostrando los datos del último commit, aunque el Excel local ya esté actualizado. No hay ningún paso de build/bundle intermedio (sitio 100% estático): Cloudflare redespliega solo al llegar el push.

Si el archivo está abierto en Excel al momento de necesitar inspeccionarlo (ej. para depurar), Excel lo bloquea para lectura exclusiva — hay que copiarlo primero con `FileShare.ReadWrite` (o cerrarlo) antes de poder leerlo desde otro proceso.

## Pestañas del dashboard

1. **Resumen Ejecutivo** — KPIs ejecutivos, Detalle de Etapas por Cultivo, estado de las OT, actividad operacional por mes, distribución del gasto en áreas no agrícolas y Posibles Problemas en la Campaña. Desde "Detalle de Etapas por Cultivo" se entra a **Avance Detallado por Cultivo**, una vista de detalle que cuelga de esta pestaña y no ocupa un botón propio en la barra. Ver sección propia más abajo.
2. **Servicios** *(antes "Resumen de Gastos" — se renombró el botón, sin tocar cálculos ni ids internos)* — gasto por servicio/estadio, consumo de gasoil por área, trabajos hechos para terceros y evolución del gasto.
   > **Los rótulos visibles de este módulo usan los nombres de la OT.** El panel se llama "Detalle por Servicio" (antes "Detalle por Labor") y sus columnas son **Servicio** y **Estadio** (antes "Labor" y "Etapa"), igual que los campos `servicio` y `estadio` de `consultaOT`. Es un cambio de rótulo: no se tocaron los ids (`glabor`, `gestadio`, `gld`, `gld-sub`), ni las claves internas (`r.labor`, `r.estadio`), ni un solo cálculo. La única cadena de datos que cambió es el marcador de las OT sin estadio cargado, `'(Sin etapa)'` → `'(Sin estadio)'` (`servicios.js`), que se muestra tal cual en el filtro y en la columna. "Detalle de Etapas por Cultivo" (Resumen Ejecutivo) **no** se renombró: es otro módulo y agrupa por las cuatro etapas de `ETAPA_ORDEN`, no por el estadio crudo de la OT.
3. **Combustible** — Ingreso por proveedor y **Consumo por Uso / Detalle**, con cada movimiento atribuido por niveles (OT vinculada / Solo contratista / OT no disponible / Labor Propia) y filtros de Mes, Tercero y **Máquina**. KPI de Stock Inicial (dinámico) y Balance, con arrastre mes a mes.
4. **Insumos** — Ingreso/Consumo de insumos no-combustible en **cantidad real** (nunca en dinero), con flujo de Stock dinámico y filtros dependientes Tipo de Insumo → Insumo. Ver sección propia más abajo.
5. **Control de Hectáreas** — lotes con exceso de superficie vs. plan de cultivo (con tolerancia por servicio y sin alertar el sobrepase que la OT declara), labores de preparación repetidas que sumando superan el lote, lotes inhabilitados y OT sin correspondencia en el plan.
6. **Alertas Operacionales** — OT atrasadas, con filtro por Estado (Pendiente / En Ejecución / Todas) y color por fila según días de atraso.
7. **Auditoría** — tres sub-módulos dentro de la misma pestaña, con navegación propia: **Infraestructura** (presupuesto vs. ejecución real), **Insumos por Parcela** (qué insumo se aplicó en cada lote, cuánto por hectárea y con qué OT) y **Siembra por Parcela** (cruce de las OT de siembra confirmadas contra el campo `hectareasSembradas` de la parcela, para detectar errores de carga). Última pestaña de la barra. Ver secciones propias más abajo.

### El módulo abierto queda en la URL

Refrescar la página volvía siempre al Resumen Ejecutivo: el módulo activo vivía solo en la clase
`.active` del HTML servido, así que cada F5 lo reseteaba. Ahora **el módulo se escribe en el hash**
— `.../#combustible` — y al cargar se reabre ese.

El nombre sale de `data-mod` del botón (`#tabs-nav`, `index.html`), **no del índice de la pestaña**:
`resumen`, `servicios`, `combustible`, `insumos`, `hectareas`, `alertas`, `auditoria`. Si mañana se
reordenan las pestañas o se agrega un módulo, un enlace guardado sigue apuntando al mismo lugar.

Dos detalles de la implementación (`recordarModuloEnURL` y `restaurarModuloDeURL`, `render.js`):

- **Se usa `history.replaceState`, no `location.hash = …`.** Con `location.hash`, cada clic de
  pestaña agregaba una entrada al historial y salir del dashboard exigía tantos "atrás" como
  pestañas se hubieran visitado; además el navegador salta el scroll hacia un elemento con ese id.
  Verificado: cinco cambios de módulo dejan `history.length` en el mismo valor.
- **Un hash que no corresponde a ningún módulo no hace nada.** Una URL vieja o un enlace mal copiado
  abre el Resumen Ejecutivo, el que el HTML trae marcado activo, y la URL del usuario **no se toca**.

`restaurarModuloDeURL()` lo llama `loader.js` una sola vez, **después de `renderAll()` y de hacer
visible `#app`**: antes no hay nada dibujado, y el `scrollTo` de `show()` no tiene efecto sobre un
contenedor oculto. No hay listener de `hashchange`: quien cambia de módulo es siempre `show()`, así
que los tres caminos que llevan a un módulo — el botón de la barra, el menú hamburguesa del móvil y
"Ver detalle" de Posibles Problemas — escriben el hash sin código propio.

El **Avance Detallado por Cultivo** no tiene pestaña propia y no toca el hash: mientras se lo mira,
la URL sigue diciendo el módulo del que se entró (el Resumen), que es donde deja un refresco.

### Los KPI de Servicios cierran contra el Gasto Total

Los tres KPI de plata del módulo reparten el **Gasto Total**, sin que quede nada afuera:

```
Costo Labor + Costo Insumos + Costo Combustible = Gasto Total
```

Y el Gasto Total del módulo es **el mismo número** que el Costo Ejecutado del Resumen Ejecutivo:
US$ 1.445.923,66 en la 26/27. Los dos módulos dicen lo mismo.

Hasta el 22/09/2026 nada de eso era cierto, por dos huecos distintos que se arreglaron el mismo día.

**Hueco 1: la labor propia no se veía.** El KPI se llamaba «Costo Labor **Tercero**» y mostraba solo
`terc`, pero el Detalle por Servicio suma **tres** columnas: propia, tercero e insumos
(`servicios.js`). La labor propia se calculaba, entraba en el total y no aparecía en ningún lado —
US$ 15,73 en la 26/27, dos filas de Tratamiento de semillas sobre 47 OT. Así,
674.110,77 + 720.278,21 daba 1.394.388,98 contra un Gasto Total de 1.394.404,71.

Lo que lo hacía difícil de ver es que **los porcentajes cerraban igual**: los pies decían `48% del
gasto` y `52% del gasto`, 100% justo, porque el redondeo a entero se comía el 0,001% que faltaba.

La corrección: el KPI cuenta **toda la labor, propia más tercero** (decisión del usuario — un solo
KPI de labor, no uno nuevo para la propia). Desde el 24/09/2026 el Detalle por Servicio muestra
solo el **Costo Total** de cada fila (se quitaron las columnas Labor Tercero e Insumos a pedido del
usuario); el modelo sigue calculando las tres partes y los KPIs las usan.

**Hueco 2: el combustible quedaba afuera del total.** El KPI se llamaba «Gasto Total (servicios)» y
sumaba solo el Detalle por Servicio; el gasoil vivía en su propio panel sin entrar en ninguna cifra
global del módulo — US$ 51.518,95 en la 26/27, un 3,6% del gasto. Por eso el módulo cerraba en
1.394.404,71 y el Resumen Ejecutivo en 1.445.923,66, y no había forma de ver de dónde salía la
diferencia sin sumar los dos paneles a mano.

La corrección: el Gasto Total suma las cuatro patas (labor propia, labor de terceros, insumos y
combustible) y hay un KPI propio de **Costo Combustible**. El gráfico de **Gasto Acumulado de
Campaña** también se corrigió para contar el gasoil (`monthTotals`) — sin eso, su último punto
habría quedado en 1.394k contra un KPI de 1.446k, que es el mismo problema mudado de lugar. Ese
gráfico se quitó el 13/10/2026 (ver *La columna "Costo Servicio"*, más abajo) y con él
`monthTotals`, que no tenía otro consumidor.

El combustible se lee de `gasoil_sec` con los **mismos filtros** que usa `renderGasoil`, así que el
KPI dice exactamente lo que suma el panel de Consumo de Gasoil por Área que está más abajo.

**Los porcentajes suman 100,0 exacto.** Van con un decimal: a entero, los tres daban **101%**
(46,62 + 49,82 + 3,56 redondea a 47 + 50 + 4). Pero un decimal solo no alcanzaba — redondeando cada
uno por su cuenta, 3 de 28 combinaciones de filtro daban 99,9% o 100,1% (mayo, julio y septiembre).
Se reparte por **resto mayor**: se redondean los tres y el sobrante, nunca más de 0,1, se le suma al
más grande. El monto en dólares de cada KPI no se toca; esto es solo el porcentaje del pie.

Composición del gasto de la 26/27:

| | US$ | % |
|---|---|---|
| Costo Labor (propia + tercero) | 674.126,50 | 46,6 % |
| Costo Insumos | 720.278,21 | 49,8 % |
| Costo Combustible | 51.518,95 | 3,6 % |
| **Gasto Total** | **1.445.923,66** | **100,0 %** |

De los US$ 674.126,50 de labor, solo **15,73 son propios**: 0,001% del gasto. Es plata
insignificante, y esa es justamente la razón por la que el hueco podía quedarse años sin que nadie
lo notara. El problema nunca fue el monto: era que unos KPI se leían como la descomposición completa
de otro sin serlo, y si mañana crece la labor propia el hueco crece con ella.

Verificado en pantalla: el total cierra al céntimo y los porcentajes suman 100,0 en **28
combinaciones** — las 4 campañas, los 8 meses y los 16 cultivos.

El módulo tiene **cinco KPI**: Gasto Total, Labores Ejecutadas y los tres de plata. El de
«OT Confirmadas» se quitó a pedido del usuario (22/09/2026); el conteo de OT sigue en el Resumen
Ejecutivo y en cada fila del Detalle por Servicio.

## Qué texto va en la pantalla

El dashboard muestra **cifras y rótulos, no explicaciones**. Un panel dice `17 lotes`, `1 de 11 OT`,
`Divisor: 5 (no aplicado)` — no cómo hay que leer esos números, por qué están ordenados así, ni qué
quedó fuera del cálculo.

El porqué de cada regla vive en dos lugares que no compiten con la pantalla: los comentarios del
código, junto a la línea que la implementa, y este README. Los datos de respaldo de cada hallazgo
siguen enteros en el modelo (por ejemplo `e.dets` conserva todas las OT de un lote con sus banderas
`over` / `tolerado` / `declarado`, aunque el panel liste solo las que sobrepasan).

Lo que sí se muestra, porque es dato y no comentario: los números, sus unidades, los rótulos de
columna, las observaciones reales de las OT y los estados vacíos (`Sin casos`, `Sin OT en el
período`).

## Contenido de cada carpeta

- **`index.html`** — Markup semántico de la página (header, tabs, secciones por pestaña). No contiene estilos ni scripts inline; solo referencias a `css/` y `js/`. El orden de los botones `<button class="tab">` y de las `<section class="page">` debe coincidir 1 a 1 (`show(i, btn)` en `render.js` las empareja por posición, no por id) — mover una pestaña de lugar implica mover el botón **y** su sección juntos.
- **`css/`** — Un archivo por bloque visual, cargados en `index.html` en este orden: `base.css` (reset, variables `:root`, tipografía global, `.wrap`), `overlay.css`, `header.css`, `tabs.css`, `panel.css`, `kpis.css`, `cultivos.css`, `problemas.css`, `tables.css`, `gastos.css` (Servicios + Combustible + Insumos comparten estos estilos: `.gfilter`, `.kpis`/`.gkpis`, tablas con `.sopbar`), `alertas.css` (incluye el color de fila por días de atraso), `auditoria.css` (sub-navegación de la pestaña Auditoría y los sub-módulos Insumos por Parcela y Siembra por Parcela), `footer.css`.
- **`js/`** — Un módulo por responsabilidad, cargados en `index.html` en este orden (scripts clásicos con `defer`, sin módulos ES ni bundler):
  - `config.js` — constantes de la app: URLs de los tres archivos de `data/` (`SRC_DATA` + `SRC_XLSX` / `INFRA_SRC_XLSX` / `RECETAS_SRC_JSON`), nombres de hoja, catálogos de cultivos/etapas/operativas, `CAMPANIA_ACTUAL`, el mapeo manual `INFRA_MAP` (presupuesto ↔ Servicio de OT, ver sección Auditoría), y la variable de estado global `D`.
  - `utils.js` — funciones puras de formateo, parsing de números/fechas (incluye objetos `Date` nativos de SheetJS), normalización de texto, y `stockInicioDePeriodo()` — arrastre de stock mes a mes **genérico**, reutilizado tanto por Combustible como por Insumos (antes estaba escrito en línea solo para Combustible).
  - `data.js` — **orquestador** del modelo de datos. Conserva la única función pública `buildData(raw, proyecciones, insumos, presupuestoInfra, recetas)`, que ya no calcula nada: prepara las entradas, llama a las funciones de `js/data/` pasándoles explícitamente lo que necesitan, y ensambla el objeto final que consume `render.js`.
  - `js/data/` — el modelo de datos separado por dominio. Cada archivo expone funciones puras (reciben lo que necesitan por parámetro, devuelven colecciones explícitas) y **ninguno toca el DOM**:
    - `ordenes.js` — base compartida de `consultaOT`: normalización de filas, filtro por campaña (más la copia con todas las campañas que usa Servicios), agrupación por OT, modalidad de trabajo (hectáreas/horas/peso), importes, estados y KPIs de OT. Va primero porque todo lo demás depende de sus colecciones.
    - `cultivos.js` — plan de cultivo desde `consultaCultivos`, avance de campo por cultivo y etapa (incluida la receta de labores que le pone piso al divisor, `construirRecetaLabores()`), y Control de Hectáreas (excesos con tolerancia por servicio, labores de preparación repetidas que sumando superan el lote, lotes inhabilitados, OT sin correspondencia en el plan).
    - `servicios.js` — módulo Servicios completo (`construirServicios()`: detalle por servicio, gasoil, filtros y totales) y el paquete equivalente por cada campaña presente en `consultaOT`.
    - `combustible.js` — consumo e ingresos de gasoil y stock inicial.
    - `insumos.js` — ingresos, consumos y flujo de stock por (Tipo, Insumo, Unidad).
    - `auditoria.js` — los tres sub-módulos de la pestaña Auditoría: Infraestructura (presupuesto vs ejecución), Insumos por Parcela y Siembra por Parcela.
    - `recetas.js` — comparación de la dosis realmente aplicada por hectárea contra la receta de la campaña (`data/recetas-insumos-26-27.json`): normalización y conversión de unidades, índice de recetas, búsqueda conservadora y cálculo de desvío/estado. No lee ningún Excel.
    - `alertas.js` — OT Pendientes/En Ejecución y cuáles están atrasadas.
    - `resumen.js` — Gastos Operativos y todo `D.resumen` (KPIs, estados de OT, actividad mensual, posibles problemas). Se calcula último: reutiliza colecciones ya construidas por los demás dominios, nunca vuelve a recorrer las OT desde cero.

    **Orden de carga** (ver `index.html`): los nueve `js/data/*.js` van **antes** de `js/data.js`. Entre sí no tienen orden obligatorio (solo definen funciones, no ejecutan nada al cargarse), pero `data.js` sí tiene que ir último porque `buildData()` las invoca. `loader.js` sigue llamando a `buildData()` exactamente igual que antes.
  - `render.js` — todas las funciones que pintan el DOM (`renderAll`, `renderG`, `renderCombustible`, `renderInsumos`, `renderAlertas`, `renderAuditoria`, etc.) y el cambio de pestaña (`show`).
  - `events.js` — conecta los elementos interactivos del HTML (pestañas, selects de filtro, botón de reintento) con las funciones de `render.js`/`loader.js`. El filtro dependiente Tipo de Insumo → Insumo se resuelve acá: el `change` de `#itipo` llama primero a `actualizarFiltroInsumo()` (repuebla `#iinsumo` y limpia la selección si ya no aplica) y **después** a `renderInsumos()`.
  - `loader.js` — descarga el `.xlsx` de campaña (`cargarXLSX()`), el JSON de presupuesto de infraestructura (`cargarJSON()`) y el JSON de recetas (`cargarRecetas()`), los parsea, separa `consultaInsumos` en combustible/existencia inicial/otros insumos, normaliza y valida el presupuesto de infraestructura (`leerPresupuestoInfra()`), y dispara la carga inicial al terminar de cargar el DOM. A eso se suma `cargarRecetaLabores()` (el divisor del avance). Las cuatro descargas van en un mismo `Promise.all`. `cargarJSON()` es genérico y usa el mismo esquema de respaldo que `cargarXLSX()` (el sitio primero, GitHub como plan B una sola vez), y su error **sí** se propaga: sin presupuesto no hay Auditoría. Las de los dos JSON de receta, en cambio, **no pueden tumbar la carga**: si fallan, se registran en consola y devuelven `null` — el dashboard sigue igual, con el seguimiento de receta marcado como no disponible y el avance calculado con el divisor de las labores confirmadas.
- **`data/`** — los archivos de datos que el dashboard descarga en runtime: `datosCampania2627.xlsx`, `campanias-cerradas.json` (ver **Campañas cerradas**), `presupuesto-infraestructura-26-27.json`, `recetas-insumos-26-27.json` y `receta-labores-25-26.json` (el divisor del avance, ver **El divisor del avance**). No hay build: se sirven tal cual desde el repo, así que actualizar los datos es commitear estos archivos.
- **`vendor/xlsx.full.min.js`** — copia sin modificar de [SheetJS](https://sheetjs.com) (`xlsx@0.18.5`), usada para leer el `.xlsx` en el navegador.

## Campañas cerradas (`data/campanias-cerradas.json`)

El `.xlsx` trae **solo la campaña vigente**. Las cerradas viven congeladas en `data/campanias-cerradas.json`, y `loader.js` suma sus filas a `consultaOT` antes de `buildData()`.

**Por qué.** La consulta de Albor filtra por fecha, no por campaña, así que es fácil que la exportación arrastre el historial entero: el 18/12/2026 salió con 28.381 filas y **11 MB** en vez de 9.190 y 5 MB. Ese peso se paga **entero en cada subida** —git guarda el `.xlsx` completo cada vez, y si el repo crece demasiado el deploy de Cloudflare falla al clonar—, y es peso de datos que no cambian: una zafra cerrada se trae una vez.

Congelada, 25/26 se sigue viendo igual en los selectores de Campaña del Resumen Ejecutivo, Avance Detallado, Servicios e Insumos por Parcela: las filas entran al mismo arreglo y con la misma forma que las del Excel, así que las calcula el **mismo código** que la campaña vigente. No hay una segunda vía ni números paralelos.

### Congelar una campaña

```
node tools/congelar-campania.mjs 25/26              informa qué haría, sin tocar nada
node tools/congelar-campania.mjs 25/26 --escribir   además escribe el JSON
```

Hay que correrlo sobre un `.xlsx` que **sí** traiga esa campaña (una exportación ancha, hecha a propósito). El archivo guarda varias campañas: congelar una nueva no borra las anteriores.

Formato **columnar** (`columnas` + `filas` como arreglos) y no una lista de objetos: repetir los 65 nombres de columna en cada una de las 13.790 filas de 25/26 lleva el JSON de 7,3 MB a 20 MB.

### Cómo se mezcla, y por qué no se duplica nada

Se descarta la fila congelada cuando el `.xlsx` ya trae **esa misma fila**, no la campaña entera. Importa porque una exportación de 26/27 igual arrastra las pocas líneas de campañas viejas que siguen moviéndose —hoy, el secadero de arroz de 25/26—: descartar la campaña completa por esas perdería las 13.790 congeladas, y sumarlas sin mirar duplicaría cada OT y los costos saldrían al doble.

La clave es **`iD_IT_Orden_Trabajo`**, el id de la *línea* en Albor — no `ordenTrabajo`, que se repite una vez por cada insumo y servicio de la OT. Comprobado contra el dato real: único y nunca vacío en las 28.381 filas de la exportación completa.

La consola del navegador deja el rastro en cada carga: `Campaña 25/26 (congelada el …): +13.570 filas de 13.790, 7.509 OT; 220 ya venían en el .xlsx y no se duplicaron.`

### Cuándo hay que volver a congelar

Una campaña cerrada todavía gotea: 25/26 tuvo 12 líneas en noviembre y 3 en diciembre de 2026, y le quedan 41 líneas sin confirmar (el secadero, más OT de 2025 que nunca se cerraron). Mientras esas líneas sigan apareciendo en la exportación vigente, el tablero las ve igual —la mezcla las suma a las congeladas—. Volver a congelar hace falta cuando se quiere **consolidar** ese goteo, o cuando Albor corrige datos viejos que ya no viajan en la exportación: se pide una exportación ancha, se corre el script de nuevo y se commitea.

El script avisa en pantalla cuando la campaña que está congelando tiene OT sin confirmar.

### Si el archivo no se puede descargar

No pasa nada grave: `cargarCampaniasCerradas()` registra el error y devuelve `null`, igual que las recetas y el baseline. El tablero muestra la campaña vigente como siempre; los selectores de Campaña se quedan sin las anteriores.

## Filtro de campaña (`CAMPANIA_ACTUAL`)

`config.js` define `const CAMPANIA_ACTUAL = '26/27'`.

**Se aplica a:**
1. **`consultaOT`** (`data.js`) — filtra por el campo `campania` exacto. Afecta a casi todo lo que depende de las OT: KPIs de OT, Detalle de Etapas por Cultivo, Control de Hectáreas, Alertas, Posibles Problemas, Servicios y Auditoría (todo se construye a partir de `OTS`/`rows`). Todas estas colecciones se arman sobre las OT ya agrupadas por `agruparOTS()`, que además descarta las líneas que no están en el estado de su OT — ver "Agrupación por OT" más abajo.
2. **`consultaCultivos`** (plan de cultivo, `data.js`) — esta hoja no trae una columna de texto `campania` propia, pero el campo `nombre` (ej. `"LA TERESA 201 ARROZ 26/27"`) siempre termina en el sufijo de campaña; se extrae con una regex y se descarta toda fila cuyo sufijo no coincida con `CAMPANIA_ACTUAL`. Filas sin sufijo reconocible (formato histórico) pasan sin filtrar, ya que no hay forma de determinar su campaña.

**NO se aplica a `consultaInsumos`** (ni Combustible ni el módulo Insumos): esta hoja se procesa **completa**, sin recortar por campaña ni por fecha — es una decisión explícita (antes se filtraba y se sacó a pedido), documentada en `loader.js` y `data.js`. Si el año que viene aparecen movimientos de más de una campaña mezclados ahí, van a entrar todos.

La tarjeta de avance de Maíz integra la siembra de las actividades `MAIZ` y `MAIZ ZAFRIÑA` de la campaña `26` (Zafriña26). El usuario confirmó que comparte el plan de Maíz 26/27 y que la separación de zafra es operativa. La siembra se suma contra ese único plan, con tope en la superficie total planificada, sin agregar otra meta. Los lotes se mantienen separados por campaña para agrupar las labores. Los indicadores y problemas de la campaña mantienen su base original.

`consultaOT` puede traer varias campañas mezcladas en la práctica (la fuente a veces incluye la campaña anterior completa) — sin este filtro, todos los KPIs quedarían inflados. `data.js` loguea en consola cuántas filas se descartaron por campaña en cada carga (tanto de `consultaOT` como de `consultaCultivos`).

### El costo consolidado de todas las campañas

`costo_total_consolidado` (`construirServiciosPorCampania`, `js/data/servicios.js`) suma el importe de las OT confirmadas de **todas** las campañas de `consultaOT`. Durante un tiempo fue lo que mostraba la tarjeta **Costo Ejecutado** del Resumen Ejecutivo; **ya no**. Desde que ese módulo tiene su propio selector de Campaña, la tarjeta muestra el costo de la campaña **seleccionada**, la misma que produce `OT Confirmadas` y `OT Atrasadas` a su lado (ver "Filtro de Campaña" más abajo). `costo_total_consolidado` y `costo_por_campania` se siguen calculando y exponiendo en `D` para quien los necesite, pero hoy **no se muestran en ninguna parte**: `render.js` no los lee.

Con el dato de la campaña 26/27 en curso:

| Campaña | Costo ejecutado | |
|---|--:|--:|
| **26/27** (vigente) | 1.195.032,45 | 96,2 % |
| 25/26 | 24.568,61 | 2,0 % |
| 26 | 22.279,29 | 1,8 % |
| 25 | 383,24 | 0,0 % |
| **Consolidado** | **1.242.263,58** | |

La tarjeta muestra la primera fila, no el total.

### Por qué el avance de cultivos NO puede incluir otras campañas

Es una pregunta que ya surgió, así que queda documentada para no volver a investigarla.

**`consultaCultivos` trae únicamente la campaña vigente.** Verificado contra el `.xlsx`: las 277 filas terminan en el sufijo `26/27`, ninguna en otro. El avance es *hectáreas ejecutadas ÷ hectáreas planificadas*, y el plan de cultivo es el denominador — sin plan de las campañas anteriores no hay porcentaje que calcular para ellas.

Y sumar sus OT al avance de la campaña vigente **no movería el número**. De las 111 OT de otras campañas, solo 19 llegan a un cultivo de `CULTIVOS` y a una etapa de `ETAPA_ORDEN` (las 59 de ARROZ *Secadero* quedan fuera porque Secadero no es una etapa del ciclo; el resto son MAIZ ZAFRIÑA, AVENA, OPERATIVO o PARCELA). Esas 19 caen sobre lotes que **no existen en el plan 26/27**:

- **MAIZ**, 14 OT de la campaña 26, todas sobre el lote `.23C`. El maíz 26/27 son los lotes 69, 70, 71A, 72A y 73A.
- **SORGO**, 5 OT de la 25/26, sobre 111, 113B y 113C. El sorgo 26/27 son 48, 49, 50, 51, 87, 98, 28D…

`equivalenteLoteEstadio` capa cada labor con `Math.min(ejecutadasReales, planificadas)` y `planificadas = RTK[cultivo][lote] || 0`, que para esos lotes vale **0**: aportarían 0,00 ha. Lo único que cambiaría son los contadores `OT Confirmadas / Totales` de cada etapa, que salen de `sub` y no se capan — es decir, mostraría más OT con el mismo avance, que es peor que no mostrarlas.

**Para que esto sea posible** hace falta que `consultaCultivos` traiga las parcelas de las otras campañas. Con ese dato, el camino correcto es un selector de campaña en el Detalle de Etapas por Cultivo (igual al que ya tiene Servicios), donde cada campaña se mide contra su propio plan — nunca una suma de todas contra el plan de la vigente.

## Agrupación por OT (`agruparOTS`)

Una orden de trabajo son **varias filas** de `consultaOT`: el servicio, una o más líneas de labor y las de insumos. `agruparOTS()` (`js/data/ordenes.js`) las junta por número de OT y de ahí salen el importe (`imp`), la superficie trabajada (`ha_trab`), las horas, los kilos y el reparto Labor Propia / Labor Tercero / Insumos.

### Una OT puede tener sus líneas en estados distintos

Albor confirma **por línea**, no por orden. El estado de la OT sigue siendo el de su primera línea (`r0.estado`), pero sus magnitudes ejecutadas se calculan **únicamente con las líneas que están en ese mismo estado**:

```js
const todas = otMap[id], r0 = todas[0];
const g = todas.filter(x => x.estado === r0.estado);
```

Antes se sumaban todas, y una OT confirmada a medias arrastraba al costo ejecutado y al avance trabajo que todavía no se había hecho.

**El caso que lo destapó (17/09/2026).** La OT 4958 hace dos labores en dos lotes:

| Línea | Servicio | Lote | Estado | ha | US$ |
|---|---|---|--:|--:|--:|
| 117242 | 2° Plaina | .43 | Confirmado | 22,76 | 751,08 |
| 117243 | 1° Plaina | .41 | **Pendiente** | 40,56 | **1.338,48** |

La línea pendiente trae `dosisReales = 0`, `Has. Reales` vacío y `facturada = NO`: no se hizo. Pero como la primera línea es la confirmada, la OT entera contaba como ejecutada. Tres síntomas, todos del mismo origen:

- **Costo ejecutado** US$ 1.196.370,93 en vez de **1.195.032,45** — la diferencia es exactamente esos 1.338,48. Lo detectó el usuario sumando las OT confirmadas en el Excel.
- **Preparación de Suelo de ARROZ** 3.509,49 ha (90,2 %) en vez de **3.502,73 ha (90,1 %)**: una 1° Plaina no hecha entraba al promedio del lote .41 como labor cumplida.
- **Servicios** atribuía las 40,56 ha y los 1.338,48 al grupo **2° Plaina**, porque el servicio de la OT también sale de la primera línea.

**Alcance.** Es la **única** OT mixta del dato: 1 de 1.987 contando las cuatro campañas, y ninguna línea viene sin estado. Para las otras 1.986 el filtro no descarta nada y `g` es idéntica al grupo completo. Verificado con el arnés comparando el modelo entero antes y después: de las **70 claves de `buildData()` solo se mueven 9**, todas por esta OT (`costo_total`, `costo_total_consolidado`, `gasto_total`, `costo_por_campania`, `cultivos`, `gastos`, `resumen`, `resumen_campanias`, `servicios_campanias`); en `gastos` cambia **1 de 213** entradas. Los conteos de OT (1.562 confirmadas, 160 en ejecución, 126 pendientes, 185 atrasadas), las alertas, el combustible, los insumos y las dos auditorías quedan idénticos.

**`lines` también queda filtrado.** Es lo que consumen Servicios (`servicios.js`), la Auditoría de Siembra (`haSembradaDeOT`) y el avance de cultivos, así que tiene que estar limpio por el mismo motivo. `lines_todas` conserva el grupo completo para rastreo; hoy no lo consume nadie.

> **Lo que esto no hace.** La parte pendiente de una OT mixta no se cuenta en ningún lado: la OT aporta su parte confirmada y nada más, y sigue figurando como una sola OT confirmada en los contadores. Es deliberado — el arreglo de fondo es en Albor, dejando la OT en un solo estado.

### La observación de la OT

`consultaOT.observaciones` es un **campo de la orden, no de la línea**: verificado sobre las 1.891
OT de la 26/27, ninguna trae dos textos distintos entre sus líneas. Por eso `agruparOTS` la expone
como `obs`, tomando la primera línea que la traiga.

1.351 OT la tienen cargada. Es el único lugar del dato donde constan cosas que ningún número dice, y
por eso dos módulos la leen: **Trabajos para Terceros** (Servicios) y **Control de Hectáreas**.

Hay que leerla con cuidado, porque la mayor parte es ruido: **561 OT tienen solo el sello `OT OK`**
—una marca de revisión, no información— y muchas otras traen únicamente la dosis aplicada
(`Garant: 0,035 L/ha`) o el nombre de la máquina, que es lo que ya usa `combustible.js` para
atribuir el gasoil. Por eso ningún módulo lee el texto entero: todos buscan un patrón declarado en
`config.js`.

El sello sirve además como indicador propio: **801 de las 1.697 OT confirmadas están revisadas**.

## Resumen Ejecutivo

### Filtro de Campaña (exclusivo de este módulo)

Arriba de los KPIs hay un selector de **Campaña** que controla **todo** el Resumen Ejecutivo y la vista **Avance Detallado** que cuelga de él: KPIs, costos, Detalle de Etapas por Cultivo, Estado de las OT, Actividad Mensual, Gastos Operativos y Posibles Problemas. Abre siempre en `26/27` y no recuerda la última elección entre cargas.

**No es un filtro global.** Servicios (que tiene su propio selector de campaña), Combustible, Insumos, Control de Hectáreas, Alertas Operativas y Auditoría **no reaccionan** a este selector: siguen leyendo `D.exceso` / `D.alertas` / `D.gastos` / etc., recortados a `CAMPANIA_ACTUAL`. Verificado con el arnés: de las 69 claves de `buildData()` la única que cambió al introducir el filtro es `resumen` (por el KPI de costo, ver abajo), y se agregó `resumen_campanias`.

Los dos selectores —el del Resumen y el del Avance Detallado— comparten un único estado, `campaniaResumenActiva` (`render.js`): cambiar cualquiera mueve el otro y vuelve a dibujar las dos vistas.

**Cómo está armado.** `construirResumenPorCampania()` (`js/data/resumen.js`) arma un paquete completo por cada campaña de `consultaOT`, con el mismo patrón que `construirServiciosPorCampania`: la campaña vigente **no se recalcula** —se le pasa lo que `buildData()` ya armó— y las demás se derivan con las **mismas** funciones (`normalizarFilasOT` → `agruparOTS` → `construirCultivos`/`construirOperativas`/`construirControlHectareas`/`construirAlertas`/`construirResumen`). Cambiar el selector es elegir un paquete ya calculado: no se relee el Excel ni se recalcula nada en `render.js`.

El paquete incluye su **propio** Control de Hectáreas y sus **propias** alertas porque las reglas de Posibles Problemas los necesitan; los que consumen esos módulos (`D.exceso`, `D.alertas`) quedan intactos. Ojo con la distinción: *Posibles Problemas* del Resumen sí cambia con la campaña, *Alertas Operativas* (módulo propio) no.

**El KPI "Costo Ejecutado" cambió de definición.** Antes era `costo_total_consolidado` (la suma de **todas** las campañas de `consultaOT`); ahora es el costo de las OT confirmadas **de la campaña seleccionada**, la misma que produce OT Confirmadas y OT Atrasadas. Con el selector en 25/26 el número anterior habría seguido siendo el de todas juntas. En 26/27 eso baja el KPI de **US$ 1.243.408,33 a US$ 1.196.253,29**; `costo_total_consolidado` y `costo_por_campania` se siguen calculando y exponiendo en `D` para quien los necesite.

**`consultaCultivos` es el padrón físico común.** Sus 277 filas son todas 26/27 (verificado contra el dato), así que el mismo objeto `RTK`/`RTK_TOT` se reutiliza para todas las campañas — no se copia ni se duplica superficie: las hectáreas planificadas por cultivo son idénticas en las cuatro campañas y el total sigue siendo 4.671,25 ha.

**Consecuencia real para campañas anteriores:** los lotes que trabajó 25/26 **no existen** en el padrón 26/27 (SORGO usó 113B, 113C y 111; ARROZ solo "SECADERO ARROZ"), así que su avance da 0 % aunque tenga OT y costo. No es un error de cálculo: es el tope contra el plan del lote aplicado sobre un lote sin plan. El propio dashboard lo explica — con 25/26 seleccionado aparece el problema *"OT sin correspondencia en el plan de cultivo: 64 OT"*. Para mostrar un avance histórico real haría falta el plan de cultivo de esa campaña, que el Excel hoy no trae.

**La siembra de Zafriña26 ya no se pliega a Maíz 26/27.** Esa integración se agregó cuando el Resumen Ejecutivo solo podía mostrar 26/27 y era la única forma de ver esa siembra. Con el selector de campaña dejó de corresponder: hacía que el maíz figurara sembrado al 26,3 % en una campaña en la que **todavía no se sembró** — las dos únicas OT de siembra de maíz (1836 y 1837) son de campaña `26`, no hay ninguna de 26/27. Ahora cada campaña se calcula con sus propias OT y ninguna hereda ni presta OT a otra.

Efecto: MAIZ 26/27 pasa a mostrar Preparación de Suelo 100 % y Cuidados 100 %, sin etapa Siembra ("Sin actividad registrada en OT confirmadas"). El avance a nivel cultivo no cambia (sale del estadio más avanzado, Cuidados). ARROZ, SORGO y SOJA quedan idénticos.

Esa siembra sigue visible en la campaña Zafriña26 con sus OT, fechas y costos, pero con **0 ha de avance**: sus lotes (.23C, .23D) no están en el plan de cultivo de MAIZ (69, 70, 71A, 72A, 73A, SECADERO, PARCELA), así que el tope contra el plan del lote los deja en cero. El mecanismo de plegado sigue en `construirCultivos` (parámetro `rawTodasCampanias`, hoy sin ningún llamador que lo use) por si la regla vuelve a pedirse.


Vista gerencial: `D.resumen` (`js/data/resumen.js`, calculado una sola vez dentro de `buildData()`) alimenta todos los componentes; `render.js` solo pinta, no recalcula.

**El tratamiento de semillas no cuenta como avance de siembra.** El avance por etapa sale del campo `Estadio` de la OT, pero dentro de `Estadio = "Siembra"` se cargan trabajos que no son sembrar: hoy, tratamiento de semillas (se hace **antes** de sembrar y **sobre la semilla**, no sobre el lote). Verificado contra el dato real: en la campaña 26/27 ese estadio contiene *únicamente* "Tratamiento de semillas" (7 OT) y "Tratamiento de semilla arroz tractor x Hs" (1 OT), así que todo el avance de siembra que se mostraba venía de ahí — ARROZ figuraba con Siembra al 4,9% (188,48 ha) sin haber sembrado nada.

Esos servicios se excluyen con `SIEMBRA_SERVICIOS_NO_SIEMBRA` (`config.js`), una lista de **prefijos** comparados con `normHdr`, que **solo aplica dentro del Estadio Siembra**. Es una lista de exclusión y no una lista blanca de servicios de siembra a propósito: si mañana se carga la siembra con otro nombre tiene que contar sola, no quedar en 0% en silencio. La siembra real se carga con el servicio llamado exactamente `Siembra`. Las OT excluidas no se pierden: sus costos, su conteo y su presencia en Servicios/Insumos siguen igual, solo dejan de acreditar superficie sembrada, y quedan en `D.siembra_excluidas` para trazabilidad.

Orden de la pestaña, de arriba hacia abajo:
1. **KPIs ejecutivos** (`#exec-kpis`, `renderResumenKPIs()`) — **solo 4**, operativos/financieros generales: OT Confirmadas, OT Atrasadas (misma definición exacta que Alertas Operacionales), Costo Ejecutado y Gasto No Agrícola. Cada tarjeta usa un acento de color a la izquierda (`.kpi-g/-y/-o/-r/-gris`) en vez de pintar toda la tarjeta; en escritorio ocupan una sola fila (grilla de 4 columnas, heredada de `.kpis`), 2 por fila en pantallas medianas y apiladas en 1 columna en pantallas muy angostas (`.kpis-exec`, `resumen.css`). **Ya no existen** los KPIs generales de superficie (Hectáreas Planificadas/Ejecutadas/Pendientes, Avance General) — esa información se retiró de esta fila a pedido del usuario porque duplicaba, como un total de campaña, lo que ya se puede leer con más contexto en "Detalle de Etapas por Cultivo".
2. **Detalle de Etapas por Cultivo** (`#cults`, `renderCultivoDetalle()`) — bloque analítico por cultivo (sin gráficos intermedios): el progreso de Preparación de Suelo/Siembra/Cuidados/Cosecha, y — para el **estadio actual** (el más reciente con actividad confirmada) — Ha Planificadas (el plan de cultivo no tiene desglose por estadio, así que es siempre la meta de toda la campaña), Ha Ejecutadas y OT Confirmadas/Totales, los tres **del mismo estadio**, nunca mezclados con otro (`c.etapas[].ha_plan/otConfirmadas/otTotales` en `data.js`). Sin ninguna etapa reconocida todavía, se muestra 0 ha / 0 de las OT totales del cultivo, junto con el mensaje "Sin actividad confirmada aún".
3. **Estado de las Órdenes de Trabajo** (`#resumen-estados-ot`, `renderEstadosOT()`) — barra apilada + leyenda con las categorías reales de `Estado` en `consultaOT` (Confirmado/En Ejecución/Pendiente); cualquier otro valor real se agrupa como "Otros" con el detalle de qué estados incluye, nunca oculto.
4. **Actividad Operacional por Período** (`#resumen-actividad-mensual`, `renderActividadMensual()`) — columnas con la cantidad de OT Confirmadas por mes (Fecha Real); se rotula explícitamente como "OT" para no confundirse con hectáreas (no todas las OT traen Has. Reales).
5. **Gastos Operativos** (`#opex-total`/`#opex-rows`, `renderGastosOperativos()`) — misma posición y misma tarjeta (`.panel`) que ocupaba la vieja "Distribución del Gasto: Áreas No Agrícolas" (mismo cálculo, `D.operativas`/`D.oper_costo`/`D.oper_part` sobre `OPERATIVAS` en `config.js`, nunca se inventó una clasificación nueva ni se recalculó nada en `render.js`). Tarjeta con el total y **una sola fila por categoría** (nombre, barra proporcional, importe, % sobre el total operativo y OT, con el botón "Ver detalle" al final de la misma fila) — sin tabla aparte que repita la misma información (se eliminó a pedido del usuario). Cada categoría se puede expandir ("Ver detalle", delegación de evento en `events.js` sobre `#opex-rows`, sin listeners por fila) para ver, debajo de su propia fila, su composición real por Servicio + Contratista (mismos marcadores `'(Labor Propia)'`/`'(Sin contratista)'` que ya usa "Detalle por Servicio" en Servicios). El % de cada categoría (`o.partOperativo`) es sobre el total operativo, no sobre el costo total de toda la campaña; el total general solo se muestra en la tarjeta superior, no se repite al final de las filas. Sin gastos operativos para el alcance actual, muestra el estado vacío explícito (total en US$ 0,00, sin porcentajes inválidos).
6. **Posibles Problemas en la Campaña** (`#probs`, `renderProblemasResumen()`) — alertas dinámicas con severidad (`critica`/`alta`/`media`/`informativa`, colores `.prob-r/-o/-y/-gris`), ordenadas por severidad y luego por impacto. Reglas: OT atrasadas (misma lógica de Alertas Operacionales), cultivos con avance por debajo del promedio de campaña (desviación relativa, nunca un "atraso agronómico" confirmado), superficie ejecutada por encima del plan, OT sin correspondencia en el plan de cultivo, cultivos planificados sin ejecución registrada, concentración elevada del gasto en una sola labor, y datos incompletos (OT sin Actividad o sin Fecha Teórica). Los botones "Ver detalle" navegan a la pestaña correspondiente reutilizando `show()` (delegación de evento en `events.js`, sin `onclick` inline). Sin problemas detectados, se muestra un estado positivo explícito, nunca la sección vacía.

### Estadio vacío: respaldo por el servicio de la labor

El avance de cada etapa sale de la columna `Estadio` de la OT. Cuando esa columna viene **vacía** —y solo entonces— se usa el estadio que declara el servicio de su línea de labor (`Tipo de Insumo/Servicio`, expuesto como `o.estadioServicio` en `ordenes.js` y resuelto por `estadioAvance()` en `cultivos.js`). Sin esto, una OT sin estadio desaparecía del avance por completo: no sumaba en ninguna etapa ni figuraba en ningún listado.

El caso real es la **OT 4339** (ARROZ, lote 137, "1° Plaina", 20,48 ha, Confirmada, US$ 675,84): Albor la dejó sin `Estadio`, pero su línea de labor dice `PREPARACION DE SUELO`. Es la **única** OT Confirmada de toda la campaña sin estadio en ninguna de sus líneas.

**El respaldo nunca corrige un estadio ya cargado, solo completa un vacío.** Las dos columnas no son sinónimos: `Tipo de Insumo/Servicio` trae el tipo de insumo en las líneas de insumo (HERBICIDAS, SEMILLAS, COMBUSTIBLES) y el estadio del servicio en las de labor, y aun así discrepa del `Estadio` en 377 de las 1.228 líneas de labor de la campaña — "Tractor x Hs bomba lata" está en el Estadio *Secadero* y su servicio dice *CUIDADOS*. Si el respaldo pisara el valor cargado, 37 OT de secadero, infraestructura y trabajos operativos entrarían al avance agronómico, justo lo contrario de lo que se busca.

**Alcance:** vale únicamente para el avance de cultivos. El campo `estadio` de la OT no se toca, así que Servicios, Combustible, Insumos, Auditoría, Alertas y Control de Hectáreas siguen viendo exactamente lo mismo que antes — para ellos esa OT sigue sin estadio. Verificado con el arnés de regresión: de las 69 claves de `buildData()`, la única que cambió es `cultivos`.

**Efecto en el número:** ARROZ · Preparación de Suelo pasó de 90,1 % (3.506,08 ha) a 90,2 % (3.509,49 ha). Los 20,48 ha de la OT se convierten en 3,41 ha de aporte porque las reglas de siempre siguen aplicando: la OT entra al grupo "1° Plaina" del lote 137, que con ella llega a 87,95 ha —exactamente el plan de cultivo del lote, o sea que la plaina quedó completa entre la OT 3733 y esta— y ese valor se promedia con las otras 5 labores del lote (`20,48 / 6 = 3,41`).

### El divisor del avance: la receta de labores

El avance de un `(lote, estadio)` es el **promedio** de sus labores, cada una capada al plan del lote.
La pregunta es entre cuántas se promedia, y hasta el 18/09/2026 la respuesta era "entre las labores
que ya están confirmadas". Eso tiene una consecuencia que rompe el número:

> **la primera labor que se confirma sobre un lote lo deja en 100 % de ese estadio**, porque el
> divisor es 1.

El caso que lo destapó: **MAIZ marcaba 100 % de Cuidados sin haberse sembrado**. Sus 5 lotes tenían
una sola labor de cuidados confirmada (Esparcidor de Sólido), así que cada uno promediaba `x/1` y
daba el plan entero. Lo mismo, más diluido, en SORGO — 6 lotes al 100 % individual — y el efecto
inverso, ya conocido: **confirmar una labor nueva hacía BAJAR el porcentaje**, porque crecía el
divisor.

El dato no sabe cuántas labores lleva un ciclo. No existe en ningún lado: `consultaCultivos` planifica
hectáreas, no labores, y `recetas-insumos-26-27.json` es de insumos. Así que el divisor se saca de la
campaña anterior.

**`data/receta-labores-25-26.json`** — derivado del export de Consulta OT de la 25/26 (13.691 filas,
15/02/2025 a 17/09/2026: el ciclo completo) con **el mismo filtro que usa el avance** — solo
Confirmadas, estadio reconocido, modalidad hectáreas —, contando labores distintas por lote. El valor
de cada cultivo/estadio es la **mediana**, no el promedio: un lote que recibió once aplicaciones no
debe arrastrar al resto. El `.xlsx` fuente **no está en el repo**: se analiza una vez y lo que se
versiona es el JSON (14 KB).

```
divisor(lote, estadio) = max( labores confirmadas del lote , receta(cultivo, estadio) )
```

**Es un piso, nunca un tope.** Un lote que ya lleva más labores que la receta conserva las suyas, así
que la receta nunca puede inflar un avance: solo puede bajarlo hasta lo que el ciclo realmente exige.
Y un cultivo/estadio sin receta da divisor 0, que no impone nada y deja el cálculo como estaba.

| cultivo | Preparación | Siembra | Cuidados | Cosecha |
|---|---|---|---|---|
| ARROZ | **4** (118 lotes, 11 labores) | *excluida* | **7** (105 lotes, 18 labores) | 1 (104 lotes) |
| SOJA | **5** (34, 12) | *excluida* | **7** (30, 18) | 2 (30) |
| SORGO | **3,5** (14, 9) | *excluida* | **9** (14, 12) | — |
| MAIZ | **5** (7, 6) | *excluida* | **7** (7, 9) | — |

El efecto sobre la campaña 26/27, contra el cálculo sin receta:

| | sin receta | con receta |
|---|---|---|
| ARROZ Preparación | 90,1 % | **62,0 %** |
| ARROZ Siembra | 39,5 % | 39,5 % (sin cambio) |
| ARROZ Cuidados | 36,2 % | **5,6 %** |
| SORGO Preparación | 97,6 % | **65,5 %** |
| SORGO Cuidados | 34,7 % | **3,9 %** |
| SOJA Preparación | 96,2 % | **44,3 %** |
| SOJA Cuidados | 28,6 % | **4,1 %** |
| MAIZ Preparación | 100 % | **33,0 %** |
| MAIZ Cuidados | 100 % | **14,3 %** |

**Qué significa ahora el número.** Dejó de ser "cuánta superficie tocó esta etapa" y pasó a ser
**"cuánto del trabajo del ciclo está hecho"**. Ninguna etapa llega a 100 % hasta completar todas sus
labores sobre todos sus lotes. En ARROZ · Preparación, los divisores que aplican son 4, 5, 6 y 7 —
ninguno menor a 4; antes eran 1, 2, 4, 5, 6 y 7, y todos los lotes con una, dos o tres labores
confirmadas subieron a 4. De ahí sale la caída de 90,1 % a 62,0 %.

#### Siembra queda afuera (`RECETA_LABORES_ESTADIOS_EXCLUIDOS`)

No es una preferencia: **la receta de Siembra y el avance de Siembra no cuentan lo mismo**. La mediana
de 2 labores por lote de la 25/26 sale de contar `Siembra` **más** `Tratamiento de semillas`:

```
ARROZ siembra · 103 lotes · mediana 2
   Siembra                  102 lotes
   Tratamiento de semillas   87 lotes
   RESiembra                 10 lotes
   RESiembra s/implemento     2 lotes
```

Y el avance de Siembra **descarta explícitamente el tratamiento de semillas**, que no acredita
superficie sembrada (ver `esAvanceDeSiembraValido` y `SIEMBRA_SERVICIOS_NO_SIEMBRA`). Usar ese 2 como
divisor sería dividir por una labor que el numerador se niega a acreditar: el avance de siembra caería
a la mitad por una inconsistencia del cálculo, no porque falte trabajo. Para incorporarla habría que
aplicar el mismo filtro **al generar la receta**, no sacarla en el consumo.

#### Respaldo entre cultivos (`RECETA_LABORES_MIN_LOTES`, hoy 5)

Un cultivo que en la campaña anterior fue marginal tendría una receta que no representa nada. Por
debajo del umbral se usa la **mediana de las recetas representativas de los demás cultivos en el mismo
estadio** — el mismo estadístico, para no cambiar de criterio a mitad de camino.

El umbral está en 5 y no más alto por el maíz, el cultivo chico de la serie: 7 lotes. Con el export
completo su muestra quedó estrecha —preparación entre 5 y 6 labores en los 7 lotes, cuidados entre 6 y
8—, así que un umbral de 10 le descartaba una receta buena y le prestaba la de los demás. Con 5, hoy
**los cuatro cultivos usan su propia receta** y el respaldo queda como red por si un cultivo nuevo
aparece sin historia.

#### Detalles del cálculo

**Un divisor de 1 no se muestra.** Todo lote con actividad tiene al menos una labor, así que un
divisor 1 es inerte: la etapa expone `receta: null` y la pantalla no explica algo que no cambió ningún
número. El índice completo, con el origen de cada divisor, queda en `D.receta_labores`.

**La mediana puede no ser entera.** SORGO · Preparación da 3,5 porque son 14 lotes. Funciona igual
como divisor; se muestra con coma decimal (`fmtDivisor` en `render.js`) y sin decimal cuando es
entera.

**Si el JSON no se descarga, el avance vuelve al cálculo anterior.** `cargarRecetaLabores()` sigue el
mismo criterio que `cargarRecetas()`: el error se registra y devuelve `null`, nunca tumba la carga.
Verificado sacando el archivo del disco — el dashboard construye sin un error, con los números viejos.

**Nada fuera del avance se movió.** Comparando las 71 claves de `buildData()` con receta y sin ella,
cambian exactamente tres: `cultivos`, `receta_labores` (nueva) y `resumen_campanias` (que contiene a
`cultivos`). Costo ejecutado, gasto de servicios, consolidado, KPIs de OT, combustible, operativos,
alertas, Auditoría de Siembra y Control de Hectáreas quedan idénticos. La suma de los aportes sigue
dando el total de la etapa porque `desglosarEstadio` usa **el mismo divisor** que
`equivalenteLoteEstadio`.

**Lo que esto NO es.** No es un juicio agronómico sobre qué labores faltan: la receta aporta un
número, no una lista. Los nombres de las labores de la 25/26 casi no coinciden con los de la 26/27
(«Aplicación de Fungicida + Insecticida avion», «Guacheada ha» contra «Esparcidor de Sólido»,
«Fumigacion Imperator»), así que se usan solo como referencia en el tooltip. Y no corrige la
clasificación del dato: el Esparcidor de Sólido se ejecuta **antes de la siembra en las 54 OT de la
campaña** y sigue cargado en Albor con estadio Cuidados — se dejó donde está por decisión del usuario.

**Para actualizarla** hay que regenerar el JSON desde un export nuevo de la campaña de referencia,
con el mismo filtro. Mientras el ciclo de referencia no cambie, no hace falta tocarla.

#### Un lote ya sembrado no usa la receta

La receta es un **piso** sobre el divisor, y lo que ese piso representa es *las labores que todavía
tienen que venir sobre este lote*. Cuando el lote ya se sembró no viene ninguna más: **sembrar es
posterior a preparar**, así que la preparación de ese lote está terminada, tenga cargadas las labores
que tenga. Sostener el piso ahí no mide un atraso, lo inventa.

```
divisor(lote, estadio) = lote sembrado y estadio anterior a la siembra
                           ? labores confirmadas del lote
                           : max(labores confirmadas del lote, receta del cultivo+estadio)
```

Se resuelve **por lote, no por cultivo**. Es la misma razón agronómica, pero aplicada donde de
verdad vale: un cultivo a medio sembrar tiene lotes terminados y lotes que todavía esperan labores, y
darle a los dos el mismo trato volvería a mentir, ahora en el otro sentido.

Un lote cuenta como sembrado cuando su siembra cubre `AVANCE_LOTE_SEMBRADO_UMBRAL` (0,995) de su
plan. No es 1 exacto porque la superficie sembrada casi nunca cae clavada contra el plan de cultivo — el
lote 31A de arroz declara 50,39 sobre 52,94 —, y con 0,995 entran los redondeos y queda afuera
cualquier lote realmente a medio sembrar.

**Solo alcanza a las etapas anteriores a la siembra.** La siembra no tiene receta y los Cuidados
vienen *después* de sembrar, así que ahí el piso sigue valiendo entero. Ese recorte es además lo que
evita que `loteSembrado()` se llame a sí mismo.

Efecto sobre el dato (21/09/2026):

| Cultivo | Preparación antes | después | lotes sembrados |
|---|---|---|---|
| SOJA | 44,3 % | **96,2 %** | 12 de 12 |
| ARROZ | 62,0 % | **66,4 %** | 45 de 134 |
| SORGO | 65,5 % | 65,5 % | 0 |
| MAIZ | 33,0 % | 33,0 % | 0 |

Lo que motivó el cambio fue soja: sus 12 lotes están sembrados al 100 % y la preparación marcaba
44,3 %, porque la receta de 5 labores dividía lotes que traen entre 2 y 4.

El 3,8 % que le falta a soja para llegar a 100 **es real y está documentado en el dato**: diez de los
doce lotes quedan en 100 %, y los dos que no son el `111` (85,4 %: el 1° Disco cubre 7,05 de 16,87
ha) y el `112A` (75,0 %: el 2° Disco cubre 10,05 y el 1° Disco 13,53 de 23,58). La OT 5026 del `112A`
lo dice con todas las letras en su observación: *"Parcial. Disco uno que falta."*

La línea del divisor lo marca en corto: `Divisor: 5 (no aplicado)` cuando ningún lote de la etapa lo
usó, y `Divisor: 4 (no aplicado en 45/134)` cuando se aplicó solo en parte.

### Avance Detallado por Cultivo

Vista de detalle a la que se entra con **"Ver desglose detallado →"**, el botón que está a la derecha del encabezado de "Detalle de Etapas por Cultivo", y de la que se sale con **"← Volver al Resumen Ejecutivo"**. Es **una sola vista** con un selector de **Cultivo** (ARROZ, SOJA, SORGO, MAIZ, en el orden de `CULTIVOS`), no una pestaña por cultivo. Existe como `.page` (`#page-avance-detallado`) pero **no tiene botón `.tab` propio**, y va **última en el HTML** a propósito: `events.js` indexa las `.tab` contra las `.page` por posición, así que una `.page` intercalada correría los índices de todos los módulos.

Responde a una sola pregunta: **de dónde sale el porcentaje que muestra cada etapa**. Para cada uno de los cuatro estadios se ve su porcentaje —el **mismo** que el Resumen Ejecutivo, no uno recalculado— descompuesto en las labores que lo forman, y cada labor se puede abrir para ver las OT que la componen (OT · Fecha · Lote · Trabajo Ejecutado · Costo Total). Una sola labor abierta a la vez; cambiar de cultivo las cierra todas.

**El número de cada labor es un aporte, no un avance independiente.** Por eso se rotula "Aporte": si Preparación de Suelo va 90%, los aportes de sus labores suman exactamente 90 puntos, no cada una su propio porcentaje. La descomposición **no inventa ninguna ponderación**: sale de la misma cuenta que ya produce el avance. `equivalenteLoteEstadio` promedia las labores de cada lote, de modo que

```
ha_ejec(estadio) = Σ_lotes  Σ_labores  min(ejecutadas, plan del lote) / divisor(lote, estadio)
```

donde `divisor = max(labores confirmadas del lote, receta del cultivo)` — ver **El divisor del avance**
arriba. Cada labor ya tiene ahí su propio sumando, `min(...)/divisor`. `desglosarEstadio` (`js/data/cultivos.js`) agrupa esos sumandos por labor a través de los lotes: la suma de los aportes **es** el total del estadio por construcción. Los dos ajustes finales que no viven en la labor (el tope de Zafriña26 y el redondeo a 2 decimales) se trasladan repartiendo el total ya ajustado en proporción a los sumandos. El reparto usa **redondeo de mayor resto** (`repartirMayorResto`) sobre el total ya redondeado de la etapa, y no redondeando cada labor por su cuenta: sin eso, cuatro labores podían sumar 89,9% contra un estadio que muestra 90,0%, y esa diferencia de representación se lee como un error de negocio. Se muestra "Total aportes" al pie de cada estadio, que coincide siempre.

**Ninguna regla de avance cambió.** La vista lee `c.etapas[].labores` y `c.etapas[].labores_sin_aporte`, que `construirCultivos` arma con los mismos datos que ya usaba; `render.js` solo pinta. Verificado con el arnés de regresión de CLAUDE.md: el volcado completo de `buildData()`, quitando esas dos claves nuevas, da **16.761.796 bytes idénticos** en las 69 claves.

**Los tres pasos de la cuenta van a la vista, encadenados.** No alcanza con la superficie trabajada y el aporte final: entre las dos hay dos reglas que mueven el número y sin mostrarlas el salto no se puede seguir a mano.

```
2.472,80 ha ejecutadas → 2.400,00 ha que entran al promedio → 1.069,08 ha de aporte
                                                  · promediada entre 1 y 6 labores según el lote
```

1. **`ha_ejec`** — suma cruda de `ha_trab` de sus OT. Es la que cierra con el desplegable de OT.
2. **`ha_computada`** — cada lote capado a su plan de cultivo (`min(ejecutadas, plan del lote)`): la superficie que efectivamente se promedia. **Acá no se desglosa cuánto se recortó ni en qué lotes** — ese análisis es el de Control de Hectáreas y repetirlo sería tener el mismo dato en dos lugares. Esta vista solo dice con qué superficie se construyó el aporte.
3. **`aporte_ha`** — dividido por el divisor del lote: la cantidad de labores confirmadas, o la receta
   del cultivo si es mayor (ver **El divisor del avance**). El divisor se rotula: una labor puede tocar lotes con distinta cantidad de labores, así que el modelo guarda todos los divisores que aplicaron (`divisores`) y se muestra el valor exacto cuando hay uno solo ("promediada entre las 3 labores del lote") o el rango cuando hay varios. `divisores = [1]` significa que era la única labor de cada lote y no se promedió nada.

La fila principal queda con el qué y el cuánto (`N OT · N lote(s) · US$`), y la cadena en su propio renglón debajo.

**La misma labor cargada más de una vez en el mismo lote.** Es el único caso en que dos OT se **suman** entre sí — labores distintas se promedian, ver arriba — así que es donde conviene mirar de cerca. Al abrir una labor, arriba de la tabla se listan esos lotes con sus OT nombradas una por una.

Se reporta **solo cuando la suma supera el plan del lote**. Terminar un lote en dos tandas es normal y cierra clavado contra el plan (la 1° Plaina del lote 137: `67,47 + 20,48 = 87,95`, exacto), así que marcarlo sería ruido. Que la suma lo supere, en cambio, dice que la labor se rehizo sobre superficie ya trabajada — el caso más claro es SORGO · Fumigacion Imperator, con **8 lotes fumigados enteros dos veces**, en abril y de nuevo en julio.

El listado de excesos de Control de Hectáreas **no puede detectar esto por su propia cuenta**: allá el lote entra con el **máximo** de sus OT (`ha_ot = Math.max(...)`), no con la suma, así que dos cargas de 24,22 ha sobre un lote de 24,22 le dan exceso cero — es el 2° Disco del lote 214. Por eso Control de Hectáreas tiene desde el 18/09/2026 un panel propio para el caso, **Labores de Preparación Repetidas que Superan el Lote** (ver esa sección), que hace la cuenta por suma en vez de por máximo y se limita a Preparación de Suelo. Las dos vistas miran lo mismo desde ángulos distintos: acá se ve qué le hace al avance de la etapa, allá qué superficie se trabajó de más.

Quedan fuera los casos sin plan contra el cual compararse: la siembra de Zafriña26 (comparte el plan de Maíz), los lotes sin plan de cultivo y los dados de baja (`RTK_LOTE_CANCELADO`), donde cualquier superficie lo superaría.

**El costo es información adicional y no pondera nada.** Sale de `o.imp` (el importe total de la OT: Labor Propia + Labor Tercero + Insumos), y el costo de la labor es la suma del de sus OT. El aporte al estadio viene exclusivamente de la ejecución física.

**Las labores que no acreditan superficie figuran aparte**, bajo "No aportan al avance", con su motivo (trabajo medido en horas, tratamiento de semillas, sin Has. Reales), su cantidad de OT y su costo, y aporte 0% explícito. Son los mismos descartes que el cálculo del avance ya hacía y que antes desaparecían en silencio; nunca entran en ninguna suma. Las labores que `LABORES_EQUIVALENTES` unifica se muestran como **una sola**, con los nombres originales al lado.

## Control de Hectáreas

Compara la superficie ejecutada de cada lote contra su plan de cultivo. La superficie sale de
`haTrabajada(o)` — Unidades/Dosis de las líneas de **labor** de la OT (`categoria = Servicio`),
nunca de Has. Reales: ver **Agrupación por OT**. Solo OT Confirmadas: una Pendiente no ejecutó nada,
así que no puede haber excedido nada.

### Tolerancia de sobrepase por servicio

Un lote entra al listado de excesos cuando alguna de sus OT pasa el plan. `TOLERANCIA_EXCESO_SERVICIO`
(`config.js`) define cuánto puede pasarse cada servicio sin que se reporte, como fracción del plan:

```
divisor de decisión:  ha_ot > plan_del_lote × (1 + tolerancia(servicio))
```

Hoy tiene una sola entrada, **Fumigación Dron: 5 %**, a pedido del usuario. El dron aplica con solape
entre pasadas, así que cubrir un poco más que la superficie del lote es cómo trabaja, no un error de
carga. Lo que no figure en la tabla tolera 0.

**La tolerancia no cambia ninguna hectárea**: solo decide si el caso se reporta. El exceso que se
muestra sigue siendo la diferencia real contra el plan.

Dos consecuencias de diseño:

- **`ha_ot` es la mayor de las OT que sobrepasan**, no la mayor del lote. Si la OT más grande queda
  tolerada, no tiene sentido que sea ella la que fije el exceso que se reporta.
- **Una OT tolerada no se lista en el detalle**, porque lo que dice la tolerancia es justamente que
  está bien. Queda contada en el encabezado del lote (`1 de 11 OT`) y entera en `e.dets`, que es
  donde vive la trazabilidad.

Con el dato de la campaña la tolerancia saca **un solo lote** del listado —ARROZ `.40A`, donde la OT
4513 hace 42,80 ha sobre un plan de 40,77, un 4,98 %—. Los sobrepases grandes siguen enteros: el
`.32B` sigue con +22,9 %.

### El detalle lista solo las OT que sobrepasan

El detalle de cada lote muestra **únicamente las OT que pasan el plan**. Las que quedan dentro son
correctas y no explican nada del exceso: eran **74 de las 95 filas** del detalle, tres cuartas partes
del panel dedicadas a decir que todo estaba bien. El panel pasó de 123 a 48 filas.

El encabezado de cada lote da la cuenta (`1 de 11 OT`): cuántas se listan y cuántas tiene el lote.
El recorte es **solo de presentación** — `e.dets` sigue trayendo todas las OT con sus banderas
(`over`, `tolerado`, `declarado`), así que la trazabilidad completa está en el modelo.

### Sobrepase que la propia OT declara

Cuando la observación de la OT declara su sobrepase, **Control de Hectáreas no lo alerta**
(`OBS_SOBREPASE_DECLARADO` en `config.js`, `sobrepaseDeclarado()` en `cultivos.js`). El texto suele
traer la prueba:

```
Sobrepase de 27,81 hectáreas. Referente a la boleta de aplicación aérea Nro: 29.279
Sobrepase con 3% a más de la aplicación de la fecha 08/09. Por motivo de monte alrededor
  de ciertas parcelas a aplicar.
```

Volver a marcarlo sería pedir dos veces la misma explicación. Vale para las dos vistas del módulo:
la OT no cuenta como exceso y tampoco arrastra a su labor al panel de repetidas.

La OT queda igual en `e.dets` con la bandera `declarado` y su observación, así que el caso se puede
auditar desde el modelo aunque el panel no lo liste.

Hoy la regla **no saca ningún caso**, y eso es esperable, no un error: las 12 OT que declaran
sobrepase en la 26/27 son todas de cultivos `PARCELA` (arroz, soja y sorgo de parcela), y Control de
Hectáreas solo cubre los cuatro cultivos con plan de cultivo — ARROZ, SOJA, SORGO y MAIZ. La regla está
puesta para el día en que una de estas declaraciones caiga sobre un lote con plan.

### Labores de Preparación Repetidas que Superan el Lote

Panel propio, porque el listado de excesos **no puede verlo**: allí el lote entra con el **máximo** de
sus OT, no con la suma, así que dos pasadas de 24,22 ha sobre un lote de 24,22 dan exceso cero.

La cuenta acá es por suma, agrupando por **labor normalizada** (`claveLaborAvance`, la misma del
avance, para que dos nombres de la misma labor no queden como labores distintas):

```
suma de las OT de UNA labor de preparación sobre el lote  >  plan × (1 + tolerancia del servicio)
```

**Solo cuenta Preparación de Suelo** (`REPETIDAS_ESTADIOS`, `config.js`). Un cuidado se repite sobre
el mismo lote por diseño agronómico —se fumiga varias veces en la campaña—, así que sumar sus OT y
compararlas contra el plan no dice nada: dos fumigaciones de un lote entero dan 200 % y son correctas.
Preparar el suelo, en cambio, se hace una vez.

El filtro va **por OT y no por grupo**, y eso saca tres falsos positivos que no eran repeticiones: en
los lotes `147A`, `147B` y `148A` de arroz la «Fumigación Dron» aparecía dos veces, pero una OT es de
Preparación (desecación previa) y la otra de Cuidados — dos momentos distintos del ciclo que comparten
el nombre del servicio, no la misma pasada dos veces.

Se reporta solo cuando la suma supera el plan. Terminar un lote en dos tandas es normal y cierra
clavado contra el plan, así que marcarlo sería ruido; que lo supere dice que **la labor se rehizo
sobre superficie ya trabajada**. Vale la misma tolerancia por servicio que el listado de excesos, y
quedan fuera los lotes sin plan y los dados de baja (`RTK_LOTE_CANCELADO`), donde cualquier superficie
lo superaría.

El detalle de cada caso lleva la **fecha real** de cada OT, que es lo primero que se quiere ver: dos
pasadas separadas por meses son la firma de que la labor se rehizo. La 1° Plaina del lote `.33A` son
49,42 ha el 31/07 y otras 49,42 el 17/09 — el lote entero, dos veces.

Hoy son **15 casos y 296,97 ha** sobre el plan. El grueso es la Fumigación Imperator de sorgo —que en
ese cultivo es desecación de preparación, no un cuidado— con ocho lotes tratados enteros dos veces, en
abril y de nuevo en julio, más varios discos, plainas y una taipa.

El mismo hallazgo se ve en **Avance Detallado** desde el ángulo del avance (cuánto le quita a la
etapa); acá se ve desde el ángulo de la superficie (cuánta se trabajó de más). No son dos cálculos
distintos del mismo número: son dos preguntas distintas sobre los mismos datos.

## Servicios

### Filtro de Cultivo

Va al lado de Mes y tiene **el mismo alcance**: KPIs, Detalle por Servicio y Consumo de Gasoil por Área quedan todos expresados sobre `Campaña + Mes + Cultivo`. **No es un filtro visual**: `filtrarServiciosPorCultivo()` (`servicios.js`) vuelve a sumar cada grupo sobre sus propias OT de ese cultivo, con las mismas funciones que usó la construcción del módulo (`acumularGrupoServicio` / `acumularGrupoGasoil`) — no hay una segunda forma de calcular un total. Con `Todos` devuelve el paquete original **sin recalcular nada**.

El cultivo de una OT es el campo **`actividad`** de `consultaOT` (`o.act`), el mismo que ya usa el avance de campo del Resumen Ejecutivo. **No** se usa la columna `cultivo` del Excel: esa trae el nombre completo de la parcela (`"LA TERESA 211 ARROZ 26/27"`), no el cultivo. La clave se normaliza con `normHdr()`, así que `ARROZ`, `Arroz` y `" arroz "` son un único cultivo.

Las opciones se recalculan por campaña, en este orden: `Todos`, después los prioritarios de `CULTIVOS` (`ARROZ`, `SOJA`, `SORGO`, `MAIZ`) **solo si existen en el dato**, y después el resto alfabéticamente. Si el cultivo elegido no existe en la campaña nueva, el selector vuelve solo a `Todos`.

> El selector se arma sobre **todas** las OT confirmadas de la campaña (las del Detalle por Servicio y las de retiro de gasoil), para que el filtro sea una partición completa del módulo y ningún registro quede fuera de su alcance. Por eso puede aparecer un cultivo que solo tenga OT de gasoil — hoy `SECADERO` en 26/27 y `OPERATIVO` en 25/26 —: ahí el Detalle por Servicio queda vacío y el consumo de gasoil no.

### Filtro de Lote

Va **después de Cultivo** y es el mismo mecanismo un nivel más abajo: `filtrarServiciosPorLote()` (`servicios.js`) vuelve a sumar cada grupo sobre sus propias OT de ese lote, con las mismas funciones de siempre. KPIs, Detalle por Servicio y Consumo de Gasoil quedan expresados sobre `Campaña + Mes + Cultivo + Lote`. Con `Todos` devuelve el paquete original sin recalcular nada.

Los dos filtros **componen**: se aplica primero Cultivo y después Lote, y el resultado es el mismo en cualquier orden. Verificado contra el dato: la suma de los **183 lotes** de la 26/27 da el total del módulo (`US$ 1.512.585`, con 22 centésimos de diferencia por el redondeo por grupo que ya arrastran todas las vistas), y no hay ninguna OT sin lote.

**Es el único filtro dependiente del módulo.** Los demás selectores muestran siempre las opciones de la campaña entera; el de Lote no puede — son 183 lotes en la 26/27 y una lista plana no se recorre. Con un cultivo elegido se acota a los suyos: ARROZ deja 137, MAIZ deja 5. Si el lote elegido no existe en el cultivo nuevo, el selector vuelve solo a `Todos`, la misma regla que ya usa el cambio de campaña.

> **Un mismo nombre de lote puede existir en dos cultivos.** Hoy hay **211 pares lote+cultivo** sobre 183 nombres distintos, así que 28 nombres están repartidos. Por eso `lotes_labor` los guarda por `lote+cultivo` y no por lote solo. Con Cultivo en `Todos` esos duplicados se colapsan en una sola opción y filtrar por ella trae las OT de los dos cultivos — que es exactamente lo que se está pidiendo al elegir un lote sin decir el cultivo. El `.69`, por ejemplo, da `US$ 5.797,04` suelto y `US$ 4.673,72` acotado a MAIZ.

### Excesos nuevos: qué apareció con esta subida de datos

Control de Héctareas tenía un problema de uso: con **20 lotes en exceso y 23 labores repetidas** en
la lista, no había forma de saber cuáles ya se habían revisado y cuáles recién aparecían. La lista
crece y nadie la vuelve a leer entera.

Ahora el dashboard compara contra **`data/exceso-baseline.json`**, una foto de los casos tal como
estaban en la exportación **anterior** del `.xlsx`. Lo que no esté en esa foto se marca como nuevo:

- una tarjeta propia en **Posibles Problemas** del Resumen Ejecutivo (`new_overexecution`),
- un pie en los KPI de Control de Hectáreas (`2 nuevo(s)`),
- y una etiqueta verde **`nuevo`** en la fila de cada caso, en las dos tablas.

La clave de un lote en exceso es `cultivo|lote`; la de una labor repetida es
`cultivo|lote|servicio`, porque el mismo lote puede tener dos labores repetidas distintas y son dos
hallazgos separados. **No se compara por hectáreas ni por porcentaje**: un lote que ya estaba y hoy
excede un poco más no es un hallazgo nuevo, es el de siempre. Lo único que se avisa es la
aparición, que es lo único que pide una revisión que antes no se hizo.

El archivo es **opcional**. Si no se puede descargar, Control de Hectáreas y el Resumen funcionan
igual y simplemente no se marca nada; `exc_kpi.hay_baseline` distingue *«no hay ninguno nuevo»* de
*«no se pudo comparar»*, para que un fallo de red no se lea en pantalla como una campaña sin
novedades.

> **Se regenera en cada subida de datos**, a partir del `.xlsx` que está en `HEAD` — el de la
> exportación anterior — y se commitea junto con el nuevo. Si se olvida, el aviso queda mostrando
> las novedades de la subida pasada. Ver CLAUDE.md.

En la exportación del 29/09/2026, sobre la base del 25/09, dio **10 casos nuevos**: 2 lotes en
exceso (`.39C` y `.27H` de arroz, +2,38 ha) y 8 labores repetidas (+167,04 ha), de las cuales 6 son
Fumigación Imperator en sorgo — pasadas sucesivas sobre el mismo lote, no errores de carga.

### Historial de OT con la labor cambiada

Corregir una carga en Albor —por ejemplo renumerar una pasada que se cargó dos veces como `1° Disco`
cuando la segunda era la `2°`— **no deja rastro en ninguna parte**: la próxima exportación pisa el
`.xlsx` y el valor anterior desaparece. El hallazgo se cae solo del panel de Labores Repetidas y
nadie puede decir después qué se tocó.

El panel **Historial de OT con la Labor Cambiada**, debajo de *Lotes inhabilitados*, lista esas OT
con la labor que decían, la que dicen ahora y **la exportación en que se detectó el cambio**, de la
más reciente a la más vieja:

| OT | Cultivo | Lote | Decía | Dice ahora | Detectado |
|---|---|---|---|---|---|
| 7329 | PARCELA ARROZ | PARCELA ARROZ | Camion + grua por dia >6hs | Camion + grua por dia <6hs | 25/11/2026 |
| 4744 | SOJA | 110B | 2° Disco | 1° Disco | 23/11/2026 |
| 5832 | ARROZ | .27H | 1° Disco | 2° Disco | 23/11/2026 |
| 6386 | SORGO | .92/93 | 2° Plaina | 3° Plaina | 23/11/2026 |

**Es un historial: se acumula, no se pisa.** Cada subida le SUMA sus correcciones a las anteriores.
Al principio mostraba solo la última subida, y así una corrección dejaba de verse a la semana
siguiente — justo al revés de lo que sirve, porque una corrección de carga vale como antecedente
toda la campaña. Por eso cada fila va fechada: sin esa columna, correcciones de meses distintos se
leerían como una sola tanda.

> Es la **única** parte de `exceso-baseline.json` que se acumula. `lotes` y `repetidas` son una foto
> de la exportación anterior y se reemplazan enteras en cada corrida, porque su trabajo es decir qué
> apareció en *esta* subida. Si alguna vez hay que recuperar entradas perdidas del historial, están
> en las versiones viejas del JSON en git (así se recuperaron las 8 del 23/11/2026).

**No lo calcula el dashboard**, y no puede: para saberlo hay que tener abiertas las **dos**
exportaciones y en pantalla solo se ve la actual. Lo resuelve `tools/baseline.mjs` —que ya abre las
dos para armar la foto— y lo deja en `ot_cambiadas` dentro de `data/exceso-baseline.json`. El
dashboard solo lo muestra.

Se compara el campo `Servicio` tal como viene en la hoja, no la labor normalizada del modelo: lo que
interesa es cómo se cargó el dato. Si una OT trae varias líneas de servicio se comparan todas juntas,
ordenadas, para que el orden de las filas no invente un cambio. El subtítulo cuenta cuántas hay y
desde cuándo, y la tabla vacía distingue *«todavía ninguna»* de *«no se pudo comparar»* — el mismo
criterio que `hay_baseline` usa en los KPI.

La clave con que se deduplica el historial incluye la fecha (`ot` + `de` + `a` + `fecha`): si a la
misma OT le cambian la labor dos veces en subidas distintas, son dos hechos y los dos quedan.

Las filas pasan por los filtros de Cultivo, Lote y Servicio del módulo, pero **no alimentan sus
opciones**: varias son de actividades que Control de Hectáreas no cubre (`PARCELA ARROZ`), y
ofrecerlas en los selectores mostraría cultivos y lotes que ningún otro panel sabe dibujar.

### La fecha en el detalle de Lotes con Exceso

Las filas de detalle del panel de exceso muestran `OT · Actividad · Servicio · **Fecha** · Estado ·
Ha`. Es el mismo dato y el mismo formato que ya tenía el panel de labores repetidas, y responde lo
primero que se pregunta frente a un sobrepase: si se cargó el día de la labor o meses después. La
celda del servicio dejó de ocupar dos columnas para hacerle lugar, así que la fila sigue teniendo
las mismas seis celdas que la cabecera.

### Detalle por Servicio desplegable

Cada fila se abre con clic (caret `▸`/`▾` en la celda **OT Conf.**, sin columna extra de "Ver detalle") y muestra las OT que la componen: `OT · Fecha · Cultivo · Lote · Trabajo Ejecutado · Costo Total`. Una sola fila abierta a la vez; si la fila deja de estar en el resultado tras cambiar un filtro, se cierra sola.

El desplegable **no recalcula nada ni vuelve a leer `consultaOT`**: recorre `l.ots`, el resumen que `construirServicios()` dejó guardado en el mismo recorrido con que sumó el grupo, sobre las OT **ya agrupadas** por `agruparOTS()` — por eso una OT con varias líneas (servicio + labor + insumos) aparece **una sola vez**. `Trabajo Ejecutado` usa `celdaTrabajoEjecutado()`, la misma función que la fila principal, con la unidad del grupo: hectáreas, horas, kilos, `3 insumos utilizados` en Tratamiento de semillas o `2 trabajos` en Camión + grúa. `Costo Total` de cada OT es su aporte real al grupo (`Labor Propia + Labor Tercero + Insumos`), sin redondear antes de sumar. Orden: fecha ascendente y, a igual fecha, número de OT ascendente.

Verificado contra el dato real: en las 4 campañas y sus 175 grupos, la cantidad de OT del desplegable coincide con `OT Conf.` y las sumas de `ha`, `horas`, `kg`, líneas de insumo, trabajos y el costo coinciden con la fila principal (hasta un centavo de redondeo de presentación); ninguna OT aparece en dos grupos.

**Columna Observaciones.** Última columna del desplegable, con la observación de la OT **completa, sin recortar**. Es donde constan las cosas que ningún número dice — el sobrepase que la propia OT declara con su número de boleta, el trabajo hecho para un tercero, la labor parcial — y justo el final del texto es donde suele estar la aclaración, así que truncarla dejaría afuera lo que importa. El encabezado del desplegable dice cuántas de las OT del grupo la traen (`63/64 con observación`), que de un vistazo distingue un grupo sin cargar de uno donde no hay nada que aclarar.

Es **una por OT**, no un recorte de varias: verificado sobre las **2.042 OT de las cuatro campañas**, ninguna trae dos textos distintos entre sus líneas (627 no traen ninguno). El campo viaja desde `obs` de `agruparOTS` (`ordenes.js`) hasta `resumenOTServicio` (`servicios.js`), sin releer el Excel.

**Los saltos de línea se conservan.** 68 de las 1.415 observaciones cargadas los traen, y son las que más los necesitan: una dosis por renglón (`Cyperex: 0,085 Kg/ha` / `Garant: 0,035 L/ha`) o el presupuesto desglosado (`Monto aprobado 217 hs` / `Metros aprobados 19355mts` / `Hora total: 98,61 hs`…). HTML los colapsaría, así que `obsHtml()` los convierte en `<br>` **después** de escapar, descartando los renglones vacíos y los espacios de los extremos, que es lo único que aporta la sangría del Excel. La celda es la única del desplegable que envuelve en varias líneas; el resto sigue en una sola.

### Préstamos de combustible

Un préstamo de gasoil **no tiene tipo de movimiento propio en Albor**, y ahí estaba el problema:
el que nos hacen entra como `tipoMovimiento = "Stock Inicial"` —un tipo que este módulo no
conocía— y el loader mandaba al saco del Consumo todo lo que no fuera exactamente
`"Existencia inicial"`. Resultado: los **1.500 L que El Fogón nos prestó el 30/09 figuraban como
1.500 L gastados por Labor Propia**, con el signo al revés. El error sobre el saldo de stock era
de 3.000 L: no se sumaban como entrada y encima se restaban como consumo.

**Lo único que distingue un préstamo es el texto de la observación del movimiento**, así que se
reconoce por ahí (`clasificarPrestamoCombustible`, con los patrones en `config.js`). Cuatro
sentidos, excluyentes y evaluados en ese orden:

| Observación | Sentido | Efecto |
|---|---|---|
| `Devolución de Préstamo a El Fogón` | devolvimos nosotros | cancela un recibido |
| `Préstamo de 1.500 lts de gasoil de El Fogón.` | **recibido** | entra stock que hay que devolver |
| `Préstamo a Seagro S.A. Ticket 45.731` | **otorgado** | sale stock que nos deben |
| `Devolución de Seagro S.A.` | nos devolvieron | cancela un otorgado |

La contraparte se recorta del mismo texto — del **último** `de` en los recibidos, porque el texto
real es *«Préstamo de 1.500 lts de gasoil de El Fogón»*— y se agrupa por su forma normalizada, así
que `El Fogón` y `El Fogon` son la misma.

**Qué cambia en los números.** Los préstamos salen de Consumo y de Ingreso: no se compraron ni se
gastaron, cambiaron de dueño temporalmente. El Consumo bajó de 571.126,27 a **569.626,27 L**. Los
que mueven stock entran al **Balance** con su signo, por el mismo lado que las transferencias, y el
pie del KPI lo dice (`1.500,00 L de préstamos`). Los préstamos que hacemos **nosotros** ya venían
bien: son `Transferencia de Mercadería` con sus dos patas, netean cero y no se les toca nada.

**En la tabla.** Cada caso es una fila del Consumo con su etiqueta `préstamo` o `devolución`, la
fecha, el tipo de comprobante y el importe, **fuera del total y sin porcentaje**. La fila de Total
avisa cuántos hay aparte y su neto al stock. El filtro **Movimiento** (Todos · Solo consumo · Solo
préstamos · Solo devoluciones) los aísla; con un Tercero o una Máquina elegidos no se muestran,
porque un préstamo no tiene ni uno ni otra.

Las dos patas de una transferencia son el mismo gasoil visto desde los dos depósitos
(`SURTIDOR CENTRAL` e `INSUMOS EN DEPOSITOS DE TERCEROS`), así que **se colapsan por comprobante**:
un préstamo es un caso, no dos líneas. `combustible_prestamos_saldo` lleva los dos sentidos por
separado a propósito — que nos hayan devuelto lo que prestamos no cancela lo que debemos devolver.

> Estado al 30/09/2026: **le debemos 1.500 L a El Fogón** (US$ 2.184,15). Lo demás está cerrado:
> 2.000 L a Seagro (31/08) devueltos el 01/09, y 1.000 L a El Fogón (01/09) devueltos el 02/09.

> El mismo `"Stock Inicial"` se usa para los préstamos de **insumos** (23.000 kg de urea de El
> Fogón, 60 L de Tafir-Oil, silos bolsa). Eso vive en el módulo Insumos y **todavía no se revisó**.

### Consumo de Gasoil por Área desplegable

El mismo patrón que el Detalle por Servicio, y por el mismo motivo: la tabla resume ocho áreas y
`Operativo` sola se lleva 253 OT y 12.990 litros, así que la fila no dice nada de qué se cargó.

**La tabla principal usa las mismas seis columnas de aquel panel**: `Servicio · Estadio ·
OT Conf. · L. Consumidos · Contratista · Costo Total`. El área ocupa la columna de **Estadio**,
que es literalmente lo que es: el `estadio` de la OT.

**Servicio y Contratista quedan vacías**, y así debe ser: las OT de gasoil **no traen línea de
categoría `Servicio`** —son solo líneas de insumo— y el campo `contratista` viene en blanco en las
501. Rellenarlas con `GASOIL` o `Sin contratista` sería un dato puesto por el dashboard y no por la
OT, así que se muestra el hueco tal como está en el Excel. Quien sí queda registrado es el
**Personal** que retiró el combustible, y por él agrupa el modelo.

Se quitaron la barra de **Participación** y la columna **%**: con ocho filas ordenadas por monto el
peso relativo ya se ve, y la barra era la única columna del módulo que no era un dato de la OT.

**Los totales van al pie, en una fila de Total**, y no en un KPI arriba de la tabla: así se leen en
la misma línea que las OT y el costo que los acompañan. A diferencia de la fila de Total del
Detalle por Servicio —que solo aparece con el filtro de Servicio puesto, porque ese panel mezcla
unidades— esta **está siempre**: acá todo se mide en litros, así que la suma siempre significa
algo. Servicio y Contratista quedan vacías también en ella.
Ahora cada área se abre con clic (caret `▸`/`▾` en la celda **OT**) y lista sus OT con las
**mismas columnas del Detalle por Servicio**: `OT · Fecha · Cultivo · Lote · L. Consumidos ·
Costo Total · Observaciones`. La única diferencia es la columna de cantidad — donde el otro panel
pone `Trabajo Ejecutado` en la unidad del grupo, acá van los litros, que es lo único que se mide en
una carga de combustible. Los dos desplegables se leen igual a propósito.

En estas OT el **Lote** suele ser el pseudo-lote del área (`Operativos`, `Secadero Arroz`), y así
debe verse: es el dato que trae la OT, y en las cargas imputadas a una parcela real —el gasoil de
las labores propias— muestra la parcela.

**La observación es la columna que justifica el desplegable.** Es el único lugar donde consta qué
máquina cargó y para qué: `Rolo faca P70 - Tr 04 AC`, `Desalijo de Silo Bolsa (14 Hs) - Tr Deutz`,
`Logistica - Ford Ranger (107.153 km)`. Las **501 OT de gasoil de la campaña la traen cargada**,
las 501.

Igual que en el otro panel, el desplegable **no recalcula nada**: concatena los `ots` que
`construirServicios()` dejó en cada grupo `(mes + área + personal)` y los ordena por fecha. Una OT
pertenece a un solo grupo, así que no se duplica al unir los grupos de un área. Verificado: las 501
OT de los desplegables suman **40.156,22 L**, exactamente el `gasoil_litros_total` del KPI, y la
cantidad de OT de cada detalle coincide con la columna `OT` de su fila. Una sola área abierta a la
vez, y si un filtro la saca del resultado se cierra sola.

### Fila de Total del Detalle por Servicio

Al pie de la tabla, con **cualquiera de los cuatro filtros puesto** — Mes, Servicio, Estadio o
Contratista. Con el filtro puesto es el único lugar donde se lee ese subtotal: `Agro Continental
S.A.` son 33 combinaciones, 937 OT y $ 528.745,05 de servicio sobre $ 1.675.203,78 de total, y esa
suma no está en ninguna otra parte del tablero.

**Sin ningún filtro no aparece**, porque ahí el total de la campaña ya está arriba en los KPI y
repetirlo al pie de 134 filas no agrega nada.

Hasta el 13/10/2026 aparecía **solo con el filtro de Servicio**. El motivo era una sola columna: al
mezclar servicios de unidades distintas, el Trabajo Ejecutado del Total salía como una lista de
cosas sueltas y no totalizaba nada. Filtrar por Servicio garantizaba una sola unidad — verificado
contra el dato: en las 4 campañas ningún servicio aparece con más de una unidad de trabajo (68 en
la 26/27, **0 con unidad mixta**). Pero esa restricción escondía también las otras tres columnas,
que son sumables siempre, así que se levantó y el problema se resolvió donde estaba, en la celda.

**Con una sola fila se dibuja igual**, aunque repita sus cifras. Filtrar por Mes y Contratista a la
vez deja la tabla en una fila, y es justo cuando se busca el total de lo que se está viendo; que el
pie aparezca y desaparezca según cuántas filas quedaron es más desconcertante que una línea
repetida, que además se lee distinta (borde verde y la palabra Total).

Qué se puede sumar y qué no:

- **OT Conf., Costo Servicio y Costo Total** se suman directo. Ninguna OT se duplica entre filas:
  cada una pertenece a un único grupo labor + estadio + contratista + unidad.
- **Trabajo Ejecutado** se acumula por unidad y no se convierte nunca entre magnitudes. Con una
  sola unidad sale un único número, que es el caso normal al filtrar por Servicio. **Con dos o más,
  la celda queda vacía** y el `title` dice cuáles son y que hay que filtrar por Servicio para ver el
  total de una sola.

  Vacía y **no** `—`: el guion es el símbolo que ya usan las *filas* para «este servicio no registra
  trabajo medible», que es una afirmación sobre el dato. En el Total no hay nada que afirmar sobre el
  dato — simplemente no existe un total único que escribir —, y reusar el mismo símbolo para las dos
  cosas le daría a esa fila un sentido que no tiene.

  Listar las magnitudes separadas por punto medio se probó y se quitó el 14/10/2026: no totalizaba
  nada y la columna crecía a lo ancho de tres (`4.116,08 ha · 202,51 hrs · 7 trabajos`), empujando al
  resto de la tabla. Los servicios sin trabajo medible (`SERVICIOS_SIN_TRABAJO_EJECUTADO`) quedan
  fuera del acumulado.
- **Contratista no es sumable**: con uno solo se repite su nombre, con varios se dice cuántos.

### Unidades de "Trabajo Ejecutado"

La columna muestra la cantidad ejecutada en la unidad propia de cada trabajo, **nunca convertida a otra**. Hay cinco, y la elige `unidadTrabajo` (`servicios.js`) a partir de la modalidad de la línea principal de labor (`modalidadLaborOT`, `ordenes.js`):

| unidadTrabajo | qué muestra | de dónde sale |
|---|---|---|
| `ha` | hectáreas | `Has. Reales` |
| `hrs` | horas | `Unidades/Dosis` de las líneas en "Horas" |
| `kg` | kilos | `totalAplicado` de los fletes medidos por peso |
| `ins` | líneas de insumo aplicadas | `SERVICIOS_TRABAJO_MEDIDO_EN_INSUMOS` |
| `trabajos` | cantidad de trabajos | `SERVICIOS_CAMION_GRUA` (ver abajo) |

Los servicios de `SERVICIOS_SIN_TRABAJO_EJECUTADO` muestran "—".

### La columna "Costo Servicio"

El Detalle por Servicio tiene **dos columnas de plata, y la diferencia entre ellas son los insumos**:

| | qué suma |
|---|---|
| **Costo Servicio** | labor propia + labor de terceros — lo que costó el servicio |
| **Costo Total** | eso más los insumos que consumió la OT |

Por qué hacía falta: hasta el 13/10/2026 la tabla mostraba **solo** el Costo Total, así que una fila
cara no distinguía entre un servicio caro y uno barato que aplicó mucho producto. **Siembra**
encabeza la tabla con US$ 759.134,00, de los cuales US$ 588.930,45 son semilla y tratamiento: la
labor son US$ 170.203,55, y eso es lo que dice ahora la columna de al lado. Van pegadas a propósito
— leerlas juntas es todo el punto.

El gasoil no entra en ninguna de las dos: vive en OT de carga propias, agrupadas por área y sin
línea de servicio, así que no hay forma de repartirlo por servicio sin inventar el reparto (ver
*Consumo de Gasoil por Área*). Como consecuencia útil, **sumar la columna Costo Servicio de toda la
campaña da exactamente el KPI "Costo Labor"** de la cabecera (US$ 925.009,69 en la 26/27): los dos
salen de las mismas dos patas sobre las mismas filas.

El desglose propia/tercero sigue sin mostrarse — las columnas "Labor Tercero" e "Insumos" se
quitaron el 24/09/2026 a pedido del usuario y no volvieron. El modelo calcula las tres partes
(`l.prop` / `l.terc` / `l.ins`); la tabla muestra dos sumas de ellas.

El **desplegable de cada fila** trae las mismas dos columnas por OT, con el mismo corte, y la **fila
de Total** las suma las dos (sigue apareciendo solo con el filtro de Servicio puesto y con más de
una fila, por el problema de unidades mezcladas que se explica más abajo).

> **Antes fue un panel aparte.** El 13/10/2026 esto se implementó primero como una tabla propia,
> *Costo de Servicios (sin insumos)*, pegada debajo del Detalle por Servicio y agrupada solo por
> servicio. Duraron unas horas: listaba los mismos servicios que la tabla de arriba, obligaba a
> mantener dos tablas en sincronía con los mismos filtros, y la cifra se leía a 500px de distancia
> del Costo Total con el que hay que compararla. La columna hace lo mismo en el lugar donde sirve.
> Con el panel se fueron `renderServiciosSinInsumos()` y `filaTotalServiciosSinInsumos()`.

### La moneda se declara una vez, en el encabezado

El subtítulo del header dice **«Campo La Teresa · Datos en Dólares»**, y esa es la única vez que el
tablero nombra la moneda. A partir de ahí cada monto lleva un `$` corto y **ninguna columna repite
la unidad en su encabezado**.

Antes el símbolo largo iba en cada celda: solo el Detalle por Servicio, con 134 filas y dos columnas
de plata, lo repetía **268 veces** para decir algo que no cambia en ninguna pantalla. Los nombres de
servicio son largos (`Reparacion de Camino retro excavadora x Hs`) y se partían en dos renglones por
ese ancho.

Hubo un paso intermedio que duró poco: el `US$` subió al encabezado de cada columna, en una segunda
línea gris (`.th-um`). Resolvía el ancho de la celda pero alargaba el encabezado y seguía repitiendo
la moneda una vez por columna. Con el header diciéndolo, esa clase se fue.

El cambio es de **todo el tablero**, no solo de Servicios: `US$ ` → `$ ` en las 23 líneas de
`render.js` que lo imprimían, en los siete módulos. Verificado pestaña por pestaña: cero `US$` en
pantalla. En los comentarios del código sí quedó la forma larga, que ahí es prosa.

**La pastilla de unidad también salió de la columna Servicio** (mismo día, mismo motivo): la unidad
ya la dice "Trabajo Ejecutado" en la misma fila, con su propio color. `U_TRABAJO` sigue en uso para
ese rótulo.

### El ancho de la página

`.wrap` son **1220px** (`base.css`), el ancho de siempre.

El 13/10/2026 se subió a **1560px** porque el Detalle por Servicio, con siete columnas desde que se
agregó Costo Servicio, no entraba y scrolleaba en horizontal dentro de su panel. Al día siguiente
volvió a 1220 al quitar las dos cosas que lo ensanchaban: el `US$` repetido en cada celda (que subió
al header del tablero) y el Trabajo Ejecutado del Total cuando mezcla unidades.

Verificado a 1220, con y sin filtros: ni la tabla de siete columnas ni el desplegable de ocho parten
una sola celda en dos renglones — ni los nombres largos de servicio (`Reparacion de Camino retro
excavadora x Hs`), ni los contratistas, ni los montos.

### Trabajos para Terceros

Panel debajo del Consumo de Gasoil por Área. Lista los trabajos que la campaña hizo **para otra
empresa** y que hoy cargan su costo acá.

El dato sale exclusivamente de la observación de la OT, porque **no está en ningún otro campo**: el
Contratista dice quién ejecutó el trabajo, no para quién, y la actividad de todas estas OT es
`OPERATIVO`. `OBS_TERCEROS` (`config.js`) es el catálogo de terceros nombrados, con el mismo
criterio que el catálogo de máquinas de `combustible.js`: sale del dato real, tolera cómo está
escrito de verdad (`agrovial`, `Agro vial S.A`, `Exc Agrovial S.A`) y **a una OT que no coincida con
ninguna entrada no se le inventa un tercero**.

Se distinguen dos cosas que conviene no mezclar:

- Las que **piden el descuento** explícitamente (`OBS_A_DESCONTAR`), rotuladas «a descontar»:
  *"Translado de caranda'y para puentes descontar agrovial combustible tambien"*, *"Estirar
  camioneta trancada de IM S.A (a descontar)"*.
- Las que solo **nombran al tercero** sin pedirlo: *"Traslado de Retro desde P38 hasta P139 Cedrela
  S.A"*. Se listan igual, pero aparte. Pedir el descuento es una decisión de quien cargó la OT;
  suponerlo donde nadie lo escribió sería inventar plata.

Cada fila lleva su observación completa: es la única prueba de que ese trabajo fue para otro, así
que es dato y no comentario.

El panel se arma sobre las OT confirmadas enteras, no sobre el detalle de servicios ni sobre el
gasoil: un traslado para un tercero puede venir de cualquiera de las dos formas y es el mismo
hallazgo.

**Filtros.** Campaña y Cultivo de la barra de la pestaña siguen valiendo, porque definen el conjunto
de OT (filtrar por un cultivo lo deja vacío: estas OT son operativas y no tienen cultivo). El **Mes**
de esa barra **no** se aplica acá: el panel tiene el suyo (`#tercmes`), junto con un filtro de
**Tercero** (`#terctercero`). Son dos y no tres para que no se crucen y dejen la tabla vacía sin que
se pueda saber cuál de los dos meses la vació. Las opciones de ambos salen de las OT que quedaron
después de Campaña y Cultivo, y si el valor elegido deja de existir vuelve solo a «Todos».

**Presentación.** Las filas reusan la estructura de grupo + detalle de los paneles de exceso, pero
con la clase `.neutra`, que apaga el tinte rojo: ahí el rojo significa hallazgo y esto es
información, no un error.

La fila de cada tercero va **debajo de sus OT**, no arriba (se cambió el 22/09/2026). Arriba se
leía como una fila más de la tabla: un importe puesto antes de las OT que lo forman no se entiende
como total. Abajo funciona como un subtotal de toda la vida — primero los ítems, después la suma,
con la línea de separación justo encima. El nombre del tercero va en esa fila, que es el único
lugar donde aparece: las OT de un bloque se leen como el detalle de la línea que las cierra.

**La tabla no tiene fila de Total** (se quitó el 22/09/2026). No hay ningún caso en que sirva, y
los dos motivos son distintos:

- Con el **filtro de Tercero puesto** queda un solo grupo, y su fila ya dice exactamente lo mismo
  que diría el Total: mismas OT, mismas horas, mismo costo, mismo « a descontar ». Ver la cifra
  dos veces seguidas hace dudar de si son dos números distintos.
- Con el filtro en **« Todos »** el Total sumaría plata de contratistas distintos, y esa cifra no
  se usa para nada: a cada tercero se le descuenta lo suyo, no hay una bolsa común.

La fila de cada tercero **es** su total, que es el número que se usa de verdad. El conteo global
de OT y de terceros sigue en el subtítulo del panel. Verificado sobre las 12 combinaciones de los
dos filtros: en ninguna aparece un Total.

Hoy son **20 OT y US$ 3.425,34**, de los cuales **US$ 2.200,92 en 9 OT piden el descuento**:

| Tercero | OT | Costo | Piden descuento |
|---|---|---|---|
| Agrovial S.A | 7 | 2.055,05 | 5 OT · 1.891,36 |
| Cedrela S.A | 8 | 1.082,31 | 1 OT · 86,48 |
| Agrícola JG | 2 | 136,63 | 2 OT · 136,63 |
| IM S.A | 1 | 86,46 | 1 OT · 86,46 |
| DINN S.A | 2 | 64,90 | — |

**El panel no descuenta nada.** El costo de la campaña sigue incluyendo estas OT: el dashboard
reporta lo que el dato dice, y sacarlas del costo es una decisión contable que no le corresponde
tomar a una vista.

### Camión + grúa: el trabajo se cuenta en trabajos, no en horas

Un trabajo es cada bloque de **6 horas** de jornada, con el límite inferior **inclusivo**:

```
0 < h < 6   -> 1 trabajo       12 <= h < 18 -> 3 trabajos
6 <= h < 12 -> 2 trabajos      18 <= h < 24 -> 4 trabajos
```

La fórmula es `Math.floor(h / 6) + 1`, **no** `Math.ceil(h / 6)`: con `ceil`, 6 horas exactas darían 1 trabajo y deben dar 2. Con `h <= 0` (o un valor no numérico) da **0 trabajos** — no se inventa una jornada que no existe. Vive en `calcularTrabajosCamionGrua()` (`ordenes.js`), única fuente de la cuenta; `servicios.js` y `render.js` solo **suman** y presentan lo ya calculado.

**Se calcula por jornada y después se suma**, nunca al revés: tres jornadas de 5 h, 6 h y 8 h son `1 + 2 + 2 = 5 trabajos`, no `19 h = 4 trabajos`. Cada línea de labor es una jornada (`trabajosCamionGruaDeLinea()`), y `agruparOTS` suma las de la OT.

> **El servicio `Camion + grua` a secas NO EXISTE en `consultaOT`.** Verificado contra el .xlsx: existen **dos** servicios, que son además los **únicos dos registros con `unidadMedida` = "General"** de toda la hoja (2 de 2.139 filas):
>
> | OT | Servicio | Unidad | Estado | Precio unit. | Contratista |
> |---|---|---|---|---|---|
> | 4586 | `Camion + grua por dia >6hs` | General | En Ejecución | 83,221 | Agro Continental S.A. |
> | 4497 | `Camion + grua por dia <6hs` | General | En Ejecución | 82,9474 | Agro Continental S.A. |
>
> Albor ya codifica el corte de 6 horas **en el nombre del servicio**, y **no carga las horas en ningún lado**: `hsPersonal`, `hsMaquinarias`, `cantidadResultado` y `toneladas` valen 0 en las 2.139 filas de la hoja, y estas OT traen `unidadesDosis = 0,01` (el marcador de "sin cantidad", el mismo de las labores por hectárea), `dosisReales = 0` y `hectareasReales = 0`.
>
> Por eso cada servicio declara en `SERVICIOS_CAMION_GRUA` (`config.js`) las horas que representa su tramo (1 h y 6 h), y la cuenta sale de aplicarles la **misma** fórmula de 6 horas: `<6hs` → 1 trabajo, `>6hs` → 2 trabajos. Decisión confirmada con el usuario. **Limitación conocida y aceptada:** una jornada de 14 h también se carga como ">6hs" y debería ser 3 trabajos, pero el dato no lo distingue. El día que Albor cargue horas reales, alcanza con leérselas y pasarlas a la fórmula.
>
> Como ambas están **En Ejecución** y el Detalle por Servicio solo muestra OT `Confirmado`, hoy todavía no se ven en la tabla.

**La detección es por nombre de servicio, jamás por unidad.** `esCamionGrua()` (`ordenes.js`) compara con `normHdr()` — recorta, colapsa espacios, ignora mayúsculas y acentos — contra la lista declarada, con coincidencia **exacta**, no parcial. Verificado: entran `"  CAMION + GRUA POR DIA <6HS  "` y `"Camión  +  grúa  por  dia  >6hs"`; **no** entran `Camion + grua`, `Camion`, `Grua`, `Camioneta`, `Camion + otro servicio`, `Estirar camion con tractor x Hs` ni `Descargar camión retropala x Hs`.

> **Nunca se creó una regla `unidadMedida === "General"`.** Eso habría convertido la excepción en una regla global. La unidad se usa solo como **control de consistencia**: `construirBaseOT` avisa por consola si aparece una fila "General" que no sea Camión + grúa, o una de Camión + grúa con otra unidad — avisa, no transforma. Probado con cuatro servicios sintéticos de unidad "General" (`Servicio X con unidad General`, `Camion`, `Grua`, `Camion + otro servicio`): los cuatro siguen dando modalidad `hectareas`, `unidadTrabajo` `ha` y el mismo importe.

**Los costos no se tocan.** El importe sigue siendo `Unidades/Dosis × Precio Unitario`, igual que antes; la cuenta de trabajos no entra en ninguna fórmula económica. Verificado con el dump completo del modelo: las **62 claves son idénticas** una vez que se descuenta el campo nuevo `trabajos` — incluidos `costo_total`, `gasto_total`, `costo_total_consolidado` y `costo_por_campania`.

En la tabla se muestra `1 trabajo` / `N trabajos` (singular y plural), sin chip de unidad y sin decimales: es un conteo, no una medida. Nunca muestra "General" ni hectáreas.

## Combustible

Las transferencias internas entre depósitos se excluyen de ingresos y consumos antes de agrupar los movimientos. Sus dos patas representan un traslado con saldo neto cero para el stock consolidado; contarlas en valor absoluto inflaba el consumo y reducía el balance. La exclusión aplica también al detalle, los filtros y el arrastre mensual. Los registros originales permanecen en el Excel.

- **Stock Inicial dinámico**: sale de `consultaInsumos`, filas con `tipoInsumo="COMBUSTIBLES"` y `tipoMovimiento="Existencia inicial"` (fechadas al 1/1). `data.js` suma estas filas **con signo** (no en valor absoluto — las filas individuales vienen con signo mixto, la suma neta es la que da el stock real de arranque) en `D.stock_inicial_combustible`.
- **Balance** = Stock Inicial + Ingreso − Consumo, acumulado mes a mes. El Stock Inicial de un mes puntual se calcula con `stockInicioDePeriodo()` (`utils.js`, genérica): stock base + todo lo ingresado/consumido en los meses **anteriores** — así el balance de cada mes sigue naturalmente al del anterior en vez de recalcularse desde cero.
- `unidades` en `consultaInsumos` viene con signo (negativo=egreso, positivo=ingreso); se normaliza a valor absoluto al separar Ingreso/Consumo en `loader.js`.

### Consumo por Uso / Detalle — vínculo con la Orden de Trabajo

La tabla de Consumo ya **no** agrupa por proveedor. Agrupa por el uso real del combustible, que sale de la OT que generó el movimiento.

**El vínculo.** Un movimiento de combustible de `consultaInsumos` trae en **`referenciaOrigen`** la orden de trabajo que lo generó (`"2026 - OT - 4410"`), y ése es exactamente el valor de la **`referencia`** propia de esa OT en `consultaOT`. La comparación es **exacta** sobre el texto recortado (`trim`), sin fuzzy matching y sin tocar números ni identificadores; las referencias vacías no son clave, son ausencia de referencia.

`construirIndiceOTPorReferencia()` (`ordenes.js`) arma el índice `referencia de OT → OT` **una sola vez**, al construir el modelo, y devuelve **una entrada por OT** (no una línea suelta), así que tener la OT varias líneas no puede duplicar un movimiento. `construirCombustible()` recorre los movimientos una vez: el cruce es `O(nOT + nMovimientos)`, nunca `O(nOT × nMovimientos)`, y no se repite en ningún render. `render.js` solo presenta.

> **Por qué se abandonó `referencia = referenciaAsiento`.** Una auditoría completa contra el `.xlsx` lo descartó con datos:
> - **La clave vieja no es única.** El número de comprobante de stock se comparte entre el subsistema agrícola y el ganadero: **848 comprobantes son usados por más de un movimiento y 673 de ellos mezclan un origen `OTG` (ganadero) con uno `OT` (agrícola)**. Eso colgaba **109 movimientos de ración vacuna de OT agrícolas sin relación** — p. ej. `2026 - STK - 9115` es a la vez 493 kg de "Silo Torta de maiz" (`OTG-1394`) y 7,4 L de IOP FULL (`OT-4027`), y la clave vieja le atribuía los dos a la OT 4027.
> - **La clave nueva sí es única.** `consultaOT.referencia` viene cargada en las 2.228 filas, su número **siempre** coincide con `ordenTrabajo`, y ninguna referencia abarca más de una OT ni ninguna OT tiene más de una referencia.
> - **Las cantidades cierran.** En los **371 grupos** OT+producto+unidad de combustible, la salida de stock coincide con el `totalAplicado` de la OT **hasta el último decimal** (0 diferencias), con el mismo producto y la misma unidad. La correspondencia además es biyectiva: las 371 OT con línea de gasoil tienen su movimiento y viceversa.
> - **Cobertura del 100 % en la campaña vigente**: los **364 de 364** egresos por OT de 26/27 encuentran su orden (29.500,10 L de 29.500,10 L).
>
> `referenciaAsiento` **ya no se consulta en este módulo, ni siquiera como respaldo**. El campo se conserva en el modelo porque es una columna real de la OT, pero ninguna funcionalidad lo usa como clave.

> **El índice se arma con TODAS las campañas, no solo con la vigente.** A diferencia de `consultaOT`, `consultaInsumos` no se recorta por campaña (ver arriba), así que hay movimientos cuya OT pertenece a otra. De los 390 que cruzan, **23 apuntan a OT de 25/26 y 3 a Zafriña 26**: recortando a `CAMPANIA_ACTUAL` se perderían esos vínculos sin ninguna razón. Se reutiliza `normalizarFilasOT()` — no existe una segunda interpretación de `consultaOT` en paralelo.

### Atribución por niveles

Un movimiento cae en **uno solo** de estos cuatro niveles, evaluados en orden. Son situaciones realmente distintas y ninguna se hace pasar por otra:

| # | `tipoVinculo` | Cuándo | Uso / Detalle | Chip | Movs | Litros |
|---|---|---|---|---|---|---|
| 1 | `ot` | `referenciaOrigen` encontró su OT | observación de la OT, o `Sin detalle` si está vacía | OT vinculada | 390 | 30.793,44 L |
| 2 | `contratista` | sin `referenciaOrigen`, con contratista | el nombre real del contratista | Solo contratista | 1.595 | 408.647,55 L |
| 3 | `ot_no_disponible` | con `referenciaOrigen`, pero esa OT no está en el export | la **parcela** que declara el propio movimiento | OT no disponible | 546 | 46.267,78 L |
| 4 | `labor_propia` | ni referencia ni contratista | `Labor Propia` | Labor Propia | 0 | 0,00 L |

Los cuatro suman exactamente el consumo original: **2.531 movimientos · 485.708,77 L**.

**El nivel 3 no es "sin OT".** Esos movimientos **sí** vienen de una orden de trabajo y se sabe cuál es — el número viaja en el detalle (`2026 - OT - 3910`). Lo que falta es su registro en `consultaOT`, que viene recortado por campaña. Verificado: los 546 son **todos de 25/26**, campaña de la que el export trae sólo 61 OT de las 569 que los movimientos referencian. Llamarlos `Sin OT vinculada` sería falso y llamarlos `Labor Propia` sería inventar.

**Y tampoco quedan bajo un rótulo genérico.** Su uso es la **parcela que trae el propio movimiento** (columna `cultivo` de `consultaInsumos`, el nombre completo `"LA TERESA Operativos OPERATIVO 25/26"` — mismo campo que `construirAuditoriaInsumosParcela` ya llama `parcela`). Aunque falte la OT, el dato dice **dónde** se usó el combustible, y los 546 movimientos se abren en 10 grupos legibles en vez de uno anónimo:

| Parcela | Movs | Litros |
|---|---|---|
| LA TERESA Operativos OPERATIVO 25/26 | 308 | 28.056,03 |
| LA TERESA Secadero Arroz ARROZ 25/26 | 149 | 10.610,64 |
| LA TERESA PARCELA ARROZ 25/26 | 26 | 4.287,90 |
| LA TERESA PARCELA SOJA 25/26 | 13 | 1.229,17 |
| LA TERESA SECADERO 25/26 | 33 | 1.043,97 |
| LA TERESA SILO BOLSAS CUIDADOS DE PATIOS GENERAL | 11 | 614,58 |
| LA TERESA .03A SOJA 25/26 | 2 | 169,00 |
| LA TERESA Secadero Soja SOJA 25/26 | 2 | 109,35 |
| LA TERESA MANTENIMIENTO DE BOMBAS 25/26 | 1 | 91,70 |
| LA TERESA PARCELA DE SORGO 25/26 | 1 | 55,44 |

> **El campo está validado, no supuesto.** Mismo método que con el contratista: se comparó `consultaInsumos.cultivo` contra `consultaOT.cultivo` en los 390 movimientos donde ambas fuentes existen y **coincide en 390 de 390 (100 %)**. Está cargado en los 546 históricos (100 %) y en los 390 con OT; en las remisiones por venta viene vacío (0 %), que es coherente: ese combustible no se usó en una parcela propia.
>
> **El texto se muestra tal cual, sin partirlo en lote y cultivo.** El patrón `"LA TERESA {lote} {CULTIVO} {campaña}"` que usa `construirPlanRTK` **no** sirve acá: 2 de los 10 textos no calzan (`"LA TERESA SILO BOLSAS CUIDADOS DE PATIOS GENERAL"`, `"LA TERESA SECADERO 25/26"`) y otros parten mal — `"MANTENIMIENTO DE BOMBAS"` daría `lote="MANTENIMIENTO DE"` y `cultivo="BOMBAS"`. Partirlo sería inventar; el texto completo es el dato. `USO_OT_NO_DISPONIBLE` (`"OT histórica no disponible"`) queda solo como respaldo por si un movimiento futuro llegara sin parcela — hoy: 0 casos.

**El contratista sirve para atribuir, nunca para deducir una OT.** No se usa contratista + fecha, + litros, + mes ni + producto para adivinar una orden: una OT se considera vinculada **sólo** si `referenciaOrigen = referencia`. Verificado en el modelo: **0 movimientos** fuera del nivel 1 traen número de OT, estadio, lote, cultivo, servicio o personal.

> **El contratista no rescata a los históricos.** La validación previa lo midió: el campo viene vacío en el **100 %** de los egresos por OT (los 390 vinculados y los 546 históricos) y sólo está poblado en las remisiones por venta. La razón es operativa: el gasoil de las OT es siempre trabajo propio, y el que usa un tercero sale por remisión y se le factura. Por eso el nivel 2 cubre las remisiones y no los históricos, y por eso hizo falta el nivel 3.

Nunca se usa `consultaInsumos.observaciones` como uso: en estos movimientos dice siempre lo mismo (`"Orden de Trabajo Agrícola > Comprobante Automático de Egreso de Stock"`) y no describe nada. `Labor Propia` sigue existiendo además como opción del **filtro de Tercero** (contratista vacío), que no cambió.

### Detalle desplegable

Las columnas cambian según el nivel, para no mostrar datos que no existen:

| Nivel | Columnas |
|---|---|
| `ot` | Fecha · OT \| Estadio \| Lote \| **Retiró** \| Litros |
| `ot_no_disponible` | Fecha \| Referencia de origen \| OT (`No disponible`) \| Campaña \| Litros |
| `contratista` / `labor_propia` | Fecha \| Comprobante \| Tipo de comprobante \| Campaña \| Litros |

### Filtro de Máquina

La observación de la OT nombra el equipo que cargó el gasoil (`"Arreglo de camino - Motoniveladora"`, `"Corpida - Tr 14"`). No es un campo propio: es texto libre, y la misma máquina aparece escrita de muchas formas. `COMBUSTIBLE_MAQUINAS` (`config.js`) es la **única fuente** de esa equivalencia — 25 equipos con sus variantes reales, relevadas una por una contra el `.xlsx`.

**La lista de equipos y su orden los dictó el usuario**, y el desplegable de Máquina los muestra en ese mismo orden (tractores → vehículos → maquinaria pesada), no por litros ni alfabéticamente.

**Resultado: los 394 movimientos del nivel `ot` identifican una máquina — ninguno queda sin identificar y ninguno coincide con dos a la vez.** El filtro suma exactamente esos 394 movimientos y 31.225,88 L.

| Máquina | Movs | Litros | | Máquina | Movs | Litros |
|---|---|---|---|---|---|---|
| Tr 01 | 7 | 375,13 | | Ford Ranger AAUG855 | 42 | 2.245,59 |
| Tr 02 | 11 | 989,11 | | Chevrolet D20 AGP645 | 21 | 1.053,94 |
| Tr 03 | 3 | 96,20 | | S10 UAB800 | 24 | 850,10 |
| Tr 04 | 24 | 1.829,52 | | S10 AAOZ829 | 19 | 1.121,39 |
| Tr 07 | 36 | 2.138,95 | | Amarok | 3 | 213,78 |
| Tr 14 | 34 | 1.550,33 | | Scania OCE825 | 1 | 22,10 |
| Tr Valtra | 4 | 96,30 | | Chevrolet BLB594 | 1 | 85,00 |
| Tr 7 John Deere | 11 | 562,43 | | Hilux HDX314 | 2 | 101,96 |
| Tr 3J John Deere | 5 | 299,91 | | Chevrolet FAD575 | 2 | 130,00 |
| Tr New Holland 7205 | 2 | 71,00 | | Motoniveladora | 43 | 9.318,00 |
| Tr New Holland 7260 | 1 | 27,00 | | Excavadora Sany Neumático | 55 | 3.753,33 |
| Tr Case 230 | 7 | 412,07 | | Generador | 20 | 3.193,44 |
| Tr Deutz | 16 | 689,30 | | | | |

**Reglas de la normalización** — sin fuzzy matching, sin coincidencia parcial, sin alias inventados:

- La variante se busca como **palabra completa** sobre el texto normalizado (`normHdr` + puntuación y guiones convertidos en espacios). El guion hace falta porque el dato trae la máquina pegada a él (`"Desalijo Silo Bolsa -Tr 07 AC"`) y el punto porque termina en él (`"Abastecer generador."`).
- Las variantes se prueban **de la más larga a la más corta**, para que `tr 07 ac` gane sobre `tr 07`.
- **Identidad de los tractores: un tractor de marca es un equipo DISTINTO del numerado**, aunque compartan el dígito. `Tr 07` y `Tr 7 John Deere` son dos máquinas, igual que `Tr 03` y `Tr 3J John Deere`. Lo hace posible la regla anterior: `tr 7 john deere` es más larga que `tr 07`, así que gana la coincidencia sin necesidad de ninguna regla especial. El dato lo soporta sin ambigüedad: las formas **con cero a la izquierda** (`Tr 01/02/03/04/07`) **nunca nombran una marca**, y las formas **sin cero** (`Tr 7`, `Tr 3J`) son las únicas que la nombran — las dos formas no se cruzan en ninguna observación real.
- **El `Tr 14` es la excepción**, a pedido del usuario: `Tr 14 John Deere` es el **mismo equipo** que `Tr 14`/`Tractor 14`, así que las tres formas van juntas en una sola entrada. Se separó en su momento y se volvió a unir — está así a propósito, no por omisión.
- Los números de **4 dígitos no son flota sino modelo** (`New Holland 7205`, `New Holland 7260`, `John Deere 6180`, `John Deere 7515`, `Case 230`): esas variantes van declaradas enteras y no se les extrae el número, para no inventar un "tractor 7205".
- **Un vehículo nombrado por chapa es el mismo que nombrado por modelo**, cuando el usuario lo confirma: `AAUG855` es el propio Ford Ranger, y `HDX314` es la chapa de la **Hilux** — el dato real siempre las nombra juntas (`"Logistica Salario - Hilux HDX314"`). `HDX314` era una entrada aparte rotulada "Chevrolet HDX314" y, al ser la variante más larga, le ganaba a `hilux`: esos movimientos se mostraban con la marca equivocada. La unificación **nunca** se deduce del dato: se hace solo con confirmación explícita.
- El horómetro o el kilometraje entre paréntesis se ignoran: `Motoniveladora (17397.8 Hs)` y `Ford Ranger (92.635 km)` son la misma máquina que sin el paréntesis.
- Un texto que no coincida con ninguna variante declarada **no recibe máquina** — no se le adivina una.

> **Los tractores de marca ya están desagregados.** Hasta esta versión el catálogo agrupaba **por número de flota**: `Tr 7 John Deere` caía dentro de Tractor 07 y `Tr 3J John Deere` dentro de Tractor 03. El usuario confirmó que son equipos distintos y dictó la lista definitiva, así que esa agrupación se deshizo. Además se corrigió `Tr New Holland 7260`, que era el **único** movimiento del módulo sin máquina reconocida: el catálogo lo declaraba como `tr 3 new holland 7260`, una forma que el dato nunca usa.

Solo el nivel `ot` tiene observación, así que **elegir una máquina deja fuera del resultado a `Solo contratista` y `OT no disponible`**: esos 2.144 movimientos no dicen qué equipo cargó el combustible. Es esperado, no un filtro roto.

### Orden y presentación de la tabla de Consumo

**El orden depende del filtro de Máquina**, porque las dos vistas responden preguntas distintas:

| Vista | Orden | Por qué |
|---|---|---|
| **Sin filtro de Máquina** (`Todas`) | **Por litros, de mayor a menor** | Es la vista general: lo que se busca es en qué se va el combustible, así que lo que más pesa va primero. Empate de litros: primero el más antiguo. |
| **Con una máquina elegida** | **Cronológico ascendente**, del más antiguo al más reciente | Ahí no se lee un ranking sino la cronología de **ese** equipo. Empate de fecha: primero la de más litros. |

Los filtros de **Mes y Tercero no cambian el orden** — solo el de Máquina.

Cada fila agrupa varios movimientos, así que para el orden cronológico **se ancla en el más viejo de los suyos**: ése define su posición.

**La tabla no tiene columna Fecha.** Una fila que agrupa movimientos de varios días no tiene una fecha que la represente, y una columna con la del primero se lee como si fuera la de todo el grupo. La fecha vive donde tiene sentido: **en el desplegable**, al lado del movimiento concreto al que pertenece. `fechaMin` queda solo como criterio de orden, sin llegar a la pantalla. Se probó la variante con columna (con el rango en el `title` cuando abarcaba varios días) y se descartó: sumaba una columna a las cinco que ya tenía la tabla para repetir un dato que el detalle ya daba mejor.

Los movimientos **dentro** del desplegable van al revés, de más reciente a más antiguo: adentro de un mismo uso interesa primero lo último que pasó.

**La barra de filtros de Combustible no lleva nota de contexto** (`.fnote`), a diferencia de Servicios y Alertas. Se quitó porque con `margin-left:auto` competía por el ancho con los tres selects y su texto era de largo variable (`"Toda la campaña · Tercero: Pablo Alberto Fernández Molinas"` vs `"Toda la campaña"`), así que **movía el ancho de los filtros en cada cambio**. Los propios selects ya dicen qué está filtrado, y el subtítulo del panel muestra el desglose por tipo de vínculo.

**Fila de Total al pie de la tabla de Consumo.** Suma lo que se está viendo con los filtros activos. Con todo en "Todas" coincide exactamente con el KPI de Consumo; con un filtro puesto (Mes, Tercero o Máquina) es el único lugar donde se lee el total de esa selección — el KPI de arriba sigue mostrando el consumo completo de la campaña, que es lo correcto para un KPI pero deja sin responder "cuánto gastó esta máquina". No es un dato nuevo ni un cálculo aparte: son los mismos valores ya sumados de las filas visibles.

**"Retiró"** es el campo `personal` de la OT: en las OT de gasoil el Contratista viene **siempre** vacío (390 de 390) y `personal` es el que registra quién cargó el combustible — el mismo criterio que ya usa el Consumo de Gasoil por Área de Servicios. Lo traen 389 de los 390 movimientos con OT. El Cultivo queda en el `title` del Lote (su texto ya incluye el lote: `"LA TERESA 211 ARROZ 26/27"`), y no se muestran Servicio ni Campo porque en estas OT el primero viene vacío y el segundo es siempre `LA TERESA`.

**Clave de agrupación**: `mes + origen + normHdr(uso)`. `normHdr` (`utils.js`) recorta, colapsa espacios repetidos e ignora mayúsculas y acentos, así que `"Logistica - UAB800"` y `"Logística - UAB800"` no aparecen como dos usos distintos; se guarda aparte el texto legible original. Sin corrección semántica ni fuzzy matching: dos observaciones que difieran en algo más que espaciado o acentos quedan separadas. El **origen entra en la clave** a propósito, para que una observación de OT nunca se fusione con un nombre de proveedor que casualmente se escriba igual.

**OT con varias líneas.** El índice devuelve **una sola** línea por `referenciaAsiento`, con regla determinista: gana la primera línea con observación no vacía; si ninguna la tiene, la primera del archivo. Nunca se concatenan observaciones. Así un movimiento de combustible no puede duplicarse por tener la OT varias líneas — verificado: 2.482 movimientos listados, 2.482 claves distintas, cero duplicados. En el dato de hoy el caso no se presenta (cada `referenciaAsiento` aparece en una única línea, y ninguna clave del índice tiene dos observaciones distintas), pero la regla queda fija.

**Detalle desplegable** (clic en la fila; `combUsoAbierto` en `render.js`, delegación de evento sobre `#combbody` en `events.js` — mismo patrón que el detalle de parcelas de la Auditoría). Las columnas cambian según el grupo, para no mostrar columnas vacías:

- **con OT**: `Fecha · OT` | `Estadio` | `Lote` | `Cultivo` | `Litros`. No se muestra "Labor" porque en estas OT el campo `servicio` viene **siempre vacío** (verificado: 340 de 340 OT vinculadas) — el `Estadio` es el dato que sí describe el trabajo. Tampoco `Campo`: es siempre `LA TERESA`.
- **sin OT**: `Fecha` | `Comprobante` | `Tipo de comprobante` | `Litros`, que es todo lo que existe.

**Nada de esto toca un cálculo.** `D.combustible` (agrupada por proveedor) se dejó **intacta**: de ella salen los KPI, el arrastre de stock y los filtros. `D.combustible_uso` es una colección nueva en paralelo que agrupa **los mismos** movimientos. Verificado: el dump completo del modelo mantiene sus 61 claves previas **idénticas byte a byte**, y la suma de la tabla cuadra con el KPI de Consumo mes por mes (479.495,89 L / 2.482 movimientos en toda la campaña). Los movimientos sin OT **no se ocultan**: siguen dentro de todos los totales.

`hectareasReales` de la OT vinculada se conserva en cada movimiento aunque hoy no se muestre, para poder calcular litros/ha más adelante sin volver a tocar el vínculo.

> **`referenciaOrigen` no sirve mejor.** Los movimientos traen también `referenciaOrigen` con el número de OT (`"2026 - OT - 1545"`), que parece un vínculo más directo. Se midió contra `consultaOT.referencia` y cubre **menos** (340 de 886 contra 359 por `referenciaAsiento`), así que se descartó.

## Insumos

Módulo separado de Combustible (pestaña propia, con sus propios datos — nunca se suman ni se mezclan con `D.combustible*`). Replica la misma estructura que Combustible (Stock Inicial → Ingreso → Consumo → Balance) pero en **cantidad real** (columna `Unidades`), **nunca en dinero**.

- Fuente: `consultaInsumos` con `tipoInsumo ≠ "COMBUSTIBLES"`, sin filtro de campaña (ver arriba).
- **Filtros dependientes**: `Tipo de Insumo` (global a la pestaña) y, dentro de él, `Insumo` (se repuebla según el tipo elegido; si el insumo seleccionado deja de pertenecer al nuevo tipo, se limpia solo a "Todos"). Ambos filtros acotan a la vez los KPIs de Stock, la tabla de Ingreso y la de Consumo.
- **Insumo = solo insumos "activos"**: el selector `Insumo` solo lista insumos con al menos un movimiento válido de Ingreso o Consumo (mismo criterio que la fila de abajo) — tener únicamente Stock Inicial **no alcanza** para aparecer en el selector (`D.insumos_por_tipo` en `data.js`, filtrado contra un Set de claves activas `tipo|nombre` normalizadas con `normHdr`). El Stock Inicial de un insumo sin Ingreso/Consumo sigue sumando al Balance (ver `insumos_stock_flujo`), simplemente no genera una opción en el filtro. Es dinámico: se recalcula en cada carga desde `consultaInsumos`, no hay lista manual.
- **Ingreso** = filas con Tipo de movimiento `"Ingreso de Mercaderia"`. **Consumo** = filas con Tipo de movimiento `"Comprobante Automático de Egreso de Stock"` (en valor absoluto — vienen en negativo). Los demás tipos de movimiento (Remisión por Venta, Egreso de Mercadería/Materia Prima, Transferencia, Ajuste, Stock Inicial/Existencia inicial) quedan fuera de ambas cifras por ahora.
- **"Afrecho de Arroz - CH" excluido por completo**: a pedido del usuario, no participa de ningún filtro/KPI/tabla del módulo. Se separa en `loader.js` (`separarInsumos()`, antes de que `data.js` construya nada) usando `INSUMOS_EXCLUIDOS` (`config.js`) — comparación normalizada (`normInsumoNombre()` en `utils.js`: `normHdr` + colapso de espacios alrededor del guion) para tolerar mayúsculas/acentos/espacios/guion sin ampliarse a otros insumos que solo compartan las palabras "arroz" o "afrecho" (ej. "Semilla de Arroz..."). Es a la vez un Tipo de Insumo y un Insumo con el mismo texto — al excluirlo, el Tipo desaparece solo (era su único insumo). Las filas excluidas se conservan crudas en `D.insumos_excluidos` solo para trazabilidad, sin usarse en ningún cálculo.
- **Stock dinámico**: como un mismo Tipo de Insumo puede mezclar unidades incompatibles entre sí (Litros, Kilos, Unidades, Dosis...), el flujo Stock Inicial → Ingreso → Consumo → Balance se calcula por separado para cada combinación **(Tipo, Insumo, Unidad)** — es la unidad mínima donde sumar/restar tiene sentido.
- **El modo "múltiples unidades" hoy no se puede alcanzar desde la interfaz.** Existe, está implementado y no se tocó, pero requiere que un insumo *seleccionable* tenga movimientos en más de una unidad, y eso hoy no ocurre. De los **2.043** insumos del flujo de stock, solo **4** tienen más de una unidad — `Cartucho de filtro`, `Filtro de aceite`, `Reten` y `Ruleman NTN`, todos de tipo `Repuestos` — y **ninguno aparece en el selector**, porque los cuatro tienen cero movimientos de Ingreso y cero de Consumo (solo Existencia Inicial), y el selector lista únicamente insumos activos (ver el punto anterior). Además su segunda unidad no es una unidad real: es `.` o `General`, un placeholder de carga (ej. `Reten`: 8 en "General" y 0 en "."). O sea que el caso no está probado en vivo por ausencia de dato, no por un problema del código.
- **Dos modos visuales mutuamente excluyentes** (`renderInsumos()` en `render.js`), para nunca sumar cantidades de unidades incompatibles en un solo total y para que nunca queden visibles ambos grupos de KPI a la vez. El modo se decide una sola vez por render, en un único punto (`determinarModoInsumos(insumoV)`), y depende **únicamente** de `#iinsumo` — el Tipo de Insumo (`#itipo`) nunca cambia cuál modo está activo, solo acota qué datos lo alimentan dentro del modo elegido. `actualizarVisibilidadInsumos(modo, insumoMultiUnidad)` es la fuente única de verdad de qué bloque se ve: alterna la clase `.hidden` (`display:none`, sin ocupar espacio) sobre los 4 bloques (`#ins-stock-kpis`, `#ins-activity-kpis`, `#ins-multi-unidad-warning`, `#ins-resumen-unidades-panel`) antes de rellenar contenido — no hay contenedor con altura reservada entre los KPIs y las tablas: cada modo usa su altura natural, así que la posición de "Ingreso de Insumos" cambia según cuánto contenido tenga el modo activo (no se estabiliza artificialmente).
  - **`summary`** (Insumo = Todos los Insumos, con Tipo de Insumo en Todos **o** en un tipo específico): 4 KPIs de actividad — Insumos con Movimiento, Unidades de Medida, Movimientos de Ingreso, Movimientos de Consumo — más el bloque **"Resumen de Cantidades por Unidad de Medida"** (una fila por cada unidad presente: Insumos, Stock Inicial, Ingreso, Consumo, Balance, cada una matemáticamente independiente, ordenadas por cantidad de insumos descendente y luego alfabéticamente por unidad — **sin fila de total general**), ubicado en el DOM **después** de las tablas de Ingreso/Consumo. Elegir un Tipo de Insumo **nunca oculta** estos KPIs: se recalculan con las filas de ese Tipo (mismo `flujoRows` ya acotado en `renderInsumos()`). No hay columna "Unidad" separada (era redundante): cada valor de Stock Inicial/Ingreso/Consumo/Balance lleva su unidad integrada (`fmtCantidadUnidad()`, ej. `1.884.427,12 Kilos`), así "Insumos" (cantidad de insumos agrupados, con tooltip aclaratorio en el encabezado) nunca se confunde con una magnitud.
  - **`specific_item`** (Insumo específico, cualquier Tipo): si el insumo resuelve a una única unidad real, los 4 KPIs tradicionales (Stock Inicial, Ingreso, Consumo, Balance) con su unidad como sufijo (`unidadUnicaDe()`/`fmtKpiUnidad()`, ej. `1.250,00 Litros`) — ocultando por completo los KPIs de actividad y el resumen general. Si el insumo igual tiene más de una unidad real (caso raro), no se suma ni se elige una arbitraria: se muestra un aviso compacto ("Este insumo tiene movimientos registrados en más de una unidad de medida.") y el mismo bloque de resumen por unidad (compartido con el modo `summary`), acotado a ese único insumo.
- **Estabilidad visual**: las tarjetas `.kpi` tienen una altura mínima fija y el valor/pie truncan con elipsis (`kpis.css`) en vez de partirse en dos líneas — así "0,00" y "88.800,00 Kilos", o un pie de filtro corto y uno largo, ocupan siempre el mismo alto de tarjeta. El texto contextual junto a los filtros (`.fnote`, hoy solo en Servicios y Alertas) trunca en una sola línea con elipsis en vez de pasar a dos líneas y aumentar el alto de la barra. **Combustible e Insumos ya no lo llevan**: con `margin-left:auto` compite por el ancho con los `select` y, al cambiar de largo con cada filtro, les movía el ancho en cada cambio. Las tablas "Ingreso de Insumos" y "Consumo de Insumos" usan altura natural (sin `min-height`): el estado vacío conserva el encabezado pero no reserva espacio de más. `.hidden` se define con `!important` (`base.css`) porque, sin eso, `.kpis{display:grid}` (cargado después en el orden de `<link>`) le gana en el cascade a un elemento con ambas clases y lo deja visible.
- **Proveedor en Consumo**: viene vacío en el 100% de los casos reales (confirmado contra los datos) — la columna se muestra igual pero **siempre vacía**, sin texto por defecto ni guion, para no sugerir un dato que no existe.
- Las tablas de Ingreso y Consumo **no muestran columna "Tipo de Insumo"** — esa info ya la da el filtro global, no hace falta repetirla por fila.
- **Columnas de Ingreso/Consumo de Insumos**: Insumo, Proveedor, **Movimientos**, **Cantidad**. "Movimientos" (antes "Registros") es la cantidad de registros agrupados, no una cantidad física — para que nunca se confunda con la columna Cantidad, ya no hay una columna "Unidad de Medida" separada: la unidad va **integrada dentro de Cantidad** (`fmtCantidadUnidad()`, `utils.js`, ej. `366.480,00 Kilos`), tomada siempre del dato real de `consultaInsumos` (nunca escrita a mano). Sin unidad real (o con el placeholder interno `(sin unidad)`) se muestra solo el número, nunca `undefined`/`null`. La agrupación (`agruparIngreso()`/`agruparConsumo()`, `data.js`) ya incluye la Unidad en su clave — un mismo insumo con movimientos en dos unidades distintas siempre aparece en filas separadas.
- `D.insumos_pendiente_modulo` guarda crudo (sin transformar) el resto de `consultaInsumos` que no entra en ninguna de las categorías anteriores.

## Alertas Operacionales

Filtro por **Estado** (`Todas` / `Pendiente` / `En Ejecución`), mismo patrón visual que los demás filtros del dashboard. Al cambiar, recalculan tanto los KPIs como la tabla de OT Atrasadas.

Las filas **no se despliegan**: las OT de esta tabla aún no tienen observación cargada — se escribe
al confirmar la orden, así que el detalle abría casi siempre un bloque que decía «sin observaciones
cargadas». La observación se ve donde corresponde: en el **Detalle por Servicio**, que trabaja sobre
OT confirmadas.

**Importante — "OT Pendientes" ≠ "OT Atrasadas":** el KPI "OT ATRASADAS" cuenta OT con Estado `Pendiente` **o** `En Ejecución` cuya Fecha Teórica ya pasó (comparada contra `HOY`, que es la Fecha Teórica más reciente encontrada en las OT — no la fecha real de hoy). Si alguien espera ver "1 tarea pendiente" pero el dashboard muestra más, probablemente esté comparando contra el conteo de `Estado=Pendiente` (que sí puede ser 1) en vez de contra "atrasadas" (que también suma el trabajo en ejecución demorado). El KPI separado "OT Pendientes" usa el mismo criterio `Estado=Pendiente` que el resto del dashboard, sin filtrar por atraso.

**Color de fila por días de atraso** (puramente visual, no depende del filtro de Estado): ≤7 días sin color (fila neutra), 8-15 amarillo suave, 16-30 naranja fuerte, >30 rojo intenso. El color se calcula por fila sobre el subconjunto ya filtrado por Estado, nunca al revés.

## Auditoría

Presupuesto de infraestructura (`data/presupuesto-infraestructura-26-27.json`) cruzado contra la ejecución real en `consultaOT`. Última pestaña de la barra.

**Estructura del archivo de presupuesto**: una lista de ítems, cada uno con `especificacion`, `cantidadPresupuestada`, `unidadMedida`, `costo` e `importeTotal`. `leerPresupuestoInfra()` (en `loader.js`) lo normaliza campo por campo — los números pasan por `num()` — y descarta los ítems sin `especificacion`.

**De dónde salió ese JSON.** Se generó desde `PRESUPUESTO ALISON INFRAESTRUTURA 26-27.xlsx` (hoja `INFRAESTRUTURA 26-27`), un archivo que **ya no está en el repo**, con la lógica que antes corría en el navegador: fila 3 = encabezados, filas 4-13 = los 10 ítems reales, fila 14 = TOTAL, filas 47-51 = cálculos sueltos sin relación a la tabla (se excluían). La cantidad presupuestada real sale de la columna **"PRESUPUESTO Aprob"** (col E), no de "Cant. De trabajo" (esa viene vacía en las 10 filas); las demás columnas son Especificación (C), Unidad Medida (F), Costo (G) e Importe Total sin IVA (H). Ese detalle queda documentado acá porque es lo que hay que reproducir si algún día se regenera el JSON desde un Excel actualizado.

**Cruce Especificación (presupuesto) ↔ Servicio (OT)**: no hay match de texto exacto ni parcial confiable para la mayoría de los ítems — el mapeo es **manual**, definido en `INFRA_MAP` (`config.js`), verificado ítem por ítem contra los datos reales. No se filtra por Estadio (una búsqueda amplia por palabra clave encontró trabajo real bajo varios Estadios distintos, no solo "Infraestructura") — solo por el Servicio exacto listado en `INFRA_MAP`. Ítems del presupuesto sin ningún Servicio real asociado todavía se muestran igual, con ceros, para dejar en evidencia qué falta cargar (o qué se cargó con otro nombre).

Secciones de la pestaña:
- **Puentes por Unidad**: los dos ítems de puentes (Labor Tercero / Labor Propia) se miden por **unidades** de puentes (no horas ni metros) — Servicio exacto `CONSTRUCCION PUENTE AGROVIAL` (Tercero) y `CONSTRUCCION PUENTES LABOR PROPIA` (Propia). Se cuentan por **número de OT único**, nunca por fila: una OT con varias líneas sigue siendo un solo puente. La tabla muestra **Confirmados / En Ejecución / Pendientes** por separado, pero el **% de avance usa solo los Confirmados** (`avance = confirmados / presupuestado`): una OT En Ejecución o Pendiente no es un puente construido. Los estados salen de los helpers ya existentes `esEnEjecucion()` / `esPendiente()` (`ordenes.js`), y la ampliación vive **solo en este módulo** — `CONF` y las colecciones globales no se tocan, así que Servicios, Resumen Ejecutivo, Alertas y los KPIs globales no cambian.

  > **Fila `Propia + Cedrela`**: los puentes trabajados con la retroexcavadora de Cedrela, que antes solo se veían en su propio panel. Cuenta **OT únicas** de ese servicio, igual que las otras dos filas, y **suma al total de puentes hechos** (decisión explícita del usuario). La celda de **Presupuestado va vacía** — no es 0 ni "—": el `.xlsx` de infraestructura no presupuesta este concepto (sus 10 ítems están en Unidades o Metros, ninguno en horas), y sin presupuesto propio no hay divisor, así que su % individual es `N/D`. Las cifras se leen tal cual de `D.auditoria_puentes_horas.estados`, el mismo modelo que alimenta el panel de abajo, así que las dos vistas no pueden discrepar.
  >
  > **Costo (Confirmados)** = `Costo Labor + Costo Insumo` de las OT **Confirmadas**, la misma fórmula que ya usa la sección de Gastos. Solo Confirmadas, el mismo criterio que el % de avance — y hoy además ninguna OT En Ejecución trae costo cargado. Se suma el valor propio de **cada línea**, nunca un valor de nivel OT repetido: verificado contra el `.xlsx`, las 38 OT de los tres servicios de puentes tienen **exactamente una línea cada una**, así que no hay posibilidad de duplicar.
  >
  > **`Propia` da US$ 0,00 y se muestra tal cual**, no como guion. No es un dato faltante: la hoja trae `Costo Labor` y `Costo Insumo` en **0 en las 11 OT confirmadas** de labor propia. Esconderlo detrás de un guión taparía justamente el hallazgo. Va atenuado y con un `title` que aclara que no significa que el trabajo no haya tenido costo, sino que no está cargado. Hoy: Tercero US$ 5.885,31 · Propia US$ 0,00 · Propia + Cedrela US$ 8.773,52 · **Total US$ 14.658,83**.
  >
  > **Ojo con el denominador del Total.** El presupuesto de 42 unidades cubre Tercero y Propia; Cedrela aporta confirmadas al numerador pero **ningún presupuesto al denominador**, así que el % del Total (hoy 32 de 42 = 76,2%) puede pasar de 100% si el trabajo con retro crece. No sería un error de cálculo sino lo que dice el dato: la barra se topa en 100% y el número no se recorta.
  >
  > **En Ejecución y Pendientes muestran siempre el número, incluido el `0`.** Acá un cero **no** es un dato faltante (para eso está el guion gris del resto del dashboard): es un conteo real de OT que dice "no hay ninguna en ese estado", y eso es información. Va atenuado para no competir con las cifras que sí tienen trabajo detrás, y en ámbar cuando hay OT en curso.
  >
  > La tabla cierra con una **fila de Total** que suma **las tres filas**, Cedrela incluida. Su % **no es el promedio de los porcentajes** (promediar 28,6% y 78,6% daría 53,6%, que no significa nada): es el mismo cociente que usa el modelo aplicado al total, `confirmados / presupuestados` = 32 de 42 = 76,2%.
  >
  > El % de avance lleva una **barra de magnitud** al lado del número. Es **neutra** — el teal del resto del dashboard, sin tramos de color: cuánto avance es "poco" o "suficiente" a esta altura de la campaña es una definición del negocio que nadie fijó, y un semáforo la inventaría. La barra da la escala de un vistazo; el número sigue siendo el dato.
- **Trabajo de Puentes Propia + Cedrela** (antes "Trabajo de Puentes por Horas"): `Construccion de Puentes retro excavadora x Hs` (`INFRA_PUENTES_HORAS_SERV`) del contratista `Cedrela S.A` (`INFRA_PUENTES_HORAS_CONTRATISTA`), separado por estado. Son las **horas de retroexcavadora de Cedrela que apoyan la construcción de los puentes de labor propia**. Es un trabajo de **apoyo medido en horas**: nunca es "1 OT = 1 puente", así que sus OT **no** entran en las unidades ejecutadas ni en el % de avance de la tabla anterior. Tampoco tiene presupuesto — el `.xlsx` de infraestructura no trae ninguna línea de horas para este concepto (sus 10 ítems están en Unidades o Metros), así que no lleva % de avance.

  > **El título dice "Propia + Cedrela" pero la tabla cuenta SOLO las horas de Cedrela.** Los puentes de labor propia como *unidades construidas* se cuentan arriba, en Puentes por Unidad, y no se repiten acá — una hora de retro no es un puente. Verificado contra el `.xlsx`: las 17 OT del servicio son **todas** de Cedrela, ninguna de labor propia. Los dos paneles de puentes **no llevan subtítulo** —se quitaron a pedido del usuario, eran tres renglones de texto sobre una tabla de cuatro filas—, así que esta regla vive acá y en los comentarios de `render.js`, no en pantalla.
  >
  > Cada estado se **despliega** y muestra sus OT (`Fecha · OT | Lote | Horas`), que salen de `D.auditoria_puentes_horas.ots` — el modelo ya lo traía calculado y ningún render lo leía. El filtrado por estado usa `normEstadio()`, exactamente el mismo criterio con el que el modelo armó las filas, así que el detalle nunca puede mostrar más ni menos OT que su fila. Un estado en cero no es clicable. Las OT sin horas cargadas muestran "— sin cargar", nunca `0,00 h`.

  > **El contratista real es `Cedrela S.A`**, sin punto final — verificado contra el `.xlsx`: es el único contratista del archivo cuyo nombre contiene "cedrela" y tiene las 17 OT del servicio. La comparación es **exacta** sobre el texto normalizado con `normHdr()` (tolera mayúsculas, acentos y espacios repetidos), nunca parcial ni fuzzy: `"  CEDRELA  S.A  "` entra, `"CEDRELA S.A."` (con punto) y cualquier otro contratista quedan fuera **y se avisan por consola** — se avisa, nunca se incluye solo.
  >
  > Las horas salen de `Unidades/Dosis` de las líneas en `"Horas"` (`r.esHoras`, la misma marca con que `agruparOTS` calcula `o.horas`), sumando el valor propio de cada línea — una OT con varias líneas no duplica sus horas. El **marcador `0,01` de Albor** (`INFRA_HORAS_MARCADOR_SIN_CARGAR`) no es una duración sino "horas todavía no cargadas": cuenta como **0** y la celda muestra "—" con la aclaración de cuántas OT están así, nunca `0,00 h` (que se leería como "se trabajó y dio cero"). Hoy las 4 OT En Ejecución traen exactamente ese marcador y ninguna fecha real.
- **Gastos**: muestra **un único concepto**, rotulado con `AUDITORIA_GASTO_DESALIJO` (`config.js`) = `"Desalijo Karanda'y / Carandai"` — fuente única de verdad para la etiqueta. "Construccion de Puentes retro excavadora x Hs" y "Desalijo Silo Bolsa" (Servicio real distinto, no menciona karanda/caranda) quedaron **fuera** de esta sección. El filtro (`data.js`) NO compara la frase completa contra los datos (ninguna OT la trae así) ni busca la palabra suelta "desalijo" (eso mezclaba otros trabajos): busca el **concepto puntual** dentro de Servicio/Observación de `consultaOT` — "desalijo" **junto con** "karanda"/"caranda" (normalizado con `normEstadio()`, ya existente: sin acentos/mayúsculas), que cubre las variantes reales de ortografía encontradas (karanda'y, caranda'y, karanday, karandai, karandaý...) sin ampliarse a otro trabajo. Se excluyen además las OT cuyo Servicio ya se cuenta en otra sección de Auditoría (ej. OT 3884, ya contada en "Reparacion de camino"). Verificado contra el `.xlsx`: **26 OT** coinciden (25 Confirmadas), con 99,41 horas, 878,55 litros y US$ 3.793,71 de costo — si en el futuro no hubiera ninguna coincidencia, la sección muestra el estado vacío ("Sin ejecución registrada", 0 en horas/litros/costo) en vez de mostrar otro trabajo.
- **Tabla de ítems** (el resto, sin los de puentes): Especificación, Unidad de Medida, Presupuestado, Horas Ejecutadas, OT Labor Propia, OT Labor Tercero.
- **Metros Presupuestados vs. Avance Ejecutado**: no existe en las OT ningún campo de metraje/longitud real (solo Unidades/Litros/Horas) — se muestra la cantidad de OT confirmadas como **aproximación**, rotulada como tal (nunca como metros reales ni como un % inventado). La columna de % Avance es `N/D` en **todas** las filas y lo va a seguir siendo mientras las OT no traigan metraje: la explicación vive una sola vez en el subtítulo del panel y la celda muestra el `N/D` escueto, en vez de repetir la frase entera cuatro veces. El rótulo **`aprox.`** sí se mantiene por fila — ahí no es repetición, es la advertencia de que ese número son OT contadas y no metros medidos.

## Auditoría de Insumos por Parcela

Segundo sub-módulo de la pestaña Auditoría (`js/data/auditoria.js` → `construirAuditoriaInsumosParcela()`, `renderInsumosParcela()` en `render.js`). Responde, para un lote: qué insumos se aplicaron, cuánto de cada uno, cuánto por hectárea, cuánto costaron y qué OT los originó.

**Fuente única: `consultaOT`**, sus líneas de insumo (`categoria = "Insumo"`) de OT **Confirmadas**. Es la única hoja donde cada línea de insumo ya trae, en columnas propias, la parcela completa (Campo / Lote / Zona / Actividad / Cultivo / Campaña) y las `Has. Reales` del trabajo — no hay que cruzar hojas ni interpretar texto. `consultaInsumos` **no** participa de este módulo.

> El módulo se construyó primero sobre `consultaInsumos` y se cambió a `consultaOT` a pedido del usuario. El cambio redujo el alcance (de 3.328 movimientos de stock a ~500 aplicaciones, de 2.046 insumos a ~35) pero eliminó el agujero de las hectáreas: las líneas sin superficie pasaron de 2.744 (82%) a 4.

**Validaciones hechas contra el dato real** (sobre las líneas confirmadas no combustibles): `Unidades/Dosis` coincide con `Total Aplicado` en todas; `Unidades/Dosis ÷ Has. Reales` coincide **exactamente** con la columna `dosisReales` que ya trae la hoja — o sea que la "cantidad por hectárea" que muestra el módulo es la misma dosis que registra el sistema, no una interpretación nuestra; ninguna OT trae dos valores distintos de `Has. Reales` entre sus líneas de insumo. El costo usa `Unidades/Dosis × Precio Unitario`, la misma fórmula que todo el dashboard, y **cierra al centavo** con los insumos que suma el módulo Servicios (no se usa la columna `costoInsumo` de la hoja, que difiere en ~US$ 886 por redondeos del origen: tener dos costos distintos conviviendo sería peor).

**Sin subtítulos en los paneles, sin fila de KPIs y sin nota de fuente.** Se quitaron a pedido del usuario: las cifras del módulo se leen en los paneles de abajo, que las dan desglosadas —por unidad de medida y por lote— en vez de agregadas en cuatro tarjetas. Los tres paneles —Seguimiento de Receta, Cantidad Utilizada por Unidad de Medida y Resumen por Lote— quedaron solo con su título, y el resumen de receta perdió su línea de pie. Las reglas que decían esos textos (qué hoja alimenta el módulo, las fórmulas de cantidad/costo/hectáreas, de dónde sale la receta, que las unidades nunca se suman entre sí, y que al filtrar por estado de receta los importes de cada lote siguen siendo los del lote completo) están acá y en los comentarios de `construirAuditoriaInsumosParcela` y `renderInsumosParcela`, que es donde sirven.

> Lo que **no** se quitó: el aviso de cobertura de hectáreas (`.ip-aviso`), porque es una alerta condicional y no un texto permanente —hoy no aparece porque las 517 aplicaciones tienen hectáreas—, y la cabecera del desplegable de cada lote, que identifica qué lote se abrió.

**Reglas de alcance** (`ipEsLineaInsumoAuditable()`): fuera COMBUSTIBLES (tiene su propio módulo), fuera `INSUMOS_EXCLUIDOS`, fuera movimientos ganaderos (hoy `consultaOT` no trae ninguno, pero la regla queda explícita), y **solo OT Confirmadas** — las Pendientes/En Ejecución traen el insumo previsto con costo 0 y mezclarlas sería confundir plan con ejecución.

**Actividades excluidas** (`AUDITORIA_INSUMOS_CULTIVOS_EXCLUIDOS`, `config.js`), todas por el mismo motivo: no son cultivo de renta, así que su gasto no entra en el presupuesto de insumos contra el que se audita el módulo. La comparación es **exacta** sobre el texto normalizado con `normHdr()`, nunca parcial.

- **AVENA y COBERTURA**: cultivos de servicio (cobertura de suelo entre zafras), no de renta. Efecto lateral verificado: eran los únicos que hacían aparecer un mismo lote con dos cultivos en la misma campaña (27 lotes: ARROZ+AVENA, MAIZ+COBERTURA, SORGO+COBERTURA), así que al excluirlos **cada lote queda con un solo cultivo por campaña** — por eso el módulo filtra y rotula por **Lote** y no por nombre de parcela.
- **CUIDADOS DE PATIOS SILO y CUIDADOS DE PATIOS VIVIENDA**: no son cultivo de nada, es el mantenimiento del patio del silo y del de la vivienda. Son **4 líneas y US$ 350,65** en 26/27 (herbicidas en los lotes `SILO BOLSAS` y `Patio vivienda Arrozal`), así que el costo del módulo pasa de US$ 144.088,38 a US$ 143.737,73. Efecto lateral verificado: son **exactamente las 4 aplicaciones sin hectáreas reales** del módulo, así que al sacarlas desaparece también el aviso de cobertura de hectáreas — es correcto, un patio no tiene superficie sembrada.

**Hectáreas.** Salen de `Has. Reales` de la propia línea. Las líneas de los servicios de `SERVICIOS_SIN_TRABAJO_EJECUTADO` no aportan superficie: traen `0,01` como **marcador**, no como medida (misma regla que ya aplica la columna "Trabajo Ejecutado" de Servicios). Sin esa exclusión, dividir por 0,01 daba costos por hectárea de decenas de miles de dólares que encabezaban la tabla siendo un artefacto. Verificado: las únicas líneas con `Has. Reales ≤ 0,01` son exactamente las de aplicación con mochila.

**Dos "por hectárea" distintos, rotulados aparte** para que no se lean como el mismo número mal calculado:

- el **KPI** divide por las hectáreas *trabajadas* = suma de las `Has. Reales` de las OT **distintas** (cada OT una sola vez; una misma OT aporta varias líneas de insumo y sumarlas multiplicaría la superficie);
- la **tabla** divide por la superficie del *lote* = **máximo** de las `Has. Reales` de sus OT, no la suma: varias aplicaciones se hacen sobre la misma superficie física, y sumarlas diluiría el costo por hectárea justo en los lotes más trabajados. Columna rotulada "Costo / ha del Lote".

**Qué NO tiene:** no hay comparación contra promedios de otros lotes ni umbrales de desvío inventados. Se retiraron a pedido del usuario, junto con el detalle línea por línea. Quedan los 4 KPIs, "Cantidad Utilizada por Unidad de Medida", el "Seguimiento de Receta" (abajo) y "Resumen por Lote" con su detalle desplegable por insumo — donde sigue estando la trazabilidad hasta la OT y las fechas de aplicación.

**Unidades:** cada unidad de medida se totaliza por separado (litros, kilos y unidades nunca se suman entre sí) y toda cantidad por hectárea se muestra con su unidad (`142,73 Kilos/ha`).

### Seguimiento de receta

Compara la **dosis real por hectárea** (la que ya calculaba y mostraba el módulo) contra la **dosis recomendada** de `data/recetas-insumos-26-27.json`. La lógica vive en `js/data/recetas.js`; `render.js` solo presenta — no hay ninguna fórmula de desvío ahí.

#### Incorporación de presupuestos del 04/11/2026

Se compararon las hojas `INSUMOS` de los tres Excel entregados de SOJA, SORGO y ARROZ con los
226 registros existentes. Se agregaron 12 registros, con archivo, hoja y fila en `origen`:

| Cultivo | Insumo | Dosis por ha |
|---|---|---|
| SOJA | Maxim | 0,075 L |
| SOJA | Chothianex | 0,2 L |
| SORGO | Glifotec Gold (Desecación) | 3 L |
| SORGO | Cibrafertil | 0,15 ton |
| SORGO | Flexim | 0,0028 L |
| SORGO | Zetapex (Pré Emergentes) | 1 kg |
| SORGO | Mind 900 | 0,4 kg |
| SORGO | Clorfenax | 2 L |
| SORGO | Chothianex | 0,2 L |
| SORGO | Utrisha | 0,3 L |
| ARROZ | Virtue | 0,5 L |
| ARROZ | Clothianex | 0,2 L |

Se conservaron las dosis, unidades corregidas y nombres de OT ya documentados. Las altas usan
los nombres comerciales escritos en estas hojas, sin crear equivalencias nuevas por similitud.
`Zetapex` se agrega con la dosis de su fila (1 kg); la entrada anterior `Zetapex 70` conserva
0,14 kg. `Glifotec Gold` de SORGO figura ahora en dos grupos con distintas dosis (3 y 0,4 L):
la búsqueda sin grupo devuelve **Sin receta por ambigüedad**, según la regla existente, en vez
de elegir uno de esos valores. Las hojas de insumos no traen precios; esta incorporación
aporta referencias de dosis para Auditoría de Insumos por Parcela.

**Fuente única de la dosis real.** El valor que se compara es *exactamente* el que imprime la columna "Dosis Real" (`cantidad del insumo en el lote ÷ hectáreas del lote`, calculado una sola vez en `ipInsumosDeParcela()`). No se recalcula por otro camino: la receta **enriquece** los registros, no cambia ninguna cantidad, hectárea ni costo. Verificado con un volcado completo del modelo antes/después: `insumos_parcela` queda byte-idéntico.

**Coincidencia conservadora.** Una comparación incorrecta es peor que un "Sin receta", así que no hay coincidencia aproximada de ningún tipo. El orden es:

1. campaña + cultivo + nombre exacto normalizado contra `receta.insumo`;
2. si no hay, lo mismo contra `receta.descripcion`;
3. si no hay, un **alias declarado a mano** en `RECETAS_INSUMO_ALIAS` (`config.js`).

El alias va último a propósito: así nunca pisa una receta que ya coincide sola. Importa con el dato real — `Potasio KCL 00-00-60` existe tal cual en las recetas de MAIZ y SORGO, y con puntos en las de ARROZ; con este orden cada cultivo usa la suya y el alias solo cubre ARROZ. Hoy hay **quince** alias: dos por separador decimal (`GLIFEX GOLD 60.8` → `60,8`; `Potasio KCL 00-00-60` → `00.00.60`), `BIOSTART Zn FL Root` → `Biostar + Zn` fijando además el **grupo** `TRATAMIENTO DE SEMILLAS`, cuatro verificados uno por uno contra la fila del Excel que los define (`Glifex Full K` → `Glifex Full`, `PowerOil` → `Power Oil`, `TFP 50 FS` → `T.F.P`, `CIAMETOXAN` → `Ciametoxam`), `IOP FULL` → `Iop` **acotado a SOJA**, que es el único cultivo cuyo presupuesto lo llama así — en ARROZ, MAIZ y SORGO la receta ya dice `Iop Full` y cruza sola con su propia dosis, y el alias no debe alcanzarlos. Ese `cultivo` opcional del alias existe justamente para casos como este. El noveno es `Tafir- Oil` → `Tafir Oil`: Albor lo carga con un guion en el medio. El décimo desempata el `GLIFEX GOLD 60.8` de **SORGO**, que el presupuesto trae dos veces con dosis distintas (3 L/ha en DESECACIÓN y 0,4 L/ha en PRÉ EMERGENTES): el alias fija DESECACIÓN, respaldado por el dato — las 14 OT aplican ~3,03 L/ha y sus servicios son «Desecacion imperator» y «Fumigacion Imperator», ambos en Preparación de Suelo.

> **Prioridad entre aliases.** Un alias con `cultivo` declarado gana sobre el genérico del mismo producto, **sin depender del orden** en que estén escritos. Sin esto, el genérico `GLIFEX GOLD 60.8` → `GLIFEX GOLD 60,8` se llevaba también el caso de SORGO y el desempate por grupo nunca llegaba a aplicarse.

### Los insumos cargados con el nombre de las OT

La receta se cargó originalmente con los nombres del **presupuesto**, y `RECETAS_INSUMO_ALIAS`
(`config.js`) traduce el nombre de Albor al del presupuesto cuando difieren. Los 22 registros
agregados el **21/09/2026** —desde las hojas de agosto de ARROZ y SOJA, versión 3— van cargados
directamente con **el nombre que usa la OT**, a pedido del usuario: así cruzan sin necesidad de un
alias, y cada alias que no existe es una regla menos que mantener.

Cada uno sale de una fila concreta del presupuesto, y su nombre se verificó contra
`consultaOT.insumo` / `consultaInsumos.nombre`, no por parecido:

| Cultivo | Presupuesto dice | La OT dice | Dosis |
|---|---|---|---|
| ARROZ | `Glifotec Gold` | `Glifotec Gold` | 3 L (Desecación y Punto de Aguja) |
| ARROZ | `Fulminant top` | `Fulminant Top` | 0,15 L |
| ARROZ | `Thiamex seed` | `Thiamex Seeds GL 5L` | 0,14 L |
| ARROZ | `Promax Arrank` | `ProMax Arrank` | 0,15 L |
| ARROZ | `Cyperex` | `Cyperex 75` | 0,08 L |
| ARROZ | `Vulcano` | `VULCANO PQT` | 2 L |
| SOJA | `glifotec gold` | `Glifotec Gold` | 3 L / 1,8 kg |
| SOJA | `fascinate` | `Fascinate` | 2 L (Desecación y Pré Emergentes) |
| SOJA | `Abono 04.30.10 COFCO` | `Abono 04-30-10 COFCO` | 0,22 ton |
| SOJA | `Vibrance max- Metaflux` | `METAFLUX` | 0,075 L |
| SOJA | `Ampere Duo - Clothiex` | `Ampere Duo`, `Clothiex` | 0,1 L |
| SOJA | `Agriker seed` | `Agriker Seed` | 0,1 L |
| SOJA | `Nitropar aq azos` | `Nitropar Aq Azos` | 0,15 L |
| SOJA | tres variedades nuevas | igual que el presupuesto | 65 / 60 / 60 kg |

Dos excepciones, por falta de nombre de OT:

- **`Vizio`** (SOJA, 0,03 kg) no aparece en ninguna OT: su única huella en el dato es un movimiento
  de stock, `VIZIO - SAFLUFENACIL`. Se cargó con el nombre del presupuesto.
- **`Power Oil`** (SOJA, 2 L): Albor lo escribe `PowerOil` en 12 OT, y el alias `PowerOil → Power
  Oil` ya existía. Se cargó con el nombre del alias para no duplicar la regla.

**`Iop` pasó a llamarse `Iop Full`** en la receta de SOJA, y con eso se quitó el alias
`IOP FULL → Iop`: el presupuesto de agosto ya lo escribe igual que Albor.

Efecto sobre los 1.247 movimientos de insumo con hectáreas:

| Estado | Antes | Después |
|---|---|---|
| Sin receta | 225 | **21** |
| Bajo receta | 769 | **929** |
| Dentro de tolerancia | 180 | 194 |
| Sobre receta | 67 | **97** |
| Según receta | 6 | 6 |
| Unidad no comparable | 0 | **0** |

> Esa última fila vale para septiembre de 2026. Hoy son **6 insumos**: donde Albor y el presupuesto
> no usan la misma unidad no se compara nada a propósito, y la celda muestra las dos unidades en vez
> de una dosis (ver *Las unidades que no coinciden*).

#### Las unidades que no coinciden: la unidad es la de Albor, y la dosis no se usa

> **Criterio vigente, del 25/11/2026.** Cuando el presupuesto y Albor no coinciden en la unidad:
> *«respetar la unidad de Albor, y si en el presupuesto está en otra unidad de medida no usar la
> dosis y mostrar: en Albor tal unidad, en el presupuesto tal»*.
>
> Las dos mitades importan. **La unidad buena es la de Albor** —queda en el campo `unidad` de la
> receta, y es la que el panel nombra primero—. Pero **la dosis de esa fila del presupuesto está
> escrita para la otra unidad**, así que no se sabe si ese número es el de este producto: no se usa,
> y el insumo queda en *Unidad no comparable*. Comparar igual sería inventar un desvío.
>
> El `Zupressor` es el ejemplo que lo motivó. Su fila del presupuesto es
> `Maxirice - Zupressor - Redex`, a 0,12 **kgs**, y Albor carga `Maxirice` y `Redex` en Kilos pero
> `Zupressor` en Litros. Leer ese 0,12 como litros daba **+49,66 %** — un número que no mide nada si
> esos tres nombres no son el mismo producto. Ahora la celda dice `Albor: Litros / presupuesto: kg`
> y punto.

Las **139 filas** de las cuatro hojas `INSUMOS` del presupuesto 26/27 están cargadas, y el cotejo
fila por fila contra los cuatro `.xlsx` (ARROZ, SOJA, SORGO, MAIZ, versiones de agosto de 2026) dio
que **ninguna dosis difiere y ninguna fila quedó sin cargar**. Toda la discrepancia es de unidad, y
hoy son **6 registros**:

| Cultivo | Insumo | Albor | Presupuesto | Movimientos en Albor |
|---|---|---|---|---|
| ARROZ | `Cyperex 75` | **Kilos** | lts | Kilos ×105 |
| ARROZ | `VULCANO PQT` | **Kilos** | lts | Kilos ×13 |
| ARROZ | `Zupressor` | **Litros** | kgs | Litros ×69 |
| ARROZ | `Sniper` | **Litros** | kgs | Litros ×82 |
| SOJA | `Sniper` | **Litros** | kgs | Litros ×24 |
| MAIZ | `UTRISHA N` | **Kilos** | lts | Kilos ×1 |

La dosis de esas seis filas del presupuesto (0,08 · 2 · 0,12 · 0,21 · 0,3 · 0,3) **no se usa**. Queda
guardada en el JSON, pero ninguna comparación la toca.

**La regla es "la unidad que Albor usa de verdad", no "la unidad de cualquier movimiento".** Hay
tres casos donde parecía haber choque y no lo hay:

- **`Fyn` y los dos `Pyrazosulfuron`** no tienen **ni un** movimiento en la campaña. Sin carga en
  Albor no hay unidad que respetar, así que quedan como los trae el presupuesto (decisión del
  usuario). Si mañana se cargan con otra unidad, el aviso lo va a marcar solo.
- **`Zupressor` en SORGO** tampoco tiene movimientos: solo aparece en ARROZ. Queda en kg.
- **`RHINO` en MAIZ** se carga en **Kilos ×8 y Litros ×1**. Ahí el presupuesto (kgs) ya estaba bien
  y el que está mal es ese movimiento suelto, así que la receta **no** se tocó: los 8 movimientos en
  kilos comparan normalmente y solo el noveno queda marcado *Unidad no comparable* — que es
  exactamente lo que hay que ver.

**Lo que el choque deja a la vista.** La misma fila del presupuesto aparece en Albor con dos
unidades distintas según el nombre comercial:

| Fila del presupuesto | En Albor |
|---|---|
| `Fyn - Vulcano PQT - EXOCET 25 FLOW` · Quinclorac 25% SC · **2 lts** | `EXOCET 25 FLOW` **Litros** ×79 · `VULCANO PQT` **Kilos** ×13 |
| `Maxirice - Zupressor - Redex` · Imazapic+Imazapir WG · **0,12 kgs** | `Maxirice` **Kilos** ×5 · `Redex` **Kilos** ×85 · `Zupressor` **Litros** ×69 |

Si las unidades de Albor son correctas, entonces lo que está mal en el presupuesto **no es la unidad
sino la agrupación**: esos nombres comerciales no son el mismo producto y el Excel los juntó en una
fila sola. El dato lo respalda — `VULCANO PQT` da **0,06 kg/ha contra 2,00** (−97 %), que no es un
desvío de aplicación sino la dosis de otro producto. Conviene revisar esa fila del presupuesto.

Lo mismo pasa con `Sniper`, donde el presupuesto se contradice solo: lo pone en **kg** para ARROZ y
SOJA y en **L** para MAIZ y SORGO, mientras Albor lo carga en Litros en los 115 movimientos de los
tres cultivos.

**Cómo se ve.** En el detalle del lote, donde iría la dosis de receta la celda muestra las dos
unidades, una debajo de la otra:

```
Albor: Litros
presupuesto: kg
```

El Desvío queda en `—`, el estado es *Unidad no comparable*, y el tooltip lo explica: *«En Albor
este insumo se carga en Litros y el presupuesto lo trae en kg/ha. La unidad buena es la de Albor,
pero la dosis del presupuesto está escrita para la otra unidad, así que no se usa…»*. Arriba, junto
a las tarjetas del seguimiento de receta, un aviso ámbar junta los 6 casos —
`SNIPER 40% SG — Albor Litros, presupuesto kg`— para no tener que abrir lote por lote.

Son **~186 movimientos** que quedan sin desvío a propósito. Es el costo de no inventar un número: la
cantidad aplicada, el costo y la dosis real por hectárea se siguen viendo enteros, lo único que falta
es contra qué compararlos, y eso se arregla corrigiendo el Excel.

<details>
<summary>Cómo era antes (21/09/2026), para entender los commits viejos</summary>

El presupuesto de ARROZ ponía dos productos en **litros** y Albor los carga en **kilos**. Como los
dos son formulaciones sólidas, se consideró que el kilo de Albor era el correcto y **se corrigió la
receta a kg**, con lo que «unidad no comparable» volvía a cero:

| Producto | Real | Receta | Desvío |
|---|---|---|---|
| `Cyperex 75` | 0,069 kg/ha (34,70 kg sobre 500,87 ha) | 0,08 kg | **−13,4 %** |
| `VULCANO PQT` | 0,593 kg/ha (26,00 kg sobre 43,87 ha) | 2 kg | **−70,4 %** |

El cambio se aplicaba a **los dos nombres de cada producto**, no solo al que Albor usa hoy:
`Cyperex 75` y `Pyrazosulfuron` (sus dos grupos), `VULCANO PQT` y `Fyn`. Si mañana la OT viene
cargada con el otro nombre, la receta ya está en la unidad correcta.

El detalle por lote no es uniforme: de los 25 movimientos de `Cyperex 75` en ARROZ, 20 quedan bajo
receta, 3 dentro de tolerancia y 2 sobre receta, con dosis de 0,044 a 0,087 kg/ha contra un plan de
0,08. El movimiento restante es de `PARCELA ARROZ`, que no tiene receta propia.

El `Cyperex` del presupuesto aparece en **dos grupos con dosis distintas** —0,21 en HERBICIDAS
PUNTO DE AGUJA y 0,08 en PÓS EMERGENTES—, lo que dejaría la fila en «Sin receta» por ambigüedad (ver
`resolverCandidatasReceta`). Se cargó **solo la de PÓS EMERGENTES** porque es la que el dato
respalda: las 33 líneas de Cyperex 75 de la campaña son todas del estadio **Cuidados**, a 0,055–0,070
kg/ha, y ninguna es una aplicación de punto de aguja.

#### Tres productos más, y una dosis que el Excel no dice

Las hojas que el usuario volvió a pasar el **21/09/2026** traen tres nombres comerciales que la
versión anterior no tenía. Los tres aparecen compartiendo fila con un producto ya cargado, que es
cómo el presupuesto anota las marcas alternativas:

| Cultivo | Fila del presupuesto | Nombre nuevo | La OT dice | Dosis |
|---|---|---|---|---|
| ARROZ | `Maxirice - Zupressor` | Zupressor | `Zupressor` | 0,12 **L** (ver abajo) |
| SOJA | `Nodu Soja - Brady + - Aq BPR Max` | Brady + | `+Brady` | 0,5 L |
| SOJA | `Nodu Soja - Brady + - Aq BPR Max` | Aq BPR Max | `AQ BPR MAX` | **0,15 L** |

**`AQ BPR MAX` no lleva la dosis de su fila.** El Excel dice 0,5 L/ha porque ésa es la del Nodu
Soja, que encabeza la fila. El producto es **stock que sobró de antes y se está usando ahora a
0,150 L/ha** (dato del usuario). Se cargó con esa dosis, no con la de la fila: el presupuesto acierta
en el nombre y se equivoca en el número, y acá manda el número real.

Con eso los dos inoculantes pasan a comparar, y dan cosas distintas:

```
AQ BPR MAX   12 movimientos de SOJA · Siembra · 0,184 L/ha  vs 0,150  =  +22,8%   Sobre receta
+Brady       12 movimientos de SOJA · Siembra · 0,344 L/ha  vs 0,500  =  -31,2%   Bajo receta
```

**`Zupressor` no se compara: Albor lo carga en litros y el presupuesto lo trae en kilos.** La fila
`Maxirice - Zupressor - Redex` está en **kgs** y Albor carga `Zupressor` en **Litros** en sus 69
movimientos, mientras `Maxirice` (×5) y `Redex` (×85) sí van en Kilos. La unidad buena es la de
Albor, pero el `0,12` de esa fila está escrito para kilos y muy probablemente sea la dosis de los
otros dos nombres, así que no se usa (ver *Las unidades que no coinciden*).

Para dimensionar lo que se deja de ver: la dosis real es **0,18 a 0,28 L/ha** en los lotes 135, 137,
138, 139, 140, 142 y `.95B`, y es notablemente consistente —no es una carga errática—. Si se
confirma cuál es la dosis presupuestada del `Zupressor`, se carga como dosis declarada con su campo
`origen` (igual que el Triclon de SORGO) y esos 69 movimientos vuelven a compararse.

#### Una dosis que no viene del presupuesto: Triclon en SORGO

La hoja de SORGO **no presupuesta Triclon**, así que sus 12 movimientos quedaban en «Sin receta». El
usuario declaró la dosis —**1 L/ha**— y el dato la confirma de forma llamativa: los 12 movimientos
van de **1,047 a 1,054 L/ha**, un rango de 7 milésimas. Se cargó con esa dosis, y el registro lleva
un campo `origen` que dice de dónde salió, para que nadie la confunda con una línea del presupuesto:

```json
{ "cultivo": "SORGO", "grupo": "HERBICIDAS PÓS EMERGENTES", "insumo": "Triclon",
  "dosisHa": 1, "unidad": "L",
  "origen": "dosis declarada por el usuario · no presupuestado en la hoja de SORGO" }
```

`origen` es un campo informativo: `construirIndiceRecetas` arma cada fila con los campos que conoce,
así que un campo extra en el JSON no participa de ninguna comparación.

Con la dosis puesta, los 12 movimientos quedan **justo en el borde de la tolerancia**: 1,051 L/ha
contra 1,000 es **+5,1 %**, y la tolerancia de la campaña es +5 %. Por eso el panel los parte en
**7 sobre receta y 5 dentro de tolerancia** en vez de dar un veredicto único. No es una
inconsistencia del cálculo: es lo que pasa cuando el consumo real cae sobre el umbral.

Ojo con no confundirlo con el **Triclon de ARROZ**, que sí está presupuestado (0,5 L/ha, fila
`Triclon y Morfeu`) y se aplica muy distinto: 39 movimientos con una mediana de 0,300 L/ha y un
rango de 0,085 a 1,042. Son dos cultivos con dos dosis y dos comportamientos.

El otro caso de dosis declarada es **`CLETOGROP` en ARROZ**: un insumo de SOJA que quedó en arroz al
cambiarse el tipo de cultivo del lote. Es un solo movimiento —la OT 3557, lote `.16`, 27 L sobre
27,67 ha— y se cargó a **1 L/ha**, la misma dosis que la entrada de SOJA, con lo que da **−2,4 %**.

**Qué va en `descripcion` y qué en `origen`.** `descripcion` es la **molécula**, siempre: acá
`Cletodim 24%`, igual que la entrada de SOJA y que todas las demás del archivo (`Bentazona 60%`,
`Triclopyr 48%`, `Quinclorac 25% SC`…). No es un campo de notas — `construirIndiceRecetas` lo usa
como clave del índice `porDescripcion`, que es el segundo camino por el que una OT encuentra su
receta cuando el nombre comercial no coincide. Meterle una explicación ahí rompería ese cruce. La
historia del registro va en `origen`, que no participa de ninguna comparación.

#### PARCELA ARROZ usa el presupuesto de ARROZ

`PARCELA ARROZ` es el mismo cultivo en una parcela de ensayo y no tiene hoja de presupuesto propia,
así que sus insumos quedaban en «Sin receta». Desde el 21/09/2026 una equivalencia de
`RECETAS_EQUIVALENCIAS` lo manda a la receta de ARROZ, a pedido del usuario — el mismo mecanismo con
que la zafriña de maíz usa la hoja de MAIZ.

Son 4 movimientos de una sola OT, la **5056**, sobre 4,50 ha, y sus cuatro insumos ya estaban en la
receta de ARROZ:

```
Glifotec Gold             3,333 L/ha   vs 3,00    =  +11,1%   Sobre receta
Conductor Clomazone 48%   0,333 L/ha   vs 0,50    =  -33,3%   Bajo receta
Cyperex 75                0,044 kg/ha  vs 0,08    =  -44,4%   Bajo receta
Garant                    0,044 L/ha   vs 0,35    =  -87,3%   Bajo receta
```

Es la misma OT 5056 cuya observación dice *"Sobrepase con 3% a más de la aplicación de la fecha
08/09. Por motivo de monte alrededor de ciertas parcelas a aplicar"* — coherente con el +11,1 % del
Glifotec.

La equivalencia va **acotada a la campaña 26/27**, la única en que aparece este cultivo, con el mismo
criterio conservador que el resto de la tabla: nunca se amplía a una campaña o cultivo que no se
verificó contra el dato.

### Equivalencias de campaña y cultivo

`RECETAS_EQUIVALENCIAS` (`config.js`) declara qué combinación de campaña y cultivo debe usar las recetas de otra. Hoy tiene dos entradas, ambas para la **zafriña de maíz**: en Albor se registra bajo la campaña `26` (Zafriña26) y con dos rótulos de cultivo (`MAIZ` y `MAIZ ZAFRIÑA`), pero no tiene presupuesto propio — se siembra con la misma fórmula de la hoja de MAIZ 26/27, **salvo la semilla**.

Es explícito y acotado a esas dos combinaciones: sin una entrada declarada, una campaña nunca usa las recetas de otra. La **semilla no se aliasa a propósito**: al ser el único insumo que cambia entre la campaña y la zafriña, queda en «Sin receta» en vez de compararse contra la de la 26/27.

Los cinco alias por fórmula de la zafriña (`Abono 04-30-10 COFCO`, `Kalium`, `METOMIL`, `SNIPER 40% SG`, `Urea 46-00-00`) se verificaron contra la columna Discripción del presupuesto —que es la fórmula—, no contra el parecido del nombre. Sobre la urea: el presupuesto la carga como `45.00.00` y Albor como `46-00-00`; es el mismo fertilizante (la urea es 46% de N) y la dosis real de 150,23 kg/ha coincide con los 0,15 ton/ha presupuestados.

> **El presupuesto de MAIZ se fusionó, no se reemplazó.** La hoja recibida trae la columna «Nombre Comercial» vacía en casi todas las filas, solo con el principio activo. Reemplazar el bloque habría borrado 14 nombres comerciales que ya estaban en el JSON y que son justamente los que cruzan con Albor (`Brivo`, `Alfamex`, `Rhino`, `Sniper`, `Tefluquit`…). El merge conserva todo lo anterior, agrega lo nuevo, y aborta si detecta una pérdida o un cambio de dosis.

**Recetas ambiguas.** El JSON trae el mismo producto en más de un grupo dentro del mismo cultivo. Si todas esas filas dicen la misma dosis y unidad (ARROZ `GLIFEX GOLD 60,8`: 3 L/ha en dos grupos) la receta es utilizable. Si difieren (ARROZ `Pyrazosulfuron` 0,21 vs 0,08 L/ha; ARROZ `Metomax` 0,1 kg vs 0,14 L; SORGO `Glifex gold 60,8` 3 vs 0,4 L/ha) **no se elige ninguna**: la fila queda "Sin receta" con el motivo en el tooltip. Un alias puede desempatar declarando el grupo.

**Unidades.** Solo se unifican equivalencias evidentes de la misma magnitud: `kg/kgs/Kilo(s)/Kilogramo(s)` → kg, `L/lt/lts/Litro(s)` → L, `ton/tn/Tonelada(s)` → ton. La **única conversión** permitida es `1 ton = 1000 kg` (el presupuesto carga los fertilizantes en toneladas por hectárea y las OT los descargan en kilos). Nunca se convierte entre masa y volumen ni desde/hacia `BLS`: en ese caso el estado es "Unidad no comparable" y no se calcula porcentaje. La dosis de receta se imprime con la **misma unidad que la dosis real de la fila**, para que una fila no alterne `Kilos/ha` con `kg/ha`.

**Estados.** El único juicio de valor es la **tolerancia de negocio**: `RECETA_TOLERANCIA_PCT` (`config.js`), hoy **5%**, general para todos los cultivos e insumos — cambiarla es editar esa única línea. Es **asimétrica**: solo absorbe los desvíos **hacia arriba**. Aplicar de menos queda siempre como "Bajo receta" aunque sea por poco —que el producto no haya llegado a la parcela es un hallazgo de auditoría—, mientras que pasarse hasta un 5% es variación operativa. Fuera de eso el dashboard no declara nada "correcto" ni "incorrecto": dice de qué lado quedó y cuánto.

| Estado | Cuándo |
| --- | --- |
| Sobre receta | dosis real > receta en más de la tolerancia |
| Bajo receta | dosis real < receta, **por cualquier margen** |
| Dentro de tolerancia | se aplicó de más, sin pasar de `RECETA_TOLERANCIA_PCT` (el límite exacto entra: se compara con el mismo margen de punto flotante que "Según receta", porque un +5% justo da 5,000000000000004 al dividir) |
| Según receta | iguales, con comparación numérica relativa (`RECETA_EPSILON_RELATIVO` = 1e-9, margen de punto flotante — **nunca** el valor redondeado que se muestra). Se evalúa **antes** que la tolerancia, para que "dio justo" no quede absorbido por "dio distinto pero aceptable" |
| Sin receta | no hay receta inequívoca (sin coincidencia, ambigua, o JSON no disponible) |
| Unidad no comparable | hay receta y el producto coincide, pero las unidades no son de la misma magnitud (o la receta no trae unidad) |

**Resumen y filtro.** Arriba de la tabla hay contadores por estado que reaccionan a los filtros del módulo. Se muestran **cuatro de los siete**: Con receta, Sobre receta, Dentro de tolerancia y Sin receta. **Bajo receta**, **Según receta** y **Unidad no comparable** se quitaron del resumen a pedido del usuario — los tres siguen calculándose, siguen marcándose por fila en el Resumen por Lote y siguen disponibles en el filtro Estado de Receta: lo que se quitó son sus tarjetas, no el dato.

> **Ojo al leer el resumen: las tarjetas visibles ya no suman «Con receta».** Ese contador sigue siendo la cantidad de insumos que se pudieron comparar, o sea los cuatro estados comparables (Sobre + Bajo + Dentro de tolerancia + Según), y dos de ellos ya no se ven. Se deja así a propósito: recortarlo para que cierre con lo que está en pantalla haría que el número dijera otra cosa.

**Resumen y filtro (cont.).** El filtro **Estado de Receta** se aplica *después* de agrupar, no sobre las líneas de `consultaOT`: el estado no es un dato de la línea sino el resultado de comparar la dosis del conjunto, así que filtrar líneas cambiaría esas mismas sumas y el estado se volvería circular. Acota qué lotes e insumos se listan; los importes de cada lote siguen siendo los del lote completo (el sub-título lo aclara cuando el filtro está activo). Los contadores se excluyen a sí mismos del recorte, igual que el resto de los filtros del módulo.

**Cobertura actual** — campaña 26/27 (445 insumos por lote): **412 con receta** — 58 sobre, 258 bajo, 92 dentro de tolerancia, 4 según — y **33 sin receta**. Por cultivo: SOJA y MAIZ ninguna sin receta, ARROZ 5, SORGO 24. Lo que falta ya no es cuestión de nombres, son productos que **no figuran en el presupuesto de ese cultivo**: `Triclon` en SORGO (sí está en el de ARROZ, pero nunca se aplica la receta de otro cultivo; `SPECTRO` estaba en la misma situación hasta que el usuario lo cargó al presupuesto de SORGO con 0,005 kg/ha, la misma dosis que ARROZ), `CLETOGROP` y `Snow Zero` en ARROZ, y los cuatro de mantenimiento de patios, que no son cultivos y nunca van a tener receta.

En la **zafriña 26** (33 insumos por lote): **20 con receta y 13 sin receta**. Lo que falta es la semilla —excluida a propósito— y seis productos que no figuran en el presupuesto de MAIZ con ninguna fórmula: `Eficiente 97 DF`, `BICARB ULTRA`, `Acefato Tafirel`, `Tiodicarb Tafirel`, `AZOXCY TOP` y `Tebuconazole SOMAX 43%`. Para comparar más hay que **agregar alias a mano**, nunca ampliar la coincidencia por parecido.

**Si el JSON falla:** el dashboard carga igual, la dosis real, las cantidades y los costos se muestran igual, y el panel de seguimiento avisa que no está disponible.

## Auditoría de Siembra por Parcela

Tercer sub-módulo de la pestaña Auditoría (`js/data/auditoria.js` → `construirAuditoriaSiembra()`, `renderAuditoriaSiembra()` en `render.js`). Es una auditoría **de carga**, no un indicador de gestión: dice qué hay que corregir en Albor. **No alimenta el avance, ni los costos, ni ningún KPI del dashboard.**

Cruza dos fuentes que declaran la misma superficie sembrada y que hoy no coinciden:

| Columna | De dónde sale |
|---|---|
| **Plan** | `consultaCultivos.hectareas` — la superficie de la parcela. |
| **Sembrado (OT)** | Las OT de siembra **confirmadas** de `consultaOT`. Misma fuente con que el Resumen Ejecutivo calcula el avance. |
| **Declarado (parcela)** | `consultaCultivos.hectareasSembradas`. **Ningún otro archivo del dashboard lee este campo** — entra al modelo únicamente para esta auditoría. |

### Qué OT cuentan como siembra

Los mismos criterios que el avance del Resumen Ejecutivo, para no inventar un segundo número:

- Estadio `Siembra`, **excluyendo** `SIEMBRA_SERVICIOS_NO_SIEMBRA` (tratamiento de semillas, que no es sembrar).
- **Excluyendo también** `SIEMBRA_SERVICIOS_RESIEMBRA` — la resiembra se muestra pero no suma superficie (ver más abajo).
- Modalidad `hectareas` (`modalidadLaborOT`): las labores medidas en Horas — hoy "Pasada retro excavadora x Hs" — aparecen en el estadio Siembra pero **no acreditan superficie**.
- Solo **Confirmadas** para la superficie. Las OT de siembra abiertas se cuentan aparte y se muestran en la fila, porque son la otra explicación posible de una diferencia.

> **La superficie sale de `Unidades/Dosis`, NO de `Has. Reales`.** Es la diferencia entre medir bien y medir mal. En una siembra parcial, `Has. Reales` trae la superficie de **la parcela entera** mientras `Unidades/Dosis` trae lo que esa OT realmente sembró. Ejemplo real, lote 203: la OT 4781 declara `Has. Reales` 85,75 (todo el lote) pero `Unidades/Dosis` 1,77 — sembró 1,77 ha, no 85,75. Usar `Has. Reales` daba 5 falsos positivos.

La superficie sembrada del lote es la **suma de las labores de siembra** (las que acreditan superficie), capada al plan. Se suman, no se toma el máximo: cuando un lote tiene dos labores de siembra son dos siembras **parciales y complementarias**, no dos pasadas sobre la misma superficie. Verificado contra el `.xlsx`: en las 28 parcelas sembradas la suma de `Unidades/Dosis` **no supera el plan en ninguna**, y en los lotes terminados da exactamente el plan (lote 203: 83,98 + 1,77 = 85,75).

### La resiembra no suma superficie

Resembrar es volver a sembrar superficie **que ya estaba sembrada**: el lote no crece. Sumarla daba totales físicamente imposibles — el 35A llegaba a 100,60 ha sobre un plan de 50,30 — y el cap al plan lo tapaba, dejando la fila en un empate aparente.

Las labores de resiembra (`SIEMBRA_SERVICIOS_RESIEMBRA` en `config.js`, hoy el prefijo `resiembra`, que cubre "RESiembra" y "RESiembra s/implemento") van a su propio grupo: **se muestran pero no entran en `sembradas`**, ni en los totales, ni en ningún diagnóstico. Tampoco cuentan para `n_labores`, así que ya no disparan el cartel "sembrado en 2 etapas" — resembrar no es sembrar en dos etapas. En pantalla aparecen en la columna *Labores de siembra*, en gris y con la leyenda "no suma superficie", y en el desplegable como un bloque propio con sus OT.

Son 7 lotes en la 26/27, **todos de arroz**, y en los 7 la resiembra es justamente lo que empujaba el total por encima del plan:

| Lote | Plan | Siembra | Resiembra | Declarado (parcela) |
|---|---|---|---|---|
| 35A | 50,30 | 50,30 | 50,30 | 100,60 |
| 37A | 45,83 | 45,83 | 45,83 | 91,66 |
| 35B | 43,64 | 43,64 | 43,64 | 87,28 |
| 37B | 56,24 | 48,57 | 48,57 | 97,14 |
| 31A | 52,94 | 50,39 | 3,70 | 54,09 |
| 31B | 47,00 | 47,00 | 1,80 | 48,80 |
| 205C | 18,43 | 9,56 | 3,00 | 12,56 |

`hectareasSembradas` **también la suma**, y eso no se puede cambiar desde acá: es un campo de Albor. Por eso los 6 primeros siguen marcados *Supera la parcela* — el diagnóstico es correcto y se corrige en Albor. El 205C pasó de *Siembra de menos* a *Parcela declara de más* **+3,00 ha**, que son exactamente las de su resiembra: antes el desvío quedaba oculto porque las dos fuentes sumaban igual.

Verificado en la fila cruda de `consultaCultivos`: la parcela `LA TERESA .35A ARROZ 26/27` (idCultivo 1410) trae `hectareas: 50,3` y `hectareasSembradas: 100,6`, con `fechaUltimaActualizacion` del 04/11/2026 — días después de la resiembra del 31/10. En **los 7 lotes** la cuenta cierra al centavo: `declaradas = siembra + resiembra`.

Por eso la celda **Declarado (parcela)** lleva debajo, en gris, *«incluye 50,30 de resiembra»*. Un lote que declara el doble de su superficie parece un error de lectura del tablero, y la aclaración evita tener que abrir la fila para entender de dónde sale. La nota **solo aparece cuando la cuenta cierra** (`|declaradas − (siembra + resiembra)| ≤ 0,02`): si no cierra, la diferencia no es solo la resiembra y decirlo sería inventar.

> **El avance del Resumen Ejecutivo no usa esta exclusión** y no hay que agregarsela sin mirar: allá la resiembra ya está contemplada por el divisor de labores por lote (`divisores`), que reparte las hectáreas entre las labores del estadio. En el 35A el divisor 2 deja 25,15 + 25,15 = 50,30, o sea el 100% del lote, que es lo correcto.

### Parcelas con preparación de suelo y sin siembra

Una parcela que no declara siembra y no tiene ninguna OT de siembra **se caía del panel entera**, aunque se hubiera trabajado el suelo. Son hoy **19 lotes de arroz y 513,83 ha de plan** — el `.11B` con seis labores confirmadas, el `.3A` con cinco, la última del 12/10/2026 — y no había dónde ver que el suelo estaba listo y la siembra no había entrado. En plena campaña es justo lo que hay que mirar.

Ahora entran con estado propio, **`sin_sembrar`** (chip gris *Sin sembrar*), al final de la tabla. **No cuentan como desvío**: no hay dos fuentes que comparar, hay una etapa que todavía no empezó. Las columnas Sembrado, Declarado y Diferencia van en guion —no en `0,00`, que se leería como "las dos fuentes coinciden en cero"— y la columna de labores dice qué sí hay (`6 labor(es) de preparación · 6 OT`). El desplegable muestra la preparación completa en su columna derecha.

Sin un estado propio caían en `siembra_menos` por la regla 6 del clasificador, que es cierto pero contesta otra cosa: diría que el lote está a medio sembrar cuando no se sembró nada, y con el plan entero como hectáreas faltantes se mezclarían con los 13 que sí están a medio terminar.

**Dos exclusiones, para no decir que falta algo que no falta:**

- **Las coberturas.** `AVENA` y `COBERTURA` figuran en el plan con su superficie y tienen labores confirmadas (la desecación, que es preparación de suelo), pero en la 26/27 **no existe ni una sola OT de estadio Siembra** para ellas: no se cargan como siembra. Marcarlas "sin sembrar" sumaría 25 filas que nunca van a tener siembra. El criterio sale del dato, no de una lista fija (`cultivosConSiembra`): si mañana empiezan a cargar la siembra de un cultivo nuevo, entra solo.
- **Las parcelas sin plan** (`plan = 0`): las operativas y de ensayo, como `PARCELA SOJA`. Sin plan no hay superficie que sembrar.

Los KPIs separan las dos poblaciones: *Parcelas auditadas* **176** con el pie «157 con siembra · 19 solo con preparación», y *Coinciden* **135** con «de las 157 con siembra». Sin esos pies, "176 auditadas / 135 coinciden" invita a leer 41 problemas cuando son 22.

> **Los totales del subtítulo siguen siendo los de las parcelas con siembra** (`conSiembra`), no los de las 176. Meter las 19 ahí cambiaría el significado de «plan» —pasaría a incluir parcelas que nadie sembró todavía— y el número dejaría de ser comparable con el de la subida anterior.

### El desplegable de la parcela, en dos columnas

Clic en una fila y el detalle se abre **en dos columnas**: a la izquierda la **siembra** del lote (la siembra propiamente dicha, la resiembra y las OT sin confirmar), a la derecha la **preparación de suelo**. Izquierda es lo que la fila audita; derecha es el contexto con que se lee esa fila — si el suelo se preparó entero y la siembra no llegó, falta sembrar; si la preparación tampoco cubrió el lote, el atraso viene de antes.

Antes iba todo apilado y un lote con siete labores de preparación empujaba la siembra fuera de la pantalla, justo cuando lo que hay que hacer es compararlas. Lado a lado el desplegable mide **la mitad de alto** (el 35A pasó de ~500 px a 260).

No se puede hacer con las filas `<tr class="det">` de siempre: dos listas de distinto largo no entran en una sola grilla de filas sin dejar huecos o inventar correspondencias entre renglones que no tienen nada que ver. Así que el detalle es **una** fila con un `<td colspan="8">` y adentro una grilla CSS de dos columnas, cada una con su propia tablita (`.sb-det-grid` en `auditoria.css`). Debajo de 900 px cae sola a una columna y queda el apilado de siempre. Cada columna dice *«Sin OT de siembra cargadas»* / *«Sin labores de preparación de suelo cargadas»* en vez de quedar en blanco — hoy pasa en el `.74A` de maíz.

> **La fila abierta se identifica por `CULTIVO|LOTE`, no por el lote solo.** 29 lotes de la 26/27 llevan dos cultivos a la vez; con el lote como clave, un clic en el `.74A` abría **los dos** detalles —el de sorgo y el de maíz— a la vez. Es la misma clave con que el modelo indexa las parcelas.

### Por qué el campo de la parcela queda mal

Cuando un lote se siembra en dos etapas con labores distintas ("Siembra" y "Siembra de arroz s/ implemento"), `hectareasSembradas` cuenta el lote completo **y encima le suma las hectáreas de una de las dos OT**, con lo que supera las hectáreas de la propia parcela — algo físicamente imposible.

La correlación es exacta contra el dato real, en las dos direcciones:

- Las 9 parcelas cuyo `hectareasSembradas` supera su plan son, una por una, las 9 que se sembraron en dos etapas. Ninguna otra parcela las tiene y ninguna otra tiene el problema.
- En las 9, el **exceso** (`hectareasSembradas` − plan) coincide **al centésimo** con las `Unidades/Dosis` de la OT cuyo Servicio es **"Siembra"** (no "Siembra de arroz s/ implemento").

El **exceso** de la tabla es `hectareasSembradas` − **plan** (no − sembrado): es lo que la parcela declara de más sobre su propia superficie.

| Lote | Plan | Sembrado (OT) | Declarado | Exceso s/ plan | OT "Siembra" | OT "s/ implemento" | ¿Lote terminado? |
|---|--:|--:|--:|--:|---|---|---|
| 203 | 85,75 | 85,75 | 169,73 | +83,98 | **4608** (83,98 ha) | 4781 (1,77 ha) | sí |
| 204 | 78,18 | 78,18 | 151,51 | +73,33 | **4655** (73,33 ha) | 4777 (4,85 ha) | sí |
| 205A | 71,72 | 71,72 | 141,62 | +69,90 | **4684** (69,90 ha) | 4783 (1,82 ha) | sí |
| 154 | 29,27 | 29,27 | 52,81 | +23,54 | **4760** (23,54 ha) | 4780 (5,73 ha) | sí |
| 206 | 51,15 | 51,15 | 66,08 | +14,93 | **4670** (14,93 ha) | 4779 (36,22 ha) | sí |
| 216 | 19,95 | 19,95 | 33,83 | +13,88 | **4696** (13,88 ha) | 4778 (6,07 ha) | sí |
| 211 | 32,80 | 30,81 | 45,82 | +13,02 | **4776** (13,02 ha) | 4729 (17,79 ha) | **no**, faltan 1,99 ha |
| 205D | 17,78 | 11,94 | 23,44 | +5,66 | **4689** (5,66 ha) | 4782 (6,28 ha) | **no**, faltan 5,84 ha |
| 208 | 28,55 | 10,33 | 29,98 | +1,43 | **4775** (1,43 ha) | 4704 (8,90 ha) | **no**, faltan 18,22 ha |

Las 18 OT son de Agro Continental S.A. y todas tienen fecha real 31/08/2026. Las nueve "s/ implemento" salvo dos (4704 y 4729) forman el bloque consecutivo **4775–4783**, una por lote, cargado de una sola vez.

Las nueve se parten en dos grupos, y el segundo es peor:

- **Seis lotes terminados** (203, 204, 205A, 154, 206, 216): las dos OT suman exactamente el plan, y la parcela declara *plan + la OT "Siembra"*. Es un error de suma limpio.
- **Tres lotes sin terminar** (211, 205D, 208): declaran más que su propio plan **sin haber terminado de sembrar**. El caso extremo es el **208**, que lleva 10,33 de 28,55 ha sembradas (36 %) y declara 29,98 — casi el triple de lo real.

El avance del Resumen Ejecutivo no cae en este problema porque capa cada labor al plan del lote y promedia por estadio (ver `construirCultivos` en `js/data/cultivos.js`).

### Clave de unión: cultivo + lote, nunca el lote solo

Verificado contra el `.xlsx`: **29 lotes de la 26/27 llevan dos cultivos a la vez** (el arroz y su cobertura de avena; maíz o sorgo sobre cobertura). Indexar por lote pisaba una parcela con la otra. Es la misma clave con que `construirPlanRTK` arma `RTK[cultivo][lote]`. Del lado de la OT el cultivo es el campo `actividad`.

Se descartan además las filas de `consultaCultivos` con plan ≤ 0,01 ha: son marcadores de parcelas sin superficie propia (`PARCELA`, `SECADERO`), no lotes reales.

> **Ojo con `normHdr`**: no separa el camelCase. La columna `hectareasSembradas` llega como `hectareassembradas`, todo junto — no `hectareas sembradas`.

### Diagnósticos

Se evalúan en este orden (`clasificarSiembra`); el orden importa porque "supera la parcela" es el único caso *imposible*, y por lo tanto un error de carga seguro y no una diferencia de criterio:

| Diagnóstico | Comparación | Significa |
|---|---|---|
| **Supera la parcela** | vs. plan | La parcela declara más hectáreas sembradas que las que tiene. Imposible: hay que corregirlo en Albor. |
| **Sin OT de siembra** | carga | La parcela declara siembra pero no existe ninguna OT de siembra para ese lote. |
| **OT sin confirmar** | carga | Hay OT de siembra abiertas: hasta que no se confirmen, su superficie no se puede acreditar. |
| **Falta cargar** | carga | Las OT confirman siembra y la parcela sigue en cero. |
| **Parcela declara de más** | carga | La parcela declara MÁS que lo que confirman las OT. Sobra superficie cargada a mano que ninguna orden respalda. |
| **Parcela declara de menos** | carga | Las OT confirman MÁS de lo que declara la parcela. Hay trabajo confirmado que la parcela todavía no refleja. |
| **Siembra de menos `N` ha** | vs. plan | Las dos fuentes dicen lo mismo, pero ese número no cubre el plan del lote: falta sembrar. |
| **Siembra de más `N` ha** | vs. plan | Las labores suman MÁS hectáreas que las que tiene el lote. Imposible: hay que revisar las `Unidades/Dosis` de esas OT. |
| **Coincide** | las dos | Las dos fuentes dan lo mismo **y** ese número cubre el plan. |

Los chips de estado reutilizan `.rc-est` del Seguimiento de Receta para no inventar un vocabulario visual nuevo: ámbar = hay que corregir, azul = falta completar, verde = coincide, gris = todavía no hay con qué comparar.

### Son dos comparaciones encadenadas

El panel nació para auditar **carga** — que las dos fuentes digan lo mismo — y esa sigue siendo la
primera pregunta. Pero que coincidan no dice nada sobre si el lote se terminó de sembrar, así que
hay una segunda:

1. **Sembrado (OT) ↔ Declarado (parcela).** Si no coinciden, es un desvío de carga y se nombra por
   su dirección: *Parcela declara de más* (superficie cargada a mano que ninguna OT respalda) o
   *Parcela declara de menos* (trabajo confirmado que la parcela no refleja). Antes las dos caían
   bajo un único «Difiere de la OT» y había que mirar el signo de la columna Diferencia para saber
   de cuál se trataba.
2. **Ese número ↔ el Plan del lote.** Solo se evalúa si el punto 1 dio bien, y también tiene dos
   direcciones: **Siembra de menos** (el sembrado no llega al plan) y **Siembra de más** (las
   labores suman más superficie de la que el lote tiene, que es imposible y por eso va en ámbar).
   Las dos llevan las hectáreas en el propio chip: la columna Diferencia es la de la *otra*
   comparación y en estos casos marca `0,00`.

**Los nombres distinguen el eje.** Lo que empieza con *«Parcela declara…»* es carga: alguien escribió
un número que no se corresponde con las OT. Lo que empieza con *«Siembra de…»* es el campo: se sembró
menos o más superficie que la que el lote tiene. Mirando el chip se sabe, sin abrir nada, si hay que
corregir Albor o ir a ver el lote.

El orden importa: un problema de **carga** pesa más que uno de **avance**. El primero es un dato mal
cargado; el segundo es trabajo que todavía no se hizo.

Hoy son **13 parcelas y 37,93 ha** sin sembrar que el panel daba por buenas. El caso que lo destapó
es el lote **31A**: OT y parcela dicen `50,39` las dos sobre un plan de `52,94`, y el panel lo
rotulaba «Coincide» — cierto, pero contesta otra pregunta.

> **El cap no tapa el exceso.** `sembradas` sigue capada al plan —es la que se compara contra el
> campo de la parcela y la que suman los totales—, pero el modelo guarda además `sembradas_crudo`,
> la suma sin capar, y de ahí sale **Siembra de más**. Sin eso el cap convertía un exceso en un
> empate. Hoy no hay ninguna parcela en ese estado: verificado sobre el `.xlsx`, **0 de 107**. El
> exceso de superficie *facturada* es otra cosa y lo sigue reportando Control de Hectáreas.

### Las parcelas que no coinciden se marcan y van primero

El chip de Diagnóstico está en la **última** columna, y hoy 106 de 107 parcelas dicen «Coincide».
Encontrar la que falla era recorrer la tabla entera hasta el final de cada fila, así que la fila
lleva además una marca propia: **borde ámbar a la izquierda y el fondo apenas teñido**, visible
antes de leer ninguna columna. Es el mismo ámbar del chip «hay que corregir», para que la fila y su
diagnóstico se lean como lo mismo. Las que coinciden **no** llevan marca: lo normal no se señaliza.

El `hover` y la fila abierta le ganan a la marca — son estado de la interacción, no del dato, y si
la marca les ganara la fila no respondería visualmente al clic.

**El orden de la tabla pone primero todas las que no coinciden**, cualquiera sea su diagnóstico, y
recién después las que sí. Antes ordenaba solo por el tamaño de la diferencia, y eso dejaba hundido
un desvío de tipo «OT sin confirmar» o «Sin OT de siembra», que puede tener diferencia `0,00` — el
problema ahí no es el número, es que todavía no hay con qué compararlo. Dentro de cada grupo sigue
mandando la diferencia más grande y, a igualdad, el lote.

### Detalle desplegable y link a Albor

**Clic en una fila** despliega las OT que la componen, agrupadas por labor: número de OT, fecha real, contratista y hectáreas. Las OT **sin confirmar** van en su propio bloque al final — no suman superficie, pero explican por qué una parcela puede figurar corta. Mismo patrón delegado (`auditSiembraAbierta`, listener sobre `#sb-filas`) que los demás desplegables del dashboard: una fila abierta a la vez. Una parcela sin ninguna OT (hoy, el lote 13) no lleva `.sb-fila` y no responde al clic, porque no hay nada que mostrar.

Debajo de la siembra, el mismo desplegable trae la **preparación de suelo del lote**: una fila por
labor, con su superficie trabajada, la cantidad de OT y la última fecha. Es **contexto, no**
**auditoría** — no entra en ningún diagnóstico ni en ningún total del panel —, y sirve para leer una
parcela corta: si el suelo se preparó entero y la siembra no llegó, falta sembrar; si la preparación
tampoco cubrió el lote, el atraso viene de antes.

El lote **31A** es el ejemplo: sembró 50,39 de un plan de 52,94, y la preparación muestra `1° Disco`
y `Taipa Sin Implemento` sobre las **52,94 ha completas**, pero `1° Plaina` y `Fumigacion Imperator`
sobre **50,39** — las mismas que se sembraron. El lote se discó entero y se terminó solo en parte.

Se agrupa por labor y **no** se listan las OT una por una: un lote llega a seis o siete labores de
preparación y el detalle por OT convertía el desplegable en una página. La superficie sale de
`haSembradaDeOT()`, la **misma** función con que se mide la siembra (`Unidades/Dosis` de las líneas
de labor, nunca `Has. Reales`). Las labores medidas **por hora** —`Corte de tranca retropala x Hs` y
similares— se listan con su cantidad de OT pero sin hectáreas: la celda queda en `—`, porque un
`0,00` se leería como «no trabajó nada».

Arriba de todo, en su propia barra (`#sb-acciones`), hay un botón **"Cargar hectáreas sembradas en Albor ↗"** que abre `ALBOR_CULTIVOS_URL` (`config.js`) = `https://prodato.alboragro.com/5/Cultivos`, la pantalla donde se cargan las hectáreas sembradas — o sea, donde se corrige lo que esta tabla señala. Reusa el botón de contorno `.prob-link` de Posibles Problemas para no inventar un estilo nuevo. Empezó siendo un link dentro del párrafo del aviso y **quedaba invisible**; leer la tabla y ir a corregir es la secuencia natural, así que el acceso va antes del texto, no enterrado en él. Es un link externo de sola navegación: **el dashboard no consulta la API de Albor**.

## Reorganización general (histórico)

Además de la migración de 3 CSV a un `.xlsx` único (y luego la incorporación de un segundo `.xlsx` para Auditoría) y de los módulos descritos arriba, esta es una reorganización estructural del artefacto original de un solo archivo: mismo diseño visual, sin build step, sin frameworks. Otros cambios de contenido respecto al original:
- Se retiró CSS muerto sin uso real en el HTML/JS (`.barcol`, `.bars`, `.tag-mx`, `.tag-mn`, `.cc-av`).
- Los atributos `onclick`/`onchange` del HTML se reemplazaron por `addEventListener` en `events.js` (mismo comportamiento, sin JS inline en el markup).
- La pestaña Auditoría se agregó en 2da posición y luego se movió a la última — si se vuelve a reordenar, recordar que el botón y la `<section>` viajan juntos (ver nota en "Contenido de cada carpeta").
- **Limpieza de textos redundantes** (todas las pestañas): se quitaron subtítulos y notas que repetían información ya visible en los filtros activos, en los títulos de panel o en los encabezados de tabla (ej. "Toda la campaña · Tipo · Insumo" debajo de un KPI cuando esos mismos filtros ya están seleccionados arriba) y nombres técnicos de archivo/hoja del Excel que aparecían en el encabezado principal y en un par de paneles de Auditoría. El contexto activo (mes, tipo, insumo, tercero, estado, contratista) se muestra principalmente a través de los propios controles de filtro, no repetido debajo de cada tarjeta o tabla. Las aclaraciones que evitan una mala interpretación de los datos (aproximaciones, unidades incompatibles, atrasadas vs. pendientes, etc.) se mantuvieron sin cambios.
