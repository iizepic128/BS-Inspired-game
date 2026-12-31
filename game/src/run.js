// What Mara knows and carries in this run, how she's holding up, and the things she uses (not
// grafts) with E or F. No DOM and no three.js: the game reads the text getters and the messages.
//
// From the Spark build (feature inventory, Dec 31):
//  - Resin is both currency and mana. Tank holds 6; a run starts with 3. Upgrades add 2, once per run.
//  - Costs: graft, prune, sever, trace, seal, writ 1 each; divert 2. Sampling is free.
//  - Resin pods: F stores a pod as +1 resin; E eats it for +40 health. One or the other, never both.
//  - Resin blooms: harvest for up to +2 resin; a full tank refuses. The first harvest teaches Resin
//    (working it into seals). Blooms and pods stay gone for the rest of the run.
//  - Vitality: no health bar. Status words: winded, bleeding sap, fading. At zero Mara blacks out,
//    comes to at the last firm footing, and spills 2 resin.

export const TANK_START = 3;
export const TANK_CAP = 6;
export const COST = { graft: 1, prune: 1, sever: 1, trace: 1, seal: 1, writ: 1, divert: 2 };
export const POD_HEALTH = 40;
export const FALL_DAMAGE = 35;
export const BLACKOUT_SPILL = 2;
export const BLACKOUT_HEALTH = 50;

export class Run {
  constructor(world) {
    this.world = world;
    this.knows = { graft: true, resin: false, prune: false };
    this.resin = TANK_START;
    this.tankCap = TANK_CAP;
    this.health = 100;
    this.used = new Set();   // one-time things already used up
    this.state = { sluiceSealed: false, mastReached: false };
    this.events = [];        // { type: ... } drained by the game each frame
  }

  get resinText() {
    return `Resin ${this.resin}/${this.tankCap}`;
  }

  // Status word for how Mara is holding up. Empty when she's fine.
  get condition() {
    if (this.health <= 15) return "fading";
    if (this.health <= 40) return "bleeding sap";
    if (this.health <= 70) return "winded";
    return "";
  }

  canAfford(kind) {
    return this.resin >= (COST[kind] ?? 0);
  }

  spend(kind) {
    const cost = COST[kind] ?? 0;
    if (this.resin < cost) return false;
    this.resin -= cost;
    return true;
  }

  hurt(amount, cause) {
    this.health = Math.max(0, this.health - amount);
    this.events.push({ type: "hurt", amount, cause });
    if (this.health === 0) {
      const spilled = Math.min(BLACKOUT_SPILL, this.resin);
      this.resin -= spilled;
      this.health = BLACKOUT_HEALTH;
      this.events.push({ type: "blackout", spilled });
      return "blackout";
    }
    return "hurt";
  }

  heal(amount) {
    this.health = Math.min(100, this.health + amount);
    this.events.push({ type: "healed", amount });
  }

  // Is this entity something to use rather than graft?
  usable(entity) {
    return !!entity?.piece.use && !this.used.has(entity.piece.id);
  }

  prompt(entity) {
    switch (entity.piece.use) {
      case "resin-bloom": return "E · Harvest the Resin Bloom";
      case "pod": return "E · Eat the resin pod   F · Store it";
      case "tool-roll": return "E · Open the tool roll";
      case "sluice": return this.state.sluiceSealed ? "" : "E · Seal the split gasket";
      case "mast": return this.state.mastReached ? "" : "E · Wake the Rain Mast";
      default: return "";
    }
  }

  use(entity) {
    switch (entity.piece.use) {
      case "resin-bloom": return this.harvestBloom(entity);
      case "pod": return this.eatPod(entity);
      case "tool-roll": return this.openToolRoll(entity);
      case "sluice": return this.sealSluice(entity);
      case "mast": return this.wakeMast();
      default: return "";
    }
  }

  // F on a usable thing. Only pods take it for now; Drain will.
  store(entity) {
    if (entity?.piece.use === "pod" && this.usable(entity)) return this.storePod(entity);
    return null;
  }

  takeUp(entity) {
    this.used.add(entity.piece.id);
    this.world.removePiece(entity.piece.id);
    this.events.push({ type: "taken", id: entity.piece.id });
  }

  harvestBloom(entity) {
    if (this.resin >= this.tankCap) return "Your tank is full. The bloom can wait.";
    const gained = Math.min(2, this.tankCap - this.resin);
    this.resin += gained;
    this.takeUp(entity);
    this.events.push({ type: "harvest" });
    if (!this.knows.resin) {
      this.knows.resin = true;
      return `The bloom gives up its amber (+${gained} resin). Your hands remember how to work it into a seal.`;
    }
    return `The bloom gives up its amber (+${gained} resin).`;
  }

  eatPod(entity) {
    this.takeUp(entity);
    this.heal(POD_HEALTH);
    return "You bite the pod open. Sweet, resinous. Your breathing steadies.";
  }

  storePod(entity) {
    if (this.resin >= this.tankCap) return "Your tank is full. Eat the pod or leave it.";
    this.takeUp(entity);
    this.resin += 1;
    this.events.push({ type: "harvest" });
    return "You press the pod into the tank (+1 resin).";
  }

  openToolRoll(entity) {
    this.takeUp(entity);
    this.knows.prune = true;
    this.events.push({ type: "learned", verb: "prune" });
    return "A dead graftwright's tool roll. The shears fit the fork. Q prunes: a real cut, and it leaves a scar.";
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

  wakeMast() {
    if (this.state.mastReached) return "The mast is awake. The gondola line hums.";
    this.state.mastReached = true;
    this.events.push({ type: "objective-done" });
    return "The Rain Mast's lamps wake. Somewhere below, a gondola line starts to hum.";
  }
}
