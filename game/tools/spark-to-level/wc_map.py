import json, math, re
import numpy as np
o=json.load(open('wetcrown.json'))
P=math.pi
def find(n,k=0): return [x for x in o if x['name']==n][k]
def tp(n,k=0): return [round(v,3) for v in find(n,k)['three']['t']]
sp=find('Grove Span'); q=sp['world']['q']; t=sp['world']['t']
def qrot(q,v):
    x,y,z,w=q; u=np.array([x,y,z]); v=np.array(v,float); return v+2*np.cross(u,np.cross(u,v)+w*v)
L=1.33*8; e=qrot(q,[0,0,-L]); end=[float(t[0]+e[0]), float(t[1]+e[1]), float(-(t[2]+e[2]))]; root=[t[0],t[1],-t[2]]
level={"id":"wet-crown","name":"Wet Crown","objective":"Find the Wet Crown's public board","objectiveDetail":"Your brother's ward is up in the canopy terraces.",
 "objectiveDone":"The monsoon breaks","objectiveDoneDetail":"The old market bridge leads into the Strangler Ward, or take the cable back to Calyx.",
 "spawn":{"pos":[0,12.05,40.5],"yaw":0},"entries":{"start":{"pos":[0,12.05,40.5],"yaw":0},"center":{"pos":[0,12.05,40.5],"yaw":0},"strangler-ward":{"pos":[1.5,18.05,-25],"yaw":P}},
 "fallLimitY":-12,"sky":{"fog":0x2c4650,"density":0.011},"hinges":[],"dressVines":False,"sun":[0xf2efe2,1.7],"hemi":[0x8fb4c0,0x2a2014,1.35],
 "lifts":[{"id":"crew","platform":"wc-crew-lift","bottomY":11.8,"topY":27.8,"travel":5,"waitTop":4,"waitBottom":4},
          {"id":"root","platform":"wc-root-lift","bottomY":11.8,"topY":23.8,"travel":4.5,"waitTop":4,"waitBottom":3}]}
