-- Walking into this zone carries the fork's state over and loads the next district.
properties = {
  sceneName = { type = string, default = 'Strangler Ward' },
  radius = { type = float, default = 2.0 },
  player = { type = GameObject },
  fork = { type = GraftingFork },
  hud = { type = Hud },
  message = { type = string, default = 'The Strangler Ward' },
}

local playerT, leaving, t = nil, false, 0

function start()
  if self.player then playerT = self.player.transform end
end

function update()
  if not playerT then return end
  if leaving then
    t = t + Time.deltaTime
    if t > 1.3 then SceneManager.LoadScene(self.sceneName) end
    return
  end
  local d = playerT.position - go.transform.position
  if math.abs(d.y) < 3 and math.sqrt(d.x * d.x + d.z * d.z) < self.radius then
    leaving = true
    if self.fork then self.fork.saveState() end
    Storage.SetString('last.district', SceneManager.GetActiveScene().name)
    if self.hud then self.hud.fadeOut(self.message, 1.0) end
  end
end
