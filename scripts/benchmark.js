import {articles,fixtures} from '../docs/data.js'
const url=process.env.SUPPORT_URL||'http://127.0.0.1:4174'
const cfg=await(await fetch(url+'/api/config')).json()
let result=[]
for(const f of fixtures){const start=Date.now();try{const r=await fetch(url+'/api/analyze',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:f.body,kb:articles,consent:true,model:cfg.models[0]})});const b=await r.json();result.push({id:f.id,http:r.status,correct:b.category===f.expected,grounded:f.sources.every(x=>(b.citations||[]).includes(x)),source:b.source??null,ms:Date.now()-start,model:b.model??null,error:b.error??null});if(r.status===429)break}catch(e){result.push({id:f.id,error:e.message})}}
console.log(JSON.stringify(result,null,2))
