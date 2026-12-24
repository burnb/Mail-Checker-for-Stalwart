const $ = selector => document.querySelector(selector)
let state = {}
let editing = false
let autoImages=false
function theme(value) {
  document.body.dataset.theme = value === 'light' ? 'light-popup' : 'default'
  localStorage.theme = value
}
theme(localStorage.theme || 'dark')
window.addEventListener('storage',event=>{
  if(event.key==='theme') document.body.dataset.theme=event.newValue==='light'?'light-popup':'default'
})
$('#theme').onclick = () => theme(localStorage.theme === 'light' ? 'dark' : 'light')

function menu(open) {
  $('#menu').classList.toggle('show',open)
  $('#menuBtn').setAttribute('aria-expanded',String(open))
}
$('#menuBtn').onclick = () => menu(!$('#menu').classList.contains('show'))
document.addEventListener('click',event=>{
  if(!event.target.closest('#menuBtn')) menu(false)
})
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'){
    if(current && !$('#menu').classList.contains('show')) showReader(null)
    menu(false)
  }
})
function translate(){
  document.documentElement.lang=language
  for(const node of document.querySelectorAll('[data-text]')) node.textContent=t(node.dataset.text)
  for(const node of document.querySelectorAll('[data-title]')){
    node.title=t(node.dataset.title)
    node.setAttribute('aria-label',node.title)
  }
  $('#remember').onchange()
}
$('#remember').onchange=()=>$('#hint').textContent=t($('#remember').checked?'persist':'temporary')
function element(tag,cls,text=''){
  const node=document.createElement(tag)
  node.className=cls
  node.textContent=text
  return node
}
function stamp(value){
  const date=new Date(value), today=new Date()
  if(Number.isNaN(date.getTime())) return ''
  if(date.toDateString()===today.toDateString()) return date.toLocaleTimeString(language,{hour:'2-digit',minute:'2-digit'})
  today.setDate(today.getDate()-1)
  if(date.toDateString()===today.toDateString()) return t('yesterday')
  return date.toLocaleDateString(language,{month:'short',day:'numeric'})
}
let current=null
let busy=false
let scrollPosition=0
let rows=[]
const seen=new Set()

