// ================== CAPA DE INTERFAZ ==================
// Todo lo que es presentación pura y no toca ni un dato: tema claro/oscuro, encabezado que se
// compacta al hacer scroll, revelado de bloques al entrar en pantalla y el espejo de aria-current
// sobre la pestaña activa.
//
// Vive en su propio archivo a propósito: si algo de acá falla, el dashboard tiene que seguir
// funcionando igual. Por eso nada de esto es necesario para leer un número — el tema ya quedó
// aplicado por el script inline del <head>, y sin revelado los bloques simplemente están visibles
// desde el principio (la clase .reveal la pone este archivo, no el HTML).
//
// Script clásico con defer, como el resto del proyecto: sin módulos, sin import/export.
(function(){
  'use strict';

  var raiz = document.documentElement;

  // ---------------------------------------------------------------- tema: NO VA
  // Aca vivia un conmutador de tres estados (auto / claro / oscuro) con su preferencia en
  // localStorage. Se quito el 23/10/2026 por decision del usuario: el tablero no lleva modo
  // oscuro. El motivo esta medido: hay 136 colores literales sin tokenizar en 13 de las 16 hojas,
  // todos escritos para fondo claro, y definir el oscuro hoy dejaba unas 62 reglas ilegibles el
  // mismo dia — abrir una fila del Detalle por Servicio la dejaba en blanco sobre blanco.
  //
  // Se fue entero y no desactivado con una bandera a proposito: dejarlo escribiendo un
  // localStorage que nadie respeta es peor que no tenerlo. Si algun dia se retoma, se recupera
  // del historial, pero PRIMERO hay que tokenizar esos literales, una hoja por vez.
  // Con el se fueron tambien el boton #theme-toggle (que nunca existio en index.html), sus
  // estilos en ui.css y la regla de brillo del logo en oscuro.

  // ---------------------------------------------------------------- encabezado al hacer scroll
  // Throttle con requestAnimationFrame: el evento scroll dispara decenas de veces por segundo y
  // tocar clases en cada uno fuerza recalculos de estilo que se notan en una tabla larga.
  function vigilarScroll(){
    var top = document.querySelector('.top');
    if(!top) return;
    var pendiente = false, estaba = false;
    function evaluar(){
      pendiente = false;
      var ahora = window.scrollY > 24;
      if(ahora !== estaba){ estaba = ahora; top.classList.toggle('scrolled', ahora); }
    }
    window.addEventListener('scroll', function(){
      if(!pendiente){ pendiente = true; requestAnimationFrame(evaluar); }
    }, {passive:true});
    evaluar();
  }

  // ---------------------------------------------------------------- revelado al entrar en pantalla
  // Solo bloques de primer nivel (paneles, filas de KPI, tarjetas de problema): revelar fila por
  // fila una tabla de 300 registros sería ruido, no diseño.
  // Los elementos se observan aunque estén dentro de una pestaña oculta: el IntersectionObserver
  // los reporta recién cuando esa pestaña se muestra, que es justo el momento correcto.
  function prepararRevelado(){
    if(!('IntersectionObserver' in window)) return;
    if(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    var objetivos = document.querySelectorAll('.panel, .kpis, .gkpis, .probs, .subtabs, .gfilter');
    if(!objetivos.length) return;

    var obs = new IntersectionObserver(function(entradas){
      for(var i = 0; i < entradas.length; i++){
        if(entradas[i].isIntersecting){
          entradas[i].target.classList.add('in');
          obs.unobserve(entradas[i].target);   // se revela una sola vez, no en cada scroll
        }
      }
    }, {rootMargin:'0px 0px -8% 0px', threshold:0.02});

    for(var i = 0; i < objetivos.length; i++){
      objetivos[i].classList.add('reveal');
      obs.observe(objetivos[i]);
    }
  }

  // ---------------------------------------------------------------- aria-current en la pestaña
  // events.js es el único dueño de la clase .active (ahí vive la lógica de módulos); acá solo se
  // refleja ese estado en aria-current para los lectores de pantalla. Con MutationObserver y no
  // con un click listener propio, para no depender del orden en que se registran los handlers.
  function espejarPestanaActiva(){
    var nav = document.getElementById('tabs-nav');
    if(!nav) return;
    function sincronizar(){
      var tabs = nav.querySelectorAll('.tab');
      for(var i = 0; i < tabs.length; i++){
        if(tabs[i].classList.contains('active')) tabs[i].setAttribute('aria-current', 'page');
        else tabs[i].removeAttribute('aria-current');
      }
    }
    sincronizar();
    if(!('MutationObserver' in window)) return;
    new MutationObserver(sincronizar).observe(nav, {
      subtree:true, attributes:true, attributeFilter:['class']
    });
  }

  // ---------------------------------------------------------------- arranque
  // ---------------------------------------------------------------- badges
  // Dos cosas, las dos de presentación pura (render.js sigue siendo el único que escribe los
  // números):
  //   1. Un badge en cero no es información: se oculta. Antes todas las pestañas mostraban un "0"
  //      permanente que competía con los avisos reales.
  //   2. Control de Hectáreas y Alertas son sub-secciones de O. Trabajo, así que sus badges viven
  //      en las sub-pestañas. El del módulo (#b-ot) refleja la suma, para no perder el aviso de un
  //      vistazo cuando el módulo está cerrado.
  function vigilarBadges(){
    var bExc = document.getElementById('b-exc');
    var bAl  = document.getElementById('b-al');
    var bOt  = document.getElementById('b-ot');
    var todos = document.querySelectorAll('.badge');
    if(!todos.length) return;

    function num(el){
      var n = parseInt(String((el && el.textContent) || '0').replace(/\D/g, ''), 10);
      return isNaN(n) ? 0 : n;
    }
    function sincronizar(){
      if(bOt && bExc && bAl){
        var suma = String(num(bExc) + num(bAl));
        // Solo si cambió: escribir el mismo texto igual dispara el observer y entraría en bucle.
        if(bOt.textContent !== suma) bOt.textContent = suma;
      }
      for(var i = 0; i < todos.length; i++) todos[i].hidden = num(todos[i]) === 0;
    }
    sincronizar();
    if(!('MutationObserver' in window)) return;
    var obs = new MutationObserver(sincronizar);
    for(var j = 0; j < todos.length; j++){
      obs.observe(todos[j], {childList:true, characterData:true, subtree:true});
    }
  }

  // ---------------------------------------------------------------- aviso de novedades
  // Muestra UNA sola vez el bloque #novedades (index.html), que cuenta que cambio el tablero.
  //
  // No se confunde con el aviso de datos nuevos (vigilarDatosNuevos, js/loader.js): aquel vigila
  // el .xlsx y ofrece recargar; este habla de la herramienta y no recarga nada.
  //
  // Reglas deliberadas:
  //  - El contenido y la version viven en el HTML, no aca. Para anunciar algo nuevo se edita el
  //    data-version y la lista; este codigo no cambia.
  //  - Se muestra hasta que el usuario lo cierre. No se va solo a los cinco segundos: si el aviso
  //    aparece mientras mira otra cosa y se desvanece, el cambio no se anuncio, se escondio.
  //  - Lo cerrado se guarda en localStorage con la version en la clave, asi un anuncio futuro
  //    vuelve a aparecer aunque este haya sido cerrado.
  //  - Todo el acceso a localStorage va en try/catch: en ventana privada o con el almacenamiento
  //    bloqueado, leer o escribir TIRA. Si falla, el aviso se muestra igual — repetir un anuncio
  //    es mucho menos grave que tragarse un error y dejar el tablero a medio iniciar.
  //  - Arranca con medio segundo de retraso: el tablero entra con su propia animacion de revelado
  //    y un cartel que aparece encima en el mismo instante tapa justamente lo que se esta
  //    mostrando.
  function avisarNovedades(){
    var caja = document.getElementById('novedades');
    if(!caja) return;
    var version = caja.getAttribute('data-version') || '';
    var clave = 'novedades-vistas:' + version;
    var visto = false;
    try { visto = window.localStorage.getItem(clave) === '1'; } catch(e){ visto = false; }
    if(visto) return;
    var ok = document.getElementById('novedades-ok');
    if(ok) ok.addEventListener('click', function(){
      caja.hidden = true;
      try { window.localStorage.setItem(clave, '1'); } catch(e){}
    });
    window.setTimeout(function(){ caja.hidden = false; }, 500);
  }

  // ---------------------------------------------------------------- tablas que se deslizan
  // Una tabla ancha scrollea de costado DENTRO de su panel, para no empujar el scroll horizontal
  // de la pagina entera (tables.css, .scroll). Con el mouse eso se opera arrastrando; con el
  // teclado, no: un <div> con overflow no recibe foco, asi que las columnas de la derecha eran
  // inalcanzables sin mouse. WCAG 2.1.1 pide que todo lo operable lo sea por teclado.
  //
  // Se marca como region enfocable SOLO cuando de verdad hay algo que correr (scrollWidth >
  // clientWidth). Poner tabindex en los 22 contenedores del tablero agregaria 22 paradas de
  // tabulacion vacias, que es el problema opuesto. Por eso se reevalua cada vez que la tabla
  // cambia de tamanio — al llegar los datos, al filtrar, al rotar el telefono.
  //
  // El nombre sale del <h3> del panel, sin la pildora del subtitulo: "Consumo", "Ingresos",
  // "Lotes con Exceso de Superficie…". Un lector de pantalla anuncia "region, Consumo".
  function marcarTablasDeslizables(){
    var cajas = document.querySelectorAll('.scroll');
    if(!cajas.length) return;

    function nombre(caja){
      var panel = caja.closest ? caja.closest('.panel') : null;
      var h3 = panel ? panel.querySelector('h3') : null;
      if(!h3) return 'Tabla de datos';
      // Solo los nodos de TEXTO del h3: asi quedan afuera la pildora del subtitulo y el boton de
      // informe, que no son parte del nombre de la tabla.
      var txt = '';
      for(var i = 0; i < h3.childNodes.length; i++){
        var n = h3.childNodes[i];
        if(n.nodeType === 3) txt += n.nodeValue;
      }
      txt = txt.replace(/\s+/g, ' ').trim();
      return txt || 'Tabla de datos';
    }

    function evaluarCaja(caja){
      if(caja.scrollWidth > caja.clientWidth + 1){
        if(caja.getAttribute('tabindex') === '0') return;
        caja.setAttribute('tabindex', '0');
        caja.setAttribute('role', 'region');
        caja.setAttribute('aria-label', nombre(caja));
      } else if(caja.hasAttribute('tabindex')){
        caja.removeAttribute('tabindex');
        caja.removeAttribute('role');
        caja.removeAttribute('aria-label');
      }
    }

    var obs = ('ResizeObserver' in window) ? new ResizeObserver(function(entradas){
      for(var i = 0; i < entradas.length; i++) evaluarCaja(entradas[i].target);
    }) : null;

    for(var i = 0; i < cajas.length; i++){
      evaluarCaja(cajas[i]);
      if(obs) obs.observe(cajas[i]);
    }
    // El ResizeObserver no se dispara si la tabla cambia de ancho porque cambio el de la ventana
    // sin cambiar el del contenedor; el listener cubre ese caso y el de rotar el telefono.
    window.addEventListener('resize', function(){
      for(var j = 0; j < cajas.length; j++) evaluarCaja(cajas[j]);
    });
  }

  function iniciar(){
    vigilarScroll();
    prepararRevelado();
    espejarPestanaActiva();
    vigilarBadges();
    avisarNovedades();
    marcarTablasDeslizables();
  }

  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
