'use strict';
(function () {
  var form = document.getElementById('booking');
  if (form) {
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var f = form.elements;
      var text = 'Namaste, I would like to book a session.\nName: ' + f['name'].value +
        '\nAbout: ' + f['about'].value +
        (f['date'].value ? '\nPreferred date: ' + f['date'].value : '');
      window.open('https://wa.me/' + form.dataset.to + '?text=' + encodeURIComponent(text), '_blank', 'noopener');
    });
  }
  // A category chosen from the capsules opens.
  function openFromAddress() {
    var target = location.hash && document.getElementById(location.hash.slice(1));
    if (target && target.tagName === 'DETAILS') target.open = true;
  }
  window.addEventListener('hashchange', openFromAddress);
  openFromAddress();

  var box = document.getElementById('search');
  if (!box) return;
  // An everyday word finds a service when it starts one of its words.
  function byWord(words, wanted) {
    if (wanted.length < 2) return false;
    return words.split('|').some(function (w) {
      return w && (w === wanted || (wanted.length >= 3 && w.indexOf(wanted) === 0) ||
        (w.length >= 3 && (' ' + wanted + ' ').indexOf(' ' + w + ' ') !== -1));
    });
  }
  var none = document.getElementById('none');
  box.addEventListener('input', function () {
    var wanted = box.value.trim().toLowerCase();
    var any = false;
    document.querySelectorAll('.cat').forEach(function (section) {
      var title = section.querySelector('h2').textContent.toLowerCase();
      var whole = wanted !== '' && title.indexOf(wanted) !== -1;
      var shown = 0;
      section.querySelectorAll('li').forEach(function (item) {
        var match = whole || item.dataset.name.indexOf(wanted) !== -1 ||
          byWord(item.dataset.words || '', wanted);
        item.hidden = !match;
        if (match) shown++;
      });
      section.hidden = shown === 0;
      section.open = wanted !== '' && shown > 0;
      if (shown) any = true;
    });
    none.hidden = any;
  });
})();
