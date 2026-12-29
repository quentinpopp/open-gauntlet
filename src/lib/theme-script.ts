/** Server-safe: the layout runs this before the first paint. */

export const THEME_KEY = 'open-gauntlet-theme';

export const THEME_SCRIPT = `try { if (localStorage.getItem('${THEME_KEY}') === 'light') document.documentElement.classList.add('light'); } catch (e) {}`;
