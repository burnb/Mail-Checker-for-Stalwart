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
 self.n=1;self.alerts=[];self.requests=[]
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
 requests.push(url.href)
 if(n<0)return new Response('',{status:401})
 if(!opts.body)return Response.json({primaryAccounts:{'urn:ietf:params:jmap:mail':'1'},apiUrl:self.foreign?'https://other.example.com/jmap/':'/jmap/'})
 let ids=Array.from({length:n},(_,i)=>String(n-i))
 return Response.json({methodResponses:JSON.parse(opts.body).methodCalls.map(([name,args,id])=>[name, name==='Mailbox/get'?{list:[{id:'I',role:'inbox',unreadEmails:n}]}:name==='Email/query'?{ids}:{list:ids.map(email)},id])})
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
await p.waitForSelector('details')
assert.equal(await p.getAttribute('#webmailLink','href'),'https://webmail.example.com/inbox')
assert.equal(await w.evaluate(()=>requests.at(-1)),'https://mail.example.com:8443/jmap/')
await p.click('summary')
assert.equal(await p.innerText('article'),'Message preview')
assert.equal(await w.evaluate(()=>alerts.length),0)
await w.evaluate(()=>n=2)
await p.click('#refresh')
await p.waitForFunction(()=>document.querySelector('#count').textContent==='2')
await p.click('#refresh')
await p.waitForSelector('#refresh:enabled')
assert.equal(await w.evaluate(()=>alerts.length),1)
assert.equal(await w.evaluate(()=>chrome.action.getBadgeText({})),'2')
await w.evaluate(()=>n=8)
await p.click('#refresh')
await p.waitForFunction(()=>document.querySelector('#count').textContent==='8')
assert.equal(await p.locator('.user-account-bar').getByText('Inbox').count(),0)
assert.ok(await p.locator('.brand-left img').evaluate(img=>img.naturalWidth>0))
await capture('inbox')
await p.click('#theme')
await capture('light')
await p.click('#menuBtn')
await p.click('#notify')
await p.waitForSelector('#refresh:enabled')
assert.equal(await w.evaluate(async()=>(await chrome.storage.local.get('notify')).notify),false)
await w.evaluate(()=>n=0)
await p.click('#refresh')
await p.waitForSelector('.empty-state')
assert.equal(await p.innerText('.empty-state'),'No unread messages')
await w.evaluate(()=>n=-1)
await p.click('#refresh')
await p.waitForSelector('.error')
await p.click('#menuBtn')
await p.click('#logout')
await p.waitForSelector('#connect')
assert.equal(await w.evaluate(async()=>!!((await chrome.storage.local.get()).auth||(await chrome.storage.session.get()).auth)),false)
console.log('PASS')
}finally{await ctx.close()}
