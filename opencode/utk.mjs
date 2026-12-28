// OpenCode v2. No disk cache and no mutations to commands or user messages.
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
export function trimContext(ctx) {
  const seen = new Map(), calls = new Map(), ranges = new Map()
  // Keep discovery and explicit invocation. Never edit instructions outside the catalog.
  for (const part of ctx.system || []) {
    if (typeof part.text !== "string") continue
    if (!part.text.includes("<available_skills>")) continue
    part.text = part.text.replace(/<available_skills>[^]*?<\/available_skills>/g, catalog =>
      catalog.replace(/<skill>\s*<id>([\w:.-]+)<\/id>\s*<name>\1<\/name>\s*<description>([^<]*)<\/description>\s*<\/skill>/g,
        (_, id, desc) => id + " — " + desc.trim()))
  }
  if (ctx.tools?.read) ctx.tools.read.description += "\nSearch first. Read relevant ranges. Reuse unchanged results. Batch independent checks. Load only needed skills. Repeat to verify changes."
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

export function automation(limit = 100000) {
  const sessions = new Map()
  const state = id => {
    if (!sessions.has(id)) {
      if (sessions.size >= 128) sessions.delete(sessions.keys().next().value)
      sessions.set(id,{recent:[],pending:new Set(),tokens:0})
    }
    return sessions.get(id)
  }
  function before(event) {
    if (event.codemode || !/(?:^|[.:/])(?:task|delegate_task|subagent)$/.test(event.tool)) return
    const input = event.input
    if (!input || typeof input !== "object") return
    for (const key of ["prompt","task"]) {
      if (typeof input[key] !== "string") continue
      const value = brief(input[key])
      if (value !== input[key]) event.input = {...event.input,[key]:value}
    }
  }
  function after(e) {
    if (!e.sessionID || e.codemode) return
    const s = state(e.sessionID)
    const failed = e.status === "error" || Number(e.result?.metadata?.exit ?? e.result?.exit ?? 0) !== 0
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
    if (skill && e.tools?.skill && e.system?.some(p=>p.text?.includes("<id>"+skill+"</id>")))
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
    trimContext(e)
  }
  return {before,after,context,usage:id=>state(id).tokens}
}

export default {
  id: "utk",
  async setup(ctx) {
    const auto = automation(ctx.options?.contextBudget ?? 100000)
    if (ctx.session) {
      await ctx.session.hook("context", auto.context)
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
