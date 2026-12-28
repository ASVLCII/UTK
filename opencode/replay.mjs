// Input: an object of named traces with steps containing {id,name,input,text} arrays.
import fs from 'node:fs'
import {compact, reduceOutput, trimContext} from './utk.mjs'
const traces = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))
const out = {}
for (const [name, {steps}] of Object.entries(traces)) {
  if (!name.endsWith('-a')) continue // only raw baseline recordings
  out[name] = {}
  for (const mode of ['raw','old','new']) {
    const messages = []
    const samples = []
    for (const step of steps.slice(0,-1)) {
      for (const {id,name,input,text} of step) {
        let value = text
        if (name === 'shell' && mode === 'new') value = reduceOutput(input.command,text)
        if (name === 'shell' && mode === 'old' && /^python -m pytest\b/.test(input.command) && !/[|;&<>\r\n]/.test(input.command)) value = compact(text)
        messages.push({role:'assistant',content:[{type:'tool-call',id,name,input}]},
          {role:'tool',content:[{type:'tool-result',id,name,result:{type:'text',value}}]})
      }
      const request = {messages}
      if (mode === 'new') trimContext(request)
      samples.push(request.messages.filter(m=>m.role==='tool').map(m=>m.content[0].result.value))
    }
    out[name][mode] = samples
  }
}
process.stdout.write(JSON.stringify(out))
