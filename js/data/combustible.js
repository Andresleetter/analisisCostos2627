// ================== DATOS · COMBUSTIBLE ==================
// Modulo Combustible: consumo e ingresos de gasoil y stock inicial. Trabaja sobre las filas de
// consultaInsumos que loader.js ya separo como combustible, y las VINCULA con su Orden de Trabajo
// a traves del indice referencia de OT -> OT que arma ordenes.js (ver mas abajo). El cruce se hace
// una sola vez aca, en la construccion del modelo, nunca al renderizar.
// ---- Maquina que consumio el combustible, deducida de la observacion de la OT ----
// UNICA implementacion del reconocimiento. El catalogo de equivalencias vive en COMBUSTIBLE_MAQUINAS
// (config.js) y no se repite en ningun otro archivo; render.js recibe la maquina ya resuelta.
//
// La lista de variantes se aplana y se ordena de la mas larga a la mas corta UNA sola vez, al
// cargar el script: asi "tr 07 ac" se prueba antes que "tr 07" y gana la coincidencia mas
// especifica. La busqueda es por palabra completa sobre el texto normalizado — nunca por
// coincidencia parcial: sin los espacios de guarda, "d20" coincidiria dentro de otra palabra.
const COMBUSTIBLE_MAQUINA_VARIANTES = COMBUSTIBLE_MAQUINAS
  .flatMap(m=>m.variantes.map(v=>({id:m.id, label:m.label, v:normHdr(v)})))
  .sort((a,b)=>b.v.length-a.v.length);
