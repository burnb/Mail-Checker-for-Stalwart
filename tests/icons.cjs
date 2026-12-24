const {PNG}=require('pngjs')
for(const n of [16,32,48,128]){
 const p=new PNG({width:n,height:n})
 for(let i=0;i<n*n;i++){
 let a=[0,0,0,0]
 for(let j=0;j<16;j++){
 const x=((i%n+j%4/4+.125)/n-.5)*100,y=((Math.floor(i/n)+Math.floor(j/4)/4+.125)/n-.5)*100
 if(Math.hypot(Math.max(0,Math.abs(x)-27),Math.max(0,Math.abs(y)-27))>23)continue
 let color=[9,104-y*.39,99-y*.45]
 if(Math.abs(x)<32&&Math.abs(y-2)<23&&Math.abs(y+Math.abs(x)*.68-9)>3)color=[242,255,248]
 if(Math.hypot(x-29,y+26)<14)color=[255,181,70]
 ;[...color,255].forEach((v,k)=>a[k]+=v/16)
 }
 a.forEach((v,k)=>p.data[i*4+k]=v)
 }
 require('fs').writeFileSync('extension/'+n+'.png',PNG.sync.write(p))
}
