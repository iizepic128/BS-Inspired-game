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
