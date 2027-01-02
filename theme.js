// Runs before the page is drawn, so a visitor who uses dark mode never sees a
// white flash. ThemeContext.jsx takes over once the site has started.
(function () {
  var saved = null;
  try { saved = localStorage.getItem('theme'); } catch (e) { /* no storage */ }
  var dark = saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  if (dark) document.documentElement.classList.add('dark');
})();
