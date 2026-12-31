-- Mara's grafting fork. Tap one tine to a material to take a sample, carry it, then tap the
-- second tine to another material to graft them. At least one side must be living growth.
-- Also harvests Resin Blooms, seals the sluice gasket and the lift bladder with resin.
--
-- Per-frame cost is kept small: the view is probed at a fixed rate (and at once on a press),
-- Graftable lookups are cached per object, and HUD text is only rebuilt when it changes.
properties = {
  reach = { type = float, default = 2.4 },
  sightRange = { type = float, default = 9.0 },
  probeInterval = { type = float, default = 0.06 },   -- seconds between view probes
  sampleLife = { type = float, default = 20.0 },
  strandGrowTime = { type = float, default = 1.4 },
  cam = { type = GameObject },
  hud = { type = Hud },
  span = { type = GraftSpan },
  forkModel = { type = GameObject },
  sampleGlow = { type = GameObject },
  strandTemplate = { type = GameObject },
  witherTemplate = { type = GameObject },
  civicPermits = { type = bool, default = false },
  writRequired = { type = bool, default = false },
  tankCapacity = { type = int, default = 6 },     -- the graftwright's resin tank: resin is both coin and mana
  startResin = { type = int, default = 3 },      -- a fresh run from the crash starts with this much in the tank
  vitality = { type = Vitality }, -- Mara's vitality: health, hurt/healing feedback, fork light
  visuals = { type = ForkVisuals }, -- Mara's fork presentation (tines, cutting, yoke bead)
  sluice = { type = SluiceDrain },
  sfx = { type = Sfx },
  carryOver = { type = bool, default = false },
  lift = { type = ResinLift },
}

local KEY = '[Click / E]'
local PROBE_RADIUS = 0.15

-- Named constants (resin economy, healing, mass thresholds, Storage keys)
local COST = { GRAFT = 1, PRUNE = 1, SEVER = 1, TRACE = 1, DIVERT = 2, SEAL = 1, WRIT = 1 }
local HEAL = { POD_EAT = 40, DRAIN_PLANT = 35, DRAIN_LIVING = 25 }
local MASS = { LIGHT_MAX = 15, MEDIUM_MAX = 35 }
local TRACE_COOLDOWN_S = 1.5
local STORAGE = {
  RUN_ID = 'run.id',
  RESIN = 'fork.resin',
  RESIN_COUNT = 'fork.resinCount',
  DIVERT = 'fork.divert',
  PRUNE = 'fork.prune',
  TRACE = 'fork.trace',
  DRAIN = 'fork.drain',
  TANK_CAP = 'fork.tankCap',
  WRITS = 'fork.writs',
  CREW_PASS = 'calyx.crewPass',
  LAST_DISTRICT = 'last.district',
  WC_FLAGS = { 'wc.grove', 'wc.exposed', 'wc.wrecked', 'wc.watered', 'wc.gangway' },
  DRAIN_PREFIX = 'drained.r',
  TAKEN_PREFIX = 'taken.r',
}

local function markTaken(obj)
  local pp = obj.transform.position
  local runId = Storage.GetNumber(STORAGE.RUN_ID, 0)
  local key = STORAGE.TAKEN_PREFIX .. tostring(runId) .. '.' .. math.floor(pp.x * 4) .. '.' .. math.floor(pp.y * 4) .. '.' .. math.floor(pp.z * 4)
  Storage.SetNumber(key, 1)
end

local function cachedComponent(cache, obj, compName)
  local key = obj.entityId
  local c = cache[key]
  if c == nil then
    c = obj:GetComponent(compName) or false
    cache[key] = c
  end
  return c or nil
end

local camT, vis
local sample = nil            -- { id, g, point, age, shownSecs }
local strands = {}            -- growing vine strands: { t, a, b, obj }
local oozing = {}             -- resin seals swelling into place: { obj, t, sx, sy, sz }
local graftCache = {}         -- entityId -> Graftable component, or false
local interCache = {}         -- entityId -> Interactable component, or false
local divertCache = {}        -- entityId -> DivertTarget component, or false
local pruneCache = {}         -- entityId -> Pruneable component, or false
local sealCache = {}          -- entityId -> ResinSeal component, or false
local targetS = nil
local targetP = nil
local network = nil          -- this scene's TraceNetwork, if it has one
local traceCooldown = 0

local targetI = nil
local probeT = 0
local target, targetG, targetDist, targetPoint = nil, nil, 0, nil
local lastPrompt = nil

local function sfx(name, vol)
  if self.sfx then self.sfx.play(name, vol) end
end

local function functionsText()
  local s = 'Graft'
  if self.resinUnlocked then s = s .. ' + Resin' end
  if self.divertUnlocked then s = s .. ' + Divert' end
  if self.pruneUnlocked then s = s .. ' + Prune' end
  if self.traceUnlocked then s = s .. ' + Trace (T)' end
  return s
end

local function pushStatus()
  local word = (self.vitality and self.vitality.healthWord) or ''
  if self.hud then self.hud.setStatus(0, functionsText() .. '\nResin tank ' .. (self.resin or 0) .. '/' .. self.tankCapacity .. word) end
end

local function toast(msg)
  if self.hud then self.hud.showToast(msg) end
end

-- every verb draws on the resin tank
local function spend(n)
  if (self.resin or 0) < n then
    toast('The fork is dry - it needs ' .. n .. ' resin (tank ' .. (self.resin or 0) .. '/' .. self.tankCapacity .. ')')
    sfx('refuse')
    return false
  end
  self.resin = self.resin - n
  pushStatus()
  return true
end

-- send a trace pulse through the growth around Mara (costs 1 resin unless free)
local function tracePulse(free)
  if not network then return end
  if not free and not spend(COST.TRACE) then return end
  if vis then vis.triggerJab() end
  sfx('graft', 0.6); sfx('sample', 0.5)
  toast(network.pulse(go.transform.position))
  traceCooldown = TRACE_COOLDOWN_S
end

-- Thornwood: pay one raw resin for a pruning writ
function buyWrit()
  if not self.pruneUnlocked then
    toast('The clerk eyes your tines. "No shears on that fork - come back when you can actually cut briar."')
    sfx('refuse')
    return false
  end
  if (self.resin or 0) <= 0 then toast('The clerk wants raw resin. You have none.'); sfx('refuse'); return false end
  self.resin = self.resin - 1
  self.writs = (self.writs or 0) + 1
  Storage.SetNumber(STORAGE.RESIN_COUNT, self.resin)
  Storage.SetNumber(STORAGE.WRITS, self.writs)
  pushStatus()
  sfx('seal', 0.6)
  toast('Writ registered: one cut, by your name. (writs: ' .. self.writs .. ', raw resin: ' .. self.resin .. ')')
  return true
end

-- show a line on the HUD (notices, plaques)
function say(msg)
  toast(msg)
end

-- for saved checks: forget Divert
function lockDivert()
  self.divertUnlocked = false
  Storage.SetBool('fork.divert', false)
  pushStatus()
end

-- for saved checks: forget Trace, as on a fresh run from the crash
function lockTrace()
  self.traceUnlocked = false
  Storage.SetBool('fork.trace', false)
  pushStatus()
end

-- the listening root: tapping it teaches the fork to trace
function calibrateTrace()
  if not self.traceUnlocked then
    self.traceUnlocked = true
    Storage.SetBool('fork.trace', true)   -- earned for good: later districts know
    pushStatus()
  end
  tracePulse(true)
