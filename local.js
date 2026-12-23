process.env.LOCAL_DRAW='1'
const room=require('./api/room')
const fs=require('node:fs')
require('node:http').createServer(async(req,res)=>{
  const path=req.url.split('?')[0]
  if(path==='/api/room'){
    let raw=''
    for await(const chunk of req){
      raw+=chunk
      if(raw.length>4000000){res.writeHead(413);return res.end()}
    }
    try{req.body=JSON.parse(raw||'{}')}catch{res.writeHead(400);return res.end()}
    return room(req,res)
  }
  const type={'/vendor/xlsx.full.min.js':'text/javascript','/vendor/LICENSE':'text/plain','/':'text/html','/app.js':'text/javascript','/style.css':'text/css'}[path]
  if(!type){res.writeHead(404);return res.end()}
  res.setHeader('Content-Type',type+'; charset=utf-8')
  fs.createReadStream(__dirname+'/public'+(path==='/'?'/index.html':path)).pipe(res)
}).listen(3000,'0.0.0.0')
