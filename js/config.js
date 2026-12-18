// ================== CONFIG ==================
// Fuente de datos: un único .xlsx con 3 hojas exportadas por Power Query (consultaOT,
// consultaCultivos, consultaInsumos); antes eran 3 CSV separados.
//
// De dónde se descarga: del PROPIO sitio (ruta relativa), no de raw.githubusercontent. Cloudflare
// despliega el repo completo como assets estáticos (ver wrangler.jsonc: assets.directory "."), así
// que el mismo .xlsx que está en GitHub ya se sirve desde el dominio del dashboard, por el CDN de
// Cloudflare. El flujo de trabajo no cambia en nada: sigue habiendo que commitear y pushear el
// Excel a main para que el sitio en vivo lo tome (Cloudflare redespliega solo).
// Motivo del cambio: raw.githubusercontent NO es un CDN para tráfico de usuarios y aplica límites
// de conexiones — el 17/08/2026 devolvió 503 "Backend.max_conn reached" (y 429 Too Many Requests)
// desde el nodo de Buenos Aires, dejando el dashboard sin cargar. Afectaba por igual al archivo de
// presupuesto, que no se había tocado. La ruta relativa saca esa dependencia del medio.
const REPO = "Andresleetter/analisisCostos2627";
const BRANCH = "main";
// Respaldo: si el archivo no se puede bajar del sitio (caso típico: abrir index.html directo desde
// el disco, sin servidor, donde fetch de una ruta relativa no funciona), loader.js reintenta contra
// GitHub. Nunca al revés: GitHub es el plan B, no el camino normal.
// Los archivos de datos viven en la carpeta data/ del repo, no en la raiz.
const SRC_DATA = "data/";
const SRC_XLSX = SRC_DATA+"datosCampania2627.xlsx";
const SRC_XLSX_RESPALDO = "https://raw.githubusercontent.com/"+REPO+"/"+BRANCH+"/"+SRC_DATA+"datosCampania2627.xlsx";
const HOJA_OT = "consultaOT";
const HOJA_CULTIVOS = "consultaCultivos";
const HOJA_INSUMOS = "consultaInsumos";
// El plan RTK (hectáreas planificadas por lote/cultivo) se construye en runtime desde consultaCultivos.
// "HOY" (fecha de referencia para atrasos y para el rótulo "Datos al…") ya no es fija: se calcula
// más abajo, dentro de buildData(), como la Fecha Teórica más reciente encontrada en las OT de
// consultaOT (se carga con la fecha del día en que se crea la OT) — así se actualiza sola a
// medida que se cargan nuevas OT, y sirve para verificar si la web está al día.
const MES = {1:'Ene',2:'Feb',3:'Mar',4:'Abr',5:'May',6:'Jun',7:'Jul',8:'Ago',9:'Sep',10:'Oct',11:'Nov',12:'Dic'};
// AVENA y COBERTURA se retiraron del Resumen Ejecutivo a pedido del usuario (sin tarjeta de KPIs
// de cultivo ni impacto en el promedio de avance general/alertas de "Posibles Problemas", que solo
// usan esta lista). No afecta a ningún otro módulo: CULTIVOS alimenta EXCLUSIVAMENTE el Resumen
// Ejecutivo (ver nota en data.js, sección "CULTIVOS: avance de campo"); Control de Hectáreas usa
// su propia lista aparte (RTK_CROPS, data.js).
const CULTIVOS = ['ARROZ','SOJA','SORGO','MAIZ'];
// Etapas de campaña consideradas para los indicadores de "avance" (todo lo demás que traiga el
// campo Estadio — Secadero, Operativo, Mantenimientos, Infraestructura, Generador combustible, etc.
// — queda fuera por no ser una etapa del ciclo del cultivo). Orden fijo = secuencia agronómica.
const ETAPA_ORDEN = ['preparacion de suelo','siembra','cuidados','cosecha'];
const ETAPA_LABEL = {'preparacion de suelo':'Preparación de Suelo','siembra':'Siembra','cuidados':'Cuidados','cosecha':'Cosecha'};
// Servicios que se cargan DENTRO del Estadio "Siembra" pero que no son la siembra en si, y por lo
// tanto no deben contar como avance de siembra (a pedido del usuario). Hoy es el tratamiento de
// semillas: se hace antes de sembrar y sobre la semilla, no sobre el lote — que una parcela tenga
// la semilla tratada no significa que este sembrada.
// Verificado contra el dato real: en la campania 26/27 el Estadio "Siembra" contiene UNICAMENTE
// "Tratamiento de semillas" (7 OT) y "Tratamiento de semilla arroz tractor x Hs" (1 OT), asi que
// todo el avance de siembra que se mostraba venia de ahi. La siembra real se carga con el servicio
// llamado exactamente "Siembra" (presente en la campania 26/Zafriña26).
// Es una lista de PREFIJOS comparados con normHdr (sin acentos/mayusculas), no de nombres exactos:
// asi cubre las variantes que ya existen ("Tratamiento de semillas", "Tratamiento de semilla arroz
// tractor x Hs") y las que aparezcan para otros cultivos. Se eligio excluir estos servicios en vez
// de exigir una lista blanca de servicios de siembra: si mañana se carga la siembra con otro
// nombre, tiene que contar sola, no quedar en 0% en silencio.
// Solo aplica al Estadio Siembra: el mismo servicio en otro estadio no se toca.
const SIEMBRA_SERVICIOS_NO_SIEMBRA = ['tratamiento de semilla'];
// Labores de RESIEMBRA. Son siembra de verdad, pero sobre superficie que YA estaba sembrada: no
// acreditan superficie nueva y por eso no pueden sumarse a la del lote. Verificado sobre el .xlsx:
// en los 7 lotes resembrados de la 26/27 la resiembra es justamente lo que empuja el total por
// encima del plan (ej. el 35A: Siembra 50,30 + RESiembra 50,30 = 100,60 sobre un plan de 50,30).
// Misma convencion que la lista de arriba: PREFIJOS comparados con normHdr, no nombres exactos, asi
// cubre "RESiembra" y "RESiembra s/implemento" y las variantes que aparezcan.
// Solo lo usa la auditoria de Siembra por Parcela (js/data/auditoria.js). El avance del Resumen
// Ejecutivo NO lo usa: alla la resiembra ya esta contemplada por el divisor de labores por lote.
const SIEMBRA_SERVICIOS_RESIEMBRA = ['resiembra'];
// 'PARCELA MAIZ' se agrego el 14/09/2026: es el mismo tipo de trabajo que las otras tres PARCELA y
// faltaba en la lista, asi que su unica OT (4351, Desecacion imperator, US$ 82,89) no figuraba en
// Gastos Operativos ni en ninguna otra seccion.
const OPERATIVAS = ['OPERATIVO','PARCELA ARROZ','PARCELA SOJA','PARCELA SORGO','PARCELA MAIZ','CUIDADOS DE PATIOS VIVIENDA','CUIDADOS DE PATIOS SILO','A RECUPERAR RH','MANTENIMIENTO DE BOMBAS'];
// Discriminadores dentro de consultaInsumos (que trae TODOS los insumos, no solo combustible):
// tipoInsumo = "COMBUSTIBLES" separa las filas de combustible del resto (fertilizantes,
// agroquímicos, repuestos, etc. — quedan en insumos_pendiente_modulo para un módulo futuro).
// tipoMovimiento = "Existencia inicial" son las filas de stock de arranque de campaña (fechadas
// al inicio), separadas del Ingreso/Consumo porque no son un movimiento sino un saldo de partida.
const TIPO_INSUMO_COMBUSTIBLE = 'COMBUSTIBLES';
const MOV_EXISTENCIA_INICIAL = 'Existencia inicial';
// ---- Prestamos de combustible ----
// Un prestamo de gasoil no tiene tipo de movimiento propio en Albor: entra como "Stock Inicial"
// si nos lo prestan y como "Transferencia de Mercaderia" si lo prestamos nosotros. Lo UNICO que
// distingue un prestamo de una compra o de un consumo es el texto de la observacion, asi que se
// reconoce por ahi. Tres patrones, excluyentes y evaluados en este orden:
//  - DEVUELTO_POR_NOSOTROS: "Devolución de Préstamo a El Fogón" — cancela un prestamo RECIBIDO.
//  - RECIBIDO:  "Préstamo de 1.500 lts de gasoil de El Fogón." — entra stock que hay que devolver.
//  - OTORGADO:  "Préstamo a Seagro S.A. Ticket 45.731" — sale stock que nos tienen que devolver.
//  - DEVUELTO_POR_ELLOS: cualquier otra "Devolución de X" — cancela un prestamo OTORGADO.
const OBS_PRESTAMO_DEVUELTO_POR_NOSOTROS = /devoluci[oó]n\s+de\s+pr[eé]stamo\s+a\b/i;
const OBS_PRESTAMO_RECIBIDO = /pr[eé]stamo\s+de\b/i;
const OBS_PRESTAMO_OTORGADO = /pr[eé]stamo\s+a\b/i;
const OBS_PRESTAMO_DEVOLUCION = /devoluci[oó]n\b/i;
// ---- Combustible: los CUATRO orígenes posibles del "Uso / Detalle" ----
// Un movimiento de combustible se atribuye por niveles, y los cuatro resultados son situaciones
// REALMENTE distintas que nunca deben mezclarse en una sola etiqueta:
//
//  1. VINCULO_OT ('ot')            La referenciaOrigen del movimiento encontró su OT en
//                                  consultaOT.referencia. El uso es la observación real de esa OT
//                                  (o USO_SIN_DETALLE si la OT no tiene observación cargada).
//  2. VINCULO_CONTRATISTA          El movimiento no trae referenciaOrigen pero sí un contratista
//     ('contratista')              informado: son las remisiones por venta de combustible a un
//                                  tercero (Cedrela S.A, Agro Vial, …). El uso es su nombre real.
//  3. VINCULO_OT_NO_DISPONIBLE     El movimiento SÍ trae su referenciaOrigen —se sabe de qué OT
//     ('ot_no_disponible')         salió— pero esa OT no está en el export de consultaOT, que
//                                  viene recortado por campaña. Verificado contra el dato: los
//                                  546 casos de hoy son TODOS de la campaña 25/26. NO es "sin OT"
//                                  ni "labor propia": la OT existió, falta su registro.
//                                  El uso NO es un rótulo genérico: es la PARCELA que declara el
//                                  propio movimiento (columna `cultivo` de consultaInsumos, ej.
//                                  "LA TERESA Operativos OPERATIVO 25/26"), que dice dónde se usó
//                                  el combustible sin depender de la OT. Está cargada en los 546.
//                                  USO_OT_NO_DISPONIBLE queda solo como respaldo por si algún
//                                  movimiento futuro llegara sin parcela.
//  4. VINCULO_LABOR_PROPIA         Ni referenciaOrigen ni contratista. Hoy no ocurre en el dato
//     ('labor_propia')             (0 movimientos), pero queda como último nivel explícito.
//
// Ninguno de estos movimientos se oculta jamás: los cuatro siguen dentro de los totales de litros
// y de movimientos, y su suma es exactamente el consumo original.
const VINCULO_OT = 'ot';
const VINCULO_CONTRATISTA = 'contratista';
const VINCULO_OT_NO_DISPONIBLE = 'ot_no_disponible';
const VINCULO_LABOR_PROPIA = 'labor_propia';
// Rótulo corto del origen, para el chip de la tabla.
const VINCULO_LABEL = {
  [VINCULO_OT]: 'OT vinculada',
  [VINCULO_CONTRATISTA]: 'Solo contratista',
  [VINCULO_OT_NO_DISPONIBLE]: 'OT no disponible',
  [VINCULO_LABOR_PROPIA]: 'Labor Propia',
};
// Textos del "Uso / Detalle" cuando no hay una observación de OT que describa el trabajo.
const USO_SIN_DETALLE = 'Sin detalle';
// Respaldo del nivel 3 cuando el movimiento tampoco trae parcela (hoy: 0 casos).
const USO_OT_NO_DISPONIBLE = 'OT histórica no disponible';
// ---- Maquinaria que consume el combustible ----
// La observación de la OT nombra al final la máquina que cargó el gasoil ("Arreglo de camino -
// Motoniveladora", "Corpida - Tr 14"). No es un campo propio: es texto libre, y la misma máquina
// aparece escrita de muchas formas. Este catálogo es la ÚNICA fuente de esa equivalencia y alimenta
// el filtro de Máquina del módulo Combustible.
//
// Cada entrada declara sus variantes REALES, relevadas una por una contra el .xlsx — no hay fuzzy
// matching, ni coincidencia parcial, ni alias inventados: un texto que no coincida con ninguna
// variante declarada no recibe máquina. Las variantes se comparan como palabra completa sobre el
// texto normalizado (sin acentos, en minúsculas, con la puntuación y los guiones convertidos en
// espacios), y se prueban de la más larga a la más corta para que "tr 07 ac" gane sobre "tr 07".
//
// IDENTIDAD DE LOS TRACTORES — un tractor de marca es un EQUIPO DISTINTO del de la flota "AC",
// aunque compartan el número. Lo confirmó el usuario y esta lista es la que él dictó, entrada por
// entrada. Antes se agrupaba por número de flota ("Tr 7 John Deere" caía dentro de Tractor 07 y
// "Tr 3J John Deere" dentro de Tractor 03); esa agrupación SE DESHIZO: hoy cada marca tiene su
// propia entrada y nunca se mezcla con el tractor numerado del mismo dígito.
//
// El dato soporta la separación sin ambigüedad: las formas con cero a la izquierda
// ("Tr 01/02/03/04/07") nunca nombran una marca, y las formas sin cero ("Tr 7", "Tr 3J") son las
// únicas que la nombran. Las dos formas no se cruzan en ninguna observación real.
//
// El Tr 14 NO se separa: el usuario confirmo que "Tr 14 John Deere" es el mismo equipo que
// "Tr 14"/"Tractor 14", asi que las tres formas quedan en una sola entrada. Es una excepcion
// explicita a la regla de arriba, no un olvido: se separo en su momento y se volvio a unir.
//
// Los números de 4 dígitos NO son número de flota sino MODELO ("New Holland 7205", "New Holland
// 7260", "John Deere 6180", "John Deere 7515", "Case 230"): esas variantes van declaradas enteras
// y nunca se les extrae el número, para no inventar un "tractor 7205".
//
// El ORDEN de la lista es el que dictó el usuario y es el que ve en el filtro de Máquina
// (tractores → vehículos → maquinaria pesada): el desplegable respeta este orden, no el alfabético
// ni el de litros (ver combustible_maquinas en js/data/combustible.js).
//
// Verificado contra el dato real (data/datosCampania2627.xlsx, 394 movimientos de combustible con
// observación de OT): las 25 entradas cubren TODOS los movimientos, ninguno queda sin máquina y
// ninguna observación coincide con dos entradas a la vez.
const COMBUSTIBLE_MAQUINAS = [
  // --- Tractores de la flota, identificados por número (nunca nombran marca) ---
  {id:'tr-01', label:'Tr 01', variantes:['tr 01 ac','tr 01ac','tr 01','tractor 01']},
  {id:'tr-02', label:'Tr 02', variantes:['tr 02 ac','tr 02ac','tr 02','tractor 02']},
  {id:'tr-03', label:'Tr 03', variantes:['tr 03 ac','tr 03ac','tr 03','tractor 03']},
  {id:'tr-04', label:'Tr 04', variantes:['tr 04 ac','tr 04ac','tr 04','tractor 04']},
  {id:'tr-07', label:'Tr 07', variantes:['tr 07 ac','tr 07ac','tr 07','tractor 07']},
  // El Tr 14 es la EXCEPCION a la regla de arriba, a pedido del usuario: "Tr 14 John Deere" es el
  // mismo equipo que "Tr 14"/"Tractor 14", asi que las tres formas van juntas en esta entrada.
  {id:'tr-14', label:'Tr 14', variantes:['tr 14 john deere','tr 14','tractor 14']},
  // --- Tractores identificados por marca: equipos DISTINTOS de los de arriba ---
  {id:'tr-valtra', label:'Tr Valtra', variantes:['tr valtra','tractor valtra']},
  // "tr 7 john deere 7515" y "tr 3j john deere" son mas largas que "tr 07"/"tr 03", asi que ganan
  // la coincidencia: el orden por longitud (ver COMBUSTIBLE_MAQUINA_VARIANTES) es lo que mantiene
  // separado al tractor de marca del numerado, sin necesidad de ninguna regla especial.
  {id:'tr-7-jd',  label:'Tr 7 John Deere',  variantes:['tr 7 john deere 7515','tr 7 john deere']},
  {id:'tr-3j-jd', label:'Tr 3J John Deere', variantes:['tr 3j john deere 6180','tr 3j john deere',
     'tr 3 john deere','tr 3j']},
  {id:'tr-nh7205', label:'Tr New Holland 7205', variantes:['tr new holland 7205','tr 7205 new holland']},
  {id:'tr-nh7260', label:'Tr New Holland 7260', variantes:['tr new holland 7260','tr 7260 new holland']},
  {id:'tr-case',   label:'Tr Case 230', variantes:['tr case 230','tractor case 230','tr case']},
  {id:'tr-deutz',  label:'Tr Deutz',  variantes:['tr deutz fahr','tr deutz','tractor deutz']},
  // --- Vehículos (marca y/o chapa) ---
  // La chapa AAUG855 es la del propio Ford Ranger (confirmado por el usuario): las observaciones
  // lo nombran unas veces por modelo y otras por chapa, y es un solo vehiculo.
  {id:'ford-ranger', label:'Ford Ranger AAUG855', variantes:['ford ranger','aaug855']},
  {id:'d20', label:'Chevrolet D20 AGP645', variantes:['ford d20','chevrolet d20','d20 chevrolet','d20 agp645','d20','agp645']},
  {id:'s10-uab800', label:'S10 UAB800', variantes:['s10 uab800','uab800 pc','uab800','s10 aub800','aub800']},
  {id:'s10-aaoz829', label:'S10 AAOZ829', variantes:['s10 aaoz829','aaoz829']},
  {id:'amarok', label:'Amarok', variantes:['amarok']},
  {id:'scania', label:'Scania OCE825', variantes:['scania oce825','scania','oce825']},
  {id:'blb594', label:'Chevrolet BLB594', variantes:['chevrolet blb594','blb594']},
  // HDX314 es la chapa de la Hilux, no de una Chevrolet: el dato real siempre las nombra juntas
  // ("Logistica Salario - Hilux HDX314"). Antes eran dos entradas distintas del catalogo y la
  // chapa le ganaba al modelo, asi que estos movimientos se mostraban como "Chevrolet HDX314".
  {id:'hilux', label:'Hilux HDX314', variantes:['hilux hdx314','chevrolet hdx314','toyota hilux','hdx314','hilux']},
  {id:'fad575', label:'Chevrolet FAD575', variantes:['chevrolet fad575','fad575']},
  // --- Nissan (19/11/2026, los dos equipos nuevos que pidio el usuario) ---
  // El dato real escribe esta camioneta de cinco maneras: "Nissan ISR323", "Nissan IRS323" (con
  // las letras cambiadas de lugar), "ISR323" a secas, y tambien "Nissan" sin chapa. Las cuatro
  // grafias con chapa van en la MISMA entrada porque son el mismo vehiculo; la transpuesta se
  // carga explicitamente y no se corrige a mano en ningun lado, que es el mismo criterio que ya
  // se uso con "s10 aub800"/"s10 uab800".
  // El orden por longitud (ver COMBUSTIBLE_MAQUINA_VARIANTES) hace el resto: en "Logistica -
  // Nissan ISR323" gana 'nissan isr323', que es mas larga que 'nissan', asi que la camioneta con
  // chapa nunca cae en la entrada generica.
  {id:'nissan-isr323', label:'Nissan ISR323',
   variantes:['nissan isr323','nissan irs323','isr323','irs323']},
  // "Nissan" a secas: 17 movimientos (874,01 L) que nombran la marca sin chapa, contra los 10
  // (572,83 L) que si traen la chapa. Es una entrada generica y hay
  // que saberlo — cualquier Nissan que el dato no identifique con su chapa cae aca. Hoy eso
  // incluye UN movimiento que dice "Nissan ISR225" (32,54 L, 22/08/2026): otra chapa, que el
  // usuario no menciono entre los equipos nuevos. Queda bajo "Nissan" hasta que se confirme si es
  // un tercer vehiculo o un error de tipeo; si es un vehiculo propio, se le abre su entrada.
  {id:'nissan', label:'Nissan', variantes:['nissan']},
  // --- Maquinaria pesada y equipos fijos ---
  {id:'motoniveladora', label:'Motoniveladora', variantes:['motoniveladora']},
  {id:'sany', label:'Excavadora Sany Neumático', variantes:['sany neumatico','sany neumatica','neumatica sany','sany']},
  {id:'generador', label:'Generador', variantes:['generador']},
];
// Movimientos sin observación de OT (los niveles Solo contratista y OT no disponible) o cuya
// observación no nombra ninguna máquina del catálogo. No se les inventa una.
const COMBUSTIBLE_MAQUINA_SIN_DATO = 'Sin máquina indicada';
const USO_LABOR_PROPIA = 'Labor Propia';
// Insumos excluidos por completo del módulo Insumos (a pedido del usuario) — no participan de
// ningún filtro, KPI, tabla ni resumen visible; se separan en loader.js (separarInsumos()) antes
// de que data.js construya nada, y se conservan aparte solo para trazabilidad (D.insumos_excluidos).
// Verificado contra el .xlsx real: "Afrecho de Arroz - CH" es a la vez un Tipo de Insumo y un
// Insumo (mismo texto, solo difieren en mayúsculas: Tipo="Afrecho de arroz - CH"), único insumo
// bajo ese Tipo — al excluirlo por nombre, el Tipo desaparece solo. La comparación usa
// normInsumoNombre() (utils.js: normHdr + colapso de espacios alrededor del guion) para tolerar
// variantes razonables de tipeo, sin ampliarse a otros insumos que solo compartan las palabras
// "arroz" o "afrecho" (ej. "Semilla de Arroz...").
const INSUMOS_EXCLUIDOS = ["Afrecho de Arroz - CH"];
// Campania vigente: criterio de inclusion de filas de consultaOT y de consultaCultivos
// (proyeccionRTK) unicamente — ver data.js. consultaInsumos (combustible + modulo Insumos) NO
// se filtra por campania: se procesa completo, tal como antes de introducir este filtro.
const CAMPANIA_ACTUAL = '26/27';

