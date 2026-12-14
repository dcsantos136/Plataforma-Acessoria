import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync, existsSync} from "node:fs";
import {runInNewContext} from "node:vm";
const read=name=>readFileSync(new URL("../"+name,import.meta.url),"utf8");
for(const athlete of [true,false]){
 test("Navegação, papéis e links legados · "+(athlete?"atleta":"treinador"),()=>{
  const nodes={}, links=Array.from({length:4},()=>({setAttribute(){this.current=true},removeAttribute(){this.current=false}}));
  const ctx={window:{},viewParams:()=>new URLSearchParams(),$:k=>nodes[k]??={querySelectorAll:()=>[],insertAdjacentHTML(){}},$$:()=>links};
  runInNewContext(read("assets/navigation.js"),ctx);
  const nav=ctx.window.VetraNav;
  nav.mount(athlete);
  assert.equal(nodes["#main-nav"].innerHTML.match(/<a /g).length,4);
  for(const key of nav.routes(athlete))assert.ok(read("index.html").includes("'"+key+"'"),key);
  for(const k of ["calculator","administration","athlete-profile","athletes"])assert.equal(nav.routes(athlete).includes(k),!athlete);
  for(const k of ["integrations","coaches","running-week"])assert.equal(nav.routes(athlete).includes(k),athlete);
  for(const [key,index] of [["records",athlete?1:2],["dashboard",0],["feedback",3],["conversations",3],["reports",athlete?2:1]]){
    nav.sync(athlete,key);
    assert.equal(links.filter(l=>l.current).length,1);
    assert.ok(links[index].current);
    if(key==="records")assert.match(nodes["#ux-tabs"].innerHTML,/href="#records" aria-current="page"/);
  }
 });
}
test("Arquivos do shell do PWA existem e incluem a nova navegação",()=>{
 const sw=read("sw.js");
 for(const [,file] of sw.split("const SHELL_PATHS")[0].matchAll(/"\/([^"]+)"/g))assert.ok(existsSync(new URL("../"+file.split("?")[0],import.meta.url)),file);
 for(const asset of ["navigation.js","overview.js","navigation.css"])assert.ok(sw.includes("/assets/"+asset));
});