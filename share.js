'use strict';
// Share the download page: the phone's share sheet, or copy the link.
document.querySelectorAll('[data-share]').forEach(function (button) {
  button.addEventListener('click', function () {
    var url = new URL(button.getAttribute('data-share'), location.href).href;
    if (navigator.share) {
      navigator.share({ title: 'Aura Matrix Scanner 369', url: url }).catch(function () {});
      return;
    }
    var label = button.textContent;
    var copied = function () {
      button.textContent = button.getAttribute('data-done');
      setTimeout(function () { button.textContent = label; }, 2500);
    };
    var byHand = function () { window.prompt(label, url); };
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(copied, byHand);
    else byHand();
  });
});
