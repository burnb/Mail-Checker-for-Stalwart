importScripts('addresses.js')
const mail = 'urn:ietf:params:jmap:mail'
const {local, session} = chrome.storage
const ready = local.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'})
async function request(origin, url, auth, body) {
  const target = new URL(url,origin)
  if (target.origin !== origin) throw Error('Сервер вернул неизвестный адрес JMAP.')
  const r = await fetch(target, {
    method:body?'POST':'GET', redirect:'error', credentials:'omit', cache:'no-store',
    headers:{Authorization:'Basic '+auth, ...(body && {'Content-Type':'application/json'})},
    body:body && JSON.stringify(body), signal:AbortSignal.timeout(8500)
  }).catch(()=>{throw Error('Нет связи с сервером. Проверьте сеть.')})
  if ([401,403].includes(r.status)) throw Error('Проверьте логин, пароль приложения и доступ к JMAP.')
  if (!r.ok) throw Error('Ошибка сервера HTTP '+r.status)
  return r.json()
}
async function inbox(server, auth) {
  if (!await chrome.permissions.contains(sitePermission(server))) {
    throw Error('Нет доступа к серверу. Выйдите и подключитесь заново.')
  }
  const s = await request(server, '/jmap/session',auth)
  const accountId = s.primaryAccounts?.[mail]
  if (!accountId || !s.apiUrl) throw Error('Нет доступа к почте. Проверьте логин и пароль приложения.')
  async function call(...calls) {
    const data = await request(server, s.apiUrl,auth,{
      using:['urn:ietf:params:jmap:core',mail],
      methodCalls:calls.map(([name,args],i)=>[name,{accountId,...args},String(i)])
    })
    return calls.map(([name],i)=>{
      const [method,result] = data.methodResponses?.[i] || []
      if(method!==name) throw Error('Ошибка JMAP '+name+' • '+(result?.type || 'нет ответа'))
      return result
    })
  }
  const [folders] = await call(['Mailbox/get',{properties:['id','role','unreadEmails']}])
  const folder = folders.list.find(f=>f.role==='inbox')
  if(!folder) throw Error('Папка «Входящие» не найдена.')
  const [query, emails] = await call(
    ['Email/query',{filter:{inMailbox:folder.id,notKeyword:'$seen'},limit:20,
      sort:[{property:'receivedAt',isAscending:false}]}],
    ['Email/get',{'#ids':{resultOf:'0',name:'Email/query',path:'/ids'},
      properties:['id','from','subject','preview','receivedAt']}])
  const items = query.ids.map(id=>emails.list.find(e=>e.id===id)).filter(Boolean).map(e=>({
    id:e.id, sender:e.from?.[0]?.name || e.from?.[0]?.email || 'Без отправителя',
    title:e.subject || 'Без темы', preview:(e.preview||'').slice(0,350), time:e.receivedAt
  }))
  return {count:folder.unreadEmails,items,updated:Date.now()}
}
async function badge(text,title) {
  await chrome.action.setBadgeBackgroundColor({color:text==='!'?'#B84030':'#16655F'})
  await chrome.action.setBadgeText({text})
  await chrome.action.setTitle({title})
}
async function run(msg) {
  await ready
  const saved=await local.get(['auth','notify','login','history','server','webmail'])
  if(msg.type==='logout'){
    await local.clear()
    await session.clear()
    if(saved.server) await chrome.permissions.remove(sitePermission(saved.server))
    await chrome.notifications.clear('inbox')
    await badge('','Stalwart • Входящие')
    return {}
  }
  if(msg.type==='settings') await local.set({notify:msg.notify})

  const cache=await session.get(['auth','box','error'])
  const login=msg.type==='login'
  // Never reuse credentials from a version that did not bind them to a server.
  if (!saved.server && (saved.auth || cache.auth)) {
    await local.remove(['auth','history'])
    await session.clear()
  }
  if (!login && !saved.server) {
    if(saved.login) await badge('↗','Войдите в Stalwart')
    return {login:saved.login}
  }
  const {server,webmail} = login ? parseAddresses(msg.server,msg.webmail) : parseAddresses(saved.server,saved.webmail)
  const auth=login?btoa(String.fromCharCode(...new TextEncoder().encode(msg.login+':'+msg.password))):cache.auth||saved.auth
  if(!auth){
    if(saved.login) await badge('↗','Войдите в Stalwart')
    return {login:saved.login,server,webmail}
  }
  const state={server,webmail,connected:true,login:saved.login,notify:saved.notify!==false,box:cache.box,error:cache.error}
  if(['state','settings'].includes(msg.type) && cache.box) return state
  let box
  try { box=await inbox(server,auth) }
  catch(e) {
    if(login) {
      await chrome.permissions.remove(sitePermission(server))
      return {error:e.message}
    }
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
  const ids=box.items.map(e=>e.id)
  const previous=login?null:saved.history
  const fresh=previous?box.items.filter(e=>!previous.ids.includes(e.id) &&
    (previous.ids.length<20 || Date.parse(e.time)>=previous.oldest)):[]
  await local.set({history:{ids:[...new Set([...ids,...(previous?.ids||[])])].slice(0,200),
    oldest:box.items.length===20?Date.parse(box.items.at(-1).time):0}})
  await session.set({box,error:null})
  await badge(box.count>999?'999+':String(box.count||''),'Входящие • '+box.count)
  if(state.notify && fresh.length) {
    await chrome.notifications.create('inbox',{type:'basic',iconUrl:'128.png',
      title:fresh.length===1?fresh[0].sender:'Новых писем • '+fresh.length,
      message:fresh[0].title}).catch(()=>{})
  }
  return {...state,box,error:null}
}
let queue=Promise.resolve()
function execute(msg) {
  queue=queue.then(()=>run(msg)).catch(()=>({error:'Не удалось обработать данные. Повторите попытку.'}))
  return queue
}
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if(sender.url!==chrome.runtime.getURL('popup.html')) return
  execute(msg).then(reply)
  return true
})
chrome.notifications.onClicked.addListener(async id=>{
  chrome.notifications.clear(id)
  const {webmail}=await local.get('webmail')
  if(webmail) chrome.tabs.create({url:webmail})
  else await chrome.tabs.create({url:chrome.runtime.getURL('popup.html')})
})
async function start(){
  await chrome.alarms.create('check',{periodInMinutes:1})
  await execute({type:'refresh'})
}
chrome.runtime.onInstalled.addListener(start)
chrome.runtime.onStartup.addListener(start)
chrome.alarms.onAlarm.addListener(()=>execute({type:'refresh'}))
