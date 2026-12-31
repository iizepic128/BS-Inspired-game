properties = {
  stickRadius = { type = float, default = 120.0 },
  lookSensitivity = { type = float, default = 1.0 },
  showOnTouchOnly = { type = bool, default = true },
}

-- On-screen controls for touch devices, built from ordinary UI objects under this canvas.
-- Delete this object and the controls go with it; the character keeps working on keyboard.
--
-- Everything here works from pointer DELTAS rather than absolute positions: Lua has no
-- screen-to-canvas conversion helper, and deltas divided by the canvas scaleFactor are
-- correct at any resolution and under any CanvasScaler setting.

-- Published state (moveX/moveY/lookX/lookY/jumpPressed/sprintHeld) lives on `self`, NOT in
-- a free-standing global table: a cross-script reference exposes only the target's `self.*`
-- fields, so a bare global reads as nil from the consumer with no error at all. It is
-- initialised in start(), because there is no `self` at file scope.

local knobT = nil
local knobX, knobY = 0.0, 0.0
local jumpQueuedFrames = 0
local hidePending = false

-- The Canvas COMPONENT PROXY is cached, not its scaleFactor number: scaleFactor changes
-- whenever the viewport does (a phone rotating, a browser window resizing), and a number
-- captured once in start() goes stale the moment that happens — the knob stops tracking the
-- finger and hits full deflection at the wrong drag distance. Resolving go.Find + GetComponent
-- is also not free to redo on every drag event, so the proxy itself is resolved once and its
-- live `.scaleFactor` is read fresh each time a delta is applied.
--
-- Objects are reached with go.Find, which searches by name, because a transform proxy has
-- no gameObject accessor and GetComponent lives only on LuaGameObject. PlayerController and
-- FollowCamera already find "Camera" and "Player" the same way. Rename a control and update
-- the name here too.
local canvasComp = nil

local function resolveCanvas()
  if canvasComp then return canvasComp end
  local canvas = go.Find("UI Canvas")
  canvasComp = canvas and canvas:GetComponent("Canvas")
  return canvasComp
end

local function currentScale()
  local c = resolveCanvas()
  local s = c and c.scaleFactor
  if not s or s <= 0.0001 then return 1.0 end
  return s
end

-- knobX/knobY are the finger's offset from the stick's centre and are NEVER clamped. Only
-- what is drawn and published is clamped to the radius.
--
-- Clamping the accumulator itself — which this used to do — silently moves the stick's
-- neutral point. Drag past the rim and the excess is folded back into the accumulator, so the
-- origin creeps after the finger: come back to where you started and the stick still reads
-- full deflection, because "centre" is no longer the centre of the circle. That is the offset
-- you feel as soon as a drag leaves the ring. Keeping the raw offset and clamping only the
-- output means the direction always matches the finger, however far outside it goes.
--
-- The origin is where the finger lands, not the centre of the circle — a "floating" stick.
-- That is a deliberate limit, not an oversight, and it was measured rather than assumed.
--
-- Anchoring to the circle's centre needs the pointer's position IN THE RECT, and Lua has no
-- screen-to-canvas conversion. The apparent way round it — Camera.WorldToScreenPoint on the
-- base's RectTransform.position — does not work on this canvas, which is Screen Space -
-- Camera: measured in a real build, pressing the visual centre of the stick reported an
-- immediate deflection of (0.76, -0.65) instead of zero, and the computed centre slid across
-- the screen (287 -> 249 -> 208 -> 167 -> 125 px) as the camera followed the player. Both
-- numbers come from driving the stick with the probe in play mode. Do not reintroduce it
-- without a real screen-to-local binding (RectTransformUtility.ScreenPointToLocalPointInRectangle)
-- and a measurement showing a centre press reads zero.
local function applyStick()
  local r = self.stickRadius
  if r <= 0.0001 then return end
  local outX, outY = knobX, knobY
  local len = Math.Sqrt(knobX * knobX + knobY * knobY)
  if len > r then
    outX = knobX / len * r
    outY = knobY / len * r
  end
  if knobT then knobT.anchoredPosition = Vector2(outX, outY) end
  self.moveX = outX / r
  self.moveY = outY / r
end

-- A control's graphic: a Shape in the current template, an Image in drafts made before it.
-- Both take the same pointer callbacks.
local function graphicOf(obj)
  return obj:GetComponent("Shape") or obj:GetComponent("Image")
