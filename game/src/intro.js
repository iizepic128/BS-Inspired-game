// The arrival: fade from black, three captions, the Rain Mast's beacon flares, then a controls
// hint on a backing panel. Any key or click skips. Plain DOM.

const CAPTIONS = [
  "The squall took the plane down into the canopy.",
  "Mara Venn was a graftwright of Calyx once. She was coming home.",
  "Through the rain, the Rain Mast is still signalling."
];

export function playIntro({ onFlare, onDone }) {
  const root = document.getElementById("intro");
  const caption = document.getElementById("intro-caption");
  root.hidden = false;
  let finished = false;
  const timers = [];
  const at = (ms, fn) => timers.push(setTimeout(fn, ms));

  const finish = () => {
    if (finished) return;
    finished = true;
    timers.forEach(clearTimeout);
    root.classList.add("gone");
    setTimeout(() => { root.hidden = true; }, 1200);
    window.removeEventListener("keydown", finish);
    root.removeEventListener("click", finish);
    onDone?.();
  };
  window.addEventListener("keydown", finish);
  root.addEventListener("click", finish);

  CAPTIONS.forEach((text, i) => {
    at(600 + i * 3200, () => { caption.textContent = text; caption.classList.add("shown"); });
    at(600 + i * 3200 + 2600, () => caption.classList.remove("shown"));
  });
  at(600 + CAPTIONS.length * 3200, () => { onFlare?.(); finish(); });
}