end

function start() self.rules = { civicPermits = self.civicPermits, writRequired = self.writRequired } -- district rules, snapshot from scene properties
  self.grafted = false
  self.sealed = false
  self.resin = 0
  self.resinHarvested = false
  self.resinUnlocked = false     -- the fork's Resin function, calibrated by sealing the gasket
  self.liftSealed = false
  self.divertUnlocked = false   -- the fork's Divert function, calibrated at the garden spring
  self.pruneUnlocked = false    -- the fork's Prune function, calibrated on the graftwright's shed creeper
  self.traceUnlocked = false    -- the fork's Trace function, calibrated at the listening root
  self.graftCount = 0
  self.graftStrain = 0
  self.holding = false
  if not self.carryOver then
    -- a new run from the crash: reset per-run unlocks, district flags, Wet Crown choices, and drained plants
    Storage.SetNumber(STORAGE.RUN_ID, Storage.GetNumber(STORAGE.RUN_ID, 0) + 1)
    Storage.SetBool(STORAGE.RESIN, false)
    Storage.SetNumber(STORAGE.RESIN_COUNT, self.startResin)
    Storage.SetBool(STORAGE.PRUNE, false)
    Storage.SetBool(STORAGE.DIVERT, false)
    Storage.SetBool(STORAGE.TRACE, false)
    Storage.SetBool(STORAGE.DRAIN, false)
    Storage.SetBool(STORAGE.CREW_PASS, false)
    Storage.SetString(STORAGE.LAST_DISTRICT, '')
    for _, k in ipairs(STORAGE.WC_FLAGS) do Storage.SetBool(k, false) end
    Storage.SetNumber(STORAGE.TANK_CAP, self.tankCapacity)
    Storage.SetNumber(STORAGE.WRITS, 0)
    self.writs = 0
    self.resin = self.startResin
  end
  if self.carryOver then
    self.resinUnlocked = Storage.GetBool(STORAGE.RESIN, false)
    self.resin = Storage.GetNumber(STORAGE.RESIN_COUNT, 0)
    self.divertUnlocked = Storage.GetBool(STORAGE.DIVERT, false)
    self.pruneUnlocked = Storage.GetBool(STORAGE.PRUNE, false)
    self.traceUnlocked = Storage.GetBool(STORAGE.TRACE, false)
    self.drainUnlocked = Storage.GetBool(STORAGE.DRAIN, false)
    self.writs = Storage.GetNumber(STORAGE.WRITS, 0)
    self.tankCapacity = math.max(self.tankCapacity, Storage.GetNumber(STORAGE.TANK_CAP, self.tankCapacity))
    self.resin = math.min(self.resin or 0, self.tankCapacity)
  end
  Physics.queriesHitTriggers = false
  if self.cam then camT = self.cam.transform end
  vis = self.visuals or go:GetComponent('ForkVisuals')
  if vis then
    vis.hideSample()
    vis.setResinVisible(self.resin > 0)
  end
  local net = go.Find('Trace Network')
  if net then network = net:GetComponent('TraceNetwork') end
  pushStatus()
  if self.hud then self.hud.setSample('') end
end

-- Component lookups, cached once per object via cachedComponent()
local function graftableOf(obj) return cachedComponent(graftCache, obj, 'Graftable') end
local function interOf(obj) return cachedComponent(interCache, obj, 'Interactable') end
local function divertOf(obj) return cachedComponent(divertCache, obj, 'DivertTarget') end
local function pruneOf(obj) return cachedComponent(pruneCache, obj, 'Pruneable') end

-- the old graftwright's tool roll in the wreck: the pruning tines
function refreshStatus()
  pushStatus()
end

-- blacking out spills a share of the tank; returns how much was lost
function spillResin(frac)
  local lost = math.floor((self.resin or 0) * frac + 0.5)
  if (self.resin or 0) > 0 and lost < 1 then lost = 1 end
  self.resin = math.max(0, (self.resin or 0) - lost)
  Storage.SetNumber(STORAGE.RESIN_COUNT, self.resin)
  pushStatus()
  return lost
end

-- for saved checks: fill the tank so a check can afford its verbs
function grantResin(n)
  self.tankCapacity = math.max(self.tankCapacity, n + 10)
  self.resin = n
  pushStatus()
end

-- a larger tank, found in the districts
function upgradeTank(n)
  self.tankCapacity = self.tankCapacity + n
  Storage.SetNumber('fork.tankCap', self.tankCapacity)
  pushStatus()
  sfx('seal', 0.7)
  toast('A bigger resin tank: it now holds ' .. self.tankCapacity .. '.')
end

-- for saved checks: forget Drain and reset drained plants for a clean check
function lockDrain()
  self.drainUnlocked = false
  Storage.SetBool('fork.drain', false)
  Storage.SetNumber('run.id', Storage.GetNumber('run.id', 0) + 1)
  drained = {}
  local sr = go.Find('Sap and Resin', true)
  if sr then
    local t = sr.transform
    for i = 0, t.childCount - 1 do
      local c = t:GetChild(i).gameObject
      if c and c.name == 'DrainPlant' then c:SetActive(true) end
    end
  end
end

-- Dead Head teaches drawing sap from living plants
function learnDrain()
  if self.drainUnlocked then return false end
  self.drainUnlocked = true
  Storage.SetBool('fork.drain', true)
  sfx('harvest', 0.8)
  toast('LEARNED: DRAIN. Set the tines in living growth and press F to draw its sap into you. What you drain browns for good.')
  return true
end

-- a second chance at Resin, for players who never set the opening's sluice gasket
function earnResin()
  if self.resinUnlocked then return false end
  self.resinUnlocked = true
  Storage.SetBool('fork.resin', true)
  self.resin = math.min(self.tankCapacity, (self.resin or 0) + 1)
  pushStatus()
  if vis then vis.triggerJab(); vis.triggerGlowPulse(0.5) end
  sfx('seal', 0.9); sfx('sample', 0.6)
  toast('Fork function learned: RESIN. The kit\'s notes show how to work raw resin into a split - one dab left in the pot. Resin Blooms grow where water pools.')
  return true
end

-- for saved checks: forget Resin, as for a player who took the graft route
function lockResin()
  self.resinUnlocked = false
  Storage.SetBool('fork.resin', false)
  self.resin = 0
  pushStatus()
end

function earnPrune()
  if self.pruneUnlocked then return false end
  self.pruneUnlocked = true
  Storage.SetBool('fork.prune', true)
  pushStatus()
  if vis then vis.triggerJab(); vis.triggerGlowPulse(0.6) end
  sfx('harvest', 1.0); sfx('graft', 0.8)
  toast('FORK FUNCTION EARNED: PRUNE.  Aim at a graft and press Q to sever it; tap stranglers at the collar to cut them.')
  return true
end

-- checkpoint/test hook: calibrate a function directly ('resin', 'divert', 'prune')
function unlock(fn)
  if fn == 'resin' then self.resinUnlocked = true end
  if fn == 'divert' then self.divertUnlocked = true end
  if fn == 'prune' then self.pruneUnlocked = true end
  if fn == 'trace' then self.traceUnlocked = true end
  pushStatus()
end

local function sealOf(obj) return cachedComponent(sealCache, obj, 'ResinSeal') end

