-- A fallen trunk lying across a gap in Dead Head. Unfused, it rocks on the edges and rolls out
-- from under Mara when she puts her weight on it. Fused to the root way (a FixedJoint on it), it
-- holds like a bridge. Nothing here is put back: once it falls, it stays fallen.
properties = {
  player = { type = GameObject },
  fork = { type = GraftingFork },
  warnRadius = { type = float, default = 3.5 },
  tipDelay = { type = float, default = 0.45 },
  anchor = { type = GameObject },   -- the root way it has to be fused to
}

local rb, playerT
local warned, fallen = false, false
local onTime = 0

function start()
  rb = go:GetComponent('Rigidbody')
  if self.player then playerT = self.player.transform end
end

local col
local dropT = -1

local graft
local function fused()
  graft = graft or go:GetComponent('Graftable')
  return graft ~= nil and (graft.fusedCount or 0) > 0
end

function update()
  if dropT >= 0 then
    dropT = dropT + Time.deltaTime
    if dropT > 0.6 and col then col.enabled = true; dropT = -1 end
  end
  if fallen or not rb or not playerT or fused() then return end
  local p, c = playerT.position, go.transform.position
  local dx, dz = p.x - c.x, p.z - c.z
  local flat = math.sqrt(dx * dx + dz * dz)
  if not warned and flat < self.warnRadius then
    warned = true
    if self.fork then self.fork.say('The trunk rocks on the gap edges. Unfused, it will roll under your weight - fuse it to the root way first.') end
  end
  -- standing on it: within its length and above its top
  local standing = math.abs(dx) < 0.7 and math.abs(dz) < 2.3 and p.y > c.y + 0.1 and p.y < c.y + 1.2
  if standing then
    onTime = onTime + Time.deltaTime
    if onTime > self.tipDelay then
      fallen = true
      -- it rolls off the edge: let go of both rims and drop, taking Mara's footing with it
      col = go:GetComponent('CapsuleCollider') or go:GetComponent('BoxCollider')
      if col then col.enabled = false; dropT = 0 end
      rb.isKinematic = false
      rb.velocity = Vector3(2.5, -3.0, 0)
      rb.angularVelocity = Vector3(0, 0, -4)
      if self.fork then self.fork.say('The trunk rolls out from under you and drops into the dark. It is not coming back.') end
    end
  else
    onTime = math.max(0, onTime - Time.deltaTime)
  end
end
