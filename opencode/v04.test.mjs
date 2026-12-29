import assert from "node:assert/strict"
import {automation,focus,optimize} from "./utk.mjs"

const source = ["Read file app.py, lines 1-101",...Array.from({length:97},(_,i)=>i+1+": # other"),
  "98: def score(x):","99:     return x+1","100: def next_fn():","101:     pass"].join("\n")
const short=focus(source,"inspect score")
assert.match(short,/return x\+1/)
assert.ok(!short.includes("next_fn"))
assert.equal(focus(source,"inspect score full"),source)
assert.equal(focus(source,"inspect absent"),source)
assert.equal(focus(source+"\n102: def score(x):","inspect score"),source+"\n102: def score(x):")
const tools={webfetch:{},read:{},shell:{},task:{}}
const context={tools:{...tools},messages:[]}
optimize(context,"inspect score, no edits",false)
assert.deepEqual(Object.keys(context.tools),["read","shell"])
const broad={tools:{...tools},messages:[]}
optimize(broad,"inspect online with web search",true)
assert.deepEqual(Object.keys(broad.tools),Object.keys(tools).sort())
const a=automation(1000,{experimentalFocus:true,fromModel:"mock/big",localModel:"small"})
const m={sessionID:"one",kind:"primary",model:{providerID:"mock",id:"big"}}
a.prompt({sessionID:"one",prompt:{text:"Translate this short string"}})
a.resolve(m)
assert.equal(m.model.id,"small")
const other={...m,sessionID:"two",model:{providerID:"mock",id:"big"}}
a.resolve(other)
assert.equal(other.model.id,"big")
const done={sessionID:"one",tool:"shell",status:"completed",id:"t1",input:{command:"python -m pytest"},result:{exit:0,content:[{type:"text",text:"20 passed in 1.2s"}]}}
a.after(done)
const child={sessionID:"one",tool:"task",input:{prompt:"Review [UTK_SHARE:t1]"}}
a.before(child)
assert.match(child.input.prompt,/20 passed/)
const unrelated={...child,sessionID:"two",input:{prompt:"[UTK_SHARE:t1]"}}
a.before(unrelated)
assert.equal(unrelated.input.prompt,"[UTK_SHARE:t1]")
const big=source.replace("other","other".repeat(6000))
const read={tool:"read",sessionID:"one",status:"completed",input:{path:"app.py"},result:{content:[{type:"text",text:big}]}}
a.prompt({sessionID:"one",prompt:{text:"Inspect score"}})
const range={...read,input:{path:"app.py",offset:1,limit:100}}
a.after(range)
assert.equal(range.result.content[0].text,big)
const defaults=automation(100000,{experimentalFocus:false})
defaults.prompt({sessionID:"one",prompt:{text:"Inspect score"}})
defaults.after(read)
assert.equal(read.result.content[0].text,big)
const active=automation()
active.prompt({sessionID:"one",prompt:{text:"Inspect score"}})
active.after(read)
assert.match(read.result.content[0].text,/UTK excerpt/)
const readonly={tools:{read:{},edit:{},write:{}},messages:[]}
optimize(readonly,"read only",true)
assert.deepEqual(Object.keys(readonly.tools),["read"])
const editTools={read:{description:"Read file"},edit:{},grep:{},shell:{},bash:{},webfetch:{},task:{}}
const editContext={tools:{...editTools},messages:[]}
optimize(editContext,"Fix parser. No shell, no commits.",false)
assert.deepEqual(Object.keys(editContext.tools),["edit","grep","read"])
assert.match(editContext.tools.read.description,/Batch independent/)
assert.equal(editTools.read.description,"Read file")
for (const goal of ["Fix parser with web research","Fix parser. No shell. UTK_RAW","Explain no shell support"]) {
  const ctx={tools:{...editTools},messages:[]}
  optimize(ctx,goal,false)
  assert.deepEqual(Object.keys(ctx.tools),Object.keys(editTools).sort())
}
