-- A crack, split lashing or leaking bladder that raw resin can set. Sealing it spends one resin and
-- opens a secret path: shows 'reveal' (a mended bridge, a filled step), hides 'blocker', and/or
-- powers a ResinLift. The fork shows its prompt and spends the resin.
properties = {
  label = { type = string, default = 'split lashing' },
  message = { type = string, default = 'The resin sets hard. The way holds.' },
  reach = { type = float, default = 2.8 },
  reveal = { type = GameObject },
  blocker = { type = GameObject },
  lift = { type = ResinLift },
  setTime = { type = float, default = 1.2 },
}

local t = -1
local revealScale

function start()
  self.done = false
  if self.reveal then
    revealScale = self.reveal.transform.localScale
    self.reveal:SetActive(false)
  end
end

function seal()
  if self.done then return '' end
  self.done = true
  t = 0
  if self.blocker then self.blocker:SetActive(false) end
  if self.lift then self.lift.power() end
  if self.reveal then
    self.reveal:SetActive(true)
    self.reveal.transform:SetLocalScale(revealScale.x, revealScale.y * 0.05, revealScale.z)
  end
  return self.message
end

function update()
  if t < 0 or not self.reveal then return end
  t = math.min(1, t + Time.deltaTime / self.setTime)
  local k = 1 - (1 - t) * (1 - t)
  self.reveal.transform:SetLocalScale(revealScale.x, revealScale.y * (0.05 + 0.95 * k), revealScale.z)
  if t >= 1 then t = -1 end
end
