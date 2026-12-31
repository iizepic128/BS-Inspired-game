-- A sound (and an optional pulsing light) that draws the player toward something without a marker.
properties = {
  clip = { type = AudioClip },
  interval = { type = float, default = 6.0 },
  volume = { type = float, default = 0.6 },
  hearDistance = { type = float, default = 16.0 },
  pulse = { type = float, default = 0.0 },   -- 0 = steady light; otherwise pulses per second
}

local src, light, base
local timer = 0

function start()
  src = go:GetComponent('AudioSource')
  if src then
    src.playOnAwake = false
    src.spatialBlend = 1
    src.minDistance = 1.5
    src.maxDistance = self.hearDistance
  end
  light = go:GetComponent('Light')
  if light then base = light.intensity end
  timer = math.random() * self.interval
end

function update()
  local dt = Time.deltaTime
  if src and self.clip then
    timer = timer - dt
    if timer <= 0 then
      timer = self.interval * (0.8 + 0.4 * math.random())
      src:PlayOneShot(self.clip, self.volume)
    end
  end
  if light and self.pulse > 0 then
    light.intensity = base * (0.45 + 0.55 * (0.5 + 0.5 * math.sin(Time.time * self.pulse * 6.2832)))
  end
end
