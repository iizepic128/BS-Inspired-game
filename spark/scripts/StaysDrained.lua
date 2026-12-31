-- On a sap plant, resin bloom, or resin pod: stays gone for the rest of this run once drained or taken.
local RUN_ID_KEY = 'run.id'
local DRAIN_PREFIX = 'drained.r'
local TAKEN_PREFIX = 'taken.r'

function start()
  local p = go.transform.position
  local runId = Storage.GetNumber(RUN_ID_KEY, 0)
  local coords = tostring(runId) .. '.' .. math.floor(p.x * 4) .. '.' .. math.floor(p.y * 4) .. '.' .. math.floor(p.z * 4)
  if Storage.GetNumber(DRAIN_PREFIX .. coords, 0) == 1 or Storage.GetNumber(TAKEN_PREFIX .. coords, 0) == 1 then
    go:SetActive(false)
  end
end
