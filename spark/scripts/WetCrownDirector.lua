-- The Wet Crown slice: after the renewal notice, get the ward through the monsoon.
-- Approaches (combinable): reopen the old grove path by graft, expose the pre-cut brace with the
-- forged consent records from the planning platform, or wreck the crew's pruning winch.
-- Waiting out the monsoon at the board ends the slice with the local consequences of what Mara did.
properties = {
  hud = { type = Hud },
  player = { type = FirstPersonController },
  crewLift = { type = ResinLift },
  groveSpan = { type = GraftSpan },
  winchDrum = { type = GameObject },
  winchSmoke = { type = GameObject },
  postedEvidence = { type = GameObject },
  security = { type = GameObject },
  refugees = { type = GameObject },
  sfx = { type = Sfx },
  ledgerObject = { type = GameObject },
  fork = { type = GraftingFork },
  officer = { type = Resident },
  crew = { type = Resident },
  dockMender = { type = Resident },
  lowerWalker = { type = Resident },
  passerBy = { type = Resident },
  replayScene = { type = string, default = 'Scene' },
}

local KEY = '[Click / E]  '
local endedAt = -1

function start()
  self.active = false
  self.hasPass = false
  self.liftCalled = false
  self.readPlan = false
  self.hasLedger = false
  self.sawCut = false
  self.groveOpen = false
  self.exposed = false
  self.wrecked = false
  self.watered = false
  self.gangwayCut = false
  self.done = false
  for _, g in ipairs({ self.winchSmoke, self.postedEvidence, self.security, self.refugees }) do
    if g then g:SetActive(false) end
  end
end

local function sfx(n, v) if self.sfx then self.sfx.play(n, v) end end
local function toast(m) if self.hud then self.hud.showToast(m) end end

-- residents answer what Mara changed, the next time she walks past them
local function tell(who, line) if who then who.say(line) end end

local function choicesMade()
  local n = 0
  if self.groveOpen then n = n + 1 end
  if self.exposed then n = n + 1 end
  if self.wrecked then n = n + 1 end
  if self.watered then n = n + 1 end
  if self.gangwayCut then n = n + 1 end
  return n
end

local WC_KEYS = {
  GROVE = 'wc.grove',
  EXPOSED = 'wc.exposed',
  WRECKED = 'wc.wrecked',
  WATERED = 'wc.watered',
  GANGWAY = 'wc.gangway',
  CREW_PASS = 'calyx.crewPass',
}

local function saveChoices()
  Storage.SetBool(WC_KEYS.GROVE, self.groveOpen == true)
  Storage.SetBool(WC_KEYS.EXPOSED, self.exposed == true)
  Storage.SetBool(WC_KEYS.WRECKED, self.wrecked == true)
  Storage.SetBool(WC_KEYS.WATERED, self.watered == true)
  Storage.SetBool(WC_KEYS.GANGWAY, self.gangwayCut == true)
  Storage.SetBool(WC_KEYS.CREW_PASS, self.hasPass == true)
end

local function refresh()
  saveChoices()
  if not self.hud or not self.active then return end
  if choicesMade() == 0 then
    self.hud.setObjective('Get the Wet Crown through the monsoon',
      'Old graft marks, a cut brace, the crew lift, the pruning winch - choose how.')
  else
    local done = {}
    if self.groveOpen then table.insert(done, 'grove path open') end
    if self.exposed then table.insert(done, 'cut exposed') end
    if self.wrecked then table.insert(done, 'winch wrecked') end
    if self.watered then table.insert(done, 'root bed soaked') end
    if self.gangwayCut then table.insert(done, 'gangway cut') end
    self.hud.setObjective('Get the Wet Crown through the monsoon',
      table.concat(done, ', ') .. '. Wait out the storm at the board, or keep going.')
  end
end

function begin()
  self.active = true
  refresh()
end

function promptFor(id)
  if id == 'listen' then
    if self.fork and self.fork.traceUnlocked then return KEY .. 'Listen through the root again (or press T anywhere)' end
    return 'Listening root - it hums, but the fork cannot read it yet (the Fallen Petal stump teaches Trace)'
  end
  if not self.active or self.done then return '' end
  if id == 'pass' then
    return self.hasPass and 'Crew toolbox - you have taken a lift pass' or KEY .. 'Take a crew satchel and lift pass'
  elseif id == 'lift' then
    if self.liftCalled then return 'Crew lift running - ride it up to the planning platform' end
    if self.hasPass then return KEY .. 'Show the crew pass: start the crew lift' end
    return 'Crew lift to the planning platform - locked. Crew pass required.'
  elseif id == 'plan' then
    return self.readPlan and 'Turning plan: release the Wet Crown bridges after the consent date' or KEY .. 'Read the Turning plan'
  elseif id == 'ledger' then
    return self.hasLedger and '' or KEY .. 'Take the consent records'
  elseif id == 'cut' then
    return self.sawCut and 'Saw-cut brace - the cut is painted over in crew grey' or KEY .. 'Examine the brace'
  elseif id == 'winch' then
    return self.wrecked and 'The pruning winch is wrecked' or KEY .. 'Wreck the pruning winch'
  elseif id == 'board' then
    if not self.exposed and self.sawCut and self.hasLedger then return KEY .. 'Post the cut brace and the forged consent records' end
    if choicesMade() > 0 then return KEY .. 'Wait out the monsoon' end
    if self.sawCut or self.hasLedger then return 'To expose the Turning you need both: the cut brace and the consent records' end
    return "The renewal notice. Your brother's name, in someone else's hand."
  end
  return ''
end

