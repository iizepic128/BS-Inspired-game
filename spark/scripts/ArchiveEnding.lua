-- The Turning Archive at the centre of Calyx: reading it ends the run, and says how Mara got in.
properties = {
  hud = { type = Hud },
  player = { type = FirstPersonController },
  fork = { type = GraftingFork },
  replayScene = { type = string, default = 'Scene' },
  playerObject = { type = GameObject },
  door = { type = GameObject },    -- while the door still stands, being inside means Mara came in by the clerestory
}

-- the clerestory: climbing in by the window marks the hard way in
function enteredByWindow()
  self.byWindow = true
end

local endedAt = -1

function read()
  if endedAt > 0 then return end
  endedAt = Time.time
  local f = self.fork
  local how
  if self.byWindow then
    how = 'You climbed in through the clerestory on a tower of props you fused yourself. No permit, no writ, no sequence - the archive never logged a door opening.'
  else
    how = 'You opened the archive the long way: grafted the moat span, pruned the seal, drained the intake, traced the hidden seam and set resin into it.'
  end
  local held = {}
  if f then
    table.insert(held, 'Graft')
    if f.pruneUnlocked then table.insert(held, 'Prune') end
    if f.divertUnlocked then table.insert(held, 'Divert') end
    if f.traceUnlocked then table.insert(held, 'Trace') end
    if f.resinUnlocked then table.insert(held, 'Resin') end
  end
  local body = how .. '\n\nThe Turning ledgers are here: every district cut down to one strand, every cut signed "your choice".\n\nFork: ' .. table.concat(held, ' + ') .. '\n\n<color=#FFB84D>R: replay from the crash</color>'
  if self.hud then self.hud.showEnd(body, 'The Turning Archive') end
  if self.player then self.player.frozen = true end
end

function update()
  if endedAt < 0 and not self.byWindow and self.playerObject and self.door and self.door.activeSelf then
    local p = self.playerObject.transform.position
    if math.abs(p.x) < 3.2 and math.abs(p.z) < 3.2 and p.y < 14.5 then self.byWindow = true end
  end
  if endedAt > 0 and Time.time - endedAt > 1.0 and Input.GetKeyDown('r') then SceneManager.LoadScene(self.replayScene) end
end