// ---- CONTROL DE HECTAREAS: tolerancia de sobrepase por servicio ----
// Cuanto puede pasarse una OT del plan de su lote sin que se reporte como exceso, como fraccion del
// plan. Clave: el nombre del servicio normalizado (normHdr). Lo que no figure tolera 0.
//
// La Fumigacion Dron tolera 5% a pedido del usuario: el dron aplica con solape entre pasadas, asi
// que cubrir un poco mas que la superficie del lote es como trabaja, no un error de carga. Con el
// dato de hoy la tolerancia saca de la lista un solo lote (ARROZ .40A: la OT 4513 hace 42,80 ha
// sobre un plan de 40,77, un 4,98%) y deja de marcar 2 de las 9 OT de dron que pasan su lote. Los
// sobrepases grandes siguen apareciendo enteros — el .32B sigue con +22,9%.
//
// La tolerancia NO cambia ninguna hectarea: solo decide si el caso se reporta. El exceso que se
// muestra sigue siendo la diferencia real contra el plan.
const TOLERANCIA_EXCESO_SERVICIO = { 'fumigacion dron': 0.05 };
// Exceso minimo en hectareas para reportar un lote. Por debajo es ruido de redondeo del dato.
const EXCESO_MINIMO_HA = 0.5;

// ---- CONTROL DE HECTAREAS: en que estadios una labor repetida es un hallazgo ----
// Solo PREPARACION DE SUELO. Un cuidado se repite sobre el mismo lote por diseno agronomico — se
// fumiga varias veces en la campania —, asi que sumar sus OT y compararlas contra el plan no dice
// nada: dos fumigaciones de un lote entero dan 200% y son correctas. Preparar el suelo, en cambio,
// se hace una vez: que la misma labor sume mas que el lote significa que se rehizo.
//
// El filtro ademas saca tres falsos positivos que no eran repeticiones: en los lotes 147A, 147B y
// 148A de arroz la "Fumigacion Dron" aparecia dos veces, pero una OT es de Preparacion (desecacion
// previa) y la otra de Cuidados — dos momentos distintos del ciclo con el mismo nombre de servicio.
const REPETIDAS_ESTADIOS = ['preparacion de suelo'];

