// Parse without a browsing context. Only an opaque, script-free sandbox ever
// renders the sender's markup. The extension document never imports its nodes.
function prepareHtml(text,images){
  const doc=document.implementation.createHTMLDocument('')
  const root=doc.documentElement
  root.innerHTML=text
  for(const node of root.querySelectorAll('script,iframe,frame,frameset,object,embed,link,meta,base,svg,math,template,noscript,video,audio,portal')){
    node.remove()
  }
  for(const form of root.querySelectorAll('form')) form.replaceWith(...form.childNodes)
  function resolveCid(value){
    return value.replace(/cid:([^\s"'()<>]+)/gi,(_,id)=>{
      try {id=decodeURIComponent(id)} catch {}
      return images.get(id)||'data:,'
    })
  }
  for(const el of root.querySelectorAll('*')){
    for(const name of el.getAttributeNames()){
      if(/^on/i.test(name)||['ping','action','formaction','autofocus','download','srcdoc','nonce','is','referrerpolicy','attributionsrc'].includes(name)){
        el.removeAttribute(name)
      } else if(['src','background','srcset','style'].includes(name)){
        el.setAttribute(name,resolveCid(el.getAttribute(name)))
      }
    }
    if(el.localName==='style') el.textContent=resolveCid(el.textContent)
    if(el.hasAttribute('href')){
      const href=el.getAttribute('href').trim()
      el.removeAttribute('href')
      if(el.localName==='a' && /^https?:\/\//i.test(href)){
        el.setAttribute('href',href)
        el.setAttribute('target','_blank')
        el.setAttribute('rel','noopener noreferrer')
      }
    }
  }
  const head=root.querySelector('head')
  const body=root.querySelector('body')
  if(!body || (!body.textContent.trim() && !body.querySelector('img,picture,[background],[style]'))) throw Error(t('noBody'))
  const external=[...root.querySelectorAll('img,source,[background],[style],style')].some(el=>
    ['src','srcset','background'].some(attr=>/(?:https:)?\/\//i.test(el.getAttribute(attr)||'') && !/^data:/i.test(el.getAttribute(attr))) ||
    /url\(\s*['"]?(?:https:)?\/\//i.test(el.localName==='style'?el.textContent:el.getAttribute('style')||''))
  const policy=doc.createElement('meta')
  policy.httpEquiv='Content-Security-Policy'
  const referrer=doc.createElement('meta')
  referrer.name='referrer'
  referrer.content='no-referrer'
  const baseline=doc.createElement('style')
  baseline.textContent=':where(body){font:15px/1.5 system-ui,sans-serif;overflow-wrap:anywhere;margin:16px}:where(img){max-width:100%}'
  head.prepend(policy,referrer,baseline)
  return {external,source(allowImages){
    policy.content="default-src 'none'; script-src 'none'; base-uri 'none'; form-action 'none'; style-src 'unsafe-inline'; img-src data:"+(allowImages?' https:':'')
    return '<!doctype html>'+root.outerHTML
  }}
}
function emailContent(parts,images,title){
  const content=document.createDocumentFragment()
  const reload=[]
  const embedded=new Map(images)
  const autoImages=document.querySelector('#autoImages').checked
  for(const part of parts){
    if(!part.html){
      const block=document.createElement('div')
      block.className='plain'
      block.textContent=part.text
      content.append(block)
      continue
    }
    const html=prepareHtml(part.text,embedded)
    const frame=document.createElement('iframe')
    frame.title=title
    frame.setAttribute('sandbox','allow-popups allow-popups-to-escape-sandbox')
    frame.setAttribute('credentialless','')
    frame.referrerPolicy='no-referrer'
    frame.srcdoc=html.source(autoImages)
    if(html.external && !autoImages) reload.push(()=>{frame.srcdoc=html.source(true)})
    content.append(frame)
  }
  const button=document.querySelector('#loadImages')
  button.hidden=!reload.length
  button.onclick=()=>{
    for(const show of reload) show()
    button.hidden=true
    button.onclick=null
  }
  return content
}
