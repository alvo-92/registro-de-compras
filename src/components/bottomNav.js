/**
 * Barra de navegação inferior otimizada para uso com uma mão (polegar).
 */

import { store } from '../state/store.js';
import { icons } from '../utils/icons.js';

export function renderBottomNav(root, { activeTab, onChangeTab }) {
  const pendingCount = store.getPendingCount();

  const tabs = [
    { id: 'form', label: 'Registrar', icon: icons.plusCircle(22) },
    { id: 'history', label: 'Histórico', icon: icons.clock(22), badge: pendingCount },
    { id: 'settings', label: 'Ajustes', icon: icons.settings(22) }
  ];

  root.innerHTML = tabs
    .map(
      (tab) => `
      <button
        type="button"
        class="nav-btn ${activeTab === tab.id ? 'active' : ''}"
        data-tab="${tab.id}"
        aria-current="${activeTab === tab.id ? 'page' : 'false'}"
      >
        ${tab.icon}
        <span>${tab.label}</span>
        ${tab.badge > 0 ? `<span class="nav-badge">${tab.badge}</span>` : ''}
      </button>
    `
    )
    .join('');

  root.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => onChangeTab(btn.dataset.tab));
  });
}
