function parseAddresses(server, webmail) {
  function https(value) {
    let url
    try { url = new URL(value.trim()) } catch {}
    if (!url || url.protocol !== 'https:' || url.username || url.password || url.hostname.includes('*')) {
      throw Error(t('https'))
    }
    return url
  }
  const url = https(server)
  if (url.href !== url.origin + '/') throw Error(t('path'))
  return {server:url.origin, webmail:webmail?.trim() ? https(webmail).href : ''}
}

function sitePermission(server) {
  // Chrome host permissions cover every port on the requested host.
  return {origins:['https://' + new URL(server).hostname + '/*']}
}

// Bulwark 1.25 permalinks use the JMAP email ID and optional mailbox owner.
// Keep deployment and locale prefixes when configured with a folder URL.
function messageLink(webmail,id,accountId){
  if(!webmail) return null
  const url=new URL(webmail)
  const base=url.pathname.replace(/\/+$/,'')
    .replace(/\/mail(?:\/(?:folder|message|thread)\/[^/]+)?$/,'')
    .replace(/\/(?:inbox|login)$/,'')
  url.pathname=base+'/mail/message/'+encodeURIComponent(id)
  const login=url.searchParams.get('account')
  url.search=''
  url.hash=''
  if(login) url.searchParams.set('account',login)
  if(accountId) url.searchParams.set('owner',accountId)
  return url.href
}
