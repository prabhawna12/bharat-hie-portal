// SETU Mental Health Module: age-wise services, validated screening (public-domain tools only), safety-first triage,
// mood check-in and journal, structured self-help programmes, AI wellbeing companion (adults), help and referral, reports.
// Shown at the top of the Mental health services and NMHP dashboards. Everything a person enters stays in this browser.
(function(){
 if(typeof SV==='undefined')return;
 const KEY='setu-mh-v1';
 const load=()=>{try{return JSON.parse(localStorage.getItem(KEY))||{}}catch(e){return{}}};
 const DB=Object.assign({profiles:[],results:[],moods:[],progs:{}},load());
 const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(DB))}catch(e){}};
 const M={tab:'you',pid:DB.profiles[0]?DB.profiles[0].id:null,tool:null,i:0,ans:[],res:null,chat:[],busy:false,concern:null,edit:!DB.profiles.length,prog:null,breath:null};
 const ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
 const today=()=>ymd(new Date());
 const prof=()=>DB.profiles.find(p=>p.id===M.pid)||null;
 const ageOf=p=>{if(!p||!p.dob)return null;const d=new Date(p.dob),n=new Date();let a=n.getFullYear()-d.getFullYear();if(n<new Date(n.getFullYear(),d.getMonth(),d.getDate()))a--;return a};
 const ageMonths=p=>{const d=new Date(p.dob),n=new Date();return (n.getFullYear()-d.getFullYear())*12+n.getMonth()-d.getMonth()};

 /* ---------- crisis contacts by country (shown first whenever safety is a concern) ---------- */
 const CRISIS={
  IN:[['Tele-MANAS (free mental health helpline, 24×7)','14416'],['Tele-MANAS toll-free','1-800-891-4416'],['Emergency','112'],['Childline (children in danger)','1098'],['Women helpline','181'],['Elderline (senior citizens)','14567']],
  GB:[['NHS 111, choose the mental health option','111'],['Samaritans (24/7)','116 123'],['Emergency','999']],
  AU:[['Lifeline (24/7)','13 11 14'],['Kids Helpline (5–25 years)','1800 55 1800'],['Emergency','000']],
  FI:[['MIELI Crisis Helpline','09 2525 0111'],['Emergency','112']]};
 const crisisList=()=>CRISIS[P.cc]||[['Emergency','112']].concat(P.cc==='IN'?[]:[]);
 const crisisCard=(lead)=>`<div class="mh-crisis" role="alert"><h3>${lead||'If you might act on thoughts of harming yourself, get help now'}</h3>
  <p>You do not have to go through this alone. Talk to someone right now:</p>
  <div class="mh-cl">${crisisList().map(([n,t])=>`<a class="mh-call" href="tel:${t.replace(/[^\d+]/g,'')}"><b>${esc(t)}</b><span>${esc(n)}</span></a>`).join('')}</div>
  <p class="mh-s">If you are in immediate danger, call the emergency number or go to the nearest hospital emergency department. Stay with someone you trust. This portal is not monitored by a person.</p></div>`;

 /* ---------- validated, public-domain screening tools (official wording and scoring) ---------- */
 const F4=['Not at all','Several days','More than half the days','Nearly every day'];
 const T={
  phq9:{n:'PHQ-9',full:'Patient Health Questionnaire-9 (depression)',min:12,stem:'Over the last 2 weeks, how often have you been bothered by any of the following problems?',opts:F4,
   q:['Little interest or pleasure in doing things','Feeling down, depressed, or hopeless','Trouble falling or staying asleep, or sleeping too much','Feeling tired or having little energy','Poor appetite or overeating','Feeling bad about yourself — or that you are a failure or have let yourself or your family down','Trouble concentrating on things, such as reading the newspaper or watching television','Moving or speaking so slowly that other people could have noticed? Or the opposite — being so fidgety or restless that you have been moving around a lot more than usual','Thoughts that you would be better off dead or of hurting yourself in some way'],
   band:s=>s<=4?['Minimal',0]:s<=9?['Mild',1]:s<=14?['Moderate',2]:s<=19?['Moderately severe',3]:['Severe',3],max:27,safe:a=>a[8]>0,
   src:'Kroenke, Spitzer & Williams 2001. Free to use, no permission needed (Pfizer). Validated in adolescents 12–17 (Richardson 2010).',path:'dep'},
  gad7:{n:'GAD-7',full:'Generalised Anxiety Disorder-7',min:12,stem:'Over the last 2 weeks, how often have you been bothered by the following problems?',opts:F4,
   q:['Feeling nervous, anxious or on edge','Not being able to stop or control worrying','Worrying too much about different things','Trouble relaxing','Being so restless that it is hard to sit still','Becoming easily annoyed or irritable','Feeling afraid as if something awful might happen'],
   band:s=>s<=4?['Minimal',0]:s<=9?['Mild',1]:s<=14?['Moderate',2]:['Severe',3],max:21,src:'Spitzer et al. 2006. Free to use, no permission needed (Pfizer).',path:'anx'},
  who5:{n:'WHO-5',full:'WHO-5 Well-Being Index',min:9,stem:'Over the last two weeks…',opts:['At no time','Some of the time','Less than half of the time','More than half of the time','Most of the time','All of the time'],
   q:['I have felt cheerful and in good spirits','I have felt calm and relaxed','I have felt active and vigorous','I woke up feeling fresh and rested','My daily life has been filled with things that interest me'],
   score:a=>a.reduce((x,y)=>x+y,0)*4,band:s=>s>50?['Good wellbeing',0]:s>28?['Low wellbeing',1]:['Very low wellbeing',2],max:100,unit:'%',src:'WHO Regional Office for Europe, 1998. Free to use with acknowledgement.',path:'well'},
  k10:{n:'K10',full:'Kessler Psychological Distress Scale',min:18,stem:'In the past 4 weeks, about how often did you feel…',opts:['None of the time','A little of the time','Some of the time','Most of the time','All of the time'],base:1,
   q:['…tired out for no good reason?','…nervous?','…so nervous that nothing could calm you down?','…hopeless?','…restless or fidgety?','…so restless you could not sit still?','…depressed?','…that everything was an effort?','…so sad that nothing could cheer you up?','…worthless?'],
   band:s=>s<=15?['Low distress',0]:s<=21?['Moderate distress',1]:s<=29?['High distress',2]:['Very high distress',3],max:50,src:'Kessler et al. 2002. Free to use. Bands as used in Australian population health surveys.',path:'dep'},
  pss10:{n:'PSS-10',full:'Perceived Stress Scale',min:12,stem:'In the last month, how often have you…',opts:['Never','Almost never','Sometimes','Fairly often','Very often'],rev:[3,4,6,7],
   q:['…been upset because of something that happened unexpectedly?','…felt that you were unable to control the important things in your life?','…felt nervous and "stressed"?','…felt confident about your ability to handle your personal problems?','…felt that things were going your way?','…found that you could not cope with all the things that you had to do?','…been able to control irritations in your life?','…felt that you were on top of things?','…been angered because of things that were outside of your control?','…felt difficulties were piling up so high that you could not overcome them?'],
   band:s=>s<=13?['Low stress',0]:s<=26?['Moderate stress',1]:['High stress',2],max:40,src:'Cohen, Kamarck & Mermelstein 1983. Free for non-commercial use. PSS has no official cut-offs; these are commonly used ranges.',path:'stress'},
  epds:{n:'EPDS',full:'Edinburgh Postnatal Depression Scale (pregnancy and after birth)',min:15,stem:'Please choose the answer that comes closest to how you have felt in the past 7 days, not just how you feel today.',
   qo:[['I have been able to laugh and see the funny side of things',['As much as I always could','Not quite so much now','Definitely not so much now','Not at all'],0],
    ['I have looked forward with enjoyment to things',['As much as I ever did','Rather less than I used to','Definitely less than I used to','Hardly at all'],0],
    ['I have blamed myself unnecessarily when things went wrong',['Yes, most of the time','Yes, some of the time','Not very often','No, never'],1],
    ['I have been anxious or worried for no good reason',['No, not at all','Hardly ever','Yes, sometimes','Yes, very often'],0],
    ['I have felt scared or panicky for no very good reason',['Yes, quite a lot','Yes, sometimes','No, not much','No, not at all'],1],
    ['Things have been getting on top of me',["Yes, most of the time I haven't been able to cope at all","Yes, sometimes I haven't been coping as well as usual",'No, most of the time I have coped quite well','No, I have been coping as well as ever'],1],
    ['I have been so unhappy that I have had difficulty sleeping',['Yes, most of the time','Yes, sometimes','Not very often','No, not at all'],1],
    ['I have felt sad or miserable',['Yes, most of the time','Yes, quite often','Not very often','No, not at all'],1],
    ['I have been so unhappy that I have been crying',['Yes, most of the time','Yes, quite often','Only occasionally','No, never'],1],
    ['The thought of harming myself has occurred to me',['Yes, quite often','Sometimes','Hardly ever','Never'],1]],
   band:s=>s<=9?['Depression unlikely',0]:s<=12?['Possible depression',1]:['Probable depression',3],max:30,safe:a=>a[9]>0,src:'Cox, Holden & Sagovsky 1987, © Royal College of Psychiatrists. Free to copy with the citation.',path:'peri'},
  auditc:{n:'AUDIT-C',full:'Alcohol Use Disorders Identification Test — Consumption',min:18,stem:'About your drinking in the past year.',
   qo:[['How often do you have a drink containing alcohol?',['Never','Monthly or less','2–4 times a month','2–3 times a week','4 or more times a week'],0],
    ['How many standard drinks containing alcohol do you have on a typical day when drinking?',['1 or 2','3 or 4','5 or 6','7 to 9','10 or more'],0],
    ['How often do you have six or more drinks on one occasion?',['Never','Less than monthly','Monthly','Weekly','Daily or almost daily'],0]],
   band:(s,p)=>s>=(p&&p.sex==='F'?3:4)?['Positive screen: risky drinking',2]:['Below the risk threshold',0],max:12,src:'WHO AUDIT (Babor et al. 2001); AUDIT-C by Bush et al. 1998. Free to use.',path:'alc'},
  gds15:{n:'GDS-15',full:'Geriatric Depression Scale (short form)',min:60,stem:'Choose the best answer for how you have felt over the past week.',yn:1,
   q:[['Are you basically satisfied with your life?',0],['Have you dropped many of your activities and interests?',1],['Do you feel that your life is empty?',1],['Do you often get bored?',1],['Are you in good spirits most of the time?',0],['Are you afraid that something bad is going to happen to you?',1],['Do you feel happy most of the time?',0],['Do you often feel helpless?',1],['Do you prefer to stay at home, rather than going out and doing new things?',1],['Do you feel you have more problems with memory than most?',1],['Do you think it is wonderful to be alive now?',0],['Do you feel pretty worthless the way you are now?',1],['Do you feel full of energy?',0],['Do you feel that your situation is hopeless?',1],['Do you think that most people are better off than you are?',1]],
   band:s=>s<=4?['Normal',0]:s<=9?['Suggests depression',2]:['Strongly suggests depression',3],max:15,src:'Sheikh & Yesavage 1986. Public domain.',path:'old'},
  scoff:{n:'SCOFF',full:'SCOFF eating-disorder screen',min:13,stem:'Answer yes or no.',yn:1,
   q:[['Do you make yourself sick because you feel uncomfortably full?',1],['Do you worry you have lost control over how much you eat?',1],['Have you recently lost more than 6 kg in a 3-month period?',1],['Do you believe yourself to be fat when others say you are too thin?',1],['Would you say that food dominates your life?',1]],
   band:s=>s>=2?['Possible eating disorder: please see a professional',2]:['Below the screening threshold',0],max:5,src:'Morgan, Reid & Lacey 1999 (BMJ). Free to use.',path:'eat'},
  ucla3:{n:'UCLA-3',full:'Three-item Loneliness Scale',min:13,stem:'How often do you feel…',opts:['Hardly ever','Some of the time','Often'],base:1,
   q:['…that you lack companionship?','…left out?','…isolated from others?'],band:s=>s>=6?['Lonely',2]:['Not lonely',0],max:9,src:'Hughes et al. 2004. Free to use.',path:'lone'},
  psc17:{n:'PSC-17',full:'Pediatric Symptom Checklist-17 (filled in by a parent)',minM:48,maxA:16,parent:1,stem:'Please mark how often each describes your child.',opts:['Never','Sometimes','Often'],
   q:['Feels sad, unhappy','Feels hopeless','Is down on self','Worries a lot','Seems to be having less fun','Fidgety, unable to sit still','Daydreams too much','Distracted easily','Has trouble concentrating','Acts as if driven by a motor','Fights with other children','Does not listen to rules','Does not understand other people\'s feelings','Teases others','Blames others for his or her troubles','Refuses to share','Takes things that do not belong to him or her'],
   sub:a=>({Internalising:a.slice(0,5).reduce((x,y)=>x+y,0),Attention:a.slice(5,10).reduce((x,y)=>x+y,0),Externalising:a.slice(10).reduce((x,y)=>x+y,0)}),
   band:(s,p,a)=>{const u=T.psc17.sub(a);const f=[];if(u.Internalising>=5)f.push('internalising');if(u.Attention>=7)f.push('attention');if(u.Externalising>=7)f.push('externalising');
    return s>=15||f.length?['Positive screen'+(f.length?' ('+f.join(', ')+')':''),2]:['Below the screening threshold',0]},max:34,src:'Gardner et al. 1999; Jellinek, Murphy et al. Public domain.',path:'child'}
 };
 // licensed or clinician-administered tools: listed with how to access, never reproduced here
 const LIC=[['ASQ-3 and ASQ:SE-2','0–5 years development and social-emotional','Paid licence (Brookes Publishing). Done by a paediatric professional or Anganwadi/RBSK team.'],
  ['M-CHAT-R/F','16–30 months autism screen','Free for clinical use but electronic use needs permission from the authors (mchatscreen.com). Ask your paediatrician or RBSK DEIC.'],
  ['SDQ','2–17 years strengths and difficulties','Copyright youthinmind; online use needs a licence. Ask a child psychologist or school counsellor.'],
  ['Vanderbilt ADHD Rating Scales','6–12 years, parent and teacher forms','Through a paediatrician or child psychologist.'],
  ['SCARED','8–18 years anxiety','Free for clinical use; best done with a child psychologist who can interpret it.'],
  ['CRAFFT 2.1','12–21 years substance use','Free with permission from Boston Children\'s Hospital. Ask an adolescent health counsellor.'],
  ['DASS-21, PCL-5, ISI','Adults: depression-anxiety-stress, trauma (PTSD), insomnia','Done with a psychologist who can interpret them (ISI needs a licence from Mapi Research Trust).'],
  ['C-SSRS','Suicide risk assessment','Used by trained professionals and crisis services.'],
  ['Mini-Cog, MoCA, AD8','Memory and thinking (older adults)','MoCA needs certified training; Mini-Cog and AD8 are done by a doctor or memory clinic.'],
  ['Zarit Burden Interview, Copenhagen Burnout Inventory','Caregiver burden, work burnout','Zarit needs a licence (Mapi). Ask a counsellor or your occupational health service.']];

 /* ---------- age groups and what SETU offers for each concern ---------- */
 const PRO={c:'Counsellor',cp:'Clinical psychologist',ps:'Psychiatrist',chp:'Child psychologist',dp:'Developmental paediatrician',ep:'Educational psychologist',ft:'Family therapist',ct:'Couples therapist',ad:'Addiction specialist',ot:'Occupational therapist',st:'Speech therapist',gp:'Geriatric psychiatrist',ne:'Neurologist',sw:'Social worker',ci:'Crisis professional',ob:'Obstetrician / perinatal team',dr:'Family doctor'};
 // [label, tools[], programme id, professionals[], benchmark]
 const C={
  dev:['Development and milestones',[],'parent',['dp','chp'],'UK health visitor reviews; AU Maternal & Child Health; FI child health clinics (neuvola)'],
  bond:['Parent-child bonding',[],'parent',['chp','ft'],'UK perinatal parent-infant teams; FI family counselling'],
  asd:['Early autism signs',['lic'],'parent',['dp','chp','st'],'UK child development centres; AU Kids Hubs; India RBSK DEIC'],
  sleepb:['Sleep, crying and settling',[],'parent',['dr','chp'],'UK health visitors; AU Tresillian / Karitane style parenting services'],
  comm:['Speech and communication',[],'parent',['st','dp'],'UK speech and language therapy; FI child health clinics'],
  pmh:['Parent\'s own mental health',['epds','phq9','gad7'],'post',['ob','cp','ps'],'UK perinatal mental health teams; AU PANDA; FI neuvola screening'],
  cstress:['Caregiver stress',['pss10','who5'],'care',['c','sw'],'UK carers support; AU Carer Gateway; FI family caregiver support'],
  beh:['Behaviour, anger and tantrums',['psc17'],'parent',['chp','ft'],'UK CAMHS parenting groups; AU Triple P; FI child guidance clinics'],
  sep:['Separation anxiety and fears',['psc17'],'parent',['chp'],'UK CAMHS; AU Emerging Minds'],
  adhd:['Attention and hyperactivity',['psc17','lic'],'parent',['dp','chp','ep'],'UK CAMHS / community paediatrics; AU Kids Hubs; FI school health'],
  learn:['Learning difficulties and dyslexia',['lic'],'exam',['ep','chp'],'UK SENCO and educational psychology; FI school welfare'],
  school:['School anxiety, bullying and exam stress',['psc17','gad7','pss10'],'exam',['c','chp','ep'],'UK Mental Health Support Teams in schools; AU Be You; FI school psychologist and curator'],
  screen:['Screen time and gaming',['psc17'],'digital',['chp','c'],'UK and AU digital wellbeing guidance'],
  family:['Family conflict and trauma',['psc17'],'parent',['ft','chp','sw'],'UK CAMHS family therapy; AU Phoenix Australia; FI family counselling'],
  safe:['Child safety and abuse',[],null,['sw','ci'],'UK and AU child protection; India Childline 1098'],
  dep:['Low mood and depression',['phq9','who5','k10'],'dep',['cp','ps'],'UK NHS Talking Therapies; AU MindSpot and Better Access; FI Mielenterveystalo internet therapy'],
  anx:['Anxiety, worry and panic',['gad7','k10'],'anx',['cp','ps'],'UK NHS Talking Therapies; AU MindSpot; FI Mielenterveystalo'],
  exam:['Exam and academic pressure',['pss10','gad7'],'exam',['c','ep'],'AU headspace; FI student health (FSHS)'],
  body:['Body image and eating',['scoff'],null,['cp','ps'],'UK eating disorder services; AU Butterfly Foundation; FI eating disorder clinics'],
  social:['Social media, cyberbullying, peer pressure',['who5','gad7'],'digital',['c','chp'],'AU eSafety and ReachOut; UK Childline'],
  self:['Self-harm and suicidal thoughts',['phq9'],null,['ci','ps','cp'],'UK crisis teams; AU Lifeline; FI MIELI crisis line; India Tele-MANAS'],
  sub:['Alcohol, tobacco and drugs',['auditc','lic'],'addict',['ad','c'],'UK and AU drug and alcohol services; FI A-Clinic'],
  sleep:['Sleep problems',['who5'],'sleep',['cp','dr'],'UK Sleepio on NHS; AU MindSpot; FI Mielenterveystalo insomnia programme'],
  lone:['Loneliness and isolation',['ucla3','who5'],'lone',['c','sw'],'UK social prescribing; AU Ending Loneliness Together; FI MIELI and Helsinki Missio'],
  rel:['Relationships and breakups',['who5','phq9'],'rel',['c','ct'],'UK Relate; AU Relationships Australia; FI family counselling'],
  career:['Career, money and employment stress',['pss10','who5'],'stress',['c'],'UK Access to Work mental health support; FI occupational health care'],
  burn:['Work stress and burnout',['pss10','who5','k10'],'burn',['c','cp','ot'],'UK Access to Work and Talking Therapies; AU Heads Up; FI occupational health care'],
  peri:['Pregnancy and after birth',['epds','gad7'],'preg',['ob','cp','ps'],'UK perinatal mental health; AU PANDA and Gidget; FI neuvola'],
  infert:['Infertility distress',['phq9','gad7'],'stress',['cp','c'],'UK and AU fertility counselling'],
  dv:['Domestic violence',[],null,['sw','ci'],'UK and AU domestic violence lines; India Women helpline 181'],
  anger:['Anger',['pss10'],'emot',['cp','c'],'UK Talking Therapies; AU Relationships Australia'],
  mid:['Midlife changes and menopause',['phq9','gad7','who5'],'stress',['dr','cp'],'UK menopause services; FI occupational health'],
  chron:['Living with a long illness',['phq9','gad7'],'dep',['cp','dr'],'UK Talking Therapies long-term conditions pathway; FI primary care'],
  grief:['Grief and loss',['phq9','who5'],'grief',['c','cp'],'UK Cruse Bereavement; AU Griefline; FI MIELI'],
  retire:['Retirement and life changes',['who5','ucla3'],'retire',['c'],'UK Age UK; AU COTA; FI senior centres'],
  old:['Low mood in later life',['gds15','who5'],'senior',['gp','cp'],'UK older people\'s mental health teams; FI elderly services'],
  mem:['Memory and thinking',['lic'],'senior',['gp','ne','dr'],'UK memory assessment services; AU Dementia Australia; FI memory clinics'],
  abuse:['Elder abuse and safety',[],null,['sw','ci'],'UK Hourglass; AU Elder Abuse helpline; India Elderline 14567'],
  eol:['End of life and palliative support',['who5'],'grief',['c','ps','sw'],'UK hospice care; AU Palliative Care Australia; FI palliative units'],
  caregiv:['Caring for someone',['pss10','who5','lic'],'care',['c','sw'],'UK Carers Trust; AU Carer Gateway; FI omaishoitajat']};
 const G=[
  {id:'g0',l:'0–2 years · Infants and toddlers',a:[0,2],who:'Filled in by parents and carers, and by trained professionals',c:['dev','bond','asd','sleepb','comm','pmh','cstress']},
  {id:'g1',l:'3–5 years · Early childhood',a:[3,5],who:'Filled in by parents and carers; play-based support',c:['dev','comm','beh','sep','adhd','bond','pmh','cstress']},
  {id:'g2',l:'6–12 years · School children',a:[6,12],who:'Parents and teachers (with consent) fill in; child joins in an age-appropriate way',c:['adhd','learn','school','beh','screen','family','safe','dep','anx','pmh']},
  {id:'g3',l:'13–17 years · Adolescents',a:[13,17],who:'Teen fills in; confidential support with safeguarding',c:['dep','anx','exam','body','social','self','sub','sleep','lone','rel','family','safe']},
  {id:'g4',l:'18–25 years · Young adults',a:[18,25],who:'You',c:['dep','anx','career','rel','lone','sub','sleep','exam','self','body','anger']},
  {id:'g5',l:'26–40 years · Adults',a:[26,40],who:'You',c:['burn','dep','anx','rel','peri','infert','dv','anger','sub','sleep','caregiv','self']},
  {id:'g6',l:'41–59 years · Middle age',a:[41,59],who:'You',c:['mid','burn','chron','caregiv','grief','dep','anx','lone','sub','sleep','self']},
  {id:'g7',l:'60–74 years · Senior citizens',a:[60,74],who:'You, with family if you wish',c:['old','retire','lone','mem','grief','chron','sleep','caregiv','self']},
  {id:'g8',l:'75 years and above · Elderly care',a:[75,130],who:'You, family and caregivers',c:['mem','old','lone','abuse','grief','eol','caregiv']}];
 const grp=a=>a==null?null:G.find(g=>a>=g.a[0]&&a<=g.a[1]);
 const eligible=(k,p)=>{const t=T[k];if(!t||!p)return false;const a=ageOf(p);if(t.parent)return ageMonths(p)>=t.minM&&a<=t.maxA;if(k==='epds')return a>=15&&!!p.peri;if(k==='gds15')return a>=60;return a>=t.min};
 const forSelf=k=>!T[k].parent;

 /* ---------- care pathways after a screen ---------- */
 const PATH={
  dep:['Guided self-help: behavioural activation and thought records (Programmes tab)','Talk to a counsellor or clinical psychologist if the score is moderate or above, or if it is affecting work, study or home','See a psychiatrist or doctor if the score is severe, or if self-help has not helped in 4–6 weeks','Repeat the PHQ-9 every 2–4 weeks to track change'],
  anx:['Daily breathing and grounding practice; worry-time exercise','CBT-based programme for 4–8 weeks','Clinical psychologist for moderate or severe scores, panic attacks or avoidance','Repeat the GAD-7 every 2–4 weeks'],
  well:['Small daily routines: sleep, movement, sunlight, social contact','If wellbeing is low, take the PHQ-9 next','Repeat in 2 weeks'],
  stress:['Stress management programme (7–30 days)','Problem-solving steps for the main sources of stress','Counsellor if stress stays high for more than a month'],
  peri:['Share the result with your obstetrician, midwife or ASHA at the next visit','Probable depression: ask for a referral to a psychologist or psychiatrist with perinatal experience','Pregnancy and postpartum wellbeing programme','Repeat the EPDS each trimester and 6–8 weeks after birth'],
  alc:['Set a weekly limit and alcohol-free days','Brief counselling with a counsellor or addiction specialist for a positive screen','Never stop very heavy daily drinking suddenly without medical advice'],
  old:['Social and meaningful-activity plan','Family doctor or geriatric psychiatrist for a score above 5','Repeat every 3 months'],
  eat:['Please see a doctor or clinical psychologist; eating disorders need professional care','Do not start a restrictive diet; share the result with a trusted person'],
  lone:['Loneliness prevention programme: one small connection step a day','Community groups, senior centres, volunteering','Counsellor if loneliness is affecting mood'],
  child:['Share the result with your paediatrician or a child psychologist','Parenting support programme','School counsellor with your consent','Repeat in 3 months']};

 /* ---------- self-help exercises ---------- */
 const EX={
  box:['Box breathing (2 min)','Breathe in for 4, hold for 4, out for 4, hold for 4. Repeat 6 times.'],
  ground:['5-4-3-2-1 grounding','Name 5 things you see, 4 you can touch, 3 you hear, 2 you smell, 1 you taste.'],
  ba:['Plan one small enjoyable activity','Pick one small thing you used to enjoy and do it for 10 minutes today, even if you do not feel like it.'],
  thought:['Thought record','Write the situation, the thought, how strongly you believe it, the evidence for and against, and a more balanced thought.'],
  worry:['Worry time','Write worries down when they come and look at them only in a 15-minute "worry time" later in the day.'],
  pmr:['Muscle relaxation','Tense and release each muscle group from feet to face, 5 seconds each.'],
  sleepw:['Sleep routine','Same wake-up time every day, no screens 1 hour before bed, get up if you cannot sleep for 20 minutes.'],
  move:['Move for 20 minutes','A brisk walk, yoga or any movement you enjoy.'],
  connect:['One connection','Message or call one person today, or say hello to a neighbour.'],
  grat:['Three good things','Write three things that went well today and why.'],
  values:['What matters to me','Write down 3 values and one small action for each this week.'],
  solve:['Problem-solving steps','Name the problem, list options, pick one, plan the first step, review it tomorrow.'],
  kind:['Self-compassion','Speak to yourself as you would to a good friend in the same situation.'],
  urge:['Urge surfing','Notice the craving like a wave; breathe and let it rise and fall for 10 minutes without acting.'],
  play:['10 minutes child-led play','Let your child choose; describe and praise what they do; no screens and no questions.'],
  praise:['Specific praise','Catch your child doing something good and name it exactly.'],
  routine:['Daily routine chart','Make a simple picture chart for mornings and bedtime.'],
  feelings:['Name the feeling','Help your child name a feeling and where they feel it in the body.'],
  digital:['Screen-free hour','Pick one hour without screens; put the phone in another room.'],
  memory:['Brain-active hobby','Read, do a puzzle, sing, garden or learn something new for 20 minutes.'],
  remember:['Memory book','Look at old photos with family and talk about the memories.'],
  carebreak:['Carer break','Plan 30 minutes for yourself today; ask one person to cover for you.'],
  grief:['Remembering','Write a letter to the person you lost, or share a memory with someone.'],
  study:['Study blocks','25 minutes focused study, 5 minutes break; 4 rounds then a long break.']};
 // programmes: [id, title, min age, max age, lengths, weekly themes [[theme, exercises[]]], who helps, reassess tool]
 const PRG=[
  ['stress','Stress management',13,130,[7,14,30],[['Notice your stress',['box','solve']],['Calm the body',['pmr','move']],['Change the load',['solve','values']],['Keep it going',['grat','connect']]],'Counsellor if stress stays high','pss10'],
  ['anx','Anxiety management (CBT-based)',13,130,[14,30,60],[['Understand anxiety',['box','ground']],['Worry time',['worry','box']],['Face fears step by step',['ground','thought']],['Balanced thinking',['thought','kind']],['Relapse prevention',['values','grat']]],'Clinical psychologist for moderate or severe anxiety','gad7'],
  ['dep','Low mood support (behavioural activation)',13,130,[14,30,60,90],[['Activity and mood',['ba','move']],['Plan pleasant and important activities',['ba','values']],['Thinking traps',['thought','kind']],['Connect',['connect','ba']],['Stay well',['grat','values']]],'Psychologist or psychiatrist for moderate or severe low mood','phq9'],
  ['over','Overthinking management',13,130,[7,14,30],[['Catch the loop',['worry','ground']],['Problem-solve or let go',['solve','box']],['Be kind to your mind',['kind','grat']]],'Counsellor','gad7'],
  ['emot','Emotional regulation',12,130,[14,30],[['Name it',['feelings','ground']],['Ride it out',['urge','box']],['Respond, not react',['solve','kind']]],'Psychologist (DBT skills groups)','who5'],
  ['conf','Confidence building',10,130,[14,30],[['Strengths',['values','grat']],['Small brave steps',['ba','kind']],['Talk back to the critic',['thought','kind']]],'Counsellor','who5'],
  ['sleep','Sleep improvement (CBT-I principles)',13,130,[14,30],[['Sleep diary and routine',['sleepw','pmr']],['Bed is for sleep',['sleepw','box']],['Calm the racing mind',['worry','pmr']],['Keep the gains',['sleepw','move']]],'Psychologist trained in CBT-I if insomnia lasts over 3 months','who5'],
  ['rel','Relationship wellbeing',18,130,[14,30],[['Listen and understand',['kind','connect']],['Handle conflict',['solve','box']],['Grow together',['values','grat']]],'Couples therapist','who5'],
  ['break','Support after a breakup',16,130,[7,14,30],[['Let feelings be',['grief','kind']],['Look after yourself',['move','sleepw']],['New routines and people',['connect','ba']]],'Counsellor','phq9'],
  ['burn','Workplace burnout recovery',18,130,[14,30,60],[['Recognise burnout',['values','box']],['Boundaries and breaks',['solve','move']],['Recover energy',['sleepw','ba']],['Back to meaning',['values','connect']]],'Occupational health or psychologist','pss10'],
  ['exam','Exam stress',10,25,[7,14,30],[['Plan and pace',['study','solve']],['Calm before and during exams',['box','ground']],['Rest and recover',['sleepw','move']]],'School or college counsellor','pss10'],
  ['parent','Parenting support',0,130,[14,30,60],[['Connect through play',['play','praise']],['Routines and limits',['routine','praise']],['Big feelings',['feelings','box']],['Look after yourself',['carebreak','kind']]],'Child psychologist or family therapist','psc17'],
  ['preg','Pregnancy mental wellbeing',15,55,[14,30],[['Feelings in pregnancy',['kind','box']],['Sleep and rest',['sleepw','pmr']],['Support network',['connect','solve']]],'Obstetrician and perinatal psychologist','epds'],
  ['post','Postpartum support',15,55,[14,30,60],[['First weeks',['kind','connect']],['Rest and share the load',['carebreak','sleepw']],['Bonding',['play','grat']],['Watch for warning signs',['values','connect']]],'Perinatal psychologist or psychiatrist','epds'],
  ['addict','Alcohol and tobacco recovery support',18,130,[30,60,90],[['Why change',['values','solve']],['Triggers and urges',['urge','box']],['New routines',['move','connect']],['Prevent relapse',['solve','grat']]],'Addiction specialist; tobacco quitline 1800-11-2356 (India)','auditc'],
  ['grief','Grief support',13,130,[14,30,60],[['Allow grief',['grief','kind']],['Daily care',['move','sleepw']],['Remember and reconnect',['grief','connect']]],'Grief counsellor','phq9'],
  ['lone','Loneliness prevention',13,130,[14,30,60],[['One small connection',['connect','grat']],['Find your people',['values','connect']],['Give and belong',['ba','connect']]],'Counsellor or social worker','ucla3'],
  ['retire','Retirement adjustment',55,130,[14,30],[['New rhythm',['routine','move']],['Purpose',['values','ba']],['Community',['connect','memory']]],'Counsellor','who5'],
  ['senior','Senior citizen wellbeing',60,130,[14,30,60,90],[['Active body',['move','pmr']],['Active mind',['memory','remember']],['Connected life',['connect','grat']]],'Geriatric psychiatrist or family doctor','gds15'],
  ['care','Caregiver support',16,130,[14,30],[['Your own needs',['carebreak','kind']],['Practical help',['solve','connect']],['Stay well',['box','grat']]],'Counsellor or social worker','pss10'],
  ['digital','Digital wellbeing',8,130,[7,14,30],[['Notice your use',['digital','values']],['Swap screens for life',['move','connect']],['Keep balance',['digital','grat']]],'Counsellor','who5']];
 const prgFor=a=>PRG.filter(p=>a!=null&&a>=p[2]&&a<=p[3]);

 /* ---------- helpers ---------- */
 const scoreOf=(t,a)=>{if(t.score)return t.score(a);return a.reduce((x,y)=>x+y,0)};
 const optsOf=(t,i)=>t.qo?t.qo[i][1]:t.yn?['Yes','No']:t.opts;
 const valOf=(t,i,j)=>{if(t.qo){return t.qo[i][2]?3-j:j}if(t.yn){const yes=j===0;return (t.q[i][1]===1)===yes?1:0}let v=j+(t.base||0);if(t.rev&&t.rev.includes(i))v=(t.opts.length-1)-j;return v};
 const qText=(t,i)=>t.qo?t.qo[i][0]:t.yn?t.q[i][0]:t.q[i];
 const nQ=t=>(t.qo||t.q).length;
 const sevCls=l=>['ok','mild','mod','high'][l]||'ok';
 const myResults=()=>DB.results.filter(r=>r.pid===M.pid).sort((a,b)=>b.t-a.t);

 /* ---------- views ---------- */
 const TABS=[['you','For you'],['check','Mood check-in'],['assess','Assessments'],['prog','Programmes'],['ai','Wellbeing companion'],['help','Get professional help'],['rep','My reports']];
 function profileBar(){const p=prof();
  if(M.edit||!p)return`<div class="mh-card"><h3>${p?'Edit profile':'Who is this for?'}</h3><p class="mh-s">Services, questionnaires and programmes change with age. You can add family members and switch between them. Everything stays in this browser.</p>
   <div class="mh-form"><label>Name or nickname<input class="inp" id="mh-n" value="${esc(p?p.name:'')}" maxlength="40"></label>
   <label>Date of birth<input class="inp" id="mh-d" type="date" value="${esc(p?p.dob:'')}" max="${today()}"></label>
   <label>Sex<select class="inp" id="mh-x"><option value="">Prefer not to say</option><option value="F"${p&&p.sex==='F'?' selected':''}>Female</option><option value="M"${p&&p.sex==='M'?' selected':''}>Male</option><option value="O"${p&&p.sex==='O'?' selected':''}>Other</option></select></label>
   <label class="mh-ck"><input type="checkbox" id="mh-pp"${p&&p.peri?' checked':''}> Pregnant or had a baby in the last 12 months</label></div>
   <label class="mh-ck"><input type="checkbox" id="mh-cs"${p&&p.consent?' checked':''}> I understand this is a screening and self-help tool, not a diagnosis, and I agree to store answers in this browser${p&&ageOf(p)!=null&&ageOf(p)<18?' (a parent or guardian agrees for children)':''}.</label>
   <div class="mh-row"><button class="btn mh-pri" data-mh="psave">Save</button>${DB.profiles.length?'<button class="btn" data-mh="pcancel">Cancel</button>':''}</div></div>`;
  const a=ageOf(p),g=grp(a);
  return`<div class="mh-prof"><div><b>${esc(p.name||'Me')}</b><span>${a} years · ${esc(g?g.l:'')}</span></div>
   <select class="inp" data-mh="switch" aria-label="Switch family member">${DB.profiles.map(x=>`<option value="${x.id}"${x.id===M.pid?' selected':''}>${esc(x.name||'Me')} (${ageOf(x)})</option>`).join('')}</select>
   <button class="btn" data-mh="pedit">Edit</button><button class="btn" data-mh="padd">+ Family member</button></div>`}
 function you(){const p=prof();if(!p)return'';const a=ageOf(p),g=grp(a);if(!g)return'';
  const conc=M.concern&&C[M.concern];
  return`<div class="mh-card"><h3>Services for ${esc(g.l)}</h3><p class="mh-s">Who answers: ${esc(g.who)}. Tap a concern to see what SETU offers.</p>
   <div class="mh-chips">${g.c.map(k=>`<button class="${M.concern===k?'on':''}" data-mh="concern" data-k="${k}">${esc(C[k][0])}</button>`).join('')}</div>
   ${conc?concernBox(M.concern,p):''}</div>
   <div class="mh-qa">${[['check','😊','Daily mood check-in'],['assess','📝','Start an assessment'],['prog','🌱','My wellness programme'],['ai','💬','Wellbeing companion'],['help','👩‍⚕️','Talk to a professional'],['rep','📈','My progress']].map(([t,i,l])=>`<button data-mh="tab" data-t="${t}"><span aria-hidden="true">${i}</span>${l}</button>`).join('')}</div>
   ${a<13?`<div class="mh-card mh-soft"><h3>For parents and carers</h3><p>For young children, questionnaires are filled in by you and by trained professionals, never by the child alone. Your own wellbeing matters too: you can add yourself as a family member and check in.</p></div>`:''}
   ${a>=13&&a<18?`<div class="mh-card mh-soft"><h3>Your privacy as a teen</h3><p>What you write here stays on this device. If you are in danger or someone is hurting you, a counsellor may need to involve a trusted adult to keep you safe. You can call ${P.cc==='IN'?'Tele-MANAS 14416 or Childline 1098':'a helpline'} any time.</p></div>`:''}`}
 function concernBox(k,p){const c=C[k];const tools=c[1].filter(x=>x!=='lic'&&T[x]&&eligible(x,p));const pr=c[2]&&PRG.find(x=>x[0]===c[2]);
  return`<div class="mh-con"><h4>${esc(c[0])}</h4>
   ${k==='self'?crisisCard('If you are thinking about suicide or self-harm, please talk to someone now'):''}
   ${['safe','dv','abuse'].includes(k)?crisisCard('If you or someone else is in danger, get help now'):''}
   <div class="mh-g3"><div><b>1. Check</b>${tools.length?tools.map(x=>`<button class="mh-lk" data-mh="start" data-k="${x}">${T[x].n} · ${esc(T[x].full)}</button>`).join(''):['pmh','cstress'].includes(k)?'<span>Add yourself as a family member to check your own wellbeing.</span><button class="mh-lk" data-mh="padd">+ Add myself</button>':c[1].includes('lic')?'<span>Done by a professional (licensed tools). See "Get professional help".</span>':'<span>No self-screen; a professional will assess.</span>'}</div>
   <div><b>2. Self-help</b>${pr&&ageOf(p)>=pr[2]&&ageOf(p)<=pr[3]?`<button class="mh-lk" data-mh="pstart" data-k="${pr[0]}">${esc(pr[1])}</button>`:'<span>Talk to a professional first.</span>'}</div>
   <div><b>3. Professional</b><span>${c[3].map(x=>PRO[x]).join(', ')}</span></div></div>
   <p class="mh-s">Benchmark services: ${esc(c[4])}.</p></div>`}
 function check(){const p=prof();if(!p)return'';const mine=DB.moods.filter(m=>m.pid===M.pid);const td=mine.find(m=>m.d===today());
  const last=[];for(let i=13;i>=0;i--){const d=ymd(new Date(Date.now()-i*864e5));last.push([d,mine.find(m=>m.d===d)])}
  return`<div class="mh-card"><h3>How are you feeling today?</h3>
   <div class="mh-mood">${['😞','🙁','😐','🙂','😄'].map((e,i)=>`<button class="${td&&td.m===i+1?'on':''}" data-mh="mood" data-v="${i+1}" aria-label="${['Very low','Low','Okay','Good','Very good'][i]}"><span>${e}</span>${['Very low','Low','Okay','Good','Very good'][i]}</button>`).join('')}</div>
   <label class="mh-lab">Sleep last night<select class="inp" id="mh-sl">${['','Less than 5 hours','5–6 hours','7–8 hours','More than 8 hours'].map(x=>`<option${td&&td.s===x?' selected':''}>${x}</option>`).join('')}</select></label>
   <label class="mh-lab">Journal (optional)<textarea class="inp" id="mh-j" rows="3" maxlength="1000" placeholder="What happened today? What helped?">${esc(td&&td.n||'')}</textarea></label>
   <button class="btn mh-pri" data-mh="msave">Save today's check-in</button>${td?'<span class="mh-ok">Saved for today</span>':''}</div>
   <div class="mh-card"><h3>Last 14 days</h3><div class="mh-bars">${last.map(([d,m])=>`<div title="${d}${m?': '+['Very low','Low','Okay','Good','Very good'][m.m-1]:''}"><i style="height:${m?m.m*20:4}%" class="${m?'m'+m.m:'e'}"></i><span>${d.slice(8)}</span></div>`).join('')}</div>
   ${mine.filter(m=>m.m<=2).length>=5?`<p class="mh-warn">You have logged low mood on several days. A short PHQ-9 check can help you decide whether to talk to someone. <button class="mh-lk" data-mh="start" data-k="phq9">Take the PHQ-9</button></p>`:''}</div>`}
 function assess(){const p=prof();if(!p)return'';
  if(M.res)return result();
  if(M.tool)return quiz();
  const a=ageOf(p),el=Object.keys(T).filter(k=>eligible(k,p));
  return`<div class="mh-card"><h3>Validated assessments for ${esc(p.name||'you')} (${a} years)</h3><p class="mh-s">Only questionnaires that fit this age are shown. Each one gives a screening result with its official scoring, not a diagnosis. Results are not combined into one score.</p>
   <div class="mh-tl">${el.map(k=>{const t=T[k];const last=myResults().find(r=>r.k===k);return`<div class="mh-ti"><div><b>${t.n}</b><span>${esc(t.full)}</span><small>${nQ(t)} questions · about ${Math.max(1,Math.round(nQ(t)/3))} min${t.parent?' · parent answers':''}${last?' · last: '+esc(last.band)+' ('+last.d+')':''}</small></div><button class="btn mh-pri" data-mh="start" data-k="${k}">Start</button></div>`}).join('')||'<p>For this age, assessment is done by parents with professionals. See "Get professional help".</p>'}</div></div>
   <div class="mh-card"><h3>Done with a professional</h3><p class="mh-s">These well-known tools are licensed or need a trained professional, so SETU does not reproduce them. Your clinician can use them during a consultation.</p>
   <ul class="mh-lic">${LIC.map(l=>`<li><b>${esc(l[0])}</b> · ${esc(l[1])}<br><span>${esc(l[2])}</span></li>`).join('')}</ul></div>`}
 function quiz(){const t=T[M.tool],i=M.i,n=nQ(t);const o=optsOf(t,i);
  return`<div class="mh-card mh-quiz"><div class="mh-qh"><span>${t.n} · question ${i+1} of ${n}</span><button class="btn" data-mh="qquit">Stop</button></div>
   <div class="mh-pb"><i style="width:${Math.round(i/n*100)}%"></i></div>
   <p class="mh-stem">${esc(t.stem)}</p><h3 class="mh-q">${esc(qText(t,i))}</h3>
   <div class="mh-opts">${o.map((x,j)=>`<button class="${M.ans[i]!=null&&M.ans[i].j===j?'on':''}" data-mh="ans" data-j="${j}">${esc(x)}</button>`).join('')}</div>
   ${i>0?'<button class="btn" data-mh="qback">← Back</button>':''}<p class="mh-s">${esc(t.src)}</p></div>`}
 function finish(){const t=T[M.tool],p=prof();const a=M.ans.map((x,i)=>valOf(t,i,x.j));const s=scoreOf(t,a);const [b,l]=t.band(s,p,a);
  const safe=t.safe?t.safe(a):false;const r={id:Date.now(),pid:M.pid,k:M.tool,t:Date.now(),d:today(),s,band:b,lvl:l,safe,a};
  if(t.sub)r.sub=t.sub(a);DB.results.push(r);save();M.res=r;M.tool=null;M.i=0;M.ans=[]}
 function result(){const r=M.res,t=T[r.k],p=prof();const prev=myResults().filter(x=>x.k===r.k&&x.id!==r.id)[0];
  const path=PATH[t.path]||[];const hi=r.lvl>=2;
  return`${r.safe?crisisCard('Your answers say you have had thoughts of harming yourself. Please talk to someone today.'):''}
   <div class="mh-card"><span class="mh-eye">Screening result · ${esc(r.d)}</span><h3>${t.n}: ${r.s}${t.unit||''} / ${t.max}${t.unit||''}</h3>
   <p class="mh-band ${sevCls(r.lvl)}">${esc(r.band)}</p>${r.sub?`<p class="mh-s">${Object.entries(r.sub).map(([k,v])=>k+': '+v).join(' · ')}</p>`:''}
   ${prev?`<p class="mh-s">Previous on ${esc(prev.d)}: ${prev.s}${t.unit||''} (${esc(prev.band)}) · change ${r.s-prev.s>0?'+':''}${r.s-prev.s}</p>`:''}
   <p class="mh-note">This is a screening result, not a diagnosis. Only a qualified professional can diagnose a mental health condition.</p>
   <h4>What you can do next</h4><ol class="mh-path">${(hi?path:path.slice(0,Math.max(2,path.length-1))).map(x=>`<li>${esc(x)}</li>`).join('')}</ol>
   <div class="mh-row">${hi||r.safe?'<button class="btn mh-pri" data-mh="tab" data-t="help">Talk to a professional</button>':''}<button class="btn" data-mh="report" data-id="${r.id}">Download / print report</button><button class="btn" data-mh="tab" data-t="prog">Start a programme</button><button class="btn" data-mh="rdone">Done</button></div></div>`}
 function prog(){const p=prof();if(!p)return'';const a=ageOf(p);const cur=DB.progs[M.pid];
  let curH='';if(cur){const P_=PRG.find(x=>x[0]===cur.id);if(P_){const day=Math.min(cur.len,Math.floor((Date.now()-cur.start)/864e5)+1);const wk=P_[5][Math.floor((day-1)/7)%P_[5].length];
   const exs=[wk[1][(day-1)%wk[1].length],wk[1][day%wk[1].length]].filter((x,i,arr)=>arr.indexOf(x)===i);const doneN=cur.done.length;
   curH=`<div class="mh-card mh-cur"><span class="mh-eye">Your programme</span><h3>${esc(P_[1])} · day ${day} of ${cur.len}</h3><div class="mh-pb"><i style="width:${Math.round(doneN/cur.len*100)}%"></i></div><p class="mh-s">${doneN} of ${cur.len} days done · this week: ${esc(wk[0])}</p>
    <div class="mh-ex">${exs.map(k=>`<div><b>${esc(EX[k][0])}</b><p>${esc(EX[k][1])}</p>${k==='box'?`<button class="btn" data-mh="breath">${M.breath?'Stop':'Start guided breathing'}</button>${M.breath?'<div class="mh-breath" aria-live="polite"><i></i><span id="mh-bt">Breathe in</span></div>':''}`:''}</div>`).join('')}</div>
    <div class="mh-row">${cur.done.includes(day)?'<span class="mh-ok">Today done ✓</span>':`<button class="btn mh-pri" data-mh="pday" data-d="${day}">Mark today done</button>`}${day%14===0||day===cur.len?`<button class="btn" data-mh="start" data-k="${P_[7]}">Check-in: ${T[P_[7]]?T[P_[7]].n:''}</button>`:''}<button class="btn" data-mh="pstop">End programme</button></div>
    <p class="mh-s">Who can help: ${esc(P_[6])}. Programmes support you; they do not promise recovery in a fixed time. If things get worse, talk to a professional.</p></div>`}}
  return curH+`<div class="mh-card"><h3>Programmes for ${a} years</h3><p class="mh-s">Structured self-help based on CBT, behavioural activation, CBT-I and mindfulness, as used in NHS Talking Therapies, MindSpot and Mielenterveystalo.</p>
   <div class="mh-pl">${prgFor(a).map(x=>`<div class="mh-pi"><b>${esc(x[1])}</b><span>${x[5].map(w=>w[0]).join(' → ')}</span><div class="mh-row">${x[4].map(n=>`<button class="btn" data-mh="pstart" data-k="${x[0]}" data-n="${n}">${n} days</button>`).join('')}</div></div>`).join('')}</div></div>`}
 function ai(){const p=prof();if(!p)return'';const a=ageOf(p);
  if(a<18)return`<div class="mh-card"><h3>Wellbeing companion</h3><p>The AI companion is for adults. ${a>=13?'For teens, real people are better:':'Please use the parent tools and these services:'}</p>${crisisCard('Talk to a trained person')}</div>`;
  if(M.noai)return`<div class="mh-card"><h3>Wellbeing companion</h3><p>The companion is not available in this view. You can use the check-in, programmes and helplines.</p></div>`;
  return`<div class="mh-card mh-chat"><h3>Wellbeing companion</h3><p class="mh-s">An AI that can listen, suggest exercises and help you prepare for a consultation. It cannot diagnose, prescribe or replace a professional. Do not share details you would not want stored by the AI service.</p>
   <div class="mh-msgs" id="mh-msgs">${M.chat.length?M.chat.map(m=>`<div class="mh-m ${m.r}">${m.crisis?crisisCard('Please reach out now'):''}${esc(m.c).replace(/\n/g,'<br>')}</div>`).join(''):'<div class="mh-m a">Hello. How are you feeling today? You can tell me what is on your mind.</div>'}${M.busy?'<div class="mh-m a">…</div>':''}</div>
   <div class="mh-send"><textarea class="inp" id="mh-in" rows="2" maxlength="1500" placeholder="Type how you feel…"></textarea><button class="btn mh-pri" data-mh="send"${M.busy?' disabled':''}>Send</button></div>
   <div class="mh-row"><button class="btn" data-mh="aiprep">Help me prepare for a consultation</button><button class="btn" data-mh="aiclear">Clear chat</button></div></div>`}
 function help(){const india=P.cc==='IN';
  return crisisCard('Urgent help')+`<div class="mh-card"><h3>Who to talk to</h3><div class="mh-pros">${[['c','Feeling stressed, life problems, relationships, grief'],['cp','Depression, anxiety, trauma, OCD: talking therapies like CBT'],['ps','Severe symptoms, medicines, bipolar disorder, psychosis, emergencies'],['chp','Children\'s emotions and behaviour'],['dp','Development, autism, ADHD in young children'],['ep','Learning difficulties and school'],['ft','Family conflict and parenting'],['ct','Couples and marriage'],['ad','Alcohol, tobacco, drugs, gaming'],['ot','Daily-life skills, return to work'],['st','Speech and language'],['gp','Memory, mood and dementia in older adults'],['ne','Memory loss with other brain symptoms'],['sw','Safety, abuse, benefits, practical support']].map(([k,w])=>`<div><b>${PRO[k]}</b><span>${esc(w)}</span></div>`).join('')}</div></div>
   ${india?`<div class="mh-card"><h3>Free government services in India</h3><ul class="mh-gov"><li><b>Tele-MANAS · 14416</b> Free mental health counselling by phone in many languages, with referral to psychiatrists.</li>
   <li><b>eSanjeevani</b> Free video consultation with doctors, including psychiatry at many hubs.</li><li><b>District Mental Health Programme</b> Outpatient care, counselling and free medicines at the district hospital.</li>
   <li><b>Ayushman Arogya Mandir</b> Screening and first-level support near home.</li><li><b>AB PM-JAY</b> Covers inpatient psychiatric treatment at empanelled hospitals.</li></ul>
   <button class="btn mh-pri" data-mh="near">Find mental health services near me</button></div>`:''}
   <div class="mh-card"><h3>Prepare for your appointment</h3><p class="mh-s">Take your latest SETU report. Note your main worries, how long they have lasted, sleep, medicines, alcohol or drug use, and what you want help with.</p></div>`}
 function rep(){const R=myResults();
  return`<div class="mh-card"><h3>My reports</h3>${R.length?`<table class="mh-tb"><thead><tr><th>Date</th><th>Assessment</th><th>Score</th><th>Result</th><th></th></tr></thead><tbody>${R.map(r=>`<tr><td>${r.d}</td><td>${T[r.k]?T[r.k].n:r.k}</td><td>${r.s}${T[r.k]&&T[r.k].unit||''}</td><td><span class="mh-band sm ${sevCls(r.lvl)}">${esc(r.band)}</span>${r.safe?' ⚠️':''}</td><td><button class="mh-lk" data-mh="report" data-id="${r.id}">Report</button></td></tr>`).join('')}</tbody></table>`:'<p>No assessments yet.</p>'}
   ${R.length?'<div class="mh-row"><button class="btn" data-mh="report" data-id="all">Print all (for my doctor)</button><button class="btn" data-mh="wipe">Delete all my data</button></div>':''}</div>`}
 function reportHtml(ids){const p=prof();const R=ids==='all'?myResults():myResults().filter(r=>String(r.id)===String(ids));
  return`<div id="mh-report"><h1>SETU mental health screening report</h1><p><b>${esc(p.name||'')}</b> · ${ageOf(p)} years · printed ${today()}</p>
   <p><b>Important:</b> these are screening results from validated questionnaires, not a diagnosis. Discuss them with a qualified professional.</p>
   ${R.map(r=>{const t=T[r.k];return`<h2>${t.n} — ${esc(t.full)} · ${r.d}</h2><p>Score ${r.s}${t.unit||''} of ${t.max}${t.unit||''}: <b>${esc(r.band)}</b>${r.safe?' · <b>Safety item answered positively</b>':''}</p>${r.sub?`<p>${Object.entries(r.sub).map(([k,v])=>k+': '+v).join(' · ')}</p>`:''}
    <table><tr><th>Question</th><th>Answer</th></tr>${r.a.map((v,i)=>{const o=optsOf(t,i);let j=t.qo?(t.qo[i][2]?3-v:v):t.yn?((t.q[i][1]===1)===(v===1)?0:1):(t.rev&&t.rev.includes(i)?(t.opts.length-1)-v:v-(t.base||0));if(r.k==='who5')j=v;return`<tr><td>${esc(qText(t,i))}</td><td>${esc(o[j]||'')}</td></tr>`}).join('')}</table><p class="src">${esc(t.src)}</p>`}).join('')}
   <h2>Help</h2><p>${crisisList().map(([n,t])=>esc(n)+': '+esc(t)).join(' · ')}</p></div>`}
 function body(){const p=prof();
  return`<div class="mh-top"><div><span class="mh-eye">SETU Mental Health</span><h2>Mental health and wellbeing for every age</h2><p>Check how you are doing, get self-help, and reach the right professional — from infancy to old age.</p></div><button class="btn mh-sos" data-mh="tab" data-t="help">🆘 Urgent help</button></div>
   ${profileBar()}${p&&!M.edit?`<div class="mh-tabs" role="tablist">${TABS.map(([k,l])=>`<button role="tab" aria-selected="${M.tab===k}" class="${M.tab===k?'on':''}" data-mh="tab" data-t="${k}">${l}</button>`).join('')}</div>
   <div class="mh-pane">${({you,check,assess,prog,ai,help,rep})[M.tab]()}</div>`:''}`}
 function paint(){const el=document.getElementById('mh');if(el){el.innerHTML=body();const m=document.getElementById('mh-msgs');if(m)m.scrollTop=m.scrollHeight}}

 /* ---------- AI companion ---------- */
 let SM=null;try{(window.claude&&window.claude.use?window.claude.use('sample'):Promise.resolve(null)).then(x=>{SM=x;if(!x){M.noai=true;paint()}})}catch(e){M.noai=true}
 const RISK=/suicid|kill myself|end my life|want to die|better off dead|self.?harm|cut myself|hurt myself|overdose|khudkushi|aatmahatya|आत्महत्या|मरना चाहत|जान दे|marna chahta|marna chahti|jeena nahi/i;
 const SYS=`You are the SETU wellbeing companion inside a public health portal (${P.co?P.co.n:'India'}). You talk with an adult. Be warm, brief (under 120 words), plain-language, non-judgemental.
Rules: never diagnose, never name a disorder as what the person has, never suggest, change or comment on medicines or doses, never replace a professional. Suggest evidence-based self-help (breathing, grounding, behavioural activation, worry time, sleep routine, problem-solving, social connection) and the SETU tools: PHQ-9, GAD-7, WHO-5, K10, PSS-10, mood check-in, programmes. Encourage professional help when problems are moderate, lasting or affecting daily life.
If the person mentions suicide, self-harm, harming others, abuse or danger: respond with care, encourage them to contact ${(CRISIS[P.cc]||[['Emergency','112']]).slice(0,2).map(x=>x[0]+' '+x[1]).join(' or ')} now and to stay with someone they trust; do not give any method details. Do not claim a human is monitoring. Reply in the language the person uses.`;
 async function send(txt,prep){if(!SM||M.busy||!txt.trim())return;const crisis=RISK.test(txt);M.chat.push({r:'u',c:txt.trim()});M.busy=true;paint();
  const msgs=[{role:'user',content:SYS+'\n\n---\n'+(prep?'Help me prepare for a mental health consultation: ask me one question at a time about my main concern, how long it has lasted, sleep, appetite, energy, stress, alcohol or drugs, and what I want help with, then give me a short summary to show the professional.':'')}];
  msgs.push({role:'assistant',content:'Understood. I will follow these rules.'});
  M.chat.slice(-12).forEach(m=>msgs.push({role:m.r==='u'?'user':'assistant',content:m.c}));
  try{const r=await SM(msgs,{cache:false,modelTier:'default'});M.chat.push({r:'a',c:(r&&r.text||'').trim()||'I am here with you.',crisis})}
  catch(e){M.chat.push({r:'a',c:e&&e.code==='not_granted'?'The companion needs permission to use Claude. You can still use the check-in, programmes and helplines.':'Sorry, I could not reply just now. Please try again in a moment.',crisis})}
  M.busy=false;save();paint()}

 /* ---------- events ---------- */
 let btimer=null;
 function breath(on){clearInterval(btimer);M.breath=on;paint();if(!on)return;const ph=['Breathe in','Hold','Breathe out','Hold'];let i=0,c=0;
  btimer=setInterval(()=>{const el=document.getElementById('mh-bt');if(!el){clearInterval(btimer);M.breath=false;return}i=(i+1)%4;if(i===0)c++;el.textContent=ph[i];el.parentElement.className='mh-breath s'+i;if(c>=6){breath(false)}},4000)}
 document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('#mh [data-mh]');if(!b)return;const a=b.dataset.mh;e.preventDefault();
  if(a==='tab'){M.tab=b.dataset.t;M.res=null;M.tool=null}
  else if(a==='concern'){M.concern=M.concern===b.dataset.k?null:b.dataset.k}
  else if(a==='psave'){const n=document.getElementById('mh-n').value.trim(),d=document.getElementById('mh-d').value,x=document.getElementById('mh-x').value,pp=document.getElementById('mh-pp').checked,cs=document.getElementById('mh-cs').checked;
   if(!d||new Date(d)>new Date())return alertMsg('Please enter a valid date of birth.');if(!cs)return alertMsg('Please tick the consent box to continue.');
   let p=M.edit==='new'?null:prof();if(!p){p={id:'p'+Date.now()};DB.profiles.push(p)}Object.assign(p,{name:n||'Me',dob:d,sex:x,peri:pp,consent:true});M.pid=p.id;M.edit=false;M.tab='you';M.concern=null;save()}
  else if(a==='pcancel'){if(M.edit==='new')M.pid=M._prev;M.edit=false}
  else if(a==='pedit'){M.edit=true}
  else if(a==='padd'){M.edit='new';const cur=M.pid;M.pid=null;M._prev=cur}
  else if(a==='mood'){const v=+b.dataset.v;let m=DB.moods.find(x=>x.pid===M.pid&&x.d===today());if(!m){m={pid:M.pid,d:today()};DB.moods.push(m)}m.m=v;save()}
  else if(a==='msave'){let m=DB.moods.find(x=>x.pid===M.pid&&x.d===today());if(!m){m={pid:M.pid,d:today(),m:3};DB.moods.push(m)}m.s=document.getElementById('mh-sl').value;m.n=document.getElementById('mh-j').value.slice(0,1000);save();if(RISK.test(m.n)){M.tab='help'}}
  else if(a==='start'){const k=b.dataset.k;if(!T[k]||!eligible(k,prof()))return alertMsg('This questionnaire is not for this age group.');M.tab='assess';M.tool=k;M.i=0;M.ans=[];M.res=null}
  else if(a==='ans'){M.ans[M.i]={j:+b.dataset.j};const t=T[M.tool];
   if(M.tool==='phq9'&&M.i===8&&+b.dataset.j>0){} if(M.i<nQ(t)-1)M.i++;else finish()}
  else if(a==='qback'){M.i=Math.max(0,M.i-1)}
  else if(a==='qquit'){M.tool=null;M.ans=[];M.i=0}
  else if(a==='rdone'){M.res=null}
  else if(a==='pstart'){const k=b.dataset.k,x=PRG.find(p=>p[0]===k);DB.progs[M.pid]={id:k,len:+(b.dataset.n||x[4][0]),start:Date.now(),done:[]};M.tab='prog';save()}
  else if(a==='pday'){const c=DB.progs[M.pid];if(c&&!c.done.includes(+b.dataset.d))c.done.push(+b.dataset.d);save()}
  else if(a==='pstop'){delete DB.progs[M.pid];save()}
  else if(a==='breath'){return breath(!M.breath)}
  else if(a==='send'){const i=document.getElementById('mh-in');return send(i.value)}
  else if(a==='aiprep'){return send('I would like help preparing for a consultation.',true)}
  else if(a==='aiclear'){M.chat=[]}
  else if(a==='near'){const n=document.getElementById('sd-near');if(n){n.scrollIntoView({behavior:'smooth'});return}}
  else if(a==='report'){const r=document.createElement('div');r.innerHTML=reportHtml(b.dataset.id);document.body.appendChild(r.firstChild);document.body.classList.add('mh-print');
   setTimeout(()=>{try{window.print()}catch(x){}setTimeout(()=>{document.body.classList.remove('mh-print');const x=document.getElementById('mh-report');if(x)x.remove()},500)},50);return}
  else if(a==='wipe'){if(!b.dataset.sure){b.dataset.sure=1;b.textContent='Tap again to delete everything for this person';return}
   DB.results=DB.results.filter(r=>r.pid!==M.pid);DB.moods=DB.moods.filter(r=>r.pid!==M.pid);delete DB.progs[M.pid];save()}
  paint()});
 document.addEventListener('change',e=>{if(e.target.dataset&&e.target.dataset.mh==='switch'){M.pid=e.target.value;M.res=null;M.tool=null;M.concern=null;M.chat=[];paint()}});
 document.addEventListener('keydown',e=>{if(e.target.id==='mh-in'&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();send(e.target.value)}});
 function alertMsg(m){const el=document.querySelector('#mh .mh-card');if(el){let w=el.querySelector('.mh-warn.tmp');if(!w){w=document.createElement('p');w.className='mh-warn tmp';el.appendChild(w)}w.textContent=m}}
 /* ---------- mount inside the mental health dashboards ---------- */
 const omod=window.modPage;
 window.modPage=function(){const h=omod.apply(this,arguments);if(!['mental','nmhp'].includes(S.mod))return h;
  return h.replace('<div id="sd-body">','<div id="sd-body"><div class="sd-sec mh" id="mh">'+body()+'</div>')};
 const st=document.createElement('style');
 st.textContent=`.mh{gap:16px}.mh-top{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;flex-wrap:wrap}.mh-top h2{font-size:26px!important}.mh-top p{margin:4px 0 0;color:#4A5568}
 .mh-eye{font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#1A73E8}
 .mh .btn{min-height:42px}.mh-pri{font-weight:800!important;border-color:#14213D!important}.mh-sos{border-color:#C62828!important;color:#C62828!important;font-weight:800}
 .mh-card{border:1px solid #E1E8F2;border-radius:16px;padding:16px 18px;background:#fff;display:flex;flex-direction:column;gap:10px}.mh-card h3{margin:0;font-size:19px;color:#14213D}.mh-card h4{margin:6px 0 0;font-size:16px}
 .mh-soft{background:#F5F9FE}.mh-s{margin:0;color:#5D6D82;font-size:13.5px;line-height:1.5}.mh-note{margin:0;font-size:14px;color:#33445C;background:#F5F7FA;border-radius:10px;padding:10px 12px}
 .mh-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}.mh-form label,.mh-lab{display:flex;flex-direction:column;gap:6px;font-weight:600;font-size:14px}.mh .inp{min-height:44px;font-size:16px}
 .mh-ck{display:flex!important;flex-direction:row!important;gap:8px;align-items:flex-start;font-weight:500!important;font-size:14px}.mh-ck input{width:20px;height:20px;flex:none;margin-top:1px}
 .mh-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.mh-ok{color:#137333;font-weight:700}
 .mh-prof{display:flex;flex-wrap:wrap;gap:10px;align-items:center;border:1px solid #D6E4F7;background:#F5F9FE;border-radius:14px;padding:10px 14px}.mh-prof>div{flex:1;min-width:180px;display:flex;flex-direction:column}.mh-prof span{color:#5D6D82;font-size:14px}.mh-prof select{max-width:220px}
 .mh-tabs{display:flex;gap:6px;overflow-x:auto;border-bottom:1px solid #E1E8F2;padding-bottom:2px}.mh-tabs button{flex:none;border:0;background:none;padding:10px 14px;font:700 15px/1.2 inherit;color:#4A5568;border-bottom:3px solid transparent;cursor:pointer}.mh-tabs button.on{color:#1A73E8;border-bottom-color:#1A73E8}
 .mh-pane{display:flex;flex-direction:column;gap:14px}
 .mh-chips{display:flex;flex-wrap:wrap;gap:8px}.mh-chips button{border:1px solid #D1D5DB;background:#fff;border-radius:999px;padding:9px 14px;font:600 14px/1.2 inherit;cursor:pointer;color:#14213D}.mh-chips button.on{border-color:#1A73E8;color:#1A73E8;box-shadow:inset 0 0 0 1px #1A73E8}
 .mh-con{border-top:1px solid #EEF2F7;padding-top:10px;display:flex;flex-direction:column;gap:10px}.mh-g3{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.mh-g3>div{border:1px solid #EEF2F7;border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:6px;font-size:14px}
 .mh-lk{background:none;border:0;padding:0;color:#1A73E8;font:700 14px/1.35 inherit;text-align:left;cursor:pointer}
 .mh-qa{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}.mh-qa button{border:1px solid #E1E8F2;background:#fff;border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:6px;align-items:flex-start;font:700 15px/1.25 inherit;color:#14213D;cursor:pointer}.mh-qa span{font-size:26px}
 .mh-crisis{border:2px solid #C62828;background:#FFF5F5;border-radius:16px;padding:16px 18px;display:flex;flex-direction:column;gap:8px}.mh-crisis h3{margin:0;color:#8E1B1B;font-size:18px}.mh-crisis p{margin:0}
 .mh-cl{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:8px}.mh-call{display:flex;flex-direction:column;border:1px solid #F1C4C4;background:#fff;border-radius:12px;padding:10px 12px;text-decoration:none;color:#14213D}.mh-call b{font-size:20px;color:#C62828}.mh-call span{font-size:13px}
 .mh-mood{display:flex;gap:8px;flex-wrap:wrap}.mh-mood button{flex:1;min-width:84px;border:1px solid #D1D5DB;background:#fff;border-radius:14px;padding:10px 6px;display:flex;flex-direction:column;align-items:center;gap:4px;font:600 13px/1.2 inherit;cursor:pointer}.mh-mood span{font-size:30px}.mh-mood button.on{border-color:#1A73E8;background:#E8F0FE}
 .mh-bars{display:flex;gap:6px;align-items:flex-end;height:140px}.mh-bars>div{flex:1;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:4px}.mh-bars i{display:block;width:100%;max-width:26px;border-radius:6px 6px 2px 2px;background:#C9D7EA}.mh-bars i.m1{background:#9DB4D6}.mh-bars i.m2{background:#7FA2D6}.mh-bars i.m3{background:#5D8FDA}.mh-bars i.m4{background:#3B7DE0}.mh-bars i.m5{background:#1A73E8}.mh-bars i.e{background:#EEF2F7}.mh-bars span{font-size:11px;color:#5D6D82}
 .mh-warn{margin:0;background:#FFF6E5;border:1px solid #F2D9A6;border-radius:10px;padding:10px 12px;color:#6B3D00;font-size:14px}
 .mh-tl,.mh-pl{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:10px}.mh-ti,.mh-pi{border:1px solid #EEF2F7;border-radius:12px;padding:12px;display:flex;gap:10px;justify-content:space-between;align-items:center}.mh-pi{flex-direction:column;align-items:flex-start}
 .mh-ti>div,.mh-pi{display:flex;flex-direction:column;gap:3px}.mh-ti span,.mh-pi span{font-size:14px;color:#33445C}.mh-ti small{color:#5D6D82}
 .mh-lic{margin:0;padding-left:18px;display:flex;flex-direction:column;gap:8px;font-size:14px}.mh-lic span{color:#5D6D82}
 .mh-qh{display:flex;justify-content:space-between;align-items:center;font-weight:700;color:#4A5568}.mh-pb{height:8px;background:#EEF2F7;border-radius:99px;overflow:hidden}.mh-pb i{display:block;height:100%;background:#1A73E8}
 .mh-stem{margin:0;color:#5D6D82}.mh-q{font-size:21px!important;line-height:1.35}.mh-opts{display:flex;flex-direction:column;gap:8px}.mh-opts button{text-align:left;border:1px solid #D1D5DB;background:#fff;border-radius:12px;padding:14px 16px;font:600 16px/1.3 inherit;cursor:pointer;color:#14213D}.mh-opts button:hover,.mh-opts button.on{border-color:#1A73E8;background:#E8F0FE}
 .mh-band{margin:0;display:inline-block;align-self:flex-start;padding:6px 12px;border-radius:999px;font-weight:800}.mh-band.sm{padding:3px 9px;font-size:13px}.mh-band.ok{background:#E6F4EA;color:#137333}.mh-band.mild{background:#FFF6E5;color:#8A4B00}.mh-band.mod{background:#FDECEA;color:#B3261E}.mh-band.high{background:#B3261E;color:#fff}
 .mh-path{margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px}
 .mh-ex{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px}.mh-ex>div{border:1px solid #EEF2F7;border-radius:12px;padding:12px}.mh-ex p{margin:4px 0 8px;font-size:14px;color:#33445C}
 .mh-breath{display:flex;align-items:center;gap:12px;margin-top:8px}.mh-breath i{width:40px;height:40px;border-radius:50%;background:#1A73E8;transition:transform 4s linear;transform:scale(.6)}.mh-breath.s0 i,.mh-breath.s1 i{transform:scale(1.2)}.mh-breath span{font-weight:800}
 .mh-msgs{max-height:360px;overflow:auto;display:flex;flex-direction:column;gap:8px;padding:4px}.mh-m{max-width:85%;padding:10px 12px;border-radius:14px;font-size:15px;line-height:1.45}.mh-m.a{background:#F1F5FB;align-self:flex-start}.mh-m.u{background:#1A73E8;color:#fff;align-self:flex-end}
 .mh-send{display:flex;gap:8px}.mh-send textarea{flex:1}
 .mh-pros{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:8px}.mh-pros>div{border:1px solid #EEF2F7;border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:3px}.mh-pros span{font-size:13.5px;color:#4A5568}
 .mh-gov{margin:0;padding-left:18px;display:flex;flex-direction:column;gap:6px}.mh-gov b{margin-right:6px}
 .mh-tb{width:100%;border-collapse:collapse;font-size:14px}.mh-tb th,.mh-tb td{text-align:left;padding:8px;border-bottom:1px solid #EEF2F7}
 #mh-report{display:none}
 @media print{body.mh-print>*:not(#mh-report){display:none!important}body.mh-print #mh-report{display:block!important;font:13px/1.45 Arial,sans-serif;color:#000;padding:10px}#mh-report h1{font-size:20px}#mh-report h2{font-size:15px;margin-top:16px}#mh-report table{width:100%;border-collapse:collapse}#mh-report td,#mh-report th{border:1px solid #999;padding:4px;text-align:left}#mh-report .src{font-size:11px;color:#444}}
 @media(max-width:760px){.mh-g3{grid-template-columns:1fr}.mh-q{font-size:18px!important}.mh-tb{font-size:13px}}`;
 document.head.appendChild(st);
})();