function readControl(button,m){
  const read=seen.has(m.id)
  button.title=t(read?'markUnread':'mark')
  button.setAttribute('aria-label',button.title)
  button.replaceChildren(read?$('#unreadIcon').content.cloneNode(true):'✓')
  button.onclick=()=>mark([m.id],read?m:null)
}
function messageRow(m){
  const row=element('div','mail-item')
  const open=element('button','mail-open')
  const content=element('span','mail-content')
  const top=element('span','mail-row-top')
  top.append(element('strong','sender',m.sender),element('time','time',stamp(m.time)))
  content.append(top,element('span','subject',m.title),element('span','snippet',m.preview||t('preview')))
  open.append(element('span','mail-avatar',Array.from(m.sender)[0]?.toUpperCase()),content)
  open.onclick=()=>openMessage(m)
  row.append(open)
  const read=seen.has(m.id)
  if(read) row.classList.add('is-read')
  const button=element('button',read?'mark-unread-btn':'mark-read-btn')
  readControl(button,m)
  row.append(button)
  return row
}
function showList(){
  if(current) readControl($('#toggleRead'),current)
  $('#list').replaceChildren(...rows.map(messageRow))
  if(!rows.length && state.box?.count===0) $('#list').append(element('div','empty-state',t('empty')))
  $('#count').textContent=state.box?.count??'—'
  $('.unread-badge').disabled=!rows.some(m=>!seen.has(m.id))
}
function showReader(message){
  current=message
  $('#reader').hidden=!message
  $('main').hidden=!!message
  $('.user-account-bar').hidden=!!message||!state.connected
  $('#refresh').hidden=!!message||!state.connected
  if(!message){
    $('.message-heading').removeAttribute('href')
    $('#body').replaceChildren()
    $('#loadImages').onclick=null
    $('#loadImages').hidden=true
    $('.content').scrollTop=scrollPosition
  }
}
function actionBusy(value){
  busy=value
  for(const node of document.querySelectorAll('button:not(#theme):not(#back),input')) node.disabled=value
  if(!value) $('.unread-badge').disabled=!rows.some(m=>!seen.has(m.id))
}
async function mailRequest(type,params){
  const response=await chrome.runtime.sendMessage({type,server:state.server,accountId:state.box.accountId,...params})
  if(response.error && !response.box) throw Error(response.error)
  if(!response.body && !response.box) throw Error(t('missing'))
  return response
}
async function openMessage(m){
  if(busy) return
  actionBusy(true)
  statusText(t('reading'))
  try {
    const result=await mailRequest('body',{id:m.id})
    const content=emailContent(result.body,result.images,m.title,autoImages)
    scrollPosition=$('.content').scrollTop
    const heading=$('.message-heading')
    const link=messageLink(state.webmail,m.id,state.box.accountId)
    if(link) heading.href=link
    else heading.removeAttribute('href')
    heading.title=link?t('openMessage')+' · '+m.title:m.title
    $('#subject').textContent=m.title
    $('#from').textContent=[m.sender,result.address!==m.sender?result.address:'',stamp(m.time)].filter(Boolean).join(' · ')
    $('#body').replaceChildren(content)
    readControl($('#toggleRead'),m)
    $('#toggleRead').hidden=false
    showReader(m)
    $('#body').scrollTop=0
    $('#back').focus()
    statusText('')
  } catch(error) {
    statusText(error.message,true)
    return
  } finally {actionBusy(false)}
  if(!seen.has(m.id)) await mark([m.id])
}
async function mark(ids,restore=null){
  if(busy||!ids.length) return
  actionBusy(true)
  statusText(t(restore?'markingUnread':'marking'))
  try {
    const result=await mailRequest('mark',{ids,restore})
    state.box=result.box
    for(const id of result.marked){
      if(restore) seen.delete(id)
      else seen.add(id)
    }
    showList()
    statusText(result.error||'',!!result.error)
  } catch(error) {
    statusText(error.message,true)
  } finally {
    actionBusy(false)
  }
}
$('.unread-badge').onclick=()=>mark(rows.map(m=>m.id).filter(id=>!seen.has(id)))
$('#back').onclick=()=>showReader(null)
function statusText(message,error=false){
  $('#status').textContent=message
  $('#status').classList.toggle('error',error)
}
let liveAt=0
function connectionStatus(){
  const indicator=$('.status-indicator')
  const live=Date.now()-liveAt<40000
  indicator.classList.toggle('offline',!!state.error)
  indicator.classList.toggle('polling',!live && !state.error)
  indicator.title=[state.error||t(live?'live':'polling'),state.box?t('updated')+' '+stamp(state.box.updated):''].filter(Boolean).join(' · ')
}
function setLinks(webmail,server,login){
  state.webmail=webmail
  $('#webmailLink').hidden=!webmail
  $('#webmailLink').href=webmail||''
  for(const link of [$('#account'),$('.user-avatar')]){
    link.href=webmail||server
    link.title=(webmail?t('open'):t('serverLink'))+' · '+new URL(link.href).host
    link.setAttribute('aria-label',login+' · '+link.title)
  }
  if(current){
    const link=messageLink(webmail,current.id,state.box.accountId)
    if(link) $('.message-heading').href=link
    else $('.message-heading').removeAttribute('href')
  }
}
function render(s){
  state=s
  rows=s.box?.items||[]
  seen.clear()
  scrollPosition=0
  showReader(null)
  const connected=!!s.connected
  for(const id of ['.user-account-bar','#logout','#refresh']) $(id).hidden=!connected
  $('#webmailLink').hidden=true
  $('.auth-required').hidden=connected||editing
  $('form').hidden=connected||!editing
  $('#list').replaceChildren()
  if(connected){
    $('#password').value=''
    $('#account').textContent=s.login
    setLinks(s.webmail,s.server,s.login)
    $('#initial').textContent=Array.from(s.login)[0].toUpperCase()
    $('#count').textContent=s.box?.count??'—'
    connectionStatus()
    showList()
  }
  statusText(s.error||(s.box?.count>20?t('limit'):''),!!s.error)
}
async function update(type,params={}){
  statusText(t('loading'))
  actionBusy(true)
  try {
    const s=await chrome.runtime.sendMessage({type,...params})
    if(type==='state'&&!s.connected){
      for(const field of ['login','server','webmail']) if(s[field]) $('#'+field).value=s[field]
      editing=!!s.login
    }
    if(type==='logout'){
      hideArrival()
      $('#alertError').hidden=true
      editing=false
      autoImages=false
      $('form').reset()
      $('#remember').onchange()
    }
    render(s)
    return s
  } catch {
    statusText(t('failed'),true)
  } finally {actionBusy(false)}
}
$('#connect').onclick=()=>{
  editing=true
  render(state)
  $('#server').focus()
}
$('form').onsubmit=async e=>{
  e.preventDefault()
  try {
    const addresses=parseAddresses($('#server').value,$('#webmail').value)
    const login=$('#login').value.trim()
    if(!login) throw Error(t('required'))
    const params={...addresses,login,password:$('#password').value,remember:$('#remember').checked}
    const granted=await chrome.permissions.request(sitePermission(addresses.server))
    if(!granted) throw Error(t('permission'))
    await update('login',params)
  } catch(error) { statusText(error.message,true) }
}
let bannerTimer
function hideArrival(){
  clearTimeout(bannerTimer)
  $('#arrival').hidden=true
  $('#arrival').textContent=''
}
chrome.runtime.onMessage.addListener((msg,sender)=>{
  if(sender.id!==chrome.runtime.id || msg.type!=='arrival'||!state.connected) return
  hideArrival()
  const label=msg.count>1?t('newMail')+' '+msg.count:t('newMessage')
  $('#arrival').textContent=label+' · '+msg.sender+' — '+msg.title
  $('#arrival').hidden=false
  bannerTimer=setTimeout(hideArrival,6000)
})
$('#logout').onclick=()=>update('logout')
$('#refresh').onclick=()=>update('refresh')
// Reflect the next scheduled check without closing a message being read.
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area==='local'){
    if(changes.autoImages) autoImages=changes.autoImages.newValue===true
    if(changes.snippets) document.body.classList.toggle('no-snippets',changes.snippets.newValue===false)
    if(changes.notify && !changes.notify.newValue) hideArrival()
    if(changes.language){
      language=changes.language.newValue||'en'
      translate()
      if(state.connected) showList()
    }
    if(changes.webmail && state.connected) setLinks(changes.webmail.newValue,state.server,state.login)
    return
  }
  if(area!=='session') return
  if(changes.alertError) $('#alertError').hidden=!changes.alertError.newValue
  if(changes.liveAt) liveAt=changes.liveAt.newValue||0
  if(changes.error) state.error=changes.error.newValue
  connectionStatus()
  const box=changes.box?.newValue
  if(!box||busy||!state.connected||box.accountId!==state.box?.accountId) return
  state.box=box
  connectionStatus()
  const unread=new Set(box.items.map(m=>m.id))
  const retained=rows.filter(m=>seen.has(m.id)&&!unread.has(m.id))
  for(const id of unread) seen.delete(id)
  rows=[...box.items,...retained]
  showList()
})
async function start(){
  const session=await chrome.storage.session.get(['liveAt','alertError'])
  liveAt=session.liveAt||0
  $('#alertError').hidden=!session.alertError
  setInterval(connectionStatus,10000)
  const prefs=await chrome.storage.local.get(['language','autoImages','snippets'])
  language=prefs.language||'en'
  autoImages=prefs.autoImages===true
  document.body.classList.toggle('no-snippets',prefs.snippets===false)
  translate()
  const s=await update('state')
  if(s?.connected && Date.now()-s.box?.updated>15000) await update('refresh')
}
start()
