import {chromium} from 'playwright'
import {readFileSync,writeFileSync} from 'node:fs'
const rows=JSON.parse(readFileSync('rows.json'))
const b=await chromium.launch({args:['--use-mock-keychain']})
const data=[]
try{
 const page=await b.newPage({viewport:{width:1100,height:720}})
 await page.goto('http://127.0.0.1:28753/')
 await page.screenshot({path:'shelf.jpg'})
 for(const row of rows.slice(0,5)){
  const errors=[]
  const p=await b.newPage({viewport:{width:1100,height:720}})
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto('http://127.0.0.1:28753/'+row.entry.slice(5))
  await p.waitForTimeout(450)
  const before=await p.locator('output').innerText()
  await p.locator('button').first().click()
  const metric=await p.evaluate(()=>new Promise(resolve=>{
    const f=[]
    function tick(t){
      f.push(t)
      if(t-f[0]<3000)return requestAnimationFrame(tick)
      const d=f.slice(1).map((v,i)=>v-f[i]).sort((a,b)=>a-b)
      resolve({frames:d.length,elapsed:Math.round(t-f[0]),fps:+(1000*d.length/(t-f[0])).toFixed(1),p95ms:+d[Math.floor(d.length*.95)].toFixed(2)})
    }
    requestAnimationFrame(tick)
  }))
  const after=await p.locator('output').innerText()
  await p.screenshot({path:row.id+'.jpg',quality:90})
  const entry={id:row.id,chromium:b.version(),errors,before,after,...metric}
  data.push(entry)
  console.log(entry);await p.close()
 }
 writeFileSync('timings.json',JSON.stringify(data,null,2))
} finally{await b.close()}
