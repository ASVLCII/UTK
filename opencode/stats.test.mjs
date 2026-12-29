import assert from "node:assert/strict"
import {mkdtempSync,readFileSync,readdirSync,rmSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {measuredContext} from "./utk.mjs"

const dir=mkdtempSync(join(tmpdir(),"utk-stats-"))
try {
  const e={messages:["private text"],tools:{},system:[]}
  measuredContext(x=>{x.messages[0]=""},dir)(e)
  measuredContext(x=>{x.messages[0]="abcd"},dir)(e)
  const file=join(dir,readdirSync(dir)[0])
  assert.equal(readFileSync(file,"utf8"),"12\n-4\n")
  assert.equal(measuredContext(()=>42,file)(e),42)
} finally {
  rmSync(dir,{recursive:true})
}
