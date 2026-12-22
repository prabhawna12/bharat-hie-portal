import pandas as pd, json, re, numpy as np
D=['Ahilyanagar (Ahmednagar)','Akola','Amravati','Chhatrapati Sambhajinagar (Aurangabad)','Beed','Bhandara','Buldhana','Chandrapur','Dhule','Gadchiroli','Gondia','Hingoli','Jalgaon','Jalna','Kolhapur','Latur','Mumbai','Mumbai Suburban','Nagpur','Nanded','Nandurbar','Nashik','Dharashiv (Osmanabad)','Palghar','Parbhani','Pune','Raigad','Ratnagiri','Sangli','Satara','Sindhudurg','Solapur','Thane','Wardha','Washim','Yavatmal']
AL={'ahmednagar':0,'ahilyanagar':0,'ahmadnagar':0,'akola':1,'amravati':2,'aurangabad':3,'chhatrapati sambhajinagar':3,'chh sambhajinagar':3,'beed':4,'bid':4,'bhandara':5,'buldhana':6,'buldana':6,'chandrapur':7,'dhule':8,'gadchiroli':9,'gondia':10,'gondiya':10,'hingoli':11,'jalgaon':12,'jalna':13,'kolhapur':14,'latur':15,'mumbai suburban':17,'mumbai city':16,'mumbai':16,'brihan mumbai':16,'nagpur':18,'nanded':19,'nandurbar':20,'nashik':21,'osmanabad':22,'dharashiv':22,'palghar':23,'parbhani':24,'pune':25,'raigad':26,'raigarh':26,'ratnagiri':27,'sangli':28,'satara':29,'sindhudurg':30,'solapur':31,'thane':32,'wardha':33,'washim':34,'yavatmal':35}
keys=sorted(AL,key=len,reverse=True)
def tidy(s):
  s=re.sub(r'\s+',' ',str(s)).strip(' ,')
  return s.title() if s.isupper() or s.islower() else s
# ---- reference points for nearest-district fallback
g=pd.read_csv('/tmp/gh/AushadhiNet/data/raw/facilities/geocode_health_centre.csv',dtype=str,encoding='latin1')
g=g[g['State Name'].str.contains('MAHARASHTRA',case=False,na=False)].copy()
g['d']=g['District Name'].str.lower().map(AL)
g=g.dropna(subset=['d','Latitude','Longitude']); g['la']=pd.to_numeric(g.Latitude,errors='coerce'); g['lo']=pd.to_numeric(g.Longitude,errors='coerce')
g=g[(g.la>15.5)&(g.la<22.2)&(g.lo>72.5)&(g.lo<81)]
ref=g[['la','lo']].values; refd=g['d'].astype(int).values
def nearest(la,lo):
  i=np.argmin((ref[:,0]-la)**2+(ref[:,1]-lo)**2); return int(refd[i])
TYPES=[('phc','Primary Health Centre'),('sc','Sub Centre'),('hwc','Ayushman Arogya Mandir (HWC)'),('chc','Community Health Centre / Rural Hospital'),('hosp','Hospital'),('mc','Medical College'),
 ('clinic','Clinic / Dispensary'),('dental','Dental'),('lab','Diagnostic Laboratory'),('img','Imaging Centre'),('dial','Dialysis Centre'),('pharm','Pharmacy'),('ayush','AYUSH'),('physio','Physiotherapy'),('blood','Blood Bank'),('cath','Cath Lab')]
TI={k:i for i,(k,_) in enumerate(TYPES)}
def tmap(t):
  t=str(t)
  if t=='Primary Health Centre':return 'phc'
  if t=='Sub Centre':return 'sc'
  if t.startswith('Health and Wellness'):return 'hwc'
  if t=='Community Health Centre':return 'chc'
  if t=='Hospital':return 'hosp'
  if t=='Medical College':return 'mc'
  if t.startswith('Clinic'):return 'clinic'
  if t.startswith('Dental'):return 'dental'
  if t=='Diagnostic Laboratory':return 'lab'
  if t=='Imaging Center':return 'img'
  if t=='Dialysis Center':return 'dial'
  if t=='Pharmacy':return 'pharm'
  if t.startswith(('Ayurveda','Homeopathy','Unani','Siddha','Sowa')):return 'ayush'
  if t.startswith('Physio'):return 'physio'
  if t=='Blood Bank':return 'blood'
  if t=='Cath Laboratory':return 'cath'
