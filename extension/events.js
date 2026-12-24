// One authenticated JMAP EventSource per signed-in account (RFC 8620, section 7.3).
// Streaming fetch allows the same Authorization header as the rest of the client.
let stream=null
function stopEvents(){
  const old=stream
  stream=null
  if(!old) return
  old.controller.abort()
  clearTimeout(old.timeout)
  clearTimeout(old.retry)
  clearTimeout(old.pending)
  chrome.storage.session.remove('liveAt')
}
function watchEvents(server,auth,client){
  const template=client.eventSourceUrl
  if(!template){stopEvents();return}
  let url
  try {
    url=new URL(template.replace('{types}','Email,Mailbox').replace('{closeafter}','no').replace('{ping}','15'),server)
    if(url.origin!==server || url.protocol!=='https:' || url.username || url.password) throw Error()
  } catch {stopEvents();return}
  if(stream?.url===url.href && stream.auth===auth && stream.accountId===client.accountId) return
  stopEvents()
  stream={started:Date.now(),url:url.href,auth,accountId:client.accountId,delay:2000}
  listen(stream)
}
function scheduleSync(s){
  if(s.pending) return
  s.pending=setTimeout(()=>{
    s.pending=null
    if(stream===s) execute({type:'push'})
  },300)
}
function eventReceived(s,raw){
  const lines=raw.split(/\r?\n/)
  const data=lines.filter(line=>line.startsWith('data:')).map(line=>line.slice(5).trimStart()).join('\n')
  if(!data) return
  let event
  try {event=JSON.parse(data)} catch {return}
  const changed=event?.changed?.[s.accountId]
  if(changed?.Email!=null || changed?.Mailbox!=null) scheduleSync(s)
}
async function listen(s){
  const controller=s.controller=new AbortController()
  function watchdog(ms){
    clearTimeout(s.timeout)
    s.timeout=setTimeout(()=>controller.abort(),ms)
  }
  watchdog(20000)
  try {
    const response=await fetch(s.url,{
      headers:{Accept:'text/event-stream',Authorization:'Basic '+s.auth},
      cache:'no-store',credentials:'omit',redirect:'error',signal:controller.signal
    })
    if(stream!==s || !response.ok || !/^text\/event-stream\b/i.test(response.headers.get('content-type')||'')) return
    const reader=response.body.pipeThrough(new TextDecoderStream()).getReader()
    let buffer=''
    if(s.reconnecting || Date.now()-s.started>1000) scheduleSync(s)
    for(;;){
      const {value,done}=await reader.read()
      if(done || stream!==s) break
      watchdog(45000)
      s.delay=2000
      buffer+=value
      if(buffer.length>1048576) break
      const events=buffer.split(/\r?\n\r?\n/)
      buffer=events.pop()
      for(const event of events) eventReceived(s,event)
      // Publish heartbeat freshness to the popup even when no mail arrives.
      if(!s.last || Date.now()-s.last>=10000){
        s.last=Date.now()
        await chrome.storage.session.set({liveAt:s.last})
      }
    }
  } catch {
    // Network changes and worker shutdowns are covered by reconnect and the alarm.
  } finally {
    controller.abort()
    clearTimeout(s.timeout)
    if(stream===s){
      s.last=0
      chrome.storage.session.remove('liveAt')
      s.reconnecting=true
      s.retry=setTimeout(()=>{if(stream===s) listen(s)},s.delay)
      s.delay=Math.min(60000,s.delay*2)
    }
  }
}
