-- Living growth the fork can cut (Prune). 'calibrate' is the shed creeper that teaches the fork;
-- the rest need the Prune function. Cutting NEVER shrinks the target away: GraftingFork performs
-- the tine shear and splits the growth at the aim point into permanent recoiling ends with
-- withered cut faces and scar knots, while this script clears the blocking collider/intact barrier
-- and collapses any detached structure ('growth') the vine was holding up.
properties = {
  label = { type = string, default = 'strangler creeper' },
  mode = { type = string, default = 'normal' },
  eventId = { type = string, default = '' },
  message = { type = string, default = 'The tines bite through at the collar' },
  reach = { type = float, default = 2.8 },
  growth = { type = GameObject },
  wetCrown = { type = WetCrownDirector },
  district = { type = StranglerWardDirector },
  fallTime = { type = float, default = 0.7 },
}

local dropT = -1
local dropTarget, dropStartPos, dropStartRot
local visualSplitDone = false

function start()
  self.done = false
  visualSplitDone = false
  dropT = -1
end

local function keepFrameChild(name)
  return string.find(name, 'Post') ~= nil
    or string.find(name, 'Lintel') ~= nil
    or string.find(name, 'Beam') ~= nil
    or string.find(name, 'Frame') ~= nil
end

local function hideSubtree(tr)
  local o = tr.gameObject
  local mr = o:GetComponent('MeshRenderer')
  if mr then mr.enabled = false end
  local bc = o:GetComponent('BoxCollider')
  if bc then bc.enabled = false end
  for i = 0, tr.childCount - 1 do
    hideSubtree(tr:GetChild(i))
  end
end

local function disableBlockingMeshesAndColliders(obj)
  if not obj then return end
  local bc = obj:GetComponent('BoxCollider')
  if bc then bc.enabled = false end
  local mr = obj:GetComponent('MeshRenderer')
  if mr then mr.enabled = false end
  local tr = obj.transform
  for i = 0, tr.childCount - 1 do
    local ch = tr:GetChild(i)
    if ch and not keepFrameChild(ch.gameObject.name) then
      hideSubtree(ch)
    end
  end
end

-- Called immediately when Prune begins: records done state and notifies scene directors.
function prune()
  if self.done then return '' end
  self.done = true
  if self.wetCrown then self.wetCrown.pruned(self.eventId) end
  if self.district then self.district.pruned(self.eventId) end
  return self.message
end

-- Called at the exact shear snap moment: removes only the uncut blocking barrier (outer frame
-- stays standing; GraftingFork spawns the two permanent recoiling severed halves + scar knots).
function finishSplit()
  if visualSplitDone then return end
  visualSplitDone = true
  disableBlockingMeshesAndColliders(go)
  -- If this anchor vine supported a separate structure (Crew Gangway, Survey Bridge, Stall Awning),
  -- let that detached structure slump/drop out of the way rather than shrinking into nothing.
  if self.growth and self.growth ~= go then
    dropTarget = self.growth
    dropStartPos = dropTarget.transform.position
    dropStartRot = dropTarget.transform.eulerAngles
    local gbc = dropTarget:GetComponent('BoxCollider')
    if gbc then gbc.enabled = false end
    dropT = 0
  end
end

function update()
  if dropT < 0 or not dropTarget then return end
  dropT = math.min(1, dropT + Time.deltaTime / math.max(0.25, self.fallTime))
  local ease = dropT * dropT
  dropTarget.transform.position = dropStartPos + Vector3(0, -3.2 * ease, 0)
  dropTarget.transform:SetEulerAngles(dropStartRot.x + 28 * ease, dropStartRot.y, dropStartRot.z + 18 * ease)
  if dropT >= 1 then
    dropT = -1
    dropTarget:SetActive(false)
  end
end
