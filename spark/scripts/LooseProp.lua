-- A loose, physics-enabled prop the fork can graft (Graftable kind 'loose'). If it falls into the
-- gorge it is put back where it started, and any graft holding it lets go (resets counts up).
properties = {
  killY = { type = float, default = 0.8 },
}

local rb
local startPos, startRot

function start()
  rb = go:GetComponent('Rigidbody')
  startPos = go.transform.position
  startRot = go.transform.rotation
  self.resets = 0
end

function reset()
  self.resets = self.resets + 1
  if rb then
    rb.linearVelocity = Vector3(0, 0, 0)
    rb.angularVelocity = Vector3(0, 0, 0)
    rb.position = startPos
    rb.rotation = startRot
  end
  go.transform.position = startPos
  go.transform.rotation = startRot
end

-- test hook: give the prop a push (impulse, in N*s)
function shove(x, y, z)
  if rb then rb:AddForce(x, y, z, ForceMode.Impulse) end
end

function fixedUpdate()
  if go.transform.position.y < self.killY then reset() end
end