// ---- OBSERVACIONES DE LA OT ----
// consultaOT.observaciones es un campo de la OT, no de la linea: en la 26/27 ninguna OT trae dos
// textos distintos entre sus lineas (verificado sobre las 1.891 OT). 1.351 lo traen cargado.
// El texto explica cosas que los numeros solos dejan como sospecha, asi que dos modulos lo leen.
// Ojo con el ruido: 561 OT tienen solo el sello "OT OK" (marca de revision) y muchas traen solo la
// dosis aplicada o el nombre de la maquina — por eso se busca por patron, nunca se lee entero.

// Sobrepase que la PROPIA OT declara y justifica, casi siempre con el numero de boleta de la
// aplicacion aerea o la zona de la terrestre ("Sobrepase de 27,81 hectareas. Referente a la boleta
// de aplicacion aerea Nro: 29.279"). Control de Hectareas no lo cuenta como exceso: ya esta
// explicado, alertarlo seria pedir dos veces la misma explicacion. La OT no desaparece — se nombra
// en el encabezado del lote, igual que las que quedan dentro de la tolerancia de su servicio.
const OBS_SOBREPASE_DECLARADO = /sobrepas/i;

// Trabajos hechos PARA un tercero, que hoy cargan su costo a la campania. La observacion es el
// unico lugar donde consta: ni el cultivo, ni la actividad, ni el contratista lo dicen. Se listan
// en Servicios, debajo del Consumo de Gasoil por Area.
// OBS_A_DESCONTAR marca las que ademas piden explicitamente el descuento ("descontar de agrovial",
// "(a descontar)"). Las demas nombran al tercero sin pedirlo: se listan igual, pero separadas, para
// no inventar un descuento que nadie pidio.
const OBS_A_DESCONTAR = /descont/i;
// Terceros nombrados en las observaciones. Mismo criterio que el catalogo de maquinas de
// combustible.js: la lista sale del dato real, y una OT que no coincida con ninguna entrada no se
// le inventa un tercero. Los patrones toleran como aparecen escritos de verdad ("agrovial",
// "Agro vial S.A", "Exc Agrovial S.A").
const OBS_TERCEROS = [
  {nombre:'Agrovial S.A', re:/agro\s?vial/i},
  {nombre:'Cedrela S.A',  re:/cedrela/i},
  {nombre:'DINN S.A',     re:/\bDINN\b/i},
  {nombre:'IM S.A',       re:/\bIM\s+S\.?\s?A\b/i},
  {nombre:'Agrícola JG',  re:/agr[ií]cola\s+JG/i},
];
// Filtro de Campaña del modulo Servicios: rotulo y orden de las opciones. Es SOLO presentacion —
// el valor que se usa para filtrar consultaOT sigue siendo la clave tal como viene en el dato
// ('25', '26', '25/26', '26/27'), nunca la etiqueta. CAMPANIA_LABEL renombra las campanias de
// zafriña, que en el export vienen como un año suelto y no se entienden por si solas; una campania
// sin entrada acá se muestra con su clave original. CAMPANIA_ORDEN fija el orden de aparicion; las
// campanias que no figuren en la lista (una nueva que aparezca en el export) se agregan al final,
// asi el filtro nunca deja de mostrar una campania presente en consultaOT.
const CAMPANIA_LABEL = {'25':'Zafriña25','26':'Zafriña26'};
const CAMPANIA_ORDEN = ['25/26','26/27','25','26'];
// Orden del filtro de Campaña del RESUMEN EJECUTIVO (y de la vista Avance Detallado, que comparte
// su estado). Es una lista aparte de CAMPANIA_ORDEN a proposito: ese orden es el del modulo
// Servicios y arranca en 25/26, mientras que el Resumen tiene que abrir siempre en la campania
// vigente. Mismo criterio en todo lo demas — el value es la clave real de consultaOT y
// CAMPANIA_LABEL solo cambia el texto visible; una campania que no figure acá se agrega al final,
// asi el selector nunca deja de mostrar una campania presente en el dato.
const RESUMEN_CAMPANIA_ORDEN = ['26/27','25/26','26','25'];
// Marcador de "lote cancelado" en consultaCultivos: en vez de borrar la fila, el plan RTK carga
// 0.01 ha para lotes que se dieron de baja (a pedido del usuario). Sin este marcador, esos lotes
// aparecerían en "Lotes con Exceso de Superficie" con una diferencia enorme (toda ha ejecutada
// contra un RTK casi nulo) — data.js los separa en su propia sección ("Lotes Cancelados"), sin
// mostrar hectáreas (no aplican), solo el detalle de OT/labores.
const RTK_LOTE_CANCELADO = 0.01;
// Valores que a veces aparecen en el campo "Lote" de consultaOT/consultaCultivos sin ser una
// parcela real de cultivo (categorías genéricas de logística/infraestructura cargadas por error
// en esa columna, ej. el secadero de granos, fletes o "Parcela" genérica) — a pedido del usuario,
// se excluyen de TODO Control de Hectáreas (exceso, sin RTK y cancelados), aunque su Actividad sea
// un cultivo (ARROZ/SOJA/SORGO/MAIZ) y/o su RTK sea 0.01. Comparación contra normLote(), que ya
// pasa a mayúsculas.
const LOTES_NO_PARCELA = ['SECADERO', 'FLETES', 'PARCELA'];

