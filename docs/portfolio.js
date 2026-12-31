'use strict';
(() => {
  const $ = selector => document.querySelector(selector);
  const list = selector => Array.from(document.querySelectorAll(selector));
  const tabs = list('.switches button');
  const cards = list('.card');
  const filters = list('.filters button');
  const search = $('#find');
  let active = 'all';
  function selectProject(i) {
    tabs.forEach((button, j) => {
      button.setAttribute('aria-pressed', String(i === j));
      document.getElementById(button.getAttribute('aria-controls')).hidden = i !== j;
    });
  }
  tabs.forEach((button, i) => {
    button.addEventListener('click', () => selectProject(i));
    button.addEventListener('keydown', ev => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(ev.key)) return;
      ev.preventDefault();
      const next = ev.key === 'Home' ? 0 : ev.key === 'End' ? tabs.length - 1 :
        (i + (ev.key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length;
      tabs[next].focus();
      selectProject(next);
    });
  });
  function refresh() {
    const words = search.value.trim().toLowerCase().split(/\s+/);
    let count = 0;
    cards.forEach(card => {
      const haystack = (card.dataset.slug + ' ' + (card.dataset.search || '') + ' ' + card.textContent).toLowerCase();
      const ok = (active === 'all' || card.dataset.kind === active)
        && words.every(word => haystack.includes(word));
      card.hidden = !ok;
      if (ok) count++;
    });
    $('#count').textContent = count + ' 项';
    $('#empty').hidden = !!count;
    filters.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.kind === active)));
  }
  filters.forEach(b => b.addEventListener('click', () => {
    active = b.dataset.kind;
    refresh();
  }));
  $('#empty button').addEventListener('click', () => {
    active = 'all';
    search.value = '';
    refresh();
    search.focus();
  });
  search.addEventListener('input', refresh);
  window.addEventListener('pageshow', refresh);
  for (const s of ['.switches', '.search', '.filters']) $(s).hidden = false;
  refresh();
})();
