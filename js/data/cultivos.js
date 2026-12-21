// ================== DATOS · CULTIVOS, PLAN RTK Y CONTROL DE HECTÁREAS ==================
// Todo lo que compara la ejecucion contra el plan RTK de consultaCultivos: el plan en si, el
// avance de campo por cultivo y etapa (Resumen Ejecutivo) y el Control de Hectareas.

// Estadio con el que una OT entra al avance de campo. Es SIEMPRE la columna Estadio de la OT; solo
// cuando esa columna viene VACIA se cae al estadio que declara el servicio de su linea de labor
// (Tipo de Insumo/Servicio, `estadioServicio` en ordenes.js).
//
// Por que hace falta: la OT 4339 (ARROZ, lote 137, "1° Plaina", 20,48 ha, Confirmada) no tiene
// Estadio cargado en Albor, asi que desaparecia por completo del avance — no sumaba a Preparacion
// de Suelo ni figuraba en ningun lado. Su linea de labor si dice PREPARACION DE SUELO.
//
// Por que solo cuando esta VACIA, y nunca como correccion: las dos columnas no son sinonimos. De
// las 1.228 lineas de labor 26/27 que traen las dos, 377 discrepan — "Tractor x Hs bomba lata" esta
// en el Estadio Secadero y su servicio dice CUIDADOS, "Corte de camino" esta en Operativo y dice
// CUIDADOS. Si el respaldo pisara el Estadio cargado, 37 OT de secadero, infraestructura y trabajos
// operativos entrarian al avance agronomico, que es exactamente lo contrario de lo que se quiere.
// Con la regla acotada a "vacio", hoy entra UNA sola OT confirmada, la 4339: es la unica de toda la
// campania sin Estadio en ninguna de sus lineas y con estado Confirmado.
//
// Vale solo para el avance de cultivos. El campo `estadio` de la OT no se toca, asi que Servicios,
// Combustible, Insumos, Auditoria, Alertas y Control de Hectareas siguen viendo exactamente lo que
// veian: para ellos esta OT sigue sin estadio.
function estadioAvance(o){
  const propio = String((o&&o.estadio)||'').trim();
  return normEstadio(propio || (o&&o.estadioServicio) || '');
}

// Clave con que se agrupan las labores del avance. Normaliza el texto del servicio (para que
// mayusculas/tildes/espacios no dupliquen el grupo) y ademas lo resuelve por LABORES_EQUIVALENTES
// (config.js): dos nombres distintos que son la misma labor entran al MISMO grupo. Es la unica
// definicion de "labor" del avance — la usan tanto el calculo como su desglose.
function claveLaborAvance(serv){
  const k = normHdr(serv) || '(sin labor)';
  return LABORES_EQUIVALENTES[k] || k;
}

// Las OT que componen una labor del desglose, en la forma que necesita su desplegable. Son las OT
// YA agrupadas por agruparOTS() (ordenes.js), asi que una OT con tres lineas de insumo y una de
// labor entra UNA sola vez. Ningun valor se recalcula: la superficie es haTrabajada(o) — la misma
// que usa el avance y el Trabajo Ejecutado de Servicios — y el costo es o.imp, el importe total de
// la OT (Labor Propia + Labor Tercero + Insumos) tal cual lo dejo el modelo.
// La unidad sale de la modalidad de la OT con el mismo criterio que unidadTrabajo en servicios.js:
// las labores que aportan avance son todas de modalidad hectareas, pero las que no aportan se
// muestran en su propia unidad (horas, kilos, trabajos) y nunca convertidas a hectareas.
const UNIDAD_TRABAJO_MODALIDAD={horas:'hrs',peso:'kg',camion_grua:'trabajos'};
// Por que una OT confirmada de una etapa del ciclo no acredita superficie. Son los descartes que el
// calculo del avance ya hacia, nombrados para poder mostrarlos.
const MOTIVO_SIN_APORTE={horas:'Trabajo medido en horas',peso:'Trabajo medido en peso',
  camion_grua:'Camión + grúa'};
// Recibe entradas {o, n_ot_lote, rep_supera}: la OT ya agrupada, cuantas OT de esa misma labor hay
// en su lote (1 = unica) y si entre todas superan el plan del lote. Solo se marca cuando lo superan
// (ver desglosarEstadio). Las labores que no acreditan superficie pasan n_ot_lote en 1.
function otsDeLabor(entradas){
  const filas=entradas.map(({o, n_ot_lote, rep_supera})=>{
    const unidad=UNIDAD_TRABAJO_MODALIDAD[o.modalidad]||'ha';
    const cant=unidad==='hrs'?o.horas:(unidad==='kg'?o.kg:(unidad==='trabajos'?o.trabajos:haTrabajada(o)));
    // El lote va normalizado (normLote) porque es la MISMA clave con la que el avance agrupo esa
    // OT: en el .xlsx el mismo lote aparece como "200" y como ".34E", y mostrarlo crudo haria que
    // la OT pareciera de otro lote que el que se capo contra el plan.
    return {ot:o.ot, fr:o.fr, lote:normLote(o.lote), cant, unidad, costo:o.imp,
      n_ot_lote:n_ot_lote||1, rep_supera:!!rep_supera};
  });
  // Mismo orden que el desplegable de Servicios: fecha ascendente y, a igual fecha, numero de OT.
  return ordenarOTsServicio(filas);
}

// Reparte `totalUnidades` (un entero: decimas de punto porcentual o centesimas de hectarea) entre
// las partes, en proporcion a sus pesos y con redondeo de mayor resto. La suma de las partes
// redondeadas da EXACTAMENTE el total. Hace falta porque el desglose tiene que explicar el numero
// que dice explicar: cuatro labores redondeadas cada una por su cuenta pueden sumar 89,9% contra un
// estadio que muestra 90,0%, y esa diferencia de representacion se lee como un error de negocio.
function repartirMayorResto(pesos, totalUnidades){
  const n = pesos.length;
  if(!n) return [];
  const suma = pesos.reduce((a,b)=>a+b,0);
  const crudos = pesos.map(p => suma>0 ? p/suma*totalUnidades : totalUnidades/n);
  const base = crudos.map(x=>Math.floor(x));
  let resto = totalUnidades - base.reduce((a,b)=>a+b,0);
  const orden = crudos.map((x,i)=>({i,frac:x-Math.floor(x)})).sort((a,b)=>(b.frac-a.frac)||(a.i-b.i));
  for(let j=0; resto>0 && j<n*2; j++, resto--) base[orden[j%n].i]++;
  return base;
}

