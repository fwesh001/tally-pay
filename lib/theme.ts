export const THEME_KEY = 'tally-pay-theme';

// Apply a saved override before first paint. No value means CSS follows the device.
export const THEME_INIT = `try {
  const theme = localStorage.getItem(${JSON.stringify(THEME_KEY)});
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
} catch {}`;
