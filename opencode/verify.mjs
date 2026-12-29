// Run an explicitly supplied local test command without a shell.
import {spawn} from "node:child_process"
const [command,...args]=process.argv.slice(2)
if(!command) throw Error("Usage: node verify.mjs <test executable> [args...]")
const child=spawn(command,args,{stdio:["ignore","pipe","pipe"],windowsHide:true})
const chunks=[]
let bytes=0,streaming=false
for(const pipe of [child.stdout,child.stderr]) pipe.on("data",chunk=>{
  bytes+=chunk.length
  if(!streaming && bytes>4*1024*1024){
    streaming=true
    for(const c of chunks) process.stdout.write(c)
    chunks.length=0
  }
  if(streaming) process.stdout.write(chunk)
  else chunks.push(chunk)
})
child.on("error",error=>console.error(error.message))
child.on("close",code=>{
  process.exitCode=code===0?0:code>0?code:1
  if(streaming) return
  const output=Buffer.concat(chunks).toString()
  if(code===0){
    const warnings=output.split(/\r?\n/).filter(l=>/warn|skip|todo|deprecated/i.test(l))
    console.log([...warnings,"Test command passed"].join("\n"))
    return
  }
  // Keep unknown diagnostics intact. Only elide recognizable passing TAP blocks.
  console.error(output.replace(/^ok \d+ - [^\n]+\r?\n  ---\r?\n(?:  (?:duration_ms|type): [^\n]+\r?\n)+  \.\.\.\r?\n/gm,""))
})
