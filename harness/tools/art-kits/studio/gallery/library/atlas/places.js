// Local building blocks. Geometry only, with seeded variation at each site.
export function design(a){
  const {cfg,ink,anime,night,put,box,ball,rod,line,surface,part,move,lamp,C,R,rand,pick,pi,tau,stone,bright,glass}=a;
  const id=cfg.id,wood=0x5e3023,tile=0x273440,gold=0xbc8546,red=0xad3023,white=0xe3dbcb,snow=0xf5fbff;
  let water=null;
  const pebble=(x,y,z,r,h,c=0x616165)=>put('rock',x,y,z,r,h,r*.85,C(c,R(.61,1.17)),[0,rand()*6,0],stone);
  function bank(x,z,w,d,y,c,n=32){
    ball(x,-.08,z,w,y,d,c,undefined,stone);
    for(let j=0;j<n;j++){
      const b=R(0,tau),r=R(.15,.84);
      const height=r*R(.55,1.35);
      const path=id==='lodge'&&Math.abs(Math.cos(b)*w)<1.21;
      pebble(x+Math.cos(b)*w*.96,path?-1:.04,z+Math.sin(b)*d*.96,r,height,0x505664);
    }
  }
  function ground(c,y=0){box(0,y-.21,-1,30,.42,26,c,undefined,stone);}
  function pine(x,y,z,h,icy=false){
    const base=pick([0x1c3931,0x294e44,0x25373a]);
    rod(x,y+h*.42,z,h*.031,h*.87,wood);
    for(let j=0;j<7;j++){
      const r=h*(.186-j*.021),v=y+h*(.28+j*.105);
      put('cone',x,v,z,r,h*.32,r,C(base,.84+j*.061),[0,j,0]);
      if(icy)put('cone',x,v+.039*h,z,r*.94,h*.292,r*.94,C(snow,.81+j*.027),[0,j,0]);
      for(let k=0;k<17;k++){
        const t=k*.369+j*.57;
        const b=r*(.78+.38*Math.sin(t*31+j*57));
        const a=v-h*(.11+.038*Math.cos(t*11));
        put('leaf',x+b*.83*Math.cos(t),a,z+b*.83*Math.sin(t),b*.63,h*.038,b*.235,base,[0,-t,-.35]);
        if(icy)put('leaf',x+b*.83*Math.cos(t),a+h*.024,z+b*.83*Math.sin(t),b*.58,h*.029,b*.217,0xeaf0fb,[0,-t,-.35]);
        put('leaf',x+r*.65*Math.cos(t),v-h*.076,z+r*.65*Math.sin(t),r*.59,h*.037,r*.27,icy&&k%3?0xcadbe3:base,[0,-t,-.27]);
      }
    }
  }
  function tree(x,y,z,h,palette,spread=.46){
    const trunk=ink?0x161c1b:0x423029;
    const mid=[x+h*.08,y+h*.42,z];
    line([x,y-.18,z],mid,h*.073,trunk,'stem',stone);
    for(let k=0;k<11;k++){
      const t=k*2.4,r=h*spread*R(.4,1),xx=x+r*Math.cos(t),yy=y+h*R(.56,1.02),zz=z+r*Math.sin(t);
      const fork=[(xx+x)*.5,y+h*R(.39,.69),(zz+z)*.5];
      line(mid,fork,h*.032,trunk,'stem');line(fork,[xx,yy,zz],h*.021,trunk,'stem');
      for(let j=0;j<3;j++){
        const b=t+j*2.1,cx=xx+h*.132*Math.cos(b),cz=zz+h*.12*Math.sin(b),cy=yy+h*R(-.06,.14);
        line([xx,yy,zz],[cx,cy,cz],h*.01,trunk,'stem');
        const s=R(.095,.193)*h,col=pick(palette);
        if(!ink)put('rock',cx,cy,cz,s*.86,s*.46,s*.79,C(col,.75),[0,b,0]);
        for(let l=0;l<(ink?108:57);l++){
          const angle=rand()*tau,f=Math.sqrt(rand()),q=s*R(.073,.26);
          put('leaf',cx+Math.cos(angle)*s*f,cy+R(-.34,.52)*s,cz+s*f*Math.sin(angle),q,q*.34,q*.68,C(l%3?col:pick(palette),R(.52,1.51)),[R(-1,1),angle,R(-1,1)]);
        }
      }
    }
  }
  const green=[0x315539,0x74973a,0x50662b,0x42663a],maple=[0x9c2611,0xc3400e,0xff8a14,0xc76016],sakura=[0xff95b5,0xfcbcc7,0xffd2d3,0xe07695];
  function ridge(alpine=false){
    part('far');
    const field=Float32Array.from({length:65536},rand);
    function noise(x,z){
      const i=Math.floor(x),j=Math.floor(z),u=x-i,v=z-j;
      const at=(m,n)=>field[(m&255)+256*(n&255)];
      return ((1-u)*at(i,j)+u*at(i+1,j))*(1-v)+((1-u)*at(i,j+1)+u*at(i+1,j+1))*v;
    }
    for(let k=0;k<3;k++){
      const N=alpine?470:222,M=alpine?66:25,pts=[],idx=[],colors=[],d=[55,35,20][k];
      const offset=R(-.19,.19);
      for(let i=0;i<=N;i++)for(let j=0;j<=M;j++){
        const u=i/N*2-1,v=j/M-.5,x=u*d*2,z=-d+v*d*.51;
        let f=0;
        for(let s=1;s<=128;s*=2)f+=(noise(7*u*s+k*3,v*s*1.83)-.49)/s**.79;
        let h=(alpine?.206:.127)+f*(alpine?.349:.24)+.174*Math.exp(-34*(u-offset)**2);
        if(k===2)h*=.56;
        const ht=d*(h-v*v*1.56)-.61;
        pts.push(x,ht,z);
        const p=i*(M+1)+j;
        if(i*j)idx.push(p-M-2,p-M-1,p,p-M-2,p,p-1);
        const slope=j?Math.abs(ht-pts[(p-1)*3+1])/(d*.51/M):0;
        const icy=alpine&&ht/d+.068*rand()-.036*slope>.145;
        const c=icy?C(0xd9e6fb,R(.78,1.37)):C(alpine?0x40506a:k===2?0x1d3930:0x384c62,R(.49,1.15));
        colors.push(...c.toArray());
      }
      surface(pts,idx,0xffffff,colors);
    }
    part('setting');
  }
  function glowWindow(x,y,z,w,h,c=0xffae52){
    box(x,y,z,w,h,.052,C(c,night?2.1:1.43),undefined,bright);
    for(const j of [-1,0,1])box(x+j*w*.5,y,z+.046,.046,h+.075,.06,wood);
    for(const j of [-1,0,1])box(x,y+h*j*.5,z+.047,w+.06,.041,.056,wood);
  }
  function hut(x,y,z,s){
    const b=(X,Y,Z,W,H,D,c,r)=>box(x+X*s,y+Y*s,z+Z*s,W*s,H*s,D*s,c,r,stone);
    for(let j=0;j<16;j++){
      const w=j<9?5:5*(16-j)/7;
      b(0,.15+j*.281,0,w,.273,4,C(wood,R(.61,1.21)));
    }
    for(const sign of [-1,1]){
      b(1.46*sign,3.29,0,3.82,.25,5.36,tile,[0,0,-sign*.667]);
      b(1.46*sign,3.49,0,3.97,.22,5.47,snow,[0,0,-sign*.667]);
      for(let j=0;j<32;j++)ball(x+sign*3*s,y+2.26*s,z+(j-15.5)*s*.165,.15*s,.135*s,.162*s,snow);
      glowWindow(x+sign*1.52*s,y+1.38*s,z+2.045*s,1.04*s,1.09*s);
      for(const t of [-1,1])b(sign*1.52+t*.74,1.38,2.12,.28,1.16,.09,0x444c4e);
      for(const j of [-1,1])b(sign*2.28,1.03,j*2.07,.173,2.15,.17,wood);
    }
    b(0,1.04,2.05,1.14,2.06,.16,0x371b14);
    glowWindow(x,y+1.46*s,z+2.151*s,.68*s,.68*s);
    glowWindow(x,y+3.29*s,z+2.04*s,.72*s,.74*s);
    b(1.47,3.76,-.91,.54,2.27,.64,0x685858);b(1.47,4.93,-.91,.66,.18,.75,snow);
    lamp(x+.71*s,y+1.96*s,z+2.31*s,0xff9135,.12*s,4);
    for(let j=0;j<3;j++)b(0,.047-j*.152,2.38+j*.33,1.92,.21,.45,0xb4b9bb);
  }
  function roof(x,y,z,w,d,h,top,icy=false){
    for(const s of [-1,1])for(const side of [false,true]){
      const N=Math.ceil((side?d:w)*11),M=7,points=[],indices=[];
      const at=(u,v)=>{
        const a=u*((side?d:w)*(1-v)+(side?0:top*v));
        const b=s*(side?w-(w-top)*v:d*(1-v));
        const lift=Math.min(.72,w*.2)*u**4*(1-v)**2;
        return [x+(side?b:a),y+h*(.31*v+.69*v*v)+lift,z+(side?a:b)];
      };
      for(let i=0;i<=N;i++){
        const u=i*2/N-1;
        for(let j=0;j<=M;j++){
          const p=at(u,j/M),k=i*(M+1)+j;points.push(...p);
          if(i*j)indices.push(k-M-2,k-M-1,k,k-M-2,k,k-1);
          if(j)line(at(u,(j-1)/M),p,i===0||i===N?.082:.041,icy?snow:0x455158);
        }
        if(i){
          const p=at(u,0),q=at(u-2/N,0);
          line(p,q,.1,tile);p[1]-=.11;q[1]-=.11;line(p,q,.057,red);
          ball(p[0],p[1]+.1,p[2],.05,.05,.05,gold);
        }
      }
      surface(points,indices,icy?0xe8edff:tile);
      for(const sign of [-1,1]){
        const p=at(sign,0);
        for(let j=0;j<5;j++){
          const q=[p[0]+.046*(side?s:sign),p[1]+.03*j,p[2]+.046*(side?sign:s)];
          line(p,q,.085-.013*j,tile);p.splice(0,3,...q);
        }
      }
    }
    box(x,y+h+.045,z,top*2+.21,.19,.21,icy?snow:tile);
  }
  function lantern(x,y,z,r){
    lamp(x,y,z,0xff601b,r);
    for(const s of [-1,1])rod(x,y+s*r,z,.43*r,.23*r,wood);
    line([x,y-r,z],[x,y-r*2.12,z],r*.082,red);
    line([x,y+r,z],[x,y+r*2.82,z],.016,wood);
    for(let j=-3;j<=3;j++)rod(x,y+r*j*.26,z,r*Math.sqrt(1-(j*.23)**2)*1.03,.012,red);
  }
  function pavilion(x,y,z,w,h,icy=false){
    const d=w*.71;
    box(x,y+.14,z,2*w,.29,2*d,0x999086,undefined,stone);
    box(x,y+h*.5,z-.16*w,w*1.31,h,.76*w,red);
    for(let i=-4;i<=4;i++){
      const X=x+i*.14*w;
      glowWindow(X,y+h*.54,z+w*.229,w*.118,h*.53,0xffab4b);
      for(let j=-3;j<=3;j++)box(X,y+h*(.54+j*.065),z+w*.229+.065,w*.113,.018,.028,wood);
    }
    for(const s of [-1,1]){
      for(const j of [-1,-.34,.34,1]){
        const X=x+j*w*.85,Z=z+d*.84*s;
        rod(X,y+h/2,Z,w*.038,h,red);
        rod(X,y+.27,Z,w*.056,.22,0x726e63);
        for(let k=0;k<4;k++)box(X,y+h-.49+k*.114,Z,.25+.19*k,.109,.39,k%2?red:0x286068);
      }
      box(x,y+h-.092,z+d*.84*s,w*1.92,.25,.24,wood);
      box(x,y+h-.087,z+d*.84*s+.126,w*1.9,.041,.032,gold);
      lantern(x+s*w*.93,y+h-.64,z+d*.97,.19);
    }
    roof(x,y+h,z,w*1.2,d*1.31,w*.53,w*.43,icy);
  }
  function train(x,y,z,body,stripe){
    part('train');
    for(let k=-1;k<=1;k++){
      const xx=x+k*6.2;
      box(xx,y+1.25,z,6,1.91,1.82,body);box(xx,y+2.29,z,6.02,.18,1.91,tile);
      for(let i=-1;i<2;i++)box(xx+1.8*i,y+2.46,z,1.2,.19,1.3,0x88939b);
      box(xx,y+.71,z+.927,6,.41,.04,stripe);
      for(let i=-3;i<=3;i++){
        const X=xx+.84*i;
        box(X,y+1.52,z+.923,.735,.844,.039,0x23364b);
        box(X,y+1.52,z+.946,.653,.711,.017,night?0xffbd67:0x6595ae,undefined,bright);
        box(X,y+1.69,z+.97,.67,.035,.022,tile);
        if(Math.abs(i)===2)for(const s of [-1,1])box(X+s*.39,y+1.15,z+.95,.024,1.79,.04,tile);
      }
      for(const s of [-1,1]){
        box(xx+s*3,y+1.54,z,.043,.86,1.53,0x223849);
        for(const t of [-1,1])line([xx+2.07*s+.27*t,y+.28,z-.79],[xx+2.07*s+.27*t,y+.28,z+.79],.274,0x292e33);
      }
    }
    move('train',(parts,t)=>parts.forEach(m=>m.position.x=6.4*Math.sin(t*.225-1.9)));
    part('setting');
  }
  function wire(start,end,sag,c=0x222737){
    let p=start;
    for(let i=1;i<=21;i++){
      const u=i/21,q=start.map((v,k)=>v*(1-u)+end[k]*u-(k===1?4*sag*u*(1-u):0));
      line(p,q,.016,c);p=q;
    }
  }
  function peaks(){
    part('far');
    for(let j=0;j<34;j++){
      const x=R(-34,34),z=R(-36,-9),h=R(3,12)*(Math.abs(x)<6?.48:1),r=R(1.21,4);
      put('rock',x,-.1,z,r,h,r*.85,0x253435,[0,R(-1,1),R(-.15,.15)],stone);
      for(let l=0;l<8;l++)put('rock',x+Math.cos(l*2.4)*r*.57,-.2,z+Math.sin(l*2.4)*r*.46,r*.5,h*(.66+.4*Math.sin(l*7+x)),r*.53,0x354445,[0,l,.07],stone);
      for(let l=0;l<6;l++)pine(x+r*.3*Math.cos(l),h*.74,z+r*.49*Math.sin(l),.4+Math.abs(Math.sin(l))*1.2);
    }
    part('setting');
  }
  function coast(){
    water=0x12667d;
    part('far');
    for(let i=0;i<20;i++)put('rock',R(-39,39),-2,R(-45,-26),R(4,12),R(2.6,7),5,0x385e6f);
    part('setting');
  }
  // Set pieces
  if(id==='lodge'){
    ridge(true);water=0x183947;bank(-.6,-2,8,6,.92,snow);
    part('chalet');hut(-1,.71,-.48,1.08);
    for(let i=0;i<5;i++){
      const x=-3.82+i*1.4;rod(x,1.41,1.96,.068,1.46,wood);
      for(const j of [-1,1])line([x,1.85,1.96],[x+.39*j,2.27,1.96],.047,wood);
    }
    box(-1,2.42,2.13,6.02,.19,1.35,tile,[.18,0,0]);box(-1,2.54,2.14,6.1,.14,1.41,snow,[.18,0,0]);
    for(const s of [-1,1])for(const j of [0,1])box(-1+s*1.98,1.16+.27*j,2,1.72,.081,.091,wood);

    part('forest');
    for(let j=0;j<76;j++){
      const x=R(-15,15),z=R(-10,2);
      if(Math.abs(x+1)<4.62&&z>-5)continue;
      pine(x,0,z,R(2.3,6.15),true);
    }
    for(const k of [-1,1]){
      bank(k*8,4,3.3,3.62,.76,snow,17);
      for(let j=0;j<4;j++)pine(k*(6.4+j*.7),.15,R(2,6.2),R(3.1,6.5),true);
    }
    for(let j=0;j<18;j++)box(-.61,.56,2.69+j*.27,1.91,.16,.263,C(wood,R(.62,1.25)));
    for(const j of [1,7,16])for(const s of [-1,1])rod(-.61+s*.87,.37,2.69+j*.27,.069,1.21,wood);
  }
  if(id==='canal'){
    water=0x122942;ridge();
    for(const s of [-1,1])for(let i=0;i<6;i++){
      part('street');
      const x=7.2*s,z=8-i*5.8,h=R(3.7,5.9);
      box(x,0,z,7.1,1.32,5.79,0x777167,undefined,stone);
      box(x,h/2,z,5.65,h,5.56,white,undefined,stone);
      roof(x,h,z,3.4,3.04,1.54,1.3);
      for(let j=-2;j<=2;j++){
        const Z=z+j*1.05;
        box(4.31*s,2.06,Z,.16,2.96,.12,wood);
        box(4.35*s,2.02,Z+.47,.08,1.45,.81,C(0xff8c3a,1.42),undefined,bright);
        for(let k=0;k<5;k++)box(4.26*s,2.02,Z+.12+k*.17,.08,1.52,.028,wood);
        for(let k=0;k<5;k++)box(4.24*s,1.43+k*.32,Z+.47,.07,.037,.82,wood);
      }
      box(4.13*s,3.36,z,1.48,.18,5.75,tile,[0,0,s*.31]);
      for(const j of [-1,0,1])lantern(3.54*s,2.54,z+2.23*j,.223);
      for(const j of [-1,1])glowWindow(x+j*1.31,h-.97,z+2.842,1.23,.91);
    }
    part('bridge');
    for(let i=0;i<=48;i++){
      const x=i/6-4,y=.86+1.36*(1-(x/4)**2);
      box(x,y,-4,.18,.32,2,0x82786b);
      if(i%3===0)rod(x,y+.46,-3.04,.057,.75,wood);
      box(x,y+.83,-3.04,.208,.08,.083,red);
    }
    part('lights');for(let i=0;i<75;i++){
      const x=R(-3.4,3.4),z=R(-9,12);
      box(x,.023,z,.33,.068,.33,wood);
      box(x,.173,z,.21,.29,.21,C(0xff7427,2.4),undefined,bright);
    }
    for(let j=0;j<3;j++){
      const z=j*-5.86;
      wire([-4.9,6,z],[4.9,6,z],1.51);
      for(let i=0;i<9;i++){const x=i-4;lantern(x,4.05+1.51*(x/4.9)**2,z,.166);}
    }
  }
  if(id==='sail'){
    water=0xc7c8be;peaks();
    tree(-6.8,.02,1.3,5.14,[0x172328,0x374340],.67);
    bank(-7,1,2.71,2,1.1,0x424740);
    part('junk');
    box(0,.26,0,3.54,.46,1.12,0x262925);
    for(const s of [-1,1])box(s*1.94,.418,0,1.41,.39,1.12,0x262925,[0,0,s*.31]);
    box(-.69,.72,0,1.61,.57,1.17,0x554132);box(-.69,1.07,0,1.86,.19,1.38,0x161a1a);
    rod(.21,2.69,0,.052,5.04,wood);
    for(let i=0;i<9;i++){
      const w=1.45+.77*Math.sin(i*.39),y=1.43+i*.39;
      box(.54,y,.08,w,.388,.084,C(0xcd3318,R(.72,1.18)));box(.54,y+.2,.09,w+.15,.038,.13,wood);
    }
    line([.21,5.14,0],[-2.25,.63,0],.016,wood);line([.21,5.14,0],[2.26,.63,0],.014,wood);
    move('junk',(parts,t)=>parts.forEach(m=>{m.position.x=.96*Math.sin(t*.23);m.position.y=.047*Math.sin(t*1.78);m.rotation.z=.024*Math.sin(t*1.43);}));
  }
  if(id==='beacon'){
    coast();bank(-.72,-.24,7,4.42,1.94,0x566333,72);
    part('tower');
    put('stem',-1,4.74,0,1.36,7,1.36,white,undefined,stone);
    for(let i=0;i<3;i++)put('tube',-1,2.75+i*2.15,0,1.354-i*.154,1.21,1.354-i*.154,0xac291d);
    for(let i=0;i<4;i++)box(-1,2.27+i*1.48,1.3-i*.11,.27,.61,.22,tile);
    for(const y of [8.18,8.36,9.87])rod(-1,y,0,1.22,.14,tile);
    for(let i=0;i<12;i++){
      const b=i*tau/12;rod(-1+.81*Math.cos(b),9.11,.81*Math.sin(b),.035,1.63,tile);
      rod(-1+1.19*Math.cos(b),8.67,1.19*Math.sin(b),.022,.68,tile);
      line([-1+1.19*Math.cos(b),9,1.19*Math.sin(b)],[-1+1.19*Math.cos(b+pi/6),9,1.19*Math.sin(b+pi/6)],.026,tile);
    }
    lamp(-1,9.16,0,0xffc762,.55,8);put('cone',-1,10.28,0,1.27,.85,1.27,red);rod(-1,11,0,.036,1.45,tile);
    box(2.22,2.38,-.53,3.36,2,2.91,white);
    for(const s of [-1,1])box(2.22+s*.91,3.62,-.53,2.15,.16,3.41,red,[0,0,-s*.46]);
    for(const x of [1.37,2.99])glowWindow(x,2.53,.97,.75,.72);
    part('shore');for(let i=0;i<24;i++)pebble(R(-9,9),0,R(3.8,7),R(.21,.91),R(.12,.91));
  }
  if(id==='beacon'){
    for(let j=0;j<320;j++){
      const b=j*2.4,r=Math.sqrt(j/321),x=-.72+6.94*r*Math.cos(b),z=-.24+4.36*r*Math.sin(b),y=1.93*Math.sqrt(1-r*r)-.087;
      for(let k=0;k<8;k++)put('leaf',x+R(-.13,.13),y+.08,z+R(-.1,.1),.029,R(.12,.32),.02,pick([0xbd942d,0xb69b6d,0x888934]),[0,b,R(-.6,.1)]);
    }
    for(let j=0;j<160;j++){const b=R(0,tau);pebble(6.4*Math.cos(b)-.7,R(.0,.65),3.81*Math.sin(b),R(.24,.97),R(.35,1.33),0x524842);}
  }
  if(id==='shrine'){
    ridge();ground(0x7f9944);
    for(let j=0;j<59;j++)for(let i=-2;i<=2;i++)box(i*.81,.047,12-j*.427,.797,.083,.421,C(0xc6bbac,R(.72,1.14)),undefined,stone);
    for(const s of [-1,1]){
      for(let j=0;j<9;j++)tree(s*R(6.15,7.66),0,8-j*2.6,R(4.7,6.9),sakura,.37);
      for(let j=0;j<6;j++){
        const x=2.24*s,z=5-j*3.23;
        rod(x,.59,z,.101,1.14,0x6d706a);box(x,1.14,z,.64,.14,.64,tile);
        box(x,1.43,z,.43,.48,.43,C(0xffb763,2),undefined,bright);put('cone',x,1.87,z,.53,.42,.53,tile);
      }
    }
    part('torii');
    for(const z of [1,-5,-10]){
      for(const s of [-1,1]){
        rod(s*2.63,2.61,z,.241,5.22,0xf13719);
        rod(s*2.63,.48,z,.27,.94,tile);rod(s*2.63,4.84,z,.31,.125,tile);
      }
      for(let i=-20;i<=20;i++){
        const x=i*.19,y=5.21+.39*(i/20)**4;
        box(x,y,z,.204,.33,.51,0xf33516);box(x,y+.24,z,.211,.17,.66,tile);
      }
      box(0,4.14,z,6.72,.28,.31,0xe33815);box(0,4.62,z,.64,.92,.38,gold);box(0,4.62,z+.21,.51,.83,.04,tile);
      wire([-2.61,3.98,z],[2.61,3.98,z],.47,gold);
      for(let j=-3;j<=3;j++)for(let k=0;k<4;k++)box(j*.64+.042*(k%2),3.52+.47*(j*.64/2.61)**2-k*.093,z,.12,.142,.03,white,[0,0,k%2?.6:-.6]);
    }
  }
  if(id==='shrine'){
    part('path');
    for(let j=0;j<1320;j++)put('leaf',R(-5,5),.099,R(-10,11),.047,.009,.026,pick(sakura),[0,R(0,tau),0]);
    for(const s of [-1,1])for(let j=0;j<110;j++){
      const x=R(2.8,5.5)*s,z=R(-10,9);
      for(let k=0;k<9;k++)put('leaf',x+R(-.21,.21),.14,z+R(-.27,.27),.046,R(.17,.45),.03,pick(green),[R(-.6,.6),j,R(-.7,.7)]);
      ball(x,.39,z,.086,.082,.082,pick([0xffffcf,0xffcd26,0xffabbc]));
    }
  }
  if(id==='tram'||id==='viaduct'||id==='dome'){
    ridge(true);
    for(let i=0;i<82;i++){
      const x=R(-16,16),z=R(-13,-3.86);
      pine(x,id==='tram'?-2:0,z,R(1.37,5.7),true);
    }
    if(id==='tram'){
      box(0,-2.47,0,48,.4,28,snow);
      for(const s of [-1,1]){
        const x=s*11;
        put('stem',x,2,0,.33,8.5,.33,tile);
        box(x,6.01,0,.42,.32,4.8,0x393e42);
        for(let i=0;i<5;i++)box(x,5.8+i*.13,1.8,.69,.09,.42,tile);
        for(let i=0;i<17;i++)box(x,5-i*.39,.34,.62,.058,.07,0x626973);
        for(let i=0;i<15;i++)pine(s*R(8,14),-2,R(0,7),R(3,7),true);
      }
      for(const z of [0,.25,-2])line([-22,6,z],[22,6,z],.031,tile);
      part('cabin');
      for(let j=-1;j<=1;j++){
        box(j*.75,2.37,1.18,.032,.94,.04,tile);
        for(let i=-2;i<=2;i++)box(j*.75+i*.084,2.61,1.205,.05,.079,.012,0x942817);
      }
      box(0,2.32,0,3.24,.93,2.33,0xcf2414);box(0,1.84,0,3.03,.105,2.1,tile);
      box(0,3.52,0,3.21,1.56,2.3,0x224357);box(0,4.39,0,3.35,.22,2.49,0xec3924);
      box(0,4.55,0,3.28,.11,2.38,white);
      for(let i=-2;i<=2;i++){
        const x=i*.77;box(x,3.48,1.163,.066,1.59,.06,0x101923);
        if(i<2)box(x+.376,3.57,1.152,.67,1.21,.032,0x69a5bf,undefined,glass);
      }
      for(const s of [-1,1]){
        box(1.624*s,3.52,0,.051,1.51,.077,wood);
        box(1.624*s,2.53,0,.025,.067,2.3,white);
        line([s*1.03,4.61,0],[0,5.06,0],.063,tile);
        line([s*.43,5.98,-.1],[s*.43,5.98,.31],.12,tile);
        rod(s*.14,5.47,0,.057,.99,tile);
        box(0,2.32,s*1.18,3.18,.12,.04,white);
      }
      box(0,5.87,0,1.13,.16,.39,0xffad12);
      for(const sign of [-1,1]){
        box(sign*1.61,2.34,0,.07,.049,2.36,white);
        for(const j of [-1,1]){
          box(sign*1.63,3.53,j*.56,.042,1.36,.93,0x50819e);
          box(sign*1.66,3.88,j*.56,.047,.033,1.08,0xc6dde6);
          box(sign*1.544,3.43,j*1.15,.064,1.94,.087,tile);
        }
        box(0,3.86,1.21,3.11,.038,.03,0x25313b);
        for(let j=0;j<3;j++)box(.89*sign,2.35+.074*j,1.2,.32,.028,.08,tile);
      }
      move('cabin',(parts,t)=>parts.forEach(m=>{m.position.x=2.6*Math.sin(t*.235-1.3);m.rotation.x=.021*Math.cos(t*1.51);}));
    }else if(id==='viaduct'){
      water=0x233947;
      for(let j=-3;j<=3;j++){
        const x=j*5.1;
        box(x,2.13,0,.97,4.51,2.65,0x87817b,undefined,stone);
        box(x,.4,0,1.42,1.1,3.12,tile,undefined,stone);
        if(j===3)continue;
        for(let k=0;k<30;k++){
          const t=(k+.5)*pi/30,X=x+2.55+2.21*Math.cos(t),Y=1.55+2.21*Math.sin(t);
          put('box',X,Y,0,.26,.52,2.83,C(0x887b73,R(.71,1.23)),[0,0,t-pi*.5],stone);
          const xx=x+.51+k*.14,yy=1.55+Math.sqrt(Math.max(0,4.68-(xx-x-2.55)**2));
          box(xx,(yy+4.41)/2,0,.16,4.48-yy,2.59,0x857e79,undefined,stone);
        }
      }
      box(0,4.51,0,34,.28,3.22,0xbab6ac);box(0,4.7,0,33,.133,3.23,snow);
      for(let j=-66;j<=66;j++)box(j*.24,4.8,0,.14,.109,2.26,wood);
      for(const s of [-1,1])box(0,4.91,s*.63,33,.14,.11,tile);
      for(const s of [-1,1])bank(s*13,0,5.64,5.42,4.8,snow);
      train(0,4.94,0,0xbe271d,0xffbd50);
    }else{
      ground(0xd6e4ed);
      part('observatory');
      for(let j=0;j<28;j++){
        const a=j*tau/28,b=(j+1)*tau/28;
        rod(-1+3.59*Math.cos(a),3.86,3.59*Math.sin(a),.039,.82,tile);
        for(const y of [3.75,4.19])line([-1+3.59*Math.cos(a),y,3.59*Math.sin(a)],[-1+3.59*Math.cos(b),y,3.59*Math.sin(b)],.026,0xb9bdbe);
      }
      for(let j=0;j<16;j++)box(1.33,.34+j*.215,2.65,.52,.065,.083,white);
      for(const x of [1.06,1.61])rod(x,1.97,2.64,.045,3.79,tile);
      rod(-1,1.77,0,3.37,3.56,0x8d9daa,stone);
      for(let i=0;i<36;i++){
        const t=i*tau/36;
        box(-1+3.39*Math.cos(t),2.2,3.39*Math.sin(t),.068,.51,.4,i%4?tile:0xff993a,[0,-t,0],bright);
        rod(-1+3.42*Math.cos(t),1.75,3.42*Math.sin(t),.043,3.5,tile);
      }
      rod(-1,3.42,0,3.61,.31,0x25333b);
      for(let i=0;i<34;i++){
        if(i===8||i===9)continue;
        const b=i*tau/34,e=(i+1)*tau/34;
        function at(u,t){return [-1+Math.cos(t)*3.4*Math.cos(u),3.51+3.4*Math.sin(u),Math.sin(t)*3.4*Math.cos(u)];}
        const pts=[],idx=[];
        for(let k=0;k<=17;k++){
          const u=k*pi/34,j=k*2;
          pts.push(...at(u,b),...at(u,e));
          if(k){idx.push(j-2,j,j-1,j-1,j,j+1);line(at(u-pi/34,b),at(u,b),.037,0x788395);}
        }
        surface(pts,idx,i%2?0xb3bbcb:0xcfd3dd);
      }
      line([-1,4,0],[-1,6.46,3.66],.495,tile);
      line([-1,6.36,3.5],[-1,6.68,3.95],.57,0x98999b);
      line([-1,6.66,3.95],[-1,6.72,4.03],.45,0x162732);
      box(3,1.14,0,3.67,2.36,3.03,0x5e718b);box(3,2.4,0,3.82,.27,3.23,snow);
      for(let i=0;i<3;i++)glowWindow(2+i,1.44,1.56,.76,.71);
      rod(4,4,-1,.041,5.8,tile);lamp(4,6.94,-1,0xff3512,.087);
      part('snow');for(let i=0;i<48;i++)pebble(R(-13,13),0,R(3.5,10),R(.18,.82),R(.16,.54),0xdce7f3);
    }
  }
  if(id==='pagoda'||id==='palace'){
    ridge();
    if(id==='pagoda'){
      water=0x542c30;
      bank(-1,-1,7,5,1.01,0x384633,66);
      for(const s of [-1,1])for(let j=0;j<4;j++)tree(s*R(5.3,9.64),.14,R(-3,2),R(3.72,6.79),maple);
      part('temple');
      for(let i=0;i<5;i++){
        const w=3.18-i*.412,y=.79+i*1.96;
        pavilion(-1,y,-1,w,i===0?2.31:1.68);
      }
      rod(-1,11.12,-1,.077,2.55,gold);
      for(let k=0;k<6;k++)rod(-1,11+k*.19,-1,.27-k*.036,.095,gold);
      part('river');for(let j=0;j<110;j++){
        const x=R(-8,8),z=R(4,16);
        rod(x,.055,z,.127,.1,wood);ball(x,.14,z,.076,.098,.076,0xffc261,undefined,bright);
      }
    }else{
      ground(0xe4e7ec);
      for(let k=0;k<7;k++)box(0,.12+k*.205,.83-k*.5,13.7,.23,7.9,0xc2bec0,undefined,stone);
      part('hall');pavilion(0,1.41,-2,5.2,4.18,true);
      roof(0,7.03,-2,5.37,3.74,2.05,2.33,true);part('outer-walls');
      for(const s of [-1,1]){
        box(s*10,2.06,0,7.68,4.1,.69,red,undefined,stone);
        box(s*10,4.11,0,7.92,.23,1.32,snow);
        for(let j=0;j<10;j++){
          const x=s*4.29,z=1+j*.65,y=Math.max(.02,1.39-j*.165);
          rod(x,y+.48,z,.109,1.13,white);
          ball(x,y+1.04,z,.144,.146,.144,snow);
          if(j<9)line([x,y+.79,z],[x,Math.max(.02,y-.165)+.79,z+.65],.077,white);
        }
        for(const z of [3.5,7.32,11.28]){
          rod(s*5.21,1.8,z,.095,3.7,red);box(s*5.21,3.68,z,1.3,.13,.14,wood);
          lantern(s*4.77,3.04,z,.29);
        }
        pine(s*7.28,0,3.5,5.44,true);
      }
    }
  }
  if(id==='bamboo'){
    ground(0x304428);
    for(let i=0;i<32;i++)box(Math.sin(i*.32)*.36,.035+i*.028,11-i*.73,3.2,.158,.71,C(0x747a72,R(.74,1.25)),undefined,stone);
    for(const sign of [-1,1]){
      for(let j=0;j<78;j++){
        const x=sign*R(2.54,11),z=R(-14,9),lean=R(-.18,.18),r=R(.042,.14);
        const col=pick([0x3c5b2c,0x627a34,0x33542e]);
        for(let k=0;k<13;k++){
          const y=k*.82;
          line([x+lean*y,y,z],[x+lean*(y+.82),y+.82,z],r,col);
          rod(x+lean*y,y,z,r*1.13,.028,0x96a052);
          if(k>3&&rand()<.39)for(let m=0;m<13;m++)put('leaf',x+lean*y+R(-.77,.77),y+R(-.43,.24),z+R(-.64,.64),.29,.015,.053,col,[0,rand()*6,R(-1,1)]);
        }
      }
      for(let j=0;j<7;j++){
        const x=sign*2,z=5-j*2.56,y=.14+j*.09;
        rod(x,y+.39,z,.072,.85,tile);box(x,y+.89,z,.32,.44,.32,0xffb54a,undefined,bright);
        put('cone',x,y+1.22,z,.43,.33,.43,0x3b423d);lamp(x,y+.89,z+.18,0xffac37,.11,1);
      }
    }
    part('parasol');
    rod(.48,1.51,0,.029,2.19,wood);
    put('cone',.48,2.24,0,1.49,.61,1.49,0xc72d13);
    for(let j=0;j<38;j++){
      const t=j*tau/38;line([.48,2.568,0],[.48+1.5*Math.cos(t),1.946,1.5*Math.sin(t)],.012,0x752a17);
    }
    rod(.48,2.62,0,.065,.19,wood);box(.48,.72,0,1.74,.15,.69,wood);
    for(const x of [-.21,1.18])box(x,.51,0,.12,.49,.51,wood);
    part('fallen');for(let j=0;j<680;j++){
      const k=j%32;put('leaf',R(-2,2),.134+.028*k,11-k*.73+R(-.31,.31),.09,.01,.039,gold,[0,R(0,tau),0]);
    }
  }
  if(id==='bamboo'){
    for(let j=0;j<51;j++){
      const x=R(-8,8),z=R(-18,-12);
      line([x,0,z],[x+R(-1.3,1.3),11,z],.15,pick(green));
    }
    for(const s of [-1,1])for(let j=0;j<160;j++){
      const x=R(2.36,4.9)*s,z=R(-10,8);
      pebble(x,.05,z,R(.17,.49),R(.21,.72),pick(green));
    }
  }
  if(id==='palace'){
    part('hall');for(let j=-4;j<=4;j++){
      const x=j*1.07;
      for(let k=0;k<8;k++)box(x,4.83+k*.065,1.38,.44+.066*k,.053,.62,k%2?gold:0x125757);
    }
    for(let s of [-1,1])for(let j=0;j<5;j++){
      const x=s*2.52;
      box(x,2.58,1.61,1.14,2.23,.21,red);
      for(let k=0;k<5;k++)ball(x-.41+k*.21,1.83+j*.31,1.74,.047,.047,.047,gold);
    }
  }
  if(id==='falls'){
    peaks();water=0x74827c;
    put('rock',0,0,-6,4.47,10.76,1.88,0x34413f,undefined,stone);
    for(let k=0;k<54;k++){
      const x=(k%2?1:-1)*R(1.45,6.28);
      put('rock',x,0,R(-4.3,-1.98),R(.16,.62),R(3.5,10.84),R(.22,.94),C(0x657169,R(.34,1.27)),[0,0,R(-.1,.1)],stone);
      if(k%4===0)pine(x,3.7+Math.sin(k*3.34)*1.74,-.97,R(.86,2),false);
    }
    for(const sign of [-1,1]){
      for(let j=0;j<14;j++){
        const x=sign*R(4.17,9),z=R(-7,-2);
        put('rock',x,0,z,R(1,2.29),R(5,11),2.2,0x414748,[0,R(-.41,.41),.19*sign],stone);
      }
      bank(sign*6,1.74,3.4,3.1,.61,0x223133);
      part('pines');tree(sign*5.7,.15,1.44,sign>0?2.7:4.95,[0x101b19,0x252e2c],.72);part('setting');
    }
    part('cascade');
    for(let i=0;i<10;i++){
      part('flow'+i);
      for(let k=0;k<16;k++){
        const x=R(-1.1,1.1);
        line([x,.31,0],[x,.04,.064],.021,0xffffff,'rod',bright);
      }
      move('flow'+i,(parts,t)=>parts.forEach(m=>{
        const v=(i*.1+t*.67)%1;m.position.set(0,8.27*(1-v),-3.01+1.59*v);
      }));
    }
    part('cascade');
    for(let j=0;j<120;j++){
      const x=R(-1.53,1.53);
      line([x*.76,8.6,-3.14],[x,.05,-1.53],R(.016,.066),C(0xdde5e5,R(.25,.82)),'rod',bright);
    }
    for(let j=0;j<8;j++){
      part('spray'+j);
      for(let k=0;k<38;k++)ball(R(-1.54,1.54),R(-.35,.21),R(-1.51,-.68),.15,.23,.12,white,undefined,bright);
      move('spray'+j,(parts,t)=>parts.forEach(m=>m.position.y=.27+.24*Math.sin(6*t+j*.92)));
    }
  }
  if(id==='cranes'){
    peaks();water=0x91a39f;
    for(const s of [-1,1])for(let j=0;j<180;j++){
      const x=s*R(2.6,6.52),z=R(-4,4),h=R(.68,2.35);
      line([x,0,z],[x+.33,h,z],.008,0x253330);put('leaf',x+.39,h,z,.058,.34,.064,0x515547,[0,0,-.4]);
      put('leaf',x-.11,h*.41,z,.036,.46,.036,0x2f322f,[0,0,.51]);
    }
    part('birds');for(const [x,z,s] of [[-1.01,.15,1],[1.39,-1.16,-1]]){
      for(const b of [-1,1])line([x+.12*b,0,z+.14*b],[x+.071*b,.83,z],.019,0x212729);
      ball(x,.83,z,.53,.23,.227,0xabb1ac);
      ball(x-.18*s,.846,z+.067,.447,.172,.186,0x292925);
      const neck=[[.32,.86],[.51,1.04],[.53,1.23],[.41,1.5],[.49,1.71],[.65,1.76]];
      for(let j=1;j<neck.length;j++){
        const [u,v]=neck[j-1],[w,k]=neck[j];
        line([x+s*u,v,z],[x+s*w,k,z],.079,0x999f97);ball(x+s*w,k,z,.068,.068,.068,white);
      }
      ball(x+s*.66,1.76,z,.153,.103,.102,snow);ball(x+s*.66,1.846,z,.117,.047,.082,red);
      line([x+s*.765,1.77,z],[x+s*1.19,1.72,z],.036,0x28241e,'stem');
      ball(x+s*.732,1.79,z+.09,.024,.021,.023,0x141714);
    }
  }
  if(id==='plum'){
    peaks();ground(white);
    for(const sign of [-1,1]){
      box(sign*6.5,2.82,-2,8.2,5.72,.44,0xe0ded4,undefined,stone);
      for(let i=0;i<96;i++){
        const u=i/96*Math.PI,x=Math.cos(u)*2.4,y=2.68+sign*Math.sin(u)*2.39;
        put('box',x,y,-1.89,.19,.12,.58,0x282e33,[0,0,u*sign]);
        const h=sign>0?5.67-y:y;
        box(x,y+sign*h*.5,-2,.093,h,.42,0xe0ded4);
      }
    }
    box(0,5.78,-2,22,.24,.99,tile);
    for(let j=0;j<142;j++)line([-11+j*.155,5.85,-1.48],[-11+j*.155,6.14,-2],.088,0x434340);
    part('blossoms');
    for(let i=0;i<99;i++)pebble(R(-7,7),-.11,R(-2.09,-.35),R(.11,.44),R(.18,.62),0x606665);
    function branch(x,y,z,len,angle,k){
      const X=x+len*Math.cos(angle),Y=y+len*Math.sin(angle),Z=z+R(-.24,.24);
      line([x,y,z],[X,Y,Z],.026+k*k*.012,0x181f1b,'stem');
      if(k>0)for(let j=0;j<3;j++)branch(X,Y,Z,len*R(.57,.82),angle+R(-1.24,1.24),k-1);
      if(k<2)for(let j=0;j<6;j++){
        const u=rand(),xx=x+(X-x)*u,yy=y+(Y-y)*u,zz=z+(Z-z)*u;
        for(let l=0;l<5;l++)ball(xx+.04*Math.cos(l*1.257),yy+.04*Math.sin(l*1.257),zz,.042,.046,.024,0xf71b14);
        ball(xx,yy,zz+.037,.019,.022,.018,gold);
      }
    }
    branch(-4,.1,.1,1.88,.89,4);branch(4.31,.1,-.22,1.68,2.04,4);
  }
  function field(sunflower){
    part('flowers');
    for(let j=0;j<(sunflower?880:5300);j++){
      const x=R(-13,13),z=R(-1.7,13.42);
      if(Math.abs(x-1.85*Math.sin(z*.31))<1.19)continue;
      const h=R(.57,1.31)*(sunflower?1.26:.88);
      const t=.12+.089*Math.sin(x*3+z);
      const stem=sunflower?0x50601d:pick([0xca9d48,0xd4b256,0x96723f]);
      put('leaf',x,h*.48,z,sunflower?.045:.019,h*.64,.018,stem,[0,0,-t]);
      const head=x+.51*h*t;
      if(sunflower){
        for(let i=0;i<3;i++)put('leaf',x+.09*(i%2?1:-1),h*(.36+.19*i),z,.21,.028,.088,pick(green),[0,i*.69,i%2?.65:-.65]);
        ball(head,h,z,.117,.112,.055,0x47230f);
        for(let i=0;i<13;i++){
          const b=i*tau/13;
          put('leaf',head+.141*Math.cos(b),h+.144*Math.sin(b),z,.109,.042,.022,i%2?0xffaf00:0xffd31a,[0,0,b]);
        }
      }else{
        put('leaf',head,h,z,.042,.166,.04,pick([0xffce51,0xf5d771,0xde933c]),[0,0,-t-.1]);
        for(let i=0;i<3;i++)put('leaf',x,h*.48,z,.032,h*.36,.018,stem,[0,i*1.52,(i-1)*.59]);
      }
    }
    move('flowers',(parts,t)=>parts.forEach(m=>m.position.x=.049*Math.sin(t*1.52)+.024*Math.sin(t*3.31)));
  }
  if(id==='mill'){
    ridge();ground(0x9b732c);field(false);
    part('windmill');
    put('stem',-1,3,0,2.12,6,2.12,0xe7dbbf,undefined,stone);
    put('cone',-1,6.76,0,1.92,1.84,1.92,0x453127);
    for(const h of [1.22,3.56,4.88])glowWindow(-1,h,2.12-h*.136,.52,.88,0x503220);
    for(let i=0;i<36;i++){
      const a=i*tau/36,x=-1+1.97*Math.cos(a),z=1.97*Math.sin(a);
      rod(x,2.89,z,.028,.78,wood);
      box(x,2.43,z,.5,.16,.39,wood,[0,-a,0]);
      line([x,3.24,z],[-1+1.97*Math.cos(a+tau/36),3.24,1.97*Math.sin(a+tau/36)],.035,wood);
    }
    part('forest');for(let i=0;i<8;i++)tree(R(-14,15),0,R(-12,-6),R(2.5,6.26),green);
    part('rotor');
    line([0,0,-.8],[0,0,.46],.28,wood);
    for(let j=0;j<4;j++){
      const b=j*pi/2;
      const at=(x,y)=>[x*Math.cos(b)-y*Math.sin(b),x*Math.sin(b)+y*Math.cos(b),0];
      line(at(0,0),at(5.17,0),.083,wood);
      line(at(1.3,.82),at(5.17,.82),.042,wood);
      for(let k=0;k<18;k++){
        const r=1.3+k*.226;
        line(at(r,-.16),at(r,.88),.029,wood);
        if(k>3)box(...at(r,.39),.205,.65,.034,0xf7e4bd,[0,0,b]);
      }
    }
    move('rotor',(parts,t)=>parts.forEach(m=>{m.position.set(-1,5.67,2.45);m.rotation.z=.21+t*.23;}));
  }
  function skyline(z,neon){
    part('far');
    for(let j=0;j<57;j++){
      const x=R(-39,39),h=R(2.5,19)*(neon?1:.48),b=z+R(-14,2),w=R(2.65,6.4);
      box(x,h*.5,b,w,h,4,pick([0x212d46,0x3c4259,0x273440,0x495873]));
      if(j%3===0){rod(x,h+1,b,.042,3,tile);ball(x,h+2.5,b,.073,.073,.073,0xff3723,undefined,bright);}
      for(let k=1;k<Math.floor(h);k++)for(let m=-2;m<=2;m++){
        if(rand()<.39)continue;
        box(x+m*w*.18,k,b+2.03,w*.12,.378,.043,neon?pick([0x1fdcff,0xe76fd8,0xffdc87]):0xffc78a,undefined,bright);
      }
    }
    part('setting');
  }
  if(id==='rain'){
    skyline(-24,true);water=0x111529;
    for(const s of [-1,1]){
      box(s*7.3,.026,-3,4.12,.21,37,0x202839,undefined,stone);
      for(let j=0;j<9;j++){
        const z=12-j*4.58,h=R(8,23);
        const neon=pick([0x00e4ff,0xf63a78,0xfc744c,0x5158ff,0xf680f7]);
        box(s*9.8,h*.5,z,6.2,h,4.52,C(0x253142,R(.62,1.54)),undefined,stone);
        for(let k=0;k<7;k++){
          const Z=z-1.93+k*.602;
          box(s*6.62,1.71,Z,.06,2.67,.54,k%2?0x193144:0x264459);
          for(let l=0;l<Math.floor(h/2)-2;l++){
            box(s*6.62,5+l*1.91,Z,.052,.97,.48,rand()>.71?neon:0x0e1823,undefined,bright);
          }
        }
        box(s*6.12,3.44,z,1.5,.26,4.51,tile);
        box(s*5.36,3.42,z,.055,.078,4.43,C(neon,2.7),undefined,bright);
        box(s*5.96,5.73,z,1.07,3.02,.34,0x171f39);
        for(let l=0;l<10;l++){
          box(s*5.96,4.41+l*.28,z+.19,l%3?.63:.29,.066,.062,C(neon,2.93),undefined,bright);
          box(s*5.64,4.51+l*.28,z+.19,.057,.21,.069,C(neon,2.93),undefined,bright);
        }
        rod(s*5.22,2.53,z+1.81,.074,5.12,tile);
        line([s*5.23,5,z+1.81],[s*4.24,5.3,z+1.81],.062,tile);
        lamp(s*4.24,5.23,z+1.81,neon,.128);
        for(const dx of [-1,1])box(s*4.34+dx*.058,.019,z,.042,.023,4.51,0xb99752);
      }
    }
    for(let j=-5;j<=5;j++)box(j*.81,.019,4.2,.45,.019,2.95,0x949698,undefined,stone);
    for(let j=-8;j<6;j++)box(0,.017,j*3,.12,.013,1.49,0xeca044);
    part('taxi');
    box(0,.58,0,2.04,.76,4.37,0x525773);
    box(0,.894,1.68,2.09,.169,1.064,0x568599,[.072,0,0]);
    box(0,1.03,1,1.8,.029,.6,0x5792a3);
    for(const s of [-1,1]){
      box(1.08*s,1.09,.82,.31,.16,.192,0x728ca5);
      line([s*.91,.93,.94],[s*.91,1.49,.79],.054,0xbe9897);
      box(s*1.027,.78,0,.051,.056,4.39,0xfcb648);
    }box(0,1.15,-.27,1.85,.68,2.33,0x122033);
    box(0,1.53,-.27,1.92,.1,2.34,0x343550);
    box(0,1.71,-.26,.68,.21,.31,0xffb150,undefined,bright);
    for(const sign of [-1,1]){
      for(const z of [-1.36,1.36])line([sign*.86,.35,z],[sign*1.13,.35,z],.34,0x121319);
      for(let j=0;j<2;j++)lamp(sign*(.52+j*.256),.712,2.24,0xffe099,.099);
      box(sign*.78,.47,2.215,.29,.058,.044,0xff542a,undefined,bright);
    }
    // Lamps stay fixed relative to the car body; their emissive surfaces mirror in puddles.
    for(let j=0;j<5;j++)box(0,.57+j*.059,2.22,.79,.023,.07,0x85878a);
    part('signs');for(let j=-3;j<=3;j++){
      const x=6.48,z=j*4.58+2.12;
      box(x,1.4,z,.093,2.49,.81,0xe33774,undefined,bright);
      for(let k=0;k<6;k++)box(x-.08,1+k*.17,z,.08,.062,.62,tile);
    }
    for(let j=0;j<5;j++)wire([-7,6+j*.27,-4-j],[7,6.7+j*.17,-4-j],1.05);
  }
  if(id==='glass'){
    ground(0x516d49);
    for(let i=0;i<29;i++)tree(R(-16,16),0,R(-13,-5),R(3.86,8.67),green);
    for(let j=0;j<16;j++)box(0,.049,3.62+j*.53,1.73,.08,.49,0xa09887,undefined,stone);
    part('greenhouse');
    const frame=0x224039;
    for(const s of [-1,1]){
      for(let j=0;j<=12;j++){
        const z=-3+j*.5;
        rod(s*3.68,1.68,z,.047,3.36,frame);
        line([s*3.68,3.33,z],[0,5.24,z],.052,frame);
        if(j<12){
          box(s*3.68,1.67,z+.25,.034,3.28,.48,0xa3d2c4,undefined,glass);
          box(s*1.84,4.29,z+.25,4.12,.043,.48,0x9dc9c6,[0,0,-s*.478],glass);
        }
      }
      for(let i=0;i<6;i++){
        const x=s*(.92+i*.55),h=5.21-Math.abs(x)*.518;
        rod(x,h*.5,3,.045,h,frame);
        box(x+s*.265,h*.47,3,.49,h*.93,.041,0xb9e6dd,undefined,glass);
      }
      for(const h of [.42,1.54,2.51,3.27])box(s*2.31,h,3,2.78,.063,.087,frame);
      for(let j=0;j<5;j++)box(s*3.68,.34+j*.729,0,.08,.069,6.03,frame);
      box(s*2.31,.23,3,2.79,.42,.26,0x81533b);
      for(let j=0;j<5;j++)box(s*(3.12-j*.69),3.61+j*.36,0,.082,.082,6.14,frame);
    }
    for(const s of [-1,1]){
      box(s*.88,.86,.5,.29,1.72,4.71,wood);
      for(let j=0;j<15;j++)box(s*.88,.92,j*.31-1.66,.11,1.75,.052,0x3b2112);
    }
    box(0,5.23,0,.2,.23,6.36,frame);box(0,3.27,3,2,.19,.29,frame);
    for(let i=0;i<5;i++)lamp(0,3.24,2.44-i*1.13,0xffaa43,.143,1.6);
    part('plants');
    for(let i=0;i<172;i++){
      const x=(i%2?1:-1)*R(1.02,6.18),z=R(-3,5.37),h=R(.49,1.91)*(z>3?.61:1.33);
      rod(x,h*.5,z,.018,h,0x225333);
      for(let j=0;j<16;j++){
        const a=j*2.4;
        put('leaf',x+.24*Math.cos(a),h*(.15+j*.052),z+.24*Math.sin(a),R(.29,.56),.018,.159,pick(green),[0,-a,R(.23,.88)]);
      }
      if(i%3===0)for(let j=0;j<5;j++)ball(x+Math.sin(j*1.257)*.076,h,z+Math.cos(j*1.257)*.076,.078,.082,.064,pick([0xffca4c,0xe55347,0xffaf95]));
    }
  }
  if(id==='coast'){
    coast();
    box(0,.24,2.65,41,.57,11.33,0x797f83,undefined,stone);
    box(0,.33,9,35,.72,9,0x626773,undefined,stone);
    for(let j=-54;j<54;j++)box(j*.34,.56,0,.174,.123,2.83,wood);
    for(const s of [-1,1])box(0,.71,s*.68,38,.146,.13,tile);
    train(0,.76,0,0xfff1d1,0x167f83);
    for(const x of [-14,-6,6,14]){
      rod(x,3.1,-1.7,.085,5.7,tile);box(x,5.73,-.47,.124,.16,3,tile);
      rod(x,1.91,2.06,.125,2.84,tile);
      for(let j=0;j<9;j++)rod(x,.78+j*.27,2.06,.13,.243,j%2?tile:0xfcc222);
      for(const sign of [-1,1])box(x,3.43,2.06,1.67,.19,.17,0xfcca1d,[0,0,sign*.75]);
      for(const sign of [-1,1]){line([x+sign*.26,2.65,2.08],[x+sign*.26,2.65,2.38],.244,tile);lamp(x+sign*.26,2.65,2.4,0xff321a,.147);}
    }
    for(let j=0;j<4;j++)wire([-21,5.12+j*.33,j*.47],[21,5.12+j*.33,j*.47],.27);
    for(let j=-23;j<=23;j++){
      const x=j*.24;
      box(x,.882,3.66,.23,.135,.142,j%2?0xffca1a:tile);
      box(x,.74,6,.118,.03,1.56,white);
    }
    for(let j=0;j<79;j++)pebble(R(-16,16),.51,-2.3,R(.3,.6),R(.3,.95),pick(green));
  }
  if(id==='roof'){
    skyline(-21,false);
    box(0,-.17,1,28,.39,23,0x66768c,undefined,stone);
    for(let i=-14;i<=14;i++){
      box(i,.041,0,.018,.014,21,0x343d4d);
      box(0,.041,i,27,.014,.018,0x343d4d);
      rod(i,1.21,-4,.043,2.43,0x1c4351);
    }
    for(let j=0;j<3;j++)box(0,.17+j*1.11,-4,29,.07,.07,0x253d45);
    for(let j=-92;j<=92;j++)for(const s of [-1,1])line([j*.161,0,-4],[j*.161+s*1.27,2.42,-4],.006,tile);
    part('far');
    for(let i=0;i<47;i++){
      const x=R(-14,14),z=R(-17,-11);
      box(x,.53,z,R(1.2,2.9),R(1.3,5.6),1.14,pick([0x384d60,0x495667,0x69536b]));
    }
    part('water-tower');
    for(const s of [-1,1])for(const t of [-1,1]){
      box(2.28+s,1.59,t,.14,3.28,.14,tile);
      line([2.28+s,.23,t],[2.28-s,3.27,t],.043,tile);
    }
    rod(2.28,4.39,0,1.53,2.56,0xbeb3a5);
    for(let j=0;j<6;j++)rod(2.28,3.18+j*.487,0,1.57,.054,0x4b5463);
    put('cone',2.28,5.97,0,1.62,.64,1.62,tile);
    for(const x of [2.02,2.55])rod(x,2.97,1.67,.034,5.98,tile);
    for(let j=0;j<21;j++)box(2.28,.2+j*.27,1.68,.55,.035,.065,tile);
    part('roof');box(-4.66,1.76,-1,4.62,3.51,5,0xc5baa6);
    box(-4.66,3.61,-1,5,.25,5.46,tile);
    box(-3.91,1.38,1.53,1.46,2.76,.135,0x536578);
    glowWindow(-3.91,1.97,1.64,1.12,.86);
    for(let j=0;j<4;j++)box(-.67,.54+.045*j,1.74+j*.132,2.16,.08,.131,wood);
    for(const s of [-1,1])box(-.67+s*.84,.34,1.96,.131,.69,.43,tile);
    rod(-1.46,3.93,-1,.042,7.91,tile);
    for(let j=0;j<9;j++)box(-1.46,5.17+j*.28,-1,2.54-j*.173,.035,.056,tile);
    for(const x of [-6.57,-5.81])wire([x,5.4,1.17],[8,7.15,-2],1.12);
  }
  if(id==='island'){
    coast();bank(0,.83,16,13,.46,0x79a046);
    field(true);
    for(let j=0;j<5;j++){
      const x=[-2,5,11,-10,-17][j],z=[0,-4,-7,-6,-9][j],h=j===0?7.18:5.6;
      part('tower');
      put('stem',x,h*.5,z,.33,h,.33,snow);
      box(x,h,z,.8,.7,1.67,white);
      part('fan'+j);
      ball(0,0,0,.42,.42,.48,snow);
      for(let k=0;k<3;k++){
        const angle=tau*k/3;
        const pts=[];
        for(const [u,v] of [[0,.1],[.75,.247],[3.75,.05],[3.72,-.04],[.8,-.15],[0,-.12]])
          pts.push(u*Math.cos(angle)-v*Math.sin(angle),u*Math.sin(angle)+v*Math.cos(angle),0);
        surface(pts,[0,1,2,0,2,3,0,3,4,0,4,5],snow);
      }
      move('fan'+j,(parts,t)=>parts.forEach(m=>{m.position.set(x,h,z+.91);m.rotation.z=t*(.47+.021*j)+j*1.71;}));
    }
  }
  return water;
}
