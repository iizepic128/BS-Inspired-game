-- The Rain Mast: spins its mirrors, marks Mara's arrival with a route summary, then its cable
-- gondola carries her on to the next scene.
properties = {
  hub = { type = GameObject },
  player = { type = GameObject },
  fork = { type = GraftingFork },
  hud = { type = Hud },
  spinSpeed = { type = float, default = 25.0 },
  nextScene = { type = string, default = 'Calyx Center' },
  gondolaX = { type = float, default = 6.4 },
  gondolaY = { type = float, default = 12.05 },
  gondolaZ = { type = float, default = 48.0 },
  cardTime = { type = float, default = 7.0 },
}

local phase = 'travel'   -- travel -> card -> free -> boarding
local t = 0
local hubT, playerT, playerCtl

function start()
  if hubT == nil and self.hub then hubT = self.hub.transform end
  if self.player then
    playerT = self.player.transform
    playerCtl = self.player:GetComponent('FirstPersonController')
  end
end

local function routeSummary()
  local f = self.fork
  if f ~= nil and f.resinUnlocked == true then
    local s = 'You took the rootworks: harvested resin, sealed the sluice\nand walked the drained passage up to the mast.'
    if f.liftSealed then s = s .. '\nYou set resin into the lift bladder and rode the lift up.' end
    return s .. '\n\n<color=#B8F26E>Fork function earned: RESIN</color> - seal leaks and set grafts.'
  elseif f ~= nil and f.grafted then
    return 'You grafted the broken span and took the direct upper route.\n\nFork functions: Graft. The rootworks hide a resin the fork could learn to set.'
  end
  return 'You found your own way to the mast.'
end

local function arrive()
  phase = 'card'; t = 0
  if playerCtl then playerCtl.frozen = true end
  local body = routeSummary() .. "\n\nThe mast's mirrors turn. A Turning plan is already live here.\n<color=#FFB84D>Its cable gondola runs on into Calyx, the centre of the city.</color>"
  if self.hud then self.hud.showCard('The Rain Mast', body) end
end

local function freePlayer()
  phase = 'free'
  if self.hud then
    self.hud.hideCard()
    self.hud.setObjective('Board the cable gondola', 'It waits at the edge of the mast platform.')
  end
  if playerCtl then playerCtl.frozen = false end
end

local function board()
  phase = 'boarding'; t = 0
  if playerCtl then playerCtl.frozen = true end
  if self.fork then self.fork.saveState() end
  if self.hud then self.hud.fadeOut('The cable line carries you over the basin, into Calyx.', 1.6) end
end

function update()
  if hubT then hubT:Rotate(0, self.spinSpeed * Time.deltaTime, 0) end
  if not playerT then return end
  t = t + Time.deltaTime
  local p, c = playerT.position, go.transform.position
  if phase == 'travel' then
    if math.abs(p.x - c.x) < 4.5 and math.abs(p.z - c.z) < 4.5 and math.abs(p.y - 12) < 1.5 then arrive() end
  elseif phase == 'card' then
    if t > 1.0 and (Input.GetKeyDown('e') or Input.GetKeyDown('space') or Input.GetMouseButtonDown(0)) then freePlayer()
    elseif t > self.cardTime then freePlayer() end
  elseif phase == 'free' then
    if math.abs(p.x - self.gondolaX) < 1.1 and math.abs(p.z - self.gondolaZ) < 1.2 and math.abs(p.y - self.gondolaY) < 1.2 then board() end
  elseif phase == 'boarding' then
    if t > 3.2 then SceneManager.LoadScene(self.nextScene) end
  end
end
