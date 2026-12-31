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
    this.used = new Set();   // one-time things already used up, in the current district
    this.gone = new Map();   // district id -> ids that stay gone for the rest of the run
    this.knows.divert = false;
    this.knows.trace = false;
    this.knows.drain = false;
    this.sample = null;          // a water sample the fork carries for Divert: { from: id, name }
    this.traceCooldown = 0;
    this.strand = {};            // district id -> "civic" | "root": the strand Mara last walked there
    this.writs = 0;              // Thornwood pruning writs; kept when leaving the district
    this.flags = {};             // district story flags, e.g. flags["wet-crown.grove"] = true
    this.state = {
      sluiceSealed: false, mastReached: false,
      floodgateDrained: false, seamTraced: false, doorOpen: false, ending: null
    };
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

  tick(dt) {
    this.traceCooldown = Math.max(0, this.traceCooldown - dt);
  }

  // T: a pulse that lights hidden routes, weak supports and planned cut points nearby.
  // 1 resin, 1.5 s cooldown, learned at a listening root.
  trace(position) {
    if (!this.knows.trace) return null;
    if (this.traceCooldown > 0) return "";
    if (!this.spend("trace")) return "A trace pulse needs 1 resin.";
    this.traceCooldown = 1.5;
    const found = [];
    for (const [id, e] of this.world.entities) {
      if (!e.hidden) continue;
      const [x, y, z] = e.piece.pos;
      if (Math.hypot(x - position.x, y - position.y, z - position.z) <= (e.piece.traceRadius ?? 14) && this.world.reveal(id)) found.push(e);
    }
    this.events.push({ type: "trace", found: found.length });
    if (!found.length) return "The pulse runs out through the wood and finds nothing hidden.";
    return `The pulse lights what was cut: ${found.map(e => e.piece.name.toLowerCase()).join(", ")}.`;
  }

  // Which strand Mara is walking, from the zones a district marks.
  noteStrand(position) {
    for (const e of this.world.entities.values()) {
      if (e.piece.exit) { this.checkExit(e, position); continue; }
      const zone = e.piece.zone;
      if (!zone) continue;
      const [x, y, z] = e.piece.pos, [w, h, d] = e.piece.size;
      if (Math.abs(position.x - x) <= w / 2 && Math.abs(position.y - y) <= h / 2 && Math.abs(position.z - z) <= d / 2) {
        if (zone === "mast") { if (!this.state.mastReached) this.arriveAtMast(); continue; }
        if (zone === "goal") { this.reachGoal(); continue; }
        this.strand[this.world.level.id] = zone;
      }
    }
  }

  // A district's end point (Spark's overlook, square or landing): the objective is met once per run.
  reachGoal() {
    const id = this.world.level.id;
    this.state.goals = this.state.goals ?? {};
    if (this.state.goals[id]) return;
    this.state.goals[id] = this.strand[id] ?? true;
    this.events.push({ type: "objective-done" });
  }

  // Spark's DistrictExit: walk into the gate's mouth and the district loads.
  checkExit(e, position) {
    const [x, y, z] = e.piece.pos, [w, h, d] = e.piece.size;
    const inside = Math.abs(position.x - x) <= w / 2 && Math.abs(position.y - y) <= h / 2 && Math.abs(position.z - z) <= d / 2;
    if (!inside) { if (this.exitHeld === e.piece.id) this.exitHeld = null; return; }
    if (this.exitHeld === e.piece.id || this.exiting) return;
    this.exitHeld = e.piece.id;
    const { to } = e.piece.exit;
    if (this.districts && !this.districts.has(to)) { this.events.push({ type: "toast", text: `${e.piece.name} lies beyond. This district isn't in the port yet.` }); return; }
    this.exiting = true;
    this.events.push({ type: "travel", ...e.piece.exit });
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
      case "tank": return "E · Take the larger tank";
      case "sluice": return this.state.sluiceSealed ? "" : "E · Seal the split gasket";
      case "lift-leak": return this.state.liftPowered ? "" : "E · Seal the leaking lift bladder";
      case "mast": return this.state.mastReached ? "" : "E · Wake the Rain Mast";
      case "gondola": return this.gondolaReady(entity) ? "E · Ride the gondola" : "";
      case "gate": return `E · ${entity.piece.name}`;
      case "read": return `E · Read the ${entity.piece.name.toLowerCase()}`;
      case "archive-door": return this.state.doorOpen ? "" : "E · Try the Archive door";
      case "floodgate": return this.state.floodgateDrained ? "" : "E · Floodgate";
      case "seam": return this.state.doorOpen ? "" : this.state.seamTraced ? "E · Set resin in the seam" : "E · Counterweight seam";
      case "ledgers": return this.state.ending ? "" : "E · Read the ledgers";
      case "talk": return `E · Talk to ${entity.piece.name}`;
      case "learn": return `E · ${entity.piece.learn.prompt}`;
      case "water-source": return this.knows.divert ? (this.sample ? "" : `E · Sample the ${entity.piece.name.toLowerCase()}`) : "";
      case "dry-bed": return this.sample && this.knows.divert ? `E · Lead the water into the ${entity.piece.name.toLowerCase()}` : "";
      case "story": return this.flags[entity.piece.story.flag] ? "" : `E · ${entity.piece.story.prompt}`;
      case "wait": return `E · ${entity.piece.wait.prompt}`;
      case "writ": return "E · Buy a pruning writ (1 resin)";
      case "mirror": return this.flags[entity.piece.mirror.flag] ? "" : "E · Angle the signal mirror";
      default: return "";
    }
  }

  gondolaReady(entity) {
    return entity.piece.travel?.to !== "center" || this.state.mastReached;
  }

  use(entity) {
    switch (entity.piece.use) {
      case "resin-bloom": return this.harvestBloom(entity);
      case "pod": return this.eatPod(entity);
      case "tool-roll": return this.openToolRoll(entity);
      case "tank": return this.takeTank(entity);
      case "sluice": return this.sealSluice(entity);
      case "lift-leak": return this.sealLift(entity);
      case "mast": return this.wakeMast();
      case "gondola": return this.rideGondola(entity);
      case "gate": return this.tryGate(entity);
      case "read": return entity.piece.text ?? "";
      case "archive-door": return this.tryArchiveDoor(entity);
      case "floodgate": return this.tryFloodgate();
      case "seam": return this.trySeam();
      case "ledgers": return this.readLedgers();
      case "talk": return this.talk(entity);
      case "learn": return this.learn(entity);
      case "water-source": return this.takeSample(entity);
      case "dry-bed": return this.divertInto(entity);
      case "story": return this.storyBeat(entity);
      case "wait": return this.waitOut(entity);
      case "writ": return this.buyWrit();
      case "mirror": return this.signalMirror(entity);
      default: return "";
    }
  }

  rideGondola(entity) {
    if (!this.gondolaReady(entity)) return "The gondola is dead on its line. The Rain Mast isn't signalling yet.";
    this.events.push({ type: "travel", ...entity.piece.travel });
    return "The gondola lurches out over the canopy.";
  }

  tryGate(entity) {
    const { to } = entity.piece.travel;
    if (!this.districts?.has(to)) return `${entity.piece.name.replace(/ gate$/, "")} lies beyond. This district isn't in the port yet.`;
    this.events.push({ type: "travel", ...entity.piece.travel });
    return `You pass through the ${entity.piece.name.toLowerCase()}.`;
  }

  // The Archive door, the long way: strangler seal pruned, floodgate drained, counterweight seam traced,
  // then a resin set lifts it.
  tryArchiveDoor(entity) {
    if (this.state.doorOpen) return "";
    if (this.world.entities.get("strangler-seal")?.body) return "Strangler growth has sealed the door shut. It would have to be cut.";
    if (!this.state.floodgateDrained && !this.flags.floodgateDrained) return "The door won't budge. The intake floodgate stands full against it. The cistern needs leading away.";
    if (!this.state.seamTraced) return "The door shifts, then catches on something you can't see. A counterweight, maybe.";
    if (!this.spend("seal")) return "The counterweight is free. It needs resin set in the seam to lift the door.";
    this.state.doorOpen = true;
    const door = this.world.entities.get("archive-door") ? "archive-door" : entity.piece.id;
    this.world.removePiece(door);
    this.markGone(door);
    this.events.push({ type: "door-open" });
    return "Resin sets in the seam. The counterweight drops and the archive door grinds up into the wall.";
  }

  tryFloodgate() {
    if (this.state.floodgateDrained) return "";
    if (!this.knows.divert) return "A cistern's worth of water stands behind this floodgate. Leading it away would take Divert.";
    if (!this.spend("divert")) return "Diverting the cistern takes 2 resin.";
    this.state.floodgateDrained = true;
    this.events.push({ type: "drain" });
    return "You lead the cistern away. The floodgate drains.";
  }

  trySeam() {
    if (this.state.seamTraced) return this.state.doorOpen ? "" : this.tryArchiveDoor(this.world.entities.get("archive-door") ?? { piece: { id: "archive-door" } });
    if (!this.knows.trace) return "Plain stone. If there's a seam here, you'd need Trace to see it.";
    if (!this.spend("trace")) return "A trace pulse takes 1 resin.";
    this.state.seamTraced = true;
    return "The trace lights a hidden seam: a counterweight track behind the door.";
  }

  readLedgers() {
    if (this.state.ending) return "";
    const route = this.state.doorOpen ? "door" : "window";
    this.state.ending = route;
    this.events.push({ type: "ending", route });
    return route === "door"
      ? "You came in by the door, every verb in its turn. The ledgers list the spent districts, each Turning signed before anyone chose."
      : "You came in by the clerestory, on a staircase of fused crates. The ledgers list the spent districts, each Turning signed before anyone chose.";
  }

  // F: store a pod, or (after Dead Head) drain a living plant.
  store(entity) {
    if (entity?.piece.use === "pod" && this.usable(entity)) return this.storePod(entity);
    if (entity && (entity.piece.tags ?? []).includes("sap")) return this.drain(entity);
    return null;
  }

  // Drain: +35 health from sap plants, +25 from other growth. Drained plants brown for good.
  drain(entity) {
    if (!this.knows.drain) return null;
    const id = entity.piece.id;
    if (this.gone.get(this.world.level.id)?.has(id)) return "Nothing left in it. It's brown and dry.";
    const amount = entity.piece.sapRich ? 35 : 25;
    this.markGone(id);
    this.heal(amount);
    this.events.push({ type: "drained", entity });
    return `You draw the sap out (+${amount}). The plant browns. It won't come back.`;
  }

  talk(entity) {
    const lines = entity.piece.lines ?? {};
    const strand = this.strand[this.world.level.id];
    const flagLine = Object.entries(lines.ifFlag ?? {}).find(([flag]) => this.flags[flag])
      ?? Object.entries(lines.ifKnows ?? {}).find(([verb]) => this.knows[verb]);
    const line = flagLine?.[1] ?? (strand && lines[strand]) ?? lines.default ?? "…";
    this.events.push({ type: "talk", entity });
    return `${entity.piece.name}: “${line}”`;
  }

  learn(entity) {
    const { verb, message } = entity.piece.learn;
    if (this.knows[verb]) return entity.piece.learn.again ?? "You've learned what this has to teach.";
    this.knows[verb] = true;
    this.events.push({ type: "learned", verb });
    return message;
  }

  takeSample(entity) {
    if (!this.knows.divert) return "";
    if (this.sample) return "The fork already carries a sample.";
    this.sample = { from: entity.piece.id, name: entity.piece.name };
    this.events.push({ type: "sampled" });
    return `The vial fills from the ${entity.piece.name.toLowerCase()}. Now lead it somewhere dry.`;
  }

  divertInto(entity) {
    if (!this.sample) return "Nothing to lead here. Take a water sample first.";
    const divert = entity.piece.divert; // { from, flag, message, fill: [ids], dry: [ids], remove: [ids], excludes }
    if (divert.from && divert.from !== this.sample.from) return "This bed won't take water from there.";
    if (divert.excludes && this.flags[divert.excludes]) return "The spring is already led the other way. Water can't feed both.";
    if (!this.spend("divert")) return "Diverting takes 2 resin.";
    this.sample = null;
    this.flags[divert.flag] = true;
    for (const id of divert.remove ?? []) { this.world.removePiece(id); this.markGone(id); }
    this.events.push({ type: "diverted", fill: divert.fill ?? [], dry: divert.dry ?? [] });
    return divert.message;
  }

  buyWrit() {
    if (!this.knows.prune) return "The clerk looks at your fork. “A writ to cut? You don't carry shears.”";
    if (!this.spend("writ")) return "A writ costs 1 resin.";
    this.writs += 1;
    this.events.push({ type: "harvest" });
    return `The clerk stamps a pruning writ. It covers one registered cut. Writs held: ${this.writs}.`;
  }

  // The signal mirror draws the causeway guard off.
  signalMirror(entity) {
    const { flag, moves } = entity.piece.mirror;
    if (this.flags[flag]) return "";
    this.flags[flag] = true;
    for (const id of moves) { this.world.removePiece(id); this.markGone(id); this.events.push({ type: "moved-off", id }); }
    return "You flash the mirror down the market. The guard turns, swears, and goes to look.";
  }

  storyBeat(entity) {
    const story = entity.piece.story; // { flag, prompt, message, needs?: flag|verb, refuse? }
    if (this.flags[story.flag]) return "";
    if (story.needsVerb && !this.knows[story.needsVerb]) return story.refuse;
    this.flags[story.flag] = true;
    this.events.push({ type: "story", flag: story.flag });
    return story.message;
  }

  // Waiting out the monsoon closes a district's slice; what happened depends on what Mara did.
  waitOut(entity) {
    const wait = entity.piece.wait; // { flag, outcomes: [{ if: [flags], unless: [flags], text }] , fallback }
    const lines = wait.outcomes.filter(o => (o.if ?? []).every(f => this.flags[f]) && !(o.unless ?? []).some(f => this.flags[f])).map(o => o.text);
    this.flags[wait.flag] = true;
    this.events.push({ type: "waited", lines: lines.length ? lines : [wait.fallback] });
    return "You wait out the monsoon under the eaves.";
  }

  // Moves to a new district's world. Things taken or cleared there before stay gone.
  enter(world) {
    this.world = world;
    this.exiting = false;
    this.exitHeld = null;
    this.used = new Set(this.gone.get(world.level.id) ?? []);
    for (const id of this.used) world.removePiece(id);
  }

  // Records that a piece in this district is gone for the rest of the run.
  markGone(id) {
    const district = this.world.level.id;
    if (!this.gone.has(district)) this.gone.set(district, new Set());
    this.gone.get(district).add(id);
    this.used.add(id);
  }

  takeUp(entity) {
    this.markGone(entity.piece.id);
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

  takeTank(entity) {
    this.takeUp(entity);
    this.tankCap += 2;
    this.events.push({ type: "harvest" });
    return `A larger resin tank. It clicks onto the fork: it holds ${this.tankCap} now.`;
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
    this.markGone(entity.piece.drains.barrier);
    this.markGone(entity.piece.drains.water);
    this.events.push({ type: "drain", water: entity.piece.drains.water });
    return "Resin seals the split gasket. The flooded channel drains.";
  }

  // Spark's ResinLift: a leaking water bladder drives the root lift. Seal it with resin and it cycles.
  sealLift(entity) {
    if (this.state.liftPowered) return "The bladder holds. The lift cycles between the dock and the mast.";
    if (!this.knows.resin) return "The lift's bladder is split. Water spurts from the seam. Something has to seal it.";
    if (!this.spend("seal")) return "Not enough resin to seal the bladder.";
    this.state.liftPowered = true;
    this.used.add(entity.piece.id);
    this.lift = { phase: "waitBottom", t: (this.world.level.lift?.waitBottom ?? 3) - 1.2 };
    this.events.push({ type: "story", id: entity.piece.id });
    return "Resin swells into the split. The bladder fills, and the root lift shudders awake.";
  }

  // Moves the lift platform, carrying Mara when she stands on it. Returns how far it carried her.
  liftStep(dt, player) {
    const cfg = this.world.level.lift;
    if (!cfg || !this.state.liftPowered) return 0;
    const entity = this.world.entities.get(cfg.platform);
    if (!entity?.body) return 0;
    const l = this.lift;
    l.t += dt;
    const smooth = x => x * x * (3 - 2 * x);
    const p = entity.body.translation();
    let y = p.y;
    if (l.phase === "waitBottom" && l.t >= cfg.waitBottom) { l.phase = "up"; l.t = 0; }
    else if (l.phase === "up") { const k = Math.min(1, l.t / cfg.travel); y = cfg.bottomY + (cfg.topY - cfg.bottomY) * smooth(k); if (k >= 1) { l.phase = "waitTop"; l.t = 0; } }
    else if (l.phase === "waitTop" && l.t >= cfg.waitTop) { l.phase = "down"; l.t = 0; }
    else if (l.phase === "down") { const k = Math.min(1, l.t / cfg.travel); y = cfg.topY + (cfg.bottomY - cfg.topY) * smooth(k); if (k >= 1) { l.phase = "waitBottom"; l.t = 0; } }
    const dy = y - p.y;
    entity.body.setNextKinematicTranslation({ x: p.x, y, z: p.z });
    const me = player.position, top = p.y + entity.piece.size[1] / 2;
    const riding = Math.abs(me.x - p.x) < entity.piece.size[0] / 2 + 0.1 && Math.abs(me.z - p.z) < entity.piece.size[2] / 2 + 0.1 && me.y > top - 0.4 && me.y < top + 1.3;
    if (riding && dy !== 0) player.body.setTranslation({ x: me.x, y: me.y + dy, z: me.z }, true);
    return riding ? dy : 0;
  }

  // Spark's MastArrival: walking onto the mast platform wakes it and shows how she came.
  arriveAtMast() {
    this.wakeMast();
    const how = this.knows.resin
      ? ["You took the rootworks: harvested resin, sealed the sluice", "and walked the drained passage up to the mast.", ...(this.state.liftPowered ? ["You set resin into the lift bladder and rode the lift up."] : []), "", "Fork function earned: RESIN. Seal leaks and set grafts."]
      : this.flags.spanKnit ? ["You grafted the broken span and took the direct upper route.", "", "Fork functions: Graft. The rootworks hide a resin the fork could learn to set."]
      : ["You found your own way to the mast."];
    this.events.push({ type: "card", title: "The Rain Mast", lines: how });
  }

  wakeMast() {
    if (this.state.mastReached) return "The mast is awake. The gondola line hums.";
    this.state.mastReached = true;
    this.events.push({ type: "objective-done" });
    return "The Rain Mast's lamps wake. Somewhere below, a gondola line starts to hum.";
  }
}
