import {automation,brief,route} from "./utk.mjs"
const auto = automation(100,{experimentalFocus:false})
const check = ok=>{if (!ok) throw Error("failed")}
const e = {sessionID:"one",agent:"a",tool:"task",input:{prompt:"test"},status:"error"}
auto.after(e);auto.after({...e,agent:"b"});auto.after(e)
const ctx = {sessionID:"one",system:[{text:"<id>resume</id>"}],tools:{skill:{description:""}},messages:[{role:"user",content:[{type:"text",text:"catch me up"+" ".repeat(500)}]}]}
auto.context(ctx)
check(ctx.system[0].text.includes("Repeated failure"))
check(ctx.system[0].text.includes("cross-agent"))
check(ctx.system[0].text.includes("Estimated context"))
check(ctx.tools.skill.description.includes("resume"))
check(auto.usage("two")===0)
check(route("how to debug this")==="systematic-debugging")
check(route("Write a haiku")==="")
const log="\x60\x60\x60log\n"+"PASS example\n".repeat(100)+"ERROR 234\n\x60\x60\x60"
const input="No edits.\n"+log+"\n"+log
const event={tool:"delegate_task",input:{task:input,model:"x"}}
auto.before(event)
check(event.input.task.includes("ERROR 234") && event.input.task.includes("identical diagnostic") && event.input.task.startsWith("No edits."))
check(event.input.model==="x")
check(brief("verbatim "+input)==="verbatim "+input)
check(brief(input.replaceAll("log","js").replaceAll("diagnostic","text"))===input.replaceAll("log","js").replaceAll("diagnostic","text"))
