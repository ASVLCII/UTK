import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const [p,d]=process.argv.slice(2)
const f=(await import(pathToFileURL(resolve(d,p==='lodash'?'lodash.js':'index.js')))).default
if(p==='lodash'){
 for(const [args,want] of [[[4,8,2],4],[[0,8,2],2],[[12,8,2],8],[[6,3],3],[[-3,3],-3],[[6,2,4],4],[[NaN,1,3],NaN]]) assert.equal(f.clamp(...args),want)
}else if(p==='strip-bom'){
 const b='\uFEFF'
 assert.equal(f(b+b+'x'),b+'x')
 assert.equal(f(b+b+'x'+b,{all:true}),'x'+b)
 assert.equal(f(b.repeat(4),{all:true}),'')
 assert.equal(f('a'+b,{all:true}),'a'+b)
 assert.throws(()=>f(3),TypeError)
}else if(p==='escape-string-regexp'){
 assert.equal(f('a/b.'),'a/b\\.')
 assert.equal(f('/a/b.',{slash:true}),'\\/a\\/b\\.')
 assert.equal(f('/',{slash:false}),'/')
 assert.equal(f('-',{slash:true}),'\\x2d')
 assert.throws(()=>f(4),TypeError)
}else if(p==='is-plain-obj'){
 const x=Proxy.revocable({},{});x.revoke()
 for(const obj of [x.proxy,...['has','getPrototypeOf'].map(k=>new Proxy({},{[k](){throw Error()}})),null,[],new Date(),{[Symbol.iterator]:1}])assert.equal(f(obj),false)
 for(const obj of [{},Object.create(null),new Proxy({},{})])assert.equal(f(obj),true)
}else throw Error(p)
