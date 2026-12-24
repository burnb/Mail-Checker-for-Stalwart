const $ = selector => document.querySelector(selector)
let state = {}
let editing = false
function theme(value) {
  document.body.dataset.theme = value === 'light' ? 'light-popup' : 'default'
  localStorage.theme = value
}
theme(localStorage.theme || 'dark')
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
  if(event.key==='Escape') menu(false)
})
function translate(){
  document.documentElement.lang=language
  for(const node of document.querySelectorAll('[data-text]')) node.textContent=t(node.dataset.text)
  for(const node of document.querySelectorAll('[data-title]')){
    node.title=t(node.dataset.title)
    node.setAttribute('aria-label',node.title)
  }
  $('#language').textContent=language==='en'?'Русский':'English'
  $('#remember').onchange()
}
$('#language').onclick=async()=>{
  language=language==='en'?'ru':'en'
  await chrome.storage.local.set({language})
  translate()
  if(state.connected) await update('refresh')
  else statusText('')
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
function messageRow(m){
  const details=element('details','')
  const summary=element('summary','mail-item')
  const content=element('div','mail-content')
  const top=element('div','mail-row-top')
  top.append(element('strong','sender',m.sender),element('time','time',stamp(m.time)))
  content.append(top,element('div','subject',m.title),element('article','snippet',m.preview||t('preview')))
  summary.append(element('div','mail-avatar',Array.from(m.sender)[0]?.toUpperCase()),content)
  details.append(summary)
  return details
}
function statusText(message,error=false){
  $('#status').textContent=message
  $('#status').classList.toggle('error',error)
}
function render(s){
  state=s
  const connected=!!s.connected
  for(const id of ['.user-account-bar','#notifications','#logout','#refresh']) $(id).hidden=!connected
  $('#webmailLink').hidden=!connected||!s.webmail
  $('#webmailLink').href=s.webmail||''
  $('.auth-required').hidden=connected||editing
  $('form').hidden=connected||!editing
  $('#list').replaceChildren()
  if(connected){
    $('#password').value=''
    $('#account').textContent=s.login
    $('#account').title=new URL(s.server).host
    $('#initial').textContent=Array.from(s.login)[0].toUpperCase()
    $('#notify').checked=s.notify
    $('#count').textContent=s.box?.count??'—'
    $('.status-indicator').classList.toggle('offline',!!s.error)
    $('.status-indicator').title=s.box?t('updated')+' '+stamp(s.box.updated):''
    for(const m of s.box?.items||[]) $('#list').append(messageRow(m))
    if(s.box?.count===0) $('#list').append(element('div','empty-state',t('empty')))
  }
  statusText(s.error||(s.box?.count>20?t('limit'):''),!!s.error)
}
async function update(type,params={}){
  statusText(t('loading'))
  const controls=document.querySelectorAll('button:not(#theme),input')
  controls.forEach(c=>c.disabled=true)
  try {
    const s=await chrome.runtime.sendMessage({type,...params})
    if(type==='state'&&!s.connected){
      for(const field of ['login','server','webmail']) if(s[field]) $('#'+field).value=s[field]
      editing=!!s.login
    }
    if(type==='logout'){
      editing=false
      $('form').reset()
      $('#remember').onchange()
    }
    render(s)
    return s
  } catch {
    statusText(t('failed'),true)
  } finally {controls.forEach(c=>c.disabled=false)}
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
$('#notify').onchange=e=>update('settings',{notify:e.target.checked})
$('#logout').onclick=()=>update('logout')
$('#refresh').onclick=()=>update('refresh')
async function start(){
  language=(await chrome.storage.local.get('language')).language||'en'
  translate()
  const s=await update('state')
  if(s?.connected && Date.now()-s.box?.updated>15000) await update('refresh')
}
start()
