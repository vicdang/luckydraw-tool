const $=id=>document.getElementById(id)
const screenId=new URLSearchParams(location.search).get('screen')
const host=!screenId
const pages=location.hostname.endsWith('.github.io')||location.pathname.startsWith('/luckydraw-tool/')
let direct
document.body.className=host?'host':'stage'
let room=screenId, secret, current, busy=false, running=false, timers=[]
let hidden=[1,4], list=[]
let size=6
const indices=n=>Array.from({length:n},(_,i)=>i)
let gameId=0, games=[], records={saved:[],removed:[]}, available=[]
const gameKey=(name,id=gameId)=>id===0?name:'game:'+id+':'+name
function pending(){
  return current?.number&&!records.saved.includes(current.number)&&!records.removed.includes(current.number)
}
let pageTimer, revision=''
function showRecords(){
  clearInterval(pageTimer)
  const total=records.saved.length+records.removed.length
  $('history').textContent='Hợp lệ '+records.saved.length+' · Đã hủy '+records.removed.length
  if(!host){
    $('recordBoard').hidden=!total
    document.body.classList.toggle('withHistory',total>0)
  }
  const pageSize=6
  let page=0
  function drawGroup(target,label,values){
    const pages=host?1:Math.max(1,Math.ceil(values.length/pageSize))
    const index=page%pages
    $(label).textContent=values.length
    const group=$(target).parentElement
    group.classList.toggle('twoRows',!host&&values.length>3)
    group.dataset.page=pages>1?(index+1)+' / '+pages:''
    const codes=host?values:values.slice(index*pageSize,(index+1)*pageSize)
    $(target).replaceChildren(...codes.map(code=>{
      const card=document.createElement('span')
      card.textContent=code
      card.style.setProperty('--digits',Math.max(6,code.length))
      if(host){
        const remove=document.createElement('button')
        remove.textContent='×'
        remove.setAttribute('aria-label','Xóa thẻ '+code)
        remove.onclick=()=>askDelete(code,target==='winners'?'saved':'removed')
        card.append(remove)
      }
      return card
    }))
    $(target).scrollTop=0
  }
  function draw(){
    drawGroup('winners','savedCount',records.saved)
    drawGroup('removed','removedCount',records.removed)
    page++
  }
  draw()
  if(!host&&Math.max(records.saved.length,records.removed.length)>pageSize)pageTimer=setInterval(draw,6000)
}
let oddsTimer, syncedOdds=null
function oddsCount(){
  if(!$('showOdds').checked||checkList(list))return null
  return available.length
}
function oddsLabel(count){
  if(!count)return 'Đã hết mã dự thưởng'
  const percent=(100/count).toLocaleString('vi-VN',{maximumFractionDigits:2})
  return 'Tỷ lệ trúng giải · '+percent+'%'
}
function scheduleOdds(){
  clearTimeout(oddsTimer)
  const count=oddsCount()
  $('oddsPreview').textContent=$('showOdds').checked?(count===null?'Tạm ẩn vì danh sách chưa hợp lệ':oddsLabel(count)):''
  if(!room||busy||$('controls').hidden||count===syncedOdds)return
  oddsTimer=setTimeout(async()=>{
    if(busy||oddsCount()===syncedOdds)return
    busy=true
    validate()
    try{
      await request({...config(),action:current?'publish':'config',id:current?.id,records:publicRecords()})
    }catch(e){
      $('status').textContent='Chưa đồng bộ tỷ lệ'
      busy=false
      validate()
      clearTimeout(oddsTimer)
      oddsTimer=setTimeout(scheduleOdds,4000)
      return
    }
    busy=false
    validate()
  },350)
}
function publicRecords(){
  return {saved:records.saved,removed:records.removed,odds:oddsCount()}
}
function askDelete(code,group){
  if(busy||running)return
  const dialog=$('deleteCard')
  const missing=!list.includes(code)
  const canReturn=code.length===size&&(!missing||list.length<10000)
  $('deleteCode').textContent=code
  $('returnCode').disabled=!canReturn
  $('deleteNote').textContent=canReturn
    ?'Thẻ sẽ biến mất trên cả hai màn hình. Nếu loại hẳn, mã này sẽ không được quay lại trong game, kể cả khi nhập lại danh sách.'
    :'Để đưa mã trở lại, hãy kiểm tra độ dài mã và giới hạn 10.000 mã. Loại hẳn sẽ xóa thẻ và chặn mã trong game này.'
  dialog.returnValue=''
  dialog.onclose=async()=>{
    const choice=dialog.returnValue
    if(!['exclude','return'].includes(choice)||busy||running||!records[group].includes(code))return
    const next={...records,[group]:records[group].filter(n=>n!==code)}
    if(choice==='exclude')next.excluded=[...(records.excluded||[]),code]
    if(choice==='return'&&missing){
      const text=[...list,code].join('\n')
      try{localStorage.setItem(gameKey('list'),text)}
      catch{return showError('Không đủ bộ nhớ để thêm mã.')}
      $('list').value=text
    }
    const reset=current?.number===code
    if(!saveRecords(next))return
    if(reset||!current){
      render(null)
      await submit({action:'config',reset:true})
    }else await submit({action:'publish',id:current.id})
  }
  dialog.showModal()
}
let dialogQueue=Promise.resolve()
function hostDialog(title,message,action='Đóng',askName=false){
  dialogQueue=dialogQueue.then(()=>new Promise(resolve=>{
    const dialog=$('hostDialog')
    const input=$('gameName')
    $('dialogTitle').textContent=title
    $('dialogText').textContent=message
    $('dialogOK').textContent=action
    $('dialogCancel').hidden=action==='Đóng'
    $('nameField').hidden=input.disabled=!askName
    input.value=''
    input.oninput=()=>{
      $('nameError').textContent=''
      input.removeAttribute('aria-invalid')
    }
    input.oninput()
    dialog.returnValue=''
    dialog.querySelector('form').onsubmit=event=>{
      if(!askName||event.submitter?.value==='cancel')return
      const name=input.value.trim()
      const error=!name?'Nhập tên game để tiếp tục.':
        games.some(g=>g.toLowerCase()===name.toLowerCase())?'Tên này đã được dùng. Hãy chọn tên khác.':''
      if(error){
        event.preventDefault()
        $('nameError').textContent=error
        input.setAttribute('aria-invalid','true')
        input.focus()
      }
    }
    dialog.onclose=()=>resolve(dialog.returnValue==='ok'?(askName?input.value.trim():true):false)
    dialog.showModal()
    if(askName)input.focus()
  }))
  return dialogQueue
}
function showError(message){
  void hostDialog('Không thể hoàn tất',message)
}
function setupGames(){
  games=JSON.parse(localStorage.getItem('games'))||['Game 1']
  gameId=Number(localStorage.getItem('activeGame')||0)
  $('showOdds').checked=localStorage.getItem(gameKey('odds'))==='1'
  $('showOdds').onchange=()=>{
    localStorage.setItem(gameKey('odds'),$('showOdds').checked?'1':'0')
    scheduleOdds()
  }
  records=JSON.parse(localStorage.getItem(gameKey('records')))||records
  showRecords()
  $('games').replaceChildren(...games.map((name,i)=>new Option(name,i)))
  $('games').value=gameId
  $('activeGame').textContent=games[gameId]
  function selectGame(id){
    if(busy||running||pending())return
    localStorage.setItem('activeGame',id)
    location.reload()
  }
  $('games').onchange=()=>selectGame(Number($('games').value))
  $('createGame').onclick=async()=>{
    const name=await hostDialog('Tạo game mới','Game mới sẽ dùng danh sách và cấu hình hiện tại, với lịch sử trống.','Tạo game',true)
    if(!name)return
    const id=games.length
    try{
      localStorage.setItem(gameKey('list',id),$('list').value)
      localStorage.setItem(gameKey('settings',id),JSON.stringify(config()))
      localStorage.setItem(gameKey('duration',id),$('duration').value)
      localStorage.setItem('games',JSON.stringify([...games,name]))
      selectGame(id)
    }catch{showError('Không đủ bộ nhớ trình duyệt để tạo game.')}
  }
  $('keep').onclick=()=>decide('saved')
  $('discard').onclick=()=>decide('removed')
  window.addEventListener('storage',e=>{
    if(e.key==='activeGame')location.reload()
    if(e.key===gameKey('records')&&e.newValue){
      records=JSON.parse(e.newValue)
      showRecords()
      validate()
    }
    if(e.key===gameKey('list')&&e.newValue!==null){
      $('list').value=e.newValue
      validate()
    }
  })
}
async function decide(group){
  if(!pending()||busy||running)return
  const next={...records,[group]:[current.number,...records[group]]}
  if(saveRecords(next))await submit({action:'publish',id:current.id})
}
function saveRecords(next){
  try{localStorage.setItem(gameKey('records'),JSON.stringify(next))}
  catch{return showError('Không lưu được lịch sử. Hãy kiểm tra bộ nhớ trình duyệt.')}
  records=next
  showRecords()
  validate()
  return true
}
function config(){
  return {gameId,size,hidden,title:$('title').value.trim()||'Lucky Draw',duration:Number($('duration').value)*1000}
}
function updatePositions(){
  $('masks').replaceChildren(...indices(size+1).map(n=>new Option(n,n)))
  $('masks').value=hidden.length
  $('positions').replaceChildren(...indices(size).map(i=>{
    const b=document.createElement('button')
    b.textContent=i+1
    b.setAttribute('aria-pressed',hidden.includes(i))
    b.onclick=()=>{
      hidden=hidden.includes(i)?hidden.filter(x=>x!==i):[...hidden,i]
      updatePositions()
      $('positions').children[i].focus()
    }
    return b
  }))
  validate()
}
function validate(){
  list=parseCodes($('list').value)
  const error=checkList(list)
  $('count').textContent='Danh sách quay · '+list.length+' mã'+(error?' ⚠':'')
  $('validation').textContent=error
  $('settings').disabled=busy||running
  $('recordBoard').inert=busy||running
  $('brief').textContent=size+' chữ số · Ẩn '+hidden.length+' · '+$('seconds').textContent+'/ô'
  const excluded=new Set([...records.saved,...records.removed,...(records.excluded||[])])
  available=list.filter(code=>!excluded.has(code))
  scheduleOdds()
  const waiting=!!pending()
  $('remaining').textContent=error?'Mở Cài đặt để kiểm tra danh sách quay.':available.length?'Còn '+available.length+' / '+list.length+' mã có thể quay.':'Đã hết mã. Thêm mã mới hoặc chọn game khác.'
  $('decisions').hidden=running||!waiting
  $('keep').disabled=$('discard').disabled=busy
  $('games').disabled=$('createGame').disabled=$('save').disabled=busy||running||waiting
  $('start').hidden=running||waiting
  $('stop').hidden=!running
  $('stop').disabled=busy
  $('start').disabled=busy||running||waiting||!available.length||!!error||!room
  $('start').textContent=running?'Đang quay…':current?.number?'▶　Quay tiếp':'▶　Bắt đầu quay'
  for(const b of $('cards').children) b.disabled=busy||running||!b.classList.contains('masked')
}
function checkList(list){
  const invalid=list.find(n=>n.length!==size||!/^[0-9]+$/.test(n))
  const error=invalid?'Cần '+size+' chữ số. Kiểm tra mã '+invalid.slice(0,15):!list.length||list.length>10000?'Nhập từ 1 đến 10.000 mã.':new Set(list).size!==list.length?'Danh sách có mã trùng.':''
  return error
}
let celebratedId, endCelebration
function celebrate(id){
  if(celebratedId===id)return
  celebratedId=id
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
  const canvas=document.createElement('canvas')
  canvas.id='confetti'
  canvas.setAttribute('aria-hidden','true')
  document.body.prepend(canvas)
  const ctx=canvas.getContext('2d')
  const w=innerWidth,h=innerHeight,scale=Math.min(devicePixelRatio,2)
  canvas.width=w*scale
  canvas.height=h*scale
  ctx.scale(scale,scale)
  const colors=['#fff2bd','#ffcb55','#ff869b','#d5afff','#fff','#f7a34d']
  const pieces=indices(230).map(i=>{
    const side=i%2?1:-1
    return {
      x:side===1?0:w, y:h*(.72+Math.random()*.25),
      vx:side*w*(.045+Math.random()*.46), vy:-h*(.85+Math.random()*1.2),
      delay:i<150?Math.random()*.16:.52+Math.random()*.2,
      size:Math.max(4,h*.009)*(.55+Math.random()),
      spin:Math.random()*12+4, color:colors[i%colors.length]
    }
  })
  const start=performance.now()
  let frame
  document.body.classList.add('celebrating')
  endCelebration=()=>{
    cancelAnimationFrame(frame)
    canvas.remove()
    document.body.classList.remove('celebrating')
    endCelebration=null
  }
  function paint(now){
    const elapsed=(now-start)/1000
    if(elapsed>=4.2)return endCelebration()
    ctx.clearRect(0,0,w,h)
    for(const p of pieces){
      const t=elapsed-p.delay
      if(t<0)continue
      const x=p.x+p.vx*(1-Math.exp(-1.5*t))/1.5+p.size*2*Math.sin(t*p.spin*.45)
      const y=p.y+(p.vy-.68*h)*(1-Math.exp(-1.1*t))/1.1+.68*h*t
      if(y>h+20||y< -20)continue
      ctx.save()
      ctx.translate(x,y)
      ctx.rotate(p.spin*t*.45)
      ctx.scale(Math.cos(p.spin*t),1)
      ctx.globalAlpha=Math.min(1,4.2-elapsed)
      ctx.fillStyle=p.color
      ctx.fillRect(-p.size*.5,-p.size,p.size,p.size*2)
      ctx.restore()
    }
    frame=requestAnimationFrame(paint)
  }
  frame=requestAnimationFrame(paint)
}
function render(state,age=0){
  const sameRound=state&&current?.id===state.id
  if(!sameRound)endCelebration?.()
  const wasHidden=sameRound&&current.opened.length<current.hidden.length
  const wasSpinning=sameRound&&running
  const title=state?.title||'Lucky Draw'
  document.querySelector('h1').textContent=document.title=title
  document.documentElement.style.setProperty('--title-size',Math.min(9,125/title.length)+'vw')
  document.documentElement.style.setProperty('--phone-size',Math.min(12,230/title.length)+'vw')
  const length=state?.number?.length||state?.size||size
  const duration=state?.duration??2000
  const reveal=state?.opened.at(-1)
  const total=duration*(reveal===undefined?length-(state?.hidden.length||0):1)
  // Allow one polling interval for the stage to receive the event.
  const elapsed=state?.stopped?total:host?age-1250:age<1250?0:age
  const steps=10*Math.round(duration/1000)
  const tick=duration/steps
  current=state
  timers.forEach(clearTimeout)
  timers=[]
  const cards=$('cards')
  const width=Math.min(15.3,(100-1.6*(length-1))/length)
  cards.style.setProperty('--width',width+'%')
  cards.style.setProperty('--font',width*.67+'cqw')
  cards.replaceChildren()
  let order=0
  running=false
  for(const i of indices(length)){
    const b=document.createElement('button')
    cards.append(b)
    const locked=state?.hidden.includes(i)&&!state.opened.includes(i)
    const value=state?.number?.[i]??'–'
    b.textContent=value
    b.disabled=true
    if(locked){
      b.className='masked'
      if(host) b.onclick=()=>submit({action:'open',id:state.id,index:i})
    }
    if(!state?.number||host||(reveal===undefined?state.hidden.includes(i):i!==reveal)) continue
    const delay=order++*duration-elapsed
    if(delay<=-duration) continue
    b.textContent=reveal===undefined?'–':'?'
    b.style.setProperty('--tick',tick+'ms')
    for(let n=Math.max(0,Math.floor(-delay/tick));n<steps;n++){
      timers.push(setTimeout(()=>{
        const digit=document.createElement('span')
        digit.textContent=n%10
        b.replaceChildren(digit)
      },Math.max(0,delay+n*tick)))
    }
    timers.push(setTimeout(()=>{b.textContent=value},delay+duration))
  }
  function finish(){
    running=false
    const left=state?state.hidden.length-state.opened.length:0
    $('caption').textContent=!state?.number?'SẴN SÀNG QUAY':left?'MÃ SỐ MAY MẮN':'CHÚC MỪNG!'
    $('hint').textContent=host?(left?'Chạm vào ô viền vàng để mở trên màn hình lớn.':state?.number?'Đã mở đủ '+length+' chữ số.':''):''
    if(host) validate()
    else if(state?.number&&!left&&(wasHidden||wasSpinning||age<1500||(!state.stopped&&age<total))){
      celebrate(state.id)
    }
  }
  running=!!state?.number&&total>0&&elapsed<total
  if(running){
    $('caption').textContent='ĐANG QUAY'
    $('hint').textContent=''
    timers.push(setTimeout(finish,total-elapsed))
  }else finish()
}
async function request(body){
  if(pages)return receive(direct.update(body),body)
  const res=await fetch('/api/room?id='+room+'&rev='+revision,{
    method:body?'POST':'GET',headers:{...(host?{Authorization:secret}:{}),'Content-Type':'application/json'},
    body:JSON.stringify(body),signal:AbortSignal.timeout(8000)
  })
  const data=await res.json()
  if(!res.ok) throw Error(data.error)
  $('status').textContent=host?'● Điều khiển':'● Trực tuyến'
  return receive(data,body)
}
async function receive(data,body){
  const s=data.state
  if(host&&s&&s.gameId!==gameId){
    if(body)throw Error('Game đã thay đổi. Hãy tải lại trang.')
    await request({...config(),action:'config',reset:true,records:publicRecords()})
    return
  }
  if(host)syncedOdds=s?.records?.odds??null
  if(!host&&s?.records&&revision!==s.revision){
    const count=s.records.odds
    $('odds').hidden=!Number.isInteger(count)
    $('odds').textContent=Number.isInteger(count)?oddsLabel(count):''
    revision=s.revision
    records=s.records
    showRecords()
  }
  if(host&&!body&&s&&JSON.stringify(s.records)!==JSON.stringify(publicRecords())){
    const deleted=s.records?.saved.includes(s.number)&&!records.saved.includes(s.number)
    await request({...config(),action:deleted?'config':'publish',reset:deleted,id:s.id,records:publicRecords()})
    return
  }
  if(s&&(s.id!==current?.id||s.title!==current.title||s.stopped!==current.stopped||s.opened.length!==current.opened.length)) render(s,data.now-s.started)
}
async function submit(body){
  if(busy||running!==(body.action==='stop'))return
  if(pending()&&['start','config'].includes(body.action))return
  busy=true
  validate()
  try{
    const settings=config()
    const publish=['config','publish'].includes(body.action)
    await request({...settings,...body,...(publish?{records:publicRecords()}:{})})
    if(body.action==='start'||body.action==='config'){
      localStorage.setItem(gameKey('settings'),JSON.stringify(settings))
      $('config').open=false
    }
  }catch(e){showError(body.action==='publish'?'Đã ghi lịch sử trên máy. Tải lại trang host để đồng bộ lại. '+e.message:e.message)}
  finally{busy=false;validate()}
}
async function poll(){
  try{await request()}catch{$('status').textContent='Đang kết nối lại…'}
  setTimeout(poll,running?250:1000)
}
async function init(){
  render(null)
  if(pages){
    for(const src of ['./draw.js','./vendor/peerjs.min.js','./direct.js?v=2']){
      await new Promise((resolve,reject)=>{
        const script=document.createElement('script')
        script.src=src
        script.onload=resolve
        script.onerror=()=>reject(Error('Không tải được giao diện. Tải lại trang.'))
        document.head.append(script)
      })
    }
    direct=connectScreens(screenId,receive,msg=>$('status').textContent=msg)
  }
  if(!host){
    document.querySelector('section').append($('recordBoard'))
    showRecords()
    $('full').hidden=false
    $('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
    if(!pages)return poll()
    return
  }
  const menu=$('preferences')
  $('gear').onclick=()=>{
    menu.showModal()
    menu.scrollTop=0
    $('gear').setAttribute('aria-expanded','true')
  }
  $('closePrefs').onclick=$('donePrefs').onclick=()=>menu.close()
  menu.onclose=()=>$('gear').setAttribute('aria-expanded','false')
  menu.onclick=e=>{
    if(e.target!==menu)return
    const rect=menu.getBoundingClientRect()
    if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)menu.close()
  }
  setupGames()
  const saved=JSON.parse(localStorage.getItem(gameKey('settings')))||{}
  size=saved.size||6
  hidden=saved.hidden||JSON.parse(localStorage.getItem(gameKey('hidden')))||hidden
  $('title').value=saved.title||'Lucky Draw'
  $('size').replaceChildren(...indices(10).map(i=>new Option(i+1,i+1)))
  $('size').value=size
  $('duration').value=localStorage.getItem(gameKey('duration'))||'2'
  $('duration').oninput=()=>{
    const seconds=$('duration').value
    $('seconds').textContent=seconds.replace('.',',')+' giây'
    localStorage.setItem(gameKey('duration'),seconds)
    validate()
  }
  $('duration').oninput()
  let keys=pages?{room:direct.id}:JSON.parse(localStorage.getItem('keys'))
  if(!keys){
    keys=await (await fetch('/api/room?id=new')).json()
    localStorage.setItem('keys',JSON.stringify(keys))
  }
  room=keys.room
  secret=keys.secret
  $('url').value=$('view').href=location.origin+location.pathname+'?screen='+room
  $('copy').onclick=async()=>{
    $('url').select()
    try{await navigator.clipboard.writeText($('url').value)}
    catch{if(!document.execCommand('copy'))return}
    $('copy').textContent='Đã sao chép'
  }
  $('list').value=localStorage.getItem(gameKey('list'))??'012345\n182607\n739102\n450678\n906213'
  $('list').oninput=()=>{validate();localStorage.setItem(gameKey('list'),$('list').value)}
  setupSources()
  $('size').onchange=()=>{
    size=Number($('size').value)
    refreshSources()
    hidden=hidden.filter(i=>i<size)
    updatePositions()
  }
  $('masks').onchange=()=>{
    hidden=[...hidden,...indices(size).filter(i=>!hidden.includes(i))].slice(0,Number($('masks').value))
    updatePositions()
  }
  updatePositions()
  $('save').onclick=async()=>{
    if(current?.number&&current.number.length!==size&&!await hostDialog('Đổi số chữ số?', 'Kết quả đang hiển thị sẽ bị xóa. Lịch sử game vẫn được giữ.','Áp dụng'))return
    submit({action:'config'})
  }
  $('stop').onclick=()=>submit({action:'stop',id:current.id,started:current.started})
  $('start').onclick=()=>submit({action:'start',list:available})

  try{
    await request()
    if((!current&&(saved.size||records.saved.length||records.removed.length))||(current&&(current.gameId!==gameId||records.removed.includes(current.number)))){
      current=null
      await submit({action:'config',reset:true})
    }
  }finally{$('controls').hidden=false;$('gear').hidden=false;validate()}
}


