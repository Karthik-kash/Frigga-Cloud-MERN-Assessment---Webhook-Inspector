// Runs in <head> before paint so the saved theme never flashes.
(function () {
  try {
    if (localStorage.getItem('nw_theme') === 'light') document.documentElement.classList.remove('dark');
    else document.documentElement.classList.add('dark');
  } catch (e) {
    document.documentElement.classList.add('dark');
  }
})();
