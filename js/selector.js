/* ============================================================================
   SELECTOR DEL TABLERO · js/selector.js
   ============================================================================
   Los 27 filtros del tablero eran <select> nativos, y eran lo unico de la
   pantalla que no se parecia al resto: el navegador los dibuja con la lista del
   sistema operativo —tipografia de Windows, esquinas cuadradas, azul de
   seleccion— adentro de una hoja de tarjetas redondeadas y verde petroleo.
   Aca se los reemplaza por un desplegable propio, con la estetica de la hoja: la
   misma tarjeta, la misma linea, el mismo acento, y el mismo chevron fino de
   1,2px que abre las filas de las tablas (ver .ip-caret en css/auditoria.css).

   EL <select> NO DESAPARECE, Y ESO ES LO IMPORTANTE.
   Cada <select> se queda en el DOM, escondido, y sigue siendo la fuente de la
   verdad: el boton y la lista son una piel por encima. Asi ni render.js ni
   events.js cambian una linea —siguen haciendo getElementById(...).value y
   escuchando 'change' como siempre— y si este archivo no carga, el tablero anda
   igual con los selectores del sistema. Es mejora progresiva, no un reemplazo.

   COMO SE ENTERA DE QUE EL SELECT CAMBIO. Por dos caminos, porque hay dos formas
   distintas de tocarlo desde el resto del codigo:
     1. render.js reescribe las opciones con sel.innerHTML = '<option>...'.
        Eso es una mutacion del DOM y la ve un MutationObserver.
     2. render.js elige un valor con sel.value = 'ALL'. Eso NO toca el DOM
        —cambia una propiedad— y ningun observer se entera. Por eso a cada select
        convertido se le redefine `value`, envolviendo el accessor nativo de
        HTMLSelectElement.prototype. Es el unico lugar del proyecto que hace algo
        asi: esta acotado a estos elementos y queda escrito aca justamente porque
        sorprende al leerlo suelto.

   ACCESIBILIDAD. Dos formas segun el largo de la lista, las dos del patron
   combobox de la APG:
     - Hasta 20 opciones el combobox es el boton. El foco no se mueve nunca y la
       opcion resaltada viaja en aria-activedescendant. Se puede escribir para
       saltar a una opcion, igual que en un select nativo.
     - Pasadas las 20 (Lote 190, Insumo 169, Servicio 91) la lista se abre con un
       buscador y el combobox pasa a ser ese campo: el foco entra al abrir y
       vuelve al boton al cerrar. Una lista de 190 lotes sin filtro no es un
       desplegable, es un problema.
   El <select> escondido va con hidden y aria-hidden: no es un segundo tab stop
   ni lo lee el lector de pantalla dos veces.
   ============================================================================ */

