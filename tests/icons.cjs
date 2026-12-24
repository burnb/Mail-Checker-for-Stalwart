const {chromium} = require('playwright')
const {readFileSync,writeFileSync} = require('node:fs')
const {PNG} = require('pngjs')

async function render() {
  const browser = await chromium.launch({channel:'chromium',args:['--disable-gpu']})
  try {
    const page = await browser.newPage({viewport:{width:512,height:512}})
    await page.setContent('<style>body{margin:0}svg{display:block;width:512px;height:512px}</style>'+readFileSync('extension/icon.svg','utf8'))
    const src = PNG.sync.read(await page.screenshot({omitBackground:true}))
    // Downsample with premultiplied alpha to keep the icon edges crisp.
    for(const size of [16,32,48,128]){
      const out = new PNG({width:size,height:size})
      const edge = n=>Math.round(n*src.width/size)
      for(let y=0;y<size;y++) for(let x=0;x<size;x++){
        const rgb=[0,0,0]
        let alpha=0, samples=0
        for(let v=edge(y);v<edge(y+1);v++) for(let u=edge(x);u<edge(x+1);u++){
          const i=4*(v*src.width+u), a=src.data[i+3]
          for(let c=0;c<3;c++) rgb[c]+=src.data[i+c]*a
          alpha+=a
          samples++
        }
        const offset=4*(y*size+x)
        if(alpha) rgb.forEach((value,i)=>out.data[offset+i]=Math.round(value/alpha))
        out.data[offset+3]=Math.round(alpha/samples)
      }
      writeFileSync('extension/'+size+'.png',PNG.sync.write(out))
    }
  } finally {await browser.close()}
}
render().catch(error=>{console.error(error);process.exitCode=1})
