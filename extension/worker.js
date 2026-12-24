importScripts('i18n.js','addresses.js','events.js','notifications.js')
const mail = 'urn:ietf:params:jmap:mail'
const {local, session} = chrome.storage
const ready = local.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'})
async function request(origin, url, auth, body) {
  const target = new URL(url,origin)
  if (target.origin !== origin) throw Error(t('originError'))
  const r = await fetch(target, {
    method:body?'POST':'GET', redirect:'error', credentials:'omit', cache:'no-store',
    headers:{Authorization:'Basic '+auth, ...(body && {'Content-Type':'application/json'})},
    body:body && JSON.stringify(body), signal:AbortSignal.timeout(8500)
  }).catch(()=>{throw Error(t('network'))})
  if ([401,403].includes(r.status)) throw Error(t('credentials'))
  if (!r.ok) throw Error(t('http')+' '+r.status)
  return r.json()
}
async function connect(server, auth) {
  if (!await chrome.permissions.contains(sitePermission(server))) {
    throw Error(t('access'))
  }
  const s = await request(server, '/jmap/session',auth)
  const accountId = s.primaryAccounts?.[mail]
  if (!accountId || !s.apiUrl) throw Error(t('accountError'))
  async function call(...calls) {
    const data = await request(server, s.apiUrl,auth,{
      using:['urn:ietf:params:jmap:core',mail],
      methodCalls:calls.map(([name,args],i)=>[name,{accountId,...args},String(i)])
    })
    return calls.map(([name],i)=>{
      const [method,result] = data.methodResponses?.[i] || []
      if(method!==name) throw Error(t('jmap')+' '+name+' • '+(result?.type || t('response')))
      return result
    })
  }
  return {call,accountId,eventSourceUrl:s.eventSourceUrl,downloadUrl:s.downloadUrl}
}
async function inbox({call,accountId}) {
  const [folders] = await call(['Mailbox/get',{properties:['id','role','unreadEmails']}])
  const folder = folders.list.find(f=>f.role==='inbox')
  if(!folder) throw Error(t('folderError'))
  const [query, emails] = await call(
    ['Email/query',{filter:{inMailbox:folder.id,notKeyword:'$seen'},limit:20,
      sort:[{property:'receivedAt',isAscending:false}]}],
    ['Email/get',{'#ids':{resultOf:'0',name:'Email/query',path:'/ids'},
      properties:['id','from','subject','preview','receivedAt']}])
  const items = query.ids.map(id=>emails.list.find(e=>e.id===id)).filter(Boolean).map(e=>({
    id:e.id, sender:e.from?.[0]?.name || e.from?.[0]?.email || t('unknown'),
    title:e.subject || t('subject'), preview:(e.preview||'').slice(0,350), time:e.receivedAt
  }))
  return {accountId,count:folder.unreadEmails,items,updated:Date.now()}
}
async function embeddedImages(email,client,server,auth){
  if(!client.downloadUrl) return []
  const parts=new Map()
  function collect(part){
    if(!part) return
    if(part.cid && part.blobId && /^image\/(png|jpe?g|gif|webp|avif|bmp|x-icon)$/i.test(part.type)){
      parts.set(part.cid,part)
    }
    for(const child of part.subParts||[]) collect(child)
  }
  collect(email.bodyStructure)
  for(const part of [...(email.attachments||[]),...(email.htmlBody||[])]) collect(part)
  const images=[]
  // Leave room for base64 expansion in the extension message channel.
  let remaining=20*1024*1024
  const queue=[...parts.values()].slice(0,64)
  async function download(){
    while(queue.length){
      const part=queue.shift()
      if(!Number.isSafeInteger(part.size)||part.size<1||part.size>remaining) continue
      remaining-=part.size
      try {
        const params={accountId:client.accountId,blobId:part.blobId,type:part.type,name:'inline'}
        const url=new URL(client.downloadUrl.replace(/\{(accountId|blobId|type|name)\}/g,
          (_,key)=>encodeURIComponent(params[key])),server)
        if(url.origin!==server || url.protocol!=='https:' || url.username || url.password) continue
        const response=await fetch(url,{
          headers:{Authorization:'Basic '+auth},cache:'no-store',credentials:'omit',
          redirect:'error',signal:AbortSignal.timeout(8500)
        })
        if(!response.ok) continue
        const blob=await response.blob()
        if(blob.size>part.size) continue
        const reader=new FileReader()
        const data=await new Promise((resolve,reject)=>{
          reader.onload=()=>resolve(reader.result)
          reader.onerror=reject
          reader.readAsDataURL(blob.slice(0,blob.size,part.type))
        })
        images.push([part.cid,data])
      } catch {
        // A missing inline image must not make the rest of the email unreadable.
      }
    }
  }
  await Promise.all([download(),download(),download(),download()])
  return images
}
async function messageBody(client,id,server,auth) {
  const {call}=client
  const [result]=await call(['Email/get',{
    ids:[id], properties:['id','from','textBody','htmlBody','bodyValues','bodyStructure','attachments'],
    bodyProperties:['type','partId','cid','size','blobId','subParts'],fetchTextBodyValues:true,fetchHTMLBodyValues:true
  }])
  const email=result.list.find(item=>item.id===id)
  if(!email) throw Error(t('missing'))
  for(const parts of [email.htmlBody,email.textBody]){
    const body=[]
    for(const part of parts||[]){
      const value=email.bodyValues?.[part.partId]
      if(!value?.value || value.isTruncated || !['text/html','text/plain'].includes(part.type)) continue
      body.push({html:part.type==='text/html',text:value.value})
    }
    if(body.length){
      const images=body.some(part=>part.html && /cid:/i.test(part.text))
        ? await embeddedImages(email,client,server,auth) : []
      return {body,images,address:email.from?.[0]?.email}
    }
  }
  throw Error(t('noBody'))
}

