// ================== RENDER ==================

// ---- Caret de los desplegables ----
// Unico lugar que arma el chevron de TODAS las filas desplegables del tablero: Servicios,
// Combustible, Auditoria, Avance Detallado y Gastos Operativos. El simbolo NO viaja en el HTML —
// el chevron lo dibuja y lo gira .ip-caret (auditoria.css), asi que cambiarlo se hace en la hoja
// y en un solo lugar, nunca buscando caracteres sueltos por el render.
// Con `abierta` null o undefined devuelve el span vacio: no dibuja nada y solo reserva los 11px,
// para que una fila que no despliega quede alineada con las que si.
function caretHtml(abierta){
  return '<span class="ip-caret'+(abierta==null ? '' : (abierta?' abierta':' cerrada'))+'"></span>';
}
function renderAll(){
  // Header: fecha Y hora de la última actualización real del archivo .xlsx (D.excel_actualizado,
  // calculada UNA sola vez en loader.js — nunca se recalcula acá ni cambia al navegar entre
  // módulos/filtros/menú móvil). No confundir con D.fecha_datos, la Fecha Teórica más reciente de
  // las OT (frescura del CONTENIDO): esto es cuándo se modificó el ARCHIVO en sí. Formato 24
  // horas, sin segundos: DD/MM/YYYY · HH:mm.
  const fa=D.excel_actualizado;
  const faTxt=('0'+fa.getDate()).slice(-2)+'/'+('0'+(fa.getMonth()+1)).slice(-2)+'/'+fa.getFullYear()+' · '+('0'+fa.getHours()).slice(-2)+':'+('0'+fa.getMinutes()).slice(-2);
  // La chapita pasa a ambar cuando el .xlsx tiene mas de 24 horas. No es decoracion: el 11/09/2026
  // una carga real trajo el archivo del 03/09 por un cache intermedio (ver el sello anti-cache en
  // loader.js) y la fecha, que estaba a la vista, paso desapercibida justamente porque se veia igual
  // que siempre. El umbral son 24 h porque el Excel se actualiza todos los dias habiles; un fin de
  // semana largo puede encenderla sin que haya ningun problema, y por eso avisa en vez de alarmar.
  const t_date=document.getElementById('t-date');
  t_date.textContent=faTxt;
  // El encabezado de la portada, al modo de Airo: saludo segun la hora y debajo de donde vienen
  // los datos. Airo dice "Buenas tardes, <nombre>" porque tiene sesion; aca no hay usuario, asi
  // que va el saludo solo — que es lo que el propio Airo hace en su otra vista (minga.js:932).
  const hr=new Date().getHours();
  const hola=document.getElementById('hero-hola');
  if(hola) hola.textContent=(hr<12?'Buenos días':(hr<20?'Buenas tardes':'Buenas noches'))+'.';
  const hsub=document.getElementById('hero-sub');
  if(hsub) hsub.textContent='Datos del archivo de campaña · última actualización '+faTxt;
  const horasDato=(Date.now()-fa.getTime())/3600000;
  t_date.classList.toggle('vieja', horasDato>24);
  t_date.title = horasDato>24
    ? 'El archivo de datos tiene '+Math.floor(horasDato/24)+' dia(s) de antiguedad. Recargue la pagina; si sigue igual, es un cache intermedio.'
    : 'Ultima modificacion del archivo de datos';
  document.getElementById('b-exc').textContent=D.exc_kpi.n;
  document.getElementById('b-al').textContent=D.n_ot_atrasadas;
  // TAB1: Resumen Ejecutivo (una función chica por bloque, ver detalle de cada una más abajo).
  // "Detalle de Etapas por Cultivo" es el primer bloque analítico tras los KPIs — los gráficos de
  // Avance General / Avance por Cultivo que iban antes se retiraron a pedido del usuario (ver
  // README.md). "Gastos Operativos" ocupa la MISMA posición que tenía el viejo panel
  // "Distribución del Gasto: Áreas No Agrícolas" (después de Actividad Mensual, antes de Posibles
  // Problemas) — a pedido del usuario, no se movió al reforzar su contenido.
  // Filtro de Campaña propio del Resumen: se puebla con las campañas presentes en el dato y se
  // deja en la vigente. renderResumenModulo() dibuja los cinco bloques del Resumen MÁS la vista
  // "Avance Detallado" (una .page oculta hasta que el usuario entre; dibujarla acá evita que quede
  // con los datos de la carga anterior). Es la misma función que corre al cambiar de campaña, así
  // que la carga inicial y el cambio de filtro no pueden desincronizarse.
  poblarFiltrosCampaniaResumen();
  renderResumenModulo();
  renderControlHectareas();
  renderAlertas();
  // filtro de Campaña de Servicios: opciones dinámicas desde consultasOT (D.campanias_ot), con la
  // campaña vigente (D.campania_actual) preseleccionada si existe en el dato. Se puebla una sola
  // vez acá; los demás filtros de Servicios (Mes/Labor/Etapa/Contratista) dependen de la campaña
  // elegida y se repueblan en poblarFiltrosServicios() cada vez que cambia.
  const selCamp=document.getElementById('gcampania'); selCamp.innerHTML='';
  const campDisp=(D.campanias_ot||[]);
  // Orden de presentacion: primero las de CAMPANIA_ORDEN que existan en el dato, después cualquier
  // otra campania que traiga consultaOT (nunca se oculta ninguna). El value de cada option es
  // SIEMPRE la clave real de consultaOT; CAMPANIA_LABEL solo cambia el texto visible.
  const campOrdenadas=[...CAMPANIA_ORDEN.filter(c=>campDisp.includes(c)),
    ...campDisp.filter(c=>!CAMPANIA_ORDEN.includes(c))];
  campOrdenadas.forEach(c=>{const o=document.createElement('option');o.value=c;o.textContent=CAMPANIA_LABEL[c]||c;selCamp.appendChild(o);});
  if([...selCamp.options].some(o=>o.value===D.campania_actual)) selCamp.value=D.campania_actual;
  poblarFiltrosServicios();
  // filtros de la pestaña Combustible (Período / Tercero)
  // Período: DOS <input type="date">, el primer y el último día del rango. No hay opciones que
  // poblar; lo único que se les pasa es hasta dónde llega el dato, para que el calendario del
  // navegador no ofrezca días en los que no hubo ni un movimiento de gasoil. El botón con la
  // grilla de meses que se ve en pantalla los maneja desde js/periodo.js.
  if(D.combustible_fecha_min && D.combustible_fecha_max){
    [document.getElementById('cfecha-desde'),document.getElementById('cfecha-hasta')].forEach(i=>{
      i.min=isoFecha(D.combustible_fecha_min); i.max=isoFecha(D.combustible_fecha_max); });
  }
  const selCTerc=document.getElementById('cterc'); selCTerc.querySelectorAll('option:not([value=ALL])').forEach(o=>o.remove());
  D.combustible_terceros.forEach(t=>{const o=document.createElement('option');o.value=t;o.textContent=t;selCTerc.appendChild(o);});
  // Máquina: la lista llega ya resuelta y ordenada desde el modelo (D.combustible_maquinas, ver
  // js/data/combustible.js) y solo trae las que tienen movimientos. Acá no se normaliza ningún texto.
  const selCMaq=document.getElementById('cmaq'); selCMaq.querySelectorAll('option:not([value=ALL])').forEach(o=>o.remove());
  (D.combustible_maquinas||[]).forEach(m=>{const o=document.createElement('option');o.value=m.val;o.textContent=m.lbl;selCMaq.appendChild(o);});
  // filtros de la pestaña Insumos (Mes / Tipo de Insumo, independientes de Combustible)
  const selIMes=document.getElementById('imes'); selIMes.querySelectorAll('option:not([value=ALL])').forEach(o=>o.remove());
  D.insumos_meses.forEach(m=>{const o=document.createElement('option');o.value=m.k;o.textContent=m.lbl;selIMes.appendChild(o);});
  const selITipo=document.getElementById('itipo'); selITipo.querySelectorAll('option:not([value=ALL])').forEach(o=>o.remove());
  D.insumos_tipos.forEach(t=>{const o=document.createElement('option');o.value=t;o.textContent=t;selITipo.appendChild(o);});
  actualizarFiltroInsumo();
  // El pie dice de dónde salen los datos y quién puso qué. La parrafada de método que había antes
  // (fórmulas de importe, clave de unión, criterios de avance) se retiró a pedido: eso vive en
  // README.md y CLAUDE.md, que es donde se busca, y no en todas las pantallas del tablero.
  document.getElementById('foot').textContent=
    'Desarrollos del Sur S.A. · datos de Albor · reglas de procesamiento Rodrigo Medina · modelo de campaña de Andrés Gómez';
  renderCombustible();
  renderG();
  renderInsumos();
  renderAuditoria();
  // Sub-módulo "Insumos por Parcela" de Auditoría: sus 8 filtros se pueblan desde los propios
  // líneas de insumo de consultaOT (D.insumos_parcela), con la campaña vigente preseleccionada.
  inicializarFiltrosInsumosParcela();
  renderInsumosParcela();
  // Sub-modulo "Siembra por Parcela": no tiene filtros ni estado propio, se dibuja una sola vez.
  renderAuditoriaSiembra();
}

// ================== RESUMEN EJECUTIVO ==================
// Todo lo que pinta esta pestaña ya viene calculado en buildData() (data.js) — acá solo se
// renderiza, sin recalcular nada. Una función chica por bloque visual (KPIs, avance por cultivo,
// estado de OT, actividad mensual, gastos operativos, problemas), en el orden pedido por el usuario.
//
// ---- Filtro de Campaña, EXCLUSIVO de este módulo ----
// El Resumen Ejecutivo y la vista "Avance Detallado" comparten un único estado de campaña. No es
// un filtro global: Servicios tiene el suyo propio, y Combustible, Insumos, Control de Hectáreas,
// Alertas Operativas y Auditoría no lo miran — siguen leyendo D.exceso/D.alertas/D.gastos, que
// están recortados a CAMPANIA_ACTUAL y no cambian nunca por este selector.
// Arranca siempre en la campaña vigente: no se recuerda la última elección entre cargas.
let campaniaResumenActiva = CAMPANIA_ACTUAL;
// El paquete de la campaña activa (D.resumen_campanias, ver construirResumenPorCampania en
// resumen.js). Es la ÚNICA puerta por la que el Resumen lee sus datos: si una campaña no tuviera
// paquete se cae a la vigente en vez de romper el render.
function paqueteResumen(){
  return (D.resumen_campanias && D.resumen_campanias[campaniaResumenActiva])
    || D.resumen_campanias[CAMPANIA_ACTUAL];
}
// Opciones de los dos selectores de Campaña (Resumen y Avance Detallado). Salen de las campañas
// realmente presentes en consultaOT (D.campanias_ot), en el orden de RESUMEN_CAMPANIA_ORDEN y con
// las que no figuren ahí al final. El value es SIEMPRE la clave real del dato ('26/27', '26');
// CAMPANIA_LABEL solo cambia el texto visible, igual criterio que Servicios y Auditoría.
function poblarFiltrosCampaniaResumen(){
  const disp=(D.campanias_ot||[]).filter(c=>D.resumen_campanias && D.resumen_campanias[c]);
  const orden=[...RESUMEN_CAMPANIA_ORDEN.filter(c=>disp.includes(c)),
    ...disp.filter(c=>!RESUMEN_CAMPANIA_ORDEN.includes(c))];
  if(orden.indexOf(campaniaResumenActiva)<0) campaniaResumenActiva = orden[0] || CAMPANIA_ACTUAL;
  const html=orden.map(c=>`<option value="${escAttr(c)}">${escHtml(CAMPANIA_LABEL[c]||c)}</option>`).join('');
  ['rescampania','avcampania'].forEach(id=>{
    const sel=document.getElementById(id);
    sel.innerHTML=html;
    sel.value=campaniaResumenActiva;
  });
}
// Cambio de campaña. Vuelve a dibujar SOLO el Resumen Ejecutivo y el Avance Detallado; no dispara
// ningún render de Servicios, Combustible, Insumos, Auditoría ni Alertas.
function cambiarCampaniaResumen(valor){
  if(!D.resumen_campanias || !D.resumen_campanias[valor]) return;
  campaniaResumenActiva = valor;
  document.getElementById('rescampania').value = valor;
  document.getElementById('avcampania').value = valor;
  // La labor abierta pertenece a la campaña que se estaba mirando: con otra campaña esa misma
  // labor tiene otras OT, así que se pliega todo, igual que al cambiar de cultivo.
  avLaborAbierta = null;
  renderResumenModulo();
}
// Re-dibuja el módulo completo: los cinco bloques del Resumen Ejecutivo más la vista de detalle.
// El selector de Cultivo del Avance Detallado se repuebla porque los cultivos con datos pueden
// cambiar de una campaña a otra.
function renderResumenModulo(){
  renderResumenKPIs();
  renderCultivoDetalle();
  renderActividadMensual();
  renderRanking();
  renderGastosOperativos();
  poblarFiltroAvanceDetallado();
  renderAvanceDetalladoCultivo();
}

function kpiCard(lab,val,foot,col,extra){
  return `<div class="kpi kpi-acc kpi-${col}"><div class="k-lab">${lab}</div><div class="k-val">${val}</div><div class="k-foot">${foot}</div>${extra||''}</div>`;
}