-- carry the fork's functions into the next scene
function saveState()
  Storage.SetBool(STORAGE.RESIN, self.resinUnlocked == true)
  Storage.SetNumber(STORAGE.RESIN_COUNT, self.resin or 0)
  Storage.SetBool(STORAGE.DIVERT, self.divertUnlocked == true)
  Storage.SetBool(STORAGE.PRUNE, self.pruneUnlocked == true)
  Storage.SetBool(STORAGE.TRACE, self.traceUnlocked == true)
  Storage.SetBool(STORAGE.DRAIN, self.drainUnlocked == true)
  Storage.SetNumber(STORAGE.TANK_CAP, self.tankCapacity)
  Storage.SetNumber(STORAGE.WRITS, self.writs or 0)
end

-- the GraftSpan a tapped segment belongs to (slat -> segment -> span)
local function spanOf(obj)
  if obj == nil then return nil end
  local t = obj.transform
  for _ = 1, 4 do
    if t == nil then return nil end
    local s = t.gameObject:GetComponent('GraftSpan')
    if s then return s end
    t = t.parent
  end
  return nil
end

local function isLiving(g) return g.kind == 'vine' or g.kind == 'root' end

local function setResin(n)
  self.resin = n
  if vis then vis.setResinVisible(n > 0) end
  pushStatus()
end

local function dropSample(msg)
  sample = nil
  self.holding = false
  if vis then vis.hideSample() end
  if self.hud then self.hud.setSample('') end
  if msg then toast(msg) end
  lastPrompt = nil
end

-- why a pairing would fail, or nil if it can take
local function refusal(obj, g)
  if sample == nil then return nil end
  if sample.id == obj.entityId then return 'The second tine needs a different material' end
  if sample.g.kind == 'water' then
    local d = divertOf(obj)
    if not d then return 'Water needs somewhere to run: a dry bed or root channel' end
    if d.done then return 'That bed is already soaked' end
    if d.mode ~= 'calibrate' and not self.divertUnlocked then return 'The fork does not know how to lead water yet' end
    return nil
  end
  if g.kind == 'water' then return 'Lead water from its source: tap the water first' end
  if self.rules.civicPermits and not g.permit and not sample.g.permit then
    return 'Unpermitted graft - Firstbloom fuses only at stamped civic anchors'
  end
  if not isLiving(sample.g) and not isLiving(g) and sample.g.kind ~= 'loose' and g.kind ~= 'loose' then
    return sample.g.label .. ' and ' .. g.label .. ': two fixed structures - nothing living or loose to carry the graft'
  end
  return nil
end

local function ooze(name)
  local s = go.Find(name, true)
  if not s then return end
  local ls = s.transform.localScale
  s:SetActive(true)
  table.insert(oozing, { obj = s, t = 0, sx = ls.x, sy = ls.y, sz = ls.z })
end

local strandGrafts = {}   -- finished strand grafts between fixed things: { a, b, aObj, bObj, obj }
local function growStrand(a, b, aObj, bObj)
  if not self.strandTemplate then return end
  local s = go.Instantiate(self.strandTemplate)
  s:SetActive(true)
  table.insert(strands, { t = 0, a = a, b = b, obj = s })
  if aObj and bObj then table.insert(strandGrafts, { a = a, b = b, aObj = aObj, bObj = bObj, obj = s }) end
end

local function updateStrands(dt)
  for i = #strands, 1, -1 do
    local s = strands[i]
    s.t = math.min(1, s.t + dt / self.strandGrowTime)
    local dir = s.b - s.a
    local len = dir.magnitude
    if len > 0.01 then
      local grown = len * s.t
      local tip = s.a + dir.normalized * grown
      local tr = s.obj.transform
      tr.position = (s.a + tip) * 0.5
      tr:LookAt(tip)
      tr:Rotate(90, 0, 0)
      local w = 0.03 + 0.05 * s.t
      tr:SetLocalScale(w, math.max(0.01, grown * 0.5), w)
    end
    if s.t >= 1 then table.remove(strands, i) end
  end
end

local function updateOozing(dt)
  for i = #oozing, 1, -1 do
    local o = oozing[i]
    o.t = math.min(1, o.t + dt / 0.8)
    local k = 1 - (1 - o.t) * (1 - o.t)
    local wob = 1 + 0.12 * math.sin(o.t * 18) * (1 - o.t)
    o.obj.transform:SetLocalScale(o.sx * k * wob, o.sy * k, o.sz * k * wob)
    if o.t >= 1 then table.remove(oozing, i) end
  end
end

-- ---------------------------------------------------------------------------------------------
-- Physical grafts. A graft between two objects where at least one is a loose prop adds a real
-- SpringJoint on the prop: prop-to-prop pulls them together and keeps them joined (the heavy one
-- drags the light one); prop-to-structure/growth anchors the prop to the tapped point. Each graft
-- has a strand that follows the two tap points, thins and creaks under strain, and snaps (the joint
-- goes slack) when the load stays past its limit. Q cuts the grafts on whatever you aim at.
local bodyCache = {}
local propCache = {}
local function bodyOf(obj)
  local key = obj.entityId
  local b = bodyCache[key]
  if b == nil then
    b = obj:GetComponent('Rigidbody') or false
    if b and b.isKinematic then b = false end
    bodyCache[key] = b
  end
  return b or nil
end
local function propOf(obj) return cachedComponent(propCache, obj, 'LooseProp') end
local function weightWord(obj)
  local b = bodyOf(obj)
  if not b then return nil end
  if b.mass < MASS.LIGHT_MAX then return 'light' end
  if b.mass < MASS.MEDIUM_MAX then return 'medium' end
  return 'heavy'
end
local function nameOf(obj, g)
  local lbl = g.label or ''
  -- Collapse any pre-baked duplicate parenthetical tags like "(light) (light)"
  lbl = string.gsub(lbl, '%s*%((%a+)%)%s*%(%1%)', ' (%1)')
  local w = weightWord(obj)
  if w then
    local low = string.lower(lbl)
    if string.find(low, '%(' .. w .. '%)') or string.find(low, '%(light%)') or string.find(low, '%(medium%)') or string.find(low, '%(heavy%)') then
      return lbl
    end
    if string.find(low, '^' .. w .. '%s') or string.find(low, '%s' .. w .. '%s') or string.find(low, '%s' .. w .. '$') then
      return lbl
    end
    return lbl .. ' (' .. w .. ')'
  end
  return lbl
end

local physStrands = {} function isFused(a, b) if not a or not b then return false end local ia, ib = a.entityId, b.entityId for _, graft in ipairs(physStrands) do local ga, gb = graft.aObj.entityId, graft.bObj.entityId if (ga == ia and gb == ib) or (ga == ib and gb == ia) then return true end end return false end     -- one per fusion: { aObj, aLocal, bObj, bLocal, owner, ownerBody, other, otherBody, joint, vis, knot, t, gap, aProp, bProp, aReset, bReset }
local withers = {}         -- severed strands and knots: they recoil, brown and fall over about a second
local fuseCount = {}       -- entityId -> how many fusions this prop carries


local function wither(obj)
  if not obj or not go.IsAlive(obj) then return end
  local w = obj
  if self.witherTemplate then
    -- swap in a browned copy in the same place (never recolour the shared vine material)
    w = go.Instantiate(self.witherTemplate)
    w:SetActive(true)
    w.transform.position = obj.transform.position
    w.transform.rotation = obj.transform.rotation
    w.transform:SetLocalScale(obj.transform.localScale.x, obj.transform.localScale.y, obj.transform.localScale.z)
    obj:Destroy()
  end
  table.insert(withers, { obj = w, t = 0, s0 = w.transform.localScale })
