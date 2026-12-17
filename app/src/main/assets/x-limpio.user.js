// ==UserScript==
// @name         X limpio
// @description  Saca anuncios y relleno de X, filtra por país y por respuestas de verificados pagos, muestra banderas y oculta likes y vistas.
// @version      2.30
// @match        https://x.com/*
// @match        https://twitter.com/*
// @run-at       document-start
// @inject-into  content
// @noframes
// @grant        GM.xmlHttpRequest
// @grant        GM_xmlhttpRequest
// @connect      workers.dev
// @connect      limpio-base.facundocoppa7.workers.dev
// @namespace    facundocoppa/limpio
// @downloadURL  https://raw.githubusercontent.com/facundocoppa/limpio-android/main/app/src/main/assets/x-limpio.user.js
// @updateURL    https://raw.githubusercontent.com/facundocoppa/limpio-android/main/app/src/main/assets/x-limpio.user.js
// ==/UserScript==

(function () {
  'use strict';

  // Una sola copia por página: si quedó otra instalada, esta no hace nada.
  // (Un evento del documento lo ven todas las copias, estén donde estén.)
  if (!document.dispatchEvent(new CustomEvent('x-limpio-hay-otro', { cancelable: true }))) return;
  document.addEventListener('x-limpio-hay-otro', (e) => e.preventDefault());

  // =====================================================================
  // OPCIONES: poné false en lo que quieras apagar
  // =====================================================================
  const OPCIONES = {
    miUsuario: '',                      // tu @ de X (opcional: el script lo detecta solo; ej.: 'facucoppa')
    baseCompartida: 'https://limpio-base.facundocoppa7.workers.dev',
    // Reglas "en prueba": pliegan con botón para ver en vez de ocultar, y el panel mide cuántas
    // veces tocaste "ver" o "No ocultar más". Sacá una de la lista cuando confíes en ella.
    reglasEnPrueba: ['bait', 'vague', 'alarmismo', 'videoia', 'guru'],                 // dirección de la base compartida de cuentas (la clave se carga en el panel)
    ocultarAnuncios: true,
    filtrarPorPais: true,
    excepcionCuentasQueSigo: true,      // nunca ocultar por país a quien seguís
    ocultarRespuestasVerificados: true, // tildes azules pagos que no seguís, solo si insisten:
    maxRespuestasVerificadoPorPost: 2,  // ...más de estas respuestas en un mismo post (se ocultan todas)
    conversacionesVerificadoPorDia: 4,  // ...o respondiendo en estas conversaciones distintas en 24 horas
    ocultarModulos: true,               // A quién seguir, Premium, Grok, tendencias
    mostrarBanderas: true,              // bandera del país al lado del nombre
    ocultarLikesYVistas: true,
    ocultarRespuestasCuentasNuevas: true, // respuestas de cuentas recientes que no seguís
    mesesCuentaNueva: 6,                  // cuántos meses de antigüedad cuentan como "nueva"
    ocultarMuchosCambiosDeNombre: true,   // cuentas que se cambiaron el @ muchas veces
    maxCambiosDeNombre: 10,               // solo casos extremos: 10 cambios o más...
    mesesCambioReciente: 1,               // ...y el último en el último mes
    avisoUbicacionSospechosa: true,       // ⚠️ si la bio no coincide, posible VPN o se conecta desde otro país
    ocultarSpamConGancho: true,           // "link en mi perfil", Telegram, OnlyFans, cripto...
    ocultarSinFotoDePerfil: true,         // cuentas con la foto por defecto que no seguís
    ocultarContadorNotificaciones: true,  // el de mensajes se mantiene
    ocultarPorBanderaOUbicacion: true,    // bandera o ubicación de un país bloqueado en el nombre o la bio
    ocultarEngagementBait: true,          // "RT si...", "comentá tu...", "unpopular opinion"...
    ocultarVaguePosting: true,            // "lo que se viene...", "ya saben", "👀" y cuentas señaladas como vagueposters
    plegarNotasDeLaComunidad: true,       // posts con "Los lectores añadieron contexto": plegados, tocás para ver
    ocultarInsultosViolentos: true,       // amenazas y "[grupo] de mierda", de los dos lados
    ocultarAlarmismo: true,               // "DIFUNDAN", "lo que los medios no te muestran", "se filtró"...
    ocultarImpostoresDePeriodistas: true, // mismo nombre que el periodista pero otro @
    normalizarHumo: true,                 // saca 🚨, "BREAKING:", "ÚLTIMO MOMENTO:" y baja las MAYÚSCULAS
    ocultarVideosIAGenericos: true,       // "made with Claude", "vibe coded", "one prompt"... en videos
    ocultarGrok: true,                    // respuestas que invocan a @grok y las respuestas de Grok
    ocultarRespuestasOtrosIdiomas: true,  // respuestas sin traducir en idiomas fuera de IDIOMAS_PERMITIDOS
    ocultarHilosDeGuru: true,             // "🧵 10 lecciones que aprendí...", "así gané..."
    plegarNoticiasRepetidas: true,        // EN PRUEBA: la misma noticia de varias cuentas, se pliega
    ocultarCuentasMaquina: true,          // promedio de posts por día demasiado alto para un humano
    maxPostsPorDia: 100,
    ocultarEncuestasDeNoSeguidos: true,   // encuestas de cuentas que no seguís
    resaltarCuentasQueSigo: true          // línea de color al costado de los posts de cuentas que seguís
  };

  const IDIOMAS_PERMITIDOS = ['es', 'en', 'pt', 'it'];

  // Videos genéricos hechos con IA (se buscan en posts con video)
  const VIDEO_IA = [
    /\b(made|built|created|generated|done) (with|using|in) (claude|claude code|opus|chatgpt|gpt|gemini|cursor|lovable|bolt|v0|veo|sora|kling|ai)\b/,
    /\b(hecho|hecha|creado|creada|generado|generada|armado|armada) (con|usando) (claude|claude code|opus|chatgpt|gpt|gemini|cursor|ia|ai|veo|sora|kling)\b/,
    /\bvibe ?cod(ed|ing|eado|ear)\b/, /\b(one|single|a single) prompt\b/, /\b(un solo|1|un) prompt\b/,
    /\b(built|made|hice|arme) (this|esto) in \d+ (min|mins|minutes|hours|seconds)\b/, /\ben \d+ (minutos|segundos) con (ia|claude|chatgpt|gemini)\b/,
    /\bclaude code\b/, /\bthree\.?js\b.{0,40}\b(claude|ai|ia|prompt)\b/, /\b(claude|ai|ia)\b.{0,40}\bthree\.?js\b/,
    /\b(no code|zero code|sin codigo|without writing (a single line of )?code)\b/
  ];

  // Hilos de gurú
  const HILO_GURU = [
    /\b\d+\s+(lecciones|lessons|tips|consejos|cosas|things|errores|mistakes|herramientas|tools|habitos|habits|reglas|rules|secretos|secrets|libros|books|claves|keys|prompts)\b/,
    /\b(here'?s how|asi es como|te explico como|te cuento como|aca te explico)\b/,
    /\b(how i (made|grew|went from)|como (gane|pase de|logre facturar|empece a facturar))\b/,
    /\b(steal this|robate esto|nobody (talks|is talking) about|nadie (te )?(cuenta|habla de))\b/,
    /\b(a thread|un hilo|hilo|thread)\s*(👇|🧵|:|sobre|on|about)/
  ];

  // Modo sin spoilers: se activa desde el botón "Filtro" y dura unas horas
  const SIN_SPOILERS = {
    horas: 6,
    temas: [
      { nombre: 'Gimnasia', tipo: 'futbol',
        claves: ['gimnasia', 'gelp', 'el lobo', 'lobo platense', 'tripero', 'triperos', 'mens sana'] },
      { nombre: 'Colapinto / F1', tipo: 'carrera',
        claves: ['colapinto', 'franco colapinto', 'f1', 'formula 1', 'formula uno', 'gran premio'] }
    ]
  };

  // Periodistas: nombre que muestran -> @ oficial. Si otra cuenta usa el mismo nombre, se oculta.
  // Agregá los que quieras; el nombre tiene que ser el literal (mayúsculas y tildes dan igual).
  const PERIODISTAS = {
    'Fabrizio Romano': 'FabrizioRomano',
    'David Ornstein': 'David_Ornstein',
    'Ben Jacobs': 'JacobsBen',
    'Florian Plettenberg': 'Plettigoal',
    'Matteo Moretto': 'MatteMoretto',
    'Gianluca Di Marzio': 'DiMarzio',
    'Gastón Edul': 'gastonedul',
    'César Luis Merlo': 'CLMerlo'
  };

  // Grupos que se usan en insultos de la grieta (de los dos lados)
  const GRUPOS = '(kukas?|kukis|cucas?|kirchneristas?|kirchnerdos?|peronchos?|peronistas?|libertontos?|libertarios?|' +
    'mileistas?|liberfachos?|fachos?|zurdos?|zurditos?|gorilas?|planeros?|choriplaneros?|cipayos?|mandriles?|' +
    'radichetas?|macristas?|troskos?|negros)';
  const INSULTOS_VIOLENTOS = [
    new RegExp(`\\b${GRUPOS}\\s+(de\\s+)?(mierda|hdp|hijos? de puta|basura|lacras?|escorias?)\\b`),
    new RegExp(`\\b(ratas|parasitos|basura humana|lacras|escoria|cucarachas)\\b.{0,30}\\b${GRUPOS}\\b`),
    new RegExp(`\\b${GRUPOS}\\b.{0,30}\\b(ratas|parasitos|basura humana|lacras|escoria|cucarachas)\\b`),
    /\b(hay que|habria que|ojala|deberian|tendrian que)\s+(matar|fusilar|colgar|quemar|exterminar|desaparecer|matarlos|fusilarlos|colgarlos|quemarlos)/,
    /\b(matenlos|fusilenlos|cuelguenlos|quemenlos|exterminenlos)\b/, /\bal paredon\b/, /\bparedon (para|a) /,
    /\b(que se mueran|ojala se mueran|ojala mueran|se tienen que morir)\b/, /\b(bala|balas|plomo) (a|para) (todos|esos|estos|los|las)\b/
  ];
  const ALARMISMO = [
    /\bdifund(an|ir|amos|ilo|anlo|elo)\b/, /\bque se sepa\b/, /\bcompart(an|anlo|elo) antes de que (lo )?(borren|bajen|censuren)\b/,
    /\blo que (los medios|la tele|la television|nadie) no (te |les |nos )?(muestra|muestran|dice|dicen|cuenta|cuentan)\b/,
    /\bnadie (habla|dice nada|lo dice|lo muestra)\b/, /\b(no|nunca) lo vas a ver en (la tele|los medios|tn|c5n|la nacion|clarin)\b/,
    /\b(viralicen|viralizalo|que se haga viral)\b/
  ];
  const VAGUE_POSTING = [
    /\b(lo que se viene|se viene algo|algo grande|se vienen cosas|muy pronto|en breve les cuento|despues les cuento|manana les cuento|ya les voy a contar)\b/,
    /\b(no puedo decir (nada|mas)|no digo nada|no digo mas|solo digo eso|lo dejo (por aca|por aqui|ahi)|los que saben,? saben|algunos ya saben|ya saben (quien|que|de que))\b/,
    /\b(iykyk|if you know,? you know|it'?s happening|he'?s back|big news (soon|coming)|something (big|huge) is coming|stay tuned|atentos a lo que viene|no (lo )?van a creer (lo que)?)\b/
  ];

  // Engagement bait (se busca en el texto del post, sin importar mayúsculas ni tildes)
  const ENGAGEMENT_BAIT = [
    /\b(rt|retweet|retuit|repost|like|fav|me gusta)\s+(si|if)\b/, /\b(dale|deja|dejen|tira|tiren)\s+(tu |un )?(like|rt|fav|me gusta)\b/,
    /\b(comenta|comenten|comment|drop|deja|dejen|dejame|tira|tiren)\s+(tu|tus|your|un|una|a|en los comentarios)\b/,
    /\b(etiqueta|etiqueten|arroba|tag)\s+(a\s+)?(alguien|someone|un amigo|una amiga|a friend|a tu|al que|a ese)\b/,
    /\b(unpopular opinion|opinion impopular|hot take)\b/, /\b(wrong answers only|respuestas incorrectas)\b/,
    /\bname (a|one|the best) (player|team|club|song|movie|country)\b/, /\bnombra(me|ne)? (un|una|a) (jugador|equipo|club)\b/,
    /\b(only|solo|solamente) (real|los verdaderos|los de verdad) (fans|hinchas)\b/,
    /\b(you can only (pick|choose) one|solo (podes|puedes) elegir (uno|una))\b/,
    /\b1 ?(like|rt|fav|repost) ?= ?1\b/, /\b(say something nice|decime algo lindo)\b/,
    /\b(follow|segui|seguime|sigueme)(me)? (for more|para mas)\b/, /(^|\s)quien mas\b[^?]*\?/,
    /\b(agree|de acuerdo|coincidis|coinciden)\s*\?\s*$/, /\b(yes or no|si o no)\s*\??\s*$/,
    /\bbookmark this\b/, /\b(guarda|guardate|guardalo) este (post|tweet)\b/,
    /\bthis (tweet|post) (will|is going to)\b/, /\b(quote|cita|citen) (this|esto|este post) (with|con)\b/,
    /\b(asi o mas|que opinan|what do you think)\s*\??\s*$/
  ];

  // Frases de spam (se buscan en el texto del post, sin importar mayúsculas ni tildes)
  const SPAM_CON_GANCHO = [
    /link (en|in) (mi |my )?(perfil|bio|profile)/, /check (out )?my (bio|profile|pinned)/,
    /mira(r)? mi perfil/, /\b(dm|md) me\b/, /escribime (al|por) (dm|md|privado)/, /escribeme (al|por) (dm|md|privado)/,
    /\bt\.me\//, /\btelegram\b/, /\bwhats?app\b.{0,20}\+?\d{6,}/, /\bonly ?fans\b/, /\bfansly\b/,
    /(gane|ganas|made|earn(ed)?|profit)\s*\$?\s*\d[\d.,]*\s*(k|usd|dolares|dollars)?\s*(en|in|por|per|a|al|un|una)\b/,
    /\bairdrop\b/, /\bcrypto (signals|senales)\b/, /\bsenales de trading\b/, /\binversion garantizada\b/,
    /\bguaranteed (profit|returns)\b/, /\bfree (crypto|bitcoin|btc|usdt)\b/, /\bclaim (your|now)\b/,
    /\bcontact (him|her|them) (on|via)\b/, /\b(recover|recuperar) (your |tu )?(crypto|wallet|account|cuenta)\b/
  ];

  // =====================================================================
  // AJUSTES: editá estas listas como quieras (mayúsculas y tildes dan igual)
  // =====================================================================

  // Países a ocultar, según el dato "Cuenta con sede en" / "Account based in" de X
  const PAISES_OCULTOS = [
    'India', 'Nigeria', 'Pakistan', 'Pakistán',
    'Israel', 'México',
    'Bangladesh', 'Bangladés',
    'Philippines', 'Filipinas', 'Indonesia', 'Vietnam', 'Viet Nam',
    'Kenya', 'Kenia'
  ];

  // Todo el continente africano (nombres en inglés, como los devuelve X, y en español)
  const AFRICA = [
    'Algeria', 'Argelia', 'Angola', 'Benin', 'Botswana', 'Botsuana', 'Burkina Faso', 'Burundi',
    'Cabo Verde', 'Cape Verde', 'Cameroon', 'Camerún', 'Central African Republic', 'República Centroafricana',
    'Chad', 'Comoros', 'Comoras', 'Congo', 'Republic of the Congo', 'Republic of Congo', 'República del Congo',
    'Congo - Brazzaville', 'Congo Brazzaville', 'Democratic Republic of the Congo', 'DR Congo', 'DRC',
    'Congo - Kinshasa', 'Congo Kinshasa', 'Congo (DRC)', 'República Democrática del Congo', 'RD Congo',
    'Djibouti', 'Yibuti', 'Egypt', 'Egipto', 'Equatorial Guinea', 'Guinea Ecuatorial', 'Eritrea',
    'Eswatini', 'Esuatini', 'Swaziland', 'Suazilandia', 'Ethiopia', 'Etiopía', 'Gabon', 'Gabón',
    'Gambia', 'The Gambia', 'Ghana', 'Guinea', 'Guinea-Bissau', 'Guinea Bisáu',
    "Côte d'Ivoire", 'Ivory Coast', 'Costa de Marfil', 'Kenya', 'Kenia', 'Lesotho', 'Liberia',
    'Libya', 'Libia', 'Madagascar', 'Malawi', 'Malaui', 'Mali', 'Mauritania', 'Mauritius', 'Mauricio',
    'Morocco', 'Marruecos', 'Mozambique', 'Namibia', 'Niger', 'Nigeria', 'Rwanda', 'Ruanda',
    'São Tomé and Príncipe', 'Sao Tome and Principe', 'Santo Tomé y Príncipe', 'Senegal', 'Seychelles',
    'Sierra Leone', 'Sierra Leona', 'Somalia', 'Somaliland', 'South Africa', 'Sudáfrica',
    'South Sudan', 'Sudán del Sur', 'Sudan', 'Sudán', 'Tanzania', 'Togo', 'Tunisia', 'Túnez',
    'Uganda', 'Zambia', 'Zimbabwe', 'Zimbabue', 'Western Sahara', 'Sahara Occidental',
    'Réunion', 'Reunion', 'Reunión', 'Mayotte', 'Saint Helena', 'Santa Elena'
  ];

  // Algunas cuentas muestran una región en lugar del país.
  // "South Asia" cubre India y Pakistán, pero también Bangladesh, Sri Lanka y Nepal.
  // Borrá esta lista (dejala vacía: []) si no querés ocultar por región.
  const REGIONES_OCULTAS = [
    'South Asia', 'Asia del Sur', 'Asia meridional', 'Sur de Asia',
    // Regiones de África
    'Africa', 'North Africa', 'Northern Africa', 'West Africa', 'Western Africa',
    'East Africa', 'Eastern Africa', 'Central Africa', 'Middle Africa',
    'Southern Africa', 'Sub-Saharan Africa',
    'Norte de África', 'África del Norte', 'África Occidental', 'África Oriental',
    'África Central', 'África Austral', 'Sur de África', 'África Subsahariana'
  ];

  // Etiquetas que X pone en los anuncios
  const ETIQUETAS_ANUNCIO_EXACTAS = ['ad', 'anuncio', 'promoted', 'promocionado', 'publicidad', 'patrocinado'];
  const ETIQUETAS_TENDENCIA_PROMO = ['promocionado', 'promoted', 'publicidad'];


  // Encabezados de módulos de relleno
  const TITULOS_MODULOS = [
    'a quien seguir', 'who to follow', 'quizas quieras seguir', 'puede que te guste',
    'you might like', 'suscribete a premium', 'suscribite a premium', 'subscribe to premium',
    'obten premium', 'get premium', 'que esta pasando', 'what s happening'
  ];

  // =====================================================================

  const ATTR = 'data-x-limpio';
  const CLAVE_CACHE = 'xLimpioCuentas';
  const CLAVE_CACHE_VIEJA = 'xLimpioPaises';
  const TTL_CON_PAIS = 30 * 24 * 3600 * 1000;  // un mes (la sede casi nunca cambia)
  const TTL_SIN_PAIS = 6 * 3600 * 1000;        // 6 horas
  const TTL_SIGUE = 3 * 24 * 3600 * 1000;      // tres días
  const MAX_CACHE = 5000;
  const INTERVALO_CONSULTAS = 3000;            // ms entre consultas (unas 20 por minuto)
  const CONSULTAS_POR_TANDA = 1;
  const MAX_INTENTOS = 3;

  // Token público del cliente web de X (es el mismo para todos; tu sesión es la que autoriza)
  const BEARER = 'AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';
  // X cambia estos IDs cada tanto; el script también toma los que X usa en la página
  const ABOUT_IDS = ['zs_jFPFT78rBpXv9Z3U2YQ', 'XRqGa7EeokUU5kppkh13EA', 'zUnx-DLN9dkwOkNhTLySjg', 'TzOG2twZEfhr9KmClvVVqA'];
  const PERFIL_IDS = ['Gb-d6r0vxPOADdG62OEBpQ', 'G3KGOASz96M-Qu0nwmGXNg'];

  const RUTAS_RESERVADAS = new Set(['compose', 'explore', 'home', 'i', 'login', 'logout', 'messages',
    'notifications', 'privacy', 'search', 'settings', 'signup', 'tos', 'hashtag']);

  // ---------- Utilidades ----------
  function normalizar(v) {
    return String(v || '').normalize('NFKD').replace(/[̀-ͯ]/g, '')
      .toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  // ---------- Ajustes guardados desde el panel (pisan los valores de arriba) ----------
  const CLAVE_AJUSTES = 'xLimpioAjustes';
  const OPCIONES_ORIGINALES = Object.assign({}, OPCIONES, { reglasEnPrueba: [...(OPCIONES.reglasEnPrueba || [])] });
  const PAISES_ORIGINALES = [...PAISES_OCULTOS];
  const AFRICA_ORIGINAL = [...AFRICA];
  const REGIONES_ORIGINALES = [...REGIONES_OCULTAS];
  const esRegionDeAfrica = (r) => /afric/i.test(normalizar(r));
  // Nombre de país (en inglés o español) <-> código ISO, solo con lo que trae el navegador
  const NOMBRES_REGION = (() => {
    const porNombre = new Map(), porCodigo = new Map();
    let en = null, es = null;
    try { en = new Intl.DisplayNames(['en'], { type: 'region' }); } catch (_) { /* sin Intl */ }
    try { es = new Intl.DisplayNames(['es'], { type: 'region' }); } catch (_) { /* sin Intl */ }
    for (let i = 0; i < 26; i++) {
      for (let j = 0; j < 26; j++) {
        const code = String.fromCharCode(65 + i, 65 + j);
        if (['EU', 'EZ', 'UN', 'QO', 'XA', 'XB', 'ZZ'].includes(code)) continue;
        const nombres = [];
        for (const dn of [es, en]) {
          if (!dn) continue;
          let n;
          try { n = dn.of(code); } catch (_) { continue; }
          if (n && n !== code && !/unknown|desconocid/i.test(n)) nombres.push(n);
        }
        if (!nombres.length) continue;
        porCodigo.set(code, nombres);
        for (const n of nombres) if (!porNombre.has(normalizar(n))) porNombre.set(normalizar(n), code);
      }
    }
    return { porNombre, porCodigo };
  })();
  const codigoDePais = (nombre) => NOMBRES_REGION.porNombre.get(normalizar(nombre)) || null;
  const nombreDePais = (code) => (NOMBRES_REGION.porCodigo.get(code) || [code])[0];
  function codigosDeLista(lista) {
    return [...new Set(lista.map(codigoDePais).filter(Boolean))];
  }
  let ajustes = null;
  try { ajustes = JSON.parse(localStorage.getItem(CLAVE_AJUSTES) || 'null'); } catch (_) { ajustes = null; }
  if (ajustes && typeof ajustes === 'object') {
    if (ajustes.o && typeof ajustes.o === 'object') {
      for (const [k, v] of Object.entries(ajustes.o)) {
        if (typeof OPCIONES[k] === 'boolean' && typeof v === 'boolean') OPCIONES[k] = v;
      }
    }
    if (Array.isArray(ajustes.prueba)) OPCIONES.reglasEnPrueba = ajustes.prueba.filter((x) => typeof x === 'string');
    if (Array.isArray(ajustes.paises)) {
      const codigos = new Set(ajustes.paises.filter((c) => /^[A-Z]{2}$/.test(c)));
      const nombres = [];
      for (const c of codigos) {
        nombres.push(...(NOMBRES_REGION.porCodigo.get(c) || []));
        // y las variantes que ya estaban escritas para ese país (Viet Nam, Pakistán...)
        nombres.push(...PAISES_ORIGINALES.filter((n) => codigoDePais(n) === c));
      }
      PAISES_OCULTOS.length = 0;
      PAISES_OCULTOS.push(...nombres);
    }
    if (ajustes.africa === false) {
      AFRICA.length = 0;
      const resto = REGIONES_OCULTAS.filter((r) => !esRegionDeAfrica(r));
      REGIONES_OCULTAS.length = 0;
      REGIONES_OCULTAS.push(...resto);
    }
    if (ajustes.surAsia === false) {
      const resto = REGIONES_OCULTAS.filter((r) => esRegionDeAfrica(r));
      REGIONES_OCULTAS.length = 0;
      REGIONES_OCULTAS.push(...resto);
    }
  }

  const PAISES_SET = new Set([...PAISES_OCULTOS, ...AFRICA].map(normalizar));
  const REGIONES_SET = new Set(REGIONES_OCULTAS.map(normalizar));

  function estaBloqueado(basadoEn) {
    const n = normalizar(basadoEn);
    return !!n && (PAISES_SET.has(n) || REGIONES_SET.has(n));
  }

  function handleDeHref(href) {
    if (!href) return null;
    try {
      const path = new URL(href, 'https://x.com').pathname;
      const m = path.match(/^\/([A-Za-z0-9_]{1,15})(?:\/status\/\d+)?\/?$/);
      if (!m) return null;
      const h = m[1].toLowerCase();
      return RUTAS_RESERVADAS.has(h) ? null : h;
    } catch (_) { return null; }
  }

  // ---------- Banderas: nombre de país -> código ISO -> emoji ----------
  const CODIGOS = new Map();
  const NO_PAISES = new Set(['EU', 'EZ', 'UN', 'QO', 'XA', 'XB', 'ZZ']); // uniones y códigos que no son países
  (function armarCodigos() {
    let en = null, es = null;
    try { en = new Intl.DisplayNames(['en'], { type: 'region' }); } catch (_) { /* sin Intl */ }
    try { es = new Intl.DisplayNames(['es'], { type: 'region' }); } catch (_) { /* sin Intl */ }
    const A = 65;
    for (let i = 0; i < 26; i++) {
      for (let j = 0; j < 26; j++) {
        const code = String.fromCharCode(A + i, A + j);
        for (const dn of [en, es]) {
          if (!dn) continue;
          let nombre;
          try { nombre = dn.of(code); } catch (_) { continue; }
          if (!nombre || nombre === code || /unknown|desconocid/i.test(nombre) || NO_PAISES.has(code)) continue;
          const n = normalizar(nombre);
          if (n && !CODIGOS.has(n)) CODIGOS.set(n, code);
        }
      }
    }
    const alias = {
      'united states of america': 'US', 'usa': 'US', 'us': 'US', 'uk': 'GB', 'great britain': 'GB',
      'england': 'GB', 'scotland': 'GB', 'wales': 'GB', 'turkey': 'TR', 'czech republic': 'CZ',
      'russian federation': 'RU', 'korea': 'KR', 'republic of korea': 'KR', 'ivory coast': 'CI',
      'cape verde': 'CV', 'swaziland': 'SZ', 'burma': 'MM', 'myanmar': 'MM', 'hong kong': 'HK',
      'macau': 'MO', 'macao': 'MO', 'palestine': 'PS', 'vatican city': 'VA', 'dr congo': 'CD',
      'drc': 'CD', 'democratic republic of the congo': 'CD', 'republic of the congo': 'CG',
      'viet nam': 'VN', 'the gambia': 'GM', 'uae': 'AE', 'u a e': 'AE'
    };
    for (const [k, v] of Object.entries(alias)) CODIGOS.set(normalizar(k), v);
  })();

  function banderaCodigo(code) {
    return String.fromCodePoint(...[...code].map((c) => 0x1F1E6 + c.charCodeAt(0) - 65));
  }

  function banderaDe(basadoEn) {
    const code = CODIGOS.get(normalizar(basadoEn));
    return code ? banderaCodigo(code) : '🌐'; // 🌐: región u otro dato que no es un país
  }

  // ---------- País que la cuenta dice ser (ubicación de la bio o bandera en el nombre) ----------
  const NOMBRES_AMBIGUOS = new Set(['georgia', 'jersey', 'chad', 'jordan', 'dominica', 'isle of man']);
  let LISTA_NOMBRES = null;
  function listaNombres() {
    if (!LISTA_NOMBRES) {
      LISTA_NOMBRES = [...CODIGOS.entries()]
        .filter(([n]) => n.length >= 4 && !NOMBRES_AMBIGUOS.has(n))
        .sort((a, b) => b[0].length - a[0].length);
    }
    return LISTA_NOMBRES;
  }
  const SIGLAS = { 'usa': 'US', 'eeuu': 'US', 'ee uu': 'US', 'u s a': 'US', 'uk': 'GB', 'rd': 'DO', 'cdmx': 'MX' };
  const CIUDADES_AR = ['buenos aires', 'caba', 'capital federal', 'la plata', 'rosario', 'mendoza', 'mar del plata',
    'tucuman', 'salta', 'neuquen', 'bahia blanca', 'quilmes', 'lanus', 'avellaneda', 'la matanza', 'moron',
    'san isidro', 'tigre', 'ushuaia', 'bariloche', 'posadas', 'resistencia', 'parana', 'jujuy',
    'santiago del estero', 'rio gallegos', 'comodoro rivadavia', 'conurbano', 'zona sur', 'zona oeste'];
  // Banderas que mucha gente usa en el nombre como apoyo a una causa, no como origen
  const BANDERAS_DE_APOYO = new Set(['UA', 'PS', 'IL']);

  function codigoDeBandera(texto, ignorar) {
    for (const m of String(texto || '').matchAll(/[\u{1F1E6}-\u{1F1FF}]{2}/gu)) {
      const code = [...m[0]].map((c) => String.fromCharCode(c.codePointAt(0) - 0x1F1E6 + 65)).join('');
      if (NO_PAISES.has(code) || (ignorar && ignorar.has(code))) continue;
      return code;
    }
    return null;
  }

  function paisEnTexto(texto) {
    if (!texto) return null;
    const t = ' ' + normalizar(texto) + ' ';
    for (const [n, code] of listaNombres()) {
      if (t.includes(' ' + n + ' ')) {
        if (n === 'mexico' && t.includes(' new mexico ')) continue;
        return code;
      }
    }
    for (const [k, code] of Object.entries(SIGLAS)) if (t.includes(' ' + k + ' ')) return code;
    for (const c of CIUDADES_AR) if (t.includes(' ' + c + ' ')) return 'AR';
    return codigoDeBandera(texto);
  }

  function paisDeclarado(e) {
    return paisEnTexto(e.loc) || codigoDeBandera(e.nm, BANDERAS_DE_APOYO);
  }

  // ---------- Origen declarado de un país bloqueado (bandera en el nombre, ubicación o bio) ----------
  const CODIGOS_BLOQUEADOS = new Set([...PAISES_OCULTOS, ...AFRICA]
    .map((n) => CODIGOS.get(normalizar(n))).filter(Boolean));

  function codigosDeBanderas(texto) {
    const out = [];
    for (const m of String(texto || '').matchAll(/[\u{1F1E6}-\u{1F1FF}]{2}/gu)) {
      out.push([...m[0]].map((c) => String.fromCharCode(c.codePointAt(0) - 0x1F1E6 + 65)).join(''));
    }
    return out;
  }

  // Todos los países que aparecen en un texto (nombres, siglas y banderas)
  function paisesEnTexto(texto) {
    const out = new Set(codigosDeBanderas(texto));
    if (!texto) return out;
    const t = ' ' + normalizar(texto) + ' ';
    for (const [n, code] of listaNombres()) {
      if (t.includes(' ' + n + ' ') && !(n === 'mexico' && t.includes(' new mexico '))) out.add(code);
    }
    for (const [k, code] of Object.entries(SIGLAS)) if (t.includes(' ' + k + ' ')) out.add(code);
    return out;
  }

  // X muestra los emojis como imágenes: se leen del texto alternativo
  function textoConEmojis(el) {
    if (!el) return '';
    let s = '';
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let n;
    while ((n = w.nextNode())) {
      if (n.nodeType === 3) s += n.nodeValue;
      else if (n.tagName === 'IMG' && n.alt) s += n.alt;
    }
    return s;
  }

  function origenBloqueado(article, handle) {
    if (!CODIGOS_BLOQUEADOS.size) return false;
    const enlace = linkNombre(article);
    const visible = textoConEmojis(enlace);
    for (const c of codigosDeBanderas(visible)) if (CODIGOS_BLOQUEADOS.has(c)) return true;
    const e = cache[handle] || {};
    for (const c of codigosDeBanderas(e.nm)) if (CODIGOS_BLOQUEADOS.has(c)) return true;
    for (const c of paisesEnTexto(e.loc)) if (CODIGOS_BLOQUEADOS.has(c)) return true;
    for (const c of String(e.bd || '').split(',')) if (CODIGOS_BLOQUEADOS.has(c)) return true;
    return false;
  }

  function textoDelPost(article) {
    const tt = textoEl(article);
    return tt ? textoSinTildes(tt.textContent).trim() : '';
  }

  function tieneMedios(article) {
    return !!article.querySelector('[data-testid="tweetPhoto"], [data-testid="videoPlayer"], [data-testid="card.wrapper"], ' +
      'video, img[src*="/media/"], img[src*="ext_tw_video_thumb"], img[src*="card_img"]');
  }

  // ---------- Vague posting ----------
  const RE_SOLO_EMOJIS = /^[\s\p{Extended_Pictographic}‍️.!?¿¡…]+$/u;
  const RE_LLAMAN_VAGUE = /\bvague ?post(ing|er|ers|eo|ea|eando|eador)?\b|\bvaguepost/;

  function esVague(article, handle) {
    const tt = textoEl(article);
    const crudo = tt ? textoConEmojis(tt).trim() : '';
    const t = textoSinTildes(crudo);
    if (!t) return false;
    if (t.length <= 160 && VAGUE_POSTING.some((re) => re.test(t))) return true;
    if (RE_SOLO_EMOJIS.test(crudo) && !tieneMedios(article)) return true; // "👀", "🤫"
    // Cuenta señalada como vagueposter en las respuestas: sus posts cortos sin link
    const e = cache[handle];
    if (e && e.vg && Date.now() - e.vg < 30 * 24 * 3600 * 1000 && t.length <= 120 &&
        !article.querySelector('[data-testid="card.wrapper"], img[src*="card_img"]')) return true;
    return false;
  }

  // Si en las respuestas de un post le dicen "vagueposting", se recuerda a esa cuenta 30 días
  function aprenderVague(principal) {
    if (!principal || !OPCIONES.ocultarVaguePosting) return;
    const art = principal.querySelector('article');
    const autor = art && autorDe(art);
    if (!autor || (cache[autor] && cache[autor].vg && Date.now() - cache[autor].vg < 3600 * 1000)) return;
    let senales = 0;
    for (const celda of celdasActuales) {
      if (celda === principal || !(principal.compareDocumentPosition(celda) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
      const a = articuloDe(celda);
      if (a && RE_LLAMAN_VAGUE.test(textoDelPost(a)) && ++senales >= 2) {
        guardar(autor, { vg: Date.now() });
        estado.vagueAprendidas++;
        return;
      }
    }
  }

  // ---------- Notas de la Comunidad ----------
  function tieneNota(article) {
    if (article.querySelector('[data-testid="birdwatch-pivot"], a[href*="/i/birdwatch"]')) return true;
    const w = document.createTreeWalker(article, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const t = textoSinTildes(n.nodeValue).trim();
      if (t.startsWith('los lectores anadieron contexto') || t.startsWith('los lectores agregaron contexto') ||
          t.startsWith('readers added context')) return true;
    }
    return false;
  }

  // ---------- Insultos violentos y alarmismo ----------
  function esViolento(article) {
    const t = textoDelPost(article);
    return !!t && INSULTOS_VIOLENTOS.some((re) => re.test(t));
  }

  const RE_GRITO = /\b(URGENTE|ESC[AÁ]NDALO|GRAV[IÍ]SIMO|ATENCI[OÓ]N|VERGONZOSO|VERG[UÜ]ENZA)\b/;
  function esAlarmista(article, clave) {
    const crudo = textoOriginal(article, clave);
    if (!crudo) return false;
    const t = textoSinTildes(crudo);
    if (ALARMISMO.some((re) => re.test(t))) return true;
    // Grito en mayúsculas: palabra de alarma y más de la mitad del texto en mayúsculas
    const letras = crudo.replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ]/g, '');
    const mayus = letras.replace(/[^A-ZÁÉÍÓÚÑ]/g, '').length;
    return RE_GRITO.test(crudo) && letras.length >= 30 && mayus / letras.length > 0.5;
  }

  // ---------- Impostores de periodistas ----------
  const PERIODISTAS_N = Object.entries(PERIODISTAS).map(([n, h]) => [normalizar(n), h.toLowerCase()]);
  function distancia(a, b) {
    if (Math.abs(a.length - b.length) > 1) return 2;
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
    }
    return d[a.length][b.length];
  }
  function esImpostor(article, handle) {
    const enlace = linkNombre(article);
    const visible = normalizar(enlace ? enlace.textContent : '');
    if (!visible) return false;
    for (const [n, oficial] of PERIODISTAS_N) {
      if (handle === oficial) return false;
      // Nombre literal, o con una sola letra cambiada ("Fabrizio Rornano")
      if (visible === n || (n.length >= 10 && distancia(visible, n) <= 1)) return true;
    }
    return false;
  }

  // ---------- Modo sin spoilers ----------
  const CLAVE_SPOILERS = 'xLimpioSinSpoilersHasta';
  function spoilersHasta() { try { return Number(localStorage.getItem(CLAVE_SPOILERS)) || 0; } catch (_) { return 0; } }
  function modoSinSpoilers() { return spoilersHasta() > Date.now(); }
  function setSinSpoilers(activo) {
    try {
      if (activo) localStorage.setItem(CLAVE_SPOILERS, String(Date.now() + SIN_SPOILERS.horas * 3600 * 1000));
      else localStorage.removeItem(CLAVE_SPOILERS);
    } catch (_) { /* sin almacenamiento */ }
  }
  const RE_RESULTADO = {
    futbol: /\b\d{1,2}\s*(-|a|x|:)\s*\d{1,2}\b|\b(gol|goles|golazo|gano|gana|ganamos|perdio|perdimos|empato|empatamos|empate|victoria|derrota|triunfo|resultado|termino|final del partido|ft|penales|penal|expulsado|expulsion|descendio|clasifico|eliminado|remontada)\b/,
    carrera: /\bp\d{1,2}\b|\b\d{1,2}(°|º|ro|do|ero|to|vo|no|mo)\b|\b(podio|puntos|pole|abandono|abandona|termino|finalizo|largo|larga|quedo|clasifico|clasificacion|qualy|choco|choque|accidente|gano|ganador|vuelta rapida|dnf|safety car|bandera a cuadros|sancion|penalizacion)\b/
  };
  const TEMAS_SPOILER = SIN_SPOILERS.temas.map((t) => ({
    nombre: t.nombre, re: RE_RESULTADO[t.tipo] || RE_RESULTADO.futbol,
    claves: t.claves.map((c) => new RegExp(`(^|[^a-z0-9])${normalizar(c).replace(/ /g, '\\s+')}([^a-z0-9]|$)`))
  }));
  function temaSpoiler(article) {
    const t = textoDelPost(article);
    if (!t) return null;
    for (const tema of TEMAS_SPOILER) {
      if (tema.claves.some((re) => re.test(t)) && (tema.re.test(t) || tieneMedios(article))) return tema.nombre;
    }
    return null;
  }

  // ---------- Normalizador de humo ----------
  const SIGLAS_FUTBOL = new Set(['CONMEBOL', 'CONCACAF', 'UEFA', 'FIFA', 'GELP', 'AFA', 'PSG', 'LPF', 'VAR', 'NBA',
    'F1', 'MLS', 'CABA', 'AFIP', 'ARCA', 'FMI', 'DT', 'ATP', 'WTA', 'UFC', 'TV', 'USA', 'UK', 'EEUU', 'OK']);
  const capitalizar = (p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
  // Titulares en MAYÚSCULAS -> "Riquelme Renunció a Boca"; palabras sueltas en mayúsculas -> "Barcelona"
  function bajarMayusculas(v) {
    const letras = v.replace(/[^\p{L}]/gu, '');
    const mayus = letras.replace(/[^\p{Lu}]/gu, '').length;
    const titular = letras.length >= 12 && mayus / letras.length > 0.6;
    const r = v.replace(/(?<!\p{L})\p{L}+(?!\p{L})/gu, (p) => {
      if (p !== p.toUpperCase() || p === p.toLowerCase() || SIGLAS_FUTBOL.has(p)) return p;
      if (titular) return p.length <= 3 ? p.toLowerCase() : capitalizar(p);
      return p.length >= 5 ? capitalizar(p) : p;
    });
    return titular ? r.replace(/^(\s*)(\p{Ll})/u, (m, esp, l) => esp + l.toUpperCase()) : r;
  }
  const RE_PREFIJO_HUMO = /^\s*(breaking( news)?|ultimo momento|último momento|urgente|bomba|bombazo|exclusive|exclusiva|atencion|atención|ojo al dato)\s*[:!.\-–—|]+\s*/i;
  const procesados = new WeakSet();
  const textosOriginales = new Map(); // el texto antes de normalizar, para las detecciones
  function textoOriginal(article, clave) {
    const tt = textoEl(article);
    if (!tt) return '';
    if (!textosOriginales.has(clave)) {
      if (textosOriginales.size > 3000) textosOriginales.clear();
      textosOriginales.set(clave, tt.textContent || '');
    }
    return textosOriginales.get(clave);
  }
  function normalizarTexto(article, clave) {
    const tt = textoEl(article);
    if (!tt) return;
    textoOriginal(article, clave);
    let primero = true;
    const w = document.createTreeWalker(tt, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      if (procesados.has(n)) { primero = false; continue; }
      let v = n.nodeValue;
      if (primero && v.trim()) {
        const sinPrefijo = v.replace(RE_PREFIJO_HUMO, '');
        if (sinPrefijo !== v && sinPrefijo.trim()) v = sinPrefijo.charAt(0).toUpperCase() + sinPrefijo.slice(1);
        primero = false;
      }
      v = bajarMayusculas(v);
      if (v !== n.nodeValue) n.nodeValue = v;
      procesados.add(n);
    }
  }

  // ---------- Videos genéricos con IA, Grok, otros idiomas, hilos de gurú ----------
  function esVideoIA(article) {
    if (!article.querySelector('[data-testid="videoPlayer"], video, img[src*="ext_tw_video_thumb"], img[src*="amplify_video_thumb"]')) return false;
    const t = textoDelPost(article);
    return !!t && VIDEO_IA.some((re) => re.test(t));
  }

  function invocaGrok(article) {
    const tt = textoEl(article);
    return !!tt && /(^|[^A-Za-z0-9_])@grok\b/i.test(tt.textContent || '');
  }

  const LANGS_NEUTROS = new Set(['und', 'qme', 'qht', 'qam', 'qct', 'qst', 'zxx', 'art']);
  const RE_TRADUCIDO = /^(traducido (del?|desde)|translated from|mostrar original|show original|ver original|ver traduccion|mostrar traduccion)/;
  function esOtroIdioma(article) {
    const tt = ((el) => el && el.hasAttribute('lang') ? el : null)(textoEl(article));
    if (!tt) return false;
    const lang = (tt.getAttribute('lang') || '').toLowerCase().split('-')[0];
    if (!lang || LANGS_NEUTROS.has(lang) || lang.startsWith('q') || IDIOMAS_PERMITIDOS.includes(lang)) return false;
    // Si X ya lo tradujo, se deja
    const w = document.createTreeWalker(article, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const t = textoSinTildes(n.nodeValue).trim();
      if (t && t.length <= 40 && RE_TRADUCIDO.test(t)) return false;
    }
    return true;
  }

  function esHiloGuru(article) {
    const tt = textoEl(article);
    if (!tt) return false;
    const crudo = textoConEmojis(tt);
    const t = textoSinTildes(crudo);
    const [lista, como, plata, fuerte, marcaHilo] = HILO_GURU;
    const marca = /🧵/u.test(crudo) || marcaHilo.test(t);
    const esLista = lista.test(t);
    const esComo = como.test(t);
    return fuerte.test(t) || plata.test(t) || (marca && (esLista || esComo)) || (esLista && esComo);
  }

  // ---------- Noticias repetidas (en prueba) ----------
  const PALABRAS_VACIAS = new Set(['para', 'pero', 'como', 'esta', 'este', 'esto', 'esos', 'esas', 'sobre', 'desde',
    'hasta', 'tiene', 'tienen', 'todo', 'todos', 'porque', 'donde', 'cuando', 'segun', 'fuentes', 'ultimo', 'momento',
    'oficial', 'breaking', 'urgente', 'with', 'that', 'this', 'from', 'have', 'will', 'they', 'their', 'what', 'about',
    'after', 'into', 'been', 'more', 'than', 'would', 'also', 'just', 'your', 'over', 'according', 'sources', 'here',
    'going', 'official', 'news', 'there', 'were', 'which', 'mucho', 'muy', 'entre', 'tras', 'hace']);
  const firmas = [];
  const firmasPorClave = new Map();
  const decisionRepetido = new Map();

  function firmaDe(article, clave) {
    const card = article.querySelector('[data-testid="card.wrapper"]') ||
      (article.querySelector('img[src*="card_img"]') || {}).closest && article.querySelector('img[src*="card_img"]').closest('a');
    const t = textoSinTildes(textoOriginal(article, clave) + ' ' + (card ? card.textContent : ''))
      .replace(/https?:\/\/\S+/g, ' ').replace(/@\w+/g, ' ');
    return new Set(t.split(/[^a-z0-9ñ]+/).filter((p) => p.length >= 4 && !PALABRAS_VACIAS.has(p)));
  }

  function jaccard(a, b) {
    let comun = 0;
    for (const x of a) if (b.has(x)) comun++;
    return comun / (a.size + b.size - comun);
  }

  function repetidoDe(article, clave, handle) {
    if (decisionRepetido.has(clave)) return decisionRepetido.get(clave);
    if (!textoEl(article)) return null; // todavía no cargó
    const palabras = firmaDe(article, clave);
    let res = null;
    if (palabras.size >= 6) {
      for (const f of firmas) {
        if (f.h === handle) continue; // la misma cuenta repitiendo no cuenta
        if (jaccard(palabras, f.w) >= 0.55) { f.n++; res = { de: f.h, c: f.c }; break; }
      }
      if (!res) {
        const f = { c: clave, h: handle, w: palabras, n: 0 };
        firmas.unshift(f);
        firmasPorClave.set(clave, f);
        if (firmas.length > 300) firmasPorClave.delete(firmas.pop().c);
      }
    }
    decisionRepetido.set(clave, res);
    if (decisionRepetido.size > 3000) decisionRepetido.clear();
    return res;
  }

  // En el post original, cuántas cuentas publicaron lo mismo
  function marcarOriginales() {
    for (const celda of celdasActuales) {
      if (!celda.hasAttribute('data-x-limpio-clave')) continue;
      const f = firmasPorClave.get(celda.getAttribute('data-x-limpio-clave'));
      const art = articuloDe(celda);
      const nombre = art && nombreDe(art);
      if (!nombre) continue;
      let span = nombre.querySelector('.x-limpio-repes');
      if (!f || !f.n) { if (span) span.remove(); continue; }
      const texto = ` · +${f.n} igual${f.n > 1 ? 'es' : ''}`;
      if (span && span.textContent === texto) continue;
      if (!span) {
        span = document.createElement('span');
        span.className = 'x-limpio-repes';
        (nombre.firstElementChild || nombre).appendChild(span);
      }
      span.textContent = texto;
    }
  }

  // ---------- Cuentas permitidas e historial ----------
  const CLAVE_PERMITIDAS = 'xLimpioPermitidas';
  const CLAVE_HISTORIAL = 'xLimpioHistorial';
  let permitidas = new Set();
  try { permitidas = new Set(JSON.parse(localStorage.getItem(CLAVE_PERMITIDAS) || '[]')); } catch (_) { /* vacío */ }
  function guardarPermitidas() {
    try { localStorage.setItem(CLAVE_PERMITIDAS, JSON.stringify([...permitidas])); } catch (_) { /* sin espacio */ }
  }
  let historial = [];
  try { historial = JSON.parse(localStorage.getItem(CLAVE_HISTORIAL) || '[]') || []; } catch (_) { historial = []; }
  const enHistorial = new Set(historial.map((x) => x.c));
  let timerHistorial = null;
  function registrar(motivo, clave, handle, article) {
    if (motivo === 'anuncio' || motivo === 'repetido' || enHistorial.has(clave)) return;
    enHistorial.add(clave);
    const texto = (textoOriginal(article, clave) || '').replace(/\s+/g, ' ').trim();
    historial.unshift({ c: clave, h: handle || '', m: motivo, t: texto.slice(0, 80), ts: Date.now() });
    while (historial.length > 30) enHistorial.delete(historial.pop().c);
    clearTimeout(timerHistorial);
    timerHistorial = setTimeout(() => {
      try { localStorage.setItem(CLAVE_HISTORIAL, JSON.stringify(historial)); } catch (_) { /* sin espacio */ }
    }, 1000);
  }
  const NOMBRES_MOTIVO = {
    anuncio: 'Anuncio', pais: 'País bloqueado', verificado: 'Tilde azul insistente', nueva: 'Cuenta nueva',
    nombres: 'Muchos cambios de @', spam: 'Spam con gancho', sinfoto: 'Sin foto de perfil',
    bandera: 'Bandera o ubicación', bait: 'Engagement bait', violento: 'Insulto violento', alarmismo: 'Alarmismo',
    vague: 'Vague posting', impostor: 'Impostor de periodista', nota: 'Nota de la Comunidad', spoiler: 'Spoiler',
    videoia: 'Video genérico con IA', grok: 'Grok', idioma: 'Otro idioma', guru: 'Hilo de gurú',
    repetido: 'Noticia repetida', encuesta: 'Encuesta', maquina: 'Cuenta máquina'
  };

  // ---------- Cuentas máquina y encuestas ----------
  function postsPorDia(handle) {
    const e = cache[handle];
    if (!e || !e.pc) return 0;
    const creada = e.cr || e.c;
    if (!creada) return 0;
    const dias = Math.max(1, (Date.now() - creada) / (24 * 3600 * 1000));
    return e.pc / dias;
  }

  function esEncuesta(article) {
    if (article.querySelector('[data-testid="cardPoll"]')) return true;
    const w = document.createTreeWalker(article, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const t = textoSinTildes(n.nodeValue).trim();
      if (/^[\d.,]+\s*(mil\s*)?(votos|votes)\b/.test(t) || /^(resultados finales|final results)$/.test(t)) return true;
    }
    return false;
  }

  function esBait(article) {
    const tt = textoEl(article);
    if (!tt) return false;
    const t = textoSinTildes(tt.textContent).trim();
    return ENGAGEMENT_BAIT.some((re) => re.test(t));
  }

  function motivosSospecha(handle) {
    const e = cache[handle];
    if (!e || !OPCIONES.avisoUbicacionSospechosa) return [];
    const motivos = [];
    const sede = e.p ? CODIGOS.get(normalizar(e.p)) : null;
    if (e.vpn) motivos.push('X detectó que podría estar usando VPN o proxy.');
    if (sede && e.via) {
      const desde = paisEnTexto(e.via);
      if (desde && desde !== sede) {
        motivos.push(`Tiene sede en ${banderaCodigo(sede)} pero se conecta desde ${banderaCodigo(desde)} (${e.via}).`);
      }
    }
    if (sede && typeof e.loc === 'string') {
      const dice = paisDeclarado(e);
      if (dice && dice !== sede) {
        motivos.push(`Dice ser de ${banderaCodigo(dice)} pero tiene sede en ${banderaCodigo(sede)}.`);
      }
    }
    return motivos;
  }

  // ---------- Estado ----------
  const estado = {
    anuncios: new Set(),
    porPais: new Set(),
    verificados: new Set(),
    nuevas: new Set(),
    nombres: new Set(),
    spam: new Set(),
    sinFoto: new Set(),
    bandera: new Set(),
    bait: new Set(),
    violentos: new Set(),
    alarmismo: new Set(),
    vague: new Set(),
    impostores: new Set(),
    notas: new Set(),
    spoilers: new Set(),
    videoIA: new Set(),
    grok: new Set(),
    idioma: new Set(),
    guru: new Set(),
    repetidos: new Set(),
    encuestas: new Set(),
    maquinas: new Set(),
    vagueAprendidas: 0,
    modulos: 0,
    consultas: 0,
    error: ''
  };

  // ---------- Caché por cuenta: { p: país, pt: fecha, s: lo seguís, st: fecha } ----------
  let cache = {};
  try { cache = JSON.parse(localStorage.getItem(CLAVE_CACHE) || '{}') || {}; } catch (_) { cache = {}; }
  try {
    // Pasar los datos de la versión anterior
    const vieja = JSON.parse(localStorage.getItem(CLAVE_CACHE_VIEJA) || 'null');
    if (vieja && typeof vieja === 'object') {
      for (const [h, v] of Object.entries(vieja)) {
        if (Array.isArray(v) && !cache[h]) cache[h] = { p: v[0] || '', pt: v[1] || 0 };
      }
      localStorage.removeItem(CLAVE_CACHE_VIEJA);
    }
  } catch (_) { /* sin datos viejos */ }

  function leerPais(handle) {
    const e = cache[handle];
    if (!e || typeof e.pt !== 'number') return undefined;
    // Datos de versiones anteriores sin antigüedad ni cambios de nombre: consultar de nuevo
    if (e.v !== 3) return undefined; // datos de una versión anterior: se consulta de nuevo
    const ttl = e.p ? TTL_CON_PAIS : TTL_SIN_PAIS;
    if (Date.now() - e.pt > ttl) return undefined;
    return e.p;
  }

  function leerSigue(handle) {
    const e = cache[handle];
    if (!e || typeof e.st !== 'number' || Date.now() - e.st > TTL_SIGUE) return undefined;
    return e.s; // true, false o null (no se pudo saber)
  }

  let timerGuardar = null;
  function guardar(handle, datos) {
    cache[handle] = Object.assign(cache[handle] || {}, datos);
    clearTimeout(timerGuardar);
    timerGuardar = setTimeout(() => {
      let claves = Object.keys(cache);
      if (claves.length > MAX_CACHE) {
        const fecha = (k) => Math.max(cache[k].pt || 0, cache[k].st || 0);
        claves.sort((a, b) => fecha(b) - fecha(a));
        const nuevo = {};
        for (const k of claves.slice(0, MAX_CACHE)) nuevo[k] = cache[k];
        cache = nuevo;
      }
      try { localStorage.setItem(CLAVE_CACHE, JSON.stringify(cache)); } catch (_) { /* sin espacio */ }
    }, 1500);
  }

  // ---------- Consultas a X ----------
  let aboutPreferido = null;
  let perfilPreferido = null;
  let lookupMuerto = false;
  const featuresExtra = Object.create(null);
  let esperarHasta = 0;        // freno general (429: X pidió bajar el ritmo)
  let esperarPerfilHasta = 0;  // freno solo para las consultas de perfil
  const colaPais = [];
  const colaSigue = [];
  const enColaPais = new Set();
  const enColaSigue = new Set();
  const intentos = new Map();
  let consultando = false;

  function csrf() {
    const m = document.cookie.match(/(?:^|;\s*)ct0=([^;]+)/);
    return m ? m[1] : null;
  }

  function headers(token) {
    return {
      'authorization': `Bearer ${BEARER}`,
      'x-csrf-token': token,
      'x-twitter-auth-type': 'OAuth2Session',
      'x-twitter-active-user': 'yes'
    };
  }

  function idsObservados(operacion) {
    const ids = [];
    const re = new RegExp(`/i/api/graphql/([A-Za-z0-9_-]{8,})/${operacion}(?:[/?#]|$)`);
    try {
      for (const e of performance.getEntriesByType('resource')) {
        const m = String(e.name || '').match(re);
        if (m && !ids.includes(m[1])) ids.push(m[1]);
      }
    } catch (_) { /* sin datos de rendimiento */ }
    return ids;
  }

  function extraerBasadoEn(body) {
    const data = body && body.data;
    const r = data && (
      (data.user_result_by_screen_name && data.user_result_by_screen_name.result) ||
      (data.user_result && data.user_result.result) ||
      (data.user && data.user.result)
    );
    const about = r && (r.about_profile || r.aboutProfile ||
      (r.aboutModule && (r.aboutModule.about_profile || r.aboutModule.aboutProfile)));
    const v = about && (about.account_based_in || about.accountBasedIn);
    return typeof v === 'string' ? v.trim() : '';
  }

  // Busca una clave en la respuesta, primero en los niveles más cercanos
  function buscarClave(obj, nombres) {
    let nivel = [obj];
    for (let prof = 0; prof < 8 && nivel.length; prof++) {
      const siguiente = [];
      for (const o of nivel) {
        if (!o || typeof o !== 'object') continue;
        for (const k of nombres) if (o[k] !== undefined && o[k] !== null) return o[k];
        for (const v of Object.values(o)) if (v && typeof v === 'object') siguiente.push(v);
      }
      nivel = siguiente;
    }
    return undefined;
  }

  const MESES = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  function parsearFecha(v) {
    if (typeof v === 'number') return v > 1e11 ? v : v * 1000;
    const s = String(v || '');
    if (/^\d+$/.test(s)) return parsearFecha(Number(s));
    // Formato de X: "Wed Mar 10 12:00:00 +0000 2010"
    const m = s.match(/^\w{3} (\w{3}) (\d{1,2}) (\d{2}):(\d{2}):(\d{2}) [+-]\d{4} (\d{4})$/);
    if (m && MESES[m[1].toLowerCase()] !== undefined) {
      return Date.UTC(Number(m[6]), MESES[m[1].toLowerCase()], Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5]));
    }
    const t = Date.parse(s);
    return Number.isFinite(t) ? t : 0;
  }

  function extraerMeta(body) {
    const data = body && body.data;
    const r = data && (
      (data.user_result_by_screen_name && data.user_result_by_screen_name.result) ||
      (data.user_result && data.user_result.result) ||
      (data.user && data.user.result)
    ) || data;
    const creado = (r && r.core && r.core.created_at) || (r && r.legacy && r.legacy.created_at) ||
      buscarClave(r, ['created_at', 'createdAt']);
    let cambios = buscarClave(r, ['username_changes', 'usernameChanges']);
    let ultimoCambio = 0;
    if (cambios && typeof cambios === 'object') {
      ultimoCambio = Number(cambios.last_changed_at_msec || cambios.lastChangedAtMsec) || 0;
      cambios = cambios.count;
    }
    const n = Number(cambios);
    // "Conectada vía" (ej.: "Iran Android App") y el aviso de X de posible VPN o proxy
    const about = r && (r.about_profile || r.aboutProfile ||
      (r.aboutModule && (r.aboutModule.about_profile || r.aboutModule.aboutProfile))) || {};
    const via = about.source || about.connected_via || about.connectedVia || '';
    const exacta = about.location_accurate !== undefined ? about.location_accurate : about.locationAccurate;
    return {
      c: parsearFecha(creado),
      n: Number.isFinite(n) ? n : -1,
      nl: ultimoCambio,
      via: typeof via === 'string' ? via : '',
      vpn: exacta === false
    };
  }

  function siguiendoDe(r) {
    const directos = [
      r && r.relationship_perspectives && r.relationship_perspectives.following,
      r && r.legacy && r.legacy.following,
      r && r.viewer_relationship && r.viewer_relationship.following
    ];
    const d = directos.find((v) => typeof v === 'boolean');
    if (typeof d === 'boolean') return d;
    const st = [r && r.connection_status, r && r.legacy && r.legacy.connection_status].find(Array.isArray);
    return st ? st.includes('following') : null;
  }

  // X limita cada tipo de consulta por separado: un freno en perfiles no detiene los países
  const frenos = { p: { n: 0, ultimo: 0 }, s: { n: 0, ultimo: 0 } };
  function fallo(r, msg, tipo) {
    if (r && r.status === 429) {
      const c = cupo[tipo === 's' ? 's' : 'p'];
      if (c && c.renueva > Date.now()) {
        // X dice exactamente cuándo se renueva: esperar hasta ahí y nada más
        if (tipo === 's') esperarPerfilHasta = c.renueva + 2000;
        else esperarHasta = c.renueva + 2000;
        estado.error = tipo === 's'
          ? `X frenó las consultas de perfil; vuelven a las ${hora(c.renueva)}`
          : `X permite ${c.limite || 50} consultas de país cada 15 minutos; se renuevan a las ${hora(c.renueva)}`;
        return { reintentar: true, sinContar: true };
      }
      const f = frenos[tipo === 's' ? 's' : 'p'];
      f.n = Date.now() - f.ultimo < 20 * 60000 ? f.n + 1 : 1;
      f.ultimo = Date.now();
      const min = Math.min(15, 2 * Math.pow(2, f.n - 1));
      if (tipo === 's') {
        esperarPerfilHasta = Date.now() + min * 60000;
        estado.error = `X frenó las consultas de perfil (429); siguen los países y vuelven en ${min} min`;
      } else {
        esperarHasta = Date.now() + min * 60000;
        estado.error = `X pidió bajar el ritmo con los países (429); el script espera ${min} min y sigue solo`;
      }
      return { reintentar: true, sinContar: true };
    }
    estado.error = msg;
    if (tipo === 's') esperarPerfilHasta = Date.now() + 30000;
    else esperarHasta = Date.now() + 30000;
    return { reintentar: true };
  }

  // En Firefox, Tampermonkey corre el script fuera de la página: ahí una dirección
  // relativa ("/i/api/...") no es válida y el fetch común no sale como la página.
  // content.fetch (solo Firefox) pide como la página; si no existe, se usa el normal.
  const fetchPagina = (() => {
    try {
      // eslint-disable-next-line no-undef
      if (typeof content !== 'undefined' && content && typeof content.fetch === 'function') return content.fetch.bind(content);
    } catch (_) { /* sin acceso */ }
    return window.fetch.bind(window);
  })();
  const absoluta = (url) => new URL(url, location.origin).href;

  // Cupo de X: cuántas consultas quedan en la ventana actual y cuándo se renueva
  const cupo = { p: null, s: null };
  function anotarCupo(url, r) {
    const quedan = r.headers.get('x-rate-limit-remaining');
    const renueva = r.headers.get('x-rate-limit-reset');
    if (quedan == null || renueva == null) return;
    const tipo = /AboutAccountQuery/.test(url) ? 'p' : /UserByScreenName|UserByRestId/.test(url) ? 's' : null;
    if (!tipo) return;
    const c = { limite: Number(r.headers.get('x-rate-limit-limit')) || 0, quedan: Number(quedan), renueva: Number(renueva) * 1000 };
    cupo[tipo] = c;
    // Sin cupo: esperar justo hasta que se renueve, sin gastar consultas en un 429
    if (c.quedan <= 0 && c.renueva > Date.now()) {
      if (tipo === 'p') esperarHasta = Math.max(esperarHasta, c.renueva + 2000);
      else esperarPerfilHasta = Math.max(esperarPerfilHasta, c.renueva + 2000);
    }
  }
  const hora = (ms) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  async function pedir(url, token) {
    const r = await fetchPagina(absoluta(url), { headers: headers(token), credentials: 'include' });
    try { anotarCupo(url, r); } catch (_) { /* sin cabeceras */ }
    return r;
  }

  async function consultarPais(handle) {
    const token = csrf();
    if (!token) { estado.error = 'No hay sesión iniciada en X'; return { reintentar: true }; }
    const params = new URLSearchParams({ variables: JSON.stringify({ screenName: handle }) });
    const ids = [...new Set([aboutPreferido, ...idsObservados('AboutAccountQuery'), ...ABOUT_IDS].filter(Boolean))];
    for (const id of ids) {
      let r;
      try { r = await pedir(`/i/api/graphql/${id}/AboutAccountQuery?${params}`, token); }
      catch (e) { return fallo(null, 'Error de red: ' + (e && e.message || e)); }
      if (r.status === 429) return fallo(r);
      if (r.status === 400 || r.status === 404) continue; // ID vencido: probar el siguiente
      if (!r.ok) return fallo(r, 'Respuesta HTTP ' + r.status + ' (país)');
      const body = await r.json().catch(() => null);
      if (body && Array.isArray(body.errors) && body.errors.length && !body.data) continue;
      aboutPreferido = id;
      estado.consultas++;
      if (Date.now() > esperarHasta) estado.error = ''; // volvió a andar: se borra el aviso
      return { reintentar: false, valor: extraerBasadoEn(body), meta: extraerMeta(body) };
    }
    estado.error = 'Ningún ID de consulta de país funcionó (X cambió su API)';
    esperarHasta = Date.now() + 60000;
    return { reintentar: true };
  }

  async function sigueViaLookup(handle, token) {
    if (lookupMuerto) return null;
    let r;
    try { r = await pedir(`/i/api/1.1/users/lookup.json?screen_name=${encodeURIComponent(handle)}`, token); }
    catch (e) { return fallo(null, 'Error de red: ' + (e && e.message || e), 's'); }
    if ([400, 401, 403, 404, 410].includes(r.status)) { lookupMuerto = true; return null; }
    if (!r.ok) return fallo(r, 'Respuesta HTTP ' + r.status + ' (seguidos)', 's');
    const users = await r.json().catch(() => []);
    const u = Array.isArray(users) ? users[0] : null;
    const s = u && typeof u.following === 'boolean' ? u.following : null;
    if (s === null) return null; // probar por la otra vía
    return { reintentar: false, valor: {
      s, loc: String(u.location || ''), nm: String(u.name || ''), bd: codigosDeBanderas(u.description).join(','),
      pc: Number(u.statuses_count) || 0, cr: parsearFecha(u.created_at)
    } };
  }

  async function sigueViaGraphql(handle, token, id, reintento) {
    const features = Object.assign({
      hidden_profile_subscriptions_enabled: true,
      profile_label_improvements_pcf_label_in_post_enabled: true,
      responsive_web_profile_redirect_enabled: true,
      rweb_tipjar_consultation_enabled: false,
      rweb_tipjar_consumption_enabled: false,
      responsive_web_graphql_exclude_directive_enabled: true,
      verified_phone_label_enabled: true,
      highlights_tweets_tab_ui_enabled: true,
      responsive_web_twitter_article_notes_tab_enabled: true,
      creator_subscriptions_tweet_preview_api_enabled: true,
      responsive_web_graphql_skip_user_profile_image_extensions_enabled: false,
      responsive_web_graphql_timeline_navigation_enabled: true,
      subscriptions_verification_info_is_identity_verified_enabled: true,
      subscriptions_verification_info_verified_since_enabled: true,
      subscriptions_feature_can_gift_premium: true
    }, featuresExtra);
    const params = new URLSearchParams({
      variables: JSON.stringify({ screen_name: handle, withSafetyModeUserFields: true, withGrokTranslatedBio: true }),
      features: JSON.stringify(features),
      fieldToggles: JSON.stringify({ withPayments: false, withAuxiliaryUserLabels: true })
    });
    let r;
    try { r = await pedir(`/i/api/graphql/${id}/UserByScreenName?${params}`, token); }
    catch (e) { return fallo(null, 'Error de red: ' + (e && e.message || e), 's'); }
    if (r.status === 429) return fallo(r, '', 's');
    const body = await r.json().catch(() => null);
    if (!r.ok) {
      const msg = body && body.errors && body.errors[0] && body.errors[0].message || '';
      const faltan = msg.match(/features cannot be null:\s*(.+)/i);
      if (faltan && !reintento) {
        for (const f of faltan[1].split(',')) featuresExtra[f.trim()] = false;
        return sigueViaGraphql(handle, token, id, true);
      }
      if (r.status === 400 || r.status === 404) return { siguienteId: true };
      return fallo(r, 'Respuesta HTTP ' + r.status + ' (perfil)', 's');
    }
    const data = body && body.data;
    const res = data && ((data.user && data.user.result) ||
      (data.user_result_by_screen_name && data.user_result_by_screen_name.result));
    perfilPreferido = id;
    const loc = res && ((res.legacy && res.legacy.location) || (res.location && res.location.location)) || '';
    const nm = res && ((res.core && res.core.name) || (res.legacy && res.legacy.name)) || '';
    const desc = res && ((res.legacy && res.legacy.description) ||
      (res.profile_bio && res.profile_bio.description)) || '';
    const legacy = (res && res.legacy) || {};
    return { reintentar: false, valor: {
      s: siguiendoDe(res), loc: String(loc), nm: String(nm), bd: codigosDeBanderas(desc).join(','),
      pc: Number(legacy.statuses_count) || 0,
      cr: parsearFecha((res && res.core && res.core.created_at) || legacy.created_at)
    } };
  }

  // X (rediseño 2026) usa consultas "Relay": cada una tiene un identificador que cambia con cada
  // versión de la web y parámetros obligatorios que se van sumando. El script prueba el último
  // identificador conocido; si X lo dio de baja, lo busca en el código de la página; y cuando X
  // avisa que falta un parámetro ("must be defined"), lo agrega y lo recuerda.
  const RELAY = {
    UserByScreenName: ['zV0Dg3IJsSZwNMPbNX_EEw'],
    viewerQuery: ['sUuqkmiut_Gy0VhiipdyZw']
  };
  const CLAVE_RELAY = 'xLimpioRelay';
  let relayGuardado = {};
  try { relayGuardado = JSON.parse(localStorage.getItem(CLAVE_RELAY) || '{}') || {}; } catch (_) { relayGuardado = {}; }
  function guardarRelay() {
    try { localStorage.setItem(CLAVE_RELAY, JSON.stringify(relayGuardado)); } catch (_) { /* sin almacenamiento */ }
  }

  async function descubrirIdRelay(nombre) {
    const g = relayGuardado[nombre] || (relayGuardado[nombre] = {});
    if (g.buscado && Date.now() - g.buscado < 6 * 3600 * 1000) return null; // a lo sumo cada 6 horas
    g.buscado = Date.now();
    guardarRelay();
    const re = new RegExp('params:\\{id:`([\\w-]+)`,metadata:\\{[^}]*\\},name:`' + nombre + '`');
    const scripts = [...new Set(performance.getEntriesByType('resource').map((e) => e.name)
      .filter((n) => /\.js(\?|$)/.test(n)))];
    for (const src of scripts) {
      let t;
      try { t = await (await fetchPagina(absoluta(src))).text(); } catch (_) { continue; }
      const m = t.match(re);
      if (m) { g.id = m[1]; guardarRelay(); return m[1]; }
    }
    return null;
  }

  async function consultaRelay(nombre, varsBase, token) {
    const g = relayGuardado[nombre] || {};
    const ids = [...new Set([g.id, ...RELAY[nombre]].filter(Boolean))];
    let buscoNuevo = false;
    for (let k = 0; k <= ids.length; k++) {
      let id = ids[k];
      if (!id) {
        if (buscoNuevo) break;
        buscoNuevo = true;
        id = await descubrirIdRelay(nombre);
        if (!id || ids.slice(0, k).includes(id)) break;
      }
      const vars = Object.assign({}, g.vars || {}, varsBase);
      for (let i = 0; i < 12; i++) {
        let r;
        try {
          r = await pedir(`/i/api/graphql/${id}/${nombre}?` + new URLSearchParams({ variables: JSON.stringify(vars) }), token);
        } catch (e) { return { ok: false, msg: 'Error de red: ' + (e && e.message || e) }; }
        if (r.status === 429) return { ok: false, r };
        const texto = await r.text();
        if (r.status === 422) {
          let e = null;
          try { e = JSON.parse(texto).errors[0]; } catch (_) { /* sin detalle */ }
          const falta = e && e.message === 'must be defined' && e.path && e.path[1];
          if (falta && !(falta in vars)) { vars[falta] = true; continue; }
          break;
        }
        if (r.status === 400 || r.status === 404) break; // identificador dado de baja
        if (!r.ok) return { ok: false, r, msg: 'Respuesta HTTP ' + r.status };
        let json = null;
        try { json = JSON.parse(texto); } catch (_) { /* no es JSON */ }
        if (!json || (json.errors && !json.data)) break;
        const aprendidas = {};
        for (const [clave, valor] of Object.entries(vars)) if (!(clave in varsBase)) aprendidas[clave] = valor;
        relayGuardado[nombre] = Object.assign(relayGuardado[nombre] || {}, { id, vars: aprendidas });
        guardarRelay();
        return { ok: true, json };
      }
    }
    return { ok: false, msg: `La consulta ${nombre} de X no respondió` };
  }

  async function sigueViaRelay(handle, token) {
    const res = await consultaRelay('UserByScreenName', { screenName: handle }, token);
    if (!res.ok) {
      if (res.r && res.r.status === 429) return fallo(res.r, '', 's');
      return null; // se prueban las vías viejas
    }
    const d = res.json.data || {};
    const u = (d.user_result_by_screen_name && d.user_result_by_screen_name.result) || (d.user && d.user.result);
    if (!u) return { reintentar: false, valor: { s: null, loc: '', nm: '', bd: '', pc: 0, cr: 0 } }; // suspendida o inexistente
    const rp = u.relationship_perspectives || {};
    const s = typeof rp.following === 'boolean' ? rp.following
      : typeof u.is_following === 'boolean' ? u.is_following : siguiendoDe(u);
    const legacy = u.legacy || {};
    const desc = (u.profile_bio && u.profile_bio.description) || legacy.description || '';
    return { reintentar: false, valor: {
      s,
      loc: String((u.location && u.location.location) || legacy.location || ''),
      nm: String((u.core && u.core.name) || legacy.name || ''),
      bd: codigosDeBanderas(desc).join(','),
      pc: Number((u.tweet_counts && u.tweet_counts.tweets) || legacy.statuses_count) || 0,
      cr: Number(u.core && u.core.created_at_ms) || parsearFecha((u.core && u.core.created_at) || legacy.created_at)
    } };
  }

  async function consultarSigue(handle) {
    const token = csrf();
    if (!token) { estado.error = 'No hay sesión iniciada en X'; return { reintentar: true }; }
    const viaRelay = await sigueViaRelay(handle, token);
    if (viaRelay) { if (!viaRelay.reintentar) estado.consultas++; return viaRelay; }
    const viaLookup = await sigueViaLookup(handle, token);
    if (viaLookup) return viaLookup;
    const ids = [...new Set([perfilPreferido, ...idsObservados('UserByScreenName'), ...PERFIL_IDS].filter(Boolean))];
    for (const id of ids) {
      const res = await sigueViaGraphql(handle, token, id, false);
      if (res.siguienteId) continue;
      if (!res.reintentar) estado.consultas++;
      return res;
    }
    estado.error = 'Ningún ID de consulta de perfil funcionó (X cambió su API)';
    esperarPerfilHasta = Date.now() + 60000;
    return { reintentar: true };
  }

  function encolar(cola, set, handle) {
    if (set.has(handle)) return;
    if (cola.length >= 300) set.delete(cola.pop());
    set.add(handle);
    cola.unshift(handle); // lo último que apareció en pantalla va primero
  }
  // Cuentas que están en pantalla ahora (se rearma en cada escaneo): van primero
  let enPantalla = new Set();
  function tomarDeCola(cola, apta) {
    const ok = apta || (() => true);
    let i = cola.findIndex((h) => ok(h) && enPantalla.has(h));
    if (i < 0) i = cola.findIndex(ok);
    return i >= 0 ? cola.splice(i, 1)[0] : cola.shift();
  }
  const colaPerfil = [];
  const enColaPerfil = new Set();
  const encolarPais = (h) => encolar(colaPais, enColaPais, h);
  const encolarSigue = (h) => encolar(colaSigue, enColaSigue, h);
  const encolarPerfil = (h) => { if (!enColaSigue.has(h)) encolar(colaPerfil, enColaPerfil, h); };

  // ---------- Base compartida de cuentas ----------
  // Guarda en un servidor propio (Cloudflare) los datos públicos de cada cuenta: país,
  // fecha de creación y cambios de @. Así lo que averigua un dispositivo les sirve a los
  // demás y se le consulta mucho menos a X. A quién seguís y tus permitidas no se suben.
  const CAMPOS_PUBLICOS = ['p', 'pt', 'c', 'n', 'nl', 'via', 'vpn'];
  const base = {
    clave: '', subidas: 0, bajadas: 0, error: '', hasta: 0, ocupada: false,
    ultimaSubida: 0, preguntadas: new Set(), pendientes: new Map()
  };
  try { base.clave = localStorage.getItem('xLimpioClaveBase') || ''; } catch (_) { /* sin almacenamiento */ }
  function urlBase() {
    let u = '';
    try { u = localStorage.getItem('xLimpioUrlBase') || ''; } catch (_) { /* sin almacenamiento */ }
    return (u || OPCIONES.baseCompartida || '').replace(/\/+$/, '');
  }
  const baseActiva = () => !!(urlBase() && base.clave);
  const baseDisponible = () => baseActiva() && !base.error && Date.now() >= base.hasta;

  function soloPublicos(e) {
    const d = {};
    for (const k of CAMPOS_PUBLICOS) if (e && e[k] !== undefined) d[k] = e[k];
    return d;
  }

  // Datos que vienen de afuera: solo los tipos esperados
  function datoDeBase(e) {
    if (!e || typeof e !== 'object' || typeof e.pt !== 'number' || !(e.pt > 0) || e.pt > Date.now() + 86400000) return null;
    const d = { p: typeof e.p === 'string' ? e.p.slice(0, 60) : '', pt: e.pt, v: 3 };
    for (const k of ['c', 'n', 'nl']) if (typeof e[k] === 'number' && Number.isFinite(e[k])) d[k] = e[k];
    if (typeof e.via === 'string') d.via = e.via.slice(0, 80);
    if (typeof e.vpn === 'boolean') d.vpn = e.vpn;
    return d;
  }

  // X no deja que la página hable con otros sitios, así que se usa lo que haya:
  // Tampermonkey o Userscripts (GM), el puente de la app de Android o, por último, fetch.
  const respuestasNativas = new Map();
  try {
    window.__limpioRespuestaNativa = (id, status, texto) => {
      const p = respuestasNativas.get(id);
      if (!p) return;
      respuestasNativas.delete(id);
      if (status < 0) p.reject(new Error(texto || 'sin conexión con la base'));
      else p.resolve({ status, texto });
    };
  } catch (_) { /* sin acceso a window */ }

  function pedirBase(metodo, ruta, cuerpo) {
    const url = urlBase() + ruta;
    const cabeceras = { 'x-limpio-clave': base.clave, 'content-type': 'application/json' };
    const datos = cuerpo ? JSON.stringify(cuerpo) : undefined;
    return new Promise((resolve, reject) => {
      let gm = null;
      try {
        /* global GM, GM_xmlhttpRequest */
        if (typeof GM !== 'undefined' && GM && typeof GM.xmlHttpRequest === 'function') gm = GM.xmlHttpRequest.bind(GM);
        else if (typeof GM_xmlhttpRequest === 'function') gm = GM_xmlhttpRequest;
      } catch (_) { gm = null; }
      if (gm) {
        try {
          gm({
            method: metodo, url, headers: cabeceras, data: datos, timeout: 15000,
            onload: (r) => resolve({ status: r.status, texto: r.responseText != null ? r.responseText : r.response }),
            onerror: () => reject(new Error('sin conexión con la base')),
            ontimeout: () => reject(new Error('la base no respondió'))
          });
          return;
        } catch (_) { /* probar otro camino */ }
      }
      const nativo = window.LimpioNativo;
      if (nativo && typeof nativo.pedir === 'function') {
        const id = 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2);
        respuestasNativas.set(id, { resolve, reject });
        setTimeout(() => { if (respuestasNativas.delete(id)) reject(new Error('la base no respondió')); }, 20000);
        nativo.pedir(id, metodo, url, datos || '', base.clave);
        return;
      }
      fetch(url, { method: metodo, headers: cabeceras, body: datos, credentials: 'omit' })
        .then(async (r) => resolve({ status: r.status, texto: await r.text() }), reject);
    });
  }

  function errorBase(status) {
    if (status === 401) {
      base.error = 'La clave de la base compartida no es correcta';
      base.hasta = Date.now() + 10 * 60000;
    } else {
      base.error = 'La base compartida respondió ' + status;
      base.hasta = Date.now() + 60000;
    }
  }

  function sacarDeColaPais(h) {
    const i = colaPais.indexOf(h);
    if (i >= 0) colaPais.splice(i, 1);
    enColaPais.delete(h);
    intentos.delete('p:' + h);
  }

  async function sincronizarBase() {
    if (!baseActiva() || base.ocupada) return;
    if (Date.now() < base.hasta) return;
    if (base.error && Date.now() >= base.hasta) base.error = ''; // reintentar después del freno
    const subir = (base.pendientes.size >= 20 || (base.pendientes.size && Date.now() - base.ultimaSubida > 20000))
      ? [...base.pendientes.entries()].slice(0, 200) : [];
    const faltan = colaPais.filter((h) => !base.preguntadas.has(h)).slice(0, 80);
    if (!subir.length && !faltan.length) return;
    base.ocupada = true;
    try {
      if (subir.length) {
        base.ultimaSubida = Date.now();
        const r = await pedirBase('POST', '/cuentas', { cuentas: Object.fromEntries(subir) });
        if (r.status !== 200) return errorBase(r.status);
        for (const [h, e] of subir) if (base.pendientes.get(h) === e) base.pendientes.delete(h);
        base.subidas += subir.length;
      }
      if (faltan.length) {
        faltan.forEach((h) => base.preguntadas.add(h));
        const r = await pedirBase('GET', '/cuentas?h=' + encodeURIComponent(faltan.join(',')));
        if (r.status !== 200) {
          faltan.forEach((h) => base.preguntadas.delete(h));
          return errorBase(r.status);
        }
        let cuerpo = null;
        try { cuerpo = JSON.parse(r.texto || '{}'); } catch (_) { cuerpo = null; }
        let nuevas = 0;
        for (const [h, e] of Object.entries((cuerpo && cuerpo.cuentas) || {})) {
          const d = datoDeBase(e);
          if (!d) continue;
          const actual = cache[h];
          if (actual && actual.v === 3 && typeof actual.pt === 'number' && actual.pt >= d.pt) continue;
          guardar(h, d);
          if (leerPais(h) !== undefined) { sacarDeColaPais(h); nuevas++; }
        }
        base.bajadas += nuevas;
        if (nuevas) programarEscaneo();
      }
      base.error = '';
    } catch (e) {
      base.error = 'Base compartida: ' + ((e && e.message) || e);
      base.hasta = Date.now() + 60000;
    } finally {
      base.ocupada = false;
    }
  }

  async function bombear() {
    if (consultando) return;
    const paisFrenado = Date.now() < esperarHasta;
    const tareas = [];
    // Prioridad: lo que decide si algo se oculta, después el país, y por último los perfiles para avisos
    const perfilFrenado = Date.now() < esperarPerfilHasta;
    // Si hay cuentas que la base compartida todavía no contestó, primero se le pregunta a ella
    // Con la base disponible, a X solo se le consultan cuentas que la base ya contestó que no tiene
    const conBase = baseDisponible();
    if (conBase && colaPais.some((h) => !base.preguntadas.has(h))) sincronizarBase();
    const listasPais = () => !paisFrenado && colaPais.some((h) => !conBase || base.preguntadas.has(h));
    const hayPais = listasPais();
    while (tareas.length < CONSULTAS_POR_TANDA &&
           ((!perfilFrenado && (colaSigue.length || colaPerfil.length)) || (hayPais && listasPais()))) {
      if (colaSigue.length && !perfilFrenado) tareas.push({ tipo: 's', h: tomarDeCola(colaSigue) });
      else if (hayPais && listasPais()) tareas.push({ tipo: 'p', h: tomarDeCola(colaPais, conBase ? (h) => base.preguntadas.has(h) : null) });
      else if (perfilFrenado || !colaPerfil.length) break;
      else {
        const h = colaPerfil.shift();
        enColaPerfil.delete(h);
        if (leerSigue(h) === undefined && !enColaSigue.has(h)) { enColaSigue.add(h); tareas.push({ tipo: 's', h }); }
      }
    }
    if (!tareas.length) return;
    consultando = true;
    try {
      const resultados = await Promise.all(tareas.map((t) =>
        (t.tipo === 'p' ? consultarPais(t.h) : consultarSigue(t.h)).catch(() => ({ reintentar: true }))));
      resultados.forEach((res, i) => {
        const { tipo, h } = tareas[i];
        const set = tipo === 'p' ? enColaPais : enColaSigue;
        const cola = tipo === 'p' ? colaPais : colaSigue;
        const clave = tipo + ':' + h;
        if (!res.reintentar) {
          set.delete(h);
          intentos.delete(clave);
          guardar(h, tipo === 'p'
            ? Object.assign({ p: res.valor || '', pt: Date.now(), v: 3 }, res.meta)
            : { s: res.valor.s, loc: res.valor.loc, nm: res.valor.nm, bd: res.valor.bd,
                pc: res.valor.pc, cr: res.valor.cr, st: Date.now() });
          if (tipo === 'p' && baseActiva()) base.pendientes.set(h, soloPublicos(cache[h]));
          return;
        }
        const n = (intentos.get(clave) || 0) + (res.sinContar ? 0 : 1);
        if (n >= MAX_INTENTOS) {
          set.delete(h);
          intentos.delete(clave);
          guardar(h, tipo === 'p' ? { p: '', pt: Date.now(), v: 3 } : { s: null, st: Date.now() });
        } else {
          intentos.set(clave, n);
          cola.push(h);
        }
      });
      programarEscaneo();
    } finally {
      consultando = false;
    }
  }

  // ---------- Tu propia cuenta (nunca se oculta) ----------
  let miHandle = null;
  let buscandoMiHandle = false;
  let ultimoIntentoMiHandle = 0;
  try { miHandle = localStorage.getItem('xLimpioMiUsuario') || null; } catch (_) { /* sin almacenamiento */ }
  if (OPCIONES.miUsuario) miHandle = String(OPCIONES.miUsuario).replace(/^@/, '').toLowerCase();
  async function resolverMiHandle() {
    if (miHandle || buscandoMiHandle) return;
    const link = document.querySelector('a[data-testid="AppTabBar_Profile_Link"][href], nav a[aria-label="Perfil"][href], ' +
      'nav a[aria-label="Profile"][href], a[aria-label="Perfil"][href], a[aria-label="Profile"][href]');
    const h = link && handleDeHref(link.getAttribute('href'));
    if (h) { miHandle = h; return; }
    const token = csrf();
    if (!token || Date.now() - ultimoIntentoMiHandle < 60000) return; // a lo sumo un intento por minuto
    ultimoIntentoMiHandle = Date.now();
    buscandoMiHandle = true;
    const guardarMio = (h) => {
      miHandle = String(h).replace(/^@/, '').toLowerCase();
      try { localStorage.setItem('xLimpioMiUsuario', miHandle); } catch (_) { /* sin almacenamiento */ }
    };
    try {
      // 0) Consulta "viewer" del X nuevo
      const v = await consultaRelay('viewerQuery', {}, token);
      const vr = v.ok && v.json.data && v.json.data.viewer && v.json.data.viewer.user_results &&
        v.json.data.viewer.user_results.result;
      const vsn = vr && ((vr.core && vr.core.screen_name) || (vr.legacy && vr.legacy.screen_name));
      if (vsn) { guardarMio(vsn); return; }
      // 1) Tu número de cuenta sale de la cookie twid ("u=123..."), que X pone en toda sesión
      const twid = (document.cookie.match(/(?:^|;\s*)twid=([^;]+)/) || [])[1];
      const id = twid ? (decodeURIComponent(decodeURIComponent(twid)).match(/u=(\d+)/) || [])[1] : null;
      if (id) {
        const r = await pedir(`/i/api/1.1/users/lookup.json?user_id=${id}`, token);
        if (r.ok) {
          const u = await r.json().catch(() => null);
          if (Array.isArray(u) && u[0] && u[0].screen_name) { guardarMio(u[0].screen_name); return; }
        }
        for (const qid of idsObservados('UserByRestId')) {
          const params = new URLSearchParams({
            variables: JSON.stringify({ userId: id, withSafetyModeUserFields: true }),
            features: JSON.stringify({ hidden_profile_subscriptions_enabled: true, responsive_web_graphql_exclude_directive_enabled: true,
              verified_phone_label_enabled: false, responsive_web_graphql_skip_user_profile_image_extensions_enabled: false,
              responsive_web_graphql_timeline_navigation_enabled: true })
          });
          const g = await pedir(`/i/api/graphql/${qid}/UserByRestId?${params}`, token);
          if (!g.ok) continue;
          const body = await g.json().catch(() => null);
          const res = body && body.data && body.data.user && body.data.user.result;
          const sn = res && ((res.core && res.core.screen_name) || (res.legacy && res.legacy.screen_name));
          if (sn) { guardarMio(sn); return; }
        }
      }
      // 2) Endpoints viejos de la cuenta
      for (const url of ['/i/api/1.1/account/settings.json', '/i/api/1.1/account/verify_credentials.json']) {
        const r = await pedir(url, token);
        if (!r.ok) continue;
        const b = await r.json().catch(() => null);
        if (b && b.screen_name) { guardarMio(b.screen_name); return; }
      }
    } catch (_) {
      /* se reintenta en un minuto */
    } finally {
      buscandoMiHandle = false;
    }
  }

  // ---------- Lectura de la página ----------
  // Desde el rediseño de X de noviembre de 2026 la página no trae marcas data-testid.
  // Cada lectura usa primero la marca vieja (si está) y si no, la estructura nueva:
  // posts en <article> dentro de un <li>, posts citados en un marco aparte, y el autor
  // y el número del post en el link permanente /usuario/status/123.
  const SEL_CITADO = '[data-slot="embedded-tweet-frame"]';
  const RE_STATUS = /^(?:https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com)?\/([A-Za-z0-9_]{1,15})\/status\/(\d+)\/?(?:[?#]|$)/;

  // Elementos del post que no están adentro de un post citado
  function propios(article, selector) {
    return [...article.querySelectorAll(selector)].filter((el) => {
      const ambito = el.parentElement && el.parentElement.closest(`article, ${SEL_CITADO}`);
      return !ambito || ambito === article || !article.contains(ambito);
    });
  }

  function esPostPrincipal(art) {
    return !(art.parentElement && art.parentElement.closest(`article, ${SEL_CITADO}`));
  }

  function textoEl(article) {
    const t = article.querySelector('[data-testid="tweetText"]');
    if (t) return t;
    return propios(article, 'div[dir="auto"][lang]')[0] || propios(article, 'div[lang]')[0] || null;
  }

  // Link permanente del post: da el autor y el número
  function linkPermanente(article) {
    for (const t of propios(article, 'time')) {
      const a = t.closest('a[href]');
      if (a && RE_STATUS.test(a.getAttribute('href') || '')) return a;
    }
    for (const a of propios(article, 'a[href]')) {
      if (RE_STATUS.test(a.getAttribute('href') || '')) return a;
    }
    return null;
  }
  const linkHora = linkPermanente;

  // El contenedor de cada post trae su link permanente en data-href
  function hrefPermanente(article) {
    if (esPostPrincipal(article)) {
      const cont = article.parentElement && article.parentElement.closest('[data-href]');
      const h = cont && cont.getAttribute('data-href');
      if (h && RE_STATUS.test(h) && !(cont.parentElement && cont.parentElement.closest('article'))) return h;
    }
    const a = linkPermanente(article);
    return a ? a.getAttribute('href') : null;
  }

  function handleDePermanente(article) {
    const href = hrefPermanente(article);
    const m = href && href.match(RE_STATUS);
    const h = m && m[1].toLowerCase();
    return h && !RUTAS_RESERVADAS.has(h) ? h : null;
  }

  function esLinkDePerfil(a, handle) {
    const h = handleDeHref(a.getAttribute('href'));
    return !!h && (!handle || h === handle) && !/\/status\//.test(a.getAttribute('href') || '') && !a.querySelector('time');
  }

  function linkArroba(article) {
    for (const a of propios(article, 'a[href]')) {
      const t = (a.textContent || '').trim();
      if (/^@[A-Za-z0-9_]{1,15}$/.test(t) && esLinkDePerfil(a, t.slice(1).toLowerCase())) return a;
    }
    return null;
  }

  // Primer "@usuario" escrito del post (puede no ser un link)
  function arrobaEscrita(article) {
    const w = document.createTreeWalker(article, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const t = (n.nodeValue || '').trim();
      if (!/^@[A-Za-z0-9_]{1,15}$/.test(t)) continue;
      const el = n.parentElement;
      if (!el || el.closest('[data-testid="tweetText"], div[lang]')) continue; // menciones dentro del texto
      const ambito = el.closest(`article, ${SEL_CITADO}`);
      if (ambito && ambito !== article) continue; // es de un post citado
      return { el, handle: t.slice(1).toLowerCase() };
    }
    return null;
  }

  // Link del nombre visible: link al perfil del autor con texto que no es el @
  function linkNombre(article) {
    const t = article.querySelector('[data-testid="User-Name"]');
    const handle = autorDe(article);
    const base = t ? [...t.querySelectorAll('a[href]')] : propios(article, 'a[href]');
    for (const l of base) {
      const txt = (l.textContent || '').trim();
      if (txt && !txt.startsWith('@') && esLinkDePerfil(l, handle)) return l;
    }
    return null;
  }

  // Bloque con el nombre visible y el @ del autor
  function nombreDe(article) {
    const t = article.querySelector('[data-testid="User-Name"]');
    if (t) return t;
    const nombre = linkNombre(article);
    const arroba = linkArroba(article) || (arrobaEscrita(article) || {}).el || linkPermanente(article);
    if (!nombre) return arroba ? arroba.parentElement : null;
    if (!arroba) return nombre.parentElement;
    // El ancestro común más cercano de los dos
    let el = nombre.parentElement;
    while (el && el !== article && !el.contains(arroba)) el = el.parentElement;
    return el && el !== article ? el : nombre.parentElement;
  }

  // Contenedor de cada post en la lista (lo que se oculta)
  function celdaDe(article) {
    const c = article.closest('[data-testid="cellInnerDiv"]');
    if (c) return c;
    // Rediseño: un <li> por entrada; si el <li> tiene una cadena de varios posts, se oculta solo este
    const li = article.closest('li');
    if (li) {
      const postsDelItem = [...li.querySelectorAll('article')].filter(esPostPrincipal);
      if (postsDelItem.length <= 1) return li;
      let el = article;
      while (el.parentElement && el.parentElement !== li &&
             [...el.parentElement.querySelectorAll('article')].filter(esPostPrincipal).length === 1) {
        el = el.parentElement;
      }
      return el;
    }
    // Sin <li>: se sube mientras el contenedor tenga un solo hijo (sin contar los carteles del script)
    const hijos = (n) => [...n.children].filter((x) => !x.classList.contains('x-limpio-pliegue')).length;
    let el = article;
    while (el.parentElement && el.parentElement !== document.body &&
           hijos(el.parentElement) === 1 && !el.parentElement.matches('main, section, [role="region"]')) {
      el = el.parentElement;
    }
    return el;
  }

  function articuloDe(celda) {
    if (celda.matches('article')) return celda;
    return [...celda.querySelectorAll('article')].find(esPostPrincipal) || null;
  }

  let celdasActuales = [];
  function listarCeldas() {
    const set = new Set(document.querySelectorAll('[data-testid="cellInnerDiv"]'));
    const listas = new Set();
    for (const art of document.querySelectorAll('article')) {
      if (!esPostPrincipal(art)) continue; // post citado adentro de otro
      const c = celdaDe(art);
      set.add(c);
      const item = c.closest('li') || c;
      if (item.parentElement) listas.add(item.parentElement);
    }
    // Entradas sin post (módulos como "A quién seguir") en las mismas listas
    for (const lista of listas) {
      for (const hijo of lista.children) {
        if (!hijo.matches('article') && !hijo.querySelector('article') && !hijo.classList.contains('x-limpio-pliegue')) set.add(hijo);
      }
    }
    return [...set];
  }

  const RE_REPOST = /(repost|retuit|retweet|reposte|compartio|volvio a publicar)/i;
  function autorDe(article) {
    const deLink = handleDePermanente(article);
    if (deLink) return deLink;
    const nombreViejo = article.querySelector('[data-testid="User-Name"]');
    if (nombreViejo) {
      for (const a of nombreViejo.querySelectorAll('a[href]')) {
        const h = handleDeHref(a.getAttribute('href'));
        if (h) return h;
      }
    }
    const arroba = linkArroba(article);
    if (arroba) return arroba.textContent.trim().slice(1).toLowerCase();
    const escrita = arrobaEscrita(article);
    if (escrita) return escrita.handle;
    // Primer link a un perfil que no sea el "Fulano reposteó"
    for (const a of propios(article, 'a[href]')) {
      if (RE_REPOST.test(textoSinTildes(a.textContent || ''))) continue;
      const h = handleDeHref(a.getAttribute('href'));
      if (h) return h;
    }
    return null;
  }

  function claveDe(article) {
    const href = hrefPermanente(article);
    const m = href && href.match(RE_STATUS);
    return m ? `/${m[1]}/status/${m[2]}` : (article.textContent || '').slice(0, 80);
  }

  const cacheAnuncios = new Map();
  const RE_HORA = /^(\d+\s?(s|m|h|d|min|seg|hs?)|now|ahora|\d{1,2}\s+[a-z]{3,}\.?(\s+\d{4})?|[a-z]{3,}\.?\s+\d{1,2}(,\s*\d{4})?)$/i;
  function tieneHora(article) {
    if (propios(article, 'time').length) return true;
    for (const a of propios(article, 'a[href*="/status/"]')) {
      if (/-time$/.test(a.id || '')) return true;
      if (RE_HORA.test((a.textContent || '').trim())) return true;
    }
    return false;
  }
  const RE_ANUNCIO_DE = /^(ad|anuncio|publicidad|promocionado|patrocinado|promoted|sponsored)\s+(from|de|por|by)\b/;
  function esAnuncio(article, clave) {
    if (article.closest('[data-key^="promoted"], [data-key*="promoted-tweet"]')) return true;
    if (cacheAnuncios.has(clave)) return cacheAnuncios.get(clave);
    let res = false;
    const w = document.createTreeWalker(article, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const t = normalizar(n.nodeValue);
      if (!t || t.length > 120) continue;
      const el = n.parentElement;
      if (el && el.closest('[data-testid="tweetText"], div[lang]')) continue;
      if (t.length <= 20 && ETIQUETAS_ANUNCIO_EXACTAS.includes(t)) { res = true; break; }
      // En el celular X pone "Ad from banco.com.ar" debajo del anuncio
      if (RE_ANUNCIO_DE.test(t) || (el && RE_ANUNCIO_DE.test(normalizar(el.textContent || '').slice(0, 120)))) { res = true; break; }
    }
    // En el celular los anuncios no tienen la hora ("· 3h") al lado del nombre; los posts sí
    if (!res && !/\/status\//.test(location.pathname) && esPostPrincipal(article) &&
        nombreDe(article) && propios(article, '[data-engagement-action], [role="group"]').length && !tieneHora(article)) {
      return true; // no se guarda en caché: es una señal más débil
    }
    // Solo se recuerda cuando el post ya cargó su texto o su usuario
    if (res || nombreDe(article)) cacheAnuncios.set(clave, res);
    if (cacheAnuncios.size > 3000) cacheAnuncios.clear();
    return res;
  }

  // Tilde azul pago: excluye el dorado (organizaciones) y el gris (gobiernos)
  function esVerificadoPago(article) {
    // X 2026: el ícono es un <use> del sprite: premium = pago; business = empresa; government = gobierno
    for (const u of propios(article, 'svg use')) {
      const ref = u.getAttribute('href') || u.getAttribute('xlink:href') || '';
      if (/verified-premium/.test(ref)) return true;
      if (/verified-(business|government)/.test(ref)) return false;
    }
    const nombre = nombreDe(article);
    const icono = nombre && nombre.querySelector('[data-testid="icon-verified"], svg[aria-label*="erificad"], svg[aria-label*="Verified"]');
    if (!icono) return false;
    if (icono.querySelector('linearGradient') || /url\(/.test(icono.getAttribute('fill') || '')) return false;
    const m = getComputedStyle(icono).color.match(/\d+/g);
    if (!m) return true;
    const [r, g, b] = m.map(Number);
    return b > 150 && b - r > 80 && b - g > 20;
  }

  // Si estás mirando el perfil o un post de esa cuenta a propósito, no se oculta
  function esCuentaAbierta(handle) {
    const m = location.pathname.match(/^\/([A-Za-z0-9_]{1,15})(?:\/|$)/);
    return !!m && m[1].toLowerCase() === handle;
  }

  // Post principal de la conversación abierta (las respuestas vienen después)
  function postPrincipal() {
    const m = location.pathname.match(/^\/[A-Za-z0-9_]{1,15}\/status\/(\d+)/);
    if (!m) return null;
    const principales = [...document.querySelectorAll('article')].filter(esPostPrincipal);
    // El post cuyo link permanente es el de la dirección abierta
    for (const art of principales) {
      if (claveDe(art).endsWith(`/status/${m[1]}`)) return celdaDe(art);
    }
    for (const t of document.querySelectorAll(`a[href*="/status/${m[1]}"] time`)) {
      const art = t.closest('article');
      if (art) return celdaDe(art);
    }
    // Respaldo: el primer post de autor de la dirección
    const autor = location.pathname.split('/')[1].toLowerCase();
    const delAutor = principales.find((a) => autorDe(a) === autor);
    return delAutor ? celdaDe(delAutor) : null;
  }

  function esListaDeCuentas() {
    return /\/(followers|following|verified_followers|followers_you_follow|likes|retweets|quotes|members|subscriptions|creator-subscriptions)\/?$/
      .test(location.pathname) || /^\/(search|notifications|i\/lists|i\/connect_people)/.test(location.pathname);
  }

  // ---------- Banderas ----------
  function ponerBandera(article, handle, pais) {
    const nombre = nombreDe(article);
    if (!nombre) return;
    const enlaceNombre = linkNombre(article);
    const fila = nombre.firstElementChild || nombre;
    const motivos = motivosSospecha(handle);
    const bandera = OPCIONES.mostrarBanderas && pais ? banderaDe(pais) : '';
    const firma = handle + '|' + bandera + '|' + motivos.join(' ');
    let span = nombre.querySelector('[data-x-limpio-bandera]');
    if (span && span.getAttribute('data-firma') === firma) return;
    if (span) span.remove();
    if (!bandera && !motivos.length) return;
    span = document.createElement('span');
    span.setAttribute('data-x-limpio-bandera', '');
    span.setAttribute('data-firma', firma);
    span.title = pais || '';
    span.textContent = bandera;
    if (motivos.length) {
      const aviso = document.createElement('span');
      aviso.setAttribute('data-x-limpio-aviso', '');
      aviso.textContent = '⚠️';
      aviso.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        mostrarAviso('@' + handle, motivos);
      }, true);
      span.appendChild(aviso);
    }
    if (enlaceNombre && enlaceNombre.parentElement && !nombre.matches('[data-testid="User-Name"]')) enlaceNombre.after(span);
    else fila.appendChild(span);
  }

  function mostrarAviso(titulo, lineas) {
    const viejo = document.getElementById('x-limpio-panel');
    if (viejo) viejo.remove();
    const panel = document.createElement('div');
    panel.id = 'x-limpio-panel';
    const caja = document.createElement('div');
    caja.className = 'caja';
    for (const [cls, texto] of [['titulo', titulo], ...lineas.map((l) => ['', l])]) {
      const p = document.createElement('p');
      if (cls) p.className = cls;
      p.textContent = texto;
      caja.appendChild(p);
    }
    const cerrar = document.createElement('button');
    cerrar.type = 'button';
    cerrar.textContent = 'Cerrar';
    cerrar.addEventListener('click', () => panel.remove());
    caja.appendChild(cerrar);
    panel.appendChild(caja);
    panel.addEventListener('click', (e) => { if (e.target === panel) panel.remove(); });
    document.body.appendChild(panel);
  }

  // ---------- Spam con gancho y cuentas sin foto ----------
  function textoSinTildes(s) {
    return String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }

  function esSpam(article) {
    const tt = textoEl(article);
    if (!tt) return false;
    const t = textoSinTildes(tt.textContent);
    return SPAM_CON_GANCHO.some((re) => re.test(t));
  }

  function sinFoto(article) {
    const avatar = article.querySelector('[data-testid="Tweet-User-Avatar"]') || article;
    const img = avatar.querySelector('img[src*="profile_images"], img[src*="default_profile"]');
    return !!(img && /default_profile/.test(img.getAttribute('src') || ''));
  }

  // ---------- Contador de notificaciones (no el de mensajes) ----------
  function ocultarContadores() {
    if (!OPCIONES.ocultarContadorNotificaciones) return;
    const links = document.querySelectorAll('a[href="/notifications"], a[data-testid="AppTabBar_Notifications_Link"]');
    for (const link of links) {
      for (const el of link.querySelectorAll('div, span')) {
        if (el.closest('svg') || el.querySelector('svg')) continue;
        const t = (el.textContent || '').trim();
        const conFondo = getComputedStyle(el).backgroundColor;
        const esPunto = t === '' && conFondo && !/rgba\(0, 0, 0, 0\)|transparent/.test(conFondo);
        if (/^\d+\+?$/.test(t) || esPunto) el.setAttribute(ATTR, 'contador');
      }
    }
    const limpio = document.title.replace(/^\(\d+\+?\)\s*/, '');
    if (limpio !== document.title) document.title = limpio;
  }

  // ---------- Decisión por post ----------
  // ---------- Tildes azules insistentes ----------
  // Un tilde azul pago no se oculta por responder una vez: solo si responde muchas veces
  // en el mismo post o aparece respondiendo en muchas conversaciones distintas en el día.
  const respuestasPorPost = new Map(); // conversación -> Map(@ -> Set(posts))
  const CLAVE_INSISTENTES = 'xLimpioInsistentes';
  const DIA = 24 * 3600 * 1000;
  let insistentes = {};                // @ -> { conversación: fecha }
  try { insistentes = JSON.parse(localStorage.getItem(CLAVE_INSISTENTES) || '{}') || {}; } catch (_) { insistentes = {}; }
  let marcadosEnPost = {};             // 'conversación|@' -> fecha
  try { marcadosEnPost = JSON.parse(localStorage.getItem('xLimpioInsistentesPost') || '{}') || {}; } catch (_) { marcadosEnPost = {}; }
  let timerInsistentes = null;
  function guardarInsistentes() {
    clearTimeout(timerInsistentes);
    timerInsistentes = setTimeout(() => {
      const desde = Date.now() - DIA;
      for (const h of Object.keys(insistentes)) {
        for (const [c, t] of Object.entries(insistentes[h])) if (t < desde) delete insistentes[h][c];
        if (!Object.keys(insistentes[h]).length) delete insistentes[h];
      }
      for (const [k, t] of Object.entries(marcadosEnPost)) if (t < desde) delete marcadosEnPost[k];
      try {
        localStorage.setItem(CLAVE_INSISTENTES, JSON.stringify(insistentes));
        localStorage.setItem('xLimpioInsistentesPost', JSON.stringify(marcadosEnPost));
      } catch (_) { /* sin espacio */ }
    }, 2000);
  }
  function idConversacion(principal) {
    const m = location.pathname.match(/\/status\/(\d+)/);
    if (m) return m[1];
    const a = principal && articuloDe(principal);
    return (a && claveDe(a)) || '';
  }
  function conversacionesDelDia(handle) {
    const reg = insistentes[handle];
    if (!reg) return 0;
    const desde = Date.now() - DIA;
    let n = 0;
    for (const t of Object.values(reg)) if (t >= desde) n++;
    return n;
  }
  // Anota la respuesta y devuelve cuántas lleva ese @ en este post
  function anotarRespuestaVerificada(handle, conv, clave) {
    if (!conv) return 0;
    let porHandle = respuestasPorPost.get(conv);
    if (!porHandle) { porHandle = new Map(); respuestasPorPost.set(conv, porHandle); }
    let posts = porHandle.get(handle);
    if (!posts) { posts = new Set(); porHandle.set(handle, posts); }
    if (!posts.has(clave)) {
      posts.add(clave);
      // Al pasar el límite queda marcado en esa conversación (guardado): de ahí en más sale oculto
      if (posts.size > OPCIONES.maxRespuestasVerificadoPorPost && !marcadosEnPost[conv + '|' + handle]) {
        marcadosEnPost[conv + '|' + handle] = Date.now();
        guardarInsistentes();
        programarEscaneo();
      }
    }
    if (marcadosEnPost[conv + '|' + handle]) return Infinity;
    const reg = insistentes[handle] || (insistentes[handle] = {});
    if (!reg[conv]) {
      reg[conv] = Date.now();
      guardarInsistentes();
      if (conversacionesDelDia(handle) === OPCIONES.conversacionesVerificadoPorDia) programarEscaneo();
    }
    return posts.size;
  }

  function decidir(celda, article, clave, principal) {
    if (OPCIONES.ocultarAnuncios && esAnuncio(article, clave)) return 'anuncio';

    const handle = autorDe(article);
    if (!handle || handle === miHandle) return null;
    enPantalla.add(handle);

    const pais = leerPais(handle);
    if (pais === undefined) encolarPais(handle);
    // Perfil (ubicación de la bio) para el aviso de ubicación sospechosa
    const pideAviso = OPCIONES.avisoUbicacionSospechosa && pais && CODIGOS.has(normalizar(pais));
    const pidePerfil = pideAviso || OPCIONES.ocultarPorBanderaOUbicacion || OPCIONES.ocultarCuentasMaquina ||
      OPCIONES.resaltarCuentasQueSigo;
    if (pidePerfil && leerSigue(handle) === undefined) {
      encolarPerfil(handle);
    }
    if (OPCIONES.mostrarBanderas || OPCIONES.avisoUbicacionSospechosa) ponerBandera(article, handle, pais);
    if (OPCIONES.normalizarHumo) normalizarTexto(article, clave);

    // Plegados (se ven tocando el cartel): spoilers y Notas de la Comunidad
    if (modoSinSpoilers()) {
      const tema = temaSpoiler(article);
      if (tema) { ultimoTemaSpoiler = tema; return 'spoiler'; }
    }
    if (OPCIONES.plegarNotasDeLaComunidad && tieneNota(article)) return 'nota';

    if (permitidas.has(handle)) return null; // cuentas que marcaste para no ocultar
    if (esCuentaAbierta(handle)) return null;
    if (OPCIONES.ocultarImpostoresDePeriodistas && esImpostor(article, handle)) return siNoLoSigo(handle, 'impostor');

    if (OPCIONES.ocultarSpamConGancho && esSpam(article)) return siNoLoSigo(handle, 'spam');
    if (OPCIONES.ocultarSinFotoDePerfil && sinFoto(article)) return siNoLoSigo(handle, 'sinfoto');

    // Filtro por país
    if (OPCIONES.filtrarPorPais && pais && estaBloqueado(pais)) {
      if (!OPCIONES.excepcionCuentasQueSigo) return 'pais';
      const sigue = leerSigue(handle);
      if (sigue === true) return null;
      if (sigue === undefined) encolarSigue(handle);
      return 'pais'; // oculto mientras se confirma si lo seguís
    }

    // Bandera o ubicación de un país bloqueado, aunque tenga sede en otro lado
    if (OPCIONES.ocultarPorBanderaOUbicacion && origenBloqueado(article, handle)) return siNoLoSigo(handle, 'bandera');
    if (OPCIONES.ocultarEngagementBait && esBait(article)) return siNoLoSigo(handle, 'bait');
    if (OPCIONES.ocultarInsultosViolentos && esViolento(article)) return siNoLoSigo(handle, 'violento');
    if (OPCIONES.ocultarAlarmismo && esAlarmista(article, clave)) return siNoLoSigo(handle, 'alarmismo');
    if (OPCIONES.ocultarVaguePosting && esVague(article, handle)) return siNoLoSigo(handle, 'vague');
    if (OPCIONES.ocultarGrok) {
      if (handle === 'grok') return 'grok';
      if (invocaGrok(article)) return siNoLoSigo(handle, 'grok');
    }
    if (OPCIONES.ocultarVideosIAGenericos && esVideoIA(article)) return siNoLoSigo(handle, 'videoia');
    if (OPCIONES.ocultarHilosDeGuru && esHiloGuru(article)) return siNoLoSigo(handle, 'guru');
    if (OPCIONES.ocultarEncuestasDeNoSeguidos && esEncuesta(article)) return siNoLoSigo(handle, 'encuesta');
    if (OPCIONES.ocultarCuentasMaquina && postsPorDia(handle) > OPCIONES.maxPostsPorDia) return siNoLoSigo(handle, 'maquina');

    const meta = cache[handle] || {};
    const esRespuesta = !!principal && celda !== principal &&
      !!(principal.compareDocumentPosition(celda) & Node.DOCUMENT_POSITION_FOLLOWING);

    // Cuentas que se cambiaron el @ muchas veces (en cualquier parte)
    // Muchos cambios de @ y el último hace poco (cambiarse el @ hace años es común y no delata nada)
    if (OPCIONES.ocultarMuchosCambiosDeNombre && pais !== undefined &&
        typeof meta.n === 'number' && meta.n >= OPCIONES.maxCambiosDeNombre &&
        meta.nl > 0 && Date.now() - meta.nl < OPCIONES.mesesCambioReciente * 30.44 * 24 * 3600 * 1000) {
      return siNoLoSigo(handle, 'nombres');
    }

    if (esRespuesta) {
      // Tildes azules pagos que no seguís, solo si insisten (el autor del post nunca cuenta)
      if (OPCIONES.ocultarRespuestasVerificados && esVerificadoPago(article)) {
        const autorPost = autorDe(articuloDe(principal));
        if (handle !== autorPost) {
          const enEste = anotarRespuestaVerificada(handle, idConversacion(principal), clave);
          if (enEste > OPCIONES.maxRespuestasVerificadoPorPost ||
              conversacionesDelDia(handle) >= OPCIONES.conversacionesVerificadoPorDia) {
            return siNoLoSigo(handle, 'verificado');
          }
        }
      }
      // Respuestas de cuentas nuevas que no seguís
      if (OPCIONES.ocultarRespuestasCuentasNuevas && pais !== undefined && meta.c > 0 &&
          Date.now() - meta.c < OPCIONES.mesesCuentaNueva * 30.44 * 24 * 3600 * 1000) {
        return siNoLoSigo(handle, 'nueva');
      }
      // Respuestas en idiomas que no leés y que X no tradujo
      if (OPCIONES.ocultarRespuestasOtrosIdiomas && esOtroIdioma(article)) return siNoLoSigo(handle, 'idioma');
    }

    // Noticias repetidas (en prueba): fuera de las conversaciones
    if (OPCIONES.plegarNoticiasRepetidas && !principal && !/\/status\//.test(location.pathname)) {
      const r = repetidoDe(article, clave, handle);
      if (r) { ultimoRepetidoDe = r.de; return 'repetido'; }
    }
    return null;
  }

  // Oculta salvo que sigas a la cuenta (mientras se confirma, queda oculto)
  function siNoLoSigo(handle, motivo) {
    const sigue = leerSigue(handle);
    if (sigue === true) return null;
    if (sigue === undefined) encolarSigue(handle);
    return motivo;
  }

  function contarOculto(motivo, clave) {
    if (motivo === 'anuncio') estado.anuncios.add(clave);
    else if (motivo === 'pais') estado.porPais.add(clave);
    else if (motivo === 'verificado') estado.verificados.add(clave);
    else if (motivo === 'nueva') estado.nuevas.add(clave);
    else if (motivo === 'nombres') estado.nombres.add(clave);
    else if (motivo === 'spam') estado.spam.add(clave);
    else if (motivo === 'sinfoto') estado.sinFoto.add(clave);
    else if (motivo === 'bandera') estado.bandera.add(clave);
    else if (motivo === 'bait') estado.bait.add(clave);
    else if (motivo === 'violento') estado.violentos.add(clave);
    else if (motivo === 'alarmismo') estado.alarmismo.add(clave);
    else if (motivo === 'vague') estado.vague.add(clave);
    else if (motivo === 'impostor') estado.impostores.add(clave);
    else if (motivo === 'nota') estado.notas.add(clave);
    else if (motivo === 'spoiler') estado.spoilers.add(clave);
    else if (motivo === 'videoia') estado.videoIA.add(clave);
    else if (motivo === 'grok') estado.grok.add(clave);
    else if (motivo === 'idioma') estado.idioma.add(clave);
    else if (motivo === 'guru') estado.guru.add(clave);
    else if (motivo === 'repetido') estado.repetidos.add(clave);
    else if (motivo === 'encuesta') estado.encuestas.add(clave);
    else if (motivo === 'maquina') estado.maquinas.add(clave);
  }

  function evaluarCelda(celda, principal) {
    const article = articuloDe(celda);
    if (!article) {
      if (OPCIONES.ocultarModulos) evaluarModulo(celda);
      return;
    }
    const clave = claveDe(article);
    if (celda.getAttribute('data-x-limpio-clave') !== clave) {
      celda.setAttribute('data-x-limpio-clave', clave); // X recicla celdas al hacer scroll
    }
    let motivo = decidir(celda, article, clave, principal);
    // Plegados que ya tocaste para ver
    if (plegable(motivo) && celda.getAttribute('data-x-limpio-ver') === clave) motivo = null;

    // Un post que ya se dibujó a la vista no se oculta después: X dejaría su lugar en negro.
    // La decisión queda guardada y el próximo post de esa cuenta sale ya oculto.
    const nuevoEstado = motivo ? (plegable(motivo) ? 'plegado' : motivo) : null;
    const yaMostrado = celda.getAttribute('data-x-limpio-mostrado') === clave;
    // Excepción: en una conversación, el tilde azul que insiste se oculta aunque ya se haya visto
    const excepcion = motivo === 'verificado' && /\/status\//.test(location.pathname);
    if (yaMostrado && nuevoEstado && celda.getAttribute(ATTR) !== nuevoEstado && !excepcion) return;
    // Se marca como mostrado recién cuando el post está completo (autor y botones cargados)
    if (!motivo && autorDe(article) && propios(article, '[data-engagement-action], [role="group"]').length) {
      celda.setAttribute('data-x-limpio-mostrado', clave);
    }

    let pliegue = celda.querySelector(':scope > .x-limpio-pliegue');
    if (pliegue && (!plegable(motivo) || pliegue.getAttribute('data-clave') !== clave)) { pliegue.remove(); pliegue = null; }

    if (motivo) {
      const valor = plegable(motivo) ? 'plegado' : motivo;
      if (celda.getAttribute(ATTR) !== valor) celda.setAttribute(ATTR, valor);
      if (plegable(motivo) && !pliegue) {
        pliegue = document.createElement('div');
        pliegue.className = 'x-limpio-pliegue';
        pliegue.setAttribute('data-clave', clave);
        pliegue.textContent = etiquetaPliegue(motivo) + ' · Tocá para ver';
        const motivoPliegue = motivo;
        pliegue.addEventListener('click', (e) => {
          e.preventDefault(); e.stopPropagation();
          medir(motivoPliegue, 'ver', clave);
          celda.setAttribute('data-x-limpio-ver', clave);
          programarEscaneo();
        }, true);
        celda.insertBefore(pliegue, celda.firstChild);
      }
      contarOculto(motivo, clave);
      medir(motivo, 'n', clave);
      registrar(motivo, clave, autorDe(article), article);
    } else if (celda.hasAttribute(ATTR)) {
      celda.removeAttribute(ATTR);
    }
    if (OPCIONES.ocultarLikesYVistas) { ocultarVistasEnTexto(article); ocultarNumerosLike(article); }
    if (OPCIONES.resaltarCuentasQueSigo) {
      const h = autorDe(article);
      const sigo = !!h && h !== miHandle && leerSigue(h) === true;
      if (sigo !== article.hasAttribute('data-x-limpio-sigo')) {
        if (sigo) article.setAttribute('data-x-limpio-sigo', ''); else article.removeAttribute('data-x-limpio-sigo');
      }
    }
  }

  function lineasMedicion() {
    const filas = Object.entries(medicion.m).filter(([, r]) => r.n > 0).sort((a, b) => b[1].n - a[1].n);
    if (!filas.length) return [];
    const desde = new Date(medicion.desde).toLocaleDateString([], { day: '2-digit', month: '2-digit' });
    return [['', `Medición desde el ${desde} (ocultados · "ver" · "No ocultar más"):`]].concat(filas.map(([m, r]) => {
      const dudas = r.n ? Math.round(100 * ((r.ver || 0) + (r.no || 0)) / r.n) : 0;
      return ['', `  ${NOMBRES_MOTIVO[m] || m}${enPrueba(m) ? ' (en prueba)' : ''}: ${r.n} · ${r.ver || 0} · ${r.no || 0}  (${dudas}% con dudas)`];
    }));
  }

  // ---------- Reglas en prueba y medición ----------
  // Una regla "en prueba" pliega (con botón para ver) en vez de ocultar. Para todas las reglas se
  // cuenta cuántos posts tocó, cuántas veces tocaste "ver" y cuántas "No ocultar más": así se
  // sabe con datos cuáles se equivocan.
  const enPrueba = (m) => (OPCIONES.reglasEnPrueba || []).includes(m);
  const plegable = (m) => !!m && (!!PLEGADOS[m] || enPrueba(m));
  const etiquetaPliegue = (m) => PLEGADOS[m] ? PLEGADOS[m]() : `${NOMBRES_MOTIVO[m] || m} (regla en prueba)`;
  const CLAVE_MEDICION = 'xLimpioMedicion';
  let medicion = null;
  try { medicion = JSON.parse(localStorage.getItem(CLAVE_MEDICION) || 'null'); } catch (_) { medicion = null; }
  if (!medicion || typeof medicion !== 'object' || !medicion.m) medicion = { desde: Date.now(), m: {} };
  // Posts ya contados (guardados, para no volver a contarlos al recargar); se recuerdan los últimos 3000
  if (!Array.isArray(medicion.k)) medicion.k = [];
  const medidos = new Set(medicion.k);
  let timerMedicion = null;
  function medir(motivo, campo, clave) {
    if (!motivo) return;
    if (campo === 'n') {
      const k = motivo + '|' + clave;
      if (medidos.has(k)) return;
      medidos.add(k);
      medicion.k.push(k);
      if (medicion.k.length > 3000) medidos.delete(medicion.k.shift());
    }
    const r = medicion.m[motivo] || (medicion.m[motivo] = { n: 0, ver: 0, no: 0 });
    r[campo] = (r[campo] || 0) + 1;
    clearTimeout(timerMedicion);
    timerMedicion = setTimeout(() => {
      try { localStorage.setItem(CLAVE_MEDICION, JSON.stringify(medicion)); } catch (_) { /* sin espacio */ }
    }, 1500);
  }

  let ultimoTemaSpoiler = '';
  let ultimoRepetidoDe = '';
  const PLEGADOS = {
    spoiler: () => `Posible spoiler (${ultimoTemaSpoiler})`,
    nota: () => 'Post con Nota de la Comunidad',
    repetido: () => `Noticia repetida (ya la publicó @${ultimoRepetidoDe})`
  };

  // ---------- Módulos de relleno ----------
  // Tarjeta de "A quién seguir" sin marcas: link a un perfil y un botón Seguir / Follow
  function esTarjetaDeCuenta(celda) {
    const boton = [...celda.querySelectorAll('button, [role="button"]')]
      .some((b) => /^(seguir|follow)$/i.test((b.textContent || '').trim()));
    return boton && [...celda.querySelectorAll('a[href]')].some((a) => handleDeHref(a.getAttribute('href')));
  }
  function evaluarModulo(celda) {
    if (celda.getAttribute(ATTR) === 'modulo') return;
    let ocultar = false;
    if (celda.querySelector('a[href^="/i/connect_people"], a[href*="/i/premium"], a[href*="/i/verified"], a[href^="/i/grok"]')) {
      ocultar = true;
    } else if ((celda.querySelector('[data-testid="UserCell"]') || esTarjetaDeCuenta(celda)) && !esListaDeCuentas()) {
      ocultar = true; // tarjetas de "A quién seguir" dentro del feed o de un perfil
    } else {
      const w = document.createTreeWalker(celda, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = w.nextNode())) {
        const t = normalizar(n.nodeValue);
        if (t && t.length <= 40 && TITULOS_MODULOS.some((m) => t === m || t.startsWith(m))) { ocultar = true; break; }
      }
    }
    if (ocultar) {
      celda.setAttribute(ATTR, 'modulo');
      estado.modulos++;
    }
  }

  function ocultarTendenciasPromocionadas() {
    for (const trend of document.querySelectorAll('[data-testid="trend"]')) {
      if (trend.getAttribute(ATTR)) continue;
      const w = document.createTreeWalker(trend, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = w.nextNode())) {
        const t = normalizar(n.nodeValue);
        if (ETIQUETAS_TENDENCIA_PROMO.some((e) => t === e || t.startsWith(e + ' '))) {
          (trend.closest('[data-testid="cellInnerDiv"]') || trend).setAttribute(ATTR, 'anuncio');
          break;
        }
      }
    }
  }

  // ---------- Números de Me gusta sin marcas data-testid ----------
  const RE_BOTON_LIKE = /(me gusta|like)/i;
  function ocultarNumerosLike(article) {
    for (const b of article.querySelectorAll('[role="group"] button[aria-label], [role="group"] [role="button"][aria-label]')) {
      if (!RE_BOTON_LIKE.test(b.getAttribute('aria-label') || '')) continue;
      for (const el of b.querySelectorAll('span')) {
        if (/^[\d.,]+\s*(mil|k|m|mill\.?)?$/i.test((el.textContent || '').trim()) && !el.querySelector('span')) {
          if (el.getAttribute(ATTR) !== 'metrica') el.setAttribute(ATTR, 'metrica');
        }
      }
    }
  }

  // ---------- Explorar: solo la barra de búsqueda (rediseño sin data-testid) ----------
  function vaciarExplorar() {
    if (!/^\/explore\/?(tabs\/.*)?$/.test(location.pathname)) return;
    const main = document.querySelector('main');
    if (!main) return;
    for (const el of main.querySelectorAll('li, [role="tablist"]')) {
      if (el.closest('[role="listbox"], [role="dialog"], form') || el.querySelector('input, [role="search"]')) continue;
      if (el.getAttribute(ATTR) !== 'modulo') el.setAttribute(ATTR, 'modulo');
    }
  }

  // ---------- Vistas que aparecen como texto (post abierto) ----------
  const ETIQUETAS_VISTAS = ['visualizaciones', 'visualizacion', 'vistas', 'views', 'view', 'reproducciones'];
  function ocultarVistasEnTexto(article) {
    const w = document.createTreeWalker(article, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const t = normalizar(n.nodeValue);
      if (!ETIQUETAS_VISTAS.includes(t)) continue;
      const el = n.parentElement;
      if (!el || el.closest('[data-testid="tweetText"], div[lang]')) continue;
      const cont = el.parentElement && el.parentElement.textContent.length < 40 ? el.parentElement : el;
      if (cont.getAttribute(ATTR) !== 'metrica') cont.setAttribute(ATTR, 'metrica');
    }
  }

  // ---------- Escaneo ----------
  const diag = { celdas: 0, posts: 0, conAutor: 0, articulosSueltos: 0, escaneos: 0, errorJS: '' };
  function anotarError(donde, e) {
    if (diag.errorJS) return;
    const linea = String((e && e.stack) || '').split('\n').find((l) => /\d+:\d+/.test(l)) || '';
    diag.errorJS = `${donde}: ${(e && e.name) || 'Error'}: ${(e && e.message) || e} ${linea.trim()}`.slice(0, 300);
  }

  function escanear() {
    try {
      escanearSinProteger();
    } catch (e) {
      anotarError('escaneo', e);
      actualizarBoton();
    }
  }

  function escanearSinProteger() {
    diag.escaneos++;
    enPantalla = new Set();
    resolverMiHandle().catch((e) => anotarError('mi usuario', e));
    const principal = postPrincipal();
    aprenderVague(principal);
    const celdas = listarCeldas();
    celdasActuales = celdas;
    principalActual = principal;
    diag.celdas = celdas.length;
    diag.articulosSueltos = document.querySelectorAll('article').length;
    let posts = 0, conAutor = 0;
    diag.ejemplo = '';
    for (const celda of celdas) {
      const art = articuloDe(celda);
      if (art) {
        posts++;
        if (autorDe(art)) conAutor++;
        else if (!diag.ejemplo) {
          const hrefs = [...art.querySelectorAll('a[href]')].slice(0, 4).map((a) => a.getAttribute('href')).join(' ');
          diag.ejemplo = `sin autor: links [${hrefs}] · hora ${art.querySelector('time') ? 'sí' : 'no'} · ` +
            `@ ${arrobaEscrita(art) ? 'sí' : 'no'}`;
        }
      }
      try { evaluarCelda(celda, principal); } catch (e) { anotarError('post', e); }
    }
    diag.posts = posts;
    diag.conAutor = conAutor;
    if (OPCIONES.plegarNoticiasRepetidas) marcarOriginales();
    if (OPCIONES.ocultarAnuncios) ocultarTendenciasPromocionadas();
    if (OPCIONES.ocultarModulos) vaciarExplorar();
    ocultarContadores();
    document.documentElement.setAttribute('data-x-limpio-ruta',
      /^\/explore\/?(tabs\/.*)?$/.test(location.pathname) ? 'explore' : 'otra');
    actualizarBoton();
  }

  let programado = false;
  // Los posts nuevos se evalúan apenas X los agrega, antes de que los mida y los dibuje:
  // así un post oculto no deja un hueco negro ni hace saltar la lista (sobre todo en el iPhone)
  let principalActual = null;
  function alAgregar(mutaciones) {
    const nuevas = new Set();
    for (const m of mutaciones) {
      for (const n of m.addedNodes) {
        if (n.nodeType !== 1) continue;
        if (n.closest('#x-limpio-panel, #x-limpio-boton, .x-limpio-pliegue, [data-x-limpio-bandera]')) continue;
        const arts = n.matches('article') ? [n] : n.querySelectorAll('article');
        for (const a of arts) {
          try { if (esPostPrincipal(a)) nuevas.add(celdaDe(a)); } catch (_) { /* sigue */ }
        }
      }
    }
    for (const c of nuevas) {
      try { if (c && c.isConnected) evaluarCelda(c, principalActual); } catch (e) { anotarError('post', e); }
    }
    programarEscaneo();
  }

  function programarEscaneo() {
    if (programado) return;
    programado = true;
    setTimeout(() => { programado = false; escanear(); }, 200);
  }

  // ---------- Estilos ----------
  const reglas = [`
    [${ATTR}="anuncio"], [${ATTR}="pais"], [${ATTR}="verificado"], [${ATTR}="modulo"],
    [${ATTR}="nueva"], [${ATTR}="nombres"], [${ATTR}="spam"], [${ATTR}="sinfoto"],
    [${ATTR}="bandera"], [${ATTR}="bait"], [${ATTR}="contador"],
    [${ATTR}="violento"], [${ATTR}="alarmismo"], [${ATTR}="vague"], [${ATTR}="impostor"],
    [${ATTR}="videoia"], [${ATTR}="grok"], [${ATTR}="idioma"], [${ATTR}="guru"],
    [${ATTR}="encuesta"], [${ATTR}="maquina"],
    [${ATTR}="plegado"] > article { display: none !important; }
    .x-limpio-pliegue {
      padding: 12px 16px; font: 500 14px -apple-system, system-ui, sans-serif; color: #71767b;
      border-bottom: 1px solid rgba(113,118,123,.25); cursor: pointer;
    }
    [data-testid="tweetText"] img[alt="🚨"], article div[lang] img[alt="🚨"] { display: none !important; }
    .x-limpio-repes { margin-left: 4px; font-size: 12px; color: #71767b; }
    article[data-x-limpio-sigo] { box-shadow: inset 3px 0 0 #1d9bf0; }
    [data-x-limpio-bandera] { margin-left: 4px; font-size: 14px; line-height: 1; }
    [data-x-limpio-aviso] { margin-left: 3px; cursor: pointer; }
  `];
  if (OPCIONES.ocultarModulos) reglas.push(`
    a[href^="/i/grok"], a[href*="/i/premium"], a[href*="/i/verified-choose"], a[href="/i/verified-orgs-signup"],
    button[aria-label*="Grok"], [data-testid="GrokDrawer"] { display: none !important; }
    html[data-x-limpio-ruta="explore"] [data-testid="primaryColumn"] [data-testid="cellInnerDiv"],
    html[data-x-limpio-ruta="explore"] [data-testid="primaryColumn"] [role="tablist"],
    [data-testid="sidebarColumn"] [aria-label*="Tendencias"], [data-testid="sidebarColumn"] [aria-label*="Trending"],
    [data-testid="sidebarColumn"] aside[aria-label*="seguir"], [data-testid="sidebarColumn"] aside[aria-label*="follow"]
    { display: none !important; }
  `);
  if (OPCIONES.ocultarLikesYVistas) reglas.push(`
    [data-testid="like"] [data-testid="app-text-transition-container"],
    [data-testid="unlike"] [data-testid="app-text-transition-container"] { visibility: hidden !important; }
    a[href$="/analytics"], [${ATTR}="metrica"] { display: none !important; }
  `);
  reglas.push(`
    #x-limpio-boton {
      position: fixed; left: 10px;
      bottom: calc(env(safe-area-inset-bottom, 0px) + 70px);
      z-index: 2147483646;
      font: 600 12px -apple-system, system-ui, sans-serif;
      padding: 6px 10px; border: none; border-radius: 14px;
      background: rgba(0,0,0,.55); color: #fff; opacity: .8;
    }
    #x-limpio-boton.error { background: #c0392b; opacity: 1; }
    #x-limpio-panel {
      position: fixed; inset: 0; z-index: 2147483647; background: rgba(0,0,0,.6);
      display: flex; align-items: center; justify-content: center;
      font-family: -apple-system, system-ui, sans-serif;
    }
    #x-limpio-panel .caja {
      width: min(320px, 85vw); padding: 20px; border-radius: 12px;
      background: #fff; color: #000; font-size: 14px; line-height: 1.5;
    }
    #x-limpio-panel .titulo { font-weight: 700; font-size: 16px; margin: 0 0 10px; }
    #x-limpio-panel p { margin: 0 0 4px; }
    #x-limpio-panel .err { color: #c0392b; margin-top: 8px; word-break: break-word; }
    #x-limpio-panel button.secundario { background: #536471; }
    #x-limpio-panel .caja { max-height: 80vh; overflow-y: auto; -webkit-overflow-scrolling: touch; }
    #x-limpio-panel .sub { margin-top: 14px; }
    #x-limpio-panel .diag { font-size: 12px; color: #f4212e; white-space: pre-line; word-break: break-word; margin-bottom: 8px; }
    #x-limpio-panel .fila { border-top: 1px solid rgba(113,118,123,.3); padding: 8px 0; }
    #x-limpio-panel .fila p { white-space: pre-line; font-size: 13px; }
    #x-limpio-panel button.chico { margin-top: 6px; padding: 6px 10px; width: auto; font-size: 12px; background: #1d9bf0; }
    #x-limpio-panel button:disabled { opacity: .5; }
    #x-limpio-panel .sub { font-weight: 700; }
    #x-limpio-panel .nota { font-size: 12px; opacity: .75; }
    #x-limpio-panel label.opcion { display: flex; gap: 8px; align-items: flex-start; padding: 5px 0; font-size: 14px; }
    #x-limpio-panel label.opcion input { margin-top: 3px; flex: none; }
    #x-limpio-panel .chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0; }
    #x-limpio-panel button.chip { width: auto; margin: 0; padding: 5px 9px; font-size: 13px; border-radius: 14px; background: #536471; }
    #x-limpio-panel .agregar { display: flex; gap: 6px; align-items: center; }
    #x-limpio-panel .agregar input { flex: 1; min-width: 0; padding: 8px; border-radius: 8px; border: 1px solid #8899a6; font-size: 16px; background: transparent; color: inherit; }
    #x-limpio-panel .agregar button.chico { margin-top: 0; }
    #x-limpio-panel button {
      margin-top: 14px; width: 100%; padding: 10px; border: none; border-radius: 8px;
      background: #1d9bf0; color: #fff; font: 600 14px -apple-system, system-ui, sans-serif;
    }
    @media (prefers-color-scheme: dark) {
      #x-limpio-panel .caja { background: #16181c; color: #e7e9ea; }
    }
  `);
  const estilo = document.createElement('style');
  estilo.textContent = reglas.join('\n');

  // ---------- Botón de estado ----------
  let boton = null;
  function montar() {
    const raiz = document.head || document.documentElement;
    if (raiz && !estilo.isConnected) raiz.appendChild(estilo);
    if (document.body && !(boton && boton.isConnected)) {
      boton = document.createElement('button');
      boton.id = 'x-limpio-boton';
      boton.type = 'button';
      boton.addEventListener('click', abrirPanel);
      document.body.appendChild(boton);
      actualizarBoton();
    }
  }

  function actualizarBoton() {
    if (!boton) return;
    const total = estado.anuncios.size + estado.porPais.size + estado.verificados.size +
      estado.nuevas.size + estado.nombres.size + estado.spam.size + estado.sinFoto.size +
      estado.bandera.size + estado.bait.size + estado.violentos.size + estado.alarmismo.size +
      estado.vague.size + estado.impostores.size + estado.notas.size + estado.spoilers.size +
      estado.videoIA.size + estado.grok.size + estado.idioma.size + estado.guru.size + estado.repetidos.size +
      estado.encuestas.size + estado.maquinas.size + estado.modulos;
    boton.textContent = `Filtro · ${total}` + (modoSinSpoilers() ? ' · sin spoilers' : '');
    boton.classList.toggle('error', (!!estado.error && Date.now() < esperarHasta) || !!diag.errorJS);
    if (diag.errorJS) boton.textContent += ' · error';
  }

  // ---------- Pantalla de ajustes ----------
  const ETIQUETAS_OPCIONES = [
    ['ocultarAnuncios', 'Anuncios'],
    ['filtrarPorPais', 'Ocultar por país de la cuenta'],
    ['excepcionCuentasQueSigo', 'No ocultar a quien seguís (por país)'],
    ['ocultarPorBanderaOUbicacion', 'Bandera o ubicación de un país bloqueado'],
    ['mostrarBanderas', 'Mostrar banderas al lado del nombre'],
    ['avisoUbicacionSospechosa', 'Aviso ⚠️ de ubicación sospechosa'],
    ['ocultarRespuestasVerificados', 'Tildes azules que insisten'],
    ['ocultarRespuestasCuentasNuevas', 'Respuestas de cuentas nuevas'],
    ['ocultarMuchosCambiosDeNombre', 'Cuentas con muchos cambios de @'],
    ['ocultarSpamConGancho', 'Spam con gancho'],
    ['ocultarSinFotoDePerfil', 'Cuentas sin foto de perfil'],
    ['ocultarEngagementBait', 'Engagement bait'],
    ['ocultarVaguePosting', 'Vague posting'],
    ['ocultarInsultosViolentos', 'Insultos violentos'],
    ['ocultarAlarmismo', 'Alarmismo'],
    ['ocultarImpostoresDePeriodistas', 'Impostores de periodistas'],
    ['ocultarVideosIAGenericos', 'Videos genéricos con IA'],
    ['ocultarGrok', 'Grok'],
    ['ocultarRespuestasOtrosIdiomas', 'Respuestas en otros idiomas'],
    ['ocultarHilosDeGuru', 'Hilos de gurú'],
    ['ocultarEncuestasDeNoSeguidos', 'Encuestas de cuentas que no seguís'],
    ['ocultarCuentasMaquina', 'Cuentas máquina'],
    ['plegarNotasDeLaComunidad', 'Plegar posts con Nota de la Comunidad'],
    ['plegarNoticiasRepetidas', 'Plegar noticias repetidas'],
    ['normalizarHumo', 'Bajar el humo de los titulares'],
    ['ocultarModulos', 'Módulos de relleno (A quién seguir, tendencias)'],
    ['ocultarLikesYVistas', 'Ocultar likes y vistas'],
    ['ocultarContadorNotificaciones', 'Ocultar el contador de notificaciones'],
    ['resaltarCuentasQueSigo', 'Línea celeste en cuentas que seguís']
  ];
  const MOTIVOS_PROBABLES = ['bait', 'vague', 'alarmismo', 'videoia', 'guru', 'violento', 'idioma', 'spam',
    'sinfoto', 'nueva', 'encuesta', 'maquina', 'grok', 'impostor', 'nombres', 'bandera', 'verificado'];

  function abrirAjustes() {
    const viejo = document.getElementById('x-limpio-panel');
    if (viejo) viejo.remove();
    const panel = document.createElement('div');
    panel.id = 'x-limpio-panel';
    const caja = document.createElement('div');
    caja.className = 'caja';
    const el = (tag, cls, texto) => {
      const e = document.createElement(tag);
      if (cls) e.className = cls;
      if (texto != null) e.textContent = texto;
      return e;
    };
    caja.appendChild(el('p', 'titulo', 'Ajustes'));
    caja.appendChild(el('p', 'nota', 'Se guardan en este dispositivo y se aplican al recargar la página.'));

    // Estado de trabajo (copia de lo que rige ahora)
    const o = {};
    for (const [k] of ETIQUETAS_OPCIONES) o[k] = !!OPCIONES[k];
    const prueba = new Set(OPCIONES.reglasEnPrueba || []);
    const paises = new Set(ajustes && Array.isArray(ajustes.paises) ? ajustes.paises : codigosDeLista(PAISES_ORIGINALES));
    let africa = !(ajustes && ajustes.africa === false);
    let surAsia = !(ajustes && ajustes.surAsia === false);

    const casilla = (texto, valor, alCambiar) => {
      const label = el('label', 'opcion');
      const c = document.createElement('input');
      c.type = 'checkbox';
      c.checked = valor;
      c.addEventListener('change', () => alCambiar(c.checked));
      label.appendChild(c);
      label.appendChild(el('span', '', texto));
      return label;
    };

    // Países
    caja.appendChild(el('p', 'sub', 'Países bloqueados'));
    const chips = el('div', 'chips');
    const pintarChips = () => {
      chips.textContent = '';
      for (const c of [...paises].sort((a, b) => nombreDePais(a).localeCompare(nombreDePais(b), 'es'))) {
        const chip = el('button', 'chip', `${String.fromCodePoint(...[...c].map((ch) => 0x1F1E6 + ch.charCodeAt(0) - 65))} ${nombreDePais(c)} ✕`);
        chip.type = 'button';
        chip.addEventListener('click', () => { paises.delete(c); pintarChips(); });
        chips.appendChild(chip);
      }
      if (!paises.size) chips.appendChild(el('span', 'nota', 'Ninguno'));
    };
    pintarChips();
    caja.appendChild(chips);
    const lista = document.createElement('datalist');
    lista.id = 'x-limpio-paises';
    for (const [c, nombres] of [...NOMBRES_REGION.porCodigo.entries()].sort((a, b) => a[1][0].localeCompare(b[1][0], 'es'))) {
      const op = document.createElement('option');
      op.value = nombres[0];
      op.setAttribute('data-codigo', c);
      lista.appendChild(op);
    }
    const agregar = el('div', 'agregar');
    const entrada = document.createElement('input');
    entrada.type = 'text';
    entrada.placeholder = 'Escribí un país (ej.: Brasil)';
    entrada.setAttribute('list', 'x-limpio-paises');
    const aviso = el('p', 'nota', '');
    const sumar = el('button', 'chico', 'Agregar');
    sumar.type = 'button';
    sumar.addEventListener('click', () => {
      const c = codigoDePais(entrada.value);
      if (!c) { aviso.textContent = `No encontré "${entrada.value}". Probá con el nombre en español o en inglés.`; return; }
      paises.add(c);
      entrada.value = '';
      aviso.textContent = '';
      pintarChips();
    });
    agregar.appendChild(entrada);
    agregar.appendChild(sumar);
    caja.appendChild(lista);
    caja.appendChild(agregar);
    caja.appendChild(aviso);
    caja.appendChild(casilla('Todo el continente africano', africa, (v) => { africa = v; }));
    caja.appendChild(casilla('Región "Asia del Sur" (cuentas que muestran la región y no el país)', surAsia, (v) => { surAsia = v; }));

    // Filtros
    caja.appendChild(el('p', 'sub', 'Filtros'));
    for (const [k, texto] of ETIQUETAS_OPCIONES) caja.appendChild(casilla(texto, o[k], (v) => { o[k] = v; }));

    // Reglas en prueba
    caja.appendChild(el('p', 'sub', 'Reglas en prueba'));
    caja.appendChild(el('p', 'nota', 'Pliegan con un botón para ver en vez de ocultar, y el panel mide si se equivocan.'));
    for (const m of MOTIVOS_PROBABLES) {
      caja.appendChild(casilla(NOMBRES_MOTIVO[m] || m, prueba.has(m), (v) => { if (v) prueba.add(m); else prueba.delete(m); }));
    }

    const guardar = el('button', '', 'Guardar y recargar');
    guardar.type = 'button';
    guardar.addEventListener('click', () => {
      const cambios = {};
      for (const [k] of ETIQUETAS_OPCIONES) if (o[k] !== OPCIONES_ORIGINALES[k]) cambios[k] = o[k];
      const nuevo = { o: cambios, prueba: [...prueba], paises: [...paises], africa, surAsia };
      try { localStorage.setItem(CLAVE_AJUSTES, JSON.stringify(nuevo)); } catch (_) { /* sin espacio */ }
      location.reload();
    });
    caja.appendChild(guardar);
    const original = el('button', 'secundario', 'Volver a los valores originales');
    original.type = 'button';
    original.addEventListener('click', () => {
      try { localStorage.removeItem(CLAVE_AJUSTES); } catch (_) { /* sin almacenamiento */ }
      location.reload();
    });
    caja.appendChild(original);
    const volver = el('button', 'secundario', 'Volver sin guardar');
    volver.type = 'button';
    volver.addEventListener('click', () => { panel.remove(); abrirPanel(); });
    caja.appendChild(volver);

    panel.appendChild(caja);
    panel.addEventListener('click', (e) => { if (e.target === panel) panel.remove(); });
    document.body.appendChild(panel);
  }

  function abrirPanel() {
    const viejo = document.getElementById('x-limpio-panel');
    if (viejo) viejo.remove();
    const panel = document.createElement('div');
    panel.id = 'x-limpio-panel';
    const caja = document.createElement('div');
    caja.className = 'caja';
    const lineas = [
      ['titulo', 'X limpio'],
      ['diag', `Diagnóstico · escaneos ${diag.escaneos} · celdas ${diag.celdas} · posts ${diag.posts} · ` +
        `con autor ${diag.conAutor} · artículos ${diag.articulosSueltos} · mi usuario ${miHandle ? '@' + miHandle : 'sin detectar'} · ` +
        `sesión ${csrf() ? 'sí' : 'no'}` + (diag.ejemplo ? `\n${diag.ejemplo}` : '') +
        (diag.errorJS ? `\nError: ${diag.errorJS}` : '')],
      ['', `Anuncios ocultos: ${estado.anuncios.size}`],
      ['', `Posts ocultos por país: ${estado.porPais.size}`],
      ['', `Tildes azules insistentes ocultos: ${estado.verificados.size}`],
      ['', `Respuestas de cuentas nuevas ocultas: ${estado.nuevas.size}`],
      ['', `Cuentas con muchos cambios de @ ocultas: ${estado.nombres.size}`],
      ['', `Spam con gancho oculto: ${estado.spam.size}`],
      ['', `Cuentas sin foto ocultas: ${estado.sinFoto.size}`],
      ['', `Por bandera o ubicación en la bio: ${estado.bandera.size}`],
      ['', `Engagement bait oculto: ${estado.bait.size}`],
      ['', `Vague posting oculto: ${estado.vague.size} (cuentas señaladas hoy: ${estado.vagueAprendidas})`],
      ['', `Insultos violentos ocultos: ${estado.violentos.size}`],
      ['', `Alarmismo oculto: ${estado.alarmismo.size}`],
      ['', `Impostores de periodistas: ${estado.impostores.size}`],
      ['', `Plegados por Nota de la Comunidad: ${estado.notas.size}`],
      ['', `Plegados por spoiler: ${estado.spoilers.size}`],
      ['', `Videos genéricos con IA: ${estado.videoIA.size}`],
      ['', `Grok: ${estado.grok.size}`],
      ['', `Respuestas en otros idiomas: ${estado.idioma.size}`],
      ['', `Hilos de gurú: ${estado.guru.size}`],
      ['', `Noticias repetidas plegadas (prueba): ${estado.repetidos.size}`],
      ['', `Encuestas de cuentas que no seguís: ${estado.encuestas.size}`],
      ['', `Cuentas máquina (más de ${OPCIONES.maxPostsPorDia} posts por día): ${estado.maquinas.size}`],
      ['', `Módulos de relleno ocultos: ${estado.modulos}`],
      ['', `Consultas en esta sesión: ${estado.consultas}`],
      ['', `Cuentas guardadas: ${Object.keys(cache).length}`],
      ['', `En cola: ${colaPais.length + colaSigue.length}`],
      ...lineasMedicion(),
      ['', cupo.p ? `Cupo de X para países: quedan ${Math.max(0, cupo.p.quedan)} de ${cupo.p.limite}, se renueva a las ${hora(cupo.p.renueva)}`
        : 'Cupo de X para países: todavía sin datos'],
      ['', !urlBase() ? 'Base compartida: sin configurar'
        : !base.clave ? 'Base compartida: falta la clave (botón de abajo)'
        : `Base compartida: ${base.error ? 'con problemas' : 'conectada'} · bajadas ${base.bajadas} · subidas ${base.subidas}` +
          (base.pendientes.size ? ` · por subir ${base.pendientes.size}` : '')]
    ];
    if (estado.error) lineas.push(['err', `Último error: ${estado.error}`]);
    if (base.error) lineas.push(['err', base.error]);
    for (const [cls, texto] of lineas) {
      const p = document.createElement('p');
      if (cls) p.className = cls;
      p.textContent = texto;
      caja.appendChild(p);
    }
    // Historial: últimos 30 ocultos, con opción de no ocultar más a esa cuenta
    const titHist = document.createElement('p');
    titHist.className = 'titulo sub';
    titHist.textContent = 'Últimos ocultos';
    caja.appendChild(titHist);
    if (!historial.length) {
      const vacio = document.createElement('p');
      vacio.textContent = 'Todavía nada.';
      caja.appendChild(vacio);
    }
    for (const item of historial) {
      const fila = document.createElement('div');
      fila.className = 'fila';
      const info = document.createElement('p');
      const hace = Math.round((Date.now() - item.ts) / 60000);
      info.textContent = `${item.h ? '@' + item.h : '(sin autor)'} · ${NOMBRES_MOTIVO[item.m] || item.m} · ` +
        `${hace < 60 ? hace + ' min' : Math.round(hace / 60) + ' h'}` + (item.t ? `\n“${item.t}”` : '');
      fila.appendChild(info);
      if (item.h && item.m !== 'anuncio') {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chico';
        const ya = permitidas.has(item.h);
        b.textContent = ya ? `@${item.h} ya no se oculta` : `No ocultar más a @${item.h}`;
        b.disabled = ya;
        b.addEventListener('click', () => {
          medir(item.m, 'no', item.c);
          permitidas.add(item.h);
          guardarPermitidas();
          b.textContent = `@${item.h} ya no se oculta`;
          b.disabled = true;
          programarEscaneo();
        });
        fila.appendChild(b);
      }
      caja.appendChild(fila);
    }
    if (permitidas.size) {
      const vaciar = document.createElement('button');
      vaciar.type = 'button';
      vaciar.className = 'secundario';
      vaciar.textContent = `Volver a filtrar las ${permitidas.size} cuentas permitidas`;
      vaciar.addEventListener('click', () => {
        permitidas.clear();
        guardarPermitidas();
        panel.remove();
        programarEscaneo();
      });
      caja.appendChild(vaciar);
    }

    // Exportar / importar: cuentas permitidas, cuentas ya consultadas y vagueposters
    const ajustesBtn = document.createElement('button');
    ajustesBtn.type = 'button';
    ajustesBtn.textContent = 'Ajustes: filtros y países';
    ajustesBtn.addEventListener('click', () => { panel.remove(); abrirAjustes(); });
    caja.appendChild(ajustesBtn);

    const exportar = document.createElement('button');
    exportar.type = 'button';
    exportar.className = 'secundario';
    exportar.textContent = 'Exportar configuración (para Firefox u otro equipo)';
    exportar.addEventListener('click', async () => {
      const datos = JSON.stringify({ tipo: 'x-limpio', v: 1, permitidas: [...permitidas], cuentas: cache });
      let copiado = false;
      try { await navigator.clipboard.writeText(datos); copiado = true; } catch (_) { /* sin portapapeles */ }
      if (copiado) {
        exportar.textContent = 'Copiado. En el otro navegador: Filtro > Importar configuración y pegalo.';
      } else {
        const area = document.createElement('textarea');
        area.value = datos;
        area.readOnly = true;
        area.style.cssText = 'width:100%;height:90px;margin-top:8px;font-size:11px';
        exportar.after(area);
        area.focus();
        area.select();
        exportar.textContent = 'Copiá el texto de abajo (ya está seleccionado)';
      }
    });
    caja.appendChild(exportar);

    const importar = document.createElement('button');
    importar.type = 'button';
    importar.className = 'secundario';
    importar.textContent = 'Importar configuración';
    importar.addEventListener('click', () => {
      const texto = window.prompt('Pegá acá la configuración exportada:');
      if (!texto) return;
      try {
        const d = JSON.parse(texto);
        if (!d || d.tipo !== 'x-limpio') throw new Error('formato');
        let nPerm = 0, nCuentas = 0;
        for (const h of d.permitidas || []) { if (!permitidas.has(h)) { permitidas.add(h); nPerm++; } }
        guardarPermitidas();
        const fecha = (e) => Math.max((e && e.pt) || 0, (e && e.st) || 0);
        for (const [h, e] of Object.entries(d.cuentas || {})) {
          const actual = cache[h];
          if (!actual || fecha(actual) < fecha(e)) { cache[h] = Object.assign({}, actual, e); nCuentas++; }
          else if (e.vg && !actual.vg) actual.vg = e.vg;
        }
        try { localStorage.setItem(CLAVE_CACHE, JSON.stringify(cache)); } catch (_) { /* sin espacio */ }
        window.alert(`Listo: ${nPerm} cuentas permitidas y ${nCuentas} cuentas guardadas importadas.`);
      } catch (_) {
        window.alert('Eso no es una configuración de X limpio.');
      }
      panel.remove();
      programarEscaneo();
    });
    caja.appendChild(importar);

    const reiniciar = document.createElement('button');
    reiniciar.type = 'button';
    reiniciar.className = 'secundario';
    reiniciar.textContent = 'Reiniciar la medición';
    reiniciar.addEventListener('click', () => {
      medicion = { desde: Date.now(), m: {}, k: [] };
      medidos.clear();
      try { localStorage.setItem(CLAVE_MEDICION, JSON.stringify(medicion)); } catch (_) { /* sin espacio */ }
      panel.remove();
    });
    caja.appendChild(reiniciar);

    // Clave de la base compartida (la misma en todos los dispositivos que comparten)
    if (urlBase()) {
      const claveBtn = document.createElement('button');
      claveBtn.type = 'button';
      claveBtn.className = 'secundario';
      claveBtn.textContent = base.clave ? 'Cambiar la clave de la base compartida' : 'Cargar la clave de la base compartida';
      claveBtn.addEventListener('click', () => {
        const nueva = window.prompt('Clave de la base compartida (la misma en todos los dispositivos). Vacío para desconectar:', '');
        if (nueva === null) return;
        base.clave = nueva.trim();
        try {
          if (base.clave) localStorage.setItem('xLimpioClaveBase', base.clave);
          else localStorage.removeItem('xLimpioClaveBase');
        } catch (_) { /* sin almacenamiento */ }
        base.error = '';
        base.hasta = 0;
        base.preguntadas.clear();
        panel.remove();
        sincronizarBase();
      });
      caja.appendChild(claveBtn);
    }

    const spoilers = document.createElement('button');
    spoilers.type = 'button';
    spoilers.className = 'secundario';
    spoilers.id = 'x-limpio-spoilers';
    if (modoSinSpoilers()) {
      const min = Math.ceil((spoilersHasta() - Date.now()) / 60000);
      spoilers.textContent = `Desactivar modo sin spoilers (quedan ${Math.floor(min / 60)} h ${min % 60} min)`;
    } else {
      spoilers.textContent = `Activar modo sin spoilers (${SIN_SPOILERS.horas} h): ${SIN_SPOILERS.temas.map((t) => t.nombre).join(', ')}`;
    }
    spoilers.addEventListener('click', () => {
      // Acción explícita: se puede plegar lo que ya estaba a la vista
      document.querySelectorAll('[data-x-limpio-mostrado]').forEach((c) => c.removeAttribute('data-x-limpio-mostrado'));
      setSinSpoilers(!modoSinSpoilers());
      document.querySelectorAll('[data-x-limpio-ver]').forEach((c) => c.removeAttribute('data-x-limpio-ver'));
      panel.remove();
      programarEscaneo();
      actualizarBoton();
    });
    caja.appendChild(spoilers);
    const cerrar = document.createElement('button');
    cerrar.type = 'button';
    cerrar.textContent = 'Cerrar';
    cerrar.addEventListener('click', () => panel.remove());
    caja.appendChild(cerrar);
    panel.appendChild(caja);
    panel.addEventListener('click', (e) => { if (e.target === panel) panel.remove(); });
    document.body.appendChild(panel);
  }

  // ---------- Arranque ----------
  let ultimaUrl = '';
  function iniciar() {
    montar();
    escanear();
    new MutationObserver(alAgregar).observe(document.body, { childList: true, subtree: true });
    setInterval(() => {
      montar();
      bombear();
      sincronizarBase();
      if (location.href !== ultimaUrl) { ultimaUrl = location.href; programarEscaneo(); }
      actualizarBoton();
    }, INTERVALO_CONSULTAS);
  }

  montar();
  if (document.body) iniciar();
  else document.addEventListener('DOMContentLoaded', iniciar);
})();
