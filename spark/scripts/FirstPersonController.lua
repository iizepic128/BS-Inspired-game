properties = {
  walkSpeed = { type = float, default = 4.0 },
  runSpeed = { type = float, default = 6.5 },
  jumpHeight = { type = float, default = 1.2 },
  gravity = { type = float, default = 20.0 },
  mouseSensitivity = { type = float, default = 0.12 },
  touchLookSensitivity = { type = float, default = 0.15 },
  fallLimitY = { type = float, default = 0.8 },
  cam = { type = GameObject },
  vitality = { type = Vitality },
  touchControls = { type = GameObject },
  hud = { type = Hud },
}

local cc, camT, touch
local yaw, pitch = 0, 6   -- start with a slight downward look so the deck ahead reads at spawn
local lookSettle = 0      -- frames of mouse delta to drop after the cursor locks (the lock jump)
local ySpeed = 0
local lastSafe
local safeTimer = 0

function start()
  self.frozen = false
  cc = go.GetComponent('CharacterController')
  if self.cam then camT = self.cam.transform end
  if self.touchControls then touch = self.touchControls:GetComponent('TouchControls') end
  yaw = go.transform.eulerAngles.y
  lastSafe = go.transform.position
end

-- only remember ground Mara stands on squarely, so a respawn never lands on a ledge lip
local function wellSupported()
  local p = go.transform.position
  local offs = { {0, 0}, {0.45, 0}, {-0.45, 0}, {0, 0.45}, {0, -0.45} }
  for _, o in ipairs(offs) do
    local found = false
    for _, h in ipairs(Physics.RaycastAll(Vector3(p.x + o[1], p.y + 0.3, p.z + o[2]), Vector3(0, -1, 0), 0.6)) do
      if h.collider and h.collider.gameObject.entityId ~= go.entityId then found = true end
    end
    if not found then return false end
  end
  return true
end

function respawn(reason)
  if cc then cc.enabled = false end
  go.transform.position = lastSafe
  if cc then cc.enabled = true end
  ySpeed = 0
  if self.hud and reason then self.hud.showToast(reason) end
  -- a fall hurts; the Vitality script handles blacking out
  if self.vitality then self.vitality.damage(35, reason) end
end

-- loose props: walking into one shoves it (light ones skid, heavy ones barely move); standing on one
-- presses Mara's weight onto it, so a grafted plank sags and strains under her.
local bodyCache = {}
local pushedAt = {}
local MARA_WEIGHT = 60 * 9.81
local PUSH_FORCE = 260
function onControllerColliderHit(hit)
  local g = hit.gameObject
  if not g then return end
  local key = g.entityId
  local body = bodyCache[key]
  if body == nil then body = g:GetComponent('Rigidbody') or false; bodyCache[key] = body end
  if not body or body.isKinematic then return end
  local frame = Time.time
  if pushedAt[key] == frame then return end
  pushedAt[key] = frame
  local d = hit.moveDirection
  if d.y < -0.5 then
    body:AddForceAtPosition(0, -MARA_WEIGHT, 0, hit.point.x, hit.point.y, hit.point.z)
  else
    local h = Vector3(d.x, 0, d.z)
    if h.magnitude > 0.01 then
      h = h.normalized * PUSH_FORCE
      body:AddForceAtPosition(h.x, 0, h.z, hit.point.x, hit.point.y, hit.point.z)
    end
  end
end

-- test/checkpoint hook: place Mara and set her view
function teleport(x, y, z, yawDeg, pitchDeg)
  if cc then cc.enabled = false end
  go.transform.position = Vector3(x, y, z)
  if cc then cc.enabled = true end
  yaw = yawDeg or yaw
  pitch = pitchDeg or 0
  ySpeed = 0
  lastSafe = go.transform.position
end

-- move Mara by an offset through the controller (a lift carrying her)
function nudge(dx, dy, dz)
  if cc and cc.enabled then cc:Move(Vector3(dx, dy, dz)) end
end

function update()
  if not cc then return end
  local dt = Time.deltaTime
  if dt <= 0 or dt > 0.5 then return end

  if self.frozen then
    if Cursor.lockState ~= CursorLockMode.None then Cursor.lockState = CursorLockMode.None; Cursor.visible = true end
    return
  end

  -- look
  if Input.GetMouseButtonDown(0) and Input.touchCount == 0 then
    if Cursor.lockState ~= CursorLockMode.Locked then lookSettle = 2 end
    Cursor.lockState = CursorLockMode.Locked; Cursor.visible = false
  end
  if Input.GetKeyDown('escape') then Cursor.lockState = CursorLockMode.None; Cursor.visible = true end
  if Cursor.lockState == CursorLockMode.Locked then
    local d = Input.mousePositionDelta
    if lookSettle > 0 then
      lookSettle = lookSettle - 1
    else
      yaw = yaw + d.x * self.mouseSensitivity
      pitch = pitch - d.y * self.mouseSensitivity
    end
  end
  local h, v, jump, sprint = 0, 0, false, false
  if touch then
    yaw = yaw + (touch.lookX or 0) * self.touchLookSensitivity
    pitch = pitch - (touch.lookY or 0) * self.touchLookSensitivity
    touch.lookX = 0; touch.lookY = 0
    h = touch.moveX or 0; v = touch.moveY or 0
    jump = touch.jumpPressed == true
    sprint = touch.sprintHeld == true
  end
  pitch = math.clamp(pitch, -80, 80)
  go.transform:SetEulerAngles(0, yaw, 0)
  if camT then camT:SetLocalEulerAngles(pitch, 0, 0) end

  -- move
  if Input.GetKey('w') then v = v + 1 end
  if Input.GetKey('s') then v = v - 1 end
  if Input.GetKey('d') then h = h + 1 end
  if Input.GetKey('a') then h = h - 1 end
  local len = Math.Sqrt(h * h + v * v)
  if len > 1 then h = h / len; v = v / len end
  sprint = sprint or Input.GetKey('LeftShift')
  local speed = sprint and self.runSpeed or self.walkSpeed
  local fwd, right = go.transform.forward, go.transform.right
  local mx = (fwd.x * v + right.x * h) * speed
  local mz = (fwd.z * v + right.z * h) * speed

  if cc.isGrounded then
    if ySpeed < 0 then ySpeed = -2 end
    if Input.GetKeyDown('space') or jump then ySpeed = Math.Sqrt(2 * self.gravity * self.jumpHeight) end
    safeTimer = safeTimer + dt
    if safeTimer > 0.4 then
      safeTimer = 0
      if wellSupported() then lastSafe = go.transform.position end
    end
  end
  ySpeed = ySpeed - self.gravity * dt
  cc:Move(Vector3(mx * dt, ySpeed * dt, mz * dt))

  if go.transform.position.y < self.fallLimitY then
    respawn('The gorge takes the fall. You claw back to the last firm footing.')
  end
end