end

local function updateWithers(dt)
  for i = #withers, 1, -1 do
    local w = withers[i]
    if not go.IsAlive(w.obj) then
      table.remove(withers, i)
    else
      w.t = w.t + dt
      local k = math.min(1, w.t / 1.0)
      local snap = k < 0.2 and (1 + 0.5 * k / 0.2) or (1.5 * (1 - (k - 0.2) / 0.8))
      local thin = math.max(0.05, 1 - 0.85 * k)
      w.obj.transform:SetLocalScale(w.s0.x * thin, w.s0.y * math.max(0.03, snap), w.s0.z * thin)
      w.obj.transform.position = w.obj.transform.position + Vector3(0, -3.0 * dt * k, 0)
      if k >= 1 then w.obj:Destroy(); table.remove(withers, i) end
    end
  end
end

local function release(s)
  -- the handle AddComponent returned does not stay readable, so remove the joint through the object
  if s.joint and not s.forming and not s.torn and go.IsAlive(s.owner) then s.owner:RemoveComponent('FixedJoint') end
  s.joint = nil
  if s.heldOther and s.otherBody then s.otherBody.isKinematic = false; s.heldOther = false end
  if s.ownerBody then
    if s.forming then s.ownerBody.isKinematic = false end
    s.ownerBody:WakeUp()
  end
  local key = s.owner.entityId
  fuseCount[key] = math.max(0, (fuseCount[key] or 1) - 1)
  for _, o in ipairs({ s.aObj, s.bObj }) do if go.IsAlive(o) then local g = graftableOf(o); if g then g.fusedCount = math.max(0, (g.fusedCount or 1) - 1) end end end
end

local function dropStrand(i, severed)
  local s = physStrands[i]
  release(s)
  if severed then
    wither(s.vis); wither(s.knot)
  else
    if s.vis and go.IsAlive(s.vis) then s.vis:Destroy() end
    if s.knot and go.IsAlive(s.knot) then s.knot:Destroy() end
  end
  table.remove(physStrands, i)
end

-- returns true when it made a physical fusion (otherwise the caller grows a cosmetic strand)
local function physicalGraft(aObj, aPoint, bObj, bPoint)
  local ra, rb2 = bodyOf(aObj), bodyOf(bObj)
  if not ra and not rb2 then return false end
  local s = { aObj = aObj, bObj = bObj, aLocal = aObj.transform:InverseTransformPoint(aPoint), bLocal = bObj.transform:InverseTransformPoint(bPoint), t = 0 }
  -- the prop that moves to meet the other is the 'owner'; it carries the joint
  if ra then s.owner, s.ownerBody, s.other, s.otherBody = aObj, ra, bObj, rb2
  else s.owner, s.ownerBody, s.other, s.otherBody = bObj, rb2, aObj, ra end
  s.ownerLocal = (s.owner == aObj) and s.aLocal or s.bLocal
  s.otherLocal = (s.owner == aObj) and s.bLocal or s.aLocal
  local key = s.owner.entityId
  -- a prop that is already part of an assembly stays put; a free one grows into the other
  -- (fusing to a fixed structure or growth happens where the prop sits, so it never sinks into it)
  s.moves = (fuseCount[key] or 0) == 0 and s.otherBody ~= nil
  fuseCount[key] = (fuseCount[key] or 0) + 1
  s.forming = true
  if s.moves then
    s.ownerBody.isKinematic = true
    -- hold the other prop still while the first grows into it, so it is not shoved away
    if s.otherBody and not s.otherBody.isKinematic then s.otherBody.isKinematic = true; s.heldOther = true end
  end
  if self.strandTemplate then s.vis = go.Instantiate(self.strandTemplate); s.vis:SetActive(true) end
  if self.strandTemplate then s.knot = go.Instantiate(self.strandTemplate); s.knot:SetActive(true); s.knot.transform:SetLocalScale(0.02, 0.02, 0.02) end
  s.aProp, s.bProp = propOf(aObj), propOf(bObj)
  -- mark both ends as fused, so their own scripts can tell (a GameObject cannot cross a script call)
  for _, o in ipairs({ aObj, bObj }) do local g = graftableOf(o); if g then g.fusedCount = (g.fusedCount or 0) + 1 end end
  s.aReset = s.aProp and s.aProp.resets or 0
  s.bReset = s.bProp and s.bProp.resets or 0
  table.insert(physStrands, s)
  return true
end

local function finishFusion(s)
  s.forming = false
  if s.moves then s.ownerBody.isKinematic = false end
  if s.heldOther then s.otherBody.isKinematic = false; s.heldOther = false end
  local j = s.owner:AddComponent('FixedJoint')
  if j then
    if s.otherBody then j.connectedBody = s.otherBody end
    j.enableCollision = false
    j.breakForce = 60000           -- only an extreme load tears a fusion; pushing, standing and dragging never do
    j.breakTorque = 60000
    s.joint = j
  end
  -- where the owner sits relative to what it fused to: if that drifts, the fusion has torn
  if s.otherBody then s.rel = s.other.transform:InverseTransformPoint(s.owner.transform.position)
  else s.rel = s.owner.transform.position end
  s.ownerBody:WakeUp()
end

local function graftsOn(obj)
  local n = 0
  for _, s in ipairs(physStrands) do if s.aObj == obj or s.bObj == obj then n = n + 1 end end
  for _, s in ipairs(strandGrafts) do if s.aObj == obj or s.bObj == obj then n = n + 1 end end
  return n
end

-- ===== Prune shear: the fork drives in, the tines close like shears, and the graft parts there =====
local shear = nil                      -- { t, cut, obj } while a cut is being made

local curls = {}                       -- the two cut ends, curling away from the cut, then withering

local function placeSeg(tr, a, b, w)
  local d = b - a
  local len = d.magnitude
  if len < 0.01 then return end
  tr.position = (a + b) * 0.5
  tr:LookAt(b)
  tr:Rotate(90, 0, 0)
  tr:SetLocalScale(w, len * 0.5, w)
end

-- a permanent gnarled scar knot at a severed end or attachment point
local function scarOn(obj, point, scale)
  if not self.witherTemplate then return nil end
  local sc = go.Instantiate(self.witherTemplate)
  sc:SetActive(true)
  sc.name = 'Prune Scar Knot'
  sc.transform.position = point
  local s = scale or 0.14
  sc.transform:SetLocalScale(s, s * 0.42, s)
  sc.transform:SetEulerAngles(14, 28, 12)
  if obj and go.IsAlive(obj) then sc.transform:SetParent(obj.transform, true) end
  return sc
end

