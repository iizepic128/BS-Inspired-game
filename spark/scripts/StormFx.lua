-- Monsoon: a rain loop and lightning that flashes the sun light, with thunder after it.
properties = {
  sun = { type = GameObject },
  sfx = { type = Sfx },
  rainClip = { type = AudioClip },
  minGap = { type = float, default = 6.0 },
  maxGap = { type = float, default = 15.0 },
  flashStrength = { type = float, default = 4.0 },
}

local light, base
local nextFlash = 4
local flashT = -1
local thunderAt = -1

function start()
  if self.sun then light = self.sun:GetComponent('Light') end
  if light then base = light.intensity end
  local src = go.GetComponent('AudioSource')
  if src and self.rainClip then
    src.clip = self.rainClip; src.loop = true; src.spatialBlend = 0; src.volume = 0.6
    src:Play()
  end
end

local function flashLevel(t)
  if t < 0.06 then return self.flashStrength end
  if t < 0.13 then return 1.2 end
  if t < 0.22 then return self.flashStrength * 0.7 end
  if t < 0.6 then return 1 + (self.flashStrength * 0.7 - 1) * (1 - (t - 0.22) / 0.38) end
  return nil
end

function update()
  if not light then return end
  local dt = Time.deltaTime
  nextFlash = nextFlash - dt
  if nextFlash <= 0 and flashT < 0 then
    flashT = 0
    thunderAt = Time.time + Random.Range(0.5, 1.8)
    nextFlash = Random.Range(self.minGap, self.maxGap)
  end
  if flashT >= 0 then
    flashT = flashT + dt
    local k = flashLevel(flashT)
    if k then light.intensity = base * k else light.intensity = base; flashT = -1 end
  end
  if thunderAt > 0 and Time.time >= thunderAt then
    thunderAt = -1
    if self.sfx then self.sfx.play('thunder', 0.9) end
  end
end
