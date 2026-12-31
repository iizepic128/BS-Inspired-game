-- The scene's traceable growth and load paths. Each child of this object is one find: a hidden
-- route, a weak support or a planned cut point. Its glow (the child's own children) stays hidden
-- until the fork sends a trace pulse; then everything within range lights up for a while.
-- Child names start with their kind: "Route: ...", "Weak: ...", "Cut: ...".
-- The child named "Listening Root" (if any) is where the fork first learns to trace.
properties = {
  range = { type = float, default = 32.0 },
  glowTime = { type = float, default = 9.0 },
}

local finds = {}
local timer = 0

local function kindOf(name)
  if string.sub(name, 1, 6) == 'Route:' then return 'hidden route', string.sub(name, 8) end
  if string.sub(name, 1, 5) == 'Weak:' then return 'weak support', string.sub(name, 7) end
  if string.sub(name, 1, 4) == 'Cut:' then return 'planned cut point', string.sub(name, 6) end
  return nil
end

local function show(f, on)
  for _, g in ipairs(f.glows) do if g.activeSelf ~= on then g:SetActive(on) end end
end

function start()
  for i = 0, go.transform.childCount - 1 do
    local c = go.transform:GetChild(i)
    local kind, label = kindOf(c.gameObject.name)
    if kind then
      local f = { t = c, kind = kind, label = label, glows = {} }
      for j = 0, c.childCount - 1 do table.insert(f.glows, c:GetChild(j).gameObject) end
      show(f, false)
      table.insert(finds, f)
    end
  end
end

-- light up everything in range of 'origin'; returns a one-line summary of what was found
function pulse(origin)
  timer = self.glowTime
  local counts = { ['hidden route'] = 0, ['weak support'] = 0, ['planned cut point'] = 0 }
  local nearest, nd = nil, 1e9
  for _, f in ipairs(finds) do
    local d = (f.t.position - origin).magnitude
    if d <= self.range then
      show(f, true)
      counts[f.kind] = counts[f.kind] + 1
      if d < nd then nd, nearest = d, f end
    end
  end
  local total = counts['hidden route'] + counts['weak support'] + counts['planned cut point']
  if total == 0 then return 'Trace: the growth here carries its load cleanly. Nothing hidden within reach.' end
  local parts = {}
  if counts['hidden route'] > 0 then table.insert(parts, counts['hidden route'] .. ' hidden route' .. (counts['hidden route'] > 1 and 's' or '')) end
  if counts['weak support'] > 0 then table.insert(parts, counts['weak support'] .. ' weak support' .. (counts['weak support'] > 1 and 's' or '')) end
  if counts['planned cut point'] > 0 then table.insert(parts, counts['planned cut point'] .. ' planned cut' .. (counts['planned cut point'] > 1 and 's' or '')) end
  return 'Trace: ' .. table.concat(parts, ', ') .. '. Nearest: ' .. nearest.label .. ' (' .. math.floor(nd + 0.5) .. ' m)'
end

function update()
  if timer <= 0 then return end
  timer = timer - Time.deltaTime
  if timer <= 0 then for _, f in ipairs(finds) do show(f, false) end end
end
