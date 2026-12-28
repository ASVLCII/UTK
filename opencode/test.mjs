import assert from "node:assert/strict"
import plugin, {compact,reduceOutput,trimContext} from "./utk.mjs"

const passes = Array.from({length: 80}, (_, i) => `tests/test_api.py::test_path[${i}] PASSED [ 50%]`).join("\r\n")
const log = passes + "\r\nproblem FAILED\r\nWARNING check\r\n80 passed, 1 failed"
assert.equal(compact(log), "[UTK: 80 passed, lines 1-80]\nproblem FAILED\r\nWARNING check\r\n80 passed, 1 failed")
assert.equal(compact(compact(log)), compact(log))
assert.equal(compact("other\n".repeat(300)), "other\n".repeat(300))
let hook
await plugin.setup({tool:{hook(name, fn){assert.equal(name,"execute.after"); hook = fn}}})
for (const [command, expected] of [["python -m pytest -v",compact(log)],["cat pytest.log",log],["pytest -v # UTK_RAW",log]]) {
  const event = {tool:"shell",status:"completed",input:{command},result:{exit:1,content:[{type:"text",text:log}]}}
  await hook(event)
  assert.equal(event.result.exit,1)
  assert.equal(event.result.content[0].text,expected)
}

const paths = Array.from({length:45},(_,i)=>"src/components/pages/item"+i+".js").join("\n")
for(const cmd of ["git ls-files","rg --files"]) {
  const result = reduceOutput(cmd, paths)
  assert.ok(result.length < paths.length)
  assert.ok(result.includes("item44.js"))
}
const build = "   Compiling sample v1.0.0\n".repeat(30)+"error E01"
assert.match(reduceOutput("cargo build",build),/30 build progress lines.*\nerror E01/)
assert.equal(reduceOutput("cargo build # UTK_RAW",build),build)
assert.equal(reduceOutput("git diff",paths),paths)
const file = "Read file src/a, lines 1-90\n"+Array.from({length:90},(_,i)=>(i+1)+":   example line "+i).join("\n")
function pair(id,value,input={path:"src/a"}) {
  return [{role:"assistant",content:[{type:"tool-call",id,input}]},
    {role:"tool",content:[{type:"tool-result",id,name:"read",result:{type:"text",value}}]}]
}
const messages = [...pair("a",file),...pair("b",file),...pair("c",file.replace("line 45","CHANGED"))]
const ctx = {messages,system:[{text:"before<available_skills><skill><id>x</id><name>x</name><description>use x</description></skill></available_skills>after"}],tools:{read:{description:""},task:{description:""}}}
trimContext(ctx)
const value=i=>ctx.messages[i].content[0].result.value
assert.ok(value(1).includes("  example line 89"))
assert.match(value(3),/identical/)
assert.match(value(5),/CHANGED/)
assert.equal(messages[3].content[0].result.value,file)
assert.equal(ctx.system[0].text,"before<available_skills>x — use x</available_skills>after")
assert.match(ctx.tools.task.description,/constraints/)
const isolated={messages:pair("d",file)}
trimContext(isolated)
assert.equal(isolated.messages[1].content[0].result.value,value(1))