// ---- AUDITORIA: Presupuesto de Infraestructura vs ejecucion real ----
// Archivo JSON propio (data/presupuesto-infraestructura-26-27.json), NO el .xlsx original. El
// presupuesto es una tabla chica y fija — 10 items que casi no cambian — asi que se paso a JSON:
// el dashboard ya no descarga ni parsea un segundo .xlsx solo para leer 10 filas.
//
// El JSON se genero A PARTIR del .xlsx "PRESUPUESTO ALISON INFRAESTRUTURA 26-27.xlsx" (hoja
// "INFRAESTRUTURA 26-27") con la misma logica que usaba el parseo anterior: filas 4-13 del Excel
// (los 10 items reales; la fila 14 es el TOTAL y las filas 47-51 son calculos sueltos, ambas
// quedaban fuera), tomando Especificacion (col C), PRESUPUESTO Aprob (col E, que es la cantidad
// presupuestada real — la columna "Cant. De trabajo" viene vacia en las 10 filas), Unidad Medida
// (col F), Costo (col G) e Importe Total sin IVA (col H), y pasando los numeros por num().
// Los valores del JSON se verificaron identicos a los que producia el parseo del .xlsx.
//
// Ese .xlsx ya NO esta en el repo: se quito una vez migrado el dato. El JSON es la unica fuente
// del presupuesto de infraestructura, y para actualizarlo se lo edita directamente. El detalle de
// filas/columnas queda documentado arriba por si alguna vez hay que regenerarlo desde un Excel nuevo.
// Mismo criterio de descarga que SRC_XLSX: el propio sitio primero, GitHub como respaldo.
// Pantalla de Cultivos de Albor: es donde se cargan las hectareas sembradas de cada parcela, o sea
// el campo que audita Siembra por Parcela. Se enlaza desde ese panel para que corregir un desvio
// sea un clic. Es un link externo de solo navegacion: el dashboard NO consulta la API de Albor.
const ALBOR_CULTIVOS_URL = 'https://prodato.alboragro.com/5/Cultivos';
const INFRA_SRC_JSON = SRC_DATA+"presupuesto-infraestructura-26-27.json";
const INFRA_SRC_JSON_RESPALDO = "https://raw.githubusercontent.com/"+REPO+"/"+BRANCH+"/"+SRC_DATA+"presupuesto-infraestructura-26-27.json";
// Cruce Especificacion (presupuesto) -> Servicio(s) reales de OT. Primer relevamiento (solo
// Estadio="Infraestructura") encontraba 23 OT; una busqueda mas amplia por palabra clave en
// Servicio (valo, muro, puente, camino, taipon...) SIN restringir por Estadio encontró muchas más
// OT reales bajo otros Estadios (Preparacion de Suelo, Operativo, Mantenimientos de
// infraestructura, Cuidados, Secadero) — se usan TODAS, tal como vienen cargadas, sin reinterpretar
// ni "limpiar" el dato de origen.
// No existe match de texto exacto para la mayoria de los items — este mapeo es MANUAL, revisado
// con el usuario. Los "camino" se separaron en dos grupos por el verbo del Servicio: "Corte"/
// "Construccion"/"Disqueada" (apertura de camino nuevo) vs "Reparacion"/"Arreglo"/"Cerrar"
// (mantenimiento de camino existente) — es una interpretacion, no un campo explícito de origen.
// "valo" y "muro" no distinguen tipo de intervención en el presupuesto (una sola línea cada uno),
// así que TODOS los servicios de esa palabra clave entran en esa única línea presupuestada.
// Especificacion sin Servicio(s) listados = sin ninguna OT que matchee todavia.
// Puentes (Labor Tercero / Labor Propia) NO usan este mapeo generico: tienen su propia sección
// ("Puentes por Unidad") mas abajo, con los Servicio exactos confirmados contra el dato real:
//   - "CONSTRUCCION PUENTE AGROVIAL" (no "CONTRUCCION...", ojo con la ortografia) = Labor Tercero.
//   - "CONSTRUCCION PUENTES LABOR PROPIA" (plural "PUENTES") = Labor Propia.
// Y el trabajo de puentes medido en Horas ("Construccion de Puentes retro excavadora x Hs") tiene
// su propia fila en la sección "Gastos" (por Horas), separado de estos dos por unidad.
const INFRA_PUENTES_TERCERO_ESP = 'Contrucion puentes Labor Tercero';
const INFRA_PUENTES_PROPIA_ESP = 'Contrucion puentes Labor Propia';
const INFRA_PUENTES_TERCERO_SERV = 'CONSTRUCCION PUENTE AGROVIAL';
const INFRA_PUENTES_PROPIA_SERV = 'CONSTRUCCION PUENTES LABOR PROPIA';
const INFRA_PUENTES_HORAS_SERV = 'Construccion de Puentes retro excavadora x Hs';
// Contratista de ese trabajo por horas. Es el valor REAL de la columna "contratista" de
// consultaOT, verificado contra el .xlsx: 'Cedrela S.A' — sin punto final y con esa capitalizacion.
// Es ademas el unico contratista que hoy tiene ese servicio (17 de 17 OT) y el unico del archivo
// cuyo nombre contiene "cedrela". La comparacion se hace con normHdr (ignora mayusculas, acentos y
// espacios repetidos) contra este texto EXACTO — nunca por coincidencia parcial: si manana Albor
// escribe otra variante, construirAuditoriaInfraestructura avisa por consola en vez de dejarla
// entrar sola o descartarla en silencio.
const INFRA_PUENTES_HORAS_CONTRATISTA = 'Cedrela S.A';
// Marcador de "sin cantidad cargada" de Albor en Unidades/Dosis. NO es una duracion: son 36
// segundos. Es el mismo 0,01 que ya traen las OT por hectarea sin superficie y las de Camión +
// grúa (ver README). Solo lo usa la auditoria de puentes por horas, para no contar como trabajo
// ejecutado unas horas que todavia no se cargaron — verificado: las 4 OT En Ejecución de este
// servicio traen exactamente 0,01 y ninguna fecha real.
const INFRA_HORAS_MARCADOR_SIN_CARGAR = 0.01;
// Servicios cuyo trabajo ejecutado NO es una magnitud medida (hectareas/horas/kilos) sino la
// cantidad de lineas de insumo aplicadas en la OT. Hoy es el tratamiento de semillas: la OT se
// carga con la superficie del lote de referencia en Has. Reales, pero el trabajo no se ejecuta
// sobre el lote sino sobre la semilla, asi que mostrar esas hectareas como "Trabajo Ejecutado"
// describe mal la labor. Las hectareas NO se borran del modelo (siguen en o.ha, disponibles para
// dosis y controles agronomicos): solo dejan de ser el valor visible de esa columna.
// Se compara por PREFIJO normalizado, con servicioEnLista() (utils.js). El prefijo llega hasta la
// "s" de "semillas" a proposito: asi alcanza a "Tratamiento de semillas LABOR PROPIA" (como se
// llama desde el 25/09/2026) y NO a "Tratamiento de semilla arroz tractor x Hs", que es otra labor,
// se mide realmente en horas y debe seguir mostrandose en horas.
const SERVICIOS_TRABAJO_MEDIDO_EN_INSUMOS = ['tratamiento de semillas'];
// Servicios ejecutados con personal propio, donde el Contratista vacio NO significa "no
// corresponde" sino que la labor la hizo la empresa. En el Detalle por Servicio se rotulan "Labor
// Propia" en vez de "No aplica" (ver labelContratista en utils.js).
// Es una lista aparte de SERVICIOS_TRABAJO_MEDIDO_EN_INSUMOS a proposito: como se mide el trabajo
// ejecutado y quien lo ejecuto son dos cosas distintas — "Construccion puentes labor propia" no
// tiene trabajo ejecutado medible (esta en SERVICIOS_SIN_TRABAJO_EJECUTADO, muestra "—") pero si
// tiene ejecucion propia.
// El rotulo NO sale de esta lista sola: ademas se exige que la OT traiga realmente una linea de
// tipo "Labor Propia" (ver servicios.js). Si alguna de estas labores se ejecutara con un tercero,
// se sigue mostrando el contratista real. Se comparan por prefijo con servicioEnLista() (utils.js).
const SERVICIOS_EJECUCION_PROPIA = [
  'tratamiento de semillas',
  'construccion puentes labor propia',
  // Misma labor cargada de dos formas distintas en consultaOT, igual que en
  // SERVICIOS_SIN_TRABAJO_EJECUTADO: hay que listar las dos variantes.
  'aplicacion herbicida con mochila',
  'aplicacion de herbicida con mochila',
];
// Servicios en los que la OT NO representa trabajo ejecutado medible: lo único real de esas OT es
// el insumo aplicado/consumido, y la cantidad que traen en Has. Reales / horas no corresponde a una
// superficie ni a un tiempo de labor. La columna "Trabajo Ejecutado" del Detalle por Servicio
// (Servicios) muestra "—" para estas filas en vez de un número que no significa nada; los costos
// (Labor Tercero / Insumos / Total) y la cantidad de OT no se tocan.
// Se comparan por prefijo normalizado con servicioEnLista() (utils.js) — sin acentos, minúsculas —
// porque el mismo servicio aparece escrito de dos formas distintas en consultaOT ("Aplicacion de
// herbicida con mochila" y "Aplicación Herbicida con mochila"), verificado contra el .xlsx. Hoy
// las tres entradas dan el mismo resultado con prefijo que con nombre exacto; se unifica el
// criterio para que un rename en Albor no rompa una lista y deje las otras dos en pie.
const SERVICIOS_SIN_TRABAJO_EJECUTADO = [
  'aplicacion de herbicida con mochila',
  'aplicacion herbicida con mochila',
  'construccion puentes labor propia',
];
// ---- Camión + grúa: el trabajo ejecutado se cuenta en TRABAJOS, no en horas ni hectáreas ----
// Un trabajo es cada bloque de 6 horas de jornada, con el límite inferior INCLUSIVO:
//   0 < h < 6 -> 1 trabajo    6 <= h < 12 -> 2 trabajos    12 <= h < 18 -> 3 trabajos …
// La fórmula vive en calcularTrabajosCamionGrua() (ordenes.js), única fuente de la cuenta.
const CAMION_GRUA_BLOQUE_HORAS = 6;
// OJO — el servicio "Camion + grua" a secas NO EXISTE en consultaOT. Verificado contra el .xlsx:
// existen DOS servicios distintos, que son además los únicos dos registros con unidadMedida
// "General" de toda la hoja (2 de 2.139 filas):
//     OT 4586  "Camion + grua por dia >6hs"   General   En Ejecución   Agro Continental S.A.
//     OT 4497  "Camion + grua por dia <6hs"   General   En Ejecución   Agro Continental S.A.
// Es decir: Albor ya codifica el corte de 6 horas EN EL NOMBRE del servicio, y no carga las horas
// en ningún lado — hsPersonal, hsMaquinarias, cantidadResultado y toneladas valen 0 en las 2.139
// filas de la hoja, y estas OT traen unidadesDosis = 0,01 (el marcador de "sin cantidad", el mismo
// que usan las labores por hectárea), dosisReales = 0 y hectareasReales = 0.
// Por eso cada servicio declara acá las horas que representa su tramo, y la cuenta de trabajos
// sale de aplicarles la MISMA fórmula de 6 horas (1 h -> 1 trabajo; 6 h -> 2 trabajos). Decisión
// confirmada con el usuario: es lo único que el dato permite hoy. Limitación conocida y aceptada:
// una jornada de 14 h también se carga como ">6hs" y debería ser 3 trabajos, pero el dato no lo
// distingue. El día que Albor cargue horas reales, alcanza con leerlas y pasarlas a la fórmula.
//
// La detección es por NOMBRE DE SERVICIO, con comparación exacta tras normHdr() — nunca por
// unidadMedida === "General", que convertiría la excepción en una regla global. La unidad se usa
// solo como control de consistencia (ver avisos en construirBaseOT). Al ser comparación exacta y no
// parcial, "Camion", "Grua", "Camioneta" o "Camion + otro servicio" NO entran acá.
// Servicios cuya linea de labor trae una CANTIDAD EN PESO aunque unidadMedida diga otra cosa.
//
// El caso que lo motivo (26/10/2026): "Fertilización al Voleo Urea >50kg/ha". Su OT trae dos
// filas — la de categoria=Insumo en "Kilos" y la de categoria=Servicio en "LITROS" — y las dos
// llevan el mismo unidadesDosis, que son los kilos de urea esparcidos. Como la superficie del
// modelo sale de la fila de Servicio y "Litros" no estaba contemplado, esos kilos entraban como
// HECTAREAS: la OT 6374 declaraba 2.555 ha sobre el lote .73A, que tiene 23,81.
//
// El efecto no era cosmetico. En la exportacion del 26/10 los lotes en exceso del Control de
// Hectareas saltaron de 22 a 89 — 67 lotes marcados por un error de unidad, no por un sobrepase
// real. Era, de lejos, el numero mas visible del tablero.
//
// Por que una lista por nombre y no una regla por unidad: "Litros" NO siempre miente. Medido
// sobre el export de hoy, de los 29 servicios cuya dosis SI es la superficie (ratio contra Has.
// Reales entre 0,9 y 1,1), tres vienen rotulados en Litros. Tratar "Litros" como peso romperia
// esos tres. La comparacion es por prefijo normalizado, igual que SERVICIOS_SIN_TRABAJO_EJECUTADO.
//
// Como se detecta uno nuevo: en la linea de categoria=Servicio, dividir unidadesDosis por
// hectareasReales. Si da ~1 la dosis es la superficie; si da 100 o mas, es otra magnitud y el
// servicio va en esta lista. La urea da 107,3.
const SERVICIOS_DOSIS_EN_PESO = ['fertilizacion al voleo urea'];
const SERVICIOS_CAMION_GRUA = [
  {servicio:'Camion + grua por dia <6hs', horasDelTramo:1},
  {servicio:'Camion + grua por dia >6hs', horasDelTramo:CAMION_GRUA_BLOQUE_HORAS},
];
// Sección "Gastos" de Auditoría: ÚNICO concepto que debe mostrarse (a pedido del usuario, en
// reemplazo de la vieja búsqueda amplia por la palabra suelta "desalijo", que mezclaba también
// "Desalijo Silo Bolsa" y "Construccion de Puentes...x Hs"). Fuente única de verdad para la
// ETIQUETA mostrada en el render — el filtro real (ver data.js) no compara esta frase completa
// contra los datos (ninguna OT la trae así, verificado contra el .xlsx), sino que busca el
// concepto puntual ("desalijo" + "karanda"/"caranda", tolerando variantes de ortografía) dentro
// de Servicio/Observación de consultaOT.
const AUDITORIA_GASTO_DESALIJO = "Desalijo Karanda'y / Carandai";
// Actividades que quedan FUERA de esta auditoria (a pedido del usuario), todas por el mismo
// motivo: no son cultivo de renta, asi que su gasto no entra en el presupuesto de insumos contra el
// que se audita el modulo.
//
//  - AVENA y COBERTURA son cultivos de SERVICIO —cobertura de suelo entre zafras—. Mismo criterio
//    con el que ya se los retiro del Resumen Ejecutivo (ver CULTIVOS mas arriba). Efecto lateral
//    verificado contra el dato: son los UNICOS que hacian que un mismo lote apareciera con dos
//    cultivos en la misma campania (27 lotes: ARROZ+AVENA, MAIZ+COBERTURA, SORGO+COBERTURA). Al
//    excluirlos, cada lote queda con un solo cultivo por campania y "Lote" pasa a identificar la
//    parcela sin ambiguedad — por eso el modulo filtra y rotula por Lote, no por nombre de parcela.
//  - CUIDADOS DE PATIOS SILO y CUIDADOS DE PATIOS VIVIENDA no son cultivo de nada: es el
//    mantenimiento del patio del silo y del de la vivienda. Son 4 lineas y US$ 350,65 en 26/27
//    (herbicidas en los lotes "SILO BOLSAS" y "Patio vivienda Arrozal"). Efecto lateral
//    verificado: son EXACTAMENTE las 4 aplicaciones sin hectareas reales del modulo, asi que al
//    sacarlas desaparece tambien el aviso de cobertura de hectareas — es correcto, un patio no
//    tiene superficie sembrada.
//
// Se comparan normalizados (normHdr) contra la Actividad de consultaOT, por igualdad EXACTA.
const AUDITORIA_INSUMOS_CULTIVOS_EXCLUIDOS = ['AVENA', 'COBERTURA',
  'CUIDADOS DE PATIOS SILO', 'CUIDADOS DE PATIOS VIVIENDA'];
