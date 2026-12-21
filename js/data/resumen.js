// ================== DATOS · RESUMEN EJECUTIVO ==================
// Alimenta exclusivamente la pestaña Resumen Ejecutivo. Se calcula UNA sola vez aca (no en
// render.js) y SIEMPRE reutiliza colecciones ya construidas por los demas dominios — nunca se
// vuelve a recorrer OTS/rows desde cero.

// Rotulo de la maquina cuando la OT no tiene ningun movimiento de combustible vinculado. No es un
// error del dato: consultaInsumos no llega hasta el fondo del historico y las campanias viejas
// quedan sin cubrir (ver combustible_por_ot, combustible.js).
const MAQ_SIN_VINCULO = 'Sin movimiento de combustible vinculado';

// Suma una OT de combustible operativo al desglose por maquina de su fila. El vinculo sale de
// combustible_por_ot (combustible.js), indexado por la REFERENCIA de la OT — o.lines[0].ref, el
// mismo "2026 - OT - 2687" que consultaInsumos trae en referenciaOrigen. Nunca por numero de OT,
// que se repite entre campanias.
// Sin indice, o con la OT ausente del indice, la OT va a un renglon aparte: no se reparte entre
// las demas maquinas ni se descarta, porque la suma de los renglones tiene que seguir dando el
// importe de la fila.
function acumularMaquinaOT(d, o, combustiblePorOT){
  const ref = (o.lines && o.lines[0]) ? o.lines[0].ref : '';
  const mov = (combustiblePorOT && ref) ? combustiblePorOT[ref] : null;
  const nombre = mov ? mov.maquina : MAQ_SIN_VINCULO;
  if(!d.maqMap) d.maqMap = {};
  const m = d.maqMap[nombre] ||
    (d.maqMap[nombre] = {maquina:nombre, vinculada:!!mov, ot:0, litros:0, costo:0, destinos:{}});
  m.ot++; m.costo += o.imp; m.litros += mov ? mov.litros : 0;
  const destino = o.estadio || '(Sin estadio)';
  m.destinos[destino] = (m.destinos[destino]||0) + o.imp;
}

// Cierra el desglose: ordena por importe (mismo criterio que las filas de arriba) y rotula cada
// maquina con el destino que explica la mayor parte de su gasoil. El "y otros" no es un adorno —
// aparece cuando ese destino principal no llega al 70% del importe de la maquina, para no dar por
// unico un uso que en realidad esta repartido (la Excavadora Sany, por ejemplo, reparte su gasoil
// entre cinco estadios y ninguno pasa del 47%).
function cerrarMaquinasDetalle(d){
  if(!d.maqMap) return [];
  return Object.values(d.maqMap).map(m=>{
    const orden = Object.keys(m.destinos).sort((a,b)=>m.destinos[b]-m.destinos[a]);
    const top = orden[0] || '';
    const parcial = !!top && m.costo>0 && (m.destinos[top]/m.costo) < 0.7;
    return {maquina:m.maquina, vinculada:m.vinculada, ot:m.ot, costo:m.costo,
      litros:Math.round(m.litros*100)/100,
      destino: top ? (parcial ? top+' y otros' : top) : ''};
  }).sort((a,b)=>b.costo-a.costo);
}