local function finish()
  self.done = true
  endedAt = Time.time
  if self.player then self.player.frozen = true end
  local lines = {}
  if self.groveOpen then
    table.insert(lines, 'Families carried what they could across your graft to the stable grove. They left on their own terms - by a route no official map shows.')
  end
  if self.exposed then
    table.insert(lines, 'The cut brace and the forged consent list hang on the public board. The Turning is delayed. Renewal security now walks the Wet Crown.')
  end
  if self.wrecked then
    table.insert(lines, 'Without the winch, the supports hold through the storm. Homes stand - but the planned evacuation is gone too, and the crew will be back.')
  end
  if self.gangwayCut then
    table.insert(lines, 'With the crew gangway cut, no replacement winch reaches the Wet Crown tonight - and the ward\'s shortest way to the station went into the gorge with it.')
  end
  if self.watered then
    table.insert(lines, 'Cistern water soaks the root bed. The Wet Crown\'s supports swell and hold - and the Lower Ward\'s service lane floods, so the families who sleep there are the first to move.')
  end
  if #lines == 0 then table.insert(lines, 'The monsoon breaks over a ward that was told it chose to leave.') end
  local body = table.concat(lines, '\n\n') .. '\n\n<i>Calyx remembers what you changed.</i>\n<color=#FFB84D>E: go on - the old market bridge off the north-east terrace leads into the Strangler Ward, or take the cable at the station back to Calyx.   R: replay from the crash</color>'
  saveChoices()
  if self.hud then self.hud.showCard('THE MONSOON BREAKS', body) end
end

-- called by a Pruneable in the ward
function pruned(id)
  if id == 'gangway' and not self.gangwayCut then
    self.gangwayCut = true
    tell(self.crew, 'The gangway is gone? Then the new winch waits for the dry season. Somebody in this ward knows what they are doing.')
    tell(self.officer, 'Our gangway cut at the collar. That is graftwright work. There has not been one of those here in years.')
    refresh()
  end
end

-- called by the root bed's DivertTarget when the fork leads cistern water into it
function diverted()
  if self.watered then return end
  self.watered = true
  tell(self.dockMender, 'The lane is under water. We are carrying the little ones up first, then whatever floats.')
  tell(self.lowerWalker, 'Told you. Wet Crown keeps its supports, and we keep the water. Same as every Turning.')
  refresh()
end

function act(id)
  if id == 'listen' then
    if self.fork then
      if self.fork.traceUnlocked then self.fork.calibrateTrace()
      else toast('The root hums through the tines, but the fork cannot read it yet. In the Fallen Petal they say a stump still remembers every cut strand.') end
    end
    return
  end
  if not self.active or self.done then return end
  if id == 'pass' and not self.hasPass then
    self.hasPass = true
    saveChoices()
    sfx('sample')
    toast('Crew satchel and lift pass - no one checks faces in this rain')
  elseif id == 'lift' then
    if self.liftCalled then return end
    if not self.hasPass then sfx('refuse'); toast('The lift gate wants a crew pass'); return end
    self.liftCalled = true
    sfx('seal')
    if self.crewLift then self.crewLift.power() end
    toast('The gate reads the pass. The crew lift clanks into motion')
  elseif id == 'plan' and not self.readPlan then
    self.readPlan = true
    toast('The plan was drawn up months ago: bridges released the day after the "consent" date')
  elseif id == 'ledger' and not self.hasLedger then
    self.hasLedger = true
    if self.ledgerObject then self.ledgerObject:SetActive(false) end
    sfx('harvest')
    toast('Consent records: every Wet Crown signature in the same hand')
  elseif id == 'cut' and not self.sawCut then
    self.sawCut = true
    toast('A clean saw cut, painted over in crew grey. The ward was made unsafe before anyone was asked')
  elseif id == 'winch' and not self.wrecked then
    self.wrecked = true
    sfx('refuse', 1)
    if self.winchDrum then self.winchDrum.transform:Rotate(25, 0, 15) end
    if self.winchSmoke then self.winchSmoke:SetActive(true) end
    toast('The winch drum cracks off its frame. The supports will stay up - for now')
    tell(self.crew, 'Who did this? Fine. The supports stay up - this time. We will be back with another winch.')
    tell(self.officer, 'Someone wrecked the pruning winch. The schedule does not care. Neither do I.')
    refresh()
  elseif id == 'board' then
    if not self.exposed and self.sawCut and self.hasLedger then
      self.exposed = true
      sfx('graft')
      if self.postedEvidence then self.postedEvidence:SetActive(true) end
      if self.security then self.security:SetActive(true) end
      toast('The proof goes up beside the notice. A crowd gathers - and so does security')
      tell(self.officer, 'The Turning is delayed while the council reviews. Delayed. Not cancelled.')
      tell(self.passerBy, 'Every signature in the same hand. Half the terrace has been up to read it.')
      refresh()
    elseif choicesMade() > 0 then
      finish()
    end
  end
end

function update()
  if self.done then
    if endedAt > 0 and Time.time - endedAt > 1.0 then
      if Input.GetKeyDown('r') then SceneManager.LoadScene(self.replayScene) end
      if Input.GetKeyDown('e') then
        endedAt = -1
        if self.hud then self.hud.hideCard(); self.hud.setObjective('Into the Strangler Ward', 'Take the old market bridge off the north-east terrace. Stranglers seal its far end.') end
        if self.player then self.player.frozen = false end
      end
    end
    return
  end
  if self.active and not self.groveOpen and self.groveSpan and self.groveSpan.taut then
    self.groveOpen = true
    if self.refugees then self.refugees:SetActive(true) end
    toast('The old grove path holds. Word moves along the terraces faster than you do')
    tell(self.passerBy, 'Families are crossing to the old grove. Nobody asked the council. Nobody had to.')
    refresh()
  end
end
