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
 self.fetch=async (url,opts)=>{
 requests.push(url.href)
 if(n<0)return new Response('',{status:401})
 if(!opts.body)return Response.json({primaryAccounts:{'urn:ietf:params:jmap:mail':'1'},apiUrl:self.foreign?'https://other.example.com/jmap/':'/jmap/'})
 let ids=Array.from({length:n},(_,i)=>String(n-i))
 return Response.json({methodResponses:JSON.parse(opts.body).methodCalls.map(([name,args,id])=>[name, name==='Mailbox/get'?{list:[{id:'I',role:'inbox',unreadEmails:n}]}:name==='Email/query'?{ids}:{list:ids.map(id=>({id,from:[{name:'Test'}],subject:'Hello '+id,preview:'Message preview',receivedAt:new Date().toISOString()}))},id])})
 }
})
await p.goto(w.url().replace('worker.js','popup.html'))
await p.evaluate(()=>{
  chrome.permissions.request=async ({origins})=>origins[0]==='https://mail.example.com/*'
})
await p.fill('#server','http://mail.example.com')
await p.fill('#webmail','https://webmail.example.com/inbox')
await p.fill('#login','tester')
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
await w.evaluate(()=>n=-1)
await p.click('#refresh')
await p.waitForSelector('.error')
await p.click('#logout')
await p.waitForSelector('form')
assert.equal(await w.evaluate(async()=>!!((await chrome.storage.local.get()).auth||(await chrome.storage.session.get()).auth)),false)
console.log('PASS')
}finally{await ctx.close()}
