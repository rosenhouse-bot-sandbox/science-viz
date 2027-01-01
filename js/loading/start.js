// Loads a page's own code behind its loading screen (css/loading.css).
//
// A page's code builds its picture as soon as it runs, and on a phone that can hold the browser up for seconds. So the
// code is not in a <script> of its own, which could run before anything is on the screen. The page names it in
// <link rel="modulepreload" id="pageScript">, which starts the download at once, and it runs here, after the loading
// screen has been drawn. If it does not arrive, or stops with an error, the loading screen says so.
const box = document.getElementById('loading');
box.querySelector('a').addEventListener('click', (e) => { e.preventDefault(); location.reload(); });   // (the link by itself would lose the part of the address after #)

const drawn = new Promise((ok) => {
  requestAnimationFrame(() => setTimeout(ok));
  setTimeout(ok, 500);      // no frame is drawn in a hidden tab
});
drawn.then(() => import(document.getElementById('pageScript').href)).catch((e) => {
  console.error(e);
  box.querySelector('p').textContent = 'This page did not load. Check your connection.';
  box.classList.add('failed');
});