// ---- AUDITORIA DE INSUMOS POR PARCELA: seguimiento de receta ----
// Version reducida del presupuesto de insumos de la campania. Es la UNICA fuente de
// las dosis recomendadas: los Excel de presupuesto no se leen, y este JSON no aporta costos ni
// volumenes totales, solo dosis por hectarea. Se descarga una sola vez al iniciar el dashboard.
// Mismo criterio de respaldo que SRC_XLSX. Si falla, el modulo sigue funcionando y el seguimiento
// se marca como no disponible (ver loader.js): nunca bloquea la carga.
const RECETAS_SRC_JSON = SRC_DATA+"recetas-insumos-26-27.json";
const RECETAS_SRC_JSON_RESPALDO = "https://raw.githubusercontent.com/"+REPO+"/"+BRANCH+"/"+SRC_DATA+"recetas-insumos-26-27.json";
// ---- AVANCE DE CAMPO: receta de labores ----
// Cuantas labores distintas lleva cada estadio. Es el DIVISOR del avance: sin el, el avance de un
// lote se promedia entre las labores que YA se confirmaron, asi que la primera labor que se hace
// deja ese lote en 100% del estadio aunque falten todas las demas. Con receta, el divisor no puede
// ser menor a lo que el ciclo realmente lleva.
//
// La receta NO se declara a mano: se deriva del export de Consulta OT de la campania anterior
// (data/receta-labores-25-26.json), contando labores distintas por lote con el MISMO filtro que
// usa el avance. El valor de cada cultivo/estadio es la MEDIANA de labores por lote — mediana y no
// promedio para que un lote que recibio siete aplicaciones no arrastre al resto.
//
// Se aplica como PISO, nunca como tope: divisor = max(labores confirmadas del lote, receta). Un
// lote que ya lleva mas labores que la receta conserva las suyas, y un estadio cuya receta salio
// pobre (mediana 1) no puede bajar ningun numero. Por eso es seguro aplicarla a todos los estadios
// aunque el export de la campania anterior no cubra el ciclo completo.
// Foto de Control de Hectareas de la exportacion ANTERIOR del .xlsx: con ella el Resumen
// Ejecutivo puede decir que excesos aparecieron con la subida de hoy y cuales ya estaban.
// Se regenera en cada subida de datos (ver README) y es OPCIONAL: si falla la descarga, el
// dashboard entero funciona igual, solo deja de marcar los casos nuevos.
const EXCESO_BASELINE_SRC_JSON = SRC_DATA+"exceso-baseline.json";
const EXCESO_BASELINE_SRC_JSON_RESPALDO = "https://raw.githubusercontent.com/"+REPO+"/"+BRANCH+"/"+SRC_DATA+"exceso-baseline.json";
const RECETA_LABORES_SRC_JSON = SRC_DATA+"receta-labores-25-26.json";
const RECETA_LABORES_SRC_JSON_RESPALDO = "https://raw.githubusercontent.com/"+REPO+"/"+BRANCH+"/"+SRC_DATA+"receta-labores-25-26.json";
// Campañas CERRADAS que ya no viajan en el .xlsx: sus filas de consultaOT quedan congeladas acá
// (lo genera tools/congelar-campania.mjs) y js/loader.js las suma a las del Excel antes de
// buildData. Una zafra cerrada no cambia, pero arrastrarla en cada exportacion duplicaba el peso
// del .xlsx —y git guarda el archivo entero en cada subida—. Mismo criterio de respaldo que
// SRC_XLSX, y OPCIONAL: si falla la descarga el tablero muestra la campaña vigente igual.
const CAMPANIAS_CERRADAS_SRC_JSON = SRC_DATA+"campanias-cerradas.json";
const CAMPANIAS_CERRADAS_SRC_JSON_RESPALDO = "https://raw.githubusercontent.com/"+REPO+"/"+BRANCH+"/"+SRC_DATA+"campanias-cerradas.json";
// Cuantos lotes necesita un cultivo/estadio para que su propia receta se considere representativa.
// Por debajo de esto se usa el RESPALDO: la mediana de las recetas de los demas cultivos del MISMO
// estadio, para que un cultivo marginal en la campania anterior no aporte un divisor que no
// representa nada.
//
// Esta en 5 y no mas alto por el maiz, que es el cultivo chico de la serie: 7 lotes. Con el export
// completo de la 25/26 su muestra quedo estrecha — preparacion entre 5 y 6 labores en los 7 lotes,
// cuidados entre 6 y 8 — asi que un umbral de 10 le descartaba una receta buena y le prestaba la de
// los demas. Con 5, cada cultivo usa la suya.
const RECETA_LABORES_MIN_LOTES = 5;

