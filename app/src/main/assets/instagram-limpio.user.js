// ==UserScript==
// @name         Instagram limpio
// @description  Saca Reels, Explorar, sugeridos, publicidad (también en historias) y promos de Threads; feed cronológico que se corta al terminar lo nuevo.
// @version      1.7
// @match        https://www.instagram.com/*
// @run-at       document-start
// @inject-into  content
// @noframes
// @grant        none
// @namespace    facundocoppa/limpio
// @downloadURL  https://raw.githubusercontent.com/facundocoppa/limpio-android/main/app/src/main/assets/instagram-limpio.user.js
// @updateURL    https://raw.githubusercontent.com/facundocoppa/limpio-android/main/app/src/main/assets/instagram-limpio.user.js
// ==/UserScript==

(function () {
  'use strict';

  // Una sola copia por página: si quedó otra instalada, esta no hace nada
  if (!document.dispatchEvent(new CustomEvent('ig-limpio-hay-otro', { cancelable: true }))) return;
  document.addEventListener('ig-limpio-hay-otro', (e) => e.preventDefault());

  // ---------- Ajustes ----------
  const ESPERA_SEG = 30;   // segundos de espera antes de poder desactivar
  const PAUSA_MIN = 10;    // minutos que queda desactivado
  const CLAVE_PAUSA = 'igLimpioPausaHasta';
  const ATTR = 'data-ig-limpio';
  const FEED_CRONOLOGICO = false; // true: el inicio abre la vista "Siguiendo" (sin historias), en orden y sin algoritmo
  const DIAS_FEED = 3;           // el feed se corta en los posts de más de 3 días (0 = no cortar)

  // Bloques que promocionan Threads
  const MARCAS_THREADS = [
    'threads', 'publicaciones de threads', 'mas en threads', 'más en threads', 'ver en threads',
    'descubrir en threads', 'descubre threads', 'unite a threads', 'únete a threads',
    'more on threads', 'see on threads', 'join threads', 'threads posts', 'popular en threads'
  ];
  // Posts que son publicidad aunque vengan de cuentas que seguís
  const MARCAS_COLABORACION = ['colaboracion pagada', 'colaboración pagada', 'paid partnership',
    'asociacion pagada', 'asociación pagada', 'publicidad pagada'];
  // Burbujas de Notas arriba de los mensajes
  const MARCAS_NOTAS = ['tu nota', 'your note', 'deja una nota', 'dejá una nota', 'compartir una nota',
    'comparte una nota', 'compartí una nota', 'share a note', 'leave a note', 'notas', 'notes'];
  // Etiquetas de publicidad en historias
  const MARCAS_ANUNCIO_HISTORIA = ['publicidad', 'patrocinado', 'sponsored', 'anuncio', 'ad'];

  // Textos que marcan un post o bloque sugerido / publicidad (español e inglés)
  const MARCAS_SUGERIDO = [
    'sugerencias para ti', 'sugerido para ti', 'sugeridos para ti',
    'publicaciones sugeridas', 'reels sugeridos', 'te podría gustar',
    'suggested for you', 'suggested posts', 'suggested reels'
  ];
  // Estas solo cuentan si el texto es exactamente eso (no "Publicidad de mi local..." en un comentario)
  const MARCAS_PUBLICIDAD_EXACTAS = ['publicidad', 'patrocinado', 'sponsored', 'ad'];
  // Textos del aviso "ya viste todo": lo que viene después es sugerido
  const MARCAS_AL_DIA = [
    'ya viste todo', 'estás al día',
    "you're all caught up", 'you’re all caught up',
    "you've completely caught up", 'you’ve completely caught up'
  ];

  // Textos de botones y carteles que empujan a abrir la app
  const MARCAS_APP = [
    'usar app', 'usar la app', 'abrir app', 'abrir la app', 'abrir en la app',
    'obtener la app', 'descargar la app', 'ver en la app', 'instagram es mejor en la app',
    'open app', 'use app', 'use the app', 'open in app', 'open in the app',
    'get the app', 'see this post in the app', 'instagram is better in the app'
  ];

  // ---------- Banner de Safari "Abrir en la app Instagram" ----------
  // Safari lo muestra por una etiqueta meta de la página; la sacamos apenas aparece.
  function quitarMetaApp() {
    document.querySelectorAll('meta[name="apple-itunes-app"]').forEach((m) => m.remove());
  }
  new MutationObserver((muts) => {
    for (const m of muts) {
      for (const n of m.addedNodes) {
        if (n.nodeName === 'META' && n.getAttribute('name') === 'apple-itunes-app') n.remove();
      }
    }
  }).observe(document, { childList: true, subtree: true });
  quitarMetaApp();

  // ---------- Pausa ----------
  function pausaHasta() {
    try { return Number(localStorage.getItem(CLAVE_PAUSA)) || 0; } catch (e) { return 0; }
  }
  function setPausa(hasta) {
    try {
      if (hasta) localStorage.setItem(CLAVE_PAUSA, String(hasta));
      else localStorage.removeItem(CLAVE_PAUSA);
    } catch (e) { /* sin almacenamiento: la pausa no persiste */ }
  }
  function enPausa() { return pausaHasta() > Date.now(); }

  // ---------- Estilos ----------
  const estiloFiltro = document.createElement('style');
  estiloFiltro.textContent = `
    [${ATTR}="oculto"] { display: none !important; }
    a[href="/reels"], a[href^="/reels/"] { display: none !important; }
    #ig-limpio-fin { display: block !important; }
    main[data-ig-limpio-fin] [role="progressbar"],
    main[data-ig-limpio-fin] svg[aria-label*="Cargando"],
    main[data-ig-limpio-fin] svg[aria-label*="Loading"],
    main[data-ig-limpio-fin] [data-visualcompletion="loading-state"] { display: none !important; }
  `;

  const estiloUI = document.createElement('style');
  estiloUI.textContent = `
    [${ATTR}="promo"], [${ATTR}="contador"] { display: none !important; }
    #ig-limpio-fin {
      display: none; text-align: center; padding: 28px 16px 40px; color: #8e8e8e;
      font: 600 14px -apple-system, system-ui, sans-serif;
    }
    #ig-limpio-boton {
      position: fixed; right: 10px;
      bottom: calc(env(safe-area-inset-bottom, 0px) + 64px);
      z-index: 2147483646;
      font: 600 12px -apple-system, system-ui, sans-serif;
      padding: 6px 10px; border: none; border-radius: 14px;
      background: rgba(0,0,0,.55); color: #fff; opacity: .8;
    }
    #ig-limpio-boton.pausado { background: #c0392b; opacity: 1; }
    #ig-limpio-modal {
      position: fixed; inset: 0; z-index: 2147483647;
      background: rgba(0,0,0,.6);
      display: flex; align-items: center; justify-content: center;
      font-family: -apple-system, system-ui, sans-serif;
    }
    #ig-limpio-modal .caja {
      width: min(320px, 85vw); padding: 20px; border-radius: 12px;
      background: #fff; color: #000; text-align: center;
    }
    #ig-limpio-modal .titulo { font-weight: 600; font-size: 16px; margin: 0 0 8px; }
    #ig-limpio-modal .cuenta { font-size: 14px; margin: 0 0 16px; }
    #ig-limpio-modal .acciones { display: flex; gap: 10px; }
    #ig-limpio-modal button {
      flex: 1; padding: 10px; border-radius: 8px; border: none;
      font: 600 14px -apple-system, system-ui, sans-serif;
    }
    #ig-limpio-modal .cancelar { background: #0095f6; color: #fff; }
    #ig-limpio-modal .confirmar { background: #eee; color: #000; }
    #ig-limpio-modal .confirmar:disabled { opacity: .4; }
    @media (prefers-color-scheme: dark) {
      #ig-limpio-modal .caja { background: #262626; color: #fff; }
      #ig-limpio-modal .confirmar { background: #363636; color: #fff; }
    }
  `;

  function montarEstilos() {
    const raiz = document.head || document.documentElement;
    if (!raiz) return;
    if (!estiloFiltro.isConnected) raiz.appendChild(estiloFiltro);
    if (!estiloUI.isConnected) raiz.appendChild(estiloUI);
  }

  // ---------- Rutas bloqueadas ----------
  function esExplorar(p) { return p === '/explore' || p === '/explore/'; }
  function esReels(p) { return p === '/reels' || p.startsWith('/reels/'); }

  // Inicio en orden cronológico (solo cuentas que seguís). Si Instagram no respeta la vista,
  // se deja de insistir en esta sesión para no recargar en bucle.
  const INICIO_CRONOLOGICO = '/?variant=following';
  function quiereCronologico(p, search) {
    if (!FEED_CRONOLOGICO || p !== '/' || /variant=following/.test(search)) return false;
    try {
      if (sessionStorage.getItem('igLimpioCronoFalla')) return false;
      const ultimo = Number(sessionStorage.getItem('igLimpioCronoRedir')) || 0;
      if (Date.now() - ultimo < 15000) { sessionStorage.setItem('igLimpioCronoFalla', '1'); return false; }
      sessionStorage.setItem('igLimpioCronoRedir', String(Date.now()));
    } catch (_) { return false; }
    return true;
  }

  function revisarRuta() {
    if (enPausa()) return;
    const p = location.pathname;
    if (esExplorar(p)) location.replace('/explore/search/');
    else if (esReels(p)) location.replace(FEED_CRONOLOGICO ? INICIO_CRONOLOGICO : '/');
    else if (quiereCronologico(p, location.search)) location.replace(INICIO_CRONOLOGICO);
  }

  // La lupa lleva a Explorar: la mandamos directo a la búsqueda
  document.addEventListener('click', (e) => {
    if (enPausa()) return;
    const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    let url;
    try { url = new URL(a.getAttribute('href'), location.href); } catch (_) { return; }
    if (url.hostname !== location.hostname) return;
    if (esExplorar(url.pathname)) {
      e.preventDefault(); e.stopPropagation();
      location.assign('/explore/search/');
    } else if (esReels(url.pathname)) {
      e.preventDefault(); e.stopPropagation();
    } else if (quiereCronologico(url.pathname, url.search)) {
      e.preventDefault(); e.stopPropagation();
      location.assign(INICIO_CRONOLOGICO);
    }
  }, true);

  // ---------- Limpieza del feed ----------
  function coincide(t, lista) {
    return lista.some((m) => t === m || t.startsWith(m));
  }

  function recorrerTextosCortos(raiz, cb) {
    const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const t = n.nodeValue.trim().toLowerCase();
      if (t && t.length <= 60 && cb(t, n) === false) return;
    }
  }

  function ocultar(el) {
    if (el && el.getAttribute(ATTR) !== 'oculto') el.setAttribute(ATTR, 'oculto');
  }

  // Sube desde un título de "sugerencias" hasta el bloque que lo contiene,
  // sin llegar a un contenedor que tenga posts adentro.
  function ocultarBloque(el, main) {
    let actual = el;
    for (let i = 0; i < 12; i++) {
      const padre = actual.parentElement;
      if (!padre || padre === main || padre === document.body) return;
      if (padre.querySelector('article')) { ocultar(actual); return; }
      actual = padre;
    }
  }

  function limpiarFeed() {
    if (enPausa() || location.pathname !== '/') return;
    const main = document.querySelector('main');
    if (!main) return;
    const articulos = Array.from(main.querySelectorAll('article'));
    if (!articulos.length) return;

    // 1. Posts sugeridos y publicidad
    for (const art of articulos) {
      if (art.getAttribute(ATTR) === 'oculto') continue;
      recorrerTextosCortos(art, (t) => {
        if (coincide(t, MARCAS_SUGERIDO) || MARCAS_PUBLICIDAD_EXACTAS.includes(t)) { ocultar(art); return false; }
      });
    }

    // 2. Bloques de sugerencias fuera de los posts y aviso de "ya viste todo"
    let marcaAlDia = null;
    recorrerTextosCortos(main, (t, nodo) => {
      const el = nodo.parentElement;
      if (!el || el.closest('article')) return;
      if (!marcaAlDia && coincide(t, MARCAS_AL_DIA)) { marcaAlDia = el; return; }
      if (coincide(t, MARCAS_SUGERIDO) || MARCAS_THREADS.includes(t)) ocultarBloque(el, main);
    });

    // 3. Todo lo que aparece después de "ya viste todo" es contenido sugerido
    let cortado = false;
    if (marcaAlDia) {
      cortado = true;
      for (const art of articulos) {
        if (marcaAlDia.compareDocumentPosition(art) & Node.DOCUMENT_POSITION_FOLLOWING) ocultar(art);
      }
    }

    // 4. Cortar el feed en los posts más viejos que DIAS_FEED
    if (DIAS_FEED > 0) {
      const limite = Date.now() - DIAS_FEED * 24 * 3600 * 1000;
      for (const art of articulos) {
        const t = art.querySelector('time[datetime]');
        const fecha = t ? Date.parse(t.getAttribute('datetime')) : NaN;
        if (Number.isFinite(fecha) && fecha < limite) { ocultar(art); cortado = true; }
      }
    }
    if (cortado) ponerFinDelFeed(main, articulos);
  }

  // Cartel de fin del feed, después del último post visible
  function ponerFinDelFeed(main, articulos) {
    let cartel = document.getElementById('ig-limpio-fin');
    if (!cartel) {
      cartel = document.createElement('div');
      cartel.id = 'ig-limpio-fin';
      cartel.textContent = DIAS_FEED > 0
        ? `Ya viste todo lo de los últimos ${DIAS_FEED} días.`
        : 'Ya viste todo.';
    }
    const visibles = articulos.filter((a) => a.getAttribute(ATTR) !== 'oculto');
    const ancla = visibles.length ? visibles[visibles.length - 1] : articulos[0];
    if (!ancla || !ancla.parentElement) return;
    if (visibles.length) {
      if (ancla.nextSibling !== cartel) ancla.parentElement.insertBefore(cartel, ancla.nextSibling);
    } else if (ancla.previousSibling !== cartel) {
      ancla.parentElement.insertBefore(cartel, ancla);
    }
    main.setAttribute('data-ig-limpio-fin', '');
  }

  // ---------- Avisos para abrir la app (siempre activo, aun con el filtro apagado) ----------
  const SELECTOR_NAV = 'a[href="/"], a[href="/explore/"], a[href="/direct/inbox/"]';

  function marcarPromo(el) {
    if (el && el.getAttribute(ATTR) !== 'promo') el.setAttribute(ATTR, 'promo');
  }

  function esFlotante(el) {
    const pos = getComputedStyle(el).position;
    return pos === 'fixed' || pos === 'sticky';
  }

  // Esconde el cartel entero que contiene el aviso, sin tocar nunca la barra de navegación.
  function ocultarPromo(el) {
    if (!el || el.closest('#ig-limpio-modal, #ig-limpio-boton')) return;
    const clickeable = el.closest('a, button, [role="button"]') || el;
    let actual = el;
    let ultimoSinNav = el;
    for (let i = 0; i < 12; i++) {
      if (!actual || actual === document.body || actual === document.documentElement) break;
      const tieneNav = !!actual.querySelector(SELECTOR_NAV);
      if (tieneNav) {
        // El aviso está dentro de la barra fija de abajo: esconder solo su parte
        if (esFlotante(actual)) { marcarPromo(ultimoSinNav); return; }
        break;
      }
      if (actual.getAttribute('role') === 'dialog' || esFlotante(actual)) { marcarPromo(actual); return; }
      ultimoSinNav = actual;
      actual = actual.parentElement;
    }
    marcarPromo(clickeable);
  }

  function limpiarPromos() {
    if (!document.body) return;
    quitarMetaApp();
    document.querySelectorAll('a[href*="apps.apple.com"], a[href*="itunes.apple.com"], a[href^="instagram://"]')
      .forEach((a) => { if (a.getAttribute(ATTR) !== 'promo') ocultarPromo(a); });
    // Promos de Threads: links a Threads y carteles que lo promocionan
    document.querySelectorAll('a[href*="threads.net"], a[href*="threads.com"]')
      .forEach((a) => { if (a.getAttribute(ATTR) !== 'promo') ocultarPromo(a); });
    recorrerTextosCortos(document.body, (t, nodo) => {
      const el = nodo.parentElement;
      if (!el || el.closest(`[${ATTR}="promo"]`)) return;
      if (coincide(t, MARCAS_APP)) ocultarPromo(el);
      else if (t !== 'threads' && MARCAS_THREADS.includes(t) && !el.closest('article')) ocultarPromo(el);
    });
    ocultarContadorNotificaciones();
    saltarPublicidadHistorias();
    ocultarNotas();
  }

  // ---------- Colaboraciones pagas ----------
  function limpiarColaboraciones() {
    if (enPausa()) return;
    for (const art of document.querySelectorAll('article')) {
      if (art.getAttribute(ATTR) === 'oculto') continue;
      recorrerTextosCortos(art, (t) => {
        if (MARCAS_COLABORACION.some((m) => t === m || t.startsWith(m + ' '))) { ocultar(art); return false; }
      });
    }
  }

  // ---------- Notas (burbujas arriba de los mensajes) ----------
  // Se esconde el bloque más grande que siga siendo una franja (menos de 220 px de alto)
  // y que no tenga adentro ninguna conversación.
  function ocultarNotas() {
    if (!/^\/direct\//.test(location.pathname)) return;
    recorrerTextosCortos(document.body, (t, nodo) => {
      if (!MARCAS_NOTAS.includes(t)) return;
      const el = nodo.parentElement;
      if (!el || el.closest(`[${ATTR}="promo"], #ig-limpio-modal, #ig-limpio-boton`)) return;
      let actual = el;
      for (let i = 0; i < 12; i++) {
        const p = actual.parentElement;
        if (!p || p === document.body || p.matches('main, nav, [role="main"]')) break;
        if (p.querySelector('a[href^="/direct/t/"]')) break;
        if (p.getBoundingClientRect().height > 220) break;
        actual = p;
      }
      if (actual !== el || el.getBoundingClientRect().height <= 220) marcarPromo(actual);
    });
  }

  // ---------- Contador de notificaciones (el de mensajes se mantiene) ----------
  function ocultarContadorNotificaciones() {
    const contenedores = new Set();
    document.querySelectorAll('a[href^="/notifications"], a[href*="/accounts/activity"]').forEach((a) => contenedores.add(a));
    document.querySelectorAll('svg[aria-label="Notificaciones"], svg[aria-label="Notifications"], svg[aria-label="Actividad"], svg[aria-label="Activity"]')
      .forEach((svg) => {
        const c = svg.closest('a, button, [role="button"], [role="link"]') || (svg.parentElement && svg.parentElement.parentElement);
        if (c) contenedores.add(c);
      });
    for (const c of contenedores) {
      if (c.closest('a[href^="/direct"]')) continue;
      for (const el of c.querySelectorAll('div, span')) {
        if (el.closest('svg') || el.querySelector('svg')) continue;
        const t = (el.textContent || '').trim();
        const fondo = getComputedStyle(el).backgroundColor;
        const esPunto = t === '' && fondo && !/rgba\(0, 0, 0, 0\)|transparent/.test(fondo);
        if (/^\d+\+?$/.test(t) || esPunto) {
          if (el.getAttribute(ATTR) !== 'contador') el.setAttribute(ATTR, 'contador');
        }
      }
    }
    const limpio = document.title.replace(/^\(\d+\+?\)\s*/, '');
    if (limpio !== document.title) document.title = limpio;
  }

  // ---------- Publicidad en historias: se saltea sola ----------
  let ultimoSalto = 0;
  function saltarPublicidadHistorias() {
    if (!/^\/stories\//.test(location.pathname) || Date.now() - ultimoSalto < 1200) return;
    let esAnuncio = false;
    recorrerTextosCortos(document.body, (t, nodo) => {
      if (MARCAS_ANUNCIO_HISTORIA.includes(t)) {
        const el = nodo.parentElement;
        // La etiqueta de anuncio está arriba, junto al nombre; un sticker en el medio no cuenta
        const r = el && el.getBoundingClientRect();
        if (el && !el.closest('#ig-limpio-modal, #ig-limpio-boton') && r && r.height > 0 && r.top < 150) {
          esAnuncio = true;
          return false;
        }
      }
    });
    if (!esAnuncio) return;
    ultimoSalto = Date.now();
    const siguiente = document.querySelector(
      '[aria-label="Siguiente"], [aria-label="Next"], button[aria-label*="iguiente"], [role="button"][aria-label*="Next"]');
    if (siguiente) siguiente.click();
  }

  // ---------- Likes y reproducciones ----------
  const RE_CONTADOR = /^[\d.,]+\s*(mil|k|m|mill|mm)?\s*(me gusta|likes?|reproducciones|visualizaciones|views|plays)$/;
  const RE_LES_GUSTA = /^(les gusta a|le gusta a|liked by|a .+ y \d.* les gusta)/;

  // Sube desde el texto hasta la línea completa de "Les gusta a..." sin tocar los botones del post
  function bloqueMetrica(el) {
    let actual = el;
    for (let i = 0; i < 4; i++) {
      const p = actual.parentElement;
      if (!p || p.matches('article, main, section[role]') ||
          p.querySelector('svg, button, [role="button"], img, video') ||
          (p.textContent || '').length > 160) break;
      actual = p;
    }
    return actual;
  }

  function limpiarMetricas() {
    if (enPausa() || !document.body) return;
    document.querySelectorAll('a[href*="/liked_by/"]').forEach((a) => ocultar(bloqueMetrica(a)));
    recorrerTextosCortos(document.body, (t, nodo) => {
      if (RE_CONTADOR.test(t) || RE_LES_GUSTA.test(t)) {
        const el = nodo.parentElement;
        if (el && !el.closest('#ig-limpio-modal, #ig-limpio-boton')) ocultar(bloqueMetrica(el));
      }
    });
  }

  // ---------- Botón y pausa con espera ----------
  let boton = null;
  let modal = null;
  let intervaloEspera = null;

  function crearBoton() {
    if (boton && boton.isConnected) return;
    if (!document.body) return;
    boton = document.createElement('button');
    boton.id = 'ig-limpio-boton';
    boton.type = 'button';
    boton.addEventListener('click', alTocarBoton);
    document.body.appendChild(boton);
    actualizarBoton();
  }

  function actualizarBoton() {
    if (!boton) return;
    if (enPausa()) {
      const min = Math.max(1, Math.ceil((pausaHasta() - Date.now()) / 60000));
      boton.textContent = `Filtro apagado · ${min} min`;
      boton.classList.add('pausado');
    } else {
      boton.textContent = 'Filtro';
      boton.classList.remove('pausado');
    }
  }

  function alTocarBoton() {
    if (enPausa()) { setPausa(0); aplicarEstado(); return; } // reactivar al instante
    abrirModal();
  }

  function cerrarModal() {
    if (intervaloEspera) { clearInterval(intervaloEspera); intervaloEspera = null; }
    if (modal) { modal.remove(); modal = null; }
  }

  function abrirModal() {
    cerrarModal();
    modal = document.createElement('div');
    modal.id = 'ig-limpio-modal';
    modal.innerHTML = `
      <div class="caja">
        <p class="titulo">Apagar el filtro por ${PAUSA_MIN} minutos</p>
        <p class="cuenta"></p>
        <div class="acciones">
          <button type="button" class="cancelar">Cancelar</button>
          <button type="button" class="confirmar" disabled>Apagar</button>
        </div>
      </div>`;
    document.body.appendChild(modal);

    const cuenta = modal.querySelector('.cuenta');
    const confirmar = modal.querySelector('.confirmar');
    modal.querySelector('.cancelar').addEventListener('click', cerrarModal);
    confirmar.addEventListener('click', () => {
      setPausa(Date.now() + PAUSA_MIN * 60000);
      cerrarModal();
      aplicarEstado();
    });

    let restante = ESPERA_SEG;
    cuenta.textContent = `Esperá ${restante} segundos.`;
    intervaloEspera = setInterval(() => {
      if (document.hidden) return; // la cuenta solo avanza con la pantalla a la vista
      restante--;
      if (restante > 0) {
        cuenta.textContent = `Esperá ${restante} segundos.`;
      } else {
        clearInterval(intervaloEspera); intervaloEspera = null;
        cuenta.textContent = '¿Seguro?';
        confirmar.disabled = false;
      }
    }, 1000);
  }

  // ---------- Estado general ----------
  let estabaEnPausa = null;

  function aplicarEstado() {
    const pausa = enPausa();
    estiloFiltro.media = pausa ? 'not all' : 'all';
    actualizarBoton();
    if (pausa !== estabaEnPausa) {
      estabaEnPausa = pausa;
      if (!pausa) { revisarRuta(); limpiarFeed(); }
    }
  }

  let programado = false;
  function programarLimpieza() {
    if (programado) return;
    programado = true;
    setTimeout(() => { programado = false; limpiarPromos(); limpiarFeed(); limpiarMetricas(); limpiarColaboraciones(); }, 250);
  }

  let ultimaUrl = '';
  function iniciar() {
    montarEstilos();
    crearBoton();
    aplicarEstado();
    new MutationObserver(programarLimpieza).observe(document.body, { childList: true, subtree: true });
    setInterval(() => {
      montarEstilos();
      crearBoton();
      if (location.href !== ultimaUrl) {
        ultimaUrl = location.href;
        revisarRuta();
        programarLimpieza();
      }
      aplicarEstado();
      saltarPublicidadHistorias();
    }, 1000);
  }

  montarEstilos();
  revisarRuta();
  if (document.body) iniciar();
  else document.addEventListener('DOMContentLoaded', iniciar);
})();
