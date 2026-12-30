// ================== BUILD DATA ==================
// Orquestador del modelo de datos del dashboard. La logica de cada dominio vive en js/data/*.js
// (ordenes, cultivos, servicios, combustible, insumos, auditoria, alertas, resumen), que se cargan
// ANTES que este archivo — ver index.html. Aca no se calcula nada: solo se preparan las entradas,
// se llaman las funciones especializadas pasandoles explicitamente lo que necesitan, y se arma el
// objeto final que consume render.js.
//
// El contrato de salida (los nombres de las propiedades devueltas) es el que leen render.js y
// events.js: no se renombra nada aunque internamente venga de otro archivo.
function buildData(raw, proyecciones, insumos, presupuestoInfra, recetas, recetaLabores, excesoBaseline){
  const { combustible: combustibleRaw, existenciaInicial, otros: otrosInsumos, excluidos: insumosExcluidosRaw } = insumos || {};

  // ---- Base compartida ----
  // Plan RTK (consultaCultivos) y las colecciones de OT (consultaOT) que consumen todos los demas
  // dominios. Van primero porque el resto depende de ellas.
  const {RTK,RTK_TOT} = construirPlanRTK(proyecciones);
  const {rawTodasCampanias,campanias_ot,rows,HOY,OTS,CONF,indice_ot_referencia,
    total_ot,ot_conf,totalEnEjecucion,totalPendientes,costo_total} = construirBaseOT(raw);

  // ---- Dominios que solo dependen de la base ----
  // Avance de campo de la campania vigente, con SUS propias OT y nada mas. Ya no se le pasa
  // rawTodasCampanias: la siembra de Zafriña26 (campania '26') se integraba al avance de Maiz 26/27
  // cuando el Resumen Ejecutivo no podia mostrar otra campania, y era la unica forma de verla. Desde
  // que el Resumen tiene su propio selector, Zafriña26 tiene su propia vista y plegarla en 26/27
  // hacia que el maiz figurara sembrado en una campania en la que todavia no se sembro: las dos
  // unicas OT de siembra de maiz (1836 y 1837) son de campania '26', no hay ninguna de 26/27.
  // El 5º argumento es la receta de labores (data/receta-labores-25-26.json): el piso del divisor
  // del avance. Si no se pudo descargar llega null y construirCultivos calcula como siempre.
  const {cultivos,avanceInconsistencias,siembraExcluidas,receta_labores} =
    construirCultivos(OTS, RTK, RTK_TOT, [], recetaLabores);
  const {exceso,sinrtk,cancelados,repetidas,ot_cambiadas,exc_kpi} = construirControlHectareas(OTS, RTK, excesoBaseline);
  const {otsVisibles,otsAtrasadas,totalAtrasadas,TOLERANCIA_ATRASO_DIAS} = construirAlertas(OTS);
  const {auditoria_items,auditoria_metros,auditoria_puentes,auditoria_puentes_horas,auditoria_gastos} =
    construirAuditoriaInfraestructura(rows, presupuestoInfra);
  const insumos_parcela = construirAuditoriaInsumosParcela(rawTodasCampanias);
  // Auditoria de Siembra por Parcela: unica parte del modelo que lee
  // consultaCultivos.hectareasSembradas. Solo compara y clasifica — no alimenta avance ni costos.
  const auditoria_siembra = construirAuditoriaSiembra(OTS, proyecciones);
  // Indice de recetas (data/recetas-insumos-26-27.json). Se arma una sola vez y queda en memoria.
  // NO toca insumos_parcela: la comparacion con receta se resuelve por fila al renderizar, sobre la
  // dosis real que ya calcula ese modulo. Si el JSON no se pudo cargar queda un indice vacio y todo
  // el dashboard sigue igual.
  const recetas_indice = recetas ? construirIndiceRecetas(recetas) : indiceRecetasVacio();

  // ---- Servicios ----
  // SERVICIOS es el paquete de la campania vigente; construirServiciosPorCampania lo reutiliza tal
  // cual (no lo recalcula) y agrega uno por cada campania restante de consultaOT.
  const SERVICIOS = construirServicios(CONF);
  const {gastos,gasoil_sec,meses,gasto_total,gasoil_total,gasoil_litros_total,gmes,glit,
    labores,estadios_labor,contratistas_labor,cultivos_labor,lotes_labor} = SERVICIOS;
  const {servicios_campanias,costo_por_campania,costo_total_consolidado} =
    construirServiciosPorCampania(rawTodasCampanias, campanias_ot, SERVICIOS);

  // ---- Dominios que salen de consultaInsumos ----
  // OJO: consultaInsumos NO se recorta por campania, a diferencia de consultaOT.
  // indice_ot_referencia vincula cada movimiento de combustible con la OT que lo genero
  // (consultaInsumos.referenciaOrigen = consultaOT.referencia). Se arma una sola vez en
  // construirBaseOT y se pasa explicitamente: combustible.js no lee consultaOT por su cuenta.
  const {combustible,combustible_ingresos,combustible_periodos,combustible_anios,
    combustible_fecha_min,combustible_fecha_max,combustible_terceros,
    combustible_litros_total,combustible_n_total,
    combustible_ingresos_litros_total,combustible_ingresos_n_total,combustible_uso,combustible_maquinas,
    combustible_por_ot,
    combustible_transferencias,combustible_transferencias_neto,combustible_transferencias_n,
    combustible_prestamos,combustible_prestamos_saldo,combustible_prestamos_mov,
    combustible_prestamos_neto,
    combustible_existencia_inicial,stock_inicial_combustible} =
    construirCombustible(combustibleRaw, existenciaInicial, indice_ot_referencia);

  const {insumos_ingreso,insumos_consumo,insumos_meses,insumos_tipos,insumos_por_tipo,
    insumos_stock_flujo,insumos_ingreso_mensual,insumos_consumo_mensual} =
    construirInsumos(otrosInsumos);

  // ---- Gastos Operativos ----
  // Va DESPUES de combustible a proposito, aunque solo dependa de OTS: el desglose por maquina
  // de su fila de combustible necesita combustible_por_ot, que recien existe aca. Nada entre
  // medio lee `operativas` — el Resumen Ejecutivo, que es su unico consumidor, se arma mas abajo.
  const {operativas,oper_costo,oper_part} = construirOperativas(OTS, costo_total, combustible_por_ot);

  // ---- Resumen Ejecutivo ----
  // Va ultimo a proposito: reutiliza colecciones ya construidas por los demas dominios y no vuelve
  // a recorrer OTS/rows desde cero.
  const resumen = construirResumen({OTS,CONF,rows,cultivos,operativas,gastos,exceso,sinrtk,exc_kpi,
    otsAtrasadas,totalAtrasadas,total_ot,ot_conf,costo_total,costo_total_consolidado,
    costo_por_campania,oper_costo,oper_part,TOLERANCIA_ATRASO_DIAS});

  // ---- Resumen Ejecutivo por campaña ----
  // El Resumen Ejecutivo y la vista Avance Detallado tienen su propio selector de Campaña,
  // independiente del resto del dashboard (ver construirResumenPorCampania en resumen.js). Se arma
  // un paquete completo por cada campania de consultaOT para que cambiar el selector sea elegir uno
  // ya calculado, sin releer el Excel ni recalcular en render.js.
  // La campania vigente NO se recalcula: se le pasa lo que ya se armo arriba (cultivos, operativas,
  // resumen), asi que no hay dos caminos posibles para los numeros de 26/27.
  // Ningun otro modulo lee estos paquetes.
  const resumen_campanias = construirResumenPorCampania(rawTodasCampanias, campanias_ot, RTK, RTK_TOT,
    servicios_campanias,
    {campania:CAMPANIA_ACTUAL, total_ot, ot_conf, costo_total,
     cultivos, operativas, oper_costo, oper_part, resumen},
    combustible_por_ot);

  return {total_ot,ot_conf,ot_ejec:totalEnEjecucion,ot_pend:totalPendientes,costo_total,cultivos,operativas,oper_costo,oper_part,
    // `repetidas`: la MISMA labor cargada mas de una vez sobre un lote, donde la SUMA de esas
    // OT pasa el plan. No lo detecta `exceso`, que compara el plan contra la OT mas grande.
    exceso,sinrtk,cancelados,repetidas,ot_cambiadas,exc_kpi,alertas:otsVisibles,n_ot_atrasadas:totalAtrasadas,
    auditoria_items,auditoria_metros,auditoria_puentes,auditoria_puentes_horas,auditoria_gastos,
    auditoria_siembra,
    gastos,gasoil_sec,meses,gasto_total,gasoil_total,gasoil_litros_total,gmes,glit,
    labores,estadios_labor,contratistas_labor,cultivos_labor,lotes_labor,
    // Solo para el filtro de Campaña del modulo Servicios (ver render.js: serviciosActivos()).
    campanias_ot,servicios_campanias,campania_actual:CAMPANIA_ACTUAL,
    // Costo ejecutado consolidado de todas las campanias + su desglose. Ya NO alimenta el KPI
    // "Costo Ejecutado" del Resumen Ejecutivo (que ahora muestra el de la campania seleccionada):
    // se conserva calculado y expuesto para cualquier consumidor que necesite el total.
    costo_total_consolidado,costo_por_campania,
    combustible,combustible_litros_total,combustible_n_total,
    combustible_periodos,combustible_anios,combustible_fecha_min,combustible_fecha_max,combustible_terceros,
    combustible_ingresos,combustible_ingresos_litros_total,combustible_ingresos_n_total,
    combustible_uso,combustible_maquinas,combustible_por_ot,
    combustible_transferencias,combustible_transferencias_neto,combustible_transferencias_n,
    combustible_prestamos,combustible_prestamos_saldo,combustible_prestamos_mov,
    combustible_prestamos_neto,
    combustible_existencia_inicial,stock_inicial_combustible,
    insumos_ingreso,insumos_consumo,insumos_meses,insumos_tipos,insumos_por_tipo,
    insumos_stock_flujo,insumos_ingreso_mensual,insumos_consumo_mensual,
    insumos_pendiente_modulo:otrosInsumos||[],
    // Auditoría de Insumos por Parcela (pestaña Auditoría) — mismas filas de consumo del módulo
    // Insumos, cruzadas con la parcela y la OT que las generó. Ningún otro módulo la lee.
    insumos_parcela,
    // Recetas de la campania para el seguimiento de dosis de la Auditoria de Insumos por Parcela.
    // Solo lo lee ese modulo; ningun calculo economico depende de esto.
    recetas: recetas_indice,
    // Filas excluidas del módulo Insumos (hoy solo "Afrecho de Arroz - CH", ver INSUMOS_EXCLUIDOS
    // en config.js) — se conservan crudas acá solo para trazabilidad, ningún render.js las lee.
    insumos_excluidos:insumosExcluidosRaw||[],
    // OT de trabajo por hectareas (avance del Resumen Ejecutivo) sin Has. Reales válido — quedan
    // fuera del cálculo de avance; se conservan acá solo para trazabilidad/depuración.
    avance_inconsistencias:avanceInconsistencias,
    // OT del estadio Siembra que no acreditan avance de siembra (tratamiento de semillas). Solo
    // para trazabilidad: ningun render las lee, y sus costos siguen contando en el resto.
    siembra_excluidas:siembraExcluidas,
    // Que divisor quedo vigente en cada cultivo/estadio y de donde salio (receta propia de la
    // campania anterior o respaldo de los demas cultivos). Cada etapa lleva ademas su propio
    // `receta`, que es lo que lee la pantalla; esto es el indice completo, para auditar.
    receta_labores,
    resumen,
    // Paquetes del Resumen Ejecutivo por campaña (selector propio de esa pestaña y de la vista
    // Avance Detallado). `resumen` de arriba sigue siendo el de CAMPANIA_ACTUAL y es exactamente el
    // mismo objeto que resumen_campanias[CAMPANIA_ACTUAL].resumen.
    resumen_campanias,
    fecha_datos:HOY};
}