-- one severed end: stays permanently in the world, springs back from the cut point, withers at the cut face, and keeps a permanent scar knot at the severed tip
local function curlHalf(base, tip, width, recoilAxis, recoilDeg, parentObj)
  local tpl = self.strandTemplate or self.witherTemplate
  if not tpl then return end
  local h = go.Instantiate(tpl)
  h:SetActive(true)
  h.name = 'Severed Vine End'
  local w = width or 0.08
  local dir = tip - base
  local axis = recoilAxis
  if not axis or axis.magnitude < 0.001 then
    axis = Vector3(-dir.z, 0.25, dir.x)
    if axis.magnitude < 0.001 then axis = Vector3(1, 0, 0) end
  end
  -- Withered browned cut face + permanent scar knot attached to the severed tip (moves with the recoiling end!)
  local cutFace = nil
  local tipKnot = nil
  if self.witherTemplate then
    cutFace = go.Instantiate(self.witherTemplate)
    cutFace:SetActive(true)
    cutFace.name = 'Withered Cut Face'
    placeSeg(cutFace.transform, base + dir * 0.72, tip, w * 1.12)

    tipKnot = go.Instantiate(self.witherTemplate)
    tipKnot:SetActive(true)
    tipKnot.name = 'Cut Scar Knot'
    tipKnot.transform.position = tip
    tipKnot.transform:SetLocalScale(w * 2.2, w * 1.15, w * 2.2)
  end
  placeSeg(h.transform, base, tip, w)
  table.insert(curls, {
    obj = h, cutFace = cutFace, tipKnot = tipKnot, parentObj = parentObj,
    base = base, dir = dir, axis = axis.normalized,
    targetAng = recoilDeg or 68, baseW = w, t = 0, dur = 0.58
  })
end

local function updateCurls(dt)
  for i = #curls, 1, -1 do
    local c = curls[i]
    if not go.IsAlive(c.obj) then
      table.remove(curls, i)
    else
      c.t = c.t + dt
      local k = math.min(1, c.t / c.dur)
      -- Crisp elastic spring recoil: snaps apart fast with a slight organic bounce, then settles permanently!
      local spring = 1 - (1 - k) * (1 - k) * (1 - k)
      local bounce = math.sin(k * math.pi) * (1 - k) * 0.22
      local ang = c.targetAng * (spring + bounce)
      local shrink = 1 - 0.30 * k
      local d = (Quaternion.AngleAxis(ang, c.axis) * c.dir) * shrink
      local newTip = c.base + d
      local w = c.baseW * (1 - 0.12 * k)
      placeSeg(c.obj.transform, c.base, c.base + d * 0.72, w)
      if c.cutFace and go.IsAlive(c.cutFace) then
        placeSeg(c.cutFace.transform, c.base + d * 0.58, newTip, w * 1.06)
      end
      if c.tipKnot and go.IsAlive(c.tipKnot) then
        c.tipKnot.transform.position = newTip
        c.tipKnot.transform.rotation = c.obj.transform.rotation
        local ks = c.baseW * (1.28 + 0.25 * spring)
        c.tipKnot.transform:SetLocalScale(ks, ks * 0.34, ks)
      end
      if k >= 1 then
        -- Permanent in the world: reparent to owner if movable, never destroy!
        if c.parentObj and go.IsAlive(c.parentObj) then
          c.obj.transform:SetParent(c.parentObj.transform, true)
          if c.cutFace and go.IsAlive(c.cutFace) then c.cutFace.transform:SetParent(c.parentObj.transform, true) end
          if c.tipKnot and go.IsAlive(c.tipKnot) then c.tipKnot.transform:SetParent(c.parentObj.transform, true) end
        end
        table.remove(curls, i)
      end
    end
  end
end

-- Project aim point onto segment pA->pB (clamped so both remaining ends stay real visible lengths)
local function splitPointOn(pA, pB, cutPoint)
  local ab = pB - pA
  local lenSq = ab.x * ab.x + ab.y * ab.y + ab.z * ab.z
  if lenSq < 0.0001 then return (pA + pB) * 0.5 end
  if not cutPoint then return (pA + pB) * 0.5 end
  local ap = cutPoint - pA
  local u = (ap.x * ab.x + ap.y * ab.y + ap.z * ab.z) / lenSq
  u = math.clamp(u, 0.22, 0.78)
  return pA + ab * u
end

local function partAt(pA, pB, aObj, bObj, cutPoint)
  local m = splitPointOn(pA, pB, cutPoint)
  local side = camT and camT.right or Vector3(1, 0, 0)
  local up = Vector3(0, 1, 0)
  if (pB - pA).magnitude < 0.3 then
    curlHalf(m - side * 0.26, m - side * 0.02, 0.075, up, -58, aObj)
    curlHalf(m + side * 0.26, m + side * 0.02, 0.075, up, 58, bObj)
  else
    curlHalf(pA, m, 0.075, up, -62, aObj)
    curlHalf(pB, m, 0.075, up, 62, bObj)
  end
  scarOn(aObj, pA, 0.16)
  scarOn(bObj, pB, 0.16)
end

-- Split a Pruneable curtain, seal, briar gate, or anchor vine right at the player's aim point!
local function splitPruneableAt(obj, cutPoint, viewRight)
  if not obj or not go.IsAlive(obj) then return end
  local tr = obj.transform
  local pos = tr.position
  local scl = tr.lossyScale or tr.localScale
  local right = tr.right
  local up = tr.up
  local fwd = tr.forward
  local halfW = math.max(0.45, math.min(1.35, scl.x * 0.48))
  local halfH = math.max(0.45, math.min(1.65, scl.y * 0.46))
  local aim = cutPoint or pos
  local rel = aim - pos
  local rx = math.clamp(rel.x * right.x + rel.y * right.y + rel.z * right.z, -halfW * 0.45, halfW * 0.45)
  local ry = math.clamp(rel.x * up.x + rel.y * up.y + rel.z * up.z, -halfH * 0.45, halfH * 0.45)
  local mid = pos + right * rx + up * ry

  if scl.x >= 1.2 then
    -- Spring severed vine ends UP & DOWN toward the left/right jambs in the plane of the opening (never swinging behind solid walls!),
    -- leaving a clear center passage with BOTH remaining ends, withered brown cut faces, and permanent scar knots clearly visible!
    -- Left ends spring sharply back against the left jamb (up/down), right ends spring sharply back against the right jamb — clearing the center walkway completely while both severed clusters stay permanently visible!
    local specs = {
      { dy =  halfH * 0.50, w = 0.082, degL =  72, degR = -72 },
      { dy =  0.05,         w = 0.095, degL = -78, degR =  78 },
      { dy = -halfH * 0.46, w = 0.080, degL = -70, degR =  70 },
    }
    for _, sp in ipairs(specs) do
      local baseL = pos - right * (halfW * 0.98) + up * sp.dy
      local baseR = pos + right * (halfW * 0.98) + up * sp.dy
      local tip = mid + up * (sp.dy * 0.32)
      local axisL = (fwd + up * 0.12).normalized
      local axisR = (fwd - up * 0.12).normalized
      curlHalf(baseL, tip, sp.w, axisL, sp.degL, nil)
      curlHalf(baseR, tip, sp.w, axisR, sp.degR, nil)
      scarOn(nil, baseL, 0.11)
      scarOn(nil, baseR, 0.11)
    end
  else
    local baseA = pos - up * halfH
    local baseB = pos + up * halfH
    local axis = viewRight or right
    curlHalf(baseA, mid, 0.095, axis, 68, nil)
    curlHalf(baseB, mid, 0.095, axis, -68, nil)
    scarOn(nil, baseA, 0.14)
    scarOn(nil, baseB, 0.14)
  end
end

