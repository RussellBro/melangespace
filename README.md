# melangespace.com

Static site on GitHub Pages. Pushing to `main` publishes it. No build step: edit the HTML directly.

- `index.html`, `careers.html`, `contact.html`
- `css/site.css`: three colours (ink, spice, ice), one typeface (Archivo, variable width)
- `js/ground.js`: the WebGL ground. The headline text is in `data-lines` and `data-tall` (phone) on `.ground`
- `js/dem.js`: elevation around Shackleton crater, NASA LRO LOLA, every 120 m, shown first
- `assets/ground-30m.bin`: the same map every 30 m, loaded once the page is up
- After changing css or js, raise the `?v=` number in the three HTML files, or visitors keep the old copy for hours
- `js/site.js`: day and night, fitted type, scroll-driven film, copy email
- `assets/drop/`: frames of the drop-test film

The water on the map is an illustration, not data; the footer says so.
