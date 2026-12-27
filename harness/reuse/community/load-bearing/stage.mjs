// Preview renderer shared by the sandbox and the three-contract game.
export function showDeck(canvas,deck){
  const g=canvas.getContext('2d')
  canvas.width=960;canvas.height=580
  let last=0
  function beam(x,y,w,h,color){
    g.fillStyle=color;g.fillRect(x,y,w,h)
    g.fillStyle='#fff5';g.fillRect(x,y,w,5)
    g.fillStyle='#3114';g.fillRect(x+w-10,y,10,h)
  }
  function frame(time){
    const s=deck.snapshot(),fall=s.margin<0
    g.clearRect(0,0,960,580)
    g.fillStyle='#ffe0a1';g.beginPath();g.arc(640,221,123,0,7);g.fill()
    for(let j=0;j<2;j++){
      g.fillStyle=['#e3c28b','#c6ad79'][j]
      g.beginPath();g.moveTo(0,440)
      for(let x=0;x<=960;x+=60)g.lineTo(x,351+j*42-Math.sin(x/107+j*2)*55)
      g.lineTo(960,440);g.fill()
    }
    beam(0,427,960,22,'#755340')
    for(let i=0;i<5;i++)if(!s.removed.includes(i)){
      const x=270+105*i
      beam(x-23,260,46,168,i%2?'#2b776e':'#bb4a2e')
      for(const y of [260,405])beam(x-34,y,68,22,'#603733')
      g.fillStyle='#fff5d9';g.font='bold 26px system-ui';g.textAlign='center'
      g.fillText('ABCDE'[i],x,355)
    }
    for(const b of deck.advance(Math.min(.05,(time-last)/1000))){
      g.save();g.translate(480+b.x*105,428-b.y*105);g.rotate(b.angle)
      g.globalAlpha=Math.min(1,b.life*3);beam(-19,-10,38,20,'#b85330');g.restore()
    }
    last=time
    g.save();g.translate(480,fall?375:245)
    if(fall)g.rotate(s.center.x>0?.26:-.26)
    beam(-297,-15,594,30,'#3f3945')
    g.translate(s.center.x*105,-65)
    beam(-50,-50,100,100,'#bc632e')
    g.rotate(.785);beam(-63,-6,126,12,'#ffc064');g.rotate(-1.57);beam(-63,-6,126,12,'#ffc064')
    g.restore()
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
