-- A root lift driven by a water bladder. Once its leak is sealed with resin (power()),
-- it cycles between the dock and the mast, carrying Mara when she stands on it.
properties = {
  bottomY = { type = float, default = 1.2 },
  topY = { type = float, default = 11.8 },
  travelTime = { type = float, default = 3.2 },
  waitTop = { type = float, default = 4.0 },
  waitBottom = { type = float, default = 3.0 },
  player = { type = GameObject },
}

local phase = 'idle'
local t = 0
local playerT, playerCtl

function start()
  self.powered = false
  if self.player then
    playerT = self.player.transform
    playerCtl = self.player:GetComponent('FirstPersonController')
  end
end

function power()
  if self.powered then return end
  self.powered = true
  phase = 'waitBottom'; t = self.waitBottom - 1.2
end

local function riding(y)
  if not playerT then return false end
  local p, c = playerT.position, go.transform.position
  local top = y + 0.2
  return math.abs(p.x - c.x) < 1.15 and math.abs(p.z - c.z) < 1.15 and p.y > top - 0.35 and p.y < top + 0.7
end

local function moveTo(y)
  local p = go.transform.position
  local dy = y - p.y
  local carry = riding(p.y)
  if carry and dy > 0 and playerCtl then playerCtl.nudge(0, dy, 0) end
  go.transform.position = Vector3(p.x, y, p.z)
  if carry and dy < 0 and playerCtl then playerCtl.nudge(0, dy, 0) end
end

local function smooth(x) return x * x * (3 - 2 * x) end

function update()
  if phase == 'idle' then return end
  t = t + Time.deltaTime
  if phase == 'waitBottom' and t >= self.waitBottom then phase = 'up'; t = 0
  elseif phase == 'up' then
    local k = math.min(1, t / self.travelTime)
    moveTo(self.bottomY + (self.topY - self.bottomY) * smooth(k))
    if k >= 1 then phase = 'waitTop'; t = 0 end
  elseif phase == 'waitTop' and t >= self.waitTop then phase = 'down'; t = 0
  elseif phase == 'down' then
    local k = math.min(1, t / self.travelTime)
    moveTo(self.topY + (self.bottomY - self.topY) * smooth(k))
    if k >= 1 then phase = 'waitBottom'; t = 0 end
  end
end
