(function(){var c=false;
function cargar(){if(c)return;c=true;fetch('assets/js/medico.enc.json').then(function(r){return r.json()}).then(function(o){return window.EdisonAcceso.descifrarTexto(o)}).then(function(js){var s=document.createElement('script');s.textContent=js;document.body.appendChild(s)})['catch'](function(){c=false})}
document.addEventListener('acceso:contenido',cargar);
if(!document.querySelector('script[data-acceso-bloque]')&&document.querySelector('main[data-protegida]')&&!document.querySelector('[data-acceso-gate]'))cargar();})();