/* Test general y tests por bloques — motor reutilizable (Medical y Music comparten el mismo esquema JSON).
   Lee los datos de <script type="application/json" id="tg-datos"> dentro de <main> (cifrado con la puerta de alumnos)
   y pinta el test en #tg-app. Sin dependencias. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    for (var k in (attrs || {})) {
      if (k === 'class') e.className = attrs[k];
      else if (k === 'text') e.textContent = attrs[k];
      else if (attrs[k] === false || attrs[k] == null) continue;
      else e.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c != null) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  var LETRAS = 'ABCDEFGH';

  /* ---------- normalización tolerante (tildes, ñ, ¿¡, puntuación, mayúsculas) ---------- */
  function norm(s) {
    return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[¿?¡!.,;:«»"'’“”()\-–—]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  /* ---------- audio: MP3 grabado, con respaldo a la voz del navegador ---------- */
  var haySintesis = 'speechSynthesis' in window, vozTTS = null, actual = null, seq = 0;
  function elegirVoz() {
    if (!haySintesis) return;
    var vs = speechSynthesis.getVoices(); vozTTS = null;
    ['es-MX', 'es-US', 'es-419', 'es-CO', 'es-AR', 'es'].some(function (p) {
      var v = vs.filter(function (x) { return x.lang.replace('_', '-').indexOf(p) === 0; })[0];
      if (v) { vozTTS = v; return true; }
      return false;
    });
  }
  if (haySintesis) { elegirVoz(); speechSynthesis.onvoiceschanged = elegirVoz; }
  function pararAudio() { seq++; if (actual) { try { actual.pause(); } catch (e) {} actual = null; } if (haySintesis) speechSynthesis.cancel(); }
  function hablarTTS(t) {
    if (!haySintesis || !t) return;
    speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(t); u.lang = vozTTS ? vozTTS.lang : 'es-MX'; if (vozTTS) u.voice = vozTTS; u.rate = 0.85;
    speechSynthesis.speak(u);
  }
  function reproducir(src, texto) {
    pararAudio();
    var mi = seq;
    if (!src) { hablarTTS(texto); return; }
    var a = new Audio(src); actual = a;
    a.onerror = function () { if (mi === seq) { actual = null; hablarTTS(texto); } };
    var p = a.play(); if (p && p.catch) p.catch(function () { if (mi === seq) { actual = null; hablarTTS(texto); } });
  }
  /* frases cortas (modelos): MP3 del mapa de palabras del sitio si existe; si no, voz del navegador */
  var MAPA = null, MAPA_COLA = null;
  function cargarMapa(cb) {
    if (MAPA) { cb(); return; }
    if (MAPA_COLA) { MAPA_COLA.push(cb); return; }
    MAPA_COLA = [cb];
    function listo(m) { MAPA = m || {}; var q = MAPA_COLA; MAPA_COLA = null; q.forEach(function (f) { f(); }); }
    fetch('audio/palabras/mapa.json').then(function (r) { return r.ok ? r.json() : Promise.reject(); }).then(listo).catch(function () {
      fetch('audio/palabras/mapa.enc.json').then(function (r) { return r.ok ? r.json() : Promise.reject(); }).then(function (o) {
        if (!window.EdisonAcceso || !window.EdisonAcceso.descifrarTexto) return Promise.reject();
        return window.EdisonAcceso.descifrarTexto(o);
      }).then(function (t) { listo(JSON.parse(t)); }).catch(function () { listo({}); });
    });
  }
  function normPal(t) { return String(t).replace(/\s+/g, ' ').trim(); }
  function trozosPal(t) {
    var k = normPal(t), f = MAPA[k]; if (f) return [f];
    var partes = k.match(/[^.,;?!]+[.,;?!]?/g) || [], out = [];
    for (var i = 0; i < partes.length; i++) { var p = partes[i].trim(); if (!p) continue; f = MAPA[p]; if (!f) return null; out.push(f); }
    return out.length ? out : null;
  }
  function hablarFrase(t) {
    pararAudio(); var mi = seq;
    cargarMapa(function () {
      if (mi !== seq) return;
      var tr = trozosPal(t); if (!tr) { hablarTTS(t); return; }
      (function sig(i) {
        if (mi !== seq || i >= tr.length) return;
        var a = new Audio('audio/palabras/' + tr[i]); actual = a;
        a.onended = function () { setTimeout(function () { sig(i + 1); }, 120); };
        a.onerror = function () { if (mi === seq) hablarTTS(t); };
        var p = a.play(); if (p && p.catch) p.catch(function () { if (mi === seq) hablarTTS(t); });
      })(0);
    });
  }

  /* ---------- micrófono: reconocimiento de voz gratuito del navegador (Web Speech API, es-US) ---------- */
  var ReconocerVoz = window.SpeechRecognition || window.webkitSpeechRecognition || null, dictadoActivo = null;
  function dictar(mic, campo, est) {
    if (dictadoActivo && dictadoActivo.mic === mic) { try { dictadoActivo.rec.stop(); } catch (e) {} return; }
    if (dictadoActivo) { try { dictadoActivo.rec.stop(); } catch (e) {} }
    if (!ReconocerVoz) { est.textContent = 'Tu navegador no reconoce la voz. Puedes escribir tu respuesta o decirla en voz alta.'; return; }
    var r; try { r = new ReconocerVoz(); } catch (e) { est.textContent = 'El micrófono no está disponible en este navegador.'; return; }
    r.lang = 'es-US'; r.interimResults = true; r.maxAlternatives = 1; r.continuous = false;
    var base = campo.value.replace(/\s+$/, ''), final = '', huboError = false, sesion = { mic: mic, rec: r }, etiqueta = mic.getAttribute('data-etiqueta') || mic.textContent;
    function pintar(txt) {
      var t = String(txt || '').replace(/\s+/g, ' ').trim();
      campo.value = base && t ? base + ' ' + t : (t || base);
      try { campo.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
    }
    function terminar() { mic.textContent = etiqueta; mic.classList.remove('grabando'); mic.setAttribute('aria-pressed', 'false'); if (dictadoActivo === sesion) dictadoActivo = null; }
    dictadoActivo = sesion;
    mic.textContent = '⏹ Detener'; mic.classList.add('grabando'); mic.setAttribute('aria-pressed', 'true'); est.textContent = 'Escuchando…';
    r.onresult = function (e) {
      var interino = ''; final = '';
      for (var i = 0; i < e.results.length; i++) { var x = e.results[i][0] ? e.results[i][0].transcript : ''; if (e.results[i].isFinal) final += ' ' + x; else interino += ' ' + x; }
      pintar(final + ' ' + interino);
    };
    r.onerror = function (e) {
      huboError = true; var k = e && e.error;
      est.textContent = (k === 'not-allowed' || k === 'service-not-allowed') ? 'Necesito permiso para usar el micrófono.' : k === 'no-speech' ? 'No te oí. Prueba otra vez.' : k === 'aborted' ? '' : k === 'audio-capture' ? 'No encuentro un micrófono en este dispositivo.' : 'No se pudo usar el micrófono. Puedes escribir tu respuesta.';
    };
    r.onend = function () {
      terminar();
      if (!huboError) { var t = String(final).replace(/\s+/g, ' ').trim(); if (t) { pintar(t); est.textContent = 'Oí: «' + t + '»'; } else if (est.textContent === 'Escuchando…') est.textContent = 'No te oí. Prueba otra vez.'; }
    };
    try { r.start(); } catch (e) { terminar(); est.textContent = 'No se pudo usar el micrófono. Puedes escribir tu respuesta.'; }
  }
  function botonMic(campo, est) {
    var mic = h('button', { class: 'btn sec mic-rp tg-mic', type: 'button', text: '🎤 Hablar', 'aria-pressed': 'false', 'aria-label': 'Hablar: dictar tu respuesta con el micrófono', 'data-etiqueta': '🎤 Hablar' });
    mic.addEventListener('click', function () { dictar(mic, campo, est); });
    return mic;
  }

  /* ---------- motor ---------- */
  var D = null, app = null, CLAVE = 'test-general-v1';
  var S = null; /* estado */

  function nuevoEstado() {
    return { i: 0, items: D.items.map(function () { return { intentos: 0, primero: null, despues: false, pistas: 0, resuelto: false, revelado: false, marca: null, elegidas: [] }; }), terminado: false, progresoEnviado: false };
  }
  function guardar() {
    if (!D.config || D.config.resultados_guardado_local === false) return;
    try { localStorage.setItem(CLAVE + ':' + (D.id || 'tg'), JSON.stringify(S)); } catch (e) {}
  }
  function cargar() {
    try {
      var o = JSON.parse(localStorage.getItem(CLAVE + ':' + (D.id || 'tg')) || 'null');
      if (o && o.items && o.items.length === D.items.length) return o;
    } catch (e) {}
    return null;
  }
  function borrar() { try { localStorage.removeItem(CLAVE + ':' + (D.id || 'tg')); } catch (e) {} }

  function bloqueDe(id) {
    var b = (D.bloques || []).filter(function (x) { return (x.items || []).indexOf(id) > -1; })[0];
    return b || null;
  }
  function segundoTexto() { return 'Casi. ' + ((D.config && D.config.segundo_intento_texto) || 'Inténtalo otra vez') + (/[.!?]$/.test((D.config && D.config.segundo_intento_texto) || '') ? '' : '.'); }

  function cabecera() {
    var c = h('div', { class: 'tg-cab' }, [
      h('div', { class: 'tg-cab-txt' }, [
        h('h1', { text: D.titulo || 'Test general' }),
        D.titulo_en ? h('p', { class: 'tg-en', lang: 'en', text: D.titulo_en }) : null,
        D.subtitulo ? h('p', { class: 'tg-sub', text: D.subtitulo }) : null
      ])
    ]);
    return c;
  }

  function progreso(n) {
    var pct = Math.round(n / D.items.length * 100);
    return h('div', { class: 'tg-progreso' }, [
      h('span', { class: 'tg-progreso-txt', text: 'Pregunta ' + (n + 1) + ' de ' + D.items.length }),
      h('div', { class: 'tg-progreso-barra', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(D.items.length), 'aria-valuenow': String(n) }, [h('i', { style: 'width:' + pct + '%' })])
    ]);
  }

  function pintar() {
    pararAudio();
    app.innerHTML = '';
    if (S.terminado) { pintarResultado(); return; }
    var n = S.i, it = D.items[n], st = S.items[n], b = bloqueDe(it.id);
    app.appendChild(cabecera());
    app.appendChild(progreso(n));
    var card = h('section', { class: 'tg-item', 'data-id': it.id, 'data-tipo': it.tipo, 'aria-labelledby': 'tg-preg' });
    if (b) card.appendChild(h('p', { class: 'tg-bloque' }, [h('span', { class: 'tg-bloque-n', text: 'Parte ' + b.numero }), ' ' + b.titulo, b.instruccion ? h('span', { class: 'tg-instr', text: ' · ' + b.instruccion }) : null]));
    app.appendChild(card);
    var fb = h('div', { class: 'tg-fb', 'aria-live': 'polite', role: 'status' });
    var acciones = h('div', { class: 'tg-acciones' });
    var pie = h('div', { class: 'tg-pie' });
    var sig = h('button', { class: 'btn tg-siguiente', type: 'button', text: n === D.items.length - 1 ? 'Ver mi resultado' : 'Siguiente →', hidden: true });
    sig.addEventListener('click', function () { if (S.i < D.items.length - 1) S.i++; else { S.terminado = true; recienTerminado = true; } guardar(); pintar(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
    pie.appendChild(sig);

    var ctx = { it: it, st: st, card: card, fb: fb, acciones: acciones, sig: sig, n: n };
    if (it.tipo === 'escuchar' || it.tipo === 'situaciones' || it.tipo === 'vocabulario' || it.opciones) pintarOpciones(ctx);
    else if (it.tipo === 'ordenar') pintarOrdenar(ctx);
    else if (it.tipo === 'escribir') pintarEscribir(ctx);
    else if (it.tipo === 'roleplay') pintarRoleplay(ctx);
    card.appendChild(acciones); card.appendChild(fb); card.appendChild(pie);
    if (st.resuelto) restaurarResuelto(ctx);
  }

  function cerrar(ctx, okAhora) {
    var st = ctx.st;
    st.resuelto = true; guardar();
    $$('button, input, textarea', ctx.card).forEach(function (x) { if (x !== ctx.sig && !x.classList.contains('tg-oir') && !x.classList.contains('tg-ver-modelo') && !x.classList.contains('tg-mic')) x.disabled = true; });
    ctx.sig.hidden = false;
  }
  function restaurarResuelto(ctx) {
    var st = ctx.st, it = ctx.it;
    if (it.tipo === 'roleplay') {
      ctx.fb.className = 'tg-fb ' + (st.primero ? 'ok' : 'mal');
      ctx.fb.textContent = st.primero ? '✔ Marcado: Bien' : 'Marcado: Repasar';
    } else {
      ctx.fb.className = 'tg-fb ' + (st.primero ? 'ok' : st.despues ? 'ok' : 'mal');
      ctx.fb.textContent = st.primero ? '✔ ¡Correcto!' : st.despues ? (st.conPistas ? '✔ ¡Correcto! (con pistas)' : st.intentos === 2 ? '✔ ¡Correcto en el segundo intento!' : '✔ ¡Correcto en otro intento!') : '✘ Respuesta: ' + it.respuesta;
    }
    cerrar(ctx);
  }
  function mostrarCorrecta(ctx, prefijo) {
    var it = ctx.it;
    ctx.fb.className = 'tg-fb mal';
    ctx.fb.textContent = '';
    ctx.fb.appendChild(h('span', { text: (prefijo || '✘') + ' Respuesta: ' }));
    ctx.fb.appendChild(h('b', { lang: 'es', text: it.respuesta }));
    if (it.explicacion) ctx.fb.appendChild(h('span', { class: 'tg-expl', text: ' ' + it.explicacion }));
    if (it.traduccion_en) ctx.fb.appendChild(h('span', { class: 'tg-en', lang: 'en', text: ' (' + it.traduccion_en + ')' }));
  }

  /* ----- opción múltiple: escuchar, situaciones, vocabulario (orden fijo) ----- */
  function pintarOpciones(ctx) {
    var it = ctx.it, st = ctx.st, card = ctx.card;
    if (it.tipo === 'escuchar') {
      var oir = h('button', { class: 'btn tg-oir', type: 'button', text: '🔊 Escuchar', 'aria-label': 'Escuchar el audio' });
      oir.addEventListener('click', function () { reproducir(it.audio, it.texto_audio); });
      card.appendChild(h('div', { class: 'tg-audio' }, [oir, h('span', { class: 'tg-audio-nota', text: 'Puedes escucharlo varias veces.' })]));
      card.appendChild(h('p', { class: 'tg-preg', id: 'tg-preg', text: it.pregunta }));
    } else if (it.situacion) {
      card.appendChild(h('p', { class: 'tg-preg', id: 'tg-preg', text: it.situacion }));
    } else {
      card.appendChild(h('p', { class: 'tg-preg', id: 'tg-preg', text: it.consigna || it.pregunta || '' }));
    }
    var sel = null;
    var lista = h('div', { class: 'tg-opciones', role: 'radiogroup', 'aria-label': 'Opciones' });
    var orden = it.opciones.map(function (_, k) { return k; }); /* opciones_orden_fijo: no se barajan */
    orden.forEach(function (k, pos) {
      var b = h('button', { class: 'tg-op', type: 'button', role: 'radio', 'aria-checked': 'false', 'data-k': String(k) }, [h('span', { class: 'tg-letra', text: LETRAS[pos] }), h('span', { text: it.opciones[k] })]);
      b.addEventListener('click', function () {
        if (st.resuelto || b.disabled) return;
        sel = k;
        $$('.tg-op', lista).forEach(function (x) { x.classList.remove('elegida'); x.setAttribute('aria-checked', 'false'); });
        b.classList.add('elegida'); b.setAttribute('aria-checked', 'true');
        comp.disabled = false;
      });
      lista.appendChild(b);
    });
    card.appendChild(lista);
    var comp = h('button', { class: 'btn tg-comprobar', type: 'button', text: (D.config && D.config.comprobar_texto) || 'Comprobar', disabled: true });
    ctx.acciones.appendChild(comp);
    comp.addEventListener('click', function () {
      if (st.resuelto || sel == null) return;
      var b = $('.tg-op[data-k="' + sel + '"]', lista);
      var ok = sel === it.correcta || it.opciones[sel] === it.respuesta;
      st.intentos++;
      if (ok) {
        b.classList.remove('elegida'); b.classList.add('bien');
        if (st.intentos === 1) { st.primero = true; ctx.fb.className = 'tg-fb ok'; ctx.fb.textContent = '✔ ¡Correcto!'; }
        else { st.primero = false; st.despues = true; ctx.fb.className = 'tg-fb ok'; ctx.fb.textContent = '✔ ¡Correcto en el segundo intento!'; }
        if (it.explicacion && st.intentos > 1) ctx.fb.appendChild(h('span', { class: 'tg-expl', text: ' ' + it.explicacion }));
        cerrar(ctx);
      } else {
        if (st.primero == null) st.primero = false;
        if (st.primerFallo == null) st.primerFallo = it.opciones[sel];
        b.classList.remove('elegida'); b.classList.add('mal'); b.disabled = true;
        if (st.intentos === 1 && (!D.config || D.config.segundo_intento !== false)) {
          ctx.fb.className = 'tg-fb casi'; ctx.fb.textContent = segundoTexto();
          sel = null; comp.disabled = true;
        } else {
          var c = $('.tg-op[data-k="' + it.correcta + '"]', lista); if (c) c.classList.add('bien');
          mostrarCorrecta(ctx);
          st.revelado = true; cerrar(ctx);
        }
      }
      st.elegidas.push(sel);
      guardar();
    });
  }

  /* ----- ordenar palabras ----- */
  function pintarOrdenar(ctx) {
    var it = ctx.it, st = ctx.st, card = ctx.card;
    card.appendChild(h('p', { class: 'tg-preg', id: 'tg-preg', text: it.consigna || 'Ordena las palabras.' }));
    var zona = h('div', { class: 'tg-zona', 'aria-label': 'Tu frase' });
    var banco = h('div', { class: 'tg-banco', 'aria-label': 'Palabras' });
    card.appendChild(zona); card.appendChild(banco);
    var piezas = it.palabras.map(function (w, k) { return { w: w, k: k }; });
    var enZona = [], enBanco = piezas.slice();
    function frase() { return enZona.map(function (p) { return p.w; }).join(' '); }
    function pinta() {
      zona.innerHTML = ''; banco.innerHTML = '';
      if (!enZona.length) zona.appendChild(h('span', { class: 'tg-zona-vacia', text: 'Toca las palabras en orden…' }));
      enZona.forEach(function (p, k) {
        var x = h('button', { class: 'ficha-p tg-ficha', type: 'button', text: p.w, disabled: st.resuelto });
        x.addEventListener('click', function () { if (st.resuelto) return; enZona.splice(k, 1); enBanco.push(p); zona.classList.remove('mal'); pinta(); });
        zona.appendChild(x);
      });
      enBanco.forEach(function (p, k) {
        var x = h('button', { class: 'ficha-p banco tg-ficha', type: 'button', text: p.w, disabled: st.resuelto });
        x.addEventListener('click', function () { if (st.resuelto) return; enBanco.splice(k, 1); enZona.push(p); zona.classList.remove('mal'); pinta(); comp.disabled = enZona.length !== piezas.length; });
        banco.appendChild(x);
      });
      comp.disabled = st.resuelto || enZona.length !== piezas.length;
    }
    var comp = h('button', { class: 'btn tg-comprobar', type: 'button', text: (D.config && D.config.comprobar_texto) || 'Comprobar', disabled: true });
    ctx.acciones.appendChild(comp);
    function esCorrecta() {
      var s = frase();
      var validas = [it.respuesta].concat((it.respuesta_palabras || []).map(function (a) { return a.join(' '); })).concat(it.aceptadas || []);
      return validas.some(function (v) { return v === s; }) || validas.some(function (v) { return norm(v) === norm(s); });
    }
    comp.addEventListener('click', function () {
      if (st.resuelto || enZona.length !== piezas.length) return;
      st.intentos++;
      if (esCorrecta()) {
        zona.classList.remove('mal'); zona.classList.add('bien');
        if (st.intentos === 1) { st.primero = true; ctx.fb.className = 'tg-fb ok'; ctx.fb.textContent = '✔ ¡Correcto! '; }
        else { st.primero = false; st.despues = true; ctx.fb.className = 'tg-fb ok'; ctx.fb.textContent = '✔ ¡Correcto en el segundo intento! '; }
        if (it.traduccion_en) ctx.fb.appendChild(h('span', { class: 'tg-en', lang: 'en', text: it.traduccion_en }));
        cerrar(ctx); pinta();
      } else {
        if (st.primero == null) st.primero = false;
        if (st.primerFallo == null) st.primerFallo = frase();
        zona.classList.add('mal');
        if (st.intentos === 1 && (!D.config || D.config.segundo_intento !== false)) {
          ctx.fb.className = 'tg-fb casi'; ctx.fb.textContent = segundoTexto() + ' Toca una palabra de tu frase para quitarla.';
        } else {
          mostrarCorrecta(ctx); st.revelado = true; cerrar(ctx); pinta();
        }
      }
      guardar();
    });
    pinta();
  }

  /* ----- escribir ----- */
  function aceptadasDe(it) { return [it.respuesta].concat(it.aceptadas || []); }
  function esEscrita(it, v) { var nv = norm(v); return !!nv && aceptadasDe(it).some(function (a) { return norm(a) === nv; }); }
  function formaCorrecta(it, v) {
    var nv = norm(v);
    var c = aceptadasDe(it).filter(function (a) { return norm(a) === nv; });
    var f = c.indexOf(it.respuesta) > -1 || !c.length ? it.respuesta : c.slice().sort(function (x, y) {
      var p = function (a) { return (a.match(/[^\u0000-\u007f]/g) || []).length * 2 + (a.match(/[¿?¡!]/g) || []).length; };
      return p(y) - p(x);
    })[0];
    return f;
  }
  function pintarEscribir(ctx) {
    var it = ctx.it, st = ctx.st, card = ctx.card;
    card.appendChild(h('p', { class: 'tg-preg', id: 'tg-preg', text: it.consigna }));
    var inp = h('input', { type: 'text', class: 'campo tg-campo', 'aria-label': 'Tu respuesta', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', lang: 'es', placeholder: 'Escribe tu respuesta en español…' });
    card.appendChild(inp);
    var est = h('span', { class: 'estado-mic tg-estado-mic', 'aria-live': 'polite' });
    var comp = h('button', { class: 'btn tg-comprobar', type: 'button', text: (D.config && D.config.comprobar_texto) || 'Comprobar' });
    var mic = botonMic(inp, est);
    var pista = h('button', { class: 'btn sec tg-pista', type: 'button', text: '💡 Pista letra por letra', hidden: true });
    var pistaTxt = h('p', { class: 'tg-pista-txt', 'aria-live': 'polite', hidden: true });
    ctx.acciones.appendChild(comp);
    if (!D.config || !D.config.microfono_aplica_a || D.config.microfono_aplica_a.indexOf('escribir') > -1) ctx.acciones.appendChild(mic);
    ctx.acciones.appendChild(est);
    ctx.acciones.appendChild(pista);
    card.appendChild(pistaTxt);
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); comp.click(); } });

    var clave = String(it.palabra_clave || it.respuesta || '');
    function mostrarPista() {
      var n = st.pistas, letras = Array.from(clave);
      pistaTxt.hidden = false;
      pistaTxt.textContent = 'Pista: ' + letras.slice(0, n).join('') + letras.slice(n).map(function (c) { return c === ' ' ? ' ' : '_'; }).join(' ') + '  (' + n + ' de ' + letras.length + ' letras)';
      if (n >= letras.length) { pista.disabled = true; revelarFinal(); }
    }
    function revelarFinal() {
      mostrarCorrecta(ctx); st.revelado = true; cerrar(ctx);
    }
    pista.addEventListener('click', function () {
      if (st.resuelto) return;
      st.pistas++; guardar(); mostrarPista(); inp.focus();
    });
    function correcto() {
      var v = inp.value, forma = formaCorrecta(it, v);
      var exacto = v.trim().replace(/\s+/g, ' ') === forma.trim().replace(/\s+/g, ' ');
      if (st.intentos === 1 && st.pistas === 0) st.primero = true;
      else { st.primero = false; st.despues = true; st.conPistas = st.pistas > 0; }
      ctx.fb.className = 'tg-fb ok';
      ctx.fb.textContent = st.primero ? '✔ ¡Correcto!' : st.pistas ? '✔ ¡Correcto! (con pistas)' : st.intentos === 2 ? '✔ ¡Correcto en el segundo intento!' : '✔ ¡Correcto en otro intento!';
      if (!exacto && (!D.config || D.config.mostrar_forma_correcta_debajo !== false)) ctx.fb.appendChild(h('span', { class: 'forma tg-forma', text: ' · Se escribe: ' + forma }));
      else if (it.traduccion_en) ctx.fb.appendChild(h('span', { class: 'tg-en', lang: 'en', text: ' ' + it.traduccion_en }));
      cerrar(ctx);
    }
    comp.addEventListener('click', function () {
      if (st.resuelto) return;
      var v = inp.value; if (!v.trim()) { inp.focus(); return; }
      st.intentos++;
      if (esEscrita(it, v)) { correcto(); }
      else {
        if (st.primero == null) st.primero = false;
        if (st.primerFallo == null) st.primerFallo = v.trim();
        inp.classList.add('mal');
        if (st.intentos === 1 && (!D.config || D.config.segundo_intento !== false)) {
          ctx.fb.className = 'tg-fb casi'; ctx.fb.textContent = segundoTexto();
        } else {
          ctx.fb.className = 'tg-fb mal'; ctx.fb.textContent = '✘ Todavía no. Usa la pista letra por letra o vuelve a intentarlo.';
          if (!D.config || D.config.pistas_letra_por_letra !== false) pista.hidden = false;
          if (st.pistas) mostrarPista();
        }
        inp.focus(); inp.select();
      }
      guardar();
    });
    inp.addEventListener('input', function () { inp.classList.remove('mal'); });
    if (st.intentos >= 2 && !st.resuelto) { pista.hidden = false; if (st.pistas) mostrarPista(); }
  }

  /* ----- mini role-play ----- */
  function pintarRoleplay(ctx) {
    var it = ctx.it, st = ctx.st, card = ctx.card;
    card.appendChild(h('p', { class: 'tg-preg', id: 'tg-preg', text: it.situacion }));
    if (it.pista) card.appendChild(h('p', { class: 'tg-pista-rp' }, [h('b', { text: 'Pista: ' }), it.pista]));
    var ta = h('textarea', { class: 'campo tg-campo', rows: '3', 'aria-label': 'Tu respuesta (opcional)', placeholder: 'Escribe o di tu respuesta en voz alta…', lang: 'es' });
    card.appendChild(ta);
    var est = h('span', { class: 'estado-mic tg-estado-mic', 'aria-live': 'polite' });
    var mic = botonMic(ta, est);
    var ver = h('button', { class: 'btn sec tg-ver-modelo', type: 'button', text: 'Ver modelo' });
    var mod = h('div', { class: 'tg-modelo', hidden: true });
    var marcas = h('div', { class: 'tg-marcas', hidden: true }, [h('span', { class: 'tg-marcas-preg', text: '¿Cómo te fue? ' })]);
    var nombres = it.marcas && it.marcas.length ? it.marcas : ['Bien', 'Repasar'];
    nombres.forEach(function (m, k) {
      var b = h('button', { class: 'btn ' + (k === 0 ? '' : 'sec ') + 'tg-marca', type: 'button', 'data-marca': m, text: (k === 0 ? '✔ ' : '↻ ') + m });
      b.addEventListener('click', function () {
        if (st.resuelto) return;
        st.marca = m; st.primero = k === 0; st.intentos = 1; st.resuelto = true;
        if (k !== 0 && st.primerFallo == null) st.primerFallo = (ta.value.trim() ? ta.value.trim() + ' [' + m + ']' : m);
        ctx.fb.className = 'tg-fb ' + (k === 0 ? 'ok' : 'mal');
        ctx.fb.textContent = k === 0 ? '✔ Marcado: ' + m : 'Marcado: ' + m + '. Repasa el modelo y la unidad.';
        $$('.tg-marca', marcas).forEach(function (x) { x.disabled = true; });
        b.classList.add('elegida');
        guardar(); ctx.sig.hidden = false;
      });
      marcas.appendChild(b);
    });
    ctx.acciones.appendChild(mic); ctx.acciones.appendChild(ver); ctx.acciones.appendChild(est);
    card.appendChild(mod); card.appendChild(marcas);
    ver.addEventListener('click', function () {
      mod.hidden = false; mod.innerHTML = '';
      var oir = h('button', { class: 'son-mini tg-oir', type: 'button', 'aria-label': 'Escuchar el modelo', text: '🔊' });
      oir.addEventListener('click', function () { if (it.audio_modelo) reproducir(it.audio_modelo, it.modelo); else hablarFrase(it.modelo); });
      mod.appendChild(h('b', { text: 'Modelo: ' })); mod.appendChild(h('span', { lang: 'es', text: it.modelo })); mod.appendChild(oir);
      if (!st.resuelto) marcas.hidden = false;
    });
    /* si no se abre el modelo, se puede marcar igual tras responder: botón discreto */
    var sinModelo = h('button', { class: 'btn sec tg-sin-modelo', type: 'button', text: 'Ya respondí: marcar' });
    sinModelo.addEventListener('click', function () { marcas.hidden = false; sinModelo.hidden = true; });
    ctx.acciones.appendChild(sinModelo);
    if (st.resuelto) { marcas.hidden = false; sinModelo.hidden = true; var bm = $('.tg-marca[data-marca="' + st.marca + '"]', marcas); if (bm) bm.classList.add('elegida'); $$('.tg-marca', marcas).forEach(function (x) { x.disabled = true; }); }
  }

  /* ---------- resultados ---------- */
  var recienTerminado = false; /* true solo cuando el intento se termina en esta carga de página (no al recargar un resultado guardado) */
  /* ---------- registro de errores para «Progreso web» (máx. 10000 chars, JSON válido) ---------- */
  function limpiarTxtErr(s, max) {
    var t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
    return max && t.length > max ? t.slice(0, Math.max(1, max - 1)) + '…' : t;
  }
  function formatearErrores(lista, prefijo) {
    try {
      var MAX = 10000;
      var pre = prefijo ? limpiarTxtErr(prefijo) : '';
      var arr = Array.isArray(lista) ? lista.filter(Boolean) : [];
      function obj(it, lim) {
        return {
          n: typeof it.n === 'number' ? it.n : (+it.n || 0),
          pregunta: limpiarTxtErr(it.pregunta, lim[0]) || '(sin enunciado)',
          respuesta: limpiarTxtErr(it.respuesta, lim[1]) || '(sin respuesta)',
          correcta: limpiarTxtErr(it.correcta, lim[2]) || '(sin dato)'
        };
      }
      if (!arr.length) {
        var sin = pre ? (pre + ' | sin errores') : 'sin errores';
        return sin.length <= MAX ? sin : limpiarTxtErr(pre, MAX - 14) + ' | sin errores';
      }
      var sep = pre ? ' | errores: ' : 'errores: ';
      var reserva = 150;
      if (pre && pre.length + sep.length + reserva > MAX) pre = limpiarTxtErr(pre, Math.max(24, MAX - sep.length - reserva));
      var base = pre + sep;
      var niveles = [[200, 120, 120], [120, 80, 80]];
      for (var k = 0; k < niveles.length; k++) {
        var todo = arr.map(function (it) { return obj(it, niveles[k]); });
        var cand = base + JSON.stringify(todo);
        if (cand.length <= MAX) return cand;
      }
      var packed = [];
      for (var i = 0; i < arr.length; i++) {
        var next = packed.concat([obj(arr[i], niveles[1])]);
        if ((base + JSON.stringify(next)).length <= MAX) packed = next;
        else break;
      }
      if (!packed.length) {
        var uno = [obj(arr[0], [48, 28, 28])];
        if ((base + JSON.stringify(uno)).length <= MAX) packed = uno;
        else packed = [obj(arr[0], [28, 18, 18])];
      }
      return base + JSON.stringify(packed);
    } catch (e) { return null; }
  }

  function avisarProgreso(pts, total, niv) {
    if (!recienTerminado || S.progresoEnviado) return;
    recienTerminado = false;
    S.progresoEnviado = true;
    guardar();
    var partes = [];
    if (niv && niv.titulo) partes.push('Nivel: ' + niv.titulo);
    (D.areas || []).forEach(function (a) {
      var t = 0, ok = 0;
      D.items.forEach(function (it, n) { if (it.area_id === a.area_id) { t++; if (S.items[n].primero) ok++; } });
      partes.push((a.area_titulo || a.area_id) + ' ' + ok + '/' + t);
    });
    try {
      document.dispatchEvent(new CustomEvent('ejercicio:terminado', {
        detail: {
          tema: D.unidades_bloque ? 'test-bloque-' + String(D.id || '').replace(/^medical-bloque-/, '') : 'test-general',
          tema_titulo: D.unidades_bloque ? (D.titulo || 'Test por bloques') : 'Test general',
          ejercicio: D.unidades_bloque ? (D.id || 'test-bloque') : 'test-general',
          titulo: D.unidades_bloque ? (D.titulo || 'Test por bloques') : 'Test general',
          numero: 1,
          aciertos: pts,
          total: total,
          detalles: (function () {
            var errs = [];
            (D.items || []).forEach(function (it, n) {
              var st = S.items[n];
              if (!st || st.primero) return;
              var preg = (it.audio ? '[audio] ' : '') + (it.pregunta || it.situacion || it.consigna || it.traduccion_en || '');
              var resp = st.primerFallo != null ? st.primerFallo : (st.revelado ? '(reveló respuesta)' : (st.conPistas ? '(con pistas)' : '(sin respuesta)'));
              var corr = it.respuesta || it.modelo || (Array.isArray(it.opciones) && it.correcta != null ? it.opciones[it.correcta] : '');
              errs.push({ n: it.numero || (n + 1), pregunta: preg, respuesta: resp, correcta: corr });
            });
            try { if (typeof formatearErrores === 'function') { var sErr = formatearErrores(errs, partes.join(' · ')); if (sErr != null) return sErr; } } catch (e) {} return partes.join(' · ');
          })()
        }
      }));
    } catch (e) {}
  }
  function nivelDe(pct) {
    var ns = (D.medidor_avance && D.medidor_avance.niveles) || [];
    for (var i = 0; i < ns.length; i++) if (pct >= ns[i].min_porcentaje && pct <= ns[i].max_porcentaje + 1e-9) return ns[i];
    return ns[ns.length - 1] || { color: 'ambar', titulo: '', mensaje: '' };
  }
  var COLOR = { verde: '#2e8b57', ambar: '#e0a100', rojo: '#d9736a', rojo_suave: '#d9736a' };
  function pintarResultado() {
    var total = D.items.length, pts = 0, despues = 0, pistas = 0;
    D.items.forEach(function (it, n) { var st = S.items[n]; if (st.primero) pts++; if (st.despues && !st.primero && !st.conPistas && st.intentos === 2) despues++; pistas += st.pistas || 0; });
    /* tests por bloques: mejor porcentaje guardado aparte (para el medidor de la portada) */
    if (D.unidades_bloque) {
      try {
        var kb = String(D.id || '').replace(/^medical-bloque-/, ''), MK = 'medical-tests-bloques-v1';
        var mm = JSON.parse(localStorage.getItem(MK) || '{}') || {};
        var pb = Math.round(pts / total * 1000) / 10;
        var prev = mm[kb];
        if (!prev || pb > (+prev.mejor || 0)) mm[kb] = { mejor: pb, puntos: pts, total: total, aprobado: pb >= (D.aprobacion_minima || 90) || !!(prev && prev.aprobado) };
        else if (prev.aprobado !== true && (+prev.mejor || 0) >= (D.aprobacion_minima || 90)) prev.aprobado = true;
        localStorage.setItem(MK, JSON.stringify(mm));
      } catch (e) {}
    }
    var pct = pts / total * 100, pctTxt = (Math.round(pct * 10) / 10).toLocaleString('es');
    var niv = nivelDe(pct), col = niv.color_hex || COLOR[niv.color] || '#e0a100';
    var res = h('section', { class: 'tg-resultado', 'data-nivel': niv.id || '', 'aria-labelledby': 'tg-res-t' });
    res.appendChild(h('h1', { id: 'tg-res-t', text: (D.unidades_bloque ? 'Resultado del test' : 'Resultado del test general') }));
    /* medidor */
    var ang = -90 + 180 * Math.min(1, pct / 100);
    var med = h('div', { class: 'tg-medidor', 'data-color': niv.color || '' });
    med.innerHTML = '<svg viewBox="0 0 200 118" role="img" aria-label="Medidor de avance: ' + pctTxt + ' %">' +
      '<path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="#e6e0d4" stroke-width="18" stroke-linecap="round"/>' +
      '<path class="tg-medidor-val" d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="' + col + '" stroke-width="18" stroke-linecap="round" pathLength="100" stroke-dasharray="' + Math.max(0.5, pct) + ' 100"/>' +
      '<g transform="rotate(' + ang + ' 100 100)"><line x1="100" y1="100" x2="100" y2="36" stroke="#2F4254" stroke-width="4" stroke-linecap="round"/><circle cx="100" cy="100" r="7" fill="#2F4254"/></g>' +
      '</svg>';
    med.appendChild(h('p', { class: 'tg-nota' }, [h('b', { text: pts + ' / ' + total }), ' · ' + pctTxt + ' %']));
    res.appendChild(med);
    var msg = h('div', { class: 'tg-nivel', style: 'border-color:' + col });
    msg.appendChild(h('p', { class: 'tg-nivel-t', style: 'color:' + col, text: niv.titulo || '' }));
    if (niv.titulo_en) msg.appendChild(h('p', { class: 'tg-en', lang: 'en', text: niv.titulo_en }));
    msg.appendChild(h('p', { text: niv.mensaje || '' }));
    res.appendChild(msg);
    var extra = [];
    if (despues) extra.push('Aciertos en el segundo intento (no suman a la nota): ' + despues);
    if (pistas) extra.push('Letras de pista usadas: ' + pistas);
    extra.push('La nota cuenta solo el primer intento.');
    res.appendChild(h('p', { class: 'tg-extra', text: extra.join(' · ') }));

    /* desglose por área */
    var areas = D.areas || [];
    var des = h('section', { class: 'tg-areas' }, [h('h2', { text: 'Resultado por área' })]);
    areas.forEach(function (a) {
      var t = 0, ok = 0;
      D.items.forEach(function (it, n) { if (it.area_id === a.area_id) { t++; if (S.items[n].primero) ok++; } });
      var p = t ? ok / t * 100 : 0;
      var c = p >= 80 ? COLOR.verde : p >= 60 ? COLOR.ambar : COLOR.rojo;
      des.appendChild(h('div', { class: 'tg-area', 'data-area': a.area_id }, [
        h('div', { class: 'tg-area-cab' }, [h('span', { text: a.area_titulo }), a.area_titulo_en ? h('span', { class: 'tg-en', lang: 'en', text: ' · ' + a.area_titulo_en }) : null, h('b', { class: 'tg-area-n', text: ok + ' / ' + t })]),
        h('div', { class: 'tg-area-barra' }, [h('i', { style: 'width:' + p + '%;background:' + c })])
      ]));
    });
    res.appendChild(des);

    /* checklist dinámico agrupado por unidad */
    var ck = D.checklist || {};
    function lista(titulo, tituloEn, filtro, campo, campoEn, clase) {
      var grupos = [], porU = {};
      D.items.forEach(function (it, n) {
        if (!filtro(S.items[n])) return;
        var u = it.unidad;
        if (!porU[u]) { porU[u] = { unidad: u, url: it.unidad_url, titulo: it.unidad_titulo, frases: [] }; grupos.push(porU[u]); }
        var f = it[campo];
        if (f && porU[u].frases.every(function (x) { return x.f !== f; })) porU[u].frases.push({ f: f, en: campoEn ? it[campoEn] : null });
      });
      grupos.sort(function (a, b) { return a.unidad - b.unidad; });
      var s = h('section', { class: 'tg-check ' + clase }, [h('h2', { text: titulo }), tituloEn ? h('p', { class: 'tg-en', lang: 'en', text: tituloEn }) : null]);
      if (!grupos.length) { s.appendChild(h('p', { class: 'tg-vacio', text: clase === 'pendiente' ? (ck.mensaje_sin_pendientes || '¡Excelente! No hay nada pendiente en este test.') : 'Todavía no hay aciertos en el primer intento.' })); return s; }
      var ul = h('ul', { class: 'tg-check-lista' });
      grupos.forEach(function (g) {
        var li = h('li', { class: 'tg-check-u', 'data-unidad': String(g.unidad) });
        li.appendChild(h('div', { class: 'tg-check-cab' }, [
          h('b', { text: 'Unidad ' + g.unidad + ' · ' + (g.titulo || '') }),
          h('a', { class: 'tg-enlace-u', href: g.url, text: (ck.texto_enlace || 'Repasar unidad {unidad}').replace('{unidad}', g.unidad) + ' →' })
        ]));
        var ul2 = h('ul');
        g.frases.forEach(function (x) { ul2.appendChild(h('li', {}, [h('span', { text: (clase === 'pendiente' ? '☐ ' : '☑ ') + x.f }), x.en ? h('span', { class: 'tg-en', lang: 'en', text: ' · ' + x.en }) : null])); });
        li.appendChild(ul2); ul.appendChild(li);
      });
      s.appendChild(ul);
      return s;
    }
    var cols = h('div', { class: 'tg-checks' });
    cols.appendChild(lista(ck.titulo_ya || 'Lo que ya puedes decir', ck.titulo_ya_en, function (st) { return !!st.primero; }, ck.campo_ya || 'puede_decir', ck.campo_ya_en || 'puede_decir_en', 'ya'));
    cols.appendChild(lista(ck.titulo_pendiente || 'Lo que todavía no puedes decir', ck.titulo_pendiente_en, function (st) { return !st.primero; }, ck.campo_pendiente || 'pendiente_decir', null, 'pendiente'));
    res.appendChild(cols);
    var otra = h('button', { class: 'btn tg-repetir', type: 'button', text: '↻ Hacer el test otra vez' });
    otra.addEventListener('click', function () { borrar(); S = nuevoEstado(); guardar(); pintar(); window.scrollTo({ top: 0 }); });
    res.appendChild(h('div', { class: 'tg-pie' }, [otra, h('a', { class: 'btn sec', href: 'index.html', text: 'Volver al inicio' })]));
    app.appendChild(res);
    avisarProgreso(pts, total, niv);
  }

  /* ---------- arranque ---------- */
  var iniciado = false;
  function iniciar() {
    if (iniciado) return;
    if (document.querySelector('script[data-acceso-bloque]')) return; /* contenido aún cifrado */
    var datos = document.getElementById('tg-datos'); app = document.getElementById('tg-app');
    if (!datos || !app) return;
    try { D = JSON.parse(datos.textContent); } catch (e) { app.textContent = 'No se pudo cargar el test.'; return; }
    iniciado = true;
    S = cargar() || nuevoEstado();
    if (S.terminado && S.progresoEnviado === undefined) S.progresoEnviado = true; /* resultado de antes de conectar «My progress» */
    if (S.items.every(function (x) { return x.resuelto; })) { if (!S.terminado) recienTerminado = true; S.terminado = true; }
    pintar();
    window.TG = { datos: function () { return D; }, estado: function () { return S; }, reiniciar: function () { borrar(); S = nuevoEstado(); pintar(); } };
  }
  document.addEventListener('DOMContentLoaded', iniciar);
  document.addEventListener('acceso:contenido', iniciar);
  if (document.readyState !== 'loading') iniciar();
})();
