// What every robot page does: the 3D view at the top, and the demo that starts on a click.
import { stage } from './robots.js?v=8';

for (const b of document.querySelectorAll('.demo button')) b.onclick = () => {
    const f = document.createElement('iframe'); f.src = b.dataset.src; f.title = b.dataset.title; f.allow = 'fullscreen'; b.parentElement.replaceChildren(f); f.focus();
};
for (const view of document.querySelectorAll('[data-view]')) {
    try {                                             // without WebGL the still image stays
        const s = stage(view.querySelector('canvas'), [view.dataset.view], { orbit: true });
        s.ready.then(() => view.classList.add('live'), console.error);
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) s.setLoose(false);
    } catch (e) { console.warn(e); }
}
