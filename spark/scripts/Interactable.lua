-- Something Mara can use or examine with the fork's tap. Its prompt and action belong to the
-- director that owns the scene's story state.
properties = {
  actionId = { type = string, default = '' },
  reach = { type = float, default = 3.0 },
  director = { type = WetCrownDirector },
  district = { type = StranglerWardDirector },
  fork = { type = GraftingFork },
  spent = { type = GameObject },       -- resin kit: the resin in the pot, scraped down when the kit is used
  spentShow = { type = GameObject },
  text = { type = string, default = '' },          -- 'note': what the notice says
  ending = { type = ArchiveEnding },               -- 'archive' / 'window': the archive's record   -- resin kit: the smear on the spatula, shown once it has been used      -- for things that teach the fork directly (actionId 'toolRoll')
}

local function tankKey()
  return 'tank.r' .. tostring(Storage.GetNumber('run.id', 0)) .. '.' .. tostring(go.entityId)
end

local function tankUsed()
  return self.used == true or Storage.GetNumber(tankKey(), 0) == 1
end

function getPrompt()
  if self.director then return self.director.promptFor(self.actionId) end
  if self.district then return self.district.promptFor(self.actionId) end
  if self.fork and self.actionId == 'toolRoll' then
    if self.fork.pruneUnlocked then return "Old graftwright's tool roll - you already took the pruning tines" end
    return "[Click / E]  Unroll the old graftwright's tool roll"
  end
  if self.actionId == 'note' and self.fork then return '[Click / E]  Read it' end
  if self.actionId == 'tank' and self.fork then return tankUsed() and 'An empty tank rack' or '[Click / E]  Take the larger resin tank' end
  if self.actionId == 'drainLearn' and self.fork then return self.fork.drainUnlocked and 'The withered ring - you know how they lived now' or '[Click / E]  Study the withered ring and the dead header\'s tools' end
  if self.actionId == 'writ' and self.fork then
    if not self.fork.pruneUnlocked then return '[Click / E]  Writ Ledger - your fork has no pruning tines yet' end
    return '[Click / E]  Pay 1 raw resin for a pruning writ (you have ' .. (self.fork.resin or 0) .. ')'
  end
  if self.actionId == 'listen' and self.fork and not self.director then
    if self.fork.traceUnlocked then return '[Click / E]  Listen through the stump again (or press T anywhere)' end
    return '[Click / E]  Set a tine to the listening stump'
  end
  if self.ending and self.actionId == 'archive' then return '[Click / E]  Open the Turning ledgers' end
  if self.fork and self.actionId == 'resinKit' then
    if self.fork.resinUnlocked then return "A graftwright's resin pot - you already know how to set resin" end
    return "[Click / E]  Study the graftwright's resin kit"
  end
  return ''
end

function use()
  if self.director then self.director.act(self.actionId) end
  if self.district then self.district.act(self.actionId) end
  if self.fork and self.actionId == 'toolRoll' then self.fork.earnPrune() end
  if self.actionId == 'note' and self.fork then self.fork.say(self.text) end
  if self.actionId == 'writ' and self.fork then self.fork.buyWrit() end
  if self.actionId == 'tank' and self.fork and not tankUsed() then
    self.used = true
    Storage.SetNumber(tankKey(), 1)
    self.fork.upgradeTank(2)
  end
  if self.actionId == 'drainLearn' and self.fork then self.fork.learnDrain() end
  if self.actionId == 'listen' and self.fork and not self.director then
    local first = not self.fork.traceUnlocked
    self.fork.calibrateTrace()
    if first then self.fork.say('FORK FUNCTION EARNED: TRACE. The stump still hums with every strand they cut. Press T to read the ghost strands around you.') end
  end
  if self.ending and self.actionId == 'archive' then self.ending.read() end
  if self.fork and self.actionId == 'resinKit' and self.fork.earnResin() then
    -- the last dab is gone: only a scraped streak at the rim, and resin on the spatula
    if self.spent then
      local t = self.spent.transform
      t:SetLocalScale(t.localScale.x * 0.3, t.localScale.y, t.localScale.z * 0.18)
      t.localPosition = t.localPosition + Vector3(0.07, 0, 0.05)
    end
    if self.spentShow then self.spentShow:SetActive(true) end
  end
end
