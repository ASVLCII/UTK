import assert from "node:assert/strict"
import {pathToFileURL} from "node:url"
import {resolve} from "node:path"
const [project,dir]=process.argv.slice(2)
const {default:f,dedent}=await import(pathToFileURL(resolve(dir,"index.js")))
if(project==="strip-indent"){
 const s="   a\n    b"
 assert.equal(f(s),"a\n b")
 assert.equal(f(s,{maxIndent:1}),"  a\n   b")
 assert.equal(f(s,{maxIndent:0}),s)
 for(const maxIndent of [-1,1.5])assert.throws(()=>f(s,{maxIndent}),RangeError)
 assert.equal(dedent("\n  x\n"),"x")
}else if(project==="indent-string"){
 assert.equal(f("a\nb",2),"  a\n  b")
 assert.equal(f("a\r\n\r\nb",1,{indent:">",skipFirstLine:true,includeEmptyLines:true}),"a\r\n>\r\n>b")
 assert.equal(f("\nb\n\nc",1,{skipFirstLine:true}),"\n b\n\n c")
 assert.equal(f("a",1,{skipFirstLine:true}),"a")
}else if(project==="decamelize"){
 assert.equal(f("helloWorld"),"hello_world")
 assert.equal(f("helloWorld",{uppercase:true,separator:"xX"}),"HELLOxXWORLD")
 assert.equal(f("z",{uppercase:true}),"Z")
 assert.throws(()=>f("aB",{uppercase:true,preserveConsecutiveUppercase:true}),TypeError)
}else throw Error(project)