async function mailAction(msg,state,auth){
  const box=state.box
  if(!box || msg.accountId!==box.accountId || msg.server!==state.server) throw Error(t('missing'))
  const client=await connect(state.server,auth)
  const {call,accountId}=client
  if(accountId!==box.accountId) throw Error(t('missing'))
  if(msg.type==='body') return messageBody(client,msg.id,state.server,auth)
  // Patch only the seen keyword, preserving all other flags and labels.
  // Read messages are no longer in the unread cache. The popup retains
  // their original list entries until it is closed or manually refreshed.
  const restore=msg.restore
  const ids=restore?[restore.id]:box.items.map(item=>item.id).filter(id=>msg.ids.includes(id))
  if(!ids.length) return {box,marked:[]}
  const update=Object.fromEntries(ids.map(id=>[id,{'keywords/$seen':restore?null:true}]))
  const [result]=await call(['Email/set',{update}])
  // A successful update may have a null value in the JMAP response.
  const marked=ids.filter(id=>Object.hasOwn(result.updated||{},id))
  if(marked.length){
    if(restore){
      const {history}=await local.get('history')
      if(history && !history.ids.includes(restore.id)){
        history.ids=[restore.id,...history.ids].slice(0,200)
        await local.set({history})
      }
      // Use the server count if other clients have also changed the inbox.
      try { Object.assign(box,await inbox(client)) }
      catch {
        if(!box.items.some(item=>item.id===restore.id)){
          box.items=[restore,...box.items].sort((a,b)=>Date.parse(b.time)-Date.parse(a.time)).slice(0,20)
          box.count++
        }
        box.updated=0
      }
    } else {
      box.items=box.items.filter(item=>!marked.includes(item.id))
      box.count=Math.max(0,box.count-marked.length)
    }
    await session.set({box})
    await unreadBadge(box.count)
    if(!restore) await clearAlerts(marked)
  }
  return {box,marked,error:marked.length<ids.length?t(restore?'unreadFailed':'markFailed'):null}
}
async function unreadBadge(count){
  if((await local.get('showBadge')).showBadge===false) return badge('',t('inboxTitle')+' '+count)
  return badge(count>999?'999+':String(count||''),t('inboxTitle')+' '+count)
}
async function badge(text,title) {
  await chrome.action.setBadgeBackgroundColor({color:text==='!'?'#EF4444':'#1178D2'})
  await chrome.action.setBadgeText({text})
  await chrome.action.setTitle({title})
}
async function run(msg) {
  await ready
  const saved=await local.get(['auth','notify','login','history','server','webmail'])
  language=(await local.get('language')).language || 'en'
  if(msg.type==='logout'){
    stopEvents()
    await local.remove(['auth','login','server','webmail','history','autoImages'])
    await session.clear()
    if(saved.server) await chrome.permissions.remove(sitePermission(saved.server))
    await clearAlerts()
    await badge('',t('defaultTitle'))
    return {}
  }
  if(msg.type==='testAlert'){
    try {
      await desktopAlert('test','Stalwart Mail',t('testBody'))
      await session.set({alertError:false})
      return {ok:true}
    } catch {
      await session.set({alertError:true})
      return {error:t('alertsBlocked')}
    }
  }
  if(msg.type==='settings'){
    if(typeof msg.showBadge==='boolean'){
      await local.set({showBadge:msg.showBadge})
      const {box,error}=await session.get(['box','error'])
      if(box && !error) await unreadBadge(box.count)
    }
    if(typeof msg.notify==='boolean') await local.set({notify:msg.notify})
    if(msg.notify===false){
      await clearAlerts()
      await session.remove('alertError')
    }
    return {ok:true}
  }

  const cache=await session.get(['auth','box','error'])
  const login=msg.type==='login'
  // Never reuse credentials from a version that did not bind them to a server.
  if (!saved.server && (saved.auth || cache.auth)) {
    await local.remove(['auth','history'])
    await session.clear()
  }
  if (!login && !saved.server) {
    if(saved.login) await badge('↗',t('signIn'))
    return {login:saved.login}
  }
  const {server,webmail} = login ? parseAddresses(msg.server,msg.webmail) : parseAddresses(saved.server,saved.webmail)
  const auth=login?btoa(String.fromCharCode(...new TextEncoder().encode(msg.login+':'+msg.password))):cache.auth||saved.auth
  if(!auth){
    stopEvents()
    if(saved.login) await badge('↗',t('signIn'))
    return {login:saved.login,server,webmail}
  }
  const state={server,webmail,connected:true,login:saved.login,notify:saved.notify!==false,box:cache.box,error:cache.error}
  if(['body','mark'].includes(msg.type)){
    try { return await mailAction(msg,state,auth) }
    catch(error) { return {error:error.message} }
  }
  if(msg.type==='state' && stream && cache.box?.accountId && (cache.box.items.length || !cache.box.count)) return state
  let box,client
  try {
    client=await connect(server,auth)
    box=await inbox(client)
  }
  catch(e) {
    if(login) {
      await chrome.permissions.remove(sitePermission(server))
      return {error:e.message}
    }
    stopEvents()
    await session.set({error:e.message})
    await badge('!','Stalwart • '+e.message)
    return {...state,error:e.message}
  }
  if(login) {
    await local.set({login:msg.login,server,webmail,notify:state.notify})
    await (msg.remember?local:session).set({auth})
    await (msg.remember?session:local).remove('auth')
    state.login=msg.login
  }
  watchEvents(server,auth,client)
  const ids=box.items.map(e=>e.id)
  const previous=login?null:saved.history
  const fresh=previous?box.items.filter(e=>!previous.ids.includes(e.id) &&
    (previous.ids.length<20 || Date.parse(e.time)>=previous.oldest)):[]
  await local.set({history:{ids:[...new Set([...ids,...(previous?.ids||[])])].slice(0,200),
    oldest:box.items.length===20?Date.parse(box.items.at(-1).time):0}})
  await session.set({box,error:null})
  await unreadBadge(box.count)
  if(state.notify) await notifyMail(fresh)
  return {...state,box,error:null}
}
let queue=Promise.resolve()
function execute(msg) {
  queue=queue.then(()=>run(msg)).catch(()=>({error:t('unexpected')}))
  return queue
}
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  const settings=sender.url===chrome.runtime.getURL('settings.html')
  if(settings && !['settings','testAlert'].includes(msg.type)) return
  if(!settings && sender.url!==chrome.runtime.getURL('popup.html')) return
  execute(msg).then(reply)
  return true
})
async function start(){
  await chrome.alarms.create('check',{periodInMinutes:1})
  await execute({type:'refresh'})
}
chrome.runtime.onInstalled.addListener(start)
chrome.runtime.onStartup.addListener(start)
chrome.alarms.onAlarm.addListener(async alarm=>{
  if(alarm.name!=='check') return
  const {box}=await session.get('box')
  const healthy=stream?.last && Date.now()-stream.last<40000
  if(!healthy || !box || Date.now()-box.updated>=300000) await execute({type:'refresh'})
})