// Estadios a los que la receta NO se aplica, aunque el JSON traiga un valor para ellos.
//
// SIEMBRA esta excluida porque su receta y el avance NO cuentan lo mismo. La mediana de 2 labores
// por lote de la 25/26 (arroz, soja) sale de contar "Siembra" MAS "Tratamiento de semillas" — y el
// avance de siembra descarta explicitamente el tratamiento de semillas, que no acredita superficie
// sembrada (ver esAvanceDeSiembraValido y SIEMBRA_SERVICIOS_NO_SIEMBRA). Usar ese 2 como divisor
// seria dividir por una labor que el numerador se niega a acreditar: el avance de siembra caeria a
// la mitad por una inconsistencia del calculo, no porque falte trabajo.
//
// Para incorporarla habria que aplicar el mismo filtro al generar la receta, no sacarla de aca.
const RECETA_LABORES_ESTADIOS_EXCLUIDOS = ['siembra'];

// Cuanto de su plan tiene que tener sembrado un lote para darlo por sembrado, y con eso dar por
// cerradas sus etapas anteriores (ver loteSembrado en cultivos.js). No es 1 exacto porque la
// superficie sembrada casi nunca cae clavada contra el plan RTK: el lote 31A de arroz declara
// 50,39 sobre un plan de 52,94. Con 0,995 entran los redondeos y queda afuera cualquier lote
// realmente a medio sembrar.
const AVANCE_LOTE_SEMBRADO_UMBRAL = 0.995;

