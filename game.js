(() => {
  "use strict";

  const worldCanvas = document.getElementById("world3d");
  const mapCanvas = document.getElementById("minimap");
  const mapCtx = mapCanvas.getContext("2d");
  const W = 30;
  const H = 20;
  const MAX_LOOK_PITCH = Math.PI / 3;
  const INITIAL_LOOK_PITCH = -0.12;
  const KEY_LOOK_SPEED = 1.45;
  const MOUSE_LOOK_SENSITIVITY = 0.0024;
  const DRAG_LOOK_SENSITIVITY = 0.003;
  // Just under the player's walk speed (2.65), so stopping is dangerous but fleeing works.
  const WARDEN_CHASE_SPEED = 2.3;
  const WARDEN_PATROL_SPEED = 0.8;
  const WARDEN_SIGHT = 5.2;
  const WARDEN_RADIUS = 0.15;
  const grid = Array.from({ length: H }, () => Array(W).fill("#"));
  const keyState = new Set();
  let renderer3d;
  let dragLook = null;
  let hintText = "";

  const ui = {
    start: document.getElementById("start-screen"),
    startButton: document.getElementById("start-button"),
    choice: document.getElementById("choice-screen"),
    ending: document.getElementById("ending-screen"),
    endingTitle: document.getElementById("ending-title"),
    endingCopy: document.getElementById("ending-copy"),
    restart: document.getElementById("restart-button"),
    objective: document.getElementById("objective"),
    detail: document.getElementById("objective-detail"),
    interaction: document.getElementById("interaction"),
    reticle: document.getElementById("reticle"),
    toast: document.getElementById("toast"),
    damage: document.getElementById("damage-flash"),
    health: document.getElementById("health-value"),
    healthBar: document.getElementById("health-bar"),
    forkStatus: document.getElementById("fork-status"),
    functionMode: document.getElementById("function-mode"),
    routeState: document.getElementById("route-state"),
    sound: document.getElementById("sound-toggle")
  };

  function carveRect(x1, y1, x2, y2, tile = ".") {
    for (let y = y1; y <= y2; y += 1) {
      for (let x = x1; x <= x2; x += 1) grid[y][x] = tile;
    }
  }

  function carveH(y, x1, x2) {
    for (let x = x1; x <= x2; x += 1) grid[y][x] = ".";
  }

  function carveV(x, y1, y2) {
    for (let y = y1; y <= y2; y += 1) grid[y][x] = ".";
  }

  carveRect(2, 12, 9, 18);       // crash clearing
  carveH(15, 6, 10);
  carveRect(10, 12, 14, 17);     // rootworks
  carveRect(11, 9, 12, 12);
  carveRect(9, 7, 17, 10);       // canopy gallery
  carveH(8, 17, 20);             // upper bridge
  carveRect(20, 7, 26, 10);      // outer terrace
  carveRect(22, 5, 24, 7);
  carveRect(22, 3, 26, 5);       // mast platform
  carveH(14, 14, 22);            // flooded root path
  carveV(22, 10, 14);
  for (const y of [13, 14, 16, 17]) grid[y][9] = "R";
  for (let x = 9; x <= 17; x += 1) {
    if (x !== 12) grid[6][x] = "B";
  }
  for (let x = 10; x <= 14; x += 1) {
    if (x !== 11 && x !== 12) grid[11][x] = "R";
  }
  for (let x = 20; x <= 26; x += 1) {
    if (x < 22 || x > 24) grid[6][x] = "C";
  }
  grid[8][18] = "V";
  for (let x = 15; x <= 18; x += 1) grid[14][x] = "~";
  carveRect(21, 11, 23, 14);
  grid[13][3] = "P";
  grid[13][8] = "P";
  grid[13][10] = "P";
  grid[7][10] = "P";
  grid[10][25] = "P";
  grid[3][25] = "P";

  const state = {
    started: false,
    finished: false,
    bridgeOpen: false,
    waterDiverted: false,
    resinHarvested: false,
    hasResin: false,
    graftFirst: null,
    graftCharge: 0,
    health: 100,
    soundOn: false,
    audio: null,
    elapsed: 0,
    toastTimer: 0,
    lastTime: 0
  };

  const player = { x: 3.6, y: 15.2, angle: 0, pitch: INITIAL_LOOK_PITCH, walkBob: 0, damageFlash: 0 };

  const anchor = { id: "west", x: 16.4, y: 8.45, name: "West Vine Anchor", type: "anchor" };
  const farAnchor = { id: "east", x: 17.45, y: 8.45, name: "East Vine Anchor", type: "anchor" };
  const valve = { x: 13.4, y: 14.7, name: "Rootworks Sluice", type: "valve" };
  const resinBloom = { x: 9.2, y: 15.7, name: "Resin Bloom", type: "resinBloom" };
  const mastConsole = { x: 24.4, y: 4.35, name: "Rain Mast Console", type: "mast" };
  const survivor = { x: 22.7, y: 9.55, name: "Canopy Resident", type: "survivor" };
  const wreck = { x: 5.9, y: 15.0, type: "plane" };
  const mast = { x: 24.0, y: 6.1, type: "mast" };
  const warden = {
    x: 19.4, y: 14.45, type: "warden", facing: Math.PI,
    alert: 0, attackTimer: 0, lastSeen: null,
    patrol: [{ x: 18.7, y: 14.45 }, { x: 21.4, y: 14.45 }],
    patrolIndex: 1
  };
  const worldSprites = [
    wreck,
    { x: 5.05, y: 14.45, type: "debris" },
    { x: 6.8, y: 15.5, type: "debris" },
    { x: 7.7, y: 14.35, type: "treehouse" },
    { x: 12.8, y: 13.2, type: "treehouse" },
    { x: 11.2, y: 7.75, type: "treehouse" },
    { x: 24.2, y: 9.2, type: "treehouse" },
    { x: 15.7, y: 7.65, type: "hangingVines" },
    { x: 8.6, y: 16.4, type: "broadPlant" },
    resinBloom,
    valve,
    { x: 10.1, y: 8.25, type: "fungus" },
    { x: 8.1, y: 13.1, type: "rootLamp" },
    { x: 12.7, y: 13.0, type: "rootLamp" },
    { x: anchor.x, y: anchor.y, type: "anchor" },
    { x: farAnchor.x, y: farAnchor.y, type: "anchor" },
    survivor,
    mast,
    { x: 24.75, y: 4.45, type: "beacon" }
  ];

  // Trunks stand mid-tile, so they collide as circles rather than whole tiles.
  const trunks = [
    ...worldSprites.filter(item => item.type === "treehouse").map(({ x, y }) => ({ x, y, radius: 0.34 })),
    { x: mast.x, y: mast.y, radius: 0.42 }
  ];

  function getTile(x, y) {
    if (x < 0 || y < 0 || x >= W || y >= H) return "#";
    const tile = grid[y][x];
    if (tile === "V" && state.bridgeOpen) return ".";
    if (tile === "~" && state.waterDiverted) return ".";
    return tile;
  }

  function blocks(tile) {
    return "#PBRCLV~".includes(tile);
  }

  function collides(x, y, radius) {
    if (trunks.some(trunk => Math.hypot(trunk.x - x, trunk.y - y) < trunk.radius + radius)) return true;
    const points = [
      [x - radius, y - radius], [x + radius, y - radius],
      [x - radius, y + radius], [x + radius, y + radius]
    ];
    return points.some(([px, py]) => blocks(getTile(Math.floor(px), Math.floor(py))));
  }

  function moveEntity(entity, dx, dy, radius = 0.2) {
    if (!collides(entity.x + dx, entity.y, radius)) entity.x += dx;
    if (!collides(entity.x, entity.y + dy, radius)) entity.y += dy;
  }

  function normalizeAngle(value) {
    while (value > Math.PI) value -= Math.PI * 2;
    while (value < -Math.PI) value += Math.PI * 2;
    return value;
  }

  function adjustLook(screenDeltaX, screenDeltaY) {
    player.angle = normalizeAngle(player.angle - screenDeltaX);
    player.pitch = Math.max(-MAX_LOOK_PITCH, Math.min(MAX_LOOK_PITCH, player.pitch - screenDeltaY));
  }

  function lineClear(x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const steps = Math.ceil(Math.hypot(dx, dy) * 9);
    for (let i = 1; i < steps; i += 1) {
      const t = i / steps;
      if (blocks(getTile(Math.floor(x1 + dx * t), Math.floor(y1 + dy * t)))) return false;
    }
    return true;
  }

  function clearStep(x, y, nx, ny) {
    for (let t = 0; t <= 1; t += 0.25) {
      if (collides(x + 0.5 + (nx - x) * t, y + 0.5 + (ny - y) * t, WARDEN_RADIUS)) return false;
    }
    return true;
  }

  // Breadth-first search over open tiles; returns the centre of the next tile to walk to.
  function nextStep(from, to) {
    const start = Math.floor(from.y) * W + Math.floor(from.x);
    const goal = Math.floor(to.y) * W + Math.floor(to.x);
    if (start === goal) return to;
    // A trunk may fill the middle of an end tile while a character stands beside it.
    const startObstructed = !clearStep(start % W, Math.floor(start / W), start % W, Math.floor(start / W));
    const goalObstructed = !clearStep(goal % W, Math.floor(goal / W), goal % W, Math.floor(goal / W));
    // Search from the goal so the first link out of the start is the next step.
    const next = new Map([[goal, goal]]);
    const queue = [goal];
    for (let i = 0; i < queue.length; i += 1) {
      const cell = queue[i];
      if (cell === start) {
        const step = next.get(cell);
        return step === goal ? to : { x: step % W + 0.5, y: Math.floor(step / W) + 0.5 };
      }
      const x = cell % W;
      const y = Math.floor(cell / W);
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        const neighbour = ny * W + nx;
        if (next.has(neighbour) || blocks(getTile(nx, ny))) continue;
        const exempt = (cell === goal && goalObstructed) || (neighbour === start && startObstructed);
        if (!exempt && !clearStep(x, y, nx, ny)) continue;
        next.set(neighbour, cell);
        queue.push(neighbour);
      }
    }
    return from;
  }

  function showToast(message) {
    ui.toast.textContent = message;
    ui.toast.classList.add("visible");
    state.toastTimer = 3.2;
  }

  function requestCursorLock() {
    try {
      const request = worldCanvas.requestPointerLock?.();
      if (request && typeof request.catch === "function") {
        request.catch(() => showToast("Pointer lock is unavailable here. Drag or use arrow keys to look."));
      }
    } catch {
      showToast("Pointer lock is unavailable here. Drag or use arrow keys to look.");
    }
  }

  function updateObjective(title, detail) {
    ui.objective.textContent = title;
    ui.detail.textContent = detail;
  }

  function nearestInteractable() {
    const candidates = [anchor, farAnchor, valve, mastConsole, survivor];
    if (!state.resinHarvested) candidates.push(resinBloom);
    let best = null;
    let bestDistance = 1.55;
    for (const item of candidates) {
      const distance = Math.hypot(item.x - player.x, item.y - player.y);
      if (distance < bestDistance && lineClear(player.x, player.y, item.x, item.y)) {
        best = item;
        bestDistance = distance;
      }
    }
    return best;
  }

  function updateInteractHint() {
    const item = nearestInteractable();
    if (!state.started || state.finished || ui.choice.hidden === false || !item) {
      ui.interaction.classList.remove("visible");
      ui.reticle.classList.remove("targeted");
      return;
    }
    let text = item.name;
    if (item.type === "anchor") {
      if (state.bridgeOpen) text = "Vine span secured";
      else if (!state.graftFirst) text = `Touch a tine to ${item.name}`;
      else if (state.graftFirst === item.id) text = `First tine seated · charge ${Math.floor(state.graftCharge * 100)}%`;
      else text = state.graftCharge >= 1 ? `Touch the second tine to ${item.name}` : `Fork charging · ${Math.floor(state.graftCharge * 100)}%`;
    }
    if (item.type === "valve") {
      text = state.waterDiverted
        ? "Rootworks sluice · passage drained"
        : state.hasResin ? "Apply resin to the cracked sluice" : "Inspect cracked Rootworks sluice";
    }
    if (item.type === "resinBloom") text = "Gather the amber resin";
    if (item.type === "mast") text = "Choose what the Rain Mast broadcasts";
    if (item.type === "survivor") text = "Speak with the canopy resident";
    // Only touch the live region when the text changes, so screen readers aren't flooded.
    if (text !== hintText) {
      hintText = text;
      ui.interaction.innerHTML = `<kbd>E</kbd>${text}`;
    }
    ui.reticle.classList.add("targeted");
    ui.interaction.classList.add("visible");
  }

  function interact() {
    const item = nearestInteractable();
    if (!item) return;
    if (item.type === "anchor") {
      if (state.bridgeOpen) {
        showToast("The graft is holding. The outer canopy is reachable.");
      } else if (!state.graftFirst) {
        state.graftFirst = item.id;
        state.graftCharge = 0;
        showToast(`First tine seated at the ${item.name.toLowerCase()}. Charge is building.`);
      } else if (state.graftFirst === item.id) {
        showToast(`Fork charge: ${Math.floor(state.graftCharge * 100)}%. Touch the other anchor when charged.`);
      } else if (state.graftCharge < 1) {
        showToast(`The fork is still charging: ${Math.floor(state.graftCharge * 100)}%.`);
      } else {
        state.bridgeOpen = true;
        playTone(440, 0.35, "triangle");
        state.graftFirst = null;
        state.graftCharge = 0;
        showToast("The charged fork joins both vine anchors. The upper route is open.");
        updateObjective("Reach the Rain Mast", "The direct upper span is grafted. The longer rootworks route remains an alternative.");
      }
    } else if (item.type === "valve") {
      if (state.waterDiverted) {
        showToast("The resin holds. The lower passage remains drained.");
      } else if (!state.hasResin) {
        showToast("The split gasket won't hold pressure. Water keeps forcing through.");
      } else {
        state.hasResin = false;
        state.waterDiverted = true;
        playTone(130, 0.5, "triangle");
        showToast("Amber resin seals the split gasket. The lower channel drains.");
        updateObjective("Reach the Rain Mast", "A rootworks passage emerges beneath the receding water.");
      }
    } else if (item.type === "resinBloom") {
      state.resinHarvested = true;
      playTone(330, 0.2, "triangle");
      state.hasResin = true;
      showToast("The bloom yields a lump of amber resin.");
      updateHud();
    } else if (item.type === "mast") {
      ui.choice.hidden = false;
      document.exitPointerLock?.();
      ui.interaction.classList.remove("visible");
    } else if (item.type === "survivor") {
      showToast("“The board says we chose to leave. No one asked us.”");
    }
  }

  function finish(choice) {
    state.finished = true;
    ui.choice.hidden = true;
    document.exitPointerLock?.();
    ui.ending.hidden = false;
    if (choice === "warning") {
      ui.endingTitle.textContent = "The warning carries.";
      ui.endingCopy.textContent = "The Rain Mast's storm signal returns to the outer wards. Residents hear the monsoon warning in time to prepare, but the city's official Turning schedule continues to travel on the same network.";
    } else {
      ui.endingTitle.textContent = "The hidden route carries.";
      ui.endingCopy.textContent = "The residents receive a route the city never offered them. The official warning network falls silent, leaving the outer wards to rely on one another through the coming storm.";
    }
  }

  function drawMinimap() {
    const width = mapCanvas.width;
    const height = mapCanvas.height;
    const cell = 4.7;
    const offsetX = (width - W * cell) / 2;
    const offsetY = (height - H * cell) / 2;
    const point = (x, y) => [offsetX + x * cell, offsetY + y * cell];
    mapCtx.fillStyle = "rgba(10, 18, 14, .96)";
    mapCtx.fillRect(0, 0, width, height);
    mapCtx.fillStyle = "rgba(61, 91, 62, .28)";
    for (const [x, y, rx, ry] of [[4, 15, 3.6, 2.5], [12, 14, 2.8, 3], [13, 9, 4.2, 2], [23, 8, 3, 2], [24, 4, 2, 1.5]]) {
      const [cx, cy] = point(x, y);
      mapCtx.beginPath();
      mapCtx.ellipse(cx, cy, rx * cell, ry * cell, 0, 0, Math.PI * 2);
      mapCtx.fill();
    }
    mapCtx.lineCap = "round";
    mapCtx.lineJoin = "round";
    mapCtx.lineWidth = 4;
    mapCtx.strokeStyle = "rgba(147, 172, 124, .65)";
    drawMapPath([[4, 15], [12, 15], [12, 9], [17, 9]], point);
    drawMapPath([[18, 8], [20, 8], [23, 8], [23, 5]], point);
    mapCtx.strokeStyle = state.bridgeOpen ? "rgba(163, 205, 119, .9)" : "rgba(218, 172, 92, .78)";
    mapCtx.setLineDash(state.bridgeOpen ? [] : [3, 3]);
    drawMapPath([[17, 9], [18, 8], [20, 8]], point);
    mapCtx.setLineDash([]);
    mapCtx.strokeStyle = state.waterDiverted ? "rgba(113, 171, 120, .82)" : "rgba(74, 164, 174, .74)";
    drawMapPath([[13, 14], [18, 14], [22, 14], [22, 9], [23, 8]], point);
    mapCtx.fillStyle = "#e3b866";
    const [mastX, mastY] = point(mastConsole.x, mastConsole.y);
    mapCtx.beginPath();
    mapCtx.arc(mastX, mastY, 3, 0, Math.PI * 2);
    mapCtx.fill();
    mapCtx.fillStyle = "#d9e3cb";
    mapCtx.beginPath();
    const [playerX, playerY] = point(player.x, player.y);
    mapCtx.arc(playerX, playerY, 3, 0, Math.PI * 2);
    mapCtx.fill();
    mapCtx.strokeStyle = "#d9e3cb";
    mapCtx.beginPath();
    mapCtx.moveTo(playerX, playerY);
    mapCtx.lineTo(playerX + Math.cos(player.angle) * 8, playerY + Math.sin(player.angle) * 8);
    mapCtx.stroke();
    mapCtx.fillStyle = "rgba(221, 231, 211, .48)";
    mapCtx.font = "7px Consolas, monospace";
    mapCtx.fillText("WRECK", ...point(2.2, 18.8));
    mapCtx.fillText("RAIN MAST", ...point(21.3, 2.5));
  }

  function drawMapPath(points, point) {
    mapCtx.beginPath();
    const [startX, startY] = point(points[0][0], points[0][1]);
    mapCtx.moveTo(startX, startY);
    for (let i = 1; i < points.length; i += 1) {
      const [x, y] = point(points[i][0], points[i][1]);
      mapCtx.lineTo(x, y);
    }
    mapCtx.stroke();
  }

  function canSeePlayer(entity, range, fov) {
    const dx = player.x - entity.x;
    const dy = player.y - entity.y;
    const distance = Math.hypot(dx, dy);
    const bearing = Math.atan2(dy, dx);
    return distance < range &&
      Math.abs(normalizeAngle(bearing - entity.facing)) < fov &&
      lineClear(entity.x, entity.y, player.x, player.y);
  }

  function updateWarden(dt) {
    if (!state.waterDiverted) return;
    const spotted = canSeePlayer(warden, WARDEN_SIGHT, warden.alert > 0 ? 1.4 : 0.72);
    if (spotted) {
      if (warden.alert <= 0) {
        warden.attackTimer = 0.9;
        showToast("A renewal warden spots you. Break line of sight or outrun them.");
        playTone(150, 0.18, "square");
      }
      warden.alert = 3.5;
      warden.lastSeen = { x: player.x, y: player.y };
    } else {
      warden.alert = Math.max(0, warden.alert - dt);
    }

    const chasing = warden.alert > 0;
    let target = chasing ? warden.lastSeen : warden.patrol[warden.patrolIndex];
    if (!chasing && Math.hypot(target.x - warden.x, target.y - warden.y) < 0.25) {
      warden.patrolIndex = 1 - warden.patrolIndex;
      target = warden.patrol[warden.patrolIndex];
    }
    const playerDistance = Math.hypot(player.x - warden.x, player.y - warden.y);
    if (!spotted || playerDistance > 0.8) {
      const step = nextStep(warden, target);
      const dx = step.x - warden.x;
      const dy = step.y - warden.y;
      const distance = Math.hypot(dx, dy);
      if (distance > 0.05) {
        const travel = Math.min(distance, (chasing ? WARDEN_CHASE_SPEED : WARDEN_PATROL_SPEED) * dt);
        moveEntity(warden, dx / distance * travel, dy / distance * travel, WARDEN_RADIUS);
        warden.facing = Math.atan2(dy, dx);
      }
    }
    if (spotted) warden.facing = Math.atan2(player.y - warden.y, player.x - warden.x);

    if (spotted && playerDistance < 1.3) {
      warden.attackTimer -= dt;
      if (warden.attackTimer <= 0) hurtPlayer();
    }
  }

  function hurtPlayer() {
    state.health = Math.max(0, state.health - 15);
    player.damageFlash = 1;
    warden.attackTimer = 1.4;
    playTone(78, 0.12, "sawtooth");
    if (state.health > 0) return;
    state.health = 60;
    player.x = 3.6;
    player.y = 15.2;
    resetWarden();
    showToast("You wake beside the wreck. The lower passage is still open.");
  }

  function resetWarden() {
    warden.x = 19.4;
    warden.y = 14.45;
    warden.facing = Math.PI;
    warden.alert = 0;
    warden.attackTimer = 0;
    warden.lastSeen = null;
    warden.patrolIndex = 1;
  }

  function update(dt) {
    if (!state.started || state.finished || !ui.choice.hidden) return;
    state.elapsed += dt;
    const turnSpeed = KEY_LOOK_SPEED * dt;
    if (keyState.has("ArrowLeft")) adjustLook(-turnSpeed, 0);
    if (keyState.has("ArrowRight")) adjustLook(turnSpeed, 0);
    if (keyState.has("ArrowUp")) adjustLook(0, -turnSpeed);
    if (keyState.has("ArrowDown")) adjustLook(0, turnSpeed);

    let forward = 0;
    let strafe = 0;
    if (keyState.has("KeyW")) forward += 1;
    if (keyState.has("KeyS")) forward -= 1;
    if (keyState.has("KeyD")) strafe += 1;
    if (keyState.has("KeyA")) strafe -= 1;
    const moving = forward !== 0 || strafe !== 0;
    const sprint = keyState.has("ShiftLeft") || keyState.has("ShiftRight");
    const speed = (sprint ? 3.8 : 2.65) * dt;
    if (moving) {
      const length = Math.hypot(forward, strafe);
      forward /= length;
      strafe /= length;
      const dirX = Math.cos(player.angle);
      const dirY = Math.sin(player.angle);
      const rightX = Math.sin(player.angle);
      const rightY = -Math.cos(player.angle);
      const dx = (dirX * forward + rightX * strafe) * speed;
      const dy = (dirY * forward + rightY * strafe) * speed;
      moveEntity(player, dx, dy, 0.2);
      player.walkBob += dt * (sprint ? 13 : 8);
    }
    player.damageFlash = Math.max(0, player.damageFlash - dt * 1.8);
    if (state.graftFirst) state.graftCharge = Math.min(1, state.graftCharge + dt / 1.8);
    if (state.toastTimer > 0) {
      state.toastTimer -= dt;
      if (state.toastTimer <= 0) ui.toast.classList.remove("visible");
    }
    updateWarden(dt);
    updateInteractHint();
    updateHud();
  }

  function updateHud() {
    ui.damage.style.opacity = String(player.damageFlash * 0.5);
    ui.health.textContent = String(state.health);
    ui.healthBar.style.width = `${state.health}%`;
    ui.healthBar.style.background = state.health < 35 ? "#d96f4d" : "#a7d47b";
    ui.forkStatus.textContent = state.hasResin ? "RESIN ×1" : "GRAFT READY";
    ui.functionMode.textContent = "ONLY FUNCTION · GRAFT";
    const opened = [state.bridgeOpen, state.waterDiverted].filter(Boolean).length;
    ui.routeState.textContent = opened === 0 ? "ROUTES: UNCHARTED" : `ROUTES: ${opened} RECONFIGURED`;
  }

  function playTone(frequency, duration = 0.08, type = "sine") {
    if (!state.soundOn) return;
    const oscillator = state.audio.createOscillator();
    const gain = state.audio.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.06, state.audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, state.audio.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(state.audio.destination);
    oscillator.start();
    oscillator.stop(state.audio.currentTime + duration);
  }

  function setSound(on) {
    state.soundOn = on;
    ui.sound.textContent = on ? "SOUND ON" : "SOUND OFF";
    ui.sound.setAttribute("aria-label", on ? "Turn sound off" : "Turn sound on");
    if (!on) {
      state.audio?.suspend();
      return;
    }
    if (state.audio) {
      state.audio.resume();
    } else {
      state.audio = new AudioContext();
      startRain(state.audio);
    }
    playTone(260, 0.08, "triangle");
  }

  // Looped filtered noise: a low wash for the canopy and a quieter hiss for nearby drops.
  function startRain(audio) {
    const length = audio.sampleRate * 4;
    const buffer = audio.createBuffer(1, length, audio.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) samples[i] = Math.random() * 2 - 1;
    for (const [type, frequency, volume] of [["lowpass", 700, 0.07], ["highpass", 3200, 0.012]]) {
      const source = audio.createBufferSource();
      const filter = audio.createBiquadFilter();
      const gain = audio.createGain();
      source.buffer = buffer;
      source.loop = true;
      filter.type = type;
      filter.frequency.value = frequency;
      gain.gain.value = volume;
      source.connect(filter).connect(gain).connect(audio.destination);
      source.start();
    }
  }

  function startGame() {
    state.started = true;
    ui.start.hidden = true;
    updateObjective("Reach the Rain Mast", "The upper span is cut. Water rises through the lower rootworks.");
    requestCursorLock();
    showToast("The Rain Mast signal cuts through the storm.");
    playTone(220, 0.1, "triangle");
  }

  function resetGame() {
    state.started = true;
    state.finished = false;
    state.bridgeOpen = false;
    state.waterDiverted = false;
    state.resinHarvested = false;
    state.hasResin = false;
    state.graftFirst = null;
    state.graftCharge = 0;
    state.health = 100;
    state.elapsed = 0;
    state.toastTimer = 0;
    player.x = 3.6;
    player.y = 15.2;
    player.angle = 0;
    player.pitch = INITIAL_LOOK_PITCH;
    player.damageFlash = 0;
    resetWarden();
    ui.toast.classList.remove("visible");
    ui.choice.hidden = true;
    ui.ending.hidden = true;
    ui.start.hidden = true;
    updateObjective("Reach the Rain Mast", "The upper span is cut. Water rises through the lower rootworks.");
    updateHud();
    requestCursorLock();
  }

  function frame(now) {
    const dt = Math.min(0.04, (now - (state.lastTime || now)) / 1000);
    state.lastTime = now;
    update(dt);
    renderer3d.draw();
    drawMinimap();
    requestAnimationFrame(frame);
  }

  document.addEventListener("keydown", event => {
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(event.code)) event.preventDefault();
    keyState.add(event.code);
    if (event.repeat) return;
    if (event.code === "KeyM") setSound(!state.soundOn);
    if (event.code === "KeyE" && state.started && ui.choice.hidden && ui.ending.hidden) interact();
    if (!ui.choice.hidden && event.code === "Digit1") finish("warning");
    if (!ui.choice.hidden && event.code === "Digit2") finish("escape");
  });
  document.addEventListener("keyup", event => keyState.delete(event.code));
  document.addEventListener("mousemove", event => {
    if (document.pointerLockElement === worldCanvas && state.started && !state.finished && ui.choice.hidden) {
      adjustLook(event.movementX * MOUSE_LOOK_SENSITIVITY, event.movementY * MOUSE_LOOK_SENSITIVITY);
    }
  });
  worldCanvas.addEventListener("pointerdown", event => {
    if (!state.started || state.finished || !ui.choice.hidden || document.pointerLockElement === worldCanvas) return;
    dragLook = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  document.addEventListener("pointermove", event => {
    if (!dragLook || dragLook.id !== event.pointerId || !state.started || state.finished || !ui.choice.hidden) return;
    const delta = event.clientX - dragLook.x;
    const verticalDelta = event.clientY - dragLook.y;
    dragLook.x = event.clientX;
    dragLook.y = event.clientY;
    adjustLook(delta * DRAG_LOOK_SENSITIVITY, verticalDelta * DRAG_LOOK_SENSITIVITY);
  });
  document.addEventListener("pointerup", event => {
    if (dragLook && dragLook.id === event.pointerId) dragLook = null;
  });
  document.addEventListener("pointercancel", () => { dragLook = null; });
  document.addEventListener("pointerlockchange", () => {
    if (document.pointerLockElement !== worldCanvas) keyState.clear();
  });
  worldCanvas.addEventListener("click", event => {
    if (!state.started || state.finished || !ui.choice.hidden) return;
    if (document.pointerLockElement !== worldCanvas) {
      requestCursorLock();
    }
  });
  document.querySelectorAll(".choice-button").forEach(button => {
    button.addEventListener("click", () => finish(button.dataset.ending));
  });
  ui.startButton.addEventListener("click", startGame);
  ui.restart.addEventListener("click", resetGame);
  ui.sound.addEventListener("click", () => {
    setSound(!state.soundOn);
    // Drop focus so Space and Enter don't toggle sound mid-game.
    ui.sound.blur();
  });
  window.addEventListener("blur", () => keyState.clear());

  try {
    renderer3d = window.createCalyxRenderer(worldCanvas, {
      width: W,
      height: H,
      getTile,
      player,
      state,
      warden,
      sprites: worldSprites,
      mast,
      beacon: { x: 24.75, y: 4.45 }
    });
  } catch (error) {
    console.error(error);
    ui.startButton.disabled = true;
    document.querySelector("#start-screen .fine-print").textContent =
      "This game needs WebGL. Turn on hardware acceleration or try another browser.";
    return;
  }
  updateHud();
  requestAnimationFrame(frame);
})();
