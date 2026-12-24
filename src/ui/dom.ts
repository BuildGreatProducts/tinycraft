export const el = <T extends HTMLElement>(h: string) => { const d = document.createElement('div'); d.innerHTML = h.trim(); return d.firstElementChild as T; };
/** start an animation class again from the beginning */
export const again = (e: Element, c: string) => { e.classList.remove(c); void (e as HTMLElement).offsetWidth; e.classList.add(c); };
export const BUTTON = `<svg class="coin" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="#d9ad58"/><circle cx="10" cy="10" r="6.6" fill="#c08f3e"/><g fill="#4a2d1b"><circle cx="8" cy="8" r="1.2"/><circle cx="12" cy="8" r="1.2"/><circle cx="8" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/></g></svg>`;
export const SPOOL = (c: string) => `<svg class="spool" viewBox="0 0 30 34" aria-hidden="true"><path d="M4 3h22l-3 5H7z" fill="#b98650"/><path d="M7 26h16l3 5H4z" fill="#8a5c39"/><rect x="8" y="8" width="14" height="18" rx="2" fill="${c}"/><path d="M8 11.5l14 1.5M8 15l14 1.5M8 18.5l14 1.5M8 22l14 1.5" stroke="#0003" stroke-width="1.2"/><path d="M10 9v16" stroke="#fff6" stroke-width="1.6"/></svg>`;
export const CANDLE = `<svg viewBox="0 0 15 34" aria-hidden="true"><path d="M2.5 16.5q5 2.6 10 0V32q-5 2.4-10 0z" fill="#efe2c4"/><path d="M2.5 16.5q5 2.6 10 0V21q-1.4 3-2.4 0-2 2-3.2-.4-1.800 3.6-4.400 0z" fill="#fffaea"/><path d="M7.500 17v-4" stroke="#33271c" stroke-width="1.300"/><g class="f"><path d="M7.500 1c3 5 4 7 4 9a4 4 0 0 1-8 0c0-2 1-4 4-9z" fill="#ff9a2e"/><path d="M7.500 6c1.600 2.500 2 3.600 2 4.700a2 2 0 0 1-4 0c0-1.100.4-2.200 2-4.700z" fill="#fff0b0"/></g></svg>`;
export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
/** a keyboard key, drawn as one */
export const cap = (k: string) => `<kbd>${k}</kbd>`;