// Construye el plan RTK (hectareas planificadas por cultivo y lote) desde consultaCultivos.
function construirPlanRTK(proyecciones){
  // ---- PLAN RTK desde consultaCultivos ----
  // Soporta dos formatos:
  //  a) columnas separadas de lote/cultivo (export histórico "Proyecciones", o 'actividad_1'/
  //     'especie_1' cuando 'Actividad' aparece dos veces — ID numérico y texto).
  //  b) consultaCultivos (fuente actual): no trae lote/cultivo como columnas propias, vienen
  //     combinados en 'nombre' (ej. "LA TERESA 201 ARROZ 26/27"). Se derivan por posición fija
  //     "LA TERESA {LOTE} {CULTIVO} {CAMPAÑA}". Filas que no calzan ese patrón (parcelas de
  //     ensayo/operativos como "A RECUPERAR RH", "OPERATIVO", "PARCELA MAIZ ZAFRIÑA") quedan
  //     fuera del plan RTK — igual que antes, solo importan los 6 cultivos de CULTIVOS.
  // El emparejamiento es case/acento-insensible para tolerar variaciones de export.
  // Filtro de campania: consultaCultivos no trae un campo de texto "campania" propio (solo
  // idCampania, un ID interno sin mapeo conocido), pero el sufijo "26/27" ya viene en 'nombre'
  // (mismo string que se usa para derivar lote/cultivo). Se reusa ese sufijo para descartar
  // filas de otras campañas, igual criterio que consultaOT — así el plan RTK no mezcla
  // hectáreas planificadas de más de una campaña si el export llega a traerlas combinadas.
  // Filas sin sufijo reconocible (formato histórico sin 'nombre' con campaña) pasan sin filtrar,
  // ya que no hay forma de determinar su campania.
  const RTK={};
  let n_proy_sin_ha=0, n_proy_filas=0, n_proy_otra_campania=0;
  (proyecciones||[]).forEach(rowRaw=>{
    const row={}; for(const k in rowRaw){ row[normHdr(k)]=rowRaw[k]; }
    const campSuf = String(row['nombre']||'').match(/(\d{2}\/\d{2})\s*$/);
    if(campSuf && campSuf[1]!==CAMPANIA_ACTUAL){ n_proy_otra_campania++; return; }
    let cultivo, lote;
    const m = String(row['nombre']||'').match(/^LA TERESA\s+(\S+)\s+([A-ZÁÉÍÓÚÑ]+)\s+\d{2}\/\d{2}$/);
    if(m){ lote = normLote(m[1]); cultivo = m[2].toUpperCase(); }
    else {
      // cultivo: preferir la variante de texto (Actividad_1 / Especie_1) sobre el ID numérico
      cultivo = row['actividad_1'] ?? row['especie_1'] ?? row['cultivo'] ?? row['actividad'] ?? row['especie'];
      cultivo = String(cultivo||'').trim().toUpperCase();
      lote = normLote(row['lote'] ?? row['parcela']);
    }
    const haRaw = row['hectareas'] ?? row['has a aplicar'] ?? row['superficie'];
    const ha = num(haRaw);
    if(!cultivo || !lote) return;
    n_proy_filas++;
    if(!ha){ n_proy_sin_ha++; return; }
    if(!RTK[cultivo]) RTK[cultivo]={};
    RTK[cultivo][lote]=(RTK[cultivo][lote]||0)+ha;   // suma defensiva por si un lote se repite
  });
  if(n_proy_otra_campania) console.log('consultaCultivos: '+n_proy_otra_campania+' filas de otra campaña descartadas (no '+CAMPANIA_ACTUAL+').');
  if(n_proy_sin_ha) console.warn('consultaCultivos: '+n_proy_sin_ha+' de '+n_proy_filas+' filas sin hectáreas válidas (ignoradas).');
  const RTK_TOT={}; for(const c in RTK){ RTK_TOT[c]=Object.values(RTK[c]).reduce((a,b)=>a+b,0); }
  return {RTK,RTK_TOT};
}

// ---- Receta de labores: el piso del divisor del avance ----
// Arma un indice {cultivo: {estadio: {divisor, origen, n_lotes}}} desde el JSON derivado del export
// de la campania anterior (ver RECETA_LABORES_SRC_JSON en config.js).
//
// Por que hace falta: el avance de un (lote, estadio) promedia las labores de ESE lote, y hasta
// ahora el divisor eran las labores ya confirmadas. Con una sola labor hecha, el divisor es 1 y el
// lote queda en 100% del estadio aunque falte todo el resto del ciclo. La receta le pone un piso a
// ese divisor con lo que el estadio realmente llevo el ano pasado.
//
// Dos niveles, en este orden:
//  1. La receta del propio cultivo, si salio de al menos RECETA_LABORES_MIN_LOTES lotes.
//  2. Si no, el RESPALDO: la mediana de las recetas representativas de los DEMAS cultivos en el
//     mismo estadio. Un cultivo marginal en la campania anterior (maiz: 7 lotes, una sola labor de
//     cuidados) tendria receta 1 — es decir, ninguna — y seguiria mostrando 100%.
// Si no hay ni una ni otra, el divisor queda en 0 y equivalenteLoteEstadio calcula como siempre.
function construirRecetaLabores(json){
  const idx = {}, porEstadio = {};
  if(!json || !Array.isArray(json.recetas)) return {idx, respaldo:{}, campania:null, disponible:false};
  json.recetas.forEach(r=>{
    const c = normHdr(r.cultivo).toUpperCase(), k = String(r.estadio||'').trim();
    const n = Number(r.labores)||0, lotes = Number(r.n_lotes)||0;
    if(!c || !k || n<=0) return;
    idx[c] = idx[c] || {};
    idx[c][k] = {divisor:n, n_lotes:lotes, representativa: lotes >= RECETA_LABORES_MIN_LOTES,
      labores_vistas: Array.isArray(r.labores_vistas) ? r.labores_vistas : []};
    if(lotes >= RECETA_LABORES_MIN_LOTES) (porEstadio[k] = porEstadio[k] || []).push(n);
  });
  // Mediana de las representativas de cada estadio — el mismo estadistico que usa la receta de cada
  // cultivo, para que el respaldo no cambie de criterio a mitad de camino.
  const respaldo = {};
  Object.keys(porEstadio).filter(k=>RECETA_LABORES_ESTADIOS_EXCLUIDOS.indexOf(k)<0).forEach(k=>{
    const v = porEstadio[k].slice().sort((a,b)=>a-b);
    respaldo[k] = v.length%2 ? v[(v.length-1)/2] : (v[v.length/2-1]+v[v.length/2])/2;
  });
  return {idx, respaldo, campania: json.campania_origen||null, disponible:true};
}

