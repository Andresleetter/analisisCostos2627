/* ============================================================================
   PERÍODO DE COMBUSTIBLE · js/periodo.js
   ============================================================================
   El filtro de Mes de Combustible dejaba mirar UN mes o toda la campaña, y nada
   en el medio: ni "de enero a noviembre" ni un rango de días. Acá pasa a ser un
   rango de FECHAS, con dos formas de decirlo en el mismo desplegable:

     - una grilla de doce meses: clic en el mes inicial y después en el final,
       que es la forma rápida y la que se usa casi siempre;
     - dos campos de fecha, para el corte exacto que la grilla no puede expresar.

   LOS DOS <input type="date"> SON LA FUENTE DE LA VERDAD. #cfecha-desde y
   #cfecha-hasta son lo que lee render.js, y son los MISMOS dos campos que se ven
   bajo "Fechas exactas": este archivo no los duplica, los MUEVE adentro de la
   tarjeta. La grilla de meses no guarda nada propio — escribe el día 1 y el
   último día del mes en esos dos campos y listo. Así no hay dos estados que
   puedan contradecirse. Si este archivo no carga, los dos campos quedan en la
   fila de filtros y el período se elige igual, con el calendario del navegador.
   Es mejora progresiva, no un reemplazo.

   TIENE QUE CORRER ANTES QUE js/selector.js. Los dos son `defer`, así que se
   ejecutan en el orden en que están en index.html. Acá no se esconde ningún
   <select>, pero el orden importa igual: selector.js recorre el DOM buscando
   controles y conviene que la fila de filtros ya esté en su forma final.

   LA PIEL ES LA DEL SELECTOR. Botón, flecha y tarjeta flotante reusan las clases
   de css/selector.css (.sel-boton, .sel-flecha, .sel-pop) para que el control
   mida y se vea exactamente igual que los otros tres filtros de la fila. Lo único
   propio —grilla, cabecera de año y los dos campos— está en css/periodo.css. La
   caja NO lleva la clase .sel a propósito: selector.js cierra su lista al hacer
   clic fuera de un .sel, y si la compartieran los dos desplegables podrían quedar
   abiertos a la vez.
   ============================================================================ */

