// Keep the overview complete and sequential; tool numbers are not persistent IDs.
(function () {
  'use strict';
  var grid = document.querySelector('#overview .toc-grid');
  if (!grid) return;

  var excluded = new Set(['overview', 'tool-deck', 'faq']);
  var seen = new Set();
  var oldLabels = new Map();
  grid.querySelectorAll('.toc-card').forEach(function (card) {
    var label = card.querySelector('[data-zh][data-en]');
    if (label) oldLabels.set(card.getAttribute('href'), label);
  });
  var fragment = document.createDocumentFragment();
  var number = 0;

  document.querySelectorAll('.sidebar-nav a[href^="#"]').forEach(function (link) {
    var href = link.getAttribute('href');
    var id = href.slice(1);
    var target = document.getElementById(id);
    if (excluded.has(id) || seen.has(id) || !target) return;
    seen.add(id);

    var kind;
    var source;
    if (id === 'resources') {
      kind = 'resources';
      source = target.querySelector('h3[data-zh][data-en]') || link;
    } else {
      kind = target.dataset.category === 'resources' ? 'resources'
        : target.closest('#other') ? 'other'
        : target.querySelector('.badge-m2') ? 'm2' : 'core';
      source = oldLabels.get(href)
        || target.querySelector('h2[data-zh][data-en]') || link;
    }

    var card = document.createElement('a');
    card.className = 'toc-card';
    card.setAttribute('href', href);
    var badge = document.createElement('span');
    badge.className = 'toc-card-num ' + kind;
    badge.textContent = String(++number);
    var label = document.createElement('span');
    label.setAttribute('data-zh', source.getAttribute('data-zh'));
    label.setAttribute('data-en', source.getAttribute('data-en'));
    label.textContent = source.getAttribute('data-zh');
    card.append(badge, label);
    fragment.appendChild(card);
  });

  if (number > 0) grid.replaceChildren(fragment);
})();
