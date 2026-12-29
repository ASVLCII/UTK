import assert from "node:assert/strict"
import {automation,indexedBatch,projectIndex,reuseHistory} from "./utk.mjs"
const paths=["src/types.py","src/__init__.py","src/foo.py"]
assert.deepEqual(indexedBatch([...paths,"examples/__init__.py","tests/__init__.py"],"Edit types.py and __init__.py"),paths.slice(0,2))
assert.deepEqual(indexedBatch(paths,"Edit types and foo"),[])
assert.deepEqual(indexedBatch(["src/a/types.py","src/b/types.py"],"Edit types.py"),[])
assert.deepEqual(indexedBatch(["src/a/types.py","src/a/__init__.py","src/b/__init__.py"],"Edit types.py and __init__.py"),["src/a/types.py","src/a/__init__.py"])
assert.deepEqual(projectIndex("relative"),[])
assert.ok(projectIndex(process.cwd()).some(p=>p.endsWith("opencode/utk.mjs")))
const result=(id,name,value)=>({id,name,type:"tool-result",result:{type:"text",value}})
const head="diff --git a/f b/f\n"+("-line\n".repeat(250))
const read="Read file foo.py, lines 1-100\n"+"foo".repeat(500)
const messages=[{role:"tool",content:[result("a","shell",head+"x"),result("b","shell",head+"y"),
 result("c","read",read),result("d","read",read),result("e","read",read+"changed")]}]
reuseHistory(messages)
const values=messages[0].content.map(p=>p.result.value)
assert.match(values[1],/vs a: after 251 lines replace 1 lines with 1 lines\]\ny/)
assert.match(values[3],/same output as c/)
assert.equal(values[4],read+"changed")
const auto=automation(100000,{experimentalFocus:true,experimentalBatch:true,paths})
const ctx={sessionID:"a",messages:[{role:"user",content:[{type:"text",text:"Edit types.py and foo.py"}]}],tools:{read:{description:"Read"}}}
auto.context(ctx)
assert.match(ctx.tools.read.description,/src\/types.py.*src\/foo.py/)
for(const experimentalBatch of [false,true]){
  const skill={description:"Load a skill"}
  const event={sessionID:"edit",messages:[...ctx.messages,{role:"assistant",content:[{type:"text",text:"x".repeat(5000)}]}],
    tools:{read:{description:"Read"},edit:{},skill},system:[]}
  automation(100000,experimentalBatch ? {experimentalBatch,paths} : {paths}).context(event)
  assert.doesNotMatch(event.tools.read.description,/Search first|Locate symbols with grep/)
  assert.match(event.tools.skill.description,/Load required skills together/)
  assert.equal(skill.description,"Load a skill")
  assert.equal(event.tools.read.description.includes("Tracked paths"),experimentalBatch)
}
for(const [goal,expected] of [["Convert values into a list",true],["Return an array",false],["Read a list",false],["Return a list UTK_RAW",false]]){
  const event={sessionID:"output",messages:[{role:"user",content:[{type:"text",text:goal+" in app.py"}]}],tools:{read:{description:"Read"},patch:{description:"Patch"}},system:[{text:"Base"}]}
  auto.context(event)
  assert.equal(event.tools.patch.description.includes("list comprehension"),expected)
  auto.after({sessionID:"output",tool:"patch",status:"completed",input:{patchText:"+    return (x for x in xs)"}})
  auto.context(event)
  assert.equal(event.system[0].text.includes("produces a generator"),expected)
}
