import assert from "node:assert/strict"
import {economize,focus,automation,reduceOutput} from "./utk.mjs"
const msg=(name,id,input,text)=>[
 {role:"assistant",content:[{type:"tool-call",id,input}]},
 {role:"tool",content:[{id,name,type:"tool-result",result:{type:"text",value:text}}]}]
const read={path:"a.js"},skill={id:"build"}
const file="Read file a.js, lines 1-100\n"+"x".repeat(3000)
const e={tools:{skill:{},grep:{},read:{}},messages:[
 ...msg("skill","a",skill,file),...msg("skill","b",skill,file),
 ...msg("read","c",read,file),...msg("edit","d",read,"ok"),
 ...msg("read","e",read,file+"new"),...msg("grep","f",{pattern:"abc"},"matches")]}
const original=structuredClone(e)
economize(e,"Fix a.js")
assert.match(e.messages[3].content[0].result.value,/already loaded/)
assert.match(e.messages[5].content[0].result.value,/superseded/)
assert.equal(e.messages[9].content[0].result.value,file+"new")
assert.match(e.tools.grep.description,/Reuse unchanged/)
const edit={tools:{patch:{description:"Patch"},grep:{}},messages:[]}
economize(edit,"Add an optional numeric option")
assert.match(edit.tools.patch.description,/option omitted/)
assert.equal(edit.tools.grep.description,e.tools.grep.description)
const once=edit.tools.patch.description
economize(edit,"Add an optional numeric option")
assert.equal(edit.tools.patch.description,once)
assert.match(e.tools.read.description,/small changes/)
const raw=structuredClone(original)
economize(raw,"review a.js")
assert.deepEqual(raw,original)
const js="Read file a.js, lines 1-100\n1: function foo(){\n2:   return 1\n3: }\n"+"4: // other\n".repeat(96)
assert.equal(focus(js,"inspect foo"),js)
assert.ok(!focus(js,"inspect foo",75,true).includes("other"))
assert.equal(focus(js,"inspect foo full"),js)
const tap="ok 1 - good\n  ---\n  duration_ms: 1\n  ...\n".repeat(20)+"not ok 21 - failed"
assert.equal(reduceOutput("node --test",tap),"not ok 21 - failed")
const a=automation(10000,{economy:true})
const call={tool:"grep",sessionID:"a",status:"completed",input:{pattern:"hello"}}
a.after(call)
a.before(call)
const ctx={sessionID:"a",tools:{},system:[{text:""}],messages:[]}
a.context(ctx)
assert.match(ctx.system[0].text,/Repeated lookup/)