n=pd.read_csv('/tmp/gh/nha-healthcare-dashboard/data/NHA_Master_deduplicated.csv',dtype=str,encoding='latin1')
n=n[n['Address'].str.contains('Maharashtra',case=False,na=False)]
OW={'Government':0,'Private':1,'Public-Private-Partnership':2}
rows=[];miss=0
for r in n.itertuples(index=False):
  a=str(r.Address); m=re.search(r'^(.*),\s*Maharashtra\s*-\s*(\d{6})?',a,re.I)
  head=m.group(1) if m else a; pin=(m.group(2) if m else '') or ''
  segs=[s.strip() for s in head.split(',')]; last=segs[-1] if segs else ''
  d=None;tal=''
  ll=last.lower()
  for k in keys:
    if ll.endswith(' '+k) or ll==k: d=AL[k]; tal=last[:len(last)-len(k)].strip(); break
  try: la=round(float(r.Latitude),5); lo=round(float(r.Longitude),5)
  except: la=lo=None
  if la is not None and not(15.5<la<22.2 and 72.5<lo<81): la=lo=None
  if d is None:
    if la is None: miss+=1; continue
    d=nearest(la,lo)
  addr=', '.join(segs[:-1]) if len(segs)>1 else ''
  addr=tidy(addr)[:110]
  t=tmap(r._6)
  if t is None: continue
  rows.append([tidy(r.Name)[:90],TI[t],d,tidy(tal)[:40],addr,pin,la,lo,OW.get(r.Ownership,1),1 if r._10=='Yes' else 0,1 if str(r._13).lower()=='yes' else 0,''])
print('facilities',len(rows),'skipped',miss)
# ---- NABL labs (phones)
L=json.load(open('/tmp/gh/nabl-data/labs.json')); L=L['labs'] if isinstance(L,dict) else L
labs=[]
for l in L:
  if 'maharashtra' not in str(l.get('state','')).lower(): continue
  city=str(l.get('city') or ''); d=None; cl=city.lower().strip()
  for k in keys:
    if k in cl: d=AL[k];break
  addr=str(l.get('address') or '')
  if d is None:
    al=addr.lower()
    for k in keys:
      if re.search(r'\b'+re.escape(k)+r'\b',al): d=AL[k];break
  pin=str(l.get('pincode') or '').split('.')[0]
  land=str(l.get('landline') or '').strip(); mob=str(l.get('contactMobile') or '').strip()
  ph=land if re.sub(r'\D','',land) else (mob if re.sub(r'\D','',mob) else '')
  labs.append([tidy(l['name'])[:90],d if d is not None else -1,tidy(city),tidy(addr)[:110],pin,ph,l.get('certNo') or '',l.get('expiryDate') or '',[re.sub('&amp;','&',x) for x in (l.get('disciplines') or [])][:5]])
print('labs',len(labs),'no district',sum(1 for x in labs if x[1]<0),'with phone',sum(1 for x in labs if x[5]))
# ---- NLEM
M=json.load(open('/tmp/gh/india-nlem-2022-api/data/medicines.json'))
meds=[[x['name'],x['section_title'],', '.join(x.get('dosage_forms') or [])[:160],''.join(x.get('levels') or [])] for x in M]
out={'src':{'fac':'National Health Authority health facility registry (via open data compilation), Maharashtra','labs':'NABL accredited medical laboratories directory (nabl-india.org)','meds':'National List of Essential Medicines 2022 (NPPA, Gazette S.O. 5249(E))'},
 'districts':D,'types':[t for _,t in TYPES],'tkeys':[k for k,_ in TYPES],'fac':rows,'labs':labs,'meds':meds}
s=json.dumps(out,ensure_ascii=False,separators=(',',':'))
open('mh_dir.json','w').write(s); print('bytes',len(s))
import collections; c=collections.Counter(r[2] for r in rows); print(sorted((D[k],v) for k,v in c.items()))
print(collections.Counter(TYPES[r[1]][0] for r in rows))
