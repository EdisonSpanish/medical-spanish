/* glosario global de Medical. Los datos van cifrados dentro de glosario.html. */
(function () {
  'use strict';
  var iniciado = false;
  var voz = null, haySintesis = ('speechSynthesis' in window);
  var actual = null;
  function elegirVoz() {
    if (!haySintesis) return;
    var vs = speechSynthesis.getVoices();
    voz = null;
    ['es-MX', 'es-US', 'es-419', 'es-CO', 'es-AR', 'es'].some(function (p) {
      var v = vs.filter(function (x) { return x.lang.replace('_', '-').indexOf(p) === 0; })[0];
      if (v) { voz = v; return true; }
    });
  }
  if (haySintesis) { elegirVoz(); speechSynthesis.onvoiceschanged = elegirVoz; }
  function norm(t) {
    return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  }
  function hablarTTS(t) {
    if (!haySintesis) return;
    speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(t);
    u.lang = voz ? voz.lang : 'es-MX';
    if (voz) u.voice = voz;
    u.rate = 0.85;
    speechSynthesis.speak(u);
  }
  function reproducir(src, onend) {
    if (actual) { try { actual.pause(); } catch (e) {} actual = null; }
    var a = new Audio(src);
    actual = a;
    a.onended = function () { actual = null; if (onend) onend(); };
    a.onerror = function () { actual = null; if (onend) onend(true); };
    var p = a.play();
    if (p && p.catch) p.catch(function () { actual = null; if (onend) onend(true); });
  }
  function decir(item) {
    if (haySintesis) speechSynthesis.cancel();
    if (item.audio) {
      reproducir('audio/palabras/' + item.audio, function (err) { if (err) hablarTTS(item.es); });
    } else {
      hablarTTS(item.es);
    }
  }
  var CAT = { vocabulario: 'Vocabulario', frase: 'Frase clave', 'falso amigo': 'Falso amigo' };
  function iniciar() {
    if (iniciado) return;
    var datosEl = document.getElementById('glosario-datos');
    var lista = document.getElementById('glosario-lista');
    if (!datosEl || !lista) return;
    iniciado = true;
    var datos = JSON.parse(datosEl.textContent);
    var input = document.getElementById('glosario-q');
    var cuenta = document.getElementById('glosario-cuenta');
    var vacio = document.getElementById('glosario-vacio');
    var nivel = 'Todos';
    var botones = Array.prototype.slice.call(document.querySelectorAll('.glosario-niveles button'));

    function coincide(it, q) {
      if (!q) return true;
      return norm(it.es).indexOf(q) !== -1 || norm(it.en).indexOf(q) !== -1 || norm(it.nota).indexOf(q) !== -1;
    }
    function pintar() {
      var q = norm(input.value);
      var frag = document.createDocumentFragment();
      var n = 0;
      datos.forEach(function (it) {
        if (nivel !== 'Todos' && it.nivel !== nivel) return;
        if (!coincide(it, q)) return;
        n++;
        var li = document.createElement('li');
        li.className = 'glosario-item';
        li.setAttribute('data-nivel', it.nivel);
        li.setAttribute('data-categoria', it.categoria);
        li.setAttribute('data-unidad', String(it.unidad));
        li.setAttribute('data-audio', it.audio ? 'mp3' : 'tts');
        var txt = document.createElement('div');
        var es = document.createElement('p');
        es.className = 'g-es';
        es.lang = 'es';
        es.textContent = it.es;
        var en = document.createElement('p');
        en.className = 'g-en';
        en.lang = 'en';
        en.textContent = it.en;
        txt.appendChild(es);
        txt.appendChild(en);
        if (it.nota && it.categoria !== 'frase') {
          var nota = document.createElement('p');
          nota.className = 'g-nota';
          nota.textContent = it.nota;
          txt.appendChild(nota);
        }
        var meta = document.createElement('div');
        meta.className = 'glosario-meta';
        var b1 = document.createElement('span');
        b1.className = 'badge';
        b1.textContent = it.nivel;
        var b2 = document.createElement('span');
        b2.className = 'badge ' + (it.categoria === 'falso amigo' ? 'cat-falso' : it.categoria === 'frase' ? 'cat-frase' : 'cat-voc');
        b2.textContent = CAT[it.categoria] || it.categoria;
        var b3 = document.createElement('span');
        b3.className = 'badge';
        b3.textContent = 'Unidad ' + it.unidad;
        meta.appendChild(b1); meta.appendChild(b2); meta.appendChild(b3);
        txt.appendChild(meta);
        var acc = document.createElement('div');
        acc.className = 'glosario-acciones';
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn sec g-audio';
        btn.setAttribute('aria-label', 'Escuchar: ' + it.es);
        btn.textContent = '🔊 Escuchar';
        btn.addEventListener('click', function () { decir(it); });
        var a = document.createElement('a');
        a.className = 'btn g-unidad';
        a.href = 'unidad-' + it.unidad + '.html';
        a.textContent = 'Unidad ' + it.unidad;
        acc.appendChild(btn);
        acc.appendChild(a);
        li.appendChild(txt);
        li.appendChild(acc);
        frag.appendChild(li);
      });
      lista.textContent = '';
      lista.appendChild(frag);
      cuenta.textContent = n + (n === 1 ? ' resultado' : ' resultados');
      vacio.hidden = n !== 0;
    }
    input.addEventListener('input', pintar);
    botones.forEach(function (b) {
      b.addEventListener('click', function () {
        nivel = b.getAttribute('data-nivel');
        botones.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        pintar();
      });
    });
    pintar();
  }
  document.addEventListener('DOMContentLoaded', iniciar);
  document.addEventListener('acceso:contenido', iniciar);
  if (document.readyState !== 'loading') iniciar();
})();
