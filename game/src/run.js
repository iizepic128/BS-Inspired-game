// What Mara knows and carries in this run, and the things she can use (not graft) with E.
// No DOM and no three.js. The game shows `run.resinText` and the messages use() returns.
//
// Resin, from the Spark build: tank cap 6, a fresh tank starts at 3, upgrades add 2.
// Costs: sampling free; graft / prune / trace / seal / writ 1; divert 2.
// Resin is learned, not innate. On the rootworks route Mara learns it at the Resin Bloom.
// Open question for Ivy (not decided here): whether grafts cost resin before Resin is learned.

export const TANK_START = 3;
export const TANK_CAP = 6;
export const COST = { graft: 1, prune: 1, trace: 1, seal: 1, writ: 1, divert: 2 };

export class Run {
  constructor(world) {
    this.world = world;
    this.knows = { graft: true, resin: false };
    this.resin = 0;
    this.tankCap = TANK_CAP;
    this.used = new Set();   // ids of one-time things already used up (blooms don't grow back)
    this.state = { sluiceSealed: false, mastReached: false };
    this.events = [];        // { type: "drain", id } etc., drained by the view
  }

  get resinText() {
    return this.knows.resin ? `Resin ${this.resin}/${this.tankCap}` : "";
  }

  spend(kind) {
    const cost = COST[kind] ?? 0;
    if (!this.knows.resin || this.resin < cost) return false;
    this.resin -= cost;
    return true;
  }

  // Is this entity something to use rather than graft?
  usable(entity) {
    return !!entity?.piece.use && !this.used.has(entity.piece.id);
  }

  prompt(entity) {
    const use = entity.piece.use;
    if (use === "resin-bloom") return "E · Harvest the Resin Bloom";
    if (use === "sluice") return this.state.sluiceSealed ? "" : "E · Seal the split gasket";
    if (use === "mast") return this.state.mastReached ? "" : "E · Wake the Rain Mast";
    return "";
  }

  use(entity) {
    const use = entity.piece.use;
    if (use === "resin-bloom") return this.harvestBloom(entity);
    if (use === "sluice") return this.sealSluice(entity);
    if (use === "mast") return this.wakeMast();
    return "";
  }

  harvestBloom(entity) {
    this.used.add(entity.piece.id);
    this.world.removePiece(entity.piece.id);
    this.events.push({ type: "harvested", id: entity.piece.id });
    if (!this.knows.resin) {
      this.knows.resin = true;
      this.resin = TANK_START;
      return "The bloom gives up its amber. You remember how to work resin: the fork can carry it now.";
    }
    this.resin = Math.min(this.tankCap, this.resin + 1);
    return "The bloom gives up its amber.";
  }

  wakeMast() {
    if (this.state.mastReached) return "The mast is awake. The gondola line hums.";
    this.state.mastReached = true;
    this.events.push({ type: "objective-done" });
    return "The Rain Mast's lamps wake. Somewhere below, a gondola line starts to hum.";
  }

  sealSluice(entity) {
    if (this.state.sluiceSealed) return "The resin holds. The channel stays drained.";
    if (!this.knows.resin) return "The gasket is split. Water forces through. Something has to seal it.";
    if (!this.spend("seal")) return "Not enough resin to seal the gasket.";
    this.state.sluiceSealed = true;
    this.used.add(entity.piece.id);
    this.world.removePiece(entity.piece.drains.barrier);
    this.events.push({ type: "drain", water: entity.piece.drains.water });
    return "Resin seals the split gasket. The flooded channel drains.";
  }
}
