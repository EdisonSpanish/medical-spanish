/* tests-bloques-progreso v1 — medidor aparte de los 8 tests por bloques en la portada de Medical (#tests-bloques).
   Fuentes: (1) localStorage «medical-tests-bloques-v1» (mejor % de cada bloque, guardado al terminar el test)
            y el estado guardado de cada test «test-general-v1:medical-bloque-XX-YY» si ya está terminado;
            (2) «Progreso web»: filas con tema «test-bloque-XX-YY», vía EdisonAcceso.historial() si hay sesión por correo/Google.
   Se queda con el mejor porcentaje de cada bloque. Aprobado = mejor ≥ 90 %. No toca el progreso de las unidades. */
(function () {
  'use strict';
  var BLOQUES = ['01-05', '06-10', '11-15', '16-20', '21-25', '26-30', '31-35', '36-40'];
  var MIN = 90, MK = 'medical-tests-bloques-v1';
  function leerLocal() {
    var r = {};
    try {
      var m = JSON.parse(localStorage.getItem(MK) || '{}') || {};
      BLOQUES.forEach(function (b) { if (m[b] && isFinite(+m[b].mejor)) r[b] = +m[b].mejor; });
    } catch (e) {}
    BLOQUES.forEach(function (b) {
      try {
        var s = JSON.parse(localStorage.getItem('test-general-v1:medical-bloque-' + b) || 'null');
        if (s && s.terminado && s.items && s.items.length) {
          var pts = 0; s.items.forEach(function (x) { if (x.primero) pts++; });
          var p = Math.round(pts / s.items.length * 1000) / 10;
          if (r[b] == null || p > r[b]) r[b] = p;
        }
      } catch (e) {}
    });
    return r;
  }
  function fmt(p) { return (Math.round(p * 10) / 10).toLocaleString('es') + ' %'; }
  function pintar(res) {
    var caja = document.getElementById('tests-bloques'); if (!caja) return;
    var aprob = 0;
    BLOQUES.forEach(function (b) {
      var a = caja.querySelector('.tests-bloques-enlaces a[href="test-bloque-' + b + '.html"]'); if (!a) return;
      var viejo = a.querySelector('.tb-estado'); if (viejo) viejo.remove();
      a.classList.remove('tb-aprobado', 'tb-intentado');
      var p = res[b];
      if (p == null) { a.removeAttribute('data-estado'); return; }
      var s = document.createElement('span');
      if (p >= MIN) {
        aprob++; a.classList.add('tb-aprobado'); a.setAttribute('data-estado', 'aprobado');
        s.className = 'tb-estado tb-ok'; s.textContent = '✓'; s.setAttribute('aria-label', 'Aprobado con ' + fmt(p)); s.title = 'Aprobado · ' + fmt(p);
      } else {
        a.classList.add('tb-intentado'); a.setAttribute('data-estado', 'intentado');
        s.className = 'tb-estado tb-pct'; s.textContent = fmt(p); s.setAttribute('aria-label', 'Mejor resultado ' + fmt(p) + ', todavía no aprobado');
      }
      a.appendChild(s);
    });
    var med = caja.querySelector('.tb-medidor');
    if (!med) {
      med = document.createElement('div'); med.className = 'tb-medidor';
      med.innerHTML = '<p class="tb-medidor-txt"></p><div class="tb-medidor-barra" role="progressbar" aria-valuemin="0" aria-valuemax="8"><i></i></div>';
      var enl = caja.querySelector('.tests-bloques-enlaces');
      enl.parentNode.insertBefore(med, enl);
    }
    med.querySelector('.tb-medidor-txt').textContent = aprob + ' / 8 tests aprobados (≥ 90 %)';
    med.querySelector('.tb-medidor-barra').setAttribute('aria-valuenow', String(aprob));
    med.querySelector('.tb-medidor-barra i').style.width = (aprob / 8 * 100) + '%';
    med.setAttribute('data-aprobados', String(aprob));
  }
  var remoto = {};
  function combinar() {
    var r = leerLocal();
    Object.keys(remoto).forEach(function (b) { if (r[b] == null || remoto[b] > r[b]) r[b] = remoto[b]; });
    pintar(r);
  }
  function desdeProgresoWeb() {
    var E = window.EdisonAcceso;
    if (!E || !E.historial || !E.alumno || !E.alumno()) return;
    E.historial().then(function (filas) {
      (filas || []).forEach(function (f) {
        if (f.sitio && f.sitio !== 'medical') return;
        var m = /^test-bloque-(\d\d-\d\d)$/.exec(String(f.tema || '')); if (!m) return;
        var p = f.porcentaje != null ? +f.porcentaje : (f.total ? 100 * f.aciertos / f.total : NaN);
        if (!isFinite(p)) return;
        if (remoto[m[1]] == null || p > remoto[m[1]]) remoto[m[1]] = p;
      });
      combinar();
    }).catch(function () {});
  }
  function iniciar() { if (!document.getElementById('tests-bloques')) return; combinar(); desdeProgresoWeb(); }
  document.addEventListener('DOMContentLoaded', iniciar);
  document.addEventListener('acceso:contenido', function () { setTimeout(iniciar, 0); });
  document.addEventListener('acceso:entrada', function () { setTimeout(iniciar, 0); });
  window.addEventListener('pageshow', iniciar);
  window.addEventListener('storage', function (e) { if (!e.key || e.key === MK || e.key.indexOf('test-general-v1:medical-bloque-') === 0) combinar(); });
  if (document.readyState !== 'loading') iniciar();
  window.TestsBloquesProgreso = { actualizar: iniciar };
})();
