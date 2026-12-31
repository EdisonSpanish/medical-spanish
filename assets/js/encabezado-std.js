/* Encabezado estandar con nivel, 2026-12-31 */
(function(){
 function iniciar(){
  var b=document.querySelector('.menu-std-btn'),h=document.querySelector('header.barra');
  if(b&&h&&!b.dataset.listo){b.dataset.listo='1';b.addEventListener('click',function(){var o=h.classList.toggle('menu-abierto');b.setAttribute('aria-expanded',o?'true':'false');});}
  ajustar();
 }
 function ajustar(){
  document.querySelectorAll('header.barra .nav-grupo').forEach(function(d){
   var s=d.querySelector(':scope > summary');
   if(s)d.classList.toggle('abre-izquierda',s.getBoundingClientRect().left>window.innerWidth-450);
  });
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',iniciar);else iniciar();
 window.addEventListener('load',ajustar);window.addEventListener('resize',ajustar);
 document.addEventListener('toggle',ajustar,true);
})();