// Gastos Operativos: costo de las OT confirmadas de las actividades no agricolas de OPERATIVAS.
// `combustiblePorOT` (D.combustible_por_ot) es opcional: solo alimenta el desglose por maquina de
// la fila de combustible. Sin el, la seccion se calcula exactamente igual que siempre.
function construirOperativas(OTS, costo_total, combustiblePorOT){
  // ---- OPERATIVAS ----
  // "Gastos operativos" = costo de OT Confirmadas cuya Actividad es una de las categorías no
  // agrícolas de OPERATIVAS (config.js) — MISMA clasificación y fórmula (o.imp) que ya usaba esta
  // sección desde siempre, nunca se inventa una nueva. `detalle` agrupa esas mismas OT por
  // (Servicio, Contratista) dentro de cada categoría — mismo criterio de agrupación/marcadores
  // '(Labor Propia)'/'(Sin contratista)' que ya usa `dmap` en Servicios más abajo — para el
  // desglose expandible de la sección "Gastos Operativos" del Resumen Ejecutivo. `otConfirmadas`
  // es la cantidad de OT que efectivamente componen `costo` (las Confirmadas); no confundir con
  // el total de OT de la categoría en cualquier estado, que no aporta al importe.
  const operativas=OPERATIVAS.map(c=>{
    const sub=OTS.filter(o=>o.act.toUpperCase()===c);
    if(!sub.length) return null;
    const conf=sub.filter(o=>o.estado==='Confirmado');
    const costo=conf.reduce((s,o)=>s+o.imp,0);
    const detMap={};
    // OT operativas sin Servicio cargado: verificado contra el dato real, son 100% consumo de
    // GASOIL (líneas de Insumo sin ninguna labor) — se rotulan como tal en vez del genérico
    // "(Sin servicio)", a pedido del usuario.
    conf.forEach(o=>{
      const contratista = o.contr && o.contr.trim() ? o.contr.trim() : (o.tercero>0 ? '(Sin contratista)' : '(Labor Propia)');
      const servicioLabel = o.serv || 'Gasto de combustible operativo';
      const key=servicioLabel+'|'+contratista;
      if(!detMap[key]) detMap[key]={servicio:servicioLabel,contratista,ot:0,costo:0};
      const d=detMap[key]; d.ot++; d.costo+=o.imp;
      // Segundo nivel SOLO para la fila de combustible: las OT sin Servicio no tienen ninguna
      // labor cargada y su costo es integramente GASOIL (verificado contra el dato: las 769 de
      // 26/27 traen una sola linea, de GASOIL), asi que litros e importe del desglose cierran
      // con la fila. Las OT CON servicio no entran: hoy ninguna tiene movimiento de combustible
      // vinculado, y colgarles litros de un importe que ademas incluye labor e insumos seria
      // mezclar dos cosas distintas.
      if(!o.serv) acumularMaquinaOT(d, o, combustiblePorOT);
    });
    // Filas con costo ~0 (ej. "CONSTRUCCION PUENTES LABOR PROPIA": horas de labor propia sin
    // costo cargado) se excluyen del desglose — mostrarían US$ 0,00 sin aportar nada al total, a
    // pedido del usuario. Umbral <0.005 porque fmtUSD redondea a 2 decimales: cualquier resto por
    // debajo de eso ya se ve como 0,00 en pantalla.
    const detalle=Object.values(detMap).filter(d=>Math.abs(d.costo)>=0.005).sort((a,b)=>b.costo-a.costo);
    // El mapa de trabajo no viaja en el paquete: queda la lista ya ordenada y rotulada.
    detalle.forEach(d=>{ d.maquinas=cerrarMaquinasDetalle(d); delete d.maqMap; });
    return {nombre:c,otConfirmadas:conf.length,costo,part:costo_total?Math.round(costo/costo_total*1000)/10:0,detalle};
  }).filter(Boolean).sort((a,b)=>b.costo-a.costo);
  const oper_costo=operativas.reduce((s,o)=>s+o.costo,0);
  const oper_part=Math.round(operativas.reduce((s,o)=>s+o.part,0)*10)/10;
  // % de cada categoría sobre el TOTAL OPERATIVO (oper_costo) — base distinta de `part` (arriba),
  // que es el % sobre el costo total DE TODA LA CAMPAÑA. Se calcula en un segundo paso porque
  // necesita oper_costo ya sumado. Con oper_costo=0 (sin gastos operativos) queda en 0, nunca
  // NaN/Infinity.
  operativas.forEach(o=>{ o.partOperativo = oper_costo ? Math.round(o.costo/oper_costo*1000)/10 : 0; });
  return {operativas,oper_costo,oper_part};
}