A=lambda act,name: {"use":"act","act":act,"name":name,"tags":["nograft"]}
txt=lambda n: re.search(r'Text ~(.*?) Director',find(n)['rest']).group(1).strip()
pieces={
 "Board Panel":dict(id="wc-board",**A("board","Public board")),
 "Winch Frame":dict(id="wc-winch-frame",**A("winch","Pruning winch")),
 "Winch Drum":dict(id="wc-winch-drum",**A("winch","Pruning winch")),
 "Crew Toolbox":dict(id="wc-toolbox",**A("pass","Crew toolbox")),
 "Wet Crown Brace (lower)":dict(id="wc-brace-lower",**A("cut","Brace")),
 "Wet Crown Brace (upper)":dict(id="wc-brace-upper",**A("cut","Brace")),
 "Planning Table":dict(id="wc-plan-table",**A("plan","Planning table")),
 "Turning Plan":dict(id="wc-plan",**A("plan","Turning plan")),
 "Consent Ledger":dict(id="wc-ledger",**A("ledger","Consent records")),
 "Crew Lift":{"id":"wc-crew-lift","name":"Crew lift","body":"kinematic","use":"act","act":"lift","tags":["nograft","deck"]},
 "Crew Lift Gate Control":dict(id="wc-lift-gate",**A("lift","Crew lift gate")),
 "Root Knob":dict(id="wc-listening-root",**A("listen","Listening root")),
 "Root Lift Pad":{"id":"wc-root-lift","name":"Root lift","body":"kinematic","tags":["nograft","deck"]},
 "Split Root Bladder":{"id":"wc-root-bladder","name":"Split root bladder","use":"seal","tags":["nograft"],"seal":{"flag":"wcRootLift","lift":"root","message":"Resin closes the split. The bladder swells with sap and the hidden root lift starts to climb."}},
 "Split Gangway Lashing":{"id":"wc-lashing","name":"Split gangway lashing","use":"seal","tags":["nograft"],"seal":{"flag":"wcMended","reveal":["wc-mended-plank"],"message":"Resin sets into the split lashing. The old gangway plank swings back into place."}},
 "Mended Plank":{"id":"wc-mended-plank","hidden":True},
 "Resin Pot":{"id":"wc-resin-kit","name":"Graftwright's resin kit","use":"learn","tags":["nograft"],"learn":{"verb":"resin","prompt":"Open the graftwright's resin kit","message":"A pot of raw resin and a setting spatula. The fork can set resin now: seal splits and leaks (1 resin)."}},
 "Garden Spring":{"id":"wc-spring","name":"Garden spring","use":"water-source","teaches":"divert","tags":["nograft","water"]},
 "Dry Planter Bed":{"id":"wc-planter","name":"Dry planter bed","use":"dry-bed","tags":["nograft"],"divert":{"from":"wc-spring","flag":"wcPlanter","calibrate":True,"message":"Divert calibrated: the water follows the tines into the bed. The fork can now lead water."}},
 "Lower Ward Shelter Line":{"id":"wc-shelter-line","name":"Lower Ward shelter line","use":"dry-bed","tags":["nograft"],"divert":{"from":"wc-spring","flag":"wcShelter","excludes":"wcTrough","message":"Water runs down to the Lower Ward shelters. The families there will have clean water through the storm."}},
 "Renewal Crew Trough":{"id":"wc-trough","name":"Renewal crew trough","use":"dry-bed","tags":["nograft"],"divert":{"from":"wc-spring","flag":"wcTrough","excludes":"wcShelter","message":"Water runs to the renewal crew trough. The crew garden greens; the Lower Ward line stays dry."}},
 "Cistern Overflow":{"id":"wc-cistern","name":"Cistern overflow","use":"water-source","tags":["nograft","water"]},
 "Wet Crown Root Bed":{"id":"wc-root-bed","name":"Wet Crown root bed","use":"dry-bed","tags":["nograft"],"divert":{"from":"wc-cistern","flag":"wcWatered","message":"Cistern water soaks the root bed. The supports drink - and downstream, the Lower Ward's service lane floods."}},
 "Shed Strangler":{"id":"wc-shed-strangler","name":"Strangler creeper","tags":["prunable","living","invisible-mesh"],"teaches":"prune","owns":True},
 "Gangway Anchor Vine":{"id":"wc-gangway-anchor","name":"Crew gangway anchor","tags":["prunable","living"],"storyFlag":"wcGangway","holds":["wc-gangway-deck"]},
 "Gangway Deck":{"id":"wc-gangway-deck"},
 "Market Bridge Stranglers":{"id":"wc-market-stranglers","name":"Strangler curtain","tags":["prunable","living","invisible-mesh"],"owns":True},
 "Old Graft Vine":{"id":"wc-old-vine","name":"Old graft vine"},
 "Walkway Post":{"id":"wc-walkway-post","name":"Walkway post"},
 "Wet Crown Trunk":{"id":"wc-trunk","name":"Wet Crown trunk"},
 "Cable to Calyx Sign":{"id":"wc-cable-sign","name":"Cable sign","use":"read","text":txt('Cable to Calyx Sign'),"tags":["nograft"]},
 "Basin Water":{"id":"wc-basin","texture":"water","tint":0x1f5560,"body":"none"},
}
for n,use,tag in [("ResinPod","pod","pod"),("DrainPlant","",""),("ResinBloom","resin-bloom","bloom")]:
    for i in range(1,len([x for x in o if x['name']==n])+1):
        d={"id":f"wc-{n.lower()}-{i}"}
        if use: d.update(use=use, tags=["nograft",tag,"invisible-mesh"], name={"pod":"Resin pod","resin-bloom":"Resin Bloom"}[use])
        else: d.update(name="Sap plant", tags=["sap","living","invisible-mesh"])
        pieces[f"{n}#{i}"]=d
