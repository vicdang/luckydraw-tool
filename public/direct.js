// GitHub Pages: only the host runs the draw. Screens receive redacted snapshots.
function connectScreens(screenId,receive,status){
  const isHost=!screenId
  const id=screenId||localStorage.getItem('drawPeer')||crypto.randomUUID()
  if(isHost)localStorage.setItem('drawPeer',id)
  const stateKey='drawState:'+id
  let state=isHost?JSON.parse(localStorage.getItem(stateKey)):null
  let peer, retry, viewer
  const screens=new Set()
  function randomIndex(n){
    const sample=new Uint32Array(1)
    do{crypto.getRandomValues(sample)}while(sample[0]>=Math.floor(2**32/n)*n)
    return sample[0]%n
  }
  function send(connection){
    if(connection.open)connection.send({state:audienceView(state),now:Date.now()})
  }
  function report(){
    status(screens.size?'● Đã kết nối '+screens.size+' màn hình':'Chờ màn hình lớn')
  }
  function retryLater(){
    clearTimeout(retry)
    retry=setTimeout(start,3000)
  }
  function join(){
    if(viewer?.open)return
    status('Đang kết nối với host…')
    const c=viewer=peer.connect(id,{reliable:true})
    const timeout=setTimeout(()=>{if(viewer===c&&!c.open){c.close();retryLater()}},10000)
    c.on('open',()=>{clearTimeout(timeout);status('● Trực tuyến')})
    c.on('data',data=>{if(c===viewer)receive(data)})
    const lost=()=>{
      clearTimeout(timeout)
      if(viewer!==c)return
      viewer=null
      status('Đang kết nối lại…')
      retryLater()
    }
    c.on('close',lost)
    c.on('error',lost)
  }
  function start(){
    if(peer?.open){if(!isHost)join();return}
    if(peer&&!peer.destroyed&&peer.disconnected){peer.reconnect();return}
    peer=new Peer(isHost?id:crypto.randomUUID(),{host:'0.peerjs.com',port:443,secure:true,
      config:{iceServers:[{urls:'stun:stun.l.google.com:19302'}]}})
    peer.on('open',()=>isHost?report():join())
    peer.on('connection',c=>{
      if(!isHost){c.close();return}
      c.on('open',()=>{screens.add(c);report();send(c)})
      const lost=()=>{screens.delete(c);report()}
      c.on('close',lost)
      c.on('error',lost)
    })
    peer.on('disconnected',retryLater)
    peer.on('error',err=>{
      status(err.type==='unavailable-id'?'Kiểm tra tab host khác':'Đang kết nối lại…')
      retryLater()
    })
  }
  start()
  window.addEventListener('pagehide',()=>peer?.destroy())
  window.addEventListener('pageshow',e=>{if(e.persisted)start()})
  return {id,update(body){
    if(!isHost)throw Error('Chỉ host được điều khiển')
    if(body){
      const next=updateDraw(structuredClone(state),body,randomIndex,()=>crypto.randomUUID())
      localStorage.setItem(stateKey,JSON.stringify(next))
      state=next
      screens.forEach(send)
    }
    return {state,now:Date.now()}
  }}
}