function construirResumen(ctx){
  const {OTS,CONF,rows,cultivos,operativas,gastos,exceso,sinrtk,exc_kpi,otsAtrasadas,
    totalAtrasadas,total_ot,ot_conf,costo_total,costo_total_consolidado,costo_por_campania,
    oper_costo,oper_part,TOLERANCIA_ATRASO_DIAS} = ctx;
  // ---- Avance general de campaña (Ha Ejecutadas / Ha Planificadas, todos los cultivos) ----
  // Ya NO se muestra como KPI ni como gráfico (ambos se retiraron a pedido del usuario): la
  // superficie planificada/ejecutada ahora se presenta únicamente dentro de "Detalle de Etapas
  // por Cultivo" (por cultivo y por estadio, ver etapas más arriba). Este promedio general se
  // conserva SOLO porque la regla de "posibles problemas" crop_underperformance lo sigue usando
  // como referencia de comparación (avance del cultivo vs. avance general) — pctSeguro() evita
  // la división por cero devolviendo null en vez de inventar un 0%.
  const resumen_avance = pctSeguro(
    Math.round(cultivos.reduce((s,c)=>s+c.ha_ejec,0)*100)/100,
    Math.round(cultivos.reduce((s,c)=>s+c.ha_plan,0)*100)/100);

  // ---- Estado de las OT: categorías REALES encontradas en consultaOT (no una lista fija) — los 3
  // estados conocidos (Confirmado/En Ejecución/Pendiente) en orden fijo, y cualquier otro valor
  // real que aparezca se agrupa como "Otros" (con el detalle de qué valores incluye, nunca oculto).
  const OT_ESTADO_ORDEN=['Confirmado','En Ejecución','Pendiente'];
  const otEstadoCount={};
  OTS.forEach(o=>{ const e=o.estado||'(Sin estado)'; otEstadoCount[e]=(otEstadoCount[e]||0)+1; });
  const otrosEstadosNombres=Object.keys(otEstadoCount).filter(e=>!OT_ESTADO_ORDEN.includes(e));
  const nOtrosEstados=otrosEstadosNombres.reduce((s,e)=>s+otEstadoCount[e],0);
  const resumen_estadosOT=[
    ...OT_ESTADO_ORDEN.filter(e=>otEstadoCount[e]).map(e=>({estado:e,n:otEstadoCount[e]})),
    ...(nOtrosEstados?[{estado:'Otros',n:nOtrosEstados,detalle:otrosEstadosNombres.join(', ')}]:[]),
  ].map(e=>({...e,pct:pctSeguro(e.n,total_ot)||0}));

  // ---- Actividad operacional por mes: cantidad de OT CONFIRMADAS por mes de Fecha Real (mismo
  // campo/criterio que ya usa Servicios para agrupar por mes — o.fr.getMonth()+1). Se usa conteo
  // de OT y no hectáreas: no todas las OT traen Has. Reales (solo las de tierra/RTK_CROPS), así
  // que un total en hectáreas dejaría meses enteros en 0 aunque hubo actividad real. Se etiqueta
  // explícitamente como "OT" en el render para que no se confunda con hectáreas. Fechas inválidas
  // (fr null) se excluyen, igual criterio que el resto del dashboard; orden cronológico (mesnum),
  // nunca alfabético.
  // Se agrega el COSTO del mes junto al conteo. Sale del mismo o.imp que suma costo_total unas
  // lineas mas abajo (CONF.reduce((s,o)=>s+o.imp,0)) y se acumula en este mismo recorrido, asi
  // que no agrega una pasada sobre las OT. Lo consume el grafico de la portada; el conteo de OT
  // sigue siendo el que alimenta el grafico de columnas, que no cambia.
  const resumenActMap={}, resumenCostoMap={};
  CONF.forEach(o=>{ if(!o.fr) return; const m=o.fr.getMonth()+1;
    resumenActMap[m]=(resumenActMap[m]||0)+1;
    resumenCostoMap[m]=(resumenCostoMap[m]||0)+o.imp; });
  const resumen_actividadMensual=Object.keys(resumenActMap).map(Number).sort((a,b)=>a-b)
    .map(m=>({mesnum:m,lbl:MES[m],otConfirmadas:resumenActMap[m],costo:resumenCostoMap[m]||0}));

  // Serie aparte para el grafico de la tarjeta "Ordenes cargadas": cuenta TODAS las OT por mes de
  // Fecha Teorica, confirmadas o no. Va SEPARADA de actividadMensual a proposito, no por descuido:
  // esa otra lista la consume el grafico de columnas de "Actividad por mes", que es de OT
  // confirmadas por Fecha Real. Meter acá un mes que solo tiene OT cargadas le agregaria a ese
  // grafico una columna en cero que hoy no tiene.
  const resumenCargMap={};
  OTS.forEach(o=>{ if(!o.ft) return; const m=o.ft.getMonth()+1; resumenCargMap[m]=(resumenCargMap[m]||0)+1; });
  const resumen_cargadasMensual=Object.keys(resumenCargMap).map(Number).sort((a,b)=>a-b)
    .map(m=>({mesnum:m,lbl:MES[m],otCargadas:resumenCargMap[m]}));

  // ---- "Quién hizo qué": el mismo trabajo confirmado agrupado de tres maneras ----
  // Contratista, servicio y lote salen de UNA sola pasada sobre las OT confirmadas, no de tres.
  // El lote se guarda como "CULTIVO · lote" porque el numero de lote se repite entre cultivos: el
  // .52A de sorgo y el de arroz son dos parcelas distintas y sumarlas seria inventar una.
  // Cada grupo lleva las dos medidas (cantidad de OT e importe) para que cambiar de medida en
  // pantalla no obligue a recorrer las OT de nuevo. No se ordena aca: el orden depende de la
  // medida que se este mirando, y eso lo decide el render.
  const rankClave = {
    contr: o => o.contr,
    serv:  o => o.serv,
    lote:  o => o.lote ? (o.act+' · '+o.lote) : '',
  };
  // Se guardan DOS importes por grupo, no uno:
  //   costo    = la OT entera (servicio + insumos), que es lo que cuesta el trabajo en el lote;
  //   servicio = solo las lineas de labor (propia + tercero), que es lo que se le paga a quien
  //              hizo el trabajo. Los insumos los pone la empresa, no el contratista.
  // La diferencia no es menor: Agro Continental da 1.738.802,84 con los insumos adentro y
  // 549.748,52 de servicio — la cifra de servicio es la que coincide con la pestaña Servicios.
  // Verificado sobre el .xlsx del 26/10: en las 2.815 OT confirmadas, imp == propia+tercero+insumos
  // sin una sola excepcion, asi que las dos cifras salen de la misma suma partida en dos.
  const rankMap = {contr:{}, serv:{}, lote:{}};
  CONF.forEach(o=>{
    for(const dim in rankClave){
      const k = rankClave[dim](o);
      if(!k) continue;
      const g = rankMap[dim][k] || (rankMap[dim][k] = {k, ot:0, costo:0, servicio:0});
      g.ot++; g.costo += o.imp; g.servicio += o.propia + o.tercero;
    }
  });
  const resumen_ranking = {};
  for(const dim in rankMap) resumen_ranking[dim] = Object.values(rankMap[dim]);

  // ---- Las ultimas OT confirmadas, para la cinta de la portada ----
  // Mismo recorte que hace Airo en su propia cinta (minga.js:1866): confirmadas, con servicio
  // cargado y sin las Actividades operativas. Las dos exclusiones NO son cosmeticas:
  //  - sin tieneServ la fila no tendria que mostrar (el rotulo de la cinta ES el servicio), y
  //  - una OT operativa no es trabajo de campo, que es lo que la cinta esta contando.
  // Se ordena por Fecha Real descendente; a igual fecha, por numero de OT descendente, para que
  // el orden sea estable y no dependa de como vinieron las filas del Excel. Las que no tienen
  // Fecha Real quedan fuera: sin fecha no hay "ultima".
  // El corte en 14 es el alto de la columna, no un criterio: la lista se desvanece abajo con una
  // mascara y lo que sobra no se llega a leer.
  const resumen_ultimasConfirmadas = CONF
    .filter(o=>o.fr && o.tieneServ && !/operativ/i.test(o.act||''))
    .sort((a,b)=>(b.fr-a.fr) || (Number(b.ot)-Number(a.ot)))
    .slice(0,14)
    .map(o=>({ot:o.ot, serv:o.serv, act:o.act, lote:o.lote, contr:o.contr, fr:o.fr, imp:o.imp}));

  // ---- Posibles problemas en la campaña: reglas separadas y trazables, cada una produce 0..N
  // tarjetas con severidad (critica/alta/media/informativa), reutilizando SIEMPRE una colección ya
  // calculada arriba (nunca se recorren OTS/rows de nuevo). Los umbrales usados están en
  // config.js (RESUMEN_*), no hardcodeados acá. Ninguna regla afirma una conclusión definitiva
  // sobre el campo — todas se redactan como desviación/posible problema para revisión.
  const RP=[];

  // 1) OT atrasadas — MISMA lógica exacta que Alertas Operacionales (otsAtrasadas/totalAtrasadas
  // ya calculados arriba). Severidad = la del atraso MÁXIMO encontrado (otsAtrasadas ya viene
  // ordenado desc por días). "OT Pendientes" no es lo mismo que "OT Atrasadas": acá solo entran
  // las que además tienen Fecha Teórica vencida, igual que en Alertas Operacionales.
  if(otsAtrasadas.length){
    // maxDias = días CRUDOS transcurridos (sin descontar la tolerancia de 3 días) — misma base
    // que la severidad de color de fila de Alertas Operacionales (umbrales 7/15/30 documentados).
    const maxDias=otsAtrasadas[0].diasTranscurridos;
    const sev = maxDias>30?'critica':(maxDias>15?'alta':(maxDias>7?'media':'informativa'));
    const porServicio={}; otsAtrasadas.forEach(a=>{ const k=a.serv&&a.serv!=='-'?a.serv:'(Sin servicio)'; porServicio[k]=(porServicio[k]||0)+1; });
    const top=Object.entries(porServicio).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([k,v])=>k+' ('+v+')').join(', ');
    RP.push({id:'delayed_work_orders', severidad:sev, titulo:'Órdenes de trabajo atrasadas',
      descripcion:otsAtrasadas.length+' OT (Pendiente o En Ejecución) con más de '+TOLERANCIA_ATRASO_DIAS+' día(s) posteriores a su Fecha Teórica. Atraso máximo: '+maxDias+' día(s).',
      metrica:otsAtrasadas.length+' OT', contexto:'Servicios más afectados: '+top,
      accion:'Ver Alertas Operacionales', destinoTab:5, impacto:otsAtrasadas.length});
  }

  // 2) Cultivos con avance por debajo del promedio de campaña — desviación RELATIVA (avance del
  // cultivo vs. avance general en hectáreas), nunca contra una curva agronómica o fecha objetivo
  // que no existe en los archivos. Rotulado explícitamente como desviación relativa, no como
  // atraso agronómico confirmado. No se asigna un destino de pestaña: el detalle ya está a la
  // vista en el gráfico "Avance por Cultivo" de esta misma página.
  if(resumen_avance!=null){
    cultivos.filter(c=>c.tiene_rtk).forEach(c=>{
      const diff=resumen_avance-c.avance;
      if(diff>=RESUMEN_DESVIACION_CULTIVO_MEDIA){
        const sev = diff>=RESUMEN_DESVIACION_CULTIVO_ALTA?'alta':'media';
        const nombreCap=c.nombre.charAt(0)+c.nombre.slice(1).toLowerCase();
        RP.push({id:'crop_underperformance', severidad:sev,
          titulo:nombreCap+': avance por debajo del promedio de la campaña',
          descripcion:'Avance de '+Math.round(c.avance)+'% vs. '+Math.round(resumen_avance)+'% general — desviación relativa, no confirma atraso agronómico.',
          metrica:Math.round(c.avance)+'%', contexto:fmt2(c.ha_ejec)+' de '+fmt2(c.ha_plan)+' ha ejecutadas',
          accion:null, destinoTab:null, impacto:diff});
      }
    });
  }

  // 3) Superficie ejecutada superior al plan — reutiliza exceso/exc_kpi ya calculados en Control
  // de Hectáreas, sin recalcular nada. Severidad según el % de exceso del PEOR caso encontrado.
  if(exc_kpi.n){
    // La severidad sale del PORCENTAJE del peor lote, y el contexto nombra a ESE lote con sus dos
    // numeros propios (exc_kpi.peor, ver cultivos.js). Antes el texto tomaba las hectareas del lote
    // que mas hectareas excedia y el porcentaje del que mas porcentaje excedia: eran dos lotes
    // distintos y la frase describia uno que no existe.
    const peor = exc_kpi.peor;
    const pctMayor = peor ? peor.pdiff : 0;
    const sev = pctMayor>=RESUMEN_SOBREEJECUCION_CRITICA?'critica':(pctMayor>=RESUMEN_SOBREEJECUCION_ALTA?'alta':'media');
    RP.push({id:'crop_overexecution', severidad:sev, titulo:'Superficie ejecutada superior al plan',
      descripcion:exc_kpi.n+' lote(s) con hectáreas ejecutadas por encima de lo planificado (plan de cultivo).',
      metrica:'+'+fmt2(exc_kpi.ha)+' ha',
      contexto: peor ? 'Mayor caso: '+peor.cult+' '+peor.lote+' · +'+fmt2(peor.diff)+' ha sobre '+fmt2(peor.ha_rtk)+' (+'+Math.round(peor.pdiff)+'%)' : '',
      accion:'Ver Control de Hectáreas', destinoTab:4, impacto:exc_kpi.ha});
  }

  // 3b) Excesos que APARECIERON con esta subida de datos — los que no estaban en la exportacion
  // anterior (ver exceso-baseline.json y construirControlHectareas). Es una tarjeta aparte de la
  // de arriba a proposito: aquella dice cuanto exceso hay acumulado en la campaña, esta dice que
  // reviso hoy y no revise ayer. Con 20 lotes en la lista, saber cuales son los 2 nuevos es la
  // diferencia entre mirar el panel y no mirarlo.
  //
  // Solo aparece si HAY baseline: sin comparacion posible no se afirma que no hay novedades.
  // Cuenta las dos cosas que vigila Control de Hectareas (lotes en exceso y labores repetidas)
  // porque las dos son "un caso nuevo para revisar", aunque se calculen distinto.
  if(exc_kpi.hay_baseline && (exc_kpi.n_nuevos || exc_kpi.n_nuevas_repetidas)){
    const partes=[];
    if(exc_kpi.n_nuevos) partes.push(exc_kpi.n_nuevos+' lote(s) con superficie sobre el plan de cultivo (+'+fmt2(exc_kpi.ha_nuevos)+' ha)');
    if(exc_kpi.n_nuevas_repetidas) partes.push(exc_kpi.n_nuevas_repetidas+' labor(es) repetida(s) (+'+fmt2(exc_kpi.ha_nuevas_repetidas)+' ha)');
    const total=exc_kpi.n_nuevos+exc_kpi.n_nuevas_repetidas;
    // Severidad por cantidad, no por hectareas: un caso nuevo se revisa igual sea de 1 ha o de 50,
    // y lo que satura es la cantidad de casos a mirar, no su tamaño.
    const sev = total>=5?'alta':(total>=2?'media':'informativa');
    RP.push({id:'new_overexecution', severidad:sev, titulo:'Excesos de superficie nuevos',
      descripcion:total+' caso(s) que no estaban en la exportación anterior'
        +(exc_kpi.baseline_fecha?' ('+exc_kpi.baseline_fecha+')':'')+'.',
      metrica:total+' nuevo(s)', contexto:partes.join(' · '),
      accion:'Ver Control de Hectáreas', destinoTab:4, impacto:exc_kpi.ha_nuevos+exc_kpi.ha_nuevas_repetidas});
  }

  // 4) OT sin correspondencia en el plan — reutiliza sinrtk ya calculado en Control de Hectáreas.
  if(sinrtk.length){
    const porCultivo={}; sinrtk.forEach(r=>{ porCultivo[r.cult]=(porCultivo[r.cult]||0)+1; });
    const top=Object.entries(porCultivo).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([k,v])=>k+' ('+v+')').join(', ');
    const sev = sinrtk.length>=RESUMEN_SINRTK_ALTA?'alta':'media';
    RP.push({id:'unmatched_orders', severidad:sev, titulo:'OT sin correspondencia en el plan de cultivo',
      descripcion:sinrtk.length+' OT cargadas en lotes que no existen en el plan de cultivo.',
      metrica:sinrtk.length+' OT', contexto:'Principales cultivos: '+top,
      accion:'Ver Control de Hectáreas', destinoTab:4, impacto:sinrtk.length});
  }

  // 5) Cultivos planificados sin ejecución registrada — posible gracias al fix de "cultivos" de
  // arriba (ya no se descartan los que no tienen ninguna OT todavía). Redactado como "sin
  // ejecución REGISTRADA": no afirma que el trabajo físico no se haya realizado.
  cultivos.filter(c=>c.tiene_rtk && c.ha_ejec<=0).forEach(c=>{
    const nombreCap=c.nombre.charAt(0)+c.nombre.slice(1).toLowerCase();
    RP.push({id:'inactive_planned_crops', severidad:'media', titulo:nombreCap+': sin ejecución registrada',
      descripcion:'Tiene '+fmt2(c.ha_plan)+' ha planificadas y 0 ha ejecutadas en OT confirmadas.',
      metrica:fmt2(c.ha_plan)+' ha planificadas', contexto:'No implica necesariamente que el trabajo físico no se haya realizado.',
      accion:null, destinoTab:null, impacto:c.ha_plan});
  });

  // 6) Concentración elevada del gasto — generalización de la vieja verificación fija de "1°/2°
  // Disco": acá se busca dinámicamente qué LABOR real concentra más costo (reutilizando `gastos`,
  // ya agregado por labor/mes) en vez de un nombre de labor hardcodeado, para que siga
  // funcionando si cambian los nombres de labor de una campaña a otra.
  if(costo_total>0){
    const porLabor={};
    gastos.forEach(g=>{ porLabor[g.labor]=(porLabor[g.labor]||0)+g.propia+g.tercero+g.insumos; });
    const top=Object.entries(porLabor).sort((a,b)=>b[1]-a[1])[0];
    if(top){
      const pct=Math.round(top[1]/costo_total*1000)/10;
      if(pct>=RESUMEN_CONCENTRACION_GASTO){
        const sev = pct>=RESUMEN_CONCENTRACION_GASTO_ALTA?'alta':'media';
        RP.push({id:'high_cost_concentration', severidad:sev, titulo:'Concentración elevada del gasto en "'+top[0]+'"',
          descripcion:'Una sola labor concentra '+pct+'% del costo ejecutado de la campaña — para revisión, no implica error.',
          metrica:pct+'%', contexto:'US$ '+fmtUSD(top[1])+' de US$ '+fmtUSD(costo_total)+' del total',
          accion:'Ver Servicios', destinoTab:1, impacto:pct});
      }
    }
  }

  // 7) Datos incompletos o inconsistentes — solo se cuentan campos que SÍ son obligatorios según
  // la estructura real: Actividad (sin ella la OT no entra en ningún cultivo ni área operativa) y
  // Fecha Teórica (sin ella nunca puede detectarse como atrasada). El campo Servicio NO se cuenta
  // acá: hay OT reales sin Servicio por diseño (las de gasoil, ver gasOT) — no es un dato faltante.
  const otSinActividad=OTS.filter(o=>!o.act).length;
  const otSinFechaTeorica=OTS.filter(o=>!o.ft).length;
  if(otSinActividad || otSinFechaTeorica){
    const partes=[];
    if(otSinActividad) partes.push(otSinActividad+' OT sin Actividad/Cultivo');
    if(otSinFechaTeorica) partes.push(otSinFechaTeorica+' OT sin Fecha Teórica');
    const nTot=otSinActividad+otSinFechaTeorica;
    const sev = total_ot && (nTot/total_ot*100)>=RESUMEN_DATOS_INCOMPLETOS_PCT ? 'media' : 'informativa';
    RP.push({id:'missing_or_invalid_data', severidad:sev, titulo:'Datos incompletos en algunas OT',
      descripcion:partes.join(' · ')+'.', metrica:nTot+' OT', contexto:'Puede limitar la precisión de otros indicadores (avance, atrasos).',
      accion:null, destinoTab:null, impacto:nTot});
  }

  const SEV_ORDEN={critica:0,alta:1,media:2,informativa:3};
  RP.sort((a,b)=>(SEV_ORDEN[a.severidad]-SEV_ORDEN[b.severidad])||(b.impacto-a.impacto));

  const resumen = {
    // Solo los 3 KPIs operativos/financieros generales — las hectáreas planificadas/ejecutadas y
    // el avance general se retiraron de esta fila (ver "Detalle de Etapas por Cultivo" para esa
    // información, ahora desglosada por cultivo y por estadio en vez de un total de campaña).
    // "Gasto No Agrícola" (antes un 4to KPI acá) se retiró a pedido del usuario: mezclaba un
    // concepto parcial (solo Actividades operativas/no-agrícolas) con el resto del gasto sin dar
    // trazabilidad de a qué corresponde el resto. D.oper_costo/D.oper_part NO se tocan: los sigue
    // usando la sección "Gastos Operativos" (renderGastosOperativos, antes "Distribución del
    // Gasto: Áreas No Agrícolas").
    kpis:{
      otAtrasadas:totalAtrasadas, otConfirmadas:ot_conf,
      // Costo Ejecutado = importe de las OT confirmadas DE ESTA campania, la misma que produjo
      // otConfirmadas y otAtrasadas. Antes salia de costo_total_consolidado (la suma de todas las
      // campanias de consultaOT), pero desde que el Resumen Ejecutivo tiene su propio selector de
      // Campaña ese numero mezclaba campanias dentro de una vista que representa una sola: con el
      // selector en 25/26 el costo seguia siendo el de todas juntas. costo_total_consolidado y
      // costo_por_campania se siguen calculando y exponiendo en D para quien los necesite; este KPI
      // ya no los usa. costoPorCampania queda acá como contexto del desglose, sin sumarse.
      costoEjecutado:costo_total,
      costoPorCampania:costo_por_campania,
    },
    estadosOT:resumen_estadosOT,
    actividadMensual:resumen_actividadMensual,
    cargadasMensual:resumen_cargadasMensual,
    ranking:resumen_ranking,
    ultimasConfirmadas:resumen_ultimasConfirmadas,
    problemas:RP,
  };
  return resumen;
}

