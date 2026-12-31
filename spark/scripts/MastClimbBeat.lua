-- MastClimbBeat: one script, three modes, placed on the three climb obstacles.
-- mode 'step'   : loose platform near the trunk; fuse it to the trunk to make a step.
-- mode 'lift'   : broken lift segment; fuse it to its housing, becomes a fused scaffold.
-- mode 'bridge' : plank + far anchor; fuse across the gap and walk your own bridge.

properties = {
  mode = { type = string, default = 'step' },
  prop = { type = GameObject },
  anchor = { type = GameObject },
  lift = { type = GameObject },
  onComplete = { type = string, default = '' },
}

local done = false
local fork = nil
local hud = nil

local MESSAGES = {
  step = 'The platform fuses to the mast housing - a step. Next: fuse the broken lift segment above it.',
  lift = 'The lift segment fuses into a fixed scaffold. Climb it, then fuse the loose plank to the anchor post.',
  bridge = 'Your bridge holds - fused rigid to the anchor post. Walk it across.',
}

local function findFork()
  if fork then return fork end
  local mara = go.Find('Mara', true)
  if not mara then return nil end
  fork = mara:GetComponent('GraftingFork')
  return fork
end

local function fused(a, b)
  if not a or not b then return false end
  local f = findFork()
  if not f or not f.isFused then return false end
  return f.isFused(a, b)
end

function start()
  local h = go.Find('HUD', true)
  if h then hud = h:GetComponent('Hud') end
  if self.prop then
    local g = self.prop:GetComponent('Graftable')
    if g then g.kind = 'loose' end
  end
  if self.mode == 'lift' and self.lift then
    local rl = self.lift:GetComponent('ResinLift')
    if rl then rl.enabled = false end
  end
end

function update()
  if done then return end
  if fused(self.prop, self.anchor) then
    done = true
    self.complete = true
    local msg = self.onComplete ~= '' and self.onComplete or MESSAGES[self.mode]
    if hud and msg then hud.showToast(msg) end
    -- Fusion is rigid and permanent: a fused lift segment is a fixed
    -- scaffold, so ResinLift stays disabled rather than fighting the joint.
  end
end

function isComplete()
  return done
end
