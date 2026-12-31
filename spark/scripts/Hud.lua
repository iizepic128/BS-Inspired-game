-- The HUD: prompt, fork status, carried sample, toasts, objective, cards and screen fades.
properties = {
  prompt = { type = GameObject },
  status = { type = GameObject },
  toast = { type = GameObject },
  endPanel = { type = GameObject },
  endTitle = { type = GameObject },
  endBody = { type = GameObject },
  crosshair = { type = GameObject },
  sample = { type = GameObject },
  objective = { type = GameObject },
  fadePanel = { type = GameObject },
  fadeCaption = { type = GameObject },
}

local T = {}
local B = {}             -- optional decorative backing panels (auto-hidden when their text is empty)
local toastBackingBaseA = 0.96   -- near-opaque so toasts stay readable over the held fork and vial
local toastTimer = 0
local fade = nil   -- { from, to, t, dur }
local cardOpen = false   -- while a story card is up, prompts and toasts stay off it

local function backing(name)
  if B[name] == nil then
    local ch = go.transform:Find(name)
    B[name] = ch and ch.gameObject or false
  end
  return B[name] or nil
end

local function setBackingAlpha(name, a)
  local b = backing(name)
  if not b then return end
  if a <= 0.005 then
    if b.activeSelf then b:SetActive(false) end
    return
  end
  if not b.activeSelf then b:SetActive(true) end
  local sh = b:GetComponent('Shape')
  if sh then
    local c = sh.color
    sh.color = Color(c.r, c.g, c.b, toastBackingBaseA * a)
    local bc = sh.borderColor
    sh.borderColor = Color(bc.r, bc.g, bc.b, 0.52 * a)
  end
end

-- text components are looked up on first use, so calls made before start() still land
local function text(name)
  if T[name] == nil and self[name] then T[name] = self[name]:GetComponent('Text') end
  return T[name]
end

function start()
  if self.endPanel then self.endPanel:SetActive(false) end
  if self.fadePanel and fade == nil then self.fadePanel:SetActive(false) end
  local pb = backing('Prompt Backing'); if pb then pb:SetActive(false) end
  local tb = backing('Toast Backing'); if tb then tb:SetActive(false) end
  local sb = backing('Sample Backing'); if sb then sb:SetActive(false) end
end

function setPrompt(msg)
  if cardOpen then msg = '' end
  local has = msg ~= nil and msg ~= ''
  local t = text('prompt'); if t and t.text ~= msg then t.text = msg end
  local pb = backing('Prompt Backing')
  if pb and pb.activeSelf ~= has then pb:SetActive(has) end
end

function setStatus(resin, functions)
  local t = text('status'); if not t then return end
  -- compact wording so the panel stays on two lines
  local f = functions or 'Graft'
  f = (string.gsub(f, ' %+ ', ', '))
  f = (string.gsub(f, 'Resin tank ', 'Resin '))
  f = (string.gsub(f, '%s+%-%s+', ' - '))
  local s = 'Fork: ' .. f
  if resin and resin > 0 then s = s .. '    Raw resin: ' .. tostring(resin) end
  t.text = s
end

function setSample(msg)
  if cardOpen then msg = '' end
  local has = msg ~= nil and msg ~= ''
  local t = text('sample'); if t and t.text ~= msg then t.text = msg end
  local sb = backing('Sample Backing')
  if sb and sb.activeSelf ~= has then sb:SetActive(has) end
end

function setObjective(title, sub)
  local t = text('objective'); if not t then return end
  t.text = title .. (sub and ('\n<size=20>' .. sub .. '</size>') or '')
end

function showToast(msg)
  if cardOpen then return end
  local has = msg ~= nil and msg ~= ''
  local t = text('toast'); if t then t.text = msg or ''; t.alpha = has and 1 or 0 end
  setBackingAlpha('Toast Backing', has and 1 or 0)
  toastTimer = has and 3.0 or 0
end

function showCard(title, body)
  setPrompt(''); setSample('')
  cardOpen = true; self.cardOpen = true
  toastTimer = 0
  local tt0 = text('toast'); if tt0 then tt0.alpha = 0 end
  setBackingAlpha('Toast Backing', 0)
  local tt = text('endTitle'); if tt and title then tt.text = title end
  local b = text('endBody'); if b then b.text = body end
  if self.endPanel then self.endPanel:SetActive(true) end
  if self.crosshair then self.crosshair:SetActive(false) end
end

function hideCard()
  cardOpen = false; self.cardOpen = false
  if self.endPanel then self.endPanel:SetActive(false) end
  if self.crosshair then self.crosshair:SetActive(true) end
end

function showEnd(body, title)
  self.ended = true
  showCard(title, body)
end

function setFadeAlpha(a)
  if not self.fadePanel then return end
  local img = self.fadePanel:GetComponent('Image')
  if img then local c = img.color; img.color = Color(c.r, c.g, c.b, a) end
  local cap = text('fadeCaption'); if cap then cap.alpha = a end
end

function fadeOut(caption, seconds)
  if not self.fadePanel then return end
  self.fadePanel:SetActive(true)
  local cap = text('fadeCaption'); if cap then cap.text = caption or '' end
  fade = { from = 0, to = 1, t = 0, dur = seconds or 1.5 }
  setFadeAlpha(0)
end

function fadeIn(caption, seconds)
  if not self.fadePanel then return end
  self.fadePanel:SetActive(true)
  local cap = text('fadeCaption'); if cap then cap.text = caption or '' end
  fade = { from = 1, to = 0, t = 0, dur = seconds or 1.5, hold = 0.8 }
  setFadeAlpha(1)
end

function update()
  local dt = Time.deltaTime
  if toastTimer > 0 then
    toastTimer = toastTimer - dt
    local a = math.clamp(toastTimer / 0.8, 0, 1)
    local t = text('toast'); if t then t.alpha = a end
    setBackingAlpha('Toast Backing', a)
  end
  if fade then
    if fade.hold and fade.hold > 0 then fade.hold = fade.hold - dt; return end
    fade.t = math.min(1, fade.t + dt / fade.dur)
    setFadeAlpha(fade.from + (fade.to - fade.from) * fade.t)
    if fade.t >= 1 then
      if fade.to == 0 and self.fadePanel then self.fadePanel:SetActive(false) end
      fade = nil
    end
  end
end
