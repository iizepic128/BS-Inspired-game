-- Presentation controller for Mara's grafting fork: model/tine animations (tap jab, scissor shear),
-- held botanical sample cutting visuals (visibility, life pulse, material-kind leaf tint),
-- and the Resin Glob yoke bead. Gameplay, economy, rules, and HUD text remain in GraftingFork.
properties = {
  forkModel = { type = GameObject },
  sampleGlow = { type = GameObject },
}

local forkT, forkRest, resinGlob
local tineA, tineB, tineARest, tineBRest, tineARot, tineBRot
local jab = 0
local glowPulse = 0
local holdingSample = false
local shearing = false

local function ensureReady()
  if not forkT and self.forkModel then
    forkT = self.forkModel.transform
    forkRest = forkT.localPosition
    local g = forkT:Find('Resin Glob')
    if g then resinGlob = g.gameObject end
  end
  if forkT and not tineA then
    local a, b = forkT:Find('Tine A'), forkT:Find('Tine B')
    if a and b then
      tineA, tineB = a, b
      tineARest, tineBRest = a.localPosition, b.localPosition
      tineARot, tineBRot = a.localEulerAngles, b.localEulerAngles
    end
  end
end

function start()
  ensureReady()
  if self.sampleGlow then self.sampleGlow:SetActive(false) end
end

function setResinVisible(visible)
  ensureReady()
  if resinGlob then resinGlob:SetActive(visible == true) end
end

function showSample(kind)
  ensureReady()
  holdingSample = true
  if not self.sampleGlow then return end
  self.sampleGlow:SetActive(true)
  local tint = Color(0.95, 0.86, 0.68, 1)
  if kind == 'vine' or kind == 'root' then
    tint = Color(0.88, 0.96, 0.86, 1)
  elseif kind == 'water' then
    tint = Color(0.60, 0.94, 0.98, 1)
  end
  -- water reads as a glowing glass vial; every other material shows the cut stem and leaves
  local isWater = kind == 'water'
  local st = self.sampleGlow.transform
  for i = 0, st.childCount - 1 do
    local c = st:GetChild(i).gameObject
    if c.name == 'Water Vial' then
      c:SetActive(isWater)
    else
      c:SetActive(not isWater)
    end
    if string.find(c.name, 'Leaf') ~= nil then
      local mr = c:GetComponent('MeshRenderer')
      if mr then mr:SetTint(tint) end
    end
  end
end

function hideSample()
  ensureReady()
  holdingSample = false
  if self.sampleGlow and glowPulse <= 0 then
    self.sampleGlow:SetActive(false)
  end
end

function updateSampleScale(fractionLeft)
  ensureReady()
  if not self.sampleGlow or not holdingSample then return end
  local f = math.clamp(fractionLeft or 1, 0, 1)
  local s = 0.052 + 0.038 * f + 0.004 * Math.Sin(Time.time * 5)
  self.sampleGlow.transform:SetLocalScale(s, s, s)
end

function triggerJab()
  ensureReady()
  jab = 1
end

function triggerGlowPulse(duration)
  ensureReady()
  glowPulse = math.max(glowPulse, duration or 0.4)
end

function setShearPose(drive, open, closed)
  ensureReady()
  shearing = true
  if forkT and forkRest then
    forkT.localPosition = Vector3(forkRest.x - 0.22 * drive, forkRest.y + 0.15 * drive, forkRest.z + 0.16 * drive)
  end
  if tineA and tineB then
    tineA.localPosition = tineARest + Vector3(0.044 * closed, -0.03 * open - 0.004 * closed, 0.02 * drive)
    tineB.localPosition = tineBRest + Vector3(-0.044 * closed, 0.03 * open + 0.004 * closed, 0.02 * drive)
    tineA:SetLocalEulerAngles(tineARot.x - 25 * open + 12 * closed, tineARot.y, tineARot.z + 18 * closed)
    tineB:SetLocalEulerAngles(tineBRot.x + 25 * open - 12 * closed, tineBRot.y, tineBRot.z - 18 * closed)
  end
end

function resetShearPose()
  ensureReady()
  shearing = false
  if tineA and tineB then
    tineA.localPosition = tineARest
    tineB.localPosition = tineBRest
    tineA:SetLocalEulerAngles(tineARot.x, tineARot.y, tineARot.z)
    tineB:SetLocalEulerAngles(tineBRot.x, tineBRot.y, tineBRot.z)
  end
  if forkT and forkRest then
    forkT.localPosition = forkRest
  end
end

function update()
  ensureReady()
  local dt = Time.deltaTime
  if glowPulse > 0 and self.sampleGlow then
    glowPulse = glowPulse - dt
    if not holdingSample then
      self.sampleGlow:SetActive(true)
      local gs = 0.05 + 0.10 * math.max(0, glowPulse / 0.4)
      self.sampleGlow.transform:SetLocalScale(gs, gs, gs)
      if glowPulse <= 0 then self.sampleGlow:SetActive(false) end
    end
  end
  if not shearing and forkT and forkRest and jab > 0 then
    jab = math.max(0, jab - dt * 5)
    local push = Math.Sin(jab * 3.14159) * 0.18
    forkT.localPosition = Vector3(forkRest.x - push * 0.3, forkRest.y + push * 0.2, forkRest.z + push)
  end
end
