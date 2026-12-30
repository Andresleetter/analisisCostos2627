// ================== EVENTOS ==================
document.addEventListener('DOMContentLoaded', function(){
  function cerrarSelectorHa(selector, devolverFoco=false){
    selector.querySelector('.ha-selector-menu').hidden=true;
    const boton=selector.querySelector('.ha-selector-toggle');
    boton.setAttribute('aria-expanded','false');
    selector.querySelector('input').value='';
    if(devolverFoco) boton.focus();
  }
  document.querySelectorAll('.ha-selector').forEach(selector=>{
    const nombre=selector.dataset.filtro;
    const boton=selector.querySelector('.ha-selector-toggle');
    const menu=selector.querySelector('.ha-selector-menu');
    const buscador=selector.querySelector('input');
    const abrir=()=>{
      document.querySelectorAll('.ha-selector').forEach(otro=>cerrarSelectorHa(otro));
      menu.hidden=false;
      boton.setAttribute('aria-expanded','true');
      renderOpcionesSelectorHa(nombre);
      buscador.focus();
    };
    boton.addEventListener('click',()=>menu.hidden?abrir():cerrarSelectorHa(selector));
    boton.addEventListener('keydown',e=>{
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();abrir();}
    });
    buscador.addEventListener('input',()=>renderOpcionesSelectorHa(nombre));
    selector.addEventListener('click',e=>{
      const opcion=e.target.closest('[data-ha-value]');
      if(!opcion) return;
      const select=document.getElementById('ha-'+nombre);
      if(select.multiple){
        const valor=opcion.dataset.haValue;
        if(!valor){
          // "Todos los servicios" no es una opcion mas: limpia la seleccion.
          [...select.options].forEach(op=>{ op.selected=false; });
        } else {
          const op=[...select.options].find(x=>x.value===valor);
          if(op) op.selected=!op.selected;
        }
        // El menu NO se cierra: elegir cuatro labores con el menu cerrandose en cada clic
        // obligaria a reabrirlo cuatro veces. Se cierra con Escape, con el boton o haciendo clic
        // afuera, como antes.
        if(D) renderControlHectareas(); else renderOpcionesSelectorHa(nombre);
        // renderOpcionesSelectorHa rehace los botones, asi que el foco se perdio: se devuelve al
        // mismo que se acaba de tocar, para poder seguir con el teclado.
        const vuelve=[...selector.querySelectorAll('[data-ha-value]')].find(b=>b.dataset.haValue===valor);
        if(vuelve) vuelve.focus();
        return;
      }
      select.value=opcion.dataset.haValue;
      cerrarSelectorHa(selector,true);
      if(D) renderControlHectareas();
    });
    selector.addEventListener('keydown',e=>{
      if(menu.hidden) return;
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();cerrarSelectorHa(selector,true);return;}
      const opciones=[...selector.querySelectorAll('[data-ha-value]')];
      const indice=opciones.indexOf(document.activeElement);
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){
        e.preventDefault();
        const siguiente=indice<0?(e.key==='ArrowDown'?0:opciones.length-1):indice+(e.key==='ArrowDown'?1:-1);
        (opciones[siguiente]||buscador).focus();
      }
      if(e.key==='Enter'&&e.target===buscador){e.preventDefault();if(opciones[0]) opciones[0].click();}
    });
    selector.addEventListener('focusout',e=>{
      // Elegir un servicio rehace los botones del menu, asi que el que tenia el foco desaparece y
      // el navegador dispara focusout. Eso NO es salir del filtro: si el nodo que perdio el foco
      // ya no esta en el documento, fue nuestro propio repintado.
      if(e.target && !e.target.isConnected) return;
      if(!selector.contains(e.relatedTarget)) cerrarSelectorHa(selector);
    });
  });
  document.addEventListener('click',e=>{
    // Mismo caso que en focusout: cuando se elige un servicio, para cuando este listener corre el
    // boton clickeado ya fue reemplazado, y selector.contains() responde que no esta adentro. Sin
    // esta guarda, el menu de varios valores se cerraria en cada clic y habria que reabrirlo una
    // vez por servicio, que es justo lo que se quiso evitar.
    if(!e.target.isConnected) return;
    document.querySelectorAll('.ha-selector').forEach(selector=>{
      if(!selector.contains(e.target)) cerrarSelectorHa(selector);
    });
  });
  // Informe PDF del panel de labores repetidas. El boton no arma ningun PDF: marca el panel, abre
  // el dialogo de impresion —donde se elige "Guardar como PDF"— y lo desmarca. Asi el informe sale
  // siempre con los filtros puestos y sin sumarle al tablero una libreria de PDF.
  // La marca se saca en cuanto print() devuelve y tambien en afterprint: print() es sincronico en
  // los navegadores de escritorio, pero si alguno lo hiciera asincronico la pagina quedaria con un
  // solo panel a la vista, que es un estado del que el usuario no podria salir.
  document.getElementById('rep-pdf').addEventListener('click', function(){
    // Sin argumento: reusa el mismo recorte que dibujo la tabla y solo refresca la hora. No se
    // vuelve a filtrar aca — seria una segunda copia de la misma logica, y el dia que una cambie
    // el informe diria una cosa y la tabla otra.
    repArmarInforme();
    document.body.classList.add('informe-un-panel');
    document.getElementById('panel-repetidas').classList.add('informe-este');
    try{ window.print(); } finally { limpiarInforme(); }
  });
  function limpiarInforme(){
    document.body.classList.remove('informe-un-panel');
    const p=document.getElementById('panel-repetidas');
    if(p) p.classList.remove('informe-este');
  }
  window.addEventListener('afterprint', limpiarInforme);
  document.getElementById('ha-limpiar').addEventListener('click',()=>{
    document.querySelectorAll('.ha-selector').forEach(selector=>cerrarSelectorHa(selector));
    [...document.getElementById('ha-servicio').options].forEach(op=>{ op.selected=false; });
    document.getElementById('ha-lote').value='';
    document.getElementById('ha-cultivo').value='';
    if(D) renderControlHectareas();
  });
  // Cambiar de cultivo vuelve a dibujar: las opciones de Servicio y Lote se recalculan acotadas al
  // cultivo elegido, igual que ya hacen entre si.
  document.getElementById('ha-cultivo').addEventListener('change', function(){
    if(D) renderControlHectareas();
  });
  // Menú hamburguesa (solo visible en móvil, ver tabs.css): reutiliza los mismos botones .tab de
  // #tabs-nav, nunca duplica la navegación — la barra pasa de fila horizontal a panel desplegable.
  const menuToggle = document.getElementById('menu-toggle');
  const tabsNav = document.getElementById('tabs-nav');
  const menuBackdrop = document.getElementById('menu-backdrop');
  function abrirMenuModulos(){
    tabsNav.classList.add('open');
    menuBackdrop.hidden = false;
    menuToggle.classList.add('open');
    menuToggle.setAttribute('aria-expanded','true');
    menuToggle.setAttribute('aria-label','Cerrar menú de módulos');
  }
  function cerrarMenuModulos(){
    tabsNav.classList.remove('open');
    menuBackdrop.hidden = true;
    menuToggle.classList.remove('open');
    menuToggle.setAttribute('aria-expanded','false');
    menuToggle.setAttribute('aria-label','Abrir menú de módulos');
  }
  menuToggle.addEventListener('click', function(){
    if(tabsNav.classList.contains('open')) cerrarMenuModulos(); else abrirMenuModulos();
  });
  menuBackdrop.addEventListener('click', cerrarMenuModulos);

  // Mapas (Resumen Ejecutivo): son tarjetas más dentro de #cults (ver renderCultivoDetalle,
  // render.js), que reescribe su innerHTML completo en cada carga — por eso el listener va
  // delegado sobre #cults (elemento estable) y no atado directo a las imágenes, que se destruyen y
  // recrean junto con las tarjetas de cultivo. Clic/Enter/Espacio sobre una imagen la abre ampliada
  // en #mapa-lightbox; clic sobre el lightbox o Escape lo cierra.
  //
  // El lightbox es UNO solo y sirve a los dos mapas: al abrirlo se le copia el src de la imagen que
  // se tocó. Por eso se selecciona por clase (.mapa-thumb) y no por id — con dos mapas un id ya no
  // alcanza, y agregar un lightbox por mapa duplicaría el markup, el listener de Escape y el
  // manejo del foco sin ninguna ventaja.
  const cultsCont = document.getElementById('cults');
  const mapaLightbox = document.getElementById('mapa-lightbox');
  const mapaLightboxImg = document.getElementById('mapa-lightbox-img');
  function abrirMapaLightbox(img){
    mapaLightboxImg.src = img.getAttribute('src');
    mapaLightboxImg.alt = img.getAttribute('data-mapa-alt') || img.getAttribute('alt') || '';
    mapaLightbox.classList.add('open');
  }
  function cerrarMapaLightbox(){ mapaLightbox.classList.remove('open'); }
  cultsCont.addEventListener('click', function(e){
    const img = e.target.closest('.mapa-thumb');
    if(img) abrirMapaLightbox(img);
  });
  cultsCont.addEventListener('keydown', function(e){
    if(e.key!=='Enter' && e.key!==' ') return;
    const img = e.target.closest('.mapa-thumb');
    if(img){ e.preventDefault(); abrirMapaLightbox(img); }
  });
  mapaLightbox.addEventListener('click', cerrarMapaLightbox);

  document.addEventListener('keydown', function(e){
    if(e.key!=='Escape') return;
    if(tabsNav.classList.contains('open')) cerrarMenuModulos();
    if(mapaLightbox.classList.contains('open')) cerrarMapaLightbox();
  });
  window.addEventListener('resize', function(){
    if(window.innerWidth>900) cerrarMenuModulos();
  });

  document.querySelectorAll('.tab').forEach(function(btn, i){
    btn.addEventListener('click', function(){ show(i, btn); cerrarMenuModulos(); });
  });
  document.getElementById('ov-retry').addEventListener('click', loadData);
  // Campaña es el filtro "padre" de Servicios: al cambiar, primero se repueblan Mes/Labor/Etapa/
  // Contratista con los valores de la campaña nueva y recién después se re-renderiza el módulo
  // completo (ver cambiarCampaniaServicios en render.js). Solo afecta a la pestaña Servicios.
  document.getElementById('gcampania').addEventListener('change', cambiarCampaniaServicios);
  document.getElementById('gmes').addEventListener('change', renderG);
  // Filtros propios de Trabajos para Terceros: solo re-renderizan ese panel.
  document.getElementById('tercmes').addEventListener('change', renderTerceros);
  document.getElementById('terctercero').addEventListener('change', renderTerceros);
  // Cultivo tiene el mismo alcance que Mes (KPIs, Detalle por Servicio y Gasoil por Área), así que
  // dispara el mismo render completo. No repuebla los demás filtros: elegir un cultivo no reinicia
  // Servicio/Estadio/Contratista.
  // Cultivo repuebla la lista de Lotes antes de dibujar (cascada Cultivo -> Lote).
  document.getElementById('gcultivo').addEventListener('change', cambiarCultivoServicios);
  document.getElementById('glote').addEventListener('change', renderG);
  document.getElementById('glabor').addEventListener('change', renderLaborDetalle);
  document.getElementById('gestadio').addEventListener('change', renderLaborDetalle);
  document.getElementById('gcontratista').addEventListener('change', renderLaborDetalle);
  // Clic en una fila de "Detalle por Servicio": despliega/pliega las OT que componen esa fila.
  // Delegado sobre el tbody (fijo en el HTML) porque la tabla se redibuja entera en cada cambio de
  // filtro — mismo patrón que el detalle de parcelas de la Auditoría y el Consumo de Combustible.
  // Una sola fila abierta a la vez: abrir otra cierra la anterior.
  document.getElementById('gld').addEventListener('click', function(e){
    const fila = e.target.closest('tr.sv-fila');
    if(!fila) return;
    const clave = decodeURIComponent(fila.dataset.fila);
    servFilaAbierta = (servFilaAbierta===clave) ? null : clave;
    renderLaborDetalle();
  });
  // Clic en una fila de "Consumo de Gasoil por Área": mismo patrón que #gld, delegado sobre el
  // tbody porque la tabla se redibuja entera. Una sola área abierta a la vez.
  document.getElementById('gasbody').addEventListener('click', function(e){
    const fila = e.target.closest('tr.sv-fila');
    if(!fila) return;
    const area = decodeURIComponent(fila.dataset.area);
    gasFilaAbierta = (gasFilaAbierta===area) ? null : area;
    renderGasoil();
  });
  // ---- Filtro de Campaña del Resumen Ejecutivo ----
  // Los dos selectores (el del Resumen y el de la vista Avance Detallado) comparten un único
  // estado, campaniaResumenActiva, así que cambiar cualquiera de los dos mueve el otro y vuelve a
  // dibujar las dos vistas. Este cambio NO dispara ningún render de Servicios, Combustible,
  // Insumos, Auditoría ni Alertas: esos módulos tienen su propio filtro o no dependen de campaña.
  ['rescampania','avcampania'].forEach(function(id){
    document.getElementById(id).addEventListener('change', function(){
      cambiarCampaniaResumen(this.value);
    });
  });

  // ---- Avance Detallado por Cultivo ----
  // Entrada y salida de la vista. No es un módulo del menú: se entra desde "Detalle de Etapas por
  // Cultivo" (Resumen Ejecutivo) y se vuelve al Resumen, que queda como pestaña activa mientras
  // tanto. Los dos botones son markup fijo del HTML, así que van con listener directo.
  document.getElementById('av-volver').addEventListener('click', volverAResumen);
  // Cambiar de cultivo cierra cualquier labor abierta: el desplegable pertenece al cultivo que se
  // estaba mirando, y dejarlo abierto mostraría otra labor con el mismo nombre en otro cultivo.
  document.getElementById('avcultivo').addEventListener('change', function(){
    avLaborAbierta = null;
    renderAvanceDetalladoCultivo();
  });
  // Abrir/cerrar una labor. Delegado sobre #av-cuerpo (fijo en el HTML) porque el cuerpo se redibuja
  // entero en cada clic — un solo listener para todas las labores de las cuatro etapas, y ninguno
  // por OT. Una sola labor abierta a la vez. Los clics dentro del detalle ya desplegado (tabla de
  // OT, scroll horizontal) no lo cierran.
  document.getElementById('av-cuerpo').addEventListener('click', function(e){
    if(e.target.closest('.av-lab-det')) return;
    const fila = e.target.closest('.av-labor');
    if(!fila) return;
    const clave = decodeURIComponent(fila.dataset.labor);
    avLaborAbierta = (avLaborAbierta===clave) ? null : clave;
    renderAvanceDetalladoCultivo();
  });
  // Período: los dos campos de fecha del rango. Son los mismos dos que js/periodo.js muestra
  // bajo "Fechas exactas", así que este listener cubre tanto el tecleo a mano como la grilla
  // de meses — la grilla no hace otra cosa que escribirles la fecha. Al elegir desde la
  // grilla se dispara UN solo change, sobre el segundo, para no dibujar el módulo dos veces.
  document.getElementById('cfecha-desde').addEventListener('change', renderCombustible);
  document.getElementById('cfecha-hasta').addEventListener('change', renderCombustible);
  document.getElementById('cterc').addEventListener('change', renderCombustible);
  // Máquina: mismo alcance que Mes y Tercero — filtra por movimiento y vuelve a dibujar la tabla
  // de Consumo. La máquina llega resuelta desde el modelo; acá no se interpreta ningún texto.
  document.getElementById('cmaq').addEventListener('change', renderCombustible);
  document.getElementById('ctipo').addEventListener('change', renderCombustible);
  // Clic en una fila de "Consumo" (Combustible): despliega/pliega los movimientos de ese
  // Uso / Detalle. Delegado sobre el tbody (fijo en el HTML) porque la tabla se redibuja entera en
  // cada cambio de filtro — mismo patrón que el detalle de parcelas de la Auditoría.
  document.getElementById('combbody').addEventListener('click', function(e){
    const fila = e.target.closest('tr.cu-fila');
    if(!fila) return;
    const uso = decodeURIComponent(fila.dataset.uso);
    combUsoAbierto = (combUsoAbierto===uso) ? null : uso;
    renderCombustible();
  });
  // Clic en una fila de "Ingresos" (Combustible): despliega/pliega las compras de ese proveedor.
  // Mismo mecanismo delegado que el Consumo, sobre su propio tbody y con su propio estado.
  document.getElementById('combingbody').addEventListener('click', function(e){
    const fila = e.target.closest('tr.cu-fila');
    if(!fila) return;
    const prov = decodeURIComponent(fila.dataset.prov);
    combIngAbierto = (combIngAbierto===prov) ? null : prov;
    renderCombustible();
  });
  document.getElementById('imes').addEventListener('change', renderInsumos);
  // Tipo de Insumo es el filtro "padre" del dependiente Insumo: primero se repueblan sus opciones
  // (y se limpia la seleccion si ya no corresponde al nuevo tipo), recien despues se re-renderiza.
  document.getElementById('itipo').addEventListener('change', function(){ actualizarFiltroInsumo(); renderInsumos(); });
  document.getElementById('iinsumo').addEventListener('change', renderInsumos);
  document.getElementById('aestado').addEventListener('change', renderAlertas);
  document.getElementById('al-img').addEventListener('click', alertasDescargarImagen);
  // Reporte de Combustible: el boton solo abre el dialogo de impresion del navegador — la hoja la
  // arma el @media print de css/ui.css sobre lo que ya esta en pantalla, asi que el reporte sale
  // siempre con los filtros que el usuario tiene puestos. El beforeprint va aparte y no sobra:
  // atrapa tambien el Ctrl+P y la impresion desde el menu, y es lo que deja la hora de impresion
  // al dia en las dos vias.
  document.getElementById('comb-print').addEventListener('click', () => window.print());
  window.addEventListener('beforeprint', combArmarReporte);
  // ---- Auditoría: sub-navegación entre Infraestructura e Insumos por Parcela ----
  // Delegada sobre la barra (elemento fijo del HTML). Usa .subtab, no .tab: el listener de módulos
  // de más arriba indexa las .tab contra las .page, y un botón .tab de más rompería ese índice.
  document.getElementById('audit-subnav').addEventListener('click', function(e){
    const btn = e.target.closest('.subtab');
    if(btn) mostrarAuditoria(btn.dataset.audit, btn);
  });
  // Los 8 filtros de Insumos por Parcela comparten el mismo manejador: cada cambio recalcula las
  // opciones disponibles de los otros filtros y vuelve a renderizar (ver cambiarFiltroInsumosParcela
  // en render.js). No hay filtros con lógica propia acá.
  IP_FILTROS.forEach(function(f){
    document.getElementById(f.sel).addEventListener('change', cambiarFiltroInsumosParcela);
  });
  // Clic en una fila de "Resumen por Parcela": despliega/pliega el detalle de esa parcela.
  // Delegado sobre el tbody (fijo en el HTML) porque la tabla se redibuja entera en cada filtro.
  document.getElementById('ip-parcelas').addEventListener('click', function(e){
    const fila = e.target.closest('tr.ip-parcela');
    if(!fila) return;
    const parcela = decodeURIComponent(fila.dataset.parcela);
    ipParcelaAbierta = (ipParcelaAbierta===parcela) ? null : parcela;
    renderInsumosParcela();
  });
  // Clic en una fila de "Trabajo de Puentes Propia + Cedrela": despliega las OT de ese estado.
  // Delegado sobre el tbody, igual que los otros desplegables del dashboard. Solo las filas con al
  // menos una OT llevan la clase .pu-fila, así que un estado en cero no responde al clic.
  document.getElementById('audit-puentes-horas').addEventListener('click', function(e){
    const fila = e.target.closest('tr.pu-fila');
    if(!fila) return;
    const estado = fila.dataset.estado;
    auditPuentesHorasAbierto = (auditPuentesHorasAbierto===estado) ? null : estado;
    renderAuditoria();
  });
  // Clic en una fila de "Siembra por Parcela": despliega las OT de siembra de ese lote, agrupadas
  // por labor. Mismo patron delegado que los demas desplegables. Solo las filas con alguna OT
  // llevan .sb-fila, asi que una parcela sin OT no responde al clic.
  document.getElementById('sb-filas').addEventListener('click', function(e){
    const fila = e.target.closest('tr.sb-fila');
    if(!fila) return;
    // data-clave es CULTIVO|LOTE: el lote solo abriria las dos filas de un lote con dos cultivos.
    const clave = fila.dataset.clave;
    auditSiembraAbierta = (auditSiembraAbierta===clave) ? null : clave;
    renderAuditoriaSiembra();
  });
  // Qué mide el gráfico de Actividad Operacional. Delegado sobre #act-medir, que es fijo en el
  // HTML: los botones los reescribe renderActividadMensual() en cada cambio.
  document.getElementById('act-medir').addEventListener('click', function(e){
    const btn = e.target.closest('[data-act]');
    if(!btn || btn.dataset.act===actMedida) return;
    actMedida = btn.dataset.act;
    renderActividadMensual();
  });
  // "Quién hizo qué": agrupar por y medir por. Delegados sobre los dos grupos, que son fijos en
  // el HTML — los botones de adentro los reescribe renderRanking() en cada cambio.
  document.getElementById('rank-dim').addEventListener('click', function(e){
    const b = e.target.closest('[data-rk]');
    if(!b || b.dataset.rk===rankDim) return;
    rankDim = b.dataset.rk; renderRanking();
  });
  document.getElementById('rank-med').addEventListener('click', function(e){
    const b = e.target.closest('[data-rm]');
    if(!b || b.dataset.rm===rankMed) return;
    rankMed = b.dataset.rm; renderRanking();
  });
  // Píldoras de foco por cultivo y botón de agrandar de cada tarjeta (Resumen Ejecutivo).
  // Los dos van delegados sobre contenedores fijos del HTML: #cults se reescribe entero en cada
  // render y #cult-foco se repinta con cada cambio de foco, asi que atar el listener a los
  // botones no sobreviviria al primer clic.
  document.getElementById('cult-foco').addEventListener('click', function(e){
    const btn = e.target.closest('[data-cf]');
    if(!btn) return;
    cultFoco = btn.dataset.cf==='' ? null : +btn.dataset.cf;
    pintarFocoCultivo();
  });
  document.getElementById('cults').addEventListener('click', function(e){
    const exp = e.target.closest('.cc-exp');
    if(exp){ alternarFocoCultivo(+exp.dataset.cult); return; }
    // "Ver desglose de <cultivo>": abre el Avance Detallado en ESE cultivo. El nombre viaja en
    // data-cult tal cual lo da el modelo; abrirAvanceDetallado() lo ignora si no corresponde a
    // ninguna opcion del selector.
    const des = e.target.closest('.cc-desglose');
    if(des){ abrirAvanceDetallado(des.dataset.cult); cerrarMenuModulos(); }
  });
  // El boton de atrasadas de la tarjeta "Órdenes en marcha ahora" (Resumen Ejecutivo). Delegado
  // sobre #exec-kpis, que es fijo en el HTML, porque las tarjetas se regeneran en cada render.
  // Busca la pestaña por data-mod y no por indice: reordenarlas no rompe el salto.
  document.getElementById('exec-kpis').addEventListener('click', function(e){
    const btn = e.target.closest('.kpi-atras');
    if(!btn) return;
    const tabs = [...document.querySelectorAll('.tab')];
    const i = tabs.findIndex(t => t.dataset.mod === btn.dataset.mod);
    if(i < 0) return;
    show(i, tabs[i]);
    cerrarMenuModulos();
  });
  // Gastos Operativos (Resumen Ejecutivo): "Ver detalle" expande/colapsa el detalle de esa misma
  // categoría (.opex-detail, dentro de su .opex-row — ver renderGastosOperativos, render.js).
  // Delegado sobre #opex-rows (fijo en el HTML) porque las filas se regeneran en cada carga — un
  // único listener sigue funcionando sin volver a atarse por fila.
  document.getElementById('opex-rows').addEventListener('click', function(e){
    // Tercer nivel: el caret de una fila del detalle abre el reparto por maquina de ESA fila (ver
    // opexDetalleMaquinas, render.js). Se resuelve moviendo clases en el DOM y no volviendo a
    // renderizar: asi abrir una maquina no cierra el detalle de la categoria que la contiene, ni
    // pierde lo que haya abierto en las demas.
    const fila = e.target.closest('tr.opex-sub-fila.abrible');
    if(fila){
      // El chevron no cambia de simbolo: gira por CSS segun .cerrada/.abierta del propio span,
      // que es el contrato de .ip-caret en todo el tablero (ver caretHtml, render.js).
      const abierta = fila.classList.toggle('open');
      const caret = fila.querySelector('.ip-caret');
      if(caret){ caret.classList.toggle('abierta', abierta); caret.classList.toggle('cerrada', !abierta); }
      const clave = fila.getAttribute('data-maq');
      fila.closest('table').querySelectorAll('tr[data-maq-de="'+clave+'"]')
        .forEach(tr=>tr.classList.toggle('hidden', !abierta));
      return;
    }
    const btn = e.target.closest('.opex-toggle');
    if(!btn) return;
    // El estado vive en la .opex-row y no en un `hidden` sobre el detalle: el detalle se abre con
    // una transicion de alto real (ver .opex-detail en resumen.css) y para eso tiene que estar
    // siempre presente, nunca en display:none.
    const categoria = btn.closest('.opex-row');
    const abierto = categoria.classList.contains('abierto');
    categoria.classList.toggle('abierto', !abierto);
    btn.setAttribute('aria-expanded', String(!abierto));
    btn.textContent = abierto ? 'Ver detalle' : 'Ocultar detalle';
  });
});