// Avance de campo por cultivo y etapa. Devuelve tambien las dos colecciones de trazabilidad que
// el avance deja de lado (OT sin Has. Reales validas, y trabajos del estadio Siembra que no son
// sembrar) — se exponen en D pero ningun render las lee.
// `recetaLabores` es el JSON de receta ya descargado, o null: sin el, el avance sale exactamente
// como salia antes de que existiera la receta.
function construirCultivos(OTS, RTK, RTK_TOT, rawTodasCampanias=[], recetaLabores=null, sinPlan=false){
  const RECETA = construirRecetaLabores(recetaLabores);
  // ---- Campañas CERRADAS: sin plan propio, sin porcentajes ----
  // consultaCultivos trae un solo plan, el de la campaña vigente (sus 278 filas son todas 26/27).
  // Medir una campaña cerrada contra ese plan da numeros falsos, porque los lotes ROTAN: en 25/26
  // la soja estuvo en 37 lotes de los que hoy queda 1 en el plan de soja, y el sorgo en 14 de los
  // que no queda ninguno — los lotes donde hubo sorgo en 25/26 son los de soja en 26/27. Como el
  // avance capa cada labor contra el plan de SU lote, min(ejecutadas, 0) daba 0 y las tarjetas de
  // SOJA y SORGO de 25/26 salian enteras en 0%. El arroz no lo mostraba porque vuelve sobre las
  // mismas parcelas: 100 de sus 120 lotes siguen en el plan.
  //
  // Con sinPlan=true (toda campaña que no sea la vigente, ver construirPaqueteResumen) no se
  // inventa un plan ni se compara contra el ajeno: ha_plan queda en 0, el avance sale null — la
  // pantalla muestra la cantidad de lotes en lugar de un porcentaje — y la superficie se suma SIN
  // capar, asi que son las hectareas que reportan las propias OT de esa campaña.
  const valorLabor = d => (sinPlan || d.planCompartidoZafrina)
    ? d.ejecutadasReales : Math.min(d.ejecutadasReales, d.planificadas);
  // Divisor minimo de un (cultivo, estadio). 0 = sin receta: no impone nada.
  function recetaDe(cultivo, estadio){
    // Estadios donde la receta y el avance no cuentan lo mismo — hoy solo Siembra, ver
    // RECETA_LABORES_ESTADIOS_EXCLUIDOS en config.js.
    if(RECETA_LABORES_ESTADIOS_EXCLUIDOS.indexOf(estadio)>=0)
      return {divisor:0, origen:null, n_lotes:0, labores_vistas:[]};
    const propia = (RECETA.idx[cultivo]||{})[estadio];
    if(propia && propia.representativa)
      return {divisor:propia.divisor, origen:'propia', n_lotes:propia.n_lotes,
        labores_vistas:propia.labores_vistas};
    const resp = RECETA.respaldo[estadio];
    if(resp>0)
      return {divisor:resp, origen:'respaldo', n_lotes:propia?propia.n_lotes:0,
        labores_vistas:propia?propia.labores_vistas:[]};
    return {divisor:0, origen:null, n_lotes:propia?propia.n_lotes:0, labores_vistas:[]};
  }
  // ---- Integracion de la siembra de Zafriña26 al avance de Maiz ----
  // HOY NADIE LA ACTIVA: ningun llamador pasa rawTodasCampanias, asi que filasZafrina queda vacio y
  // este bloque no hace nada. Se conserva el mecanismo (y `planCompartidoZafrina`, que lo acompaña
  // mas abajo) porque la regla puede volver a pedirse, pero por defecto NO se aplica.
  //
  // Por que se desactivo: se agrego cuando el Resumen Ejecutivo solo podia mostrar 26/27 y era la
  // unica forma de ver esa siembra. Desde que el Resumen tiene su propio selector de Campaña,
  // Zafriña26 tiene su propia vista, y plegarla en 26/27 hacia que el maiz figurara sembrado al
  // 26,3% en una campania en la que todavia no se sembro: las dos unicas OT de siembra de maiz
  // (1836 y 1837) son de campania '26'. Ver data.js.
  //
  // Cuando estaba activa: compartia el plan de Maiz 26/27 (la separacion de zafra es solo
  // operativa) y no ampliaba las OT de costos, alertas ni Control de Hectareas.
  const filasZafrina = rawTodasCampanias.filter(r=>campaniaDeFila(r)==='26' &&
    ['maiz','maiz zafrina'].includes(normHdr(r.actividad)) && normEstadio(r.estadio)==='siembra');
  const otsZafrina = agruparOTS(normalizarFilasOT(filasZafrina)).map(o=>({...o,
    act:'MAIZ', lote:'Zafriña26 / '+o.lote, planCompartidoZafrina:true}));
  OTS = OTS.concat(otsZafrina);
  // ---- CULTIVOS: avance de campo ----
  // Estructura de avance EXCLUSIVA del Resumen Ejecutivo — no toca land/exceso/sinrtk (Control de
  // Hectareas, mas abajo) ni gastos/dmap (Servicios). Antes se acreditaba la superficie RTK
  // COMPLETA del lote apenas aparecia UNA OT confirmada en ese lote, sin importar si era una tarea
  // de unas pocas horas (ej. una retroexcavadora) o una labor real de campo — eso inflaba el avance.
  // Ahora se usa Has. Reales de OT confirmadas de trabajo por hectareas (modalidadLaborOT, ver
  // arriba), agrupadas por lote+estadio+labor, cada labor capada al plan del lote y promediada por
  // estadio (labores distintas = pasadas distintas sobre la misma superficie, nunca se suman como
  // superficie fisica adicional). Las OT por horas aportan 0 ha; las OT por hectareas sin Has.
  // Reales valido se excluyen y quedan registradas en avanceInconsistencias, sin romper el render.
  const avanceInconsistencias=[];
  // Trabajos cargados en el Estadio "Siembra" que no son la siembra en si (hoy, tratamiento de
  // semillas — ver SIEMBRA_SERVICIOS_NO_SIEMBRA en config.js). Quedan fuera del avance de Siembra
  // pero NO se pierden: sus costos, su conteo de OT y su presencia en Servicios/Insumos siguen
  // exactamente igual, solo dejan de acreditar superficie sembrada.
  const siembraExcluidas=[];
  function esAvanceDeSiembraValido(o){
    if(estadioAvance(o)!=='siembra') return true;   // otros estadios no se tocan
    const serv=normHdr(o.serv);
    if(!SIEMBRA_SERVICIOS_NO_SIEMBRA.some(p=>serv.startsWith(p))) return true;
    siembraExcluidas.push({ot:o.ot,lote:o.lote,servicio:o.serv});
    return false;
  }
  const cultivos=CULTIVOS.map(c=>{
    const sub=OTS.filter(o=>o.act.toUpperCase()===c);
    const ha_plan=sinPlan ? 0 : (RTK_TOT[c]||0);
    // Antes se descartaba todo cultivo sin ninguna OT (sub.length===0), lo que ocultaba por
    // completo un cultivo planificado (RTK>0) que todavía no tiene ninguna OT cargada — caso real
    // que el Resumen Ejecutivo necesita poder detectar ("cultivo planificado sin ejecución", ver
    // resumen.problemas más abajo). Ahora solo se descarta si NO tiene ni OT ni plan (irrelevante
    // para la campaña). No cambia nada para los cultivos que ya tenían OT.
    if(!sub.length && !ha_plan) return null;
    const conf=sub.filter(o=>o.estado==='Confirmado').length,
      ejec=sub.filter(o=>o.estado==='En Ejecución').length,
      pend=sub.filter(o=>o.estado==='Pendiente').length;
    const costo=sub.filter(o=>o.estado==='Confirmado').reduce((s,o)=>s+o.imp,0);

    // ---- Avance por ETAPA (campo "Estadio" de la OT) ----
    // Solo se consideran las 4 etapas de campaña: Preparación de Suelo, Siembra, Cuidados, Cosecha.
    // Se excluyen otros valores de Estadio que puedan aparecer (Secadero, Mantenimientos de
    // infraestructura, Operativo, Generador combustible, etc.) por no ser etapas del ciclo del
    // cultivo. Orden fijo = secuencia agronómica (no cronológico de carga).
    // esAvanceDeSiembraValido saca del avance los trabajos que estan en el Estadio "Siembra" pero
    // no son sembrar (tratamiento de semillas). Se aplica aca, sobre confOT, para que valga a la vez
    // para los lotes que cuentan como iniciados (etMap) y para las hectareas (porLoteEstadioLabor):
    // si no, un lote con la semilla tratada figuraba con la etapa Siembra empezada.
    const confEtapa = sub.filter(o=>o.estado==='Confirmado' && ETAPA_ORDEN.includes(estadioAvance(o)));
    const confOT = confEtapa.filter(o=>esAvanceDeSiembraValido(o));
    // OT confirmadas de un estadio del ciclo que NO acreditan superficie, con el motivo por el que
    // quedaron afuera. No es una regla nueva ni un filtro nuevo: son exactamente los mismos descartes
    // que el calculo del avance ya hacia (tratamiento de semillas, modalidad distinta de hectareas,
    // sin Has. Reales), que hasta ahora se perdian en silencio. Solo alimentan el desglose del
    // Avance Detallado, donde figuran aparte y con aporte 0 — nunca entran en ninguna suma.
    const sinAporte=[];
    const conAporte=new Set(confOT);
    confEtapa.forEach(o=>{ if(!conAporte.has(o))
      sinAporte.push({o,motivo:'Tratamiento de semillas: no acredita siembra'}); });
    const etMap={};
    confOT.forEach(o=>{
      const key=estadioAvance(o);
      if(!etMap[key]) etMap[key]={nombre:ETAPA_LABEL[key],lotes:new Set()};
      etMap[key].lotes.add(normLote(o.lote));
    });
    // porLoteEstadioLabor[lote][estadio][laborKey] = {planificadas, ejecutadasReales} — labor
    // normalizada (normHdr) para que mayusculas/tildes/espacios no dupliquen el grupo. Solo OT
    // Confirmadas, de un estadio reconocido y de modalidad "hectareas" (ver modalidadLaborOT).
    const porLoteEstadioLabor={};
    confOT.forEach(o=>{
      if(o.modalidad!=='hectareas'){ // por horas u otra unidad: no aporta ha al avance
        sinAporte.push({o,motivo:MOTIVO_SIN_APORTE[o.modalidad]||'Sin línea de labor identificable'}); return; }
      if(o.ha==null){ avanceInconsistencias.push({ot:o.ot,cultivo:c,lote:o.lote,estadio:o.estadio,motivo:'OT por hectareas sin Has. Reales'});
        sinAporte.push({o,motivo:'OT por hectáreas sin Has. Reales'}); return; }
      const lote=normLote(o.lote), estadio=estadioAvance(o);
      // La labor se normaliza y ademas se resuelve por LABORES_EQUIVALENTES (config.js): dos
      // nombres distintos que son la misma labor entran al MISMO grupo y por lo tanto se suman
      // entre si. Sin eso, la siembra con implemento y la siembra sin implemento del mismo lote
      // quedaban como dos labores y se promediaban — que es lo correcto para Disco 1 + Disco 2
      // (dos pasadas sobre la misma superficie) pero no para dos PEDAZOS del mismo lote.
      const laborKey=claveLaborAvance(o.serv);
      const planificadas=sinPlan ? 0 : ((RTK[c]&&RTK[c][lote])||0);
      if(!porLoteEstadioLabor[lote]) porLoteEstadioLabor[lote]={};
      if(!porLoteEstadioLabor[lote][estadio]) porLoteEstadioLabor[lote][estadio]={};
      const est=porLoteEstadioLabor[lote][estadio];
      // `nombres` y `ots` son trazabilidad para el desglose (Avance Detallado) y no participan de
      // ningun calculo: equivalenteLoteEstadio solo mira ejecutadasReales/planificadas.
      if(!est[laborKey]) est[laborKey]={planificadas,ejecutadasReales:0,planCompartidoZafrina:!!o.planCompartidoZafrina,
        nombres:new Set(),ots:[]};
      // Superficie ejecutada = ha_trab (la dosis de la linea de labor), no o.ha (Has. Reales):
      // en una OT que trabajo solo parte de la parcela, Has. Reales reporta la parcela ENTERA y
      // el avance quedaba sobreestimado — OT 4781, lote 203: Has. Reales 85,75 contra 1,77 de
      // superficie real. Ver el campo ha_trab en ordenes.js.
      // El guardia de arriba sigue mirando o.ha: ha_trab cae a Has. Reales cuando la OT no tiene
      // linea de labor, asi que si o.ha es null, ha_trab tambien lo es.
      est[laborKey].ejecutadasReales+=haTrabajada(o);
      est[laborKey].nombres.add(String(o.serv||'').trim()||'(sin labor)');
      est[laborKey].ots.push(o);
    });
    // ---- Actividades "PARCELA <cultivo>" ----
    // NO aportan al avance de ninguna etapa. Son trabajos operativos sobre la parcela, aparte del
    // ciclo del cultivo, y asi estan clasificados en OPERATIVAS (config.js): su costo se muestra en
    // Gastos Operativos del Resumen Ejecutivo, no como ejecucion agronomica.
    // Entre el 11/08/2026 y el 14/09/2026 si aportaban: se sumaban a Preparacion de Suelo del
    // cultivo que nombraban, sin capar por el plan de su propio lote (en RTK figuran con 0,01 ha, el
    // marcador de lote sin plan) y con el tope aplicado recien al total de la etapa. Esa excepcion
    // dejaba a SOJA, SORGO y MAIZ clavados en 100,0% por efecto del tope, tapando por ejemplo que el
    // lote 111 de soja (16,87 ha) no tiene ninguna OT de preparacion confirmada. Se quito a pedido
    // del usuario: una fumigacion aerea o una desecacion de parcela no es preparacion de suelo.
    // El avance vuelve a salir unicamente de las labores del cultivo, cada una capada contra el plan
    // de SU lote, de modo que ya no puede pasar del plan y no hace falta ningun tope por etapa.

    // Ejecucion equivalente de un (lote,estadio): promedio de las labores presentes, cada una
    // capada (min) a la superficie planificada de ESE lote — nunca sumadas entre si (ver ejemplo
    // Disco 1 + Disco 2 en el pedido: dos pasadas sobre la misma superficie, no 2x la superficie).
    // El divisor es max(labores confirmadas del lote, receta del cultivo+estadio) — ver recetaDe y
    // el comentario de construirRecetaLabores. Como la receta es un PISO, un lote que ya lleva mas
    // labores que ella conserva las suyas, y un estadio sin receta (divisor 0) calcula como antes.
    // ---- Un lote ya sembrado no espera mas labores de las etapas anteriores ----
    // La receta es un PISO sobre el divisor, y lo que ese piso representa es "las labores que
    // todavia tienen que venir sobre este lote". Cuando el lote ya se sembro no viene ninguna mas:
    // sembrar es posterior a preparar, asi que la preparacion de ESE lote esta terminada, tenga
    // cargadas las labores que tenga. Sostener el piso ahi no mide un atraso, lo inventa.
    //
    // Caso real que lo motivo (21/09/2026, pedido del usuario): SOJA tiene sus 12 lotes sembrados
    // al 100% y la Preparacion de Suelo marcaba 44,3%, porque la receta de 5 labores dividia lotes
    // que traen entre 1 y 3. La soja ya esta sembrada: esa preparacion no esta a medias.
    //
    // Se resuelve POR LOTE y no por cultivo. Es la misma razon agronomica, pero aplicada donde de
    // verdad vale: un cultivo a medio sembrar tiene lotes terminados y lotes que todavia esperan
    // labores, y darle a los dos el mismo trato volveria a mentir, ahora en el otro sentido.
    //
    // Solo afecta a las etapas ANTERIORES a la siembra. La siembra no tiene receta
    // (RECETA_LABORES_ESTADIOS_EXCLUIDOS) y los cuidados vienen DESPUES de sembrar, asi que ahi la
    // receta sigue valiendo entera. Ese recorte es tambien lo que evita que loteSembrado se llame
    // a si mismo.
    const ETAPAS_PREVIAS_A_SIEMBRA = ETAPA_ORDEN.slice(0, ETAPA_ORDEN.indexOf('siembra'));
    const memoSembrado={};
    function loteSembrado(lote){
      if(memoSembrado[lote]!==undefined) return memoSembrado[lote];
      const plan=sinPlan ? 0 : ((RTK[c]&&RTK[c][lote])||0);
      const labores=(porLoteEstadioLabor[lote]&&porLoteEstadioLabor[lote]['siembra'])||null;
      let sembrado=false;
      if(plan>0 && labores){
        // Misma cuenta que equivalenteLoteEstadio para la siembra, escrita aca para no depender
        // del divisor (que es justamente lo que esta funcion ayuda a decidir).
        const vals=Object.values(labores).map(l=>l.planCompartidoZafrina ? l.ejecutadasReales : Math.min(l.ejecutadasReales,l.planificadas));
        const ha=vals.reduce((a,b)=>a+b,0)/Object.keys(labores).length;
        sembrado = ha >= plan*AVANCE_LOTE_SEMBRADO_UMBRAL;
      }
      return (memoSembrado[lote]=sembrado);
    }
    function divisorLoteEstadio(labores, estadio, lote){
      const n=Object.keys(labores).length;
      if(ETAPAS_PREVIAS_A_SIEMBRA.indexOf(estadio)>=0 && loteSembrado(lote)) return n;
      return Math.max(n, recetaDe(c, estadio).divisor);
    }
    function equivalenteLoteEstadio(lote, estadio){
      const labores=(porLoteEstadioLabor[lote]&&porLoteEstadioLabor[lote][estadio])||null;
      if(!labores) return 0;
      const valores=Object.values(labores).map(valorLabor);
      return valores.reduce((a,b)=>a+b,0)/divisorLoteEstadio(labores, estadio, lote);
    }

    // ---- Desglose del avance de un estadio en sus labores (vista "Avance Detallado") ----
    // NO es un segundo calculo de avance: es la MISMA cuenta de arriba, leida termino a termino.
    // equivalenteLoteEstadio promedia las labores de cada lote, asi que el total del estadio es
    //   ha_ejec(estadio) = Σ_lotes  Σ_labores  min(ejecutadas, plan del lote) / n_labores(lote)
    // y cada labor ya tiene ahi su propio sumando, min(...)/n_labores. Agrupando esos sumandos por
    // labor a traves de los lotes sale cuanto aporta cada una, sin ninguna ponderacion inventada y
    // con la garantia de que la suma de los aportes ES el total del estadio, por construccion.
    // Lo que NO vive en la labor son los dos ajustes finales del estadio (el tope de Zafriña y el
    // redondeo a 2 decimales): se trasladan al desglose repartiendo el total ya ajustado en
    // proporcion a los sumandos, de modo que Σ aportes cierre exacto contra lo que muestra la
    // pantalla. El costo no interviene en nada de esto: el aporte es solo ejecucion fisica.
    function desglosarEstadio(k, lotes, ha_e, av_e){
      const porLabor={};
      lotes.forEach(l=>{
        const labores=(porLoteEstadioLabor[l]&&porLoteEstadioLabor[l][k])||null;
        if(!labores) return;
        // MISMO divisor que equivalenteLoteEstadio: si aca se usara la cantidad de labores y alla
        // la receta, la suma de los aportes dejaria de dar el total del estadio.
        const claves=Object.keys(labores), n=divisorLoteEstadio(labores, k, l);
        claves.forEach(lk=>{
          const d=labores[lk];
          const valor=valorLabor(d);
          if(!porLabor[lk]) porLabor[lk]={clave:lk,nombres:new Set(),peso:0,ha_ejec:0,ha_computada:0,
            lotes:new Set(),divisores:new Set(),repetidas:[],ots:[]};
          const a=porLabor[lk];
          a.peso+=valor/n;                  // el mismo sumando que promedia equivalenteLoteEstadio
          a.ha_ejec+=d.ejecutadasReales;    // superficie cruda: la que cierra con el detalle de OT
          a.ha_computada+=valor;            // ya capada al plan del lote, ANTES de promediar
          a.lotes.add(l);
          a.divisores.add(n);               // cuantas labores promedia cada lote (el divisor)
          d.nombres.forEach(x=>a.nombres.add(x));
          // Misma labor cargada mas de una vez en el MISMO lote. Es el unico caso en que dos OT se
          // SUMAN entre si (labores distintas se promedian, ver equivalenteLoteEstadio), asi que es
          // donde conviene poder mirar de cerca: puede ser el lote terminado en dos tandas —
          // 67,47 + 20,48 = 87,95, el plan exacto del lote 137 — o la labor rehecha entera sobre el
          // mismo lote — 30,21 + 30,35 sobre un plan de 30,35 en el 78B.
          //
          // Solo se reporta el SEGUNDO caso: cuando la suma pasa el plan del lote. Terminar un lote
          // en dos tandas es normal y cierra clavado contra el plan, asi que marcarlo seria ruido.
          // Que la suma lo supere, en cambio, dice que la labor se rehizo sobre superficie ya
          // trabajada. Control de Hectareas no lo detecta: ahi el lote entra con el MAXIMO de sus
          // OT, no con la suma, asi que dos cargas de 24,22 ha sobre un lote de 24,22 le dan exceso
          // cero. Es un caso que hoy no se ve en ninguna otra parte del dashboard.
          //
          // Queda afuera lo que no tiene plan contra el cual compararse: la siembra de Zafriña26
          // (comparte el plan de Maiz, ver planCompartidoZafrina), los lotes sin plan RTK y los
          // dados de baja (RTK_LOTE_CANCELADO), donde cualquier superficie lo superaria.
          const hayPlan = !d.planCompartidoZafrina && d.planificadas>0
            && Math.abs(d.planificadas-RTK_LOTE_CANCELADO)>=0.001;
          const repSuperaLote = d.ots.length>1 && hayPlan
            && d.ejecutadasReales > d.planificadas+0.01;
          if(repSuperaLote) a.repetidas.push({lote:l, n_ot:d.ots.length,
            ha:Math.round(d.ejecutadasReales*100)/100, plan:Math.round(d.planificadas*100)/100,
            exceso:Math.round((d.ejecutadasReales-d.planificadas)*100)/100,
            ots:d.ots.map(o=>({ot:o.ot, fr:o.fr, ha:haTrabajada(o)}))});
          d.ots.forEach(o=>a.ots.push({o, n_ot_lote:d.ots.length, rep_supera:repSuperaLote}));
        });
      });
      // Orden estable, independiente del orden de las filas del Excel: primero la labor que mas
      // aporta al estadio y, a igual aporte, alfabetico.
      const arr=Object.values(porLabor).map(a=>({...a,nombres:[...a.nombres].sort((x,y)=>x.localeCompare(y,'es'))}))
        .sort((a,b)=>(b.peso-a.peso)||a.nombres[0].localeCompare(b.nombres[0],'es'));
      const pesos=arr.map(a=>a.peso);
      const centesimas=repartirMayorResto(pesos, Math.round(ha_e*100));
      const decimas=av_e==null ? null : repartirMayorResto(pesos, Math.round(av_e*10));
      return arr.map((a,i)=>({
        clave:a.clave,
        nombre:a.nombres[0],
        // Mas de un nombre = la labor la unifico LABORES_EQUIVALENTES; se conservan todos para poder
        // mostrar de donde salio el grupo.
        nombres:a.nombres,
        aporte_pct:decimas ? decimas[i]/10 : null,   // puntos del % del estadio que pone esta labor
        aporte_ha:centesimas[i]/100,                 // las ha de e.ha_ejec que pone esta labor
        // Los tres pasos de la cuenta, para que el aporte se pueda seguir a mano:
        //   ha_ejec      ha trabajadas segun las OT, sin capar ni promediar (cierra con el detalle)
        //   -> tope contra el plan de cada lote
        //   ha_computada ha que entran al promedio del lote
        //   -> dividido por la cantidad de labores de ese lote (lotes / divisores)
        //   aporte_ha    lo que esta labor pone en el total del estadio
        ha_ejec:Math.round(a.ha_ejec*100)/100,
        ha_computada:Math.round(a.ha_computada*100)/100,
        n_lotes:a.lotes.size,
        // Divisores distintos que aplicaron: un solo valor = todos sus lotes promedian esa misma
        // cantidad de labores y el paso se puede mostrar como una division exacta. Varios valores =
        // la labor toca lotes con distinta cantidad de labores y no hay un divisor unico.
        divisores:[...a.divisores].sort((x,y)=>x-y),
        n_ot:a.ots.length,
        costo:a.ots.reduce((s,e)=>s+e.o.imp,0),
        // Lotes donde esta labor se cargo mas de una vez Y entre todas superan el plan del lote.
        // Ordenados por el exceso, de mayor a menor: primero el caso mas grave.
        repetidas:a.repetidas.sort((x,y)=>(y.exceso-x.exceso)||x.lote.localeCompare(y.lote,'es')),
        ots:otsDeLabor(a.ots),
      }));
    }
    // Labores del estadio que NO acreditan superficie, agrupadas con la MISMA clave que las que si
    // aportan (una labor con una parte por hectareas y otra por horas cae en las dos listas, cada
    // OT en la que le corresponde y sin duplicarse). Aporte 0 por definicion, nunca se suman.
    // Solo se arma para los estadios que estan en `etapas`, que son los mismos que muestra el
    // Resumen Ejecutivo. Un estadio cuya UNICA actividad confirmada no acredite superficie no
    // aparece en ninguna de las dos vistas (ver el filtro al final de `etapas`), asi que esta lista
    // acompaña siempre a labores que si aportan.
    function sinAporteEstadio(k){
      const porLabor={};
      sinAporte.filter(x=>estadioAvance(x.o)===k).forEach(x=>{
        const lk=claveLaborAvance(x.o.serv);
        if(!porLabor[lk]) porLabor[lk]={clave:lk,nombres:new Set(),motivos:new Set(),ots:[]};
        const a=porLabor[lk];
        a.nombres.add(String(x.o.serv||'').trim()||'(sin labor)');
        a.motivos.add(x.motivo);
        a.ots.push({o:x.o, n_ot_lote:1, rep_supera:false});   // no acredita superficie: no se suma con ninguna otra
      });
      return Object.values(porLabor).map(a=>({
        clave:a.clave,
        nombre:[...a.nombres].sort((x,y)=>x.localeCompare(y,'es'))[0],
        nombres:[...a.nombres].sort((x,y)=>x.localeCompare(y,'es')),
        motivos:[...a.motivos].sort((x,y)=>x.localeCompare(y,'es')),
        n_ot:a.ots.length,
        costo:a.ots.reduce((s,e)=>s+e.o.imp,0),
        ots:otsDeLabor(a.ots),
      })).sort((a,b)=>(b.n_ot-a.n_ot)||a.nombre.localeCompare(b.nombre,'es'));
    }
    const etapas=ETAPA_ORDEN.filter(k=>etMap[k]).map(k=>{
      const e=etMap[k];
      const incluyeZafrina=confOT.some(o=>o.planCompartidoZafrina && estadioAvance(o)===k && o.modalidad==='hectareas' && o.ha!=null);
      let ha_e=0; e.lotes.forEach(l=>{ ha_e+=equivalenteLoteEstadio(l,k); });
      // La siembra registrada en otra zafra usa el mismo plan total, sin duplicarlo.
      if(incluyeZafrina && ha_plan>0) ha_e=Math.min(ha_e,ha_plan);
      ha_e=Math.round(ha_e*100)/100;
      const av_e = ha_plan>0 ? Math.round(ha_e/ha_plan*1000)/10 : null;
      // OT de ESTE estadio puntual (cualquier Estado, no solo Confirmado) — para que "OT
      // Confirmadas/Totales" del Detalle de Etapas por Cultivo nunca mezcle OT de otro estadio.
      // "ha_plan" se repite tal cual (mismo valor que el cultivo): el plan RTK no tiene desglose
      // por estadio, así que la referencia planificada es siempre la meta de toda la campaña.
      const subEtapa = sub.filter(o=>estadioAvance(o)===k);
      // "labores" es la descomposicion de ESTE mismo avance (ver desglosarEstadio): la suma de sus
      // aportes da ha_ejec y avance, no una segunda cuenta. "labores_sin_aporte" son las labores
      // confirmadas del estadio que no acreditan superficie, para que ninguna OT desaparezca sin
      // explicacion. Las dos son solo trazabilidad: ningun indicador existente las lee.
      // `receta` es trazabilidad del divisor: de donde salio y con cuantos lotes se calculo, para
      // que la pantalla pueda explicar por que un estadio no llega a 100% con una sola labor hecha.
      // Un divisor de 1 es inerte: todo lote con actividad tiene al menos una labor, asi que nunca
      // sube nada. Se expone como null para que la pantalla no muestre una explicacion de algo que
      // no cambio ningun numero. El indice completo sigue en D.receta_labores para auditar.
      // Lotes de esta etapa que ya estan sembrados y por lo tanto NO usan el piso de la receta
      // (ver loteSembrado). Es trazabilidad para la pantalla: sin esto, un estadio con receta
      // mostraria un divisor que para parte de sus lotes no se aplico.
      const lotesSembrados = ETAPAS_PREVIAS_A_SIEMBRA.indexOf(k)>=0
        ? [...e.lotes].filter(loteSembrado).length : 0;
      const rec0 = recetaDe(c, k), rec = rec0.divisor>1 ? rec0 : {divisor:0};
      return {nombre:e.nombre, ha_ejec:ha_e, avance:av_e, n_lotes:e.lotes.size, ha_plan, incluyeZafrina,
        lotes_sembrados:lotesSembrados,
        receta: rec.divisor>0 ? {divisor:rec.divisor, origen:rec.origen, n_lotes:rec.n_lotes,
          campania:RECETA.campania, labores_vistas:rec.labores_vistas,
          lotes_sembrados:lotesSembrados, n_lotes_etapa:e.lotes.size} : null,
        otConfirmadas: subEtapa.filter(o=>o.estado==='Confirmado').length, otTotales: subEtapa.length,
        labores: desglosarEstadio(k, e.lotes, ha_e, av_e), labores_sin_aporte: sinAporteEstadio(k)};
    })
    // Un estadio donde NINGUNA labor confirmada acredita superficie no es un estadio empezado: es
    // trabajo cargado ahi que no lo prueba. Se cae de la lista en vez de figurar con 0 ha, que se
    // leia como "se hizo y dio cero". Hoy son tres casos, todos de campañas cerradas y ninguno de
    // la vigente:
    //   25/26 MAIZ Cosecha      6 OT, todas 'Pasada retro excavadora x Hs' (por horas)
    //   Zafriña25 SORGO Cosecha 2 OT, 'Pasada para cosechadora x Hs'
    //   24/25 ARROZ Prep.       4 OT por horas o sin linea de labor identificable
    // Ninguna OT se pierde: sus costos siguen en el cultivo, en Servicios y en Insumos igual que
    // antes — lo unico que deja de existir es la fila del estadio. Y el maiz de 25/26 no se
    // cosecho con una retro: en las cuatro campañas del archivo los unicos servicios de cosecha
    // que existen son 'Cosecha arroz' y 'Cosecha soja'.
    .filter(e=>e.labores.length>0);
    const etapa_actual = etapas.length? etapas[etapas.length-1].nombre : null;
    // ha_ejec/avance a nivel cultivo = los del estadio actual (el mas avanzado de la secuencia
    // agronomica con actividad confirmada) — es lo mismo que ya se muestra en la tarjeta del
    // cultivo, y evita sumar superficie de mas de un estadio (que duplicaria el mismo lote).
    const ha_ejec = etapas.length ? etapas[etapas.length-1].ha_ejec : 0;
    let av; if(ha_plan>0) av=Math.round(ha_ejec/ha_plan*1000)/10; else { const t=conf+ejec+pend; av=t?Math.round(conf/t*1000)/10:0; }

    const incluyeZafrina=etapas.some(e=>e.incluyeZafrina);
    return {nombre:c,ha_plan:Math.round(ha_plan*100)/100,ha_ejec,avance:av,tiene_rtk:ha_plan>0,conf,ejec,pend,costo,col:color(av),etapas,etapa_actual,incluyeZafrina};
  }).filter(Boolean).sort((a,b)=>(b.ha_plan-a.ha_plan)||(b.costo-a.costo));
  if(avanceInconsistencias.length) console.warn('Avance de campo: '+avanceInconsistencias.length+' OT por hectareas sin Has. Reales valido (excluidas del avance, ver D.avance_inconsistencias).');
  if(siembraExcluidas.length) console.log('Avance de campo: '+siembraExcluidas.length+' OT del estadio Siembra excluidas del avance por no ser siembra ('+[...new Set(siembraExcluidas.map(x=>x.servicio))].join(', ')+') — ver D.siembra_excluidas.');
  // receta_labores: que divisor quedo vigente para cada cultivo/estadio y de donde salio.
  // Es trazabilidad del calculo — ningun indicador lo lee, pero deja auditable por que un
  // estadio con una sola labor hecha ya no marca 100%.
  return {cultivos,avanceInconsistencias,siembraExcluidas,
    receta_labores:{disponible:RECETA.disponible, campania:RECETA.campania,
      respaldo:RECETA.respaldo, min_lotes:RECETA_LABORES_MIN_LOTES, indice:RECETA.idx}};
}

