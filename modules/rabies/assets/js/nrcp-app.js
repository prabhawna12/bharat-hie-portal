(function(){
"use strict";
var root=document.getElementById("nrcp-root");
var api={csrf:"",get:function(u){return req("GET",u);},post:function(u,b){return req("POST",u,b);}};
function req(method,url,body){
 return fetch(url,{method:method,headers:Object.assign({Accept:"application/json"},body?{"Content-Type":"application/json","X-CSRF-Token":api.csrf}:{}),credentials:"same-origin",body:body?JSON.stringify(body):undefined}).then(function(r){return r.json().catch(function(){throw new Error("Invalid server response.");}).then(function(x){if(!r.ok){var e=new Error(x.error&&x.error.message||"Request failed.");e.status=r.status;throw e;}return x;});});
}
function start(user,view){var ui=NRCPUI.mount(root,api,user,view);ui.render();}
api.get("/api/session").then(function(s){
 api.csrf=s.csrf||"";return api.get("/api/state").then(function(r){start(r.user,r.view);});
}).catch(function(){
 start({id:"public",name:"Citizen",role:"CITIZEN"},{cases:[],kpis:{total:0,completed:0,missed:0,completionRate:0,dueThisWeek:0}});
});
})();
