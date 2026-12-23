// A single host tab owns WebRTC. All host tabs share the authoritative draw.
function connectScreens(screenId,receive,showStatus){
  const isHost=!screenId
  const id=screenId||localStorage.getItem('drawPeer')||crypto.randomUUID()
  if(isHost)localStorage.setItem('drawPeer',id)
  const stateKey='drawState:'+id
  const read=()=>JSON.parse(localStorage.getItem(stateKey))
  const screens=new Set()
  const local=typeof BroadcastChannel==='function'?new BroadcastChannel(stateKey):null
  const tab=crypto.randomUUID()
  const localScreens=new Map()
  let peer,viewer,retry,release,lockRequest,heartbeat,closed=false,owner=false
  let lastPacket=0,lastLocal=0,sharedStatus=''
  function status(text){
    showStatus(text+' · '+id.slice(0,6).toUpperCase())
  }
  function randomIndex(n){
    const sample=new Uint32Array(1)
    do{crypto.getRandomValues(sample)}while(sample[0]>=Math.floor(2**32/n)*n)
    return sample[0]%n
  }
  function snapshot(){
    return {state:audienceView(read()),now:Date.now()}
  }
  function report(){
    if(!owner)return
    const n=screens.size+localScreens.size
    const label=n?'● Đã kết nối '+n+' màn hình':'Chờ màn hình lớn'
    status(label)
    local?.postMessage({label})
  }
  function broadcast(){
    if(!owner)return
    const data=snapshot()
    if(localScreens.size)local.postMessage({data})
    for(const c of screens)if(c.open)c.send(data)
  }
  function display(data){
    if(!data||!Number.isFinite(data.now))return
    lastPacket=Date.now()
    status('● Trực tuyến')
    receive(data)
  }
  if(local)local.onmessage=({data:m})=>{
    if(closed)return
    if(isHost){
      if(!owner&&m.label){sharedStatus=m.label;status(m.label)}
      if(owner&&m.hello){
        const fresh=!localScreens.has(m.hello)
        localScreens.set(m.hello,Date.now())
        if(fresh||m.sync)local.postMessage({data:snapshot()})
        report()
      }
      if(owner&&m.bye){localScreens.delete(m.bye);report()}
      if(owner&&m.query)report()
    }else if(m.data){
      lastLocal=Date.now()
      display(m.data)
    }else if(m.label&&lastLocal){
      lastLocal=lastPacket=Date.now()
    }
  }
  if(isHost)window.addEventListener('storage',e=>{
    if(e.key!==stateKey||closed)return
    broadcast()
    receive({state:read(),now:Date.now()},{action:'sync'})
  })
  function retryLater(){
    if(closed)return
    clearTimeout(retry)
    retry=setTimeout(start,3000)
  }
  function join(){
    if(viewer||closed)return
    if(!lastLocal)status('Đang kết nối với host…')
    const c=viewer=peer.connect(id,{reliable:true})
    const timeout=setTimeout(()=>{if(viewer===c&&!c.open){lost();c.close()}},10000)
    const lost=()=>{
      clearTimeout(timeout)
      if(viewer!==c)return
      viewer=null
      if(!lastLocal)status('Đang kết nối lại…')
      retryLater()
    }
    c.on('open',()=>clearTimeout(timeout))
    c.on('data',data=>{
      if(c!==viewer||lastLocal)return
      if(data?.ping){lastPacket=Date.now();return}
      display(data)
    })
    c.on('close',lost)
    c.on('error',lost)
  }
  function start(){
    if(closed||(!isHost&&lastLocal))return
    if(!window.Peer){status('Không tải được kết nối từ xa');return}
    if(peer?.open){if(!isHost)join();return}
    if(peer&&!peer.destroyed&&peer.disconnected){peer.reconnect();return}
    if(peer&&!peer.destroyed)return
    peer=new Peer(isHost?id:crypto.randomUUID(),{host:'0.peerjs.com',port:443,secure:true,
      config:{iceServers:[{urls:'stun:stun.l.google.com:19302'}]}})
    peer.on('open',()=>isHost?report():join())
    peer.on('connection',c=>{
      if(!isHost){c.close();return}
      c.on('open',()=>{screens.add(c);report();c.send(snapshot())})
      const lost=()=>{screens.delete(c);report()}
      c.on('close',lost)
      c.on('error',lost)
    })
    peer.on('disconnected',retryLater)
    peer.on('error',err=>{
      if(err.type==='peer-unavailable'&&viewer){
        const old=viewer
        viewer=null
        old.close()
      }
      if(!lastLocal&&!screens.size&&!localScreens.size)status('Đang kết nối lại…')
      retryLater()
    })
  }
  function run(){
    closed=false
    if(isHost){
      status(sharedStatus||'Chờ màn hình lớn')
      local?.postMessage({query:true})
      const own=()=>{owner=true;report();start()}
      if(navigator.locks&&local){
        lockRequest=new AbortController()
        navigator.locks.request(stateKey,{signal:lockRequest.signal},async()=>{
          own()
          await new Promise(resolve=>{release=resolve})
        }).catch(e=>{if(!closed)console.error(e)})
      }else own()
    }else{
      status('Đang kết nối với host…')
      local?.postMessage({hello:tab,sync:true})
      retry=setTimeout(start,250)
    }
    heartbeat=setInterval(()=>{
      if(owner){
        for(const [key,time] of localScreens)if(Date.now()-time>9000)localScreens.delete(key)
        for(const c of screens)if(c.open)c.send({ping:true})
        report()
      }else if(!isHost){
        if(lastPacket&&Date.now()-lastPacket>10000){
          lastLocal=lastPacket=0
          viewer?.close()
          viewer=null
          status('Đang kết nối lại…')
          retryLater()
        }
        local?.postMessage({hello:tab,sync:!lastLocal})
      }
    },2500)
  }
  run()
  window.addEventListener('pagehide',()=>{
    closed=true
    clearInterval(heartbeat)
    clearTimeout(retry)
    if(!isHost)local?.postMessage({bye:tab})
    owner=false
    peer?.destroy()
    viewer=null
    lockRequest?.abort()
    release?.()
  })
  window.addEventListener('pageshow',e=>{if(e.persisted)run()})
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden||closed)return
    if(isHost)broadcast()
    else local?.postMessage({hello:tab,sync:true})
  })
  return {id,update(body){
    if(!isHost)throw Error('Chỉ host được điều khiển')
    let state=read()
    if(body){
      state=updateDraw(state,body,randomIndex,()=>crypto.randomUUID())
      localStorage.setItem(stateKey,JSON.stringify(state))
      broadcast()
    }
    return {state,now:Date.now()}
  }}
}
