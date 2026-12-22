(function(){
"use strict";
var root=document.getElementById("ntcp-root");
var appScript=document.currentScript,basePath="";
if(appScript&&appScript.src){basePath=new URL(appScript.src,location.href).pathname.replace(/\/assets\/js\/ntcp-app\.js$/,"");if(basePath==="/")basePath="";}
var api={csrf:"",get:function(url){return request("GET",url);},post:function(url,body){return request("POST",url,body);}};
function request(method,url,body){
 return fetch(basePath+url,{method:method,headers:Object.assign({Accept:"application/json"},body?{"Content-Type":"application/json","X-CSRF-Token":api.csrf}:{}),credentials:"same-origin",body:body?JSON.stringify(body):undefined}).then(function(response){
  if(response.status===204)return null;
  return response.json().catch(function(){throw new Error("Invalid server response.");}).then(function(data){if(!response.ok){var error=new Error(data.error&&data.error.message||"Request failed.");error.status=response.status;throw error;}return data;});
 });
}
function start(user,view){NTCPUI.mount(root,api,user,view).render();}
api.get("/api/session").then(function(session){
 api.csrf=session.csrf||"";
 return api.get("/api/state").then(function(result){start(result.user,result.view);});
}).catch(function(error){
 if(error.status===401){start({id:"public",name:"Citizen",role:"CITIZEN"},{clients:[],kpis:{}});return;}
 root.innerHTML='<section class="load-error"><h1>NTCP is temporarily unavailable</h1><p></p><button type="button">Try again</button></section>';
 root.querySelector("p").textContent=String(error.message||"Unable to load the module.");
 root.querySelector("button").onclick=function(){location.reload();};
});
})();
