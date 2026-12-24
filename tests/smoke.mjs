import {chromium} from 'playwright'
import path from 'node:path'
import assert from 'node:assert/strict'
const ext=path.resolve('extension')
const ctx=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,ignoreDefaultArgs:['--disable-extensions'],args:['--disable-gpu','--disable-dev-shm-usage','--load-extension='+ext,'--disable-extensions-except='+ext]})
try {
const w=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:5000})
console.log(w.url())
const p=await ctx.newPage()
p.setDefaultTimeout(4000)
p.on('pageerror',console.log)
await w.evaluate(()=>{
 self.streamCount=0
 self.emit=(text)=>self.feed.enqueue(new TextEncoder().encode(text))
 self.changes=[];self.n=1;self.alerts=[];self.requests=[]
 chrome.permissions.contains=async ({origins})=>origins[0]==='https://mail.example.com/*'
 chrome.permissions.remove=async ()=>true
 chrome.notifications.create=async(id,a)=>alerts.push(a)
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
 if(!opts.body)return Response.json({eventSourceUrl:self.noPush?'https://other.example.com/events':'/jmap/eventsource/?types={types}&closeafter={closeafter}&ping={ping}',primaryAccounts:{'urn:ietf:params:jmap:mail':'1'},apiUrl:self.foreign?'https://other.example.com/jmap/':'/jmap/'})
 let ids=Array.from({length:n},(_,i)=>String(n-i))
 function result(name,args){
   if(name==='Mailbox/get') return {list:[{id:'I',role:'inbox',unreadEmails:n}]}
   if(name==='Email/query') return {ids}
   if(name==='Email/set'){
     changes.push(args.update)
     const updated={},notUpdated={}
     for(const id of Object.keys(args.update)){
       if(self.failId===id) notUpdated[id]={type:'forbidden'}
       else updated[id]=null
     }
     return {updated,notUpdated}
   }
   if(args.fetchHTMLBodyValues && args.fetchTextBodyValues){
     const id=args.ids[0]
     if(self.missing) return {list:[],notFound:[id]}
     const html='<p>Hi Alex,</p><p>I’ve added the latest mockups to the agenda. Can we start with the mobile layout?</p><p><strong>Thursday’s review</strong></p><ol><li>Mobile navigation</li><li>Sign-in and onboarding</li><li>Next steps</li></ol><p>Thanks,<br>Maya</p><img src="https://blocked.example.com/pixel"><script>bad()</script><style>body{display:none}</style>'
     const part={partId:'1',type:self.plain?'text/plain':'text/html'}
     return {list:[{id,from:[{email:'maya@example.com'}],htmlBody:self.plain?[]:[part],textBody:[part],
       bodyValues:{'1':{value:self.plain?'Plain text <b>literal</b>':html}}}]}
   }
   return {list:ids.map(email)}
 }
 return Response.json({methodResponses:JSON.parse(opts.body).methodCalls.map(([name,args,id])=>[name,result(name,args),id])})
 }
})
await p.goto(w.url().replace('worker.js','popup.html'))
await p.evaluate(()=>{
  chrome.permissions.request=async ({origins})=>origins[0]==='https://mail.example.com/*'
})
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
await p.click('#language')
await p.waitForFunction(()=>document.documentElement.lang==='ru')
await p.click('#menuBtn')
await p.click('#language')
await p.waitForFunction(()=>document.documentElement.lang==='en')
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
assert.equal(await w.evaluate(()=>chrome.action.getBadgeText({})),'2')
assert.equal(await w.evaluate(()=>streamCount),1)
await w.evaluate(()=>{n=8;feed.close()})
await p.waitForFunction(()=>document.querySelector('#count').textContent==='8')
assert.equal(await p.locator('.user-account-bar').getByText('Inbox').count(),0)
assert.ok(await p.locator('.brand-left img').evaluate(img=>img.naturalWidth>0))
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
assert.equal(await p.innerText('#body strong'),'Thursday’s review')
assert.equal(await p.locator('#body img,#body script,#body style').count(),0)
assert.deepEqual(await w.evaluate(()=>changes[0]),{'8':{'keywords/$seen':true}})
assert.equal(await w.evaluate(()=>chrome.action.getBadgeText({})),'7')
await capture('reader')
assert.equal(await w.evaluate(()=>streamCount),2)
await p.click('#back')
assert.equal(await p.locator('.is-read').count(),1)
await w.evaluate(()=>self.plain=true)
await p.locator('.mail-open').first().click()
await p.waitForSelector('#reader')
assert.equal(await p.innerText('#body'),'Plain text <b>literal</b>')
assert.equal(await w.evaluate(()=>changes.length),1)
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
await p.click('#notify')
await p.waitForSelector('#refresh:enabled')
assert.equal(await w.evaluate(async()=>(await chrome.storage.local.get('notify')).notify),false)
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
assert.equal(await w.evaluate(async()=>!!((await chrome.storage.local.get()).auth||(await chrome.storage.session.get()).auth)),false)
console.log('PASS')
}finally{await ctx.close()}