// ================== RESUMEN EJECUTIVO POR CAMPAÑA ==================
// El Resumen Ejecutivo (y la vista Avance Detallado que cuelga de el) tienen su propio selector de
// Campaña, independiente del resto del dashboard. Aca se arma UN paquete completo por cada campania
// presente en consultaOT, con todo lo que esas dos vistas leen, para que cambiar el selector sea
// elegir un paquete ya calculado y no recalcular nada en render.js.
//
// Mismo patron que construirServiciosPorCampania (servicios.js): la campania vigente NO se
// recalcula — se le pasa el paquete que buildData() ya armo con las colecciones de siempre, asi que
// 26/27 da exactamente los mismos numeros que antes. Las demas campanias se derivan con las MISMAS
// funciones (normalizarFilasOT -> agruparOTS -> construirCultivos/construirOperativas/...), nunca
// con una segunda implementacion en paralelo.
//
// Alcance: estos paquetes los leen SOLO el Resumen Ejecutivo y el Avance Detallado. Servicios,
// Combustible, Insumos, Control de Hectareas, Alertas Operativas y Auditoria siguen consumiendo
// D.exceso / D.alertas / D.gastos / etc., recortados a CAMPANIA_ACTUAL, sin ninguna modificacion.
// Por eso el paquete incluye su PROPIO control de hectareas y sus PROPIAS alertas: los necesitan las
// reglas de Posibles Problemas, y calcularlos aca evita tocar los que consumen esos modulos.
function construirPaqueteResumen(campania, OTS, RTK, RTK_TOT, SERV, combustiblePorOT){
  const CONF = OTS.filter(o=>o.estado==='Confirmado');
  const total_ot = OTS.length, ot_conf = CONF.length;
  const costo_total = CONF.reduce((s,o)=>s+o.imp,0);
  // consultaCultivos trae un solo plan, el de la campania vigente. Una campania CERRADA no se mide
  // contra ese plan ajeno: los lotes rotan y el avance salia en 0 para el cultivo que cambio de
  // parcela (ver sinPlan en construirCultivos). Entra sin plan — hectareas trabajadas y lotes, sin
  // porcentaje.
  const sinPlan = campania!==CAMPANIA_ACTUAL;
  const {cultivos} = construirCultivos(OTS, RTK, RTK_TOT, [], null, sinPlan);
  // Control de Hectareas es, entero, una comparacion contra el plan: para una campania cerrada no
  // hay con que comparar. Se arma vacio llamando a la MISMA funcion con las dos entradas vacias,
  // para no inventar a mano la forma del objeto. Asi las dos reglas de Posibles Problemas que lo
  // leen se quedan calladas en vez de reportar, en 25/26, 1.825 OT "fuera del plan de cultivo" y
  // 726 ha de exceso contra un plan que no es el suyo. Las otras dos reglas del plan
  // (crop_underperformance e inactive_planned_crops) ya se apagan solas: miran c.tiene_rtk, que
  // con ha_plan en 0 es false.
  const {exceso,sinrtk,exc_kpi} = construirControlHectareas(sinPlan?[]:OTS, sinPlan?{}:RTK);
  const {otsAtrasadas,totalAtrasadas,TOLERANCIA_ATRASO_DIAS} = construirAlertas(OTS);
  const {operativas,oper_costo,oper_part} = construirOperativas(OTS, costo_total, combustiblePorOT);
  const resumen = construirResumen({OTS,CONF,cultivos,operativas,gastos:SERV?SERV.gastos:[],
    exceso,sinrtk,exc_kpi,otsAtrasadas,totalAtrasadas,total_ot,ot_conf,costo_total,
    oper_costo,oper_part,TOLERANCIA_ATRASO_DIAS});
  return {campania,total_ot,ot_conf,costo_total,cultivos,operativas,oper_costo,oper_part,resumen};
}

// Un paquete por campania. `vigente` es el de CAMPANIA_ACTUAL, ya armado por buildData() con las
// colecciones de siempre — se reusa tal cual, no se recalcula.
function construirResumenPorCampania(rawTodasCampanias, campanias_ot, RTK, RTK_TOT,
    servicios_campanias, vigente, combustiblePorOT){
  const resumen_campanias = {};
  resumen_campanias[CAMPANIA_ACTUAL] = vigente;
  campanias_ot.forEach(c=>{
    if(c===CAMPANIA_ACTUAL) return;
    const OTS_c = agruparOTS(normalizarFilasOT(rawTodasCampanias.filter(row=>campaniaDeFila(row)===c)));
    // Cada campania se calcula con SUS propias OT y nada mas. Ninguna hereda ni presta OT a otra:
    // la siembra de Zafriña26 se ve en Zafriña26 y no en 26/27 (ver data.js).
    resumen_campanias[c] = construirPaqueteResumen(c, OTS_c, RTK, RTK_TOT, servicios_campanias[c],
      combustiblePorOT);
  });
  return resumen_campanias;
}