(function(){
  'use strict';

  // Misma decisión que en js/selector.js: con soporte de popover la tarjeta se
  // abre en la capa superior del navegador, donde no la recorta ningún
  // overflow:hidden ni la tapa ningún contexto de apilado. Sin soporte cae en
  // position:absolute y de eso se encarga css/periodo.css.
  var CAPA = (typeof HTMLElement !== 'undefined') && ('popover' in HTMLElement.prototype);
  // Rótulos propios, para no depender de que config.js haya cargado: la grilla se
  // dibuja aunque el tablero todavía no tenga datos.
  var MESES = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
  var COLUMNAS = 3;

  var abierto = null;
  // Un scroll disparado por el propio foco al abrir cerraría la tarjeta apenas se
  // abre. El foco va con preventScroll, y esta ventana es la red por si el
  // navegador scrollea igual (la barra del encabezado se recoloca al abrir).
  var abiertoEn = 0;

  // ---------------------------------------------------------------- construir

  function crear(caja){
    var inpD = document.getElementById(caja.dataset.desde || '');
    var inpH = document.getElementById(caja.dataset.hasta || '');
    if(!inpD || !inpH || caja.__per) return;

    // El <label for> apunta al primer campo, que se va adentro de la tarjeta:
    // pasa a apuntar al botón, que es lo que queda a la vista en la fila.
    var rotulo = document.querySelector('label[for="' + CSS.escape(inpD.id) + '"]');
    if(rotulo && !rotulo.id) rotulo.id = caja.id + '-rotulo';

    var boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'sel-boton';
    boton.id = caja.id + '-boton';
    boton.setAttribute('aria-haspopup', 'dialog');
    boton.setAttribute('aria-expanded', 'false');
    boton.setAttribute('aria-controls', caja.id + '-pop');
    if(rotulo){
      rotulo.htmlFor = boton.id;
      // Sin el rótulo el botón se llamaría solo "Ene a Nov 2026", sin decir de qué.
      boton.setAttribute('aria-labelledby', rotulo.id + ' ' + boton.id);
    }
    var texto = document.createElement('span');
    texto.className = 'sel-texto';
    var flecha = document.createElement('span');
    flecha.className = 'sel-flecha';
    flecha.setAttribute('aria-hidden', 'true');
    boton.appendChild(texto);
    boton.appendChild(flecha);

    var pop = document.createElement('div');
    pop.className = 'sel-pop per-pop';
    pop.id = caja.id + '-pop';
    pop.setAttribute('role', 'dialog');
    if(rotulo) pop.setAttribute('aria-labelledby', rotulo.id);
    // manual y no auto: el cierre por clic afuera y por Escape los maneja este
    // archivo, y un popover auto se cerraría antes de que corra lo nuestro.
    if(CAPA) pop.popover = 'manual'; else pop.hidden = true;

    // ---- cabecera: año y flechas ----
    var cab = document.createElement('div');
    cab.className = 'per-cab';
    var atras = flechaAnio('‹', 'Año anterior');
    var adelante = flechaAnio('›', 'Año siguiente');
    var anio = document.createElement('span');
    anio.className = 'per-anio';
    anio.setAttribute('aria-live', 'polite');
    cab.appendChild(atras); cab.appendChild(anio); cab.appendChild(adelante);

    var ayuda = document.createElement('p');
    ayuda.className = 'per-ayuda';
    var grilla = document.createElement('div');
    grilla.className = 'per-grilla';
    grilla.setAttribute('role', 'group');
    grilla.setAttribute('aria-label', 'Meses');

    // ---- fechas exactas: los dos campos que ya existían, mudados acá adentro ----
    var exacto = document.createElement('div');
    exacto.className = 'per-exacto';
    var titulo = document.createElement('p');
    titulo.className = 'per-exacto-t';
    titulo.textContent = 'Fechas exactas';
    var fila = document.createElement('div');
    fila.className = 'per-fechas';
    var a = document.createElement('span');
    a.className = 'per-a';
    a.textContent = 'a';
    exacto.appendChild(titulo);
    fila.appendChild(inpD); fila.appendChild(a); fila.appendChild(inpH);
    exacto.appendChild(fila);

    var todo = document.createElement('button');
    todo.type = 'button';
    todo.className = 'per-todo';
    todo.textContent = 'Toda la campaña';

    pop.appendChild(cab);
    pop.appendChild(ayuda);
    pop.appendChild(grilla);
    pop.appendChild(exacto);
    pop.appendChild(todo);
    caja.appendChild(boton);
    caja.appendChild(pop);

    var ctx = {caja:caja, boton:boton, texto:texto, pop:pop, anio:anio,
               atras:atras, adelante:adelante, ayuda:ayuda, grilla:grilla,
               inpD:inpD, inpH:inpH, todo:todo,
               // inicio: {y, m} del primer clic mientras se elige el rango.
               // null = no hay nada a medio elegir.
               inicio:null, verAnio:null, meses:[], foco:0};
    caja.__per = ctx;

    boton.addEventListener('click', function(){ abierto === ctx ? cerrar(ctx, true) : abrir(ctx); });
    boton.addEventListener('keydown', function(e){
      if(e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' '){ e.preventDefault(); abrir(ctx); }
    });
    atras.addEventListener('click', function(){ moverAnio(ctx, -1); });
    adelante.addEventListener('click', function(){ moverAnio(ctx, 1); });
    todo.addEventListener('click', function(){ aplicar(ctx, '', ''); });
    grilla.addEventListener('click', function(e){
      var b = e.target.closest('.per-mes');
      if(b && !b.disabled) elegir(ctx, +b.dataset.m);
    });
    // Vista previa del rango mientras se busca el segundo extremo: sin esto hay
    // que adivinar qué se va a seleccionar antes de hacer el clic.
    grilla.addEventListener('mouseover', function(e){
      var b = e.target.closest('.per-mes');
      if(ctx.inicio && b && !b.disabled) pintar(ctx, +b.dataset.m);
    });
    grilla.addEventListener('mouseleave', function(){ if(ctx.inicio) pintar(ctx); });
    grilla.addEventListener('keydown', function(e){ tecla(ctx, e); });
    pop.addEventListener('keydown', function(e){
      if(e.key === 'Escape'){ e.preventDefault(); cerrar(ctx, true); }
    });
    // Los dos campos de fecha son la fuente: cuando se los edita a mano, acá solo
    // se vuelve a rotular y a pintar la grilla. Quien redibuja el módulo es el
    // listener de js/events.js sobre estos mismos dos campos.
    [inpD, inpH].forEach(function(i){
      i.addEventListener('change', function(){
        ctx.inicio = null;
        ctx.verAnio = anioDe(ctx) || ctx.verAnio;
        construir(ctx);
        rotular(ctx);
      });
    });

    construir(ctx);
    rotular(ctx);
  }

  function flechaAnio(glifo, etiqueta){
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'per-anio-nav';
    b.textContent = glifo;
    b.setAttribute('aria-label', etiqueta);
    return b;
  }

  // ---------------------------------------------------------------- datos

  // Años con movimientos de gasoil. Sale del modelo; vacío mientras el tablero
  // todavía no cargó, y ahí se cae al año en curso para tener algo que dibujar.
  function anios(){
    var a = (typeof D !== 'undefined' && D && D.combustible_anios) || [];
    return a.length ? a : [new Date().getFullYear()];
  }
  // Meses con movimientos, por año: 'YYYY-MM'. Los que no están se dibujan
  // apagados en vez de desaparecer.
  function hayMes(y, m){
    var p = (typeof D !== 'undefined' && D && D.combustible_periodos) || null;
    if(!p) return true;
    return p.indexOf(y + '-' + ('0' + m).slice(-2)) !== -1;
  }
  // Año que corresponde mostrar: el del extremo que ya esté elegido.
  function anioDe(ctx){
    var f = fechaDeInput(ctx.inpD.value) || fechaDeInput(ctx.inpH.value);
    return f ? f.getFullYear() : null;
  }

  // ---------------------------------------------------------------- pintar

  function construir(ctx){
    var ys = anios();
    if(ctx.verAnio == null) ctx.verAnio = anioDe(ctx) || ys[ys.length - 1];
    ctx.anio.textContent = ctx.verAnio;
    ctx.atras.disabled = ctx.verAnio <= ys[0];
    ctx.adelante.disabled = ctx.verAnio >= ys[ys.length - 1];
    // Con un solo año no hay nada que navegar: las flechas quedan apagadas y la
    // cabecera es solo el año, que es la información que importa.
    var frag = document.createDocumentFragment();
    ctx.meses = [];
    for(var m = 1; m <= 12; m++){
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'per-mes';
      b.dataset.m = m;
      b.textContent = MESES[m - 1];
      b.tabIndex = -1;
      if(!hayMes(ctx.verAnio, m)){ b.disabled = true; b.title = 'Sin movimientos de gasoil'; }
      frag.appendChild(b);
      ctx.meses.push(b);
    }
    ctx.grilla.replaceChildren(frag);
    pintar(ctx);
  }

  // vista: mes sobre el que está el puntero o el foco mientras se elige el
  // segundo extremo. Sin vista se pinta lo que hay elegido de verdad.
  function pintar(ctx, vista){
    var ini = null, fin = null;   // números comparables aaaamm
    var clave = function(y, m){ return y * 100 + m; };
    if(ctx.inicio){
      var a = clave(ctx.inicio.y, ctx.inicio.m);
      var b = vista != null ? clave(ctx.verAnio, vista) : a;
      ini = Math.min(a, b); fin = Math.max(a, b);
    } else {
      var fd = fechaDeInput(ctx.inpD.value), fh = fechaDeInput(ctx.inpH.value);
      if(fd) ini = clave(fd.getFullYear(), fd.getMonth() + 1);
      if(fh) fin = clave(fh.getFullYear(), fh.getMonth() + 1);
      // Con un solo extremo cargado el rango sigue abierto de ese lado: se pinta
      // hasta el borde de la grilla para que se vea que no termina acá.
      if(ini == null && fin != null) ini = -Infinity;
      if(fin == null && ini != null) fin = Infinity;
    }
    ctx.meses.forEach(function(el){
      var k = clave(ctx.verAnio, +el.dataset.m);
      var dentro = ini != null && k >= ini && k <= fin;
      el.classList.toggle('dentro', dentro);
      el.classList.toggle('punta', dentro && (k === ini || k === fin));
      el.setAttribute('aria-pressed', dentro ? 'true' : 'false');
    });
    ctx.ayuda.textContent = ctx.inicio
      ? 'Ahora el mes final. El mismo mes otra vez = solo ese mes.'
      : 'Elegí el mes inicial y después el final.';
    ctx.todo.classList.toggle('activo', !ctx.inicio && ini == null);
  }

  function rotular(ctx){
    var t = (typeof rotuloPeriodo === 'function') ? rotuloPeriodo(ctx.inpD, ctx.inpH) : '';
    ctx.texto.textContent = t;
    ctx.boton.title = t;
  }

  // ---------------------------------------------------------------- elegir

  function moverAnio(ctx, paso){
    ctx.verAnio += paso;
    construir(ctx);
    mover(ctx, ctx.foco, true);
  }

  // La grilla no guarda nada: traduce el par de meses a las dos fechas y las
  // escribe en los campos, que son la única fuente. Mes inicial -> día 1; mes
  // final -> último día de ese mes (día 0 del siguiente, que es como se pide el
  // último día sin tabla de meses ni años bisiestos).
  function elegir(ctx, m){
    if(!ctx.inicio){ ctx.inicio = {y:ctx.verAnio, m:m}; pintar(ctx); return; }
    var a = ctx.inicio, b = {y:ctx.verAnio, m:m};
    if(a.y * 100 + a.m > b.y * 100 + b.m){ var t = a; a = b; b = t; }
    aplicar(ctx, isoFecha(new Date(a.y, a.m - 1, 1)), isoFecha(new Date(b.y, b.m, 0)));
  }

  function aplicar(ctx, d, h){
    var cambio = ctx.inpD.value !== d || ctx.inpH.value !== h;
    ctx.inpD.value = d;
    ctx.inpH.value = h;
    ctx.inicio = null;
    rotular(ctx);
    cerrar(ctx, true);
    // UN solo change, sobre el segundo campo: los dos tienen el mismo listener en
    // js/events.js y con dos eventos el módulo se dibujaría dos veces.
    if(cambio) ctx.inpH.dispatchEvent(new Event('change', {bubbles:true}));
  }

  // ---------------------------------------------------------------- abrir y cerrar

  function abrir(ctx){
    if(abierto && abierto !== ctx) cerrar(abierto);
    abierto = ctx;
    abiertoEn = Date.now();
    ctx.inicio = null;
    ctx.verAnio = anioDe(ctx) || ctx.verAnio;
    construir(ctx);
    if(CAPA) ctx.pop.showPopover(); else ctx.pop.hidden = false;
    ctx.caja.classList.add('abierto');
    ctx.boton.setAttribute('aria-expanded', 'true');
    // Dónde entra mejor: primero abajo, que es lo esperable; si abajo quedan menos
    // de 330px y arriba hay más, abre hacia arriba. Mismo criterio que la lista de
    // js/selector.js, con el alto de esta tarjeta en vez del de la lista.
    var r = ctx.boton.getBoundingClientRect();
    var libreAbajo = window.innerHeight - r.bottom - 14;
    var libreArriba = r.top - 14;
    var arriba = libreAbajo < 330 && libreArriba > libreAbajo;
    ctx.caja.classList.toggle('arriba', arriba);
    // En la capa superior la tarjeta ya no cuelga del botón: hay que ubicarla a
    // mano, en coordenadas de ventana. Se cierra al scrollear, así que no hay que
    // seguirla.
    if(CAPA){
      var ancho = Math.min(Math.max(r.width, 276), window.innerWidth - 24);
      ctx.pop.style.width = ancho + 'px';
      ctx.pop.style.left = Math.max(12, Math.min(r.left, window.innerWidth - ancho - 12)) + 'px';
      if(arriba){ ctx.pop.style.top = 'auto';
        ctx.pop.style.bottom = (window.innerHeight - r.top + 6) + 'px'; }
      else { ctx.pop.style.bottom = 'auto'; ctx.pop.style.top = (r.bottom + 6) + 'px'; }
    }
    // El foco entra en el mes inicial del rango vigente, o en el primero con datos.
    var inicial = 0;
    var fd = fechaDeInput(ctx.inpD.value);
    if(fd && fd.getFullYear() === ctx.verAnio) inicial = fd.getMonth();
    else {
      inicial = ctx.meses.findIndex(function(b){ return !b.disabled; });
      if(inicial < 0) inicial = 0;
    }
    mover(ctx, inicial);
  }

  function cerrar(ctx, devolverFoco){
    if(CAPA){ if(ctx.pop.matches(':popover-open')) ctx.pop.hidePopover(); }
    else ctx.pop.hidden = true;
    ctx.caja.classList.remove('abierto', 'arriba');
    ctx.boton.setAttribute('aria-expanded', 'false');
    ctx.inicio = null;
    if(abierto === ctx) abierto = null;
    if(devolverFoco) ctx.boton.focus();
  }

  // ---------------------------------------------------------------- teclado

  // Tabindex rodante: un solo mes es tab stop y las flechas mueven el foco, que es
  // lo que se espera de una grilla. Desde el último mes, Tab sigue a los campos de
  // fecha y de ahí a "Toda la campaña". Las flechas NO saltean los meses apagados:
  // el foco pasa por ellos y se ve que están apagados.
  function mover(ctx, k, sinFoco){
    if(k < 0 || k >= ctx.meses.length) return;
    ctx.meses.forEach(function(b, i){ b.tabIndex = i === k ? 0 : -1; });
    ctx.foco = k;
    // preventScroll: sin esto el navegador desplaza la página para traer el botón
    // a la vista, y ese scroll cierra la tarjeta que se acaba de abrir.
    if(!sinFoco) ctx.meses[k].focus({preventScroll:true});
    if(ctx.inicio) pintar(ctx, k + 1);
  }

  function tecla(ctx, e){
    var k = e.key, i = ctx.foco, n = ctx.meses.length;
    if(k === 'ArrowRight') i = Math.min(n - 1, i + 1);
    else if(k === 'ArrowLeft') i = Math.max(0, i - 1);
    else if(k === 'ArrowDown') i = Math.min(n - 1, i + COLUMNAS);
    else if(k === 'ArrowUp') i = Math.max(0, i - COLUMNAS);
    else if(k === 'Home') i = 0;
    else if(k === 'End') i = n - 1;
    else if(k === 'PageUp'){ e.preventDefault(); if(!ctx.atras.disabled) moverAnio(ctx, -1); return; }
    else if(k === 'PageDown'){ e.preventDefault(); if(!ctx.adelante.disabled) moverAnio(ctx, 1); return; }
    else return;
    e.preventDefault();
    mover(ctx, i);
  }

  // ---------------------------------------------------------------- arranque

  document.addEventListener('mousedown', function(e){
    if(abierto && !e.target.closest('.per')) cerrar(abierto);
  });
  document.addEventListener('focusin', function(e){
    if(abierto && !e.target.closest('.per')) cerrar(abierto);
  });
  // La tarjeta está anclada al botón: si la página se mueve debajo, se cierra en
  // vez de quedar flotando lejos de su filtro. No cuenta el scroll de adentro de
  // la propia tarjeta ni el que pueda provocar el foco al abrirla.
  window.addEventListener('resize', function(){ if(abierto) cerrar(abierto); });
  window.addEventListener('scroll', function(e){
    if(!abierto || Date.now() - abiertoEn < 400) return;
    var t = e.target;
    if(t && t.nodeType === 1 && t.closest && t.closest('.per') === abierto.caja) return;
    cerrar(abierto);
  }, true);

  function convertirTodos(){ document.querySelectorAll('.per').forEach(crear); }

  if(document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', convertirTodos);
  } else convertirTodos();
})();