end

local function bindStick()
  local base = go.Find("Move Stick")
  if not base then return end
  local knob = go.Find("Knob")
  if not knob then return end
  knobT = knob:GetComponent("RectTransform")

  local img = graphicOf(base)
  if not img then return end

  img:OnPointerDown(function()
    knobX, knobY = 0.0, 0.0
    applyStick()
  end)

  img:OnPointerDrag(function(e)
    local s = currentScale()
    knobX = knobX + e.delta.x / s
    knobY = knobY + e.delta.y / s
    applyStick()
  end)

  img:OnPointerUp(function()
    knobX, knobY = 0.0, 0.0
    if knobT then knobT.anchoredPosition = Vector2(0, 0) end
    self.moveX, self.moveY = 0.0, 0.0
  end)
end

-- Drag-to-look reads raw touches instead of pointer events on a full-screen raycast target.
-- This canvas is drawn by the UI camera, and the EventSystem ranks every hit on that camera above
-- anything the game camera hits, so a full-screen look surface here took every tap meant for
-- world-space UI (a sign's button, a world-space canvas) or a canvas sorted below this one.
-- Nothing under this group is a raycast target except the stick and the buttons, so a tap that
-- misses them reaches whatever is behind.
--
-- A touch becomes the look touch when it BEGINS where no UI takes the pointer
-- (Input.IsPointerOverUI), and stays it until it lifts: dragging from the sky turns the camera
-- even when the finger then passes over a button, and a touch that starts on a button or the
-- stick never turns it. One touch looks at a time, so a thumb on the stick and a thumb on empty
-- screen move and look together.
--
-- Input.GetTouch's phase is an int: 0 Began, 1 Moved, 2 Stationary, 3 Ended, 4 Canceled.
local TOUCH_BEGAN, TOUCH_MOVED, TOUCH_ENDED, TOUCH_CANCELED = 0, 1, 3, 4
local lookFinger = nil

local function pollLook()
  local lookFingerSeen = false
  for i = 0, Input.touchCount - 1 do
    local t = Input.GetTouch(i)
    local phase = t.phase
    if lookFinger == nil and phase == TOUCH_BEGAN and not Input.IsPointerOverUI(t.position) then
      lookFinger = t.fingerId
    end
    if t.fingerId == lookFinger then
      lookFingerSeen = true
      if phase == TOUCH_ENDED or phase == TOUCH_CANCELED then
        lookFinger = nil
      elseif phase == TOUCH_MOVED then
        local d = t.deltaPosition
        self.lookX = self.lookX + d.x * self.lookSensitivity
        self.lookY = self.lookY + d.y * self.lookSensitivity
      end
    end
  end
  -- A touch can vanish without an Ended frame (the page loses focus mid-drag).
  if not lookFingerSeen then lookFinger = nil end
end

local function bindHoldButton(name, onDown, onUp)
  local obj = go.Find(name)
  if not obj then return end
  local img = graphicOf(obj)
  if not img then return end
  if onDown then img:OnPointerDown(onDown) end
  if onUp then img:OnPointerUp(onUp) end
end

-- Shows or hides the controls WITHOUT touching this object's own active state.
--
-- `go:SetActive(false)` on the group would stop this script running, and then nothing is
-- left to notice a later touch and bring the controls back. So the children are hidden
-- individually, which leaves the group active, this script ticking, and nothing on screen or in
-- the way of the mouse.
local shown = true

-- The control objects are cached in start(), WHILE THEY ARE STILL ACTIVE, and never looked up
-- again. go.Find cannot be used here: in play mode it searches ULGameObjectManager.ActiveManagers,
-- a registry maintained by OnEnable/OnDisable (LuaGameObject.cs ManagersForLookup,
-- ULGameObjectManager.cs "active managers only"). A deactivated object is NOT in it, so the
-- first setShown(false) would make its own objects unfindable and setShown(true) would then
-- activate nothing — `shown` would flip while the controls stayed gone, and the reveal-on-touch
-- path would be dead code that looks live. Proxies survive deactivation; the lookup does not.
local controlObjects = nil

local function setShown(on)
  if shown == on then return end
  shown = on
  if controlObjects then
    for _, obj in ipairs(controlObjects) do obj:SetActive(on) end
  end
  -- Published so FollowCamera can tell "controls are driving look" from "fall back to the
  -- mouse". It must NOT use the group's activeInHierarchy for that any more: the group is
  -- always active now, whether or not the controls are on screen.
  self.controlsVisible = on
  if not on then
    self.moveX, self.moveY = 0.0, 0.0
    self.jumpPressed = false
    self.sprintHeld = false
  end
end

function start()
  -- Publish every field before anything can read it, so a consumer that runs first sees
  -- zeroes rather than nil. This must happen even when the controls hide themselves below.
  self.moveX, self.moveY = 0.0, 0.0
  self.lookX, self.lookY = 0.0, 0.0
  self.jumpPressed = false
  self.sprintHeld = false
  self.forkPressed = false   -- set by the Fork button, consumed by GraftingFork
  self.controlsVisible = true

  resolveCanvas()

  -- Cache the objects setShown() toggles, before anything can deactivate them. See the comment
  -- on controlObjects for why this cannot be a go.Find at toggle time.
  controlObjects = {}
  for _, name in ipairs({ "Move Stick", "Jump Button", "Sprint Button", "Fork Button" }) do
    local obj = go.Find(name)
    if obj then table.insert(controlObjects, obj) end
  end

  -- Handlers are bound even when the controls start hidden: binding is what makes them work
  -- the instant a touch reveals them, and a hidden object receives no pointer events anyway.
  bindStick()
  bindHoldButton("Jump Button", function() jumpQueuedFrames = 2 end, nil)
  bindHoldButton("Sprint Button",
    function() self.sprintHeld = true end,
    function() self.sprintHeld = false end)
  bindHoldButton("Fork Button", function() self.forkPressed = true end, nil)

  -- Decide whether to start hidden. Read this carefully before changing it, because two
  -- obvious-looking tests are both WRONG here, and both shipped.
  --
  -- In a WebGL build there is NO Input flag that distinguishes a phone from a desktop
  -- browser. The engine compiles them in as constants for that platform:
  --   Input.touchSupported  -> always true   (PlatformInput.cpp, IsTouchSupported)
  --   Input.mousePresent    -> always true   (PlatformInput.cpp, GetMousePresent)
  --   SystemInfo.deviceType -> always Desktop (PlatformSystemInfo.cpp, GetDeviceType)
  -- So `not Input.touchSupported` never hides anything, and `Input.mousePresent` hides on
  -- EVERY device including phones — which is how these controls came to be invisible in
  -- published games, the one place they exist for. A desktop-only measurement cannot tell
  -- those two apart: both read true there.
  --
  -- Application.isMobilePlatform is the only signal that actually varies on WebGL: a
  -- user-agent test (/Mobile|Android|iP(ad|hone)/) done once at page load. It is a
  -- heuristic — a touch-screen laptop reports false — so it is not trusted on its own:
  -- update() below also reveals the controls the first time a REAL touch arrives, which is
  -- a capability fact rather than a guess about the device.
  hidePending = self.showOnTouchOnly and not Application.isMobilePlatform
end

function update()
  -- The capability half of the decision. Input.touchCount is real runtime state (unlike the
  -- constants above), so one genuine touch is proof the player has a touch screen, whatever
  -- the user agent claimed. Costs one integer compare per frame and stops as soon as the
  -- controls are up.
  if not shown and Input.touchCount > 0 then setShown(true) end
  if shown then pollLook() end
end

function lateUpdate()
  -- Apply the deferred hide. It is deferred to the first frame rather than done in start()
  -- because the authored active state of the children is restored after scripts start, so a
  -- hide applied in start() does not stick (verified in a real build: before=true,
  -- after=false one frame later).
  if hidePending then
    hidePending = false
    setShown(false)
  end

  -- Look is NOT cleared here. It used to be, but there is no execution-order guarantee across
  -- objects: whenever this lateUpdate happened to run before FollowCamera's, the consumer would
  -- read a value this script had already zeroed and silently lose that frame's touch look. The
  -- consumer (FollowCamera.lua) now clears lookX/lookY itself, the instant it reads them — a
  -- consume, not a producer-side clear — so there is no ordering to race. See FollowCamera.lua's
  -- lateUpdate for the other half of this.

  -- Jump survives exactly one full frame so a consumer cannot miss it by running first.
  if jumpQueuedFrames > 0 then
    jumpQueuedFrames = jumpQueuedFrames - 1
    self.jumpPressed = jumpQueuedFrames > 0
  else
    self.jumpPressed = false
  end
end