local function doCut(obj, cutPoint)
  for i = #physStrands, 1, -1 do
    local s = physStrands[i]
    if s.aObj == obj or s.bObj == obj then
      local pA = s.aObj.transform:TransformPoint(s.aLocal)
      local pB = s.bObj.transform:TransformPoint(s.bLocal)
      release(s)
      if s.vis and go.IsAlive(s.vis) then s.vis:Destroy() end
      if s.knot and go.IsAlive(s.knot) then s.knot:Destroy() end
      partAt(pA, pB, s.aObj, s.bObj, cutPoint)
      table.remove(physStrands, i)
    end
  end
  for i = #strandGrafts, 1, -1 do
    local s = strandGrafts[i]
    if s.aObj == obj or s.bObj == obj then
      if go.IsAlive(s.obj) then s.obj:Destroy() end
      partAt(s.a, s.b, s.aObj, s.bObj, cutPoint)
      table.remove(strandGrafts, i)
    end
  end
end

local function startShear(obj, cutPoint)
  if shear or graftsOn(obj) == 0 then return end
  if not spend(1) then return end
  shear = { t = 0, cut = false, kind = 'graft', obj = obj, cutPoint = cutPoint }
end

local function startPruneShear(pruneComp, obj, cutPoint, msg)
  -- If a previous shear was still winding down (e.g. rapid consecutive prunes), finish its split immediately before starting this one
  if shear and not shear.cut then
    shear.cut = true
    if shear.kind == 'pruneable' then
      if shear.pruneComp then shear.pruneComp.finishSplit() end
      splitPruneableAt(shear.obj, shear.cutPoint, shear.viewRight)
    else
      doCut(shear.obj, shear.cutPoint)
    end
  end
  shear = {
    t = 0, cut = false, kind = 'pruneable',
    pruneComp = pruneComp, obj = obj, cutPoint = cutPoint,
    viewRight = camT and camT.right or Vector3(1, 0, 0),
    msg = msg
  }
end

local function updateShear(dt)
  if not shear then return end
  shear.t = shear.t + dt
  local t = shear.t
  local drive = t < 0.16 and (1 - (1 - t / 0.16) * (1 - t / 0.16)) or (t < 0.34 and 1 or math.max(0, 1 - (t - 0.34) / 0.18))
  local open = t < 0.16 and t / 0.16 or (t < 0.24 and 1 - (t - 0.16) / 0.08 or 0)
  local closed = t < 0.16 and 0 or (t < 0.24 and (t - 0.16) / 0.08 or (t < 0.34 and 1 or math.max(0, 1 - (t - 0.34) / 0.18)))
  if vis then vis.setShearPose(drive, open, closed) end
  local snapT = shear.kind == 'pruneable' and 0.18 or 0.24
  if not shear.cut and t >= snapT then
    shear.cut = true
    if shear.kind == 'pruneable' then
      if shear.pruneComp then shear.pruneComp.finishSplit() end
      splitPruneableAt(shear.obj, shear.cutPoint, shear.viewRight)
      sfx('harvest', 1.0); sfx('refuse', 0.3)
      if shear.msg and shear.msg ~= '' then toast(shear.msg) end
    else
      doCut(shear.obj, shear.cutPoint)
      sfx('harvest', 1.0); sfx('refuse', 0.35)
      toast('Snip - the tines close across the graft. It parts at the cut and leaves brown scars on both ends.')
    end
    lastPrompt = nil
  end
  if t >= 0.52 then
    if vis then vis.resetShearPose() end
    shear = nil
  end
end

local function updatePhysStrands(dt)
  for i = #physStrands, 1, -1 do
    local s = physStrands[i]
    local gone = not go.IsAlive(s.aObj) or not go.IsAlive(s.bObj)
      or (s.aProp and s.aProp.resets ~= s.aReset) or (s.bProp and s.bProp.resets ~= s.bReset)
    if gone then
      dropStrand(i, false)
    elseif not s.forming and s.rel and ((s.otherBody and s.other.transform:TransformPoint(s.rel) or s.rel) - s.owner.transform.position).magnitude > 0.3 then
      s.torn = true
      dropStrand(i, true)
      sfx('refuse', 0.9)
      toast('The fusion tears apart under the load')
    else
      local pOwner = s.owner.transform:TransformPoint(s.ownerLocal)
      local pOther = s.other.transform:TransformPoint(s.otherLocal)
      if s.forming then
        s.t = math.min(1, s.t + dt / self.strandGrowTime)
        if s.moves then
          -- grow the owner toward the other: close the gap between the two tap points
          local remaining = math.max(dt, (1 - s.t) * self.strandGrowTime)
          local step = (pOther - pOwner) * math.min(1, dt / remaining)
          local p = s.owner.transform.position
          s.ownerBody:MovePosition(p + step)
          s.owner.transform.position = p + step
          pOwner = pOwner + step
        end
        if s.t >= 1 then finishFusion(s) end
      end
      local k = s.forming and (1 - (1 - s.t) * (1 - s.t)) or 1
      if s.vis then
        local dir = pOther - pOwner
        local len = dir.magnitude
        local tr = s.vis.transform
        if len > 0.06 then
          s.vis:SetActive(true)
          tr.position = (pOwner + pOther) * 0.5
          tr:LookAt(pOther)
          tr:Rotate(90, 0, 0)
          local w = 0.03 + 0.06 * k
          tr:SetLocalScale(w, len * 0.5, w)
        elseif s.vis.activeSelf then
          s.vis:SetActive(false)
        end
      end
      if s.knot then
        local r = 0.06 + 0.12 * k
        s.knot.transform.position = pOwner
        s.knot.transform:SetLocalScale(r, r * 0.6, r)
      end
    end
  end
end

local function tap(obj, g, point)
  if vis then vis.triggerJab() end
  sfx('tap', 0.7)
  lastPrompt = nil
  if sample == nil then
    sample = { id = obj.entityId, obj = obj, g = g, point = point, age = 0, shownSecs = -1 }
    self.holding = true
    if vis then vis.showSample(g and g.kind or '') end
    sfx('sample')
    local hint = (g.nextHint and g.nextHint ~= '') and (' - ' .. g.nextHint) or ''
    toast('Sample taken: ' .. nameOf(obj, g) .. hint)
    return
  end
  local why = refusal(obj, g)
  if why then
    sfx('refuse')
    toast(why)
    return
  end
  if sample.g.kind == 'water' then
    local d = divertOf(obj)
    if d.mode ~= 'calibrate' and not spend(2) then return end
    local msg = d.divert()
    if d.mode == 'calibrate' and not self.divertUnlocked then self.divertUnlocked = true; pushStatus() end
    self.graftCount = self.graftCount + 1
    growStrand(sample.point, point)
    sfx('seal'); sfx('graft', 0.5)
    dropSample(msg)
    return
  end
  if not spend(1) then return end
  local a, b = sample.g, g
  self.graftCount = self.graftCount + 1
  -- the span knits to its anchors, and to any fixed structure it can reach: the walkway, a deck, a post
  local function anchors(g2, o2) return g2.role == 'spanAnchor' or (g2.role ~= 'spanEnd' and g2.kind ~= 'loose' and g2.kind ~= 'water' and not bodyOf(o2)) end
  if (a.role == 'spanEnd' and anchors(b, obj)) or (b.role == 'spanEnd' and anchors(a, sample.obj)) then
    self.grafted = true
    sfx('graft')
    local sp = (a.role == 'spanEnd' and spanOf(sample.obj)) or (b.role == 'spanEnd' and spanOf(obj)) or self.span
    if sp then sp.pullTaut() end
    dropSample('Graft takes - the span knits to the ' .. (a.role == 'spanEnd' and b.label or a.label) .. ' and pulls taut')
  else
    local physical = physicalGraft(sample.obj, sample.point, obj, point)
    if not physical then growStrand(sample.point, point, sample.obj, obj) end
    sfx('graft', 0.7)
    local how = ''
    if physical then how = (bodyOf(sample.obj) and bodyOf(obj)) and ' - they fuse into one piece' or ' - it fuses fast' end
    dropSample('Grafted ' .. nameOf(sample.obj, a) .. ' to ' .. nameOf(obj, b) .. how)
  end
