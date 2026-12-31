-- The Strangler Ward: a market district Calyx let the strangler vines take after its Turning.
-- Goal: reach the ward ledger house. Routes: prune the stair curtain and the sealed front door;
-- the crew causeway (a crew pass from the Wet Crown, or a guard drawn off by the signal mirror);
-- or drain the flooded cistern walk with Divert. Optional: free the weaver, clear the signal mirror,
-- cut the survey bridge. The archive's records end the slice.
properties = {
  hud = { type = Hud },
  player = { type = FirstPersonController },
  playerObject = { type = GameObject },
  sfx = { type = Sfx },
  causewayGate = { type = GameObject },
  guard = { type = Resident },
  guardObject = { type = GameObject },
  weaver = { type = Resident },
  mirrorBeam = { type = GameObject },
  trenchMinX = { type = float, default = -13.2 },
  trenchMaxX = { type = float, default = -9.8 },
  trenchMinZ = { type = float, default = -3.0 },
  trenchMaxZ = { type = float, default = 21.0 },
  replayScene = { type = string, default = 'Scene' },
}

local KEY = '[Click / E]  '
local playerT
local endedAt = -1

local WC_KEYS = {
  GROVE = 'wc.grove',
  EXPOSED = 'wc.exposed',
  WRECKED = 'wc.wrecked',
  WATERED = 'wc.watered',
  GANGWAY = 'wc.gangway',
  CREW_PASS = 'calyx.crewPass',
}

local function sfx(n, v) if self.sfx then self.sfx.play(n, v) end end
local function toast(m) if self.hud then self.hud.showToast(m) end end

local function refresh()
  if not self.hud then return end
  local opt = {}
  table.insert(opt, (self.weaverFreed and '[x] ' or '[ ] ') .. 'free the weaver')
  table.insert(opt, (self.mirrorCleared and '[x] ' or '[ ] ') .. 'clear the signal mirror')
  table.insert(opt, (self.surveyCut and '[x] ' or '[ ] ') .. 'cut the survey bridge')
  self.hud.setObjective('Reach the Ward Ledger House', 'Optional: ' .. table.concat(opt, '   '))
end

function start()
  self.hasPass = Storage.GetBool(WC_KEYS.CREW_PASS, false)
  self.stairCleared = false
  self.doorCleared = false
  self.gateOpen = false
  self.cisternDrained = false
  self.weaverFreed = false
  self.mirrorCleared = false
  self.surveyCut = false
  self.done = false
  if self.playerObject then playerT = self.playerObject.transform end
  if self.mirrorBeam then self.mirrorBeam:SetActive(false) end
  if self.hud then self.hud.fadeIn('The Strangler Ward', 2.0) end
  refresh()
end

local function openGate(msg)
  if self.gateOpen then return end
  self.gateOpen = true
  if self.causewayGate then self.causewayGate:SetActive(false) end
  sfx('seal')
  toast(msg)
end

function pruned(id)
  if id == 'stair' then
    self.stairCleared = true
    toast('The strangler curtain drops away from the market stair')
  elseif id == 'door' then
    self.doorCleared = true
    toast('The root seal parts. The archive\'s front door stands open for the first time in years')
  elseif id == 'weaver' then
    self.weaverFreed = true
    if self.weaver then self.weaver.say('They flooded the cistern walk so nobody would use the archive\'s west door. Water goes where it is led - you know that.') end
    toast('The creeper falls from the weaver\'s door')
    refresh()
  elseif id == 'mirror' then
    self.mirrorCleared = true
    if self.mirrorBeam then self.mirrorBeam:SetActive(true) end
    if self.guard then self.guard.say('A signal? From the dead market? Somebody is up to something out there.') end
    if self.guardObject then
      local p = self.guardObject.transform.position
      self.guardObject.transform.position = Vector3(p.x - 6, p.y, p.z - 9)
    end
    openGate('The mirror flares across the square. The causeway guard leaves his post to look')
    refresh()
  elseif id == 'survey' then
    self.surveyCut = true
    toast('The survey bridge drops into the gorge. No one marks this ward "spent" this season')
    refresh()
  end
end

function diverted()
  if self.cisternDrained then return end
  self.cisternDrained = true
  toast('The cistern walk drains into the root channel. The way to the archive\'s west door is open')
end

function promptFor(id)
  if self.done then return '' end
  if id == 'gate' then
    if self.gateOpen then return '' end
    if self.hasPass then return KEY .. 'Show the crew pass at the causeway gate' end
    return 'Causeway gate - crew pass holders only. The guard watches the square.'
  elseif id == 'records' then
    return KEY .. 'Read the Wet Crown records'
  elseif id == 'note' then
    return 'Chalk: "Cut stranglers at the collar, not the leaves. The archive kept our names."'
  end
  return ''
end

local function finish()
  self.done = true
  endedAt = Time.time
  if self.player then self.player.frozen = true end
  local lines = { 'The Wet Crown file was drafted two Turnings ago. The consent list was printed before the notice went up - your brother\'s signature traced from his ration ledger.' }
  if self.weaverFreed then table.insert(lines, 'The weaver\'s family is on the next list. So is the rest of this market.') end
  if self.mirrorCleared then table.insert(lines, 'Your signal drew half the ward to the archive steps. They saw you come out with the file.') end
  if self.surveyCut then table.insert(lines, 'Without the survey, the Strangler Ward cannot be marked spent this season.') end
  local wc = {}
  if Storage.GetBool(WC_KEYS.GROVE, false) then table.insert(wc, 'families in the grove') end
  if Storage.GetBool(WC_KEYS.EXPOSED, false) then table.insert(wc, 'proof on the board') end
  if Storage.GetBool(WC_KEYS.WRECKED, false) then table.insert(wc, 'a wrecked winch') end
  if Storage.GetBool(WC_KEYS.WATERED, false) then table.insert(wc, 'a flooded lane') end
  if Storage.GetBool(WC_KEYS.GANGWAY, false) then table.insert(wc, 'a cut gangway') end
  if #wc > 0 then table.insert(lines, 'Behind you in the Wet Crown: ' .. table.concat(wc, ', ') .. '.') end
  local body = table.concat(lines, '\n\n') .. '\n\n<color=#FFB84D>Press R to replay from the crash</color>'
  if self.hud then self.hud.showEnd(body, 'THE TURNING ARCHIVE') end
end

function act(id)
  if self.done then return end
  if id == 'gate' then
    if self.gateOpen then return end
    if self.hasPass then openGate('The guard squints at the pass and waves you through')
    else sfx('refuse'); toast('No pass. The guard keeps his eyes on the square') end
  elseif id == 'records' then
    finish()
  end
end

function update()
  if self.done then
    if Time.time - endedAt > 1.0 and Input.GetKeyDown('r') then SceneManager.LoadScene(self.replayScene) end
    return
  end
  -- the flooded cistern walk is too deep until it is drained
  if playerT and not self.cisternDrained then
    local p = playerT.position
    if p.x > self.trenchMinX and p.x < self.trenchMaxX and p.z > self.trenchMinZ and p.z < self.trenchMaxZ and p.y < 11.2 then
      if self.player then self.player.teleport(-8.2, 12.05, -1.5, -90, 10) end
      toast('The flooded cistern walk is too deep - the current shoves you back')
    end
  end
end
