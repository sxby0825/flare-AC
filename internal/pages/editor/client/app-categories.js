/* Application categories, managed in the categories dialog next to the
   bookmark categories. They only group the applications on the homepage.
   All rendering uses text nodes, never user-supplied HTML. */
(function () {
  'use strict';
  const t = window.FlareEditorI18n?.t || (text => text);
  const $ = id => document.getElementById(id);
  const ui = () => window.FlareEditorUI;
  function categories() {
    const store = ui()?.store;
    if (!store) return null;
    if (!Array.isArray(store.working.appCategories)) store.working.appCategories = [];
    return store.working.appCategories;
  }
  function el(tag, text, className) { const node = document.createElement(tag); if (text !== undefined) node.textContent = text; if (className) node.className = className; return node; }
  function button(text, action, className) { const node = el('button', text, className); node.type = 'button'; node.addEventListener('click', action); return node; }
  function validName(name, id) { name = name.trim(); return !!name && !categories().some(c => c.ID !== id && c.Name.trim() === name); }
  function changed() { ui()?.render(); }
  function remove(id) {
    for (const app of ui().store.working.apps) if (app.Category === id) app.Category = '';
    const list = categories(), index = list.findIndex(c => c.ID === id);
    if (index >= 0) list.splice(index, 1);
    render(); changed();
  }
  function render() {
    const list = categories(), container = $('app-category-list');
    if (!list || !container) return;
    container.replaceChildren();
    if (!list.length) container.append(el('p', t('editor.no_app_categories_yet'), 'muted'));
    list.forEach((category, index) => {
      const row = el('div', undefined, 'category'), top = el('div', undefined, 'category-top'), error = el('p', undefined, 'field-error');
      const input = el('input'); input.value = category.Name; input.dataset.appCategory = category.ID;
      input.setAttribute('aria-label', t('editor.app_category_name_label', {number: index + 1}));
      input.onchange = () => {
        if (!validName(input.value, category.ID)) { error.textContent = t('editor.the_name_must_not_be_empty_duplicated_or_reserved'); input.setAttribute('aria-invalid', 'true'); return; }
        category.Name = input.value.trim(); error.textContent = ''; input.removeAttribute('aria-invalid'); changed();
      };
      top.append(input); row.append(top, error);
      const tools = el('div', undefined, 'category-tools');
      const count = ui().store.working.apps.filter(app => app.Category === category.ID).length;
      tools.append(el('span', t('editor.app_count', {count})));
      for (const [label, offset] of [[t('editor.move_up'), -1], [t('editor.move_down'), 1]]) {
        const move = button(label, () => {
          const target = index + offset;
          [list[index], list[target]] = [list[target], list[index]];
          render(); changed();
          container.querySelectorAll('[data-app-category]')[target]?.focus();
        });
        move.disabled = index + offset < 0 || index + offset >= list.length;
        tools.append(move);
      }
      tools.append(button(t('editor.delete'), () => { if (confirm(t('editor.delete_app_category', {name: category.Name}))) remove(category.ID); }, 'danger'));
      row.append(tools); container.append(row);
    });
  }
  function focus(index) { render(); const input = $('app-category-list')?.querySelectorAll('[data-app-category]')[index]; if (input) { input.setAttribute('aria-invalid', 'true'); input.focus(); } }
  function init() {
    $('manage-categories')?.addEventListener('click', () => { $('app-category-error').textContent = ''; render(); });
    $('app-category-add-form')?.addEventListener('submit', event => {
      event.preventDefault();
      if (!categories()) return;
      const input = $('new-app-category-name'), name = input.value.trim();
      if (!validName(name)) { $('app-category-error').textContent = t('editor.the_name_must_not_be_empty_duplicated_or_reserved'); input.focus(); return; }
      categories().push({ID: ui().store.categoryID(), Name: name});
      input.value = ''; $('app-category-error').textContent = '';
      render(); changed();
    });
  }
  window.FlareAppCategories = {render, focus};
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
