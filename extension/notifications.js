const mailPrefix='mail:'

async function desktopAlert(id,title,message){
  if(await chrome.notifications.getPermissionLevel()!=='granted') throw Error(t('alertsBlocked'))
  await chrome.notifications.create(id,{
    type:'basic',iconUrl:chrome.runtime.getURL('128.png'),priority:1,
    title,message
  })
}

async function notifyMail(messages){
  if(!messages.length) return
  const newest=messages[0]
  // A popup can show the arrival even if the OS suppresses desktop banners.
  chrome.runtime.sendMessage({type:'arrival',id:newest.id,sender:newest.sender,
    title:newest.title,count:messages.length}).catch(()=>{})
  let alertError=false
  for(const item of [...messages].reverse()){
    try {
      await desktopAlert(mailPrefix+item.id,item.sender,item.title)
    } catch {alertError=true}
  }
  await chrome.storage.session.set({alertError})
}

async function clearAlerts(ids){
  try {
    const keys=ids?ids.map(id=>mailPrefix+id):Object.keys(await chrome.notifications.getAll())
    await Promise.all(keys.map(id=>chrome.notifications.clear(id)))
  } catch {
    // Notification availability must not affect mail synchronization.
  }
}

async function openAlert(id){
  const {webmail}=await chrome.storage.local.get('webmail')
  const {box}=await chrome.storage.session.get('box')
  const messageId=id.startsWith(mailPrefix)?id.slice(mailPrefix.length):null
  const url=messageId && webmail ? messageLink(webmail,messageId,box?.accountId)
    : webmail||chrome.runtime.getURL('popup.html')
  await chrome.tabs.create({url})
  await chrome.notifications.clear(id)
}
chrome.notifications.onClicked.addListener(openAlert)
