-- Sets the district's objective line when the scene starts.
properties = {
  hud = { type = Hud },
  title = { type = string, default = '' },
  subtitle = { type = string, default = '' },
  toast = { type = string, default = '' },
}

local t = 0
local shown = false

function start()
  Debug.Log(self.title .. ': arrived')
end

function update()
  if shown then return end
  t = t + Time.deltaTime
  if t > 0.3 and self.hud then
    shown = true
    self.hud.setObjective(self.title, self.subtitle)
    if self.toast ~= '' then self.hud.showToast(self.toast) end
  end
end
