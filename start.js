'use strict';
// Runs before the page is drawn: decides whether this device gets movement
// and the 3D scenes. Without them the same page shows as a still layout.
(function () {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  // Words, cards and phones arrive as they come into view. Should a script
  // fail, everything simply shows at once.
  if ('IntersectionObserver' in window && window.CSS && CSS.supports('translate', '0 1px')) {
    document.documentElement.classList.add('live');
    addEventListener('error', function (e) {
      if (e.target === window || e.target.tagName === 'SCRIPT') document.documentElement.classList.remove('live');
    }, true);
  }
  if (navigator.connection && navigator.connection.saveData) return;
  try {
    var gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    if (!gl) return;
    // A picture drawn by the processor alone would make the page slow.
    var info = gl.getExtension('WEBGL_debug_renderer_info');
    if (info && /swiftshader|llvmpipe|software|basic render/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))) return;
    var free = gl.getExtension('WEBGL_lose_context');
    if (free) free.loseContext();
    document.documentElement.classList.add('three');
  } catch (e) { /* the still layout stays */ }
})();