// Control de Hectareas: lotes con exceso de superficie, lotes inhabilitados y OT sin
// correspondencia en el plan RTK.
// Tolerancia de sobrepase de un servicio, como fraccion del plan del lote (ver
// TOLERANCIA_EXCESO_SERVICIO en config.js). Lo que no figure tolera 0.
function toleranciaExceso(serv){
  return TOLERANCIA_EXCESO_SERVICIO[normHdr(serv)] || 0;
}
// Superficie a partir de la cual una OT de ese servicio cuenta como sobrepase.
function topeLote(serv, ha_rtk){
  return ha_rtk * (1 + toleranciaExceso(serv));
}
// La OT declara su propio sobrepase en la observacion (OBS_SOBREPASE_DECLARADO, config.js). No se
// alerta: el dato ya viene con la explicacion — normalmente el numero de boleta de la aplicacion
// aerea o la zona de la terrestre — y volver a marcarlo seria pedir dos veces lo mismo. No se
// esconde: el encabezado del lote la nombra, igual que a las que caen dentro de la tolerancia.
function sobrepaseDeclarado(o){
  return OBS_SOBREPASE_DECLARADO.test(String(o.obs || ''));
}

// excesoBaseline = foto de los lotes en exceso y de las labores repetidas TAL COMO estaban en la
// exportacion anterior del .xlsx (data/exceso-baseline.json, ver README). Sirve para una sola cosa:
// marcar cuales de los casos de hoy NO estaban antes, o sea cuales aparecieron con esta subida de
// datos. Si llega null (no se pudo descargar, o es la primera vez) nada se marca como nuevo y el
// modulo funciona exactamente igual que siempre — el aviso es un agregado, nunca un requisito.
function construirControlHectareas(OTS, RTK, excesoBaseline){
  // ---- CONTROL DE HECTÁREAS ----
  const RTK_CROPS=['ARROZ','SOJA','SORGO','MAIZ'];
  // Solo OT Confirmadas: una OT Pendiente o En Ejecucion no ejecuto superficie todavia, asi que no
  // puede haber excedido nada. Antes entraban todos los estados.
  // La superficie sale de Unidades/Dosis (haTrabajada, ver utils.js) y no de Has. Reales: es la
  // superficie que se trabajo y se facturo — el importe de la labor es unidadesDosis * precio.
  const land=OTS.filter(o=>o.estado==='Confirmado' && !(o.lines.every(l=>l.esHoras))
    && RTK_CROPS.includes(o.act.toUpperCase()) && haTrabajada(o)!=null
    && !LOTES_NO_PARCELA.includes(normLote(o.lote)));
  const exceso=[], sinrtk=[], cancelados=[], repetidas=[];
  RTK_CROPS.forEach(c=>{
    const byLote={};
    land.filter(o=>o.act.toUpperCase()===c).forEach(o=>{ const k=normLote(o.lote); (byLote[k]=byLote[k]||[]).push(o); });
    // Lotes a recorrer: los que tienen OT cargada (byLote) MÁS los del plan RTK (RTK[c]) — un lote
    // cancelado (RTK≈0.01) puede no tener ninguna OT todavía, y aun así se quiere listar (a pedido
    // del usuario, para poder visualizar TODOS los lotes deshabilitados, no solo los que ya tienen
    // labor cargada). Fuera de la rama "cancelado", un lote solo del plan sin ninguna OT (byLote[k]
    // ausente) se sigue ignorando: no hay nada que comparar contra el RTK todavía.
    const lotes=new Set([...Object.keys(byLote), ...(RTK[c]?Object.keys(RTK[c]).filter(k=>!LOTES_NO_PARCELA.includes(k)):[])]);
    for(const k of lotes){
      const g=byLote[k], ha_rtk=RTK[c]?RTK[c][k]:undefined;
      if(ha_rtk==null){ g.forEach(o=>sinrtk.push({ot:o.ot,cult:c,lote:o.lote,act:o.estadio||'-',serv:o.serv||'-',ha:haTrabajada(o),estado:o.estado})); continue; }
      if(Math.abs(ha_rtk-RTK_LOTE_CANCELADO)<0.001){
        const dets=(g||[]).slice().sort((a,b)=>haTrabajada(b)-haTrabajada(a)).map(o=>({ot:o.ot,act:o.estadio||'-',serv:o.serv||'-',estado:o.estado}));
        cancelados.push({cult:c,lote:g?g[0].lote:k,n_ot:dets.length,dets});
        continue;
      }
      if(!g) continue;
      // Superficie con que el lote entra al control: la trabajada/facturada, no Has. Reales.
      // Con Has. Reales el lote 207 figuraba con 11,89 ha de exceso que nunca se facturaron (la
      // OT 4219 traia Has. Reales 38,50 sobre un lote de 26,61 pero cobro 26,79), y al mismo
      // tiempo se perdian 7 lotes donde SI se facturo de mas: en ellos Has. Reales coincide
      // exacto con el plan y la dosis lo supera (ej. Fumigacion Dron en .32B: 11,92 ha cobradas
      // sobre 9,70 de lote).
      // Una OT cuenta como sobrepase cuando pasa el plan MAS la tolerancia de su servicio (ver
      // toleranciaExceso). El lote entra al listado solo si alguna lo hace, y `ha_ot` es la mayor
      // de las que sobrepasan — no la mayor del lote: si la OT mas grande esta tolerada, no tiene
      // sentido que sea ella la que fije el exceso que se reporta.
      const supera=o=>!sobrepaseDeclarado(o) && haTrabajada(o)>topeLote(o.serv,ha_rtk)+0.01;
      const culpables=g.filter(supera);
      if(culpables.length){
        const ha_ot=Math.max.apply(null,culpables.map(o=>haTrabajada(o)));
        const diff=Math.round((ha_ot-ha_rtk)*100)/100;
        if(diff>EXCESO_MINIMO_HA){
          // `tolerado` son las OT que pasan el plan pero se quedan dentro de la tolerancia de su
          // servicio: se muestran distinto para que no parezca que quedaron fuera por olvido.
          // fr = fecha real de la OT, para la columna Fecha del detalle (ver render.js). Es el mismo
          // campo que ya mostraba el panel de labores repetidas: saber CUANDO se cargo el sobrepase
          // es lo que distingue un error de carga de una pasada posterior sobre el mismo lote.
          const dets=g.slice().sort((a,b)=>haTrabajada(b)-haTrabajada(a)).map(o=>({ot:o.ot,act:o.estadio||'-',serv:o.serv||'-',ha:haTrabajada(o),estado:o.estado,fr:o.fr,
            over:supera(o), tolerado:!supera(o) && !sobrepaseDeclarado(o) && haTrabajada(o)>ha_rtk+0.01,
            declarado:sobrepaseDeclarado(o) && haTrabajada(o)>ha_rtk+0.01, obs:o.obs||'',
            tol:toleranciaExceso(o.serv)}));
          exceso.push({cult:c,lote:g[0].lote,ha_rtk:Math.round(ha_rtk*100)/100,ha_ot:Math.round(ha_ot*100)/100,diff,pdiff:Math.round(diff/ha_rtk*1000)/10,n_ot:dets.length,dets});
        }
      }
      // ---- Labores repetidas que SUMANDO pasan el lote ----
      // El exceso de arriba compara el plan contra la OT mas grande (max), no contra la suma: dos
      // pasadas de 24,22 ha sobre un lote de 24,22 dan exceso cero y el caso no aparece en ningun
      // lado. Y es justamente donde conviene mirar: que la MISMA labor se haya cargado dos veces y
      // entre las dos pasen el lote significa que se rehizo sobre superficie ya trabajada.
      // Se agrupa por labor normalizada (claveLaborAvance, la misma del avance) para que dos
      // nombres de la misma labor no queden como labores distintas.
      // Solo los estadios donde repetir una labor es un hallazgo (REPETIDAS_ESTADIOS, hoy solo
      // Preparacion de Suelo): un cuidado se repite por diseno agronomico. El filtro va por OT y no
      // por grupo, asi que una labor con una OT en Preparacion y otra en Cuidados deja de contar
      // como repeticion — que es lo correcto: son dos momentos del ciclo, no la misma pasada dos
      // veces.
      const porLabor={};
      // Se descartan tambien las OT que declaran su propio sobrepase (ver sobrepaseDeclarado): si
      // la superficie de mas ya esta explicada, sumarla contra el plan vuelve a alertar lo mismo.
      g.filter(o=>REPETIDAS_ESTADIOS.indexOf(estadioAvance(o))>=0 && !sobrepaseDeclarado(o))
       .forEach(o=>{ const lk=claveLaborAvance(o.serv); (porLabor[lk]=porLabor[lk]||{serv:o.serv||'-',ots:[]}).ots.push(o); });
      Object.values(porLabor).forEach(v=>{
        if(v.ots.length<2) return;                      // una sola OT no es repeticion
        const suma=Math.round(v.ots.reduce((s,o)=>s+haTrabajada(o),0)*100)/100;
        const exc=Math.round((suma-ha_rtk)*100)/100;
        if(exc<=EXCESO_MINIMO_HA) return;               // terminar un lote en dos tandas es normal
        if(suma<=topeLote(v.serv,ha_rtk)+0.01) return;  // misma tolerancia por servicio que arriba
        repetidas.push({cult:c, lote:g[0].lote, serv:v.serv,
          ha_rtk:Math.round(ha_rtk*100)/100, suma, exceso:exc,
          pdiff:Math.round(exc/ha_rtk*1000)/10, n_ot:v.ots.length,
          dets:v.ots.slice().sort((a,b)=>haTrabajada(b)-haTrabajada(a))
            .map(o=>({ot:o.ot, act:o.estadio||'-', serv:o.serv||'-', ha:haTrabajada(o), estado:o.estado, fr:o.fr}))});
      });
    }
  });
  exceso.sort((a,b)=>b.diff-a.diff);
  sinrtk.sort((a,b)=> a.cult<b.cult?-1:a.cult>b.cult?1:(a.lote<b.lote?-1:1));
  cancelados.sort((a,b)=> a.cult<b.cult?-1:a.cult>b.cult?1:(a.lote<b.lote?-1:1));
  repetidas.sort((a,b)=>b.exceso-a.exceso);
  // `peor` = el lote que define la severidad del hallazgo en el Resumen Ejecutivo, elegido por
  // PORCENTAJE de exceso y no por hectareas: +3,53 ha sobre un lote de 1,83 es un error de carga,
  // +14,44 sobre uno de 78,18 es un desborde de trabajo. Viaja como objeto, con el lote y SUS dos
  // numeros juntos, justamente para que no se pueda volver a armar una frase con las hectareas de
  // un lote y el porcentaje de otro (era el caso hasta el 21/09/2026: "Mayor caso: +14,44 ha (193%
  // de exceso)" mezclaba el 204, que excede 18,5%, con el .34A, que excede 192,9%).
  const peor = exceso.length
    ? exceso.reduce((a,b)=> b.pdiff>a.pdiff ? b : a)
    : null;
  // ---- Cuales de estos casos son NUEVOS ----
  // "Nuevo" = no estaba en la exportacion anterior. La clave de un lote en exceso es cultivo+lote;
  // la de una labor repetida es cultivo+lote+servicio, porque el mismo lote puede tener dos labores
  // repetidas distintas y son dos hallazgos distintos.
  //
  // No se compara por hectareas ni por porcentaje a proposito: un lote que ya estaba y que hoy
  // excede un poco mas NO es un hallazgo nuevo, es el mismo de siempre. Lo que interesa avisar es
  // la aparicion, que es lo unico que pide una revision que antes no se hizo.
  //
  // Sin baseline (null) nadie queda marcado: mejor no avisar nada que avisar que TODO es nuevo la
  // primera vez que se carga el archivo.
  const baseLotes = new Set((excesoBaseline && excesoBaseline.lotes) || []);
  const baseRepetidas = new Set((excesoBaseline && excesoBaseline.repetidas) || []);
  const hayBaseline = !!excesoBaseline;
  exceso.forEach(e=>{ e.nuevo = hayBaseline && !baseLotes.has(e.cult+'|'+e.lote); });
  repetidas.forEach(r=>{ r.nuevo = hayBaseline && !baseRepetidas.has(r.cult+'|'+r.lote+'|'+r.serv); });
  const nuevosExceso=exceso.filter(e=>e.nuevo), nuevasRepetidas=repetidas.filter(r=>r.nuevo);
  // ---- OT a las que les cambiaron la labor en esta subida de datos ----
  // No se calcula aca: viene resuelto en el baseline (ver tools/baseline.mjs). Para saberlo hay que
  // tener abiertas las DOS exportaciones del .xlsx, y el tablero solo ve la actual.
  // Es el rastro de las correcciones de carga hechas en Albor, que si no se pierden al pisarse el
  // archivo. Se le agrega `serv` —la labor que dice AHORA— para que los filtros de Control de
  // Hectareas puedan tratarlo como a cualquier otra fila; `de` y `a` quedan tal cual para mostrar
  // el antes y el despues.
  // Sin baseline queda vacio, igual que las marcas de "nuevo": el modulo funciona igual.
  const ot_cambiadas = ((excesoBaseline && excesoBaseline.ot_cambiadas) || [])
    .map(c=>({...c, serv:c.a}));
  const exc_kpi={n:exceso.length, ha:Math.round(exceso.reduce((s,e)=>s+e.diff,0)*100)/100,
    n_sinrtk:sinrtk.length,
    peor: peor ? {cult:peor.cult, lote:peor.lote, diff:peor.diff, pdiff:peor.pdiff, ha_rtk:peor.ha_rtk} : null,
    n_repetidas:repetidas.length,
    ha_repetidas:Math.round(repetidas.reduce((s,r)=>s+r.exceso,0)*100)/100,
    // hay_baseline distingue "no hay ninguno nuevo" de "no se pudo comparar": sin esto, un fallo de
    // descarga se leeria en pantalla como una campania sin novedades.
    hay_baseline:hayBaseline,
    baseline_fecha:(excesoBaseline && excesoBaseline.exportacion_base) || null,
    n_nuevos:nuevosExceso.length,
    ha_nuevos:Math.round(nuevosExceso.reduce((s,e)=>s+e.diff,0)*100)/100,
    n_nuevas_repetidas:nuevasRepetidas.length,
    ha_nuevas_repetidas:Math.round(nuevasRepetidas.reduce((s,r)=>s+r.exceso,0)*100)/100,
    n_ot_cambiadas:ot_cambiadas.length};
  return {exceso,sinrtk,cancelados,repetidas,ot_cambiadas,exc_kpi};
}