// Texto listo para buscar: normHdr (minusculas, sin acentos, espacios colapsados) mas la puntuacion
// y los guiones convertidos en espacios, porque el dato real trae la maquina pegada al guion
// ("Desalijo Silo Bolsa -Tr 07 AC") y terminada en punto ("Abastecer generador.").
function textoBuscableObservacion(obs){
  return ' '+normHdr(obs).replace(/[().,;:\-\/]/g,' ').replace(/\s+/g,' ').trim()+' ';
}
// Devuelve la primera entrada del catalogo que aparece en la observacion, o null. Verificado contra
// el dato: ninguna observacion real coincide con dos maquinas distintas.
function maquinaDeObservacion(obs){
  if(!obs) return null;
  const t = textoBuscableObservacion(obs);
  for(const x of COMBUSTIBLE_MAQUINA_VARIANTES){ if(t.includes(' '+x.v+' ')) return {id:x.id, label:x.label}; }
  return null;
}
// ---- Prestamo de combustible, deducido de la observacion del movimiento ----
// Devuelve null cuando la observacion no habla de un prestamo. Nunca se deduce por el tipo de
// movimiento ni por el importe: el sentido esta escrito y no en otro lado (ver los patrones en
// config.js). La contraparte se recorta del mismo texto — del ultimo "de" en los prestamos
// recibidos, porque el texto real es "Préstamo de 1.500 lts de gasoil de El Fogón".
function clasificarPrestamoCombustible(obs){
  const t = String(obs||'').trim();
  if(!t) return null;
  let tipo = null;
  if(OBS_PRESTAMO_DEVUELTO_POR_NOSOTROS.test(t)) tipo='devuelto_por_nosotros';
  else if(OBS_PRESTAMO_RECIBIDO.test(t)) tipo='recibido';
  else if(OBS_PRESTAMO_OTORGADO.test(t)) tipo='otorgado';
  else if(OBS_PRESTAMO_DEVOLUCION.test(t)) tipo='devuelto_por_ellos';
  else return null;
  let quien = t;
  if(tipo==='recibido'){
    const i = t.toLowerCase().lastIndexOf(' de ');
    quien = i>-1 ? t.slice(i+4) : t;
  } else {
    const m = /(?:a|de)\s+(.+)$/i.exec(tipo==='devuelto_por_nosotros' ? t.replace(/.*pr[eé]stamo\s+/i,'') : t.replace(/^\s*\S+\s+/,''));
    if(m) quien = m[1];
  }
  quien = quien.replace(/[-–]?\s*ticket.*$/i,'').replace(/[.,;\s]+$/,'').trim();
  return {tipo, quien, quienKey: normHdr(quien)};
}
function construirCombustible(combustibleRaw, existenciaInicial, indiceOTReferencia){
  // ---- COMBUSTIBLE (litros y contratistas) ----
  // Fuente: consultaInsumos, filtrada a tipoInsumo="COMBUSTIBLES" y ya sin las filas de
  // "Existencia inicial" (separadas antes de llegar acá — ver combustible_existencia_inicial).
  // combustibleRaw llega con la misma forma que tenía el viejo Movimiento_de_combustible.csv:
  // Fecha, Referencia (comprobante), Unidades (litros, en valor absoluto), Tercero y
  // Descripción Tipo de Comprobante. Sin filtro de campaña ni de fecha: consultaInsumos se
  // procesa completo, tal como antes de introducir el filtro de campaña para consultaOT.
  // "Descripción Tipo de Comprobante" distingue el sentido del movimiento:
  //  - "Ingreso de Mercadería" = ENTRADA de combustible al depósito (compra a un proveedor, ej.
  //    VANE S.A.). No es consumo — mezclarlo con lo demás infla artificialmente el litraje de ese
  //    proveedor como si hubiera "usado" el combustible, cuando en realidad es quien lo trajo.
  //  - "Remisión por Venta" y "Comprobante Automático de Egreso de Stock" = SALIDA de combustible
  //    del depósito hacia una labor (consumo real, por Tercero o Labor Propia si viene vacío).
  // Por eso se separan en dos vistas: Consumo (egresos, "quién lo usó") e Ingresos (compras,
  // "quién lo trajo"). Referencia queda disponible para trazabilidad del comprobante puntual.
  const combRaw = (combustibleRaw||[]).map(rowRaw=>{ const row={}; for(const k in rowRaw){ row[normHdr(k)]=rowRaw[k]; } return row; });
  const combRows = combRaw.map(row=>({
    fecha: pdate(row['fecha']),
    // referencia = comprobante de stock ("2026 - STK - 10424"): trazabilidad del movimiento.
    referencia: String(row['referencia']||'').trim(),
    // referenciaOrigen = la OT que genero el egreso ("2026 - OT - 4410"): UNICA clave del vinculo.
    // Son dos campos distintos y los dos se conservan; ninguno reemplaza al otro.
    referenciaOrigen: String(row['referencia origen']||'').trim(),
    unidades: num(row['unidades']),
    // Misma cantidad con el signo original (ver separarInsumos en loader.js). Solo la usan las
    // Transferencias de Mercaderia, las unicas filas donde el sentido del movimiento importa.
    unidadesNetas: num(row['unidades netas']),
    tercero: String(row['tercero']||'').trim(),
    insumo: String(row['insumo']||'').trim(),
    tipoComp: String(row['descripcion tipo de comprobante']||'').trim(),
    // Observacion del movimiento: solo se usa para reconocer prestamos (ver mas abajo). El Consumo
    // sigue rotulandose con la observacion de la OT, nunca con esta.
    obsMov: String(row['observaciones']||'').replace(/\s+/g,' ').trim(),
    importe: num(row['importe moneda extranjera']),
    campania: String(row['campania']||'').trim(),
    // parcela = columna `cultivo` de consultaInsumos: el nombre completo del lote/cultivo/campania
    // ("LA TERESA Operativos OPERATIVO 25/26"). Es un dato del MOVIMIENTO, no de la OT. Validado
    // contra el dato real: en los 390 movimientos que si tienen OT coincide con consultaOT.cultivo
    // en 390 de 390 (100%), asi que describe la misma parcela que registraria la orden.
    parcela: String(row['parcela']||'').trim(),
  })).filter(r=> (!r.insumo || r.insumo.toUpperCase()==='GASOIL') && r.fecha);

  // ---- Transferencias de Mercaderia: se NETEAN con signo, no se descartan ----
  // Una transferencia traslada stock entre depositos (ej. "Prestamo a Seagro S.A.", que mueve el
  // gasoil de SURTIDOR CENTRAL a INSUMOS EN DEPOSITOS DE TERCEROS) y trae sus DOS patas en el mismo
  // comprobante: la que sale del origen en negativo y la que entra al destino en positivo. No es
  // compra ni consumo, asi que queda fuera de Ingreso y de Consumo — pero SI del Balance, porque
  // mueve stock.
  // Se les devuelve el signo original (unidadesNetas) en lugar de descartarlas: el deposito de un
  // tercero SIGUE siendo stock nuestro, asi que un par completo suma cero y no mueve ningun numero,
  // pero si alguna vez llegara una pata sin la otra —un traslado que se va y no vuelve— el faltante
  // aparece solo en el Balance en vez de desaparecer sin dejar rastro.
  // Sumarlas en valor absoluto, que es lo que hacia el modulo originalmente, contaba las dos patas
  // como salidas y duplicaba litros: con el dato de hoy inflaba el Consumo en 12.000 L, se comia el
  // 75% del Balance y atribuia ese consumo inexistente a "Labor Propia".
  const esTransferencia = r => normHdr(r.tipoComp).startsWith('transferencia');
  combRows.filter(esTransferencia).forEach(r=>{ r.unidades = r.unidadesNetas; });
  const esIngreso = r => normEstadio(r.tipoComp).indexOf('ingreso')>-1;

  // ---- Prestamos: no son consumo, aunque Albor los traiga con el tipo de un consumo ----
  // El prestamo que nos hacen entra como tipoMovimiento="Stock Inicial" — un tipo que este modulo
  // no conocia, asi que caia en el saco del Consumo y 1.500 litros que ENTRARON al surtidor se
  // mostraban como 1.500 litros gastados por Labor Propia, con el signo al reves. Se reconocen por
  // la observacion y salen de Consumo y de Ingreso: no se compraron ni se usaron, cambiaron de
  // dueno temporalmente.
  // Los prestamos que hacemos NOSOTROS ya venian bien: son Transferencias de Mercaderia con sus dos
  // patas, netean cero y no tocan ningun total. Se siguen tratando como transferencias (no se les
  // cambia el signo dos veces) y aparecen en el panel solo para que el caso se lea completo.
  combRows.forEach(r=>{ r.prestamo = clasificarPrestamoCombustible(r.obsMov); });
  const esPrestamoStock = r => !!r.prestamo && !esTransferencia(r);
  combRows.filter(esPrestamoStock).forEach(r=>{ r.unidades = r.unidadesNetas; });

  // ---- Vinculo con la Orden de Trabajo, y "Uso / Detalle" del combustible ----
  // Un movimiento de combustible trae en `referenciaOrigen` la ORDEN DE TRABAJO que lo genero
  // ("2026 - OT - 4410"), que es exactamente la `referencia` propia de esa OT. El indice ya viene
  // armado (construirIndiceOTPorReferencia, ordenes.js), asi que aca solo se recorre UNA vez la
  // lista de movimientos: el cruce es O(nMovimientos), no O(nMovimientos x nOT).
  //
  // Este vinculo reemplaza al anterior (referencia = referenciaAsiento), que se descarto con una
  // auditoria completa contra el dato real:
  //  - referenciaOrigen -> referencia cubre el 100% de los egresos por OT de la campania vigente
  //    (364 de 364, 29.500,10 L de 29.500,10 L);
  //  - las cantidades cierran exactamente: en los 371 grupos OT+producto+unidad de combustible, la
  //    salida de stock coincide con el totalAplicado de la OT hasta el ultimo decimal;
  //  - y a diferencia del numero de comprobante de stock, la referencia de OT es unica: el viejo
  //    vinculo colgaba 109 movimientos de racion vacuna de OT agricolas sin ninguna relacion.
  // referenciaAsiento ya no se consulta en ningun punto de este modulo, ni siquiera como respaldo.
  //
  // Se enriquece el movimiento, no se recalcula: ni los litros (`unidades`), ni la fecha, ni el
  // contratista (`tercero`), ni el tipo de comprobante se tocan. Todo lo que ya existia sigue igual
  // y los totales de Ingreso/Consumo/Stock/Balance salen de las mismas colecciones que antes. Los
  // litros SIEMPRE salen de consultaInsumos: la coincidencia con la cantidad de la OT sirvio para
  // validar el vinculo, nunca para reemplazar una fuente con la otra.
  //
  // ATRIBUCION POR NIVELES — se evaluan en este orden y son excluyentes, asi que cada movimiento
  // cae en UNO solo:
  //  1. VINCULO_OT                 referenciaOrigen encontro su OT. El uso es la observacion real
  //                                de esa OT, o USO_SIN_DETALLE si la OT no tiene observacion
  //                                cargada (el vinculo existe igual, solo falta el texto). Nunca se
  //                                usa consultaInsumos.observaciones, que en estos movimientos
  //                                siempre repite "Orden de Trabajo Agricola > Comprobante
  //                                Automatico de Egreso de Stock" y no describe nada.
  //  2. VINCULO_CONTRATISTA        Sin referenciaOrigen pero con contratista informado: son las
  //                                remisiones por venta de combustible a un tercero. El uso es su
  //                                nombre real. El contratista NUNCA se usa para deducir una OT —
  //                                solo para atribuir el consumo.
  //  3. VINCULO_OT_NO_DISPONIBLE   Trae referenciaOrigen pero esa OT no esta en consultaOT, que
  //                                viene recortado por campania. Verificado: los 546 casos de hoy
  //                                son TODOS de 25/26. Decir "sin OT" seria falso —la OT existio y
  //                                se sabe cual es—, y decir "Labor Propia" seria inventar. El
  //                                numero de OT viaja en el movimiento para que quede trazable.
  //  4. VINCULO_LABOR_PROPIA       Ni referenciaOrigen ni contratista. Hoy: 0 movimientos.
  const idxOT = indiceOTReferencia || new Map();
  combRows.forEach(r=>{
    const ot = r.referenciaOrigen ? (idxOT.get(r.referenciaOrigen) || null) : null;
    r.ot = ot;
    r.otVinculada = !!ot;
    // Observacion de la OT con los saltos de linea y espacios repetidos colapsados: algunas
    // observaciones del Excel traen \r\n y sangrias que romperian la celda de la tabla. No se
    // corrige ni se recorta el contenido, solo el espaciado.
    const obsOT = ot ? String(ot.obs||'').replace(/\s+/g,' ').trim() : '';
    r.obsOT = obsOT;
    if(ot){
      r.tipoVinculo = VINCULO_OT;
      r.uso = obsOT || USO_SIN_DETALLE;
    } else if(!r.referenciaOrigen && r.tercero){
      r.tipoVinculo = VINCULO_CONTRATISTA;
      r.uso = r.tercero;
    } else if(r.referenciaOrigen){
      r.tipoVinculo = VINCULO_OT_NO_DISPONIBLE;
      // El uso es la PARCELA que trae el propio movimiento, no un rotulo generico: aunque falte la
      // OT, el dato dice donde se uso el combustible. Se muestra TAL CUAL viene, sin partirlo en
      // lote y cultivo: el patron "LA TERESA {lote} {CULTIVO} {campania}" no calza en todos los
      // textos reales ("LA TERESA SILO BOLSAS CUIDADOS DE PATIOS GENERAL", "LA TERESA SECADERO
      // 25/26") y en otros parte mal ("MANTENIMIENTO DE BOMBAS" daria lote="MANTENIMIENTO DE" y
      // cultivo="BOMBAS"). Partirlo seria inventar; el texto completo es el dato.
      r.uso = r.parcela || USO_OT_NO_DISPONIBLE;
    } else {
      r.tipoVinculo = VINCULO_LABOR_PROPIA;
      r.uso = USO_LABOR_PROPIA;
    }
    // Maquina que cargo el gasoil. Solo puede salir de la observacion de la OT, asi que existe en el
    // nivel 1 y queda vacia en los demas — no se deduce del proveedor, de la parcela ni de la fecha.
    const maq = maquinaDeObservacion(obsOT);
    r.maquinaId = maq ? maq.id : '';
    r.maquina = maq ? maq.label : COMBUSTIBLE_MAQUINA_SIN_DATO;
    // usoOrigen se conserva con el mismo rol de antes (entra en la clave de agrupacion para que dos
    // textos iguales de distinto origen no se fusionen); ahora su valor ES el tipo de vinculo, con
    // 'ot-sin-obs' separado para no mezclar "OT sin observacion" con las observaciones reales.
    r.usoOrigen = (r.tipoVinculo===VINCULO_OT && !obsOT) ? 'ot-sin-obs' : r.tipoVinculo;
  });

  // conMovs: ademas del total, guarda los movimientos individuales del grupo para el detalle
  // desplegable. Solo lo pide Ingresos; las demas colecciones agrupadas (Consumo, Transferencias,
  // Prestamos) siguen devolviendo exactamente lo mismo que antes, sin movimientos adentro.
  function agruparComb(list, conMovs){
    const map={};
    list.forEach(r=>{
      const mesnum = r.fecha.getMonth()+1;
      const quien = r.tercero ? r.tercero : 'Labor Propia';
      const key = mesnum+'|'+quien;
      if(!map[key]) map[key]={mesnum,quien,n:0,litros:0,movs:[]};
      const c=map[key]; c.n++; c.litros+=r.unidades;
      // El movimiento se guarda TAL CUAL viene del dato: fecha, comprobante propio, tipo de
      // comprobante, campania e importe en moneda extranjera. Nada se recalcula ni se deduce — un
      // ingreso no tiene OT ni maquina, asi que no se le inventa ninguna.
      if(conMovs) c.movs.push({fecha:r.fecha, litros:r.unidades, referencia:r.referencia,
        referenciaOrigen:r.referenciaOrigen, tipoComp:r.tipoComp, campania:r.campania,
        insumo:r.insumo, importe:r.importe, parcela:r.parcela, tercero:r.tercero,
        obsMov:r.obsMov});
    });
    return Object.values(map).map(c=>({...c, litros:Math.round(c.litros*100)/100,
      movs:c.movs.slice().sort((a,b)=>(b.fecha-a.fecha)||(b.litros-a.litros))}))
      .sort((a,b)=>b.litros-a.litros);
  }
  const esConsumo = r => !esIngreso(r) && !esTransferencia(r) && !esPrestamoStock(r);
  const combustible = agruparComb(combRows.filter(esConsumo));
  const combustible_ingresos = agruparComb(combRows.filter(r=>esIngreso(r) && !esTransferencia(r) && !esPrestamoStock(r)), true);
  // Coleccion propia, con la misma forma que Consumo e Ingresos (Mes + Tercero) pero con los litros
  // NETOS. Hoy da 0,00 en 8 movimientos: 2 prestamos (Seagro 2.000 L, El Fogon 1.000 L) y sus 2
  // devoluciones. render.js la suma al Balance y al arrastre mensual; nunca la muestra como consumo.
  // conMovs tambien aca: el filtro de Periodo recorta por FECHA y los grupos son por mes, asi
  // que render.js necesita los movimientos sueltos para poder partir un mes al medio.
  const combustible_transferencias = agruparComb(combRows.filter(esTransferencia), true);
  const combustible_transferencias_neto = Math.round(combustible_transferencias.reduce((s,c)=>s+c.litros,0)*100)/100;
  const combustible_transferencias_n = combustible_transferencias.reduce((s,c)=>s+c.n,0);
  // Lo que necesita el selector de Periodo (js/periodo.js). Todo sale de combRows, o sea de
  // TODOS los movimientos de gasoil —consumo, ingresos, transferencias y prestamos— y no solo
  // del consumo: antes la lista de meses salia de `combustible`, que son solo egresos, y un mes
  // en el que unicamente hubo una compra no se podia elegir aunque el KPI de Ingreso tuviera
  // algo que mostrar. combRows ya descarto las filas sin fecha (ver su .filter), asi que
  // ninguna de estas lineas puede leer getFullYear() de un null.
  //  - combustible_periodos: los meses que de verdad tienen movimientos, con su anio
  //    ('2026-03'). La grilla dibuja los doce casilleros siempre y apaga los que no estan aca.
  //  - combustible_anios: hasta donde llegan las flechas de anio de la cabecera.
  //  - fecha_min / fecha_max: los topes del calendario de los dos campos de fecha exacta.
  const combustible_periodos=[...new Set(combRows.map(r=>
    r.fecha.getFullYear()+'-'+('0'+(r.fecha.getMonth()+1)).slice(-2)))].sort();
  const combustible_anios=[...new Set(combRows.map(r=>r.fecha.getFullYear()))].sort((a,b)=>a-b);
  const combustible_fecha_min=combRows.length?new Date(Math.min.apply(null,combRows.map(r=>+r.fecha))):null;
  const combustible_fecha_max=combRows.length?new Date(Math.max.apply(null,combRows.map(r=>+r.fecha))):null;
  const combustible_terceros=[...new Set(combustible.map(c=>c.quien))].sort((a,b)=>a.localeCompare(b,'es'));
  const combustible_litros_total = Math.round(combustible.reduce((s,c)=>s+c.litros,0)*100)/100;
  const combustible_n_total = combustible.reduce((s,c)=>s+c.n,0);
  const combustible_ingresos_litros_total = Math.round(combustible_ingresos.reduce((s,c)=>s+c.litros,0)*100)/100;
  const combustible_ingresos_n_total = combustible_ingresos.reduce((s,c)=>s+c.n,0);

  // ---- Consumo agrupado por Mes + Uso / Detalle ----
  // Coleccion NUEVA, en paralelo a `combustible`: agrupa exactamente los mismos movimientos de
  // consumo (mismo filtro, mismos litros) pero por el uso real en vez de por proveedor. `combustible`
  // se deja intacta porque de ella salen los KPI de Consumo, el arrastre de stock, el filtro de
  // Mes y el de Tercero — nada de eso se recalcula.
  //
  // La clave de agrupacion usa normHdr (utils.js): recorta, colapsa espacios repetidos e ignora
  // mayusculas/minusculas y acentos, para que "Logistica - UAB800" y "Logística - UAB800" no
  // aparezcan como dos usos distintos. Se guarda aparte el texto legible original (`uso`, el de la
  // primera aparicion). No hay ninguna correccion semantica ni fuzzy matching: dos observaciones
  // que difieren en algo mas que espaciado/acentos quedan separadas.
  //
  // El origen entra en la clave a proposito: asi una observacion de OT nunca se fusiona con un
  // nombre de proveedor que casualmente se escriba igual.
  function agruparPorUso(list){
    const map={};
    list.forEach(r=>{
      const mesnum = r.fecha.getMonth()+1;
      const usoKey = normHdr(r.uso);
      const key = mesnum+'|'+r.usoOrigen+'|'+usoKey;
      // maquina/maquinaId viajan tambien en el grupo: como la clave incluye el texto del uso, todos
      // los movimientos de un grupo comparten la misma observacion y por lo tanto la misma maquina.
      if(!map[key]) map[key]={mesnum, uso:r.uso, usoKey, usoOrigen:r.usoOrigen,
        tipoVinculo:r.tipoVinculo, esOT:r.otVinculada,
        maquina:r.maquina, maquinaId:r.maquinaId, n:0, litros:0, movs:[]};
      const c=map[key];
      c.n++; c.litros+=r.unidades;
      // Movimientos individuales del grupo, para el detalle desplegable. Cada movimiento aparece en
      // UN solo grupo: la OT vinculada es una sola linea (regla determinista del indice), asi que
      // tener la OT varias lineas no puede duplicar un movimiento de combustible.
      // hectareasReales se conserva aunque hoy no se muestre: queda disponible para un control
      // futuro de litros/ha sin volver a tocar el vinculo entre Combustible y OT.
      c.movs.push({fecha:r.fecha, litros:r.unidades, referencia:r.referencia,
        referenciaOrigen:r.referenciaOrigen, campania:r.campania, parcela:r.parcela, tercero:r.tercero,
        tipoComp:r.tipoComp, tipoVinculo:r.tipoVinculo, otVinculada:r.otVinculada, obsOT:r.obsOT,
        maquina:r.maquina, maquinaId:r.maquinaId,
        ot: r.ot ? r.ot.ot : '', estadio: r.ot ? r.ot.estadio : '', servicio: r.ot ? r.ot.serv : '',
        lote: r.ot ? r.ot.lote : '', campo: r.ot ? r.ot.campo : '', cultivo: r.ot ? r.ot.cultivo : '',
        // personal = quien retiro el combustible segun la OT. En estas OT el Contratista viene
        // siempre vacio (390 de 390) y este es el campo que si trae el dato — el mismo criterio que
        // ya usa el Consumo de Gasoil por Area de Servicios. Solo existe cuando hay OT: para los
        // demas niveles queda vacio y el render no lo muestra.
        personal: r.ot ? r.ot.personal : '', estadoOT: r.ot ? r.ot.estado : '',
        campaniaOT: r.ot ? r.ot.campania : '',
        fechaOT: r.ot ? r.ot.fr : null, hectareasReales: r.ot ? r.ot.hr : null});
    });
    return Object.values(map).map(c=>({...c, litros:Math.round(c.litros*100)/100,
      movs:c.movs.slice().sort((a,b)=> (b.fecha-a.fecha) || (b.litros-a.litros))}))
      .sort((a,b)=>b.litros-a.litros);
  }
  const combustible_uso = agruparPorUso(combRows.filter(esConsumo));

  // ---- Que maquina cargo el gasoil de cada OT ----
  // Indice referencia de OT -> {maquina, litros}, armado sobre los MISMOS movimientos de consumo
  // que acaba de agrupar combustible_uso. Existe para que otro dominio pueda nombrar la maquina de
  // una OT sin volver a leer consultaInsumos ni repetir el cruce; no recalcula nada ni corrige
  // ningun litro. Hoy lo consume solo el desglose de "Gasto de combustible operativo" del Resumen
  // Ejecutivo (construirOperativas, resumen.js).
  // La clave es la REFERENCIA completa de la OT ("2026 - OT - 2687"), unica en todo el dato, y
  // nunca el numero de OT, que se repite entre campanias.
  // OJO: consultaInsumos no se recorta por campania, pero tampoco llega hasta el fondo del
  // historico. Medido contra el dato de hoy, cubre las 769 OT sin servicio de 26/27, 362 de las
  // 1.024 de 25/26 y ninguna de 24/25: quien lo consuma tiene que tolerar la OT sin entrada en vez
  // de dar por hecho que siempre esta.
  const combustible_por_ot = {};
  combRows.filter(esConsumo).forEach(r=>{
    if(!r.referenciaOrigen) return;
    const e = combustible_por_ot[r.referenciaOrigen] ||
      (combustible_por_ot[r.referenciaOrigen] = {maquina:r.maquina, maquinaId:r.maquinaId, litros:0});
    e.litros += r.unidades;
  });
  Object.keys(combustible_por_ot).forEach(k=>{
    combustible_por_ot[k].litros = Math.round(combustible_por_ot[k].litros*100)/100;
  });

  // Maquinas realmente presentes en el consumo, en el orden del catalogo (no alfabetico: el catalogo
  // ya agrupa tractores / maquinaria pesada / vehiculos). Solo se ofrecen las que tienen movimientos:
  // el filtro nunca muestra una opcion que dejaria la tabla vacia.
  const maquinasConMovimientos = new Set(combustible_uso.filter(g=>g.maquinaId).map(g=>g.maquinaId));
  const combustible_maquinas = COMBUSTIBLE_MAQUINAS
    .filter(m=>maquinasConMovimientos.has(m.id))
    .map(m=>({val:m.id, lbl:m.label}));

  // ---- Prestamos de combustible: un renglon por comprobante, y el saldo por contraparte ----
  // Las Transferencias traen las DOS patas del mismo comprobante (sale de SURTIDOR CENTRAL, entra
  // a INSUMOS EN DEPOSITOS DE TERCEROS): se colapsan por referencia para que un prestamo sea UN
  // caso y no dos lineas que parecen dos operaciones.
  const prestMap = {};
  combRows.filter(r=>r.prestamo).forEach(r=>{
    const key = r.referencia || (r.fecha.getTime()+'|'+r.obsMov);
    if(!prestMap[key]) prestMap[key] = {referencia:r.referencia, fecha:r.fecha, tipo:r.prestamo.tipo,
      quien:r.prestamo.quien, quienKey:r.prestamo.quienKey, obs:r.obsMov, tipoComp:r.tipoComp,
      litros:0, importe:0, enStock:!esTransferencia(r)};
    const p = prestMap[key];
    // Litros del caso = la pata mas grande en valor absoluto, no la suma: las dos patas de una
    // transferencia son el mismo gasoil visto desde los dos depositos.
    p.litros = Math.max(p.litros, Math.abs(r.unidadesNetas));
    p.importe = Math.max(p.importe, Math.abs(r.importe));
  });
  const combustible_prestamos = Object.values(prestMap)
    .sort((a,b)=> a.fecha-b.fecha || a.quien.localeCompare(b.quien,'es'));
  // Saldo por contraparte. Los dos sentidos se llevan por separado a proposito: que nos hayan
  // devuelto lo que les prestamos no cancela lo que nosotros debemos devolver.
  const salMap = {};
  combustible_prestamos.forEach(p=>{
    if(!salMap[p.quienKey]) salMap[p.quienKey]={quien:p.quien, quienKey:p.quienKey,
      recibido:0, devuelto_por_nosotros:0, otorgado:0, devuelto_por_ellos:0, n:0};
    const s2 = salMap[p.quienKey]; s2.n++; s2[p.tipo] += p.litros;
  });
  const combustible_prestamos_saldo = Object.values(salMap).map(s2=>({...s2,
    les_debemos: Math.round((s2.recibido - s2.devuelto_por_nosotros)*100)/100,
    nos_deben:   Math.round((s2.otorgado - s2.devuelto_por_ellos)*100)/100}))
    .sort((a,b)=>(b.les_debemos+b.nos_deben)-(a.les_debemos+a.nos_deben));
  // Neto en litros de los prestamos que SI mueven stock (los que no son transferencia). Entra en el
  // Balance por el mismo lado que las transferencias, con su signo: +1.500 cuando nos prestan.
  const combustible_prestamos_mov = agruparComb(combRows.filter(esPrestamoStock), true);
  const combustible_prestamos_neto = Math.round(combustible_prestamos_mov.reduce((s2,c)=>s2+c.litros,0)*100)/100;

  // ---- Stock Inicial de combustible (dinámico) ----
  // Sale de consultaInsumos: filas con tipoMovimiento="Existencia inicial" (stock de arranque
  // de campaña, fechadas al 1/1). Antes era un valor fijo; ahora se calcula sumando estas filas.
  // OJO: las filas individuales vienen con signo mixto (la mayoría negativas, algunas positivas)
  // — no representan cada una un "stock positivo", son un ajuste/asiento por lote. La suma NETA
  // (con signo, sin abs) es la que da el stock real de arranque; sumar valores absolutos da un
  // número absurdamente inflado. Se guardan también los registros crudos (no se usan para
  // Consumo/Ingreso) porque el signo mixto es poco habitual para un "saldo inicial" — quedan
  // disponibles para que gestión los revise, no se descartan.
  const combustible_existencia_inicial = (existenciaInicial||[]).map(rowRaw=>{
    const row={}; for(const k in rowRaw){ row[normHdr(k)]=rowRaw[k]; }
    return { fecha: pdate(row['fecha']), referencia: String(row['referencia']||'').trim(),
      unidades: num(row['unidades']), proveedor: String(row['proveedor']||'').trim() };
  });
  const stock_inicial_combustible = Math.round(combustible_existencia_inicial.reduce((s,r)=>s+r.unidades,0)*100)/100;
  return {combustible,combustible_ingresos,combustible_periodos,combustible_anios,
    combustible_fecha_min,combustible_fecha_max,combustible_terceros,
    combustible_litros_total,combustible_n_total,
    combustible_ingresos_litros_total,combustible_ingresos_n_total,
    combustible_uso,combustible_maquinas,combustible_por_ot,
    combustible_transferencias,combustible_transferencias_neto,combustible_transferencias_n,
    combustible_prestamos,combustible_prestamos_saldo,combustible_prestamos_mov,
    combustible_prestamos_neto,
    combustible_existencia_inicial,stock_inicial_combustible};
}
