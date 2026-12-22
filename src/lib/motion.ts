// Small motion helpers shared with Order Desk: text decode, odometer digits and
// the circular theme wipe. All of them stand down for people who ask the system
// for reduced motion.
export const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const GLYPHS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ0123456789';

// Letters scramble, then lock into place left to right. Returns a cancel function.
export function decodeText(el: HTMLElement, final: string): () => void {
  el.setAttribute('aria-label', final);
  if (reducedMotion() || !final.trim()) { el.textContent = final; return () => {}; }
  const start = performance.now();
  const dur = Math.min(1100, 260 + final.length * 38);
  let raf = 0;
  const frame = (now: number) => {
    const p = (now - start) / dur;
    const lock = Math.floor(Math.min(1, p) * final.length);
    let s = '';
    for (let i = 0; i < final.length; i++) {
      const ch = final[i];
      s += (i < lock || ch === ' ' || /[^A-Za-z0-9]/.test(ch)) ? ch : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
    }
    el.textContent = s;
    if (p < 1) raf = requestAnimationFrame(frame); else el.textContent = final;
  };
  frame(start);
  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}

// Each digit is a vertical strip that rolls to its value, least significant first.
export function rollNumber(el: HTMLElement, text: string, prev = '') {
  el.setAttribute('aria-label', text);
  el.classList.add('odo');
  el.textContent = '';
  const pd = prev.replace(/\D/g, '');
  let pi = pd.length - 1;
  const chars = text.split('');
  const nodes: HTMLElement[] = new Array(chars.length);
  const strips: HTMLElement[] = [];
  let k = 0;
  for (let i = chars.length - 1; i >= 0; i--) {
    const c = chars[i];
    if (/\d/.test(c)) {
      const from = pi >= 0 ? Number(pd[pi]) : 0; pi--;
      const col = document.createElement('span'); col.className = 'odo-col'; col.setAttribute('aria-hidden', 'true');
      const strip = document.createElement('span'); strip.className = 'odo-strip'; strip.dataset.to = c;
      strip.style.setProperty('--from', String(from));
      strip.style.setProperty('--dl', `${Math.min(k * 45, 360)}ms`);
      for (let d = 0; d < 10; d++) { const it = document.createElement('i'); it.textContent = String(d); strip.appendChild(it); }
      col.appendChild(strip); nodes[i] = col; strips.push(strip); k++;
    } else {
      const sym = document.createElement('span'); sym.className = 'odo-sym'; sym.setAttribute('aria-hidden', 'true'); sym.textContent = c; nodes[i] = sym;
    }
  }
  nodes.forEach(n => el.appendChild(n));
  const go = () => strips.forEach(s => { s.style.setProperty('--to', s.dataset.to || '0'); s.classList.add('go'); });
  if (reducedMotion()) { strips.forEach(s => { s.style.transition = 'none'; }); go(); return; }
  requestAnimationFrame(() => requestAnimationFrame(go));
}

// Switch theme with a circle growing out of the button (View Transitions), or
// instantly where that is not supported.
export function themeWipe(origin: HTMLElement | null, apply: () => void) {
  const root = document.documentElement;
  const r = origin?.getBoundingClientRect() ?? { left: innerWidth - 40, top: 30, width: 0, height: 0 };
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  const rad = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  root.style.setProperty('--wx', `${x}px`);
  root.style.setProperty('--wy', `${y}px`);
  root.style.setProperty('--wr', `${rad}px`);
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (reducedMotion() || !doc.startViewTransition) { apply(); return; }
  doc.startViewTransition(apply);
}
