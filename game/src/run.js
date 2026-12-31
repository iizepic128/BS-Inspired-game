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
    return `The pulse lights what was cut: ${found.map(e => (e.piece.name ?? e.piece.id).toLowerCase()).join(", ")}.`;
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
      case "water-source": return (this.knows.divert || entity.piece.teaches) ? (this.sample ? "" : `E · Sample the ${entity.piece.name.toLowerCase()}`) : "";
      case "dry-bed": return this.sample && (this.knows.divert || entity.piece.divert?.calibrate) ? `E · Lead the water into the ${entity.piece.name.toLowerCase()}` : "";
      case "story": return this.flags[entity.piece.story.flag] ? "" : `E · ${entity.piece.story.prompt}`;
      case "wait": return `E · ${entity.piece.wait.prompt}`;
      case "writ": return "E · Buy a pruning writ (1 resin)";
      case "mirror": return this.flags[entity.piece.mirror.flag] ? "" : "E · Angle the signal mirror";
      case "act": return this.actPrompt(entity.piece.act);
      case "seal": return this.flags[entity.piece.seal.flag] ? "" : `E · Set resin in the ${entity.piece.name.toLowerCase()}`;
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
      case "act": return this.act(entity);
      case "seal": return this.sealSplit(entity);
      default: return "";
    }
  }

  // --- Spark's WetCrownDirector: get the ward through the monsoon, by any mix of approaches ---
  wc() { return (this.state.wc = this.state.wc ?? { hasPass: false, liftCalled: false, readPlan: false, hasLedger: false, sawCut: false, groveOpen: false, exposed: false, wrecked: false, watered: false, gangwayCut: false, done: false }); }
  wcChoices() { const w = this.wc(); return ["groveOpen", "exposed", "wrecked", "watered", "gangwayCut"].filter(k => w[k]).length; }
  wcRefresh() {
    const w = this.wc();
    if (!this.wcChoices()) { this.events.push({ type: "objective", title: "Get the Wet Crown through the monsoon", detail: "Old graft marks, a cut brace, the crew lift, the pruning winch - choose how." }); return; }
    const done = [w.groveOpen && "grove path open", w.exposed && "cut exposed", w.wrecked && "winch wrecked", w.watered && "root bed soaked", w.gangwayCut && "gangway cut"].filter(Boolean);
    this.events.push({ type: "objective", title: "Get the Wet Crown through the monsoon", detail: `${done.join(", ")}. Wait out the storm at the board, or keep going.` });
  }
  wcMark(key) { this.wc()[key] = true; this.flags[`wc.${key}`] = true; this.wcRefresh(); }

  // Flags raised by grafts, cuts and diverts that a district's story listens for.
  noteFlag(flag) {
    if (this.world.level.id === "strangler-ward") return this.swNote(flag);
    if (this.world.level.id !== "wet-crown") return;
    const w = this.wc();
    if (flag === "wcGrove" && !w.groveOpen) { this.wcMark("groveOpen"); this.events.push({ type: "toast", text: "The old grove path holds. Word moves along the terraces faster than you do" }); }
    if (flag === "wcGangway" && !w.gangwayCut) this.wcMark("gangwayCut");
    if (flag === "wcWatered" && !w.watered) this.wcMark("watered");
  }

  actPrompt(id) {
    if (this.world.level.id === "strangler-ward") return this.swPrompt(id);
    const w = this.wc(), K = "E · ";
    if (id === "listen") return this.knows.trace ? `${K}Listen through the root again` : "Listening root - it hums, but the fork cannot read it yet (the Fallen Petal stump teaches Trace)";
    if (w.done) return "";
    switch (id) {
      case "pass": return w.hasPass ? "Crew toolbox - you have taken a lift pass" : `${K}Take a crew satchel and lift pass`;
      case "lift": return w.liftCalled ? "Crew lift running - ride it up to the planning platform" : w.hasPass ? `${K}Show the crew pass: start the crew lift` : "Crew lift to the planning platform - locked. Crew pass required.";
      case "plan": return w.readPlan ? "Turning plan: release the Wet Crown bridges after the consent date" : `${K}Read the Turning plan`;
      case "ledger": return w.hasLedger ? "" : `${K}Take the consent records`;
      case "cut": return w.sawCut ? "Saw-cut brace - the cut is painted over in crew grey" : `${K}Examine the brace`;
      case "winch": return w.wrecked ? "The pruning winch is wrecked" : `${K}Wreck the pruning winch`;
      case "board":
        if (!w.exposed && w.sawCut && w.hasLedger) return `${K}Post the cut brace and the forged consent records`;
        if (this.wcChoices()) return `${K}Wait out the monsoon`;
        if (w.sawCut || w.hasLedger) return "To expose the Turning you need both: the cut brace and the consent records";
        return "The renewal notice. Your brother's name, in someone else's hand.";
      default: return "";
    }
  }

  act(entity) {
    if (this.world.level.id === "strangler-ward") return this.swAct(entity);
    const id = entity.piece.act, w = this.wc();
    if (id === "listen") return this.knows.trace ? "The root's hum settles into the tines. Trace reads every cut strand around you." : "The root hums through the tines, but the fork cannot read it yet. In the Fallen Petal they say a stump still remembers every cut strand.";
    if (w.done) return "";
    if (id === "pass" && !w.hasPass) { w.hasPass = true; this.events.push({ type: "sampled" }); return "Crew satchel and lift pass - no one checks faces in this rain"; }
    if (id === "lift") {
      if (w.liftCalled) return "";
      if (!w.hasPass) { this.events.push({ type: "refused" }); return "The lift gate wants a crew pass"; }
      w.liftCalled = true; this.powerLift("crew");
      return "The gate reads the pass. The crew lift clanks into motion";
    }
    if (id === "plan" && !w.readPlan) { w.readPlan = true; return "The plan was drawn up months ago: bridges released the day after the \"consent\" date"; }
    if (id === "ledger" && !w.hasLedger) { w.hasLedger = true; this.world.removePiece(entity.piece.id); this.markGone(entity.piece.id); this.events.push({ type: "harvest" }); return "Consent records: every Wet Crown signature in the same hand"; }
    if (id === "cut" && !w.sawCut) { w.sawCut = true; return "A clean saw cut, painted over in crew grey. The ward was made unsafe before anyone was asked"; }
    if (id === "winch" && !w.wrecked) { this.wcMark("wrecked"); this.events.push({ type: "refused" }); return "The winch drum cracks off its frame. The supports will stay up - for now"; }
    if (id === "board") {
      if (!w.exposed && w.sawCut && w.hasLedger) { this.wcMark("exposed"); return "The proof goes up beside the notice. A crowd gathers - and so does security"; }
      if (this.wcChoices()) return this.wcFinish();
    }
    return "";
  }

  wcFinish() {
    const w = this.wc();
    w.done = true;
    const lines = [];
    if (w.groveOpen) lines.push("Families carried what they could across your graft to the stable grove. They left on their own terms - by a route no official map shows.");
    if (w.exposed) lines.push("The cut brace and the forged consent list hang on the public board. The Turning is delayed. Renewal security now walks the Wet Crown.");
    if (w.wrecked) lines.push("Without the winch, the supports hold through the storm. Homes stand - but the planned evacuation is gone too, and the crew will be back.");
    if (w.gangwayCut) lines.push("With the crew gangway cut, no replacement winch reaches the Wet Crown tonight - and the ward's shortest way to the station went into the gorge with it.");
    if (w.watered) lines.push("Cistern water soaks the root bed. The Wet Crown's supports swell and hold - and the Lower Ward's service lane floods, so the families who sleep there are the first to move.");
    if (!lines.length) lines.push("The monsoon breaks over a ward that was told it chose to leave.");
    this.state.goals = this.state.goals ?? {};
    this.state.goals["wet-crown"] = true;
    this.events.push({ type: "card", title: "THE MONSOON BREAKS", lines: [...lines.flatMap(l => [l, ""]), "Calyx remembers what you changed."] });
    this.events.push({ type: "objective-done" });
    return "You wait out the monsoon at the board.";
  }

  // --- Spark's StranglerWardDirector: reach the Ward Ledger House by any route; the records end the slice ---
  sw() { return (this.state.sw = this.state.sw ?? { gateOpen: false, stair: false, door: false, cistern: false, weaver: false, mirror: false, survey: false, done: false }); }
  swRefresh() {
    const s = this.sw(), box = on => (on ? "[x] " : "[ ] ");
    this.events.push({ type: "objective", title: "Reach the Ward Ledger House",
      detail: `Optional: ${box(s.weaver)}free the weaver   ${box(s.mirror)}clear the signal mirror   ${box(s.survey)}cut the survey bridge` });
  }
  swOpenGate(msg) {
    const s = this.sw();
    if (s.gateOpen) return;
    s.gateOpen = true;
    this.world.removePiece("sw-gate"); this.markGone("sw-gate");
    this.events.push({ type: "toast", text: msg });
  }
  swNote(flag) {
    const s = this.sw(), toast = text => this.events.push({ type: "toast", text });
    if (flag === "swStair" && !s.stair) { s.stair = true; toast("The strangler curtain drops away from the market stair"); }
    if (flag === "swDoor" && !s.door) { s.door = true; toast("The root seal parts. The archive's front door stands open for the first time in years"); }
    if (flag === "swWeaver" && !s.weaver) { s.weaver = true; toast("The creeper falls from the weaver's door"); this.swRefresh(); }
    if (flag === "swSurvey" && !s.survey) { s.survey = true; toast("The survey bridge drops into the gorge. No one marks this ward \"spent\" this season"); this.swRefresh(); }
    if (flag === "swCistern" && !s.cistern) s.cistern = true;
    if (flag === "swMirror" && !s.mirror) {
      s.mirror = true;
      // the guard leaves his post to look: he walks off the causeway, toward the market
      const guard = this.world.entities.get("sw-guard");
      if (guard) {
        const piece = { ...guard.piece, pos: [guard.piece.pos[0] - 6, guard.piece.pos[1], guard.piece.pos[2] + 9] };
        this.world.removePiece("sw-guard"); this.world.addPiece(piece);
        this.world.events.push({ type: "added", entity: this.world.entities.get("sw-guard") });
      }
      this.swOpenGate("The mirror flares across the square. The causeway guard leaves his post to look");
      this.swRefresh();
    }
  }
  swPrompt(id) {
    const s = this.sw(), K = "E · ";
    if (s.done) return "";
    if (id === "gate") {
      if (s.gateOpen) return "";
      return this.state.wc?.hasPass ? `${K}Show the crew pass at the causeway gate` : "Causeway gate - crew pass holders only. The guard watches the square.";
    }
    if (id === "records") return `${K}Read the Wet Crown records`;
    return "";
  }
  swAct(entity) {
    const id = entity.piece.act, s = this.sw();
    if (s.done) return "";
    if (id === "gate") {
      if (s.gateOpen) return "";
      if (this.state.wc?.hasPass) { this.swOpenGate("The guard squints at the pass and waves you through"); return "The guard squints at the pass and waves you through"; }
      this.events.push({ type: "refused" });
      return "No pass. The guard keeps his eyes on the square";
    }
    if (id === "records") return this.swFinish();
    return "";
  }
  swFinish() {
    const s = this.sw(), w = this.state.wc ?? {};
    s.done = true;
    const lines = ["The Wet Crown file was drafted two Turnings ago. The consent list was printed before the notice went up - your brother's signature traced from his ration ledger."];
    if (s.weaver) lines.push("The weaver's family is on the next list. So is the rest of this market.");
    if (s.mirror) lines.push("Your signal drew half the ward to the archive steps. They saw you come out with the file.");
    if (s.survey) lines.push("Without the survey, the Strangler Ward cannot be marked spent this season.");
    const behind = [w.groveOpen && "families in the grove", w.exposed && "proof on the board", w.wrecked && "a wrecked winch", w.watered && "a flooded lane", w.gangwayCut && "a cut gangway"].filter(Boolean);
    if (behind.length) lines.push(`Behind you in the Wet Crown: ${behind.join(", ")}.`);
    this.state.goals = this.state.goals ?? {};
    this.state.goals["strangler-ward"] = this.state.goals["strangler-ward"] ?? true;
    this.events.push({ type: "card", title: "THE TURNING ARCHIVE", lines: lines.flatMap((l, i) => (i ? ["", l] : [l])) });
    this.events.push({ type: "objective-done" });
    return "You open the Wet Crown file.";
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
    if (!this.knows.divert && !entity.piece.teaches) return "";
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
    if (divert.calibrate) { this.knows.divert = true; this.events.push({ type: "learned", verb: "divert" }); }
    else if (!this.spend("divert")) return "Diverting takes 2 resin.";
    this.sample = null;
    this.flags[divert.flag] = true;
    this.noteFlag(divert.flag);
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
  // Spark's ResinLift: each powered lift cycles bottom, up, top, down, carrying Mara when she rides it.
  liftStep(dt, player) {
    const level = this.world.level;
    const lifts = level.lifts ?? (level.lift ? [level.lift] : []);
    let carried = 0;
    for (const cfg of lifts) {
      const powered = cfg.id ? this.state.liftsOn?.[`${level.id}:${cfg.id}`] : (level.id === "opening" ? this.state.liftPowered : this.state.wc?.liftCalled);
      const l = cfg.id ? this.liftStates?.[cfg.id] : this.lift;
      if (!powered || !l) continue;
      const entity = this.world.entities.get(cfg.platform);
      if (!entity?.body) continue;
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
      if (riding && dy !== 0) { player.body.setTranslation({ x: me.x, y: me.y + dy, z: me.z }, true); carried = dy; }
    }
    return carried;
  }

  powerLift(id) {
    const key = `${this.world.level.id}:${id}`;
    this.state.liftsOn = this.state.liftsOn ?? {};
    this.liftStates = this.liftStates ?? {};
    if (this.state.liftsOn[key]) return false;
    this.state.liftsOn[key] = true;
    this.liftStates[id] = { phase: "waitBottom", t: 2 };
    return true;
  }

  // Spark's ResinSeal: set resin in a split; it powers a lift or swings a plank into place.
  sealSplit(entity) {
    const seal = entity.piece.seal; // { lift, reveal: [ids], message, flag }
    if (this.flags[seal.flag]) return "";
    if (!this.knows.resin) return "The split weeps sap. The fork would need to set resin to close it.";
    if (!this.spend("seal")) return "Setting a seal takes 1 resin.";
    this.flags[seal.flag] = true;
    if (seal.lift) this.powerLift(seal.lift);
    for (const id of seal.reveal ?? []) this.world.reveal(id);
    this.events.push({ type: "sealed" });
    return seal.message;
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
