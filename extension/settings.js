const $=selector=>document.querySelector(selector)
const local=chrome.storage.local
let account
let timer
function status(message,error=false){
  clearTimeout(timer)
  $('#status').textContent=message
  $('#status').classList.toggle('error',error)
  if(!error) timer=setTimeout(()=>$('#status').textContent='',message===t('saved')?1800:8000)
}
function translate(){
  document.documentElement.lang=language
  document.title='Stalwart Mail · '+t('settings')
  for(const node of document.querySelectorAll('[data-text]')) node.textContent=t(node.dataset.text)
  $('#email').textContent=account.login||t('noAccount')
}
function theme(dark){
  document.documentElement.dataset.theme=dark?'default':'light-popup'
  document.body.dataset.theme=document.documentElement.dataset.theme
  localStorage.theme=dark?'dark':'light'
}
function addSwitch(container,key,label,description,checked){
  const row=document.createElement('label')
  row.className='setting-item'
  const info=document.createElement('div')
  info.className='setting-info'
  for(const [name,cls] of [[label,'setting-label'],[description,'setting-desc']]){
    if(!name) continue
    const text=document.createElement('div')
    text.className=cls
    text.dataset.text=name
    info.append(text)
  }
  const control=document.createElement('span')
  control.className='switch'
  const input=document.createElement('input')
  input.type='checkbox'
  input.id=key
  input.checked=checked
  input.onchange=async()=>{
    const value=input.checked
    input.disabled=true
    try {
      if(key==='darkMode') theme(value)
      else if(key==='notify'||key==='showBadge'){
        const result=await chrome.runtime.sendMessage({type:'settings',[key]:value})
        if(!result.ok) throw Error()
      } else await local.set({[key]:value})
      status(t('saved'))
    } catch {
      input.checked=!value
      status(t('failed'),true)
    } finally {input.disabled=false}
  }
  const slider=document.createElement('span')
  slider.className='slider'
  control.append(input,slider)
  row.append(info,control)
  $(container).append(row)
}
async function start(){
  account=await local.get(['login','server','webmail','language','snippets','autoImages','notify','showBadge'])
  language=account.language||'en'
  $('#language').value=language
  $('#language').onchange=async e=>{
    language=e.target.value
    await local.set({language})
    translate()
    status(t('saved'))
  }
  const dark=localStorage.theme!=='light'
  theme(dark)
  addSwitch('#appearance','darkMode','darkMode',null,dark)
  addSwitch('#appearance','snippets','snippets','snippetsDesc',account.snippets!==false)
  addSwitch('#appearance','autoImages','autoImages','imagePrivacy',account.autoImages===true)
  addSwitch('#alerts','notify','notifications','notifyDesc',account.notify!==false)
  addSwitch('#alerts','showBadge','showBadge','badgeDesc',account.showBadge!==false)
  $('#version').textContent=chrome.runtime.getManifest().version
  $('#connection').hidden=!account.server
  $('#server').textContent=account.server||''
  $('#webmail').value=account.webmail||''
  $('#webForm').onsubmit=async e=>{
    e.preventDefault()
    try {
      const {webmail}=parseAddresses(account.server,$('#webmail').value)
      const current=await local.get(['login','server'])
      if(account.login!==current.login||account.server!==current.server) return location.reload()
      await local.set({webmail})
      $('#webmail').value=webmail
      status(t('saved'))
    } catch(error){status(error.message,true)}
  }
  $('#testAlert').onclick=async()=>{
    const result=await chrome.runtime.sendMessage({type:'testAlert'})
    status(result.ok?t('testSent'):result.error,!result.ok)
  }
  translate()
}
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area==='local'&&(changes.login||changes.server)) location.reload()
})
start()
