-- A dry bed the fork can lead water into (Divert). 'calibrate' is the garden bed that teaches
-- the fork; 'wetCrown' is the ward's root bed, whose water also floods the lower service lane.
properties = {
  mode = { type = string, default = 'wetCrown' },
  message = { type = string, default = 'Water runs where the tines lead it' },
  fill = { type = GameObject },        -- water surface that rises in the bed
  fillRise = { type = float, default = 0.15 },
  flood = { type = GameObject },       -- water somewhere else that rises as a consequence
  floodRise = { type = float, default = 0.5 },
  riseTime = { type = float, default = 4.0 },
  director = { type = WetCrownDirector },
  district = { type = StranglerWardDirector },
  rival = { type = DivertTarget },     -- shares the same spring: water one and the other stays dry
  rivalMessage = { type = string, default = '' },
}

local t = -1
local fillY, floodY

function start()
  self.done = false
  if self.fill then fillY = self.fill.transform.position.y end
  if self.flood then floodY = self.flood.transform.position.y end
end

function divert()
  if self.done then return '' end
  self.done = true
  t = 0
  local note = ''
  if self.rival and not self.rival.done then
    self.rival.done = true
    note = self.rivalMessage ~= '' and ('  ' .. self.rivalMessage) or ''
  end
  if self.director then self.director.diverted() end
  if self.district then self.district.diverted() end
  return self.message .. note
end

function update()
  if t < 0 or t >= 1 then return end
  t = math.min(1, t + Time.deltaTime / self.riseTime)
  local k = 1 - (1 - t) * (1 - t)
  if self.fill then
    local p = self.fill.transform.position
    self.fill.transform.position = Vector3(p.x, fillY + self.fillRise * k, p.z)
  end
  if self.flood then
    local kf = math.max(0, (t - 0.3) / 0.7)
    local p = self.flood.transform.position
    self.flood.transform.position = Vector3(p.x, floodY + self.floodRise * kf, p.z)
  end
end
