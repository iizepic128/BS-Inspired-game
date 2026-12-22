(() => {
  "use strict";

  const canvas = document.getElementById("view");
  const ctx = canvas.getContext("2d", { alpha: false });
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
  const grid = Array.from({ length: H }, () => Array(W).fill("#"));
  const keyState = new Set();
  const rayStep = 2;
  let renderer3d;
  let dragLook = null;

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
    alarm: 0,
    soundOn: false,
    audio: null,
    elapsed: 0,
    toastTimer: 0,
    lastTime: 0
  };

  const player = { x: 3.6, y: 15.2, angle: 0, pitch: INITIAL_LOOK_PITCH, walkBob: 0, damageFlash: 0 };

  const anchor = { id: "west", x: 16.4, y: 8.45, name: "West Vine Anchor", type: "anchor" };
  const farAnchor = { id: "east", x: 17.45, y: 8.45, name: "East Vine Anchor", type: "anchor" };
  const valve = { x: 13.4, y: 14.7, name: "Rootworks Sluice", type: "valve", width: 1.1, height: 1.35 };
  const resinBloom = { x: 9.2, y: 15.7, name: "Resin Bloom", type: "resinBloom" };
  const mastConsole = { x: 24.4, y: 4.35, name: "Rain Mast Console", type: "mast" };
  const survivor = { x: 21.25, y: 9.15, name: "Canopy Resident", type: "survivor" };
  const wreck = { x: 5.9, y: 15.0, type: "plane", width: 1.5, height: 1.22 };
  const mast = { x: 24.0, y: 6.1, type: "mast", width: 1.1, height: 3.4 };
  const warden = {
    x: 19.4, y: 14.45, type: "warden", width: 0.56, height: 1.45,
    alive: true, stunned: 0, alert: 0, attackTimer: 0,
    patrol: [{ x: 18.7, y: 14.45 }, { x: 21.4, y: 14.45 }],
    patrolIndex: 1
  };
  const worldSprites = [
    wreck,
    { x: 5.05, y: 14.45, type: "debris", width: 0.48, height: 0.24 },
    { x: 6.8, y: 15.5, type: "debris", width: 0.42, height: 0.22 },
    { x: 7.7, y: 14.35, type: "treehouse", width: 1.5, height: 3.6 },
    { x: 12.8, y: 13.2, type: "treehouse", width: 1.55, height: 3.4 },
    { x: 11.2, y: 7.75, type: "treehouse", width: 1.6, height: 3.2 },
    { x: 24.2, y: 9.2, type: "treehouse", width: 1.7, height: 3.4 },
    { x: 15.7, y: 7.65, type: "hangingVines", width: 1.15, height: 2.8 },
    { x: 8.6, y: 16.4, type: "broadPlant", width: 1.25, height: 1.5 },
    resinBloom,
    valve,
    { x: 10.1, y: 8.25, type: "fungus", width: 0.65, height: 0.95 },
    { x: 8.1, y: 13.1, type: "rootLamp", width: 0.45, height: 1.25 },
    { x: 12.7, y: 13.0, type: "rootLamp", width: 0.45, height: 1.25 },
    { x: anchor.x, y: anchor.y, type: "anchor", width: 0.65, height: 1.15 },
    { x: farAnchor.x, y: farAnchor.y, type: "anchor", width: 0.65, height: 1.15 },
    { x: 22.7, y: 9.55, type: "resident", width: 0.56, height: 1.45 },
    mast,
    { x: 24.75, y: 4.45, type: "beacon", width: 0.52, height: 2.25 }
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

  function carveCollision(x, y, radius = 0.2) {
    const points = [
      [x - radius, y - radius], [x + radius, y - radius],
      [x - radius, y + radius], [x + radius, y + radius]
    ];
    return points.some(([px, py]) => blocks(getTile(Math.floor(px), Math.floor(py))));
  }

  function moveEntity(entity, dx, dy, radius = 0.2) {
    if (!carveCollision(entity.x + dx, entity.y, radius)) entity.x += dx;
    if (!carveCollision(entity.x, entity.y + dy, radius)) entity.y += dy;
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
      return;
    }
    let text = item.name;
    let key = "E";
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
    ui.interaction.innerHTML = `<kbd>${key}</kbd>${text}`;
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
        showToast("Amber resin seals the split gasket. The lower channel drains.");
        updateObjective("Reach the Rain Mast", "A rootworks passage emerges beneath the receding water.");
      }
    } else if (item.type === "resinBloom") {
      state.resinHarvested = true;
      state.hasResin = true;
      showToast("The bloom yields a lump of amber resin.");
      updateHud();
    } else if (item.type === "mast") {
      ui.choice.hidden = false;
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

  function tileColor(tile, mx, my, side, dist, stripeX) {
    let rgb;
    if (tile === "V") rgb = [64, 105, 69];
    else if (tile === "~") rgb = [30, 94, 98];
    else if (tile === "P") rgb = [86, 67, 43];
    else if (tile === "R") rgb = [72, 72, 48];
    else if (tile === "B") rgb = [48, 91, 56];
    else if (tile === "C") rgb = [139, 120, 78];
    else if (tile === "#") rgb = [34, 63, 42];
    else {
      if (my <= 6 && mx >= 20) rgb = [119, 96, 59];
      else if (my >= 11 && mx <= 15) rgb = [81, 69, 48];
      else {
        const pattern = (Math.floor(stripeX / 8) + mx * 3 + my * 5) % 4;
        rgb = pattern === 0 ? [75, 92, 59] : pattern === 1 ? [50, 83, 55] : [89, 84, 57];
      }
    }
    const grain = Math.sin(stripeX * 0.31 + mx * 8 + my * 2) * (tile === "C" ? 5 : 3);
    const shade = Math.max(0.19, 1 / (1 + dist * 0.11)) * (side === 1 ? 0.73 : 1);
    return `rgb(${Math.max(0, (rgb[0] + grain) * shade)},${Math.max(0, (rgb[1] + grain) * shade)},${Math.max(0, (rgb[2] + grain) * shade)})`;
  }

  function castRay(rayDirX, rayDirY) {
    let mapX = Math.floor(player.x);
    let mapY = Math.floor(player.y);
    const deltaX = rayDirX === 0 ? 1e30 : Math.abs(1 / rayDirX);
    const deltaY = rayDirY === 0 ? 1e30 : Math.abs(1 / rayDirY);
    const stepX = rayDirX < 0 ? -1 : 1;
    const stepY = rayDirY < 0 ? -1 : 1;
    let sideX = rayDirX < 0 ? (player.x - mapX) * deltaX : (mapX + 1 - player.x) * deltaX;
    let sideY = rayDirY < 0 ? (player.y - mapY) * deltaY : (mapY + 1 - player.y) * deltaY;
    let side = 0;
    let tile = ".";
    let distance = 24;
    for (let i = 0; i < 80; i += 1) {
      if (sideX < sideY) {
        sideX += deltaX;
        mapX += stepX;
        side = 0;
      } else {
        sideY += deltaY;
        mapY += stepY;
        side = 1;
      }
      tile = getTile(mapX, mapY);
      if (blocks(tile)) {
        distance = side === 0 ? sideX - deltaX : sideY - deltaY;
        break;
      }
    }
    return { distance: Math.max(0.04, distance), side, tile, mapX, mapY };
  }

  function drawWorld() {
    renderer3d.draw();
    drawMinimap();
    return;

    const width = canvas.width;
    const height = canvas.height;
    const horizon = height * 0.48;
    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, "#10241d");
    sky.addColorStop(0.62, "#31503d");
    sky.addColorStop(1, "#708565");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, horizon);
    drawCanopySilhouette(width, horizon);
    const ground = ctx.createLinearGradient(0, horizon, 0, height);
    ground.addColorStop(0, "#344537");
    ground.addColorStop(0.4, "#20352b");
    ground.addColorStop(1, "#101b17");
    ctx.fillStyle = ground;
    ctx.fillRect(0, horizon, width, height - horizon);

    const dirX = Math.cos(player.angle);
    const dirY = Math.sin(player.angle);
    const planeX = -dirY * 0.66;
    const planeY = dirX * 0.66;
    const zBuffer = new Float32Array(Math.ceil(width / rayStep));

    for (let screenX = 0; screenX < width; screenX += rayStep) {
      const cameraX = 2 * screenX / width - 1;
      const rayDirX = dirX + planeX * cameraX;
      const rayDirY = dirY + planeY * cameraX;
      const hit = castRay(rayDirX, rayDirY);
      const wallHeight = Math.min(height * 2, Math.floor(height / hit.distance));
      const startY = Math.max(0, Math.floor(horizon - wallHeight * 0.53));
      const endY = Math.min(height, Math.floor(horizon + wallHeight * 0.47));
      ctx.fillStyle = tileColor(hit.tile, hit.mapX, hit.mapY, hit.side, hit.distance, screenX);
      ctx.fillRect(screenX, startY, rayStep + 1, Math.max(1, endY - startY));
      if (hit.tile === "V") {
        ctx.fillStyle = "rgba(12, 27, 16, .55)";
        for (let stripe = 0; stripe < 3; stripe += 1) {
          const xx = screenX + stripe * 3;
          ctx.fillRect(xx, startY + ((screenX + stripe * 7) % 18), 1, endY - startY);
        }
      } else if (hit.tile === "~") {
        ctx.fillStyle = "rgba(119, 204, 177, .4)";
        ctx.fillRect(screenX, endY - Math.max(3, wallHeight * 0.13), rayStep + 1, Math.max(2, wallHeight * 0.08));
      } else if (hit.tile === "C") {
        ctx.fillStyle = "rgba(238, 212, 153, .24)";
        ctx.fillRect(screenX, startY + wallHeight * 0.18, rayStep + 1, Math.max(1, wallHeight * 0.025));
        ctx.fillRect(screenX, startY + wallHeight * 0.76, rayStep + 1, Math.max(1, wallHeight * 0.025));
      } else if (hit.tile === "R" || hit.tile === "B") {
        const wave = Math.sin(screenX * 0.012 + hit.mapX * 2 + hit.mapY) * 0.035;
        const bandY = hit.tile === "R" ? 0.66 + wave : 0.24 + wave;
        ctx.fillStyle = hit.tile === "R" ? "rgba(169, 120, 71, .28)" : "rgba(122, 161, 85, .3)";
        ctx.fillRect(screenX, startY + wallHeight * bandY, rayStep + 1, Math.max(2, wallHeight * 0.08));
      } else if (hit.tile === "P") {
        const bark = (screenX + hit.mapX * 13 + hit.mapY * 7) % 29;
        if (bark < 5) {
          ctx.fillStyle = "rgba(180, 139, 83, .4)";
          ctx.fillRect(screenX, startY + wallHeight * 0.12, rayStep + 1, wallHeight * 0.72);
        }
        if (bark > 24) {
          ctx.fillStyle = "rgba(28, 47, 29, .55)";
          ctx.fillRect(screenX, startY, rayStep + 1, wallHeight * 0.24);
        }
      } else if (hit.tile === "#") {
        const leaf = (Math.floor(screenX / 31) + hit.mapX * 5 + hit.mapY * 3) % 9;
        if (leaf < 2) {
          ctx.fillStyle = "rgba(104, 143, 77, .12)";
          ctx.fillRect(screenX, startY + wallHeight * 0.13, rayStep + 1, Math.max(2, wallHeight * 0.08));
        }
      } else {
        const groove = (screenX + hit.mapX * 13 + hit.mapY * 7) % 19;
        ctx.fillStyle = "rgba(7, 20, 13, .24)";
        ctx.fillRect(screenX + (groove < 3 ? 0 : 1), startY, groove < 3 ? 1 : 0, endY - startY);
      }
      const fog = Math.min(0.7, hit.distance / 28);
      if (fog > 0) {
        ctx.fillStyle = `rgba(111, 143, 111, ${fog * 0.42})`;
        ctx.fillRect(screenX, startY, rayStep + 1, endY - startY);
      }
      zBuffer[Math.floor(screenX / rayStep)] = hit.distance;
    }

    drawGroundDetails(width, height, horizon);
    drawSprites(zBuffer, dirX, dirY, planeX, planeY, width, height);
    drawRain(width, height);
    if (player.damageFlash > 0) {
      ctx.fillStyle = `rgba(190, 48, 34, ${player.damageFlash * 0.24})`;
      ctx.fillRect(0, 0, width, height);
    }
    drawMinimap();
  }

  function drawGroundDetails(width, height, horizon) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, horizon, width, height - horizon);
    ctx.clip();
    const puddle = ctx.createRadialGradient(width * 0.34, height * 0.83, 2, width * 0.34, height * 0.83, width * 0.28);
    puddle.addColorStop(0, "rgba(113, 155, 124, .16)");
    puddle.addColorStop(1, "rgba(39, 73, 54, 0)");
    ctx.fillStyle = puddle;
    ctx.beginPath();
    ctx.ellipse(width * 0.34, height * 0.83, width * 0.28, height * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(195, 207, 165, .1)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 9; i += 1) {
      const x = (i * 137 + 31) % width;
      const y = horizon + 28 + (i * 39) % Math.max(40, height - horizon - 40);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 13, y - 3, x + 24 + (i % 4) * 7, y + 1);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCanopySilhouette(width, horizon) {
    ctx.save();
    ctx.fillStyle = "rgba(12, 34, 23, .62)";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(width, 0);
    ctx.lineTo(width, 36);
    for (let x = width; x >= 0; x -= 36) {
      const dip = 22 + (Math.sin(x * 0.025) + 1) * 18;
      ctx.lineTo(x, dip);
      ctx.lineTo(x - 18, dip + 17);
    }
    ctx.lineTo(0, 20);
    ctx.closePath();
    ctx.fill();
    for (let i = 0; i < 18; i += 1) {
      const x = (i * 83 + 17) % width;
      const y = 18 + (i * 19) % Math.max(30, horizon * 0.2);
      ctx.fillStyle = i % 3 === 0 ? "rgba(117, 153, 82, .18)" : "rgba(17, 46, 30, .45)";
      ctx.beginPath();
      ctx.ellipse(x, y, 20 + i % 19, 5 + i % 5, (i % 4) * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawRain(width, height) {
    ctx.save();
    ctx.strokeStyle = "rgba(199, 222, 200, .12)";
    ctx.lineWidth = 1;
    const drift = (state.elapsed * 58) % 28;
    for (let i = 0; i < 48; i += 1) {
      const x = (i * 97 + drift * 1.8) % width;
      const y = (i * 61 + drift * 2.2) % height;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 4, y + 11);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSprites(zBuffer, dirX, dirY, planeX, planeY, width, height) {
    const sprites = worldSprites.filter(item => item.type !== "water");
    if (!state.bridgeOpen) sprites.push({ x: 18.5, y: 8.5, type: "bridgeGate", width: 1.1, height: 1.7 });
    if (warden.alive) sprites.push(warden);
    sprites.sort((a, b) => {
      const da = (a.x - player.x) ** 2 + (a.y - player.y) ** 2;
      const db = (b.x - player.x) ** 2 + (b.y - player.y) ** 2;
      return db - da;
    });
    const determinant = planeX * dirY - dirX * planeY;
    const inverse = 1 / determinant;

    for (const sprite of sprites) {
      const relX = sprite.x - player.x;
      const relY = sprite.y - player.y;
      const transformX = inverse * (dirY * relX - dirX * relY);
      const transformY = inverse * (-planeY * relX + planeX * relY);
      if (transformY <= 0.15) continue;
      const screenX = Math.floor((width / 2) * (1 + transformX / transformY));
      const zIndex = Math.max(0, Math.min(zBuffer.length - 1, Math.floor(screenX / rayStep)));
      if (transformY > zBuffer[zIndex] + 0.25) continue;
      const unit = height / transformY;
      const spriteWidth = Math.max(2, unit * sprite.width);
      const spriteHeight = Math.max(2, unit * sprite.height);
      const bottom = height * 0.48 + unit * 0.52;
      const left = screenX - spriteWidth / 2;
      const top = bottom - spriteHeight;
      if (left > width || left + spriteWidth < 0) continue;
      drawBillboard(sprite, left, top, spriteWidth, spriteHeight, unit);
    }
  }

  function drawBillboard(sprite, x, y, width, height, unit) {
    ctx.save();
    ctx.translate(x, y);
    switch (sprite.type) {
      case "plane": {
        ctx.save();
        ctx.translate(width * 0.5, height * 0.5);
        ctx.rotate(0.08);
        ctx.fillStyle = "rgba(10, 20, 15, .55)";
        ctx.beginPath();
        ctx.ellipse(0, height * 0.35, width * 0.44, height * 0.1, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#373d39";
        ctx.beginPath();
        ctx.moveTo(-width * 0.07, -height * 0.47);
        ctx.lineTo(width * 0.04, -height * 0.44);
        ctx.lineTo(width * 0.12, -height * 0.29);
        ctx.lineTo(width * 0.1, height * 0.2);
        ctx.lineTo(width * 0.17, height * 0.38);
        ctx.lineTo(width * 0.06, height * 0.47);
        ctx.lineTo(-width * 0.08, height * 0.34);
        ctx.lineTo(-width * 0.12, -height * 0.15);
        ctx.fill();

        ctx.fillStyle = "#4b514a";
        ctx.beginPath();
        ctx.moveTo(-width * 0.1, -height * 0.1);
        ctx.lineTo(-width * 0.48, -height * 0.26);
        ctx.lineTo(-width * 0.4, -height * 0.02);
        ctx.lineTo(-width * 0.16, height * 0.12);
        ctx.lineTo(width * 0.08, height * 0.13);
        ctx.lineTo(width * 0.33, height * 0.31);
        ctx.lineTo(width * 0.43, height * 0.2);
        ctx.lineTo(width * 0.2, -height * 0.04);
        ctx.lineTo(width * 0.12, -height * 0.19);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = "#282e2b";
        ctx.beginPath();
        ctx.moveTo(-width * 0.11, height * 0.25);
        ctx.lineTo(-width * 0.3, height * 0.35);
        ctx.lineTo(-width * 0.24, height * 0.46);
        ctx.lineTo(-width * 0.05, height * 0.36);
        ctx.lineTo(width * 0.11, height * 0.43);
        ctx.lineTo(width * 0.27, height * 0.34);
        ctx.lineTo(width * 0.12, height * 0.24);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = "#a3b4ad";
        ctx.beginPath();
        ctx.moveTo(-width * 0.065, -height * 0.29);
        ctx.lineTo(width * 0.025, -height * 0.27);
        ctx.lineTo(width * 0.07, -height * 0.13);
        ctx.lineTo(-width * 0.055, -height * 0.12);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#27342f";
        ctx.lineWidth = Math.max(1, width * 0.012);
        ctx.beginPath();
        ctx.moveTo(-width * 0.005, -height * 0.26);
        ctx.lineTo(-width * 0.035, -height * 0.17);
        ctx.moveTo(-width * 0.39, -height * 0.02);
        ctx.lineTo(-width * 0.2, height * 0.08);
        ctx.moveTo(width * 0.14, height * 0.12);
        ctx.lineTo(width * 0.32, height * 0.26);
        ctx.stroke();

        ctx.fillStyle = "#8f603b";
        ctx.beginPath();
        ctx.moveTo(width * 0.42, height * 0.18);
        ctx.lineTo(width * 0.53, height * 0.12);
        ctx.lineTo(width * 0.45, height * 0.3);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = "#b9a875";
        ctx.fillRect(-width * 0.29, -height * 0.045, width * 0.07, height * 0.035);
        ctx.fillRect(width * 0.18, height * 0.09, width * 0.06, height * 0.035);
        ctx.strokeStyle = "rgba(118, 157, 83, .76)";
        ctx.lineWidth = Math.max(1, width * 0.009);
        ctx.beginPath();
        ctx.moveTo(-width * 0.06, height * 0.34);
        ctx.quadraticCurveTo(-width * 0.22, height * 0.22, -width * 0.27, height * 0.1);
        ctx.stroke();
        ctx.restore();
        break;
      }
      case "debris": {
        ctx.fillStyle = "#4b4937";
        ctx.beginPath();
        ctx.moveTo(0, height * 0.8);
        ctx.lineTo(width * 0.22, height * 0.06);
        ctx.lineTo(width * 0.58, height * 0.36);
        ctx.lineTo(width, height * 0.1);
        ctx.lineTo(width * 0.77, height);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "rgba(212, 135, 62, .68)";
        ctx.fillRect(width * 0.25, height * 0.55, width * 0.3, height * 0.09);
        break;
      }
      case "mast": {
        ctx.fillStyle = "#463a2a";
        ctx.beginPath();
        ctx.moveTo(width * 0.39, height);
        ctx.lineTo(width * 0.43, height * 0.2);
        ctx.lineTo(width * 0.5, height * 0.05);
        ctx.lineTo(width * 0.58, height * 0.22);
        ctx.lineTo(width * 0.63, height);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#6b5838";
        ctx.beginPath();
        ctx.moveTo(width * 0.42, height * 0.72);
        ctx.lineTo(width * 0.1, height * 0.88);
        ctx.lineTo(width * 0.37, height * 0.8);
        ctx.lineTo(width * 0.44, height * 0.93);
        ctx.lineTo(width * 0.55, height * 0.8);
        ctx.lineTo(width * 0.9, height * 0.91);
        ctx.lineTo(width * 0.59, height * 0.7);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#896c43";
        ctx.lineWidth = Math.max(2, width * 0.035);
        ctx.beginPath();
        ctx.moveTo(width * 0.12, height * 0.56);
        ctx.quadraticCurveTo(width * 0.5, height * 0.47, width * 0.88, height * 0.56);
        ctx.moveTo(width * 0.18, height * 0.62);
        ctx.quadraticCurveTo(width * 0.5, height * 0.54, width * 0.82, height * 0.62);
        ctx.stroke();
        ctx.fillStyle = "#546842";
        for (const [lx, ly, rx, ry] of [[0.16, 0.15, 0.23, 0.11], [0.82, 0.17, 0.2, 0.1], [0.08, 0.37, 0.19, 0.1], [0.92, 0.35, 0.2, 0.12]]) {
          ctx.beginPath();
          ctx.ellipse(width * lx, height * ly, width * rx, height * ry, 0.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = "#a17e4b";
        ctx.fillRect(width * 0.35, height * 0.31, width * 0.3, height * 0.1);
        ctx.fillStyle = "#f4ca74";
        ctx.shadowColor = "#f8d67c";
        ctx.shadowBlur = Math.min(24, unit * 0.24);
        ctx.beginPath();
        ctx.arc(width * 0.5, height * 0.35, Math.max(2, width * 0.1), 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = "rgba(241, 211, 133, .45)";
        ctx.lineWidth = Math.max(1, unit * 0.012);
        ctx.beginPath();
        ctx.moveTo(width * 0.5, height * 0.36);
        ctx.lineTo(width * 1.75, height * 0.17);
        ctx.stroke();
        break;
      }
      case "treehouse": {
        ctx.fillStyle = "#4d3a28";
        ctx.beginPath();
        ctx.moveTo(width * 0.36, height);
        ctx.lineTo(width * 0.42, height * 0.16);
        ctx.quadraticCurveTo(width * 0.5, height * 0.03, width * 0.58, height * 0.17);
        ctx.lineTo(width * 0.67, height);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#70553a";
        ctx.beginPath();
        ctx.moveTo(width * 0.43, height * 0.78);
        ctx.lineTo(width * 0.12, height * 0.96);
        ctx.lineTo(width * 0.4, height * 0.86);
        ctx.lineTo(width * 0.5, height * 0.99);
        ctx.lineTo(width * 0.61, height * 0.86);
        ctx.lineTo(width * 0.88, height * 0.97);
        ctx.lineTo(width * 0.58, height * 0.75);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#75563a";
        ctx.fillRect(width * 0.16, height * 0.45, width * 0.68, height * 0.26);
        ctx.fillStyle = "#b08c5b";
        ctx.beginPath();
        ctx.moveTo(width * 0.1, height * 0.46);
        ctx.lineTo(width * 0.5, height * 0.27);
        ctx.lineTo(width * 0.9, height * 0.46);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#d8b96d";
        ctx.fillRect(width * 0.24, height * 0.52, width * 0.12, height * 0.1);
        ctx.fillRect(width * 0.64, height * 0.52, width * 0.12, height * 0.1);
        ctx.fillStyle = "#334635";
        for (const [lx, ly, rx, ry] of [[0.08, 0.2, 0.3, 0.1], [0.36, 0.12, 0.35, 0.12], [0.72, 0.19, 0.34, 0.13], [0.95, 0.28, 0.24, 0.1]]) {
          ctx.beginPath();
          ctx.ellipse(width * lx, height * ly, width * rx, height * ry, -0.15, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = "rgba(133, 178, 95, .9)";
        ctx.lineWidth = Math.max(1, width * 0.025);
        ctx.beginPath();
        ctx.moveTo(width * 0.08, height * 0.12);
        ctx.bezierCurveTo(width * 0.2, height * 0.4, width * 0.25, height * 0.61, width * 0.04, height * 0.9);
        ctx.moveTo(width * 0.88, height * 0.1);
        ctx.quadraticCurveTo(width * 0.76, height * 0.5, width * 0.96, height * 0.84);
        ctx.stroke();
        ctx.strokeStyle = "#9c8052";
        ctx.lineWidth = Math.max(2, width * 0.035);
        ctx.beginPath();
        ctx.moveTo(width * 0.1, height * 0.72);
        ctx.lineTo(width * 0.9, height * 0.72);
        ctx.stroke();
        break;
      }
      case "hangingVines": {
        ctx.strokeStyle = "rgba(95, 143, 73, .9)";
        ctx.lineWidth = Math.max(2, width * 0.035);
        for (let i = 0; i < 7; i += 1) {
          const x = width * (0.08 + i * 0.14);
          const end = height * (0.55 + (i % 3) * 0.13);
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.bezierCurveTo(x + width * 0.12, end * 0.4, x - width * 0.1, end * 0.7, x + width * 0.04, end);
          ctx.stroke();
          ctx.fillStyle = i % 2 ? "#526d3e" : "#6f8d4a";
          ctx.beginPath();
          ctx.ellipse(x + width * 0.04, end * 0.65, width * 0.1, height * 0.045, -0.55, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case "broadPlant": {
        ctx.fillStyle = "#53683b";
        ctx.fillRect(width * 0.47, height * 0.46, width * 0.07, height * 0.54);
        for (let i = 0; i < 6; i += 1) {
          const angle = -Math.PI * 0.95 + i * 0.38;
          ctx.save();
          ctx.translate(width * 0.5, height * 0.55);
          ctx.rotate(angle);
          ctx.fillStyle = i % 2 ? "#597b42" : "#76944d";
          ctx.beginPath();
          ctx.ellipse(width * 0.24, 0, width * 0.26, height * 0.09, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        break;
      }
      case "beacon": {
        ctx.fillStyle = "#322f23";
        ctx.fillRect(width * 0.38, height * 0.22, width * 0.24, height * 0.78);
        ctx.fillStyle = "#b58b51";
        ctx.fillRect(width * 0.14, height * 0.12, width * 0.72, height * 0.17);
        ctx.fillStyle = "#f4ca74";
        ctx.shadowColor = "#f8d67c";
        ctx.shadowBlur = Math.min(28, unit * 0.28);
        ctx.beginPath();
        ctx.arc(width * 0.5, height * 0.2, Math.max(2, width * 0.17), 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = "rgba(241, 211, 133, .45)";
        ctx.beginPath();
        ctx.moveTo(width * 0.5, height * 0.22);
        ctx.lineTo(width * 1.8, height * 0.1);
        ctx.stroke();
        break;
      }
      case "bridgeGate": {
        ctx.strokeStyle = "#6e9a62";
        ctx.lineWidth = Math.max(2, width * 0.08);
        for (let i = 0; i < 5; i += 1) {
          ctx.beginPath();
          ctx.moveTo(width * (0.08 + i * 0.2), height * 0.1);
          ctx.bezierCurveTo(width * (0.15 + i * 0.12), height * 0.4, width * (0.02 + i * 0.2), height * 0.68, width * (0.18 + i * 0.14), height);
          ctx.stroke();
        }
        ctx.fillStyle = "rgba(194, 203, 121, .8)";
        ctx.fillRect(width * 0.46, height * 0.48, width * 0.08, height * 0.07);
        break;
      }
      case "anchor": {
        ctx.fillStyle = "#725d36";
        ctx.fillRect(width * 0.38, height * 0.27, width * 0.24, height * 0.73);
        ctx.strokeStyle = "#a9cf7b";
        ctx.lineWidth = Math.max(2, width * 0.08);
        ctx.beginPath();
        ctx.arc(width * 0.5, height * 0.27, width * 0.25, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = "#d9c477";
        ctx.beginPath();
        ctx.arc(width * 0.5, height * 0.27, Math.max(2, width * 0.07), 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case "rootLamp": {
        ctx.fillStyle = "#4e4932";
        ctx.fillRect(width * 0.44, height * 0.14, width * 0.12, height * 0.86);
        ctx.fillStyle = "#d3b86b";
        ctx.shadowColor = "#d3b86b";
        ctx.shadowBlur = Math.min(18, unit * 0.16);
        ctx.beginPath();
        ctx.ellipse(width * 0.5, height * 0.2, width * 0.3, height * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        break;
      }
      case "resident":
      case "warden": {
        const isWarden = sprite.type === "warden";
        ctx.fillStyle = isWarden ? "#4c5140" : "#8a6041";
        ctx.fillRect(width * 0.31, height * 0.39, width * 0.38, height * 0.48);
        ctx.fillStyle = isWarden ? "#b49a61" : "#b68b65";
        ctx.beginPath();
        ctx.arc(width * 0.5, height * 0.23, width * 0.18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = isWarden ? "#28332a" : "#37483a";
        ctx.fillRect(width * 0.25, height * 0.38, width * 0.5, height * 0.1);
        ctx.fillStyle = isWarden ? "#bd654a" : "#9bc77a";
        ctx.fillRect(width * 0.39, height * 0.56, width * 0.22, height * 0.12);
        ctx.fillStyle = "#272a22";
        ctx.fillRect(width * 0.34, height * 0.85, width * 0.12, height * 0.15);
        ctx.fillRect(width * 0.54, height * 0.85, width * 0.12, height * 0.15);
        if (isWarden && (sprite.alert > 0 || sprite.stunned > 0)) {
          ctx.fillStyle = sprite.stunned > 0 ? "#b9d891" : "#d96f4d";
          ctx.beginPath();
          ctx.arc(width * 0.5, height * 0.02, Math.max(2, width * 0.09), 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case "fungus": {
        ctx.fillStyle = "#38513b";
        ctx.fillRect(width * 0.46, height * 0.42, width * 0.1, height * 0.58);
        ctx.fillStyle = "#a7bd79";
        ctx.shadowColor = "#b8d487";
        ctx.shadowBlur = Math.min(16, unit * 0.15);
        ctx.beginPath();
        ctx.ellipse(width * 0.5, height * 0.36, width * 0.45, height * 0.23, 0, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        break;
      }
      default:
        break;
    }
    ctx.restore();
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
    if (!warden.alive || !state.waterDiverted) return;
    if (warden.stunned > 0) {
      warden.stunned = Math.max(0, warden.stunned - dt);
      return;
    }
    if (warden.facing === undefined) warden.facing = Math.PI;
    const spotted = canSeePlayer(warden, 5.2, 0.72);
    if (spotted && warden.alert <= 0) {
      warden.attackTimer = Math.max(warden.attackTimer, 1.4);
      showToast("A renewal warden spots you. Break line of sight and use the roots for cover.");
    }
    if (spotted) warden.alert = 3.5;
    else warden.alert = Math.max(0, warden.alert - dt);

    let target;
    let speed;
    if (warden.alert > 0) {
      target = player;
      speed = 0.56;
    } else {
      target = warden.patrol[warden.patrolIndex];
      speed = 0.44;
      if (Math.hypot(target.x - warden.x, target.y - warden.y) < 0.25) {
        warden.patrolIndex = 1 - warden.patrolIndex;
        target = warden.patrol[warden.patrolIndex];
      }
    }
    const dx = target.x - warden.x;
    const dy = target.y - warden.y;
    const distance = Math.hypot(dx, dy);
    if (distance > 0.14) {
      const step = Math.min(distance, speed * dt);
      moveEntity(warden, dx / distance * step, dy / distance * step, 0.2);
      warden.facing = Math.atan2(dy, dx);
    }
    if (warden.alert > 0 && distance < 1.6) {
      warden.attackTimer -= dt;
      if (warden.attackTimer <= 0) {
        state.health = Math.max(0, state.health - 9);
        player.damageFlash = 1;
        warden.attackTimer = 2.1;
        playTone(78, 0.12, "sawtooth");
        if (state.health <= 0) {
          state.health = 60;
          state.alarm = 0;
          warden.alert = 0;
          player.x = 3.6;
          player.y = 15.2;
          showToast("You wake beside the wreck. The lower passage is still open.");
        }
      }
    }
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
    state.audio = state.audio || new AudioContext();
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
    state.alarm = 0;
    state.elapsed = 0;
    state.toastTimer = 0;
    player.x = 3.6;
    player.y = 15.2;
    player.angle = 0;
    player.pitch = INITIAL_LOOK_PITCH;
    player.damageFlash = 0;
    warden.x = 19.4;
    warden.y = 14.45;
    warden.alive = true;
    warden.stunned = 0;
    warden.alert = 0;
    warden.attackTimer = 0;
    warden.patrolIndex = 1;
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
    drawWorld();
    requestAnimationFrame(frame);
  }

  document.addEventListener("keydown", event => {
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(event.code)) event.preventDefault();
    keyState.add(event.code);
    if (event.repeat) return;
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
    state.soundOn = !state.soundOn;
    ui.sound.textContent = state.soundOn ? "SOUND ON" : "SOUND OFF";
    ui.sound.setAttribute("aria-label", state.soundOn ? "Turn ambient sound off" : "Turn ambient sound on");
    if (state.soundOn) playTone(260, 0.08, "triangle");
  });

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
  updateHud();
  requestAnimationFrame(frame);
})();
