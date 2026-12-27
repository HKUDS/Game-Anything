export function view(create,text){
 const canvas=document.querySelector('canvas'),btn=document.querySelector('button'),art=create(canvas)
 canvas.onpointermove=e=>art.walk(e.offsetX/canvas.clientWidth,e.offsetY/canvas.clientHeight)
 canvas.onpointerdown=canvas.onpointermove
 btn.onclick=()=>btn.textContent=art.action()?text[1]:text[0]
 let last=0
 function update(ms){art.draw(Math.min(.1,(ms-last)/1000));last=ms;requestAnimationFrame(update)}
 requestAnimationFrame(update)
}
