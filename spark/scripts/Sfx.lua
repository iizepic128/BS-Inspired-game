-- One place for Mara's sounds. Others call self.sfx.play('graft').
-- A clip left empty plays nothing, so the game runs before every sound is chosen.
properties = {
  tap = { type = AudioClip },
  sample = { type = AudioClip },
  graft = { type = AudioClip },
  refuse = { type = AudioClip },
  wither = { type = AudioClip },
  harvest = { type = AudioClip },
  seal = { type = AudioClip },
  thunder = { type = AudioClip },
}

local src

function start()
  src = go.GetComponent('AudioSource')
  if src then src.spatialBlend = 0; src.playOnAwake = false end
end

function play(name, volume)
  local clip = self[name]
  if clip and src then src:PlayOneShot(clip, volume or 1) end
end
