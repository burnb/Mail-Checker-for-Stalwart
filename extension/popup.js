const $=selector=>document.querySelector(selector)
const theme=dark=>document.documentElement.classList.toggle('dark',dark)
theme(localStorage.theme?localStorage.theme==='dark':matchMedia('(prefers-color-scheme: dark)').matches)
$('#theme').onclick=()=>{localStorage.theme=document.documentElement.classList.toggle('dark')?'dark':'light'}
$('#remember').onchange=e=>$('#hint').textContent=e.target.checked?
  'Chrome сохранит пароль приложения в профиле без шифрования расширением.':
  'После перезапуска Chrome потребуется войти снова.'
function element(tag,text){
  const node=document.createElement(tag)
  node.textContent=text
  return node
}
const stamp=t=>new Date(t).toLocaleString('ru',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})
async function update(type,params={}){
  const status=$('#status')
  status.textContent='Проверяем почту…'
  status.className=''
  const controls=document.querySelectorAll('button:not(#theme),input')
  controls.forEach(c=>c.disabled=true)
  try {
    const s=await chrome.runtime.sendMessage({type,...params})
    $('form').hidden=!!s.connected
    $('section').hidden=$('#refresh').hidden=!s.connected
    if(!s.connected){
      for(const field of ['login','server','webmail']) {
        if(s[field]) $('#'+field).value=s[field]
      }
      if(type==='logout'){
        $('form').reset()
        $('#remember').onchange({target:$('#remember')})
      }
    } else {
      $('#password').value=''
      $('#account').textContent=s.login+' · '+new URL(s.server).host
      $('#webmailLink').hidden=!s.webmail
      $('#webmailLink').href=s.webmail || ''
      $('#notify').checked=s.notify
      $('#count').textContent=s.box?.count??'—'
      const list=$('#list')
      list.replaceChildren()
      for(const m of s.box?.items||[]){
        const details=element('details',''),summary=element('summary','')
        summary.append(element('time',stamp(m.time)),element('strong',m.sender),element('div',m.title))
        details.append(summary,element('article',m.preview||'Предпросмотр недоступен'))
        list.append(details)
      }
      if(s.box?.count===0)list.append(element('small','Все письма прочитаны'))
    }
    const last=s.box?'Обновлено '+stamp(s.box.updated)+(s.box.count>20?' · показаны последние 20':''):''
    status.textContent=[s.error,last].filter(Boolean).join(' • ')
    if(s.error)status.className='error'
    return s
  } catch {
    status.textContent='Не удалось связаться с расширением. Откройте окно заново.'
  } finally {controls.forEach(c=>c.disabled=false)}
}
$('form').onsubmit=async e=>{
  e.preventDefault()
  try {
    const addresses=parseAddresses($('#server').value,$('#webmail').value)
    const login=$('#login').value.trim()
    if(!login) throw Error('Введите логин.')
    const params={...addresses,login,password:$('#password').value,remember:$('#remember').checked}
    const granted=await chrome.permissions.request(sitePermission(addresses.server))
    if(!granted) throw Error('Для проверки почты разрешите доступ к серверу.')
    await update('login',params)
  } catch(error) {
    $('#status').className='error'
    $('#status').textContent=error.message
  }
}
$('#notify').onchange=e=>update('settings',{notify:e.target.checked})
$('#logout').onclick=()=>update('logout')
$('#refresh').onclick=()=>update('refresh')
update('state').then(s=>{if(s?.connected && Date.now()-s.box?.updated>15000)update('refresh')})