// Tolerancia SOLO para decidir "Según receta" — no es una tolerancia agronomica (el negocio todavia
// no definio ninguna), es el margen de error de punto flotante: 1e-9 relativo al valor comparado.
const RECETA_EPSILON_RELATIVO = 1e-9;
// Tolerancia de negocio: pasarse de la receta hasta este porcentaje se considera aceptable y la
// fila se rotula "Dentro de tolerancia" en vez de "Sobre receta".
// Es ASIMETRICA a pedido del usuario: solo aplica HACIA ARRIBA. Aplicar de menos queda siempre como
// "Bajo receta", aunque el desvio sea menor al 5% — que el producto no haya llegado a la parcela es
// un hallazgo de auditoria, pasarse un poco es variacion operativa.
// A diferencia de RECETA_EPSILON_RELATIVO (que es puro margen de punto flotante), este valor SI es
// una decision de negocio. Es general: aplica a todos los cultivos e insumos por igual, y cambiarla
// es editar esta unica linea.
// Ojo con el orden de los estados: "Según receta" sigue reservado para la coincidencia exacta, asi
// que "dio justo" y "dio de mas pero aceptable" nunca se confunden.
const RECETA_TOLERANCIA_PCT = 5;
// Equivalencias DECLARADAS A MANO entre el nombre del insumo en Albor (consultaOT) y el nombre en
// el JSON de recetas. Nunca se generan por parecido: si un producto no esta aca y no coincide
// exacto, queda "Sin receta", que es el resultado seguro.
// Se aplican DESPUES de la busqueda exacta por nombre y por descripcion, asi que un alias no puede
// pisar una receta que ya coincide sola (ver buscarReceta en js/data/recetas.js).
// Campos: insumo (nombre en consultaOT), receta (nombre en el JSON), y opcionalmente cultivo y
// grupo para desempatar cuando el JSON trae el mismo producto en mas de un grupo con dosis
// distintas.
// Recetas que se reutilizan en otra campania/cultivo. La zafriña de maiz se registra en Albor bajo
// la campania "26" (Zafriña26) y con dos rotulos de cultivo distintos (MAIZ y MAIZ ZAFRIÑA), pero
// no tiene presupuesto propio: se siembra con la MISMA formula de la hoja de MAIZ 26/27 — a
// excepcion de la semilla, que es otra. Por eso el mapeo es explicito y acotado a esas dos
// combinaciones: no se aplica a ningun otro cultivo ni campania.
// La semilla NO se aliasa a proposito: al ser distinta, si no coincide por nombre queda "Sin
// receta", que es la respuesta correcta — nunca se la compara contra la semilla de la 26/27.
const RECETAS_EQUIVALENCIAS = [
  {campania:'26', cultivo:'MAIZ',         usarCampania:'26/27', usarCultivo:'MAIZ'},
  {campania:'26', cultivo:'MAIZ ZAFRIÑA', usarCampania:'26/27', usarCultivo:'MAIZ'},
  // PARCELA ARROZ usa el presupuesto de ARROZ (pedido del usuario, 21/09/2026): es el mismo
  // cultivo en una parcela de ensayo, sin hoja de presupuesto propia. Son 4 movimientos de una
  // sola OT (5056, 4,50 ha) y sus cuatro insumos —Glifotec Gold, Conductor Clomazone 48%,
  // Cyperex 75 y Garant— ya estan en la receta de ARROZ, asi que pasan a compararse en vez de
  // quedar en "Sin receta".
  // Acotado a 26/27 porque es la unica campania en que aparece este cultivo.
  {campania:'26/27', cultivo:'PARCELA ARROZ', usarCampania:'26/27', usarCultivo:'ARROZ'},
];
const RECETAS_INSUMO_ALIAS = [
  // Mismo producto, separador decimal distinto: Albor lo carga con punto y el presupuesto con coma.
  // Cubre ARROZ, MAIZ, SOJA y SORGO de una sola vez porque la comparacion ignora mayusculas.
  {insumo:'GLIFEX GOLD 60.8', receta:'GLIFEX GOLD 60,8'},
  // Mismo fertilizante con separadores distintos (guion vs punto). Solo hace falta para ARROZ y
  // SOJA: las recetas de MAIZ y SORGO ya lo traen escrito con guiones y coinciden solas.
  {insumo:'Potasio KCL 00-00-60', receta:'Potasio KCL 00.00.60'},
  // Tratamiento de semillas: el producto se llama distinto en cada sistema. El JSON trae
  // "Biostar + Zn" DOS veces para el mismo cultivo (NUTRICIÓN 0,25 sin unidad y TRATAMIENTO DE
  // SEMILLAS 0,15 L), asi que el alias fija ademas el grupo — sin eso la receta seria ambigua y la
  // fila quedaria en "Sin receta".
  {insumo:'BIOSTART Zn FL Root', receta:'Biostar + Zn', grupo:'TRATAMIENTO DE SEMILLAS'},
  // Los cuatro siguientes salen de la HOJA DE TRABAJO PRESP 26-27 ARROZ: el presupuesto y Albor
  // escriben el MISMO producto de forma distinta. No son parecidos encontrados por similitud —
  // cada uno se verifico contra la fila del Excel que lo define.
  // "GLIFEX GOLD 60,8 y Glifex Full": Albor le agrega la K final.
  {insumo:'Glifex Full K', receta:'Glifex Full'},
  // "Power Oil e Iop Full": Albor lo escribe sin el espacio.
  {insumo:'PowerOil', receta:'Power Oil'},
  // Nombre comercial abreviado en el presupuesto (T.F.P) y con la concentracion en Albor.
  {insumo:'TFP 50 FS', receta:'T.F.P'},
  // Misma molecula (Tiametoxan 50%), ultima letra distinta entre los dos sistemas.
  {insumo:'CIAMETOXAN', receta:'Ciametoxam'},
  // (El alias IOP FULL -> Iop de SOJA se quito el 21/09/2026: el presupuesto de agosto ya escribe
  // "Iop Full", igual que Albor, y la receta de SOJA se cargo con ese nombre.)
  // Fila "Power Oil - Iop Full - Tafir Oil" del presupuesto de ARROZ: Albor lo carga con un guion
  // en el medio ("Tafir- Oil"), que normInsumoNombre no puede igualar a "Tafir Oil".
  {insumo:'Tafir- Oil', receta:'Tafir Oil'},
  // El presupuesto de SORGO trae "Glifex gold 60,8" DOS veces con dosis distintas: 3 L/ha en
  // DESECACION y 0,4 L/ha en HERBICIDAS PRE EMERGENTES. Sin desempate quedaba en "Sin receta".
  // Se fija DESECACION por decision del usuario, respaldada por el dato: las 14 OT de SORGO con
  // este producto aplican ~3,03 L/ha y sus servicios son "Desecacion imperator" y "Fumigacion
  // Imperator", ambos en el estadio Preparacion de Suelo — quemado previo a la siembra, no una
  // aplicacion pre-emergente.
  // Va acotado a SORGO: en ARROZ el mismo producto figura en dos grupos pero con la MISMA dosis
  // (3 L/ha las dos), asi que no es ambiguo y no necesita desempate.
  {insumo:'GLIFEX GOLD 60.8', receta:'Glifex gold 60,8', cultivo:'SORGO', grupo:'DESECACIÓN'},
  // ---- Zafriña de maiz (campania 26): los productos aplicados son los MISMOS de la formula de
  // MAIZ 26/27 pero Albor los nombra distinto. Cada equivalencia se verifico contra la formula
  // (columna Discripcion del presupuesto), no por parecido de nombre. Van sin cultivo porque el
  // mapeo de campania ya los deja apuntando al bloque de MAIZ (ver RECETAS_EQUIVALENCIAS).
  // La SEMILLA no esta aca a proposito: es el unico insumo que cambia entre la campania y la
  // zafriña, asi que debe quedar en "Sin receta" y nunca compararse contra la semilla de la 26/27.
  // Abono 04.30.10: mismo grado, guiones en vez de puntos.
  {insumo:'Abono 04-30-10 COFCO', receta:'Abono 04.30.10 +4,5S'},
  // Kalium es el glifosato de la desecacion, igual que en ARROZ y SORGO.
  {insumo:'Kalium', receta:'Glifex gold 60,8', cultivo:'MAIZ'},
  // Metomil 90% y Bifentrina 40%: el presupuesto los carga por principio activo o por marca.
  {insumo:'METOMIL', receta:'Metomil 90%'},
  {insumo:'SNIPER 40% SG', receta:'Sniper'},
  // Urea: el presupuesto la carga como 45.00.00 y Albor como 46-00-00. Es el mismo fertilizante
  // (la urea es 46% de N; el 45 del presupuesto es un error de tipeo, no otro producto), y la dosis
  // real de 150,23 kg/ha coincide con los 0,15 ton/ha presupuestados.
  {insumo:'Urea 46-00-00', receta:'Urea'},
  // ---- Medidos el 28/10/2026 sobre el panel de Insumos por Parcela: son los cuatro desajustes de
  // nombre que mas filas dejaban en "Sin receta" (127 de 279). En los cuatro casos el producto YA
  // esta en la receta del cultivo; lo unico que no coincide es como lo escribe cada sistema.
  // Van sin cultivo salvo donde haga falta: el alias es lo ultimo que se consulta, asi que nunca
  // pisa una coincidencia por nombre que ya funcione.
  // Albor le agrega la concentracion. 58 filas, en ARROZ y SOJA.
  {insumo:'Metomax 75', receta:'Metomax'},
  // Albor le agrega el TM de marca registrada. 35 filas de ARROZ; en SOJA no hace falta porque
  // su receta se cargo con el nombre de Albor.
  {insumo:'Seed+TM', receta:'Seed+'},
  // El mismo producto escrito de TRES formas: BISPYRYCE en la receta, BISPYRICE en el presupuesto
  // y Bispyrine en Albor. 28 filas de ARROZ.
  {insumo:'Bispyrine', receta:'BISPYRYCE'},
  // Guiones contra puntos, y la S final en mayuscula. 6 filas de SORGO; en ARROZ el nombre de
  // Albor ya coincide solo con su receta.
  {insumo:'Abono 04-30-10 +4.5S', receta:'Abono 04.30.10 +4,5s', cultivo:'SORGO'},
];

