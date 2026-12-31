-- A material the grafting fork can tap.
-- kind: vine / root (living growth), loose (a physics prop bound with living vine lashings),
-- or timber / clay / stone (fixed structure). Two fixed structures cannot graft; anything else can.
-- role: '' for an ordinary material; 'spanEnd' / 'spanAnchor' pair up to pull a GraftSpan taut.
properties = {
  kind = { type = string, default = 'vine' },
  label = { type = string, default = 'growth' },
  role = { type = string, default = '' },
  nextHint = { type = string, default = '' },
  reachBonus = { type = float, default = 0.0 },
  permit = { type = bool, default = false },     -- a stamped civic anchor (Firstbloom)   -- extra fork reach for things that hang just out of arm's length   -- shown after sampling this: what to tap next
}

function start()
  self.living = (self.kind == 'vine' or self.kind == 'root')
  self.loose = (self.kind == 'loose')
end
