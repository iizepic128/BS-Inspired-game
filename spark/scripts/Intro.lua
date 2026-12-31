-- Opening beat in the wreck: fade from black, three captions, the mast beacon flares,
-- then a controls hint. Any key, click or tap skips to the end.
properties = {
  player = { type = FirstPersonController },
  panel = { type = GameObject },
  title = { type = GameObject },
  caption = { type = GameObject },
  skip = { type = GameObject },
  hint = { type = GameObject },
  beacon = { type = GameObject },
  touchControls = { type = GameObject },
  captionTime = { type = float, default = 2.8 },
}

local CAPTIONS = {
  'The cargo plane clipped the canopy and broke apart across the walkways.',
  'The monsoon has cut off the landing strip.',
  "Through the rain, a Rain Mast's amber lamps flare. A way through.",
}

local panelImg, titleT, captionT, skipT, hintT, beaconL, touch
local hintB, hintShape, hintFill, hintBorder   -- dark teal/gold backing behind the controls hint

local function setHintBacking(a)
  if not hintB then return end
  if a <= 0.01 then
    if hintB.activeSelf then hintB:SetActive(false) end
    return
  end
  if not hintB.activeSelf then hintB:SetActive(true) end
  if hintShape then
    hintShape.color = Color(hintFill.r, hintFill.g, hintFill.b, hintFill.a * a)
    hintShape.borderColor = Color(hintBorder.r, hintBorder.g, hintBorder.b, hintBorder.a * a)
  end
end
local t = 0
local phase = 'story'
local fadeT = 0
local hintTime = 0
local beaconBase = 6

local function setAlpha(a)
  if panelImg then local c = panelImg.color; panelImg.color = Color(c.r, c.g, c.b, a) end
  if titleT then titleT.alpha = math.min(titleT.alpha, a) end
  if captionT then captionT.alpha = math.min(captionT.alpha, a) end
  if skipT then skipT.alpha = math.min(skipT.alpha, a) end
end

function start()
  if self.panel then self.panel:SetActive(true); panelImg = self.panel:GetComponent('Image') end
  if self.title then titleT = self.title:GetComponent('Text'); titleT.alpha = 0 end
  if self.caption then captionT = self.caption:GetComponent('Text'); captionT.text = ''; captionT.alpha = 0 end
  if self.skip then skipT = self.skip:GetComponent('Text') end
  if self.hint then hintT = self.hint:GetComponent('Text'); hintT.text = '' end
  local hbT = go.transform:Find('Controls Hint Backing')
  if hbT then
    hintB = hbT.gameObject
    hintShape = hintB:GetComponent('Shape')
    if hintShape then hintFill = hintShape.color; hintBorder = hintShape.borderColor end
    hintB:SetActive(false)
  end
  if self.beacon then beaconL = self.beacon:GetComponent('Light') end
  if beaconL then beaconBase = beaconL.intensity; beaconL.intensity = 0.3 end
  if self.touchControls then touch = self.touchControls:GetComponent('TouchControls') end
  if panelImg then local c = panelImg.color; panelImg.color = Color(c.r, c.g, c.b, 1) end
  if self.player then self.player.frozen = true end
end

local function beginFade()
  if phase ~= 'story' then return end
  phase = 'fade'; fadeT = 0
end

function update()
  local dt = Time.deltaTime
  t = t + dt
  if phase == 'story' then
    if titleT then titleT.alpha = math.clamp(t / 0.8, 0, 1) end
    local idx = math.floor((t - 1.0) / self.captionTime) + 1
    if idx >= 1 and idx <= #CAPTIONS and captionT then
      captionT.text = CAPTIONS[idx]
      local local_t = (t - 1.0) - (idx - 1) * self.captionTime
      captionT.alpha = math.clamp(math.min(local_t / 0.4, (self.captionTime - local_t) / 0.4), 0, 1)
      if idx == 3 and beaconL then beaconL.intensity = 0.3 + (beaconBase - 0.3) * math.clamp(local_t / 1.2, 0, 1) end
    end
    if t > 1.0 + #CAPTIONS * self.captionTime then beginFade() end
    if t > 0.4 and (Input.anyKeyDown or Input.GetMouseButtonDown(0) or Input.touchCount > 0) then beginFade() end
  elseif phase == 'fade' then
    fadeT = fadeT + dt
    local a = 1 - math.clamp(fadeT / 1.2, 0, 1)
    setAlpha(a)
    if beaconL and beaconL.intensity < beaconBase then beaconL.intensity = math.min(beaconBase, beaconL.intensity + dt * 6) end
    if a <= 0 then
      phase = 'hint'
      if self.panel then self.panel:SetActive(false) end
      if self.player then self.player.frozen = false end
      if hintT then
        local onTouch = touch ~= nil and touch.controlsVisible == true
        hintT.text = onTouch and 'Stick: move     Drag: look     Fork button: tap materials'
          or 'WASD: move     Mouse: look     Shift: sprint     Space: jump     Click / E: tap the fork'
        hintT.alpha = 1
      end
      setHintBacking(1)
      hintTime = 7
    end
  elseif phase == 'hint' then
    hintTime = hintTime - dt
    if hintT then hintT.alpha = math.clamp(hintTime / 1.0, 0, 1) end
    setHintBacking(math.clamp(hintTime / 1.0, 0, 1))
    if hintTime <= 0 then phase = 'done'; if hintT then hintT.text = '' end; setHintBacking(0) end
  end
end
