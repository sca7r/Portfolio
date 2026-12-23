// The light or dark theme, set before the page is drawn. Loaded in <head> without "defer" on purpose.
var saved;
try { saved = localStorage.getItem('theme'); } catch { }                      // some visitors block storage
document.documentElement.dataset.theme = saved || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
function toggleTheme() {
    var d = document.documentElement.dataset;
    d.theme = d.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('theme', d.theme); } catch { }
}
