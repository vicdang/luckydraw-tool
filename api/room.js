const {updateDraw,audienceView}=require('../public/draw')
const {createHash,randomInt,randomUUID}=require('node:crypto')
const memory=new Map()
async function command(...args){
  if(process.env.LOCAL_DRAW==='1'){
    if(args[0]==='SET') memory.set(args[1],args[2])
    return memory.get(args[1])
  }
  const {UPSTASH_REDIS_REST_URL:url,UPSTASH_REDIS_REST_TOKEN:token}=process.env
  if(!url||!token) throw Error('Missing Upstash configuration')
  const res=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(args)})
  const data=await res.json()
  if(!res.ok||data.error) throw Error('Redis request failed')
  return data.result
}
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  function send(status,data){
    res.writeHead(status,{'Content-Type':'application/json'})
    res.end(JSON.stringify(data))
  }
  try{
    const room=new URL(req.url,'http://localhost').searchParams.get('id')
    if(room==="new"){
      const secret=randomUUID()
      return send(200,{secret,room:createHash("sha256").update(secret).digest("hex").slice(0,32)})
    }
    if(!/^[a-f0-9]{32}$/.test(room)) return send(400,{error:'Mã phòng không hợp lệ'})
    const key='draw:'+room
    const host=createHash('sha256').update(req.headers.authorization||'').digest('hex').slice(0,32)===room && !!req.headers.authorization
    let state=JSON.parse(await command('GET',key)||'null')
    if(req.method==='POST'){
      if(!host) return send(403,{error:'Sai quyền điều khiển'})
      try{state=updateDraw(state,req.body,randomInt,randomUUID)}
      catch(e){return send(400,{error:e.message})}
      await command('SET',key,JSON.stringify(state),'EX',86400)
    }
    if(!host)state=audienceView(state)
    if(!host&&state&&state.revision===new URL(req.url,'http://localhost').searchParams.get('rev'))delete state.records
    send(200,{state,now:Date.now()})
  }catch(e){
    console.error(e.message)
    send(503,{error:'Không kết nối được kho dữ liệu. Kiểm tra cấu hình Upstash.'})
  }
}
