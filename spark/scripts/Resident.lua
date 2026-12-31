-- A city resident: walks a short route (or stands at their post), and when Mara comes close
-- stops, turns to her, and says one line about their life under the Turning.
properties = {
  route = { type = string, default = '' },        -- "x,z;x,z;..." points to walk between, empty to stand
  height = { type = float, default = 12.0 },
  walkSpeed = { type = float, default = 1.4 },
  pause = { type = float, default = 2.5 },
  speaker = { type = string, default = 'Resident' },
  line = { type = string, default = '' },
  condKey = { type = string, default = '' },      -- Storage bool key for alternate line
  altLine = { type = string, default = '' },
  fromDistrict = { type = string, default = '' }, -- Storage 'last.district' match for arrival line
  arrivalLine = { type = string, default = '' },
  hearRadius = { type = float, default = 3.5 },
  hud = { type = Hud },
  player = { type = GameObject },
}

local anim, playerT
local points = {}
local idx, dir = 1, 1
local waitT = 0
local spoken = false
local speed = 0
local homeYaw = 0

function start()
  anim = go:GetComponent('CharacterAnimator')
  if self.player then playerT = self.player.transform end
  for pair in string.gmatch(self.route, '[^;]+') do
    local x, z = string.match(pair, '([%-%d%.]+),([%-%d%.]+)')
    if x then table.insert(points, Vector3(tonumber(x), self.height, tonumber(z))) end
  end
  homeYaw = go.transform.eulerAngles.y
  if anim then anim:SetBool('Grounded', true); anim:SetFloat('MotionSpeed', 1) end
end

-- the world changed: say something new the next time Mara comes close
function say(line)
  self.line = line
  spoken = false
end

local function turnTo(yaw, dt)
  local cur = go.transform.eulerAngles.y
  go.transform:SetEulerAngles(0, Math.LerpAngle(cur, yaw, math.min(1, dt * 5)), 0)
end

function update()
  local dt = Time.deltaTime
  if dt <= 0 or dt > 0.5 then return end
  local target = 0
  local near = false
  if playerT then
    local d = playerT.position - go.transform.position
    local dist = math.sqrt(d.x * d.x + d.z * d.z)
    near = dist < self.hearRadius and math.abs(d.y) < 2.5
    if near then
      if dist > 0.05 then turnTo(math.deg(math.atan2(d.x, d.z)), dt) end
      local chosen = self.line
      if self.fromDistrict ~= '' and self.arrivalLine ~= '' and Storage.GetString('last.district', '') == self.fromDistrict then
        chosen = self.arrivalLine
      elseif self.condKey ~= '' and self.altLine ~= '' and Storage.GetBool(self.condKey, false) then
        chosen = self.altLine
      end
      if not spoken and self.hud and chosen ~= '' then
        self.hud.showToast(self.speaker .. ': "' .. chosen .. '"')
        spoken = true
      end
    elseif dist > self.hearRadius + 3 then
      spoken = false
    end
  end
  if not near then
    if #points >= 2 then
      if waitT > 0 then
        waitT = waitT - dt
      else
        local p = go.transform.position
        local goal = points[idx]
        local dx, dz = goal.x - p.x, goal.z - p.z
        local len = math.sqrt(dx * dx + dz * dz)
        if len < 0.15 then
          waitT = self.pause
          idx = idx + dir
          if idx > #points or idx < 1 then dir = -dir; idx = idx + 2 * dir end
        else
          local step = math.min(len, self.walkSpeed * dt)
          go.transform.position = Vector3(p.x + dx / len * step, self.height, p.z + dz / len * step)
          turnTo(math.deg(math.atan2(dx, dz)), dt)
          target = self.walkSpeed * 1.4
        end
      end
    else
      turnTo(homeYaw, dt)
    end
  end
  speed = Math.MoveTowards(speed, target, dt * 6)
  if anim then anim:SetFloat('Speed', speed); anim:SetFloat('MotionSpeed', 1) end
end
