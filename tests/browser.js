import {chromium,firefox,webkit} from 'playwright'
import {local} from '../scripts/local.js'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const dir=process.env.SHOTS||'.local/shots'
mkdirSync(dir,{recursive:true})
const browsers={Chrome:[chromium,process.env.CHROME],Edge:[chromium,process.env.EDGE],Firefox:[firefox],WebKit:[webkit]}
for(const name of process.argv.slice(2).length?process.argv.slice(2):Object.keys(browsers)){
 const [engine,executablePath]=browsers[name]
 const {mf,url,password}=await local()
 let browser
 try{
 browser=await engine.launch({executablePath})
 console.log(name,browser.version())
 const p=await browser.newPage()
 const errors=[]
 p.setDefaultTimeout(4500)
p.on('response',async r=>{if(r.status()>=400&&r.url().includes('api/'))console.log(r.url(),r.status(),(await r.text().catch(()=>'' )).slice(0,100))})
 p.on('pageerror',e=>errors.push(e.message))
 p.on('dialog',async d=>{if(d.type()==='alert'){errors.push(d.message());console.error(d.message())};await d.accept()})
 const shot=async label=>{await p.waitForTimeout(160);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),label);await p.screenshot({path:dir+'/'+name+'-'+label+'.png',fullPage:true})}
 await p.goto(url);await p.waitForSelector('[data-add="1"]')
 await shot('loja')
 await p.setViewportSize({width:390,height:844})
 await shot('celular')
 await p.fill('#search','buque');assert.equal(await p.locator('.product').count(),1)
 await p.fill('#search','inexistente');assert.equal(await p.locator('.product').count(),0);await p.fill('#search','')
 await p.click('a[href="#categoria/arranjos"]');await p.waitForFunction(()=>document.querySelectorAll('.product').length===3)
 await p.click('[href="#produto/1"]');await p.waitForSelector('dialog[open]');await p.click('dialog [data-add]')
 await p.click('[href="#cart"]');await p.waitForSelector('#send button')
 assert.equal(await p.locator('#send button').count(),1)
 await p.click('[data-add="1"]:visible');await p.click('#cart a[href="#catalogo"]')
 await p.click('[data-add="4"]:visible');await p.click('[href="#cart"]')
 await p.reload();await p.waitForSelector('#send button')
 assert.equal(await p.locator('#send button').count(),2)
 await shot('carrinho')
 await p.fill('[name="name"]','Teste & Teste');await p.fill('#date','2030-01-01')
 await p.selectOption('#mode','Entrega');await p.fill('#address','Rua A');await p.fill('[name="card"]','Parabéns!')
 const links=[]
 await p.route('https://wa.me/**',route=>{links.push(new URL(route.request().url()));return route.fulfill({status:204})})
 for(const [id,phone,product,absent] of [['arranjos','5547997162666','2 × Buquê','Zamioculca'],['plantas','5528992745086','Zamioculca','Buquê']]){
 await p.click('#send button[value="'+id+'"]',{noWaitAfter:true})
 for(let i=0;!links.length&&i<35;i++)await p.waitForTimeout(100)
 const link=links.shift()
 assert.equal(link?.pathname,'/'+phone)
 const msg=link.searchParams.get('text')
 assert(msg.includes(product)&&!msg.includes(absent)&&msg.includes('Parabéns!')&&msg.includes('Rua A'))
 }
 console.log('OK carrinho, busca, links',name)
 await p.goto(url+'/admin');await p.waitForSelector('#auth:visible');await shot('login')
 await p.fill('#auth input',password);await p.click('#auth button');await p.waitForSelector('#app:visible')
 await shot('painel-celular')
 await p.setViewportSize({width:1366,height:900})
 await shot('painel')
 await p.click('[href="#products"]');await p.click('[data-new]');await shot('cadastro')
 await p.fill('#edit [name=name]','Teste de cadastro');await p.fill('#edit [name=price]','100')
 if(name==='Chrome'||name==='Edge'){
 const buffer=await p.screenshot()
 await p.setInputFiles('#files',[1,2].map(n=>({name:n+'.png',mimeType:'image/png',buffer})))
 }
 await p.click('#edit .btn:has-text("Salvar")')
 const row=p.locator('.row').filter({hasText:'Teste de cadastro'})
 await row.waitFor();await row.locator('[data-edit]').click()
 if(name==='Chrome'||name==='Edge')assert.equal(await p.locator('.thumb').count(),2)
 await p.fill('#edit [name=price]','150');await p.click('#edit .btn:has-text("Salvar")')
 await row.getByText(/150,00/).waitFor()
 const second=await browser.newPage();await second.goto(url);await second.getByText('Teste de cadastro').waitFor({timeout:4000});await second.close()
 await row.locator('[data-delete]').click();await row.waitFor({state:'detached'})
 await p.click('[href="#stats"]');await p.waitForSelector('.metrics');await shot('estatisticas')
 await p.click('#logout');await p.waitForSelector('#auth:visible')
 assert.deepEqual(errors,[]);console.log('OK painel, CRUD, segunda sessão e logout',name)
 }catch(e){console.error(name,e.message.slice(0,550));process.exitCode=1}finally{await browser?.close();await mf.dispose()}
}