function parseCodes(text){
  return text.split(/[\s,;]+/).filter(Boolean)
}
let refreshSources
function setupSources(){
  let workbook, textCodes, candidate
  function mode(name){
    for(const b of $('sources').children){
      const active=b.dataset.mode===name
      b.setAttribute('aria-pressed',active)
      $(b.dataset.mode).hidden=!active
    }
  }
  for(const b of $('sources').children) b.onclick=()=>mode(b.dataset.mode)

  async function replaceList(codes){
    if(list.length&&!await hostDialog('Thay danh sách quay?', 'Thay '+list.length+' mã hiện tại bằng '+codes.length+' mã mới.','Thay danh sách')) return
    $('list').value=codes.join('\n')
    $('list').oninput()
    mode('manual')
  }
  $('generate').onclick=()=>{
    const count=$('quantity').valueAsNumber
    const pool=10**size
    if(!Number.isInteger(count)||count<1||count>Number($('quantity').max)){
      $('testInfo').textContent='Nhập số nguyên từ 1 đến '+$('quantity').max+'.'
      return
    }
    // Sample without replacement, even when requesting every possible code.
    const chosen=new Set()
    for(let i=pool-count;i<pool;i++){
      const n=Math.floor(Math.random()*(i+1))
      chosen.add(chosen.has(n)?i:n)
    }
    replaceList([...chosen].map(n=>String(n).padStart(size,'0')))
  }

  function sheet(){
    return workbook.Sheets[$('sheet').value]
  }
  function readColumn(){
    const codes=[]
    const column=$('column').value
    const rows=Object.keys(sheet()).filter(key=>/^[A-Z]+[0-9]+$/.test(key)&&key.replace(/\d+$/,'')===column)
      .sort((a,b)=>parseInt(a.slice(column.length))-parseInt(b.slice(column.length)))
    let skip=$('skip').checked
    for(const key of rows){
      const cell=sheet()[key]
      const value=String(cell.v??'').trim()
      if(!value&&!cell.f) continue
      if(skip){skip=false;continue}
      if(cell.t==='n'&&Number.isSafeInteger(cell.v)&&cell.v>=0&&!XLSX.SSF.is_date(cell.z||'General')){
        codes.push(value.padStart(size,'0'))
      }else if(cell.t==='s'&&value) codes.push(value)
      else throw Error('Kiểm tra ô '+key+'. Vui lòng dùng mã dạng số hoặc văn bản.')
    }
    return codes
  }
  function preview(){
    candidate=null
    $('applyFile').disabled=true
    try{
      const codes=workbook?readColumn():textCodes
      if(!codes)return
      const error=checkList(codes)
      if(error) throw Error(error)
      candidate=codes
      $('preview').textContent=codes.length+' mã · '+codes.slice(0,4).join(', ')+(codes.length>4?'…':'')
      $('applyFile').disabled=false
    }catch(e){$('preview').textContent=e.message}
  }
  function chooseSheet(){
    const columns=new Set(Object.keys(sheet()).filter(k=>/^[A-Z]+\d+$/.test(k)).map(k=>k.replace(/\d+$/,'')))
    $('column').replaceChildren(...[...columns].map(c=>new Option(c,c)))
    $('skip').checked=false
    preview()
  }
  $('sheet').onchange=chooseSheet
  $('column').onchange=$('skip').onchange=preview
  $('applyFile').onclick=()=>{if(candidate)replaceList(candidate)}
  $('file').onchange=async()=>{
    const file=$('file').files[0]
    workbook=textCodes=candidate=null
    $('excel').hidden=true
    $('applyFile').disabled=true
    $('preview').textContent=''
    if(!file)return
    $('file').disabled=true
    $('preview').textContent='Đang đọc file…'
    try{
      if(file.size>5*1024*1024)throw Error('File vượt quá 5 MB.')
      if(/\.txt$/i.test(file.name)){
        textCodes=parseCodes(await file.text())
        preview()
      }else if(/\.xlsx?$/i.test(file.name)){
        if(!window.XLSX)await new Promise((resolve,reject)=>{
          const script=document.createElement('script')
          script.src='./vendor/xlsx.full.min.js'
          script.onload=resolve
          script.onerror=()=>reject(Error('Không tải được thư viện Excel.'))
          document.head.append(script)
        })
        workbook=XLSX.read(await file.arrayBuffer(),{cellNF:true,cellHTML:false})
        $('sheet').replaceChildren(...workbook.SheetNames.map(n=>new Option(n,n)))
        chooseSheet()
        $('excel').hidden=false
      }else throw Error('Chỉ hỗ trợ TXT, XLS hoặc XLSX.')
    }catch(e){
      workbook=null
      $('preview').textContent=e.name==='Error'&&/^(File|Không tải|Chỉ hỗ trợ)/.test(e.message)?e.message:'Không đọc được file. Kiểm tra định dạng hoặc mật khẩu.'
    }finally{$('file').disabled=false}
  }
  refreshSources=()=>{
    $('quantity').max=Math.min(10000,10**size)
    $('testInfo').textContent='Tối đa '+$('quantity').max+' mã, mỗi mã '+size+' chữ số.'
    preview()
  }
  refreshSources()
}

init().catch(e=>$('status').textContent=e.message)
