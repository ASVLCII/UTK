import assert from "node:assert/strict"
import plugin,{trimContext} from "./utk-lite.mjs"
const hooks=[]
await plugin.setup({session:{hook:(name,handler)=>hooks.push([name,handler])}})
assert.deepEqual(hooks,[["context",trimContext]])
function call(id,name,input,value){
  return [{role:"assistant",content:[{type:"tool-call",id,input}]},
    {role:"tool",content:[{type:"tool-result",name,id,result:{type:"text",value}}]}]
}
const file="Read file app.js, lines 1-200\n"+Array.from({length:200},(_,i)=>i+1+": value").join("\n")
const read=id=>call(id,"read",{path:"app.js"},file)
const log="test passed ... ok\n".repeat(100)+"FAIL: keep this"
const ctx={tools:{read:{description:"Read"},task:{description:"Task"}},system:[{text:"Keep this"}],
 messages:[{role:"user",content:[{text:"inspect"}]},...read("a"),...read("b"),
 ...call("c","shell",{command:"python -m pytest"},log),
 ...call("d","read",{path:"app.js"},file.replace("200: value","200: changed"))]}
const original=structuredClone(ctx)
trimContext(ctx)
assert.deepEqual(ctx.tools,original.tools)
assert.deepEqual(ctx.system,original.system)
const results=ctx.messages.filter(m=>m.role==="tool").map(m=>m.content[0].result.value)
assert.ok(results[0].length<file.length)
assert.match(results[1],/earlier read result a/)
assert.match(results[2],/FAIL: keep this/)
assert.ok(results[2].length<log.length)
assert.match(results[3],/changed/)
original.messages[0].content[0].text="UTK_RAW"
const raw=structuredClone(original)
trimContext(raw)
assert.deepEqual(raw,original)
