-- Wet Crown arrival (scene 'Wet Crown'): fades in, sets the goal, and shows the Wet Crown's
-- public Turning board when Mara reaches it.
properties = {
  hud = { type = Hud },
  player = { type = FirstPersonController },
  playerObject = { type = GameObject },
  board = { type = GameObject },
  readRadius = { type = float, default = 2.8 },
  replayScene = { type = string, default = 'Scene' },
  wetCrown = { type = WetCrownDirector },
}

local read = false
local readAt = 0
local playerT

function start()
  if self.playerObject then playerT = self.playerObject.transform end
  Debug.Log('Wet Crown: arrived')
  if self.hud then
    self.hud.fadeIn('Wet Crown', 2.0)
    self.hud.setObjective("Find the Wet Crown's public board", "Your brother's ward is up in the canopy terraces.")
  end
end

local NOTICE = 'By civic consent, the residents of the Wet Crown have chosen to begin again before the monsoon.\n\n'
  .. 'Available choices:  Lower Ward housing  -  Outer Grove maintenance  -  Ration transfer\n\n'
  .. "<i>Chosen. Your brother's name is on the consent list, in someone else's hand.</i>\n\n"
  .. '<color=#FFB84D>Press E to continue</color>'
local closed = false

function update()
  if not playerT or not self.board then return end
  if not read then
    local d = playerT.position - self.board.transform.position
    if math.abs(d.y) < 2.5 and math.sqrt(d.x * d.x + d.z * d.z) < self.readRadius then
      read = true; readAt = Time.time
      if self.player then self.player.frozen = true end
      if self.hud then self.hud.showCard('WET CROWN - RENEWAL NOTICE', NOTICE) end
    end
  elseif not closed and Time.time - readAt > 0.6 and Input.GetKeyDown('e') then
    closed = true
    if self.hud then self.hud.hideCard() end
    if self.player then self.player.frozen = false end
    if self.wetCrown then self.wetCrown.begin() end
  end
end
