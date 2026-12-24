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