// ---- Labores que son LA MISMA labor cargada con dos nombres distintos ----
// Clave y valor van normalizados con normHdr. Solo lo usa el avance de cultivos (cultivos.js), para
// decidir que dos OT del mismo lote son la MISMA labor y por lo tanto se suman entre si, en vez de
// ser dos pasadas sobre la misma superficie que se promedian (ver equivalenteLoteEstadio).
// Hoy tiene un unico caso, y esta verificado contra el dato, no supuesto por parecido de nombre:
//   "Siembra" (US$ 55,00/ha) y "Siembra de arroz s/ implemento" (US$ 45,00/ha) son la misma siembra
//   con dos tarifas — los mismos 10 US$/ha de diferencia que cuesta el implemento, mismo contratista
//   (Agro Continental). No son dos pasadas: en 9 lotes de arroz cada servicio cubrio un PEDAZO del
//   lote y la suma de los dos da EXACTAMENTE el plan del lote (203: 83,98 + 1,77 = 85,75 = plan;
//   204: 73,33 + 4,85 = 78,18 = plan; 205A, 154 y 216 igual). Ademas hay 5 lotes (200, 201, 202A,
//   202B, 210B) sembrados UNICAMENTE con "s/ implemento": tratarlos como labores distintas dejaba
//   la siembra de esos lotes fuera de la cuenta.
// Con esta equivalencia el avance de Siembra da 952,59 ha, el mismo numero que la Auditoria de
// Siembra — antes daba 1.019,77 y los dos modulos se contradecian.
const LABORES_EQUIVALENTES = {
  'siembra de arroz s/ implemento': 'siembra',
};

const INFRA_MAP = {
  'Contrucion camino nuevo': [
    'Construccion de Camino retro excavadora x Hs',
    'Dreno Patrolita x Hs',
    'Corte de camino retro excavadora x Hs',
    'Corte de camino retropala x Hs',
    'Disqueada de camino  tractor+disco x Hs',
  ],
  'Desmonte para camino nuevo': [],
  'Compuertas': [],
  'Tubos': [],
  'Limpieza valo': [
    'Limpieza de valo retro excavadora x Hs',
    'Limpieza de valo retropala x Hs',
    'Valo Drenaje retro excavadora x Hs',
    'Profundizacion de Valo retro excavadora x Hs',
  ],
  'Reparacion de camino': [
    'Reparacion de Camino retro excavadora x Hs',
    'Arreglo de caminos retropala x Hs',
    'Arreglo de camino tractor x Hs',
    'Cerrar camino retro excavadora x Hs',
    'Cerrar camino retropala x Hs',
  ],
  'Reparacion muro protecion': [
    'Reparacion de Muro retro excavadora x Hs',
    'Corte de Muro retro excavadora x Hs',
    'Cierre de Muro retro pala x Hs',
    'CIERRE DE MURO RETRO EXCAVADORA POR HORA',
  ],
  'Contrucion taipon chico': [
    'Corte de taipon retro excavadora x Hs',
    'Corte de taipon retropala x Hs',
    'Remonte de taipa x Hs',
  ],
};
// ---- RESUMEN EJECUTIVO: umbrales de las reglas de "posibles problemas" ----
// Centralizados acá (no hardcodeados en data.js) para que sean trazables y ajustables sin tocar
// la lógica de cada regla. Todos son heurísticas explícitas, no curvas agronómicas ni metas
// temporales inventadas — ver comentarios en data.js junto a cada regla que los usa.
const RESUMEN_DESVIACION_CULTIVO_MEDIA = 20;   // puntos por debajo del avance general -> severidad media
const RESUMEN_DESVIACION_CULTIVO_ALTA = 40;    // puntos por debajo del avance general -> severidad alta
const RESUMEN_SOBREEJECUCION_ALTA = 20;        // % de exceso sobre el plan de cultivo -> severidad alta
const RESUMEN_SOBREEJECUCION_CRITICA = 50;     // % de exceso sobre el plan de cultivo -> severidad critica
const RESUMEN_SINRTK_ALTA = 20;                // cantidad de OT sin correspondencia -> severidad alta
const RESUMEN_CONCENTRACION_GASTO = 50;        // % del costo total en una sola labor -> severidad media (umbral base pedido por el usuario)
const RESUMEN_CONCENTRACION_GASTO_ALTA = 70;   // % del costo total en una sola labor -> severidad alta
const RESUMEN_DATOS_INCOMPLETOS_PCT = 10;      // % de OT con datos faltantes -> severidad media (si no, informativa)

let D=null;