extra=[
 {"id":"wc-grove-span","name":"Hanging span","shape":"box","pos":tp("Slat",7),"size":[1.5,0.3,1.3],"body":"static","tags":["living","invisible-mesh"],
  "nextHint":"now climb to the hidden walkway and tap the old graft vine or the walkway post","swing":{"root":[round(v,3) for v in root],"end":[round(v,3) for v in end],"anchors":["wc-old-vine","wc-walkway-post"],"length":round(L,2),"thickness":0.16,"axis":"z","chain":"Grove Span"},"storyFlag":"wcGrove"},
 {"id":"exit-center","name":"Calyx","shape":"box","pos":[0,13.0,43.4],"size":[2.4,2.6,1.6],"body":"none","tags":["invisible"],"exit":{"to":"center","entry":"gate-wet-crown"}},
 {"id":"exit-strangler-ward","name":"The Strangler Ward","shape":"box","pos":[-3.1,19.0,-29.3],"size":[3.2,2.6,3.2],"body":"none","tags":["invisible"],"exit":{"to":"strangler-ward","entry":"center"}},
]
cols=[0x3b4652,0x2f4a3a,0x6a4a2a,0x26302a,0x5a3a2a,0x4a3b2a,0x5a4a36,0x2f3a2c]
tells={"renewal-officer":{"wc.wrecked":"Someone wrecked the pruning winch. The schedule does not care. Neither do I.","wc.gangwayCut":"Our gangway cut at the collar. That is graftwright work. There has not been one of those here in years.","wc.exposed":"The Turning is delayed while the council reviews. Delayed. Not cancelled."},
 "pruning-crew":{"wc.wrecked":"Who did this? Fine. The supports stay up - this time. We will be back with another winch.","wc.gangwayCut":"The gangway is gone? Then the new winch waits for the dry season. Somebody in this ward knows what they are doing."},
 "lower-ward-resident":{"wc.watered":"The lane is under water. We are carrying the little ones up first, then whatever floats."},
 "passer-by":{"wc.groveOpen":"Families are crossing to the old grove. Nobody asked the council. Nobody had to.","wc.exposed":"Every signature in the same hand. Half the terrace has been up to read it."}}
k=0
for x in o:
    r=x['rest']; m1=re.search(r'Speaker ~(.*?) Height',r)
    if not m1 or 'Security' in x['name'] or 'Refugee' in x['name']: continue
    spk=m1.group(1).strip(); line=re.search(r' Line ~(.*?) Arrival Line',r).group(1).strip()
    sid=re.sub(r'[^a-z]+','-',spk.lower()).strip('-')
    tt=x['three']['t']; feet=float(re.search(r'Height ~([\d.]+)',r).group(1))
    lines={"default":line}
    if sid in tells: lines["ifFlag"]=tells[sid]
    rid="resident-"+sid
    while any(e['id']==rid for e in extra): rid+="-2"
    extra.append({"id":rid,"name":spk,"shape":"box","pos":[round(tt[0],2),round(feet+1.33,2),round(tt[2],2)],"size":[0.5,1.8,0.4],"body":"static","tags":["resident","nograft"],"use":"talk","lines":lines,"color":cols[k%8]})
    k+=1
import os
if os.path.exists('wc_extra_pieces.json'): extra += json.load(open('wc_extra_pieces.json'))
m={"export":"wetCrown","level":level,"pieces":pieces,"extra":extra,"chainSpan":{"Grove Span":"wc-grove-span"},
   "skipNames":["Template","Security","Refugee","Posted Evidence","Winch Smoke"],"skipRoots":["Mara","UI Canvas","Storm"],"skipExact":[],"hangFromScript":False,"lanterns":[],"restyle":{}}
json.dump(m,open('wetcrown.map.json','w'),indent=1)
print(k,'residents', 'grove end', [round(v,2) for v in end])