// ---- Los graficos chicos del pie de las tarjetas de portada (.mg-spark en Airo) ----
// Los tres dibujan SOLO series que ya existen; ninguno inventa ni rellena huecos. El viewBox es
// de 100x58 con preserveAspectRatio="none" para que estire a lo ancho de la tarjeta sin deformar
// el alto, que es lo que hace Airo con width:calc(100% + 40px).
// Si la serie viene vacia o con un solo punto, devuelven '' y la tarjeta queda sin grafico: es
// preferible a dibujar una linea recta que sugiere una tendencia que no se midio.
function sparkBarras(serie,valorDe,titulo){
  if(!serie||serie.length<2) return '';
  const max=Math.max(...serie.map(valorDe)); if(!max) return '';
  const an=100/serie.length, hueco=Math.min(3,an*0.22);
  const barras=serie.map((d,i)=>{
    const h=Math.max(1.5,valorDe(d)/max*52);
    const ultima=i===serie.length-1;
    return `<rect class="${ultima?'hoy':''}" x="${(i*an+hueco/2).toFixed(2)}" y="${(58-h).toFixed(2)}" width="${(an-hueco).toFixed(2)}" height="${h.toFixed(2)}" rx="1.2" style="animation-delay:${(i*0.04).toFixed(2)}s"><title>${titulo(d)}</title></rect>`;
  }).join('');
  return `<svg class="spark" viewBox="0 0 100 58" preserveAspectRatio="none" aria-hidden="true">${barras}</svg>`;
}
function sparkLinea(serie,valorDe,titulo){
  if(!serie||serie.length<2) return '';
  const vals=serie.map(valorDe), max=Math.max(...vals); if(!max) return '';
  const pts=vals.map((v,i)=>[(i*(100/(vals.length-1))).toFixed(2),(56-v/max*48).toFixed(2)]);
  const linea=pts.map(p=>p.join(',')).join(' ');
  const area=`0,58 ${linea} 100,58`;
  const puntas=serie.map((d,i)=>`<title>${titulo(d)}</title>`).join('');
  return `<svg class="spark l" viewBox="0 0 100 58" preserveAspectRatio="none" aria-hidden="true">${puntas}
    <polygon class="area" points="${area}"></polygon><polyline class="linea" points="${linea}"></polyline></svg>`;
}
// Acumulado de una serie: cada punto es el total hasta ese mes, no lo del mes. Es lo que Airo
// grafica en las tarjetas de "cargadas" y "gasto" (acum(), minga.js): una curva que solo sube,
// que es como se lee un total de campaña. La de "confirmadas" NO se acumula — son barras por mes.
function acumSerie(serie, valorDe){
  let t=0;
  return (serie||[]).map(d=>{ t+=valorDe(d)||0; return {...d, acum:t}; });
}
function renderResumenKPIs(){
  const P=paqueteResumen(), k=P.resumen.kpis;
  const atrasCol = k.otAtrasadas>0 ? (k.otAtrasadas>10?'r':'o') : 'g';
  const mens=P.resumen.actividadMensual||[], carg=P.resumen.cargadasMensual||[];
  const cuenta=document.getElementById('res-cuenta');
  if(cuenta) cuenta.textContent=fmt(P.total_ot)+' órdenes en la campaña';
  // "En marcha ahora" es lo que todavia no se confirmo: En Ejecucion + Pendiente. Sale de
  // resumen.estadosOT, el mismo conteo por estado que usaba el panel "Estado de las Órdenes de
  // Trabajo" antes de retirarse — por eso el modelo lo sigue exponiendo aunque ya no haya panel.
  // Un estado que no exista en el dato da 0, no rompe.
  const nEstado=e=>{ const x=(P.resumen.estadosOT||[]).find(s=>s.estado===e); return x?x.n:0; };
  const ejec=nEstado('En Ejecución'), pend=nEstado('Pendiente'), marcha=ejec+pend;
  // Las cuatro tarjetas de Airo (minga.js:1852-1862), en su orden: confirmadas, cargadas, gasto y
  // las que estan en marcha. Las atrasadas ya no son una tarjeta propia — van donde Airo las pone,
  // como el pie de "en marcha", que es el bloque que habla de lo que todavia no se cerro.
  document.getElementById('exec-kpis').innerHTML=[
    kpiCard('Órdenes confirmadas', fmt(k.otConfirmadas), 'de '+fmt(P.total_ot)+' órdenes cargadas', 'g',
      sparkBarras(mens, d=>d.otConfirmadas, d=>d.lbl+': '+d.otConfirmadas+' OT confirmadas')),
    kpiCard('Órdenes cargadas', fmt(P.total_ot), fmt(k.otConfirmadas)+' ya confirmadas', 'g',
      sparkLinea(acumSerie(carg, d=>d.otCargadas), d=>d.acum,
        d=>'hasta '+d.lbl+': '+fmt(d.acum)+' OT cargadas')),
    // Solo las OT confirmadas de la campaña seleccionada. El consolidado de todas las campañas
    // (D.costo_total_consolidado) se sigue calculando pero ya no alimenta este KPI: mezclaba
    // campañas dentro de una vista que representa una sola.
    kpiCard('Gasto confirmado', '$ '+fmtUSD(k.costoEjecutado),
      'ejecutado en '+fmt(k.otConfirmadas)+' órdenes confirmadas', 'gris',
      sparkLinea(acumSerie(mens, d=>d.costo), d=>d.acum,
        d=>'hasta '+d.lbl+': $ '+fmtUSD(d.acum))),
    kpiCard('Órdenes en marcha ahora', fmt(marcha), segEnMarcha(ejec, pend), 'y',
      botonAtrasadas(k.otAtrasadas, atrasCol)),
  ].join('');
  renderCintaOT(P.resumen.ultimasConfirmadas||[]);
}
// La barra de dos tramos de la tarjeta "en marcha" (.mg-seg, minga.css:252-256): que parte de lo
// que esta abierto ya se empezo y que parte ni arranco. Los tramos se reparten por flex, asi que
// no hay que calcular porcentajes; el 0.01 es para que un tramo vacio no desaparezca del todo y
// la barra siga leyendose como dos cosas.
function segEnMarcha(ejec, pend){
  if(!ejec && !pend) return 'Nada abierto en este momento';
  return `<span class="kpi-seg"><i style="flex:${ejec||0.01}"></i><i style="flex:${pend||0.01}"></i></span>`+
    `<span class="kpi-leyenda"><em></em>${fmt(ejec)} en ejecución<em class="p"></em>${fmt(pend)} pendientes</span>`;
}
// El pie de esa misma tarjeta: el boton que lleva a Alertas Operativas, o la frase de que no hay
// nada atrasado. Es la unica tarjeta de la portada que lleva a otro lado, igual que en Airo.
// Navega por data-mod y no por indice de pestaña: si mañana se reordenan, sigue yendo al mismo
// modulo (mismo criterio que recordarModuloEnURL).
function botonAtrasadas(n, col){
  if(!n) return '<span class="kpi-leyenda kpi-sin-atraso">Ninguna atrasada</span>';
  return `<button type="button" class="kpi-atras c-${col}" data-mod="alertas">`+
    `${fmt(n)} atrasada${n===1?'':'s'} · ver</button>`;
}
// Cuanto hace de una fecha, en palabras. Es la unica cuenta que hace la cinta, y se hace contra
// el DIA (no el instante): si no, una OT de ayer a la tarde podia decir "hoy" a la mañana
// siguiente segun la hora en que se abriera el tablero.
function haceTxt(f){
  const dia0 = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dias = Math.round((dia0(new Date()) - dia0(f)) / 86400000);
  if(dias <= 0) return 'hoy';
  if(dias === 1) return 'ayer';
  return dias < 60 ? 'hace '+dias+' días' : ipFecha(f);
}
// La cinta de ultimas ordenes confirmadas (.mg-cinta-ot en Airo). No decide NADA: la lista llega
// ya recortada y ordenada desde el modelo (resumen.ultimasConfirmadas, ver js/data/resumen.js).
// Aca solo se la pinta.
function renderCintaOT(lista){
  const cont=document.getElementById('cinta-lista');
  if(!cont) return;
  const n=document.getElementById('cinta-n');
  if(n) n.textContent = lista.length ? 'las '+lista.length+' más recientes' : '';
  if(!lista.length){
    cont.innerHTML='<p class="cinta-vacio">Sin órdenes confirmadas en esta campaña.</p>';
    return;
  }
  cont.innerHTML=lista.map(o=>{
    // El renglon de abajo solo nombra lo que la OT trae: un lote vacio o un contratista vacio
    // (Labor Propia) no dejan un separador suelto colgando.
    // El lote se omite cuando repite la Actividad. Pasa de verdad: las OT de Camion + grua
    // traen act y lote con el mismo texto ('PARCELA ARROZ'), y el renglon quedaba diciendo
    // 'PARCELA ARROZ · lote PARCELA ARROZ'. No se corrige el dato, solo no se lo repite.
    const pie=[o.act, (o.lote && o.lote!==o.act)?'lote '+o.lote:'', o.contr]
      .filter(Boolean).map(escHtml).join(' · ');
    const ayuda=['OT '+o.ot, o.serv, o.act, o.lote?'lote '+o.lote:'', o.contr,
      o.imp?'$ '+fmtUSD(o.imp):''].filter(Boolean).join(' · ');
    return `<div class="ot-fila" title="${escAttr(ayuda)}">`+
      `<span class="num">OT ${escHtml(o.ot)}</span>`+
      `<span class="srv">${escHtml(o.serv)}<em>${pie}</em></span>`+
      `<span class="cuando">${haceTxt(o.fr)}</span></div>`;
  }).join('');
  cintaGirar(cont);
}
// La cinta gira sola: cada 3,2 s la primera fila se desliza hacia arriba y se vuelve a encolar al
// final (.mg-ot-fila.sale en Airo, minga.css:266 / minga.js:1088). No entra ni sale ningun dato:
// es la MISMA lista rotando, asi que lo que se ve siempre salio del modelo.
//
// Se frena sola cuando no corresponde moverse:
//   - con la pestaña del navegador en segundo plano (document.hidden): animar ahi gasta bateria
//     y nadie lo ve;
//   - con el Resumen cerrado, por lo mismo;
//   - con el puntero encima o con el foco adentro: si alguien esta leyendo o tabulando una fila,
//     moverla es quitarsela de las manos.
// Con menos de 6 filas no arranca: con pocas, el giro se nota como un parpadeo y no como una
// cinta. Y con "reducir movimiento" activado no se mueve nunca.
let cintaReloj = null;
function cintaGirar(cont){
  clearInterval(cintaReloj);
  if(matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if(cont.children.length <= 5) return;
  cintaReloj = setInterval(()=>{
    if(document.hidden) return;
    const pagina = cont.closest('.page');
    if(pagina && !pagina.classList.contains('active')) return;
    if(cont.matches(':hover') || cont.contains(document.activeElement)) return;
    const pri = cont.firstElementChild;
    if(!pri) return;
    pri.classList.add('sale');
    // 520 ms: un pelo mas que los 500 de la transicion, para que la fila termine de salir antes
    // de reaparecer abajo.
    setTimeout(()=>{ pri.classList.remove('sale'); cont.appendChild(pri); }, 520);
  }, 3200);
}

// ---- Las cifras cuentan desde cero al aparecer (mgAnimarCifras, minga.js:292) ----
// Recorre los nodos de TEXTO de los elementos que llevan numeros y los reescribe interpolando de
// 0 al valor real en 850 ms. No toca el DOM mas alla del texto: no envuelve nada en spans, asi
// que no rompe ninguna tabla ni ningun title.
//
// Lo que NO se anima, a proposito:
//   - lo que esta oculto (getClientRects vacio): contaria sin que nadie lo vea y al mostrarse ya
//     estaria quieto;
//   - las fechas (12/03/2026) y los rangos con barra: no son cantidades, y verlas contar es raro;
//   - los nombres de lote (.52A, 2° Disco): son codigos con digitos, no medidas.
// Y con "reducir movimiento" no se anima nada: se deja el texto real.
const CIFRAS_VIVAS = '.kpi .k-val, .sop-kpi .v, .opex-total, .opex-amt, .opex-pct, .opex-ot,' +
  ' .panel td.tr, .et-val, .cc-ha b, .av-est-val, .lchart-pt b, .rc-n';
const CIFRAS_NUM = /\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?/g;
let cifrasEnCurso = [];
// Parte un texto en los numeros que contiene, guardando de cada uno donde empieza, su valor y con
// cuantos decimales venia escrito — para reconstruirlo igual, con los mismos puntos de miles.
function cifrasPartes(txt){
  const partes=[]; let m; CIFRAS_NUM.lastIndex=0;
  while((m=CIFRAS_NUM.exec(txt))){
    const t=m[0];
    const dec=(t.split(',')[1]||'').length;
    partes.push({i:m.index, t, dec, v:parseFloat(t.replace(/\./g,'').replace(',','.'))||0});
  }
  return partes;
}
const cifrasTexto = (v,q) => v.toLocaleString('es-AR',{minimumFractionDigits:q.dec,maximumFractionDigits:q.dec});
function animarCifras(raiz){
  // lo que haya quedado a medias de una animacion anterior vuelve a su texto real antes de empezar
  cifrasEnCurso.forEach(x=>{ x.n.textContent=x.orig; });
  cifrasEnCurso=[];
  if(matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const items=[];
  (raiz||document).querySelectorAll(CIFRAS_VIVAS).forEach(el=>{
    if(items.length>1500 || !el.getClientRects().length) return;
    const w=document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for(let n; (n=w.nextNode());){
      const orig=n.textContent;
      if(/\d\s*[\/°]\s*\d|\d{1,2}\/\d{1,2}\/\d{4}/.test(orig)) continue;
      if(n.parentElement && n.parentElement.closest('.ot-fila .num, .cinta-cab, .et-lbl')) continue;
      const partes=cifrasPartes(orig);
      if(partes.some(q=>q.v>0)) items.push({n, orig, partes});
    }
  });
  if(!items.length) return;
  cifrasEnCurso=items;
  const dur=850, t0=performance.now();
  const paso=t=>{
    if(cifrasEnCurso!==items) return;   // empezo otra animacion: esta se abandona
    const p=Math.min(1,Math.max(0,(t-t0)/dur)), e=1-Math.pow(1-p,3);
    items.forEach(x=>{
      if(p>=1){ x.n.textContent=x.orig; return; }
      let out='', k=0;
      x.partes.forEach(q=>{ out+=x.orig.slice(k,q.i)+cifrasTexto(q.v*e,q); k=q.i+q.t.length; });
      x.n.textContent=out+x.orig.slice(k);
    });
    if(p<1) requestAnimationFrame(paso); else cifrasEnCurso=[];
  };
  requestAnimationFrame(paso);
  // Red de seguridad: si la pestaña se va a segundo plano, requestAnimationFrame deja de correr y
  // las cifras quedarian congeladas a mitad de camino. Pasado el tiempo de la animacion, se
  // escribe el valor real pase lo que pase.
  setTimeout(()=>{ if(cifrasEnCurso===items){ items.forEach(x=>{ x.n.textContent=x.orig; }); cifrasEnCurso=[]; } }, dur+1200);
}
// Al cambiar de modulo se espera a que el nuevo termine de dibujarse antes de contar.
let cifrasPendientes=null;
function animarCifrasPronto(raiz){ clearTimeout(cifrasPendientes); cifrasPendientes=setTimeout(()=>animarCifras(raiz), 40); }

// ---- 3. Ejecución operacional: actividad por mes (OT confirmadas, Fecha Real) ----
// Grafico de LINEA, con la figura de .mg-act-graf de Airo (minga.js:1898, minga.css:503-514): un
// SVG estirado al ancho del panel con el area debajo, y encima los puntos en posicion porcentual
// —no dentro del SVG— para que el circulito y su cifra no se deformen con el estirado.
//
// La escala de y deja un 10% de aire arriba (el maximo no toca el borde, asi la cifra del pico
// entra) y arranca en 90: y = 90 - v/max*76. Es la misma de Airo.
// La serie es la que ya calcula el modelo (resumen.actividadMensual); aca no se agrupa nada.
// Qué mide el gráfico. Solo dos opciones, y las dos salen de la MISMA serie que ya calcula el
// modelo sobre las OT confirmadas (resumen.actividadMensual): el conteo y el importe. No hay una
// tercera de hectáreas a propósito — no todas las OT traen superficie, así que una curva de ha
// dejaría meses en cero donde sí hubo actividad (ver el comentario de la serie en
// js/data/resumen.js). Si alguna vez se agrega, tiene que ser con esa salvedad resuelta, no
// mostrando ceros.
// `txt` es la cifra exacta —la del encabezado y la del title de cada punto— y `corto` es la que
// se escribe ENCIMA del punto, donde el ancho disponible es el que hay entre dos meses. Con el
// gasto las dos no pueden ser la misma: $ 1.163.778,56 mide el doble de ese espacio.
const ACT_MEDIDAS = {
  ot:    {rot:'OT',    valor:m=>m.otConfirmadas, txt:v=>fmt(v),         corto:v=>fmt(v),       unidad:'OT confirmadas en el período'},
  gasto: {rot:'Gasto', valor:m=>m.costo,         txt:v=>'$ '+fmtUSD(v), corto:v=>fmtUSDCorto(v), unidad:'de gasto confirmado en el período'},
};
let actMedida = 'ot';
function renderActividadMensual(){
  const list=paqueteResumen().resumen.actividadMensual;
  const cont=document.getElementById('resumen-actividad-mensual');
  const botones=document.getElementById('act-medir');
  if(botones) botones.innerHTML=Object.keys(ACT_MEDIDAS).map(k=>
    `<button type="button" data-act="${k}" class="${k===actMedida?'on':''}">${ACT_MEDIDAS[k].rot}</button>`).join('');
  if(!list.length){ cont.innerHTML='<div class="resumen-empty">Sin fechas válidas para graficar actividad mensual.</div>'; return; }
  const M=ACT_MEDIDAS[actMedida]||ACT_MEDIDAS.ot;
  const n=list.length, vals=list.map(M.valor);
  const max=Math.max(1,...vals);
  // Con un solo mes no hay linea que trazar: el punto va al medio y se dibuja solo.
  const x=i=> n===1 ? 50 : i/(n-1)*100;
  const y=v=> 90 - v/max*76;
  const d='M'+vals.map((v,i)=>x(i).toFixed(2)+' '+y(v).toFixed(2)).join(' L');
  const area=d+' L'+x(n-1).toFixed(2)+' 100 L'+x(0).toFixed(2)+' 100Z';
  const pico=vals.indexOf(Math.max(...vals));
  const total=vals.reduce((s,v)=>s+v,0);
  // La cifra encima de cada punto solo se escribe si entra. El ancho disponible por punto es el
  // del lienzo dividido los tramos; la cifra se estima en 7px por caracter (11,5px en negrita).
  // Se mide el rotulo CORTO, que es el que se dibuja. En una pantalla angosta igual no entra y
  // se omite: ahi el valor queda en el title del punto, que es donde se puede leer sin que se
  // pisen unos con otros.
  const anchoPaso = (cont.clientWidth||600) / Math.max(1,n-1);
  const masLargo = Math.max(...vals.map(v=>M.corto(v).length));
  const conCifra = masLargo*7 + 8 <= anchoPaso;
  const puntos=list.map((m,i)=>{
    const v=vals[i];
    return `<span class="lchart-pt${i===pico&&v?' pico':''}" style="left:${x(i).toFixed(2)}%;top:${y(v).toFixed(2)}%;animation-delay:${Math.min(300+i*40,1200)}ms"`+
      ` title="${escAttr(m.lbl+': '+M.txt(v))}">${conCifra?'<b>'+escHtml(M.corto(v))+'</b>':''}</span>`;
  }).join('');
  const meses=list.map((m,i)=>`<span style="left:${x(i).toFixed(2)}%">${escHtml(m.lbl)}</span>`).join('');
  const cab=document.getElementById('act-cab');
  if(cab) cab.innerHTML=`<b class="lchart-val">${M.txt(total)} <small>${M.unidad}</small></b>
    <span class="lchart-pie">pico: ${escHtml(list[pico].lbl)} con ${M.txt(vals[pico])}</span>`;
  cont.innerHTML=`<div class="lchart">
    <div class="lchart-lienzo">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path class="area" d="${area}"></path><path class="linea" d="${d}"></path></svg>
      ${puntos}
    </div>
    <div class="lchart-meses">${meses}</div>
  </div>`;
}

// ---- "Quién hizo qué": el trabajo confirmado agrupado por contratista, servicio o lote ----
// Las tres agrupaciones y sus dos medidas llegan ya sumadas desde el modelo
// (resumen.ranking, js/data/resumen.js): aca solo se ordena por la medida elegida y se dibuja.
// A diferencia de Airo, las filas NO son botones: alla cada fila fija un filtro global de
// contratista/servicio/lote que este tablero no tiene, y un boton que no lleva a ningun lado es
// peor que un renglon quieto.
const RANK_DIM = {contr:'Contratistas', serv:'Servicios', lote:'Lotes'};
// Como se llama la base de cada agrupacion. Hace falta decirla: una OT sin contratista (Labor
// Propia) no entra en el ranking de contratistas, asi que el porcentaje NO es sobre las 2.815 OT
// confirmadas de la campaña sino sobre las que tienen ese campo cargado. Sin aclararlo, un 49%
// se lee como la mitad de la campaña cuando es la mitad de otra cosa.
// Que significa "Gasto" en cada agrupacion. No es lo mismo en las tres, y por eso no se decide
// con una formula sola:
//   - Contratistas y Servicios miden el SERVICIO. El insumo lo pone la empresa: sumarselo al
//     contratista le atribuye un gasto que no es suyo (Agro Continental pasaba de 549.748,52 a
//     1.738.802,84, el triple, por los insumos aplicados en sus OT).
//   - Lotes mide la OT ENTERA. Ahi si corresponde: lo que costo trabajar ese lote incluye lo que
//     se le aplico. Medir el lote solo por la labor lo dejaria corto.
// La nota al pie dice cual de las dos se esta viendo, para que nunca haya que adivinarlo.
const RANK_GASTO = {
  contr: g => g.servicio,
  serv:  g => g.servicio,
  lote:  g => g.costo,
};
// Sin Hectareas, a pedido — y de paso evita la salvedad de la superficie que no todas las OT traen.
const RANK_MED = {
  ot:    {rot:'OT',    valor:(g,dim)=>g.ot,                       txt:v=>fmt(v)+' OT'},
  gasto: {rot:'Gasto', valor:(g,dim)=>RANK_GASTO[dim](g),        txt:v=>'$ '+fmtUSD(v)},
};
const RANK_TOPE = 8;
let rankDim='contr', rankMed='ot';
function renderRanking(){
  const lista=document.getElementById('rank-lista');
  if(!lista) return;
  const R=(paqueteResumen().resumen.ranking||{})[rankDim]||[];
  const M=RANK_MED[rankMed]||RANK_MED.ot;
  const pinta=(id,mapa,actual,attr)=>{
    const el=document.getElementById(id); if(!el) return;
    el.innerHTML=Object.keys(mapa).map(k=>{
      const rot=mapa[k].rot!==undefined?mapa[k].rot:mapa[k];
      return `<button type="button" ${attr}="${k}" class="${k===actual?'on':''}">${rot}</button>`;
    }).join('');
  };
  pinta('rank-dim', RANK_DIM, rankDim, 'data-rk');
  pinta('rank-med', RANK_MED, rankMed, 'data-rm');
  const filas=R.map(g=>({k:g.k, v:M.valor(g, rankDim)})).filter(f=>f.v>0).sort((a,b)=>b.v-a.v);
  if(!filas.length){
    lista.innerHTML='<div class="resumen-empty">Sin trabajo confirmado en la campaña.</div>';
    return;
  }
  // El porcentaje es sobre el total de TODAS las filas, no sobre las ocho que se muestran: si no,
  // los ocho primeros sumarian 100% y pareceria que no hay nada mas.
  const tot=filas.reduce((s,f)=>s+f.v,0), mx=filas[0].v;
  lista.innerHTML=filas.slice(0,RANK_TOPE).map((f,i)=>
    `<div class="rank-fila">
      <span class="n">${i+1}</span>
      <span class="t" title="${escAttr(f.k)}">${escHtml(f.k)}</span>
      <span class="v">${M.txt(f.v)}<em>${Math.round(f.v/tot*100)}%</em></span>
      <span class="b"><i style="width:${(f.v/mx*100).toFixed(1)}%;animation-delay:${i*60}ms"></i></span>
    </div>`).join('');
}

// ---- 4. Gastos Operativos: tarjeta con el total + una fila por categoría (nombre, barra,
// importe, %, OT y botón "Ver detalle" — sin tabla aparte, para no repetir la misma información
// dos veces). Reutiliza operativas/oper_costo/oper_part del paquete de campaña, tal cual vienen calculados en
// data.js (única fuente de verdad) — acá solo se renderiza, nunca se recalcula un importe.
// `o.partOperativo` (% sobre el TOTAL OPERATIVO) es la base pedida para esta sección, distinta de
// `o.part` (% sobre el costo total de toda la campaña, que no se usa acá). El detalle expandible
// de cada categoría cuelga debajo de su propia fila (.opex-detail), nunca en un panel separado. ----
function renderGastosOperativos(){
  const P=paqueteResumen(), list=P.operativas, total=P.oper_costo;
  const totalCont=document.getElementById('opex-total');
  const rowsCont=document.getElementById('opex-rows');
  const subCont=document.getElementById('opex-sub');
  // Sin gastos operativos para el alcance actual: total en cero, sin porcentajes inválidos
  // (NaN/Infinity), estado vacío explícito — nunca se oculta la sección entera.
  if(!list.length || total<=0){
    subCont.textContent='';
    totalCont.innerHTML=`<div class="ot-lab">Total Gastos Operativos</div><div class="ot-val">$ 0,00</div>`;
    rowsCont.innerHTML='<div class="resumen-empty">Sin gastos operativos registrados</div>';
    return;
  }
  subCont.textContent=list.length+' categoría(s) · '+fmt1(P.oper_part)+'%';
  // El costo de referencia es el de la campaña seleccionada (P.costo_total), no D.costo_total: ese
  // es siempre el de CAMPANIA_ACTUAL y dejaba el pie mostrando el total de 26/27 con el selector en
  // otra campaña, junto a un porcentaje que sí era de la campaña elegida.
  totalCont.innerHTML=`<div class="ot-lab">Total Gastos Operativos</div><div class="ot-val">$ ${fmtUSD(total)}</div><div class="ot-foot">$ ${fmtUSD(P.costo_total)} de costo total ejecutado en la campaña</div>`;
  const max=Math.max(1,...list.map(o=>o.costo));
  rowsCont.innerHTML=list.map((o,ci)=>{
    const detalleHtml = o.detalle.length ? o.detalle.map((d,di)=>{
      // Las filas de combustible traen un tercer nivel: que maquina cargo ese gasoil (ver
      // opexDetalleMaquinas). Solo se abre si al menos una OT encontro su movimiento — con una
      // campania vieja, que consultaInsumos no cubre, no hay nada que mostrar y la fila queda
      // quieta en vez de desplegar un unico renglon que no dice nada.
      const maq = d.maquinas || [];
      const abrible = maq.some(m=>m.vinculada);
      const clave = ci+'-'+di;
      // El caret va a la izquierda del todo, el mismo .ip-caret de todo el tablero. En las filas
      // que no abren nada se emite vacio: no dibuja chevron y solo reserva su ancho, asi los
      // rotulos de la tabla arrancan todos en la misma columna.
      const caret = caretHtml(abrible ? false : null);
      const html = `<tr class="opex-sub-fila${abrible?' abrible':''}" data-maq="${clave}">`+
        `<td>${caret}${escHtml(d.servicio)}</td><td>${escHtml(labelContratista(d.contratista))}</td>`+
        `<td class="tr mono">${d.ot}</td><td class="tr mono">$ ${fmtUSD(d.costo)}</td></tr>`;
      return abrible ? html+opexDetalleMaquinas(maq, d, clave) : html;
    }).join('')
      : '<tr><td colspan="4" style="text-align:center;color:var(--muted);padding:10px">Sin detalle disponible</td></tr>';
    return `<div class="opex-row">
      <div class="opex-row-main">
        <div class="opex-cat" title="${o.nombre}">${o.nombre}</div>
        <div class="opex-bar-track"><div class="opex-bar-fill" style="width:${(o.costo/max*100).toFixed(1)}%"></div></div>
        <div class="opex-amt">$ ${fmtUSD(o.costo)}</div>
        <div class="opex-pct">${fmt1(o.partOperativo)}%</div>
        <div class="opex-ot">${o.otConfirmadas} OT</div>
        <button type="button" class="opex-toggle" aria-expanded="false" aria-label="Ver detalle de ${o.nombre}">Ver detalle</button>
      </div>
      <div class="opex-detail"><div class="opex-detail-in"><table class="opex-detail-table"><thead><tr><th>Servicio</th><th>Contratista</th><th class="tr">OT</th><th class="tr">Importe</th></tr></thead><tbody>${detalleHtml}</tbody></table></div></div>
    </div>`;
  }).join('');
}

// Tercer nivel de Gastos Operativos: el reparto por maquina de una fila de combustible. Contesta
// la pregunta que el rotulo generico "Gasto de combustible operativo" deja abierta —por que esa
// fila es tan grande—, nombrando la maquina que cargo el gasoil y para que lo uso.
// No calcula nada: `maquinas` ya viene armado y ordenado por construirOperativas (resumen.js).
// Usa las filas .dethead/.detcols/.det que ya existen en tables.css, las mismas de los
// desplegables de Combustible, Servicios y Auditoria, para que el detalle se lea igual en todos.
// Arranca oculto (.hidden) y lo abre el caret de su fila (ver events.js).
function opexDetalleMaquinas(maq, d, clave){
  const litros = maq.reduce((s,m)=>s+m.litros,0);
  const nVinc = maq.filter(m=>m.vinculada).reduce((s,m)=>s+m.ot,0);
  // Cabecera honesta: consultaInsumos no llega hasta el fondo del historico, asi que cuando no
  // cubre todas las OT de la fila se dice cuantas cubre en vez de presentar el reparto como si
  // estuviera completo.
  const cobertura = nVinc<d.ot ? ' · '+nVinc+' de '+d.ot+' OT con movimiento vinculado' : '';
  const de = ` data-maq-de="${clave}"`;
  const guion = '<span class="ip-sin">—</span>';
  return `<tr class="dethead opex-maq hidden"${de}><td colspan="4">GASOIL por máquina · `+
      `${fmt2(litros)} L · ${d.ot} OT${cobertura}</td></tr>`+
    `<tr class="detcols opex-maq hidden"${de}><td>Máquina</td><td>Destino principal</td>`+
      `<td class="tr">OT</td><td class="tr">Importe</td></tr>`+
    maq.map(m=>`<tr class="det opex-maq hidden"${de}>`+
      `<td class="dl">${escHtml(m.maquina)} <span class="ip-nota">`+
        `${m.vinculada?fmt2(m.litros)+' L':''}</span></td>`+
      `<td>${escHtml(m.destino)||guion}</td>`+
      `<td class="tr mono">${m.ot}</td>`+
      `<td class="tr mono">$ ${fmtUSD(m.costo)}</td></tr>`).join('');
}

// ---- Detalle de Etapas por Cultivo: primer bloque analítico tras los KPIs (Preparación de
// Suelo, Siembra, Cuidados, Cosecha por cada cultivo). Los MAPAS (imágenes estáticas, sin datos
// calculados) se agregan como DOS tarjetas más al final del mismo innerHTML — así quedan en la
// misma cuadrícula .cults (cultivos.css), una al lado de la otra en su propia fila; en pantallas
// angostas pasan a ocupar el ancho completo, apiladas debajo de las tarjetas de cultivo
// (.mapa-card, ver mapa.css). El clic/Enter/Espacio que las abre ampliadas está delegado sobre
// #cults en events.js, nunca atado directo a una imagen, porque este innerHTML (y por lo tanto los
// <img>) se reescribe entero acá.
//
// Son dos vistas del MISMO campo y comparten resolución (1525x941), así que las dos tarjetas miden
// igual: Siembra pinta cada lote del color de su cultivo y Zonas lo pinta del color de su zona de
// manejo (Cambuchi, Catalina, Duarte, Chime Cue…). Cada mapa lleva su propia fecha impresa dentro
// de la imagen — no se derivan del .xlsx ni se actualizan solos. ----
const MAPAS = [
  {src:'img/mapa_siembra_2627.jpeg', titulo:'Mapa de Siembra', que:'de siembra por cultivo'},
  {src:'img/mapa_siembra_zona.jpeg', titulo:'Mapa de Zonas',   que:'de zonas de manejo'},
];
function renderCultivoDetalle(){
  const mapaCards = MAPAS.map((m,i)=>`<div class="cult-card mapa-card${i===0?' mapa-card-inicio':''}">
    <div class="cc-name">${m.titulo}</div>
    <img class="mapa-thumb" src="${m.src}" data-mapa-alt="Mapa ${m.que} de la Campaña 26/27 (ampliado)"
      alt="Mapa ${m.que} de la Campaña 26/27" tabindex="0" role="button" aria-label="Ampliar ${m.titulo.toLowerCase()}"></div>`).join('');
  document.getElementById('cults').innerHTML=paqueteResumen().cultivos.map((c,i)=>{
    const plan=c.tiene_rtk?fmt2(c.ha_plan)+' ha':'s/ plan';
    // Cada etapa muestra su avance y, al lado, las hectáreas ejecutadas de ESA etapa. Las ha salen
    // de e.ha_ejec — la ejecución equivalente que ya calcula data.js (equivalenteLoteEstadio: cada
    // labor capada al plan del lote y promediada por estadio) y que es la misma base del porcentaje.
    // NUNCA se derivan del porcentaje mostrado (que además va redondeado a entero para la pantalla).
    // Con la etiqueta y el valor arriba y la barra a lo ancho debajo, entran las dos cifras sin
    // dejar la barra en un hilo: la tarjeta mide ~274px y antes la barra ya usaba solo ~96px.
    const etapasHtml = c.etapas.length ? c.etapas.map(e=>{
      const col = e.avance==null ? 'o' : color(e.avance);
      const av = e.avance!=null ? Math.round(e.avance)+'%' : e.n_lotes+' lotes';
      // Campaña cerrada (sin plan propio, ver sinPlan en cultivos.js): no hay porcentaje, asi que
      // la barra no mide nada. Va llena y en gris, solo para que la fila no quede con un hueco —
      // el dato es el texto de lotes y hectareas. Vacia parecia un avance de 0%, que es justo lo
      // que no es.
      const barra = e.avance!=null ? {clase:'f-'+col, w:Math.min(e.avance,100)} : {clase:'f-gris', w:100};
      // La tarjeta mide ~274px y no entra una línea más, así que el divisor va como title. El
      // detalle completo está en Avance Detallado (avLineaReceta), que es donde se va a buscarlo.
      const tit = e.receta ? ` title="Divisor: ${fmtDivisor(e.receta.divisor)} labor(es) por lote (referencia campaña ${escHtml(String(e.receta.campania))}${e.receta.origen==='respaldo'?', respaldo de otros cultivos':''})"` : '';
      return `<div class="et-row"${tit}><div class="et-lbl">${e.nombre}</div>
        <div class="et-val c-${col}">${av} <span class="et-ha">· ${fmt2(e.ha_ejec)} ha</span></div>
        <div class="bar et-bar"><div class="bar-fill ${barra.clase}" style="width:${barra.w}%"></div></div></div>`;
    }).join('') : '<div class="et-empty">Sin etapa registrada en OT confirmadas</div>';
    // Abajo queda únicamente Ha planificadas (el plan RTK del cultivo). "Ha ejecutadas" se movió al
    // detalle de cada etapa (arriba) y "OT conf. / total" se retiró a pedido del usuario — ambas
    // referían siempre al último estadio con actividad, no al cultivo entero, y esa información ya
    // vive donde corresponde: dentro de la fila de su etapa.
    // c-<cultivo> solo pinta la franja de color de arriba (shell.css). normEstadio hace el slug:
    // quita tildes y baja a minusculas, asi MAIZ y MAÍZ caen los dos en c-maiz. Un cultivo que no
    // este en la lista de shell.css simplemente no lleva franja.
    const cslug = normEstadio(c.nombre).replace(/\s+/g, '-');
    // data-cult guarda el indice dentro de paqueteResumen().cultivos: es con lo que las pildoras
    // y el boton de agrandar encuentran su tarjeta. No se usa el orden del DOM porque al final de
    // la cuadricula van las tarjetas de mapa, que no son cultivos.
    return `<div class="cult-card c-${cslug}" data-cult="${i}">
      <div class="cc-top"><div class="cc-name">${c.nombre}</div>
        <button type="button" class="cc-exp" data-cult="${i}" aria-pressed="false"
          title="Ver ${escAttr(c.nombre.toLowerCase())} en grande">${ICONO_AGRANDAR}</button></div>
      ${c.etapa_actual?`<div class="cc-stage">Etapa actual: <b>${c.etapa_actual}</b></div>`:'<div class="cc-stage cc-stage-muted">Sin actividad confirmada aún</div>'}
      <div class="cc-etapas">${etapasHtml}</div>
      <div class="cc-ha">
        <div><span>${c.incluyeZafrina?'Plan 26/27 · incluye Zafriña26':'Ha planificadas'}</span><b>${plan}</b></div>
      </div>
      <!-- El acceso al desglose de ESTE cultivo. Va en todas las tarjetas pero solo se ve en la
           que esta en grande (css/shell.css): en la cuadricula chica, cuatro botones iguales
           compiten con las cifras, que es lo que la tarjeta tiene que mostrar.
           data-cult lleva el nombre TAL CUAL viene del modelo, porque es el valor de las opciones
           de #avcultivo; el rotulo usa el nombre de a pie. -->
      <button type="button" class="cc-desglose" data-cult="${escAttr(c.nombre)}">Ver desglose de ${escHtml(nombreCultivo(c.nombre))} →</button>
      </div>`;}).join('') + mapaCards;
  pintarFocoCultivo();
}

// ---- Foco por cultivo (.mg-av-vista + mgAvFoco de Airo) ----
// Elegir un cultivo deja SOLO esa tarjeta, en grande y a todo el ancho; "Todos" vuelve a la
// cuadricula. No filtra ni recalcula nada: las tarjetas ya estan dibujadas con los mismos
// numeros, lo unico que cambia es cual se ve y de que tamaño.
const ICONO_AGRANDAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
const ICONO_ACHICAR  = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>';
let cultFoco = null;
// Alterna el foco de un cultivo. Volver a tocar el mismo lo saca: el boton de la tarjeta sirve
// para entrar y para salir, como en Airo.
function alternarFocoCultivo(i){
  cultFoco = (cultFoco===i) ? null : i;
  pintarFocoCultivo();
  if(cultFoco!=null){
    const card=document.querySelector('#cults .cult-card[data-cult="'+cultFoco+'"]');
    if(card) card.scrollIntoView({behavior:'smooth', block:'nearest'});
  }
}
function pintarFocoCultivo(){
  const cont=document.getElementById('cults');
  if(!cont) return;
  const cultivos=paqueteResumen().cultivos||[];
  cont.classList.toggle('foco', cultFoco!=null);
  // Las tarjetas de mapa no son cultivos: con un cultivo en foco se esconden, y vuelven con "Todos".
  cont.querySelectorAll('.mapa-card').forEach(m=>{ m.hidden = cultFoco!=null; });
  cont.querySelectorAll('.cult-card[data-cult]').forEach(card=>{
    const i=+card.dataset.cult, grande=cultFoco===i;
    card.classList.toggle('grande', grande);
    card.hidden = cultFoco!=null && !grande;
    const b=card.querySelector('.cc-exp');
    if(b){
      b.innerHTML = grande ? ICONO_ACHICAR : ICONO_AGRANDAR;
      b.setAttribute('aria-pressed', grande?'true':'false');
      const nom=(cultivos[i]&&cultivos[i].nombre||'').toLowerCase();
      b.title = grande ? 'Volver a ver todos los cultivos' : ('Ver '+nom+' en grande');
    }
  });
  const sel=document.getElementById('cult-foco');
  if(!sel) return;
  // El punto de cada pildora toma el MISMO color que la franja de su tarjeta (--cult-<slug> en
  // tokens.css), asi que no pueden discrepar. Un cultivo sin color definido cae en el gris.
  sel.innerHTML = ['<button type="button" data-cf="" class="'+(cultFoco==null?'on':'')+'">Todos</button>']
    .concat(cultivos.map((c,i)=>{
      const slug=normEstadio(c.nombre).replace(/\s+/g,'-');
      return '<button type="button" data-cf="'+i+'" class="'+(cultFoco===i?'on':'')+'">'+
        '<i style="background:var(--cult-'+slug+',var(--line-strong))"></i>'+escHtml(nombreCultivo(c.nombre))+'</button>';
    })).join('');
}
// El nombre del cultivo como se escribe fuera de una planilla: ARROZ -> Arroz. Lo usan la pildora
// de foco y el boton de desglose, que tienen que decir lo mismo. No se le agrega ni se le saca
// ninguna tilde: si el dato trae MAIZ sin tilde, la pantalla dice Maiz, igual que el titulo de la
// tarjeta — corregirlo en un solo lugar haria que el tablero se contradiga a si mismo.
function nombreCultivo(n){
  const s=String(n||'');
  return s.charAt(0)+s.slice(1).toLowerCase();
}

// ================== AVANCE DETALLADO POR CULTIVO ==================
// Explica de dónde sale el porcentaje que muestra "Detalle de Etapas por Cultivo": para cada etapa,
// cuánto pone cada labor y con qué OT. NO calcula nada — el desglose ya viene armado en
// ---- De dónde sale el divisor de una etapa (receta de labores) ----
// El avance de un lote promedia sus labores. Sin receta el divisor son las labores YA confirmadas,
// así que la primera que se hace deja ese lote en 100% del estadio. La receta le pone un piso con
// lo que el estadio llevó en la campaña anterior (ver construirRecetaLabores, cultivos.js).
// Esta línea existe para que el porcentaje sea legible: es la diferencia entre "13,1% y no sé por
// qué" y "13,1% porque el ciclo lleva 3 labores por lote y se hizo una".
// La mediana puede no ser entera (SORGO · Preparación: 3,5, porque son 14 lotes). Se muestra con
// coma decimal como el resto de los números de la pantalla, y sin decimal cuando es entera.
function fmtDivisor(n){
  return Number.isInteger(n) ? String(n) : String(n).replace('.', ',');
}
function avLineaReceta(r){
  if(!r) return '';
  const sem = r.lotes_sembrados||0, tot = r.n_lotes_etapa||0;
  const off = sem>=tot && tot;
  return `<div class="av-receta${off?' av-receta-off':''}">Divisor: <b>${fmtDivisor(r.divisor)}</b>`+
    (off?' (no aplicado)':(sem?` (no aplicado en ${sem}/${tot})`:''))+`</div>`;
}

// c.etapas[].labores (desglosarEstadio, js/data/cultivos.js), donde la suma de los aportes es el
// avance de la etapa por construcción. Acá no se lee consultaOT ni se recalcula ninguna hectárea.
//
// La labor abierta se guarda en una variable de módulo (no en el DOM) porque el cuerpo se redibuja
// entero en cada clic — mismo patrón que ipParcelaAbierta / combUsoAbierto / servFilaAbierta. La
// clave es "estadio|labor" para que dos etapas con la misma labor no se abran juntas. Una sola a la
// vez: abrir otra cierra la anterior, y cambiar de cultivo las cierra todas.
let avLaborAbierta = null;

// Opciones del selector de Cultivo: salen de los cultivos de la campaña activa (el MISMO modelo que el Resumen Ejecutivo),
// en el orden de negocio de CULTIVOS (config.js: ARROZ, SOJA, SORGO, MAIZ) y con cualquier otro
// cultivo que llegara a aparecer en el dato al final, alfabético. Nunca se inventa un cultivo.
function poblarFiltroAvanceDetallado(){
  const sel=document.getElementById('avcultivo'), previo=sel.value;
  const nombres=paqueteResumen().cultivos.map(c=>c.nombre);
  const orden=CULTIVOS.filter(n=>nombres.includes(n))
    .concat(nombres.filter(n=>!CULTIVOS.includes(n)).sort((a,b)=>a.localeCompare(b,'es')));
  sel.innerHTML=orden.map(n=>`<option value="${escAttr(n)}">${escHtml(n)}</option>`).join('');
  sel.value=orden.indexOf(previo)>-1?previo:(orden[0]||'');
}

// Lotes donde esta misma labor se cargó más de una vez Y entre todas superan el plan del lote: la
// labor se rehizo sobre superficie ya trabajada. Terminar un lote en dos tandas no se reporta — da
// clavado contra el plan y sería ruido. Va arriba de la tabla para no tener que buscar las OT
// salteadas entre las demás: la tabla va por fecha y las del mismo lote quedan dispersas.
function avRepetidas(reps){
  if(!reps || !reps.length) return '';
  return `<div class="av-rep">`+
    `<div class="av-rep-tit">Cargada más de una vez y entre todas superan el lote · ${reps.length} lote(s)`+
    ` <span class="ip-sin">— sus superficies se suman entre sí, así que el total pasa el plan del lote</span></div>`+
    reps.map(r=>`<div class="av-rep-lote"><b>Lote ${escHtml(r.lote)}</b> · ${r.n_ot} OT · `+
      `suman <b>${fmt2(r.ha)}</b> ha<span class="ip-sin"> · plan del lote ${fmt2(r.plan)} ha</span>`+
      ` <span class="av-rep-exc">+${fmt2(r.exceso)}</span><br>`+
      `<span class="av-rep-ots">`+r.ots.map(o=>
        `OT <b>${escHtml(o.ot)}</b> ${o.fr?ipFecha(o.fr):'—'} · ${fmt2(o.ha)} ha`).join('　+　')+
      `</span></div>`).join('')+
  `</div>`;
}

// Tabla de OT de una labor: exactamente las cinco columnas del pedido. Cultivo, Estadio y Labor no
// se repiten acá porque ya los fijan el selector y el bloque desde el que se abrió. Las OT que
// comparten labor y lote con otra llevan una marca en la columna Lote, para ubicarlas también acá.
function avTablaOTs(ots, reps){
  const guion='<span class="ip-sin">—</span>';
  return avRepetidas(reps)+
    `<div class="scroll"><table><thead><tr><th>OT</th><th>Fecha</th><th>Lote</th>`+
    `<th class="tr">Trabajo Ejecutado</th><th class="tr">Costo Total</th></tr></thead><tbody>`+
    ots.map(o=>{
      const rep = o.rep_supera
        ? ` <span class="tag tag-rep" title="Esta labor está cargada ${o.n_ot_lote} veces en este lote y entre todas superan su plan.">${o.n_ot_lote} OT · pasan el lote</span>`
        : '';
      return `<tr class="${o.rep_supera?'av-ot-rep':''}"><td class="dl mono"><b>OT ${escHtml(o.ot)}</b></td>`+
      `<td>${o.fr?ipFecha(o.fr):guion}</td>`+
      `<td class="mono">${escHtml(o.lote)||guion}${rep}</td>`+
      `<td class="tr mono">${o.cant==null?guion:fmtCantidadUnidad(o.cant,o.unidad)}</td>`+
      `<td class="tr mono col-tot">$ ${fmtUSD(o.costo)}</td></tr>`;
    }).join('')+
    `</tbody></table></div>`;
}

// Cuántas labores promedia el lote — el divisor del último paso. Una labor puede tocar lotes con
// distinta cantidad de labores, así que el modelo guarda todos los divisores que aplicaron: uno
// solo se puede mostrar como una división exacta, varios se muestran como rango.
function avDivisorTxt(divisores){
  if(!divisores || !divisores.length) return '';
  if(divisores.length===1) return divisores[0]===1
    ? 'única labor del lote, no se promedia'
    : 'promediada entre las '+divisores[0]+' labores del lote';
  return 'promediada entre '+divisores[0]+' y '+divisores[divisores.length-1]+' labores según el lote';
}

// Los tres pasos de la cuenta, a la vista: hectáreas trabajadas → las que entran al promedio →
// promediadas con las demás labores de ese lote. Sin este renglón solo se veía la primera y la
// última cifra, y el salto entre las dos no se podía seguir a mano.
// La diferencia entre el primer y el segundo número existe porque cada lote entra capado a su plan
// RTK, pero acá NO se desglosa cuánto se recortó ni en qué lotes: ese análisis es el de Control de
// Hectáreas y repetirlo acá sería tener el mismo dato en dos lugares. Esta vista solo necesita
// decir con qué superficie se construyó el aporte.
function avCadenaHa(l){
  return `<div class="av-lab-cadena">${fmt2(l.ha_ejec)} ha ejecutadas`+
    ` → <b title="Cada lote entra capado a su plan de cultivo: esta es la superficie que efectivamente se promedia con las demás labores del lote.">${fmt2(l.ha_computada)}</b> ha que entran al promedio`+
    ` → <b>${fmt2(l.aporte_ha)}</b> ha de aporte <span class="ip-sin">· ${escHtml(avDivisorTxt(l.divisores))}</span></div>`;
}

// Fila de una labor (resumen plegado + detalle desplegado). `clave` identifica el desplegable.
function avFilaLabor(clave, nombre, nombres, etiquetaAporte, meta, ots, cadena, reps){
  const abierta = avLaborAbierta===clave;
  const alias = nombres.length>1
    ? ` <span class="ip-sin" title="El modelo trata estos nombres como una misma labor (LABORES_EQUIVALENTES)">· unifica ${nombres.map(escHtml).join(' + ')}</span>`
    : '';
  return `<div class="av-labor${abierta?' open':''}" data-labor="${encodeURIComponent(clave)}">`+
    `<div class="av-lab-head">`+
      `<div class="av-lab-nom">${caretHtml(abierta)}${escHtml(nombre)}${alias}</div>`+
      `<div class="av-lab-ap">${etiquetaAporte}</div>`+
      `<div class="av-lab-meta">${meta}</div>`+
      (cadena||'')+
    `</div>`+
    (abierta?`<div class="av-lab-det">${avTablaOTs(ots, reps)}</div>`:'')+
  `</div>`;
}

function renderAvanceDetalladoCultivo(){
  const cont=document.getElementById('av-cuerpo');
  const nombre=document.getElementById('avcultivo').value;
  const c=paqueteResumen().cultivos.find(x=>x.nombre===nombre);
  if(!c){ cont.innerHTML='<div class="panel"><div class="av-est-vacio">Sin datos para el cultivo seleccionado.</div></div>'; return; }
  const porEtapa={}; c.etapas.forEach(e=>{ porEtapa[e.nombre]=e; });
  // Se recorren SIEMPRE las cuatro etapas del ciclo, en el orden agronómico de ETAPA_ORDEN, para que
  // el cultivo se lea completo; las que no tienen actividad confirmada se muestran como tales. Las
  // que sí la tienen usan el objeto etapa tal cual: mismo % y mismas ha que el Resumen Ejecutivo.
  const etapas=ETAPA_ORDEN.map(k=>({nombre:ETAPA_LABEL[k], e:porEtapa[ETAPA_LABEL[k]]||null}));
  const plan=c.tiene_rtk?fmt2(c.ha_plan)+' ha planificadas':'sin plan de cultivo';
  const sub=c.incluyeZafrina?plan+' · plan 26/27, incluye Zafriña26':plan;

  const bloques=etapas.map(({nombre:nomEtapa,e})=>{
    if(!e) return `<div class="av-est"><div class="av-est-head"><div class="av-est-nom">${escHtml(nomEtapa)}</div>`+
      `<div class="av-est-val c-gris">—</div></div>`+
      `<div class="av-est-vacio">Sin actividad registrada en OT confirmadas.</div></div>`;
    const col = e.avance==null ? 'o' : color(e.avance);
    const av = e.avance!=null ? fmt1(e.avance)+'%' : e.n_lotes+' lotes';
    // Mismo criterio que las tarjetas: sin plan, barra llena y gris (no mide nada) y las ha van
    // solas, sin el "de 0,00" que salia al comparar contra un plan que no existe.
    const barra = e.avance!=null ? {clase:'f-'+col, w:Math.min(e.avance,100)} : {clase:'f-gris', w:100};
    const haEtapa = e.avance!=null ? fmt2(e.ha_ejec)+' ha de '+fmt2(e.ha_plan) : fmt2(e.ha_ejec)+' ha';
    const labores = e.labores.length ? e.labores.map(l=>avFilaLabor(
      nomEtapa+'|'+l.clave, l.nombre, l.nombres,
      `Aporte <b class="c-${col}">${l.aporte_pct==null?'—':fmt1(l.aporte_pct)+'%'}</b>`,
      // El qué y el cuánto quedan en esta línea; el cómo se llega del trabajo real al aporte va en
      // el renglón de abajo (avCadenaHa), porque son tres cifras encadenadas y no tres datos sueltos.
      `<b>${l.n_ot}</b> OT · <b>${l.n_lotes}</b> lote(s) · <b>$ ${fmtUSD(l.costo)}</b>`+
        // Se avisa en la fila plegada, para no tener que abrir labor por labor buscando dónde se
        // cargó la misma labor dos veces sobre el mismo lote.
        (l.repetidas.length ? ` · <span class="av-rep-aviso" title="Lotes donde esta labor está cargada más de una vez y entre todas superan el plan del lote. Al abrir el detalle se listan sus OT.">${l.repetidas.length} lote(s) donde la repetición pasa el lote</span>` : ''),
      l.ots, avCadenaHa(l), l.repetidas)).join('')
      : '<div class="av-est-vacio">Ninguna labor acredita superficie en esta etapa.</div>';
    // De dónde salió el divisor de esta etapa. Va debajo de la barra porque explica el número que
    // acaba de leerse: sin esta línea, un 13,1% con tres labores hechas no se entiende.
    const receta = avLineaReceta(e.receta);
    // La suma de los aportes se muestra al lado del % de la etapa: es la comprobación de que el
    // desglose explica ese número y no otro. Coincide siempre — el reparto se hace sobre el total ya
    // redondeado de la etapa (repartirMayorResto, cultivos.js), no redondeando cada labor aparte.
    const total = e.labores.length && e.avance!=null
      ? `<div class="av-total">Total aportes: <b>${fmt1(e.labores.reduce((s,l)=>s+l.aporte_pct,0))}%</b> · ${fmt2(e.labores.reduce((s,l)=>s+l.aporte_ha,0))} ha</div>` : '';
    const sinAp = e.labores_sin_aporte.length ? `<div class="av-sinap">`+
      `<div class="av-sinap-tit">No aportan al avance · ${e.labores_sin_aporte.length} labor(es) · `+
      `${e.labores_sin_aporte.reduce((s,l)=>s+l.n_ot,0)} OT · $ ${fmtUSD(e.labores_sin_aporte.reduce((s,l)=>s+l.costo,0))}</div>`+
      e.labores_sin_aporte.map(l=>avFilaLabor(
        nomEtapa+'|sin|'+l.clave, l.nombre, l.nombres,
        'Aporte <b>0%</b>',
        `<b>${l.n_ot}</b> OT · <b>$ ${fmtUSD(l.costo)}</b> · <span class="av-motivo">${l.motivos.map(escHtml).join(' · ')}</span>`,
        l.ots)).join('')+`</div>` : '';
    return `<div class="av-est">`+
      `<div class="av-est-head"><div class="av-est-nom">${escHtml(nomEtapa)}</div>`+
      `<div class="av-est-val c-${col}">${av} <span class="av-est-ha">· ${haEtapa}</span></div></div>`+
      `<div class="bar av-est-bar"><div class="bar-fill ${barra.clase}" style="width:${barra.w}%"></div></div>`+
      receta+labores+total+sinAp+`</div>`;
  }).join('');

  // Sin plan no hay porcentaje que explicar (campaña cerrada, ver sinPlan en cultivos.js): la
  // bajada no puede prometer un % que la pantalla no muestra.
  const bajada = c.tiene_rtk
    ? 'el % de cada etapa es el mismo del Resumen Ejecutivo, descompuesto en las labores que lo forman'
    : 'las hectáreas de cada etapa son las mismas del Resumen Ejecutivo, descompuestas en las labores que las forman';
  cont.innerHTML=`<div class="panel av-panel"><h3>${escHtml(c.nombre)} · Avance Detallado por Etapa `+
    `<span>${sub} · ${bajada}</span></h3>`+
    bloques+`</div>`;
}

// Navegación de la vista de detalle. No usa show(): esa función marca activo un botón .tab y esta
// vista no tiene pestaña propia. Mientras se la mira, la pestaña activa sigue siendo la del Resumen
// Ejecutivo — que es de donde se entró y a donde devuelve "Volver".
function abrirAvanceDetallado(cultivo){
  avLaborAbierta=null;
  const sel=document.getElementById('avcultivo');
  if(cultivo && [...sel.options].some(o=>o.value===cultivo)) sel.value=cultivo;
  renderAvanceDetalladoCultivo();
  const destino=document.getElementById('page-avance-detallado');
  document.querySelectorAll('.page').forEach(p=>p.classList.toggle('active',p===destino));
  window.scrollTo({top:0,behavior:'smooth'});
}
// Vuelve al Resumen Ejecutivo reutilizando show() (índice 0), el mismo cambio de página que los
// botones .tab: deja la pestaña marcada como corresponde y no toca ningún filtro de los módulos.
function volverAResumen(){
  const tabs=document.querySelectorAll('.tab');
  show(0, tabs[0]);
}

// Estado del desplegable de "Trabajo de Puentes Propia + Cedrela": guarda el ESTADO abierto
// ('Confirmado' | 'En Ejecución' | 'Pendiente'), no un índice de fila, porque la tabla se redibuja
// entera en cada render — mismo patrón que ipParcelaAbierta y combUsoAbierto. null = todo plegado.
let auditPuentesHorasAbierto = null;

// ---- Auditoría: Presupuesto de Infraestructura vs ejecución real ----
// D.auditoria_* ya viene cruzado (INFRA_MAP y constantes de puentes en config.js) entre
// Especificación del presupuesto y Servicio real de OT — acá solo se renderiza, sin recalcular
// nada. Items sin ninguna OT que matchee (tieneOT=false) se muestran igual, con 0 en todo, para
// dejar en evidencia cuáles del presupuesto todavía no tienen ejecución cargada (o cargada con
// otro nombre).
function renderAuditoria(){
  // Puentes por Unidad: Tercero (CONSTRUCCION PUENTE AGROVIAL) y Propia (CONSTRUCCION PUENTES
  // LABOR PROPIA). Las cuatro cifras llegan ya calculadas por OT única desde el modelo
  // (puentesPorUnidad, js/data/auditoria.js): acá no se cuenta ni se divide nada. El % de avance
  // es el de las Confirmadas — las columnas En Ejecución y Pendientes son informativas y se
  // atenúan cuando valen 0, para que no compitan con el número que sí es ejecución real.
  //
  // La barra del % de avance es NEUTRA (el teal de .sopbar, el mismo de todo el dashboard) y no
  // cambia de color por tramos: cuánto avance es "poco" o "suficiente" a esta altura de la campaña
  // es una definición del negocio que nadie fijó, y pintar de rojo un 28% sería inventarla. La
  // barra solo da la magnitud de un vistazo; el número al lado sigue siendo el dato.
  // En Ejecución y Pendientes muestran SIEMPRE el número, incluido el 0. Acá un cero no es un dato
  // faltante (para eso está el guion gris del resto del dashboard): es un conteo real de OT que dice
  // "no hay ninguna en ese estado", que es información. Va atenuado para no competir con las cifras
  // que sí tienen trabajo detrás, y en ámbar cuando hay OT en curso.
  const puEnCurso = n => n ? `<span class="pu-curso">${n}</span>` : '<span class="pu-cero">0</span>';
  // Son unidades de puente: 28 puentes, no "28,00". Se muestran sin decimales cuando el
  // presupuesto es entero, y con ellos si alguna vez no lo fuera — nunca se redondea el dato.
  // presupuestado===null = la fila no tiene presupuesto y la celda va VACÍA. No es 0 ni "—": un
  // cero diría "se presupuestaron cero" y un guion, "no se pudo leer"; acá el .xlsx directamente
  // no presupuesta ese concepto.
  const puUnidades = n => n==null ? '' : (Number.isInteger(n) ? String(n) : fmt2(n));
  // Costo: Costo Labor + Costo Insumo de las OT Confirmadas, calculado por el modelo — acá no se
  // suma ninguna línea. Un 0,00 se muestra tal cual y NO como guion: no es un dato faltante sino lo
  // que dice la hoja, y esconderlo detrás de un "—" taparía justamente el hallazgo (las OT de labor
  // propia no traen costo cargado). Va atenuado y con un title que lo explica, para que nadie lo
  // lea como "estos puentes salieron gratis".
  const puCeldaCosto = c => c
    ? `<td class="tr mono">$ ${fmtUSD(c)}</td>`
    : `<td class="tr mono"><span class="pu-cero" title="La hoja no trae costo cargado en estas OT: Costo Labor y Costo Insumo vienen en 0. No significa que el trabajo no haya tenido costo.">$ 0,00</span></td>`;
  const puCeldaAvance = a => a==null
    ? '<td class="tr"><span class="ip-sin">N/D</span></td>'
    : `<td><div class="pu-av"><span class="pu-bar"><i style="width:${Math.min(100,a)}%"></i></span>`+
      `<span class="mono pu-av-n">${fmt1(a)}%</span></div></td>`;
  const puFila = (p, cls) => `<tr${cls?` class="${cls}"`:''}${p.title?` title="${escAttr(p.title)}"`:''}>`+
    `<td>${p.tipo}</td>`+
    `<td class="tr mono">${puUnidades(p.presupuestado)}</td><td class="tr mono">${p.ejecutadas}</td>`+
    `<td class="tr mono">${puEnCurso(p.enEjecucion)}</td><td class="tr mono">${puEnCurso(p.pendientes)}</td>`+
    puCeldaCosto(p.costo) + puCeldaAvance(p.avance);
  // Fila "Propia + Cedrela": el trabajo de puentes hecho con la retroexcavadora de Cedrela, que
  // antes solo se veía en su propio panel. Cuenta OT ÚNICAS de ese servicio, igual que las otras
  // dos filas, y por decisión del usuario SUMA al total de puentes hechos.
  //
  // Presupuestado va vacío: el .xlsx de infraestructura no presupuesta este concepto (sus 10 ítems
  // están en Unidades o Metros, ninguno en horas). No es 0 ni "—" — un cero diría "se presupuestó
  // cero" y un guion, "no se pudo leer"; acá el presupuesto directamente no existe. Sin presupuesto
  // propio no hay divisor, así que su % de avance individual es N/D: nunca un porcentaje inventado.
  //
  // Las cifras se leen tal cual de D.auditoria_puentes_horas.estados, el mismo modelo que alimenta
  // el panel de abajo: las dos vistas no pueden discrepar porque son el mismo dato.
  const phNOT = est => (D.auditoria_puentes_horas.estados.find(x=>x.estado===est) || {nOT:0}).nOT;
  const puCedrela = {
    tipo: 'Propia + Cedrela', presupuestado: null,
    title: 'Puentes trabajados con la retroexcavadora de '+D.auditoria_puentes_horas.contratista+'. '+
           'El .xlsx de infraestructura no presupuesta este concepto, por eso no tiene presupuesto propio '+
           'ni % de avance individual. El detalle por OT está en el panel "Trabajo de Puentes Propia + Cedrela".',
    ejecutadas: phNOT('Confirmado'), enEjecucion: phNOT('En Ejecución'), pendientes: phNOT('Pendiente'),
    avance: null, costo: D.auditoria_puentes_horas.costo,
  };
  // Fila de Total: suma las TRES filas visibles, Cedrela incluida. El % usa el mismo cociente que
  // el modelo (confirmadas / presupuestadas) aplicado al total, no un promedio de porcentajes —
  // promediar 28,6% y 78,6% daría 53,6%, que no significa nada.
  //
  // OJO con el denominador: el presupuesto de 42 unidades cubre Tercero y Propia, y Cedrela no
  // aporta presupuesto propio (el .xlsx no lo presupuesta). Al sumar sus confirmadas al numerador,
  // el % puede pasar de 100% si el trabajo con retro supera lo presupuestado — no es un error de
  // cálculo sino lo que dice el dato, y por eso la barra se topa en 100% pero el número no se
  // recorta.
  const puTot = [...D.auditoria_puentes, puCedrela].reduce((t,p)=>({
    tipo:'Total puentes', presupuestado:t.presupuestado+(p.presupuestado||0), ejecutadas:t.ejecutadas+p.ejecutadas,
    enEjecucion:t.enEjecucion+p.enEjecucion, pendientes:t.pendientes+p.pendientes,
    costo:Math.round((t.costo+p.costo)*100)/100, avance:null,
  }), {presupuestado:0, ejecutadas:0, enEjecucion:0, pendientes:0, costo:0});
  puTot.avance = puTot.presupuestado>0 ? Math.round(puTot.ejecutadas/puTot.presupuestado*1000)/10 : null;
  document.getElementById('audit-puentes').innerHTML =
    D.auditoria_puentes.map(p=>puFila(p)).join('') + puFila(puCedrela) + puFila(puTot, 'pu-total');

  // Trabajo de Puentes Propia + Cedrela: "Construccion de Puentes retro excavadora x Hs", horas de
  // retroexcavadora del contratista Cedrela que apoyan la construcción de puentes de labor propia.
  // OJO con el rótulo: esta tabla cuenta SOLO esas horas de Cedrela. Los puentes de labor propia
  // como unidades construidas se cuentan arriba, en Puentes por Unidad, y no se repiten acá — una
  // hora de retro no es un puente. Los dos paneles de puentes no llevan subtítulo (se quitaron a
  // pedido del usuario): la regla vive acá y en el README, no en pantalla.
  //
  // Las horas ya vienen sumadas por el modelo, con el marcador 0,01 de Albor descontado; cuando un
  // estado tiene OT pero ninguna hora cargada se muestra "—" y se aclara cuántas OT están en esa
  // situación, en vez de un 0,00 que se leería como "se trabajó cero".
  const ph = D.auditoria_puentes_horas;
  document.getElementById('audit-puentes-horas').innerHTML = ph.estados.map(e=>{
    // La aclaración va en la celda de Horas, que es la que muestra el guion: explica por qué no
    // hay horas justo donde se ve el hueco, en vez de dejarlo sin motivo.
    const nota = e.sinHorasCargadas>0
      ? ` <span class="ip-nota">${e.sinHorasCargadas} OT sin horas cargadas</span>` : '';
    const horas = e.nOT===0 ? '<span class="ip-sin">—</span>'
      : (e.horas>0 ? fmt2(e.horas)+' h'+nota : `<span class="ip-sin">—</span>${nota}`);
    // Un estado sin ninguna OT no se puede desplegar: no hay nada que mostrar.
    const abierta = auditPuentesHorasAbierto===e.estado && e.nOT>0;
    const caret = caretHtml(e.nOT>0 ? abierta : null) + ' ';
    let html = `<tr class="${e.nOT>0?'pu-fila':''}${abierta?' open':''}" data-estado="${escAttr(e.estado)}">`+
      `<td>${caret}${chipEstadoPuentes(e.estado)}</td>`+
      `<td class="tr mono">${e.nOT||'<span class="pu-cero">0</span>'}</td><td class="tr mono">${horas}</td></tr>`;
    if(abierta) html += puentesHorasDetalle(e);
    return html;
  }).join('');

  // Gastos: un único concepto, "Desalijo Karanda'y / Carandai" (AUDITORIA_GASTO_DESALIJO,
  // config.js) — ver nota en data.js sobre el criterio de coincidencia (concepto puntual dentro
  // de Servicio/Observación, no la frase completa ni la palabra "desalijo" sola). Si nOT===0 (sin
  // ninguna OT que coincida) se muestra el estado vacío explícito en vez de una fila con puros
  // ceros silenciosos, y nunca se completa con otro trabajo para evitar dejarla vacía.
  document.getElementById('audit-gastos-sub').textContent = '';
  document.getElementById('audit-gastos').innerHTML = D.auditoria_gastos.map(g=>
    g.nOT
      ? `<tr><td>${g.trabajo}</td><td class="tr mono">${g.horas?fmt2(g.horas):'-'}</td><td class="tr mono">${g.litros?fmt2(g.litros):'-'}</td><td class="tr mono">$ ${fmtUSD(g.costo)}</td><td class="tr mono">${g.nOT} (${g.nConfirmadas} conf.)</td></tr>`
      : `<tr><td>${g.trabajo}</td><td class="tr mono">0,00</td><td class="tr mono">0,00</td><td class="tr mono">$ 0,00</td><td class="tr" style="color:var(--muted)">Sin ejecución registrada</td></tr>`
  ).join('');

  // Ítems sin ninguna OT que matchee van atenuados y con un title que dice por qué: la fila no es
  // un error, es un ítem del presupuesto todavía sin ejecución cargada (o cargada con otro nombre).
  // Los huecos usan el guion gris del resto del dashboard en vez del "-" suelto que había antes.
  const auGuion = '<span class="ip-sin">—</span>';
  document.getElementById('audit-items').innerHTML = D.auditoria_items.map(i=>
    `<tr class="${i.tieneOT?'':'au-sin'}"${i.tieneOT?'':' title="Ítem del presupuesto sin ninguna OT que coincida — todavía sin ejecución cargada, o cargada con otro nombre"'}>`+
    `<td>${i.especificacion}</td><td>${i.unidadMedida||auGuion}</td>`+
    `<td class="tr mono">${i.cantidadPresupuestada?fmt2(i.cantidadPresupuestada):auGuion}</td>`+
    `<td class="tr mono">${i.horas?fmt2(i.horas):auGuion}</td>`+
    `<td class="tr mono">${i.otPropia||auGuion}</td><td class="tr mono">${i.otTercero||auGuion}</td></tr>`
  ).join('');
  // Metros: la columna de % Avance es N/D en TODAS las filas y lo va a seguir siendo mientras las
  // OT no traigan metraje real. Antes cada fila repetía la frase entera ("N/D — sin metraje real en
  // OT"), una columna de texto idéntico cuatro veces; ahora la explicación vive una sola vez en el
  // subtítulo del panel y la celda muestra el N/D escueto. El rótulo "aprox." de la columna de
  // avance SÍ se mantiene por fila: ahí no es repetición, es la advertencia de que ese número son
  // OT contadas y no metros medidos.
  document.getElementById('audit-metros').innerHTML = D.auditoria_metros.length ? D.auditoria_metros.map(i=>
    `<tr><td>${i.especificacion}</td><td class="tr mono">${fmt2(i.metrosPresupuestados)}</td>`+
    `<td class="tr mono">${i.otConfirmadas} <span class="pu-ud">OT confirmadas</span> <span class="pu-aprox" title="Aproximación: son OT contadas, no metros medidos">aprox.</span></td>`+
    `<td class="tr"><span class="ip-sin">N/D</span></td></tr>`
  ).join('') : '<tr><td colspan="4" style="text-align:center;color:var(--muted);padding:16px">Sin ítems presupuestados en Metros</td></tr>';
}
// ---- Auditoría · Siembra por Parcela ----
// Tabla de CARGA, no de gestión: dice qué corregir en Albor. Todos los números salen ya
// clasificados de construirAuditoriaSiembra (js/data/auditoria.js); acá no se calcula nada.
// El diagnóstico usa los mismos chips de estado que el Seguimiento de Receta (.rc-est) para no
// inventar un vocabulario visual nuevo: ámbar = hay que corregir, azul = falta completar,
// verde = coincide, gris = todavía no hay con qué comparar.
// Tarjeta de KPI de Auditoria, con la misma forma que las de los otros modulos: rotulo arriba,
// cifra grande con su color de severidad y un pie opcional. El color viaja como la letra de la
// clase (.c-g / .c-y / .c-o / .c-gris) para no repetir aca el mapa de colores, que vive en
// panel.css y es el mismo que usan Combustible, Insumos y Alertas.
// `tip` es el texto largo del title: el pie dice lo corto y el title lo completo.
function kpiAuditoria(lab, n, col, pie, tip){
  return '<div class="kpi kpi-acc kpi-'+col+'"'+(tip?' title="'+escAttr(tip)+'"':'')+'>'+
    '<div class="k-lab">'+escHtml(lab)+'</div>'+
    '<div class="k-val c-'+col+'">'+fmt(n)+'</div>'+
    (pie?'<div class="k-foot">'+escHtml(pie)+'</div>':'')+
  '</div>';
}
const SB_DIAG = {
  ok:            {label:'Coincide',            cls:'rc-e-segun', ayuda:'La parcela declara la misma superficie que confirman las OT.'},
  supera_plan:   {label:'Supera la parcela',   cls:'rc-e-sobre', ayuda:'La parcela declara MÁS hectáreas sembradas que las que tiene. Es imposible: hay que corregirlo en Albor.'},
  sin_cargar:    {label:'Falta cargar',        cls:'rc-e-bajo',  ayuda:'Las OT confirman siembra pero la parcela sigue en cero.'},
  // Las dos direcciones del desvio de carga. Se nombran por lo que hay que hacer con cada una, no
  // por el signo: "declara de mas" es superficie cargada a mano que ninguna OT respalda y "declara
  // de menos" es trabajo confirmado que la parcela todavia no refleja.
  declara_mas:   {label:'Parcela declara de más',  cls:'rc-e-sobre', ayuda:'La parcela declara MÁS hectáreas sembradas que las que confirman las OT. Sobra superficie cargada a mano que ninguna orden respalda.'},
  declara_menos: {label:'Parcela declara de menos',cls:'rc-e-bajo',  ayuda:'Las OT confirman MÁS superficie sembrada que la que declara la parcela. Hay trabajo confirmado que la parcela todavía no refleja.'},
  // Se conserva como respaldo: si algun dia apareciera un estado sin entrada propia, la fila cae
  // aca en vez de romperse (ver el fallback de renderAuditoriaSiembra).
  difiere:       {label:'Difiere de la OT',    cls:'rc-e-bajo',  ayuda:'La parcela y las OT confirmadas no coinciden.'},
  sin_confirmar: {label:'OT sin confirmar',    cls:'rc-e-sobre', ayuda:'Hay OT de siembra abiertas: hasta que no se confirmen, su superficie no se puede acreditar.'},
  sin_ot:        {label:'Sin OT de siembra',   cls:'rc-e-sin',   ayuda:'La parcela declara siembra pero no existe ninguna OT de siembra para ese lote.'},
  // La parcela se trabajo pero todavia no se sembro. No es un desvio de carga: no hay dos fuentes
  // que comparar. Gris, el mismo tono con que el panel marca lo que todavia no se puede comparar.
  sin_sembrar:   {label:'Sin sembrar',         cls:'rc-e-sin',   ayuda:'El lote tiene labores de preparación de suelo confirmadas, pero ninguna OT de siembra y la parcela no declara hectáreas sembradas. Clic en la fila para ver qué se trabajó.'},
  // Las dos direcciones del eje "vs. plan", cuando las dos fuentes ya coincidieron entre si.
  // "de menos" es avance pendiente (azul, falta completar) y "de mas" es imposible —no se puede
  // sembrar mas superficie de la que el lote tiene— y por eso va en ambar, como 'supera_plan'.
  // El label de las dos se completa con las hectareas en renderAuditoriaSiembra.
  siembra_menos: {label:'Siembra de menos',    cls:'rc-e-bajo',  ayuda:'La OT y la parcela dicen lo mismo, pero esa superficie no cubre el plan del lote: queda sin sembrar la diferencia.'},
  siembra_mas:   {label:'Siembra de más',      cls:'rc-e-sobre', ayuda:'Las labores de siembra suman MÁS hectáreas que las que tiene el lote. Es imposible: hay que revisar las Unidades/Dosis de esas OT.'},
};
// Lote desplegado en la tabla de Siembra por Parcela. Vive fuera del render para sobrevivir al
// redibujado, mismo patron que combUsoAbierto / auditPuentesHorasAbierto. null = todo plegado.
// Clave de la fila abierta: CULTIVO|LOTE, la misma con que el modelo indexa las parcelas. El lote
// solo no alcanza — 29 lotes de la 26/27 llevan dos cultivos a la vez (el .74A es sorgo y maiz), y
// con el lote como clave un clic abria los dos detalles a la vez.
let auditSiembraAbierta = null;
function renderAuditoriaSiembra(){
  const A = D.auditoria_siembra;
  const sinDato = '<span class="ip-sin">—</span>';

  // El acceso a Albor es la acción que sigue a leer esta tabla: va en su propia barra, arriba de
  // todo, con el mismo botón de contorno que ya usa "Ver detalle" en Posibles Problemas.
  document.getElementById('sb-acciones').innerHTML =
    '<a class="prob-link sb-albor" href="'+ALBOR_CULTIVOS_URL+'" target="_blank" rel="noopener noreferrer" '+
    'title="Abre la pantalla de Cultivos de Albor, donde se cargan las hectáreas sembradas de cada parcela">'+
    'Cargar hectáreas sembradas en Albor <span class="sb-ext">↗</span></a>'+
    '<span class="sb-acciones-nota">Ahí se corrige lo que esta tabla señala</span>';

  // Las cuatro cifras van en tarjetas .kpi, las MISMAS que usan los otros seis modulos (ver
  // kpiAuditoria mas abajo). Hasta el 19/11/2026 eran .rc-chip, una pieza propia de Auditoria —
  // mas chica, con borde de color y la cifra en 19px— y el modulo se leia como si fuera de otro
  // tablero. El dato y el criterio no cambian: lo que cambia es la caja.
  // El pie de las dos primeras tarjetas ancla la comparacion: sin el, "201 auditadas / 135
  // coinciden" invita a leer 66 problemas cuando son 22 — las otras 44 no tienen siembra que
  // comparar todavia.
  document.getElementById('sb-kpis').innerHTML =
    kpiAuditoria('Parcelas auditadas', A.n_parcelas, 'gris',
      A.n_sin_sembrar ? A.n_con_siembra+' con siembra · '+A.n_sin_sembrar+' solo con preparación'
                      : 'con siembra declarada o con OT') +
    kpiAuditoria('Coinciden', A.n_con_siembra - A.n_desvios, 'g',
      A.n_sin_sembrar ? 'de las '+A.n_con_siembra+' con siembra' : 'la parcela y sus OT dicen lo mismo') +
    kpiAuditoria('Superan la parcela', A.n_supera_plan, 'o', 'más hectáreas que el lote') +
    kpiAuditoria('Otras diferencias', A.n_desvios - A.n_supera_plan, 'gris', 'el resto de los desvíos de carga');

  // Subtítulo: los dos totales enfrentados. La brecha entre ambos es, en una sola cifra, todo lo
  // que hay para corregir.
  document.getElementById('sb-sub').textContent =
    'OT ' + fmt2(A.total_sembradas) + ' ha · parcelas ' +
    fmt2(A.total_declaradas) + ' ha · plan ' + fmt2(A.total_plan) + ' ha';

  document.getElementById('sb-filas').innerHTML = A.filas.length ? A.filas.map(f=>{
    const d = SB_DIAG[f.estado] || SB_DIAG.difiere;
    // Las dos del eje "vs. plan" llevan la cifra en el propio chip: sin ella la fila no dice CUANTO
    // falta o sobra — la columna Diferencia es la de la OTRA comparacion (OT contra parcela) y en
    // estos casos marca 0,00.
    const dLabel = f.estado==='siembra_menos' ? d.label+' '+fmt2(f.falta_plan)+' ha'
      : (f.estado==='siembra_mas' ? d.label+' '+fmt2(f.exceso_plan)+' ha' : d.label);
    // Las labores son la prueba visible de la causa: cuando un lote se sembró en dos etapas con
    // labores distintas, cada OT sembró una PARTE y entre las dos cubren el lote una sola vez — pero
    // el campo de la parcela cuenta el lote completo y encima le suma una de las dos OT.
    const laboresHtml = f.labores.length
      ? f.labores.map(l=>`${escHtml(l.nombre.trim())} <span class="pu-ud">${fmt2(l.ha)} ha</span>`).join('<br>')
      : (f.sinConfirmar.length
          ? f.sinConfirmar.map(o=>`<span class="pu-curso">OT ${escHtml(o.ot)} · ${escHtml(o.estado)}</span>`).join('<br>')
          // Si lo unico que hay es resiembra, el guion sobra: la linea de abajo ya dice que paso.
          // Y si no hay siembra pero si preparacion, se dice que se trabajo: un guion solo haria
          // pensar que al lote no lo toco nadie.
          : (f.resiembras.length ? ''
             : (f.estado==='sin_sembrar'
                ? `<span class="sb-solo-prep">${f.preparacion.length} labor(es) de preparación · `+
                  `${f.preparacion.reduce((t,l)=>t+l.n_ot,0)} OT</span>`
                : sinDato)));
    // La resiembra va debajo de las labores que si suman, y dice que no acredita superficie. Se
    // muestra siempre que exista porque es la explicacion de la fila: por que el lote puede figurar
    // corto aunque se haya trabajado, y por que la parcela declara de mas (hectareasSembradas si la
    // suma). Sus hectareas NO estan en «Sembrado (OT)».
    const resiembraHtml = f.resiembras.map(l=>
      `<span class="sb-resiembra" title="Resembrar es volver a sembrar superficie ya sembrada: el lote no crece, así que estas hectáreas no se suman a Sembrado (OT)">`+
      `${escHtml(l.nombre.trim())} <span class="pu-ud">${fmt2(l.ha)} ha</span> · no suma superficie</span>`).join('<br>');
    const labores = [laboresHtml, resiembraHtml].filter(Boolean).join('<br>');
    const aviso2 = f.n_labores > 1
      ? '<br><span class="pu-aprox" title="El lote se sembró en dos etapas con labores distintas: cada OT sembró una parte y entre las dos cubren el lote una sola vez">sembrado en 2 etapas</span>'
      : '';
    // El campo de la parcela (hectareasSembradas, de Albor) SUMA la resiembra, y por eso un lote
    // puede declarar el doble de su superficie: el 35A dice 100,60 ha sobre un lote de 50,30.
    // Verificado en los 7 lotes resembrados de la 26/27: declaradas = siembra + resiembra, al
    // centavo. Cuando la cuenta cierra se dice en la celda; si no cierra no se dice nada, porque
    // entonces la diferencia no es solo la resiembra y afirmarlo seria inventar.
    const notaDecl = f.ha_resiembra > 0 && f.declaradas > 0
      && Math.abs(f.declaradas - (f.sembradas_crudo + f.ha_resiembra)) <= 0.02
      ? `<span class="sb-decl-nota" title="Albor suma la resiembra a las hectáreas sembradas de la parcela: ${fmt2(f.sembradas_crudo)} de siembra + ${fmt2(f.ha_resiembra)} de resiembra">incluye ${fmt2(f.ha_resiembra)} de resiembra</span>`
      : '';
    const difCls = Math.abs(f.dif) <= 0.01 ? 'ip-sin' : (f.dif > 0 ? 'rc-up' : 'rc-down');
    // Solo se puede desplegar una fila que tenga OT confirmadas o alguna OT abierta: si no hay
    // ninguna (ej. el lote 13, que declara siembra sin OT), no hay nada que mostrar y la fila no
    // responde al clic.
    const desplegable = f.n_ots > 0 || f.sinConfirmar.length > 0 || f.preparacion.length > 0;
    const abierta = desplegable && auditSiembraAbierta === f.cultivo+'|'+f.lote;
    const caret = caretHtml(desplegable ? abierta : null) + ' ';
    // Marca de fila: la parcela que NO coincide se distingue del resto antes de leer ninguna
    // columna. El chip de Diagnostico solo se ve al llegar a la ultima columna, y con 106 de 107
    // parcelas en verde encontrar la que falla era cuestion de recorrer la tabla entera. La clase
    // va en la fila entera, no en una celda, para que se vea igual con la tabla scrolleada en
    // horizontal. 'ok' no lleva marca: lo normal no se senaliza.
    // El borde de la fila toma el color de su propio chip: ambar lo que hay que corregir, azul lo
    // que falta completar, gris lo que todavia no se puede comparar. Si la fila y el chip se
    // pintaran distinto, la tabla tendria dos codigos de color para lo mismo.
    const MARCA = {'rc-e-sobre':' sb-dif sb-dif-corregir', 'rc-e-bajo':' sb-dif sb-dif-completar',
      'rc-e-sin':' sb-dif sb-dif-sincomparar'};
    const marca = f.estado==='ok' ? '' : (MARCA[d.cls] || ' sb-dif sb-dif-sincomparar');
    let html = `<tr class="${desplegable?'sb-fila':''}${abierta?' open':''}${marca}" data-lote="${escAttr(f.lote)}" data-clave="${escAttr(f.cultivo+'|'+f.lote)}">`+
      `<td class="mono">${caret}${escHtml(f.lote)}</td><td>${escHtml(f.cultivo)||sinDato}</td>`+
      `<td class="tr mono">${f.plan?fmt2(f.plan):sinDato}</td>`+
      `<td class="tr mono">${f.sembradas?fmt2(f.sembradas):sinDato}</td>`+
      `<td class="tr mono">${f.declaradas?fmt2(f.declaradas):sinDato}${notaDecl}</td>`+
      `<td class="tr mono ${difCls}">${f.estado==='sin_sembrar'?sinDato:(Math.abs(f.dif)<=0.01?'0,00':(f.dif>0?'+':'')+fmt2(f.dif))}</td>`+
      `<td>${labores}${aviso2}</td>`+
      `<td><span class="rc-est ${d.cls}" title="${escHtml(d.ayuda)}">${dLabel}</span></td></tr>`;
    if(abierta) html += siembraDetalle(f);
    return html;
  }).join('') : '<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:16px">Todavía no hay siembra cargada en la campaña</td></tr>';
}
// Detalle desplegable de una parcela: las OT de siembra que componen la fila, agrupadas por labor.
// Es la trazabilidad del número — qué OT, de qué fecha, de qué contratista y cuántas hectáreas.
//
// Va en DOS COLUMNAS, no apilado: a la izquierda la siembra del lote (lo que la fila audita) y a la
// derecha la preparación de suelo (el contexto con que se lee esa fila). Antes iba todo uno debajo
// del otro y un lote con siete labores de preparación empujaba la siembra fuera de la pantalla,
// justo cuando lo que hay que hacer es compararlas. Lado a lado se leen juntas y el desplegable
// mide la mitad de alto.
// No se puede hacer con las filas <tr class="det"> de siempre: dos listas de distinto largo no
// entran en una sola grilla de filas sin dejar huecos o inventar correspondencias entre renglones
// que no tienen nada que ver. Por eso el detalle es UNA fila con un <td> que ocupa todo el ancho y
// adentro una grilla de dos columnas, cada una con su propia tablita. En pantalla angosta la grilla
// cae sola a una columna (ver auditoria.css) y queda el apilado de antes.
function siembraDetalle(f){
  const sinDato = '<span class="ip-sin">—</span>';
  // Una tablita del detalle: encabezados + filas ya armadas. `cols` lleva el texto y si va a la
  // derecha, para no repetir la clase en cada celda.
  const tabla = (cols, filas) =>
    `<table class="sb-det-t"><thead><tr>`+
    cols.map(c=>`<th${c[1]?' class="tr"':''}>${escHtml(c[0])}</th>`).join('')+
    `</tr></thead><tbody>${filas}</tbody></table>`;
  const titulo = (txt, extra) =>
    `<div class="sb-det-tit${extra?' '+extra:''}">${escHtml(txt)}</div>`;
  const filaOT = o =>
    `<tr><td class="mono sb-det-ot">OT ${escHtml(o.ot)}</td>`+
    `<td>${o.fecha?ipFecha(o.fecha):sinDato}</td>`+
    `<td>${escHtml(o.contratista)||sinDato}</td>`+
    `<td class="tr mono">${fmt2(o.ha)}</td></tr>`;
  const COLS_OT = [['OT'],['Fecha real'],['Contratista'],['Hectáreas',1]];

  // ---- Columna izquierda: la siembra ----
  let izq = '';
  f.labores.forEach(l=>{
    izq += titulo(`${l.nombre.trim()} · ${l.ots.length} OT · ${fmt2(l.ha)} ha`);
    izq += tabla(COLS_OT, l.ots.map(filaOT).join(''));
  });
  // La resiembra va con la siembra porque es lo mismo hecho de nuevo, pero su encabezado repite que
  // no suma: nadie tiene que sumar estas hectareas a las de arriba al leer el desplegable.
  f.resiembras.forEach(l=>{
    izq += titulo(`${l.nombre.trim()} · ${fmt2(l.ha)} ha · no acredita superficie`, 'sb-det-tit-res');
    izq += tabla(COLS_OT, l.ots.map(filaOT).join(''));
  });
  // Sin confirmar: no suman superficie, pero explican por que una parcela puede figurar corta.
  if(f.sinConfirmar.length){
    izq += titulo(`Sin confirmar · ${f.sinConfirmar.length} OT`);
    izq += tabla([['OT'],['Servicio'],['Estado'],['Has. Reales',1]], f.sinConfirmar.map(o=>
      `<tr><td class="mono sb-det-ot">OT ${escHtml(o.ot)}</td>`+
      `<td>${escHtml(o.serv)||sinDato}</td>`+
      `<td>${chipEstadoPuentes(o.estado)}</td>`+
      `<td class="tr mono">${o.ha?fmt2(o.ha):sinDato}</td></tr>`).join(''));
  }
  if(!izq) izq = `<div class="sb-det-vacio">Sin OT de siembra cargadas</div>`;

  // ---- Columna derecha: la preparacion de suelo ----
  // Es contexto, no el sujeto de la auditoria: sirve para leer una parcela corta — si el suelo se
  // preparo entero y la siembra no llego, falta sembrar; si la preparacion tampoco cubrio el lote,
  // el atraso viene de antes. Una fila por labor, con su superficie y la ultima fecha.
  let der = '';
  if(f.preparacion.length){
    const totalHa = f.preparacion.reduce((s,l)=>s+l.ha,0);
    const totalOT = f.preparacion.reduce((s,l)=>s+l.n_ot,0);
    der += titulo(`${ETAPA_LABEL[ETAPA_ORDEN[0]]} · ${f.preparacion.length} labor(es) · ${totalOT} OT`+
      (totalHa ? ` · ${fmt2(totalHa)} ha` : ''));
    der += tabla([['Labor'],['Última fecha'],['OT',1],['Hectáreas',1]], f.preparacion.map(l=>
      `<tr><td>${escHtml(l.nombre.trim())}</td>`+
      `<td>${l.ultima?ipFecha(l.ultima):sinDato}</td>`+
      `<td class="tr mono">${l.n_ot}</td>`+
      // Sin ha: la labor se mide por hora y no acredita superficie. Se dice por que, en vez de
      // mostrar un 0,00 que se leeria como "no trabajo nada".
      `<td class="tr mono">${l.n_ha ? fmt2(l.ha) : '<span class="ip-sin" title="Labor medida por hora: no acredita superficie">—</span>'}</td></tr>`
    ).join(''));
  } else {
    der = `<div class="sb-det-vacio">Sin labores de preparación de suelo cargadas</div>`;
  }

  return `<tr class="sb-det"><td colspan="8"><div class="sb-det-grid">`+
    `<div class="sb-det-col">${izq}</div><div class="sb-det-col">${der}</div>`+
    `</div></td></tr>`;
}
// Chip de estado de OT, con el mismo vocabulario de color que ya usa el dashboard: verde =
// ejecutado y confirmado, ámbar = en curso, gris = todavía no arrancó. Es el mismo criterio que
// distingue las columnas En Ejecución / Pendientes de Puentes por Unidad, ahora también acá.
function chipEstadoPuentes(estado){
  const cls = estado==='Confirmado' ? 'est-conf' : estado==='En Ejecución' ? 'est-curso' : 'est-pend';
  return `<span class="au-est ${cls}">${escHtml(estado)}</span>`;
}
// Detalle de un estado: las OT que lo componen, para poder ir del resumen a la orden concreta.
// Sale de D.auditoria_puentes_horas.ots, que el modelo ya trae calculado (una entrada por OT única,
// con sus horas sumadas y el marcador 0,01 descontado) — acá no se suma ni se filtra ninguna línea
// del .xlsx. El estado se compara con normEstadio, exactamente el mismo criterio con el que el
// modelo armó las filas, así que el detalle nunca puede mostrar más ni menos OT que su fila.
// Tres columnas, las mismas de la tabla que lo contiene: Fecha · OT | Lote | Horas.
function puentesHorasDetalle(e){
  const ots = D.auditoria_puentes_horas.ots.filter(o=>normEstadio(o.estado)===normEstadio(e.estado));
  let html = `<tr class="dethead"><td colspan="3">${escHtml(e.estado)} · ${ots.length} OT</td></tr>`;
  html += `<tr class="detcols"><td>Fecha · OT</td><td>Lote</td><td class="tr">Horas</td></tr>`;
  html += ots.map(o=>{
    // horas===0 significa "todavía no se cargaron", no "se trabajó cero": guion, nunca 0,00 h.
    const horas = o.horas>0 ? fmt2(o.horas)+' h' : '<span class="ip-sin">— sin cargar</span>';
    return `<tr class="det"><td class="dl">${o.fecha?ipFecha(o.fecha):'<span class="ip-sin">—</span>'} · <b>OT ${escHtml(o.ot)}</b></td>`+
      `<td>${escHtml(o.lote)||'<span class="ip-sin">—</span>'}</td><td class="tr mono">${horas}</td></tr>`;
  }).join('');
  return html;
}

// ================== AUDITORÍA · INSUMOS POR PARCELA ==================
// Sub-módulo de la pestaña Auditoría. Trabaja SIEMPRE sobre D.insumos_parcela.movs (data.js): un
// objeto por línea de insumo de una OT confirmada, con su lote y sus hectáreas reales. Acá no se
// vuelve a leer el .xlsx ni se reinterpreta ninguna regla de origen — solo se filtra y se agrega.

// Cambio de sub-módulo dentro de Auditoría. No toca la navegación de módulos (.tab/.page).
function mostrarAuditoria(vista, btn){
  document.querySelectorAll('#audit-subnav .subtab').forEach(b=>b.classList.toggle('active', b===btn));
  document.querySelectorAll('.audit-view').forEach(v=>v.classList.toggle('active', v.id==='audit-view-'+vista));
}

// Parcela desplegada en "Resumen por Parcela" (una sola a la vez). Vive acá y no en el DOM porque
// la tabla se redibuja entera en cada filtro; guardarla en una variable evita que el detalle quede
// abierto sobre un lote que ya no está en el resultado.
let ipParcelaAbierta = null;

// Los filtros, en el mismo orden en que aparecen en la barra. 'campania' es el filtro padre (acota
// qué valores existen en todos los demás); el resto son independientes entre sí y se combinan con
// AND.
// No hay filtro de Zona ni de Campo: el dato real tiene un solo valor de cada uno (CENTRO / LA
// TERESA), así que un selector con una única opción no filtra nada. Tampoco hay filtro de período:
// la Campaña ya delimita el tiempo, y dentro de una campaña recortar por mes parte las aplicaciones
// de un mismo lote en pedazos que no se pueden comparar por hectárea.
const IP_FILTROS = [
  {sel:'ipcampania', campo:'campania'}, {sel:'iplote', campo:'lote'},
  {sel:'ipcultivo', campo:'cultivo'}, {sel:'iptipo', campo:'tipo'},
  {sel:'ipinsumo', campo:'insumo'},
];
function ipValor(sel){ const el=document.getElementById(sel); return el?el.value:'ALL'; }
// El "Estado de receta" NO entra en IP_FILTROS y no se aplica sobre los movimientos: el estado no
// es un dato de la linea de consultaOT sino el resultado de comparar la dosis del conjunto
// (cantidad del insumo en el lote / hectareas del lote) contra la receta. Filtrar movimientos por
// el estado cambiaria esas mismas sumas y el estado se volveria circular. Por eso se aplica DESPUES
// de agrupar, acotando que insumos y que lotes se listan; las cantidades, hectareas y costos de
// cada lote se siguen calculando sobre el lote completo.
function ipEstadoRecetaSel(){ return ipValor('ipreceta'); }
// Aplica todos los filtros activos menos el indicado en `excepto` (que se usa para calcular las
// opciones disponibles de ese propio selector: un filtro nunca debe limitar su propia lista, si no
// al elegir un valor desaparecerían todos los demás y no se podría cambiar la selección).
function ipFiltrar(movs, excepto){
  return IP_FILTROS.reduce((acc,f)=>{
    if(f.sel===excepto) return acc;
    const v = ipValor(f.sel);
    if(v==='ALL') return acc;
    return acc.filter(m=>m[f.campo]===v);
  }, movs);
}
// Repuebla los 8 selectores con los valores REALES que quedan disponibles según los otros filtros,
// conservando la selección actual cuando sigue existiendo. Así nunca se ofrece una combinación que
// da cero resultados, y ningún valor presente en el dato queda oculto.
// Se repite hasta que ninguna selección cambie (máximo 4 vueltas, tantas como haga falta y nunca
// infinitas: una selección solo puede pasar a "Todas", nunca al revés, así que el proceso siempre
// converge). Hace falta porque los filtros se recorren en orden: al cambiar de campaña, una
// selección vieja que ya no existe —un lote de otra campaña, por ejemplo— dejaría sin opciones
// a los filtros que se procesan ANTES que ella, aunque después se reinicie sola.
function poblarFiltrosInsumosParcela(){
  for(let vuelta=0; vuelta<4; vuelta++){
    const antes = IP_FILTROS.map(f=>ipValor(f.sel)).join('|');
    poblarFiltrosInsumosParcelaUnaVuelta();
    if(IP_FILTROS.map(f=>ipValor(f.sel)).join('|')===antes) return;
  }
}
function poblarFiltrosInsumosParcelaUnaVuelta(){
  const todos = D.insumos_parcela.movs;
  IP_FILTROS.forEach(f=>{
    const sel = document.getElementById(f.sel);
    if(!sel) return;
    const disp = ipFiltrar(todos, f.sel);
    let opciones;
    if(f.campo==='campania'){
      // Campaña es el filtro PADRE: ofrece siempre todas las campañas presentes en las aplicaciones,
      // sin recortarse por los demás filtros. Si se recortara, al elegir un lote que existe en
      // una sola campaña el selector quedaría con una única opción y no se podría cambiar de
      // campaña sin limpiar antes el resto. Al cambiarla, las selecciones que ya no existen en la
      // campaña nueva se reinician solas (ver el bucle de convergencia más arriba).
      // El value es SIEMPRE la clave real de consultaOT ('26/27', '26'); CAMPANIA_LABEL solo
      // cambia el texto visible ('26' se lee "Zafriña26"), igual criterio que el filtro de Servicios.
      opciones = D.insumos_parcela.campanias.map(c=>({v:c, t:CAMPANIA_LABEL[c]||c}));
    } else {
      // numeric:true para que los lotes se ordenen como los lee una persona (.03A, .09B, 111, 205D)
      // y no en orden de caracteres, donde "111" caería antes que "21".
      opciones = [...new Set(disp.map(m=>m[f.campo]))].filter(v=>v)
        .sort((a,b)=>a.localeCompare(b,'es',{numeric:true})).map(v=>({v,t:v}));
    }
    const actual = sel.value;
    // Campaña no tiene opción "Todas": el costo por hectárea y las comparaciones entre lotes
    // solo tienen sentido dentro de una misma campaña.
    sel.querySelectorAll(f.campo==='campania' ? 'option' : 'option:not([value=ALL])').forEach(o=>o.remove());
    opciones.forEach(o=>{ const el=document.createElement('option'); el.value=o.v; el.textContent=o.t; sel.appendChild(el); });
    if([...sel.options].some(o=>o.value===actual)) sel.value=actual;
    else sel.value = f.campo==='campania' ? (opciones[0]?opciones[0].v:'') : 'ALL';
  });
}
// Primera carga: preselecciona la campaña vigente si aparece en las aplicaciones, y recién después
// puebla el resto de los filtros sobre esa campaña.
function inicializarFiltrosInsumosParcela(){
  const sel = document.getElementById('ipcampania');
  sel.innerHTML='';
  D.insumos_parcela.campanias.forEach(c=>{ const o=document.createElement('option'); o.value=c; o.textContent=CAMPANIA_LABEL[c]||c; sel.appendChild(o); });
  if([...sel.options].some(o=>o.value===D.campania_actual)) sel.value=D.campania_actual;
  poblarFiltrosInsumosParcela();
}
// Al cambiar cualquier filtro: se recalculan las opciones de los demás y se cierra el detalle de
// lote abierto (puede haber quedado fuera del nuevo resultado).
function cambiarFiltroInsumosParcela(){
  ipParcelaAbierta = null;
  poblarFiltrosInsumosParcela();
  renderInsumosParcela();
}

// Agrupa las aplicaciones filtradas por lote. La superficie del lote es el MÁXIMO de las
// hectáreas reales de sus OT, no la suma: varias aplicaciones se hacen sobre la misma superficie
// física, sumarlas multiplicaría el terreno por la cantidad de pasadas y diluiría el costo por
// hectárea justo en los lotes más trabajados — que es lo que la auditoría busca detectar.
function ipAgruparParcelas(movs){
  const map = new Map();
  movs.forEach(m=>{
    let o = map.get(m.parcela);
    if(!o){ o={parcela:m.parcela, lote:m.lote, cultivo:m.cultivo, campania:m.campania, zona:m.zona, campo:m.campo,
      ha:null, ots:new Set(), insumos:new Set(), costo:0, movs:[]}; map.set(m.parcela,o); }
    o.costo += m.costoTotal;
    if(m.otRef) o.ots.add(m.otRef);
    o.insumos.add(m.tipo+'|'+m.insumo);
    if(m.ha!=null && (o.ha==null || m.ha>o.ha)) o.ha = m.ha;
    o.movs.push(m);
  });
  return [...map.values()].map(o=>({
    ...o, nOT:o.ots.size, nInsumos:o.insumos.size,
    costo: Math.round(o.costo*100)/100,
    costoHa: o.ha ? Math.round((o.costo/o.ha)*100)/100 : null,
  }));
}
function ipFecha(d){ return d ? ('0'+d.getDate()).slice(-2)+'/'+('0'+(d.getMonth()+1)).slice(-2)+'/'+d.getFullYear() : '—'; }
// Celda "por hectárea": sin hectáreas reales de la OT muestra un guion gris con la explicación en
// el tooltip, nunca un 0 ni un valor estimado.
function ipCelda(valor, ha, formato){
  if(ha==null || !ha) return '<span class="ip-sin" title="Esta orden no registra una superficie trabajada: sin hectáreas reales no se puede calcular el valor por hectárea">—</span>';
  return formato(valor);
}

// Insumos de un lote, agrupados por (insumo, unidad) — un mismo insumo registrado en dos unidades
// distintas nunca se suma en una sola cantidad. Se extrajo de ipDetalleParcela() sin cambiarle una
// coma, para poder reusarlo tambien en los contadores del seguimiento de receta, que necesitan el
// estado de TODOS los lotes y no solo del que este abierto.
// dosisRealHa es la UNICA fuente de verdad de la dosis real: el mismo numero que imprime la columna
// "Dosis Real" es el que se pasa a la comparacion con receta. No se recalcula en ningun otro lado.
function ipInsumosDeParcela(p){
  const porInsumo = new Map();
  p.movs.forEach(m=>{
    const k = m.insumo+'|'+m.unidad;
    if(!porInsumo.has(k)) porInsumo.set(k, {insumo:m.insumo, unidad:m.unidad, cantidad:0, costo:0, fechas:new Set(), ots:new Set()});
    const o = porInsumo.get(k);
    o.cantidad += m.cantidad; o.costo += m.costoTotal;
    if(m.fecha) o.fechas.add(ipFecha(m.fecha));
    if(m.otRef) o.ots.add(m.otRef);
  });
  return [...porInsumo.values()].sort((a,b)=>b.costo-a.costo).map(i=>{
    const dosisRealHa = p.ha ? i.cantidad/p.ha : null;
    return Object.assign({}, i, {dosisRealHa, receta: evaluarDosisContraReceta(D.recetas,
      {campania:p.campania, cultivo:p.cultivo, insumo:i.insumo, unidad:i.unidad, dosisRealHa})});
  });
}
// Un lote entra en el listado si alguno de sus insumos esta en el estado de receta seleccionado.
function ipInsumosVisibles(lista){
  const est = ipEstadoRecetaSel();
  return est==='ALL' ? lista : lista.filter(i=>i.receta.estadoReceta===est);
}

// Este sub-módulo NO tiene fila de KPIs ni nota de fuente (se quitaron a pedido del usuario): sus
// cifras se leen en los paneles de abajo, que las dan desglosadas —por unidad de medida y por
// lote— en vez de agregadas en cuatro tarjetas. Las reglas de origen (qué hoja, qué fórmulas, de
// dónde sale la receta) están documentadas en el README y en construirAuditoriaInsumosParcela.
function renderInsumosParcela(){
  const movs = ipFiltrar(D.insumos_parcela.movs, null)
    .slice().sort((a,b)=>(b.fecha?b.fecha.getTime():0)-(a.fecha?a.fecha.getTime():0));

  // ---- Aviso de cobertura de hectáreas ----
  // Las líneas sin hectáreas reales se muestran igual (lote, insumo,
  // cantidad y costo son datos propios de consultaInsumos), pero no pueden expresarse por hectárea.
  // Se avisa con el número exacto en vez de dejar guiones sin explicación.
  const sinHaMovs = movs.filter(m=>m.ha==null);
  const aviso = document.getElementById('ip-aviso');
  aviso.classList.toggle('hidden', sinHaMovs.length===0);
  if(sinHaMovs.length){
    const costoSinHa = Math.round(sinHaMovs.reduce((s,m)=>s+m.costoTotal,0)*100)/100;
    const sinSup = sinHaMovs.filter(m=>m.motivoSinHa==='sin_superficie').length;
    const otros = sinHaMovs.length-sinSup;
    const motivos=[];
    if(sinSup) motivos.push('<b>'+fmt(sinSup)+'</b> porque son trabajos donde solo se usan insumos (aplicación con mochila y similares): la orden no registra una superficie trabajada');
    if(otros) motivos.push('<b>'+fmt(otros)+'</b> porque su orden no trae Has. Reales cargadas');
    aviso.innerHTML = '<b>'+fmt(sinHaMovs.length)+' de '+fmt(movs.length)+' aplicaciones</b> ($ '+fmtUSD(costoSinHa)+
      ') no tienen hectáreas reales: '+motivos.join('; ')+'. Se muestran igual con su lote, cantidad y costo, '+
      'pero las columnas y KPIs «por hectárea» las dejan fuera — no se las estima ni se las reemplaza por las '+
      'hectáreas planificadas, que son otra magnitud.';
  }

  // ---- Aviso de consumo todavía no confirmado ----
  // El módulo cuenta SOLO líneas de OT confirmadas (ver construirAuditoriaInsumosParcela). Las que
  // están En Ejecución o Pendientes traen insumo aplicado igual, y no verlas en ninguna parte se
  // lee como que ese consumo no existe. No se suman —mezclaría lo planificado con lo ejecutado—,
  // se avisan: mismo criterio que el aviso de hectáreas de arriba. Se filtran con los MISMOS
  // filtros del panel, así el número corresponde siempre a lo que se está mirando.
  const pendMovs = ipFiltrar(D.insumos_parcela.pendientes, null);
  const avisoPend = document.getElementById('ip-aviso-pendientes');
  avisoPend.classList.toggle('hidden', pendMovs.length===0);
  if(pendMovs.length){
    const costoPend = Math.round(pendMovs.reduce((s,m)=>s+m.costoTotal,0)*100)/100;
    const otsPend = new Set(pendMovs.map(m=>m.ot).filter(Boolean)).size;
    const prodPend = new Set(pendMovs.map(m=>m.tipo+'|'+m.insumo)).size;
    // Se desglosa por estado porque no es lo mismo una OT En Ejecución (el trabajo se está
    // haciendo) que una Pendiente (todavía no empezó), y el que mira el aviso necesita saber cuál
    // de las dos pesa más antes de decidir si el número le importa.
    const porEstadoPend = new Map();
    pendMovs.forEach(m=>{ const e=m.estadoOT||'(sin estado)'; porEstadoPend.set(e,(porEstadoPend.get(e)||0)+1); });
    const detallePend = [...porEstadoPend.entries()].sort((a,b)=>b[1]-a[1])
      .map(([e,n])=>'<b>'+fmt(n)+'</b> '+e).join(' y ');
    avisoPend.innerHTML = 'Además hay <b>'+fmt(pendMovs.length)+' aplicaciones</b> ($ '+fmtUSD(costoPend)+
      ') en <b>'+fmt(otsPend)+'</b> órdenes que todavía no están confirmadas ('+detallePend+'), con '+
      fmt(prodPend)+' productos distintos. <b>No están contadas en ningún número de este módulo</b>: '+
      'se cuentan solo las órdenes confirmadas, igual que los importes del resto del tablero, para no '+
      'mezclar lo planificado con lo ejecutado. Entran solas cuando la orden se confirme.';
  }

  // ---- Cantidad utilizada por unidad de medida ----
  const porUnidad = new Map();
  movs.forEach(m=>{
    const k = normHdr(m.unidad)||'(sin unidad)';
    if(!porUnidad.has(k)) porUnidad.set(k, {unidad:m.unidad, cantidad:0, costo:0, insumos:new Set()});
    const o = porUnidad.get(k);
    o.cantidad += m.cantidad; o.costo += m.costoTotal; o.insumos.add(m.tipo+'|'+m.insumo);
  });
  const unidadesOrd = [...porUnidad.values()].sort((a,b)=>b.costo-a.costo);
  document.getElementById('ip-unidades').innerHTML = unidadesOrd.length ? unidadesOrd.map(u=>
    `<tr><td>${u.unidad}</td><td class="tr mono">${u.insumos.size}</td><td class="tr mono qty-unit">${fmtCantidadUnidad(u.cantidad,u.unidad)}</td><td class="tr mono">$ ${fmtUSD(u.costo)}</td></tr>`
  ).join('') : '<tr><td colspan="4" style="text-align:center;color:var(--muted);padding:16px">Sin aplicaciones para los filtros seleccionados</td></tr>';

  // ---- Seguimiento de receta ----
  // Los contadores se calculan sobre TODOS los lotes que dejan pasar los filtros del módulo, no
  // sobre el lote abierto ni sobre las filas visibles en pantalla. El filtro "Estado de receta" se
  // excluye a propósito del propio conteo (mismo criterio que el resto de los filtros del módulo,
  // que nunca limitan su propia lista): así el resumen sigue mostrando el panorama completo y se
  // puede volver a otro estado sin limpiar antes el filtro.
  const parcelasTodas = ipAgruparParcelas(movs);
  const insumosPorParcela = new Map();
  parcelasTodas.forEach(p=>insumosPorParcela.set(p.parcela, ipInsumosDeParcela(p)));
  const conteoReceta = new Map(RECETA_ESTADOS_ORDEN.map(e=>[e,0]));
  // estadoReceta null = el lote no registra hectáreas, así que no hay dosis real que comparar. Esas
  // filas no entran en ningún contador: no se las cuenta como "sin receta", que sería otra cosa.
  insumosPorParcela.forEach(lista=>lista.forEach(i=>{
    const e = i.receta.estadoReceta;
    if(e!=null) conteoReceta.set(e, (conteoReceta.get(e)||0)+1);
  }));
  const conReceta = (conteoReceta.get(RECETA_ESTADO.SOBRE)||0)+(conteoReceta.get(RECETA_ESTADO.BAJO)||0)
    +(conteoReceta.get(RECETA_ESTADO.TOLERANCIA)||0)+(conteoReceta.get(RECETA_ESTADO.SEGUN)||0);
  // Insumos donde Albor y el presupuesto NO usan la misma unidad. Se juntan acá —en el mismo
  // recorrido que ya alimenta los contadores— para poder decirlo una vez arriba, con nombre y las
  // dos unidades, en vez de obligar a abrir lote por lote. Se agrupan por insumo + las dos
  // unidades: el mismo producto aparece en decenas de lotes y es un solo hallazgo.
  //
  const choqueUnidad = new Map();
  insumosPorParcela.forEach(lista=>lista.forEach(i=>{
    const r = i.receta;
    if(r.estadoReceta!==RECETA_ESTADO.UNIDAD) return;
    const uAlbor = i.unidad||'sin unidad';
    const uRec = r.unidadPresupuesto || r.unidadReceta || 'sin unidad';
    const k = i.insumo+'|'+uAlbor+'|'+uRec;
    if(!choqueUnidad.has(k)) choqueUnidad.set(k, {insumo:i.insumo, uAlbor, uRec, n:0});
    choqueUnidad.get(k).n++;
  }));
  const ipRec = document.getElementById('ip-receta');
  if(!D.recetas || !D.recetas.disponible){
    ipRec.innerHTML = '<div class="rc-nodisp">Seguimiento de receta <b>no disponible</b>: no se pudieron cargar las recetas de la campaña. '+
      'La dosis real, las cantidades y los costos no se ven afectados.</div>';
  } else {
    // Se muestran cuatro de los siete estados: "Bajo receta", "Según receta" y "Unidad no
    // comparable" se quitaron del resumen a pedido del usuario. Los tres SIGUEN calculándose y
    // marcándose por fila en el Resumen por Lote, y siguen disponibles en el filtro Estado de
    // Receta — lo que se quitó son sus tarjetas, no el dato.
    //
    // OJO al leer el resumen: "Con receta" sigue contando los cuatro estados comparables (Sobre +
    // Bajo + Dentro de tolerancia + Según), así que ya NO es la suma de las tarjetas visibles. Se
    // deja igual a propósito: es la cantidad de insumos que se pudieron comparar, y cambiarla para
    // que cierre con lo que se ve haría que el número dijera otra cosa.
    // Mismas tarjetas que el resto del tablero (ver kpiAuditoria). El texto largo que antes vivia
    // solo en el title pasa al pie de la tarjeta cuando entra en una linea; el title completo se
    // conserva igual, asi nada de lo que se explicaba se pierde.
    ipRec.innerHTML =
      kpiAuditoria('Con receta', conReceta, 'g', 'se pudieron comparar',
        'Insumos de lote que se pudieron comparar contra una receta de la campaña')+
      kpiAuditoria('Sobre receta', conteoReceta.get(RECETA_ESTADO.SOBRE)||0, 'o',
        'más de +'+RECETA_TOLERANCIA_PCT+'% sobre la receta',
        'La dosis aplicada por hectárea superó la receta en más de '+RECETA_TOLERANCIA_PCT+'%')+
      kpiAuditoria('Dentro de tolerancia', conteoReceta.get(RECETA_ESTADO.TOLERANCIA)||0, 'y',
        'de más, hasta +'+RECETA_TOLERANCIA_PCT+'%',
        'Se aplicó de más, pero sin superar la tolerancia de +'+RECETA_TOLERANCIA_PCT+'% definida para la campaña')+
      kpiAuditoria('Sin receta', conteoReceta.get(RECETA_ESTADO.SIN)||0, 'gris', 'no se comparan ni se estiman',
        'No hay una receta inequívoca para ese cultivo e insumo: no se compara ni se estima')+
      // Ocupa la fila entera debajo de las tarjetas (grid-column:1/-1, igual que .rc-nodisp).
      (choqueUnidad.size
        ? '<div class="rc-unid-aviso"><b>'+choqueUnidad.size+' insumo'+(choqueUnidad.size===1?'':'s')+
          ' con la unidad distinta entre Albor y el presupuesto.</b> La unidad buena es la de Albor, '+
          'pero la dosis del presupuesto está escrita para la otra unidad, así que <b>no se usa</b>: '+
          'esos insumos no se comparan hasta que se corrija el Excel.'+
          [...choqueUnidad.values()].sort((a,b)=>b.n-a.n).map(c=>
            '<span class="rc-unid-item">'+escHtml(c.insumo)+' — Albor <b>'+escHtml(c.uAlbor)+
            '</b>, presupuesto <b>'+escHtml(c.uRec)+'</b></span>').join('')+
          '</div>'
        : '');
  }

  // ---- Resumen por lote, ordenado por COSTO TOTAL de mayor a menor ----
  // Encabeza el lote que más plata de insumos se llevó en la campaña, que es por donde se empieza a
  // mirar. Antes ordenaba por costo/ha; se cambió a pedido del usuario (21/09/2026).
  //
  // Costo/ha sigue siendo una columna de la tabla, pero ya NO ordena: al recorrerla de arriba abajo
  // sus valores van a saltar, y eso es correcto — un lote chico puede tener el costo por hectárea
  // más alto y aun así un costo total bajo.
  //
  // Desempata el costo/ha de mayor a menor y después el nombre del lote, para que dos lotes con el
  // mismo costo no se intercambien entre un render y el siguiente. Un lote sin hectáreas reales no
  // tiene costo/ha: en el desempate va al final, nunca como si valiera cero.
  const estRec = ipEstadoRecetaSel();
  const parcelas = parcelasTodas
    .filter(p=>estRec==='ALL' || ipInsumosVisibles(insumosPorParcela.get(p.parcela)).length>0)
    .sort((a,b)=> b.costo-a.costo
      || (b.costoHa==null?-1:b.costoHa)-(a.costoHa==null?-1:a.costoHa)
      || String(a.lote).localeCompare(String(b.lote), 'es', {numeric:true}));
  document.getElementById('ip-parcelas').innerHTML = parcelas.length ? parcelas.map(p=>{
    const abierta = ipParcelaAbierta===p.parcela;
    let html = `<tr class="ip-parcela${abierta?' open':''}" data-parcela="${encodeURIComponent(p.parcela)}">`+
      `<td class="lname">${caretHtml(abierta)} ${p.lote} <span class="ip-nota">${p.parcela}</span></td>`+
      `<td>${p.cultivo}</td>`+
      `<td class="tr mono">${p.ha!=null?fmt2(p.ha):'<span class="ip-sin">—</span>'}</td>`+
      `<td class="tr mono">${p.nOT}</td><td class="tr mono">${p.nInsumos}</td>`+
      `<td class="tr mono col-tot">$ ${fmtUSD(p.costo)}</td>`+
      `<td class="tr mono">${ipCelda(p.costoHa, p.ha, v=>'$ '+fmtUSD(v))}</td></tr>`;
    if(abierta) html += ipDetalleParcela(p, insumosPorParcela.get(p.parcela));
    return html;
  }).join('') : '<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:16px">Sin aplicaciones para los filtros seleccionados</td></tr>';

}

// Detalle de un lote: qué insumos se usaron, cuánto de cada uno, por hectárea, cuánto costaron, en
// qué fechas, qué órdenes los originaron, y cómo se compara la dosis aplicada contra la receta de
// la campaña. Son las mismas 7 columnas de la tabla de lotes: las fechas y las OT pasaron a una
// segunda línea dentro de la celda del insumo —no se perdió ningún dato— para dejar lugar a dosis
// de receta, desvío y estado.
// Acá NO hay ninguna fórmula de comparación: la dosis de receta, el desvío y el estado llegan ya
// resueltos por evaluarDosisContraReceta() (js/data/recetas.js).
function ipDetalleParcela(p, listaCompleta){
  const lista = ipInsumosVisibles(listaCompleta || ipInsumosDeParcela(p));
  const estRec = ipEstadoRecetaSel();
  let html = `<tr class="dethead"><td colspan="7">Insumos utilizados en el lote ${p.lote} · ${lista.length} insumo(s)`+
    (estRec==='ALL'?'':' en estado «'+estRec+'»')+` · ${p.nOT} orden(es) de trabajo`+
    (p.ha!=null?` · superficie ${fmt2(p.ha)} ha`:' · sin hectáreas reales disponibles')+`</td></tr>`;
  html += `<tr class="detcols"><td>Insumo · fechas y órdenes</td><td>Cantidad</td><td class="tr">Dosis Real</td>`+
    `<td class="tr">Dosis Receta</td><td class="tr">Desvío</td><td class="tr">Estado</td><td class="tr">Costo</td></tr>`;
  html += lista.map(i=>{
    const r = i.receta;
    // La dosis de receta se imprime con la MISMA unidad que la dosis real de la fila (ya convertida
    // cuando hizo falta, ton -> kg). Así una misma fila nunca alterna "Kilos/ha" con "kg/ha".
    // Cuando Albor y el presupuesto no usan la misma unidad NO se muestra ninguna dosis de receta:
    // la del presupuesto está escrita para la otra unidad y usarla sería comparar contra un número
    // que puede no ser de este producto. Se muestran las dos unidades, que es el dato útil — dice
    // qué hay que corregir y dónde.
    const dosisReceta = r.estadoReceta===RECETA_ESTADO.UNIDAD
      ? `<span class="rc-unid-par" title="${escAttr(ipTipReceta(r,i))}">`+
        `Albor: ${escHtml(i.unidad||'sin unidad')}<br>presupuesto: ${escHtml(r.unidadPresupuesto||r.unidadReceta||'sin unidad')}</span>`
      : (r.dosisRecetaComparable!=null
          ? fmtCantidadUnidad(r.dosisRecetaComparable, i.unidad)+'/ha'
          : '<span class="ip-sin">—</span>');
    const desvio = (r.desvioAbsoluto!=null)
      ? `<span class="${r.desvioAbsoluto>0?'rc-up':(r.desvioAbsoluto<0?'rc-down':'')}">${r.desvioPct!=null?fmtPctFirmado(r.desvioPct):'—'}</span>`+
        `<div class="rc-abs">${fmtCantidadUnidad(r.desvioAbsoluto, i.unidad)}/ha</div>`
      : '<span class="ip-sin">—</span>';
    const estado = r.estadoReceta
      ? `<span class="rc-est ${RECETA_ESTADO_CLASE[r.estadoReceta]||''}" title="${ipTipReceta(r,i)}">${r.estadoReceta}</span>`
      : '<span class="ip-sin" title="El lote no registra hectáreas reales: sin dosis real no hay comparación posible">—</span>';
    return `<tr class="det"><td class="dl">${i.insumo}<div class="ip-nota">${[...i.fechas].join(' · ')} — ${[...i.ots].join(' · ')}</div></td>`+
      `<td class="qty-unit">${fmtCantidadUnidad(i.cantidad,i.unidad)}</td>`+
      // La cantidad por hectárea lleva SIEMPRE su unidad real ("142,73 Kilos/ha"), igual que la
      // cantidad total de la celda anterior: un número suelto no se puede
      // interpretar cuando el lote mezcla insumos en kilos, litros y unidades.
      `<td class="tr mono qty-unit">${ipCelda(i.dosisRealHa, p.ha, v=>fmtCantidadUnidad(v,i.unidad)+'/ha')}</td>`+
      `<td class="tr mono qty-unit">${dosisReceta}</td>`+
      `<td class="tr mono">${desvio}</td>`+
      `<td class="tr">${estado}</td>`+
      `<td class="tr mono">$ ${fmtUSD(i.costo)}<div class="rc-abs">${ipCelda(i.costo/(p.ha||1), p.ha, v=>'$ '+fmtUSD(v)+'/ha')}</div></td></tr>`;
  }).join('');
  return html;
}
// Clase CSS por estado (colores en css/auditoria.css).
const RECETA_ESTADO_CLASE = {
  'Sobre receta':'rc-e-sobre', 'Bajo receta':'rc-e-bajo', 'Dentro de tolerancia':'rc-e-tol',
  'Según receta':'rc-e-segun', 'Sin receta':'rc-e-sin', 'Unidad no comparable':'rc-e-unid',
};
// Explicación del estado, en el tooltip: por qué se comparó contra esa receta, o por qué no se pudo.
function ipTipReceta(r, i){
  if(r.estadoReceta===RECETA_ESTADO.SIN){
    if(r.motivo==='sin_indice') return 'No se pudieron cargar las recetas de la campaña';
    if(r.motivo==='ambigua') return 'El presupuesto trae este producto con más de una dosis para el mismo cultivo: no se elige ninguna';
    return 'El presupuesto de la campaña no tiene una receta para este cultivo e insumo';
  }
  if(r.estadoReceta===RECETA_ESTADO.UNIDAD)
    // Se nombran las DOS fuentes y su unidad. Sin los dos lados el aviso no dice qué corregir.
    return 'En Albor este insumo se carga en '+(i.unidad||'sin unidad')+' y el presupuesto lo trae en '+
      (r.unidadPresupuesto||r.unidadReceta||'sin unidad')+'/ha. La unidad buena es la de Albor, pero '+
      'la dosis del presupuesto está escrita para la otra unidad, así que no se usa: sin saber si ese '+
      'número es el de este producto, comparar sería inventar un desvío. Hay que corregir el presupuesto.';
  const base = 'Receta «'+(r.recetaInsumo||'')+'»'+(r.recetaGrupo?' ('+r.recetaGrupo+')':'')+' — '+fmt2(r.dosisRecetaHa)+' '+(r.unidadReceta||'')+'/ha';
  if(r.estadoReceta===RECETA_ESTADO.TOLERANCIA) return base+'. Se aplicó de más, sin superar la tolerancia de +'+RECETA_TOLERANCIA_PCT+'% de la campaña';
  return base;
}
// Porcentaje con signo explícito: "+1,33%" se lee distinto de "1,33%" cuando lo que importa es de
// qué lado de la receta quedó la aplicación.
function fmtPctFirmado(v){ return (v>0?'+':'')+fmt2(v)+'%'; }

// ---- Alertas Operacionales: filtro por Estado (Pendiente / En Ejecución / Todas) ----
function renderAlertas(){
  const estV = document.getElementById('aestado').value;
  // `alertas` es la TABLA COMPLETA: TODAS las OT Pendiente/En Ejecución (D.alertas = otsVisibles,
  // ver data.js), atrasadas o no — a pedido del usuario, el KPI "OT Atrasadas" ya cubre ese recorte
  // aparte, la tabla debe mostrar todos los datos. El filtro de Estado solo acota qué filas se ven
  // acá (y el contador de registros); los 3 KPIs de abajo NUNCA se calculan desde esta lista — usan
  // siempre D.n_ot_atrasadas/D.ot_pend/D.ot_ejec (totalAtrasadas/totalPendientes/totalEnEjecucion,
  // alcance general de toda la campaña, ya calculados en data.js desde OTS/otsAtrasadas). D.ot_pend/
  // D.ot_ejec son totales de OT ÚNICAS por Estado (no "con atraso" — eso es D.n_ot_atrasadas, un
  // concepto distinto).
  const alertas = estV==='ALL' ? D.alertas : D.alertas.filter(a=>a.estado===estV);
  const estTxt = estV==='ALL' ? 'Todas' : estV;
  document.getElementById('anote').textContent = estTxt;
  // KPIs con el mismo estilo que el resto del dashboard (.kpi, fondo blanco) — Lotes con Exceso
  // y OT sin Correspondencia en el Plan de Cultivo NO se repiten acá: ya se muestran en Control de Hectáreas.
  document.getElementById('al-kpis').innerHTML=
    `<div class="kpi"><div class="k-lab">OT Atrasadas</div><div class="k-val c-r">${D.n_ot_atrasadas}</div></div>`+
    `<div class="kpi"><div class="k-lab">Pendientes</div><div class="k-val">${D.ot_pend}</div></div>`+
    `<div class="kpi"><div class="k-lab">En Ejecución</div><div class="k-val c-o">${D.ot_ejec}</div></div>`;
  document.getElementById('al-sub').textContent=alertas.length+' registros';
  // El boton de la imagen cuenta SOLO las atrasadas del filtro puesto, que es lo que va a
  // dibujar; con ninguna no hay nada que compartir y queda deshabilitado.
  const nAtrasadas = alertasAtrasadas().length;
  const btnImg = document.getElementById('al-img');
  btnImg.disabled = !nAtrasadas;
  // Es un boton de icono: el numero NO se dibuja (rompe el cuadrado de 34px), se cuenta en el
  // tooltip y en el nombre accesible, que es lo que lee un lector de pantalla.
  const rotuloImg = nAtrasadas
    ? 'Descargar imagen de las '+nAtrasadas+' OT atrasadas, para compartir'
    : 'Sin OT atrasadas que compartir';
  btnImg.title = rotuloImg;
  btnImg.setAttribute('aria-label', rotuloImg);
  document.getElementById('al').innerHTML = alertas.length ? alertas.map(a=>{
    // Celda de días: SIEMPRE el día real transcurrido (a.diasTranscurridos, sin descontar la
    // tolerancia de 3) — 0d/1d/2d/3d/4d… tal cual, nunca se resta nada acá; la tolerancia solo
    // decide a.atrasada (usada para el color), no qué número se imprime. Guion únicamente cuando
    // no hay una comparación válida: sin Fecha Teórica (null) o Fecha Teórica futura (negativo).
    // Color por FILA — puramente visual, solo aplica si la OT está efectivamente atrasada
    // (a.atrasada, diasTranscurridos>3): <=7 sin color, 8-15 amarillo suave, 16-30 naranja fuerte,
    // >30 rojo intenso.
    const sinComparacionValida = a.diasTranscurridos==null || a.diasTranscurridos<0;
    const sev = a.atrasada ? (a.diasTranscurridos>30?'r':(a.diasTranscurridos>15?'o':(a.diasTranscurridos>7?'y':null))) : null;
    const ft=a.ft?(('0'+a.ft.getDate()).slice(-2)+'/'+('0'+(a.ft.getMonth()+1)).slice(-2)+'/'+a.ft.getFullYear()):'-';
    const diasCell = sinComparacionValida ? `<span class="mono">-</span>`
      : sev ? `<span class="pill pill-${sev}">${a.diasTranscurridos}d</span>` : `<span class="mono">${a.diasTranscurridos}d</span>`;
    // Contratista: misma traduccion que el Detalle por Servicio (labelContratista), para que
    // una OT sin el campo cargado diga "Sin contratista" y no una celda vacia.
    // Las filas NO se despliegan. Las OT de esta tabla todavia no tienen observacion cargada: la
    // observacion se escribe al confirmar la orden, asi que aca el detalle abria casi siempre un
    // bloque que decia "sin observaciones cargadas". Donde si corresponde verla es en el Detalle
    // por Servicio, que trabaja sobre OT confirmadas.
    const rowCls = sev?` class="al-${sev}"`:'';
    return `<tr${rowCls}><td>${diasCell}</td><td class="mono">OT ${escHtml(a.ot)}</td><td>${escHtml(a.act)}</td><td>${escHtml(a.serv)}</td><td class="mono">${escHtml(a.lote)}</td><td>${escHtml(a.cult)}</td><td>${escHtml(labelContratista(a.contr))}</td><td>${escHtml(a.estado)}</td><td class="mono">${ft}</td></tr>`;}).join('')
    : '<tr><td colspan="9" style="text-align:center;color:var(--muted);padding:16px">Sin OT para el filtro seleccionado</td></tr>';
}

// ---- Las OT atrasadas como imagen, para compartir ----
// Se DIBUJA en un <canvas>; no se captura la pantalla. El proyecto no tiene dependencias (ver
// CLAUDE.md: HTML/CSS/JS plano, sin bundler ni npm) y una captura del DOM saldria distinta en cada
// equipo — ancho de la ventana, scroll de la tabla, zoom del navegador. Dibujando, la imagen sale
// identica en cualquier maquina y entra entera, sin recortes.
//
// Que entra: las OT ATRASADAS (a.atrasada, o sea mas de 3 dias de tolerancia sobre la Fecha
// Teorica), de la peor a la menos mala. Respeta el filtro de Estado que este puesto en pantalla y,
// cuando no es "Todas", lo dice en el subtitulo: la imagen tiene que poder leerse sola, sin el
// tablero al lado.
const ALERTAS_IMG_COLS = [
  {k:'dias',   lbl:'Atraso',      w: 86, al:'c'},
  {k:'ot',     lbl:'OT',          w:104},
  {k:'serv',   lbl:'Servicio',    w:330},
  {k:'lote',   lbl:'Lote',        w: 92},
  {k:'cult',   lbl:'Cultivo',     w:104},
  {k:'contr',  lbl:'Contratista', w:248},
  {k:'ft',     lbl:'F. Teórica',  w:116, al:'r'},
];
// Las dos secciones de la imagen, en este orden. El Estado dejo de ser una columna —lo dice la
// seccion y repetirlo en cada fila era ruido— y sus 120 px se repartieron entre Servicio y
// Contratista, que eran las dos que mas se recortaban.
const ALERTAS_IMG_SECCIONES = [
  {estado:'En Ejecución', lbl:'En ejecución'},
  {estado:'Pendiente',     lbl:'Pendientes'},
];
// Las OT atrasadas que se van a dibujar, con el filtro de Estado de la pantalla aplicado.
function alertasAtrasadas(){
  const estV = document.getElementById('aestado').value;
  return D.alertas
    .filter(a => a.atrasada && (estV==='ALL' || a.estado===estV))
    .sort((a,b) => b.diasTranscurridos - a.diasTranscurridos);
}
// La severidad es la MISMA escala que pinta la fila de la tabla (ver renderAlertas): <=7 sin
// color, 8-15 amarillo, 16-30 naranja, >30 rojo. Se define una sola vez acá para que la imagen y
// la pantalla no puedan separarse.
function alertaSeveridad(a){
  if(!a.atrasada) return null;
  return a.diasTranscurridos>30 ? 'r' : (a.diasTranscurridos>15 ? 'o' : (a.diasTranscurridos>7 ? 'y' : null));
}
// dd/mm/aaaa hh:mm, el mismo formato que la chapita de frescura de la cabecera del tablero
function selloFechaHora(d){
  const p = n => ('0'+n).slice(-2);
  return p(d.getDate())+'/'+p(d.getMonth()+1)+'/'+d.getFullYear()+' · '+p(d.getHours())+':'+p(d.getMinutes());
}
// El logo que se dibuja en la imagen es EL MISMO archivo que usa la cabecera del tablero
// (img/logo_del_sur.svg), asi que no hay una segunda copia que pueda quedar desactualizada. Se
// carga una sola vez por sesion: el PNG que lleva adentro pesa 2 MB y no hace falta releerlo en
// cada descarga. Es del mismo origen, asi que no mancha el canvas y toBlob sigue funcionando.
let alertasLogo = null;
function alertasCargarLogo(){
  if(alertasLogo) return Promise.resolve(alertasLogo);
  return new Promise(res=>{
    const img = new Image();
    // Si el logo no carga, la imagen se genera igual, sin el: una descarga que falla entera por
    // un adorno seria peor que una descarga sin adorno.
    img.onload = () => { alertasLogo = img; res(img); };
    img.onerror = () => res(null);
    img.src = 'img/logo_del_sur.svg';
  });
}
// Alto maximo de UNA imagen. Con 86 atrasadas la tira salia de 3.600 px: entra en el PNG pero no se
// lee —WhatsApp y Telegram la achican hasta que la fila de 12,5 px es ilegible, y el visor de
// Windows la abre a un tercio—. Por eso se parte en varias, igual que Airo (Portal del Sur,
// minga.js:2928). 1.850 es poco mas de vez y media el ancho: la proporcion de una captura de
// pantalla comun, que ningun visor necesita achicar.
const ALERTAS_IMG_ALTO_MAX = 1850;

// Reparte las secciones en partes que entren en ALERTAS_IMG_ALTO_MAX de alto. Cada seccion arranca
// en una imagen NUEVA —cortar "En ejecucion" para meter ahi mismo el arranque de "Pendientes"
// obliga a mirar dos imagenes para leer un solo estado— y, si no entra entera, sigue en la
// siguiente repitiendo su banda con "(sigue)". Devuelve un arreglo de partes; cada parte, un
// arreglo de bloques {lbl, total, sigue, filas}.
function alertasImgPartes(secciones, alto){
  // La cabecera, el encabezado de columnas y el pie se repiten en cada parte: lo que se reparte es
  // lo que sobra despues de ellos.
  const CUPO = ALERTAS_IMG_ALTO_MAX - alto.CAB - alto.TH - alto.PIE;
  const partes = [];
  let cur = [], h = 0;
  const cerrar = () => { if(cur.length) partes.push(cur); cur = []; h = 0; };
  secciones.forEach(sc=>{
    cerrar();
    let i = 0, sigue = false;
    while(i < sc.filas.length){
      // Abrir una banda nueva sin que entre al menos una fila debajo deja una imagen terminada en
      // un titulo huerfano; cuando no entran los dos, el bloque arranca en la parte siguiente.
      if(h && h + alto.SEC + alto.FILA > CUPO) cerrar();
      const bloque = {lbl:sc.lbl, total:sc.filas.length, sigue:sigue, filas:[]};
      h += alto.SEC;
      // La primera fila del bloque entra siempre: si el cupo fuera tan chico que no entrara
      // ninguna, el bucle no avanzaria nunca y el navegador se colgaria.
      while(i < sc.filas.length && (!bloque.filas.length || h + alto.FILA <= CUPO)){
        bloque.filas.push(sc.filas[i++]); h += alto.FILA;
      }
      cur.push(bloque); sigue = true;
    }
  });
  cerrar();
  return partes;
}

async function alertasDescargarImagen(){
  const btn = document.getElementById('al-img');
  if(btn) btn.disabled = true;   // mientras arma y baja las imagenes
  try{ await alertasBajarImagenes(); }
  catch(e){ alert('No se pudo armar la imagen: '+e.message); }
  // Devolverlo encendido es correcto: sin atrasadas renderAlertas ya lo deja apagado y este
  // handler no llega a correr.
  finally{ if(btn) btn.disabled = false; }
}

async function alertasBajarImagenes(){
  const filas = alertasAtrasadas();
  if(!filas.length) return;
  const logo = await alertasCargarLogo();
  // Los colores salen de las variables CSS, no de literales: si cambia la paleta del tablero, la
  // imagen cambia con ella y no queda una copia desactualizada escondida acá.
  const cs = getComputedStyle(document.documentElement);
  const C = n => (cs.getPropertyValue(n).trim() || '#333');
  const SEV_FILA = {y:'#fdf3d9', o:'#fbdec0', r:'#f8d2ce'};
  const SEV_PILL = {y:C('--y'), o:C('--o'), r:C('--r')};
  const TINTA = C('--ink'), GRIS = C('--muted'), LINEA = C('--line'), TEAL = C('--teal');

  const PAD = 40, ANCHO_TABLA = ALERTAS_IMG_COLS.reduce((s,c)=>s+c.w,0);
  const W = ANCHO_TABLA + PAD*2;
  // La cabecera mide 190: el logo y el titulo comparten la primera linea, el numero y la chapita
  // bajan por la derecha hasta 136, y la bajada cruza entera por abajo a la altura 168.
  const ALTO_CAB = 190, ALTO_TH = 40, ALTO_FILA = 38, ALTO_PIE = 56, ALTO_SEC = 40;
  // Solo entran las secciones que tienen filas: con el filtro de Estado puesto, o si no hay
  // ninguna pendiente atrasada, no se dibuja una banda vacia.
  const secciones = ALERTAS_IMG_SECCIONES
    .map(sc => ({...sc, filas: filas.filter(a => a.estado === sc.estado)}))
    .filter(sc => sc.filas.length);
  // Una OT con un Estado que no es ninguno de los dos no puede quedar afuera sin que se note: va
  // en su propia seccion, con el nombre que traiga del Excel.
  const sueltas = filas.filter(a => !ALERTAS_IMG_SECCIONES.some(sc => sc.estado === a.estado));
  if(sueltas.length) secciones.push({estado:null, lbl:'Otros estados', filas:sueltas});
  const partes = alertasImgPartes(secciones,
    {CAB:ALTO_CAB, TH:ALTO_TH, FILA:ALTO_FILA, PIE:ALTO_PIE, SEC:ALTO_SEC});

  const estV = document.getElementById('aestado').value;
  const fa = D.excel_actualizado;

  // Dibuja UNA parte y devuelve su canvas. La cabecera, el encabezado de columnas y el pie se
  // repiten en todas: van a llegar sueltas por WhatsApp, asi que cada una tiene que leerse sola.
  const dibujar = (parte, idx, nPartes) => {
    const H = ALTO_CAB + ALTO_TH + ALTO_PIE
      + parte.reduce((t, b) => t + ALTO_SEC + b.filas.length*ALTO_FILA, 0);
    // devicePixelRatio fijo en 2: la imagen tiene que salir nitida en cualquier pantalla, no en la
    // del que la genera. Un equipo sin HiDPI produciria un PNG borroso al abrirlo en un telefono.
    const DPR = 2;
    const cv = document.createElement('canvas');
    cv.width = W*DPR; cv.height = H*DPR;
    const x = cv.getContext('2d');
    x.scale(DPR, DPR);
    const F = (peso, px) => peso+' '+px+'px '+(cs.getPropertyValue('--font-sans').trim()
      || "system-ui,-apple-system,'Segoe UI',Roboto,sans-serif");
    // Texto recortado con puntos suspensivos: los nombres de contratista y de servicio no tienen
    // largo acotado en el Excel y sin esto se pisarian con la columna de al lado.
    const corta = (txt, max) => {
      txt = String(txt==null?'':txt);
      if(x.measureText(txt).width <= max) return txt;
      let t = txt;
      while(t.length > 1 && x.measureText(t+'…').width > max) t = t.slice(0, -1);
      return t+'…';
    };

    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);

    // ---- cabecera: el logo y el titulo en la primera linea, el numero y la chapita a la derecha,
    // y la bajada cruzando entera por abajo.
    let xTit = PAD;
    if(logo){
      const altoLogo = 46, anchoLogo = altoLogo * (logo.naturalWidth/logo.naturalHeight);
      x.drawImage(logo, PAD, PAD, anchoLogo, altoLogo);
      xTit = PAD + anchoLogo + 24;
      // la barrita que separa el logo del titulo, igual que en la cabecera del tablero
      x.strokeStyle = LINEA; x.lineWidth = 2;
      x.beginPath(); x.moveTo(xTit-13, PAD+3); x.lineTo(xTit-13, PAD+altoLogo-3); x.stroke();
      x.lineWidth = 1;
    }
    x.fillStyle = TINTA; x.font = F(800, 28);
    x.fillText('OT Atrasadas', xTit, PAD+28);
    x.fillStyle = GRIS; x.font = F(600, 14);
    const bajada = 'Campaña '+D.campania_actual+' · Campo La Teresa'
      + (estV==='ALL' ? '' : ' · solo '+estV);
    x.fillText(bajada, xTit, PAD+50);
    // "parte 2 de 3" pegado al subtitulo y en teal. Las imagenes llegan sueltas y en cualquier
    // orden: hay que poder ver de un vistazo cuantas son y si falta alguna. Tambien va en el
    // nombre del archivo. El ancho se mide ANTES de cambiar la fuente, con la que se dibujo.
    if(nPartes > 1){
      const anBajada = x.measureText(bajada).width;
      x.fillStyle = TEAL; x.font = F(800, 14);
      x.fillText(' · parte '+(idx+1)+' de '+nPartes, xTit+anBajada, PAD+50);
    }
    // el numero grande, a la derecha: es el total de atrasadas, el mismo en todas las partes
    x.textAlign = 'right';
    x.fillStyle = SEV_PILL.r; x.font = F(800, 42);
    x.fillText(String(filas.length), W-PAD, PAD+38);
    x.fillStyle = GRIS; x.font = F(700, 12);
    x.fillText(filas.length===1 ? 'ORDEN ATRASADA' : 'ÓRDENES ATRASADAS', W-PAD, PAD+58);
    // La última actualización del dato, como chapita, igual que en la cabecera del tablero. Va
    // ARRIBA y no solo en el pie: es lo primero que pregunta cualquiera que recibe la imagen suelta
    // —¿de cuándo es esto?— y al pie, en gris chico, se pasa por alto.
    const selloDato = 'Actualizado ' + selloFechaHora(D.excel_actualizado);
    x.font = F(700, 12.5);
    const anSello = x.measureText(selloDato).width + 26, altoSello = 26;
    const xSello = W-PAD-anSello, ySello = PAD+70;
    x.fillStyle = '#EDF3EC';
    x.beginPath(); x.roundRect(xSello, ySello, anSello, altoSello, 13); x.fill();
    x.fillStyle = TEAL; x.textAlign = 'center';
    x.fillText(selloDato, xSello+anSello/2, ySello+17);
    x.textAlign = 'left';
    // la bajada va abajo de todo y a lo ancho: ahi no se pelea ni con el logo ni con la chapita
    x.fillStyle = GRIS; x.font = F(600, 13.5);
    x.fillText('Pendientes o en ejecución pasada su fecha teórica, con más de 3 días de tolerancia. '
      + 'Dentro de cada estado, de la más atrasada a la menos.', PAD, PAD+128);

    // ---- encabezado de la tabla
    let y = ALTO_CAB;
    x.fillStyle = GRIS; x.font = F(700, 11.5);
    let cx = PAD;
    ALERTAS_IMG_COLS.forEach(c=>{
      x.textAlign = c.al==='r' ? 'right' : (c.al==='c' ? 'center' : 'left');
      const tx = c.al==='r' ? cx+c.w-10 : (c.al==='c' ? cx+c.w/2 : cx+2);
      x.fillText(c.lbl.toUpperCase(), tx, y+25);
      cx += c.w;
    });
    x.textAlign = 'left';
    x.strokeStyle = LINEA; x.lineWidth = 1;
    x.beginPath(); x.moveTo(PAD, y+ALTO_TH-.5); x.lineTo(W-PAD, y+ALTO_TH-.5); x.stroke();
    y += ALTO_TH;

    // ---- las filas de esta parte, agrupadas por estado
    parte.forEach(b=>{
      // La banda de la seccion: el estado y cuantas hay. Va con el fondo suave del tablero para que
      // se lea como un corte y no como una fila mas.
      x.fillStyle = '#F3F5F2'; x.fillRect(PAD, y, ANCHO_TABLA, ALTO_SEC);
      const rot = b.lbl.toUpperCase() + (b.sigue ? ' (SIGUE)' : '');
      x.fillStyle = TEAL; x.font = F(800, 13);
      x.fillText(rot, PAD+12, y+25);
      // el ancho se mide con la MISMA fuente con la que se dibujo el rotulo, antes de cambiarla:
      // medirlo despues da de menos y el conteo se le pega encima a un rotulo largo
      const anRot = x.measureText(rot).width;
      // Cuando la seccion viene partida se dice "20 de 52": poner solo el total al lado de 20
      // filas invita a contar y a pensar que el numero miente.
      const cuenta = b.filas.length===b.total
        ? b.total + (b.total===1 ? ' orden' : ' órdenes')
        : b.filas.length + ' de ' + b.total;
      x.fillStyle = GRIS; x.font = F(600, 12);
      x.fillText(cuenta, PAD+12+anRot+16, y+25);
      x.strokeStyle = LINEA;
      x.beginPath(); x.moveTo(PAD, y+ALTO_SEC-.5); x.lineTo(W-PAD, y+ALTO_SEC-.5); x.stroke();
      y += ALTO_SEC;
      b.filas.forEach(a=>{
        const sev = alertaSeveridad(a);
        if(sev){ x.fillStyle = SEV_FILA[sev]; x.fillRect(PAD, y, ANCHO_TABLA, ALTO_FILA); }
        const ft = a.ft ? (('0'+a.ft.getDate()).slice(-2)+'/'+('0'+(a.ft.getMonth()+1)).slice(-2)+'/'+a.ft.getFullYear()) : '-';
        const val = {dias:a.diasTranscurridos+'d', ot:'OT '+a.ot, serv:a.serv, lote:a.lote,
                     cult:a.cult, contr:labelContratista(a.contr), ft:ft};
        cx = PAD;
        ALERTAS_IMG_COLS.forEach(c=>{
          if(c.k==='dias'){
            // los dias van en la misma pildora de color que en pantalla
            const txt = val.dias, an = 44, al = 20;
            x.fillStyle = sev ? SEV_PILL[sev] : '#EDEDED';
            const px = cx+c.w/2-an/2, py = y+ALTO_FILA/2-al/2;
            x.beginPath(); x.roundRect(px, py, an, al, 10); x.fill();
            x.fillStyle = sev==='y' ? '#5a4500' : (sev ? '#fff' : TINTA);
            x.font = F(700, 11.5); x.textAlign = 'center';
            x.fillText(txt, cx+c.w/2, y+ALTO_FILA/2+4);
          } else {
            x.fillStyle = c.k==='ot' ? TEAL : TINTA;
            x.font = F(c.k==='ot' ? 700 : 500, 12.5);
            x.textAlign = c.al==='r' ? 'right' : 'left';
            const tx = c.al==='r' ? cx+c.w-10 : cx+2;
            x.fillText(corta(val[c.k], c.w-12), tx, y+ALTO_FILA/2+4);
          }
          cx += c.w;
        });
        x.textAlign = 'left';
        x.strokeStyle = LINEA;
        x.beginPath(); x.moveTo(PAD, y+ALTO_FILA-.5); x.lineTo(W-PAD, y+ALTO_FILA-.5); x.stroke();
        y += ALTO_FILA;
      });
    });

    // ---- pie: de cuando es el dato. Una imagen que se comparte sobrevive al tablero, asi que tiene
    // que decir a que exportacion corresponde o se discute sobre numeros viejos sin saberlo.
    x.fillStyle = GRIS; x.font = F(500, 11.5);
    x.fillText('Datos de Albor al '+selloFechaHora(fa)
      +'  ·  Imagen generada el '+selloFechaHora(new Date())
      +'  ·  Desarrollos del Sur S.A.'
      + (nPartes>1 ? '  ·  parte '+(idx+1)+' de '+nPartes : ''), PAD, y+32);
    return cv;
  };

  const base = 'OT-atrasadas-'+String(D.campania_actual).replace(/\D+/g, '-')+'-'
    + fa.getFullYear()+('0'+(fa.getMonth()+1)).slice(-2)+('0'+fa.getDate()).slice(-2);
  for(let i = 0; i < partes.length; i++){
    const cv = dibujar(partes[i], i, partes.length);
    const blob = await new Promise(res => cv.toBlob(res, 'image/png'));
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url;
    a.download = base + (partes.length>1 ? '-parte-'+(i+1)+'-de-'+partes.length : '') + '.png';
    document.body.appendChild(a); a.click(); a.remove();
    // el revoke va diferido: Safari cancela la descarga si la URL muere en el mismo tick
    setTimeout(()=>URL.revokeObjectURL(url), 4000);
    // El navegador baja de a una: disparadas en el mismo tick Chrome descarta las del medio y
    // ademas pregunta si permitir "varias descargas". Medio segundo largo entre una y otra evita
    // las dos cosas.
    if(i < partes.length-1) await new Promise(res => setTimeout(res, 700));
  }
}

// ---- Insumos (no combustible): filtros dependientes Tipo de Insumo -> Insumo, + Mes ----
// Ingreso y Consumo en CANTIDAD real, no en dinero. "Afrecho de Arroz - CH" se excluye antes de
// llegar acá (separarInsumos(), loader.js). Cascada Tipo -> Insumo: repuebla #iinsumo y limpia la
// selección si ya no pertenece al tipo elegido, antes de que renderInsumos() lea su valor.
function actualizarFiltroInsumo(){
  const tipoV=document.getElementById('itipo').value;
  const nombres = tipoV==='ALL'
    ? [...new Set(Object.values(D.insumos_por_tipo).flat())].sort((a,b)=>a.localeCompare(b,'es'))
    : (D.insumos_por_tipo[tipoV]||[]);
  const selIInsumo=document.getElementById('iinsumo');
  const actual=selIInsumo.value;
  selIInsumo.querySelectorAll('option:not([value=ALL])').forEach(o=>o.remove());
  nombres.forEach(n=>{const o=document.createElement('option');o.value=n;o.textContent=n;selIInsumo.appendChild(o);});
  selIInsumo.value = nombres.includes(actual) ? actual : 'ALL';
}

// ---- Insumos: modos visuales mutuamente excluyentes ----
// "summary" mientras Insumo="Todos los Insumos" (con o sin Tipo elegido); "specific_item" en
// cuanto se elige un Insumo puntual. El Tipo de Insumo nunca cambia cuál modo está activo, solo
// acota los datos dentro del modo elegido.
function determinarModoInsumos(insumoV){
  return insumoV!=='ALL' ? 'specific_item' : 'summary';
}
// Visibilidad centralizada acá — cada bloque usa .hidden (display:none) y no ocupa espacio cuando
// está oculto. insumoMultiUnidad es el único caso donde, en modo específico, el resumen por unidad
// se muestra en vez de los 4 KPIs tradicionales.
function actualizarVisibilidadInsumos(modo, insumoMultiUnidad){
  document.getElementById('ins-stock-kpis').classList.toggle('hidden', !(modo==='specific_item' && !insumoMultiUnidad));
  document.getElementById('ins-activity-kpis').classList.toggle('hidden', modo!=='summary');
  document.getElementById('ins-multi-unidad-warning').classList.toggle('hidden', !insumoMultiUnidad);
  document.getElementById('ins-resumen-unidades-panel').classList.toggle('hidden', !(modo==='summary' || insumoMultiUnidad));
}
function renderResumenUnidadesInsumos(flujoRows){
  const resumenUnidades = resumenInsumosPorUnidad(flujoRows);
  document.getElementById('ins-resumen-unidades').innerHTML = resumenUnidades.length ? resumenUnidades.map(u=>
    `<tr><td class="tr mono">${u.cantidadInsumos}</td><td class="tr mono qty-unit">${fmtCantidadUnidad(u.stockInicial,u.unidad)}</td><td class="tr mono qty-unit">${fmtCantidadUnidad(u.ingreso,u.unidad)}</td><td class="tr mono qty-unit">${fmtCantidadUnidad(u.consumo,u.unidad)}</td><td class="tr mono qty-unit">${fmtCantidadUnidad(u.balance,u.unidad)}</td></tr>`
  ).join('') : '<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:16px">Sin datos para el filtro seleccionado</td></tr>';
}
// Modo "summary": 4 KPIs de actividad + resumen por unidad. "Insumos con Movimiento" solo cuenta
// filas con Ingreso o Consumo en el período (Stock Inicial solo no habilita).
function renderModoInsumosResumen(flujoRows, nMovIngreso, nMovConsumo){
  const insumosConMovimiento = new Set(flujoRows.filter(f=>f.ingresoPeriodo!==0||f.consumoPeriodo!==0).map(f=>f.tipo+'|'+f.nombre)).size;
  const unidadesDistintas = new Set(flujoRows.map(f=>normHdr(f.unidad)||'(sin unidad)')).size;
  document.getElementById('ins-activity-kpis').innerHTML =
    kpiCard('Insumos con Movimiento', insumosConMovimiento, '', 'g')+
    kpiCard('Unidades de Medida', unidadesDistintas, '', 'gris')+
    kpiCard('Movimientos de Ingreso', nMovIngreso, '', 'g')+
    kpiCard('Movimientos de Consumo', nMovConsumo, '', 'o');
  renderResumenUnidadesInsumos(flujoRows);
}
// Modo "specific_item": si el insumo resuelve a una única unidad real, los 4 KPIs tradicionales;
// si tiene más de una unidad, no se suma nada — aviso + resumen por unidad acotado a ese insumo.
function renderModoInsumosEspecifico(flujoRows, unidadInsumo, insumoMultiUnidad){
  if(!insumoMultiUnidad){
    const stockInicioTot = flujoRows.reduce((s,f)=>s+f.stockInicio,0);
    const ingresoTot = flujoRows.reduce((s,f)=>s+f.ingresoPeriodo,0);
    const consumoTot = flujoRows.reduce((s,f)=>s+f.consumoPeriodo,0);
    const balanceTot = flujoRows.reduce((s,f)=>s+f.balance,0);
    const balCol = balanceTot>=0?'g':'r';
    document.getElementById('ins-stock-kpis').innerHTML=
      `<div class="kpi"><div class="k-lab">Stock Inicial</div><div class="k-val c-g">${fmtKpiUnidad(stockInicioTot,unidadInsumo)}</div></div>`+
      `<div class="kpi"><div class="k-lab">Ingreso</div><div class="k-val c-g">${fmtKpiUnidad(ingresoTot,unidadInsumo)}</div></div>`+
      `<div class="kpi"><div class="k-lab">Consumo</div><div class="k-val c-o">${fmtKpiUnidad(consumoTot,unidadInsumo)}</div></div>`+
      `<div class="kpi"><div class="k-lab">Balance</div><div class="k-val c-${balCol}">${fmtKpiUnidad(balanceTot,unidadInsumo)}</div></div>`;
  } else {
    document.getElementById('ins-multi-unidad-warning').textContent =
      'Este insumo tiene movimientos registrados en más de una unidad de medida.';
    renderResumenUnidadesInsumos(flujoRows);
  }
}
function renderInsumos(){
  const selV=document.getElementById('imes').value, sel=selV==='ALL'?'ALL':parseInt(selV);
  const tipoV=document.getElementById('itipo').value;
  const insumoV=document.getElementById('iinsumo').value;

  let ingreso = sel==='ALL' ? D.insumos_ingreso : D.insumos_ingreso.filter(r=>r.mesnum===sel);
  let consumo = sel==='ALL' ? D.insumos_consumo : D.insumos_consumo.filter(r=>r.mesnum===sel);
  if(tipoV!=='ALL'){ ingreso=ingreso.filter(r=>r.tipo===tipoV); consumo=consumo.filter(r=>r.tipo===tipoV); }
  if(insumoV!=='ALL'){ ingreso=ingreso.filter(r=>r.nombre===insumoV); consumo=consumo.filter(r=>r.nombre===insumoV); }
  const ingresoOrd = ingreso.slice().sort((a,b)=>b.cantidad-a.cantidad);
  const consumoOrd = consumo.slice().sort((a,b)=>b.cantidad-a.cantidad);
  const nMovIngreso = ingresoOrd.reduce((s,o)=>s+o.n,0);
  const nMovConsumo = consumoOrd.reduce((s,o)=>s+o.n,0);

  // Stock por (Tipo, Insumo, Unidad), mismo arrastre mes a mes que Combustible
  // (stockInicioDePeriodo(), utils.js). Balance = Stock Inicial + Ingreso − Consumo del período.
  let flujo = D.insumos_stock_flujo;
  if(tipoV!=='ALL') flujo = flujo.filter(f=>f.tipo===tipoV);
  if(insumoV!=='ALL') flujo = flujo.filter(f=>f.nombre===insumoV);
  const flujoRows = flujo.map(f=>{
    const movI = D.insumos_ingreso_mensual.filter(r=>r.tipo===f.tipo && r.nombre===f.nombre && r.unidad===f.unidad);
    const movC = D.insumos_consumo_mensual.filter(r=>r.tipo===f.tipo && r.nombre===f.nombre && r.unidad===f.unidad);
    const stockInicio = stockInicioDePeriodo(sel, f.stockInicial, movI, movC);
    const ingresoPeriodo = (sel==='ALL'?movI:movI.filter(r=>r.mesnum===sel)).reduce((s,r)=>s+r.cantidad,0);
    const consumoPeriodo = (sel==='ALL'?movC:movC.filter(r=>r.mesnum===sel)).reduce((s,r)=>s+r.cantidad,0);
    const balance = stockInicio+ingresoPeriodo-consumoPeriodo;
    return {tipo:f.tipo,nombre:f.nombre,unidad:f.unidad,stockInicio,ingresoPeriodo,consumoPeriodo,balance};
  });

  const modo = determinarModoInsumos(insumoV);
  const unidadInsumo = modo==='specific_item' ? unidadUnicaDe(flujoRows) : null;
  const insumoMultiUnidad = modo==='specific_item' && unidadInsumo==='MULTI';

  actualizarVisibilidadInsumos(modo, insumoMultiUnidad);
  if(modo==='summary') renderModoInsumosResumen(flujoRows, nMovIngreso, nMovConsumo);
  else renderModoInsumosEspecifico(flujoRows, unidadInsumo, insumoMultiUnidad);

  document.getElementById('ins-ingreso-sub').textContent=fmtMovimientos(nMovIngreso);
  document.getElementById('ins-ingreso').innerHTML = ingresoOrd.length ? ingresoOrd.map(o=>
    `<tr><td>${o.nombre}</td><td>${o.proveedor}</td><td class="tr mono">${o.n}</td><td class="tr mono qty-unit">${fmtCantidadUnidad(o.cantidad,o.unidad)}</td></tr>`
  ).join('') : '<tr><td colspan="4" style="text-align:center;color:var(--muted);padding:16px">Sin ingresos de insumos en el período</td></tr>';

  // Proveedor siempre vacío en Consumo: no es un dato que exista para estos movimientos.
  document.getElementById('ins-consumo-sub').textContent=fmtMovimientos(nMovConsumo);
  document.getElementById('ins-consumo').innerHTML = consumoOrd.length ? consumoOrd.map(o=>
    `<tr><td>${o.nombre}</td><td></td><td class="tr mono">${o.n}</td><td class="tr mono qty-unit">${fmtCantidadUnidad(o.cantidad,o.unidad)}</td></tr>`
  ).join('') : '<tr><td colspan="4" style="text-align:center;color:var(--muted);padding:16px">Sin consumo de insumos en el período</td></tr>';
}

// ---- Combustible: balance Ingreso vs Consumo + consumo por Uso / Detalle ----
// Qué fila del Consumo está desplegada (clave usoOrigen|usoKey, ver renderCombustible). Vive acá
// y no en el DOM porque la tabla se regenera completa en cada cambio de filtro — mismo patrón que
// ipParcelaAbierta en la Auditoría de Insumos por Parcela.
let combUsoAbierto = null;
// Proveedor desplegado en la tabla de Ingresos (clave normalizada del nombre). Mismo patron que
// combUsoAbierto: uno solo abierto a la vez y se redibuja la tabla entera. null = todo plegado.
let combIngAbierto = null;
// Escape mínimo para meter texto del Excel dentro del HTML que arma esta página. Las observaciones
// de OT son texto libre cargado en Albor: hoy ninguna trae < > & o comillas (verificado sobre las
// 449 observaciones del archivo), pero cualquier carga futura podría traerlas y romper la tabla o
// el atributo title.
function escHtml(v){ return String(v==null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
function escAttr(v){ return escHtml(v).replace(/"/g,'&quot;'); }
function renderCombustible(){
  // ---- Período: un rango de FECHAS ----
  // Los dos <input type="date"> son la fuente, y la grilla de meses de js/periodo.js es un
  // atajo que les escribe el día 1 y el último día del mes. Vacío de un lado = sin tope por ese
  // lado; los dos vacíos = toda la campaña. periodoDe() (utils.js) normaliza —siempre
  // desde <= hasta, aunque se carguen al revés— y estira el tope de arriba al final del día,
  // porque un movimiento del mismo día quedaría afuera comparado contra su propia medianoche.
  // enFecha() es el ÚNICO lugar que decide si un movimiento entra en el período.
  const per = periodoDe(document.getElementById('cfecha-desde'), document.getElementById('cfecha-hasta'));
  const enFecha = f => !!f && (!per.desde || f>=per.desde) && (!per.hasta || f<=per.hasta);
  // Lo ANTERIOR al período: lo que ya estaba en el surtidor cuando arranca el recorte. Sin
  // fecha de inicio no hay nada "antes" y el Stock Inicial es el de arranque de la campaña.
  const antesDelPeriodo = f => !!per.desde && !!f && f < per.desde;
  const r2 = v => Math.round(v*100)/100;
  const tercV=document.getElementById('cterc').value;
  const maqV=document.getElementById('cmaq').value;
  // Filtro de Movimiento: separa el consumo real de los prestamos y devoluciones de combustible.
  const tipoV=document.getElementById('ctipo').value;
  const verConsumo = tipoV==='ALL' || tipoV==='consumo';
  // Los ingresos son la cuarta cosa que puede mirar este filtro, y hasta el 19/11/2026 era la
  // unica que no estaba: el selector separaba consumo, prestamos y devoluciones, pero la tabla de
  // Ingresos se mostraba siempre, eligieras lo que eligieras. Ahora el filtro manda sobre los dos
  // paneles: con "Solo ingresos" queda solo el de arriba, y con cualquiera de los otros tres el de
  // Ingresos se esconde — no tiene sentido mirar "solo prestamos" con la tabla de compras al lado.
  const verIngresos = tipoV==='ALL' || tipoV==='ingreso';
  const soloIngresos = tipoV==='ingreso';
  // Un prestamo no tiene tercero ni maquina, asi que con cualquiera de esos filtros puesto no
  // corresponde mostrarlo: la tabla quedaria mezclando una seleccion con algo que no la cumple.
  const verPrestamos = (tipoV==='ALL' || tipoV==='prestamo' || tipoV==='devolucion')
    && tercV==='ALL' && maqV==='ALL';
  // Los dos paneles se encienden o apagan enteros, con su titulo: dejar una tarjeta con la tabla
  // vacia y un "sin registros" adentro obliga a leer para descubrir que no habia nada que ver.
  document.getElementById('comb-panel-ing').hidden = !verIngresos;
  document.getElementById('comb-panel-uso').hidden = soloIngresos;

  // ---- KPI de balance: Ingreso vs Consumo del período (solo filtra por Período, no por Tercero,
  // para comparar siempre el consumo TOTAL contra lo ingresado, sin importar qué tercero se mire
  // abajo en el detalle) ----
  // Se suma MOVIMIENTO POR MOVIMIENTO y no por los totales ya agrupados: los grupos del modelo
  // son por mes y un rango de días cualquiera los parte al medio. Verificado contra el dato
  // real: sin filtro, la suma de los movimientos da exactamente los mismos litros que la de
  // los grupos (663.833,77 L de consumo y 657.500,00 L de ingreso), así que cambiar de camino
  // no movió ningún número. El consumo sale de D.combustible_uso y no de D.combustible porque
  // son los MISMOS movimientos y es la única de las dos colecciones que los trae adentro.
  const litrosDe = (cols, dentro) => r2(cols.reduce((s,g)=>
    s + (g.movs||[]).reduce((x,m)=> dentro(m.fecha) ? x+m.litros : x, 0), 0));
  const totIngresoMes=litrosDe(D.combustible_ingresos, enFecha);
  const totConsumoMes=litrosDe(D.combustible_uso, enFecha);
  // Transferencias del periodo, ya NETEADAS con signo en el modelo (ver js/data/combustible.js).
  // No son ni Ingreso ni Consumo, asi que no tienen KPI propio: entran solo en el Balance, que es
  // donde mueven stock. Con un par completo valen 0 y el Balance queda exactamente igual que antes.
  const totTransfMes=litrosDe(D.combustible_transferencias, enFecha);
  // Prestamos que SI mueven stock (los recibidos y las devoluciones que hacemos): entran al Balance
  // con su signo, igual que las transferencias, y nunca al KPI de Consumo. Un prestamo recibido es
  // gasoil que esta en el surtidor pero no es nuestro; el Balance lo tiene que ver, el Consumo no.
  const totPrestMes=litrosDe(D.combustible_prestamos_mov, enFecha);

  // Stock Inicial del período: para "Toda la Campaña" es el stock de arranque de la campaña
  // (D.stock_inicial_combustible, calculado en buildData desde las filas "Existencia inicial"
  // de consultaInsumos); con una fecha de inicio es ese stock base más todo lo que entró y
  // salió ANTES de esa fecha, así el Balance de un período sigue naturalmente al del período
  // anterior en vez de recalcular desde cero.
  // NO usa stockInicioDePeriodo() de utils.js —que sigue sirviendo a Insumos— porque aquella
  // corta por número de mes y acá el corte es un día concreto.
  // Las transferencias y los préstamos viajan por el lado del Ingreso porque ya traen su signo:
  // un par completo aporta 0 y una pata suelta aporta su signo real.
  const stockInicioPeriodo = r2(D.stock_inicial_combustible
    + litrosDe(D.combustible_ingresos, antesDelPeriodo)
    + litrosDe(D.combustible_transferencias, antesDelPeriodo)
    + litrosDe(D.combustible_prestamos_mov, antesDelPeriodo)
    - litrosDe(D.combustible_uso, antesDelPeriodo));
  const balance=stockInicioPeriodo+totIngresoMes-totConsumoMes+totTransfMes+totPrestMes;
  // El pie del Balance solo menciona las transferencias cuando el neto NO es cero, o sea cuando hay
  // una pata sin su contraparte. Mientras cada traslado tenga su vuelta, no dice nada. Los
  // prestamos ya no se mencionan aca: tienen su propia tabla mas abajo.
  const piezas = [];
  if(totTransfMes) piezas.push(fmt2(totTransfMes)+' L netos de transferencias');
  const pieBalance = piezas.join(' · ');
  const balCol=balance>=0?'g':'r';
  // El bloque de KPI se pinta al final de la funcion, cuando ya se sabe que quedo seleccionado:
  // ver combPintarKpis mas abajo.

  // ---- Ingresos de Combustible (arriba): solo respeta el filtro de Período ----
  // Cada proveedor arrastra ademas sus MOVIMIENTOS individuales (D.combustible_ingresos los trae
  // desde el modelo, ver js/data/combustible.js): la fila se despliega y muestra compra por compra,
  // igual que el Consumo. Los grupos del modelo son por mes y el período puede cortar un mes al
  // medio, así que se reagrupa desde los movimientos: los litros y la cantidad de compras salen
  // de los que quedaron DENTRO del período, nunca del total del grupo.
  const byIng={};
  D.combustible_ingresos.forEach(g=>{
    const movs=(g.movs||[]).filter(m=>enFecha(m.fecha));
    if(!movs.length) return;
    if(!byIng[g.quien]) byIng[g.quien]={quien:g.quien,n:0,litros:0,movs:[]};
    const o=byIng[g.quien]; o.n+=movs.length;
    o.litros+=movs.reduce((s,m)=>s+m.litros,0); o.movs=o.movs.concat(movs); });
  const rowsIng=Object.values(byIng)
    .map(r=>({...r, litros:Math.round(r.litros*100)/100,
      movs:r.movs.slice().sort((a,b)=>(b.fecha-a.fecha)||(b.litros-a.litros))}))
    .sort((a,b)=>b.litros-a.litros);
  const mxIng=Math.max(1,...rowsIng.map(r=>r.litros));
  document.getElementById('combingbody').innerHTML = rowsIng.length ? rowsIng.map(r=>{
    const clave=normHdr(r.quien);
    const abierta=combIngAbierto===clave;
    let html=`<tr class="cu-fila${abierta?' open':''}" data-prov="${encodeURIComponent(clave)}">`+
      `<td>${caretHtml(abierta)} <b>${escHtml(r.quien)}</b></td>`+
      `<td class="tr mono">${r.n}</td><td class="tr mono">${fmt2(r.litros)}</td>`+
      `<td class="tr"><div class="sopbar"><div style="width:${r.litros/mxIng*100}%"></div></div></td>`+
      `<td class="tr mono">${totIngresoMes?(r.litros/totIngresoMes*100).toFixed(1):0}%</td></tr>`;
    if(abierta) html+=combDetalleIngreso(r);
    return html;
  }).join('') : '<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:16px">Sin ingresos de stock en el período</td></tr>';

  // ---- Consumo de Combustible (abajo): agrupado por Uso / Detalle ----
  // La agrupación ya viene resuelta en D.combustible_uso (Mes + Uso / Detalle, ver
  // js/data/combustible.js): acá NO se cruza nada contra consultaOT ni se decide de dónde sale el
  // texto del uso — solo se filtra por Mes/Tercero y se presenta.
  // Se reagrupa a partir de los movimientos individuales de cada grupo (y no de sus totales ya
  // sumados) por una sola razón: el filtro de Tercero es por movimiento. Un único camino de
  // agrupación evita que la tabla filtrada y la sin filtrar se calculen de dos maneras distintas;
  // los litros son los mismos valores, así que "Toda la Campaña" da exactamente el mismo total que
  // el KPI de Consumo.
  // Los grupos ya NO se recortan por mes: el período se aplica movimiento por movimiento, en el
  // forEach de abajo, junto con los filtros de Tercero y Máquina. Así un rango que corta un mes
  // al medio deja justo los movimientos de esos días y no el mes entero.
  const usoMes = D.combustible_uso;
  // "Labor Propia" sigue siendo el rótulo del FILTRO de Tercero (proveedor vacío) porque ese filtro
  // no cambió — lo que dejó de usarse es como etiqueta del uso del combustible en la tabla.
  const quienDeMov = m => m.tercero ? m.tercero : 'Labor Propia';
  const byUso={};
  usoMes.forEach(g=>{ g.movs.forEach(m=>{
    if(!enFecha(m.fecha)) return;
    if(tercV!=='ALL' && quienDeMov(m)!==tercV) return;
    // Filtro de Máquina: por movimiento, igual que el de Tercero. m.maquinaId llega ya resuelto
    // desde el modelo — acá no se lee ninguna observación ni se reconoce ningún texto.
    if(maqV!=='ALL' && m.maquinaId!==maqV) return;
    const key=g.usoOrigen+'|'+g.usoKey;
    if(!byUso[key]) byUso[key]={uso:g.uso,usoOrigen:g.usoOrigen,usoKey:g.usoKey,
      tipoVinculo:g.tipoVinculo,esOT:g.esOT,maquina:g.maquina,maquinaId:g.maquinaId,n:0,litros:0,movs:[]};
    const o=byUso[key]; o.n++; o.litros+=m.litros; o.movs.push(m);
  }); });
  // El orden de la tabla de Consumo DEPENDE del filtro de Máquina, porque las dos vistas responden
  // preguntas distintas (a pedido del usuario):
  //
  //  - SIN filtro de Máquina ("Todas") — la vista general: se ordena POR LITROS, de mayor a menor.
  //    Acá lo que se busca es en qué se va el combustible, así que lo que más pesa va primero.
  //    Empate de litros: primero el más antiguo, para que no quede en un orden arbitrario.
  //
  //  - CON una máquina elegida — se ordena CRONOLÓGICAMENTE, del movimiento más antiguo al más
  //    reciente: lo que se lee ahí es la cronología de ESE equipo, no un ranking. Empate de fecha:
  //    primero la de más litros.
  //
  // Cada fila agrupa varios movimientos, así que para el orden cronológico se ancla en el más viejo
  // de los suyos: ése define su posición. La fecha NO se muestra como columna — se lee al desplegar
  // la fila, que es donde está el movimiento concreto al que pertenece; fechaMin queda solo como
  // criterio de orden.
  // Los filtros de Mes y Tercero NO cambian el orden: solo el de Máquina.
  // Los movimientos DENTRO del desplegable siguen de más reciente a más antiguo, sin cambios.
  const ordenCronologico = maqV!=='ALL';
  const rowsC=Object.values(byUso)
    .map(o=>{
      const fechas=o.movs.map(m=>m.fecha).filter(Boolean);
      return {...o, litros:Math.round(o.litros*100)/100,
        fechaMin: fechas.length?new Date(Math.min.apply(null,fechas)):null,
        movs:o.movs.slice().sort((a,b)=>(b.fecha-a.fecha)||(b.litros-a.litros))};
    })
    .sort((a,b)=>{
      const fa=a.fechaMin?a.fechaMin.getTime():Infinity, fb=b.fechaMin?b.fechaMin.getTime():Infinity;
      return ordenCronologico ? ((fa-fb) || (b.litros-a.litros))
                              : ((b.litros-a.litros) || (fa-fb));
    });
  const tot=rowsC.reduce((s,r)=>s+r.litros,0);
  // Control discreto de trazabilidad, en el subtítulo del panel: cómo se atribuyeron los
  // movimientos del período. No es un KPI nuevo, es una línea de texto. Solo se nombran los
  // niveles que realmente tienen movimientos, para no llenarla de ceros.
  const nMov=rowsC.reduce((s,r)=>s+r.n,0);
  const porVinculo={};
  rowsC.forEach(r=>{ porVinculo[r.tipoVinculo]=(porVinculo[r.tipoVinculo]||0)+r.n; });
  const ordenVinculo=[VINCULO_OT,VINCULO_CONTRATISTA,VINCULO_OT_NO_DISPONIBLE,VINCULO_LABOR_PROPIA];
  const desglose=ordenVinculo.filter(v=>porVinculo[v]).map(v=>VINCULO_LABEL[v]+': '+porVinculo[v]).join(' · ');
  // ---- Prestamos y devoluciones como filas de la misma tabla ----
  // Van con los mismos litros que muestra el panel, pero FUERA del total de Consumo y fuera del
  // porcentaje: no son combustible gastado. El caso ya viene resuelto y colapsado por comprobante
  // desde el modelo (D.combustible_prestamos); aca solo se filtra por mes y se presenta.
  const PREST_LABEL = {recibido:'Préstamo de ', otorgado:'Préstamo a ',
                       devuelto_por_ellos:'Devolución de ', devuelto_por_nosotros:'Devolución a '};
  const rowsP = !verPrestamos ? [] : (D.combustible_prestamos||[])
    .filter(p=>enFecha(p.fecha))
    .filter(p=>{
      const esDev = p.tipo==='devuelto_por_ellos' || p.tipo==='devuelto_por_nosotros';
      return tipoV==='ALL' || (tipoV==='prestamo' && !esDev) || (tipoV==='devolucion' && esDev);
    });
  // Con el filtro de Movimiento puesto en prestamos o devoluciones, el subtitulo deja de hablar de
  // la atribucion del consumo —que no se esta mostrando— y describe lo que si esta en la tabla.
  document.getElementById('comb-uso-sub').textContent = !verConsumo
    ? (rowsP.length ? rowsP.length+' caso(s) · no son consumo: no suman al gasto de la campaña'
                    : 'Sin préstamos en el período')
    : (nMov ? fmtMovimientos(nMov)+' · '+desglose : 'Sin movimientos en el período');
  const mx=Math.max(1,...rowsC.map(r=>r.litros),...rowsP.map(p=>p.litros));
  const filasPrestamo = rowsP.map(p=>{
    const esDev = p.tipo==='devuelto_por_ellos' || p.tipo==='devuelto_por_nosotros';
    const chip = `<span class="chip chip-${esDev?'devolucion':'prestamo'}">${esDev?'devolución':'préstamo'}</span>`;
    return `<tr class="cu-prestamo"><td class="cu-uso" title="${escAttr(p.obs)}">`+
      `${caretHtml(null)} <b>${escHtml((PREST_LABEL[p.tipo]||'')+p.quien)}</b> ${chip}`+
      `<div class="cu-prest-obs">${ipFecha(p.fecha)} · ${escHtml(p.tipoComp)}`+
      (p.importe?` · $ ${fmtUSD(p.importe)}`:'')+`</div></td>`+
      `<td class="tr mono">1</td><td class="tr mono">${fmt2(p.litros)}</td>`+
      `<td class="tr"><div class="sopbar"><div style="width:${p.litros/mx*100}%"></div></div></td>`+
      `<td class="tr mono"><span class="ip-sin">—</span></td></tr>`;
  }).join('');
  document.getElementById('combbody').innerHTML = (rowsC.length||rowsP.length) ? (verConsumo?rowsC:[]).map(r=>{
    const clave=r.usoOrigen+'|'+r.usoKey;
    const abierta=combUsoAbierto===clave;
    // Chip del origen de la atribución: los cuatro niveles se distinguen de un vistazo y ninguno
    // se hace pasar por otro. El texto sale de VINCULO_LABEL (config.js), única fuente del rótulo.
    const chipVinc=`<span class="chip chip-vinc-${r.tipoVinculo}">${VINCULO_LABEL[r.tipoVinculo]||r.tipoVinculo}</span>`;
    // Observaciones largas (hay una de 349 caracteres en el dato real): la celda trunca con
    // ellipsis por CSS y el texto completo queda en el title. Nunca se recorta el dato en sí.
    let html=`<tr class="cu-fila${abierta?' open':''}" data-uso="${encodeURIComponent(clave)}">`+
      `<td class="cu-uso" title="${escAttr(r.uso)}">${caretHtml(abierta)} `+
      `<b>${escHtml(r.uso)}</b> ${chipVinc}</td>`+
      `<td class="tr mono">${r.n}</td><td class="tr mono">${fmt2(r.litros)}</td>`+
      `<td class="tr"><div class="sopbar"><div style="width:${r.litros/mx*100}%"></div></div></td>`+
      `<td class="tr mono">${tot?(r.litros/tot*100).toFixed(1):0}%</td></tr>`;
    if(abierta) html+=combDetalleUso(r);
    return html;
  }).join('')+filasPrestamo+combFilaTotal(nMov, tot, rowsP, verConsumo)
   : '<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:16px">Sin registros de combustible para el filtro seleccionado</td></tr>';

  // Los KPI, recien ahora: `tot` y `nMov` son los de la tabla que se acaba de dibujar.
  combPintarKpis({haySeleccion: tercV!=='ALL' || maqV!=='ALL' || tipoV!=='ALL', verConsumo,
    soloIngresos, ingresos: rowsIng,
    stockInicioPeriodo, totIngresoMes, totConsumoMes, balance, balCol, pieBalance,
    tot, nMov, prestamos: rowsP});
  combArmarReporte();
}
// Encabezado del reporte impreso de Combustible. No calcula NADA: pone en palabras lo que esta
// elegido en los selectores —que en papel salen como cajas sin texto legible— y sella la hoja con
// la fecha del archivo de datos y la de impresion. Se rearma en cada render para que no pueda
// quedar describiendo un filtro distinto del que muestran las tablas, y otra vez justo antes de
// imprimir (ver el beforeprint en js/events.js) para que la hora de impresion sea la real.
function combArmarReporte(){
  const filtros=document.getElementById('comb-rep-filtros');
  if(!filtros) return;
  const texto = id => { const s=document.getElementById(id);
    return (s && s.selectedIndex>=0) ? s.options[s.selectedIndex].text : '—'; };
  // El período no sale de texto(): son dos <select> y el rótulo tiene que ser el mismo que
  // muestra el botón en pantalla, así que lo arma rotuloPeriodo() (js/utils.js) para los dos.
  filtros.textContent='Período: '+rotuloPeriodo(document.getElementById('cfecha-desde'),
      document.getElementById('cfecha-hasta'))
    +'   ·   Tercero: '+texto('cterc')
    +'   ·   Máquina: '+texto('cmaq')+'   ·   Movimiento: '+texto('ctipo');
  // La misma fecha de archivo que muestra la chapita del encabezado (D.excel_actualizado), no la
  // Fecha Teorica de las OT: lo que interesa en un reporte es de que exportacion salio.
  const hm = d => ('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2);
  const fa=D.excel_actualizado, ahora=new Date();
  document.getElementById('comb-rep-pie').textContent=
    'Campaña 26/27 · Campo La Teresa · cantidades en litros · datos del archivo al '
    +ipFecha(fa)+' '+hm(fa)+' · impreso el '+ipFecha(ahora)+' '+hm(ahora);
}
// El bloque de KPI de Combustible. Cambia de pregunta segun lo que haya filtrado el usuario, que
// es la razon de que se pinte al final de renderCombustible y no apenas se calcula el balance:
// antes se pintaba antes de que la tabla filtrara nada y los numeros no se movian.
//
//  - Sin seleccion (Tercero, Maquina y Movimiento en "Todas") la pregunta es como quedo el stock
//    del periodo: Stock Inicial, Ingreso, Consumo y Balance, igual que siempre.
//  - Con una seleccion la pregunta pasa a ser cuanto consumio ESO, asi que los tres primeros
//    hablan de la seleccion. El Balance se queda, pero rotulado "del periodo": el stock no se
//    puede filtrar por tercero ni por maquina —los ingresos no tienen ninguno de los dos— y un
//    balance de una seleccion no seria un balance de nada.
//  - Con el Movimiento en prestamos o devoluciones no hay consumo que medir: el bloque pasa a
//    contar los prestamos, sus litros y su neto al stock.
function combPintarKpis(o){
  const kpi = (lab, val, col, pie) =>
    `<div class="kpi"><div class="k-lab">${lab}</div><div class="k-val c-${col}">${val}</div>`+
    (pie?`<div class="k-foot">${pie}</div>`:'')+`</div>`;
  const litros = v => `${fmt2(v)}<small> L</small>`;
  const balance = kpi('Balance'+(o.haySeleccion?' del período':''), litros(o.balance), o.balCol,
    o.haySeleccion ? 'del período completo'+(o.pieBalance?' · '+o.pieBalance:'') : o.pieBalance);
  let html;
  if(!o.haySeleccion){
    html = kpi('Stock Inicial', litros(o.stockInicioPeriodo), 'g')
         + kpi('Ingreso', litros(o.totIngresoMes), 'g')
         + kpi('Consumo', litros(o.totConsumoMes), 'o')
         + balance;
  } else if(o.soloIngresos){
    // Con el filtro en ingresos la pregunta es cuanto entro y de cuantas compras: el Consumo no
    // esta en pantalla, asi que un KPI de consumo no tendria contra que leerse. El Balance se
    // queda, rotulado "del periodo", por el mismo motivo que en las demas selecciones: el stock no
    // se puede filtrar por tipo de movimiento.
    const I = o.ingresos||[];
    html = kpi('Ingreso', litros(o.totIngresoMes), 'g', 'de la selección')
         + kpi('Movimientos', String(I.reduce((s,r)=>s+r.n,0)), 'g', 'compras de gasoil del período')
         + kpi('Proveedores', String(I.length), 'g')
         + balance;
  } else if(!o.verConsumo){
    const P = o.prestamos||[];
    const neto = P.reduce((s,p)=> s + (p.tipo==='recibido' ? p.litros
      : (p.tipo==='devuelto_por_nosotros' ? -p.litros : 0)), 0);
    html = kpi('Movimientos', String(P.length), 'g', 'de la selección')
         + kpi('Litros', litros(P.reduce((s,p)=>s+p.litros,0)), 'g')
         + kpi('Neto al stock', litros(neto), neto>=0?'g':'o', 'lo que entró menos lo que se devolvió')
         + balance;
  } else {
    const pct = o.totConsumoMes ? o.tot/o.totConsumoMes*100 : 0;
    // Una maquina sola contra el consumo de toda la campaña da decimas: con un decimal quedaria
    // "0,0%" y parecería cero. Debajo de 0,1 se dice que es menos de 0,1, no se redondea a nada.
    const pctTxt = (pct > 0 && pct < 0.1) ? '&lt;0,1' : pct.toFixed(1).replace('.', ',');
    html = kpi('Consumo', litros(o.tot), 'o', 'de la selección')
         + kpi('Movimientos', String(o.nMov), 'g', 'agrupados en la tabla de abajo')
         + kpi('% del período', pctTxt+'<small>%</small>', 'g',
               'de '+fmt2(o.totConsumoMes)+' L consumidos en el período')
         + balance;
  }
  document.getElementById('comb-balance').innerHTML = html;
}
// Fila de total al pie del Consumo. Es la suma de lo que se está viendo, no un dato nuevo: lleva
// los MISMOS `tot` y `nMov` que el KPI de Consumo de arriba, que desde ahora también responde a
// los filtros de Tercero, Máquina y Movimiento. Los valores llegan ya sumados desde
// renderCombustible; acá no se recalcula nada.
function combFilaTotal(nMov, litros, prestamos, verConsumo){
  // Los prestamos NO se suman al total: el total es de consumo. Se mencionan al lado con su neto
  // en litros —positivo lo que entro prestado, negativo lo que se devolvio— para que la fila diga
  // que hay algo mas en la tabla que no esta sumado ahi.
  const P = prestamos||[];
  const neto = P.reduce((s,p)=> s + (p.tipo==='recibido' ? p.litros
    : (p.tipo==='devuelto_por_nosotros' ? -p.litros : 0)), 0);
  // Con el filtro de Movimiento en "Solo préstamos" o "Solo devoluciones" no hay consumo que
  // totalizar: la fila pasa a ser el total de lo que si se esta viendo, en vez de repetir ceros.
  if(!verConsumo){
    return `<tr class="cu-total"><td>Total préstamos`+
      (neto?`<span class="cu-tot-n">${fmt2(neto)} L netos al stock</span>`:'')+`</td>`+
      `<td class="tr mono">${P.length}</td>`+
      `<td class="tr mono">${fmt2(P.reduce((s,p)=>s+p.litros,0))}</td>`+
      `<td></td><td class="tr mono">100,0%</td></tr>`;
  }
  const nota = P.length
    ? `<span class="cu-tot-n">${P.length} préstamo(s) aparte`+(neto?`, ${fmt2(neto)} L netos al stock`:'')+`</span>`
    : '';
  return `<tr class="cu-total"><td>Total consumo${nota}</td>`+
    `<td class="tr mono">${nMov}</td>`+
    `<td class="tr mono">${fmt2(litros)}</td>`+
    `<td></td><td class="tr mono">100,0%</td></tr>`;
}
// Detalle de un proveedor de Ingresos: las compras de gasoil que lo componen, una por fila.
// Columnas: Fecha | Comprobante | Tipo de comprobante | Campaña | Litros — exactamente lo que trae
// el movimiento de stock. Un ingreso NO tiene OT, ni maquina, ni uso: no se le muestra ninguna
// columna de esas ni se deduce nada. El importe en moneda extranjera, cuando viene cargado, va en
// la cabecera del detalle junto al total de litros, no como una sexta columna que no entraria.
// Los movimientos van de mas reciente a mas antiguo, igual que el detalle del Consumo.
function combDetalleIngreso(g){
  const imp = (g.movs||[]).reduce((s,m)=>s+(m.importe||0),0);
  let html=`<tr class="dethead"><td colspan="5">${escHtml(g.quien)} · ${fmtMovimientos(g.n)} · ${fmt2(g.litros)} L`+
    (imp?` · $ ${fmtUSD(imp)}`:'')+`</td></tr>`;
  html+=`<tr class="detcols">`+['Fecha','Comprobante','Tipo de comprobante','Campaña','Litros']
    .map((c,i)=>`<td${i===4?' class="tr"':''}>${c}</td>`).join('')+`</tr>`;
  const guion='<span class="ip-sin">—</span>';
  html+=(g.movs||[]).map(m=>`<tr class="det"><td class="dl" title="${escAttr(m.obsMov)}">${ipFecha(m.fecha)}</td>`+
    `<td class="mono">${escHtml(m.referencia)||guion}</td>`+
    `<td>${escHtml(m.tipoComp)||guion}</td>`+
    `<td>${escHtml(m.campania)||guion}</td>`+
    `<td class="tr mono">${fmt2(m.litros)}</td></tr>`).join('');
  return html;
}
// Detalle de un Uso / Detalle: los movimientos individuales que lo componen. Las columnas cambian
// según el origen de la atribución, para no mostrar columnas vacías ni —sobre todo— datos de OT
// que no existen. Acá NO se resuelve ningún vínculo: todo llega decidido desde
// js/data/combustible.js.
//  - OT vinculada       : Fecha · OT | Estadio | Lote | Retiró | Litros. No se muestra "Labor"
//    porque en estas OT el campo Servicio viene SIEMPRE vacío — el Estadio es el dato que sí
//    describe el trabajo. Tampoco Campo, que es siempre "LA TERESA". El Cultivo queda en el title
//    del Lote (el texto ya incluye el lote: "LA TERESA 211 ARROZ 26/27"), y en su lugar se muestra
//    "Retiró", que es el `personal` de la OT: en estas OT el Contratista viene siempre vacío y este
//    es el campo que registra quién cargó el combustible.
//  - OT no disponible   : Fecha | Referencia de origen | OT | Campaña | Litros. La referencia de
//    origen es el dato clave: dice de qué OT salió el combustible aunque su registro no esté en el
//    export. La columna OT dice "No disponible" — nunca un número inventado. No se muestran
//    Servicio, Cultivo, Campo ni Lote porque para estos movimientos no existen.
//  - Solo contratista / Labor Propia : Fecha | Comprobante | Tipo de comprobante | Campaña |
//    Litros, que es todo lo que el movimiento trae.
// Los movimientos van de más reciente a más antiguo, al revés que la tabla principal: adentro de
// un mismo uso interesa primero lo último que pasó. La fecha vive solo acá — la tabla principal no
// tiene columna Fecha porque una fila que agrupa varios días no tiene una fecha que la represente.
function combDetalleUso(g){
  const esOT = g.tipoVinculo===VINCULO_OT;
  const esOTNoDisp = g.tipoVinculo===VINCULO_OT_NO_DISPONIBLE;
  const cols = esOT ? ['Fecha · OT','Estadio','Lote','Retiró','Litros']
    : esOTNoDisp ? ['Fecha','Referencia de origen','OT','Campaña','Litros']
    : ['Fecha','Comprobante','Tipo de comprobante','Campaña','Litros'];
  // La máquina es una propiedad del grupo (todos sus movimientos comparten la misma observación),
  // así que va en la cabecera del detalle y no como una sexta columna que no entraría en la tabla.
  const maqTxt = g.maquinaId ? ' · '+escHtml(g.maquina) : '';
  let html=`<tr class="dethead"><td colspan="5">${escHtml(g.uso)} · ${VINCULO_LABEL[g.tipoVinculo]||''}${maqTxt} · ${fmtMovimientos(g.n)} · ${fmt2(g.litros)} L</td></tr>`;
  html+=`<tr class="detcols">`+cols.map((c,i)=>`<td${i===4?' class="tr"':''}>${c}</td>`).join('')+`</tr>`;
  const guion='<span class="ip-sin">—</span>';
  html+=g.movs.map(m=>{
    const litros=`<td class="tr mono">${fmt2(m.litros)}</td>`;
    if(esOT) return `<tr class="det"><td class="dl">${ipFecha(m.fecha)} · <b>OT ${escHtml(m.ot)}</b></td>`+
      `<td>${escHtml(m.estadio)||guion}</td>`+
      `<td title="${escAttr(m.cultivo)}">${escHtml(m.lote)||guion}</td>`+
      `<td>${escHtml(m.personal)||guion}</td>${litros}</tr>`;
    if(esOTNoDisp) return `<tr class="det"><td class="dl">${ipFecha(m.fecha)}</td>`+
      `<td class="mono">${escHtml(m.referenciaOrigen)||guion}</td>`+
      `<td><span class="ip-sin">No disponible</span></td>`+
      `<td>${escHtml(m.campania)||guion}</td>${litros}</tr>`;
    return `<tr class="det"><td class="dl">${ipFecha(m.fecha)}</td>`+
      `<td class="mono">${escHtml(m.referencia)||guion}</td>`+
      `<td>${escHtml(m.tipoComp)||guion}</td>`+
      `<td>${escHtml(m.campania)||guion}</td>${litros}</tr>`;
  }).join('');
  return html;
}

// ================== SERVICIOS ==================
// El módulo Servicios trabaja siempre sobre UN paquete de datos (D.servicios_campanias[campaña]),
// no sobre las colecciones globales: el filtro de Campaña elige cuál. Cada paquete lo construyó
// buildData() con las mismas funciones y fórmulas (ver construirServicios en js/data/servicios.js), así que
// cambiar de campaña no cambia ningún cálculo — solo el conjunto de registros sobre el que se
// calcula. Fallback a D si el paquete no existiera, para no romper el render.
function serviciosActivos(){
  const sel=document.getElementById('gcampania');
  const c=sel?sel.value:null;
  return (D.servicios_campanias && D.servicios_campanias[c]) ? D.servicios_campanias[c] : D;
}
// Cultivo elegido en el filtro (clave normalizada, ver cultivoDeOT en js/data/servicios.js).
function cultivoSeleccionado(){ const sel=document.getElementById('gcultivo'); return sel?sel.value:'ALL'; }
// Paquete sobre el que se DIBUJA el módulo: el de la campaña activa, ya recalculado para el
// cultivo elegido. El filtro de Cultivo no esconde filas ya sumadas: vuelve a sumar cada grupo
// sobre sus propias OT de ese cultivo, con las mismas funciones del modelo (ver
// filtrarServiciosPorCultivo, js/data/servicios.js). Con "Todos" devuelve el paquete original tal
// cual, sin recalcular nada. Lo usan renderG, renderLaborDetalle y renderGasoil — nunca
// serviciosActivos() directo, para que los tres muestren siempre el mismo conjunto.
// poblarFiltrosServicios() sí usa serviciosActivos(): las opciones de los selectores son las de la
// campaña completa y no dependen del cultivo elegido (elegir un cultivo no reinicia los demás filtros).
// Lote elegido en el filtro. Se aplica DESPUES del de Cultivo y con el mismo mecanismo: los dos
// componen, y como la lista de lotes ya viene acotada al cultivo elegido no puede quedar una
// combinacion imposible.
function loteSeleccionado(){ const sel=document.getElementById('glote'); return sel?sel.value:'ALL'; }
function serviciosFiltrados(){
  return filtrarServiciosPorLote(
    filtrarServiciosPorCultivo(serviciosActivos(), cultivoSeleccionado()),
    loteSeleccionado());
}
// Opciones de Mes / Labor / Etapa / Contratista: dependen de la campaña activa, así que se
// repueblan al cargar y en cada cambio de campaña. Si el valor que estaba elegido sigue existiendo
// en la campaña nueva se conserva; si no existe, vuelve a "ALL" (nunca queda un filtro apuntando a
// un valor inexistente, que dejaría la tabla vacía sin explicación).
function poblarFiltrosServicios(){
  const S=serviciosActivos();
  const llenar=(id,items,texto)=>{
    const sel=document.getElementById(id), previo=sel.value;
    sel.querySelectorAll('option:not([value=ALL])').forEach(o=>o.remove());
    items.forEach(v=>{const o=document.createElement('option');o.value=v.val;o.textContent=texto(v);sel.appendChild(o);});
    sel.value=[...sel.options].some(o=>o.value===previo)?previo:'ALL';
  };
  llenar('gmes', S.meses.map(m=>({val:String(m.k),lbl:m.lbl})), v=>v.lbl);
  // Cultivo: opciones reales de la campaña seleccionada, con ARROZ/SOJA/SORGO/MAIZ primero y el
  // resto alfabético (el orden lo define construirServicios, acá solo se vuelca). Si el cultivo
  // que estaba elegido no existe en la campaña nueva, llenar() lo devuelve solo a "Todos".
  llenar('gcultivo', (S.cultivos_labor||[]).map(c=>({val:c.val,lbl:c.lbl})), v=>v.lbl);
  // Labor / Etapa / Contratista: opciones de toda la campaña seleccionada, no dependen del mes
  llenar('glabor', S.labores.map(l=>({val:l})), v=>v.val);
  llenar('gestadio', S.estadios_labor.map(e=>({val:e})), v=>v.val);
  llenar('gcontratista', S.contratistas_labor.map(c=>({val:c})), v=>labelContratista(v.val));
  poblarLotesServicios();
}
// ---- Lote: unico filtro DEPENDIENTE del modulo ----
// Los demas selectores muestran siempre las opciones de la campania entera. El de Lote no puede:
// hoy son 183 lotes en 26/27 y una lista plana no se puede recorrer. Con un cultivo elegido se
// acota a los lotes de ese cultivo; con "Todos" se muestran todos.
//
// Un mismo nombre de lote puede existir en dos cultivos (por eso lotes_labor los guarda por
// lote+cultivo, ver servicios.js). Con Cultivo en "Todos" esos duplicados se colapsan a una sola
// opcion, que es lo correcto: el valor del <option> es el nombre del lote, y filtrar por el trae
// las OT de los dos cultivos — igual que pasaria eligiendo el lote sin decir el cultivo.
//
// Si el lote que estaba elegido no existe en el cultivo nuevo, vuelve solo a "Todos": nunca queda
// un filtro apuntando a un valor inexistente, que dejaria la pestaña vacia sin explicacion. Es la
// misma regla que usa llenar() en poblarFiltrosServicios().
function poblarLotesServicios(){
  const S=serviciosActivos(), cultV=cultivoSeleccionado();
  const sel=document.getElementById('glote');
  if(!sel) return;
  const previo=sel.value;
  const lotes=(S.lotes_labor||[]).filter(l=>cultV==='ALL' || l.cultivoKey===cultV);
  const vistos=new Set();
  sel.querySelectorAll('option:not([value=ALL])').forEach(o=>o.remove());
  lotes.forEach(l=>{ if(vistos.has(l.val)) return; vistos.add(l.val);
    const o=document.createElement('option'); o.value=l.val; o.textContent=l.lbl; sel.appendChild(o); });
  sel.value=[...sel.options].some(o=>o.value===previo)?previo:'ALL';
}
// Cambio de cultivo: primero se reconstruye la lista de lotes, recien despues se re-renderiza —
// mismo patron que el cambio de campaña y que la cascada Tipo -> Insumo del modulo Insumos.
function cambiarCultivoServicios(){ poblarLotesServicios(); renderG(); }
// Cambio de campaña: primero se repueblan los filtros dependientes (Mes/Labor/Etapa/Contratista),
// recién después se re-renderiza — mismo patrón que el filtro dependiente de Insumos.
function cambiarCampaniaServicios(){ poblarFiltrosServicios(); renderG(); }
function renderG(){
  const S=serviciosFiltrados();
  const selV=document.getElementById('gmes').value, sel=selV==='ALL'?'ALL':parseInt(selV);
  const recs=sel==='ALL'?S.gastos:S.gastos.filter(r=>r.mesnum===sel);
  const by={}; recs.forEach(r=>{ if(!by[r.labor])by[r.labor]={labor:r.labor,esH:r.esH,n:0,ha:0,horas:0,prop:0,terc:0,ins:0};
    const o=by[r.labor];o.n+=r.n;o.ha+=r.ha;o.horas+=r.horas;o.prop+=r.propia;o.terc+=r.tercero;o.ins+=r.insumos; });
  const labs=Object.values(by).map(o=>({...o,tot:o.prop+o.terc+o.ins})).sort((a,b)=>b.tot-a.tot);
  // El combustible se lee de gasoil_sec con los MISMOS filtros que usa renderGasoil (Campania y
  // Cultivo ya vienen aplicados en serviciosFiltrados; Mes se aplica aca), asi que el KPI dice
  // exactamente lo que suma el panel de Consumo de Gasoil por Area que esta mas abajo.
  const recsGas=sel==='ALL'?S.gasoil_sec:S.gasoil_sec.filter(r=>r.mesnum===sel);
  const totComb=recsGas.reduce((s,r)=>s+r.total,0);
  // ---- Los tres KPI de plata reparten el Gasto Total, y no queda nada afuera ----
  //
  //   Costo Labor + Costo Insumos + Costo Combustible = Gasto Total
  //
  // Dos correcciones del 22/09/2026, las dos por la misma razon: habia plata que el modulo sumaba
  // y no mostraba, asi que los KPI no cerraban contra su propio total.
  //
  //  1. El KPI de labor mostraba SOLO `terc` y se llamaba "Costo Labor Tercero", pero el Detalle
  //     por Servicio suma tres columnas: propia, tercero e insumos. La labor propia — US$ 15,73 en
  //     la 26/27, dos filas de Tratamiento de semillas — entraba en el total y no se veia.
  //  2. El Gasto Total dejaba afuera el COMBUSTIBLE, que vive en su propio panel (Consumo de Gasoil
  //     por Area) y son US$ 51.518,93 en la 26/27. Por eso el modulo cerraba en 1.394.404,71 contra
  //     el costo total de la campania del Resumen Ejecutivo, 1.445.923,66.
  //
  // El redondeo de los porcentajes a entero tapaba lo primero: 48% + 52% daba 100% justo aunque
  // faltara plata. Ahora los tres porcentajes se calculan sobre el total que SI incluye todo.
  //
  // El Detalle por Servicio ya no muestra el desglose propia/tercero/insumos (solo el Costo
  // Total), pero el modelo lo sigue calculando: es lo que usan estos KPIs.
  const totLabor=labs.reduce((s,l)=>s+l.prop+l.terc,0), totIns=labs.reduce((s,l)=>s+l.ins,0);
  const gasto=totLabor+totIns+totComb;
  // ---- Los tres porcentajes suman 100,0 exacto, siempre ----
  //
  // Un decimal y no entero: con enteros los tres daban 101% (46,62 + 49,82 + 3,56 redondea a
  // 47 + 50 + 4). Es el mismo formato que ya usa la columna de porcentaje del panel de Consumo de
  // Gasoil por Area.
  //
  // Un decimal solo no alcanza: redondeando cada uno por su cuenta, 3 de 28 combinaciones de filtro
  // daban 99,9% o 100,1% (mayo, julio y septiembre de la 26/27). En un panel cuyo sentido es que la
  // cuenta cierre, un 100,1% es justo lo que no puede pasar.
  //
  // Se reparte por RESTO MAYOR: se redondean los tres y el sobrante — nunca mas de 0,1 — se le suma
  // al mas grande, donde 0,1 punto no cambia como se lee la cifra. El monto en dolares de cada KPI
  // NO se toca: esto es solo el porcentaje del pie.
  const pcts=(()=>{
    if(!gasto) return ['','',''];
    const crudos=[totLabor,totIns,totComb].map(v=>v/gasto*100);
    const red=crudos.map(v=>Math.round(v*10)/10);
    const resto=Math.round((100-red.reduce((a,b)=>a+b,0))*10)/10;
    if(resto){ const i=crudos.indexOf(Math.max(...crudos)); red[i]=Math.round((red[i]+resto)*10)/10; }
    return red.map(v=>fmt1(v)+'% del gasto');
  })();
  const K=[['Gasto Total','$ '+fmtUSD(gasto),'labor + insumos + combustible'],['Labores Ejecutadas',labs.length,'tipos de labor'],
    ['Costo Labor','$ '+fmtUSD(totLabor),pcts[0]],
    ['Costo Insumos','$ '+fmtUSD(totIns),pcts[1]],
    ['Costo Combustible','$ '+fmtUSD(totComb),pcts[2]]];
  document.getElementById('gkpis').innerHTML=K.map(k=>`<div class="gkpi"><div class="k-lab">${k[0]}</div><div class="k-val">${k[1]}</div><div class="k-foot">${k[2]}</div></div>`).join('');
  document.getElementById('gnote').textContent='';
  renderLaborDetalle();
  renderGasoil();
  renderTerceros();
}

// Qué fila del Detalle por Servicio está desplegada. Vive acá y no en el DOM porque la tabla se
// regenera entera en cada cambio de filtro — mismo patrón que ipParcelaAbierta (Auditoría) y
// combUsoAbierto (Combustible). Una sola fila abierta a la vez: abrir otra cierra la anterior.
let servFilaAbierta = null;
// Identificador estable de una fila: es la MISMA clave con que renderLaborDetalle agrupa (labor +
// estadio + contratista + unidad de trabajo), así que no depende del orden de la tabla ni de los
// filtros activos.
const claveFilaServicio = l => l.labor+'|'+l.estadio+'|'+l.contratista+'|'+l.unidadTrabajo;
// Unidades medidas de la columna "Trabajo Ejecutado". `chip` (columna Servicio) y `unid` (columna
// Trabajo Ejecutado) usan el MISMO color por unidad — ver las variables --u-ha/--u-hrs/--u-kg en
// gastos.css, única fuente de esos tres colores. 'ins' y 'trabajos' no entran acá: son conteos, no
// unidades de medida, y por eso no llevan chip.
const U_TRABAJO={ha:{txt:'ha',chip:'chip-ha',unid:'tw-unid-ha'},
  hrs:{txt:'hrs',chip:'chip-hr',unid:'tw-unid-hrs'},
  kg:{txt:'kg',chip:'chip-kg',unid:'tw-unid-kg'}};
// "Trabajo Ejecutado" — ÚNICA implementación del formato de esa celda. La usan la fila principal
// del Detalle por Servicio y cada OT de su desplegable, así que el desplegable no puede mostrar
// otra unidad ni otra regla que la fila que lo contiene. Acá NO hay ninguna fórmula: los cinco
// valores llegan ya resueltos desde el modelo (hectáreas, horas, kilos, líneas de insumo de
// Tratamiento de semillas y trabajos de Camión + grúa); esta función solo elige cuál mostrar
// según la unidad del grupo y le pone su rótulo.
function celdaTrabajoEjecutado(unidadTrabajo, v, sinEjec){
  // Servicios sin trabajo ejecutado medible (solo se usan insumos, ver
  // SERVICIOS_SIN_TRABAJO_EJECUTADO en config.js): la celda queda en "—", nunca en 0,00.
  if(sinEjec) return '<span class="tw-sin" title="Solo se usan insumos: la OT no registra trabajo ejecutado">—</span>';
  // Conteo de líneas de insumo (SERVICIOS_TRABAJO_MEDIDO_EN_INSUMOS): sin chip de unidad ni
  // decimales, y nunca junto a las hectáreas, que para estas labores no describen el trabajo.
  if(unidadTrabajo==='ins') return `${v.ins} <span class="tw-unid tw-unid-ins" title="Líneas de insumo aplicadas en las OT de esta labor">${v.ins===1?'insumo utilizado':'insumos utilizados'}</span>`;
  // Camión + grúa: cantidad de trabajos (bloques de 6 h de jornada). La cuenta llega resuelta por
  // OT desde el modelo (calcularTrabajosCamionGrua, ordenes.js): acá no se vuelve a aplicar.
  if(unidadTrabajo==='trabajos') return `${v.trabajos} <span class="tw-unid tw-unid-trabajos" title="Cada bloque de 6 horas de jornada es un trabajo (el límite inferior es inclusivo: 6 h ya son 2 trabajos)">${v.trabajos===1?'trabajo':'trabajos'}</span>`;
  const u=U_TRABAJO[unidadTrabajo]||U_TRABAJO.ha;
  const val=unidadTrabajo==='hrs'?v.horas:(unidadTrabajo==='kg'?v.kg:v.ha);
  return `${fmt2(val)} <span class="tw-unid ${u.unid}">${u.txt}</span>`;
}
// Desplegable de una fila: las OT individuales que la componen. NO vuelve a leer consultaOT ni
// recalcula nada — recorre `l.ots`, el resumen que construirServicios() (js/data/servicios.js)
// dejó guardado sobre las OT YA agrupadas por agruparOTS(), así que una OT con varias líneas
// (servicio + labor + insumos) aparece una sola vez. Cada OT trae las dos cifras de su fila, con el
// mismo corte: Costo Servicio es Labor Propia + Labor Tercero y Costo Total le suma los Insumos,
// sin redondear antes de sumar.
// La observacion de la OT en HTML. 68 de las 1.415 observaciones cargadas traen saltos de linea y
// son las que mas los necesitan: una dosis por renglon ("Cyperex: 0,085 Kg/ha / Garant: 0,035 L/ha")
// o el presupuesto desglosado ("Monto aprobado 217 hs / Metros aprobados 19355mts / Hora total...").
// HTML colapsa el salto, asi que se convierte en <br> DESPUES de escapar; de cada renglon se quitan
// los espacios de los extremos y los renglones vacios se descartan, que es lo unico que aporta la
// sangria del Excel. El texto va completo: no se recorta.
function obsHtml(t){
  return String(t||'').split(/\r?\n/).map(x=>x.replace(/\s+/g,' ').trim())
    .filter(Boolean).map(escHtml).join('<br>');
}
function svDetalleOTs(l, sinEjec){
  const ots=ordenarOTsServicio(l.ots||[]);
  const filas=ots.map(o=>{
    const ejec=celdaTrabajoEjecutado(l.unidadTrabajo,{ha:o.ha,horas:o.horas,kg:o.kg,ins:o.n_insumos,trabajos:o.trabajos},sinEjec);
    // La observacion va COMPLETA, sin recortar: es la unica que trae la OT (ver obs en
    // resumenOTServicio) y es donde constan cosas que ningun numero dice — el sobrepase que la
    // propia OT declara, el trabajo hecho para un tercero, la labor parcial. Recortarla dejaria
    // justo afuera el final, que es donde suele estar el numero de boleta o la aclaracion.
    const obs=String(o.obs||'').trim();
    return `<tr><td class="mono"><b>${escHtml(o.ot)}</b></td><td class="mono">${ipFecha(o.fr)}</td>`+
      `<td>${escHtml(o.cultivo)}</td><td>${escHtml(o.lote)||'<span class="ip-sin">—</span>'}</td>`+
      `<td class="tr mono">${ejec}</td>`+
      `<td class="tr mono col-serv">$ ${fmtUSD(o.propia+o.tercero)}</td>`+
      `<td class="tr mono col-tot">$ ${fmtUSD(o.propia+o.tercero+o.insumos)}</td>`+
      `<td class="sv-obs">${obs?obsHtml(obs):'<span class="ip-sin">—</span>'}</td></tr>`;
  }).join('');
  const conObs=ots.filter(o=>String(o.obs||'').trim()).length;
  return `<tr class="sv-det"><td colspan="7"><div class="sv-det-tit">${ots.length} orden(es) de trabajo · ${escHtml(l.labor)} · ${escHtml(l.estadio)}`+
    (ots.length?` · ${conObs}/${ots.length} con observación`:'')+`</div>`+
    `<div class="sv-det-wrap"><table class="sv-ots"><thead><tr><th>OT</th><th>Fecha</th><th>Cultivo</th><th>Lote</th>`+
    `<th class="tr">Trabajo Ejecutado</th><th class="tr">Costo Servicio</th><th class="tr">Costo Total</th><th>Observaciones</th></tr></thead><tbody>${filas}</tbody></table></div>`+
    `</td></tr>`;
}
// ---- Detalle por Servicio: filtros de Servicio, Estadio y Contratista, afectan SOLO esta tabla ----
// (los KPIs, ranking y resumen por mes de arriba siguen agregando por labor sin importar la
// etapa/contratista, tal como antes; acá se desglosa además por Estadio y por Contratista real
// (campo "contratista" de consultaOT) para poder aislar en qué etapa y con qué contratista se
// ejecutó una labor puntual — antes la columna "Propia / Tercero" mezclaba, en la misma fila,
// OT de más de un contratista real (~19% de los grupos labor+etapa); ahora cada fila de la tabla
// pertenece a un único contratista, o a "No aplica"/"Sin contratista" cuando corresponde).
function renderLaborDetalle(){
  const S=serviciosFiltrados();
  const selV=document.getElementById('gmes').value, sel=selV==='ALL'?'ALL':parseInt(selV);
  const laborV=document.getElementById('glabor').value, estV=document.getElementById('gestadio').value;
  const contV=document.getElementById('gcontratista').value;
  // La fila de Total aparece con CUALQUIER filtro puesto (Mes, Servicio, Estadio o Contratista),
  // no solo con el de Servicio como hasta el 13/10/2026. El motivo de aquella restriccion era una
  // sola columna: al mezclar servicios de unidades distintas, el Trabajo Ejecutado del Total salia
  // como una lista de magnitudes sueltas y no totalizaba nada. Eso se resolvio en la propia fila
  // (ver filaTotalServicios), asi que ya no hay razon para esconder las otras tres columnas, que
  // son sumables siempre.
  //
  // Sin NINGUN filtro no se muestra: ahi el total de la campania ya esta arriba, en los KPI de la
  // cabecera, y repetirlo al pie de 134 filas no agrega nada. Con un filtro puesto, en cambio, no
  // hay ningun otro lugar que diga cuanto suma lo que se esta viendo — que es justamente para lo
  // que se pide.
  const hayFiltro = laborV!=='ALL' || estV!=='ALL' || contV!=='ALL' || sel!=='ALL';
  let recs=sel==='ALL'?S.gastos:S.gastos.filter(r=>r.mesnum===sel);
  if(laborV!=='ALL') recs=recs.filter(r=>r.labor===laborV);
  if(estV!=='ALL') recs=recs.filter(r=>r.estadio===estV);
  if(contV!=='ALL') recs=recs.filter(r=>r.contratista===contV);
  // La unidad del trabajo (r.unidadTrabajo: ha / hrs / kg) entra en la clave de agrupación: sin eso,
  // una misma labor+etapa+contratista medida en dos unidades distintas caía en una sola fila y la
  // columna "Trabajo Ejecutado" tenía que elegir una — mezclando unidades. Cada fila de la tabla
  // queda ahora con una única unidad, y su cantidad se acumula solo en el campo que le corresponde.
  const by={};
  recs.forEach(r=>{ const key=r.labor+'|'+r.estadio+'|'+r.contratista+'|'+r.unidadTrabajo;
    if(!by[key]) by[key]={labor:r.labor,estadio:r.estadio,contratista:r.contratista,esH:r.esH,unidadTrabajo:r.unidadTrabajo,n:0,ha:0,horas:0,kg:0,ins_lineas:0,trabajos:0,prop:0,terc:0,ins:0,ots:[]};
    // trabajos (Camión + grúa) se SUMA como los demás acumuladores: la cuenta ya viene resuelta por
    // jornada desde el modelo (agruparOTS → servicios.js) y acá nunca se recalcula la fórmula.
    // `ots` se concatena por el mismo motivo: son los resúmenes de OT que ya trae cada grupo del
    // modelo. Esta tabla une los grupos de varios meses, así que la lista se reordena al mostrarla
    // (ordenarOTsServicio, mismo criterio del modelo). Una OT pertenece a un solo grupo, nunca a dos.
    const o=by[key]; o.n+=r.n; o.ha+=r.ha; o.horas+=r.horas; o.kg+=r.kg; o.ins_lineas+=r.ins_lineas; o.trabajos+=(r.trabajos||0); o.prop+=r.propia; o.terc+=r.tercero; o.ins+=r.insumos; o.ots=o.ots.concat(r.ots||[]); });
  const labs=Object.values(by).map(o=>({...o,tot:o.prop+o.terc+o.ins})).sort((a,b)=>b.tot-a.tot);
  // Si la fila que estaba desplegada ya no forma parte del resultado (cambió Campaña, Mes,
  // Cultivo, Servicio, Estadio o Contratista), se cierra sola: nunca queda abierto un detalle que
  // corresponde a un filtro anterior.
  if(servFilaAbierta && !labs.some(l=>claveFilaServicio(l)===servFilaAbierta)) servFilaAbierta=null;
  document.getElementById('gld-sub').textContent=labs.length+' combinación(es)';
  document.getElementById('gld').innerHTML= (labs.length ? labs.map(l=>{
    // "Trabajo Ejecutado": una sola columna con la cantidad ejecutada en la unidad propia de ese
    // trabajo (l.unidadTrabajo, ver dmap en js/data/servicios.js). Nunca se convierte ni se suma
    // entre unidades. El formato de la celda lo resuelve celdaTrabajoEjecutado(), la misma función
    // que usa cada OT del desplegable.
    const sinEjec=servicioEnLista(l.labor, SERVICIOS_SIN_TRABAJO_EJECUTADO);
    const ejec=celdaTrabajoEjecutado(l.unidadTrabajo,{ha:l.ha,horas:l.horas,kg:l.kg,ins:l.ins_lineas,trabajos:l.trabajos},sinEjec);
    // Sin chip de unidad en la columna Servicio: la unidad ya la dice "Trabajo Ejecutado" en la
    // misma fila (ha / hrs / kg / insumos utilizados / trabajos), asi que la pastilla repetia el
    // dato y le robaba ancho al nombre del servicio, que es largo ("Reparacion de Camino retro
    // excavadora x Hs") y venia partiendose en dos renglones. Se quito el 13/10/2026 a pedido del
    // usuario. U_TRABAJO sigue en uso: lo lee celdaTrabajoEjecutado() para el rotulo de color de
    // esa otra columna.
    const contratistaTxt=labelContratista(l.contratista);
    // La fila es desplegable: el caret abre al principio de la celda del servicio (no hay columna
    // extra de "Ver detalle") y el clic se atiende delegado sobre #gld, ver js/events.js. Hasta el
    // 21/12/2026 iba en la celda de "OT Conf.", en el medio de la fila; se corrio al borde
    // izquierdo a pedido del usuario, para que todos los desplegables del tablero abran desde el
    // mismo lugar.
    const clave=claveFilaServicio(l);
    const abierta=servFilaAbierta===clave;
    // Dos columnas de plata y la diferencia entre ellas son los insumos: "Costo Servicio" es la
    // labor (propia + tercero) y "Costo Total" es esa labor mas los insumos de la OT. Leerlas
    // juntas es lo que distingue un servicio caro de uno barato que aplico mucho producto.
    // El desglose propia/tercero sigue sin mostrarse (se quito a pedido del usuario el 24/09/2026):
    // l.prop y l.terc se acumulan igual porque forman estas dos cifras.
    let html=`<tr class="sv-fila${abierta?' open':''}" data-fila="${encodeURIComponent(clave)}"><td>${caretHtml(abierta)}<span class="lname">${l.labor}</span></td><td><span class="chip chip-etapa">${l.estadio}</span></td><td class="tr mono">${l.n}</td><td class="tr mono">${ejec}</td><td class="col-contratista" title="${contratistaTxt}">${contratistaTxt}</td><td class="tr mono col-serv">$ ${fmtUSD(l.prop+l.terc)}</td><td class="tr mono col-tot">$ ${fmtUSD(l.tot)}</td></tr>`;
    if(abierta) html+=svDetalleOTs(l, sinEjec);
    return html;
  }).join('') : '<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:16px">Sin registros para el filtro seleccionado</td></tr>')
    + filaTotalServicios(labs, hayFiltro);
}

// ---- Fila de Total al pie del Detalle por Servicio ----
// Se agregó porque con un filtro puesto (ej. Servicio = 1° Disco) la tabla queda en dos o tres
// filas y sumarlas a mano —o con calculadora— era el único modo de ver cuánto costó ese servicio.
//
// Aparece solo con el filtro de SERVICIO puesto y con MÁS DE UNA fila: con otros filtros se
// mezclarían unidades en el acumulado, y con una sola fila repetiría la misma cifra dos veces.
// No lleva data-fila, así que el clic delegado de #gld (events.js, busca .sv-fila) no la toma y no
// se despliega.
//
// Qué se puede sumar y qué no:
//  · OT Conf., Costo Servicio y Costo Total se suman directo. Las OT no se duplican entre
//    filas — cada OT pertenece a un único grupo labor+estadio+contratista+unidad (ver el comentario
//    de agrupación más arriba), así que sumar `n` no cuenta ninguna dos veces.
//  · Trabajo Ejecutado NO se puede sumar entre unidades distintas: 1.717 ha y 320 hrs no hacen
//    2.037 de nada. Con UNA sola unidad se muestra ese número, que es el caso normal al filtrar
//    por Servicio; con dos o más la celda queda en "—" y el title dice por qué. Listarlas
//    separadas por punto medio se probó y se quitó el 14/10/2026: no totalizaba nada y la columna
//    crecía a lo ancho de tres magnitudes, empujando al resto de la tabla. Los servicios sin
//    trabajo medible (SERVICIOS_SIN_TRABAJO_EJECUTADO) quedan afuera del acumulado: su superficie
//    no describe ningún trabajo.
//  · Contratista no es sumable: con uno solo se repite su nombre, con varios se dice cuántos.
//
// `hayFiltro` es lo que decide que aparezca y vale con cualquiera de los cuatro filtros de la
// tabla puesto (ver renderLaborDetalle). Con UNA sola fila se dibuja igual, aunque repita sus
// cifras: filtrar por Mes y Contratista a la vez deja la tabla en una fila, y es justo cuando se
// busca el total de lo que se esta viendo. Que el pie aparezca y desaparezca segun cuantas filas
// quedaron es mas desconcertante que una linea repetida, que ademas se lee distinta (borde verde
// y la palabra Total).
function filaTotalServicios(labs, hayFiltro){
  if(!hayFiltro || !labs.length) return '';
  const CANT = {hrs:'horas', kg:'kg', ins:'ins_lineas', trabajos:'trabajos'};
  const t = {n:0, serv:0, tot:0};
  const porUnidad = {};
  const contratistas = new Set();
  labs.forEach(l=>{
    t.n += l.n; t.serv += l.prop + l.terc; t.tot += l.tot;
    contratistas.add(l.contratista);
    if(servicioEnLista(l.labor, SERVICIOS_SIN_TRABAJO_EJECUTADO)) return;
    const u = l.unidadTrabajo;
    porUnidad[u] = (porUnidad[u]||0) + (l[CANT[u]||'ha']||0);
  });
  // Con UNA sola unidad se muestra la suma. Con dos o mas, la celda queda VACIA: 4.116,08 ha +
  // 202,51 hrs + 7 trabajos no hacen 4.325,59 de nada, y listarlas una al lado de la otra ademas
  // ensanchaba la columna a lo ancho de tres magnitudes, empujando al resto de la tabla.
  //
  // Vacia y no "—" (decision del usuario, 14/10/2026). El guion es el simbolo que ya usan las FILAS
  // para "este servicio no registra trabajo medible" (ver celdaTrabajoEjecutado), que es una
  // afirmacion sobre el dato; aca no hay nada que afirmar sobre el dato, simplemente no existe un
  // total unico que escribir. Reusar el mismo simbolo para las dos cosas le daria a la fila de
  // Total un sentido que no tiene.
  //
  // El porque no se pierde: viaja en el title de la celda, que no ocupa ancho. Los subtotales por
  // unidad siguen disponibles filtrando por Servicio, que garantiza una sola unidad.
  const unidades = Object.keys(porUnidad);
  let ejec = '', ejecTitle = '';
  if(unidades.length===1){
    const v = porUnidad[unidades[0]];
    ejec = celdaTrabajoEjecutado(unidades[0], {ha:v, horas:v, kg:v, ins:v, trabajos:v}, false);
  } else if(!unidades.length){
    ejecTitle = 'Ninguno de estos servicios registra trabajo ejecutado medible';
  } else {
    ejecTitle = `Lo que se está viendo mezcla ${unidades.length} unidades de trabajo (${unidades.join(', ')}) y no son sumables entre sí. Filtre por Servicio para ver el total de una sola unidad.`;
  }
  const contr = contratistas.size===1 ? labelContratista([...contratistas][0])
    : contratistas.size+' contratistas';
  return `<tr class="sv-total"><td colspan="2">Total<span class="sv-tot-n">${labs.length} ${labs.length===1?'combinación':'combinaciones'}</span></td>`+
    `<td class="tr mono">${t.n}</td><td class="tr mono"${ejecTitle?` title="${escAttr(ejecTitle)}"`:''}>${ejec}</td>`+
    `<td class="col-contratista" title="${contr}">${contr}</td>`+
    `<td class="tr mono col-serv">$ ${fmtUSD(t.serv)}</td>`+
    `<td class="tr mono col-tot">$ ${fmtUSD(t.tot)}</td></tr>`;
}

// ---- Consumo de Gasoil por Área ----
// Igual que el Detalle por Servicio: cada área se despliega y muestra las OT que la componen. La
// clave de la fila abierta es el nombre del área —es la única agrupación de la tabla— y se guarda
// acá arriba para que sobreviva al redibujado que dispara cada filtro.
let gasFilaAbierta = null;

// Las OT de un área pueden venir de varios grupos (mes + personal) del modelo; acá se juntan y se
// ordenan por fecha, que es como se lee un consumo de combustible.
function svDetalleGasoil(area, ots){
  const filas=[...ots].sort((a,b)=>(a.fr?a.fr.getTime():0)-(b.fr?b.fr.getTime():0)).map(o=>{
    const obs=String(o.obs||'').trim();
    return `<tr><td class="mono"><b>${escHtml(o.ot)}</b></td><td class="mono">${ipFecha(o.fr)}</td>`+
      `<td>${escHtml(o.cultivo)}</td><td>${escHtml(o.lote)||'<span class="ip-sin">—</span>'}</td>`+
      `<td class="tr mono">${fmt1(o.litros)} L</td>`+
      `<td class="tr mono col-tot">$ ${fmtUSD(o.total)}</td>`+
      `<td class="sv-obs">${obs?obsHtml(obs):'<span class="ip-sin">—</span>'}</td></tr>`;
  }).join('');
  const conObs=ots.filter(o=>String(o.obs||'').trim()).length;
  return `<tr class="sv-det"><td colspan="6"><div class="sv-det-tit">${ots.length} orden(es) de trabajo · ${escHtml(area)}`+
    (ots.length?` · ${conObs}/${ots.length} con observación`:'')+`</div>`+
    `<div class="sv-det-wrap"><table class="sv-ots"><thead><tr><th>OT</th><th>Fecha</th><th>Cultivo</th><th>Lote</th>`+
    `<th class="tr">L. Consumidos</th><th class="tr">Costo Total</th><th>Observaciones</th></tr></thead><tbody>${filas}</tbody></table></div>`+
    `</td></tr>`;
}

// ---- Fila de Total al pie del Consumo de Gasoil por Área ----
// A diferencia de la del Detalle por Servicio, esta aparece SIEMPRE: acá todo se mide en litros,
// así que la suma siempre significa algo y no hace falta un filtro que garantice una sola unidad.
// Reemplaza al KPI de "Litros Consumidos" que estaba arriba de la tabla.
// Las columnas Servicio y Contratista quedan vacías, igual que en las filas: no hay nada que
// totalizar ahí. No lleva data-area, así que el clic delegado de #gasbody no la toma.
function filaTotalGasoil(rows){
  if(!rows.length) return '';
  const n=rows.reduce((s,r)=>s+r.n,0), litros=rows.reduce((s,r)=>s+r.litros,0),
        total=rows.reduce((s,r)=>s+r.total,0);
  return `<tr class="sv-total"><td colspan="2">Total<span class="sv-tot-n">${rows.length} área(s)</span></td>`+
    `<td class="tr mono">${n}</td><td class="tr mono">${fmt1(litros)} L</td>`+
    `<td class="col-contratista"></td><td class="tr mono col-tot">$ ${fmtUSD(total)}</td></tr>`;
}

function renderGasoil(){
  const S=serviciosFiltrados();
  const selV=document.getElementById('gmes').value, sel=selV==='ALL'?'ALL':parseInt(selV);
  const recs=sel==='ALL'?S.gasoil_sec:S.gasoil_sec.filter(r=>r.mesnum===sel);
  const by={}; recs.forEach(r=>{ const key=r.area;
    if(!by[key]) by[key]={area:r.area,n:0,litros:0,total:0,ots:[]};
    // `ots` se concatena, nunca se recalcula: son las mismas OT que el modelo ya metió en cada
    // grupo (mes + área + personal), y una OT vive en un solo grupo, así que no se duplica.
    const o=by[key]; o.n+=r.n; o.litros+=r.litros; o.total+=r.total; o.ots=o.ots.concat(r.ots||[]); });
  const rows=Object.values(by).sort((a,b)=>b.total-a.total);
  // Si el área desplegada desapareció del resultado (cambió Campaña, Mes, Cultivo o Lote), la fila
  // se cierra sola: nunca queda abierto un detalle de un filtro anterior.
  if(gasFilaAbierta && !rows.some(r=>r.area===gasFilaAbierta)) gasFilaAbierta=null;
  // Los totales van en la fila de Total al pie de la tabla (filaTotalGasoil), no en un KPI arriba:
  // el KPI de "Litros Consumidos" se quito a pedido del usuario (30/09/2026). El de "Total Gasoil"
  // ya se habia quitado el 22/09 porque lo repite el KPI de Costo Combustible de la pestania.
  // El caret abre en la primera celda, igual que en el Detalle por Servicio, y el clic se atiende
  // delegado sobre #gasbody (js/events.js). Esa celda es la de Servicio, que en esta tabla va
  // vacia (ver abajo): el chevron es lo unico que lleva.
  document.getElementById('gasbody').innerHTML=rows.length?rows.map(r=>{
    const abierta=gasFilaAbierta===r.area;
    // Servicio y Contratista van vacias: las OT de gasoil no traen linea de categoria Servicio y
    // el campo contratista esta en blanco en el Excel. Se deja el hueco en vez de rellenarlo con
    // "GASOIL" o "Sin contratista", que serian datos puestos por el dashboard, no por la OT.
    let html=`<tr class="sv-fila${abierta?' open':''}" data-area="${encodeURIComponent(r.area)}"><td>${caretHtml(abierta)}</td><td><span class="chip chip-etapa">${escHtml(r.area)}</span></td><td class="tr mono">${r.n}</td><td class="tr mono">${fmt1(r.litros)} L</td><td class="col-contratista"></td><td class="tr mono col-tot">$ ${fmtUSD(r.total)}</td></tr>`;
    if(abierta) html+=svDetalleGasoil(r.area, r.ots||[]);
    return html;
  }).join('')+filaTotalGasoil(rows):'<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:16px">Sin consumo de gasoil en el período</td></tr>';
}
// ---- Trabajos para Terceros ----
// Sigue los mismos filtros que el resto de la pestania (Campania y Cultivo via serviciosFiltrados,
// Mes aca) para que el panel hable del mismo periodo que el gasoil que tiene arriba.
// Se muestran juntas las OT que PIDEN el descuento y las que solo nombran al tercero, separadas por
// la etiqueta: pedir el descuento es una decision de quien cargo la OT, y suponerlo donde nadie lo
// escribio seria inventar plata. La observacion va en cada fila porque es la unica prueba de que
// ese trabajo fue para otro.
function renderTerceros(){
  const S=serviciosFiltrados();
  const todas=S.terceros||[];
  poblarFiltrosTerceros(todas);
  const mesV=document.getElementById('tercmes').value;
  const mes=mesV==='ALL'?'ALL':parseInt(mesV);
  const ter=document.getElementById('terctercero').value;
  const T=todas.filter(r=>(mes==='ALL'||r.mesnum===mes) && (ter==='ALL'||r.tercero===ter));
  document.getElementById('terc-sub').textContent = T.length
    ? T.length+' OT · '+[...new Set(T.map(r=>r.tercero))].length+' tercero(s)'
    : '';
  const by={};
  T.forEach(r=>{ (by[r.tercero]=by[r.tercero]||{tercero:r.tercero,imp:0,impD:0,horas:0,ots:[]}); const b=by[r.tercero];
    b.imp+=r.imp; b.horas+=r.horas||0; if(r.descontar) b.impD+=r.imp; b.ots.push(r); });
  // ---- Primero las OT de cada tercero, y DEBAJO su total ----
  // El total iba arriba, como encabezado del grupo, y se leeía como si fuera una fila mas de la
  // tabla: un importe antes de las OT que lo forman no se entiende como total (decision del usuario,
  // 22/09/2026). Abajo funciona como un subtotal de toda la vida — primero los items, despues la
  // suma, con la linea de separacion arriba del subtotal.
  //
  // El nombre del tercero va en esa fila de subtotal, que es el unico lugar donde aparece: las OT
  // de un bloque se leen como el detalle de la linea que las cierra.
  let html='';
  Object.values(by).sort((a,b)=>b.imp-a.imp).forEach(b=>{
    b.ots.forEach(r=>{
      const tag=r.descontar?'<span class="tag tag-desc">a descontar</span>':'';
      html+=`<tr class="det-over neutra"><td class="dl mono">OT ${escHtml(String(r.ot))} ${tag}</td>`+
        `<td class="mono">${r.fr?ipFecha(r.fr):'—'}</td>`+
        `<td title="${escHtml(String(r.obs))}">${escHtml(String(r.serv))}`+
        `<div class="terc-obs">${escHtml(String(r.obs))}</div></td>`+
        `<td class="tr mono">${r.horas?fmt1(r.horas):'—'}</td>`+
        `<td class="tr mono col-tot">$ ${fmtUSD(r.imp)}</td></tr>`;
    });
    html+=`<tr class="grp neutra terc-sub"><td><b>${escHtml(String(b.tercero))}</b></td>`+
      `<td colspan="2">${b.ots.length} OT`+(b.impD?` · $ ${fmtUSD(b.impD)} a descontar`:'')+`</td>`+
      `<td class="tr mono">${b.horas?fmt1(b.horas):'—'}</td><td class="tr mono col-tot">$ ${fmtUSD(b.imp)}</td></tr>`;
  });
  document.getElementById('tercbody').innerHTML = html ||
    '<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:16px">Sin OT en el período</td></tr>';
  // ---- Sin fila de Total ----
  // No hay ningun caso en que sirva, y los dos motivos son distintos:
  //
  //  · Con el filtro de Tercero puesto queda UN grupo, y su fila ya dice exactamente lo mismo que
  //    diría el Total (mismas OT, mismas horas, mismo costo, mismo "a descontar"). Ver la cifra dos
  //    veces seguidas hace dudar de si son dos numeros distintos.
  //  · Con el filtro en "Todos" el Total sumaria plata de contratistas DISTINTOS, que no es una
  //    cifra que se use para nada: a cada tercero se le descuenta lo suyo, no una bolsa comun.
  //
  // Los dos juntos no dejan ningun caso vivo, asi que el pie se fue entero (decision del usuario,
  // 22/09/2026). La fila de cada tercero sigue siendo su total, que es el numero que se usa. El
  // conteo global de OT y de terceros sigue en el subtitulo del panel (#terc-sub).
}
// Opciones de los dos filtros propios del panel. Se repueblan en cada render porque dependen de la
// campania y del cultivo elegidos arriba; si el valor que estaba elegido ya no existe, vuelve a
// "ALL" en vez de dejar el filtro apuntando a algo inexistente y la tabla vacia sin explicacion.
function poblarFiltrosTerceros(rows){
  const llenar=(id,items)=>{
    const sel=document.getElementById(id), previo=sel.value;
    sel.querySelectorAll('option:not([value=ALL])').forEach(o=>o.remove());
    items.forEach(v=>{const o=document.createElement('option');o.value=v.val;o.textContent=v.lbl;sel.appendChild(o);});
    sel.value=[...sel.options].some(o=>o.value===previo)?previo:'ALL';
  };
  llenar('tercmes',[...new Set(rows.map(r=>r.mesnum))].filter(m=>m>0).sort((a,b)=>a-b)
    .map(m=>({val:String(m),lbl:MES[m]})));
  llenar('terctercero',[...new Set(rows.map(r=>r.tercero))].sort((a,b)=>a.localeCompare(b,'es'))
    .map(t=>({val:t,lbl:t})));
}
function show(i,btn){ const paginas=document.querySelectorAll('.page');
  paginas.forEach((p,j)=>p.classList.toggle('active',j===i));
  document.querySelectorAll('.tab').forEach(t=>t.classList.remove('active')); btn.classList.add('active');
  recordarModuloEnURL(btn); window.scrollTo({top:0,behavior:'smooth'});
  // Las cifras del modulo que se abre cuentan desde cero, como en Airo al cambiar de seccion.
  // Solo las de ESE modulo: animar el tablero entero son miles de nodos y los de las pestañas
  // cerradas no se ven igual.
  animarCifrasPronto(paginas[i]); }

// ---- El módulo abierto queda en la URL ----
// Refrescar la página (F5, o el aviso de datos nuevos) volvía siempre al Resumen Ejecutivo, porque
// el módulo activo vivía solo en la clase .active del HTML servido. Ahora se escribe en el hash
// (#combustible), que es lo único que sobrevive a una recarga sin guardar nada en el navegador — y
// de paso hace que la URL de un módulo se pueda copiar y mandar.
//
// Se usa replaceState y no location.hash = ... por dos motivos: no agrega una entrada al historial
// por cada clic de pestaña (con location.hash, salir del dashboard exigía tantos "atrás" como
// pestañas se hubieran visitado), y no dispara el salto de scroll del navegador hacia un elemento
// con ese id. No hay listener de hashchange: quien cambia de módulo es siempre show().
//
// El nombre sale de data-mod del botón (ver #tabs-nav en index.html), no del índice: un enlace
// guardado sigue apuntando al mismo módulo aunque mañana se reordenen las pestañas.
function recordarModuloEnURL(btn){
  const mod = btn && btn.dataset ? btn.dataset.mod : '';
  if(!mod || !window.history || !history.replaceState) return;
  history.replaceState(null, '', location.pathname + location.search + '#' + mod);
}

// Abre el módulo que pide el hash de la URL. Lo llama loader.js una sola vez, después de
// renderAll() — antes no hay nada dibujado que mostrar.
//
// Sin hash, o con un hash que no corresponde a ningún módulo (una URL vieja, un enlace mal
// copiado), no hace nada: queda el Resumen Ejecutivo, que es el que el HTML trae marcado activo.
// Nunca se inventa un módulo ni se limpia la URL del usuario.
function restaurarModuloDeURL(){
  const mod = decodeURIComponent(String(location.hash || '').replace(/^#/, ''));
  if(!mod) return;
  const tabs = [...document.querySelectorAll('.tab')];
  const i = tabs.findIndex(t => t.dataset.mod === mod);
  if(i < 0) return;
  show(i, tabs[i]);
}

// Búsqueda por palabras en cualquier orden; lotes admiten .032B / 32b.
function coincideControlHa(valor, consulta, lote=false){
  const normalizar=v=>String(lote?normLote(v):v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const texto=normalizar(valor);
  return normalizar(consulta).split(/\s+/).every(p=>texto.includes(p));
}
// serviciosElegidos es una LISTA: el filtro de Servicio admite varios a la vez (ver el <select
// multiple> en index.html). Vacia = todos, igual que antes con la cadena vacia.
function filtrarControlHectareas(datos, servicio, lote, serviciosElegidos=[], loteElegido="", cultivoElegido=""){
  // El cultivo se filtra por GRUPO, no por linea de detalle: cult vive en el lote (exceso,
  // cancelados) o en la fila (repetidas, sinrtk), nunca en la OT de adentro. Por eso entra junto
  // al lote y no junto al servicio.
  const porCultivo=r=>!cultivoElegido||r.cult===cultivoElegido;
  const porLote=r=>porCultivo(r)&&(!loteElegido||r.lote===loteElegido)&&coincideControlHa(r.lote,lote,true);
  const porServicio=r=>(!serviciosElegidos.length||serviciosElegidos.includes(r.serv))&&coincideControlHa(r.serv,servicio);
  const exceso=datos.exceso.filter(porLote).map(e=>{
    const dets=e.dets.filter(porServicio), culpables=dets.filter(x=>x.over);
    if(!culpables.length) return null;
    const ha_ot=Math.max(...culpables.map(x=>x.ha)), diff=ha_ot-e.ha_rtk;
    return {...e,dets,n_ot:dets.length,ha_ot,diff,pdiff:diff/e.ha_rtk*100};
  }).filter(Boolean).sort((a,b)=>b.diff-a.diff);
  const repetidas=datos.repetidas.filter(r=>porLote(r)&&porServicio(r));
  const cancelados=datos.cancelados.filter(porLote).map(e=>{
    const dets=e.dets.filter(porServicio);
    return {...e,dets,n_ot:dets.length};
  }).filter(e=>(!servicio.trim()&&!serviciosElegidos.length)||e.n_ot);
  const sinrtk=datos.sinrtk.filter(r=>porLote(r)&&porServicio(r));
  // Las OT con la labor cambiada pasan por los mismos filtros que el resto (su `serv` es la labor
  // que dicen AHORA), pero a proposito NO alimentan las opciones de los selectores: varias son de
  // actividades que no entran en Control de Hectareas —"PARCELA ARROZ"— y agregarlas ofreceria
  // cultivos y lotes que ninguno de los otros paneles sabe mostrar.
  const ot_cambiadas=(datos.ot_cambiadas||[]).filter(r=>porLote(r)&&porServicio(r));
  return {exceso,repetidas,cancelados,sinrtk,ot_cambiadas,exc_kpi:{...datos.exc_kpi,
    n:exceso.length,ha:exceso.reduce((s,e)=>s+e.diff,0),n_nuevos:exceso.filter(e=>e.nuevo).length,
    n_repetidas:repetidas.length,ha_repetidas:repetidas.reduce((s,e)=>s+e.exceso,0),
    n_nuevas_repetidas:repetidas.filter(e=>e.nuevo).length,n_sinrtk:sinrtk.length,
    n_ot_cambiadas:ot_cambiadas.length}};
}
// Encabezado del informe impreso de labores repetidas. No calcula NADA: pone en palabras los
// filtros que estan puestos —que en papel salen como cajas sin texto legible— y el tamanio de lo
// que se esta listando, que es lo primero que se mira en un informe. Se rearma en cada render para
// que no pueda quedar describiendo un filtro distinto del que muestra la tabla, y otra vez justo
// antes de imprimir (ver el beforeprint en js/events.js) para que la hora sea la real.
let repUltimo=null;
function repArmarInforme(datos){
  if(datos) repUltimo=datos; else datos=repUltimo;
  const filtros=document.getElementById('rep-informe-filtros');
  if(!filtros || !datos) return;
  const elegido=(id,todos)=>{ const s=document.getElementById(id); return (s&&s.value)?s.value:todos; };
  // Los servicios van enumerados y no como "3 servicios": en papel, el informe tiene que decir
  // exactamente que labores esta listando — es lo primero que se mira para saber si el recorte es
  // el que se pidio.
  const servicios=haServiciosElegidos();
  filtros.textContent='Cultivo: '+elegido('ha-cultivo','Todos')
    +'   ·   Servicio: '+(servicios.length?servicios.join(', '):'Todos')
    +'   ·   Lote: '+elegido('ha-lote','Todos')
    +'   ·   '+datos.repetidas.length+' caso(s) · +'+fmt2(datos.exc_kpi.ha_repetidas)+' ha de más';
  // La misma fecha de archivo que muestra la chapita del encabezado (D.excel_actualizado): en un
  // informe lo que interesa es de que exportacion salio.
  const hm=d=>('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2);
  const fa=D.excel_actualizado, ahora=new Date();
  document.getElementById('rep-informe-pie').textContent=
    'Campaña 26/27 · Campo La Teresa · solo Preparación de Suelo, cuando la suma de las OT de una '
    +'misma labor supera el plan del lote · datos del archivo al '+ipFecha(fa)+' '+hm(fa)
    +' · impreso el '+ipFecha(ahora)+' '+hm(ahora);
}
function renderControlHectareas(){
  renderControlHectareasDatos(D);
}
// Los servicios elegidos, sin la opcion "Todos" (que vale ''). Lista vacia = todos.
function haServiciosElegidos(){
  const select=document.getElementById('ha-servicio');
  return select?[...select.selectedOptions].map(o=>o.value).filter(Boolean):[];
}
function renderControlHectareasDatos(datos){
  const servicios=haServiciosElegidos();
  const lote=document.getElementById('ha-lote').value;
  const cultivo=document.getElementById('ha-cultivo').value;
  // Cada fila arrastra el cultivo de su grupo para que las opciones de Servicio y Lote se puedan
  // acotar al cultivo elegido: sin esto, elegir SORGO seguiria ofreciendo lotes de arroz.
  const filas=[...datos.exceso.flatMap(e=>e.dets.map(x=>({...x,lote:e.lote,cult:e.cult}))),
    ...datos.repetidas,...datos.cancelados.flatMap(e=>e.dets.length?e.dets.map(x=>({...x,lote:e.lote,cult:e.cult})):[{lote:e.lote,cult:e.cult,serv:''}]),...datos.sinrtk];
  const delCultivo=r=>!cultivo||r.cult===cultivo;
  // Cultivo es un <select> comun: no tiene buscador ni boton que sincronizar, asi que no pasa por
  // opciones() — esa funcion ademas repinta el menu del .ha-selector, que aca no existe.
  const opcionesSimple=(id,valores,seleccion,titulo)=>{
    const select=document.getElementById(id);
    select.innerHTML='<option value="">'+titulo+'</option>'+[...new Set([...valores,seleccion].filter(Boolean))]
      .sort((a,b)=>a.localeCompare(b,'es',{numeric:true}))
      .map(v=>'<option value="'+escHtml(String(v))+'">'+escHtml(String(v))+'</option>').join('');
    select.value=seleccion;
  };
  // Servicio: misma idea que opciones(), pero la seleccion es una lista y el boton no puede
  // escupir diez nombres sin romper la barra de filtros, asi que con mas de uno dice cuantos. El
  // informe impreso SI los enumera (ver repArmarInforme): ahi el espacio sobra y el dato importa.
  const opcionesMulti=(id,valores,seleccion,titulo)=>{
    const select=document.getElementById(id);
    select.innerHTML='<option value="">'+titulo+'</option>'+[...new Set([...valores,...seleccion].filter(Boolean))]
      .sort((a,b)=>a.localeCompare(b,'es',{numeric:true}))
      .map(v=>'<option value="'+escHtml(String(v))+'">'+escHtml(String(v))+'</option>').join('');
    // Se vuelve a marcar lo elegido sobre las opciones recien creadas: innerHTML las descarta.
    [...select.options].forEach(op=>{ op.selected=!!op.value&&seleccion.includes(op.value); });
    document.getElementById(id.replace('ha-','ha-toggle-')).textContent=
      !seleccion.length?titulo:seleccion.length===1?seleccion[0]:seleccion.length+' servicios';
    renderOpcionesSelectorHa(id.replace('ha-',''));
  };
  const opciones=(id,valores,seleccion,titulo)=>{
    const select=document.getElementById(id);
    select.innerHTML='<option value="">'+titulo+'</option>'+[...new Set([...valores,seleccion].filter(Boolean))]
      .sort((a,b)=>a.localeCompare(b,'es',{numeric:true}))
      .map(v=>'<option value="'+escHtml(String(v))+'">'+escHtml(String(v))+'</option>').join('');
    select.value=seleccion;
    document.getElementById(id.replace('ha-','ha-toggle-')).textContent=seleccion||titulo;
    renderOpcionesSelectorHa(id.replace('ha-',''));
  };
  // Las opciones de Cultivo salen de TODAS las filas, sin acotar por los otros dos: es el filtro
  // de arriba de la jerarquia y tiene que poder cambiarse siempre. Los otros dos si se acotan.
  opcionesSimple('ha-cultivo',filas.map(r=>r.cult),cultivo,'Todos los cultivos');
  opcionesMulti('ha-servicio',filas.filter(r=>delCultivo(r)&&(!lote||r.lote===lote)).map(r=>r.serv),servicios,'Todos los servicios');
  opciones('ha-lote',filas.filter(r=>delCultivo(r)&&(!servicios.length||servicios.includes(r.serv))).map(r=>r.lote),lote,'Todos los lotes');
  const D=filtrarControlHectareas(datos,'','',servicios,lote,cultivo);
  // TAB3 control ha
  document.getElementById('ha-kpis').innerHTML=
    `<div class="kpi"><div class="k-lab">Lotes con Exceso</div><div class="k-val c-r">${D.exc_kpi.n}</div>`+
      // Pie con los casos que aparecieron en esta subida de datos (ver exceso-baseline.json). Sin
      // baseline el pie no se dibuja: no se puede afirmar que no hay novedades si no hubo con que
      // comparar.
      `${D.exc_kpi.hay_baseline&&D.exc_kpi.n_nuevos?`<div class="k-foot">${D.exc_kpi.n_nuevos} nuevo(s)</div>`:''}</div>`+
    `<div class="kpi"><div class="k-lab">Ha Excedidas Acum.</div><div class="k-val c-r kpi-val-sm">+${fmt2(D.exc_kpi.ha)}</div></div>`+
    `<div class="kpi"><div class="k-lab">Preparación Repetida</div><div class="k-val c-r">${D.exc_kpi.n_repetidas}</div><div class="k-foot">+${fmt2(D.exc_kpi.ha_repetidas)} ha`+
      `${D.exc_kpi.hay_baseline&&D.exc_kpi.n_nuevas_repetidas?` · ${D.exc_kpi.n_nuevas_repetidas} nuevo(s)`:''}</div></div>`+
    `<div class="kpi"><div class="k-lab">OT Fuera del Plan</div><div class="k-val c-r">${D.exc_kpi.n_sinrtk}</div></div>`;
  document.getElementById('exc-sub').textContent=D.exceso.length+' lotes';
  let excHtml='';
  D.exceso.forEach(e=>{
    // tag "nuevo": este lote no estaba en exceso en la exportacion anterior. Va en la fila del
    // grupo y no en la de la OT porque lo nuevo es el HALLAZGO, no la orden.
    const tagNuevo = e.nuevo ? ' <span class="tag tag-nuevo">nuevo</span>' : '';
    excHtml+=`<tr class="grp"><td colspan="2">${e.cult}</td><td class="mono">${e.lote}${tagNuevo}</td><td class="tr">${fmt2(e.ha_rtk)}</td><td class="tr">${fmt2(e.ha_ot)}</td><td class="tr exd">+${fmt2(e.diff)}</td><td class="tr exd">+${Math.round(e.pdiff)}%</td></tr>`;
    // Solo se listan las OT que SOBREPASAN el lote. Las que quedan dentro del plan son correctas y
    // no explican nada del exceso: eran 74 de las 95 filas del detalle, tres cuartas partes del
    // panel dedicadas a decir que todo estaba bien. Las toleradas (pasan el plan pero dentro de
    // TOLERANCIA_EXCESO_SERVICIO) tampoco se listan, porque justamente lo que dice la tolerancia es
    // que estan bien. Nada desaparece en silencio: el encabezado dice cuantas quedaron afuera y por
    // que, para que se pueda pedir el detalle completo si hace falta.
    const culpables=e.dets.filter(x=>x.over), toleradas=e.dets.filter(x=>x.tolerado);
    // Las OT que declaran su propio sobrepase en la observacion no se cuentan como exceso, pero se
    // nombran: si desaparecieran sin rastro pareceria que el control no las vio.
    const declaradas=e.dets.filter(x=>x.declarado);
    const ocultas=e.dets.length-culpables.length;
    excHtml+=`<tr class="dethead"><td colspan="7">${culpables.length} de ${e.n_ot} OT</td></tr>`;
    // Cabecera propia del detalle: las hectáreas y el porcentaje ocupan columnas separadas.
    excHtml+=`<tr class="detcols"><td>OT</td><td>Actividad</td><td>Servicio</td><td>Fecha</td><td>Estado</td><td class="tr">Ha OT</td><td class="tr">% Exceso OT</td></tr>`;
    culpables.forEach(x=>{ const tag='<span class="tag">superficie sobre el plan</span>';
      excHtml+=`<tr class="det-over"><td class="dl mono">OT ${x.ot}</td><td>${x.act}</td><td>${x.serv} ${tag}</td><td class="mono">${x.fr?ipFecha(x.fr):'—'}</td><td>${x.estado}</td><td class="tr exd">${fmt2(x.ha)} ha</td><td class="tr exd" title="Exceso de esta OT respecto al plan del lote">+${fmt2((x.ha-e.ha_rtk)/e.ha_rtk*100)}%</td></tr>`; });
  });
  document.getElementById('exc').innerHTML=excHtml || '<tr><td colspan="7">Sin casos para estos filtros</td></tr>';
  // ---- Labores repetidas que sumando pasan el lote ----
  // Mismo formato que el panel de exceso (fila de grupo + detalle de OT), porque responde la misma
  // pregunta con otra cuenta: alli el lote entra con su OT mas grande, aca con la SUMA de las OT
  // de una misma labor. La fecha va en el detalle: dos pasadas separadas por meses es la firma de
  // que la labor se rehizo, y es lo primero que se quiere ver.
  document.getElementById('rep-sub').textContent = D.repetidas.length
    ? D.repetidas.length+' caso(s) · +'+fmt2(D.exc_kpi.ha_repetidas)+' ha'
    : '';
  let repHtml='';
  D.repetidas.forEach(r=>{
    const tagRepNuevo = r.nuevo ? ' <span class="tag tag-nuevo">nuevo</span>' : '';
    repHtml+=`<tr class="grp"><td>${r.cult}</td><td class="mono">${escHtml(String(r.lote))}${tagRepNuevo}</td><td>${escHtml(String(r.serv))}</td>`+
      `<td class="tr">${fmt2(r.ha_rtk)}</td><td class="tr">${fmt2(r.suma)}</td>`+
      `<td class="tr exd">+${fmt2(r.exceso)}</td><td class="tr exd">+${Math.round(r.pdiff)}%</td></tr>`;
    repHtml+=`<tr class="dethead"><td colspan="7">${r.n_ot} OT</td></tr>`;
    r.dets.forEach(x=>{
      repHtml+=`<tr class="det-over"><td class="dl mono">OT ${x.ot}</td><td>${escHtml(String(x.act))}</td>`+
        `<td colspan="2">${escHtml(String(x.serv))}</td><td>${x.fr?ipFecha(x.fr):'—'}</td>`+
        `<td>${escHtml(String(x.estado))}</td><td class="tr exd">${fmt2(x.ha)} ha</td></tr>`; });
  });
  document.getElementById('rep').innerHTML = repHtml ||
    '<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:16px">Sin casos</td></tr>';
  repArmarInforme(D);
  document.getElementById('cancel-sub').textContent=D.cancelados.length+' lote(s)';
  let cancelHtml='';
  D.cancelados.forEach(e=>{
    cancelHtml+=`<tr class="grp"><td>${e.cult}</td><td class="mono">${e.lote}</td></tr>`;
    if(!e.n_ot){
      cancelHtml+=`<tr class="dethead"><td colspan="2">Sin OT</td></tr>`;
    } else {
      cancelHtml+=`<tr class="dethead"><td colspan="2">${e.n_ot} OT</td></tr>`;
      e.dets.forEach(x=>{ cancelHtml+=`<tr class="det"><td class="dl mono">OT ${x.ot}</td><td>${x.act} · ${x.serv} · ${x.estado}</td></tr>`; });
    }
  });
  document.getElementById('cancel').innerHTML=cancelHtml || '<tr><td colspan="2">Sin casos para estos filtros</td></tr>';
  // ---- Historial de OT con la labor cambiada ----
  // Nada se recalcula aca (ver el comentario del panel en index.html): se muestra tal cual lo dejo
  // el baseline, que acumula una entrada por correccion y la fecha con la exportacion que la trajo.
  // No es la foto de la ultima subida: es el historial de la campania, y por eso cada fila dice
  // CUANDO se detecto. Sin esa columna dos correcciones de meses distintos se leerian como una sola
  // tanda. El subtitulo cuenta cuantas hay y desde cuando, y el texto de la tabla vacia distingue
  // "todavia ninguna" de "no se pudo comparar", con el mismo criterio que los pies de los KPI.
  // El baseline guarda la fecha como "2026-11-25" y el tablero muestra todo en dd/mm/aaaa, asi que
  // se da vuelta aca. Si el formato llegara a cambiar se muestra tal cual, sin romperse.
  const aDMA=t=>{ const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(t||''));
    return m ? m[3]+'/'+m[2]+'/'+m[1] : String(t||''); };
  // Vienen ordenadas de la mas reciente a la mas vieja: la primera y la ultima dan el periodo.
  const fDesde=aDMA(D.ot_cambiadas.length?D.ot_cambiadas[D.ot_cambiadas.length-1].fecha:'');
  document.getElementById('camb-sub').textContent = D.ot_cambiadas.length
    ? D.ot_cambiadas.length+' OT'+(fDesde?' · desde el '+fDesde:'')
    : '';
  document.getElementById('camb').innerHTML = D.ot_cambiadas.map(c=>
    `<tr><td class="dl mono">OT ${escHtml(String(c.ot))}</td><td>${escHtml(String(c.cult))}</td>`+
    `<td class="mono">${escHtml(String(c.lote))}</td><td>${escHtml(String(c.de))}</td>`+
    `<td>${escHtml(String(c.a))}</td><td class="mono">${escHtml(aDMA(c.fecha))||'—'}</td></tr>`).join('') ||
    `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:16px">`+
    (D.exc_kpi.hay_baseline
      ? 'Todavía no se registró ninguna corrección de labor en la campaña'
      : 'No se pudo comparar con la exportación anterior')+`</td></tr>`;
  document.getElementById('sinrtk-sub').textContent=D.sinrtk.length+' OT';
  document.getElementById('sinrtk').innerHTML=D.sinrtk.map(r=>
    `<tr><td class="mono">OT ${r.ot}</td><td>${r.cult}</td><td class="mono">${r.lote}</td><td>${r.act}</td><td>${r.serv}</td><td class="tr mono">${fmt2(r.ha)}</td><td>${r.estado}</td></tr>`).join('') || '<tr><td colspan="7">Sin casos para estos filtros</td></tr>';
}

// El texto buscado acota las opciones del desplegable; solo elegir una aplica el filtro.
function renderOpcionesSelectorHa(nombre){
  const select=document.getElementById('ha-'+nombre);
  const consulta=document.getElementById('ha-buscar-'+nombre).value;
  const opciones=[...select.options].filter(o=>!consulta.trim()||coincideControlHa(o.textContent,consulta,nombre==='lote'));
  // En el selector de varios valores, "Todos" queda marcado justamente cuando no hay ninguno
  // elegido: es el estado, no una opcion mas que se suma a la lista.
  const elegidos=select.multiple?[...select.selectedOptions].map(o=>o.value).filter(Boolean):null;
  const marcada=o=>elegidos?(o.value?elegidos.includes(o.value):!elegidos.length):o.value===select.value;
  document.getElementById('ha-opciones-'+nombre).innerHTML=opciones.map(o=>
    '<button type="button" data-ha-value="'+escHtml(o.value)+'" aria-pressed="'+marcada(o)+'">'+escHtml(o.textContent)+'</button>').join('');
  document.getElementById('ha-estado-'+nombre).textContent=opciones.length?'':'Sin coincidencias';
}
