(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory();else root.NTCPCore=factory();})(typeof self!="undefined"?self:this,function(){
"use strict";
var ROLES={CITIZEN:"Citizen",ASHA:"ASHA / ANM",COUNSELLOR:"Tobacco cessation counsellor",FACILITY:"Medical Officer / CHO",DISTRICT:"Block / District Officer",SYSTEM:"System Administrator"};
var SYMPTOMS=["White or red patch in the mouth","Mouth ulcer not healing in 2 weeks","Difficulty opening the mouth","Cough for 2 weeks or more","Breathlessness on walking"];
var nodeCrypto=typeof require==="function"?require("node:crypto"):null;
function fail(msg,code){var e=new Error(msg);e.code=code||"VALIDATION";throw e;}
function clean(v){return String(v==null?"":v).trim();}
function required(v,label,max){v=clean(v);if(!v)fail(label+" is required.");if(v.length>(max||150)||/[<>\x00-\x1f]/.test(v))fail(label+" is invalid.");return v;}
function date(v,label){v=clean(v);if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||isNaN(Date.parse(v+"T00:00:00Z"))||new Date(v+"T00:00:00Z").toISOString().slice(0,10)!==v)fail(label+" must be YYYY-MM-DD.");return v;}
function addDays(s,n){var d=new Date(s+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
function clone(v){return JSON.parse(JSON.stringify(v));}
function newState(){return {schema:1,seq:1,clients:[],audit:[],version:0};}
function rid(db){return "NT-"+String(db.seq++).padStart(6,"0");}
function hash(row){var s=JSON.stringify(row);if(nodeCrypto)return nodeCrypto.createHash("sha256").update(s,"utf8").digest("hex");var h=0x811c9dc5;for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=(h+((h<<1)+(h<<4)+(h<<7)+(h<<8)+(h<<24)))>>>0;}return ("00000000"+h.toString(16)).slice(-8);}
function audit(db,actor,action,target,detail,now){var previous=db.audit.length?db.audit[db.audit.length-1].hash:"GENESIS";var row={at:now,actor:actor.id,action:action,target:target,detail:String(detail||"").slice(0,300),previous:previous};row.hash=hash(row);db.audit.push(row);}
function assess(input){
 input=input||{};
 var first=clean(input.first),daily=clean(input.daily),ready=clean(input.ready);
 var firstPoints={"After 60 minutes":0,"31–60 minutes":1,"6–30 minutes":2,"Within 5 minutes":3};
 var dailyPoints={"10 or less":0,"11–20":1,"21–30":2,"More than 30":3};
 if(!Object.prototype.hasOwnProperty.call(firstPoints,first))fail("Choose how soon after waking tobacco is used.");
 if(!Object.prototype.hasOwnProperty.call(dailyPoints,daily))fail("Choose the daily tobacco-use frequency.");
 if(!["Yes","Not sure","No"].includes(ready))fail("Choose a quit-readiness response.");
 var symptoms=Array.isArray(input.symptoms)?input.symptoms.map(clean):[];
 if(symptoms.some(function(s){return SYMPTOMS.indexOf(s)<0;}))fail("Choose symptoms from the list.");
 var score=firstPoints[first]+dailyPoints[daily],dependence=score>=5?"High":score>=2?"Moderate":"Low";
 var referral=symptoms.length>0;
 return {score:score,maxScore:6,dependence:dependence,ready:ready,symptoms:symptoms,clinicalReview:referral,referral:referral?"A clinician should assess the reported mouth or breathing symptom promptly. This screen does not diagnose a condition.":"",quitline:"1800-112-356",missedCall:"011-22901701",advice:ready==="Yes"?"Offer a quit plan and follow-up; counselling and support can help.":"Offer brief, non-judgmental counselling and revisit readiness."};
}
function allowed(actor,roles){return !!actor&&(roles.indexOf(actor.role)>=0||actor.role==="SYSTEM");}
function canAccess(client,actor){
 if(!client||!actor)return false;
 if(actor.role==="SYSTEM")return true;
 if(actor.role==="DISTRICT")return !!actor.district&&client.district===actor.district;
 if(actor.role==="FACILITY"||actor.role==="COUNSELLOR")return !!actor.facility&&client.facility===actor.facility;
 if(actor.role==="ASHA")return (!!actor.village&&client.village===actor.village)|| (!!actor.facility&&client.facility===actor.facility);
 return false;
}
function apply(db,actor,action,input,options){
 input=input||{};options=options||{};var now=(options.now||new Date().toISOString()).slice(0,10);
 if(action==="assess")return clone(assess(input));
 if(action==="enroll"){
  if(!allowed(actor,["ASHA","COUNSELLOR","FACILITY"]))fail("Only authorized outreach or facility staff can enroll clients.","FORBIDDEN");
  if(clean(input.consent)!=="yes")fail("Client consent is required before enrollment.");
  var screening=assess(input),name=required(input.name,"Client name",100),district=required(input.district,"District",100),village=required(input.village,"Village",100),facility=required(input.facility,"Facility",100);
  if(actor.role==="COUNSELLOR"||actor.role==="FACILITY"){if(facility!==actor.facility)fail("You can only enroll clients at your assigned facility.","FORBIDDEN");}
  if(actor.role==="ASHA"&&!((actor.village&&village===actor.village)||(actor.facility&&facility===actor.facility)))fail("You can only enroll clients in your assigned village or facility.","FORBIDDEN");
  var sex=required(input.sex,"Sex",20);if(!["F","M","Other","Prefer not to say"].includes(sex))fail("Choose a valid sex.");
  var age=Number(input.age);if(!Number.isInteger(age)||age<5||age>120)fail("Age must be a whole number from 5 to 120.");
  var product=required(input.product,"Tobacco product",80),dailyUse=Number(required(input.dailyUse,"Daily use",12));if(!Number.isInteger(dailyUse)||dailyUse<0||dailyUse>500)fail("Daily use must be a whole number from 0 to 500.");
  var yearsUsing=Number(input.yearsUsing||0);if(!Number.isInteger(yearsUsing)||yearsUsing<0||yearsUsing>100)fail("Years using tobacco must be a whole number from 0 to 100.");
  var contact=clean(input.phone);if(contact&&(!/^[+0-9 ().-]{7,24}$/.test(contact)))fail("Enter a valid contact number or leave it blank.");
  var status=screening.ready==="Yes"?"Wants to quit":"Counselling ongoing";
  var c={id:rid(db),name:name,sex:sex,age:age,phone:contact,district:district,village:village,facility:facility,product:product,dailyUse:dailyUse,yearsUsing:yearsUsing,readiness:screening.ready,dependence:screening.dependence,score:screening.score,symptoms:screening.symptoms,clinicalReview:screening.clinicalReview,consent:true,status:status,quitDate:"",quitStarted:"",daysTobaccoFree:0,followUps:[],nextFollowUp:addDays(now,7),referral:screening.clinicalReview?"Clinician review":screening.dependence==="High"?"Tobacco Cessation Centre":"",createdAt:now,history:[{at:now,action:"Enrolled with consent",by:actor.name||actor.id}]};
  db.clients.push(c);audit(db,actor,action,c.id,"Enrolled; "+c.dependence+" dependence",now);return clone(c);
 }
 var c=db.clients.find(function(x){return x.id===required(input.clientId,"Client ID",30);});if(!c||!canAccess(c,actor))fail("Client not found.","NOT_FOUND");
 if(action==="setQuitDate"){
  if(!allowed(actor,["ASHA","COUNSELLOR","FACILITY"]))fail("Quit plans can only be updated by authorized care staff.","FORBIDDEN");
  var quitDate=date(input.quitDate,"Quit date");if(quitDate<now)fail("Quit date cannot be in the past.");
  c.quitDate=quitDate;c.quitStarted=quitDate;c.status="Quit date set";c.nextFollowUp=addDays(quitDate,7);c.history.push({at:now,action:"Quit date set",by:actor.name||actor.id,detail:quitDate});audit(db,actor,action,c.id,quitDate,now);return clone(c);
 }
 if(action==="recordFollowUp"){
  if(!allowed(actor,["ASHA","COUNSELLOR","FACILITY"]))fail("Follow-up can only be recorded by authorized care staff.","FORBIDDEN");
  var visitDate=date(input.visitDate||now,"Visit date");if(visitDate>now)fail("Visit date cannot be in the future.");
  var used=required(input.used,"Recent tobacco use",10);if(!["Yes","No"].includes(used))fail("Choose whether tobacco was used in the last 7 days.");
  var free=Number(required(input.daysFree,"Days without tobacco",8));if(!Number.isInteger(free)||free<0||free>36500)fail("Days without tobacco must be a whole number from 0 to 36500.");
  if(used==="Yes")free=0;
  var craving=required(input.craving,"Craving level",20);if(!["Low","Medium","High"].includes(craving))fail("Choose a valid craving level.");
  var mouth=required(input.mouth,"Mouth check",50);if(!["Normal","Suspicious patch / ulcer","Not checked"].includes(mouth))fail("Choose a valid mouth-check result.");
  var follow={visitDate:visitDate,used:used,daysFree:free,craving:craving,mouth:mouth,note:clean(input.note).slice(0,300),by:actor.name||actor.id};
  c.followUps.push(follow);c.daysTobaccoFree=free;c.status=used==="Yes"?"Relapsed":free>=180?"Quit 6+ months":free>=30?"Quit 1–6 months":free>0?"Quit — first month":c.quitDate?"Quit date set":"Wants to quit";
  c.nextFollowUp=used==="Yes"?addDays(visitDate,7):free>=180?"":free>=30?addDays(visitDate,30):addDays(visitDate,7);
  if(used==="Yes")c.referral="Counselling follow-up";
  if(craving==="High"&&c.referral!=="Clinician review")c.referral="Tobacco Cessation Centre";
  if(mouth==="Suspicious patch / ulcer"){c.referral="CHC / district hospital (oral health assessment)";c.clinicalReview=true;}
  c.history.push({at:now,action:"Follow-up recorded",by:actor.name||actor.id,detail:c.status+"; cravings "+craving});
  audit(db,actor,action,c.id,c.status,now);return clone(c);
 }
 fail("Unknown NTCP action.","NOT_FOUND");
}
function project(db,actor,now){
 now=now||new Date().toISOString().slice(0,10);
 var list=db.clients.filter(function(c){return canAccess(c,actor);});
 var due=list.filter(function(c){return c.nextFollowUp&&c.nextFollowUp<=now;});
 var quit30=list.filter(function(c){return c.daysTobaccoFree>=30;}).length,quit180=list.filter(function(c){return c.daysTobaccoFree>=180;}).length,relapsed=list.filter(function(c){return c.status==="Relapsed";}).length,high=list.filter(function(c){return c.dependence==="High";}).length;
 return {version:db.version||0,clients:clone(list),kpis:{total:list.length,quit30:quit30,quit180:quit180,relapsed:relapsed,highDependence:high,due:due.length,referrals:list.filter(function(c){return !!c.referral;}).length,quitRate:list.length?Math.round(quit180/list.length*100):0}};
}
function csv(clients){
 var rows=[["Client ID","Enrolled","Name","Age","Sex","District","Village","Facility","Tobacco product","Daily use","Dependence","Score","Readiness","Quit date","Days tobacco-free","Status","Next follow-up","Referral"]];
 clients.forEach(function(c){rows.push([c.id,c.createdAt,c.name,c.age,c.sex,c.district,c.village,c.facility,c.product,c.dailyUse,c.dependence,c.score,c.readiness,c.quitDate,c.daysTobaccoFree,c.status,c.nextFollowUp,c.referral]);});
 return rows.map(function(row){return row.map(function(v){var s=String(v==null?"":v).replace(/"/g,'""');if(/^[\u0000-\u0020]*[=+\-@]/.test(s))s="'"+s;return '"'+s+'"';}).join(",");}).join("\r\n");
}
function verifyAudit(entries){var previous="GENESIS";for(var i=0;i<entries.length;i++){var r=entries[i],body={at:r.at,actor:r.actor,action:r.action,target:r.target,detail:r.detail,previous:r.previous};if(r.previous!==previous||r.hash!==hash(body))return false;previous=r.hash;}return true;}
return {ROLES:ROLES,SYMPTOMS:SYMPTOMS,newState:newState,assess:assess,apply:apply,project:project,csv:csv,addDays:addDays,verifyAudit:verifyAudit};
});
