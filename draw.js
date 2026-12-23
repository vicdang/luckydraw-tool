function updateDraw(state,body,randomInt,randomUUID){
  const {action,gameId=0,list,hidden,index,id,duration=2000,size=6,title="Lucky Draw"}=body||{}
  if(!Number.isInteger(duration)||duration<1000||duration>10000||duration%500)
    throw new Error('Thời gian quay không hợp lệ')
  if(action==='start'||action==='config'){
    if(!Number.isSafeInteger(gameId)||gameId<0||!Number.isInteger(size)||size<1||size>10||typeof title!=='string'||!title.trim()||title.length>60||
      !Array.isArray(hidden)||new Set(hidden).size!==hidden.length||hidden.some(i=>!Number.isInteger(i)||i<0||i>=size))
      throw new Error('Cấu hình không hợp lệ')
  }
  const history=state?.gameId===gameId?state.records:null
  const records=body.records??history??{saved:[],removed:[]}
  if(![records.saved,records.removed].every(group=>Array.isArray(group)&&group.every(n=>typeof n==='string'&&/^[0-9]{1,10}$/.test(n))))
    throw new Error('Lịch sử không hợp lệ')
  const revision=history===records?state.revision:randomUUID()
  if(action==='publish'&&state?.gameId===gameId&&state.id===id){
    if(records.removed.includes(state.number)){
      state={gameId,id:randomUUID(),size:state.size,title:state.title,number:null,hidden:[],opened:[],started:0}
    }else if(records.saved.includes(state.number)){
      state.opened=[...state.hidden]
      state.stopped=true
    }
  }else if(action==='config'){
    if(body.reset||state?.gameId!==gameId||!state?.number||state.number.length!==size){
      state={gameId,id:randomUUID(),size,number:null,hidden:[],opened:[],started:0}
    }
    state.title=title
  }else if(action==='start'){
    if(!Array.isArray(list)||!list.length||list.length>10000||list.some(n=>typeof n!=='string'||n.length!==size||!/^[0-9]+$/.test(n))||new Set(list).size!==list.length)
      throw new Error('Kiểm tra danh sách mã')
    state={gameId,id:randomUUID(),size,title,number:list[randomInt(list.length)],hidden,opened:[],duration,started:Date.now()}
  }else if(action==='stop'&&state?.number&&state.id===id&&state.started===body.started){
    state.stopped=true
  }else if(action==='open'&&state&&state.id===id&&state.hidden.includes(index)){
    if(!state.opened.includes(index)){
      state.stopped=false
      state.opened.push(index)
      state.started=Date.now()
      state.duration=duration
    }
  }else throw new Error('Lượt quay đã thay đổi. Hãy tải lại trang.')
  state.records=records
  state.revision=revision
  return state
}
function audienceView(state){
  if(!state?.number)return state
  const number=[...state.number].map((n,i)=>state.hidden.includes(i)&&!state.opened.includes(i)?'?':n).join('')
  return {...state,number}
}
if(typeof module!=='undefined')module.exports={updateDraw,audienceView}
