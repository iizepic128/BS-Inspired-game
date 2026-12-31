// Objective, toast and prompt panels. Plain DOM; styling lives in styles.css.

export class Hud {
  constructor() {
    this.objective = document.getElementById("objective");
    this.detail = document.getElementById("objective-detail");
    this.toastEl = document.getElementById("toast");
    this.toastTimer = 0;
    this.promptEl = document.getElementById("prompt");
    this.forkEl = document.getElementById("fork-status");
    this.resinEl = document.getElementById("resin-status");
    this.conditionEl = document.getElementById("condition");
    this.vignetteEl = document.getElementById("vignette");
    this.fadeEl = document.getElementById("fade");
  }

  setPrompt(text) {
    if (this.promptEl.textContent !== text) this.promptEl.textContent = text;
    this.promptEl.classList.toggle("visible", !!text);
  }

  setForkStatus(text, resin = "") {
    if (this.forkEl.textContent !== text) this.forkEl.textContent = text;
    if (this.resinEl.textContent !== resin) this.resinEl.textContent = resin;
    this.resinEl.hidden = !resin;
  }

  setObjective(title, detail = "") {
    this.objective.textContent = title;
    this.detail.textContent = detail;
  }

  // No health bar: a crimson edge that deepens as Mara weakens, and a status word.
  setVitality(health, word) {
    const hurt = Math.max(0, Math.min(1, (100 - health) / 85));
    this.vignetteEl.style.opacity = (hurt * hurt).toFixed(3);
    this.vignetteEl.classList.toggle("pulse", health <= 15);
    if (this.conditionEl.textContent !== word) this.conditionEl.textContent = word;
    this.conditionEl.hidden = !word;
  }

  // A district's closing card: a title and a few lines. Any key or click closes it.
  card(title, lines) {
    const el = document.getElementById("card");
    document.getElementById("card-title").textContent = title;
    const list = document.getElementById("card-lines");
    list.replaceChildren(...lines.map(text => Object.assign(document.createElement("p"), { textContent: text })));
    el.hidden = false;
    const close = () => { el.hidden = true; window.removeEventListener("keydown", close); el.removeEventListener("click", close); };
    setTimeout(() => { window.addEventListener("keydown", close); el.addEventListener("click", close); }, 600);
  }

  blackout() {
    this.fadeEl.classList.remove("out");
    this.fadeEl.classList.add("in");
    setTimeout(() => { this.fadeEl.classList.remove("in"); this.fadeEl.classList.add("out"); }, 900);
  }

  toast(message, seconds = 3.5) {
    this.toastEl.textContent = message;
    this.toastEl.classList.add("visible");
    this.toastTimer = seconds;
  }

  update(dt) {
    if (this.toastTimer <= 0) return;
    this.toastTimer -= dt;
    if (this.toastTimer <= 0) this.toastEl.classList.remove("visible");
  }
}
