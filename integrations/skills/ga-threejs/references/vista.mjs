// Distant atmosphere is painted from geometry and a local seed at runtime.
// Foreground architecture, terrain and interactive objects remain real meshes.
export function vista({T,plan={},rand=Math.random,palette={},aspect=1.6}){
  if(typeof document==='undefined')return null;
  const canvas=document.createElement('canvas');
  const viewRatio=Number.isFinite(aspect)?Math.max(.4,Math.min(3,aspect)):1.6;
  const horizonY=Number.isFinite(plan.horizon)?Math.max(.14,Math.min(.85,plan.horizon)):.7;
  const skyScale=horizonY/.78,ratio=viewRatio/skyScale;
  canvas.width=1536;canvas.height=Math.round(1536/viewRatio);
  const ctx=canvas.getContext('2d');if(!ctx)return null;
  const w=canvas.width,h=canvas.height;
  ctx.scale(w,h);
  const night=plan.light==='night',warm=plan.light==='dawn'||plan.light==='dusk';
  const scenery=plan.scenery??'canopy';
  const choices={
    ridge:night?['#142238','#34495f','#7b92a4','#233c50']:warm?['#6e647e','#dfaa95','#f7dfb4','#6c6377']:['#658fae','#aec8d6','#e1e3d8','#7a92a0'],
    lagoon:night?['#062832','#0c5d6c','#327c81','#124a5a']:['#167c96','#50aeb0','#a7cfb9','#286a83'],
    canopy:night?['#101e30','#26465b','#608a87','#1b3e4a']:warm?['#8a717e','#d8b48c','#efe1af','#4d786d']:['#6d9f9c','#b0c9a6','#e3dfb7','#497e71'],
    interior:night?['#162b42','#34536a','#8d9c92','#203745']:warm?['#706668','#b99b87','#f4d1a4','#655f66']:['#839c9a','#bdc3a7','#f2dec0','#687e7b'],
    clouds:night?['#18233f','#4b5b7c','#b9afbd','#3f5274']:warm?['#7c789a','#c8a9b2','#ffe2bd','#978aab']:['#609bbd','#b0cfdb','#f2ecda','#84b0c8'],
    coast:night?['#16233e','#364969','#9397a6','#273e5b']:warm?['#7e6c8c','#dbaaa0','#f4d7b6','#677992']:['#6b9fac','#b7c9c1','#e7debd','#5b889b'],
    dunes:night?['#222946','#65617a','#b5a3a1','#69596c']:warm?['#9f7c8a','#e1ac91','#ffdcaa','#a57571']:['#85a6b5','#d0c7ab','#f5dfb2','#b48a78'],
    cosmos:['#080e28','#222947','#646181','#292d51']
  };
  const colors=choices[scenery]??choices.canopy;
  let [zenith,horizon,haze,remote]=colors;
  function color(n,fallback){return typeof n==='number'?'#'+(n>>>0).toString(16).padStart(6,'0').slice(-6):fallback;}
  function alpha(hex,a){let v=parseInt(hex.slice(1),16);return 'rgba('+[(v>>16)&255,(v>>8)&255,v&255,a].join(',')+')';}
  function blend(a,b,t){const av=parseInt(a.slice(1),16),bv=parseInt(b.slice(1),16);let n=0;for(const shift of [16,8,0])n|=Math.round(((av>>shift)&255)*(1-t)+((bv>>shift)&255)*t)<<shift;return '#'+(n>>>0).toString(16).padStart(6,'0');}
  remote=blend(remote,color(palette.ink,remote),.3);
  horizon=blend(horizon,color(palette.mid,horizon),.12);
  function gradient(top,bottom,y0=0,y1=1){const g=ctx.createLinearGradient(0,y0,0,y1);g.addColorStop(0,top);g.addColorStop(1,bottom);return g;}
  function ellipse(x,y,rx,ry,fill){ctx.fillStyle=fill;ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fill();}
  function glow(x,y,r,fill,a=.2){const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,alpha(fill,a));g.addColorStop(.4,alpha(fill,a*.4));g.addColorStop(1,alpha(fill,0));ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);}
  function line(points,fill,width=.001){ctx.strokeStyle=fill;ctx.lineWidth=width;ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();}
  const proposedFocus=Number.isFinite(plan.vistaFocus)?plan.vistaFocus:.82;
  const focus=Math.max(.13,Math.min(.87,proposedFocus));
  ctx.fillStyle=gradient(zenith,remote,0,horizonY);ctx.fillRect(0,0,1,1);
  // Fit the entire distant composition above the actual projected ground edge.
  ctx.scale(1,skyScale);
  ctx.fillStyle=gradient(zenith,horizon,0,.7);ctx.fillRect(0,0,1,1);
  // A broad luminous field makes the focal source belong to the atmosphere.
  glow(focus,.24,.43,night?'#afc5e5':haze,night?.14:.55);
  if(!['lagoon','interior'].includes(scenery)){
    if(night||scenery==='cosmos'){
      for(let i=0;i<(scenery==='cosmos'?165:70);i++){
        const x=rand(),y=rand()*.58,r=.00035+rand()*.0007;
        ellipse(x,y,r,r*ratio,alpha('#dce5f5',.18+rand()*.57));
      }
    }
    if(scenery!=='cosmos'){
      const rad=night?.024:warm?.036:.023;
      glow(focus,.23,rad*4,night?'#b8d0ea':'#ffe4ac',night?.15:.3);
      ellipse(focus,.23,rad,rad*ratio,night?'#e3dfc6':'#ffedc3');
      if(night){ellipse(focus+.011,.215,rad*.87,rad*.87*ratio,blend(zenith,horizon,.3));}
    }
  }
  function cloudBand(y,span,opacity){
    const x=rand(),rx=.13+rand()*.17;
    for(let j=0;j<5;j++){
      const px=x+(j-2)*rx*.37,py=y+Math.sin(j*1.7)*.008;
      glow(px,py,rx*.53,haze,opacity*.38);
      ellipse(px,py,rx*(.42+rand()*.18),span*(.5+rand()*.5),alpha(haze,opacity));
    }
  }
  if(!['lagoon','interior','cosmos'].includes(scenery)){
    for(let i=0;i<8;i++)cloudBand(.075+rand()*.30,.002+rand()*.006,night?.06:.13);
  }
  function hills(y,amplitude,tint,roughness=1){
    // Independent smooth noise octaves avoid a repeating sawtooth mountain wall.
    const octaves=[3,8,19,43].map(n=>Array.from({length:n+3},()=>rand()));
    function noise(x,octave){const a=octaves[octave],q=x*(a.length-3),i=Math.floor(q),t=q-i,u=t*t*(3-2*t);return a[i]*(1-u)+a[i+1]*u;}
    const points=[];
    for(let i=0;i<=160;i++){
      const x=i/160,profile=.16+.48*noise(x,0)+.25*noise(x,1)+roughness*.10*noise(x,2)+roughness*.04*noise(x,3);
      points.push([x,y-amplitude*profile]);
    }
    ctx.beginPath();ctx.moveTo(0,1);for(const p of points)ctx.lineTo(...p);ctx.lineTo(1,1);ctx.closePath();
    ctx.save();ctx.clip();ctx.fillStyle=gradient(blend(tint,haze,.07),blend(tint,remote,.24),y-amplitude,y+.13);ctx.fillRect(0,0,1,1);
    // Broad translucent slopes shade a mass without tessellating it into triangles.
    for(let j=6;j<points.length-9;j+=9+Math.floor(rand()*7)){
      const [x,yy]=points[j],reach=.026+rand()*.045;
      ctx.fillStyle=gradient(alpha(haze,.045),alpha(haze,0),yy,yy+.15);
      ctx.beginPath();ctx.moveTo(x,yy-.003);ctx.bezierCurveTo(x+reach*.2,yy+.025,x+reach*.2,yy+.09,x+reach,yy+.17);ctx.lineTo(x-reach*.2,yy+.22);ctx.quadraticCurveTo(x+reach*.1,yy+.06,x,yy-.003);ctx.fill();
      ctx.fillStyle=gradient(alpha(remote,.06),alpha(remote,0),yy,yy+.16);
      ctx.beginPath();ctx.moveTo(x,yy);ctx.bezierCurveTo(x-reach*.1,yy+.04,x-reach*.8,yy+.1,x-reach,yy+.17);ctx.lineTo(x,yy+.21);ctx.closePath();ctx.fill();
    }
    ctx.restore();
    const fog=ctx.createLinearGradient(0,y-amplitude*.1,0,y+.075);fog.addColorStop(0,alpha(haze,0));fog.addColorStop(.5,alpha(haze,.055));fog.addColorStop(1,alpha(haze,0));ctx.fillStyle=fog;ctx.fillRect(0,y-amplitude*.1,1,amplitude*.1+.075);
    return points;
  }
  if(scenery==='ridge'){
    for(let i=0;i<5;i++){
      const y=.43+i*.078,a=.20+i*.013,tint=blend(haze,remote,.35+i*.15);
      const points=hills(y,a,tint,1.6);
      if(plan.climate==='frost'&&i<3){
        ctx.beginPath();for(let j=0;j<points.length;j++)j?ctx.lineTo(...points[j]):ctx.moveTo(...points[j]);
        for(let j=points.length-1;j>=0;j--){const [x,yy]=points[j];ctx.lineTo(x,yy+.003+Math.max(0,.46-yy)*.055*(.6+rand()*.4));}
        ctx.closePath();ctx.fillStyle=alpha(haze,.21-i*.04);ctx.fill();
      }
    }
  }else if(scenery==='dunes'){
    for(let i=0;i<6;i++){
      const pts=hills(.46+i*.078,.046+i*.007,blend(haze,remote,.12+i*.14),.05);
      line(pts,alpha(haze,.2),.0013);
    }
    for(let i=0;i<25;i++){const y=.64+i*.01;line([[0,y],[.25,y-.009],[.6,y+.007],[1,y-.01]],alpha(haze,.05),.0005);}
  }else if(scenery==='canopy'){
    for(let l=0;l<5;l++){
      const base=.43+l*.075,tint=blend(haze,remote,.42+l*.135);
      hills(base,.045,tint,.6);
      // Overlapping crowns are ragged, branching contours with unequal gaps.
      for(let j=0;j<18;j++){
        const x=(j+rand()*.9)/18,size=.016+rand()*.026,top=base-.05-rand()*.10;
        const trunk=base+.07,lean=(rand()-.5)*.018;
        line([[x, trunk],[x+lean,top+.025]],blend(tint,remote,.35),.0015+l*.0003);
        for(let k=0;k<4;k++){
          const bx=x+lean+(k%2?1:-1)*size*.7,by=top+k*.014;
          line([[x+lean,by+.024],[bx,by]],tint,.0013);
          ctx.beginPath();
          for(let n=0;n<27;n++){
            const a=n/26*Math.PI*2,r=1+(rand()-.5)*.44;
            const px=bx+Math.cos(a)*size*r,py=by+Math.sin(a)*size*.65*ratio*r;
            n?ctx.lineTo(px,py):ctx.moveTo(px,py);
          }
          ctx.closePath();ctx.fillStyle=gradient(blend(tint,haze,.055),blend(tint,remote,.16),by-size,by+size);ctx.fill();
        }
      }
      const mist=ctx.createLinearGradient(0,base+.005,0,base+.065);mist.addColorStop(0,alpha(haze,0));mist.addColorStop(.5,alpha(haze,.10));mist.addColorStop(1,alpha(haze,0));ctx.fillStyle=mist;ctx.fillRect(0,base,1,.07);
    }
    for(let i=0;i<4;i++){
      const x=focus+(i-2)*.07;
      ctx.fillStyle=gradient(alpha(haze,.07),alpha(haze,0),.15,.85);ctx.beginPath();ctx.moveTo(x,.12);ctx.lineTo(x+.012,.12);ctx.lineTo(x+.13,.85);ctx.lineTo(x+.035,.85);ctx.closePath();ctx.fill();
    }
  }else if(scenery==='coast'){
    ctx.fillStyle=gradient(horizon,remote,.46,1);ctx.fillRect(0,.46,1,.54);
    hills(.51,.07,blend(haze,remote,.32),.4);hills(.61,.08,blend(haze,remote,.58),.6);
    for(let i=0;i<100;i++){
      const y=.47+rand()*.5,x=rand(),d=.002+Math.pow(y-.44,2)*.09;
      line([[x,y],[x+d,y]],alpha(haze,.05+rand()*.14),.0006+(.001*(y-.44)));
    }
    // Reflection narrows at the horizon, interrupted by the water surface.
    for(let i=0;i<65;i++){
      const y=.47+i*.007,width=.009+(y-.47)*.17,x=focus+(rand()-.5)*width;
      line([[x-width*.25,y],[x+width*.25,y]],alpha(haze,.08+rand()*.1),.001);
    }
  }else if(scenery==='clouds'){
    for(let l=0;l<5;l++){
      const y=.37+l*.105,tint=blend(haze,remote,.12+l*.16);
      let x=-.08;
      ctx.beginPath();ctx.moveTo(x,.96);ctx.lineTo(x,y);
      while(x<1.1){
        const width=.04+rand()*.09,peak=y-(.012+rand()*.07);
        ctx.bezierCurveTo(x+width*.12,y-.012,x+width*.16,peak,x+width*.43,peak);
        ctx.bezierCurveTo(x+width*.7,peak,x+width*.67,y-.015,x+width,y-.004);
        x+=width;
      }
      ctx.lineTo(1.1,1);ctx.lineTo(-.1,1);ctx.closePath();
      ctx.fillStyle=gradient(blend(tint,haze,.25),tint,y-.08,y+.1);ctx.fill();
      // A shadow shelf and wind-stretched vapor replace uniform circles.
      for(let j=0;j<7;j++){
        const cx=rand(),cy=y+.018+rand()*.055;
        line([[cx,cy],[cx+.025+rand()*.07,cy-.003]],alpha(remote,.05+l*.018),.003);
      }
    }
  }else if(scenery==='lagoon'){
    // Refracted light and receding kelp columns give open water a volume.
    ctx.fillStyle=gradient(alpha(haze,.4),alpha(zenith,0),0,.25);ctx.fillRect(0,0,1,.25);
    for(let i=0;i<6;i++){
      const x=focus+(i-2.5)*.068,spread=.016+rand()*.022;
      const beam=gradient(alpha(haze,.2+rand()*.12),alpha(haze,0),0,.91);
      ctx.fillStyle=beam;ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+.016,0);ctx.lineTo(x+spread+.19,.94);ctx.lineTo(x-spread+.045,.94);ctx.closePath();ctx.fill();
    }
    for(let layer=0;layer<4;layer++){
      const base=.55+layer*.075,tint=blend(haze,remote,.52+layer*.12);
      hills(base,.10,tint,.6);
      for(let k=0;k<8;k++){
        const x=(k+rand()*.8)/8,top=base-.1-rand()*.23,bend=(rand()-.5)*.06;
        ctx.strokeStyle=tint;ctx.lineWidth=.0016+layer*.0004;ctx.beginPath();ctx.moveTo(x,base+.03);ctx.bezierCurveTo(x-.015,base-.08,x+bend,top+.08,x+bend*.7,top);ctx.stroke();
        for(let leaf=0;leaf<6;leaf++){
          const yy=base-.015-leaf*(base-top)/6,lx=x+bend*(leaf/7),side=leaf%2?1:-1,len=.012+rand()*.015;
          ctx.fillStyle=blend(tint,haze,.025);ctx.beginPath();ctx.moveTo(lx,yy);ctx.bezierCurveTo(lx+side*len*.5,yy-.028,lx+side*len,yy-.022,lx+side*len,yy-.045);ctx.quadraticCurveTo(lx+side*len*.2,yy-.023,lx,yy);ctx.fill();
        }
      }
    }
    for(let i=0;i<38;i++){
      const t=i/37,x=.12+t*.76+(rand()-.5)*.025,y=.34+.06*Math.sin(t*6)+(rand()-.5)*.048,size=.002+rand()*.002;
      const tint=blend(remote,haze,.15+rand()*.2);
      ellipse(x,y,size*1.8,size*.48,tint);ctx.fillStyle=tint;ctx.beginPath();ctx.moveTo(x-size,y);ctx.lineTo(x-size*2.4,y-size*.8);ctx.lineTo(x-size*2.4,y+size*.8);ctx.fill();
    }
    for(let i=0;i<70;i++){
      const x=rand(),y=rand()*.82,r=.0005+rand()*.0011;
      if(i%4){ellipse(x,y,r,r*ratio,alpha(haze,.09+rand()*.2));}
      else {ctx.strokeStyle=alpha(haze,.15);ctx.lineWidth=.0004;ctx.beginPath();ctx.ellipse(x,y,r*1.8,r*ratio*1.8,0,0,Math.PI*2);ctx.stroke();}
    }
  }else if(scenery==='cosmos'){
    // Unequal luminous clouds and dark dust form one directional nebula.
    for(let i=0;i<34;i++){
      const t=i/33,x=.03+t*.95,y=.27+.12*Math.sin(t*5.4)+(rand()-.5)*.05;
      glow(x,y,.055+rand()*.08,blend('#729fba','#b18bba',t),.12+rand()*.10);
      if(i%3===0)glow(x+.018,y+.035,.03+rand()*.025,'#111a36',.3);
    }
    const px=focus,py=.26,r=.075;
    glow(px,py,.17,'#9fc5e2',.28);
    const g=ctx.createRadialGradient(px-r*.4,py-r*.3,.001,px,py,r*1.25);g.addColorStop(0,'#d2d4dd');g.addColorStop(.3,'#9aa7c2');g.addColorStop(.65,'#5a6c99');g.addColorStop(1,'#192847');ellipse(px,py,r,r*ratio,g);
    ctx.save();ctx.translate(px,py);ctx.rotate(-.22);ctx.strokeStyle=alpha('#dbcfb4',.45);ctx.lineWidth=.003;ctx.beginPath();ctx.ellipse(0,0,r*1.8,r*.31,0,0,Math.PI*2);ctx.stroke();ctx.restore();
    hills(.69,.09,blend(zenith,remote,.4),1.2);
  }else if(scenery==='interior'){
    const wood=blend(remote,'#755847',.55),frame=blend(zenith,'#3a302e',.52),edge=blend(haze,'#d3ac72',.58);
    ctx.fillStyle=gradient(blend(zenith,wood,.4),wood,0,.9);ctx.fillRect(0,0,1,1);
    function arch(x,top,width,bottom){ctx.beginPath();ctx.moveTo(x-width,bottom);ctx.lineTo(x-width,top+width*.8);ctx.bezierCurveTo(x-width,top-width*.18,x+width,top-width*.18,x+width,top+width*.8);ctx.lineTo(x+width,bottom);ctx.closePath();}
    function windowBay(x,top,width,bottom){
      ctx.save();arch(x,top,width,bottom);ctx.clip();
      ctx.fillStyle=gradient(night?'#163651':'#5d9fa9',night?'#5d788a':'#e7d6aa',top,bottom);ctx.fillRect(x-width,top-.02,width*2,bottom-top+.03);
      for(let layer=0;layer<3;layer++){
        const yy=bottom-.10+layer*.045,tint=night?blend('#577386','#223d4b',layer/3):blend('#9bb5ac','#426f73',layer/3);
        ctx.beginPath();ctx.moveTo(x-width,bottom);for(let k=0;k<=12;k++){const xx=x-width+k*width/6;ctx.lineTo(xx,yy-.03*Math.sin(k*.8+layer)-rand()*.014);}ctx.lineTo(x+width,bottom);ctx.closePath();ctx.fillStyle=tint;ctx.fill();
        if(night)for(let k=0;k<7;k++){ctx.fillStyle=alpha('#ffd7a0',.3+rand()*.4);ctx.fillRect(x-width+rand()*width*2,yy+.01+rand()*.05,.0015,.003);}
      }
      ctx.restore();
      arch(x,top,width,bottom);ctx.strokeStyle=frame;ctx.lineWidth=.014;ctx.stroke();arch(x,top-.009,width+.01,bottom+.008);ctx.strokeStyle=alpha(edge,.4);ctx.lineWidth=.002;ctx.stroke();
      for(const offset of [-.5,0,.5])line([[x+width*offset,top+width*.7],[x+width*offset,bottom]],frame,.003);
      line([[x-width,top+width*.85],[x+width,top+width*.85]],frame,.005);line([[x-width,bottom-.10],[x+width,bottom-.10]],frame,.005);
      ctx.strokeStyle=frame;ctx.lineWidth=.002;ctx.beginPath();ctx.ellipse(x,top+width*.66,width*.28,width*.24,0,0,Math.PI*2);ctx.stroke();
      ctx.fillStyle=gradient(alpha('#ffe5b2',night?.06:.15),alpha('#ffe5b2',0),top+.15,.95);ctx.beginPath();ctx.moveTo(x-width,top+.17);ctx.lineTo(x+width,top+.17);ctx.lineTo(x+width*.6+.20,.96);ctx.lineTo(x-width*.3,.96);ctx.closePath();ctx.fill();
      ctx.fillStyle=frame;ctx.fillRect(x-width-.019,bottom,width*2+.038,.009);ctx.fillStyle=alpha(edge,.3);ctx.fillRect(x-width-.019,bottom,width*2+.038,.002);
    }
    // A large off-center bay, a narrow companion and opaque wall give a room depth.
    const largeX=focus>.5?.69:.32;
    windowBay(largeX,.12,.14,.70);windowBay(largeX>.5?.22:.80,.22,.065,.65);
    // Curved roof ribs meet the supporting pilasters above the windows.
    for(let i=0;i<4;i++){
      const inset=i*.052;
      ctx.beginPath();ctx.moveTo(-.08+inset,.65);ctx.bezierCurveTo(.04+inset,-.18,.86-inset,-.18,1.08-inset,.65);ctx.strokeStyle=alpha(frame,.4);ctx.lineWidth=.012;ctx.stroke();ctx.strokeStyle=alpha(edge,.15);ctx.lineWidth=.002;ctx.stroke();
    }
    line([[0,.59],[1,.59]],alpha(edge,.13),.005);
    // Suspended lamps and cables follow unequal heights, with warm local halos.
    for(const [i,x] of [.10,.45,.91].entries()){
      const y=.20+(i%2)*.12;
      line([[x,0],[x,y]],frame,.0015);glow(x,y,.09,'#ffd197',night?.35:.15);
      ctx.fillStyle=edge;ctx.beginPath();ctx.moveTo(x-.018,y+.008);ctx.lineTo(x-.007,y-.006);ctx.lineTo(x+.007,y-.006);ctx.lineTo(x+.018,y+.008);ctx.closePath();ctx.fill();ellipse(x,y+.01,.009,.005,night?'#ffe6af':'#f3d7a4');
    }
    for(let i=0;i<35;i++)ellipse(rand(),.18+rand()*.5,.00045,.0007,alpha(haze,.10+rand()*.12));
  }
  if(scenery==='ridge'){
    const base=.74;
    for(let i=0;i<35;i++){
      const x=rand(),height=.018+rand()*.045;
      ctx.fillStyle=alpha(remote,.55);ctx.beginPath();ctx.moveTo(x-.006,base);ctx.lineTo(x,base-height);ctx.lineTo(x+.007,base);ctx.closePath();ctx.fill();
    }
  }
  // Tiny inhabited places give distance a scale and imply a world beyond the board.
  // Their building grammar follows the site, while nature retains an unbuilt skyline.
  if(plan.structure!=='none'&&['ridge','dunes','coast','clouds','cosmos'].includes(scenery)){
    const groups=scenery==='cosmos'?2:3;
    for(let group=0;group<groups;group++){
      const gx=.08+group*.36+(rand()-.5)*.16,gy=.52+rand()*.15;
      const far=group%2===0,tint=blend(remote,haze,far?.35:.15),unit=(far?.004:.007)*(scenery==='clouds'?.8:1);
      const count=3+Math.floor(rand()*5);let cx=gx;
      const basePts=[[gx-.025,gy+.055]];
      for(let house=0;house<count;house++){
        const width=unit*(1.4+rand()*1.6),height=unit*(2+rand()*4),baseY=gy+(rand()-.5)*.015;
        ctx.fillStyle=tint;ctx.fillRect(cx-width/2,baseY-height,width,height);
        if(plan.structure==='dome'){
          ctx.beginPath();ctx.moveTo(cx-width*.55,baseY-height);ctx.bezierCurveTo(cx-width*.6,baseY-height-width,cx+width*.6,baseY-height-width,cx+width*.55,baseY-height);ctx.closePath();ctx.fill();
        }else if(plan.structure==='spire'||scenery==='cosmos'){
          ctx.fillRect(cx-width*.7,baseY-height,width*1.4,unit*.5);line([[cx,baseY-height],[cx,baseY-height-unit*(2+rand()*3)]],tint,.0007);
        }else if(plan.structure==='vault'){
          ctx.fillRect(cx-width*.7,baseY-height,width*1.4,unit*.6);ctx.fillStyle=blend(tint,remote,.45);ctx.fillRect(cx-width*.14,baseY-height*.7,width*.28,height*.7);
        }else{
          ctx.beginPath();ctx.moveTo(cx-width*.7,baseY-height);ctx.lineTo(cx-width*.1,baseY-height-unit*1.4);ctx.lineTo(cx+width*.7,baseY-height);ctx.closePath();ctx.fill();
        }
        const warmth=night?'#f4c985':warm?'#f8d59a':haze;
        if(night||warm){
          glow(cx,baseY-height*.45,unit*2.5,warmth,night?.17:.06);
          for(let k=0;k<2;k++){ctx.fillStyle=alpha(warmth,.25+rand()*.4);ctx.fillRect(cx-width*.25+k*width*.4,baseY-height*.55,unit*.3,unit*.55);}
        }
        basePts.push([cx,baseY+.003]);cx+=width*(.9+rand()*.6);
      }
      basePts.push([cx+.03,gy+.06]);ctx.beginPath();ctx.moveTo(...basePts[0]);for(const p of basePts.slice(1))ctx.lineTo(...p);ctx.lineTo(cx+.03,gy+.12);ctx.lineTo(gx-.025,gy+.12);ctx.closePath();ctx.fillStyle=gradient(tint,alpha(remote,0),gy,gy+.12);ctx.fill();
      // A trail or quay disappears into haze rather than ending at each building.
      ctx.strokeStyle=alpha(haze,.07);ctx.lineWidth=.0012;ctx.beginPath();ctx.moveTo(gx-.04,gy+.02);ctx.bezierCurveTo(gx,gy+.045,cx-.02,gy+.015,cx+.05,gy+.07);ctx.stroke();
    }
  }
  // Distant man-made silhouettes share a construction language with the 3D landmark.
  if(plan.structure&&plan.structure!=='none'&&!['interior','lagoon'].includes(scenery)){
    const tint=blend(remote,haze,.19),glowColor=color(palette.glow,'#f5c78d');
    for(let i=0;i<3;i++){
      const base=.56+rand()*.14;
      const x=.12+i*.32+(rand()-.5)*.21,width=.011+rand()*.018,height=.018+rand()*.07;
      ctx.fillStyle=tint;
      if(plan.structure==='spire'){
        line([[x-width*.5,base],[x-width*.2,base-height*1.35]],tint,.002);line([[x+width*.5,base],[x+width*.2,base-height*1.35]],tint,.002);
        for(let j=1;j<=4;j++){const yy=base-j*height*.27;ctx.fillRect(x-width*.65,yy,width*1.3,.002);line([[x-width*.5,yy],[x+width*.5,yy-height*.26]],tint,.001);}
        line([[x,base-height*1.35],[x,base-height*1.75]],tint,.001);ellipse(x,base-height*1.45,width*.6,.003,tint);
      }else if(plan.structure==='dome'){
        ctx.fillRect(x-width,base-height*.45,width*2,height*.45);
        ctx.beginPath();ctx.moveTo(x-width,base-height*.45);ctx.bezierCurveTo(x-width,base-height*1.2,x+width,base-height*1.2,x+width,base-height*.45);ctx.closePath();ctx.fill();
        line([[x-width*1.4,base-height*.45],[x+width*1.4,base-height*.45]],tint,.002);
        ctx.fillStyle=alpha(haze,.25);for(let j=0;j<3;j++)ctx.fillRect(x-width*.7+j*width*.55,base-height*.35,width*.2,height*.22);ctx.fillStyle=tint;line([[x,base-height*1.04],[x,base-height*1.3]],tint,.001);
      }else if(plan.structure==='vault'){
        ctx.strokeStyle=tint;ctx.lineWidth=.007;ctx.beginPath();ctx.moveTo(x-width,base);ctx.lineTo(x-width,base-height*.6);ctx.quadraticCurveTo(x,base-height*1.7,x+width,base-height*.6);ctx.lineTo(x+width,base);ctx.stroke();
      }else{
        ctx.fillRect(x-width,base-height,width*2,height);ctx.beginPath();ctx.moveTo(x-width*1.2,base-height);ctx.lineTo(x-width*.1,base-height*1.4);ctx.lineTo(x+width*1.2,base-height);ctx.fill();
      }
      // Land covers the foundations and descends into the nearer terrain.
      ctx.fillStyle=gradient(tint,blend(remote,haze,.05),base-.005,base+.15);ctx.beginPath();ctx.moveTo(x-width*2.6,base+.09);ctx.lineTo(x-width*1.4,base-.002);ctx.lineTo(x-width*.4,base+.003);ctx.lineTo(x+width*.8,base-.004);ctx.lineTo(x+width*2,base+.07);ctx.lineTo(x+width*3,base+.16);ctx.lineTo(x-width*3,base+.16);ctx.closePath();ctx.fill();
      for(let k=0;k<4;k++){ctx.fillStyle=alpha(tint,.8);ctx.fillRect(x-width*1.5+rand()*width*3,base-.008+rand()*.02,.003+rand()*.005,.006+rand()*.01);}
      if(night){ctx.fillStyle=alpha(glowColor,.4);ctx.fillRect(x-width*.12,base-height*.45,.0017,.003);}
    }
  }
  if(scenery==='canopy'&&(night||warm))for(let i=0;i<24;i++){
    const x=rand(),y=.35+rand()*.40,r=.0007+rand()*.0007;
    glow(x,y,r*10,'#d8e6a2',.13);ellipse(x,y,r,r*ratio,alpha('#e5edb7',.22+rand()*.25));
  }
  // Final glaze reduces distant contrast so the interactive sculpture remains primary.
  const veil=ctx.createLinearGradient(0,.35,0,.88);veil.addColorStop(0,alpha(haze,0));veil.addColorStop(.45,alpha(haze,.015));veil.addColorStop(1,alpha(remote,.08));ctx.fillStyle=veil;ctx.fillRect(0,.35,1,.65);
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearFilter;texture.generateMipmaps=false;
  texture.name='procedural-vista.'+scenery;
  texture.userData={scenery,light:plan.light??'noon',aspect:viewRatio,horizon:horizonY,source:'runtime-code'};
  return texture;
}
