function parseAddresses(server, webmail) {
  function https(value) {
    let url
    try { url = new URL(value.trim()) } catch {}
    if (!url || url.protocol !== 'https:' || url.username || url.password || url.hostname.includes('*')) {
      throw Error('Укажите HTTPS-адрес без логина и пароля.')
    }
    return url
  }
  const url = https(server)
  if (url.href !== url.origin + '/') throw Error('Для Stalwart укажите только HTTPS-адрес сервера и порт, без пути.')
  return {server:url.origin, webmail:webmail?.trim() ? https(webmail).href : ''}
}

function sitePermission(server) {
  // Chrome host permissions cover every port on the requested host.
  return {origins:['https://' + new URL(server).hostname + '/*']}
}
