import {appendFileSync, mkdirSync} from "node:fs"
import {homedir} from "node:os"
import {join} from "node:path"

// Count only serialized context size changes. Never persist the serialized text.
export function measuredContext(transform,dir=join(homedir(),".utk")){
  return event=>{
    const size=()=>JSON.stringify([event.system,event.messages,event.tools]).length
    let before
    try { before=size() } catch { return transform(event) }
    const result=transform(event)
    try {
      const now=new Date()
      const day=[now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-")
      const delta=before-size()
      mkdirSync(dir,{recursive:true,mode:0o700})
      appendFileSync(join(dir,day+".log"),delta+"\n",{mode:0o600})
    } catch { /* Statistics must never block a request. */ }
    return result
  }
}
import {execFileSync} from "node:child_process"
import {isAbsolute} from "node:path"

// One tracked-path index per plugin instance. Never read file contents here.
export function projectIndex(root) {
  if (!root || !isAbsolute(root)) return []
  try {
    return execFileSync("git",["-C",root,"ls-files","-z"],{
      encoding:"utf8",timeout:1500,maxBuffer:4*1024*1024,stdio:["ignore","pipe","ignore"]
    }).split("\0").filter(p=>/^[\w./-]{1,150}$/.test(p) && !/(^|\/)(vendor|dist|node_modules|\.git|\.env)(\/|$)/.test(p))
  } catch { return [] }
}

export function indexedBatch(paths,goal) {
  const names=new Set(goal.toLowerCase().match(/[\w-]+\.[a-z0-9]{1,8}\b/g)||[])
  const groups=new Map()
  for(const path of paths){
    const name=path.split("/").pop().toLowerCase()
    if(!names.has(name)) continue
    if(!groups.has(name)) groups.set(name,[])
    groups.get(name).push(path)
  }
  const matches=[]
  for(const group of groups.values()){
    const src=group.filter(p=>p.startsWith("src/"))
    if(group.length===1) matches.push(group[0])
    else if(src.length===1) matches.push(src[0])
  }
  const parents=new Set(matches.map(p=>p.slice(0,p.lastIndexOf("/")+1)))
  for(const group of groups.values()){
    if(group.some(p=>matches.includes(p))) continue
    const siblings=group.filter(p=>parents.has(p.slice(0,p.lastIndexOf("/")+1)))
    if(siblings.length===1) matches.push(siblings[0])
  }
  return matches.slice(0,3)
}

// Rebuild references from visible history so host compaction cannot orphan them.
export function reuseHistory(messages) {
  const cache=new Map()
  for(const m of messages) if(m.role==="tool") m.content=m.content.map(p=>{
    if(p.result?.type!=="text" || !p.id) return p
    const text=p.result.value
    if(typeof text!=="string" || text.length<1024) return p
    const read=p.name==="read" && /^Read file .+, lines \d+-\d+/.exec(text)
    const diff=["shell","bash"].includes(p.name) && text.startsWith("diff --git ") && !text.includes("UTK_RAW")
    if(!read && !diff) return p
    const key=read?read[0]:text.split("\n",1)[0]
    const base=cache.get(key)
    if(!base){cache.set(key,{id:p.id,text});return p}
    let value
    if(text===base.text) value="[UTK: same output as "+base.id+"]"
    else if(diff){
      const a=base.text.split("\n"),b=text.split("\n")
      let i=0,j=0
      while(i<a.length && i<b.length && a[i]===b[i]) i++
      while(j<Math.min(a.length,b.length)-i && a[a.length-1-j]===b[b.length-1-j]) j++
      value="[UTK git diff vs "+base.id+": after "+i+" lines replace "+(a.length-i-j)+" lines with "+(b.length-i-j)+" lines]\n"+b.slice(i,b.length-j).join("\n")
    }
    return value && value.length<text.length*0.8 ? {...p,result:{...p.result,value}} : p
  })
}
export function compact(text) {
  if (typeof text !== "string" || text.length < 512) return text
  const lines = text.split("\n")
  const result = []
  let start = 0
  const pass = /^(?:[^\r\n]+::[^\r\n]+ PASSED(?: +\[ *\d+%\])?|test [\w:]+ \.\.\. ok|PASS [\w./:-]+|ok \d+ - [\w./:-]+)\r?$/
  for (let i = 0; i <= lines.length; i++) {
    if (i < lines.length && pass.test(lines[i]) && !/\b(?:FAIL(?:ED)?|ERROR|WARN(?:ING)?)\b/i.test(lines[i])) continue
    if (i - start >= 5) result.push(`[UTK: ${i-start} passed, lines ${start+1}-${i}]`)
    else result.push(...lines.slice(start, i))
    if (i < lines.length) result.push(lines[i])
    start = i + 1
  }
  return result.join("\n")
}

// Fold only repetitive progress and directory prefixes. Keep paths and diagnostics.
export function reduceOutput(command, text) {
  if (typeof text !== "string" || text.length < 512 || /UTK_RAW|[|;&<>\r\n]/.test(command)) return text
  if (/^\s*node --test(?:\s|$)/.test(command)) return text.replace(/^ok \d+ - [^\n]+\r?\n  ---\r?\n(?:  (?:duration_ms|type): [^\n]+\r?\n)+  \.\.\.\r?\n/gm,"")
  if (/^\s*(?:(?:python[\d.]*|py)\s+-m\s+)?(?:pytest|cargo test|go test|jest|vitest|npm test)(?:\s|$)/.test(command)) return compact(text)
  if (/^\s*(?:cargo (?:build|check)|cmake --build|make|ninja|npm run build)\b/.test(command)) {
    return text.replace(/(?:^(?:[ \t]*(?:Compiling|Checking) [\w-]+ v[\d.]+|\[ *\d+%\] Building \w+ object [\w./-]+)\r?\n){5,}/gm,
      run => `[UTK: ${run.trim().split("\n").length} build progress lines]\n`)
  }
  if (!/^\s*(?:git (?:status|grep|ls-files)|rg|grep)\b/.test(command) || command.includes("-z")) return text
  return text.replace(/^([^\n\r]*[\\/])([^\\/\r\n]+)(?:\r?\n\1[^\\/\r\n]+){3,}/gm,
    (block, prefix) => {
      if (!/^(?:[ MADRCU?!]{2} )?[\w. /\\-]{8,}$/.test(prefix) || /[\0]|warning|error|failed/i.test(block)) return block
      const short = "[UTK common prefix: " + JSON.stringify(prefix) + "]\n" +
        block.split(/\r?\n/).map(line => line.slice(prefix.length)).join("\n")
      return short.length < block.length ? short : block
    })
}

function commonRoot(text) {
  const paths = text.trimEnd().split(/\r?\n/)
  if (paths.length < 5 || paths.some(path => !/^(?:[A-Za-z]:[\\/]|\/)/.test(path))) return text
  let root = paths[0]
  for (const path of paths) {
    let i = 0
    while (i < root.length && root[i] === path[i]) i++
    root = root.slice(0,i)
  }
  root = root.slice(0, Math.max(root.lastIndexOf("/"),root.lastIndexOf("\\"))+1)
  if (root.length < 12) return text
  return "[UTK root: " + root + "]\n" + paths.map(p=>p.slice(root.length)).join("\n")
}

// Keep every source line, including blanks. Reset numbering after gaps.
function numbered(lines) {
  const out = [lines[0], "[UTK: one source line per row, start numbers in brackets]"]
  let expected = -1, count = 0
  for (const line of lines.slice(1)) {
    const m = /^(\d+): ([^\n]*)$/.exec(line)
    if (!m) { out.push(line); expected = -1; continue }
    const n = Number(m[1])
    if (n !== expected || count === 20) { out.push("[" + n + "]"); count = 0 }
    out.push(m[2])
    count++
    expected = n+1
  }
  return out.join("\n")
}

// Rebuild references from this request only. No cross-session file cache.
export function trimContext(ctx,focused=false) {
  const seen = new Map(), calls = new Map(), ranges = new Map()
  // Keep discovery and explicit invocation. Never edit instructions outside the catalog.
  for (const part of ctx.system || []) {
    if (typeof part.text !== "string") continue
    if (!part.text.includes("<available_skills>")) continue
    part.text = part.text.replace(/<available_skills>[^]*?<\/available_skills>/g, catalog =>
      catalog.replace(/<skill>\s*<id>([\w:.-]+)<\/id>\s*<name>\1<\/name>\s*<description>([^<]*)<\/description>\s*<\/skill>/g,
        (_, id, desc) => id + " — " + desc.trim()))
  }
  if (!focused && ctx.tools?.read) ctx.tools.read.description += "\nSearch first. Read relevant ranges. Reuse unchanged results. Batch independent checks. Load only needed skills. Repeat to verify changes."
  for (const id of ["task","delegate_task","subagent"]) {
    if (ctx.tools?.[id]) ctx.tools[id].description += "\nSend only goal, constraints, paths, unresolved evidence and return format. Omit transcripts. Keep authorization limits."
  }
  ctx.messages = ctx.messages.map(message => {
    if (message.role === "assistant") {
      for (const p of message.content) if (p.type === "tool-call") calls.set(p.id, p.input)
    }
    if (message.role !== "tool") return message
    return {...message, content: message.content.map(p => {
      if (p.type !== "tool-result" || p.result?.type !== "text" || !calls.has(p.id)) return p
      const input = calls.get(p.id)
      const text = p.result.value
      if (typeof text !== "string" || text.length < 512 || String(input?.command).includes("UTK_RAW")) return p
      if (!["read","grep","glob","skill","shell","bash"].includes(p.name)) return p
      if (["shell","bash"].includes(p.name) && !/^\s*(git (status|diff|ls-files|grep)|rg|grep)\b/.test(input?.command || "")) return p
      const key = JSON.stringify([p.name,input,text])
      let value = text
      if (seen.has(key)) value = "[UTK: identical to earlier " + p.name + " result " + seen.get(key) + "]"
      else {
        seen.set(key,p.id)
        if (p.name === "grep") value = reduceOutput("grep",text)
        if (p.name === "glob") value = commonRoot(text)
        if (p.name === "read") {
          const header = /^Read file (.+), lines \d+-\d+\r?\n/.exec(text)
          if (header) {
            const source = JSON.stringify([header[1],input?.path])
            const prev = ranges.get(source) || new Set()
            ranges.set(source,prev)
            const lines = text.slice(header[0].length).split("\n")
            const out = [header[0].trimEnd()]
            let count = 0
            for (const line of lines) {
              if (/^\d+: /.test(line) && prev.has(line)) { count++; continue }
              if (count) out.push(`[UTK: ${count} unchanged lines above]`)
              count = 0
              out.push(line)
              if (/^\d+: /.test(line)) prev.add(line)
            }
            if (count) out.push(`[UTK: ${count} unchanged lines above]`)
            const shorter = numbered(out)
            if (shorter.length + 128 < text.length) value = shorter
          }
        }
      }
      return value === text ? p : {...p,result:{...p.result,value}}
    })}
  })
}

// Session-local automation. Never suppress a tool call or alter user messages.
export function brief(text) {
  if (typeof text !== "string" || /UTK_RAW|verbatim|byte.for.byte|exact (?:text|output)/i.test(text)) return text
  const blocks = new Set()
  return text.replace(/^\x60{3}(?:log|console|test-output)\r?\n[\s\S]*?^\x60{3}[ \t]*\r?$/gm, block => {
    if (block.length < 512) return block
    if (blocks.has(block)) return "[UTK: identical diagnostic block above]"
    blocks.add(block)
    return compact(block)
  })
}

export function route(text) {
  if (typeof text !== "string") return ""
  const rules = [
    [/\b(?:catch me up|where did we leave off)\b/i,"resume"],
    [/\b(?:still worth|still relevant|superseded)\b/i,"reconcile"],
    [/\b(?:take over|finish the handoff)\b/i,"takeover"],
    [/\b(?:review loop|review and fix|fix and recheck)\b/i,"review-loop"],
    [/\b(?:council|multiple perspectives)\b/i,"council"],
    [/\b(?:debug|diagnose|root cause)\b/i,"systematic-debugging"]
  ]
  return rules.find(([pattern])=>pattern.test(text))?.[1] || ""
}

// Only specialize explicit single-symbol inspection. Broad reviews keep full reads.
export function focus(text, goal, minLines=75, economy=false) {
  const symbol = /\binspect (?:the )?(?:function |method )?`?([A-Za-z_]\w*)\b/i.exec(goal)?.[1]
  if (!symbol || /full|entire|verbatim|UTK_RAW|review|compare|all functions/i.test(goal)) return text
  const lines = text.split("\n")
  if(economy && lines.length>=minLines && /^Read file .+\.[cm]?[jt]s, lines /.test(lines[0])){
    const body=lines.map(l=>l.replace(/^\d+: /,""))
    const start=new RegExp("^(?:export (?:default )?)?(?:async )?function "+symbol+"\\s*\\(")
    const hits=body.flatMap((s,i)=>start.test(s)?[i]:[])
    if(hits.length!==1 || body.some(l=>l.includes("`") || l.includes("/*"))) return text
    const i=hits[0],end=body.findIndex((s,j)=>j>i && /^}\s*;?\s*$/.test(s))
    if(end<0 || end-i>lines.length*.7 || body.slice(i+1,end).some(s=>/^\S/.test(s))) return text
    return [lines[0],"[UTK excerpt: "+symbol+" only. UTK_RAW for full source.]",...lines.slice(i,end+1)].join("\n")
  }
  if (lines.length < minLines || !/^Read file .+\.py, lines /.test(lines[0])) return text
  const body = lines.map(l=>l.replace(/^\d+: /,""))
  const hits = body.flatMap((s,i)=>new RegExp("^ *(?:async )?def "+symbol+"\\(").test(s)?[i]:[])
  if (hits.length !== 1 || body.some(s=>/^\s*\t/.test(s))) return text
  const i=hits[0], indent=body[i].search(/\S/)
  let end=i+1
  while (end<body.length && (!body[end].trim() || body[end].search(/\S/)>indent || /^\s*\)/.test(body[end]))) end++
  if (end-i > lines.length*0.7) return text
  return [lines[0],"[UTK excerpt: "+symbol+" only. Read a narrower range or use UTK_RAW for surrounding code.]",
    ...lines.slice(Math.max(1,i-3),end)].join("\n")
}

export function optimize(e,goal,pressure,economy=false) {
  const tools=e.tools||{}
  if (!goal.includes("UTK_RAW")) {
    if (/(?:^|[.!?\n]\s*)no shell(?:[.,!]|$)/i.test(goal)) {
      delete tools.shell
      delete tools.bash
    }
    if (/\b(?:fix|debug|implement|extend|edit|refactor|add)\b/i.test(goal) &&
        !/\b(?:web|online|browser|search online|delegate|agent|image|research|url|documentation)\b|https?:/i.test(goal) &&
        tools.read && (tools.edit || tools.apply_patch)) {
      for (const k of ["webfetch","websearch","browser","image","task","subagent","delegate_task"]) delete tools[k]
      const hint="Batch independent reads. Reuse known paths and ranges. Check the requested return type and edge cases before finishing."
      if (typeof tools.read.description==="string" && !tools.read.description.includes(hint))
        tools.read={...tools.read,description:tools.read.description+"\n"+hint}
    }
  }
  // Stable order and a fixed palette for a given user request.
  if (/\b(?:read[ -]only|no edits)\b/i.test(goal) && !goal.includes("UTK_RAW")) {
    for (const k of ["edit","write","apply_patch","multiedit"]) delete tools[k]
  }
  if (/\b(read.only|no edits|inspect)\b/i.test(goal) && !/UTK_RAW|\b(?:image|browser|web|network|search online|delegate|agent|edit file|write file)\b/i.test(goal)) {
    for (const k of Object.keys(tools)) {
      if (/^(?:webfetch|websearch|browser|image|task|subagent|delegate_task|todowrite|todo)$/.test(k)) delete tools[k]
    }
  }
  e.tools=Object.fromEntries(Object.keys(tools).sort().map(k=>[k,tools[k]]))
  if (/UTK_RAW/.test(goal)) return
  const reads=new Set()
  for (const m of e.messages) if (m.role==="tool") {
    m.content=m.content.map(p=>{
      if (p.name!=="read" || p.result?.type!=="text") return p
      const text=p.result.value
      if (reads.has(text)) return p
      reads.add(text)
      const value=focus(text,goal,pressure ? 40 : 75,economy)
      return value===text ? p : {...p,result:{...p.result,value}}
    })
  }
}

// Use only results still visible in this request. Never bypass a requested refresh.
export function economize(e,goal){
  if(/UTK_RAW|verbatim|refresh|recheck|repeat|audit|review|migration|architecture/i.test(goal)) return
  const calls=new Map(), skills=new Map(), stale=new Map()
  const edit=/\b(?:edit|implement|add|fix|extend)\b/i.test(goal)
  const simple=goal.length<600 && edit && !/\b(?:debug|investigate|refactor|across)\b/i.test(goal)
  for(const m of e.messages){
    if(m.role==="user") stale.clear()
    if(m.role==="assistant") for(const p of m.content) if(p.type==="tool-call") calls.set(p.id,p.input)
    if(m.role!=="tool") continue
    m.content=m.content.map(p=>{
      const input=calls.get(p.id),value=p.result?.value
      if(!input || p.result?.type!=="text" || typeof value!=="string") return p
      if(p.name==="skill" && input.id){
        const prev=skills.get(input.id)
        if(prev?.value===value && value.length>120) return {...p,result:{...p.result,value:"[UTK: skill already loaded in "+prev.id+"]"}}
        skills.set(input.id,{id:p.id,value})
      }
      if(simple && p.name==="edit" && input.path) stale.set(input.path,true)
      return p
    })
  }
  // Drop superseded snapshots only after a replacement of the same range is visible.
  const latest=new Set()
  for(const m of [...e.messages].reverse()) if(m.role==="tool") m.content=m.content.map(p=>{
    const path=calls.get(p.id)?.path
    if(!stale.has(path) || p.name!=="read" || p.result?.type!=="text") return p
    const v=p.result.value,h=/^Read file .+, lines \d+-\d+/.exec(v)?.[0]
    if(!h || v.includes("[UTK") || v.length<2048) return p
    if(latest.has(h)) return {...p,result:{...p.result,value:"[UTK: superseded by later read of "+h+"]"}}
    latest.add(h)
    return p
  })
  function hint(k,msg){
    const t=e.tools?.[k]
    if(t && !t.description?.includes(msg)) e.tools[k]={...t,description:(t.description||"")+"\n"+msg}
  }
  // Stable tool descriptions avoid invalidating the prompt prefix after every lookup.
  for(const k of ["grep","glob"]) hint(k,"Reuse unchanged matches unless verifying.")
  if(simple){
    hint("read","For small changes, read known paths together.")
    if(/\b(?:optional|options?|defaults?)\b/i.test(goal)){
      const check="Before editing, trace the existing call with the option omitted, then explicit false/zero and invalid inputs. Validate supplied values without rejecting internal defaults. Preserve early returns."
      for(const k of ["patch","apply_patch","edit"]) hint(k,check)
    }
  }
}

export function automation(limit = 100000, options={}) {
  options={experimentalFocus:true,experimentalBatch:false,...options}
  const sessions = new Map()
  const state = id => {
    if (!sessions.has(id)) {
      if (sessions.size >= 128) sessions.delete(sessions.keys().next().value)
      sessions.set(id,{recent:[],pending:new Set(),tokens:0})
    }
    return sessions.get(id)
  }
  function before(event) {
    if(options.economy && ["grep","glob","skill"].includes(event.tool)){
      const s=state(event.sessionID)
      const key=JSON.stringify([event.tool,event.input])
      if(s.recent.at(-1)?.signature===key && !s.recent.at(-1).failed && !/UTK_RAW|repeat|refresh|recheck/i.test(s.goal||""))
        s.pending.add("Repeated lookup. Reuse unchanged results before requesting another lookup.")
    }
    if (event.codemode || !/(?:^|[.:/])(?:task|delegate_task|subagent)$/.test(event.tool)) return
    const input = event.input
    if (!input || typeof input !== "object") return
    for (const key of ["prompt","task"]) {
      if (typeof input[key] !== "string") continue
      let value = brief(input[key])
      const records=state(event.sessionID).records
      // A parent explicitly passes only selected, locally observed passing summaries.
      if (records && typeof value==="string" && !/UTK_RAW|verbatim/i.test(value)) value=value.replace(/\[UTK_SHARE:([\w-]+)\]/g,
        (token,id)=>records.get(id) || token)
      if (value !== input[key]) event.input = {...event.input,[key]:value}
    }
  }
  function after(e) {
    if (!e.sessionID || e.codemode) return
    const s = state(e.sessionID)
    if(options.experimentalFocus && s.listOutput && e.status==="completed" &&
       ["patch","apply_patch","edit"].includes(e.tool)){
      const added=e.input?.patchText?.split("\n").filter(l=>l.startsWith("+")).join("\n") || e.input?.newString || ""
      if(/\breturn\s+\([^\n]+\sfor\s+.+\sin\s+.+\)/.test(added))
        s.pending.add("Patch check: return (x for ...) produces a generator. If this is the requested list output, use a list comprehension and update its return annotation.")
    }
    // A full-file result can trigger host compaction before the next context hook.
    // Only narrow an unbounded read explicitly scoped to a named symbol.
    if (options.experimentalFocus===true && e.tool==="read" && s.goal && e.status==="completed" && !e.input?.offset && !e.input?.limit &&
        Array.isArray(e.result?.content)) {
      e.result={...e.result,content:e.result.content.map(p=>p.type==="text" && p.text.length>24000
        ? {...p,text:focus(p.text,s.goal,75,options.economy)} : p)}
    }
    const failed = e.status === "error" || Number(e.result?.metadata?.exit ?? e.result?.exit ?? 0) !== 0
    if (e.tool==="shell" && e.status==="completed" && !failed && e.id &&
        /^python -m pytest\b[^;&|<>\n]*$/.test(e.input?.command||"")) {
      const summary=e.result?.content?.find(p=>p.type==="text")?.text?.trim().split("\n").at(-1)
      if (/^=*\s*\d+ passed in [\d.]+s\s*=*$/.test(summary||"")) {
        s.records ??= new Map()
        s.records.set(e.id,"Prior pytest observation "+e.id+": "+summary.trim()+". Recheck after changes.")
        const part=e.result.content.find(p=>p.type==="text")
        part.text+="\n[UTK: include [UTK_SHARE:"+e.id+"] in a delegate brief to share this test summary.]"
        if (s.records.size>8) s.records.delete(s.records.keys().next().value)
      }
    }
    const signature = JSON.stringify([e.tool,e.input])
    if (signature.length > 65536) return
    const same = s.recent.filter(r=>r.signature === signature)
    if (failed && same.filter(r=>r.failed).length >= 2)
      s.pending.add("Repeated failure. Change the diagnostic or report the blocker.")
    if (same.some(r=>r.agent !== e.agent) || (same.length && /(?:task|subagent)$/.test(e.tool)))
      s.pending.add("Repeated assignment or cross-agent work. Check existing results before assigning again.")
    s.recent.push({signature,agent:e.agent,failed})
    if (s.recent.length > 16) s.recent.shift()
  }
  function context(e) {
    const s = state(e.sessionID)
    const request = [...e.messages].reverse().find(m=>m.role==="user")
    const goal = request?.content?.filter(p=>p.type==="text").map(p=>p.text).join("\n")
    const skill = route(goal)
    if(options.economy && goal) economize(e,goal)
    let skipTrim=false
    if (options.experimentalFocus===true && options.experimentalBatch!==true) {
      optimize(e,goal||"",limit>0 && JSON.stringify(e.messages).length>limit*3,options.economy)
    } else if(options.experimentalFocus===true) {
      const size=JSON.stringify(e.messages).length
      const pressure=limit>0 && size>limit*3
      const raw=/UTK_RAW|verbatim/i.test(goal||"")
      if(!raw){
        const batch=indexedBatch(options.paths||[],goal||"")
        if(batch.length && e.tools?.read){
          const read=e.tools.read
          e.tools.read={...read,description:(read.description||"")+"\nTracked paths: "+JSON.stringify(batch)+". Use directly when relevant."}
        }
        optimize(e,goal||"",pressure,options.economy)
        if(pressure || size>8192) reuseHistory(e.messages)
        skipTrim=size<4096 && !pressure
      } else return
    }
    const focused=options.experimentalFocus===true && !/UTK_RAW|verbatim/i.test(goal||"")
    s.listOutput=focused && /\b(?:return(?:s|ing)?|into|produce(?:s)?)\s+(?:a\s+)?list\b/i.test(goal||"")
    if(s.listOutput && /\.py\b|\bpython\b/i.test(goal)){
      for(const name of ["patch","apply_patch","edit"]){
        const tool=e.tools?.[name]
        const hint="For this Python list request, use a concrete list comprehension [x for x in items] and list return annotation. A generator expression or yield will fail the list contract."
        if(tool && !tool.description?.includes(hint)) e.tools[name]={...tool,description:(tool.description||"")+"\n"+hint}
      }
    }
    if(focused && e.tools?.skill){
      const tool=e.tools.skill
      const hint="Load required skills together when independent. Reuse instructions already in context. Skip unrelated workflows."
      if(!tool.description?.includes(hint)) e.tools.skill={...tool,description:(tool.description||"")+"\n"+hint}
    }
    if (!focused && skill && e.tools?.skill && e.system?.some(p=>p.text?.includes("<id>"+skill+"</id>")))
      e.tools.skill.description += "\nSuggested workflow if consistent with the request: "+skill+"."
    // Approximate the active context when provider accounting is unavailable.
    const estimate = Math.ceil(JSON.stringify([e.system,e.messages,e.tools]).length/4)
    s.tokens = estimate
    if (limit > 0 && estimate >= limit)
      s.pending.add("Estimated context above "+limit+" tokens. Keep the next check focused and preserve required verification.")
    if (s.pending.size && e.system?.length) {
      const part = e.system.find(p=>typeof p.text==="string")
      if (part) {
        part.text += "\nUTK: "+[...s.pending].join(" ")
        s.pending.clear()
      }
    }
    if(!skipTrim) trimContext(e,focused)
  }
  function prompt(e) {
    const text=e.prompt?.text||""
    state(e.sessionID).goal=text.length<=1000 ? text : ""
    state(e.sessionID).simple = !e.prompt?.files?.length && text.length<=300 &&
      /^(?:summarize|translate|rephrase|classify|format)\b/i.test(text) && !/\b(?:model|provider|confidential|secret)\b/i.test(text)
  }
  function resolve(e) {
    // A local route must be explicitly configured for a specific source model.
    if (e.kind!=="primary" || !options.localModel || !state(e.sessionID).simple ||
        options.fromModel!==e.model.providerID+"/"+e.model.id) return
    e.model={providerID:"ollama",id:options.localModel}
  }
  return {before,after,context,prompt,resolve,usage:id=>state(id).tokens}
}

export default {
  id: "utk",
  async setup(ctx) {
    const opts=ctx.options||{}
    const paths=opts.experimentalFocus!==false && opts.experimentalBatch===true ? projectIndex(opts.repoRoot || ctx.directory) : []
    const auto = automation(opts.contextBudget ?? 100000,{...opts,paths})
    if (ctx.session) {
      await ctx.session.hook("context", opts.stats===false ? auto.context : measuredContext(auto.context))
      await ctx.session.hook("prompt",auto.prompt)
      if(ctx.options?.localModel && ctx.options?.fromModel) {
        await ctx.session.hook("experimental.model.resolve",auto.resolve)
      }
      await ctx.tool.hook("execute.before", auto.before)
    }
    await ctx.tool.hook("execute.after", event => {
      auto.after(event)
      if (event.status !== "completed" || event.codemode || !["shell","bash"].includes(event.tool)) return
      const command = event.input?.command
      if (typeof command !== "string" || command.includes("UTK_RAW")) return
      const parts = event.result?.content
      if (!Array.isArray(parts)) return
      event.result = {...event.result, content: parts.map(p =>
        p.type === "text" ? {...p, text: reduceOutput(command,p.text)} : p)}
    })
  }
}
