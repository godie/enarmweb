(function () {
  var savedTheme = null;
  try {
    savedTheme = localStorage.getItem('theme');
  } catch {
    savedTheme = null;
  }
  var prefersDark =
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  var theme = savedTheme || (prefersDark ? 'dark' : 'light');
  document.documentElement.setAttribute('theme', theme);
})();
