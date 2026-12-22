(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory();else root.NRCPCore=factory();})(typeof self!="undefined"?self:this,function(){
"use strict";
var ROLES={CITIZEN:"Citizen",ASHA:"ASHA / ANM",FACILITY:"Medical Officer / CHO",DISTRICT:"Block / District Officer",SYSTEM:"System Administrator"};
function fail(msg,code){var e=new Error(msg);e.code=code||"VALIDATION";throw e;}
function clean(v){return String(v==null?"":v).trim();}
function required(v,label,max){v=clean(v);if(!v)fail(label+" is required.");if(v.length>(max||150)||/[<>\x00-\x1f]/.test(v))fail(label+" is invalid.");return v;}
function date(v,label){v=clean(v);if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||isNaN(Date.parse(v+"T00:00:00Z"))||new Date(v+"T00:00:00Z").toISOString().slice(0,10)!==v)fail(label+" must be YYYY-MM-DD.");return v;}
function addDays(s,n){var d=new Date(s+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
function clone(v){return JSON.parse(JSON.stringify(v));}
function newState(){return {schema:1,seq:1,cases:[],audit:[],monthly:[],version:0};}
function rid(db){return "RB-"+String(db.seq++).padStart(6,"0");}
function audit(db,actor,action,target,detail,now){var previous=db.audit.length?db.audit[db.audit.length-1].hash:"GENESIS";var row={at:now,actor:actor.id,action:action,target:target,detail:String(detail||"").slice(0,300),previous:previous};row.hash=requireHash(row);db.audit.push(row);}
function requireHash(row){var s=JSON.stringify(row);var h=0x811c9dc5;for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=(h+((h<<1)+(h<<4)+(h<<7)+(h<<8)+(h<<24)))>>>0;}return ("00000000"+h.toString(16)).slice(-8);}
function assess(input,now){
 var exposed=clean(input.exposure),wild=clean(input.wild)==="true"||clean(input.wild)==="yes",prev=clean(input.previous)==="true"||clean(input.previous)==="yes",immune=clean(input.immunocompromised)==="true"||clean(input.immunocompromised)==="yes",repeat=clean(input.repeatWithin3)==="true"||clean(input.repeatWithin3)==="yes";
 var route=clean(input.route)||"Intradermal";
 if(!["Touched/licked unbroken skin","Nibble/small scratch no bleeding","Bite/scratch bled or broken skin/mucosa/bat"].includes(exposed))fail("Choose a valid exposure.");
 var category="I";
 if(exposed==="Nibble/small scratch no bleeding")category="II";
 if(exposed==="Bite/scratch bled or broken skin/mucosa/bat")category="III";
 if(wild)category="III";
 if(repeat){return {category:"I",repeatWashOnly:true,previous:true,route:route,immunocompromised:immune,rigRequired:false,doseOffsets:[],completedBy:now,nextDue:"",message:"Repeat exposure within 3 months of a completed course: wash the wound thoroughly. Additional vaccine is generally not needed; seek clinical review."};}
 var rigRequired=false,doseOffsets=[];
 if(category==="I")doseOffsets=[];
 else if(prev)doseOffsets=[0,3];
 else if(category==="II"){rigRequired=immune;doseOffsets=route==="Intramuscular"?[0,3,7,14,28]:[0,3,7,28];}
 else {rigRequired=true;doseOffsets=route==="Intramuscular"?[0,3,7,14,28]:[0,3,7,28];}
 var last=doseOffsets[doseOffsets.length-1]||0;
 return {category:category,repeatWashOnly:false,previous:prev,route:route,immunocompromised:immune,rigRequired:rigRequired,doseOffsets:doseOffsets,completedBy:last?addDays(now,last):now,nextDue:doseOffsets.length?addDays(now,doseOffsets[0]):"",message:category==="I"?"No vaccine needed.":"Treatment course calculated."};
}
function statusFor(c,now){
 if(c.closed)return "Course completed";
 if(c.repeatWashOnly)return "Course completed";
 if(!c.doses||c.doses.length===0)return "Bitten";
 var planned=c.plan||[];
 var recorded=c.doses.map(function(d){return d.label;});
 var next=planned.filter(function(p){return recorded.indexOf(p.label)<0;})[0];
 if(!next)return "Course completed";
 if(next.dueDate<now)return "Missed a dose";
 return "On vaccine course";
}
function roleAllowed(actor,role){return !!actor&&(actor.role===role||actor.role==="SYSTEM");}
function apply(db,actor,action,input,options){
 input=input||{};options=options||{};var now=(options.now||new Date().toISOString()).slice(0,10);
 if(action==="assess"){var a=assess(input,now);return clone(a);}
 if(action==="registerCase"){
  if(!roleAllowed(actor,"ASHA")&&!roleAllowed(actor,"FACILITY")&&!roleAllowed(actor,"SYSTEM"))fail("Register cases only as ASHA/ANM or facility staff.","FORBIDDEN");
  var assessment=assess(input,now), name=required(input.name,"Patient name",100), village=required(input.village,"Village",100), district=required(input.district,"District",100), facility=required(input.facility,"Facility",100);
   var sex=required(input.sex,"Sex",20);if(!["F","M","Other","Unknown"].includes(sex))fail("Choose a valid sex.");
   var age=Number(input.age);if(!Number.isInteger(age)||age<0||age>120)fail("Age must be a whole number from 0 to 120.","VALIDATION");
  var plan=assessment.doseOffsets.map(function(offset){return {label:"Day "+offset,dueDate:addDays(now,offset),given:false,givenOn:null,givenBy:""};});
  var c={id:rid(db),name:name,phone:clean(input.phone).slice(0,20),sex:sex,age:age,district:district,village:village,facility:facility,animal:required(input.animal,"Exposed animal",60),exposure:assessment.category,route:assessment.route,previous:assessment.previous,repeatWashOnly:assessment.repeatWashOnly,immunocompromised:assessment.immunocompromised,wild:clean(input.wild)==="true"||clean(input.wild)==="yes",rigRequired:assessment.rigRequired,rigStatus:assessment.rigRequired?"Pending":"Not needed",washed:clean(input.washed)==="Yes",status:"Bitten",plan:plan,doses:[],refer:assessment.rigRequired?"District hospital anti-rabies clinic":"",closed:false,createdAt:now,history:[{at:now,action:"Registered",by:actor.name||actor.id}]};
  if(c.repeatWashOnly||c.exposure==="I")c.status="Course completed";
  db.cases.push(c);audit(db,actor,action,c.id,c.status,now);return clone(c);
 }
 var c=db.cases.find(function(x){return x.id===required(input.caseId,"Case ID",30);});if(!c)fail("Case not found.","NOT_FOUND");
 if(action==="recordDose"){
  if(!roleAllowed(actor,"ASHA")&&!roleAllowed(actor,"FACILITY")&&!roleAllowed(actor,"SYSTEM"))fail("Dose recording is restricted.","FORBIDDEN");
  var label=required(input.label,"Dose",20);
  var p=c.plan.find(function(x){return x.label===label;});if(!p)fail("This dose is not in the selected course.","INVALID_STATE");
  if(p.given)fail("This dose is already recorded.","CONFLICT");
  var position=c.plan.indexOf(p);
  if(position>0&&c.plan.slice(0,position).some(function(previous){return !previous.given;}))fail("Record doses in sequence; the previous dose must be saved first.","INVALID_STATE");
  var givenOn=date(input.givenOn||now,"Dose date");
  if(givenOn>now)fail("Dose date cannot be in the future.","VALIDATION");
  if(label==="Day 0"){
  c.plan.forEach(function(p){var offset=Number(p.label.replace("Day ",""));p.dueDate=addDays(givenOn,offset);});
  }
  p.given=true;p.givenOn=givenOn;p.givenBy=actor.name||actor.id;c.doses.push({label:label,givenOn:givenOn,givenBy:p.givenBy});c.status=statusFor(c,givenOn);c.history.push({at:now,action:"Dose recorded",by:p.givenBy,detail:label+" on "+givenOn});
  if(c.doses.length===c.plan.length)c.closed=true,c.status="Course completed";
  audit(db,actor,action,c.id,label+" "+givenOn,now);return clone(c);
 }
 if(action==="recordRIG"){
  if(!roleAllowed(actor,"FACILITY")&&!roleAllowed(actor,"SYSTEM"))fail("RIG is restricted to medical facilities.","FORBIDDEN");
  if(!c.rigRequired)fail("RIG is not required for this case.","INVALID_STATE");
  var rig=clean(input.status);if(!["Given","Not available — referred"].includes(rig))fail("Choose a valid RIG status.");
  c.rigStatus=rig;c.refer=rig==="Not available — referred"?"District hospital anti-rabies clinic":"";c.history.push({at:now,action:"RIG status recorded",by:actor.name||actor.id,detail:rig});audit(db,actor,action,c.id,rig,now);return clone(c);
 }
 if(action==="closeCase"){
  if(!roleAllowed(actor,"FACILITY")&&!roleAllowed(actor,"SYSTEM"))fail("Closing is restricted to facilities.","FORBIDDEN");
  if(c.plan&&c.plan.some(function(p){return !p.given;}))fail("Cannot mark the course complete until every planned vaccine dose is recorded.","INVALID_STATE");
  if(c.rigRequired&&c.rigStatus==="Pending")fail("Record RIG as given or unavailable/referred before closing.","INVALID_STATE");
  c.closed=true;c.status="Course completed";c.history.push({at:now,action:"Course marked complete",by:actor.name||actor.id});audit(db,actor,action,c.id,"Course completed",now);return clone(c);
 }
 fail("Unknown NRCP action.","NOT_FOUND");
}
function refreshStatuses(db,now){
 db.cases.forEach(function(c){c.status=statusFor(c,now);if(c.plan&&c.plan.length&&c.doses.length===c.plan.length)c.status="Course completed";});
 return clone(db);
}
function project(db,actor,now){
 var isDistrict=actor&&actor.role==="DISTRICT";var isFacility=actor&&actor.role==="FACILITY";var isAsha=actor&&actor.role==="ASHA";var isSystem=actor&&actor.role==="SYSTEM";
 var cases=db.cases.filter(function(c){
  if(isDistrict||isSystem)return true;if(isFacility)return c.facility===actor.facility;if(isAsha)return c.village===actor.village||c.facility===actor.facility;return false;
 });
 refreshStatuses({cases:cases},now);
 var completed=cases.filter(function(c){return c.status==="Course completed";}).length,missed=cases.filter(function(c){return c.status==="Missed a dose";}).length;
 var due=cases.filter(function(c){var next=c.plan&&c.plan.find(function(p){return !p.given;});return next&&next.dueDate>=now&&next.dueDate<=addDays(now,7);});
 return {version:db.version,cases:cases,kpis:{total:cases.length,completed:completed,missed:missed,completionRate:cases.length?Math.round(completed/cases.length*100):0,dueThisWeek:due.length}};
}
function csv(db,month){
 var header=["Case ID","Registration date","Name","District","Village","Facility","Animal","Exposure category","Route","Previously vaccinated","RIG required","RIG status","Current status","Wound washed","Missed dose","Due this week"];
 var rows=[header];
 var now=new Date().toISOString().slice(0,10);
 db.cases.forEach(function(c){var missed=c.status==="Missed a dose",next=c.plan&&c.plan.find(function(p){return !p.given;}),due=next&&next.dueDate>=now&&next.dueDate<=addDays(now,7);rows.push([c.id,c.createdAt,c.name,c.district,c.village,c.facility,c.animal,c.exposure,c.route,c.previous?"Yes":"No",c.rigRequired?"Yes":"No",c.rigStatus,c.status,c.washed?"Yes":"No",missed?"Yes":"No",due?"Yes":"No"]);});
 return rows.map(function(r){return r.map(function(v){var s=String(v==null?"":v).replace(/"/g,'""');if(/^[=+@\\t\\r]/.test(s))s="'"+s;return '"'+s+'"';}).join(",");}).join("\r\n");
}
function treatmentCard(c){
 return ["Rabies bite treatment card","Case "+c.id,"Name "+c.name,"Facility "+c.facility,"Category "+c.exposure,"Route "+c.route,"RIG "+c.rigStatus].concat(c.plan.map(function(p){return p.label+" due "+p.dueDate+(p.given?" — given "+p.givenOn:" — pending");}));
}
return {ROLES:ROLES,newState:newState,assess:assess,statusFor:statusFor,apply:apply,refreshStatuses:refreshStatuses,project:project,csv:csv,treatmentCard:treatmentCard,addDays:addDays};
});