end

-- a span that is already knit taut is finished: it is walked, not grafted again
local function spanDone(obj, g)
  if g.role ~= 'spanEnd' then return false end
  local sp = spanOf(obj)
  return sp ~= nil and sp.taut == true
end

local function reachFor(g) return self.reach + ((g and g.reachBonus) or 0) end

local function graftPrompt(obj, g, dist)
  if spanDone(obj, g) then return 'The span is knit and holds - walk across' end
  local name = nameOf(obj, g)
  local cut = (self.pruneUnlocked and graftsOn(obj) > 0) and '     [Q] sever graft' or ''
  if dist > reachFor(g) then return 'Get closer to tap the ' .. name .. cut end
  if sample == nil then return KEY .. '  Tap tine: take a sample of the ' .. name .. cut end
  local why = refusal(obj, g)
  if why then return why end
  if sample.g.kind == 'water' then return KEY .. '  Tap second tine: lead the ' .. sample.g.label .. ' into the ' .. g.label end
  return KEY .. '  Tap second tine: graft ' .. nameOf(sample.obj, sample.g) .. ' to ' .. name .. cut
end

local function otherPrompt(name, dist)
  if dist > self.reach then return nil end
  if name == 'ResinBloom' then return KEY .. '  Harvest Resin Bloom' .. (self.drainUnlocked and '     [F] Drain it (health, no resin)' or '') end
  if name == 'ResinPod' then return KEY .. '  Eat the resin pod (health)     [F] Store it in your tank' end
  if name == 'DrainPlant' then return self.drainUnlocked and '[F]  Drain its sap (health)' or 'A sap plant - it pulses under the tines, but you do not know how to draw from it' end
  if name == 'SluiceGasket' then
    if self.sealed then return 'Gasket sealed - the sluice is draining' end
    if self.resin > 0 then return KEY .. '  Tap tines: work raw resin into the split gasket' end
    return 'Split sluice gasket - leaking. It needs a sealant.'
  end
  if name == 'LiftLeak' then
    if self.liftSealed then return 'Lift bladder sealed - the lift is running' end
    if not self.resinUnlocked then return 'Split lift bladder - leaking. The fork does not know how to set resin.' end
    if self.resin <= 0 then return 'Split lift bladder - you have no raw resin left' end
    return KEY .. '  Tap tines: set resin into the lift bladder'
  end
  return nil
end

local drained = {}
local function witherStub(obj, at, parentIt)
  if not self.witherTemplate then return end
  local w = go.Instantiate(self.witherTemplate)
  w:SetActive(true)
  w.name = 'Drained Stub'
  w.transform.position = at
  w.transform:SetLocalScale(0.22, 0.12, 0.22)
  if parentIt then w.transform:SetParent(obj.transform, true) end
end

-- F on growth: store a pod, or drain living sap for health
local function useF(obj, g, point)
  local n = obj.name
  if n == 'ResinPod' then
    if (self.resin or 0) >= self.tankCapacity then sfx('refuse'); toast('Your resin tank is full - eat the pod instead, or leave it.'); return end
    markTaken(obj)
    obj:SetActive(false)
    self.resin = self.resin + 1
    Storage.SetNumber(STORAGE.RESIN_COUNT, self.resin)
    pushStatus(); sfx('harvest')
    toast('Pod stored: +1 resin in the tank (' .. self.resin .. '/' .. self.tankCapacity .. ').')
    return
  end
  local living = n == 'DrainPlant' or n == 'ResinBloom' or (g and isLiving(g))
  if not living then return end
  if not self.drainUnlocked then sfx('refuse'); toast('The sap moves under the tines, but you do not know how to draw it.'); return end
  local pp = obj.transform.position
  local runId = Storage.GetNumber(STORAGE.RUN_ID, 0)
  local key = STORAGE.DRAIN_PREFIX .. tostring(runId) .. '.' .. math.floor(pp.x * 4) .. '.' .. math.floor(pp.y * 4) .. '.' .. math.floor(pp.z * 4)
  if drained[key] or Storage.GetNumber(key, 0) == 1 then sfx('refuse'); toast('Already drained - there is nothing left in it.'); return end
  drained[key] = true
  Storage.SetNumber(key, 1)   -- drained for good this run, even after leaving and coming back
  if self.vitality then self.vitality.heal(n == 'DrainPlant' and HEAL.DRAIN_PLANT or HEAL.DRAIN_LIVING) end
  sfx('wither', 0.8); if vis then vis.triggerJab() end
  if n == 'DrainPlant' or n == 'ResinBloom' then
    witherStub(obj, obj.transform.position, false)
    obj:SetActive(false)
    toast(n == 'ResinBloom' and 'You draw the bloom dry. Health returns - and it will never give resin now.' or 'You draw the sap. Warmth comes back; the plant browns and shrivels for good.')
  else
    witherStub(obj, point or obj.transform.position, true)
    toast('You draw sap from the living ' .. (g.label or 'growth') .. '. It browns where the tines bit, for good.')
  end
end

local function actOther(obj)
  local n = obj.name
  lastPrompt = nil
  if n == 'ResinPod' then
    markTaken(obj)
    obj:SetActive(false)
    if self.vitality then self.vitality.heal(HEAL.POD_EAT) end
    sfx('harvest', 0.7); if vis then vis.triggerJab() end
    toast('You eat the pod. Sweet, sticky - your breath steadies. (No resin stored.)')
    return
  end
  if n == 'ResinBloom' then
    if vis then vis.triggerJab() end
    if (self.resin or 0) >= self.tankCapacity then
      sfx('refuse')
      toast('Your resin tank is full (' .. self.tankCapacity .. '/' .. self.tankCapacity .. ') - the bloom would only spill. Leave it for later.')
      return
    end
    markTaken(obj)
    obj:SetActive(false)
    self.resinHarvested = true
    sfx('harvest')
    local got = math.min(2, self.tankCapacity - self.resin)
    setResin(self.resin + got)
    Storage.SetNumber(STORAGE.RESIN_COUNT, self.resin)
    if self.resinUnlocked then toast('Raw resin collected (' .. self.resin .. ' carried) - set it into a crack or a split lashing')
    else toast('Raw resin collected - the fork is not calibrated to set it yet') end
  elseif n == 'SluiceGasket' then
    if self.sealed or self.resin <= 0 then return end
    if vis then vis.triggerJab() end
    self.sealed = true
    self.resinUnlocked = true
    obj.transform:SetLocalScale(1.05, 0.14, 1.05)
    ooze('Gasket Resin Seal')
    sfx('seal')
    if self.sluice then self.sluice.drain() end
    setResin(self.resin - 1)
    toast('Resin calibrated: the fork can now seal leaks. The passage begins to drain')
  elseif n == 'LiftLeak' then
    if vis then vis.triggerJab() end
    if self.liftSealed then return end
    if not self.resinUnlocked or self.resin <= 0 then
      sfx('refuse')
      toast(self.resinUnlocked and 'No raw resin left' or 'The fork does not know how to set resin yet')
      return
    end
    self.liftSealed = true
    sfx('seal')
    ooze('Lift Resin Seal')
    if self.lift then self.lift.power() end
    setResin(self.resin - 1)
    toast('Resin sets: the bladder fills and the lift creaks into motion')
  end
