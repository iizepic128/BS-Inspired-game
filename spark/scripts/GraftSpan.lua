-- A broken vine-plank span hanging from its pivot as a chain of segments.
-- pullTaut() draws the chain up into a level bridge, the loose end last, and knits the joint.
properties = {
  segLength = { type = float, default = 1.33 },
  pullTime = { type = float, default = 2.2 },
  swayDegrees = { type = float, default = 1.5 },
  joint = { type = GameObject },
}

local HANG = { -85, -85, -85, -85, -85, -18, 0, 8 }
local segs = {}
local ropes = {}
local t = -1

local function ease(x) return 1 - (1 - x) * (1 - x) * (1 - x) end

local function place(angles)
  local py, pz = 0, 0
  local L = self.segLength
  for i, seg in ipairs(segs) do
    local th = math.rad(angles[i])
    local dy, dz = math.sin(th), -math.cos(th)
    seg:SetLocalPosition(0, py + dy * L * 0.5, pz + dz * L * 0.5)
    seg:SetLocalEulerAngles(-angles[i], 180, 0)
    py = py + dy * L
    pz = pz + dz * L
  end
end

function start()
  self.taut = false
  for i = 0, go.transform.childCount - 1 do
    local c = go.transform:GetChild(i)
    table.insert(segs, c)
    table.insert(ropes, { c:Find('Rope L'), c:Find('Rope R') })
  end
end

function pullTaut()
  if self.taut or t >= 0 then return end
  t = 0
  if self.joint then self.joint:SetActive(true); self.joint.transform:SetLocalScale(0.05, 0.05, 0.05) end
end

function update()
  local n = #segs
  if n == 0 then return end
  local angles = {}
  if t < 0 and not self.taut then
    -- hanging: a slow sway in the storm
    local s = math.sin(Time.time * 1.3) * self.swayDegrees
    for i = 1, n do angles[i] = (HANG[i] or 0) + (i <= 5 and s or 0) end
    place(angles)
    return
  end
  if self.taut then return end
  t = math.min(1, t + Time.deltaTime / self.pullTime)
  for i = 1, n do
    -- the segments nearest the far anchor lift first, the loose end follows
    local k = ease(math.clamp(t * 1.35 - (i - 1) / n * 0.35, 0, 1))
    angles[i] = (HANG[i] or 0) * (1 - k)
  end
  place(angles)
  -- growth spreads from the joint: ropes thicken, the joint swells into a knot
  local r = 0.045 + 0.05 * ease(t)
  for _, pair in ipairs(ropes) do
    for _, rp in ipairs(pair) do if rp then rp:SetLocalScale(r, rp.localScale.y, r) end end
  end
  if self.joint then local j = 0.05 + 0.95 * ease(t); self.joint.transform:SetLocalScale(0.8 * j, 0.6 * j, 0.8 * j) end
  if t >= 1 then t = -1; self.taut = true end
end
