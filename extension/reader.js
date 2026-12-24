// Parse in an inert template. Rebuild only formatting elements and text,
// never copying attributes, URLs, embedded media or scripts from the email.
const formatting=new Set('p br div span b strong i em s u small sub sup del h1 h2 h3 h4 h5 h6 blockquote pre code ul ol li table thead tbody tfoot tr th td hr'.split(' '))
const ignored=new Set('script style title head noscript iframe object embed template svg math video audio button select textarea'.split(' '))
function emailContent(parts){
  const content=document.createDocumentFragment()
  function copy(source,target){
    for(const node of source.childNodes){
      if(node.nodeType===Node.TEXT_NODE) target.append(node.data)
      if(node.nodeType!==Node.ELEMENT_NODE || ignored.has(node.localName)) continue
      if(node.localName==='img' && node.alt) target.append(node.alt)
      if(formatting.has(node.localName)){
        const clean=document.createElement(node.localName)
        copy(node,clean)
        target.append(clean)
      } else copy(node,target)
    }
  }
  for(const part of parts){
    const block=document.createElement('div')
    if(part.html){
      const template=document.createElement('template')
      template.innerHTML=part.text
      copy(template.content,block)
    } else {
      block.className='plain'
      block.textContent=part.text
    }
    content.append(block)
  }
  if(!content.textContent.trim()) throw Error(t('noBody'))
  return content
}
