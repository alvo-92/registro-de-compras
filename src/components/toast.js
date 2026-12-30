/**
 * Sistema de notificações toast flutuantes para feedback visual imediato.
 */

import { icons, escapeHtml } from '../utils/icons.js';

const container = () => document.getElementById('toast-container');

export function showToast(message, type = 'success', durationMs = 3600) {
  const root = container();
  if (!root) return;

  const iconSvg =
    type === 'success'
      ? icons.checkCircle(18)
      : type === 'warning'
      ? icons.alertTriangle(18)
      : icons.alertTriangle(18);

  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<span>${iconSvg}</span><span style="flex:1">${escapeHtml(message)}</span>`;
  root.appendChild(el);

  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    el.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
    setTimeout(() => el.remove(), 220);
  }, durationMs);
}

/**
 * Vibração tátil suave em dispositivos Android compatíveis.
 */
export function haptic(pattern = 18) {
  try {
    if (navigator.vibrate) navigator.vibrate(pattern);
  } catch {
    // ignora em dispositivos sem suporte
  }
}