(function(){
  'use strict';

  // A partir de cuantas opciones la lista se abre con buscador. 20 deja sin el a
  // los filtros de Mes, Campania, Estadio y Cultivo —que se leen de un vistazo— y
  // se lo da a Lote, Insumo, Servicio, Maquina y Tercero.
  var CON_BUSCADOR = 20;
  // Cuanto espera el tecleo antes de empezar una palabra nueva. Es el mismo
  // criterio del select nativo de Windows.
  var PAUSA_TECLEO = 700;

  // La lista se abre en la CAPA SUPERIOR del navegador cuando hay soporte de
  // popover. No es un lujo: posicionada a la vieja usanza la recortaba el
  // overflow:hidden de <section class="hero"> —en el Resumen la lista de Campania
  // se cortaba a la mitad— y el texto del hero se le pintaba encima, porque
  // .gfilter abre su propio contexto de apilado con z-index:1 y adentro de ese
  // contexto el z-index de la lista no alcanza para ganarle a un hermano posterior.
  // En la capa superior no la recorta ni la tapa nada, sin tocar el hero.
  // Sin soporte cae en position:absolute, y para ese caso estan el z-index y el
  // :has() de css/selector.css.
  var CAPA = (typeof HTMLElement !== 'undefined') && ('popover' in HTMLElement.prototype);

  var descValor = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  var abierto = null;
  // El scrollIntoView() de la opcion elegida dispara un scroll, y el listener de
  // scroll cierra la lista: sin esta bandera el desplegable se cerraria solo al
  // abrirse, cada vez que la opcion elegida no estuviera ya a la vista.
  var ignorarScroll = false;
  var tecleo = '';
  var tecleoReloj = 0;

  function norm(t){
    return String(t == null ? '' : t).toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  // ---------------------------------------------------------------- construir

  function crear(sel){
    // multiple: los dos de Control de Hectareas, que ya tienen su propio control
    // con buscador (.ha-selector, css/panel.css). hidden: lo mismo.
    if(!sel.id || sel.multiple || sel.hidden || sel.closest('.sel')) return;

    var id = sel.id;
    var caja = document.createElement('div');
    caja.className = 'sel';
    caja.setAttribute('data-sel', id);
    sel.parentNode.insertBefore(caja, sel);
    caja.appendChild(sel);

    // El <label for> apuntaba al select, que ahora esta escondido: hacer clic en
    // el rotulo no enfocaria nada. Pasa a apuntar al boton, que es lo que se ve.
    var rotulo = document.querySelector('label[for="' + CSS.escape(id) + '"]');
    if(rotulo){
      if(!rotulo.id) rotulo.id = id + '-rotulo';
      rotulo.htmlFor = id + '-boton';
    }

    var boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'sel-boton';
    boton.id = id + '-boton';
    boton.setAttribute('aria-haspopup', 'listbox');
    boton.setAttribute('aria-expanded', 'false');
    boton.setAttribute('aria-controls', id + '-lista');
    // El nombre accesible es "<rotulo>, <valor elegido>": sin el rotulo, veinte
    // botones del tablero se llamarian todos "Todos".
    if(rotulo) boton.setAttribute('aria-labelledby', rotulo.id + ' ' + boton.id);
    var texto = document.createElement('span');
    texto.className = 'sel-texto';
    var flecha = document.createElement('span');
    flecha.className = 'sel-flecha';
    flecha.setAttribute('aria-hidden', 'true');
    boton.appendChild(texto);
    boton.appendChild(flecha);

    var pop = document.createElement('div');
    pop.className = 'sel-pop';
    // manual y no auto: el cierre por clic afuera y por Escape ya los maneja este
    // archivo, y un popover auto ademas se cerraria antes de que corra lo nuestro.
    if(CAPA) pop.popover = 'manual'; else pop.hidden = true;

    var buscar = document.createElement('input');
    buscar.type = 'text';
    buscar.className = 'sel-buscar';
    buscar.placeholder = 'Buscar…';
    buscar.autocomplete = 'off';
    buscar.hidden = true;
    buscar.setAttribute('role', 'combobox');
    buscar.setAttribute('aria-expanded', 'true');
    buscar.setAttribute('aria-controls', id + '-lista');
    buscar.setAttribute('aria-autocomplete', 'list');
    buscar.setAttribute('aria-label', 'Buscar' + (rotulo ? ' en ' + rotulo.textContent.trim() : ''));

    var lista = document.createElement('ul');
    lista.className = 'sel-lista';
    lista.id = id + '-lista';
    lista.setAttribute('role', 'listbox');
    if(rotulo) lista.setAttribute('aria-labelledby', rotulo.id);

    var vacio = document.createElement('p');
    vacio.className = 'sel-vacio';
    vacio.hidden = true;
    vacio.textContent = 'Sin coincidencias';

    pop.appendChild(buscar);
    pop.appendChild(lista);
    pop.appendChild(vacio);
    caja.insertBefore(boton, sel);
    caja.insertBefore(pop, sel);

    sel.hidden = true;
    sel.setAttribute('aria-hidden', 'true');
    sel.tabIndex = -1;

    var ctx = {sel:sel, caja:caja, boton:boton, pop:pop, lista:lista, buscar:buscar,
               vacio:vacio, id:id, activo:-1, ops:[], conBuscador:null};
    sel.__sel = ctx;

    // Camino 2 del comentario de arriba: sel.value = '...' no muta el DOM.
    Object.defineProperty(sel, 'value', {
      configurable: true,
      get: function(){ return descValor.get.call(this); },
      set: function(v){ descValor.set.call(this, v); rotular(ctx); }
    });
    // Camino 1: sel.innerHTML = '<option>...'.
    new MutationObserver(function(){ sincronizar(ctx); })
      .observe(sel, {childList:true, subtree:true, characterData:true});

    boton.addEventListener('click', function(){ abierto === ctx ? cerrar(ctx) : abrir(ctx); });
    boton.addEventListener('keydown', function(e){ tecla(ctx, e); });
    buscar.addEventListener('keydown', function(e){ tecla(ctx, e); });
    buscar.addEventListener('input', function(){ pintar(ctx); marcar(ctx, 0); });
    lista.addEventListener('mousedown', function(e){
      // mousedown y no click: con click, el blur del buscador llega antes y la
      // lista ya se cerro cuando el navegador resuelve sobre que soltaste.
      var li = e.target.closest('.sel-op');
      if(!li) return;
      e.preventDefault();
      elegir(ctx, +li.dataset.i);
    });

    sincronizar(ctx);
  }

  // ---------------------------------------------------------------- sincronizar

  function rotular(ctx){
    var op = ctx.sel.selectedOptions[0];
    var t = op ? op.text : '';
    ctx.boton.querySelector('.sel-texto').textContent = t;
    // El texto trunca con ellipsis cuando no entra; el title lo completa.
    ctx.boton.title = t;
  }

  function sincronizar(ctx){
    var quiere = ctx.sel.options.length > CON_BUSCADOR;
    if(quiere !== ctx.conBuscador){
      ctx.conBuscador = quiere;
      ctx.buscar.hidden = !quiere;
      ctx.caja.classList.toggle('con-buscador', quiere);
      // Quien es el combobox cambia con la forma: ver el comentario de cabecera.
      if(quiere){
        ctx.boton.removeAttribute('role');
        ctx.boton.removeAttribute('aria-activedescendant');
      } else {
        ctx.boton.setAttribute('role', 'combobox');
      }
    }
    rotular(ctx);
    if(abierto === ctx) pintar(ctx);
  }

  function pintar(ctx){
    var filtro = norm(ctx.conBuscador ? ctx.buscar.value : '');
    var ops = ctx.sel.options;
    var frag = document.createDocumentFragment();
    ctx.ops = [];
    for(var i = 0; i < ops.length; i++){
      if(filtro && norm(ops[i].text).indexOf(filtro) === -1) continue;
      var li = document.createElement('li');
      li.className = 'sel-op';
      li.id = ctx.id + '-op' + i;
      li.dataset.i = i;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', ops[i].selected ? 'true' : 'false');
      li.textContent = ops[i].text;
      frag.appendChild(li);
      ctx.ops.push(i);
    }
    ctx.lista.replaceChildren(frag);
    ctx.vacio.hidden = ctx.ops.length > 0;
  }

  // ---------------------------------------------------------------- abrir y cerrar

  function abrir(ctx){
    if(abierto && abierto !== ctx) cerrar(abierto);
    abierto = ctx;
    ctx.buscar.value = '';
    pintar(ctx);
    if(CAPA) ctx.pop.showPopover(); else ctx.pop.hidden = false;
    ctx.caja.classList.add('abierto');
    ctx.boton.setAttribute('aria-expanded', 'true');
    // Donde entra mejor. Primero se intenta abajo, que es lo esperable; si abajo
    // quedan menos de 220px y arriba hay mas, abre hacia arriba. En cualquiera de
    // los dos casos la lista se recorta al espacio que hay, asi que nunca se va
    // del borde de la ventana: con 190 lotes eso pasaba siempre.
    var r = ctx.boton.getBoundingClientRect();
    var libreAbajo = window.innerHeight - r.bottom - 14;
    var libreArriba = r.top - 14;
    var arriba = libreAbajo < 220 && libreArriba > libreAbajo;
    ctx.caja.classList.toggle('arriba', arriba);
    // En la capa superior la lista ya no cuelga del boton: hay que ubicarla a mano,
    // en coordenadas de ventana. Se cierra al scrollear, asi que no hay que seguirla.
    if(CAPA){
      var ancho = Math.min(Math.max(r.width, 260), window.innerWidth - 24);
      ctx.pop.style.width = ancho + 'px';
      ctx.pop.style.left = Math.max(12, Math.min(r.left, window.innerWidth - ancho - 12)) + 'px';
      if(arriba){ ctx.pop.style.top = 'auto';
        ctx.pop.style.bottom = (window.innerHeight - r.top + 6) + 'px'; }
      else { ctx.pop.style.bottom = 'auto'; ctx.pop.style.top = (r.bottom + 6) + 'px'; }
    }
    var hueco = (arriba ? libreArriba : libreAbajo) - (ctx.conBuscador ? 46 : 0) - 14;
    ctx.lista.style.maxHeight = Math.max(160, Math.min(300, hueco)) + 'px';
    marcar(ctx, Math.max(0, ctx.ops.indexOf(ctx.sel.selectedIndex)));
    if(ctx.conBuscador) ctx.buscar.focus();
  }

  function cerrar(ctx, devolverFoco){
    if(CAPA){ if(ctx.pop.matches(':popover-open')) ctx.pop.hidePopover(); }
    else ctx.pop.hidden = true;
    ctx.caja.classList.remove('abierto', 'arriba');
    ctx.boton.setAttribute('aria-expanded', 'false');
    ctx.boton.removeAttribute('aria-activedescendant');
    ctx.buscar.removeAttribute('aria-activedescendant');
    if(abierto === ctx) abierto = null;
    if(devolverFoco) ctx.boton.focus();
  }

  // ---------------------------------------------------------------- elegir

  function marcar(ctx, k){
    var antes = ctx.lista.querySelector('.activa');
    if(antes) antes.classList.remove('activa');
    ctx.activo = -1;
    if(k < 0 || k >= ctx.ops.length) return;
    var li = ctx.lista.children[k];
    if(!li) return;
    ctx.activo = k;
    li.classList.add('activa');
    ignorarScroll = true;
    li.scrollIntoView({block:'nearest'});
    requestAnimationFrame(function(){
      requestAnimationFrame(function(){ ignorarScroll = false; });
    });
    (ctx.conBuscador ? ctx.buscar : ctx.boton).setAttribute('aria-activedescendant', li.id);
  }

  function elegir(ctx, i){
    var op = ctx.sel.options[i];
    if(!op) return;
    var cambio = ctx.sel.selectedIndex !== i;
    ctx.sel.selectedIndex = i;
    rotular(ctx);
    cerrar(ctx, true);
    // El change lo escucha events.js igual que cuando el select era nativo, y
    // tambien los onchange en linea del HTML (ver #ipreceta en index.html).
    if(cambio) ctx.sel.dispatchEvent(new Event('change', {bubbles:true}));
  }

  // ---------------------------------------------------------------- teclado

  function saltar(ctx, letra){
    var ahora = Date.now();
    tecleo = (ahora - tecleoReloj < PAUSA_TECLEO) ? tecleo + letra : letra;
    tecleoReloj = ahora;
    var buscado = norm(tecleo);
    // Con la lista abierta se busca entre las que estan a la vista; cerrada, entre
    // todas — ctx.ops recien existe despues del primer pintado y con la lista
    // cerrada puede estar vacio.
    var visibles = (abierto === ctx) ? ctx.ops : null;
    var n = visibles ? visibles.length : ctx.sel.options.length;
    for(var k = 0; k < n; k++){
      var i = visibles ? visibles[k] : k;
      if(norm(ctx.sel.options[i].text).indexOf(buscado) === 0){
        if(abierto === ctx) marcar(ctx, k); else elegir(ctx, i);
        return;
      }
    }
  }

  function tecla(ctx, e){
    var k = e.key;
    var esta = abierto === ctx;

    if(k === 'Escape'){
      if(!esta) return;
      // Con el buscador escrito, Escape primero limpia el filtro: cerrar de una
      // obliga a reabrir y volver a tipear.
      if(ctx.conBuscador && ctx.buscar.value){
        ctx.buscar.value = ''; pintar(ctx); marcar(ctx, 0);
      } else cerrar(ctx, true);
      e.preventDefault(); return;
    }
    if(k === 'Tab'){ if(esta) cerrar(ctx); return; }

    if(k === 'ArrowDown' || k === 'ArrowUp'){
      e.preventDefault();
      if(!esta){ abrir(ctx); return; }
      marcar(ctx, Math.min(ctx.ops.length - 1,
        Math.max(0, ctx.activo + (k === 'ArrowDown' ? 1 : -1))));
      return;
    }
    if(k === 'Home' || k === 'End'){
      if(!esta) return;
      e.preventDefault();
      marcar(ctx, k === 'Home' ? 0 : ctx.ops.length - 1);
      return;
    }
    if(k === 'Enter' || (k === ' ' && !(ctx.conBuscador && esta))){
      e.preventDefault();
      if(!esta) abrir(ctx);
      else if(ctx.activo >= 0) elegir(ctx, ctx.ops[ctx.activo]);
      else cerrar(ctx, true);
      return;
    }
    // Escribir para saltar a una opcion, como en un select nativo. Con buscador
    // no corre: ahi las letras van al campo y filtran.
    if(!ctx.conBuscador && k.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey){
      if(!esta) { saltar(ctx, k); } else { e.preventDefault(); saltar(ctx, k); }
    }
  }

  // ---------------------------------------------------------------- arranque

  document.addEventListener('mousedown', function(e){
    if(abierto && !e.target.closest('.sel')) cerrar(abierto);
  });
  document.addEventListener('focusin', function(e){
    if(abierto && !e.target.closest('.sel')) cerrar(abierto);
  });
  // La lista esta anclada al boton: si la pagina se mueve debajo, se cierra en vez
  // de quedar flotando lejos de su filtro. No cuentan ni el scroll de la propia
  // lista ni el que provoca al abrirse (ver ignorarScroll).
  window.addEventListener('resize', function(){ if(abierto) cerrar(abierto); });
  window.addEventListener('scroll', function(e){
    if(!abierto || ignorarScroll) return;
    var t = e.target;
    if(t && t.nodeType === 1 && t.closest && t.closest('.sel') === abierto.caja) return;
    cerrar(abierto);
  }, true);

  function convertirTodos(){
    document.querySelectorAll('select').forEach(crear);
  }

  if(document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', convertirTodos);
  } else convertirTodos();

  // Por si algun dia se agrega un <select> despues de la carga.
  window.convertirSelectores = convertirTodos;
})();
