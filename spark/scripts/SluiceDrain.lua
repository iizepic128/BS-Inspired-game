properties = {
  player = { type = GameObject },
  drainSpeed = { type = float, default = 0.7 },
  drainedY = { type = float, default = -0.4 },
  drainClip = { type = AudioClip },
}

local draining = false
local playerCtl, playerT
local src

function start()
  self.drained = false
  if self.player then
    playerT = self.player.transform
    playerCtl = self.player:GetComponent('FirstPersonController')
  end
end

function drain()
  draining = true
  src = go.GetComponent('AudioSource')
  if src and self.drainClip then
    src.clip = self.drainClip; src.loop = true; src.spatialBlend = 1; src.minDistance = 3; src.maxDistance = 40
    src:Play()
  end
end

function update()
  local t = go.transform
  if draining and not self.drained then
    local p = t.position
    local y = p.y - self.drainSpeed * Time.deltaTime
    if y <= self.drainedY then
      y = self.drainedY
      self.drained = true
      if src then src:Stop() end
      go:SetActive(false)
    end
    t.position = Vector3(p.x, y, p.z)
  end
  if self.drained or not playerT then return end
  -- the current sweeps Mara back while the passage is flooded
  local wp, s = t.position, t.localScale
  local pp = playerT.position
  local top = wp.y + s.y * 0.5
  if math.abs(pp.x - wp.x) < s.x * 0.5 and math.abs(pp.z - wp.z) < s.z * 0.5 and pp.y < top - 0.4 then
    if playerCtl then playerCtl.respawn('The floodwater current drags you back out.') end
  end
end
