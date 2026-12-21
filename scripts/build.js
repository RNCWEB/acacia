import fs from 'node:fs'
fs.mkdirSync('dist',{recursive:true})
const assets=Object.fromEntries(fs.readdirSync('public').map(f=>['/'+f,fs.readFileSync('public/'+f,'utf8')]))
fs.writeFileSync('dist/worker.js','const assets='+JSON.stringify(assets)+';\n'+fs.readFileSync('worker.js','utf8'))