end

-- what the fork points at: nearest hit that is not Mara's own capsule (the camera sits inside it)
local function probe()
  lastPrompt = nil   -- re-send the prompt each probe, so it returns after a card closes
  target, targetG, targetI, targetP, targetS, targetPoint = nil, nil, nil, nil, nil, nil
  local best = nil
  local me = go.entityId
  -- solid colliders only: trigger zones (the mast's arrival zone, flood volumes) are invisible
  Physics.queriesHitTriggers = false
  for _, h in ipairs(Physics.SphereCastAll(camT.position, PROBE_RADIUS, camT.forward, self.sightRange)) do
    local c = h.collider
    if c and c.gameObject.entityId ~= me and (best == nil or h.distance < best.distance) then best = h end
  end
  -- then graftable triggers (water surfaces Mara can wade into) that are nearer than the solid hit
  Physics.queriesHitTriggers = true
  for _, h in ipairs(Physics.SphereCastAll(camT.position, PROBE_RADIUS, camT.forward, self.sightRange)) do
    local c = h.collider
    if c and h.distance > 0.001 and (best == nil or h.distance < best.distance - 0.001) and graftableOf(c.gameObject) then best = h end
  end
  Physics.queriesHitTriggers = false
  if best then
    target = best.collider.gameObject
    targetG = graftableOf(target)
    if not targetG then
      targetP = pruneOf(target)
      if not targetP then targetS = sealOf(target) end
      if not targetP and not targetS then targetI = interOf(target) end
    end
    targetDist = best.distance
    targetPoint = best.point
  end
  self.aimName = target and target.name or ''
  self.aimDist = target and targetDist or 0
end

local function setPrompt(text)
  if text ~= lastPrompt then
    lastPrompt = text
    if self.hud then self.hud.setPrompt(text) end
  end
end

function update()
  if not camT then return end
  if self.hud and self.hud.ended then
    if vis and sample then vis.hideSample() end
    return
  end
  local dt = Time.deltaTime

  -- carried sample fades
  if sample ~= nil then
    sample.age = sample.age + dt
    local left = self.sampleLife - sample.age
    if left <= 0 then
      sfx('wither')
      dropSample('The ' .. sample.g.label .. ' sample withered')
    else
      local secs = math.ceil(left)
      if secs ~= sample.shownSecs then
        sample.shownSecs = secs
        if self.hud then self.hud.setSample('Carrying sample: ' .. sample.g.label .. '  (' .. secs .. 's)') end
      end
      if vis then vis.updateSampleScale(left / self.sampleLife) end
    end
  end

  if traceCooldown > 0 then traceCooldown = traceCooldown - dt end
  if self.traceUnlocked and traceCooldown <= 0 and Input.GetKeyDown('t') then tracePulse() end
  if #strands > 0 then updateStrands(dt) end
  if #physStrands > 0 then updatePhysStrands(dt) end
  self.fusions = #physStrands
  if #withers > 0 then updateWithers(dt) end
  if #oozing > 0 then updateOozing(dt) end

  -- probe the view at a fixed rate, and at once on a press so a tap never acts on a stale target
  local pressed = (Input.GetMouseButtonDown(0) and Input.touchCount == 0) or Input.GetKeyDown('e')
  probeT = probeT - dt
  if pressed or probeT <= 0 then
    probeT = self.probeInterval
    probe()
  end

  if self.pruneUnlocked and target and Input.GetKeyDown('q') and (#physStrands + #strandGrafts) > 0 then startShear(target, targetPoint) end
  if target and Input.GetKeyDown('f') and targetDist <= self.reach then useF(target, targetG, targetPoint) end
  updateShear(dt)
  if #curls > 0 then updateCurls(dt) end

  local text = ''
  if target then
    if targetG then
      text = graftPrompt(target, targetG, targetDist)
      if pressed and spanDone(target, targetG) then
        -- finished span: nothing to tap
      elseif pressed then
        if targetDist <= reachFor(targetG) then tap(target, targetG, targetPoint)
        else sfx('refuse', 0.5); toast('Too far - the tines have to touch the ' .. nameOf(target, targetG) .. '. Get closer.') end
      end
    elseif targetS then
      if not targetS.done and targetDist <= targetS.reach then
        if not self.resinUnlocked then
          text = targetS.label .. ' - it needs a sealant the fork does not know how to set'
        elseif (self.resin or 0) <= 0 then
          text = targetS.label .. ' - you have no raw resin. Resin Blooms grow where water pools.'
        else
          text = KEY .. '  Tap tines: set raw resin into the ' .. targetS.label
          if pressed then
            if vis then vis.triggerJab() end
            local msg = targetS.seal()
            setResin(self.resin - 1)
            sfx('seal')
            toast(msg)
            lastPrompt = nil
          end
        end
      end
    elseif targetP then
      if not targetP.done and targetDist <= targetP.reach then
        if self.rules.writRequired and targetP.mode ~= 'calibrate' and self.pruneUnlocked and (self.writs or 0) <= 0 then
          text = targetP.label .. ' - no writ. The Briar Court registers every cut (Writ Desk: 1 raw resin)'
          if pressed then sfx('refuse'); toast('No writ, no cut. The Briar Court sells pruning writs for raw resin.') end
        elseif targetP.mode == 'calibrate' or self.pruneUnlocked then
          text = KEY .. '  Tap tines: prune the ' .. targetP.label .. ' at its collar' .. (self.rules.writRequired and ('   (writs: ' .. (self.writs or 0) .. ')') or '')
          if pressed and (targetP.mode == 'calibrate' or self.rules.writRequired or spend(1)) then   -- a Thornwood writ already paid for the cut
            if self.rules.writRequired then self.writs = (self.writs or 0) - 1; Storage.SetNumber(STORAGE.WRITS, self.writs) end
            local msg = targetP.prune()
            if targetP.mode == 'calibrate' then
              if self.pruneUnlocked then msg = 'The tines bite through the creeper at its collar. The old shed stands open.'
              else self.pruneUnlocked = true; Storage.SetBool(STORAGE.PRUNE, true); pushStatus() end
            end
            startPruneShear(targetP, target, targetPoint, msg)
            lastPrompt = nil
          end
        else
          text = targetP.label .. ' - the fork cannot cut living growth yet'
          if pressed then sfx('refuse'); toast('The fork cannot cut living growth yet') end
        end
      end
    elseif targetI then
      if targetDist <= targetI.reach then
        text = targetI.getPrompt() or ''
        if pressed and text ~= '' then targetI.use(); lastPrompt = nil end
      end
    else
      local p = otherPrompt(target.name, targetDist)
      if p then
        text = p
        if pressed then actOther(target) end
      end
    end
  end
  setPrompt(text)
  -- a tap that lands on nothing the fork can use still answers, so it never feels ignored
  if pressed and text == '' and not (targetG or targetS or targetP or targetI) and not (self.hud and self.hud.cardOpen) then
    sfx('refuse', 0.35)
    if sample then toast('Nothing for the second tine there - touch it to the walkway, a post or something living')
    else toast('Nothing there the fork can graft') end
  end
end