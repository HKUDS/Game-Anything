function svg(body,box='0 0 24 24'){
  return '<svg viewBox="'+box+'" fill="none" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">'+body+'</svg>';
}
function icon(name){
  const paths={
    undo:'M4 5v7h7M4 12a8.5 8.5 0 1 1 2 6',
    new:'M20 10a8.4 8.4 0 0 0-14-4L3 9m0-6v6h6m-5 5a8.4 8.4 0 0 0 14 4l3-3m0 6v-6h-6',
    sound:'M3 9h4l5-4v14l-5-4H3ZM16 9q3 3 0 6m3-9q6 6 0 12',
    mute:'M3 9h4l5-4v14l-5-4H3ZM16 10l5 5m0-5-5 5',
    step:'M5 12h14M13 6l6 6-6 6',
    cursor:'M9 13V5a2 2 0 0 1 4 0v6c1-2 3-1 3 1 2-2 3 0 3 1 2-1 3 0 2 4l-2 5H9l-6-8q-1-4 3-2l3 3z',
    dice:'M6 3h12q3 0 3 3v12q0 3-3 3H6q-3 0-3-3V6q0-3 3-3M8 8h.1M12 12h.1M16 16h.1'
  };
  return svg('<path d="'+paths[name]+'" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"/>');
}
function portrait(sage){
  const hair=sage?'#ede2c7':'#1c3538';
  const jacket=sage?'#89452e':'#1a5354';
  return svg(`<g transform="${sage?'translate(100 0) scale(-1 1)':''}">
    <circle cx="50" cy="50" r="50" fill="${sage?'#dfba84':'#abcec1'}"/>
    <path d="M-2 59Q10 28 25 51Q46 2 63 53L88 27 105 59V100H0Z" fill="#fff0c7" opacity=".52"/>
    <path d="M-3 59L21 42 31 59 51 37 72 69 92 51 104 77V100H0Z" fill="${jacket}" opacity=".26"/>
    <g stroke="#372e24" stroke-linejoin="round" stroke-width="1.6">
      <path d="M41 53L39 68 32 74 65 95 61 62Q71 62 70 55L72 52 71 48 76 46 70 38Q68 22 55 20L34 33Z" fill="#f6d1a2"/>
      <path d="M43 20Q34 16 41 7Q56 0 60 12Q61 20 54 20Z" fill="${hair}"/>
      <path d="M27 76Q15 64 26 43C22 27 35 17 49 17Q66 17 68 32Q55 32 47 47L46 42Q39 39 40 48L46 53 39 70Z" fill="${hair}"/>
      <path d="M35 14L65 20M44 19Q51 14 58 21" stroke="#b4813c" stroke-width="3"/>
      <path d="M56 38l10-2m-7 5 6-1m-1 0v2m1 11 6-1" stroke-linecap="round"/>
      <path d="M51 51L40 44M54 28Q44 30 36 40M40 23Q32 30 31 36" stroke="#988260" opacity=".5"/>
      <path d="M8 98L15 84 34 67 38 61 69 81Q82 82 96 104H7Z" fill="${jacket}"/>
      <path d="M38 60L68 79 79 104 60 91 30 68Z" fill="#fff5d7"/>
      <path d="M21 88L30 75 60 96M36 65L68 89" stroke="#c4a66c" fill="none"/>
      ${sage?'<path d="M48 45Q61 54 68 50L75 57Q82 74 75 91L63 78Q47 78 48 45Z" fill="#fff2d1"/><path d="M48 36Q54 27 68 34L60 37Z" fill="#fff2d1"/><path d="M56 56Q59 68 68 75M64 58Q72 71 72 79" stroke="#af9169"/>':''}
    </g></g>`,'0 0 100 100');
}

// Procedurally shade a bank of river pebbles once, keeping each silhouette stable.
const pebble = (() => {
  const cache=[];
  function generate(id){
    const canvas=document.createElement('canvas');
    const w=canvas.width=210, h=canvas.height=160;
    const ctx=canvas.getContext('2d');
    const image=ctx.createImageData(w,h);
    let seed=1261+id*709;
    const random=()=>((seed=seed*16807%2147483647)/2147483647);
    const tilt=random()*.32-.16, phase=6*random(),shade=random()*22-8;
    const exp=2.05+random()*.6;
    const height=60+random()*10;
    const {abs,sin,cos,pow,max,sqrt,atan2,exp:bell}=Math;
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const x=(i-105)/94,y=(j-82)/height-tilt*x;
      const theta=atan2(y,x);
      const r=pow(pow(abs(x),exp)+pow(abs(y),exp),1/exp)
             *(1+.039*sin(3*theta+phase)+.027*sin(4*theta+id)+.013*cos(5*theta));
      if(r>1.004)continue;
      const z=sqrt(max(0,1-r*r));
      const spec=bell(-6*(x+.33)**2-10*(y+.52)**2);
      const ribbon=y+.16*sin(4*x+id)+.65*x+.4*sin(12*x+phase)*.08;
      const vein=(1+sin(ribbon*22+id))**7/128;
      const noise=(random()-.5)*15+(random()>.983?30:0);
      const mottle=3*cos(x*24+phase)*sin(y*29)+3*sin(16*ribbon)+5*cos(7*x+phase)*sin(7*y+id);
      const light=max(0,z*.68-y*.64-x*.33);
      const rim=bell(-(((r-.932)/.043)**2));
      const v=17+shade*.55+light*42+spec*56+rim*(10-12*y)+noise+mottle+vein*8;
      const k=(j*w+i)*4;
      image.data[k]=v*.89;
      image.data[k+1]=v+7;
      image.data[k+2]=v+9;
      image.data[k+3]=Math.min(255,(1.004-r)*12800);
    }
    ctx.putImageData(image,0,0);
    return canvas.toDataURL();
  }
  return n=>cache[n%12]??=generate(n%12);
})();
const corner=svg('<path d="M2 36V2h34M8 29V8h21M2 18h16V2M11 11h4v4h-4z" stroke="currentColor" stroke-width="1.5"/>','0 0 38 38');
