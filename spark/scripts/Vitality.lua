-- Mara's health. No bar: hurt shows as a closing-in crimson screen-edge vignette,
-- chromatic shock, erratic grafting-fork glow flicker, labored breathing audio, and a
-- word in the fork's status line. Falls hurt; at zero she blacks out, comes to at the
-- last firm footing with health back and some of her resin spilled.
properties = {
  hud = { type = Hud },
  fork = { type = GraftingFork },
  breathClip = { type = AudioClip },
  maxHealth = { type = float, default = 100 },
  deathPenalty = { type = float, default = 0.34 },   -- share of carried resin lost when she blacks out
}

local HURT_FX_THRESHOLD = 0.15
local BREATH_THRESHOLD = 0.22
local FLASH_DECAY_RATE = 1.1
local HEALTH_TIER = { WINDED = 0.75, BLEEDING = 0.45, FADING = 0.2 }

local t = 0
local hitFlash = 0
local breathTimer = 0
local fxActive = false
local baseVigEnabled = true
local baseVigIntensity = 0.18
local baseVigSmooth = 0.4
local baseVigColor = Color(0, 0, 0, 1)
local forkLight = nil
local tineRenderers = {}
local breathSrc = nil

local function word(h, m)
  local k = h / m
  if k > HEALTH_TIER.WINDED then return '' end
  if k > HEALTH_TIER.BLEEDING then return '   - winded' end
  if k > HEALTH_TIER.FADING then return '   - bleeding sap' end
  return '   - fading'
end

local function refresh()
  self.healthWord = word(self.health, self.maxHealth)
  if self.fork then self.fork.refreshStatus() end
end

local function playBreath(vol, pitch)
  if not self.breathClip then return end
  if not breathSrc then
    local src = go:GetComponent('AudioSource')
    if src then breathSrc = src end
  end
  if breathSrc then
    breathSrc.pitch = pitch or 0.72
    breathSrc:PlayOneShot(self.breathClip, vol or 0.4)
  end
end

function start()
  self.health = self.maxHealth
  self.healthWord = ''
  hitFlash = 0
  breathTimer = 0
  fxActive = false

  baseVigEnabled = Effects.vignetteEnabled
  baseVigIntensity = Effects.vignetteIntensity
  baseVigSmooth = Effects.vignetteSmoothness
  baseVigColor = Effects.vignetteColor

  -- Locate Mara's grafting fork visuals for glow-flicker feedback
  tineRenderers = {}
  for _, partName in ipairs({ 'Tine A', 'Tine B', 'Fork Yoke' }) do
    local obj = go.Find(partName, true)
    if obj then
      local mr = obj:GetComponent('MeshRenderer')
      if mr then table.insert(tineRenderers, mr) end
      if partName == 'Fork Yoke' and not forkLight then
        forkLight = obj:GetComponent('Light') or obj:AddComponent('Light')
        if forkLight then
          forkLight.type = LightType.Point
          forkLight.range = 2.6
          forkLight.shadows = LightShadows.None
          forkLight.color = Color(0.95, 0.78, 0.35, 1)
          forkLight.intensity = 0.12
        end
      end
    end
  end

  -- Dedicated low-pitch breathing AudioSource on Fork Yoke or Camera so Sfx pitch is never altered
  local camObj = go.Find('Camera', true)
  if camObj then
    breathSrc = camObj:GetComponent('AudioSource') or camObj:AddComponent('AudioSource')
    if breathSrc then
      breathSrc.spatialBlend = 0
      breathSrc.playOnAwake = false
    end
  end
end

function damage(n, reason)
  self.health = math.max(0, self.health - n)
  hitFlash = math.min(1.0, hitFlash + 0.9)
  playBreath(0.55, 0.64)
  breathTimer = 0.75
  if self.health <= 0 then
    self.health = self.maxHealth
    hitFlash = 1.0
    local lost = 0
    if self.fork then lost = self.fork.spillResin(self.deathPenalty) end
    if self.hud then self.hud.showToast('You black out. You come to at the last firm footing' .. (lost > 0 and (' - ' .. lost .. ' resin spilled from the tank.') or '.')) end
    refresh()
    return true
  end
  refresh()
  return false
end

function heal(n)
  self.health = math.min(self.maxHealth, self.health + n)
  refresh()
end

function update()
  local dt = Time.deltaTime
  if dt <= 0 or dt > 0.5 then return end
  t = t + dt
  if hitFlash > 0 then hitFlash = math.max(0, hitFlash - dt * FLASH_DECAY_RATE) end

  local k = 1 - self.health / self.maxHealth
  local hurt = k > HURT_FX_THRESHOLD or hitFlash > 0.01

  if hurt then
    fxActive = true
    local rate = 2.6 + k * 4.0
    local pulse = 0.5 + 0.5 * math.sin(t * rate)
    local vigExtra = math.max(0, k - 0.12) * 0.52 * (0.7 + 0.3 * pulse) + hitFlash * 0.30
    Effects.vignetteEnabled = true
    Effects.vignetteIntensity = math.min(0.86, baseVigIntensity + vigExtra)
    Effects.vignetteSmoothness = math.max(0.26, baseVigSmooth - k * 0.14)

    local red = math.min(1.0, math.max(0, k - 0.15) * 1.15 + hitFlash * 0.95)
    Effects.vignetteColor = Color(0.62 * red, 0.05 * red, 0.04 * red, 1)

    local ca = math.min(0.8, math.max(0, k - 0.30) * 0.38 + hitFlash * 0.48)
    Effects.chromaticAberrationEnabled = ca > 0.02
    Effects.chromaticAberrationIntensity = ca

    -- Fork-glow flicker: erratic guttering light & emissive surge on the tines
    local flick = 0.5 + 0.5 * math.sin(t * 24.0) * math.sin(t * 9.3 + 1.1)
    if math.sin(t * 39.0) > 0.68 then flick = 0.05 end
    local glowStr = 0.15 + (0.9 + k * 1.2 + hitFlash * 1.4) * flick
    local glowCol = Color(1.0, 0.48 - k * 0.28, 0.16, 1)
    if forkLight then
      forkLight.color = glowCol
      forkLight.intensity = glowStr
    end
    for _, mr in ipairs(tineRenderers) do
      mr:SetOverrideColor('_EmissionColor', Color(glowCol.r * glowStr * 1.8, glowCol.g * glowStr * 1.3, glowCol.b * glowStr * 0.6, 1))
    end

    -- Labored breathing cadence while wounded
    if k > BREATH_THRESHOLD then
      breathTimer = breathTimer - dt
      if breathTimer <= 0 then
        playBreath(0.24 + k * 0.42, 0.78 - k * 0.18)
        breathTimer = math.max(0.75, 1.85 - k * 0.95)
      end
    end
  elseif fxActive then
    fxActive = false
    Effects.vignetteEnabled = baseVigEnabled
    Effects.vignetteIntensity = baseVigIntensity
    Effects.vignetteSmoothness = baseVigSmooth
    Effects.vignetteColor = baseVigColor
    Effects.chromaticAberrationEnabled = false
    Effects.chromaticAberrationIntensity = 0
    if forkLight then
      forkLight.color = Color(0.95, 0.78, 0.35, 1)
      forkLight.intensity = 0.12
    end
    for _, mr in ipairs(tineRenderers) do
      mr:ClearOverrides()
    end
  end
end
