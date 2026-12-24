import {chromium} from 'playwright'
import path from 'node:path'
import assert from 'node:assert/strict'
import {createServer} from 'node:https'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {X509Certificate,createHash} from 'node:crypto'
import {once} from 'node:events'

// Use a temporary, pinned local certificate for real image requests in sandboxed frames.
const pem=execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1',
  '-keyout','-','-out','-','-subj','/CN=localhost','-addext','subjectAltName=IP:127.0.0.1'],
  {encoding:'utf8',stdio:['ignore','pipe','ignore']})
const cert=pem.slice(pem.indexOf('-----BEGIN CERTIFICATE-----'))
const key=pem.slice(0,pem.indexOf('-----BEGIN CERTIFICATE-----'))
const pin=createHash('sha256').update(new X509Certificate(cert).publicKey.export({type:'spki',format:'der'})).digest('base64')
let external=0
const server=createServer({key,cert},(req,res)=>{
  assert.equal(req.url,'/pixel')
  assert.equal(req.headers.authorization,undefined)
  assert.equal(req.headers.referer,undefined)
  external++
  res.writeHead(200,{'Content-Type':'image/png','Cache-Control':'no-store','Access-Control-Allow-Origin':'*'})
  res.end(readFileSync('extension/32.png'))
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
server.unref()
const ext=path.resolve('extension')
const ctx=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,ignoreDefaultArgs:['--disable-extensions'],args:['--ignore-certificate-errors-spki-list='+pin,'--disable-gpu','--disable-dev-shm-usage','--load-extension='+ext,'--disable-extensions-except='+ext]})
try {
const w=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:5000})
console.log(w.url())
const p=await ctx.newPage()
p.setDefaultTimeout(4000)
p.on('pageerror',console.log)
await ctx.route('https://webmail.example.com/**',r=>r.fulfill({body:'Webmail'}))
await w.evaluate(imageOrigin=>{
 self.streamCount=0
 self.emit=(text)=>self.feed.enqueue(new TextEncoder().encode(text))
 self.readIds=new Set();self.changes=[];self.n=1;self.alerts=[];self.requests=[]
 chrome.permissions.contains=async ({origins})=>origins[0]==='https://mail.example.com/*'
 chrome.permissions.remove=async ()=>true
 self.cleared=[]
 chrome.notifications.getPermissionLevel=async()=>self.blocked?'denied':'granted'
 chrome.notifications.create=async(id,a)=>alerts.push({id,...a})
 chrome.notifications.clear=async id=>cleared.push(id)
 const samples=[
   ['Maya Brooks','Design review · Thursday at 10','I’ve added the latest mockups to the agenda. Can we start with the mobile layout?'],
   ['Harbor Studio','Your June statement is ready','Your monthly statement is available in your account.'],
   ['Daniel Park','Re: Weekend plans','The trail opens at nine. I’ll bring coffee and meet you by the station.'],
   ['Northline','Your order has shipped','The parcel is on its way. You can follow its progress from your order page.'],
   ['Eva Chen','Notes from today’s meeting','Here are the next steps we agreed on.']
 ]
 function email(id,index){
   const [name,subject,preview]=n===8?samples[index%samples.length]:['Test','Hello '+id,'Message preview']
   const date=new Date()
   date.setHours(11-index,45-index*5,0,0)
   return {id,from:[{name}],subject,preview,receivedAt:date.toISOString()}
 }
 self.fetch=async (url,opts)=>{
 requests.push(String(url))
 if(n<0)return new Response('',{status:401})
 if(opts.headers.Accept==='text/event-stream'){
   self.streamCount++
   self.streamHeaders=opts.headers.Authorization.startsWith('Basic ')
   self.streamURL=url.toString()
   self.streamSignal=opts.signal
   return new Response(new ReadableStream({start(controller){
     self.feed=controller
     emit('event: ping\ndata: {"interval":15}\n\n')
   }}),{headers:{'Content-Type':'text/event-stream; charset=utf-8'}})
 }
 if(String(url).includes('/download/')){
   self.cidAuth=opts.headers.Authorization.startsWith('Basic ')
   return new Response(Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+XxwbWQAAAABJRU5ErkJggg=='),c=>c.charCodeAt(0)),{headers:{'Content-Type':'image/png'}})
 }
 if(!opts.body)return Response.json({downloadUrl:'/download/{accountId}/{blobId}/{name}?type={type}',eventSourceUrl:self.noPush?'https://other.example.com/events':'/jmap/eventsource/?types={types}&closeafter={closeafter}&ping={ping}',primaryAccounts:{'urn:ietf:params:jmap:mail':'1'},apiUrl:self.foreign?'https://other.example.com/jmap/':'/jmap/'})
 let ids=Array.from({length:n},(_,i)=>String(n-i)).filter(id=>!readIds.has(id))
 function result(name,args){
   if(name==='Mailbox/get') return {list:[{id:'I',role:'inbox',unreadEmails:ids.length}]}
   if(name==='Email/query') return {ids}
   if(name==='Email/set'){
     changes.push(args.update)
     const updated={},notUpdated={}
     for(const id of Object.keys(args.update)){
       if(self.failId===id) notUpdated[id]={type:'forbidden'}
       else {
         updated[id]=null
         if(args.update[id]['keywords/$seen']===null) readIds.delete(id)
         else readIds.add(id)
       }
     }
     return {updated,notUpdated}
   }
   if(args.fetchHTMLBodyValues && args.fetchTextBodyValues){
     const id=args.ids[0]
     if(self.missing) return {list:[],notFound:[id]}
     const html=`<html><head><style>.hero{background:#173651;color:white;padding:18px 24px}body{margin:0;background:#eff4f8;font:15px/1.45 Arial}</style></head>
     <body><table width="100%" cellspacing="0"><tr><td class="hero"><img src="cid:logo%40example.com" width="22" height="22" style="vertical-align:middle;border-radius:50%"> &nbsp; STUDIO &nbsp; / &nbsp; <strong>Thursday’s review</strong></td></tr>
     <tr><td style="padding:18px 28px;color:#18354c"><h2 style="margin:0;color:#156592">Design review · 10:00</h2>
     <p>Hi Alex,</p><p>I’ve added the latest mockups to the agenda. Can we start with the mobile layout?</p>
     <ol><li>Mobile navigation</li><li>Sign-in and onboarding</li><li>Next steps</li></ol>
     <a href="https://webmail.example.com/agenda" style="color:#156592">View the agenda →</a>
     <img width="1" height="1" src="${imageOrigin}/pixel" onload="bad()"></td></tr></table>
     <script>bad()</script><meta http-equiv="refresh" content="0;url=${imageOrigin}/nav"></body></html>`
     const part={partId:'1',type:self.plain?'text/plain':'text/html'}
     return {list:[{id,bodyStructure:{subParts:[{type:'image/png',cid:'logo@example.com',blobId:'B123',size:80}]},from:[{email:'maya@example.com'}],htmlBody:self.plain?[]:[part],textBody:[part],
       bodyValues:{'1':{value:self.plain?'Plain text <b>literal</b>':html}}}]}
   }
   return {list:ids.map(email)}
 }
 return Response.json({methodResponses:JSON.parse(opts.body).methodCalls.map(([name,args,id])=>[name,result(name,args),id])})
 }
},'https://127.0.0.1:'+server.address().port)
await p.goto(w.url().replace('worker.js','popup.html'))
async function capture(name){
  const body=p.locator('body')
  const {width,height}=await body.boundingBox()
  assert.equal(width,700)
  assert.ok(height>=260 && height<=500)
  if(process.env.PREVIEW){
    await p.mouse.move(2,2)
    await p.waitForTimeout(300)
    await body.screenshot({path:process.env.PREVIEW+'/'+name+'.png'})
  }
}
await p.waitForSelector('#connect')
assert.equal(await p.innerText('#connect'),'Connect Stalwart Mail')
await capture('connect')
await p.click('#menuBtn')
await p.click('#settingsBtn')
await p.waitForSelector('#notify')
await p.selectOption('#language','ru')
await p.waitForFunction(()=>document.documentElement.lang==='ru')
await p.selectOption('#language','en')
await p.waitForFunction(()=>document.documentElement.lang==='en')
await p.click('#backBtn')
await p.waitForSelector('#connect')
await p.evaluate(()=>{
  chrome.permissions.request=async ({origins})=>origins[0]==='https://mail.example.com/*'
})
await p.click('#connect')
await capture('form')
await p.fill('#server','http://mail.example.com')
await p.fill('#webmail','https://webmail.example.com/inbox')
await p.fill('#login','alex@example.com')
await p.fill('#password','test')
await p.click('form button')
await p.waitForSelector('.error')
assert.deepEqual(await w.evaluate(()=>requests),[])
await p.fill('#server','https://mail.example.com:8443')
await w.evaluate(()=>self.foreign=true)
await p.click('form button')
await p.waitForFunction(()=>document.querySelector('#status').textContent.includes('JMAP'))
assert.deepEqual(await w.evaluate(()=>requests),['https://mail.example.com:8443/jmap/session'])
await w.evaluate(()=>self.foreign=false)
await p.click('form button')
await p.waitForSelector('.mail-open')
assert.equal(await p.getAttribute('#webmailLink','href'),'https://webmail.example.com/inbox')
for(const selector of ['#account','.user-avatar']){
  const opened=ctx.waitForEvent('page',{timeout:4000})
  await p.click(selector)
  const tab=await opened
  await tab.waitForURL('https://webmail.example.com/inbox',{timeout:4000})
  await tab.close()
}
assert.equal(await w.evaluate(()=>streamURL),'https://mail.example.com:8443/jmap/eventsource/?types=Email,Mailbox&closeafter=no&ping=15')
assert.equal(await w.evaluate(()=>streamHeaders),true)
assert.ok(await w.evaluate(()=>requests.includes('https://mail.example.com:8443/jmap/')))
assert.equal(await p.innerText('.snippet'),'Message preview')
assert.equal(await w.evaluate(()=>alerts.length),0)
await w.evaluate(()=>{
  n=2
  emit('event: state\r\ndata: {"changed":{"1":')
  emit('{"Email":"new"}}}\r\n\r\n')
})
await p.waitForFunction(()=>document.querySelector('#count').textContent==='2')
await p.click('#refresh')
await p.waitForSelector('#refresh:enabled')
assert.equal(await w.evaluate(()=>alerts.length),1)
assert.equal(await w.evaluate(()=>alerts[0].id),'mail:2')
assert.equal(await w.evaluate(()=>alerts[0].title),'Test')
assert.equal(await w.evaluate(()=>alerts[0].message),'Hello 2')
assert.match(await p.innerText('#arrival'),/Hello 2/)
assert.equal(await w.evaluate(()=>chrome.action.getBadgeText({})),'2')
assert.equal(await w.evaluate(()=>streamCount),1)
await w.evaluate(()=>{n=8;feed.close()})
await p.waitForFunction(()=>document.querySelector('#count').textContent==='8')
assert.equal(await p.locator('.user-account-bar').getByText('Inbox').count(),0)
assert.ok(await p.locator('.brand-left img').evaluate(img=>img.naturalWidth>0))
await p.waitForFunction(()=>document.querySelector('#arrival').textContent.includes('New messages'))
assert.deepEqual(await w.evaluate(()=>alerts.map(a=>a.id)),['mail:2','mail:3','mail:4','mail:5','mail:6','mail:7','mail:8'])
const alertTab=ctx.waitForEvent('page',{timeout:4000})
await w.evaluate(()=>openAlert('mail:5'))
const targetTab=await alertTab
await targetTab.waitForURL('https://webmail.example.com/mail/message/5?owner=1',{timeout:4000})
await targetTab.close()
await p.evaluate(()=>hideArrival())
await capture('inbox')
await p.click('#theme')
await capture('light')
await p.click('#theme')
await w.evaluate(()=>self.missing=true)
await p.locator('.mail-open').first().click()
await p.waitForSelector('.error')
assert.equal(await w.evaluate(()=>changes.length),0)
await w.evaluate(()=>self.missing=false)
await p.locator('.mail-open').first().click()
await p.waitForSelector('#reader')
await p.waitForFunction(()=>document.querySelector('#count').textContent==='7')
const mail=p.frameLocator('#body iframe')
assert.equal(await mail.locator('strong').innerText(),'Thursday’s review')
assert.equal(await mail.locator('script,meta[http-equiv="refresh"],[onload]').count(),0)
assert.equal(await mail.locator('.hero').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(23, 54, 81)')
assert.ok(await w.evaluate(()=>self.cidAuth))
assert.ok((await mail.locator('img').first().getAttribute('src')).startsWith('data:image/png;base64,'))
assert.equal(await mail.locator('img').first().evaluate(img=>img.naturalWidth),1)
assert.equal(external,0)
await p.click('#loadImages')
await p.waitForTimeout(300)
assert.equal(external,1)
assert.equal(await mail.locator('img').last().evaluate(img=>img.naturalWidth),32)
assert.deepEqual(await w.evaluate(()=>changes[0]),{'8':{'keywords/$seen':true}})
assert.equal(await w.evaluate(()=>chrome.action.getBadgeText({})),'7')
assert.ok(await w.evaluate(()=>cleared.includes('mail:8') && !cleared.includes('mail:6')))
await capture('reader')
const alertsBeforeRestore=await w.evaluate(()=>alerts.length)
assert.equal(await p.getAttribute('#toggleRead','title'),'Mark as unread')
await w.evaluate(()=>self.failId='8')
await p.click('#toggleRead')
await p.waitForSelector('.error')
assert.equal(await p.innerText('#count'),'7')
assert.equal(await p.getAttribute('#toggleRead','title'),'Mark as unread')
await w.evaluate(()=>self.failId=null)
await p.click('#toggleRead')
await p.waitForSelector('#toggleRead[title="Mark as read"]:enabled')
assert.equal(await w.evaluate(()=>chrome.action.getBadgeText({})),'8')
assert.deepEqual(await w.evaluate(()=>changes.at(-1)),{'8':{'keywords/$seen':null}})
assert.equal(await p.isVisible('#reader'),true)
await p.click('#toggleRead')
await p.waitForSelector('#toggleRead[title="Mark as unread"]:enabled')
assert.equal(await p.evaluate(()=>messageLink('https://webmail.example.com','M9','A1')),
  'https://webmail.example.com/mail/message/M9?owner=A1')
assert.equal(await p.evaluate(()=>messageLink('https://webmail.example.com/app/ru/mail/folder/inbox?account=a&view=old#x','M9','A1')),
  'https://webmail.example.com/app/ru/mail/message/M9?account=a&owner=A1')
assert.equal(await p.evaluate(()=>messageLink('','M9','A1')),null)
for(const selector of ['#subject','#from']){
  const opened=ctx.waitForEvent('page',{timeout:4000})
  await p.click(selector)
  const tab=await opened
  await tab.waitForURL('https://webmail.example.com/mail/message/8?owner=1',{timeout:4000})
  await tab.close()
}
assert.equal(await w.evaluate(()=>streamCount),2)
await p.click('#back')
assert.equal(await p.locator('.is-read').count(),1)
await p.click('.mark-unread-btn')
await p.waitForFunction(()=>document.querySelector('#count').textContent==='8')
assert.equal(await p.locator('.is-read').count(),0)
assert.equal(await w.evaluate(async()=>(await chrome.storage.session.get('box')).box.items.filter(m=>m.id==='8').length),1)
await p.click('#refresh')
await p.waitForSelector('#refresh:enabled')
assert.equal(await w.evaluate(()=>alerts.length),alertsBeforeRestore)
assert.equal(await p.innerText('#count'),'8')
await p.locator('.mark-read-btn').first().click()
await p.waitForFunction(()=>document.querySelector('#count').textContent==='7')
const updatesBeforeReopen=await w.evaluate(()=>changes.length)
const settings=await ctx.newPage()
settings.setDefaultTimeout(4000)
await settings.goto(w.url().replace('worker.js','settings.html'))
await settings.waitForSelector('#notify')
assert.equal(await settings.innerText('#email'),'alex@example.com')
if(process.env.PREVIEW) await settings.locator('body').screenshot({path:process.env.PREVIEW+'/settings.png'})
await settings.click('#darkMode')
await p.waitForFunction(()=>document.body.dataset.theme==='light-popup')
await settings.click('#darkMode')
await p.waitForFunction(()=>document.body.dataset.theme==='default')
await settings.click('#snippets')
await p.waitForSelector('.snippet',{state:'hidden'})
await settings.click('#snippets')
await p.waitForSelector('.snippet')
await settings.click('#showBadge')
await settings.waitForSelector('#showBadge:enabled')
assert.equal(await w.evaluate(()=>chrome.action.getBadgeText({})),'')
await settings.click('#showBadge')
await settings.waitForSelector('#showBadge:enabled')
assert.equal(await w.evaluate(()=>chrome.action.getBadgeText({})),'7')
await settings.fill('#webmail','https://webmail.example.com/mail')
await settings.click('#webForm button')
await p.waitForFunction(()=>document.querySelector('#account').href==='https://webmail.example.com/mail')
await settings.click('#autoImages')
await settings.waitForSelector('#autoImages:enabled')
await settings.close()
await p.locator('.mail-open').first().click()
await p.waitForSelector('#reader')
await mail.locator('img').last().evaluate(img=>img.decode())
assert.equal(external,2)
assert.equal(await p.isVisible('#loadImages'),false)
await p.click('#back')
await w.evaluate(()=>self.plain=true)
await p.locator('.mail-open').first().click()
await p.waitForSelector('#reader')
assert.equal(await p.innerText('#body'),'Plain text <b>literal</b>')
assert.equal(await w.evaluate(()=>changes.length),updatesBeforeReopen)
await p.click('#back')
await p.locator('.mark-read-btn').first().click()
await p.waitForFunction(()=>document.querySelector('#count').textContent==='6')
assert.equal(await p.isVisible('#reader'),false)
await w.evaluate(()=>self.failId='3')
await p.click('.unread-badge')
await p.waitForSelector('.error')
assert.equal(await p.innerText('#count'),'1')
assert.equal(await p.locator('.mark-read-btn').count(),1)
await w.evaluate(()=>self.failId=null)
await p.click('.unread-badge')
await p.waitForFunction(()=>document.querySelector('#count').textContent==='0')
assert.equal(await w.evaluate(()=>chrome.action.getBadgeText({})),'')
assert.equal(await w.evaluate(async()=>JSON.stringify(await chrome.storage.session.get()).includes('Thursday’s review')),false)
await p.click('#menuBtn')
await p.click('#settingsBtn')
await p.waitForSelector('#notify')
await w.evaluate(()=>self.blocked=true)
await p.click('#testAlert')
await p.waitForSelector('#status.error')
await w.evaluate(()=>self.blocked=false)
await p.click('#testAlert')
await p.waitForSelector('#status.error',{state:'hidden'})
assert.equal(await w.evaluate(()=>alerts.at(-1).id),'test')
const beforeMute=await w.evaluate(()=>alerts.length)
await p.click('#notify')
await p.waitForSelector('#notify:enabled')
assert.equal(await w.evaluate(async()=>(await chrome.storage.local.get('notify')).notify),false)
await p.click('#backBtn')
await p.waitForSelector('#refresh:enabled')
await w.evaluate(()=>n=9)
await p.click('#refresh')
await p.waitForSelector('#refresh:enabled')
assert.equal(await w.evaluate(()=>alerts.length),beforeMute)
assert.equal(await p.isVisible('#arrival'),false)
await w.evaluate(()=>{n=0;self.noPush=true})
await p.click('#refresh')
await p.waitForSelector('.empty-state')
assert.equal(await p.innerText('.empty-state'),'No unread messages')
assert.ok(await w.evaluate(()=>streamSignal.aborted && !requests.some(url=>url.includes('other.example.com'))))
await p.waitForSelector('.status-indicator.polling')
await w.evaluate(()=>n=-1)
await p.click('#refresh')
await p.waitForSelector('.error')
await p.click('#menuBtn')
await p.click('#logout')
await p.waitForSelector('#connect')
assert.equal(await w.evaluate(async()=>!!(await chrome.storage.local.get('autoImages')).autoImages),false)
assert.equal(await w.evaluate(async()=>!!((await chrome.storage.local.get()).auth||(await chrome.storage.session.get()).auth)),false)
console.log('PASS')
}finally{await ctx.close();server.close()}
