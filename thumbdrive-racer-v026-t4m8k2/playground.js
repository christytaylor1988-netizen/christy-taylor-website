/* THUMBDRIVE Racer V0.2.6 — preserved Playground engine */
(()=>{
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const TAU=Math.PI*2;
const wrapAngle=a=>Math.atan2(Math.sin(a),Math.cos(a));
function hash(s){let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;}
function rng(seed){return()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}

// Border-connected sky heuristic. This is colour analysis, not semantic segmentation.
function selectForeground(pixels,w,h){
 const mask=new Uint8Array(w*h).fill(1), seen=new Uint8Array(w*h), queue=new Int32Array(w*h);let head=0,tail=0;
 const sky=i=>{const r=pixels[i*4],g=pixels[i*4+1],b=pixels[i*4+2];return b>110&&b>r*1.10&&b>g*.99;};
 for(let x=0;x<w;x++){if(sky(x)){queue[tail++]=x;seen[x]=1;}}
 while(head<tail){const i=queue[head++],x=i%w,y=(i/w)|0;mask[i]=0;for(const n of [x>0?i-1:-1,x<w-1?i+1:-1,y>0?i-w:-1,y<h-1?i+w:-1]){if(n<0||seen[n]||!sky(n))continue;seen[n]=1;queue[tail++]=n;}}
 let count=0;for(const m of mask)count+=m;
 if(count<w*h*.06)mask.fill(1); // Never silently return an empty subject.
 for(let i=0;i<mask.length;i++)if(pixels[i*4+3]<20)mask[i]=0;
 return mask;
}
function maskBounds(mask,w,h){let x0=w,y0=h,x1=-1,y1=-1;for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(mask[y*w+x]){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}
 if(x1<x0)throw Error('The selection is empty. Restore it or brush over the building.');return{x0,y0,x1,y1,width:x1-x0+1,height:y1-y0+1};}
function analysePhoto(pixels,w,h,mask,detail=2){
 const box=maskBounds(mask,w,h),sums=[0,0,0],rows=[[0,0,0,0],[0,0,0,0],[0,0,0,0]];let count=0;
 for(let y=box.y0;y<=box.y1;y++)for(let x=box.x0;x<=box.x1;x++)if(mask[y*w+x]){const i=(y*w+x)*4;count++;for(let c=0;c<3;c++)sums[c]+=pixels[i+c];const row=rows[Math.min(2,Math.floor(3*(y-box.y0)/box.height))];for(let c=0;c<3;c++)row[c]+=pixels[i+c];row[3]++;}
 const average=sums.map(v=>Math.round(v/count)),bands=rows.map(row=>row[3]?[0,1,2].map(c=>Math.round(row[c]/row[3])):average);
 const samples=detail===1?4:detail===2?10:20,roof=[];
 for(let k=0;k<=samples;k++){const x=clamp(Math.round(box.x0+k/samples*(box.width-1)),0,w-1);let y=box.y0;while(y<box.y1&&!mask[y*w+x])y++;roof.push({x:k/samples,y:clamp((box.y1-y+1)/box.height,.18,1)});}
 // Connected dark regions are candidates for relief, not asserted window recognition.
 const dark=new Uint8Array(w*h),seen=new Uint8Array(w*h),features=[],threshold=(average[0]+average[1]+average[2])/3*.65;
 for(let i=0;i<w*h;i++)if(mask[i]&&(pixels[i*4]+pixels[i*4+1]+pixels[i*4+2])/3<threshold)dark[i]=1;
 const q=new Int32Array(w*h);
 for(let start=0;start<w*h;start++){if(!dark[start]||seen[start])continue;let a=0,b=1;q[0]=start;seen[start]=1;let minx=w,miny=h,maxx=0,maxy=0;
 while(a<b){const p=q[a++],x=p%w,y=(p/w)|0;minx=Math.min(minx,x);maxx=Math.max(maxx,x);miny=Math.min(miny,y);maxy=Math.max(maxy,y);for(const n of [x? p-1:-1,x<w-1?p+1:-1,y?p-w:-1,y<h-1?p+w:-1])if(n>=0&&dark[n]&&!seen[n]){seen[n]=1;q[b++]=n;}}
 const fw=maxx-minx+1,fh=maxy-miny+1;
 if(b>12&&fw>3&&fh>3&&fw<box.width*.4&&fh<box.height*.5&&b/(fw*fh)>.32)features.push({x:(minx-box.x0)/box.width,y:1-(maxy-box.y0)/box.height,w:fw/box.width,h:fh/box.height,area:b});
 }
 features.sort((a,b)=>b.area-a.area);
 return {box,average,bands,roof,features:features.slice(0,detail===1?0:detail===2?10:28),coverage:count/(w*h),aspect:box.width/box.height};
}

function makeTrack(kind='club',seed=1,options={}){
 const n=360,points=[],random=rng(seed),phase=random()*TAU,scale=clamp(options.trackLength??1,.75,3),bend=clamp(options.curvature??1,.3,1.6),elevation=clamp(options.elevation??0,0,160),turns=Math.round(clamp(options.turns??8,4,16));
 for(let i=0;i<n;i++){const t=i/n*TAU;let x,z,y=0;
  if(kind==='eight'){x=58*(1.2-.2*bend)*Math.sin(t);z=43*(.8+.2*bend)*Math.sin(2*t);y=5*(1+Math.cos(t));}
  else if(kind==='club'){x=52*Math.sin(t);z=38*(1.15-.15*bend)*Math.cos(t);}
  else if(kind==='urban'){const a=Math.sin(t),b=Math.cos(t),power=2+2*bend,r=1/Math.pow(Math.pow(Math.abs(a)/47,power)+Math.pow(Math.abs(b)/34,power),1/power);x=r*a;z=r*b;}
  else if(kind==='long'){x=(66+9*bend*Math.cos(2*t))*Math.sin(t);z=76*Math.cos(t)+8*bend*Math.sin(2*t);}
  else if(kind==='random'){const r=1+bend*(.11*Math.sin(3*t+phase)+.065*Math.cos(5*t-phase));x=62*r*Math.sin(t);z=53*r*Math.cos(t);}
  else {const r=1+bend*(.16*Math.sin(3*t)+.06*Math.cos(5*t));x=64*r*Math.sin(t);z=48*r*Math.cos(t);}
  // Retain the approved six layouts; additional corner pairs shape their existing outline.
  if(!['club','eight'].includes(kind)){const f=turns/2,amount=(turns-4)/12*.10*bend,wave=1+amount*Math.cos(f*t+(kind==='random'?phase:0));x*=wave;z*=wave;}
  points.push({x:x*scale,z:z*scale,y});
 }
 let length=0;for(let i=0;i<n;i++){const p=points[i],next=points[(i+1)%n],prev=points[(i+n-1)%n],dx=next.x-prev.x,dz=next.z-prev.z,l=Math.hypot(dx,dz);p.tx=dx/l;p.tz=dz/l;p.nx=-p.tz;p.nz=p.tx;p.heading=Math.atan2(p.tx,p.tz);p.s=length;p.segmentLength=Math.hypot(next.x-p.x,next.z-p.z);p.grade=(next.y-p.y)/p.segmentLength;length+=p.segmentLength;}
 let minRadius=Infinity;for(let i=0;i<n;i++){const p=points[i],next=points[(i+1)%n];p.radius=Math.min(1000,p.segmentLength/Math.max(.0001,Math.abs(wrapAngle(next.heading-p.heading))));minRadius=Math.min(minRadius,p.radius);}
 // Keep the tightest generated bend inside the default car's physical turning ability.
 const turnScale=Math.max(1,12/minRadius);if(turnScale>1){for(const p of points){p.x*=turnScale;p.z*=turnScale;p.s*=turnScale;p.segmentLength*=turnScale;p.grade/=turnScale;p.radius*=turnScale;}length*=turnScale;minRadius*=turnScale;}

 // Seeded asymmetric hills: a long eased climb, a shorter descent, and some level road.
 // Frequency counts hills per lap, independent of circuit length. The eight repeats at
 // the crossing so its two decks always retain their ten-metre clearance.
 const hillCount=Math.round(clamp(options.hillFrequency??2,1,8)),hillRandom=rng(seed+5071),hills=Array.from({length:hillCount},(_,i)=>({height:i===0?1:.58+hillRandom()*.42,width:.72+hillRandom()*.24,peak:.57+hillRandom()*.19}));
 for(const p of points){const u=(p.s/length*(kind==='eight'?2:1)*hillCount)%hillCount,index=Math.floor(u),h=hills[index],v=(u-index)/h.width;let a=0;if(v<=1){const f=v<h.peak?v/h.peak:(1-v)/(1-h.peak);a=f*f*(3-2*f);}p.y+=elevation*h.height*a;}
 let steepest=0;for(let i=0;i<n;i++)steepest=Math.max(steepest,Math.abs(points[(i+1)%n].y-points[i].y)/points[i].segmentLength);
 const hillScale=Math.max(1,steepest/.55);if(hillScale>1){for(const p of points){p.x*=hillScale;p.z*=hillScale;p.s*=hillScale;p.segmentLength*=hillScale;p.radius*=hillScale;}length*=hillScale;minRadius*=hillScale;}
 for(let i=0;i<n;i++){const p=points[i];p.grade=(points[(i+1)%n].y-p.y)/p.segmentLength;}
 const requestedWidth=clamp(options.trackWidth??12,6,24),width=Math.min(requestedWidth,Math.max(6,minRadius*1.1));
 const banking=clamp(options.banking??0,0,100)/100,raw=points.map((p,i)=>{const curvature=wrapAngle(points[(i+1)%n].heading-p.heading)/p.segmentLength*hillScale;return Math.sign(curvature)*Math.min(.58,Math.max(0,Math.abs(curvature)-.005)*22)*banking;});
 for(let i=0;i<n;i++){const p=points[i],u=p.s/length*TAU;p.width=width*(1-.18*(.5+.5*Math.sin(u*3+phase)));p.bank=0;for(let j=-5;j<=5;j++)p.bank+=raw[(i+j+n)%n]/11;}

 return{points,n,width,requestedWidth,length,kind,seed,minRadius,hillScale,options:{...options},driving:{maxSpeed:options.maxSpeed??30,acceleration:options.acceleration??12,grip:options.grip??1,steering:options.steering??1,braking:options.braking??25,gravity:options.gravity??1},gates:Array.from({length:12},(_,i)=>({...points[i*n/12],index:i*n/12}))};
}
function nearestTrack(track,x,z,hint){let best=Infinity,result;
 for(let i=0;i<track.n;i++){if(hint&&Number.isFinite(hint.trackIndex)){const delta=Math.abs(i-hint.trackIndex);if(Math.min(delta,track.n-delta)>track.n*.16)continue;}
  const a=track.points[i],b=track.points[(i+1)%track.n],dx=b.x-a.x,dz=b.z-a.z,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz),0,1),px=a.x+dx*t,pz=a.z+dz*t,y=a.y+(b.y-a.y)*t,d=Math.hypot(x-px,z-pz),score=d*d+(hint&&!Number.isFinite(hint.trackIndex)&&Number.isFinite(hint.y)?Math.pow(hint.y-y,2)*2:0);
  if(score<best){best=score;const lateral=(x-px)*a.nx+(z-pz)*a.nz,bank=a.bank+(b.bank-a.bank)*t;result={...a,x:px,z:pz,centreY:y,y:y+Math.tan(bank)*lateral,bank,width:a.width+(b.width-a.width)*t,distance:d,lateral,index:i,t,s:a.s+t*a.segmentLength};}}
 return result;
}
function newCar(track,grid=0){const index=(3-grid*3+track.n)%track.n,p=track.points[index],lane=grid?(grid%2?1:-1)*2:0;return{x:p.x+p.nx*lane,y:p.y+Math.tan(p.bank)*lane,z:p.z+p.nz*lane,heading:p.heading,speed:0,steer:0,collision:0,vx:0,vz:0,vy:0,groundY:p.y,grounded:true,trackIndex:index,pitch:0,roll:-p.bank};}
function offroadHeight(track,x,z){return groundHeight(track,x,z);}
function needsRecovery(car,track){if(car.hoverFree)return !Number.isFinite(car.y)||nearestTrack(track,car.x,car.z).distance>2000;const n=nearestTrack(track,car.x,car.z,car);return !Number.isFinite(car.y)||car.y<n.centreY-25||car.y< -15||n.distance>200;}
function drive(car,input,dt,track){
 car.hoverActive=!!input.hoverMode;car.hoverFree=input.hoverMode==='free';dt=clamp(dt,0,1/30);const params=track.driving||{maxSpeed:30,acceleration:12,grip:1,steering:1,braking:25,gravity:1},prev={x:car.x,y:car.y,z:car.z},near=nearestTrack(track,car.x,car.z,car),wasGrounded=car.grounded,off=Math.abs(near.lateral)>near.width/2;
 const throttle=clamp(input.throttle||0,-1,1),brake=!!input.brake,top=params.maxSpeed;
 let accel=throttle*(throttle*car.speed< -1?params.braking:params.acceleration*Math.max(1,params.maxSpeed/45));if(brake)accel-=Math.sign(car.speed)*params.braking;
 accel-=car.speed*.28;if(!throttle&&!brake)accel-=Math.sign(car.speed)*1.7;
 if(car.grounded&&!off){let slope=near.grade*9.81*params.gravity*Math.cos(wrapAngle(car.heading-near.heading));if(slope*(Math.sign(car.speed)||throttle||1)>0)slope=0;accel-=slope;}
 const old=car.speed;car.speed=clamp(car.speed+accel*dt,-Math.min(10,top*.4),top);if((brake||!throttle)&&old*car.speed<0)car.speed=0;
 car.steer+=(clamp(input.steer||0,-1,1)-car.steer)*Math.min(1,dt*8);
 car.heading-=car.steer*(brake?.58:.44)*params.steering/(1+Math.abs(car.speed)*.065)*car.speed/3.3*dt*(car.grounded===false&&!car.hoverActive?.25:1);
 const grip=1-Math.exp(-dt*18*params.grip*(car.grounded===false&&!car.hoverActive?.25:1));car.vx=(car.vx??Math.sin(car.heading)*car.speed)*(1-grip)+Math.sin(car.heading)*car.speed*grip;car.vz=(car.vz??Math.cos(car.heading)*car.speed)*(1-grip)+Math.cos(car.heading)*car.speed*grip;
 car.x+=car.vx*dt;car.z+=car.vz*dt;
 const after=nearestTrack(track,car.x,car.z,car),limit=after.width/2-.55;car.trackIndex=after.index;car.collision=Math.max(0,car.collision-dt);
 if(track.options?.barriers!==false&&after.distance>limit&&(wasGrounded||Math.abs(car.y-after.y)<2.5)){const side=Math.sign(after.lateral)||1,nx=after.nx*side,nz=after.nz*side;car.x=after.x+nx*limit;car.z=after.z+nz*limit;const outward=car.vx*nx+car.vz*nz;
  if(outward>0){car.vx-=nx*outward*1.15;car.vz-=nz*outward*1.15;const speed=Math.hypot(car.vx,car.vz);if(speed>.15)car.heading=Math.atan2(car.vx,car.vz)+(car.speed<0?Math.PI:0);car.speed=Math.sign(car.speed)*speed;car.steer*=.25;car.collision=.18;}
 }
 const onRoad=after.distance<=after.width/2+.2||(track.options?.barriers!==false&&!car.hoverFree),ground=onRoad?after.centreY+Math.tan(after.bank)*clamp(after.lateral,-after.width/2,after.width/2):offroadHeight(track,car.x,car.z);

 car.y??=after.y;if(input.hoverMode)stepHover(car,input,dt,ground);else{
 car.y??=after.y;car.vy=(car.vy||0)-9.81*params.gravity*dt;car.y+=car.vy*dt;
 if(car.y<=ground+.025||(onRoad&&wasGrounded&&params.gravity>=.6)){car.y=ground;car.vy=clamp((ground-(car.groundY??ground))/Math.max(dt,.0001),-40,40);car.grounded=true;}else car.grounded=false;}

 car.groundY=ground;car.roll=((car.roll||0)+(-(onRoad?after.bank:0)*Math.cos(wrapAngle(car.heading-after.heading))-(car.roll||0))*Math.min(1,dt*10));car.pitch+=(Math.atan(onRoad?after.grade:0)*(Math.cos(wrapAngle(car.heading-after.heading)))-car.pitch)*Math.min(1,dt*8);
 return{prev,offroad:off,near:after};
}
function newRace(options={}){return{elapsed:0,lap:1,laps:clamp(options.laps??3,1,20),mode:options.raceMode||'time',nextGate:1,passedGates:0,lapStarted:0,lapTimes:[],finished:false,penalties:0};}
function advanceRace(race,prev,car,track,dt){
 if(race.finished)return;race.elapsed+=dt;const g=track.gates[race.nextGate],before=(prev.x-g.x)*g.tx+(prev.z-g.z)*g.tz,after=(car.x-g.x)*g.tx+(car.z-g.z)*g.tz;
 if(before<0&&after>=0&&Math.hypot(car.x-prev.x,car.z-prev.z)<5){const u=-before/(after-before),cx=prev.x+(car.x-prev.x)*u,cz=prev.z+(car.z-prev.z)*u,lateral=Math.abs((cx-g.x)*g.nx+(cz-g.z)*g.nz),cy=prev.y===undefined||car.y===undefined?g.y:prev.y+(car.y-prev.y)*u;
 if(lateral<=(g.width||track.width)/2+1.5&&Math.abs(cy-g.y-Math.tan(g.bank||0)*((cx-g.x)*g.nx+(cz-g.z)*g.nz))<3){race.passedGates++;if(race.nextGate===0){race.lapTimes.push(race.elapsed-race.lapStarted);race.lapStarted=race.elapsed;if(race.lap===race.laps&&race.mode!=='free')race.finished=true;else race.lap++;}race.nextGate=(race.nextGate+1)%track.gates.length;}}
}
function resetCar(car,race,track){const last=(race.nextGate+track.gates.length-1)%track.gates.length,index=(track.gates[last].index+3)%track.n,p=track.points[index];Object.assign(car,{hoverHeight:0,hoverVelocity:0,hoverActive:false,hoverFree:false,x:p.x,y:p.y,z:p.z,heading:p.heading,speed:0,steer:0,vx:0,vz:0,vy:0,grounded:true,groundY:p.y,trackIndex:index,pitch:Math.atan(p.grade),roll:-p.bank});race.elapsed+=5;race.penalties+=5;}
function trackPointAt(track,distance){const s=(distance%track.length+track.length)%track.length;let lo=0,hi=track.n-1;while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(track.points[mid].s>s)hi=mid-1;else lo=mid;}const a=track.points[lo],b=track.points[(lo+1)%track.n],t=(s-a.s)/a.segmentLength;return{...a,x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,y:a.y+(b.y-a.y)*t};}
function opponentInput(car,track,others,elapsed,options={}){
 const near=nearestTrack(track,car.x,car.z,car),look=7+Math.abs(car.speed)*.48,ahead=others.some(o=>o!==car&&Math.abs((o.y||0)-car.y)<2&&(o.x-car.x)*near.tx+(o.z-car.z)*near.tz>0&&(o.x-car.x)*near.tx+(o.z-car.z)*near.tz<14&&Math.abs((o.x-car.x)*near.nx+(o.z-car.z)*near.nz)<2.3);
 const id=car.aiId||0,home=(id%2?1:-1)*Math.min(1.3,near.width*.12),lane=ahead?(id%2?1:-1)*Math.min(3,near.width/2-1.4):home;car.aiLane=(car.aiLane||0)+(lane-(car.aiLane||0))*.025;
 const target=trackPointAt(track,near.s+look),x=target.x+target.nx*car.aiLane,z=target.z+target.nz*car.aiLane,delta=wrapAngle(Math.atan2(x-car.x,z-car.z)-car.heading),radius=Math.min(near.radius,target.radius,trackPointAt(track,near.s+look*2).radius),difficulty=options.difficulty||'normal',pace=difficulty==='easy'?14:difficulty==='hard'?24:19;
 let speed=Math.min(track.driving.maxSpeed*.9,pace,Math.sqrt(Math.max(radius,4)*5.5*track.driving.grip));let steer=clamp(-delta*4.3/track.driving.steering,-1,1),brake=car.speed>speed+1;
 const slot=Math.floor(elapsed/8),mistake=options.badDrivers&&elapsed%8<.7&&(hash(`${id}:${slot}`)%4===0);if(mistake){speed=4;brake=true;steer+=(id%2?1:-1)*.35;car.badDecision=true;}else car.badDecision=false;
 return{throttle:car.speed<speed?1:0,steer:clamp(steer,-1,1),brake};
}
function resolveCarContacts(cars){let contacts=0;for(let i=0;i<cars.length;i++)for(let j=i+1;j<cars.length;j++){const a=cars[i],b=cars[j],dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);if(d<2.05&&Math.abs((a.y||0)-(b.y||0))<1.7){const nx=d>1e-6?dx/d:1,nz=d>1e-6?dz/d:0,push=(2.07-d)/2;a.x-=nx*push;a.z-=nz*push;b.x+=nx*push;b.z+=nz*push;const closing=((b.vx||0)-(a.vx||0))*nx+((b.vz||0)-(a.vz||0))*nz;if(closing<-.3){const impulse=-closing*.55;a.vx=(a.vx||0)-nx*impulse;a.vz=(a.vz||0)-nz*impulse;b.vx=(b.vx||0)+nx*impulse;b.vz=(b.vz||0)+nz*impulse;a.speed*=.94;b.speed*=.94;}a.collision=b.collision=.3;contacts++;}}return contacts;}
function raceProgress(car,race,track){if(race.finished)return 1e8-race.elapsed;const previous=(race.nextGate+11)%12,g=track.gates[previous],near=nearestTrack(track,car.x,car.z,car);let delta=near.s-g.s;if(delta>track.length/2)delta-=track.length;if(delta< -track.length/2)delta+=track.length;const next=track.gates[race.nextGate],sector=(next.s-g.s+track.length)%track.length;return race.passedGates*1000+clamp(delta/sector,-.9,.99)*1000;}
function formatTime(t){return`${Math.floor(t/60)}:${(t%60).toFixed(2).padStart(5,'0')}`;}
function validateProject(p){
 if(!p||p.format!=='flatpack-racer'||p.version!==1)throw Error('This is not a FLATPACK RACER V0.1 project.');
 if(!Array.isArray(p.photos)||!p.photos.length)throw Error('A project needs at least one photograph.');
 if(!['harbour','club','long','eight','country','urban','random'].includes(p.settings?.track)||![1,2,3].includes(p.settings?.detail)||!['photo','colour','wire'].includes(p.settings?.style)||!['coastal','pastel','mono','warm'].includes(p.settings?.palette))throw Error('Invalid project settings.');
 if(!Number.isFinite(p.settings.depth)||p.settings.depth<.2||p.settings.depth>1.5)throw Error('Invalid building depth.');
 for(const a of p.photos){if(!Number.isInteger(a.w)||!Number.isInteger(a.h)||a.w<2||a.h<2||a.w>512||a.h>512||!Array.isArray(a.mask)||a.mask.length!==a.w*a.h||a.mask.some(v=>v!==0&&v!==1))throw Error('Invalid photo selection.');if(typeof a.original!=='string'||a.original.length>28000000||!/^data:image\/(jpeg|png|webp);base64,/.test(a.original))throw Error('Invalid source photograph.');if(!Number.isFinite(a.rotation)||a.rotation%90||a.rotation<0||a.rotation>270)throw Error('Invalid photo orientation.');maskBounds(a.mask,a.w,a.h);}
 return p;
}

// A hand-prepared selection for the bundled OpenCV example only. User photos use selectForeground.
function demoSelection(w,h){const m=new Uint8Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(x/w>=.188&&y/h>=Math.max(0,.616-1.446*x/w)&&y/h<.89)m[y*w+x]=1;return m;}

// Three r128 Material.copy JSON-serialises userData. Resource references must stay live objects.
function clonePhotoMaterial(source){
 const material=new source.constructor();
 material.copy(Object.create(source,{userData:{value:{}}}));
 material.userData=Object.fromEntries(Object.entries(source.userData).map(([key,value])=>[key,value?.isColor?value.clone():value]));
 // A cached material can currently be illuminated. Its clone must retain the original daytime base.
 if(source._nightBase){material.emissive.copy(source._nightBase.colour);material.emissiveMap=source._nightBase.map;material.emissiveIntensity=source._nightBase.intensity;}
 return material;
}
function collectResources(group,result=new Set()){
 group?.traverse(object=>{if(object.geometry)result.add(object.geometry);for(const material of object.material?(Array.isArray(object.material)?object.material:[object.material]):[]){result.add(material);for(const value of Object.values(material))if(value?.isTexture)result.add(value);for(const key of ['photo','basePhoto'])if(material.userData?.[key])result.add(material.userData[key]);if(material._nightBase?.map)result.add(material._nightBase.map);}});
 return result;
}
function disposeResources(resources,keep=new Set()){for(const resource of resources)if(!keep.has(resource))resource.dispose();}
function disposeGroups(groups,keep=new Set(),retired=new Set()){for(const group of groups)collectResources(group,retired);disposeResources(retired,keep);for(const group of groups)group?.parent?.remove(group);}

function cameraFloor(world,x,z,car){const n=nearestTrack(world.track,x,z,car),ground=world.ground?.heightAt?.(x,z)??-1;return Math.max(ground+.65,n.distance<n.width/2+1?n.y+.55:-Infinity);}
function protectDrivingCamera(world,camera,car,mode){if(!world.track)return;let lift=Math.max(0,cameraFloor(world,camera.position.x,camera.position.z,car)-camera.position.y);for(const t of [.2,.4,.6,.8]){const x=camera.position.x+(car.x-camera.position.x)*t,z=camera.position.z+(car.z-camera.position.z)*t,line=camera.position.y*(1-t)+(car.y+1.2)*t;lift=Math.max(lift,(cameraFloor(world,x,z,car)-line)/(1-t));}if(lift>0){camera.position.y+=lift;if(['behind','cinematic'].includes(mode))camera.lookAt(car.x+Math.sin(car.heading)*8,car.y+1.2,car.z+Math.cos(car.heading)*8);}camera.updateMatrixWorld(true);}
function roadPhotoMapping(photo,width,config,fit){const turn=((Math.round((config.rotation||0)/90)%4)+4)%4,aspect=(turn%2?photo.h/photo.w:photo.w/photo.h)/(width/12);let x=aspect,y=1;const factor=fit==='fill'?Math.min(x,y):Math.max(x,y);return{x:x/factor,y:y/factor,turn,repeat:config.repeat/config.scale};}
function configureRoadPhoto(world){const m=world.road?.material,photo=world.photos.find(p=>p.id===world.surfaces?.road?.photoId);if(!m||!photo)return;const Q=globalThis.THREE,a=roadPhotoMapping(photo,world.track?.width||world.settings.trackWidth||12,world.surfaces.road,world.settings.roadFit||'fit');m.userData.roadUniforms ||= {fpRoadScale:{value:new Q.Vector2()},fpRoadTurn:{value:0},fpRoadRepeat:{value:1},fpRoadOffset:{value:new Q.Vector2()}};const u=m.userData.roadUniforms;u.fpRoadScale.value.set(a.x,a.y);u.fpRoadTurn.value=a.turn;u.fpRoadRepeat.value=a.repeat;u.fpRoadOffset.value.set(world.surfaces.road.offsetX,world.surfaces.road.offsetY);
 m.userData.compileRoad=shader=>{Object.assign(shader.uniforms,u);shader.vertexShader='varying vec2 fpRoadUv;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfpRoadUv=uv;');shader.fragmentShader='varying vec2 fpRoadUv;uniform vec2 fpRoadScale;uniform vec2 fpRoadOffset;uniform float fpRoadTurn;uniform float fpRoadRepeat;\n'+shader.fragmentShader;shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#ifdef USE_MAP
 vec2 rp=vec2(fpRoadUv.y,fract(fpRoadUv.x*10.0/12.0*fpRoadRepeat));rp=(rp-0.5)/fpRoadScale+0.5;float visible=step(0.0,rp.x)*step(rp.x,1.0)*step(0.0,rp.y)*step(rp.y,1.0);
 if(fpRoadTurn>2.5)rp=vec2(1.0-rp.y,rp.x);else if(fpRoadTurn>1.5)rp=vec2(1.0-rp.x,1.0-rp.y);else if(fpRoadTurn>0.5)rp=vec2(rp.y,1.0-rp.x);
 vec4 roadPixel=mapTexelToLinear(texture2D(map,rp+fpRoadOffset));diffuseColor*=mix(vec4(0.053,0.078,0.080,1.0),roadPixel,visible);
 #endif`);};m._flatpackQuality=null;m.needsUpdate=true;
}

function assignWorldPhotos(state,reroll=false){if(!state.photos.length)return;const roles=['road','sky','ground','landmark','tunnel','billboards'],ids=new Set(state.photos.map(photoId)),offset=reroll?(state.worldSeed||0):0;for(const [i,role]of roles.entries()){const s=state.surfaces[role];if(s.manual)continue;if(reroll||!s.photoId||!ids.has(s.photoId)){s.photoId=photoId(state.photos[(i+offset)%state.photos.length]);s.manual=false;}}}
function focusPreviewPoint(preview,point){const Q=globalThis.THREE,target=new Q.Vector3(point.x,point.y+2,point.z),offset=preview.camera.position.clone().sub(preview.controls.target);if(offset.length()<4)offset.set(18,12,18);offset.setLength(Math.min(45,Math.max(8,offset.length())));preview.controls.target.copy(target);preview.camera.position.copy(target).add(offset);preview.camera.lookAt(target);preview.camera.updateProjectionMatrix();preview.controls.update();}
function bindPreviewNavigation(){
 $('preview-reset').onclick=()=>{$('follow-surface').checked=true;smartFocus(state.previewContext||'circuit');};
 $('preview-along').oninput=()=>{if(!editorPreview)return;$('follow-surface').checked=false;state.previewMode='orbit';editorPreview.mode='orbit';editorPreview.track=track;focusPreviewPoint(editorPreview,trackPointAt(track,Number($('preview-along').value)/100*track.length));};
 $('editor-preview').addEventListener('dblclick',e=>{if(!editorPreview||['vehicle','interior'].includes(state.previewMode))return;const r=$('editor-preview').getBoundingClientRect();editorPreview.ray.setFromCamera({x:(e.clientX-r.left)/r.width*2-1,y:-(e.clientY-r.top)/r.height*2+1},editorPreview.camera);const hit=editorPreview.ray.intersectObjects([world.road,world.ground],true)[0];if(hit){$('follow-surface').checked=false;state.previewMode='orbit';editorPreview.mode='orbit';focusPreviewPoint(editorPreview,hit.point);}});
 $('randomise-photos').onclick=()=>busy('Reassigning automatic world photographs…',async()=>{recordWorldChange();state.worldSeed++;assignWorldPhotos(state,true);await generate();message('Automatic world photos changed. Your manual choices and vehicle are kept.');});
 DESCRIPTIONS['preview-along']=['Start','First quarter','Half way','Last quarter','Back to start'];
}

function stepHover(car,input,dt,ground){const free=input.hoverMode==='free',ceiling=free?180:2.1,desired=clamp(input.lift||0,-1,1)*(free?12:2.5);car.hoverVelocity=(car.hoverVelocity||0)+(desired-(car.hoverVelocity||0))*(1-Math.exp(-dt*3));car.hoverHeight=clamp((car.hoverHeight||0)+car.hoverVelocity*dt,.15,ceiling);if(car.hoverHeight===ceiling&&car.hoverVelocity>0||car.hoverHeight===.15&&car.hoverVelocity<0)car.hoverVelocity=0;const target=ground+car.hoverHeight;car.y=Math.max(ground+.15,car.y+(target-car.y)*(1-Math.exp(-dt*9)));if(!free)car.y=Math.min(car.y,ground+2.1);car.vy=car.hoverVelocity;car.grounded=false;}
function refreshHoverControls(){$('hover-options').hidden=state.settings.carShape!=='hover';}

// Shared boundary coordinates remove overlaps and gaps at bends. Images have complete 0–1 UVs.
function connectedObjects(photos,settings,track){
 const average=photos.reduce((n,p)=>n+proportionalBuildingSize(p.w/p.h,settings).width,0)/photos.length,count=clamp(Math.ceil(track.length/Math.max(3,average)),12,500),out=[];
 for(const side of [-1,1])for(let i=0;i<count;i++){const p=trackPointAt(track,(i+.5)/count*track.length),photo=photos[Math.floor((i+(side===1?count:0))/Math.max(1,settings.repetition))%photos.length],offset=track.width/2+4;
 out.push({id:`auto-${out.length}`,type:'building',auto:true,photoId:photoId(photo),x:p.x+p.nx*offset*side,y:0,z:p.z+p.nz*offset*side,rotation:Math.atan2(-p.nx*side,-p.nz*side),scale:1,sx:1,sy:1,sz:1,width:10,text:'',connection:{start:i/count,end:(i+1)/count,side}});}
 return out;
}
function streetBoundary(track,fraction,side,depth,settings,ground){const p=trackPointAt(track,fraction*track.length),offset=track.width/2+4,front={x:p.x+p.nx*offset*side,z:p.z+p.nz*offset*side},back={x:p.x+p.nx*(offset+depth)*side,z:p.z+p.nz*(offset+depth)*side},floor=submergedBase(Math.max(p.y,ground(front.x,front.z)+.05,ground(back.x,back.z)+.05),Math.max(ground(front.x,front.z),ground(back.x,back.z)),settings.height,(settings.submergence||0)/100),Q=globalThis.THREE;
 const up=new Q.Vector3(settings.sceneryIncline==='follow'?-p.tx*p.grade:0,1,settings.sceneryIncline==='follow'?-p.tz*p.grade:0).normalize();return{front:new Q.Vector3(front.x,floor,front.z),back:new Q.Vector3(back.x,floor,back.z),up};}
function connectBuilding(world,data,group,photo){const Q=globalThis.THREE,{start,end,side}=data.connection,depth=group.userData.depth,a=streetBoundary(world.track,start,side,depth,world.settings,world.ground.heightAt),b=streetBoundary(world.track,end,side,depth,world.settings,world.ground.heightAt),width=a.front.distanceTo(b.front),height=width/(group.userData.analysis?.aspect||photo.w/photo.h),origin=new Q.Vector3(data.x,0,data.z),rotation=new Q.Matrix4().makeRotationY(-data.rotation),local=p=>p.clone().sub(origin).applyMatrix4(rotation),at=a.front.clone().addScaledVector(a.up,height),bt=b.front.clone().addScaledVector(b.up,height),ab=a.back.clone().addScaledVector(a.up,height),bb=b.back.clone().addScaledVector(b.up,height);
 function geometry(quads){const v=[],uv=[],idx=[];for(const quad of quads){const n=v.length/3;quad.forEach(p=>v.push(...local(p).toArray()));uv.push(0,0,1,0,1,1,0,1);idx.push(n,n+1,n+2,n,n+2,n+3);}const g=new Q.BufferGeometry();g.setAttribute('position',new Q.Float32BufferAttribute(v,3));g.setAttribute('uv',new Q.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;}
 // No internal end caps or solid front behind the photographic face: no coincident surfaces.
 group.children[0].geometry=geometry([[b.back,a.back,ab,bb],[at,bt,bb,ab],[a.back,b.back,b.front,a.front]]);group.children[0].material=clonePhotoMaterial(Array.isArray(group.children[0].material)?group.children[0].material[0]:group.children[0].material);group.children[0].material.side=Q.DoubleSide;
 group.children[1].geometry=geometry([[a.front,b.front,bt,at]]);group.children[1].position.set(0,0,0);
 group.userData.width=width;group.userData.height=height;group.userData.connected=true;group.userData.supportCorners=[a.front,b.front,b.back,a.back].map(p=>local(p).toArray());group.userData.streetEdges=[a.front.toArray(),b.front.toArray()];
}
function sceneryRotation(group,data,settings,track){const near=nearestTrack(track,data.x,data.z),grade=settings.sceneryIncline==='follow'&&!data.landmark?near.grade||0:0,across=grade*(Math.cos(data.rotation)*near.tx-Math.sin(data.rotation)*near.tz),forward=grade*(Math.sin(data.rotation)*near.tx+Math.cos(data.rotation)*near.tz);group.rotation.set(-Math.atan(forward),data.rotation,Math.atan(across),'YXZ');}
// Unique bent panels are merged by photographic material, sharing textures and bounding draw count by collection size.
function batchConnectedStreets(world){const Q=globalThis.THREE,sets=new Map();world.connectedBatches=[];for(const [index,data]of world.objects.entries()){if(!data.connection)continue;const group=world.objectMap.get(data.id);group.updateMatrixWorld(true);group.userData.batched=true;group.visible=false;for(const source of group.children){const material=Array.isArray(source.material)?source.material[0]:source.material,key=[data.photoId,source===group.children[1]?'face':'shell',material.wireframe,material.map?.uuid||''].join(':');if(!sets.has(key))sets.set(key,{material,sources:[]});sets.get(key).sources.push(source);}}
 for(const {material,sources}of sets.values()){const p=[],n=[],uv=[];for(const source of sources){const g=source.geometry.clone().applyMatrix4(source.matrixWorld),flat=g.index?g.toNonIndexed():g;p.push(...flat.attributes.position.array);n.push(...flat.attributes.normal.array);uv.push(...flat.attributes.uv.array);if(flat!==g)flat.dispose();g.dispose();}const g=new Q.BufferGeometry();g.setAttribute('position',new Q.Float32BufferAttribute(p,3));g.setAttribute('normal',new Q.Float32BufferAttribute(n,3));g.setAttribute('uv',new Q.Float32BufferAttribute(uv,2));g.computeBoundingSphere();const m=new Q.Mesh(g,material);m.userData.sceneryBatch=true;world.objectRoot.add(m);world.connectedBatches.push(m);}
}

const TERRAIN_MODES=['void','landscape','mountains','desert','canyon','islands','crater','photo'];
function sculptedHeight(mode,x,z,s={}){if(mode==='void'||mode==='photo')return-.3;const scale=s.terrainScale||1,height=s.terrainHeight||1,v=(s.terrainVariation??45)/100,X=x/scale,Z=z/scale,noise=Math.sin(X*.037+1.2)*Math.cos(Z*.029-.7)*v;let y=-.3;
 if(mode==='landscape')y=9*Math.sin(X*.014)*Math.cos(Z*.017)+noise*5-3;
 if(mode==='mountains')y=Math.pow(Math.abs(Math.sin(X*.012+.8)*Math.cos(Z*.016)+v*.55*Math.sin((X+Z)*.031)),2)*55-10;
 if(mode==='desert')y=13*Math.pow(.5+.5*Math.sin(X*.027+Math.sin(Z*.012)*(1+v)),2)+noise*2-4;
 if(mode==='canyon'){const edge=Math.abs(Z-28*Math.sin(X*.012)),rim=clamp((edge-23)/28,0,1);y=-32+(rim*rim*(3-2*rim))*55+noise*7;}
 if(mode==='islands'){const ridge=Math.sin(X*.018+.8)*Math.cos(Z*.021-.2)+noise*.28;y=48*Math.pow(Math.max(0,ridge),.65)-25;}
 if(mode==='crater'){const r=Math.hypot(X,Z),rim=Math.exp(-Math.pow((r-115)/25,2));y=-26*Math.exp(-Math.pow(r/92,4))+rim*34+noise*7;}
 return y*height;
}
function terrainColour(mode){return{landscape:0x89998b,mountains:0x969e9a,desert:0xc9b99b,canyon:0xb7a390,islands:0xa4b6ac,crater:0x9a9691}[mode]||0x91a694;}
// Small previews are sampled from the same height functions as the actual landscape.
function terrainThumbnail(mode){const lines=[],colours={void:'#cadbd8',landscape:'#a5b39e',mountains:'#a7aeaf',desert:'#d2bd97',canyon:'#c9a889',islands:'#9abcb0',crater:'#b0a5ad',photo:'#c0a79e'};for(let row=0;row<7;row++){const points=[];for(let j=0;j<26;j++){const x=(j/25-.5)*360,z=(row/6-.5)*360,h=sculptedHeight(mode,x,z);points.push(`${(j/25*112+row*2).toFixed(1)},${(47+row*4-h*.48).toFixed(1)}`);}lines.push(`<polyline points="${points.join(' ')}" fill="none" stroke="#394b47" stroke-width="1" opacity=".65"/>`);}return 'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="128" height="80" viewBox="0 0 128 80"><rect width="128" height="80" fill="${colours[mode]}"/>${lines.join('')}</svg>`);}
function bindTerrainChoices(){const container=$('terrain-choices');for(const mode of TERRAIN_MODES){const b=document.createElement('button');b.type='button';b.dataset.terrain=mode;const img=document.createElement('img');img.src=terrainThumbnail(mode);img.alt='';const label=document.createElement('span');label.textContent=mode==='photo'?'PHOTOGRAPH':mode.toUpperCase();b.append(img,label);b.onclick=()=>{$('groundMode').value=mode;$('groundMode').onchange();};container.append(b);}refreshTerrainChoices();}
function refreshTerrainChoices(){const mode=state.settings.groundMode;$('terrain-shape-controls').hidden=['void','photo'].includes(mode);for(const b of document.querySelectorAll('[data-terrain]'))b.setAttribute('aria-pressed',String(b.dataset.terrain===mode));}

function burialAmount(data,settings,track){const override=data.submergence!==undefined&&data.submergence>=0,amount=(override?data.submergence:settings.submergence||0)/100,noise=hash(data.id+':burial')/4294967296;let value=amount*(override?1:.78+.22*noise);if(!override&&nearestTrack(track,data.x,data.z).distance<track.width/2+28&&hash(data.id)%4===0)value=Math.min(value,.3);return clamp(value,0,.95);}
function submergedBase(base,ground,height,amount){return base-Math.max(0,base-ground)*Math.min(1,amount*4)-height*amount;}
function buryPhotograph(world,data,group){if(data.type!=='building')return;const amount=burialAmount(data,world.settings,world.track);if(!amount)return;const ground=world.ground.heightAt(data.x,data.z),height=group.userData.height*group.scale.y;group.position.y=submergedBase(group.position.y,ground,height,amount);const tilt=(hash(data.id+':lean')/4294967296-.5)*.22*amount;group.rotation.x+=tilt;group.rotation.z-=tilt*.7;group.userData.baseY=group.position.y;}
function refreshSubmergence(){const o=state.objects.find(o=>o.id===state.selectedObject);$('object-submergence-row').hidden=!o||o.type!=='building';if(o){$('object-submergence').value=o.submergence>=0?o.submergence:state.settings.submergence;$('object-burial-inherit').textContent=o.submergence>=0?'Use world setting':'Using world setting';describeSlider('object-submergence');}}
function bindSubmergence(){let gesture=false;$('object-submergence').oninput=()=>{if(!gesture){recordWorldChange();gesture=true;}changeObject('submergence',Number($('object-submergence').value),false);refreshSubmergence();smartFocus('object');};$('object-submergence').onchange=()=>gesture=false;$('object-burial-inherit').onclick=()=>{changeObject('submergence',-1);refreshSubmergence();};}

function skyColours(settings){const Q=globalThis.THREE,top=new Q.Color(settings.skyColour||'#92afa9'),horizon=top.clone();if(settings.skyHorizon==='darker')horizon.multiplyScalar(.55);else if(settings.skyHorizon==='complementary'){const hsl={};top.getHSL(hsl);horizon.setHSL((hsl.h+.5)%1,hsl.s*.65,Math.min(.85,hsl.l+.1));}else horizon.lerp(new Q.Color(0xf2f0e7),.65);return{top,horizon};}
function skyPixels(settings){const {top,horizon}=skyColours(settings),data=new Uint8ClampedArray(2*128*4);for(let y=0;y<128;y++){const t=Math.pow(Math.abs(y/127-.5)*2,.65),c=horizon.clone().lerp(top,t);for(let x=0;x<2;x++){const i=(y*2+x)*4;data[i]=c.r*255;data[i+1]=c.g*255;data[i+2]=c.b*255;data[i+3]=255;}}return data;}
function configureSky(world){const Q=globalThis.THREE,s=world.settings,mode=s.skyMode||'photo';let texture=null;
 if(mode==='photo')texture=world.surfaceTexture('sky',world.surfaces.sky);
 if(mode==='gradient'){const key=s.skyColour+':'+s.skyHorizon;if(world.skyGradientKey!==key){world.skyGradient?.dispose();const canvas=document.createElement('canvas');canvas.width=2;canvas.height=128;const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(2,128);pixels.data.set(skyPixels(s));ctx.putImageData(pixels,0,0);world.skyGradient=new Q.CanvasTexture(canvas);world.skyGradient.encoding=Q.sRGBEncoding;world.skyGradientKey=key;}texture=world.skyGradient;}else if(world.skyGradient){world.skyGradient.dispose();world.skyGradient=null;world.skyGradientKey=null;}
 const enabled=mode!=='photo'||!!texture;if(world.sky&&!enabled){world.sky.material.dispose();world.sky.geometry.dispose();world.scene.remove(world.sky);world.sky=null;}if(enabled&&!world.sky){world.sky=new Q.Mesh(new Q.SphereGeometry(700,32,16),new Q.MeshBasicMaterial({side:Q.BackSide,depthWrite:false,fog:false}));world.sky.renderOrder=-10;world.scene.add(world.sky);}if(world.sky){world.sky.material.map=texture;world.sky.material.color.set(mode==='solid'?s.skyColour:0xffffff);world.sky.material.needsUpdate=true;world.sky.scale.setScalar((world.camera?.far||600)/800);}return texture;
}
function applySkyPalette(world){const Q=globalThis.THREE,s=world.settings,active=s.skyMode&&s.skyMode!=='photo',amount=active?s.skyInfluence||0:0,{top,horizon}=skyColours(s),seen=new Set();if(active){world.scene.background.copy(s.skyMode==='solid'?top:horizon);world.scene.fog?.color.copy(world.scene.background);}world.static?.traverse(o=>{for(const m of o.material?(Array.isArray(o.material)?o.material:[o.material]):[]){if(seen.has(m)||!m.color||m.map)continue;seen.add(m);let base=m.userData.tintBase;if(o===world.ground)base=new Q.Color(s.groundMode==='void'?s.voidColour:terrainColour(s.groundMode));else if(!base){base=m.color.clone();m.userData.tintBase=base;}m.color.copy(base).lerp(top,amount);}});if(world.hemi&&active)world.hemi.color.lerp(top,amount*.6);if(world.sun&&active)world.sun.color.lerp(top,amount*.4);}
function refreshSkyControls(){const mode=state.settings.skyMode||'photo';$('sky-colour-controls').hidden=mode==='photo';$('sky-gradient-choice').hidden=mode!=='gradient';$('skyTiling').parentElement.hidden=mode!=='photo';$('sky-repeat-row').hidden=mode!=='photo'||state.settings.skyTiling==='single';$('sky-softness-control').hidden=mode!=='photo'||!state.surfaces.sky.photoId;}

function gentleFlicker(time,seed,enabled){if(!enabled)return 1;const phase=(seed%10007)/10007*Math.PI*2,gate=Math.max(0,Math.sin(time*.19+phase)-.68)/.32,wave=.5+.5*Math.sin(time*.73+phase*2.7);return 1-.13*gate*wave;}
function averagePhotoLight(photo){const Q=globalThis.THREE,rgb=[0,0,0];let count=0;for(let i=0;i<(photo?.pixels?.length||0);i+=64){rgb[0]+=photo.pixels[i];rgb[1]+=photo.pixels[i+1];rgb[2]+=photo.pixels[i+2];count++;}const color=count?new Q.Color(rgb[0]/count/255,rgb[1]/count/255,rgb[2]/count/255):new Q.Color(0xb6c6bb);const peak=Math.max(color.r,color.g,color.b,.08);return color.multiplyScalar(1/peak).lerp(new Q.Color(0xffffff),.22);}
function applyNight(world){const Q=globalThis.THREE,s=world.settings;if(!world.static||!world.track)return;const night=!!s.night;
 if(night&&!world.nightRig){world.nightRig=new Q.Group();world.nightRig.name='Four pooled night lights';world.headlights=[-.5,.5].map(()=>{const light=new Q.SpotLight(0xfff1da,0,180,.5,.65,1.2);light.castShadow=false;world.nightRig.add(light,light.target);return light;});world.photoLights=[0,1].map(()=>{const light=new Q.PointLight(0xffffff,0,42,1.35);light.castShadow=false;world.nightRig.add(light);return light;});world.scene.add(world.nightRig);}
 if(world.nightRig)world.nightRig.visible=night;
 for(const m of world.nightMaterials||[]){const base=m._nightBase;m.emissive.copy(base.colour);m.emissiveMap=base.map;m.emissiveIntensity=base.intensity;m.needsUpdate=true;}
 world.nightMaterials=[];const seen=new Set();for(const root of [world.objectRoot,world.architectureRoot])root?.traverse(o=>{for(const m of o.material?(Array.isArray(o.material)?o.material:[o.material]):[]){if(seen.has(m)||!m.emissive||!m.map||m.wireframe)continue;seen.add(m);if(!m._nightBase)m._nightBase={colour:m.emissive.clone(),map:m.emissiveMap,intensity:m.emissiveIntensity};if(night){m.emissive.set(0xffffff);m.emissiveMap=m.map;m.emissiveIntensity=.62;m._nightSeed=hash(m.map.uuid);m.needsUpdate=true;world.nightMaterials.push(m);}}});
 const colours=new Map();world.nightSources=(world.objects||[]).filter(o=>o.type==='building'&&world.objectMap.get(o.id)?.userData.height>0).map(data=>{const photo=world.photos.find(p=>p.id===data.photoId);if(!colours.has(data.photoId))colours.set(data.photoId,averagePhotoLight(photo));const g=world.objectMap.get(data.id);g.updateMatrixWorld(true);const bounds=new Q.Box3().setFromObject(g),centre=bounds.getCenter(new Q.Vector3());return{data,color:colours.get(data.photoId),bounds,centre};});world.nightSourceTimer=0;
 if(night){if(world.hemi)world.hemi.intensity=.28*s.lighting;if(world.sun)world.sun.intensity=.07*s.lighting;world.scene.background.multiplyScalar(.13);world.scene.fog?.color.copy(world.scene.background);}
 if(world.sky){world.sky.material.color.set(s.skyMode==='solid'?s.skyColour:0xffffff);if(night)world.sky.material.color.multiplyScalar(.13);}
 if(!night)for(const light of [...(world.headlights||[]),...(world.photoLights||[])])light.intensity=0;
}
function updateNight(world,car,dt){if(!world.settings.night||!world.nightRig)return;world.nightTime=(world.nightTime||0)+dt;const time=world.nightTime;world.headlights.forEach((light,i)=>{light.position.copy(cockpitPoint(car,i? .52:-.52,.85,1.45));light.target.position.copy(cockpitPoint(car,i?7:-7,-1.3,80));light.intensity=3.1;light.target.updateMatrixWorld(true);});
 for(const m of world.nightMaterials)m.emissiveIntensity=.62*gentleFlicker(time,m._nightSeed,world.settings.nightFlicker);
 world.nightSourceTimer-=dt;if(world.nightSourceTimer<=0){world.nightSourceTimer=.3;const visible=world.nightSources.filter(source=>{const g=world.objectMap.get(source.data.id);return g&&source.bounds.max.y>world.ground.heightAt(source.centre.x,source.centre.z)+.5;});visible.sort((a,b)=>Math.hypot(a.data.x-car.x,a.data.z-car.z)-Math.hypot(b.data.x-car.x,b.data.z-car.z));world.activePhotoLights=visible.slice(0,2);}
 world.photoLights.forEach((light,i)=>{const source=world.activePhotoLights?.[i];if(!source){light.intensity=0;return;}const g=world.objectMap.get(source.data.id),Q=globalThis.THREE;light.position.copy(source.centre);light.position.y=Math.min(source.bounds.max.y-.2,Math.max(source.bounds.min.y+Math.min(6,(source.bounds.max.y-source.bounds.min.y)*.45),world.ground.heightAt(source.centre.x,source.centre.z)+1));light.position.x+=Math.sin(source.data.rotation)*((g.userData.depth||0)*g.scale.z/2+1);light.position.z+=Math.cos(source.data.rotation)*((g.userData.depth||0)*g.scale.z/2+1);light.color.copy(source.color);const distance=light.position.distanceTo(new Q.Vector3(car.x,car.y,car.z));light.intensity=distance<85?1.7*gentleFlicker(time,hash(source.data.photoId),world.settings.nightFlicker):0;});
}
function refreshNightControls(){$('night-flicker-row').hidden=!state.settings.night;}

function groundHeight(track,x,z){const s=track.options||{},mode=s.groundMode||'legacy';if(mode==='void')return-.3;const legacy=Math.min(8,s.elevation||0)*.35*Math.sin(x*.045)*Math.cos(z*.035)-.3;if(mode==='legacy')return legacy;const n=nearestTrack(track,x,z),distance=n.distance,road=n.centreY+Math.tan(n.bank||0)*clamp(n.lateral,-n.width/2,n.width/2)-.3;let base=sculptedHeight(mode,x,z,s);
 // Preserve a real overpass in the terrain: the lower deck owns ground at a crossing.
 let roadBase=road;if(track.kind==='eight')for(const p of track.points)if(Math.hypot(x-p.x,z-p.z)<p.width*.8&&p.y-.3<roadBase)roadBase=p.y-.3;
 if(s.roadEnvironment==='terrain'){const edge=Math.max(0,distance-n.width/2),weight=Math.exp(-edge/75);base=base*(1-weight)+roadBase*weight;}
 // A restrained valley protects the photographic street; peaks rise further from the road.
 const shoulder=Math.max(0,distance-n.width/2-55);base=Math.min(base,roadBase+shoulder*shoulder*.012);return base;
}
function createGround(track,material){const G=globalThis.THREE,s=track.options||{},extent=Math.max(...track.points.map(p=>Math.max(Math.abs(p.x),Math.abs(p.z))))*2+500,terrainMode=s.roadEnvironment==='terrain'&&s.groundMode!=='void',divisions=s.groundMode==='void'?1:96,g=new G.PlaneGeometry(extent,extent,divisions,divisions);g.rotateX(-Math.PI/2);const pos=g.attributes.position;for(let i=0;i<pos.count;i++)pos.setY(i,groundHeight(track,pos.getX(i),pos.getZ(i)));if(terrainMode||s.groundMode==='islands'){const indices=[],old=g.index.array,cell=extent/divisions;for(let i=0;i<old.length;i+=3){const ids=[old[i],old[i+1],old[i+2]],x=ids.reduce((v,j)=>v+pos.getX(j),0)/3,z=ids.reduce((v,j)=>v+pos.getZ(j),0)/3,n=nearestTrack(track,x,z);if((!terrainMode||n.distance>n.width/2+cell*1.6)&&(s.groundMode!=='islands'||groundHeight(track,x,z)>-18*(s.terrainHeight||1)))indices.push(...ids);}g.setIndex(indices);}
 g.computeVertexNormals();const mesh=new G.Mesh(g,material);mesh.name='Ground environment';if(s.groundMode==='islands'){const floorGeo=new G.PlaneGeometry(extent,extent);floorGeo.rotateX(-Math.PI/2);floorGeo.translate(0,-40*(s.terrainHeight||1),0);const floor=new G.Mesh(floorGeo,new G.MeshStandardMaterial({color:s.voidColour,roughness:1}));floor.name='Island void floor';mesh.add(floor);}
 if(terrainMode){const v=[],uv=[],idx=[],cell=extent/divisions,bands=18,spread=Math.max(90,cell*3);for(let i=0;i<=track.n;i++){const p=track.points[i%track.n];for(let j=0;j<=bands;j++){const k=(j/bands*2-1)*(p.width/2+spread),x=p.x+p.nx*k,z=p.z+p.nz*k;v.push(x,groundHeight(track,x,z),z);uv.push(x/extent+.5,.5-z/extent);if(i<track.n&&j<bands){const a=i*(bands+1)+j;idx.push(a,a+1,a+bands+1,a+1,a+bands+2,a+bands+1);}}}const collar=new G.BufferGeometry();collar.setAttribute('position',new G.Float32BufferAttribute(v,3));collar.setAttribute('uv',new G.Float32BufferAttribute(uv,2));collar.setIndex(idx);collar.computeVertexNormals();const ribbon=new G.Mesh(collar,material);ribbon.name='Terrain following road';mesh.add(ribbon);}mesh.heightAt=groundMeshSampler(mesh,track,extent);return mesh;
}
function installGroundEffects(material){if(material.userData.groundEffects)return;const uniforms={fpGroundTime:{value:0},fpGroundWarp:{value:0},fpGroundFlow:{value:0}};material.userData.groundEffects=uniforms;material.userData.compileGround=shader=>{Object.assign(shader.uniforms,uniforms);shader.fragmentShader='uniform float fpGroundTime;uniform float fpGroundWarp;uniform float fpGroundFlow;\n'+shader.fragmentShader;shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#ifdef USE_MAP
 vec2 gUV=vUv;float gt=fpGroundTime*fpGroundFlow;
 gUV+=vec2(sin(vUv.y*19.0+gt),cos(vUv.x*17.0-gt*.8))*fpGroundWarp*.16;
 gUV+=vec2(gt*.018,gt*.011);
 vec4 texelColor=texture2D(map,gUV);texelColor=mapTexelToLinear(texelColor);diffuseColor*=texelColor;
 #endif`);};material.onBeforeCompile=material.userData.compileGround;material.customProgramCacheKey=()=> 'ground-photograph-v024';material.needsUpdate=true;}
function refreshGroundControls(){refreshTerrainChoices();const photo=state.settings.groundMode==='photo';$('roadEnvironment').parentElement.hidden=state.settings.groundMode==='void';$('ground-photo-effects').hidden=!photo;$('ground-photo-treatment').hidden=!photo;$('ground-void-colour').hidden=state.settings.groundMode!=='void';}
function bindGroundControls(){bindTerrainChoices();refreshGroundControls();}

// Query the rendered triangles, including shoulder joins, without a raycast through every triangle per object.
function groundMeshSampler(mesh,track,extent){if(track.options.groundMode==='void')return()=>-.3;const cell=Math.max(12,extent/128),bins=new Map();mesh.traverse(node=>{if(!node.isMesh)return;const p=node.geometry.attributes.position,indices=node.geometry.index.array;for(let i=0;i<indices.length;i+=3){const a=indices[i],b=indices[i+1],c=indices[i+2],v=[p.getX(a),p.getZ(a),p.getY(a),p.getX(b),p.getZ(b),p.getY(b),p.getX(c),p.getZ(c),p.getY(c)],den=(v[4]-v[7])*(v[0]-v[6])+(v[6]-v[3])*(v[1]-v[7]);if(Math.abs(den)<1e-8)continue;v.push(den);for(let x=Math.floor(Math.min(v[0],v[3],v[6])/cell);x<=Math.floor(Math.max(v[0],v[3],v[6])/cell);x++)for(let z=Math.floor(Math.min(v[1],v[4],v[7])/cell);z<=Math.floor(Math.max(v[1],v[4],v[7])/cell);z++){const key=x+':'+z;if(!bins.has(key))bins.set(key,[]);bins.get(key).push(v);}}});
 return(x,z)=>{let height=-Infinity;for(const v of bins.get(Math.floor(x/cell)+':'+Math.floor(z/cell))||[]){const a=((v[4]-v[7])*(x-v[6])+(v[6]-v[3])*(z-v[7]))/v[9],b=((v[7]-v[1])*(x-v[6])+(v[0]-v[6])*(z-v[7]))/v[9],c=1-a-b;if(a>=-1e-5&&b>=-1e-5&&c>=-1e-5)height=Math.max(height,a*v[2]+b*v[5]+c*v[8]);}return Number.isFinite(height)?height:groundHeight(track,x,z);};
}

function sceneryCount(settings,track){return Math.round(clamp(settings.density*track.length/285,4,1400));}
function faceScenery(object,track,settings){const p=nearestTrack(track,object.x,object.z),face=Math.atan2(p.x-object.x,p.z-object.z),n=hash(object.id+':'+(settings.orientationSeed||1702))/4294967296;object.rotation=settings.sceneryOrientation==='random'?n*Math.PI*2:settings.sceneryOrientation==='mixed'?(n<.8?face+(n-.4)*.7:n*Math.PI*2):face;}
function batchScenery(world){const Q=globalThis.THREE,sets=new Map();world.sceneryInstances=new Map();world.batchMeshes=[];world.objectRoot.updateMatrixWorld(true);for(const data of world.objects){const group=world.objectMap.get(data.id);if(data.connection||!data.auto||data.type!=='building'||data.landmark)continue;group.traverse(mesh=>{if(!mesh.isMesh||!mesh.visible)return;const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material],key=mesh.geometry.uuid+':'+materials.map(m=>m.uuid).join(',');if(!sets.has(key))sets.set(key,[]);sets.get(key).push({mesh,group,id:data.id});});}
 for(const entries of sets.values()){if(entries.length<3)continue;const mesh=new Q.InstancedMesh(entries[0].mesh.geometry,entries[0].mesh.material,entries.length);mesh.userData.sceneryBatch=true;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(Q.DynamicDrawUsage);entries.forEach((entry,index)=>{mesh.setMatrixAt(index,entry.mesh.matrixWorld);entry.group.userData.batched=true;entry.group.visible=false;if(!world.sceneryInstances.has(entry.id))world.sceneryInstances.set(entry.id,[]);world.sceneryInstances.get(entry.id).push({batch:mesh,index,source:entry.mesh});});world.objectRoot.add(mesh);world.batchMeshes.push(mesh);}
 batchConnectedStreets(world);
}
function updateSceneryInstance(world,id){for(const item of world.sceneryInstances?.get(id)||[]){item.source.updateMatrixWorld(true);item.batch.setMatrixAt(item.index,item.source.matrixWorld);item.batch.instanceMatrix.needsUpdate=true;}}
function cullScenery(world,camera,racing){for(const m of world.connectedBatches||[])m.visible=!racing||m.geometry.boundingSphere.center.distanceTo(camera.position)<world.settings.drawDistance+m.geometry.boundingSphere.radius;const Q=globalThis.THREE,zero=new Q.Matrix4().makeScale(0,0,0);for(const [id,items]of world.sceneryInstances||[]){const group=world.objectMap.get(id),visible=!racing||group.position.distanceTo(camera.position)<world.settings.drawDistance+40;if(group.userData.instanceVisible!==visible){group.userData.instanceVisible=visible;for(const item of items){item.batch.setMatrixAt(item.index,visible?item.source.matrixWorld:zero);item.batch.instanceMatrix.needsUpdate=true;}}group.visible=false;}}

// One shared line buffer: supports remain visible when their photographic meshes are instanced.
function rebuildPhotoStilts(world){
 const Q=globalThis.THREE;if(world.photoStilts){world.photoStilts.parent?.remove(world.photoStilts);world.photoStilts.geometry.dispose();world.photoStilts.material.dispose();}const vertices=[];
 for(const data of world.objects||[]){if(data.type!=='building'||data.landmark)continue;const g=world.objectMap.get(data.id);if(!g)continue;g.updateMatrixWorld(true);const w=g.userData.width/2,d=g.userData.depth/2,corners=[[-w,-d],[w,-d],[w,d],[-w,d]],tops=g.userData.supportCorners?g.userData.supportCorners.map(v=>new Q.Vector3(...v).applyMatrix4(g.matrixWorld)):corners.map(([x,z])=>new Q.Vector3(x,0,z).applyMatrix4(g.matrixWorld));
  const bottoms=tops.map(p=>new Q.Vector3(p.x,Math.min(p.y,world.ground.heightAt?.(p.x,p.z)??groundHeight(world.track,p.x,p.z)),p.z));
  for(let i=0;i<4;i++){const top=tops[i],bottom=bottoms[i],j=(i+1)%4;if(top.y-bottom.y<.6)continue;vertices.push(...bottom.toArray(),...top.toArray());if(top.y-bottom.y>4){vertices.push(...bottom.toArray(),...tops[j].toArray());}vertices.push(...top.toArray(),...tops[j].toArray());}
 }
 const geometry=new Q.BufferGeometry();geometry.setAttribute('position',new Q.Float32BufferAttribute(vertices,3));world.photoStilts=new Q.LineSegments(geometry,new Q.LineBasicMaterial({color:0x51645f,transparent:true,opacity:.7}));world.photoStilts.name='Delicate photographic stilts';world.static.add(world.photoStilts);
}

// Curved cross-section adapted from the earlier buildTrackTunnels, without its environment/physics system.
function architectureSections(track,count,length,offset=0,occupied=[]){
 const sections=[],sector=track.length/Math.max(1,count);for(let i=0;i<count;i++){
  let chosen=null;for(let shorten=0;shorten<6&&!chosen;shorten++){const size=Math.max(3,Math.min(length,sector*.62)*Math.pow(.72,shorten));let best=-Infinity;
   for(let j=0;j<11;j++){const centre=(i+.2+j*.06)*sector+offset,start=centre-size/2,end=centre+size/2;if(start<14||end>track.length-12||occupied.some(q=>start<q.end+5&&end>q.start-5))continue;let score=0,safe=true;
    for(let k=0;k<=8&&safe;k++){const at=start+(end-start)*k/8,p=trackPointAt(track,at),radius=p.width/2+2;score+=Math.min(100,p.radius||100)-p.grade*90;if((p.radius||100)<radius*1.1)safe=false;
     for(const q of track.points){const gap=Math.min(Math.abs(q.s-at),track.length-Math.abs(q.s-at));if(gap<radius*4)continue;if(Math.hypot(q.x-p.x,q.z-p.z)<radius+(q.width/2)+2&&Math.abs(q.y-p.y)<radius+5){safe=false;break;}}
    }if(safe&&score>best){best=score;chosen={start,end,length:size};}
   }
  }if(chosen)sections.push(chosen);
 }return sections;
}
function tunnelGeometry(track,section,start=section.start,end=section.end){const Q=globalThis.THREE,v=[],uv=[],idx=[],around=12,steps=Math.max(2,Math.ceil((end-start)/2));
 for(let i=0;i<=steps;i++){const s=start+(end-start)*i/steps,p=trackPointAt(track,s),radius=p.width/2+2;for(let j=0;j<=around;j++){const angle=j/around*Math.PI,k=Math.cos(angle)*radius;v.push(p.x+p.nx*k,p.y+Math.tan(p.bank)*k+Math.sin(angle)*(radius+2)-.1,p.z+p.nz*k);uv.push((s-start)/(end-start),j/around);if(i&&j){const c=i*(around+1)+j;idx.push(c,c-1,c-around-2,c,c-around-2,c-around-1);}}}
 const geo=new Q.BufferGeometry();geo.setAttribute('position',new Q.Float32BufferAttribute(v,3));geo.setAttribute('uv',new Q.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals();return geo;
}
function architectureTexture(world,photo){return world.surfaceTexture('architecture:'+photo.id,{photoId:photo.id,scale:1,repeat:1,rotation:0,offsetX:0,offsetY:0});}
function buildPhotoTunnels(world,root){const Q=globalThis.THREE,s=world.settings;world.tunnelSections=architectureSections(world.track,s.tunnelCount,12+s.tunnelLength*150);world.tunnelMeshes=[];
 for(const [i,section]of world.tunnelSections.entries()){const parts=s.tunnelMode==='mixed'?Math.max(2,Math.ceil(section.length/18)):1;for(let j=0;j<parts;j++){const photo=s.tunnelMode==='single'?(world.photos.find(p=>p.id===world.surfaces?.tunnel.photoId)||world.photos[0]):world.photos[(i*parts+j)%world.photos.length],material=new Q.MeshStandardMaterial({map:architectureTexture(world,photo),roughness:1,side:Q.DoubleSide}),start=section.start+section.length*j/parts,end=section.start+section.length*(j+1)/parts,mesh=new Q.Mesh(tunnelGeometry(world.track,section,start,end),material);mesh.name='Photographic tunnel';mesh.userData={photoId:photo.id,section:i,start,end};root.add(mesh);world.tunnelMeshes.push(mesh);}}
}
function refreshArchitectureControls(){if(!$('tunnel-count'))return;const s=state.settings;$('tunnel-count').textContent=String(s.tunnelCount);$('tunnel-less').disabled=s.tunnelCount===0;$('tunnel-more').disabled=s.tunnelCount>=8;$('tunnel-options').hidden=!s.tunnelCount;$('tunnel-photo-picker').hidden=s.tunnelMode==='mixed';setPhotoButton($('tunnel-photo-picker'),state.photos.find(p=>p.id===state.surfaces.tunnel.photoId)||state.photos[0],'Tunnel photograph');const placed=world?.tunnelSections?.length||0;$('architecture-note').textContent=placed<s.tunnelCount?`${placed} of ${s.tunnelCount} tunnels fit safely. Try a longer circuit or fewer tunnels.`:'Tunnels follow the road. Length adapts to available space.';for(const [name,key,placed]of [['arch','archCount',world?.archSections?.length||0],['wall','wallCount',world?.wallSections?.length||0]]){$(name+'-count').textContent=String(s[key]);$(name+'-less').disabled=s[key]===0;$(name+'-more').disabled=s[key]>=12;$(name+'-note').textContent=placed<s[key]?`${placed} of ${s[key]} fit safely. Reduce nearby architecture or extend the circuit.`:name==='wall'&&s[key]?'Includes occasional walls with open gateways. Damage resets each race.':'';}}
function bindArchitectureControls(){for(const [id,delta]of [['tunnel-less',-1],['tunnel-more',1]])$(id).onclick=()=>{$('tunnelCount').value=clamp(state.settings.tunnelCount+delta,0,8);$('tunnelCount').dispatchEvent(new Event('change'));};for(const [name,key]of [['arch','archCount'],['wall','wallCount']])for(const [suffix,delta]of [['less',-1],['more',1]])$(name+'-'+suffix).onclick=()=>{$(key).value=clamp(state.settings[key]+delta,0,12);$(key).dispatchEvent(new Event('change'));};$('tunnel-photo-picker').onclick=()=>openPhotoPicker('tunnel');DESCRIPTIONS.tunnelLength=['Short','Long','Enormous'];refreshArchitectureControls();}

function wallGeometry(width,height,opening=0,jagged=false,bank=0){const Q=globalThis.THREE,shape=new Q.Shape();shape.moveTo(-width/2,0);shape.lineTo(-width/2,height);shape.lineTo(width/2,height);shape.lineTo(width/2,0);if(opening){const h=Math.min(7.5,height-1.4),r=opening/2;shape.lineTo(r,0);if(jagged){shape.lineTo(r+.5,h*.28);shape.lineTo(r+.1,h*.7);shape.lineTo(r+.7,h*.92);shape.lineTo(r*.5,h+.5);shape.lineTo(r*.1,h);shape.lineTo(-r*.4,h+.4);shape.lineTo(-r-.4,h*.9);shape.lineTo(-r-.1,h*.5);}else{shape.lineTo(r,h);shape.lineTo(-r,h);}shape.lineTo(-r,0);}shape.closePath();const geometry=new Q.ShapeGeometry(shape),p=geometry.attributes.position,uv=geometry.attributes.uv;for(let i=0;i<p.count;i++){uv.setXY(i,p.getX(i)/width+.5,p.getY(i)/height);p.setY(i,p.getY(i)+Math.tan(bank)*p.getX(i));}geometry.computeVertexNormals();return geometry;}
function buildPhotoWalls(world,root){const Q=globalThis.THREE,s=world.settings;world.archSections=architectureSections(world.track,s.archCount,4,0,world.tunnelSections);world.archMeshes=[];
 for(const [i,section]of world.archSections.entries()){const mesh=new Q.Mesh(tunnelGeometry(world.track,section),new Q.MeshStandardMaterial({map:architectureTexture(world,world.photos[i%world.photos.length]),roughness:1,side:Q.DoubleSide}));mesh.name='Drive-through photographic arch';root.add(mesh);world.archMeshes.push(mesh);}
 const occupied=[...world.tunnelSections,...world.archSections];world.wallSections=architectureSections(world.track,s.wallCount,2,0,occupied);const openings=architectureSections(world.track,s.wallCount?Math.max(1,Math.floor(s.wallCount/2)):0,2,0,[...occupied,...world.wallSections]);world.photoWalls=[];world.wallFragments=[];
 for(const [i,section]of [...world.wallSections.map(p=>({...p,open:false})),...openings.map(p=>({...p,open:true}))].entries()){const p=trackPointAt(world.track,(section.start+section.end)/2),width=p.width+12,height=10,material=new Q.MeshStandardMaterial({map:architectureTexture(world,world.photos[i%world.photos.length]),roughness:1,side:Q.DoubleSide}),group=new Q.Group(),mesh=new Q.Mesh(wallGeometry(width,height,section.open?p.width+2:0,false,p.bank),material);group.position.set(p.x,p.y+.08,p.z);group.rotation.y=p.heading+Math.PI;group.add(mesh);group.name=section.open?'Photographic wall with opening':'Smashable photographic wall';root.add(group);world.photoWalls.push({group,mesh,p,width,height,open:section.open,broken:false,variant:i%3===2?'fall':'tear',age:0});}
}
function hitPhotoWalls(world,previous,car){let hits=0;for(const wall of world.photoWalls||[]){if(wall.open||wall.broken)continue;const p=wall.p,a=(previous.x-p.x)*p.tx+(previous.z-p.z)*p.tz,b=(car.x-p.x)*p.tx+(car.z-p.z)*p.tz;if(a*b>0||Math.abs(b-a)<1e-8)continue;const t=clamp(-a/(b-a),0,1),x=previous.x+(car.x-previous.x)*t,z=previous.z+(car.z-previous.z)*t,side=(x-p.x)*p.nx+(z-p.z)*p.nz,y=(previous.y??car.y)+((car.y??0)-(previous.y??car.y))*t,pavement=p.y+Math.tan(p.bank)*side;if(Math.abs(side)>p.width/2+1.5||y<pavement-1.8||y>pavement+wall.height)continue;wall.broken=true;wall.direction=b>a?1:-1;hits++;world.wallHits=(world.wallHits||0)+1;
  if(wall.variant==='tear'){const old=wall.mesh.geometry;wall.mesh.geometry=wallGeometry(wall.width,wall.height,p.width+2,true,p.bank);old.dispose();makePhotoFragments(world,wall);}
 }return hits;}
function makePhotoFragments(world,wall){const Q=globalThis.THREE,r=wall.p.width/2+1,h=6.5,outline=[[-r,0],[r,0],[r+.4,h*.6],[r*.6,h],[-r*.4,h+.4],[-r,h*.7]],centre=[0,h*.46];for(let i=0;i<outline.length;i++){const points=[centre,outline[i],outline[(i+1)%outline.length]],v=[],uv=[];for(const [x,y]of points){v.push(x,y+Math.tan(wall.p.bank)*x,0);uv.push(x/wall.width+.5,y/wall.height);}const geo=new Q.BufferGeometry();geo.setAttribute('position',new Q.Float32BufferAttribute(v,3));geo.setAttribute('uv',new Q.Float32BufferAttribute(uv,2));geo.computeVertexNormals();const mesh=new Q.Mesh(geo,wall.mesh.material);wall.group.add(mesh);world.wallFragments.push({mesh,age:0,vx:(i%2?1:-1)*(4+i),vy:2+i*.4,vz:-wall.direction*(4+i),spin:(i%2?1:-1)*(.8+i*.2)});}}
function animatePhotoWalls(world,dt){for(const wall of world.photoWalls||[])if(wall.broken&&wall.variant==='fall'){wall.age+=dt;wall.mesh.rotation.x=-wall.direction*Math.min(1,wall.age/.7)*Math.PI/2;}for(const f of world.wallFragments||[]){f.age+=dt;f.mesh.position.x+=f.vx*dt;f.mesh.position.y+=f.vy*dt;f.mesh.position.z+=f.vz*dt;f.vy-=14*dt;f.mesh.rotation.x+=f.spin*dt;f.mesh.rotation.z+=f.spin*.4*dt;if(f.age>1.8){f.mesh.parent?.remove(f.mesh);f.mesh.geometry.dispose();}}world.wallFragments=(world.wallFragments||[]).filter(f=>f.age<=1.8);}

const DEFAULTS={night:false,nightFlicker:true,skyMode:'photo',skyColour:'#92afa9',skyHorizon:'lighter',skyInfluence:.16,submergence:0,terrainScale:1,terrainHeight:1,terrainVariation:45,sceneryIncline:'upright',hoverEnabled:true,roadFit:'fit',archCount:0,wallCount:0,tunnelCount:0,tunnelLength:.4,tunnelMode:'single',track:'club',detail:2,style:'photo',palette:'coastal',depth:.6,skySoftness:0,skyTiling:'single',groundMode:'void',roadEnvironment:'elevated',voidColour:'#cadbd8',groundSoftness:0,groundDistortion:0,groundMovement:0,groundTreatment:'tile',groundColour:'auto',groundCoverage:.7,wrapStyle:'front',wrapMix:0,wrapSeed:1702,height:8,buildingWidth:1,density:36,sceneryOrientation:'face',spacing:1,repetition:1,trackLength:1,trackWidth:12,curvature:1,elevation:2,hillFrequency:2,turns:8,banking:0,barriers:true,fog:0.15,lighting:1,drawDistance:300,absurdity:0,quality:'clean',carShape:'box',uprightSize:2,interiorStyle:'traditional',rearMirror:true,frames:2,fresheners:1,dice:1,charms:0,cameraMode:'behind',cameraTilt:true,muted:false,dashboardPhotoSize:1,frameColour:'#807967',dashboardColour:'auto',dashboardFrame:true,uprightFrame:false,uprightBorder:.06,photoRotation:0,photoBalance:100,landmarkCount:0,maxSpeed:45,acceleration:18,grip:1,steering:1,braking:25,gravity:1,raceMode:'race',laps:3,opponents:3,difficulty:'normal',badDrivers:false,commentary:true,nightmare:false};
const SURFACE_ROLES=['buildings','sky','road','ground','cars','billboards','landmark','tunnel','chasm','dashboard'];
function defaultSurfaces(){return Object.fromEntries(SURFACE_ROLES.map(role=>[role,{photoId:null,manual:false,scale:1,repeat:1,rotation:0,offsetX:0,offsetY:0}]));}
function photoMemory(photos){return photos.reduce((sum,p)=>sum+(p.original?.length||0)*2+(p.w||256)*(p.h||256)*13,0);}
function photoBudget(deviceMemory=8){return Math.round(clamp(deviceMemory,2,16)*48*1024*1024);}
function canImport(photos,files,deviceMemory=8){const estimate=photoMemory(photos)+[...files].reduce((n,f)=>n+f.size*2.67+256*256*13,0),budget=photoBudget(deviceMemory);return{ok:estimate<=budget,estimate,budget};}
function photoId(photo){return photo.id||`p-${hash(photo.original||photo.name||'photo').toString(16)}`;}
function cloneData(v){return JSON.parse(JSON.stringify(v));}
class WorldHistory{
 constructor(limit=40){this.limit=limit;this.past=[];this.future=[];}
 record(snapshot){this.past.push(cloneData(snapshot));if(this.past.length>this.limit)this.past.shift();this.future=[];}
 undo(current){if(!this.past.length)return null;this.future.push(cloneData(current));return this.past.pop();}
 redo(current){if(!this.future.length)return null;this.past.push(cloneData(current));return this.future.pop();}
 clear(){this.past=[];this.future=[];}
}
function repairPhotoReferences(objects,surfaces,photos){const ids=new Set(photos.map(photoId)),fallback=photos[0]?photoId(photos[0]):null;for(const object of objects)if(!ids.has(object.photoId))object.photoId=fallback;for(const role of SURFACE_ROLES)if(surfaces[role]?.photoId&&!ids.has(surfaces[role].photoId))surfaces[role].photoId=null;}
function reorderPhoto(photos,from,to){const result=photos.slice(),[p]=result.splice(from,1);result.splice(clamp(to,0,result.length),0,p);return result;}
function terrainHeight(track,x,z){return offroadHeight(track,x,z);}

function proportionalBuildingSize(aspect,settings){const ratio=Math.max(.0001,aspect)*(settings.buildingWidth||1),requested=settings.height||8,factor=Math.min(1,60/(requested*ratio)),height=requested*factor;return{width:height*ratio,height,depth:height*settings.depth};}
function objectRadius(object,settings,photos){if(object.type==='tree')return 2.2*object.scale;if(object.type==='billboard')return object.width*object.scale*.55;const photo=photos.find(p=>photoId(p)===object.photoId)||photos[0];if(object.landmark){const w=['diamond','column'].includes(object.landmarkShape)?10:10*(photo?.w||1)/(photo?.h||1);return Math.hypot(w,object.landmarkShape==='block'?5:.1)*object.scale/2;}const bounds=photo?.mask?maskBounds(photo.mask,photo.w,photo.h):null,aspect=bounds?bounds.width/bounds.height:photo?photo.w/photo.h:1,size=proportionalBuildingSize(aspect,settings),w=size.width*object.sx*object.scale,d=size.depth*object.sz*object.scale;return Math.hypot(w,d)/2;}
function constrainObject(object,track,settings,photos){const radius=objectRadius(object,settings,photos),clearance=track.width/2+radius+3;let moved=false;for(let attempt=0;attempt<32;attempt++){const near=nearestTrack(track,object.x,object.z);if(near.distance>=clearance)break;let dx=object.x-near.x,dz=object.z-near.z,len=Math.hypot(dx,dz);if(attempt>8){dx=object.x;dz=object.z;len=Math.hypot(dx,dz);}if(len<.001){dx=near.nx;dz=near.nz;len=1;}const amount=Math.max(3,clearance-near.distance+1);object.x+=dx/len*amount;object.z+=dz/len*amount;moved=true;}return moved;}
function shuffledPhotoOrder(count,seed){const order=Array.from({length:count},(_,i)=>i),random=rng(seed+4093);for(let i=count-1;i>0;i--){const j=Math.floor(random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}return order;}
function generateObjects(photos,settings,track,seed=1702){
 if(settings.spacing===0)return connectedObjects(photos,settings,track);
 const random=rng(seed),objects=[],count=sceneryCount(settings,track),abs=settings.absurdity/100,photoOrder=shuffledPhotoOrder(photos.length,seed);
 for(let i=0;i<count;i++){const p=trackPointAt(track,i/count*track.length),side=i%2?-1:1,photo=photos[photoOrder[Math.floor(i/Math.max(1,settings.repetition))%photos.length]],offset=(track.width/2+6+(i%5===0?18:0))*Math.max(.65,settings.spacing);
  const object={id:`auto-${i}`,type:'building',auto:true,photoId:photoId(photo),x:p.x+p.nx*offset*side,y:0,z:p.z+p.nz*offset*side,rotation:Math.atan2(-p.nx*side,-p.nz*side),scale:.8+random()*.4,sx:1+abs*(random()*3-.3),sy:1+abs*(1+random()*7),sz:1+abs*(random()*2),width:10,text:''};
  if(i%5===0&&!['void','photo'].includes(settings.groundMode)){let best=-Infinity;for(const extra of [20,35,55,80]){const x=p.x+p.nx*(track.width/2+extra)*side,z=p.z+p.nz*(track.width/2+extra)*side,h=sculptedHeight(settings.groundMode,x,z,settings);if(h>best){best=h;object.x=x;object.z=z;}}}
  object.rotation+=abs*(random()-.5)*.5;constrainObject(object,track,settings,photos);faceScenery(object,track,{...settings,orientationSeed:seed});objects.push(object);
 }
 for(let i=0;i<Math.min(24,Math.round(count/2));i++){const p=track.points[Math.floor((i+.5)/Math.min(24,Math.round(count/2))*track.n)],o={id:`tree-${i}`,type:'tree',auto:true,photoId:null,x:p.x+p.nx*(track.width/2+18),y:0,z:p.z+p.nz*(track.width/2+18),rotation:0,scale:1,sx:1,sy:1,sz:1,width:4,text:''};constrainObject(o,track,settings,photos);objects.push(o);}
 return objects;
}
function snapshotWorld(state){return{settings:cloneData(state.settings),surfaces:cloneData(state.surfaces),objects:cloneData(state.objects),seed:state.seed,worldSeed:state.worldSeed,vehicleSeed:state.vehicleSeed||1702,vehicleLayout:cloneData(state.vehicleLayout||{}),opponentLooks:cloneData(state.opponentLooks||[]),vehicleVideo:state.vehicleVideo?cloneData(state.vehicleVideo):null,selectedObject:state.selectedObject||null,deletedAutoIds:[...(state.deletedAutoIds||[])],nightmareRestore:state.nightmareRestore?cloneData(state.nightmareRestore):null};}
function duplicateObject(object,id){const copy={...cloneData(object),id,auto:false,x:object.x+5,z:object.z+5};delete copy.connection;return copy;}

function bestTimeKey(state){const s=state.settings;return 'flatpack-v02-best:'+hash(JSON.stringify([s.track,state.seed,s.trackLength,s.trackWidth,s.curvature,s.elevation,s.hillFrequency,s.turns,s.banking,s.barriers,s.laps,s.raceMode,s.maxSpeed,s.acceleration,s.grip,s.steering,s.braking,s.gravity,s.opponents,s.difficulty,s.badDrivers])).toString(16);}
function worldLayoutKey(state){const s=state.settings;return JSON.stringify([s.track,state.seed,state.worldSeed,s.trackLength,s.trackWidth,s.curvature,s.elevation,s.hillFrequency,s.turns,s.banking,s.groundMode,s.terrainScale,s.terrainHeight,s.terrainVariation,s.height,s.buildingWidth,s.depth,s.sceneryIncline,s.density,s.sceneryOrientation,s.spacing,s.repetition,s.absurdity]);}

const QUALITY_PROFILES={clean:{ratio:1.5,nearest:false,snap:0},ps1:{ratio:.5,nearest:true,snap:320},tiny:{ratio:.22,nearest:true,snap:120},distorted:{ratio:.6,nearest:true,snap:180}};
function chaosWorld(state){const random=rng(state.worldSeed+1977);state.worldSeed+=1977;state.settings.absurdity=Math.round(45+random()*55);state.settings.palette=['coastal','pastel','mono','warm'][Math.floor(random()*4)];state.settings.spacing=.8+random()*1.3;for(const o of state.objects.filter(o=>!o.auto)){o.scale=.5+random()*2;o.rotation=random()*Math.PI*2;if(o.type!=='tree')o.photoId=photoId(state.photos[Math.floor(random()*state.photos.length)]);}state.deletedAutoIds=[];state.layoutKey=null;}
function nightmareSettings(current){return{...current,nightmare:true,absurdity:95,height:18,fog:.92,lighting:.55,drawDistance:160,quality:'ps1'};}
function raceCommentary(elapsed,last,collision,lapChanged,steering){if(elapsed<8||elapsed-last<18)return null;if(collision)return 'You have collided with a photograph.';if(lapChanged)return 'Another lap of absolutely nowhere.';if(Math.abs(steering)>.5)return steering<0?'You have successfully turned left.':'That was technically a corner.';return elapsed-last>28?'Your driving has been noted.':null;}

const WRAPPING_STYLES=['front','repeat','wrap','smear','wirephoto'];
function wrappingFor(object,settings){if(WRAPPING_STYLES.includes(object.wrapStyle))return object.wrapStyle;const n=hash(`${object.id}:${settings.wrapSeed||1702}`)>>>0;return (n%10000)/10000<(settings.wrapMix||0)/100?WRAPPING_STYLES[(n>>>16)%WRAPPING_STYLES.length]:(settings.wrapStyle||'front');}
function wrappingUV(mode,x,y,z,nx,ny,nz,width,height,depth){
 const u=x/width+.5,v=y/height;
 if(mode==='smear')return[Math.abs(nx)>.5?(nx>0?1:0):u,Math.abs(ny)>.5?(ny>0?1:0):v];
 if(mode==='repeat')return Math.abs(ny)>.5?[u,z/depth+.5]:Math.abs(nx)>.5?[z/depth+.5,v]:[nx<0||nz<0?1-u:u,v];
 const perimeter=2*(width+depth);let s;
 if(Math.abs(ny)>.5)return[(width+depth/2+x)/perimeter,z/depth+.5];
 if(nz>.5)s=width/2+x;else if(nx>.5)s=width+depth/2-z;else if(nz<-.5)s=width+depth+width/2-x;else s=2*width+depth+z+depth/2;
 return[s/perimeter,v];
}
// Separable Gaussian on the already resized scene image. Only called on a changed sky signature.
function gaussianRGBA(source,width,height,amount){
 if(amount<=0)return Uint8ClampedArray.from(source);const sigma=.35+amount/100*18,radius=Math.ceil(sigma*3),weights=[];let sum=0;
 for(let i=-radius;i<=radius;i++){const v=Math.exp(-i*i/(2*sigma*sigma));weights.push(v);sum+=v;}for(let i=0;i<weights.length;i++)weights[i]/=sum;
 const temp=new Float32Array(source.length),out=new Uint8ClampedArray(source.length);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)for(let c=0;c<4;c++){let v=0;for(let k=-radius;k<=radius;k++)v+=source[(y*width+clamp(x+k,0,width-1))*4+c]*weights[k+radius];temp[(y*width+x)*4+c]=v;}
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)for(let c=0;c<4;c++){let v=0;for(let k=-radius;k<=radius;k++)v+=temp[(clamp(y+k,0,height-1)*width+x)*4+c]*weights[k+radius];out[(y*width+x)*4+c]=v;}return out;
}
function objectTrackPosition(object,track){const p=nearestTrack(track,object.x,object.z);return{along:p.s/track.length*100,side:(object.x-p.x)*p.nx+(object.z-p.z)*p.nz};}
function placeObjectByTrack(object,track,along,side){const target=clamp(along,0,99.99)/100*track.length;let p=track.points[0];for(const q of track.points)if(Math.abs(q.s-target)<Math.abs(p.s-target))p=q;object.x=p.x+p.nx*side;object.z=p.z+p.nz*side;}
function descriptiveValue(value,min,max,labels){return labels[Math.round(clamp((value-min)/(max-min),0,1)*(labels.length-1))];}

function complementaryColour(pixels){const sum=[0,0,0];let count=0;for(let i=0;i<pixels.length;i+=16){for(let c=0;c<3;c++)sum[c]+=pixels[i+c];count++;}return '#'+sum.map(v=>Math.round((255-v/Math.max(1,count))*.45+120*.55).toString(16).padStart(2,'0')).join('');}
function blendTileEdges(source,w,h){const out=Uint8ClampedArray.from(source),band=Math.max(1,Math.round(Math.min(w,h)*.14));for(let y=0;y<h;y++)for(let x=0;x<band;x++){const weight=(1-x/band)*.5;for(let c=0;c<4;c++){const a=(y*w+x)*4+c,b=(y*w+w-1-x)*4+c;out[a]=source[a]*(1-weight)+source[b]*weight;out[b]=source[b]*(1-weight)+source[a]*weight;}}const horizontal=out.slice();for(let x=0;x<w;x++)for(let y=0;y<band;y++){const weight=(1-y/band)*.5;for(let c=0;c<4;c++){const a=(y*w+x)*4+c,b=((h-1-y)*w+x)*4+c;out[a]=horizontal[a]*(1-weight)+horizontal[b]*weight;out[b]=horizontal[b]*(1-weight)+horizontal[a]*weight;}}return out;}
function singleGroundPixels(photo,size,coverage,colour){const out=new Uint8ClampedArray(size*size*4),rgb=[1,3,5].map(i=>parseInt(colour.slice(i,i+2),16)),scale=coverage*size/Math.max(photo.w,photo.h),w=photo.w*scale,h=photo.h*scale,x0=(size-w)/2,y0=(size-h)/2;for(let y=0;y<size;y++)for(let x=0;x<size;x++){const sx=(x-x0)/w,sy=(y-y0)/h,inside=sx>=0&&sx<=1&&sy>=0&&sy<=1,edge=inside?clamp(Math.min(sx,1-sx,sy,1-sy)/.045,0,1):0,idx=(clamp(Math.floor(sy*photo.h),0,photo.h-1)*photo.w+clamp(Math.floor(sx*photo.w),0,photo.w-1))*4;for(let c=0;c<3;c++)out[(y*size+x)*4+c]=rgb[c]*(1-edge)+photo.pixels[idx+c]*edge;out[(y*size+x)*4+3]=255;}return out;}
function processedSurface(photo,role,settings){let w=photo.w,h=photo.h,pixels;if(role==='sky'&&settings.skyTiling==='blended')pixels=blendTileEdges(photo.pixels,w,h);if(role==='ground'&&settings.groundTreatment==='single'){w=h=256;pixels=singleGroundPixels(photo,w,settings.groundCoverage||.7,settings.groundColour==='auto'?complementaryColour(photo.pixels):settings.groundColour);}if(!pixels)return photo.canvas;const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d'),image=ctx.createImageData(w,h);image.data.set(pixels);ctx.putImageData(image,0,0);return canvas;}
function focusSurface(role){state.surfaceFocus=role;refreshSurfacePanel();smartFocus(role==='buildings'?'scenery':role);}
function refreshSurfacePanel(){if(!$('surface-panel'))return;const role=state.surfaceFocus||'sky';$('surface-panel-title').textContent=role==='road'?'ROAD':role==='ground'?'GROUND':role==='landmark'?'LANDMARK':'SKY';for(const name of ['sky','road','ground'])$('surface-'+name+'-panel').hidden=role!==name;const photo=state.photos.find(p=>p.id===state.surfaces.ground.photoId);$('ground-colour').value=state.settings.groundColour==='auto'?(photo?complementaryColour(photo.pixels):'#798a7e'):state.settings.groundColour;$('sky-repetitions').value=state.surfaces.sky.repeat;$('road-repetitions').value=state.surfaces.road.repeat;$('road-angle').value=state.surfaces.road.rotation;$('ground-repetitions').value=state.surfaces.ground.repeat;$('ground-single-options').hidden=state.settings.groundTreatment!=='single';$('ground-repeat-row').hidden=state.settings.groundTreatment==='single';$('sky-repeat-row').hidden=state.settings.skyTiling==='single';refreshSkyControls();}
function bindSurfaceRefinements(){for(const [id,role,field]of [['sky-repetitions','sky','repeat'],['road-repetitions','road','repeat'],['road-angle','road','rotation'],['ground-repetitions','ground','repeat']]){let gesture=false;$(id).oninput=()=>{if(!gesture){recordWorldChange();gesture=true;}state.surfaces[role][field]=Number($(id).value);world.setSurfaces(state.surfaces);focusSurface(role);};$(id).onchange=()=>gesture=false;}for(const role of ['sky','road','ground'])$('focus-'+role).onclick=()=>focusSurface(role);$('ground-colour').oninput=e=>{recordWorldChange();state.settings.groundColour=e.target.value;$('groundColour').value=e.target.value;world.settings=state.settings;world.setSurfaces(state.surfaces);focusSurface('ground');};$('ground-colour-auto').onclick=()=>{recordWorldChange();state.settings.groundColour='auto';$('groundColour').value='auto';world.settings=state.settings;world.setSurfaces(state.surfaces);refreshSurfacePanel();};$('preview-mode').addEventListener('change',()=>$('follow-surface').checked=false);$('follow-surface').onchange=()=>{if($('follow-surface').checked)focusSurface(state.surfaceFocus||'sky');};refreshSurfacePanel();}

const VIDEO_LIMITS={bytes:15000000,seconds:30,pixels:1920*1080,texture:512,fps:24};
function validateVehicleVideo(data){if(!data)return null;if(typeof data.original!=='string'||data.original.length>VIDEO_LIMITS.bytes*1.38||!/^data:video\/(mp4|webm);base64,[A-Za-z0-9+/=]+$/.test(data.original))throw Error('Use a local MP4 or WebM video below 15 MB.');if(!Number.isFinite(data.duration)||data.duration<=0||data.duration>30||!Number.isInteger(data.w)||!Number.isInteger(data.h)||data.w<2||data.h<2||data.w*data.h>VIDEO_LIMITS.pixels)throw Error('Use a video up to 30 seconds and 1920 × 1080 pixels.');return{original:data.original,name:String(data.name||'Upright video').slice(0,180),w:data.w,h:data.h,duration:data.duration};}
class UprightVideo{
 constructor(onFailure=()=>{}){this.clock=0;this.onFailure=onFailure;}
 set(data){if(this.source===data?.original)return;this.dispose();if(!data)return;validateVehicleVideo(data);this.source=data.original;this.video=document.createElement('video');this.video.muted=true;this.video.loop=true;this.video.playsInline=true;this.video.preload='auto';this.accepted=false;this.video.onloadedmetadata=()=>{try{validateVehicleVideo({...data,w:this.video.videoWidth,h:this.video.videoHeight,duration:this.video.duration});if(this.video.videoWidth!==data.w||this.video.videoHeight!==data.h||Math.abs(this.video.duration-data.duration)>.5)throw Error('Video metadata has changed. Add the original clip again.');this.accepted=true;}catch(error){this.reject(error.message);}};this.video.onerror=()=>this.reject('This browser cannot play that video. Try an H.264 MP4.');this.video.src=data.original;const ratio=Math.min(1,VIDEO_LIMITS.texture/Math.max(data.w,data.h));this.canvas=document.createElement('canvas');this.canvas.width=Math.max(2,Math.round(data.w*ratio));this.canvas.height=Math.max(2,Math.round(data.h*ratio));this.texture=new THREE.CanvasTexture(this.canvas);this.texture.encoding=THREE.sRGBEncoding;this.texture.generateMipmaps=false;this.texture.minFilter=THREE.LinearFilter;this.play();}
 reject(reason){this.accepted=false;this.error=reason;this.video?.pause();this.video?.removeAttribute('src');this.onFailure(reason);}
 play(){if(this.video)this.video.play().catch(()=>{});}
 update(dt){if(!this.video||!this.accepted||this.video.readyState<2)return;this.clock+=dt;if(this.clock<1/VIDEO_LIMITS.fps)return;this.clock=0;this.canvas.getContext('2d').drawImage(this.video,0,0,this.canvas.width,this.canvas.height);this.texture.needsUpdate=true;}
 dispose(){if(this.video){this.video.onloadedmetadata=null;this.video.onerror=null;this.video.pause();this.video.removeAttribute('src');this.video.load();}this.texture?.dispose();this.video=null;this.texture=null;this.source=null;this.accepted=false;this.error=null;}
}
async function readUprightVideo(file){if(!file||file.size>VIDEO_LIMITS.bytes||!['video/mp4','video/webm'].includes(file.type))throw Error('Choose an MP4 or WebM video below 15 MB.');const url=URL.createObjectURL(file),video=document.createElement('video');video.muted=true;video.preload='metadata';try{await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('Video metadata could not be read. Try an MP4 encoded with H.264.')),10000);video.onloadedmetadata=()=>{clearTimeout(timeout);resolve();};video.onerror=()=>{clearTimeout(timeout);reject(Error('This browser cannot decode the video. Try an MP4 encoded with H.264.'));};video.src=url;});if(video.duration>30||!Number.isFinite(video.duration)||video.videoWidth*video.videoHeight>VIDEO_LIMITS.pixels)throw Error('Use a video up to 30 seconds and 1920 × 1080 pixels.');return validateVehicleVideo({original:await dataURL(file),name:file.name,w:video.videoWidth,h:video.videoHeight,duration:video.duration});}finally{video.removeAttribute('src');video.load();URL.revokeObjectURL(url);}}
function syncVehicleMedia(){if(!vehicleVideoPlayer)vehicleVideoPlayer=new UprightVideo(reason=>{world.videoTexture=null;world.setSurfaces(state.surfaces);message(reason+' The photograph is shown instead.',true,6000);});vehicleVideoPlayer.set(state.vehicleVideo);world.vehicleVideo=state.vehicleVideo;world.videoTexture=vehicleVideoPlayer.error?null:vehicleVideoPlayer.texture;}
function bindVehicleRefinements(){$('dashboardColour').addEventListener('input',()=>{$('dashboardColour').dataset.edited='yes';state.settings.dashboardColour=$('dashboardColour').value;world.settings=state.settings;});$('upright-video-file').onchange=async e=>{try{const data=await readUprightVideo(e.target.files[0]);recordWorldChange();state.vehicleVideo=data;syncVehicleMedia();world.updateVehicleShape();world.setSurfaces(state.surfaces);refreshVehicleEditor();message('Silent looping video added. Its original is included when you save.');}catch(error){fail(error);}finally{e.target.value='';}};$('upright-video-add').onclick=()=>$('upright-video-file').click();$('upright-video-remove').onclick=()=>{recordWorldChange();state.vehicleVideo=null;syncVehicleMedia();world.updateVehicleShape();world.setSurfaces(state.surfaces);refreshVehicleEditor();};for(const id of ['editor-drive','quick-race'])$(id).addEventListener('pointerdown',()=>vehicleVideoPlayer?.play());}

const SETTING_RANGES={skyInfluence:[0,.45],submergence:[0,95],terrainScale:[.5,3],terrainHeight:[.2,3],terrainVariation:[0,100],archCount:[0,12],wallCount:[0,12],tunnelCount:[0,8],tunnelLength:[0,1],detail:[1,3],depth:[.01,3],skySoftness:[0,100],groundCoverage:[.2,1],groundSoftness:[0,100],groundDistortion:[0,100],groundMovement:[0,100],dashboardPhotoSize:[.5,1.8],uprightBorder:[.02,.5],photoRotation:[0,360],photoBalance:[0,100],landmarkCount:[0,8],wrapMix:[0,100],wrapSeed:[0,2147483647],uprightSize:[.5,10],frames:[0,5],fresheners:[0,4],dice:[0,4],charms:[0,4],height:[3,40],buildingWidth:[.4,3],density:[4,140],spacing:[0,2.5],repetition:[1,10],trackLength:[.75,3],trackWidth:[6,24],curvature:[.3,1.6],elevation:[0,160],hillFrequency:[1,8],turns:[4,16],banking:[0,100],fog:[0,1],lighting:[.2,2],drawDistance:[80,600],absurdity:[0,100],maxSpeed:[8,120],acceleration:[4,30],grip:[.35,2],steering:[.4,2],braking:[8,50],gravity:[.15,3],laps:[1,20],opponents:[0,8]};
const SETTING_CHOICES={skyMode:['photo','solid','gradient'],skyHorizon:['lighter','darker','complementary'],sceneryIncline:['upright','follow'],roadFit:['fit','fill'],tunnelMode:['single','mixed'],groundMode:['void','landscape','mountains','desert','canyon','islands','crater','photo'],roadEnvironment:['elevated','terrain'],sceneryOrientation:['face','mixed','random'],track:['club','eight','country','urban','long','random','harbour'],style:['photo','colour','wire'],palette:['coastal','pastel','mono','warm'],quality:['clean','ps1','tiny','distorted'],skyTiling:['single','repeat','blended'],groundTreatment:['tile','single'],interiorStyle:['traditional','minimal'],cameraMode:['behind','bonnet','dashboard','cinematic'],wrapStyle:['front','repeat','wrap','smear','wirephoto'],carShape:['box','bus','wedge','slab','truck','hover','upright'],raceMode:['race','time','free'],difficulty:['easy','normal','hard']};
function normaliseSettings(input={},strict=false){const out={};for(const [k,fallback]of Object.entries(DEFAULTS)){let v=input[k]??fallback;if(typeof fallback==='number'){const range=SETTING_RANGES[k];if(strict&&(!Number.isFinite(v)||v<range[0]||v>range[1]))throw Error(`Invalid ${k} setting.`);v=Number.isFinite(v)?clamp(v,...range):fallback;if(['archCount','wallCount','tunnelCount','detail','density','repetition','laps','opponents','frames','fresheners','dice','charms','landmarkCount','hillFrequency','turns'].includes(k))v=Math.round(v);}else if(typeof fallback==='boolean'){if(strict&&typeof v!=='boolean')throw Error(`Invalid ${k} setting.`);v=typeof v==='boolean'?v:fallback;}else if(['skyColour','groundColour','frameColour','dashboardColour','voidColour'].includes(k)){if(v!=='auto'&&!/^#[a-f0-9]{6}$/i.test(v)){if(strict)throw Error('Invalid ground colour.');v=fallback;}}else if(!SETTING_CHOICES[k].includes(v)){if(strict)throw Error(`Invalid ${k} setting.`);v=fallback;}out[k]=v;}if(out.track==='harbour')out.track='country';return out;}
function serialiseWorld(state){return{format:'flatpack-racer',version:2,engine:'procedural-2',appVersion:'0.2.5',vehicleLayout:cloneData(state.vehicleLayout||{}),opponentLooks:cloneData(state.opponentLooks||[]),vehicleVideo:state.vehicleVideo?cloneData(state.vehicleVideo):null,vehicleSeed:state.vehicleSeed||1702,settings:cloneData(state.settings),surfaces:cloneData(state.surfaces),seed:state.seed,worldSeed:state.worldSeed,objects:cloneData(state.objects),deletedAutoIds:[...state.deletedAutoIds],nightmareRestore:state.nightmareRestore?cloneData(state.nightmareRestore):null,personalBests:{...(state.personalBests||{})},photos:state.photos.map(p=>({id:photoId(p),original:p.original,name:p.name,w:p.w,h:p.h,mask:Array.from(p.mask),rotation:p.rotation||0,demo:!!p.demo}))};}
function finite(value,min,max,label){if(!Number.isFinite(value)||value<min||value>max)throw Error(`Invalid ${label}.`);return value;}
function validateWorldFile(p,deviceMemory=8){
 if(!p||p.format!=='flatpack-racer'||![1,2].includes(p.version))throw Error('Choose a FLATPACK RACER .flatpack world.');
 if(!Array.isArray(p.photos)||!p.photos.length)throw Error('A world needs at least one photograph.');
 // Reuse the original photo/selection validation, then validate all V0.2 world data.
 const settings=normaliseSettings(p.settings||{},true);validateProject({...p,version:1,settings:{...settings,depth:clamp(settings.depth,.2,1.5)}});
 const ids=new Set(),photos=p.photos.map((a,i)=>{const id=a.id||`photo-${i}-${hash(a.original).toString(16)}`;if(typeof id!=='string'||id.length>160||ids.has(id))throw Error('Photo identities must be unique.');ids.add(id);return{id,original:a.original,name:String(a.name||`Photograph ${i+1}`).slice(0,180),w:a.w,h:a.h,mask:a.mask,rotation:a.rotation,demo:!!a.demo};});
 if(photoMemory(photos)>photoBudget(deviceMemory))throw Error('This world exceeds this device’s photo memory budget. Use smaller original photographs.');
 const surfaces=defaultSurfaces();for(const role of SURFACE_ROLES){const s=p.surfaces?.[role];if(!s)continue;if(s.photoId!==null&&s.photoId!==undefined&&!ids.has(s.photoId))throw Error('A surface refers to a missing photograph.');surfaces[role]={photoId:s.photoId||null,manual:s.manual===undefined?!!s.photoId:!!s.manual,scale:finite(s.scale??1,.25,4,'texture scale'),repeat:finite(s.repeat??1,1,12,'texture repetition'),rotation:finite(s.rotation??0,0,360,'texture rotation'),offsetX:finite(s.offsetX??0,-1,1,'texture position'),offsetY:finite(s.offsetY??0,-1,1,'texture position')};}
 let objects=[];if(p.version===2){if(!Array.isArray(p.objects)||p.objects.length>2000)throw Error('Invalid scenery collection.');const objectIds=new Set();objects=p.objects.map(o=>{if(!o||typeof o.id!=='string'||o.id.length>180||objectIds.has(o.id)||!['building','tree','billboard'].includes(o.type))throw Error('Invalid scenery identity.');objectIds.add(o.id);if(o.photoId&&!ids.has(o.photoId))throw Error('An object refers to a missing photograph.');const r={id:o.id,type:o.type,auto:!!o.auto,photoId:o.photoId||null,text:String(o.text||'').slice(0,70)};for(const k of ['x','z'])r[k]=finite(o[k],-20000,20000,'object position');r.y=finite(o.y,-2,100,'object height');r.rotation=finite(o.rotation,-10000,10000,'object rotation');r.scale=finite(o.scale,.15,8,'object size');for(const k of ['sx','sy','sz'])r[k]=finite(o[k],.1,10,'object proportions');r.width=finite(o.width??10,3,40,'billboard width');if(o.submergence!==undefined)r.submergence=finite(o.submergence,-1,95,'object submergence');if(o.connection){r.connection={start:finite(o.connection.start,0,1,'street start'),end:finite(o.connection.end,0,1,'street end'),side:finite(o.connection.side,-1,1,'street side')};if(r.connection.end<=r.connection.start||![-1,1].includes(r.connection.side))throw Error('Invalid street segment.');}if(o.wrapStyle!=null){if(!['front','repeat','wrap','smear','wirephoto'].includes(o.wrapStyle))throw Error('Invalid wrapping override.');r.wrapStyle=o.wrapStyle;}if(o.renderStyle){if(!['photo','wire'].includes(o.renderStyle))throw Error('Invalid object display.');r.renderStyle=o.renderStyle;}if(o.landmark){r.landmark=true;r.landmarkShape=['panel','block','column','diamond'].includes(o.landmarkShape)?o.landmarkShape:'panel';r.movement=['still','spin','float','sway'].includes(o.movement)?o.movement:'still';r.glow=finite(o.glow||0,0,1,'landmark glow');}return r;});}
 const deletedAutoIds=Array.isArray(p.deletedAutoIds)?p.deletedAutoIds.filter(id=>typeof id==='string'&&/^(auto|tree)-\d+$/.test(id)).slice(0,2000):[];
 const personalBests={};for(const [key,value]of Object.entries(p.personalBests||{}))if(/^flatpack-v02-best:[a-f0-9]+$/.test(key)&&Number.isFinite(value)&&value>0&&value<86400)personalBests[key]=value;
 const vehicleLayout={};for(const [key,value]of Object.entries(p.vehicleLayout||{})){if(!/^(frames|fresheners|dice|charms)-[0-4]$/.test(key))throw Error('Invalid accessory identity.');vehicleLayout[key]={x:finite(value.x,-.3,.3,'accessory sideways position'),y:finite(value.y,-.08,.08,'accessory height')};}
 const opponentLooks=[];if(p.opponentLooks!==undefined){if(!Array.isArray(p.opponentLooks)||p.opponentLooks.length>8)throw Error('Invalid opponent appearances.');for(const look of p.opponentLooks){if(!look||typeof look!=='object')throw Error('Invalid opponent appearance.');if(look.photoId&&!ids.has(look.photoId))throw Error('An opponent refers to a missing photograph.');if(look.shape&&!SETTING_CHOICES.carShape.includes(look.shape))throw Error('Invalid opponent vehicle.');opponentLooks.push({photoId:look.photoId||null,shape:look.shape||null});}}
 return{vehicleVideo:validateVehicleVideo(p.vehicleVideo),vehicleLayout,opponentLooks,vehicleSeed:finite(p.vehicleSeed??1702,0,2147483647,'vehicle seed'),version:p.version,settings,surfaces,photos,objects,seed:finite(p.seed??1702,0,2147483647,'track seed'),worldSeed:finite(p.worldSeed??1702,0,2147483647,'world seed'),deletedAutoIds,personalBests,nightmareRestore:p.nightmareRestore?normaliseSettings(p.nightmareRestore,true):null};
}

const VEHICLE_SHAPES=['box','truck','hover','slab','upright','bus','wedge'];
function vehicleVisualKey(settings={},photos=[],surfaces={}){const p=photos.find(p=>p.id===surfaces.cars?.photoId)||photos[0];return[settings.carShape||'box',settings.uprightSize||2,settings.photoRotation,settings.uprightFrame,settings.uprightBorder,settings.videoAspect,p?.id,p?.contentHash||hash(p?.original||''),p?.revision,p?.w,p?.h].join(':');}
function decorateVehicle(group,shape,photo,settings={}){
 const V=globalThis.THREE,material=c=>new V.MeshStandardMaterial({color:c,roughness:1,flatShading:true}),black=material(0x243b36),body=group.children[0].material;
 const addBox=(w,h,d,m,x,y,z)=>{const mesh=new V.Mesh(new V.BoxGeometry(w,h,d),m);mesh.position.set(x,y,z);group.add(mesh);return mesh;};
 if(shape==='truck'){
  group.children[0].scale.set(1.1,1.1,1.4);group.children[1].position.set(0,1.25,.85);group.children[2].position.set(0,1.55,.85);group.children[3].visible=group.children[4].visible=false;
  addBox(.12,.75,2.25,body,-.79,1.15,-.85);addBox(.12,.75,2.25,body,.79,1.15,-.85);addBox(1.65,.75,.12,body,0,1.15,-1.98);addBox(1.5,.06,2,black,0,.87,-.85);
 }
 if(shape==='hover'){
  for(const c of group.children)if(c.geometry?.type==='CylinderGeometry')c.visible=false;group.children[0].scale.set(1.2,.65,1.15);group.children[1].scale.y=.65;group.children[2].position.y=1.18;
  const glow=new V.MeshBasicMaterial({color:0x89c2bd});addBox(1.45,.04,2.55,glow,0,.34,0);for(const x of [-.92,.92])addBox(.22,.2,1.8,black,x,.5,-.15);
 }
 if(shape==='upright'){
  const height=3*(settings.uprightSize||2),width=height*(photo?.w||3)/(photo?.h||4),bottom=1.42,frame=material(0xe5d8b7),cargo=new V.Group();cargo.name='Oversized upright photographic cargo';cargo.userData.photoCargo=true;cargo.userData.height=height;cargo.userData.width=width;group.add(cargo);
  const bar=(w,h,d,x,y,z)=>{const b=new V.Mesh(new V.BoxGeometry(w,h,d),frame);b.position.set(x,y,z);cargo.add(b);};
  cargo.rotation.y=(settings.photoRotation||0)*Math.PI/180;
  if(settings.uprightFrame){const t=settings.uprightBorder||.06;bar(width+2*t,t,.08,0,bottom-t/2,0);bar(width+2*t,t,.08,0,bottom+height+t/2,0);bar(t,height,.08,-width/2-t/2,bottom+height/2,0);bar(t,height,.08,width/2+t/2,bottom+height/2,0);}
  const face=new V.Mesh(new V.PlaneGeometry(width,height),new V.MeshBasicMaterial({color:photo?0xffffff:0xd2d3c5,side:V.DoubleSide}));face.position.set(0,bottom+height/2,.01);face.userData.vehiclePhoto=true;cargo.add(face);
 }
 if(shape==='slab'){const ratio=(photo?.w||1)/(photo?.h||1),depth=Math.min(3.4,3.6/ratio),width=depth*ratio,body=group.children[0];body.scale.set(width/1.55,.55,depth/2.9);body.rotation.y=(settings.photoRotation||0)*Math.PI/180;body.userData.vehiclePhoto=true;body.name='Complete photographic slab';}

 // Visual size is deliberately absent from core.newCar/drive/contact state.
 group.userData.physicalFootprint='original-v02';return group;
}

const C=globalThis.THREE;
const ACCESSORY_TYPES=['frames','fresheners','dice','charms'];
function cockpitPoint(car,x,y,z){return new C.Vector3(x,y,z).applyEuler(new C.Euler(-car.pitch,car.heading,car.roll||0,'YXZ')).add(new C.Vector3(car.x,car.y||0,car.z));}
function placeDashboardCamera(camera,car,tilt=true){camera.position.copy(cockpitPoint(car,-.25,1.48,.05));if(tilt)camera.up.copy(cockpitPoint(car,0,1,0).sub(cockpitPoint(car,0,0,0)));else camera.up.set(0,1,0);camera.lookAt(cockpitPoint(car,-.25,1.42,30));camera.updateMatrixWorld(true);}
function placeRearCamera(camera,car,tilt=true){camera.position.copy(cockpitPoint(car,0,1.55,-.8));if(tilt)camera.up.copy(cockpitPoint(car,0,1,0).sub(cockpitPoint(car,0,0,0)));else camera.up.set(0,1,0);camera.lookAt(cockpitPoint(car,0,1.48,-45));camera.updateMatrixWorld(true);}
function advanceAccessorySway(s,car,dt){if(!Number.isFinite(s.speed)){s.speed=car.speed;s.heading=car.heading;s.x=0;s.z=0;s.vx=0;s.vz=0;return s;}const step=clamp(dt,0,.05);if(step<=0)return s;const acceleration=clamp((car.speed-s.speed)/Math.max(dt,.001),-30,30),lateral=clamp(wrapAngle(car.heading-s.heading)/Math.max(dt,.001)*car.speed,-25,25);s.speed=car.speed;s.heading=car.heading;const tx=clamp(acceleration*.004,-.12,.12),tz=clamp(-lateral*.005,-.14,.14);s.vx+=(tx-s.x)*32*step-s.vx*7*step;s.vz+=(tz-s.z)*32*step-s.vz*7*step;s.x=clamp(s.x+s.vx*step,-.19,.19);s.z=clamp(s.z+s.vz*step,-.19,.19);return s;}
function cockpitMaterial(colour){return new C.MeshStandardMaterial({color:colour,roughness:1,flatShading:true});}
class Cockpit{
 constructor(){this.scene=new C.Scene();this.camera=new C.PerspectiveCamera(52,1,.02,10);this.scene.add(new C.HemisphereLight(0xffffff,0x40504b,1.5));this.rearCamera=new C.PerspectiveCamera(65,4,.1,220);this.target=new C.WebGLRenderTarget(384,96,{minFilter:C.LinearFilter,magFilter:C.LinearFilter,depthBuffer:true});this.target.texture.encoding=C.sRGBEncoding;this.target.texture.repeat.x=-1;this.target.texture.offset.x=1;this.sway={};this.mirrorClock=1;this.hanging=[];}
 rebuild(world){
  if(this.root){this.scene.remove(this.root);const gs=new Set(),ms=new Set();this.root.traverse(o=>{if(o.geometry)gs.add(o.geometry);if(o.material)for(const m of Array.isArray(o.material)?o.material:[o.material])ms.add(m);});gs.forEach(g=>g.dispose());ms.forEach(m=>m.dispose());}
  this.root=new C.Group();this.scene.add(this.root);this.hanging=[];this.accessories=[];const s=world.settings,future=s.interiorStyle==='minimal',panel=cockpitMaterial(s.dashboardColour&&s.dashboardColour!=='auto'?s.dashboardColour:future?0x455a56:0x4e4840),dark=cockpitMaterial(0x202b29),trim=cockpitMaterial(future?0xbccdc2:0x807967),cream=cockpitMaterial(0xe3dcc8),photo=world.photos.find(p=>p.id===world.surfaces.dashboard?.photoId)||world.photos[0],texture=world.surfaceTexture('dashboard',{...world.surfaces.dashboard,photoId:photo?.id});
  const box=(parent,w,h,d,m,x,y,z)=>{const mesh=new C.Mesh(new C.BoxGeometry(w,h,d),m);mesh.position.set(x,y,z);parent.add(mesh);return mesh;};
  box(this.root,3.2,.5,.65,panel,0,-.83,-1.65);box(this.root,3.4,.06,.3,trim,0,-.57,-1.85);box(this.root,3.4,.1,.1,trim,0,1.03,-1.9);
  for(const side of [-1,1]){const pillar=box(this.root,.07,1.9,.08,panel,side*1.38,.12,-1.95);pillar.rotation.z=-side*.08;}
  this.wheel=new C.Group();this.wheel.position.set(-.55,-.63,-1.1);this.root.add(this.wheel);const rim=new C.Mesh(new C.TorusGeometry(future?.19:.24,.026,6,24),dark);this.wheel.add(rim);box(this.wheel,.38,.025,.04,trim,0,0,0);box(this.wheel,.03,.22,.04,trim,0,-.1,0);
  for(let i=0;i<(future?1:2);i++){const gauge=new C.Mesh(new C.CircleGeometry(future?.13:.09,20),dark);gauge.position.set(-.6+i*.23,-.56,-1.5);this.root.add(gauge);const needle=box(this.root,.008,.085,.008,cream,gauge.position.x,gauge.position.y,-1.48);if(i===0)this.needle=needle;}
  this.mirror=new C.Group();this.mirror.position.set(0,.52,-1.25);this.root.add(this.mirror);box(this.mirror,.54,.18,.045,dark,0,0,0);const face=new C.Mesh(new C.PlaneGeometry(.49,.135),new C.MeshBasicMaterial({map:this.target.texture,depthTest:false}));face.position.z=.025;this.mirror.add(face);this.mirror.visible=s.rearMirror!==false;
  box(this.root,.035,.16,.035,trim,0,.68,-1.25); // Small roof mount remains if the optional mirror is off.
  const counts={frames:s.frames||0,fresheners:s.fresheners||0,dice:s.dice||0,charms:s.charms||0};let hung=0;const total=counts.fresheners+counts.dice+counts.charms;
  for(const type of ACCESSORY_TYPES)for(let i=0;i<counts[type];i++){
   const key=type+'-'+i,offset=world.vehicleLayout?.[key]||{x:0,y:0},group=new C.Group();group.userData.accessory=key;this.accessories.push(group);this.root.add(group);
   if(type==='frames'){
    const width=Math.min(.3,.18*(photo?.w||1)/(photo?.h||1))*(s.dashboardPhotoSize||1),height=width*(photo?.h||1)/(photo?.w||1);group.position.set((i-(counts.frames-1)/2)*.37+.35+offset.x,-.49+offset.y,-1.7);
    if(s.dashboardFrame!==false)box(group,width+.04,height+.04,.035,cockpitMaterial(s.frameColour||0x807967),0,0,0);const face=new C.Mesh(new C.PlaneGeometry(width,height),new C.MeshBasicMaterial({map:texture,side:C.DoubleSide}));face.position.z=.025;group.add(face);
   }else{
    // Each string originates at the mirror's lower edge; spread is deliberately confined to the top of the windscreen.
    const anchorX=total===1?0:(hung/(total-1)-.5)*.44;group.position.set(anchorX,.425,-1.22);const length=.19+(hung%3)*.035+offset.y,spread=(hung-(total-1)/2)*.047+offset.x;hung++;
    const thread=new C.Mesh(new C.CylinderGeometry(.002,.002,1,4),dark),end=new C.Vector3(spread,-length,0),mid=end.clone().multiplyScalar(.5);thread.position.copy(mid);thread.scale.y=end.length();thread.quaternion.setFromUnitVectors(new C.Vector3(0,1,0),end.clone().normalize());group.add(thread);
    const item=new C.Group();item.position.copy(end);group.add(item);this.hanging.push(group);
    if(type==='fresheners'){
     const shape=new C.Shape();shape.moveTo(0,.065);shape.lineTo(-.055,-.025);shape.lineTo(-.024,-.025);shape.lineTo(-.024,-.055);shape.lineTo(.024,-.055);shape.lineTo(.024,-.025);shape.lineTo(.055,-.025);shape.closePath();const geometry=new C.ShapeGeometry(shape),uv=geometry.attributes.uv,p=geometry.attributes.position;for(let k=0;k<p.count;k++)uv.setXY(k,p.getX(k)/.11+.5,(p.getY(k)+.055)/.12);const leaf=new C.Mesh(geometry,new C.MeshBasicMaterial({map:texture,color:0xffffff,side:C.DoubleSide}));item.add(leaf);
    }else if(type==='dice'){
     for(const x of [-.035,.035]){const die=box(item,.052,.052,.052,cream,x,x*.25,0);die.rotation.set(.2,x*3,.15);for(const p of [[0,0],[-.014,.014],[.014,-.014]]){const pip=new C.Mesh(new C.CircleGeometry(.004,6),dark);pip.position.set(x+p[0],x*.25+p[1],.032);item.add(pip);}for(const edge of [-1,1])box(item,.06,.006,.006,cream,x,edge*.026+x*.25,.025);}
    }else{const charm=new C.Mesh(new C.OctahedronGeometry(.05,0),new C.MeshStandardMaterial({map:texture,color:0xd9b981,roughness:.7}));item.add(charm);}
   }
  }
 }
 sync(world){const signature=JSON.stringify([world.settings.interiorStyle,world.settings.dashboardPhotoSize,world.settings.dashboardFrame,world.settings.dashboardColour,world.settings.frameColour,world.settings.rearMirror,...ACCESSORY_TYPES.map(k=>world.settings[k]),world.vehicleLayout,world.surfaces.dashboard,world.photos.map(p=>[p.id,p.contentHash,p.revision])]);if(signature!==this.signature){this.signature=signature;this.rebuild(world);}}
 renderMirror(renderer,world,car){
  const target=renderer.getRenderTarget(),carVisible=world.car.visible,selectionVisible=world.selection?.visible,skyPosition=world.sky?.position.clone(),skyScale=world.sky?.scale.clone();placeRearCamera(this.rearCamera,car,world.settings.cameraTilt!==false);protectDrivingCamera(world,this.rearCamera,car);world.car.visible=false;if(world.selection)world.selection.visible=false;if(world.sky){world.sky.position.copy(this.rearCamera.position);world.sky.scale.setScalar(this.rearCamera.far/800);}
  try{renderer.setRenderTarget(this.target);renderer.render(world.scene,this.rearCamera);}finally{renderer.setRenderTarget(target);world.car.visible=carVisible;if(world.selection)world.selection.visible=selectionVisible;if(world.sky){world.sky.position.copy(skyPosition);world.sky.scale.copy(skyScale);}}
 }
 render(renderer,world,car,dt,aspect){this.sync(world);advanceAccessorySway(this.sway,car,dt);for(const object of this.hanging)object.rotation.set(this.sway.x,0,this.sway.z);this.wheel.rotation.z=-car.steer*.5;if(this.needle)this.needle.rotation.z=1.8-Math.abs(car.speed)/60*3.6;this.camera.aspect=aspect;this.camera.updateProjectionMatrix();this.root.scale.x=Math.min(1,aspect/1.4);this.mirrorClock+=dt;if(world.settings.rearMirror!==false&&this.mirrorClock>=1/20){this.mirrorClock=0;this.renderMirror(renderer,world,car);}const auto=renderer.autoClear;try{renderer.autoClear=false;renderer.clearDepth();renderer.render(this.scene,this.camera);}finally{renderer.autoClear=auto;}}
 dispose(){this.target.dispose();if(this.root){this.root.traverse(o=>{o.geometry?.dispose();if(o.material)o.material.dispose();});this.scene.remove(this.root);}}
}

const DRIVING_CAMERAS=['behind','bonnet','dashboard','cinematic'];
function nextDrivingCamera(mode){return DRIVING_CAMERAS[(DRIVING_CAMERAS.indexOf(mode)+1)%DRIVING_CAMERAS.length];}
function placeDrivingCamera(camera,mode,car,dt=.016,settings={}){
 if(mode==='dashboard'){placeDashboardCamera(camera,car,settings.cameraTilt!==false);return;}
 const D=globalThis.THREE;if(settings.cameraTilt!==false)camera.up.copy(cockpitPoint(car,0,1,0).sub(cockpitPoint(car,0,0,0)));else camera.up.set(0,1,0);
 if(mode==='bonnet'){camera.position.copy(cockpitPoint(car,0,1.35,1.8));camera.lookAt(cockpitPoint(car,0,1.2,45));}
 else if(mode==='cinematic'){const destination=cockpitPoint(car,6,3.6,-10);camera.position.lerp(destination,Math.min(1,dt*5));camera.lookAt(cockpitPoint(car,0,1,4));}
 else{camera.position.lerp(cockpitPoint(car,0,3.7,-7.4),Math.min(1,dt*6));camera.lookAt(car.x+Math.sin(car.heading)*8,(car.y||0)+1.1,car.z+Math.cos(car.heading)*8);}
 camera.updateMatrixWorld(true);
}
function selectedOpponentPhoto(photos,looks,index){return photos.find(p=>p.id===looks?.[index]?.photoId)||photos[index%photos.length];}

// Original synthesised voices; no network requests, recordings or licensed sample dependencies.
class VehicleAudio{
 constructor(Context=globalThis.AudioContext||globalThis.webkitAudioContext){this.Context=Context;this.muted=false;}
 async unlock(){if(!this.Context)return false;if(!this.context){const c=this.context=new this.Context();this.master=c.createGain();this.master.gain.value=0;const limiter=c.createDynamicsCompressor();limiter.threshold.value=-18;limiter.ratio.value=8;this.master.connect(limiter);limiter.connect(c.destination);this.engine=c.createOscillator();this.engine.type='sawtooth';this.engine.frequency.value=55;this.engineGain=c.createGain();this.engineGain.gain.value=0;this.filter=c.createBiquadFilter();this.filter.type='lowpass';this.filter.frequency.value=450;this.engine.connect(this.filter);this.filter.connect(this.engineGain);this.engineGain.connect(this.master);this.hover=c.createOscillator();this.hover.type='sine';this.hover.frequency.value=100;this.hoverGain=c.createGain();this.hoverGain.gain.value=0;this.hover.connect(this.hoverGain);this.hoverGain.connect(this.master);this.engine.start();this.hover.start();}try{if(this.context.state==='suspended')await this.context.resume();return this.context.state==='running';}catch{return false;}}
 setMuted(value){this.muted=!!value;if(this.context)this.master.gain.setTargetAtTime(this.muted?0:(this.active?.12:0),this.context.currentTime,.012);}
 update(car,settings,active,throttle=0){this.active=active;this.muted=!!settings.muted;if(!this.context)return;const c=this.context,t=c.currentTime,speed=clamp(Math.abs(car.speed),0,60),hover=settings.carShape==='hover';this.master.gain.setTargetAtTime(active&&!this.muted?.12:0,t,.08);this.engine.frequency.setTargetAtTime(44+speed*2.3+Math.max(0,throttle)*13,t,.11);this.filter.frequency.setTargetAtTime(280+speed*13+Math.max(0,throttle)*180,t,.15);this.hover.frequency.setTargetAtTime(95+speed*3,t,.18);this.engineGain.gain.setTargetAtTime(hover?0:.34,t,.12);this.hoverGain.gain.setTargetAtTime(hover?.27:0,t,.12);}
 dispose(){if(!this.context)return;this.engine.stop();this.hover.stop();this.context.close();this.context=null;}
}

function objectPresentation(object,settings){if(['wire','photo'].includes(object.renderStyle))return object.renderStyle;if(settings.style!=='photo')return settings.style;return(hash(object.id+':photographic')%10000)/100<(settings.photoBalance??100)?'photo':'wire';}
function landmarkMesh(data,photo,texture,settings){const L=globalThis.THREE,g=new L.Group(),h=10,w=h*(photo?.w||1)/(photo?.h||1),shape=data.landmarkShape||'panel',geo=shape==='diamond'?new L.OctahedronGeometry(5,0):shape==='column'?new L.CylinderGeometry(2.5,2.5,14,6):new L.BoxGeometry(w,h,shape==='block'?5:.08),material=new L.MeshStandardMaterial({map:texture,color:0xffffff,roughness:1,flatShading:true,side:L.DoubleSide,emissive:0xffffff,emissiveMap:texture,emissiveIntensity:(data.glow||0)*.8,wireframe:objectPresentation(data,settings)==='wire'}),mesh=new L.Mesh(geo,material);material.userData={role:'front',photo:texture,original:new L.Color(0xffffff)};mesh.position.y=shape==='column'?7:5;g.add(mesh);Object.assign(g.userData,{landmark:true,height:shape==='column'?14:10,width:['diamond','column'].includes(shape)?10:w,depth:shape==='block'?5:shape==='column'?5:shape==='diamond'?10:.08});return g;}
function refreshLandmarkControls(){if(!$('landmark-count'))return;$('landmark-count').textContent=state.settings.landmarkCount;$('landmarkCount').value=state.settings.landmarkCount;$('landmark-less').disabled=state.settings.landmarkCount<=0;$('landmark-more').disabled=state.settings.landmarkCount>=8;const o=state.objects.find(o=>o.id===state.selectedObject);$('landmark-object-controls').hidden=!o?.landmark;if(o){$('object-presentation').value=o.renderStyle||'inherit';if(o.landmark){$('landmark-shape').value=o.landmarkShape||'panel';$('landmark-movement').value=o.movement||'still';$('landmark-glow').value=o.glow||0;}}}
function bindLandmarks(){for(const [id,delta]of [['landmark-less',-1],['landmark-more',1]])$(id).onclick=()=>busy('Arranging landmarks…',async()=>{recordWorldChange();state.settings.landmarkCount=clamp(state.settings.landmarkCount+delta,0,8);if(!state.settings.landmarkCount)state.surfaces.landmark.photoId=null;writeSettings();syncLandmark();world.syncObjects(state.objects);state.selectedObject=state.objects.filter(o=>o.landmark).at(-1)?.id||null;refreshEditor();refreshLandmarkControls();focusSurface('landmark');});for(const [id,key]of [['landmark-shape','landmarkShape'],['landmark-movement','movement'],['landmark-glow','glow'],['object-presentation','renderStyle']])$(id).onchange=e=>{const o=state.objects.find(o=>o.id===state.selectedObject);if(!o)return;recordWorldChange();o.auto=false;if(e.target.value==='inherit')delete o[key];else o[key]=key==='glow'?Number(e.target.value):e.target.value;world.syncObjects(state.objects);refreshLandmarkControls();};refreshLandmarkControls();}

const T=globalThis.THREE;
const PALETTES={coastal:[0xc8d5cf,0x667e74,0x253b3c,0xecc88b],pastel:[0xd2aaa1,0x9eaeb4,0x565568,0xe9d2a8],mono:[0xc3c5bf,0x8b8e89,0x303735,0xf2f0e4],warm:[0xcba47a,0x976754,0x4c3e3b,0xdfc298]};
function mat(color){return new T.MeshStandardMaterial({color,roughness:1,metalness:0,flatShading:true});}
function box(w,h,d,material,x=0,y=0,z=0){const m=new T.Mesh(new T.BoxGeometry(w,h,d),material);m.position.set(x,y,z);return m;}
function colour(rgb){return new T.Color(rgb[0]/255,rgb[1]/255,rgb[2]/255);}
function textureFor(photo,analysis){
 const canvas=document.createElement('canvas'),b=analysis.box;canvas.width=b.width;canvas.height=b.height;const ctx=canvas.getContext('2d');ctx.drawImage(photo.canvas,b.x0,b.y0,b.width,b.height,0,0,b.width,b.height);const img=ctx.getImageData(0,0,b.width,b.height);
 for(let y=0;y<b.height;y++)for(let x=0;x<b.width;x++)if(!photo.mask[(b.y0+y)*photo.w+b.x0+x])img.data[(y*b.width+x)*4+3]=0;ctx.putImageData(img,0,0);
 const tex=new T.CanvasTexture(canvas);tex.encoding=T.sRGBEncoding;tex.anisotropy=4;return tex;
}
function makeBuilding(photo,settings,sharedPhotoTexture=null){
 const a=analysePhoto(photo.pixels,photo.w,photo.h,photo.mask,settings.detail),{height,width,depth}=proportionalBuildingSize(a.aspect,settings),palette=PALETTES[settings.palette];
 const group=new T.Group();group.name='Photo building';group.userData={method:'Procedural photo architecture; hidden sides inferred',width,height,depth,analysis:a};
 const side=mat(colour(a.bands[1])),roofMat=mat(colour(a.bands[0]).multiplyScalar(.7)),trim=mat(palette[3]),dark=mat(palette[2]);
 side.userData={role:'side',original:side.color.clone()};roofMat.userData={role:'roof',original:roofMat.color.clone()};trim.userData={role:'trim',original:trim.color.clone()};dark.userData={role:'dark',original:dark.color.clone()};
 const shape=new T.Shape();shape.moveTo(-width/2,0);shape.lineTo(width/2,0);for(let i=a.roof.length-1;i>=0;i--){const p=a.roof[i];shape.lineTo((p.x-.5)*width,p.y*height);}shape.closePath();
 const geo=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false,steps:1,curveSegments:1});geo.translate(0,0,-depth/2);geo.setIndex(Array.from({length:geo.attributes.position.count},(_,i)=>i));const shell=new T.Mesh(geo,[side,roofMat]);shell.name='Solid inferred walls and roof';group.add(shell);
 const frontGeo=new T.ShapeGeometry(shape),pos=frontGeo.attributes.position,uv=frontGeo.attributes.uv;for(let i=0;i<pos.count;i++)uv.setXY(i,pos.getX(i)/width+.5,pos.getY(i)/height);uv.needsUpdate=true;
 const tex=sharedPhotoTexture||textureFor(photo,a),frontMat=new T.MeshStandardMaterial({roughness:1,metalness:0,map:tex,transparent:true,alphaTest:.5,side:T.DoubleSide});frontMat.userData={role:'front',photo:tex,original:colour(a.average)};
 const front=new T.Mesh(frontGeo,frontMat);front.position.z=depth/2+.012;front.name='Selected photographic facade';group.add(front);

 applyBuildingWrapping(group,settings.wrapStyle||'front');group.userData.triangles=countTriangles(group);applyStyle(group,settings);return group;
}
function applyBuildingWrapping(group,mode){
 group.userData.wrapStyle=mode;if(mode==='wirephoto'){for(const child of group.children)child.visible=['Solid inferred walls and roof','Selected photographic facade'].includes(child.name);return;}if(mode==='front')return;const {width,height,depth}=group.userData;let texture;group.traverse(o=>{if(o.material?.userData?.role==='front')texture=o.material.userData.photo;});
 group.traverse(o=>{if(!o.isMesh)return;const materials=Array.isArray(o.material)?o.material:[o.material];for(const m of materials)if(['side','roof'].includes(m.userData?.role)){m.map=texture;m.userData.photo=texture;}
 if(o.name==='Solid inferred walls and roof'||mode==='wrap'&&o.material?.userData?.role==='front'){const p=o.geometry.attributes.position,n=o.geometry.attributes.normal,uv=o.geometry.attributes.uv;for(let i=0;i<p.count;i++){const z=p.getZ(i)+(o.name==='Solid inferred walls and roof'?0:depth/2);const v=wrappingUV(mode,p.getX(i)+o.position.x,p.getY(i)+o.position.y,z,n.getX(i),n.getY(i),n.getZ(i),width,height,depth);uv.setXY(i,...v);}uv.needsUpdate=true;}
 });
}
function applyStyle(group,settings){const p=PALETTES[settings.palette];group.traverse(o=>{if(!o.isMesh)return;for(const m of Array.isArray(o.material)?o.material:[o.material]){if(!m.userData?.role)continue;const role=m.userData.role;m.wireframe=settings.style==='wire';if(role==='front'){m.map=settings.style==='photo'?m.userData.photo:null;m.color.set(settings.style==='photo'?0xffffff:p[0]);m.transparent=settings.style==='photo';}else{m.map=settings.style==='photo'?(m.userData.photo||null):null;m.color.copy(settings.style==='photo'?(m.map?new T.Color(0xffffff):m.userData.original):new T.Color(p[role==='side'?1:role==='roof'?2:role==='trim'?3:2]));}if(group.userData.wrapStyle==='wirephoto'&&['side','roof'].includes(role)){m.wireframe=true;m.map=null;m.color.set(p[2]);}m.userData.tintBase=m.color.clone();m.needsUpdate=true;}});}
function countTriangles(group){let n=0;group.traverse(o=>{if(o.isMesh&&!o.userData.sceneryBatch)n+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3;});return Math.round(n);}
function disposeGroup(group,keep=new Set()){disposeGroups([group],keep);}

class World{
 constructor(canvas){
  this.renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));this.renderer.outputEncoding=T.sRGBEncoding;this.renderer.setClearColor(0xcadbd8);
  this.scene=new T.Scene();this.scene.background=new T.Color(0xcadbd8);this.scene.fog=new T.Fog(0xcadbd8,100,350);
  this.camera=new T.PerspectiveCamera(52,1,.1,600);this.camera.position.set(100,95,120);
  this.controls=new T.OrbitControls(this.camera,canvas);this.controls.enableDamping=true;this.controls.dampingFactor=.09;this.controls.maxPolarAngle=Math.PI*.48;this.controls.minDistance=4;this.controls.maxDistance=230;this.controls.target.set(0,0,0);
  this.hemi=new T.HemisphereLight(0xeef3eb,0x668078,1.05);this.scene.add(this.hemi);const sun=new T.DirectionalLight(0xffe3b7,.85);sun.position.set(-70,100,30);this.scene.add(sun);this.sun=sun;
  this.templateCache=new Map();this.surfaceCache=new Map();this.static=new T.Group();this.scene.add(this.static);this.assetRoot=new T.Group();this.scene.add(this.assetRoot);this.assetRoot.visible=false;
  this.car=this.createCar();this.scene.add(this.car);this.view='circuit';this.chase=true;this.resize();
 }
 resize(){const c=this.renderer.domElement,w=c.clientWidth,h=c.clientHeight;if(!w||!h)return;this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();}
 createCar(shape=this.settings?.carShape||'box',chosenPhoto=null){const g=new T.Group(),paint=mat(0xec6138),black=mat(0x273c3b),glass=mat(0x8ca8a4),white=mat(0xf7eccd);g.add(box(1.55,.48,2.9,paint,0,.59,0));g.add(box(1.25,.5,1.25,glass,0,1.07,-.15));g.add(box(1.26,.1,1.3,paint,0,1.36,-.15));g.add(box(.22,.015,2.85,white,-.23,.84,0));g.add(box(.22,.015,2.85,white,.23,.84,0));
 for(const x of [-.8,.8])for(const z of [-.9,.9]){const wheel=new T.Mesh(new T.CylinderGeometry(.33,.33,.22,10),black);wheel.rotation.z=Math.PI/2;wheel.position.set(x,.34,z);g.add(wheel);}for(const x of [-.51,.51]){g.add(box(.3,.16,.04,white,x,.66,1.46));g.add(box(.24,.14,.04,mat(0xc43c2d),x,.66,-1.46));}
 const shadow=new T.Mesh(new T.CircleGeometry(1.75,16),new T.MeshBasicMaterial({color:0x18352d,transparent:true,opacity:.21,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.position.y=.04;shadow.scale.x=.72;g.add(shadow);if(shape==='bus'){g.children[0].scale.set(1.05,2.2,1.5);g.children[0].position.y=.95;g.children[1].scale.set(1,1.3,2.8);g.children[1].position.y=1.8;g.children[2].scale.z=3;g.children[2].position.y=2.18;for(const child of g.children.slice(3))if(child.position.z)child.position.z*=1.5;}
 if(shape==='wedge'){const pos=g.children[0].geometry.attributes.position;for(let i=0;i<pos.count;i++)if(pos.getZ(i)>0&&pos.getY(i)>0)pos.setY(i,-.12);pos.needsUpdate=true;g.children[0].geometry.computeVertexNormals();g.children[1].scale.set(1,.65,.75);g.children[1].position.set(0,.94,-.55);g.children[2].position.set(0,1.15,-.55);g.children[2].scale.z=.75;g.children[3].visible=g.children[4].visible=false;}
 if(shape==='slab'){for(const child of g.children.slice(1,5))child.visible=false;g.children[0].scale.set(1.8,.55,1.1);g.children[0].position.y=.6;}
 const photo=chosenPhoto||(shape==='upright'&&this.vehicleVideo?this.vehicleVideo:null)||this.photos?.find(p=>photoId(p)===this.surfaces?.cars?.photoId)||this.photos?.[0];decorateVehicle(g,shape,photo,this.settings);g.userData.visualKey=vehicleVisualKey({...this.settings,carShape:shape,videoAspect:this.vehicleVideo?this.vehicleVideo.w/this.vehicleVideo.h:null},this.photos,this.surfaces);g.userData.carShape=shape;g.name='Player car';return g;}
 ribbon(track,inner,outer,material,height=.02){const v=[],uv=[],idx=[];for(let i=0;i<=track.n;i++){const p=track.points[i%track.n];for(const edge of [inner,outer]){const k=edge*(p.width||track.width)/track.width;v.push(p.x+p.nx*k,(p.y||0)+Math.tan(p.bank||0)*k+height,p.z+p.nz*k);uv.push((i===track.n?track.length:p.s||0)/10,edge===inner?0:1);}if(i<track.n){const j=i*2;idx.push(j,j+1,j+2,j+1,j+3,j+2);}}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();const m=new T.Mesh(g,material);this.static.add(m);return m;}
 build(photos,settings,track,objects){
  const retired=this.cacheTemplates(photos,settings,true),keep=this.sharedResources();disposeGroups([this.static,this.assetRoot,this.gateMarker],keep,retired);this.assetRoot.clear();this.objectRoot=null;this.architectureRoot=null;this.barrierRoot=null;this.photoStilts=null;
  this.static=new T.Group();this.static.name='Generated racing circuit';this.scene.add(this.static);this.assetRoot=new T.Group();this.scene.add(this.assetRoot);this.track=track;this.photos=photos;this.settings=settings;
  const grass=mat(0x91a694),sea=mat(0x668e93),asphalt=mat(0x414f50),pavement=mat(0xc8c6af),cream=mat(0xefe6cf),orange=mat(0xdd7650),half=track.width/2,extent=Math.max(...track.points.map(p=>Math.max(Math.abs(p.x),Math.abs(p.z))))*2+500;
  this.ground=createGround(track,grass);this.static.add(this.ground);
  this.road=this.ribbon(track,-half,half,asphalt,.05);const underside=mat(0x667069);underside.side=T.DoubleSide;this.ribbon(track,-half,half,underside,-.12);
  this.buildBarriers();
  const start=track.points[0],squares=Math.round(track.width);for(let k=0;k<squares;k++)for(let row=0;row<2;row++){const offset=(k+.5)*track.width/squares-half,m=box(track.width/squares,.02,.65,(k+row)%2?cream:asphalt,start.x+start.nx*offset+start.tx*row*.65,start.y+Math.tan(start.bank)*offset+.09,start.z+start.nz*offset+start.tz*row*.65);m.rotation.set(-Math.atan(start.grade),start.heading,-start.bank,'YXZ');this.static.add(m);}
  for(const side of [-1,1])this.static.add(box(.3,6,.3,orange,start.x+start.nx*(half+1.5)*side,start.y+3,start.z+start.nz*(half+1.5)*side));const banner=box(track.width+3.3,.8,.3,orange,start.x,start.y+5.8,start.z);banner.rotation.y=start.heading;this.static.add(banner);
  this.gateMarker=new T.Group();this.scene.add(this.gateMarker);
  this.updateVehicleShape();this.syncObjects(objects||generateObjects(photos,settings,track));this.rebuildArchitecture();this.inspect(0);this.setView(this.view);this.applyAtmosphere();return{triangles:countTriangles(this.static),buildings:this.objects.filter(o=>o.type==='building').length,length:track.length};
 }
 rebuildArchitecture(){if(this.architectureRoot)disposeGroup(this.architectureRoot,this.sharedResources());this.architectureRoot=new T.Group();this.architectureRoot.name='Photographic architecture';this.static.add(this.architectureRoot);buildPhotoTunnels(this,this.architectureRoot);buildPhotoWalls(this,this.architectureRoot);const used=new Set();this.architectureRoot.traverse(o=>{if(o.material?.map)used.add(o.material.map);});for(const [key,item]of this.surfaceCache)if(key.startsWith('architecture:')&&!used.has(item.texture)){item.texture.dispose();this.surfaceCache.delete(key);}this.applyQuality();this.applyAtmosphere();}
 hitArchitecture(previous,car){return hitPhotoWalls(this,previous,car);}
 buildBarriers(){if(this.barrierRoot)disposeGroup(this.barrierRoot);this.barrierRoot=new T.Group();this.barrierRoot.name='Minimal road edges';this.static.add(this.barrierRoot);if(this.settings.barriers===false)return;const points=this.track.points,v=[],indices=[];for(const side of [-1,1]){const offset=v.length/3;for(let i=0;i<=this.track.n;i++){const p=points[i%this.track.n],lateral=side*(p.width/2+.08),x=p.x+p.nx*lateral,z=p.z+p.nz*lateral,y=p.y+Math.tan(p.bank)*lateral;v.push(x,y,z,x,y+.65,z);if(i<this.track.n){const j=offset+i*2;indices.push(j,j+1,j+2,j+1,j+3,j+2);}}}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex(indices);g.computeVertexNormals();const material=new T.MeshStandardMaterial({color:0x9bada7,roughness:.8,side:T.DoubleSide});this.barrierRoot.add(new T.Mesh(g,material));}
 syncObjects(objects){
  if(this.objectRoot)disposeGroup(this.objectRoot,this.sharedResources());this.objectRoot=new T.Group();this.objectRoot.name='Editable scenery';this.static.add(this.objectRoot);this.objectMap=new Map();this.objects=objects;this.sceneryInstances=null;this.syncingObjects=true;
  for(const data of objects){let group;if(data.landmark){const photo=this.photos.find(p=>p.id===data.photoId)||this.photos[0],texture=this.surfaceTexture('landmark:'+data.id,{...defaultSurfaces().landmark,photoId:photo.id});group=landmarkMesh(data,photo,texture,this.settings);}else if(data.type==='building'){const index=Math.max(0,this.photos.findIndex(p=>photoId(p)===data.photoId));const base=this.templates[index],mode=wrappingFor(data,this.settings),display=objectPresentation(data,this.settings);if(mode==='front'&&display===this.settings.style)group=base.clone(true);else{this.wrappingCache ||= new Map();const key=photoId(this.photos[index])+':'+mode+'-'+display,signature=this.templateCache.get(photoId(this.photos[index])).signature;let entry=this.wrappingCache.get(key);if(!entry||entry.signature!==signature){if(entry){this.wrappingCache.delete(key);disposeGroup(entry.group,this.sharedResources());}entry={signature,group:makeBuilding(this.photos[index],{...this.settings,wrapStyle:mode,style:display},base.children[1].material.userData.photo)};this.wrappingCache.set(key,entry);}applyStyle(entry.group,{...this.settings,style:display});group=entry.group.clone(true);}}else if(data.type==='billboard')group=this.createBillboard(data);else{group=new T.Group();group.add(box(.3,2,.3,mat(0x7c6e55),0,1,0));const tree=new T.Mesh(new T.ConeGeometry(1.7,4,5),mat(0x497b68));tree.position.y=3.4;group.add(tree);}
   if(data.connection)connectBuilding(this,data,group,this.photos.find(p=>photoId(p)===data.photoId)||this.photos[0]);
   group.userData.objectId=data.id;group.name=data.type;this.objectMap.set(data.id,group);this.objectRoot.add(group);this.updateObject(data);
  }
  for(const [key,item]of this.surfaceCache)if((key.startsWith('billboard:')||key.startsWith('landmark:'))&&!objects.some(o=>`${o.landmark?'landmark':'billboard'}:${o.id}`===key)){item.texture.dispose();this.surfaceCache.delete(key);}batchScenery(this);this.syncingObjects=false;rebuildPhotoStilts(this);if(this.selectedObject)this.selectObject(this.selectedObject);this.applyQuality();this.applyAtmosphere();
 }
 updateObject(data){const group=this.objectMap.get(data.id);if(!group)return;if(data.connection){group.position.set(data.x,data.y,data.z);group.rotation.set(0,data.rotation,0);group.updateMatrixWorld(true);return;}const roadY=nearestTrack(this.track,data.x,data.z).centreY,w=(group.userData.width||0)*data.scale*data.sx/2,d=(group.userData.depth||0)*data.scale*data.sz/2,c=Math.cos(data.rotation),s=Math.sin(data.rotation),groundY=Math.max(...[[0,0],[-w,-d],[w,-d],[w,d],[-w,d]].map(([x,z])=>this.ground.heightAt?.(data.x+x*c+z*s,data.z-x*s+z*c)??roadY));group.position.set(data.x,(nearestTrack(this.track,data.x,data.z).distance>this.track.width/2+25&&this.settings.groundMode!=='void'?groundY+.05:Math.max(roadY,groundY+.05))+data.y,data.z);group.userData.baseY=group.position.y;group.userData.baseRotation=data.rotation;sceneryRotation(group,data,this.settings,this.track);group.scale.set(data.scale*data.sx,data.scale*data.sy,data.scale*data.sz);buryPhotograph(this,data,group);group.updateMatrixWorld(true);updateSceneryInstance(this,data.id);if(!this.syncingObjects)rebuildPhotoStilts(this);if(this.selectedObject===data.id&&this.selection)this.selection.setFromObject(group);}
 createBillboard(data){const group=new T.Group(),config={...(this.surfaces?.billboards||defaultSurfaces().billboards),photoId:data.photoId||this.surfaces?.billboards?.photoId||photoId(this.photos[0])},texture=this.surfaceTexture(`billboard:${data.id}`,config),width=data.width||10,height=width*.6;
  group.add(box(.4,5,.4,mat(0x6d6555),-width*.32,2.5,0));group.add(box(.4,5,.4,mat(0x6d6555),width*.32,2.5,0));const board=new T.Mesh(new T.BoxGeometry(width,height,.22),mat(0xe8d8b5));board.position.y=5+height/2;group.add(board);const face=new T.Mesh(new T.PlaneGeometry(width*.98,height*.98),new T.MeshBasicMaterial({map:texture,side:T.DoubleSide}));face.userData.billboardFace=true;face.position.set(0,5+height/2,.13);group.add(face);
  if(data.text){const c=document.createElement('canvas');c.width=512;c.height=96;const ctx=c.getContext('2d');ctx.fillStyle='#f2e7cd';ctx.fillRect(0,0,512,96);ctx.fillStyle='#243d34';ctx.textAlign='center';ctx.font='bold 34px Arial';ctx.fillText(data.text.slice(0,70),256,61,490);const tex=new T.CanvasTexture(c);tex.encoding=T.sRGBEncoding;const text=new T.Mesh(new T.PlaneGeometry(width,1.5),new T.MeshBasicMaterial({map:tex,side:T.DoubleSide}));text.position.set(0,4.25,.15);group.add(text);}return group;
 }
 selectObject(id){this.selectedObject=id;if(this.selection){this.scene.remove(this.selection);this.selection.geometry.dispose();this.selection.material.dispose();this.selection=null;}const selected=this.objectMap?.get(id);if(selected){this.selection=new T.BoxHelper(selected,0xf37940);this.scene.add(this.selection);}return selected;}
 pickObject(clientX,clientY){const r=this.renderer.domElement.getBoundingClientRect(),pointer=new T.Vector2((clientX-r.left)/r.width*2-1,-(clientY-r.top)/r.height*2+1),ray=new T.Raycaster();ray.setFromCamera(pointer,this.camera);const hits=ray.intersectObjects(this.objectRoot.children,true);for(const hit of hits){let g=hit.object;while(g&&!g.userData.objectId)g=g.parent;if(g)return g.userData.objectId;}return null;}
 pointOnGround(clientX,clientY){const r=this.renderer.domElement.getBoundingClientRect(),ray=new T.Raycaster();ray.setFromCamera(new T.Vector2((clientX-r.left)/r.width*2-1,-(clientY-r.top)/r.height*2+1),this.camera);return ray.intersectObject(this.ground)[0]?.point;}
 applyAtmosphere(){const s=this.settings,night=s.nightmare,color=night?0x26312f:s.groundMode==='void'&&!this.surfaces?.sky?.photoId?s.voidColour:0xcadbd8;this.scene.background.set(color);const distance=s.drawDistance||300;this.scene.fog=new T.Fog(color,Math.max(8,distance*(1-(s.fog||0)*.92)),distance);this.camera.far=Math.max(distance+100,600);this.camera.updateProjectionMatrix();if(this.hemi){this.hemi.intensity=(night?.35:1.05)*s.lighting;this.hemi.color.set(night?0x9ab29e:0xeef3eb);}if(this.sun){this.sun.intensity=(night?.45:.85)*s.lighting;this.sun.color.set(night?0xe09880:0xffe3b7);}applySkyPalette(this);applyNight(this);}
 updateVehicleShape(){if(this.car.userData.visualKey===vehicleVisualKey({...this.settings,videoAspect:this.vehicleVideo?this.vehicleVideo.w/this.vehicleVideo.h:null},this.photos,this.surfaces))return;const old=this.car;this.car=this.createCar();this.car.position.copy(old.position);this.car.rotation.copy(old.rotation);this.scene.add(this.car);disposeGroup(old,this.sharedResources());this.setOpponents(this.opponentMeshes?.length||0);this.setSurfaces(this.surfaces);}
 applyQuality(){const quality=this.settings?.quality||'clean',profile=QUALITY_PROFILES[quality]||QUALITY_PROFILES.clean;this.shaderClock ||= {value:0};if(this.renderer){this.renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio||1,profile.ratio));this.renderer.domElement.style.imageRendering=quality==='clean'?'auto':'pixelated';this.resize();}
  const materials=new Set();this.scene.traverse(o=>{if(o.material)for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);});
  for(const m of materials){for(const texture of [m.map,m.userData?.photo])if(texture){texture.magFilter=profile.nearest?T.NearestFilter:T.LinearFilter;texture.minFilter=profile.nearest?T.NearestFilter:T.LinearMipmapLinearFilter;texture.generateMipmaps=!profile.nearest;texture.needsUpdate=true;}
   if(m._flatpackQuality===quality)continue;m._flatpackQuality=quality;m.customProgramCacheKey=()=>`flatpack-${quality}-${m.userData.groundEffects?'ground':m.userData.compileRoad?'road':'standard'}`;
   m.onBeforeCompile=shader=>{if(profile.snap){shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>\nif (gl_Position.w > 0.01) { gl_Position.xy = floor(gl_Position.xy / gl_Position.w * ${profile.snap}.0 + 0.5) / ${profile.snap}.0 * gl_Position.w; }`);}
    if(m.userData.compileGround){m.userData.compileGround(shader);}else if(m.userData.compileRoad){m.userData.compileRoad(shader);}else if(quality==='distorted'){shader.uniforms.flatpackTime=this.shaderClock;shader.fragmentShader='uniform float flatpackTime;\n'+shader.fragmentShader;shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',T.ShaderChunk.map_fragment.replace('texture2D( map, vUv )','texture2D( map, floor(vUv * 32.0) / 32.0 + vec2(sin(vUv.y * 25.0 + flatpackTime * 0.8) * 0.025, cos(vUv.x * 19.0 + flatpackTime * 0.6) * 0.018) )'));}}
   m.needsUpdate=true;
  }
 }
 setOpponents(count){if(this.opponentMeshes)for(const mesh of this.opponentMeshes)disposeGroup(mesh,this.sharedResources());this.opponentMeshes=Array.from({length:count},(_,i)=>{const g=this.createCar(this.opponentLooks?.[i]?.shape||'box',selectedOpponentPhoto(this.photos||[],this.opponentLooks,i));g.children[0].material.color.set([0xe1bf58,0x6b9bba,0xa7ac76,0x966b9c,0xd18f6b,0x677b65,0x9eada7,0xb7747a][i%8]);g.userData.paint=g.children[0].material.color.getHex();this.scene.add(g);return g;});this.applyQuality();}
 cacheTemplates(photos,settings,deferDisposal=false){
  this.templateCache ||= new Map();this.surfaceCache ||= new Map();const retired=new Set(),active=new Set(photos.map(photoId));
  for(const [id,entry]of this.templateCache)if(!active.has(id)){collectResources(entry.group,retired);this.templateCache.delete(id);}
  this.templates=photos.map(photo=>{const id=photoId(photo),maskHash=photo.mask.reduce((a,v)=>Math.imul(a^v,16777619),2166136261),signature=[photo.contentHash||hash(photo.original||''),photo.revision||0,maskHash,photo.w,photo.h,settings.height,settings.depth,settings.detail,settings.buildingWidth||1].join(':');let cached=this.templateCache.get(id);if(!cached||cached.signature!==signature){if(cached)collectResources(cached.group,retired);cached={signature,group:makeBuilding(photo,{...settings,wrapStyle:'front'})};this.templateCache.set(id,cached);}applyStyle(cached.group,settings);return cached.group;});
  // Retire every stale variant before releasing their one shared facade texture.
  for(const [key,entry]of this.wrappingCache||[]){const base=this.templateCache.get(key.slice(0,key.lastIndexOf(':')));if(!base||base.signature!==entry.signature){collectResources(entry.group,retired);this.wrappingCache.delete(key);}}
  if(!deferDisposal)disposeResources(retired,this.sharedResources());return retired;
 }
 sharedResources(){const result=new Set();for(const {group}of [...this.templateCache.values(),...(this.wrappingCache?.values()||[])])collectResources(group,result);for(const entry of this.surfaceCache.values())result.add(entry.texture);if(this.videoTexture)result.add(this.videoTexture);if(this.skyGradient)result.add(this.skyGradient);return result;}
 surfaceTexture(role,config){const photo=this.photos.find(p=>photoId(p)===config.photoId);if(!photo){const old=this.surfaceCache.get(role);if(old){old.texture.dispose();this.surfaceCache.delete(role);}return null;}const signature=`${photoId(photo)}:${photo.contentHash||hash(photo.original||'')}:${photo.revision||0}:${role==='sky'?JSON.stringify([this.settings?.skySoftness,this.settings?.skyTiling]):role==='ground'?JSON.stringify([this.settings?.groundTreatment,this.settings?.groundColour,this.settings?.groundCoverage,this.settings?.groundSoftness]):0}`;let item=this.surfaceCache.get(role);if(!item||item.signature!==signature){if(item)item.texture.dispose();let canvas=processedSurface(photo,role,this.settings||{}),sourceCanvas=canvas;if((role==='sky'&&this.settings?.skySoftness>0)||(role==='ground'&&this.settings?.groundSoftness>0)){canvas=document.createElement('canvas');canvas.width=sourceCanvas.width;canvas.height=sourceCanvas.height;const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(canvas.width,canvas.height);pixels.data.set(gaussianRGBA(sourceCanvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height,role==='sky'?this.settings.skySoftness:this.settings.groundSoftness));ctx.putImageData(pixels,0,0);}const texture=new T.CanvasTexture(canvas);texture.encoding=T.sRGBEncoding;texture.wrapS=texture.wrapT=T.RepeatWrapping;item={signature,texture};this.surfaceCache.set(role,item);}const t=item.texture;t.repeat.set(config.repeat/config.scale,config.repeat/config.scale);t.rotation=config.rotation*Math.PI/180;t.offset.set(config.offsetX,config.offsetY);t.center.set(.5,.5);if(role==='sky'&&this.settings?.skyTiling==='single')t.repeat.set(1,1);if(role==='ground'&&this.settings?.groundTreatment==='single'){t.repeat.set(1,1);t.rotation=0;t.offset.set(0,0);}return t;}
 setSurfaces(surfaces=defaultSurfaces()){
  this.surfaces=surfaces;if(this.car.userData.visualKey&&this.settings)this.updateVehicleShape();for(const role of ['road','ground']){const mesh=this[role];if(!mesh)continue;const texture=role==='ground'&&this.settings.groundMode!=='photo'?null:this.surfaceTexture(role,surfaces[role]);mesh.material.map=texture;mesh.material.color.set(texture?0xffffff:role==='road'?0x414f50:0x91a694);if(role==='ground'){mesh.material.color.set(texture?0xffffff:this.settings.groundMode==='void'?this.settings.voidColour:terrainColour(this.settings.groundMode));installGroundEffects(mesh.material);const u=mesh.material.userData.groundEffects;u.fpGroundWarp.value=this.settings.groundMode==='photo'?this.settings.groundDistortion/100:0;u.fpGroundFlow.value=this.settings.groundMode==='photo'?this.settings.groundMovement/100:0;}mesh.material.needsUpdate=true;}
  const skyTexture=configureSky(this);
  for(const [index,carMesh]of [this.car,...(this.opponentMeshes||[])].entries()){const opponentPhoto=index?selectedOpponentPhoto(this.photos,this.opponentLooks,index-1):null,config=index?{...surfaces.cars,photoId:opponentPhoto?.id}:surfaces.cars,carTexture=this.surfaceTexture(index?'opponent-'+(index-1):'cars',config);carMesh.children[0].material.map=carTexture;carMesh.children[0].material.color.set(carTexture?0xffffff:carMesh===this.car?0xec6138:(carMesh.userData.paint||0x7fa59f));carMesh.children[0].material.needsUpdate=true;carMesh.traverse(o=>{if(o.userData.vehiclePhoto){o.material.map=carTexture||this.surfaceTexture('vehicle-fallback',{...surfaces.cars,photoId:photoId(this.photos[0])});o.material.needsUpdate=true;}});if(carMesh.userData.carShape==='upright'){carMesh.children[0].material.map=null;carMesh.children[0].material.color.set(carMesh.userData.paint||0x343d39);}}
  // Stage 01 assigns the building photo identity before mesh generation, retaining its proportions.
  // A global material overlay would overwrite independent landmark and edited-object photographs.
  configureRoadPhoto(this);this.updateBillboardSurfaces();this.applyAtmosphere();this.applyQuality();if(skyTexture&&this.settings?.skySoftness){skyTexture.magFilter=T.LinearFilter;skyTexture.needsUpdate=true;}
 }
 updateBillboardSurfaces(){for(const data of this.objects||[])if(data.type==='billboard'){const config={...this.surfaces.billboards,photoId:data.photoId||this.surfaces.billboards.photoId||photoId(this.photos[0])},texture=this.surfaceTexture(`billboard:${data.id}`,config);this.objectMap.get(data.id)?.traverse(o=>{if(o.userData.billboardFace){o.material.map=texture;o.material.needsUpdate=true;}});}}
 inspect(index){this.selected=index;this.assetRoot.clear();const asset=this.templates[index].clone(true);this.assetRoot.add(asset);this.asset=asset;if(this.view==='building')this.fit();}
 style(settings){this.settings=settings;this.templates.forEach(g=>applyStyle(g,settings));if(this.objects)this.syncObjects(this.objects);}
 setView(view){this.view=view;this.static.visible=view==='circuit';if(this.selection)this.selection.visible=view==='circuit';this.car.visible=view==='circuit';this.assetRoot.visible=view==='building';if(this.gateMarker)this.gateMarker.visible=false;this.controls.enabled=true;this.fit();}
 fit(){if(this.view==='building'){this.camera.position.set(14,11,18);this.controls.target.set(0,4,0);}else{const extent=this.track?Math.max(...this.track.points.map(p=>Math.hypot(p.x,p.z))):70;this.controls.maxDistance=extent*6;this.camera.position.set(extent*1.4,extent*1.4,extent*1.7);this.camera.far=Math.max(600,extent*6);this.camera.updateProjectionMatrix();this.controls.target.set(0,0,0);if(this.sky)this.sky.scale.setScalar(this.camera.far/800);}this.controls.update();}
 render(car,race,racing,dt,opponents=[]){
  animatePhotoWalls(this,dt);updateNight(this,car,dt);
  if(this.ground?.material.userData.groundEffects)this.ground.material.userData.groundEffects.fpGroundTime.value+=dt;
  if(this.videoTexture&&this.settings.carShape==='upright')this.car.traverse(o=>{if(o.userData.vehiclePhoto)o.material.map=this.videoTexture;});this.car.position.set(car.x,car.y||0,car.z);this.car.rotation.set(-car.pitch,car.heading,car.roll||0,'YXZ');if(this.selection)this.selection.visible=(!racing||this.editorOpen)&&this.view==='circuit';for(let i=0;i<(this.opponentMeshes?.length||0);i++){const mesh=this.opponentMeshes[i],other=opponents[i];mesh.visible=!!other&&this.view==='circuit';if(other){mesh.position.set(other.x,other.y,other.z);mesh.rotation.set(-other.pitch,other.heading,other.roll||0,'YXZ');}}
  const desiredFov=racing?52+Math.min(20,Math.max(0,Math.abs(car.speed)-22)*.24):52;if(Math.abs(this.camera.fov-desiredFov)>.02){this.camera.fov+=(desiredFov-this.camera.fov)*Math.min(1,dt*3);this.camera.updateProjectionMatrix();}const far=racing?Math.max(600,this.settings.drawDistance+100):Math.max(600,...this.track.points.map(p=>Math.hypot(p.x,p.z)*6));if(this.camera.far!==far){this.camera.far=far;this.camera.updateProjectionMatrix();if(this.sky)this.sky.scale.setScalar(far/800);}this.controls.enabled=!racing;
  if(racing){const behind=new T.Vector3(car.x-Math.sin(car.heading)*8.5,(car.y||0)+5.0,car.z-Math.cos(car.heading)*8.5),target=new T.Vector3(car.x+Math.sin(car.heading)*8,(car.y||0)+1.1,car.z+Math.cos(car.heading)*8);if(this.chase){placeDrivingCamera(this.camera,'behind',car,dt,this.settings);}else{this.camera.position.lerp(new T.Vector3(car.x-Math.sin(car.heading)*15,(car.y||0)+48,car.z-Math.cos(car.heading)*15),Math.min(1,dt*6));this.camera.lookAt(car.x,car.y||0,car.z);}const g=this.track.gates[race.nextGate];this.gateMarker.position.set(g.x,g.y,g.z);this.gateMarker.rotation.y=g.heading;this.gateMarker.visible=true;
  }else this.controls.update();const dashboard=racing&&this.settings.cameraMode==='dashboard';this.car.visible=this.view==='circuit'&&!(racing&&['dashboard','bonnet'].includes(this.settings.cameraMode));if(racing&&this.settings.cameraMode!=='behind')placeDrivingCamera(this.camera,this.settings.cameraMode,car,dt,this.settings);if(racing)protectDrivingCamera(this,this.camera,car,this.settings.cameraMode);if(this.shaderClock)this.shaderClock.value+=dt;for(const data of this.objects)if(data.landmark){const mesh=this.objectMap.get(data.id),time=this.shaderClock?.value||0;mesh.position.y=mesh.userData.baseY+(data.movement==='float'?Math.sin(time*.6)*1.2:0);mesh.rotation.y=mesh.userData.baseRotation+(data.movement==='spin'?time*.12:data.movement==='sway'?Math.sin(time*.5)*.18:0);}for(const mesh of this.objectMap.values())mesh.visible=!mesh.userData.batched&&(!racing||mesh.position.distanceTo(this.camera.position)<this.settings.drawDistance+30);cullScenery(this,this.camera,racing);if(this.sky)this.sky.position.copy(this.camera.position);const savedFog=this.scene.fog;if(!racing)this.scene.fog=null;try{this.renderer.render(this.scene,this.camera);}finally{this.scene.fog=savedFog;}if(dashboard){this.cockpit ||= new Cockpit();this.cockpit.render(this.renderer,this,car,dt,this.camera.aspect);}
 }
 exportGroup(scope){if(scope!=='circuit')return this.asset;const group=this.static.clone(true),remove=[];group.traverse(o=>{if(o.userData.sceneryBatch)remove.push(o);if(o.userData.batched)o.visible=true;});for(const o of remove)o.parent.remove(o);return group;}
}

const PG_EXPLORE_PRESETS={
 strata:{name:'STRATA · the first formation',architectureScale:1,architectureDensity:1,complexity:.6,openness:.55,floatingMix:.45,skeletalBalance:.16,exploreLayering:.65,exploreFragmentSize:1,exploreThickness:1},
 citadel:{name:'HOLLOW CITADEL · grounded chambers',architectureScale:1.25,architectureDensity:1.4,complexity:.9,openness:.38,floatingMix:0,skeletalBalance:.12,exploreLayering:.85,exploreFragmentSize:.8,exploreThickness:1.35},
 reef:{name:'SUSPENDED REEF · open ledges',architectureScale:1.1,architectureDensity:.65,complexity:.75,openness:.85,floatingMix:1,skeletalBalance:.42,exploreLayering:.35,exploreFragmentSize:1.5,exploreThickness:.65}
};
const PG_EXPLORE_PALETTES={
 quarry:['#416d65','#b9755e','#b6c8ae','#ffe4a2','#c9d1c4','#9bafa6'],
 chalk:['#d0ccbb','#596d66','#9fa894','#edc68c','#dfddd2','#9da69b'],
 dusk:['#584c72','#b87883','#b4a2c0','#efeab2','#bcb3bf','#777889']
};
function pgExplorePalette(s,photos=[]){const sampled=photos.flatMap(p=>p.palette||[]),colours=s.explorePalette==='photographs'&&sampled.length>=3?[sampled[0],sampled[Math.floor(sampled.length/3)],sampled[Math.floor(sampled.length*2/3)],'#ffe4a2','#c9d1c4','#9bafa6']:PG_EXPLORE_PALETTES[s.explorePalette];if(!colours)return s;const [exploreColour,exploreColour2,exploreWire,exploreAccent,skyColour,groundColour]=colours;return {...s,exploreColour,exploreColour2,exploreWire,exploreAccent,skyColour,groundColour};}
function pgExplorePreset(s,name){const p=PG_EXPLORE_PRESETS[name]||PG_EXPLORE_PRESETS.strata;const {name:label,...settings}=p;return {...s,...settings,explorePreset:PG_EXPLORE_PRESETS[name]?name:'strata'};}
// Small, deterministic colour study; no recognition service or remote upload.
function pgExploreSampleColours(pixels){const bins=new Map();for(let i=0;i<pixels.length;i+=4){if(pixels[i+3]<128)continue;const rgb=[0,1,2].map(k=>Math.min(224,Math.floor(pixels[i+k]/32)*32+16)),key=rgb.join(',');bins.set(key,(bins.get(key)||0)+1);}return [...bins].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,5).map(([key])=>'#'+key.split(',').map(v=>Number(v).toString(16).padStart(2,'0')).join(''));}
async function pgExploreSamplePhotos(photos){for(const photo of photos.slice(0,12)){if(photo.palette?.length)continue;const image=new Image();image.src=photo.data;await image.decode();const canvas=document.createElement('canvas');canvas.width=canvas.height=24;const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,24,24);photo.palette=pgExploreSampleColours(ctx.getImageData(0,0,24,24).data);image.src='';canvas.width=canvas.height=1;}return photos;}


// EXPLORE has its own spatial grammar. The older Playground and RACER generators
// remain selectable. Dimensions describe architecture, never photograph aspect.
function pgExploreInitial(settings){return {...settings,environmentMode:'megastructure',experience:'explore',flightModel:'experimental',mode:'exploration',architectureScale:1,architectureDensity:1,complexity:.6,openness:.55,floatingMix:.45,skeletalBalance:.16,photoCoverage:.68,extrusionDepth:1,extrusionTaper:.18,smearSoftness:.12,terrain:'void',groundTreatment:'solid',groundColour:'#9bafa6',skyColour:'#c9d1c4',skyMode:'solid',lighting:.78,illumination:.12,colourInfluence:.04,maxAltitude:480,drawDistance:1300,flightMaxSpeed:140,flightMomentum:.18,flightSteering:1.65,flightPitch:1.1,flightGravity:.8,flightBraking:68,collision:'slide',cameraDistance:18,cameraHeight:4,shadows:true,shadowQuality:'low',collisionResponse:.12};}

// Exact rectangular subtraction: carve navigable air first, keep only remaining
// solid pieces. The same pieces become visible meshes and collision hulls.
function pgExploreSubtract(a,b){
 const lo=a.lo.map((v,i)=>Math.max(v,b.lo[i])),hi=a.hi.map((v,i)=>Math.min(v,b.hi[i]));
 if(lo.some((v,i)=>v>=hi[i]))return[a];
 const out=[],add=(l,h)=>{if(h.every((v,i)=>v-l[i]>.45))out.push({...a,lo:l,hi:h});};
 add(a.lo.slice(),[lo[0],a.hi[1],a.hi[2]]);add([hi[0],a.lo[1],a.lo[2]],a.hi.slice());
 add([lo[0],a.lo[1],a.lo[2]],[hi[0],lo[1],a.hi[2]]);add([lo[0],hi[1],a.lo[2]],[hi[0],a.hi[1],a.hi[2]]);
 add([lo[0],lo[1],a.lo[2]],[hi[0],hi[1],lo[2]]);add([lo[0],lo[1],hi[2]],[hi[0],hi[1],a.hi[2]]);return out;
}
function pgExplorePlan(photos,s){
 if(!photos.length)throw Error('Add at least one photograph.');
 const random=rng(hash('explore-strata-'+s.seed)),scale=s.architectureScale,base=20+65*s.floatingMix,raw=[],voids=[],routes=[];
 const box=(x,y,z,w,h,d,role='layer')=>raw.push({lo:[x-w/2,y,z-d*(role==='spine'?s.extrusionDepth:1)/2],hi:[x+w/2,y+h,z+d*(role==='spine'?s.extrusionDepth:1)/2],role});
 const air=(x,y,z,w,h,d)=>voids.push({lo:[x-w/2,y-h/2,z-d/2],hi:[x+w/2,y+h/2,z+d/2]});
 const route=(name,points)=>routes.push({name,points:points.map(([x,y,z])=>({x:x*scale,y:(y+base)*scale,z:z*scale})),radius:2.4*scale});
 // One continuous, irregular stacked formation around an open central shaft.
 // Pillars tie thin slabs together; differing footprints create real ledges.
 const layers=10+Math.round(s.exploreLayering*15.384615),spacing=300/layers,open=24+s.openness*30,spread=1+(s.architectureDensity-1)*.22;
 air(0,160,0,open*2,360,open*2);
 air(0,58,0,600,24+12*s.openness,28+18*s.openness);
 air(16,163,0,32+20*s.openness,28,600);
 air(108,121,-72,85,36,72);air(66,121,-42,140,24,30);
 air(-106,232,66,72,32,74);air(-64,232,38,144,22,30);
 air(108,187,-72,22,340,22);
 route('Entrance / cross passage',[[-270,58,0],[0,58,0],[270,58,0]]);
 route('Central shaft',[[0,18,0],[0,330,0]]);
 route('Upper crossing',[[16,163,-270],[16,163,0],[16,163,270]]);
 route('Hidden chamber',[[0,121,-42],[108,121,-42],[108,121,-72],[108,282,-72]]);
 route('High chamber',[[0,232,38],[-106,232,38],[-106,232,66]]);
 route('Under the cantilever',[[-250,-8,0],[0,-8,0],[250,-8,0]]);
 for(let level=0;level<layers;level++){
  const y=level*spacing,step=level<5?(5-level)*7:level>15?-(level-15)*12:0;
  const drift=Math.sin(level*.38+s.seed)*22,bulge=Math.cos(level*.47+s.seed)*18;
  const left=(-150-step-18*random()+drift)*spread,right=(155+step+26*random()+drift)*spread,back=(-128-step-20*random()+bulge)*spread,front=(133+step+20*random()+bulge)*spread,h=(3+random()*3.5)*s.exploreThickness;
  const ring=[{x:(left-open)/2,z:(back+front)/2,w:-open-left,d:front-back},{x:(right+open)/2,z:(back+front)/2,w:right-open,d:front-back},{x:0,z:(back-open)/2,w:open*2,d:-open-back},{x:0,z:(front+open)/2,w:open*2,d:front-open}];
  for(const r of ring){const n=Math.max(2,Math.round(Math.max(r.w,r.d)/(45*s.exploreFragmentSize)));for(let i=0;i<n;i++){if(r.d>r.w)box(r.x,y,r.z-r.d/2+r.d*(i+.5)/n,r.w,h,r.d/n+.08);else box(r.x-r.w/2+r.w*(i+.5)/n,y,r.z,r.w/n+.08,h,r.d);}}
 }
 for(const [x,z]of [[-117,-92],[117,-92],[-117,94],[117,94]])for(let y=0;y<295;y+=31){const w=35+random()*18,d=32+random()*22;box(x+(random()-.5)*10,y,z+(random()-.5)*10,w,34,d,'spine');}
 // Long cantilevers, offset connecting bridges and a stepped crown.
 for(const [x,y,z,w,d]of [[-190,42,80,180,32],[192,137,-72,185,36],[-186,224,-64,170,27],[175,270,75,150,34],[0,90,66,280,25],[0,210,-65,280,26]])box(x,y,z,w,5,d,'bridge');
 for(let i=0;i<5;i++)box(65+i*4,296+i*7,-35,200-i*25,5,135-i*16,'crown');
 // The entry is a genuine enclosed ribbed passage within the mass, not a prop.
 for(let i=0;i<7;i++){box(-192+i*15,37,-26,18,40,7,'tunnel-wall');box(-192+i*15,37,26,18,40,7,'tunnel-wall');box(-192+i*15,77,0,18,4,59,'tunnel-roof');}
 // Sparse connecting fins and ledges articulate the outer silhouette. Every
 // addition is cut by the same navigable air volumes as the core formation.
 for(let i=0;i<Math.round(s.complexity*10*s.architectureDensity);i++){const side=i%2?-1:1,y=28+i*26;box(side*(135+random()*24),y,Math.sin(i*1.7)*110,70+random()*75,4*s.exploreThickness,18+random()*22,'bridge');}
 if(s.floatingMix<.25)for(const [x,z]of [[-117,-92],[117,-92],[-117,94],[117,94]])box(x,-base,z,44,base+4,42,'footing');
 const decorations=[];
 for(const a of raw){let pieces=[a];for(const cut of voids)pieces=pieces.flatMap(p=>pgExploreSubtract(p,cut));for(const p of pieces){const [w,h,depth]=p.hi.map((v,i)=>(v-p.lo[i])*scale),id=decorations.length;decorations.push({id:'explore-'+id,index:id,photoId:photos[id%photos.length].id,kind:'architecture',architecture:true,explore:true,decorative:true,style:'solid',material:'solid',surface:'fragment',role:p.role,x:(p.lo[0]+p.hi[0])/2*scale,y:(p.lo[1]+base)*scale,z:(p.lo[2]+p.hi[2])/2*scale,w,h,depth,rotation:0,taper:0,beamThickness:s.beamThickness,phase:0,motion:'still',rotationMode:false,fallen:0});}}
 // A restrained material composition follows height bands and spatial districts.
 // Crops vary per instance while textures and geometry remain shared.
 const colours=[s.exploreColour,s.exploreColour,s.exploreColour2,s.exploreWire],coverage=s.exploreTreatment==='abstract'?0:s.exploreTreatment==='photographic'?Math.max(.88,s.photoCoverage):s.photoCoverage;
 for(const o of decorations){
  const n=Number(o.id.slice(8)),r=rng(hash('surface-'+s.seed+'-'+n)),region=Math.floor((o.x/scale+210)/95)+Math.floor((o.z/scale+180)/90)*7+Math.floor((o.y/scale-base)/60)*13;
  o.index=((region+s.seed)%photos.length+photos.length)%photos.length;o.photoId=photos[o.index].id;
  o.colour=colours[(Math.floor((o.y/scale-base)/30)+(o.x>0?1:0))%colours.length];
  o.material=r()<coverage?'photo':'solid';
  if(o.role==='spine'&&r()<s.skeletalBalance*1.6||o.role==='bridge'&&r()<s.skeletalBalance)o.material='wire';
  o.surface=o.role==='spine'&&n%3===0?'intact':n%6===0?'smear':'fragment';
  o.taper=o.role==='spine'?s.extrusionTaper:0;o.style=o.surface;
  o.crop=[.2+r()*.6,.2+r()*.6,.55+r()*.45,n%5===0?.16:.6+r()*.4];
 }
 const landmark=(id,x,y,z,w,h,depth,material,rotation=0)=>decorations.push({...decorations[0],id:'explore-'+id,x:x*scale,y:(y+base)*scale,z:z*scale,w:w*scale,h:h*scale,depth:depth*scale,rotation,taper:0,material,role:id,surface:'intact',style:material,colour:'#abc5b8'});
 landmark('mirror',-228,38,-45,16,24,1.2,'mirror',-Math.PI/2);
 landmark('glass',208,190,72,32,24,.7,'glass',Math.PI/2);
 if(s.exploreTreatment!=='abstract'){const photo=photos[Math.min(2,photos.length-1)],h=48,w=Math.max(12,Math.min(85,h*photo.w/photo.h));landmark('intact',218,192,-65,w,h,12*s.extrusionDepth,'photo',Math.PI/2);const o=decorations[decorations.length-1];o.index=photos.indexOf(photo);o.photoId=photo.id;}

 const points=[[-204,58,0,'Entrance'],[-70,58,0,'Lower crossing'],[50,58,0,'Inner passage'],[0,105,0,'Central shaft'],[0,205,0,'High shaft'],[0,325,0,'Crown'],[108,121,-72,'Hidden chamber'],[108,265,-72,'Secondary shaft'],[-106,232,66,'High chamber'],[16,163,-105,'Upper entry'],[16,163,105,'Upper exit'],[-150,-8,0,'Underhang'],[150,-8,0,'Underhang'],[250,58,0,'Open air']];
 const collectibles=s.exploreTokens==='none'?[]:points.map(([x,y,z,name],i)=>({id:'explore-token-'+i,x:x*scale,y:(y+base)*scale,z:z*scale,name,index:i%photos.length,photoId:photos[i%photos.length].id,value:100}));
 const spawn={x:-480*scale,y:(150+base)*scale,z:-340*scale,heading:Math.atan2(480,340)};
 return{settings:s,explore:true,architecture:true,usedPhotos:new Set(decorations.filter(o=>o.material==='photo').map(o=>o.photoId)).size,cell:96,objects:[],decorations,photos:photos.map(({id,w,h,name})=>({id,w,h,name})),routes,voids,collectibles,formation:{base:base*scale,height:340*scale,width:600*scale,centre:{x:0,y:(base+160)*scale,z:0}},bounds:{minX:-1400*scale,maxX:1400*scale,minZ:-1400*scale,maxZ:1400*scale},spawn,signature:hash(JSON.stringify([s.seed,scale,s.openness,s.floatingMix,decorations.map(o=>[o.x,o.y,o.z,o.w,o.h,o.depth])]))};
}

// A fixed world-space course. Nothing in this profile moves or steers the craft.
function pgRouteCentre(z,s={}){
 const legacy=Math.sin(z*.002)*16+Math.sin(z*.0009)*12;if(s.racerCurveLegacy||!['journey','combined'].includes(s.racerCourse))return legacy;
 const d=s.racerDifficulty==='easy'?.66:s.racerDifficulty==='hard'?1.14:1,blend=clamp(z/230,0,1),intro=blend*blend*(3-2*blend),strength=(.7+(s.racerComplexity??.4)*.3)*d;
 return legacy+intro*strength*(110*Math.sin(z/310)+26*Math.sin(z/115));
}
function pgRouteHalfWidth(z,s){
 const n=Math.max(0,Math.floor(z/320)),u=(z-n*320)/320,combined=s.racerCourse==='combined',widths=combined?[40,27,18,12,10,38,11,25,32,25,18,14,10,10,40,45]:[40,26,18,12,10,38,23,25,18,14,10,10,28,45],t=clamp((u-.72)/.28,0,1),blend=t*t*(3-2*t),a=widths[n%widths.length],b=widths[(n+1)%widths.length],d=s.racerDifficulty==='easy'?1.18:s.racerDifficulty==='hard'?.86:1;
 return Math.max(7.5,(a+(b-a)*blend)*d);
}
function pgRacerTurnRate(speed,s,h){return (.94-Math.min(.24,Math.max(0,speed-28)*.0035))*(s.racerSensitivity||1)*(h.response/9)**.18;}

// Elevation anchors guarantee identical endpoints for independently generated chunks.
const PG_CONTINUOUS_LEVELS=[0,0,0,0,-68,-68,-42,0,0,0,0,60,60,60,0,0,0];
function pgContinuousType(index,s){const n=index%16,cycle=Math.floor(index/16),pick=hash(s.seed+':space:'+index),types=['open','choreography','trench','ground-dive','tube','cavern','mirror-tunnel','emergence','branch','choreography','skyway','megastructure','slot','crack','mirror-chamber','release'];let type=types[n];if(cycle&&n===2)type=pick%2?'trench':'crack';if(cycle&&n===5)type=pick%2?'cavern':'tube';if(s.racerTunnels===0&&['ground-dive','tube','cavern','mirror-tunnel','emergence','slot','mirror-chamber'].includes(type))type='open';return type;}

function pgBranchOffset(z,s){const index=Math.max(0,Math.floor(z/320));if(s.racerCourse!=='combined'||!s.racerBranches||pgContinuousType(index,s)!=='branch')return 0;const u=z-index*320,side=index%32<16?1:-1,offset=s.racerDifficulty==='easy'?0:s.racerDifficulty==='hard'?16:12,smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};return-side*offset*smooth((u-15)/115)*smooth((310-u)/100);}

// Match an architectural role to an image's real proportions, then fit inside
// a reserved solid envelope. The navigable space never shrinks to fit an image.
function pgSelectArchitecturalPhoto(photos,aspect,seed=0){
 const ranked=photos.map((p,index)=>({index,error:Math.abs(Math.log((p.w/p.h)/Math.max(.05,aspect)))})).sort((a,b)=>a.error-b.error||a.index-b.index),best=ranked[0].error,pool=ranked.filter(q=>q.error<best+.35);return pool[Math.abs(seed)%pool.length].index;
}
function pgPhotographicArchitecture(section,photos,s){
 if(!s.racerPhotoMode)return section;const out=[],mode=s.racerPhotoMode;
 for(const source of section.objects){const o={...source},seed=hash(o.id),pi=pgSelectArchitecturalPhoto(photos,o.w/o.h,seed);o.index=pi;o.photoId=photos[pi].id;
  const isolated=['landmark','monument','support'].includes(o.role)&&!o.portal&&!o.journeyDynamic;
  if(isolated){const centre=section.route[Math.min(section.route.length-1,Math.max(0,Math.round((o.z-section.start)/4)))]?.x||0,room=Math.max(o.w,Math.min(96,(Math.abs(o.x-centre)-30)*2)),envelope={w:room,h:o.h},size=s.photoSize||1,dimensions=pgPhotoDimensions(photos[pi],envelope.w*Math.min(1,size),envelope.h*Math.min(1,size),s.photoDistortion);o.w=dimensions.w;o.h=dimensions.h;o.depth*=s.photoThickness||1;o.photoProportional=true;}
  o.surface=mode==='intact'||(mode==='proportional'&&isolated)||mode==='hero'?'intact':mode==='smear'?'extrusion':mode==='stripes'?'bands':mode==='fragment'?'fragment':o.surface;
  if(isolated&&['stripes','fragment','mixed'].includes(mode)&&seed%3!==0){const rows=3+Math.round((s.photoFragmentation??.55)*7),cols=mode==='fragment'?2:1;
   for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){const h=o.h/rows,w=o.w/cols;out.push({...o,id:o.id+'-fragment-'+row+'-'+col,x:o.x+(col-(cols-1)/2)*w,y:o.y+row*h,h:h*.91,w:w*.97,depth:o.depth*(.65+(seed%7)/14),crop:[(col+.5)/cols,(row+.5)/rows,1/cols,1/rows],surface:'photo-slice',taper:0,rotation:0,pitch:0,roll:0});}continue;
  }out.push(o);
 }
 if(mode==='hero'){
  // Hero faces sit beside the route. Flanks grow away from its clear corridor.
  const template=out.find(o=>o.role==='landmark');if(template){const pi=pgSelectArchitecturalPhoto(photos,1.5,section.index),photo=photos[pi],dims=pgPhotoDimensions(photo,72,60,0),side=section.index%2?-1:1,x=template.x+side*35,z=section.start+195,y=section.route[48]?.y??6,base={...template,id:'hero-'+section.index,index:pi,photoId:photo.id,x:Math.abs(x)<95?side*110:x,y:y-3,z,w:dims.w,h:dims.h,depth:4*(s.photoThickness||1),rotation:0,pitch:0,roll:0,taper:0,material:s.racerTreatment==='hunter'?'solid':'photo',surface:'intact',role:'hero',photoProportional:true};out.push(base);
   for(const flank of [-1,1])for(let j=0;j<6;j++){const asym=s.heroSymmetry?1:flank<0?.72:1.18;out.push({...base,id:base.id+'-flank-'+flank+'-'+j,role:'hero-flank',x:base.x+flank*(dims.w/2+7+j*1.6),y:base.y+j*7*asym,w:11+j*2,h:2.5,depth:18+j*3,material:j%3===0?'wire':base.material,surface:'photo-slice',crop:[flank<0?.02:.98,(j+.5)/6,.02,1/6]});}
  }
 }
 section.objects=out;return section;
}

const pgAbstractSmooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
function pgAbstractZone(z,s){if(!(s.racerAbstractFrequency>0)||s.racerCourse!=='combined')return null;const n=Math.max(0,Math.floor(z/320)),cycle=Math.floor(n/16),part=n%16;if(part<11||part>13||cycle>0&&(hash(s.seed+':abstract:'+cycle)%1000)/1000>s.racerAbstractFrequency)return null;const u=(z-(cycle*16+11)*320)/960,phase=u<1/3?'COLOUR CHAMBER':u<2/3?'COLOUR CORRIDOR':u<.87?'COMING INTO FOCUS':'RETURN TO PHOTOGRAPHS';return{phase,u,strength:pgAbstractSmooth(u*8)*(1-pgAbstractSmooth((u-.65)/.35))*(s.racerAbstractIntensity??.8)};}
function pgAbstractArchitecture(section,photos,s){
 const zone=pgAbstractZone(section.start+160,s);if(!zone)return section;const swatches=photos.flatMap(p=>p.palette||[]).filter((c,i,a)=>a.indexOf(c)===i).slice(0,12);section.abstractPhase=zone.phase;
 for(const o of section.objects){if(o.nonColliding||o.portal||o.choreography||o.material==='mirror')continue;const local=pgAbstractZone(o.trackZ??o.z,s)||zone,k=hash(o.id+':abstract'),u=(k%1000)/1000,solid=(s.racerSolidBalance??.35)*local.strength,weights=[s.racerBlurBalance??.6,s.racerIntactBalance??.3,s.racerStripeBalance??.25,s.racerSmearBalance??.2],sum=weights.reduce((a,b)=>a+b,0)||1,t=((k>>>10)%1000)/1000*sum,col=s.racerAbstractColours==='custom'?s.racerAbstractColour:swatches[k%Math.max(1,swatches.length)]||s.racerColour2;
  o.abstractColour=col;if(u<solid){o.material='solid';o.abstractMode='solid';continue;}o.material='photo';o.abstractMode=t<weights[0]?'blur':t<weights[0]+weights[1]?'intact':t<weights[0]+weights[1]+weights[2]?'stripe':'smear';o.abstractBlur=o.abstractMode==='intact'?0:Math.round(local.strength*5)/5;o.surface='abstract';
 }return section;
}
function pgContinuousTunnelSkin(section,photos,s){if(!s.racerTunnelSkin||s.racerTunnelSkin==='existing')return section;const run=Math.floor(section.index/16)*16+(section.index%16<8?3:11),a=hash(s.seed+':wrap:'+run)%photos.length,b=(a+1)%photos.length;
 for(const o of section.objects){if(!o.tunnelFacet)continue;const f=o.tunnelFacet,two=s.racerTunnelSkin==='opposite',angle=(f.j+.5)*Math.PI*2/f.segments,index=two&&Math.cos(angle)<0?b:a;let v=(f.j/f.segments),dv=1/f.segments;if(two){v=((f.j/f.segments+.25)%1)*2;if(v>=1)v-=1;dv*=2;}o.index=index;o.photoId=photos[index].id;o.material='photo';o.surface='tunnel-wrap';o.tunnelUV={u:f.z/(Math.PI*(two?1:2)*f.radius*(photos[index].w/photos[index].h)),du:o.depth/(Math.PI*(two?1:2)*f.radius*(photos[index].w/photos[index].h)),v,dv};}
 return section;
}
function pgSpecialWorld(z,s){if(s.racerColourMode==='fixed'&&s.racerWorldTheme==='journey')return{deep:0,rug:0,abstract:pgAbstractZone(z,s)};const n=Math.max(0,Math.floor(z/320)),u=(z-n*320)/320,w=pgAbstractSmooth(u/.23)*(1-pgAbstractSmooth((u-.77)/.23));return{deep:s.racerWorldTheme==='deep-space'?1:s.racerWorldTheme==='rug'?0:n%16===15?w:0,rug:s.racerWorldTheme==='rug'?1:s.racerWorldTheme==='deep-space'?0:n%16===2?w:0,abstract:pgAbstractZone(z,s)};}

// The same polygon defines the visible opening and its collision clearance.
function pgOpeningPolygon(h){
 const x=h.x||0,y=h.y||0,rx=h.rx,ry=h.ry;if(h.type==='rect')return [[-rx,-ry],[-rx,ry],[rx,ry],[rx,-ry]].map(([a,b])=>({x:x+a,y:y+b}));
 if(h.type==='craft')return [[-1,-.25],[-.8,.18],[-.34,.35],[-.2,.9],[.2,.9],[.34,.35],[.8,.18],[1,-.25],[.45,-.55],[-.45,-.55]].reverse().map(([a,b])=>({x:x+a*rx,y:y+b*ry}));
 return Array.from({length:48},(_,i)=>{const a=-i/48*Math.PI*2,k=h.type==='organic'?1+.09*Math.sin(a*3)+.06*Math.cos(a*5):1;return{x:x+Math.cos(a)*rx*k,y:y+Math.sin(a)*ry*k};});
}
function pgOpeningClear(h,p,r){const poly=h.polygon||(h.polygon=pgOpeningPolygon(h));let inside=false,nearest=Infinity;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;const dx=b.x-a.x,dy=b.y-a.y,u=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy)));nearest=Math.min(nearest,Math.hypot(p.x-a.x-dx*u,p.y-a.y-dy*u));}return inside&&nearest>r;}
function pgObjectOpenings(o){return o.holes||[{x:0,y:o.holeCentre,rx:o.holeX,ry:o.holeY,type:o.portal==='circle'?'oval':'rect'}];}

const PG_NEW_DANGERS=['hole-wall','incoming-wall','sky-drop','zipper','rotating-cathedral','avalanche','moving-labyrinth','photo-stampede'];
function pgDangerBudget(s,z,speed){const factor=s.racerDifficulty==='easy'?.82:s.racerDifficulty==='hard'?1.12:1,v=speed||Math.min(s.racerDifficulty==='easy'?72:95,(s.racerStartSpeed+Math.max(0,z)*.009*s.racerProgression)*factor),turn=pgRacerTurnRate(v,s,PG_RACER_HANDLING[s.racerHandling]||PG_RACER_HANDLING.balanced),reaction=s.racerDifficulty==='easy'?.85:s.racerDifficulty==='hard'?.55:.7;return{speed:v,reaction,acceleration:v*turn,maxLateral:v*Math.sin(1.12),craftWidth:4.2,craftHeight:1.1,halfGap:s.racerDifficulty==='easy'?10:s.racerDifficulty==='hard'?4.9:6.5,spacing:Math.max(100,v*(reaction+1.15))};}
function pgDangerOffset(z,s,kind){if(!['eruption','zipper','avalanche','moving-labyrinth','photo-stampede','sky-drop','hole-wall'].includes(kind))return 0;const u=((z%320)+320)%320,t=clamp((u-25)/270,0,1),b=pgDangerBudget(s,z),available=Math.max(.25,160/b.speed-b.reaction),reachable=Math.min(12,b.acceleration*available*available/8,b.maxLateral*available/4),amp=Math.min(reachable,s.racerDifficulty==='easy'?4.5:6);return Math.sin(t*Math.PI*2)*Math.sin(t*Math.PI)*amp;}
function pgDangerObjects(kind,index,photos,s,frame){
 if(!PG_NEW_DANGERS.includes(kind)&&kind!=='eruption'&&kind!=='falling-photo'&&kind!=='falling-arch')return null;
 const out=[],budget=pgDangerBudget(s,frame.z),gap=budget.halfGap,base=frame.y-6;
 const add=(dx,dy,dz,w,h,depth,extra={})=>{const pi=pgSelectArchitecturalPhoto(photos,w/h,hash(kind+index+out.length)),o={id:'danger-'+index+'-'+out.length,section:index,index:pi,photoId:photos[pi].id,kind:'architecture',architecture:true,racer:true,journey:true,decorative:true,material:s.racerTreatment==='hunter'?'solid':'photo',surface:'intact',style:'solid',role:kind,x:frame.x+dx+pgRouteCentre(frame.z+dz,s)-pgRouteCentre(frame.z,s),y:base+dy,z:frame.z+dz,w,h,depth,taper:0,rotation:0,pitch:0,roll:0,pivotY:0,phase:index*.77,choreography:kind,journeyDynamic:true,triggerZ:frame.z+dz,duration:2.2,side:Math.sign(dx)||1,budget,...extra};out.push(o);return o;};
 const safe=dz=>pgDangerOffset(frame.z+dz,s,kind),wall=(dz,type='oval',extra={})=>{const h=kind==='hole-wall'?86:64,w=130,dy=-30,cy=36,offset=safe(dz),holes=[{x:offset,y:cy,rx:gap+(extra.incoming?2:0),ry:type==='craft'?13:7,type}];if(index%3===1)holes.push({x:offset+gap*2+8,y:cy,rx:gap*.65,ry:6,type:'oval'});if(index%3===2)for(const x of [-26,0,26])holes.push({x,y:cy+25,rx:9,ry:6,type:'rect'});return add(0,dy,dz,w,h,5,{portal:'multi',holes,pivotY:cy,...extra});};
 if(kind==='falling-arch'){const h=38,w=17,angle=Math.PI/3,hinge=h*Math.sin(angle);for(const side of [-1,1])add(side*hinge,0,0,w,h,3,{finalRoll:side*angle,archMeeting:{x:frame.x,y:base+h*Math.cos(angle),z:frame.z}});}
 if(kind==='falling-photo'){const span=54,h=60,angle=Math.asin(span/h);add(-27,0,0,5,h,3,{finalRoll:-angle});add(30,0,0,6,29,8,{choreography:null,journeyDynamic:false,role:'opposite-support',material:'solid'});}
 if(kind==='hole-wall'){const variant=hash(s.seed+':opening:'+index)%6,type=['oval','organic','craft','rect','rect','rect'][variant],a=wall(-55,type);if(variant===4)a.holes=[{x:safe(-55),y:36,rx:17,ry:3.8,type:'rect'}];if(variant===5)a.holes=[-1,0,1].flatMap(col=>[0,1].map(row=>({x:safe(-55)+col*(gap*2+10)+(row?5:0),y:36+row*24,rx:gap,ry:7,type:'rect'})));if(s.racerDifficulty!=='easy')wall(75,index%2?'rect':'oval');}
 if(kind==='incoming-wall'){wall(0,index%2?'rect':'organic',{travel:65,duration:4.5,incoming:true,rotationSwing:index%3===0?.12:0});}
 if(kind==='rotating-cathedral'){wall(0,'oval',{holes:[{x:0,y:36,rx:gap+2,ry:gap+2,type:'rect'}],rotationSwing:s.racerDifficulty==='hard'?.48:.3,frequency:.6});}
 if(kind==='eruption'||kind==='sky-drop')for(const [i,dz]of [-70,65].entries()){const offset=safe(dz),side=offset>=0?-1:1,w=30,h=24;add(offset+side*(gap+w/2),kind==='eruption'?-h:48,dz,w,h,6,{travel:kind==='eruption'?h:-48,delay:i*.2,duration:1.6,repeat:kind==='eruption'&&index%2===0});if(index%3===0)wall(dz,'rect',{y:base-30+(kind==='sky-drop'?48:0),travel:kind==='sky-drop'?-48:0,delay:.05,duration:.65});}
 if(kind==='zipper'||kind==='moving-labyrinth')for(const [i,dz]of [-75,65].entries()){const offset=safe(dz);for(const side of [-1,1])add(offset+side*(gap+(kind==='moving-labyrinth'?14:0)+20),-8,dz,40,35,kind==='moving-labyrinth'?72:8,{side,travel:kind==='moving-labyrinth'?9:1.5,phase:i*Math.PI,frequency:.55});if(kind==='moving-labyrinth'){add(offset+8,-4,dz,3,21,30,{travel:2,side:1,frequency:.4,role:'branch-divider'});add(offset,31,dz,88,2,72,{choreography:null,journeyDynamic:false});}}
 if(kind==='avalanche')for(let i=0;i<6;i++){const dz=-90+i*36,side=i%2?1:-1,h=30,w=7;add(safe(dz)+side*(gap+22),0,dz,w,h,3,{finalRoll:side*.65,delay:i*.12,duration:2.4});}
 if(kind==='photo-stampede')for(const [i,dz]of [-60,75].entries()){const offset=safe(dz);wall(dz,i?'organic':'rect',{incoming:true,travel:35+i*10,duration:5+i,rotationSwing:.08,phase:i});for(const side of [-1,1])add(offset+side*(gap+15),-8,dz+20,18,36,3,{incoming:true,travel:50+i*8,duration:4.5,rotationSwing:.2});}
 // Quiet ground plates anticipate drops/eruptions; they never collide.
 if(['sky-drop','eruption','avalanche'].includes(kind))for(const o of out.slice())if(!o.portal)out.push({...o,id:o.id+'-cue',y:base-1.8,h:.05,depth:Math.max(8,o.depth),material:'solid',accent:true,role:'hazard-cue',choreography:null,journeyDynamic:false,nonColliding:true});
 return out;
}
function sideChoice(i){return i%2?1:-1;}

const PG_CHOREOGRAPHIES=['falling-photo','sway-gate','eruption','cascade','falling-arch','shutter','rotating-panels','sliding-walls','parting-wall',...PG_NEW_DANGERS];
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
function pgChoreographyPose(o,time){
 if(!o.choreography)return o;const p={...o},elapsed=o.motionStarted===undefined?-1:time-o.motionStarted-(o.delay||0),t=smooth(elapsed/(o.duration||2)),wave=Math.sin(time*(o.frequency||.55)+(o.phase||0));
 switch(o.choreography){
  case'falling-photo':case'cascade':case'falling-arch':case'avalanche':p.roll=(o.roll||0)+(o.finalRoll||0)*t;break;
  case'sway-gate':p.x=o.x+wave*o.amplitude+(o.side||1)*Math.sin(time*.4)*1.1;break;
  case'eruption':p.y=o.y+(o.travel||0)*(o.repeat?(elapsed<0?0:smooth((Math.sin(elapsed*1.2-Math.PI/2)+1)/2)):t);break;
  case'sky-drop':p.y=o.y+(o.travel||0)*t;break;
  case'zipper':p.x=o.x+(o.travel||0)*wave;break;
  case'moving-labyrinth':p.x=o.x+(o.side||1)*(o.travel||0)*(1+wave)/2;break;
  case'rotating-cathedral':p.roll=(o.roll||0)+wave*(o.rotationSwing||.3);break;
  case'incoming-wall':case'photo-stampede':if(o.incoming){p.z=o.z-(o.travel||0)*t;}p.roll=(o.roll||0)+wave*(o.rotationSwing||0);break;
  case'shutter':p.y=o.y+(o.travel||18)*t;break;
  case'rotating-panels':p.rotation=(o.rotation||0)+wave*(o.amplitude||1.2);break;
  case'sliding-walls':p.x=o.x+(o.side||1)*(o.travel||15)*smooth((wave+1)/2);break;
  case'parting-wall':p.x=o.x+(o.side||1)*(o.travel||18)*t;break;
 }const dx=p.x-o.x,dz=p.z-o.z,a=o.motionYaw||0;p.x=o.x+dx*Math.cos(a)+dz*Math.sin(a);p.z=o.z-dx*Math.sin(a)+dz*Math.cos(a);return p;
}
function pgActivateChoreography(objects,z,time,speed){for(const o of objects)if(o.choreography&&o.motionStarted===undefined&&z>=o.triggerZ-Math.max(145,speed*4.8)){o.motionStarted=time;}}
function pgChoreographyKind(index,s){return s.racerMotion==='all'?PG_CHOREOGRAPHIES[(Math.floor(index/8)+Math.floor(index/16)*2)%PG_CHOREOGRAPHIES.length]:s.racerMotion;}
function pgChoreographyObjects(kind,index,photos,s,frame){
 const danger=pgDangerObjects(kind,index,photos,s,frame);if(danger)return danger;
 const objects=[],z=frame.z,x=frame.x,y=frame.y-6,level=Math.min(1,index/28),gap=(s.racerDifficulty==='easy'?12:s.racerDifficulty==='hard'?8:10)-level*1.3;
 const add=(dx,dy,dz,w,h,depth,extra={})=>{const pi=pgSelectArchitecturalPhoto(photos,w/h,hash(kind+index+objects.length));const o={id:'motion-'+index+'-'+objects.length,section:index,index:pi,photoId:photos[pi].id,kind:'architecture',architecture:true,racer:true,journey:true,decorative:true,material:s.racerTreatment==='hunter'?'solid':'photo',surface:'intact',style:'solid',role:'animated-photo',x:x+dx,y:y+dy,z:z+dz,w,h,depth,taper:0,rotation:0,pitch:0,roll:0,pivotY:0,phase:index*.77,choreography:kind,journeyDynamic:true,triggerZ:z,duration:2.1,side:Math.sign(dx)||1,...extra};objects.push(o);return o;};
 const portrait=(dx,dz,extra={})=>{const pi=pgSelectArchitecturalPhoto(photos,.5,index),ratio=photos[pi].w/photos[pi].h,h=Math.min(34,16/ratio),w=h*ratio;return add(dx,0,dz,w,h,1.5,{index:pi,photoId:photos[pi].id,...extra});};
 if(kind==='falling-photo')for(const side of [-1,1])portrait(side*26,0,{finalRoll:side*.65});
 if(kind==='sway-gate'){for(const side of [-1,1])add(side*(gap+9),-2,0,18,32,4,{side,amplitude:3,photoPair:true});add(0,29,0,gap*2+36,2,4,{choreography:null,journeyDynamic:false,material:'solid',role:'gateway'});}
 if(kind==='eruption')for(let i=0;i<6;i++){const side=i%2?1:-1;portrait(side*(gap+8),i*14-35,{y:y-32,travel:32,delay:i*.15,repeat:index%3===0});}
 if(kind==='cascade')for(let i=0;i<6;i++){const side=i%2?1:-1;portrait(side*26,i*17-35,{finalRoll:side*.7,delay:i*.17});}
 if(kind==='falling-arch'){
  // Design the final arch before animation: lower corners finish above the
  // 6 m flight level; a broad centre opening survives the entire sweep.
  const pi=pgSelectArchitecturalPhoto(photos,.65,index),ratio=photos[pi].w/photos[pi].h,h=34,w=Math.min(36,h*ratio),angle=Math.PI/3,hinge=h*Math.sin(angle)+w*Math.cos(angle)/2+3;
  for(const side of [-1,1])add(side*hinge,0,0,w,h,2.2,{finalRoll:side*angle,index:pi,photoId:photos[pi].id,archOpening:6,photoAspect:ratio});
 }
 if(kind==='shutter'){add(0,3,0,38,9,3,{travel:20});for(const side of [-1,1])add(side*25,-2,0,8,36,5,{choreography:null,journeyDynamic:false,material:'solid'});}
 if(kind==='rotating-panels')for(const side of [-1,1])portrait(side*(gap+10),0,{pivotY:12,amplitude:1.25,frequency:.55});
 if(kind==='sliding-walls')for(const side of [-1,1])add(side*(gap+9),-2,0,18,30,5,{side,travel:14});
 if(kind==='parting-wall')for(const side of [-1,1])add(side*12,0,0,24,36,4,{side,travel:gap+3});
 // Narrow luminous edges announce motion without adding invisible blockers.
 for(const o of objects.filter(o=>o.choreography)){const strip={...o,id:o.id+'-signal',w:.18,x:o.x+o.w/2+.12,material:'solid',accent:true,nonColliding:true,role:'motion-signal'};if(['falling-photo','cascade','falling-arch'].includes(kind))continue;objects.push(strip);}
 return objects;
}

function pgMotionSpeedBound(o){if(!o.choreography)return 0;const linear=Math.abs(o.travel||0)*1.5/Math.max(.2,o.duration||2)+Math.abs(o.amplitude||0)*(o.frequency||.65),angular=Math.hypot(o.w,o.h)*(Math.abs(o.finalRoll||0)*1.5/Math.max(.2,o.duration||2)+Math.abs(o.rotationSwing||0)*(o.frequency||.55));return linear+angular;}


const PG_JOURNEY_TYPES=['open','gates','trench','ground-dive','tube','cavern','wire-tunnel','emergence','skyway','megastructure','slot','crack','field','release'];
const PG_JOURNEY_LEVELS=[0,0,0,0,-68,-68,-45,-15,50,90,90,45,12,0,0];
const ease=t=>{t=clamp(t,0,1);return t*t*t*(t*(t*6-15)+10);};
function pgJourneyType(index,s){let type=s.racerCourse==='combined'?pgContinuousType(index,s):PG_JOURNEY_TYPES[index%14];if(type==='mirror-tunnel')type='tube';if(type==='mirror-chamber')type='cavern';if(s.racerTunnels===0&&['ground-dive','tube','cavern','wire-tunnel','emergence','slot'].includes(type))type='open';if(s.racerTunnels===2&&type==='gates')type='wire-tunnel';return type;}
function pgJourneyElevation(z,s){const index=Math.max(0,Math.floor(z/320)),n=index%(s.racerCourse==='combined'?16:14),t=(z-index*320)/320,levels=s.racerCourse==='combined'?PG_CONTINUOUS_LEVELS:PG_JOURNEY_LEVELS;const a=levels[n],b=levels[n+1];return (s.racerTunnels===0?Math.max(0,a)+(Math.max(0,b)-Math.max(0,a))*ease(t):a+(b-a)*ease(t));}
function pgJourneyCentre(z,s){return pgRouteCentre(z,s);}
function pgJourneyLine(z,s){if(s.racerCourse==='combined'&&pgContinuousType(Math.max(0,Math.floor(z/320)),s)==='choreography')return pgJourneyCentre(z,s)+pgDangerOffset(z,s,pgChoreographyKind(Math.max(0,Math.floor(z/320)),s));if(s.racerCourse==='combined'&&pgContinuousType(Math.max(0,Math.floor(z/320)),s)==='branch')return pgJourneyCentre(z,s)+pgBranchOffset(z,s);const n=Math.max(0,Math.floor(z/320)),u=(z-n*320)/320,kind=pgJourneyType(n,s),a=['gates','field','megastructure'].includes(kind)?7+s.racerComplexity*5:1.5;return pgJourneyCentre(z,s)+Math.sin(u*Math.PI*2)*Math.sin(u*Math.PI)*a*(hash('journey-line:'+s.seed+':'+n)%2?1:-1);}
function pgJourneyFrame(z,s){const e=pgJourneyElevation(z,s),grade=(pgJourneyElevation(z+.25,s)-pgJourneyElevation(z-.25,s))/.5,yaw=Math.atan((pgJourneyCentre(z+.25,s)-pgJourneyCentre(z-.25,s))/.5);return{x:pgJourneyCentre(z,s),y:e+6,z,grade,pitch:Math.atan(grade),yaw};}
function pgJourneyGroundHole(s,x,z){if(s.racerTunnels===0)return false;if(s.racerCourse==='combined'){const kind=pgContinuousType(Math.max(0,Math.floor(z/320)),s);return Math.abs(x-pgJourneyCentre(z,s))<34&&['ground-dive','emergence','mirror-tunnel'].includes(kind);}if(s.racerCourse!=='journey')return false;const q=((z%4480)+4480)%4480;return Math.abs(x-pgJourneyCentre(z,s))<32&&((q>975&&q<1160)||(q>2230&&q<2420));}
function pgJourneyEnclosure(z,s){const type=pgJourneyType(Math.max(0,Math.floor(z/320)),s);return['tube','cavern','slot','ground-dive','megastructure'].includes(type)?1:type==='wire-tunnel'?.35:0;}

function pgJourneyBaseSection(index,photos,s){
 const start=index*320,end=start+320,kind=pgJourneyType(index,s),random=rng(hash('journey-v024:'+s.seed+':'+index)),objects=[],collectibles=[],route=[],scale=s.racerScale;let serial=0;
 const challenge=clamp(.18+index*.035*s.racerProgression+s.racerComplexity*.35,0,.85),clear=9-3.1*challenge;
 const add=(x,y,z,w,h,d,role='mass',extra={})=>{const pi=(index*11+serial*7)%photos.length,o={id:'journey-'+index+'-'+serial++,section:index,index:pi,photoId:photos[pi].id,kind:'architecture',architecture:true,racer:true,journey:true,decorative:true,material:'solid',surface:'extrusion',style:'solid',role,x,y,z,w,h,depth:d,taper:0,rotation:0,pitch:0,roll:0,phase:0,motion:'still',beamThickness:.36,...extra};
  if(role==='framework')o.material='wire';else if(!o.accent&&s.racerTreatment!=='hunter'&&(hash(o.id+':material')%1000)/1000<s.racerCoverage*(s.racerTreatment==='world'?1:.65)){o.material='photo';o.surface=['ceiling','wall','gateway','fin'].includes(role)?'bands':serial%3?'extrusion':'fragment';}
  objects.push(o);return o;
 };
 const boxAt=(z,dx,dy,w,h,d,role,extra={})=>{const f=pgJourneyFrame(z,s);return add(f.x+dx*Math.cos(f.yaw)-dy*Math.sin(f.pitch)*Math.sin(f.yaw),f.y+dy*Math.cos(f.pitch)-h/2,z-dx*Math.sin(f.yaw)-dy*Math.sin(f.pitch)*Math.cos(f.yaw),w,h,d,role,{trackZ:z,pitch:f.pitch,rotation:f.yaw,...extra});};
 const portal=(z,shape='circle',radius=14,width=155,height=125)=>{const f=pgJourneyFrame(z,s),holeY=shape==='circle'?32:25,o=add(f.x,f.y-holeY,z,width*scale,height*scale,16,'portal',{portal:shape,holeX:Math.min(shape==='horizontal'?21:radius,pgRouteHalfWidth(z,s)),holeY:shape==='horizontal'?6.5:shape==='slot'?9:radius,holeCentre:holeY,pivotY:holeY,pitch:f.pitch,rotation:f.yaw});o.shape='portal-'+shape+'-'+scale;return o;};
 const gate=(z,dynamic=false)=>{const y=pgJourneyElevation(z,s),x=pgJourneyLine(z,s),height=23*scale,outside=18*scale,amplitude=dynamic?1.8*challenge:0;
  for(const side of [-1,1])add(x+side*(clear+outside/2+amplitude),y-2,z,outside,height,7,'gate-pier',{journeyDynamic:dynamic,dynamicKind:'slide',amplitude,phase:index*.73,side});
  add(x,y+height-2,z,clear*2+outside*2+amplitude*2,2.4,7,'gateway');
  for(const side of [-1,1])add(x+side*(clear+.3+amplitude),y,z-.1,.28,12,7.4,'beacon',{journeyDynamic:dynamic,dynamicKind:'slide',amplitude,phase:index*.73,side,nonColliding:true,accent:true});
 };
 const tube=(from,to,style='round',radius=14)=>{const interval=16;for(let z=from;z<=to;z+=interval){const f=pgJourneyFrame(z,s),segments=style==='wire'?4:12;
   const rx=style==='wire'?radius:pgRouteHalfWidth(z,s);if(style==='slot'){boxAt(z,-rx-2,0,4,19,interval+3,'wall');boxAt(z,rx+2,0,4,19,interval+3,'wall');boxAt(z,0,8.2,rx*2+8,2,interval+3,'ceiling');boxAt(z,0,-8.2,rx*2+8,2,interval+3,'floor');continue;}
   for(let j=0;j<segments;j++){const angle=(j+.5)*Math.PI*2/segments,r=radius,dx=Math.cos(angle)*rx,dy=Math.sin(angle)*r,roll=Math.atan2(r*Math.cos(angle),-rx*Math.sin(angle)),w=2*Math.hypot(rx*Math.sin(angle),r*Math.cos(angle))*Math.tan(Math.PI/segments)+.4,depth=style==='wire'?1.2:interval+3;const o=boxAt(z,dx,dy,w,style==='wire'?.7:2,depth,style==='wire'?'fin':'wall',{roll,tunnelFacet:style==='wire'?null:{j,segments,z,radius:r}});if(style==='wire')o.material='solid';}
   if(Math.round((z-from)/interval)%3===0)for(const side of [-1,1])boxAt(z,side*(rx-1.2),0,.2,1.4,2,'beacon',{nonColliding:true,accent:true});
  }};
 for(let z=start;z<=end;z+=4)route.push({x:pgJourneyLine(z,s),y:pgJourneyElevation(z,s)+6,z});
 // Foreground cues are fixed in world space. They are outside the traversable corridor.
 for(let z=start+16;z<end;z+=22)for(const side of [-1,1]){boxAt(z,side*26,-5,1,6,2,'edge');}
 for(let j=0;j<4+Math.round(s.racerDensity*5);j++){const z=start+30+random()*260,side=j%2?1:-1,dx=side*(46+random()*80),h=(32+random()*65)*scale;boxAt(z,dx,h/2-6,(12+random()*15)*scale,h,(14+random()*14)*s.extrusionDepth,'landmark');}
 if(['open','release','emergence','skyway'].includes(kind)){
  for(const z of [start+75,start+235])for(const side of [-1,1])boxAt(z,side*55,35,20*scale,70*scale,20,'framework');
  if(kind==='skyway'){for(let z=start;z<end;z+=24){boxAt(z,0,-9,46,2,26,'floor');for(const side of [-1,1])boxAt(z,side*24,-1,2,18,26,'wall');}gate(start+200,true);}
 }
 if(kind==='gates'){for(const z of [start+80,start+215])gate(z,s.racerHazards);}
 if(kind==='field')for(const z of [start+80,start+220]){gate(z,s.racerHazards);for(const side of [-1,1])boxAt(z+35,side*19,1,6,13,9,'obstacle',{journeyDynamic:!!s.racerHazards,dynamicKind:'rotate',amplitude:.3,phase:index,side});}
 if(kind==='trench'||kind==='crack')for(let z=start;z<end;z+=20){const half=pgRouteHalfWidth(z,s);for(const side of [-1,1])boxAt(z,side*(half+14),32,28,80,22,'wall',{roll:kind==='crack'?side*.08:0});}
 if(kind==='ground-dive'){tube(start+32,end);portal(start+42,'circle',14,180,150);}
 if(kind==='tube'){tube(start,end);gate(start+170,s.racerHazards);}
 if(kind==='cavern'){tube(start,end,'round',36);for(let z=start+50;z<end;z+=65)for(const side of [-1,1])boxAt(z,side*23,5,5,38,6,'column');gate(start+220,s.racerHazards);}
 if(kind==='wire-tunnel')tube(start,end,'wire',21);
 if(kind==='emergence'){tube(start,start+95);portal(start+80,'circle',14,150,120);}
 if(kind==='megastructure'){
  portal(start+40,'slot',12,190,160);tube(start+40,end-30,'slot');
  for(let z=start+35;z<end;z+=34)for(let level=0;level<6;level++)boxAt(z,0,18+level*7,(100+random()*90)*scale,1.7,20,'ceiling');
  gate(start+210,s.racerHazards);
 }
 if(kind==='slot'){portal(start+24,'horizontal',21,190,140);tube(start+24,end,'slot');}
 if(kind==='crack')portal(start+25,'slot',12,150,155);
 // The intended line is always open. Risk picks ask for a precise side line,
 // and are separated from moving gates so every phase remains reachable.
 for(let j=0;j<5;j++){const z=start+45+j*52,pi=(index*5+j)%photos.length;collectibles.push({id:'token-'+index+'-'+j,section:index,index:pi,photoId:photos[pi].id,x:pgJourneyLine(z,s),y:pgJourneyElevation(z,s)+6,z,risky:false});}
 if(index>0){const z=start+145,pi=(index*5+5)%photos.length;collectibles.push({id:'risk-'+index,section:index,index:pi,photoId:photos[pi].id,x:pgJourneyLine(z,s)+(index%2?1:-1)*4.5,y:pgJourneyElevation(z,s)+6,z,risky:true});}
 return pgContinuousTunnelSkin(pgPhotographicArchitecture({index,start,end,kind,objects,collectibles,route,clearance:2.2},photos,s),photos,s);
}
// Warp the authored arrangement as one system: render bodies, collision bodies,
// moving pivots, route markers and collectibles all share these exact coordinates.
function pgCurveSection(section,s){
 if(s.racerCurveLegacy)return section;const old={...s,racerCurveLegacy:true};
 const point=(p,trackZ=p.z)=>{const a=pgJourneyFrame(trackZ,old),b=pgJourneyFrame(trackZ,s),dx=p.x-a.x,dz=p.z-trackZ,angle=b.yaw-a.yaw,c=Math.cos(angle),sn=Math.sin(angle);return{x:b.x+dx*c+dz*sn,z:trackZ-dx*sn+dz*c,angle};};
 section.objects=section.objects.flatMap(o=>o.choreography==='moving-labyrinth'&&o.depth>20?Array.from({length:Math.ceil(o.depth/18)},(_,i)=>{const count=Math.ceil(o.depth/18),segment=o.depth/count,dz=(i-(count-1)/2)*segment;return{...o,id:o.id+'-curve-'+i,z:o.z+dz,x:o.x+pgJourneyCentre(o.z+dz,old)-pgJourneyCentre(o.z,old),depth:segment+1};}):[o]);
 for(const o of section.objects){const p=point(o,o.trackZ??o.z);o.x=p.x;o.z=p.z;o.rotation=(o.rotation||0)+p.angle;o.motionYaw=p.angle;o.journey=true;o.pitch=o.pitch||0;o.roll=o.roll||0;}
 for(const t of section.collectibles){const p=point(t);t.x=p.x;t.z=p.z;}
 for(const r of section.route)r.x+=pgJourneyCentre(r.z,s)-pgJourneyCentre(r.z,old);
 if(section.branches)for(const name of ['safe','risk']){const lane=section.branches[name],p=point({x:lane.x,z:section.branches.z});lane.x=p.x;lane.z=p.z;}
 section.halfWidth=pgRouteHalfWidth(section.start+160,s);return section;
}
function pgJourneySection(index,photos,s){return pgCurveSection(pgJourneyBaseSection(index,photos,{...s,racerCurveLegacy:true}),s);}
function pgJourneyCourse(photos,s){const sections=PG_JOURNEY_TYPES.map((_,i)=>pgJourneySection(i,photos,s)),plan={settings:s,racer:true,journey:true,architecture:false,cell:64,objects:[],decorations:sections.flatMap(q=>q.objects),collectibles:sections.flatMap(q=>q.collectibles),sections,photos:photos.map(({id,w,h,name,palette})=>({id,w,h,name,palette})),bounds:{minX:-1000,maxX:1000,minZ:-100,maxZ:4480},spawn:{x:pgJourneyCentre(0,s),y:6,z:0,heading:pgJourneyFrame(0,s).yaw},finish:4480};plan.signature=hash(JSON.stringify(['journey-v024',s.seed,s.racerComplexity,s.racerDensity,s.racerScale,s.racerStartSpeed,s.racerProgression,s.racerTunnels,s.racerEndless,s.extrusionDepth,s.extrusionTaper,s.racerHazards]));return plan;}

function pgJourneyPose(o,time){if(o.choreography)return pgChoreographyPose(o,time);if(!o.journeyDynamic)return o;const wave=Math.sin(time*.65+o.phase),pose={...o};if(o.dynamicKind==='rotate')pose.roll=(o.roll||0)+wave*o.amplitude;else pose.x=o.x+wave*o.amplitude*(o.side||1);return pose;}
function pgJourneyLocal(o,p,time){const q=pgJourneyPose(o,time),dx=p.x-q.x,dy=p.y-q.y-(q.pivotY??q.h/2),dz=p.z-q.z,cy=Math.cos(q.rotation),sy=Math.sin(q.rotation),cp=Math.cos(q.pitch),sp=Math.sin(q.pitch),cr=Math.cos(q.roll),sr=Math.sin(q.roll),x=dx*cy-dz*sy,z=dx*sy+dz*cy,y=dy*cp-z*sp,Z=dy*sp+z*cp;return{x:x*cr+y*sr,y:-x*sr+y*cr+(q.pivotY??q.h/2),z:Z};}
function pgJourneyBlocked(o,point,time,radius=1){if(o.nonColliding)return false;const p=pgJourneyLocal(o,point,time),r=radius;if(o.shape==='mirror-sphere')return Math.hypot(p.x/o.w,(p.y-o.h/2)/o.h,p.z/o.depth)<.5+r/Math.min(o.w,o.h,o.depth);if(Math.abs(p.x)>=o.w/2+r||Math.abs(p.z)>=o.depth/2+r||p.y<=-r||p.y>=o.h+r)return false;if(o.portal)return !pgObjectOpenings(o).some(h=>pgOpeningClear(h,p,r));
 if(o.material==='wire'){const hx=o.w/2,hz=o.depth/2,b=o.beamThickness/2+r,dx=Math.abs(Math.abs(p.x)-hx),dy=Math.min(Math.abs(p.y),Math.abs(p.y-o.h)),dz=Math.abs(Math.abs(p.z)-hz);return(Math.hypot(dx,dy)<b&&Math.abs(p.z)<=hz)||(Math.hypot(dz,dy)<b&&Math.abs(p.x)<=hx)||(Math.hypot(dx,dz)<b&&p.y>=0&&p.y<=o.h)||Math.hypot(dx,dy,dz)<b;}

 return true;
}
function pgJourneyTransform(o,time=0){const Q=globalThis.THREE,p=pgJourneyPose(o,time),m=new Q.Matrix4().compose(new Q.Vector3(p.x,p.y+(p.pivotY??p.h/2),p.z),new Q.Quaternion().setFromEuler(new Q.Euler(-p.pitch,p.rotation,p.roll,'YXZ')),new Q.Vector3(1,1,1));return m.multiply(new Q.Matrix4().makeTranslation(0,-(p.pivotY??p.h/2),0));}
function pgJourneyInstanceMatrix(o,time=0){return pgJourneyTransform(o,time).multiply(new THREE.Matrix4().makeScale(o.w,o.h,o.depth));}
function pgJourneyPortalGeometry(o){const Q=globalThis.THREE,shape=new Q.Shape();shape.moveTo(-.5,0);shape.lineTo(.5,0);shape.lineTo(.5,1);shape.lineTo(-.5,1);shape.closePath();for(const opening of pgObjectOpenings(o)){const polygon=pgOpeningPolygon(opening),h=new Q.Path();polygon.forEach((p,i)=>i?h.lineTo(p.x/o.w,p.y/o.h):h.moveTo(p.x/o.w,p.y/o.h));h.closePath();shape.holes.push(h);}const g=new Q.ExtrudeGeometry(shape,{depth:1,bevelEnabled:false,curveSegments:24});g.translate(0,0,-.5);const pos=g.attributes.position,uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,pos.getX(i)+.5,pos.getY(i));return g;}


const PG_JOURNEY_CLIMATES=[
 ['#9bc5cd','#dae0c7','#8ea998',1,.75,2],['#d49972','#ead4aa','#a78d70',1,.65,1],['#60495a','#d99169','#705b55',.8,.65,3],['#382e4f','#b86b5c','#60505e',.7,.65,3],
 ['#11172c','#354a5d','#253644',.55,.55,2],['#1b2534','#8a685d','#555864',.65,.65,1],['#32274a','#987596','#51546c',.7,.65,2],['#8fbbbd','#f4d4a5','#a2a58b',1.1,.7,3],
 ['#4e7794','#d4e8db','#8b9fa6',1,.8,2],['#3c4150','#8c769c','#6a6f83',.85,.65,3],['#211f37','#705b8b','#42475f',.65,.6,2],['#a1b6b4','#d0d1b3','#798c86',.8,.45,1],['#c39dac','#e0c8b8','#acb4a1',1,.75,3],['#a8c6cc','#f0e1b7','#8fae9b',1.1,.85,2]
];
const mixColour=(a,b,t)=>'#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0')).join('');
function pgJourneyClimate(z,s){const n=Math.max(0,Math.floor(z/320)),u=clamp((z-n*320-215)/105,0,1),t=ease(u),a=PG_JOURNEY_CLIMATES[n%14],b=PG_JOURNEY_CLIMATES[(n+1)%14];return{top:mixColour(a[0],b[0],t),bottom:mixColour(a[1],b[1],t),ground:mixColour(a[2],b[2],t),light:a[3]+(b[3]-a[3])*t,fog:a[4]+(b[4]-a[4])*t,groundMode:t<.5?a[5]:b[5],mark:Math.abs(t-.5)*2,enclosure:pgJourneyEnclosure(z,s)};}
function pgJourneyAtmosphere(view,car){const s=view.plan.settings;if(!view.plan.journey||(!s.racerAtmosphere&&s.racerWorldTheme==='journey'))return;const c=pgJourneyClimate(car.z,s),special=pgSpecialWorld(car.z,s),Q=globalThis.THREE,locks=s.settingLocks||{};if(special.abstract){const a=special.abstract.strength;c.top=mixColour(c.top,s.racerAbstractColours==='custom'?s.racerAbstractColour:'#583c83',a);c.bottom=mixColour(c.bottom,'#e8b87e',a);c.ground=mixColour(c.ground,'#667e96',a);}
 if(s.racerColourMode==='fixed'){c.top=c.bottom=s.skyColour;c.ground=s.groundColour;}if(locks.skyColour)c.top=c.bottom=s.skyColour;if(locks.skyTop)c.top=s.skyTop;if(locks.skyBottom)c.bottom=s.skyBottom;if(locks.groundColour)c.ground=s.groundColour;view.sky.mesh.visible=true;view.sky.uniforms.photoMode.value=0;view.sky.uniforms.three.value=0;view.sky.uniforms.deep.value=special.deep;view.sky.uniforms.top.value.set(c.top);view.sky.uniforms.bottom.value.set(c.bottom);view.scene.background.set(c.bottom).lerp(new Q.Color('#030408'),special.deep);view.scene.fog.color.set(c.bottom).lerp(new Q.Color('#030408'),special.deep);view.scene.fog.near=s.drawDistance*Math.max(.08,c.fog*.85-(s.fogDensity??.38)*.5);view.scene.fog.far=s.drawDistance;view.hemi.color.set(c.bottom).lerp(new Q.Color(0xffffff),.5);view.hemi.intensity=s.lighting*c.light*.85*(s.atmosphereBrightness??1);view.sun.intensity=s.lighting*c.light*.85*(s.atmosphereBrightness??1);if(view.groundMaterial){view.groundMaterial.color.set(c.ground);view.groundMaterial.transparent=special.deep>0;view.groundMaterial.opacity=1-special.deep;view.groundMaterial.depthWrite=special.deep<.5;const u=view.groundMaterial.userData.groundUniforms;if(!['photo','reflective','striped','synthetic'].includes(s.groundTreatment))u.pgGroundMode.value=c.groundMode;u.pgTextureIntensity.value=s.textureIntensity*c.mark;u.pgRug.value=special.rug;}}


const PG_RACER_HANDLING={
 glide:{lateral:34,response:7,input:15,bank:.27},
 balanced:{lateral:36,response:9,input:18,bank:.32},
 precise:{lateral:38,response:11,input:22,bank:.35}
};
// Render between the last two fixed physics states, never extrapolate collision state.
// This adds at most one 120 Hz tick (8.3 ms), without a delayed camera spring.
function pgRacerRenderPose(previous,current,alpha){
 if(!previous)return current;const t=clamp(alpha,0,1),pose={...current};
 for(const key of ['x','y','z','speed','vx','vy','vz','steer','pitch','roll'])pose[key]=(previous[key]||0)+((current[key]||0)-(previous[key]||0))*t;
 pose.heading=(previous.heading||0)+wrapAngle((current.heading||0)-(previous.heading||0))*t;
 return pose;
}
function pgRacerCockpitPose(car,s){
 const gain=s.racerCameraTilt===false?0:.22;
 // Banking rotates the view around the eye, not a metre below it. The previous
 // full-bank eye offset translated sideways by up to 60 cm on a steering change.
 return{x:car.x-.25*Math.cos(car.heading),y:car.y+1.48,z:car.z+.25*Math.sin(car.heading),heading:car.heading,pitch:car.pitch*.7,roll:car.roll*gain};
}
function pgRacerFraming(aspect,s,speed=0,cockpit=false){
 const portrait=aspect<.8,boost=Math.min(6,Math.max(0,speed)*.065);
 return{fov:(cockpit?(portrait?74:62):(portrait?78:68))+boost,distance:s.cameraDistance*(portrait?1.45:1),height:s.cameraHeight*(portrait?1.2:1),lookAhead:portrait?36:28};
}

// A single shared noise loop and two envelopes; no per-pylon audio allocations.
class PGRacerAudio{
 constructor(engine){this.engine=engine;this.lastWhoosh=-Infinity;this.seen=new Set();}
 setup(){const c=this.engine.context;if(!c||this.context===c)return;this.context=c;this.nodes=[];const node=n=>(this.nodes.push(n),n);this.master=node(c.createGain());this.master.gain.value=0;this.master.connect(c.destination);
  const buffer=c.createBuffer(1,c.sampleRate*2,c.sampleRate),data=buffer.getChannelData(0);let seed=741,last=0;for(let i=0;i<data.length;i++){seed=(seed*1664525+1013904223)>>>0;last=last*.94+(seed/4294967296*2-1)*.06;data[i]=last;}
  this.noise=node(c.createBufferSource());this.noise.buffer=buffer;this.noise.loop=true;this.filter=node(c.createBiquadFilter());this.filter.type='lowpass';this.filter.frequency.value=1200;this.air=node(c.createGain());this.air.gain.value=0;this.whoosh=node(c.createGain());this.whoosh.gain.value=0;this.pan=node(c.createStereoPanner?c.createStereoPanner():c.createGain());this.delay=node(c.createDelay(.2));this.delay.delayTime.value=.075;this.echo=node(c.createGain());this.echo.gain.value=0;
  this.noise.connect(this.filter);this.filter.connect(this.air);this.air.connect(this.master);this.filter.connect(this.whoosh);this.whoosh.connect(this.pan);this.pan.connect(this.master);this.air.connect(this.delay);this.delay.connect(this.echo);this.echo.connect(this.master);this.noise.start();
 }
 update(car,plan,time,active){if(!this.engine.context)return;this.setup();const c=this.context,t=c.currentTime,s=plan.settings,on=!!plan.racer&&active&&!s.muted,volume=s.racerVolume??.65;this.master.gain.setTargetAtTime(on?volume*.12:0,t,.06);if(!on)return;
  const speed=clamp(car.speed/95,0,1.3),inside=plan.journey?pgJourneyEnclosure(car.z,s):0;this.air.gain.setTargetAtTime(speed*.9,t,.12);this.filter.frequency.setTargetAtTime((900+speed*2600)*(inside?.58:1),t,.2);this.echo.gain.setTargetAtTime(inside*.23,t,.15);this.engine.hover.frequency.setTargetAtTime(95+car.speed*2.7,t,.09);this.engine.master.gain.setTargetAtTime(volume*.12,t,.08);
  if(time<this.lastWhoosh){this.seen.clear();this.lastWhoosh=-Infinity;}if(time-this.lastWhoosh<.18)return;
  const o=plan.decorations.find(o=>!this.seen.has(o.id)&&Math.abs(o.z-car.z)<car.speed*.04+1&&Math.abs(o.x-car.x)>3&&Math.abs(o.x-car.x)<30&&Math.abs(o.y+o.h/2-car.y)<24);
  if(o){this.seen.add(o.id);if(this.seen.size>64)this.seen.delete(this.seen.values().next().value);this.lastWhoosh=time;this.pan.pan?.setTargetAtTime(clamp((car.x-o.x)/20,-1,1),t,.015);this.whoosh.gain.cancelScheduledValues(t);this.whoosh.gain.setValueAtTime(0,t);this.whoosh.gain.linearRampToValueAtTime(Math.max(.1,1-Math.abs(o.x-car.x)/35)*speed*1.5,t+.035);this.whoosh.gain.exponentialRampToValueAtTime(.001,t+.22);}
 }
 dispose(){if(!this.context)return;this.noise.stop();for(const n of this.nodes)n.disconnect();this.nodes=[];this.context=null;}
}

function pgMirrorEncounter(section,photos,s){
 if(!s.mirrorEncounters)return section;const hall=['mirror-tunnel','mirror-chamber'].includes(section.kind),canyon=section.kind==='crack'&&section.index%3===1;
 if(hall||canyon)for(const [i,o]of section.objects.entries())if(['wall','floor','ceiling','column'].includes(o.role)&&!o.nonColliding){if(i%7===0){o.material='photo';o.halfMirror=true;}else o.material='mirror';}
 if(hall){const f=pgJourneyFrame(section.start+200,s),moving=pgChoreographyObjects('rotating-panels',section.index,photos,s,f);for(const o of moving)if(!o.nonColliding)o.material='mirror';section.objects.push(...moving);}
 if(section.kind==='release'||section.kind==='open'){const source=section.objects.find(o=>o.role==='landmark');if(source)section.objects.push({...source,id:'mirror-landmark-'+section.index,shape:'mirror-sphere',role:'mirror-landmark',material:'mirror',w:32,h:32,depth:32,y:source.y+22,taper:0,photoProportional:false});}
 if(hall)for(const o of section.objects.slice())if(o.material==='mirror'&&['column','animated-photo'].includes(o.role)){section.objects.push({...o,id:o.id+'-real-edge',w:.16,x:o.x-o.w/2-.1,material:'solid',accent:true,nonColliding:true,role:'real-edge-cue'});}
 return section;
}
function pgPhotoRewardState(previous,token,time,s){const photo=token.hall||s.collectibleStyle==='photo'||false;return photo?{photoId:token.photoId,holdUntil:time+5,end:time+5.65,hall:!!token.hall}:previous;}
function pgPhotoRewardOpacity(reveal,time){return !reveal||time>=reveal.end?0:time<=reveal.holdUntil?1:(reveal.end-time)/(reveal.end-reveal.holdUntil);}
class PGSpeedFlecks{
 constructor(){const Q=THREE,v=new Float32Array(900*3);let seed=17017;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};for(let i=0;i<900;i++){v[i*3]=(rand()-.5)*160;v[i*3+1]=(rand()-.5)*70;v[i*3+2]=(rand()-.5)*400;}this.geometry=new Q.BufferGeometry();this.geometry.setAttribute('position',new Q.BufferAttribute(v,3));this.uniforms={centre:{value:new Q.Vector3()},colour:{value:new Q.Color()},opacity:{value:.5}};this.material=new Q.ShaderMaterial({transparent:true,depthWrite:false,uniforms:this.uniforms,vertexShader:'uniform vec3 centre;varying float fade;void main(){vec3 span=vec3(160.,70.,400.);vec3 p=mod(position-centre+span*.5,span)-span*.5+centre;vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(130./max(1.,-mv.z),1.,2.2);fade=smoothstep(2.,12.,-mv.z)*(1.-smoothstep(100.,200.,-mv.z));}',fragmentShader:'uniform vec3 colour;uniform float opacity;varying float fade;void main(){gl_FragColor=vec4(colour,opacity*fade);}'});this.mesh=new Q.Points(this.geometry,this.material);this.mesh.frustumCulled=false;this.mesh.name='Tiny non-collidable airborne flecks';}
 update(car,s,racer){this.mesh.visible=!!racer&&(s.racerEffects||0)>0;this.uniforms.centre.value.set(car.x,car.y,car.z);this.uniforms.colour.value.set(s.particleColour||'#e6ebe3');this.uniforms.opacity.value=s.particleVisibility??.45;this.geometry.setDrawRange(0,Math.round(900*(s.racerEffects||0)*(s.particleDensity??.4)));}
 dispose(){this.mesh.parent?.remove(this.mesh);this.geometry.dispose();this.material.dispose();}
}

function pgRacerSigns(index,s){const start=index*320,end=start+320,signs=[];const add=(z,text,kind)=>{if(z>=start&&z<end)signs.push({id:'sign-'+z+'-'+kind,z,text,kind,nonColliding:true});};
 for(let n=Math.max(0,index-1);n<=index+2;n++){const type=pgContinuousType(n,s),z=n*320;if(s.mirrorEncounters&&['mirror-tunnel','mirror-chamber'].includes(type)){add(z-560,['MIRROR ZONE','AHEAD'],'mirror-ahead');add(z-380,['CHANGE OF RULES','AHEAD'],'rules-ahead');add(z-200,['COLLECT PHOTOGRAPHS','AVOID MIRRORED','ARCHITECTURE'],'mirror-rules');add(z,['MIRROR ZONE','BEGINS'],'mirror-begin');add(z+324,['MIRROR ZONE','ENDS'],'mirror-end');add(z+470,['RESUME COLLECTING','SPHERES'],'normal-rules');}
 if(n%16===11&&pgAbstractZone(z+160,s))add(z-150,['ABSTRACT ZONE','COLOUR CHAMBER'],'abstract');if(n%16===13&&pgAbstractZone(z+160,s))add(z+20,['COMING INTO FOCUS','NORMAL RULES APPLY'],'focus');if(n%16===15&&s.racerColourMode!=='fixed'&&s.racerWorldTheme==='journey')add(z-120,['DEEP SPACE','FOLLOW THE OPENINGS'],'space');
 if(type==='ground-dive')add(z-120,['DEEP DESCENT','STEER LEFT / RIGHT'],'drop');if(type==='slot')add(z-110,['NARROW OPENING','AHEAD'],'narrow');if(type==='branch'&&s.racerBranches)add(z-100,['ROUTES REJOIN','CHOOSE YOUR LINE'],'branch');if(type==='choreography'&&s.racerHazards&&n%3===1)add(z-90,['MOVING STRUCTURES','AHEAD'],'moving');}
 return signs;
}
function pgRacerSignGroup(signs,s){const Q=THREE,root=new Q.Group();root.name='Physical course signs';for(const sign of signs){const c=document.createElement('canvas');c.width=768;c.height=256;const ctx=c.getContext('2d');ctx.fillStyle='#123f66';ctx.fillRect(0,0,768,256);ctx.strokeStyle='#f5f0d9';ctx.lineWidth=7;ctx.strokeRect(10,10,748,236);ctx.fillStyle='#f5f0d9';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='600 '+(sign.text.length===3?42:52)+'px sans-serif';sign.text.forEach((line,i)=>ctx.fillText(line,384,128+(i-(sign.text.length-1)/2)*(sign.text.length===3?64:78),720));const texture=new Q.CanvasTexture(c);texture.encoding=Q.sRGBEncoding;texture.generateMipmaps=false;texture.minFilter=Q.LinearFilter;const width=Math.min(29,pgRouteHalfWidth(sign.z,s)*1.75),height=width/3,f=pgJourneyFrame(sign.z,s),enclosed=['slot','megastructure'].includes(pgJourneyType(Math.floor(sign.z/320),s)),lift=enclosed?Math.min(5.3,7-height/2):7.5,board=new Q.Mesh(new Q.PlaneGeometry(width,height),new Q.MeshBasicMaterial({map:texture,side:Q.DoubleSide}));board.position.set(f.x,f.y+lift,sign.z);board.rotation.y=f.yaw+Math.PI;board.rotation.x=f.pitch;board.name=sign.text.join(' · ');board.userData.nonColliding=true;root.add(board);const bar=new Q.Mesh(new Q.BoxGeometry(width+.3,.16,.16),new Q.MeshStandardMaterial({color:'#aebbb5',roughness:.8}));bar.position.set(f.x,f.y+lift+height/2+.1,sign.z);bar.rotation.y=f.yaw;root.add(bar);}return root;}

function pgRewardPhoto(entry,s){const Q=THREE,g=new Q.Group(),ratio=entry.photo.w/entry.photo.h,w=1.55*Math.min(1,ratio),h=1.55*Math.min(1,1/ratio);g.name='Temporary collected photograph';g.userData.visualOnly=true;g.userData.aspect=ratio;g.position.set(0,1.0,-.45);const frame=new Q.Mesh(new Q.BoxGeometry(w+.06,h+.06,.07),new Q.MeshStandardMaterial({color:s.trimColour,transparent:true}));frame.position.y=h/2;g.add(frame);for(const side of [-1,1]){const face=new Q.Mesh(new Q.PlaneGeometry(w,h),new Q.MeshBasicMaterial({map:entry.texture,transparent:true}));face.position.set(0,h/2,side*.04);face.rotation.y=side<0?Math.PI:0;g.add(face);}return g;}
function pgUpdateRewardPhoto(group,reveal,time){if(!group)return;const opacity=pgPhotoRewardOpacity(reveal,time);group.visible=opacity>0;group.position.y=1+(1-opacity)*.35;for(const child of group.children){child.material.opacity=opacity;child.material.depthWrite=opacity>.99;}}

function pgContinuousSection(index,photos,settingsActual){
 const s={...settingsActual,racerCurveLegacy:true};
 const kind=pgContinuousType(index,s),flat=['open','choreography','branch','release'].includes(kind),difficulty=s.racerDifficulty==='easy'?.65:s.racerDifficulty==='hard'?1.2:1,level=Math.min(1,index/40),settings={...s,racerComplexity:Math.min(1,s.racerComplexity*difficulty+level*.15)},section=flat?pgRacerSection(index,photos,{...settings,racerCourse:'original'},kind==='choreography'||kind==='branch'?'release':kind):pgJourneySection(index,photos,settings);section.kind=kind;
 // Old flat sections follow the same moving centre as new elevated spaces.
 if(flat)for(const o of section.objects){o.journey=true;o.pitch=0;o.roll=0;}
 if(kind==='choreography'&&s.racerHazards){const event=Math.floor(index/8),motion=pgChoreographyKind(index,s);const f=pgJourneyFrame(section.start+170,s);section.objects.push(...pgChoreographyObjects(motion,index,photos,settings,f));section.choreography=motion;for(const p of section.route)p.x=pgJourneyLine(p.z,s);section.collectibles=section.collectibles.map(t=>({...t,x:pgJourneyLine(t.z,s)+(t.risky?4:0)}));}
 if(kind==='branch'&&s.racerBranches){const z=section.start+155,x=pgRacerCentre(z),base=section.objects[0],side=index%32<16?1:-1,offset=s.racerDifficulty==='easy'?0:s.racerDifficulty==='hard'?16:12,safe=-offset,half=s.racerDifficulty==='hard'?9:10;
  const add=(dx,w,y=0,h=24,depth=10)=>section.objects.push({...base,id:'branch-'+index+'-'+section.objects.length,role:'branch-wall',x:x+side*dx,y,z,w,h,depth,rotation:0,pitch:0,roll:0,taper:0,material:'solid',nonColliding:false});
  add((-80+safe-half)/2,80+safe-half);add((safe+half+20)/2,20-safe-half);add(54,52);add(0,160,24,5);section.branches={safe:{x:x+side*safe,width:half*2},risk:{x:x+side*24,width:8},z};for(const point of section.route)point.x=pgJourneyLine(point.z,s);section.collectibles=section.collectibles.filter(t=>!t.risky).map(t=>({...t,x:pgJourneyLine(t.z,s)}));
  const pi=(index*7)%photos.length;for(const [j,dz,dx,tier]of [[0,-80,8,1],[1,-40,16,1],[2,0,24,2],[3,35,24,2],[4,75,14,1]])section.collectibles.push({id:'branch-pick-'+index+'-'+j,section:index,index:pi,photoId:photos[pi].id,x:pgRacerCentre(z+dz)+side*dx,y:6,z:z+dz,risky:true,riskTier:tier});
 }
 section.collectibles=section.collectibles.map((t,i)=>({...t,riskTier:t.riskTier??(t.risky?1:0),hall:s.mirrorEncounters&&(kind==='mirror-tunnel'||kind==='mirror-chamber')}));
 const density=s.collectibleDensity??1;section.collectibles=section.collectibles.filter(t=>(hash(t.id)%1000)/1000<Math.min(1,density));if(density>1){const extra=section.collectibles.filter(t=>!t.risky).slice(0,Math.ceil((density-1)*5)).map(t=>({...t,id:t.id+'-extra',z:t.z+12,x:pgRacerCentre(t.z+12)}));section.collectibles.push(...extra);}
 if(s.collectibleVisible===false)section.collectibles=[];const result=pgAbstractArchitecture(pgCurveSection(pgMirrorEncounter(section,photos,s),settingsActual),photos,settingsActual);result.signs=pgRacerSigns(index,settingsActual);
 // A reward must have room for the hull, not sit inside its architectural face.
 result.collectibles=result.collectibles.filter(t=>{const nearby=result.objects.filter(o=>!o.nonColliding&&Math.abs(o.z-t.z)<Math.max(22,o.depth/2+8));return !nearby.some(o=>[0,2,4,6].some(time=>pgJourneyBlocked(o.choreography?{...o,motionStarted:0}:o,t,time,2.4)));});
 return result;
}
function pgContinuousCourse(photos,s){const sections=Array.from({length:16},(_,i)=>pgContinuousSection(i,photos,s));return{settings:s,racer:true,journey:true,combined:true,architecture:false,cell:64,objects:[],decorations:sections.flatMap(q=>q.objects),collectibles:sections.flatMap(q=>q.collectibles),sections,photos:photos.map(({id,w,h,name,palette})=>({id,w,h,name,palette})),bounds:{minX:-1000,maxX:1000,minZ:-100,maxZ:5120},spawn:{x:pgRacerCentre(0),y:6,z:0,heading:0},finish:5120,signature:hash(JSON.stringify(['v025-combined',s.seed,s.racerDifficulty,s.racerStartSpeed,s.racerProgression,s.racerComplexity,s.racerDensity,s.racerBranches,s.racerMotion,s.collectibleDensity,s.commonValue,s.rareValue,s.riskValue]))};}

const PG_RACER_SECTION_LENGTH=320;
const PG_RACER_FIRST_COURSE=['open','gates','field','trench','tunnel','release','megastructure','release'];
function pgRacerCentre(z){return Math.sin(z*.002)*16+Math.sin(z*.0009)*12;}
function pgRacerType(index,s){let type;if(index<8)type=PG_RACER_FIRST_COURSE[index];else if(index%4===3)type='release';else{const r=rng(hash('racer-type:'+s.seed+':'+index))();type=r<s.racerTunnels*.16?'tunnel':['gates','field','trench','megastructure'][Math.floor(r*17)%4];}if(type==='tunnel'&&s.racerTunnels===0)type='gates';if(index===5&&s.racerTunnels===2)type='tunnel';return type;}
function pgRacerLine(z,s){if(['journey','combined'].includes(s.racerCourse))return pgJourneyLine(z,s);const n=Math.max(0,Math.floor(z/320)),u=(z-n*320)/320,type=pgRacerType(n,s),amplitude=['gates','field'].includes(type)?8+s.racerComplexity*6:2;
 // Zero offset/derivative at every boundary; narrow sections have deliberately smooth approaches.
 return pgRacerCentre(z)+Math.sin(u*Math.PI*2)*Math.sin(u*Math.PI)*amplitude*(hash('line:'+s.seed+':'+n)%2?1:-1);
}
function pgRacerSpeed(z,s){const factor=s.racerDifficulty==='easy'?.82:s.racerDifficulty==='hard'?1.12:1;return Math.min(s.racerDifficulty==='easy'?72:95,(s.racerStartSpeed+Math.max(0,z)*.009*s.racerProgression)*factor);}
function pgRacerSection(index,photos,s,overrideKind){const length=320,start=index*length,kind=overrideKind||pgRacerType(index,s),random=rng(hash('racer-course-v023:'+s.seed+':'+index)),objects=[],collectibles=[],scale=s.racerScale,half=27*scale,clear=7.2+2*(1-s.racerComplexity),route=[];let serial=0;
 const add=(x,y,z,w,h,d,role='mass',extra={})=>{const photoIndex=(index*13+serial*7)%photos.length,o={id:'race-'+index+'-'+serial++,section:index,index:photoIndex,photoId:photos[photoIndex].id,kind:'architecture',architecture:true,racer:true,decorative:true,material:'solid',surface:'extrusion',style:'solid',role,x,y,z,w,h,depth:d,taper:0,rotation:0,phase:0,motion:'still',rotationMode:false,beamThickness:.5,...extra};if(!['wall','ceiling','interior','edge'].includes(role))o.depth=Math.min(85,o.depth*s.extrusionDepth);if(role==='landmark'||role==='obstacle')o.taper=s.extrusionTaper;
 if(o.role==='framework')o.material='wire';else if(s.racerTreatment!=='hunter'&&((index*17+serial*31)%100)/100<s.racerCoverage*(s.racerTreatment==='world'?1:.62)){o.material='photo';o.surface=['wall','ceiling','gateway'].includes(role)?'bands':serial%3===0?'fragment':'extrusion';}objects.push(o);return o;};
 const gate=(z,depth=5,height=15)=>{const x=pgRacerLine(z,s),outside=half+13*scale;add(x-clear-outside/2,0,z,outside,height*scale,depth,'gate-pier');add(x+clear+outside/2,0,z,outside,height*scale,depth,'gate-pier');add(x,height*scale,z,clear*2+outside*2,3*scale,depth,'gateway');};
 for(let z=start;z<=start+length;z+=4)route.push({x:pgRacerLine(z,s),y:6,z});
 // Repeated near-ground edge cues provide speed/scale without imposing a road surface.
 for(let z=start+24;z<start+length;z+=32)for(const side of [-1,1])add(pgRacerCentre(z)+side*(half+5),0,z,1.5,4*scale,3,'edge');
 if(kind==='open'||kind==='release'){
  for(let j=0;j<6+Math.round(s.racerDensity*6);j++){const z=start+80+random()*220,side=j%2?-1:1,x=pgRacerCentre(z)+side*(half+12+random()*50);add(x,0,z,(8+random()*14)*scale,(18+random()*38)*scale,(10+random()*15)*scale,'landmark',{taper:.15});}
  for(const side of [-1,1])add(pgRacerCentre(start+210)+side*(half+45),0,start+210,18*scale,38*scale,22*scale,'framework');
  if(index===0)gate(start+280,4,18);
 }
 if(kind==='gates'){gate(start+100,5,15);gate(start+224,7,18);}
 if(kind==='field'){
  for(const z of [start+90,start+215]){const safe=pgRacerLine(z,s);for(const side of [-1,1])for(let j=0;j<1+Math.round(s.racerDensity*2);j++)add(safe+side*(clear+5+j*12),0,z+j*5,8*scale,13*scale,9,'obstacle',{taper:.22});}
 }
 if(kind==='trench'||kind==='tunnel'){
  for(let z=start+20;z<start+length;z+=40){const x=pgRacerCentre(z),width=kind==='tunnel'?18:22;for(const side of [-1,1])add(x+side*(width+6*scale),0,z,12*scale,(kind==='tunnel'?19:38)*scale,40,'wall');if(kind==='tunnel')add(x,19*scale,z,width*2+24*scale,4*scale,40,'ceiling');}
  gate(start+12,4,kind==='tunnel'?17:22);gate(start+300,4,kind==='tunnel'?17:22);
  if(kind==='tunnel')for(const z of [start+90,start+210]){const x=pgRacerLine(z,s);add(x-clear-7,0,z,10,15,8,'interior');add(x+clear+7,0,z,10,15,8,'interior');}
 }
 if(kind==='megastructure'){
  const z=start+170,x=pgRacerLine(z,s);gate(z,42*scale,18);for(const side of [-1,1]){add(x+side*(clear+19*scale),18*scale,z,32*scale,48*scale,55*scale,'monument',{taper:.1});add(x+side*52*scale,0,z,12*scale,60*scale,24*scale,'support');}add(x,48*scale,z,124*scale,8*scale,28*scale,'bridge');
 }
 // Collections indicate the safe line; optional offset tokens sit closer to visible edges.
 for(let j=0;j<5;j++){const z=start+45+j*52,x=pgRacerLine(z,s),photoIndex=(index*5+j)%photos.length;collectibles.push({id:'token-'+index+'-'+j,section:index,index:photoIndex,photoId:photos[photoIndex].id,x,y:6,z,risky:false});if(j===2&&index>0)collectibles.push({id:'risk-'+index,section:index,index:(photoIndex+1)%photos.length,photoId:photos[(photoIndex+1)%photos.length].id,x:pgRacerLine(z+20,s)+(index%2?1:-1)*5,y:7.5,z:z+20,risky:true});}
 return pgPhotographicArchitecture({index,start,end:start+length,kind,objects,collectibles,route,clearance:2.2},photos,s);
}
function pgRacerCourse(photos,s){if(!photos.length)throw Error('Add a photograph first.');if(s.racerCourse==='combined')return pgContinuousCourse(photos,s);if(s.racerCourse==='journey')return pgJourneyCourse(photos,s);const sections=PG_RACER_FIRST_COURSE.map((_,i)=>pgRacerSection(i,photos,s)),plan={settings:s,racer:true,architecture:false,cell:64,objects:[],decorations:sections.flatMap(q=>q.objects),collectibles:sections.flatMap(q=>q.collectibles),sections,photos:photos.map(({id,w,h,name})=>({id,w,h,name})),bounds:{minX:-1000,maxX:1000,minZ:-100,maxZ:2560},spawn:{x:pgRacerLine(0,s),y:6,z:0,heading:0},finish:2560};plan.signature=hash(JSON.stringify([s.seed,s.racerComplexity,s.racerDensity,s.racerScale,s.racerStartSpeed,s.racerProgression,s.racerTunnels,s.racerEndless,s.extrusionDepth,s.extrusionTaper]));return plan;}
function pgRacerInitial(s){return pgRacerPalette({...s,environmentMode:'racer-course',experience:'racer',flightModel:'experimental',mode:'exploration',terrain:'void',drawDistance:600,cameraDistance:10,cameraHeight:3,skyMode:'solid',skyColour:'#c3d1cf',groundColour:'#8eaaa0',groundTreatment:'grid',gridSpacing:18,textureIntensity:.16,shadows:true,treatment:'extrusion',photoBlur:false},s.racerPalette);}

const PG_RACER_PALETTES={
 modernist:['#456c68','#ce805d','#9bb4a7','#ffe595','#c3d1cf','#8eaaa0'],
 monochrome:['#303536','#717777','#c4cccc','#fbba51','#dee3df','#9ba3a0'],
 gameboy:['#253b2a','#567047','#9eaf5c','#e3ee9a','#c2cc9a','#8fa76f'],
 pastel:['#8b8ba7','#d79b9c','#becacf','#fff0a0','#e4dae5','#a9c4bb'],
 desert:['#85634e','#b98a58','#e0b783','#d5f2e6','#e3c4a2','#c8a47e'],
 acid:['#343349','#8a39b8','#bbff4b','#ffed80','#b4c4c2','#768e88'],
 industrial:['#3c5569','#8197a7','#a3c5d2','#ffce78','#c2d0d8','#8099a3']
};
function pgRacerPalette(s,name=s.racerPalette){const p=PG_RACER_PALETTES[name];if(!p)return{...s};return{...s,racerPalette:name,racerColour:p[0],racerColour2:p[1],racerWire:p[2],racerAccent:p[3],skyColour:p[4],groundColour:p[5]};}
function pgEnsureRacerCourse(plan,z){if(!plan.settings.racerEndless)return false;const n=Math.max(0,Math.floor(z/320)),first=Math.max(0,n-1),last=n+(plan.combined?Math.max(3,Math.ceil((plan.settings.drawDistance+200)/320)):3),key=first+':'+last;if(plan.windowKey===key)return false;const existing=new Map(plan.sections.map(q=>[q.index,q]));plan.sections=[];for(let i=first;i<=last;i++)plan.sections.push(existing.get(i)||(plan.combined?pgContinuousSection(i,plan.photos,plan.settings):plan.journey?pgJourneySection(i,plan.photos,plan.settings):pgRacerSection(i,plan.photos,plan.settings)));plan.decorations=plan.sections.flatMap(q=>q.objects);plan.collectibles=plan.sections.flatMap(q=>q.collectibles);plan.renderBins=null;plan.bounds.maxZ=(last+1)*320;plan.windowKey=key;return true;}


// Six compositions, one grammar. They change relationships and negative spaces, not engines.
const PG_ARCH_PRESETS={
 'floating-city':{anchors:[[0,-260],[170,-80],[-100,70],[165,260],[-190,250],[-270,-20]],links:[[0,1],[1,2],[2,3],[3,4]],name:'FLOATING CITY',forms:['islands','terraces','atrium'],floating:.95,vertical:1.15,spread:1.12,photo:.68,wire:.36,openness:.65,complexity:.55,colour:'#b8d4cf'},
 megastructure:{anchors:[[0,-220],[160,-90],[160,120],[-20,190],[-160,0]],links:[[0,1],[1,2],[2,3],[3,4],[4,0]],name:'MEGASTRUCTURE',forms:['atrium','vault','terraces'],floating:.35,vertical:1,spread:.9,photo:.72,wire:.3,openness:.4,complexity:.85,colour:'#c5bab0'},
 'photographic-canyon':{anchors:[[0,-360],[90,-180],[-45,10],[80,210],[-80,390]],links:[],name:'PHOTOGRAPHIC CANYON',forms:['canyon','vault','canyon'],floating:.08,vertical:1.6,spread:1.1,photo:.92,wire:.12,openness:.45,complexity:.6,colour:'#d5bbad'},
 'wireframe-world':{anchors:[[0,-260],[200,-100],[100,80],[-150,160],[-230,-50]],links:[[0,1],[0,2],[1,2],[2,3],[3,4]],name:'WIREFRAME WORLD',forms:['atrium','islands','terraces'],floating:.65,vertical:1.1,spread:1,photo:.3,wire:.92,openness:.7,complexity:.75,colour:'#c1d3d0'},
 'sculptural-landscape':{anchors:[[0,-250],[210,80],[-170,200]],links:[[0,2]],name:'SCULPTURAL LANDSCAPE',forms:['sculpture','terraces','sculpture'],floating:.4,vertical:1.35,spread:1.18,photo:.7,wire:.2,openness:.8,complexity:.4,colour:'#d9c3c8'},
 hybrid:{anchors:[[0,-290],[210,-140],[245,130],[40,315],[-215,190],[-270,-70],[-120,-245]],links:[[0,1],[3,4]],name:'HYBRID',forms:['atrium','islands','canyon','vault','sculpture','terraces'],floating:.6,vertical:1.2,spread:1,photo:.75,wire:.4,openness:.58,complexity:.65,colour:'#c3d1cf'}
};
function pgArchitecturePreset(settings,name){const p=PG_ARCH_PRESETS[name]||PG_ARCH_PRESETS.hybrid;return{...settings,environmentMode:'architecture',architecturePreset:PG_ARCH_PRESETS[name]?name:'hybrid',flightModel:'experimental',mode:'exploration',photoCoverage:p.photo,skeletalBalance:p.wire,openness:p.openness,floatingMix:p.floating,complexity:p.complexity,architectureDensity:1,architectureScale:1,extrusionDepth:1,extrusionTaper:.18,smearSoftness:0,treatment:'extrusion',beamThickness:.45,photoDistortion:0,terrain:'landscape',terrainElevation:.35,maxAltitude:360,drawDistance:900,cameraDistance:10,cameraHeight:3.5,skyColour:p.colour,groundColour:'#9dada3',groundTreatment:'tonal',textureIntensity:.3,terrainContrast:.8};}
function pgArchitectureInitial(settings){return pgArchitecturePreset({...settings,experience:'explore'},'hybrid');}
function pgArchitecturePlan(photos,s){
 if(!photos.length)throw Error('Add at least one photograph.');
 const profile=PG_ARCH_PRESETS[s.architecturePreset]||PG_ARCH_PRESETS.hybrid,random=rng(hash('architecture-v022:'+s.seed)),scale=s.architectureScale,spread=profile.spread*scale,plan={settings:s,architecture:true,cell:96,objects:[],decorations:[],photos:photos.map(({id,w,h,name})=>({id,w,h,name})),clusters:[],routes:[],openings:[],bounds:{minX:-650*spread,maxX:650*spread,minZ:-650*spread,maxZ:650*spread}},used=new Map();
 const anchors=profile.anchors.map(([x,z])=>({x:x*spread,z:z*spread}));
 const photoOffset=Math.floor(random()*photos.length);let serial=0;
 // Aspect matching is intentionally cheap, deterministic and local. Unused photos win ties.
 const choose=(w,h)=>{let best=0,score=Infinity;for(let j=0;j<photos.length;j++){const i=(j+photoOffset)%photos.length,p=photos[i],n=Math.abs(Math.log((p.w/p.h)/(w/h)))+(used.get(i)||0)*1.6;if(n<score){best=i;score=n;}}used.set(best,(used.get(best)||0)+1);return best;};
 const add=(cluster,x,y,z,w,h,d,material='photo',rotation=0,taper=s.extrusionTaper,role='module')=>{
  const index=material==='photo'?choose(w,h):0,photo=photos[index],dims=material==='photo'?pgPhotoDimensions(photo,w,h,s.photoDistortion):{w,h};
  const c=Math.cos(cluster.rotation),n=Math.sin(cluster.rotation),o={id:'arch-'+serial++,index,photoId:photo.id,kind:'architecture',architecture:true,decorative:true,style:material,material,surface:s.treatment==='mixed'?['extrusion','front','repeat','wirephoto'][serial%4]:s.treatment,role,x:cluster.x+c*x+n*z,y:cluster.y+y,z:cluster.z-n*x+c*z,w:dims.w,h:dims.h,depth:d*(material==='photo'?s.extrusionDepth:1),rotation:cluster.rotation+rotation,taper,beamThickness:s.beamThickness,phase:0,motion:'still',rotationMode:false,fallen:0};
  plan.decorations.push(o);return o;
 };
 const structure=(c,x,y,z,w,h,d,role)=>add(c,x,y,z,w,h,d,random()<s.skeletalBalance?'wire':'solid',0,0,role);
 const photo=(c,x,y,z,w,h,d,role='photo-volume')=>add(c,x,y,z,w,h,d,random()<s.photoCoverage?'photo':random()<s.skeletalBalance?'wire':'solid',Math.PI*(random()<.5?0:1),s.extrusionTaper,role);
 const transformed=(c,x,y,z)=>({x:c.x+Math.cos(c.rotation)*x+Math.sin(c.rotation)*z,y:c.y+y,z:c.z-Math.sin(c.rotation)*x+Math.cos(c.rotation)*z});
 for(let k=0;k<anchors.length;k++){
  const a=anchors[k],prev=anchors[(k+anchors.length-1)%anchors.length],next=anchors[(k+1)%anchors.length],rotation=Math.atan2(next.x-prev.x,next.z-prev.z),form=profile.forms[k%profile.forms.length],ground=pgGround(plan,a.x,a.z),lift=(12+random()*48)*s.floatingMix*scale;
  const c={...a,rotation,y:Math.max(ground+3,ground+lift),form,id:k},open=(10+s.openness*16)*scale,length=(65+random()*30)*scale,height=(28+random()*12)*scale*profile.vertical,levels=2+Math.round(s.complexity*2),width=(37+(random()-.5)*36*s.sizeVariation)*scale;
  plan.clusters.push({...c,opening:open,height,length});
  const passageY=Math.min(12*scale,height*.4),entry=transformed(c,0,passageY,-length),exit=transformed(c,0,passageY,length);plan.routes.push({name:'Gateway '+(k+1),points:[entry,transformed(c,0,passageY,0),exit],radius:Math.max(3,open*.35)});plan.openings.push({cluster:k,point:transformed(c,0,passageY,0),width:open*2,height});
  // Side platforms connect every photograph to a larger inhabited mass. The central volume stays open.
  for(const side of [-1,1]){
   const x=side*(open+width/2),platformDepth=length*(side<0?1.5:1.15),sideLevels=Math.max(1,levels+(side<0?-1:0));
   structure(c,x,-4*scale,0,width,4*scale,platformDepth,'side-platform');
   if(s.floatingMix<.5)structure(c,x,-Math.max(3,c.y-ground),0,width*.75,Math.max(1,c.y-ground-4*scale),platformDepth*.8,'foundation');
   const bays=Math.max(2,Math.round((2+s.complexity*3)*s.architectureDensity)),bayDepth=platformDepth/bays;
   for(let bay=0;bay<bays;bay++){
    const z=(bay-(bays-1)/2)*bayDepth;
    for(let level=0;level<sideLevels;level++){
     if(level>0&&random()<s.openness*.48)continue;
     const tierY=level*height*.72,offset=(level%2?side*width*.24:0)+(random()-.5)*width*.22,h=height*(.7+random()*.5),w=width*(.75+random()*.35),d=Math.min(bayDepth*.85,14*scale);
     const volume=photo(c,x+offset,tierY,z,w,h,d);
     // Floors, pillars and bridges share real joints. Photographic widths never stretch to make a joint.
     if(level>0)structure(c,x+offset,tierY-1.2*scale,z,width,1.2*scale,bayDepth,'interlocked-floor');
     for(const edge of [-1,1])structure(c,x+offset+edge*width*.42,tierY,z,scale*.8,height*.72,scale*.8,'column');
     if(form==='sculpture'&&bay===0){volume.taper=.6;volume.rotation+=side*.32;}
     if(form==='canyon'){volume.w*=1.35;volume.h*=1.35;volume.x+=Math.cos(c.rotation)*side*width*.23;volume.z-=Math.sin(c.rotation)*side*width*.23;}
    }
   }
   // Cantilevers form high alternative approaches, rather than another compulsory corridor.
   structure(c,side*(open+width+10*scale),height*.8,-length*.12,width*1.25,2*scale,length*.75,'cantilever');
   photo(c,side*(open+width*1.1),height*.8+2*scale,length*.15,width*.8,height*1.1,10*scale,'landmark');
  }
  // The gateway reads from a distance. Its void is actual space, with no enclosing box collider.
  structure(c,-open-1.4*scale,0,-length*.65,2*scale,height,3*scale,'gateway');structure(c,open+1.4*scale,0,-length*.65,2*scale,height,3*scale,'gateway');
  structure(c,0,height,-length*.65,open*2+5*scale,2*scale,4*scale,'gateway');
  // Bridges connect left and right above the main route, leaving a generous lower passage.
  for(const z of [-length*.25,length*.5]){structure(c,0,height,z,open*2+width*2,3*scale,10*scale,'cross-bridge');if(form!=='canyon')photo(c,0,height+3*scale,z,open*2,height*.62,6*scale,'bridge-photo');}
  if(form==='vault'||form==='atrium'){
   structure(c,0,height*.8,0,open*2+width,2*scale,length*1.1,'cave-roof');
   // A second opening at a different height is deliberately offset from the main one.
   const p=transformed(c,open+width*.5,height*.85+6*scale,0);plan.routes.push({name:'Upper opening '+(k+1),points:[transformed(c,open+width*.5,height*.85+6*scale,-length),p,transformed(c,open+width*.5,height*.85+6*scale,length)],radius:2.5});
  }
  if(['islands','sculpture','canyon'].includes(form))for(const side of [-1,1]){const rock=structure(c,side*(open+width/2),-18*scale,0,width*1.4,18*scale,length*1.6,'faceted-island');rock.shape='rock';}
  if(form==='islands')for(const side of [-1,1]){structure(c,side*(open+width*1.7),height*1.4,side*length*.7,width*.9,5*scale,width,'satellite-platform');photo(c,side*(open+width*1.7),height*1.4+5*scale,side*length*.7,width,height*.9,8*scale,'satellite-photo');}
  if(form==='sculpture'){
   for(let tier=0;tier<5;tier++){const angle=tier*.5,x=Math.cos(angle)*(open+width*1.4),z=Math.sin(angle)*length*.7;photo(c,x,tier*height*.38,z,width*1.2,height*.65,24*scale,'sculptural-stack');}
  }
  // Sparse glass planes and one mirrored landmark; restrained accents, never whole transparent cities.
  if(k%3===1)add(c,open+width*1.6,height*.6,-length*.55,width*.8,height*.85,.7*scale,'glass',.3,0,'translucent-landmark');
  if(k===0){const m=add(c,-open-width*1.8,8*scale,-length*.8,15*scale,24*scale,9*scale,'mirror',-.35,.4,'mirror');plan.mirrorId=m.id;}
 }
 // A few continuous elevated spans join whole clusters into a larger spatial city.
 for(const [ai,bi]of profile.links){const a=plan.clusters[ai],b=plan.clusters[bi],pa=transformed(a,a.opening+30*scale,0,0),pb=transformed(b,b.opening+30*scale,0,0),y=Math.max(a.y+a.height,b.y+b.height)+25*scale,dx=pb.x-pa.x,dz=pb.z-pa.z,len=Math.hypot(dx,dz),c={x:(pa.x+pb.x)/2,y,z:(pa.z+pb.z)/2,rotation:Math.atan2(dx,dz)};structure(c,0,0,0,8*scale,3*scale,len,'inter-cluster-bridge');for(const p of [pa,pb]){const support={x:p.x,y:p.y,z:p.z,rotation:c.rotation};structure(support,0,0,0,8*scale,y-p.y,8*scale,'bridge-support');photo(support,0,y-p.y+3*scale,0,45*scale,55*scale,8*scale,'high-landmark');}}
 // Direction changes happen in the open valleys between clusters, not inside the narrow openings.
 const first=plan.routes[0],entry=first.points[0],centre=first.points[1],dx=centre.x-entry.x,dz=centre.z-entry.z,len=Math.hypot(dx,dz),spawn={x:entry.x-dx/len*35*scale,y:entry.y,z:entry.z-dz/len*35*scale,heading:Math.atan2(dx,dz)};
 spawn.y=Math.max(spawn.y,pgGround(plan,spawn.x,spawn.z)+s.hoverHeight+2);plan.spawn=spawn;plan.routes.unshift({name:'Arrival',points:[spawn,entry],radius:3*scale});
 // Reject intrusions into the main reserved passage, including extreme depth/taper controls.

 // Two independent curved chambers offer optional enclosed routes across open release spaces.
 for(const k of [0,Math.floor(anchors.length/2)]){const a=anchors[k],b=anchors[(k+1)%anchors.length],x=(a.x+b.x)/2+85*scale,z=(a.z+b.z)/2,ground=pgGround(plan,x,z),index=choose(3,1),o={id:'arch-tunnel-'+k,index,photoId:photos[index].id,kind:'courseTunnel',courseStructure:true,decorative:true,style:'smear',x,z,y:ground+12*scale,w:42*scale,h:24*scale,depth:85*scale,width:42*scale,length:85*scale,curve:.65,rise:12*scale,rotation:Math.atan2(b.x-a.x,b.z-a.z),phase:0,motion:'still',rotationMode:false};// Place the shell away from existing reserved approaches, then reserve its own interior.
 const reserved=plan.routes.flatMap(r=>pgArchitectureRouteSamples(r,4*scale));let placed=false;
 for(let attempt=0;attempt<20;attempt++){const sign=attempt%2?-1:1;o.x=x+sign*Math.ceil(attempt/2)*45*scale;o.z=z+(attempt%3-1)*24*scale;
  if(Math.abs(o.x)>600*spread||Math.abs(o.z)>600*spread)continue;
  if(reserved.some(p=>{const q=pgArchitectureLocal(o,p);return Math.abs(q.x)<o.width/2+o.length*o.curve*.22+8*scale&&Math.abs(q.z)<o.length/2+o.width/2+8*scale;}))continue;placed=true;break;}
 if(!placed)continue;
 const c=Math.cos(o.rotation),n=Math.sin(o.rotation),path=pgTunnelTrack(o).points;o.y=Math.max(...path.map(p=>pgGround(plan,o.x+c*p.x+n*p.z,o.z-n*p.x+c*p.z)-p.y))+3*scale;
 plan.decorations.push(o);plan.routes.push({name:'Curved chamber '+k,radius:2.5,points:path.map(p=>({x:o.x+c*p.x+n*p.z,y:o.y+p.y+8*scale,z:o.z-n*p.x+c*p.z}))});}
 plan.decorations=plan.decorations.filter(o=>!o.architecture||!plan.routes.some(route=>pgArchitectureRouteSamples(route,5*scale).some(p=>pgArchitectureBlocked(o,p,route.radius))));
 plan.usedPhotos=new Set(plan.decorations.filter(o=>o.material==='photo'||o.kind==='courseTunnel').map(o=>o.photoId)).size;plan.signature=hash(JSON.stringify({seed:s.seed,preset:s.architecturePreset,settings:s,photos:plan.photos}));return plan;
}
function pgArchitectureLocal(o,p){const dx=p.x-o.x,dz=p.z-o.z,c=Math.cos(o.rotation),n=Math.sin(o.rotation);return{x:dx*c-dz*n,y:p.y-o.y,z:dx*n+dz*c};}
function pgWireSegments(o){if(o.wireSegments)return o.wireSegments;const d=o.shape==='rock'?pgRockData():pgExtrusionData(o.taper||0),vertices=d.corners.map(v=>({x:v[0]*o.w,y:v[1]*o.h,z:v[2]*o.depth})),edges=o.shape==='rock'?[...new Set(d.faces.flatMap(f=>f.map((a,i)=>[a,f[(i+1)%3]].sort((a,b)=>a-b).join(':'))))].map(s=>s.split(':').map(Number)):[[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];return o.wireSegments=edges.map(([a,b])=>({a:vertices[a],b:vertices[b]}));}
function pgArchitectureBlocked(o,point,r=.8){const p=pgArchitectureLocal(o,point);if(Math.abs(p.x)>o.w/2+r||p.y< -r||p.y>o.h+r||Math.abs(p.z)>o.depth/2+r)return false;if(o.shape==='rock'&&!o.extrusionCollision){const d=pgRockData(),v=d.corners.map(p=>new THREE.Vector3(p[0]*o.w,p[1]*o.h,p[2]*o.depth));o.extrusionCollision={triangles:d.faces.map(f=>new THREE.Triangle(...f.map(i=>v[i]))),planes:d.faces.map(f=>new THREE.Plane().setFromCoplanarPoints(...f.map(i=>v[i]))),point:new THREE.Vector3(),closest:new THREE.Vector3()};}if(o.material!=='wire'&&!(o.material==='photo'&&o.surface==='wirephoto'))return pgExtrusionBlocked(o,p,r);if(o.material==='photo'&&Math.abs(p.z-o.depth/2)<r&&Math.abs(p.x)<o.w/2+r&&p.y> -r&&p.y<o.h+r)return true;const thickness=o.beamThickness||.45;
 // Each skeleton edge is a physical round beam. Interior is empty.
 return pgWireSegments(o).some(({a,b})=>{const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy+(p.z-a.z)*dz)/(dx*dx+dy*dy+dz*dz)));return Math.hypot(p.x-a.x-dx*t,p.y-a.y-dy*t,p.z-a.z-dz*t)<thickness/2+r;});}

function pgArchitectureRouteSamples(route,step=5){const out=[];for(let i=1;i<route.points.length;i++){const a=route.points[i-1],b=route.points[i],count=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)/step));for(let j=0;j<count;j++){const t=j/count;out.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});}}out.push(route.points.at(-1));return out;}

function pgRockData(){const t=(1+Math.sqrt(5))/2,corners=[[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]].map(([x,y,z])=>[x/t*.5,y/t*.5+.5,z/t*.5]),faces=[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];return{corners,faces};}

// Walkable/hoverable top facets use the same hull; hollow frames do not acquire invisible floors.
function pgArchitectureSurface(o,point){
 if(o.material==='wire'||o.surface==='wirephoto'&&o.material==='photo')return-Infinity;
 const p=pgArchitectureLocal(o,point);if(Math.abs(p.x)>o.w/2||Math.abs(p.z)>o.depth/2)return-Infinity;
 if(!o.roofTriangles){const d=o.shape==='rock'?pgRockData():pgExtrusionData(o.taper||0),v=d.corners.map(a=>[a[0]*o.w,a[1]*o.h,a[2]*o.depth]);o.roofTriangles=d.faces.flatMap(f=>f.length===4?[[f[0],f[1],f[2]],[f[0],f[2],f[3]]]:[f]).map(f=>f.map(i=>v[i]));}
 let roof=-Infinity;for(const [a,b,c]of o.roofTriangles){const den=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2]);if(Math.abs(den)<1e-9)continue;const u=((b[2]-c[2])*(p.x-c[0])+(c[0]-b[0])*(p.z-c[2]))/den,v=((c[2]-a[2])*(p.x-c[0])+(a[0]-c[0])*(p.z-c[2]))/den;if(u>=0&&v>=0&&u+v<=1)roof=Math.max(roof,u*a[1]+v*b[1]+(1-u-v)*c[1]);}
 return p.y>=roof-.01?o.y+roof:-Infinity;
}

// Route-space is reserved first. Photographs then occupy the edges of that space.
function pgCourseRelief(s,x,z,original){
 if(s.terrain==='void'||s.terrain==='photo')return original;
 const ridge=32*Math.exp(-(((z+60)/135)**2)),valley=Math.min(65,Math.max(0,Math.abs(x)-68)*.28);
 return -8+(ridge+valley)*s.terrainElevation/.6+original*.12;
}
function pgCourseParts(o){
 if(o.courseParts)return o.courseParts;
 const w=o.w,h=o.h,d=o.depth,t=1.2,door=12,doorH=15,parts=[];
 for(const side of [-1,1]){
  const offset=side*7,left=-w/2,right=w/2,a=offset-door/2,b=offset+door/2,z=side*d/2;
  parts.push({x:(left+a)/2,y:h/2,z,w:a-left,h,d:t},{x:(b+right)/2,y:h/2,z,w:right-b,h,d:t},{x:offset,y:(h+doorH)/2,z,w:door,h:h-doorH,d:t});
 }
 parts.push({x:-w/2,y:h/2,z:0,w:t,h,d},{x:w/2,y:h/2,z:0,w:t,h,d},{x:0,y:h,z:0,w,h:t,d},{x:0,y:-.6,z:0,w,h:t,d});return o.courseParts=parts;
}
function pgCourseTunnelData(o){
 const points=pgTunnelTrack(o,40).points,v=[],uv=[],indices=[],around=12,rx=o.width/2,ry=rx+2;
 for(let i=0;i<points.length;i++){const p=points[i];for(let j=0;j<=around;j++){const a=j/around*Math.PI,k=Math.cos(a)*rx;v.push(p.x+p.nx*k,p.y+Math.sin(a)*ry-.1,p.z+p.nz*k);uv.push(i/(points.length-1),j/around);if(i&&j){const n=i*(around+1)+j;indices.push(n,n-1,n-around-2,n,n-around-2,n-around-1);}}}
 for(let i=1;i<points.length;i++){const start=v.length/3;for(const [p,side]of [[points[i-1],-1],[points[i-1],1],[points[i],-1],[points[i],1]]){v.push(p.x+p.nx*rx*side,p.y-.2,p.z+p.nz*rx*side);uv.push((p.z/o.length)+.5,(side+1)/2);}indices.push(start,start+2,start+1,start+1,start+2,start+3);}
 return{v,uv,indices};
}
function pgCoursePlan(photos,s){
 if(!photos.length)throw Error('Add at least one photograph.');const random=rng(hash(String(s.seed))),plan={settings:s,cell:112,columns:1,rows:1,objects:[],decorations:[],photos:photos.map(p=>({id:p.id,w:p.w,h:p.h,name:p.name})),bounds:{minX:-650,maxX:650,minZ:-760,maxZ:760},routes:[],course:true};
 const world=(o,p)=>pgWorldPoint(o,p,0,s),line=(x,z0,z1,height,steps=40)=>Array.from({length:steps+1},(_,i)=>{const z=z0+(z1-z0)*i/steps;return{x,y:pgGround(plan,x,z)+height,z};});
 const add=(kind,x,z,w,h,depth,extra={})=>{const index=plan.decorations.length%photos.length,o={id:'course-'+plan.decorations.length,index,photoId:photos[index].id,decorative:true,courseStructure:true,kind,x,z,y:pgGround(plan,x,z)+.2,baseY:pgGround(plan,x,z),w,h,depth,rotation:0,phase:0,motion:'still',rotationMode:false,style:'front',fallen:0,...extra};plan.decorations.push(o);return o;};
 // First reserve the street, an open valley and a high bypass. They are optional paths, not rails.
 plan.routes.push({name:'Photographic street',points:line(0,-620,-405,7),clearance:5},{name:'Open valley',points:line(0,100,510,8),clearance:10},{name:'High bypass',points:line(48,-400,80,36),clearance:5});
 for(let z=-560;z<=-416;z+=24)for(const side of [-1,1])add('panel',side*14,z,14,30+random()*14,21,{rotation:side*Math.PI/2,w:21,depth:14});
 const tunnel=add('courseTunnel',0,-325,24,14,105,{width:24,length:105,curve:.85,rise:8});
 const hillTunnel=add('courseTunnel',90,390,30,17,130,{width:30,length:130,curve:-.8,rise:12});
 for(const o of [tunnel,hillTunnel]){o.y=Math.max(...pgTunnelTrack(o).points.map(p=>pgGround(plan,o.x+p.x,o.z+p.z)-p.y))+1;plan.routes.push({name:o===tunnel?'Curved passage':'Valley tunnel',points:pgTunnelTrack(o).points.map(p=>world(o,{...p,y:p.y+5})),clearance:3});}
 const cave=add('chamber',-48,-100,44,25,58);cave.y=Math.max(...[-22,22].flatMap(x=>[-29,29].map(z=>pgGround(plan,cave.x+x,cave.z+z))))+1;
 plan.routes.push({name:'Enclosed chamber',points:Array.from({length:41},(_,i)=>{const z=-39+i*78/40,x=Math.max(-7,Math.min(7,z/29*7));return world(cave,{x,y:6,z});}),clearance:3});
 const arch=add('arch',0,180,44,22,3,{radius:20});plan.routes.push({name:'Photographic arch',points:Array.from({length:21},(_,i)=>world(arch,{x:0,y:7,z:-20+i*2})),clearance:4});
 const platform=add('stilts',25,-190,50,1.4,40,{y:pgGround(plan,25,-190)+23});plan.routes.push({name:'Under the overhang',points:Array.from({length:31},(_,i)=>world(platform,{x:0,y:-12,z:-30+i*2})),clearance:4},{name:'Above the platform',points:Array.from({length:31},(_,i)=>world(platform,{x:0,y:5,z:-30+i*2})),clearance:4});
 const monument=add('panel',-145,290,52,115,3);monument.style='front';
 // A wide, open return side provides room to turn around and choose another altitude/route.
 plan.routes.push({name:'Open return',points:line(-210,-590,510,12),clearance:12});
 const routeDistance=(x,z)=>Math.min(...plan.routes.flatMap(r=>r.points.map(p=>Math.hypot(p.x-x,p.z-z)-r.clearance)));
 // One collectible landmark per source photograph retains all existing save/collection semantics.
 const perRow=32;for(let i=0;i<photos.length;i++){const photo=photos[i],side=i%2?1:-1,row=Math.floor(i/(perRow*2)),z=-570+(Math.floor(i/2)%perRow)*35,x=side*(145+row*48),h=(23+random()*22)*s.structureSize,w=Math.min(32,h*(photo.w/photo.h)*s.stretch*s.proportions);plan.objects.push({id:'structure-'+photo.id,photoId:photo.id,index:i,kind:'panel',x,z,y:pgGround(plan,x,z)+.2,baseY:pgGround(plan,x,z),w,h,depth:2,rotation:side<0?Math.PI/2:-Math.PI/2,phase:0,rotationMode:false,motion:'still',style:s.treatment==='mixed'?'front':s.treatment,fallen:0});}
 // Cluster secondary structures near the street/chamber, leaving the valley largely empty.
 for(let i=0,n=Math.min(600,Math.round(36*s.density));i<n;i++){const x=(random()<.5?-1:1)*(35+random()*100),z=i%4===0?200+random()*360:-560+random()*440;if(routeDistance(x,z)<24)continue;if([...plan.objects,...plan.decorations].some(o=>Math.abs(o.x-x)<o.w/2+12&&Math.abs(o.z-z)<o.depth/2+12))continue;const o=add('panel',x,z,6+random()*10,18+random()*35,3,{rotation:x<0?Math.PI/2:-Math.PI/2});o.courseStructure=false;}
 plan.spawn={x:0,z:-625,y:pgGround(plan,0,-625)+7,heading:0};plan.signature=hash(JSON.stringify([photos.map(p=>p.id),s]));plan.bounds.maxX=Math.max(650,200+Math.ceil(photos.length/80)*48);plan.bounds.minX=-plan.bounds.maxX;return plan;
}


const PG_DEFAULTS={
 explorePreset:'strata',exploreTreatment:'hybrid',explorePalette:'quarry',exploreFragmentSize:1,exploreLayering:.65,exploreThickness:1,exploreColour:'#416d65',exploreColour2:'#b9755e',exploreWire:'#b6c8ae',exploreAccent:'#ffe4a2',exploreTokens:'photo',exploreNearMiss:false,exploreReflectionRestoration:false,
 mirrorEncounters:true,mirrorStrength:.82,hazeIntensity:.55,horizonColour:'#e8dfbd',fogDensity:.38,atmosphereBrightness:1,cloudAmount:.3,particleDensity:.4,particleVisibility:.45,particleColour:'#edf1e0',
 racerAbstractFrequency:.75,racerAbstractIntensity:.8,racerSolidBalance:.35,racerAbstractColours:'sampled',racerAbstractColour:'#ce5e98',racerBlurBalance:.6,racerIntactBalance:.3,racerStripeBalance:.25,racerSmearBalance:.2,racerTunnelSkin:'single',racerWorldTheme:'journey',mirrorVariant:'upright',racerColourMode:'progression',racerDifficulty:'normal',racerMotion:'all',racerBranches:true,racerNearMiss:false,collectibleStyle:'auto',collectibleSize:1,collectibleDensity:1,collectibleVisible:true,commonColour:'#f7d57f',rareColour:'#72dbd4',riskColour:'#e995d4',commonValue:60,rareValue:180,riskValue:450,
 racerPhotoMode:'proportional',photoSize:1,photoThickness:1,photoFragmentation:.55,heroSymmetry:true,
 racerCourse:'journey',racerHazards:true,racerAtmosphere:true,racerEffects:.7,racerVolume:.65,racerTouchBrake:false,racerHandling:'balanced',racerSensitivity:1,racerCameraTilt:true,racerTreatment:'hunter',racerPalette:'modernist',racerComplexity:.4,racerDensity:.55,racerStartSpeed:28,racerProgression:.45,racerScale:1,racerTunnels:1,racerCoverage:.65,racerEndless:false,racerColour:'#456c68',racerColour2:'#ce805d',racerWire:'#bfd2c9',racerAccent:'#ffe595',architecturePreset:'hybrid',architectureDensity:1,architectureScale:1,photoCoverage:.75,skeletalBalance:.4,openness:.58,floatingMix:.6,complexity:.65,beamThickness:.45,experience:'racer',extrusionDepth:1,extrusionTaper:.18,smearSoftness:0,flightModel:'original',environmentMode:'original-world',flightSpeed:32,flightMaxSpeed:110,flightSteering:1.4,flightPitch:1,flightGravity:1.4,flightMomentum:.25,flightBanking:.8,flightBraking:48,flightCoast:7,
 maxSpeed:65,acceleration:22,braking:32,steering:1.25,turning:1,hoverHeight:1.1,ascentSpeed:14,descentSpeed:9,maxAltitude:42,momentum:.35,collisionResponse:.35,cameraDistance:13,cameraHeight:6,vehicle:'hover',vehiclePhoto:'',vehicleFinish:'paint',chromeTint:'#b5d4d1',chromeTintStrength:.3,bodyColour:'#e5c45c',trimColour:'#316d68',
 dashboardLayout:'retro',instrumentColour:'#a6d8bd',instrumentAccent:'#e9ba68',instrumentBrightness:1,wheelVisible:true,dashboardScale:1,dashboardHeight:0,mirror:false,mirrorSize:1,mirrorX:0,mirrorY:.58,diceColour:'#e9ddbe',diceSize:1,diceX:.59,diceY:.83,freshenerSize:1,freshenerX:.34,freshenerY:.83,dashboardPhotoX:.63,dashboardPhotoY:-.47,uprightEnabled:false,uprightSize:1,uprightX:0,uprightY:1.2,uprightZ:-.35,
 dashboardColour:'#395d56',dashboardPhoto:'',dashboardPhotoEnabled:true,dashboardPhotoSize:1,frameColour:'#c6b37f',freshener:true,freshenerColour:'#164e37',dice:false,smartPreview:true,
 trailColour:'#ff9169',trailLength:2.4,trailThickness:.42,trailOpacity:.65,trailFade:1.5,
 worldScale:1,density:1,spacing:1,smallObjects:0,largeLandmarks:0,terrain:'landscape',terrainElevation:.6,mountainHeight:1,terrainVariation:45,platformFrequency:1,seed:1702,
 structureSize:1,sizeVariation:.5,skyscraperFrequency:1,wireFrequency:1,blobFrequency:1,openingFrequency:1,openingSize:1,rampFrequency:1,tunnelFrequency:1,tunnelWidth:26,tunnelLength:65,tunnelCurve:.35,tunnelElevation:5,knockFrequency:1,interactiveFrequency:1,rotationFrequency:.18,rotationSpeed:.15,movingFrequency:.18,movingSpeed:.7,
 treatment:'mixed',stretch:1,proportions:1,softness:0,photoDistortion:0,photoBlur:false,blurIntensity:.8,blurDistance:true,blurClearDistance:28,blurTransition:90,
 groundTreatment:'solid',groundPhoto:'',textureScale:30,textureIntensity:.6,terrainContrast:.7,gridSpacing:12,groundVariation:.2,shadows:true,shadowIntensity:.55,shadowSoftness:1.5,shadowQuality:'medium',lightDirection:315,nightMode:false,headlights:false,headlightIntensity:3,headlightRange:140,skyMode:'solid',skyPhoto:'',skyTop:'#a7cfd5',skyMiddle:'#ddc3a1',skyBottom:'#d4d6b2',skyBalance:.5,skyDirection:0,
 skyColour:'#b8d4cf',groundColour:'#8ba49a',lighting:1,illumination:.12,colourInfluence:.08,
 difficulty:.45,sphereFrequency:1,spherePosition:'routes',interaction:'both',collision:'bounce',mode:'collection',muted:false,drawDistance:290
};
const PG_STYLES=['front','repeat','wrap','smear','wirephoto'];
const PG_KINDS=['panel','wire','platform','arch','opening','tower','curve','blob','submerged','stilts','ramp','hinge','tunnel'];
function pgRawGround(s,x,z){if(s.environmentMode==='racer-course')return-2;const height=sculptedHeight(s.terrain,x+s.seed%167,z+s.seed%97,{terrainScale:1.7,terrainHeight:s.terrainElevation*(s.terrain==='mountains'?s.mountainHeight:1),terrainVariation:s.terrainVariation});return s.environmentMode==='flight-course'?pgCourseRelief(s,x,z,height):height;}
function pgGround(plan,x,z){
 const step=6,ix=Math.floor(x/step),iz=Math.floor(z/step),u=x/step-ix,v=z/step-iz,s=plan.settings;
 const a=pgRawGround(s,ix*step,iz*step),b=pgRawGround(s,(ix+1)*step,iz*step),c=pgRawGround(s,ix*step,(iz+1)*step),d=pgRawGround(s,(ix+1)*step,(iz+1)*step);
 // Same two triangles as terrain meshes, so hovering never uses an unrelated height field.
 return u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);
}
function pgPlan(photos,settings={}){
 const s={...PG_DEFAULTS,...settings};if(s.environmentMode==='megastructure')return pgExplorePlan(photos,s);if(s.environmentMode==='racer-course')return pgRacerCourse(photos,s);if(s.environmentMode==='architecture')return pgArchitecturePlan(photos,s);if(s.environmentMode==='flight-course')return pgCoursePlan(photos,s);const random=rng(hash(String(s.seed))),count=photos.length;
 if(!count)throw Error('Add at least one photograph.');
 const columns=Math.ceil(Math.sqrt(count)),rows=Math.ceil(count/columns),cell=Math.max(104*s.structureSize,112*s.worldScale*s.spacing/Math.sqrt(Math.min(1,s.density))),plan={settings:s,cell,columns,rows,objects:[],photos:photos.map(p=>({id:p.id,w:p.w,h:p.h,name:p.name})),bounds:{minX:-cell*columns/2-cell*.5,maxX:cell*columns/2+cell*.5,minZ:-cell*rows/2-cell*.5,maxZ:cell*rows/2+cell*.5}};
 const weights={panel:1,wire:s.wireFrequency,platform:s.platformFrequency,arch:.65,opening:s.openingFrequency,tower:s.skyscraperFrequency,curve:.8,blob:s.blobFrequency,submerged:.65,stilts:s.platformFrequency,ramp:s.rampFrequency,hinge:s.interactiveFrequency+s.knockFrequency,tunnel:s.tunnelFrequency},pool=Object.entries(weights).filter(([,w])=>w>0),total=pool.reduce((a,[,w])=>a+w,0);
 for(let i=0;i<count;i++){
  const photo=photos[i],row=Math.floor(i/columns),col=row%2?columns-1-i%columns:i%columns,x=(col-(columns-1)/2)*cell+(random()-.5)*cell*.12,z=(row-(rows-1)/2)*cell+(random()-.5)*cell*.12;
  let pick=((i+random()*.5)/Math.max(1,count)*total+random()*.3)%total,kind=pool.at(-1)[0];for(const [k,w]of pool){pick-=w;if(pick<=0){kind=k;break;}}
  const size=s.structureSize*(1+(random()-.5)*s.sizeVariation),h=(16+random()*10)*size,aspect=clamp(photo.w/photo.h,.3,3.5)*s.proportions,w=Math.min(cell*.67,h*aspect*s.stretch),depth=kind==='submerged'?w*.7:Math.max(.4,3*size),rotation=(random()-.5)*.65;
  const nearGround=Math.max(...[-1,0,1].flatMap(dx=>[-1,0,1].map(dz=>pgGround(plan,x+dx*w*.5,z+dz*w*.5))));
  const base=nearGround+.2,lift=Math.min(s.maxAltitude*.55,10+random()*12)*s.difficulty;
  const object={id:'structure-'+photo.id,photoId:photo.id,index:i,kind,x,z,y:base,baseY:base,w,h,depth,rotation,size,style:s.treatment==='mixed'?PG_STYLES[i%5]:s.treatment,phase:random()*Math.PI*2,rotationMode:random()<s.rotationFrequency,motion:random()<s.movingFrequency?['slide','rise','drift'][i%3]:'still',fallen:0};
  if(['platform','stilts'].includes(kind)){object.y+=lift;object.h=1.2;object.depth=w*.75;}
  if(kind==='submerged')object.y-=h*.43;
  if(kind==='tower'){object.h=h*2.7;object.w=Math.min(w,cell*.35);object.depth=object.w*.75;}
  if(kind==='ramp'||kind==='hinge'){object.w=Math.max(12,w);object.h=Math.min(h,s.maxAltitude*.72+2);object.depth=1;object.rampLength=object.h*1.7;}
  if(kind==='opening'){object.radius=Math.max(7,Math.min(cell*.23,w*.46*s.openingSize));object.h=object.radius*2+4;object.w=object.h;}
  if(kind==='arch'){object.radius=Math.max(8,w*.5);object.h=object.radius+4;object.w=object.radius*2+5;}
  if(kind==='tunnel'){object.width=Math.min(s.tunnelWidth*size,cell*.65);object.length=Math.min(s.tunnelLength*size,cell*.78);object.h=object.width*.5+2;object.w=object.width;object.depth=object.length;object.curve=s.tunnelCurve;object.rise=Math.min(s.tunnelElevation,s.maxAltitude*.3);}
  if(object.style==='extrusion'&&['panel','wire','submerged'].includes(kind)){Object.assign(object,pgPhotoDimensions(photo,object.w,object.h,s.photoDistortion));object.depth*=s.extrusionDepth;object.taper=s.extrusionTaper;}
  plan.objects.push(object);
 }
 // Fill district quadrants, preserving a cross-shaped traversal corridor and each primary sculpture's clearance.
 plan.decorations=[];const requested=Math.round(Math.max(0,s.density-1)*3+s.smallObjects*2+s.largeLandmarks);
 if(requested)for(const main of plan.objects){const slots=[];for(let x=0;x<8;x++)for(let z=0;z<8;z++)slots.push({x:(x-3.5)*cell/8,z:(z-3.5)*cell/8,order:random()});slots.sort((a,b)=>a.order-b.order);let added=0;
  for(const slot of slots){if(added>=requested)break;const corridor=Math.max(7,cell*.065),rx=slot.x,rz=slot.z;if(Math.abs(rx)<corridor||Math.abs(rz)<corridor)continue;
   const c=Math.cos(main.rotation),n=Math.sin(main.rotation),lx=rx*c-rz*n,lz=rx*n+rz*c,hx=Math.max(main.w,main.width||0)/2+13,hz=Math.max(main.depth,main.length||0,main.kind==='ramp'||main.kind==='hinge'?main.h*1.8:0)/2+13;
   if(Math.abs(lx)<hx&&Math.abs(lz)<hz||main.rotationMode&&Math.hypot(rx,rz)<Math.max(hx,hz)+6)continue;const photoIndex=(main.index*17+added*13+1)%count,photo=photos[photoIndex],size=s.structureSize*(.8+random()*.4),small=random()<s.smallObjects/(s.smallObjects+3),landmark=!small&&random()<s.largeLandmarks/(s.largeLandmarks+5),w=Math.min(cell*.073,(small?4:9)*size),h=(small?4:landmark?65:22)*size*(1+(random()-.5)*s.sizeVariation),x=main.x+rx,z=main.z+rz;
   plan.decorations.push({id:'infill-'+main.index+'-'+added,photoId:photo.id,index:photoIndex,decorative:true,kind:'panel',x,z,y:Math.max(...[-1,1].flatMap(dx=>[-1,1].map(dz=>pgGround(plan,x+dx*w/2,z+dz*w/2))))+.15,w,h,depth:Math.min(w*.45,3*size),rotation:Math.atan2(-rx,-rz),motion:'still',rotationMode:false,phase:0});added++;
  }
 }
 const first=plan.objects[0];plan.spawn={x:first.x,z:first.z-cell*.4,heading:0};plan.spawn.y=pgGround(plan,plan.spawn.x,plan.spawn.z)+s.hoverHeight;
 plan.signature=hash(JSON.stringify([photos.map(p=>p.id),s]));return plan;
}
function pgPose(o,time,s){
 const active=!['hinge','ramp','tunnel'].includes(o.kind),swing=active?Math.sin(time*s.movingSpeed*.35+o.phase):0;
 return{x:o.x+(o.motion==='slide'||o.motion==='drift'?swing*8:0),y:o.y+(o.motion==='rise'?swing*2:0),z:o.z+(o.motion==='drift'?Math.cos(time*s.movingSpeed*.25+o.phase)*6:0),rotation:o.rotation+(active&&o.rotationMode?time*s.rotationSpeed:0)};
}
function pgLocal(o,point,time,s){const p=pgPose(o,time,s),c=Math.cos(p.rotation),n=Math.sin(p.rotation),dx=point.x-p.x,dz=point.z-p.z;return{x:dx*c-dz*n,y:point.y-p.y,z:dx*n+dz*c,pose:p};}
function pgWorldPoint(o,p,time,s){const pose=pgPose(o,time,s),c=Math.cos(pose.rotation),n=Math.sin(pose.rotation);return{x:pose.x+p.x*c+p.z*n,y:pose.y+p.y,z:pose.z-p.x*n+p.z*c};}
function pgTunnelTrack(o,steps=40){const points=[];let length=0;for(let i=0;i<=steps;i++){const u=i/steps,z=(u-.5)*o.length,x=Math.sin(u*Math.PI)*o.length*o.curve*.22,y=Math.sin(u*Math.PI)*o.rise,dx=Math.cos(u*Math.PI)*Math.PI*o.curve*.22,d=Math.hypot(dx,1);if(i)length+=Math.hypot(x-points[i-1].x,z-points[i-1].z);points.push({x,y,z,tx:dx/d,tz:1/d,nx:-1/d,nz:dx/d,s:length,segmentLength:0,width:o.width-4,bank:0});if(i)points[i-1].segmentLength=length-points[i-1].s;}points.at(-1).segmentLength=.001;return{points,n:points.length,length:length+.001,width:o.width-4};}

// The original Racer/hover adapter remains in movement.js. This model is independent.
function pgFlightDrive(car,input,dt,plan,surfaceHeight=null){
 const s=plan.settings;dt=clamp(dt,0,1/60);const oldY=car.y,oldVy=car.vy||0,blend=rate=>1-Math.exp(-rate*dt);
 const vertical=plan.explore&&Number.isFinite(input.vertical)?clamp(input.vertical,-1,1):(input.ascend?1:0)-(input.descend?1:0),coast=input.coast||input.throttle<0,brake=!!input.brake;
 const pitchTarget=vertical*.78,turn=clamp(input.steer||0,-1,1),momentum=s.flightMomentum;
 car.pitch+=(pitchTarget-car.pitch)*blend(s.flightPitch*5/(1+momentum*2));
 car.steer+=(turn-car.steer)*blend(10/(1+momentum*3));
 const explore=s.experience==='explore';
 const top=s.flightMaxSpeed,cruise=Math.min(s.flightSpeed,top),minimum=Math.min(s.flightCoast,cruise),target=brake||coast?minimum:input.throttle>0?top:cruise;
 const energy=-Math.sin(car.pitch)*9.81*s.flightGravity;
 let acceleration=clamp((target-car.speed)*.85,-s.acceleration*.45,s.acceleration)+energy;
 if(brake)acceleration=car.speed>minimum?-s.flightBraking:Math.min(s.acceleration,(minimum-car.speed)*2);
 if(coast&&!brake)acceleration=car.speed>minimum?Math.min(-3,(minimum-car.speed)*.65):Math.max(0,acceleration);
 if(explore){
  // Thrust is optional: release coasts, S slows, Shift brakes all the way to rest.
  acceleration=brake?-s.flightBraking:coast?-Math.max(8,s.flightBraking*.45):input.throttle>0?s.acceleration+energy:car.speed>.3?energy-car.speed*.055:0;
 }
 car.speed=clamp(car.speed+acceleration*dt,explore?0:Math.min(3,minimum),top);
 if(explore&&car.speed<.12&&input.throttle<=0)car.speed=0;
 // Tight low-speed steering, increasingly broad turns as speed rises. Never lock steering at rest.
 const yawRate=car.steer*s.flightSteering*(.32+.68/(1+car.speed/65));car.heading+=yawRate*dt;
 const rollTarget=-car.steer*s.flightBanking*.62*Math.min(1,car.speed/28);car.roll+=(rollTarget-car.roll)*blend(5/(1+momentum));
 const cp=Math.cos(car.pitch),vx=Math.sin(car.heading)*cp*car.speed,vz=Math.cos(car.heading)*cp*car.speed,vy=Math.sin(car.pitch)*car.speed+(explore?vertical*5*Math.max(0,1-car.speed/16):0);
 const response=blend(explore&&brake?18:12/(1+momentum*7));car.vx+=(vx-car.vx)*response;car.vz+=(vz-car.vz)*response;car.vy+=(vy-car.vy)*response;
 if(explore&&car.speed===0&&Math.hypot(car.vx,car.vz)<.03)car.vx=car.vz=0;
 if(plan.explore&&car.speed===0&&!vertical&&Math.abs(car.vy)<.03)car.vy=0;
 car.x+=car.vx*dt;car.z+=car.vz*dt;car.y+=car.vy*dt;
 const ground=pgGround(plan,car.x,car.z),floor=(surfaceHeight?surfaceHeight(car.x,car.z,oldY):ground)+s.hoverHeight,ceiling=Math.max(floor,ground+(plan.explore?Math.max(s.maxAltitude,plan.formation.base+plan.formation.height+40):s.maxAltitude));
 if(car.y<floor){car.y=floor;car.vy=Math.max(0,car.vy);}if(car.y>ceiling){car.y=ceiling;car.vy=Math.min(0,car.vy);}
 car.grounded=car.y<=floor+.04;car.surfaceHeight=floor-s.hoverHeight;car.hoverLevel=car.y-car.surfaceHeight;car.collision=Math.max(0,(car.collision||0)-dt);
 car.landingCompression=(car.landingCompression||0)*Math.exp(-dt*10);if(car.grounded&&oldVy< -1)car.landingCompression=Math.min(.24,-oldVy*.015);
 return{floor,ceiling};
}


function pgNewCar(plan){return{...plan.spawn,speed:0,steer:0,vx:0,vz:0,vy:0,pitch:0,roll:0,grounded:false,collision:0,hoverHeight:1,hoverVelocity:0};}
function pgDrive(car,input,dt,plan,surfaceHeight=null){
 if(plan.settings.flightModel==='experimental')return pgFlightDrive(car,input,dt,plan,surfaceHeight);
 dt=clamp(dt,0,1/60);const s=plan.settings,oldY=car.y,oldVy=car.vy||0,oldPitch=car.pitch||0,oldRoll=car.roll||0;
 // Use Racer's actual acceleration/braking/steering/momentum engine on an unbounded plane.
 const r=1e6,points=plan.openDriveTrack?.points||[[-r,-r],[r,-r],[r,r],[-r,r]].map(([x,z],i)=>({x,z,y:0,tx:i%2?0:1,tz:i%2?1:0,nx:i%2?-1:0,nz:i%2?0:1,heading:0,s:i*r*2,segmentLength:r*2,grade:0,bank:0,width:r*8}));
 const track=plan.openDriveTrack||={points,n:4,width:r*8,options:{barriers:false,groundMode:'void'}};track.driving={maxSpeed:s.maxSpeed,acceleration:s.acceleration,braking:s.braking,steering:s.steering*s.turning,grip:1.3-s.momentum*1.2,gravity:1};
 delete car.trackIndex;drive(car,{...input,steer:-(input.steer||0),hoverMode:'free',lift:0},dt,track);
 const floor=(surfaceHeight?surfaceHeight(car.x,car.z,oldY):pgGround(plan,car.x,car.z))+s.hoverHeight,ceiling=Math.max(floor,pgGround(plan,car.x,car.z)+s.maxAltitude),desired=input.ascend?s.ascentSpeed:-s.descentSpeed;
 car.vy=oldVy+(desired-oldVy)*(1-Math.exp(-dt*3.5));car.y=oldY+car.vy*dt;
 if(car.y<floor){car.y=floor;car.vy=Math.max(0,car.vy);}if(car.y>ceiling){car.y=Math.max(floor,oldY+(ceiling-oldY)*Math.min(1,dt*4));car.vy=Math.min(0,car.vy);}
 // Sample the same triangle/structure surfaces used for physical contact, in vehicle axes.
 const surface=(x,z)=>surfaceHeight?surfaceHeight(x,z,car.y+2):pgGround(plan,x,z),sin=Math.sin(car.heading),cos=Math.cos(car.heading),span=1.5;
 const gradient=(dx,dz)=>(surface(car.x+dx*span,car.z+dz*span)-surface(car.x-dx*span,car.z-dz*span))/(span*2);
 const proximity=clamp(1-(car.y-floor)/5,0,1),pitch=Math.atan(clamp(gradient(sin,cos),-.9,.9))*proximity,roll=Math.atan(clamp(gradient(cos,-sin),-.7,.7))*proximity;
 const smooth=1-Math.exp(-dt*7);car.pitch=oldPitch+(pitch-oldPitch)*smooth;car.roll=oldRoll+(roll-oldRoll)*smooth;car.grounded=car.y<=floor+.04;car.surfaceHeight=floor-s.hoverHeight;car.hoverLevel=car.y-car.surfaceHeight;
 car.landingCompression=(car.landingCompression||0)*Math.exp(-dt*10);if(car.grounded&&oldVy< -1)car.landingCompression=Math.min(.24,-oldVy*.015);
 return{floor,ceiling};
}
class PGTrail{
 constructor(capacity=240){this.capacity=capacity;this.points=[];}
 update(car,time,seconds){this.points=this.points.filter(p=>time-p.time<=seconds);const last=this.points.at(-1);if(!last||Math.hypot(last.x-car.x,last.y-car.y,last.z-car.z)>.18){this.points.push({x:car.x,y:car.y+.3,z:car.z,time});if(this.points.length>this.capacity)this.points.shift();}}
 clear(){this.points=[];}
}


async function pgImage(source){const image=new Image();image.src=source;try{await image.decode();return image;}catch{throw Error('Cannot decode this photograph. Use JPEG, PNG or WebP.');}}
async function pgImport(files,onProgress=()=>{},currentBytes=0){
 const result=[],errors=[],budget=Math.max(96,Math.min(768,(navigator.deviceMemory||8)*48))*1048576;let memory=currentBytes;for(const [i,file]of [...files].entries()){
  if(!/^image\/(jpeg|png|webp)$/.test(file.type)){errors.push(file.name+': use JPEG, PNG or WebP');continue;}
  const url=URL.createObjectURL(file);let image;try{
   image=await pgImage(url);if(image.naturalWidth*image.naturalHeight>64000000)throw Error('above the 64 megapixel decode budget');
   const ratio=Math.min(1,1024/Math.max(image.naturalWidth,image.naturalHeight)),canvas=document.createElement('canvas');canvas.width=Math.max(2,Math.round(image.naturalWidth*ratio));canvas.height=Math.max(2,Math.round(image.naturalHeight*ratio));canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);const data=canvas.toDataURL('image/jpeg',.85);if(memory+data.length*2>budget){errors.push(`Working memory budget reached (${Math.round(budget/1048576)} MB). ${files.length-i} photographs were not added; use smaller source images or a second world.`);break;}memory+=data.length*2;
   const thumb=document.createElement('canvas');const thumbScale=Math.min(1,96/Math.max(canvas.width,canvas.height));thumb.width=Math.max(1,Math.round(canvas.width*thumbScale));thumb.height=Math.max(1,Math.round(canvas.height*thumbScale));thumb.getContext('2d').drawImage(canvas,0,0,thumb.width,thumb.height);
   result.push({id:'p-'+hash(data).toString(36)+'-'+i+'-'+Date.now().toString(36),name:file.name,w:canvas.width,h:canvas.height,data,thumb:thumb.toDataURL('image/jpeg',.65)});
   canvas.width=canvas.height=1;
  }catch(e){errors.push(file.name+': '+e.message);}finally{if(image)image.src='';URL.revokeObjectURL(url);}
  onProgress(i+1,files.length);await new Promise(r=>setTimeout(r,0));
 }
 return{photos:result,errors};
}
class PGTextureBank{
 constructor(){this.entries=new Map();this.pending=new Map();this.revision=0;this.created=0;this.released=0;}
 async get(photo,size=512,softness=0,blur=false){
  const key=photo.id+':'+size+':'+softness+(blur?':blur':''),existing=this.entries.get(key);if(existing)return existing;if(this.pending.has(key))return this.pending.get(key);
  const revision=this.revision,promise=(async()=>{
   const image=await pgImage(photo.data),ratio=Math.min(1,size/Math.max(photo.w,photo.h)),canvas=document.createElement('canvas');canvas.width=Math.max(2,Math.round(photo.w*ratio));canvas.height=Math.max(2,Math.round(photo.h*ratio));const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,canvas.width,canvas.height);image.src='';
   let pixels=ctx.getImageData(0,0,canvas.width,canvas.height);if(softness){pixels.data.set(gaussianRGBA(pixels.data,canvas.width,canvas.height,softness));ctx.putImageData(pixels,0,0);}
   let texture;
   let blurTexture=null,blurCanvas=null;
   if(blur){
    // One small Gaussian companion per shared photograph; no full-screen blur or per-frame baking.
    blurCanvas=document.createElement('canvas');const scale=Math.min(1,96/Math.max(canvas.width,canvas.height));blurCanvas.width=Math.max(2,Math.round(canvas.width*scale));blurCanvas.height=Math.max(2,Math.round(canvas.height*scale));const bctx=blurCanvas.getContext('2d',{willReadFrequently:true});bctx.drawImage(canvas,0,0,blurCanvas.width,blurCanvas.height);const rgba=bctx.getImageData(0,0,blurCanvas.width,blurCanvas.height);rgba.data.set(await pgGaussianCooperative(rgba.data,blurCanvas.width,blurCanvas.height,()=>revision===this.revision));bctx.putImageData(rgba,0,0);blurTexture=new THREE.CanvasTexture(blurCanvas);blurTexture.encoding=THREE.sRGBEncoding;blurTexture.wrapS=blurTexture.wrapT=THREE.RepeatWrapping;this.created++;
   }
   texture=new THREE.CanvasTexture(canvas);texture.userData={pgAspect:photo.w/photo.h,pgBlurTexture:blurTexture};texture.encoding=THREE.sRGBEncoding;texture.anisotropy=2;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;this.created++;
   const entry={key,id:photo.id,texture,blurTexture,blurCanvas,photo:{...photo,canvas,pixels:pixels.data,mask:new Uint8Array(canvas.width*canvas.height).fill(1),w:canvas.width,h:canvas.height},bytes:(canvas.width*canvas.height+(blurCanvas?blurCanvas.width*blurCanvas.height:0))*4*4/3};
   if(revision!==this.revision){texture.dispose();this.released++;if(blurTexture){blurTexture.dispose();this.released++;}canvas.width=canvas.height=1;if(blurCanvas)blurCanvas.width=blurCanvas.height=1;throw Error('Photograph loading cancelled.');}this.entries.set(key,entry);return entry;
  })();this.pending.set(key,promise);try{return await promise;}finally{if(this.pending.get(key)===promise)this.pending.delete(key);}
 }
 resources(){return new Set([...this.entries.values()].flatMap(e=>[e.texture,...(e.blurTexture?[e.blurTexture]:[])]));}
 retain(keys){for(const [key,e]of this.entries)if(!keys.has(key)){e.texture.dispose();this.released++;if(e.blurTexture){e.blurTexture.dispose();this.released++;e.blurCanvas.width=e.blurCanvas.height=1;}e.photo.canvas.width=e.photo.canvas.height=1;this.entries.delete(key);}}
 clear(){this.revision++;this.retain(new Set());this.pending.clear();}
 get bytes(){return[...this.entries.values()].reduce((a,e)=>a+e.bytes,0);}
}

// Exact separable Gaussian, yielding every 12 rows so imports do not monopolise the UI thread.
async function pgGaussianCooperative(source,width,height,active=()=>true){
 const sigma=5,radius=15,weights=[];let sum=0;for(let k=-radius;k<=radius;k++){const w=Math.exp(-k*k/(2*sigma*sigma));weights.push(w);sum+=w;}for(let i=0;i<weights.length;i++)weights[i]/=sum;
 const temp=new Float32Array(source.length),out=new Uint8ClampedArray(source.length),xs=Array.from({length:width},(_,x)=>weights.map((_,i)=>Math.max(0,Math.min(width-1,x+i-radius))*4)),ys=Array.from({length:height},(_,y)=>weights.map((_,i)=>Math.max(0,Math.min(height-1,y+i-radius))*width*4));
 for(let pass=0;pass<2;pass++){const input=pass?temp:source,output=pass?out:temp;for(let y=0;y<height;y++){
  if(y%12===0){await new Promise(r=>setTimeout(r,0));if(!active())throw Error('Photograph loading cancelled.');}
  const row=y*width*4;for(let x=0;x<width;x++){let r=0,g=0,b=0,a=0;const offsets=pass?ys[y]:xs[x],base=pass?x*4:row;for(let k=0;k<weights.length;k++){const at=base+offsets[k],w=weights[k];r+=input[at]*w;g+=input[at+1]*w;b+=input[at+2]*w;a+=input[at+3]*w;}const at=row+x*4;output[at]=r;output[at+1]=g;output[at+2]=b;output[at+3]=a;}
 }}return out;
}

// Photograph coordinates are independent of the architecture and its instance scale.
function pgPhotoFit(surfaceAspect,photoAspect,distortion=0){const amount=1-Math.max(0,Math.min(1,distortion));return[1+(Math.max(1,surfaceAspect/photoAspect)-1)*amount,1+(Math.max(1,photoAspect/surfaceAspect)-1)*amount];}
function pgPhotographicMaterial(material,s,style='front'){
 if(!material.map||!material.isMeshStandardMaterial||material.userData.pgPhotographic)return;
 material.userData.pgPhotographic=true;const texture=material.map,aspect=texture.userData?.pgAspect||texture.image?.width/texture.image?.height||1;
 const uniforms={pgPhotoAspect:{value:aspect},pgPhotoFitAmount:{value:['smear','smear-side'].includes(style)?0:1-(s.photoDistortion||0)},pgPhotoRepeat:{value:style==='repeat'?1:0},pgBlurMap:{value:texture.userData?.pgBlurTexture||texture},pgBlurAmount:{value:style==='smear-side'?Math.max(s.smearSoftness||0,s.photoBlur?s.blurIntensity:0):s.photoBlur?s.blurIntensity:0},pgBlurByDistance:{value:style==='smear-side'?0:s.blurDistance?1:0},pgBlurClear:{value:s.blurClearDistance||28},pgBlurTransition:{value:s.blurTransition||90}};material.userData.photoUniforms=uniforms;material.pgBlurMap=uniforms.pgBlurMap.value;material.userData.photoStyle=style;material.extensions={...material.extensions,derivatives:true};
 const previous=material.onBeforeCompile,signature=material.customProgramCacheKey();
 material.onBeforeCompile=shader=>{previous.call(material,shader);Object.assign(shader.uniforms,uniforms);shader.fragmentShader='uniform float pgPhotoAspect,pgPhotoFitAmount,pgPhotoRepeat,pgBlurAmount,pgBlurByDistance,pgBlurClear,pgBlurTransition;uniform sampler2D pgBlurMap;\n'+shader.fragmentShader;
 shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#ifdef USE_MAP
 // Derivatives recover physical U/V lengths, including non-uniform instance scale.
 vec2 pgDx=dFdx(vUv),pgDy=dFdy(vUv);vec3 pgX=dFdx(vViewPosition),pgY=dFdy(vViewPosition);
 float pgDet=pgDx.x*pgDy.y-pgDx.y*pgDy.x;
 float pgRatio=1.0;if(abs(pgDet)>0.000000000001){vec3 pgU=(pgX*pgDy.y-pgY*pgDx.y)/pgDet;vec3 pgV=(pgY*pgDx.x-pgX*pgDy.x)/pgDet;pgRatio=clamp(length(pgU)/max(length(pgV),0.00001),0.00001,100000.0);}
 vec2 pgFit=vec2(max(1.0,pgRatio/pgPhotoAspect),max(1.0,pgPhotoAspect/pgRatio));
 vec2 pgPhotoUV=(vUv-.5)*mix(vec2(1.0),pgFit,pgPhotoFitAmount)+.5;
 float pgInside=pgPhotoRepeat>.5?1.0:step(0.0,pgPhotoUV.x)*step(pgPhotoUV.x,1.0)*step(0.0,pgPhotoUV.y)*step(pgPhotoUV.y,1.0);
 vec4 pgTexel=mapTexelToLinear(texture2D(map,pgPhotoUV));
 float pgBlurWeight=pgBlurAmount*(pgBlurByDistance>.5?smoothstep(pgBlurClear,pgBlurClear+max(1.0,pgBlurTransition),length(vViewPosition)):1.0);
 if(pgBlurWeight>.001)pgTexel=mix(pgTexel,mapTexelToLinear(texture2D(pgBlurMap,pgPhotoUV)),pgBlurWeight);
 diffuseColor.rgb*=mix(vec3(.30,.38,.35),pgTexel.rgb,pgInside);
 #endif`);
 shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`#ifdef USE_EMISSIVEMAP
 totalEmissiveRadiance*=pgTexel.rgb*pgInside;
 #endif`);
 };material.customProgramCacheKey=()=>signature+'-pg-photo-v021';material.needsUpdate=true;
}
function pgPhotographicGroup(group,s,style='front'){group.traverse(o=>{for(const m of o.material?(Array.isArray(o.material)?o.material:[o.material]):[])pgPhotographicMaterial(m,s,style);});return group;}

function pgUpdatePhotographicMaterial(material,s){const u=material.userData.photoUniforms;if(!u)return;u.pgPhotoFitAmount.value=material.userData.continuousWrap||['smear','smear-side'].includes(material.userData.photoStyle)?0:1-s.photoDistortion;const side=material.userData.photoStyle==='smear-side';u.pgBlurAmount.value=side?Math.max(s.smearSoftness||0,s.photoBlur?s.blurIntensity:0):s.photoBlur?s.blurIntensity:0;if(material.userData.abstractBlur!==undefined)u.pgBlurAmount.value=material.userData.abstractBlur;u.pgBlurByDistance.value=side||material.userData.abstractBlur!==undefined?0:s.blurDistance?1:0;u.pgBlurClear.value=s.blurClearDistance;u.pgBlurTransition.value=s.blurTransition;}
function pgBlurWeight(distance,s){if(!s.photoBlur)return 0;if(!s.blurDistance)return s.blurIntensity;const t=Math.max(0,Math.min(1,(distance-s.blurClearDistance)/Math.max(1,s.blurTransition)));return s.blurIntensity*t*t*(3-2*t);}


// A complete photograph on the front. Four edge strips travel into depth; no front cropping.
// Normalised vertices also drive the new architecture's collision hull.
function pgExtrusionData(taper=0){
 const k=1-Math.max(0,Math.min(.7,taper)),corners=[[-.5,0,.5],[.5,0,.5],[.5,1,.5],[-.5,1,.5],[-k/2,(1-k)/2,-.5],[k/2,(1-k)/2,-.5],[k/2,(1+k)/2,-.5],[-k/2,(1+k)/2,-.5]];
 const faces=[[0,1,2,3],[5,4,7,6],[4,0,3,7],[1,5,6,2],[3,2,6,7],[4,5,1,0]],uvs=[[[0,0],[1,0],[1,1],[0,1]],[[1,0],[0,0],[0,1],[1,1]],[[.002,0],[.002,0],[.002,1],[.002,1]],[[.998,0],[.998,0],[.998,1],[.998,1]],[[0,.998],[1,.998],[1,.998],[0,.998]],[[0,.002],[1,.002],[1,.002],[0,.002]]];
 const positions=[],uv=[],indices=[];faces.forEach((face,i)=>{const n=positions.length/3;face.forEach((id,j)=>{positions.push(...corners[id]);uv.push(...uvs[i][j]);});indices.push(n,n+1,n+2,n,n+2,n+3);});return{positions,uv,indices,corners,faces};
}
function pgExtrusionGeometry(taper=0){const d=pgExtrusionData(taper),g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(d.positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(d.uv,2));g.setIndex(d.indices);g.addGroup(0,6,0);g.addGroup(6,30,1);g.computeVertexNormals();return g;}
function pgExtrusionMaterials(texture,s){const make=()=>new THREE.MeshStandardMaterial({map:texture,roughness:1,side:THREE.DoubleSide,emissive:0xffffff,emissiveMap:texture,emissiveIntensity:s.illumination});const front=make(),sides=make();pgPhotographicMaterial(front,s,'front');pgPhotographicMaterial(sides,s,'smear-side');return[front,sides];}
function pgPhotoDimensions(photo,w,h,distortion=0){const aspect=photo.w/photo.h,fit=Math.min(w/photo.w,h/photo.h),fw=photo.w*fit,fh=photo.h*fit;return{w:fw+(w-fw)*distortion,h:fh+(h-fh)*distortion,aspect};}

// Convex hull interiors plus exact sphere/triangle contacts, shared with the renderer.
function pgExtrusionBlocked(o,p,r=.8){
 if(Math.abs(p.x)>o.w/2+r||p.y< -r||p.y>o.h+r||Math.abs(p.z)>o.depth/2+r)return false;
 if(!o.extrusionCollision){const d=pgExtrusionData(o.taper||0),vertices=d.corners.map(v=>new THREE.Vector3(v[0]*o.w,v[1]*o.h,v[2]*o.depth)),triangles=[];for(const face of d.faces)for(const ids of [[0,1,2],[0,2,3]])triangles.push(new THREE.Triangle(...ids.map(i=>vertices[face[i]])));o.extrusionCollision={triangles,planes:d.faces.map(f=>new THREE.Plane().setFromCoplanarPoints(vertices[f[0]],vertices[f[1]],vertices[f[2]])),point:new THREE.Vector3(),closest:new THREE.Vector3()};}
 const c=o.extrusionCollision;c.point.set(p.x,p.y,p.z);if(c.planes.every(plane=>plane.distanceToPoint(c.point)<=0))return true;
 return c.triangles.some(t=>{t.closestPointToPoint(c.point,c.closest);return c.point.distanceToSquared(c.closest)<r*r;});
}

// Refined bodywork is a visual skin over the existing, unchanged player collision footprint.
function pgRacerHullGeometry(){
 const Q=globalThis.THREE,sections=[[-2.5,1.35,.11,.29],[-2.1,1.8,.21,.36],[-1.3,2.03,.28,.41],[0,2.1,.30,.40],[1.15,1.8,.22,.33],[2.05,1.10,.11,.25],[2.65,.04,.025,.20]],v=[],uv=[],indices=[],steps=48,sides=40;
 for(let i=0;i<=steps;i++){const z=-2.5+5.15*i/steps;let k=0;while(k<sections.length-2&&z>sections[k+1][0])k++;const a=sections[k],b=sections[k+1],t=(z-a[0])/(b[0]-a[0]),u=t*t*(3-2*t),w=a[1]+(b[1]-a[1])*u,h=a[2]+(b[2]-a[2])*u,y=a[3]+(b[3]-a[3])*u;
  for(let j=0;j<=sides;j++){const angle=j/sides*Math.PI*2;v.push(Math.cos(angle)*w,y+Math.sin(angle)*h,z);uv.push(j/sides,i/steps);if(i<steps&&j<sides){const n=i*(sides+1)+j,m=n+sides+1;indices.push(n,n+1,m,n+1,m+1,m);}}
 }
 const g=new Q.BufferGeometry();g.setAttribute('position',new Q.Float32BufferAttribute(v,3));g.setAttribute('uv',new Q.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();return g;
}
function pgUprightPhoto(g,entry,s){
 if(!(s.uprightEnabled||s.vehicle==='upright')||!entry)return;const Q=globalThis.THREE,ratio=entry.photo.w/entry.photo.h,size=2*(s.uprightSize??1),w=size*Math.min(1,ratio),h=size*Math.min(1,1/ratio),group=new Q.Group();group.name='Upright personal photograph';group.userData.photoCargo=true;group.userData.width=w;group.userData.height=h;group.position.set(s.uprightX||0,s.uprightY??1.2,s.uprightZ??-.35);
 const frame=new Q.Mesh(new Q.BoxGeometry(w+.045,h+.045,.055),new Q.MeshStandardMaterial({color:s.trimColour,roughness:.6}));frame.position.y=h/2;group.add(frame);
 for(const side of [-1,1]){const face=new Q.Mesh(new Q.PlaneGeometry(w,h),new Q.MeshBasicMaterial({map:entry.texture}));face.position.set(0,h/2,side*.03);face.rotation.y=side<0?Math.PI:0;face.userData.vehiclePhoto=true;group.add(face);}g.add(group);
}
function pgRacerVehicle(entry,s){
 const Q=globalThis.THREE,g=new Q.Group(),chrome=s.vehicleFinish==='chrome',body=chrome?new Q.MeshPhongMaterial({color:new Q.Color(0xffffff).lerp(new Q.Color(s.chromeTint),s.chromeTintStrength??.3),reflectivity:.93,shininess:160,combine:Q.MixOperation}):new Q.MeshStandardMaterial({color:s.bodyColour,roughness:.32,metalness:.35}),trim=new Q.MeshStandardMaterial({color:s.trimColour,roughness:.3,metalness:.45}),dark=new Q.MeshStandardMaterial({color:'#132528',roughness:.2,metalness:.32});
 g.userData.chrome=chrome;body.userData.chrome=chrome;const add=(geo,mat,x,y,z)=>{const m=new Q.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;g.add(m);return m;};add(pgRacerHullGeometry(),body,0,0,0).name='Sculpted aerodynamic hover hull';
 const canopy=add(new Q.SphereGeometry(1,40,20,0,Math.PI*2,0,Math.PI/2),dark,0,.58,-.45);canopy.scale.set(.88,.48,1.4);canopy.name='Continuous dark glass canopy';
 const seam=[];for(let i=0;i<=80;i++){const a=i/80*Math.PI*2;seam.push(Math.cos(a)*.9,.59,Math.sin(a)*1.42-.45);}const geo=new Q.BufferGeometry();geo.setAttribute('position',new Q.Float32BufferAttribute(seam,3));g.add(new Q.Line(geo,new Q.LineBasicMaterial({color:s.trimColour})));
 for(const side of [-1,1]){const pod=add(new Q.SphereGeometry(1,28,12),trim,side*1.25,.18,-.9);pod.scale.set(.27,.18,1.45);const lamp=add(new Q.BoxGeometry(.86,.035,.035),new Q.MeshBasicMaterial({color:'#f2e7ce'}),side*.66,.37,1.94);lamp.rotation.y=side*-.16;lamp.name='Fine headlight strip';const exhaust=add(new Q.PlaneGeometry(.58,.065),new Q.MeshBasicMaterial({color:s.trailColour}),side*1.14,.27,-2.39);exhaust.rotation.y=Math.PI;}
 const underside=add(new Q.SphereGeometry(1,32,12),dark,0,.20,-.1);underside.scale.set(1.6,.13,2.13);pgUprightPhoto(g,entry,s);g.userData.physicalFootprint='original-v02';return g;
}


function pgMaterial(texture,s,extra={}){return new THREE.MeshStandardMaterial({map:texture,side:THREE.DoubleSide,roughness:1,flatShading:true,color:texture?0xffffff:0x8fa09b,emissive:0xffffff,emissiveMap:texture,emissiveIntensity:texture?s.illumination:0,...extra});}
function pgSculpture(o,entry,neighbours,s,lod='near'){
 const Q=globalThis.THREE,g=new Q.Group(),tex=entry.texture;
 const add=(geo,material,x=0,y=0,z=0)=>{const mesh=new Q.Mesh(geo,material);mesh.position.set(x,y,z);g.add(mesh);return mesh;};
 const photoMaterial=()=>pgMaterial(tex,s),plain=()=>pgMaterial(null,s,{color:0x7f9991});
 const edges=geo=>{const lines=new Q.LineSegments(new Q.EdgesGeometry(geo),new Q.LineBasicMaterial({color:0x3c5c55}));g.add(lines);return lines;};
 const box=(w,h,d,x,y,z,style=o.style)=>{
  const geo=new Q.BoxGeometry(w,h,d);
  if(style==='wirephoto'){edges(geo).position.set(x,y,z);add(new Q.PlaneGeometry(w,h),photoMaterial(),x,y,z+d/2+.02);geo.dispose();return;}
  const front=photoMaterial(),side=style==='front'?plain():front;add(geo,[side,side,side,side,front,side],x,y,z);
  if(style==='smear'||style==='wrap'){const uv=geo.attributes.uv,p=geo.attributes.position,n=geo.attributes.normal;for(let i=0;i<uv.count;i++)uv.setXY(i,...wrappingUV(style,p.getX(i),p.getY(i)+h/2,p.getZ(i),n.getX(i),n.getY(i),n.getZ(i),w,h,d));}
 };
 if(o.style==='extrusion'&&['panel','wire','submerged'].includes(o.kind)){const d=pgPhotoDimensions(entry.photo,o.w,o.h,s.photoDistortion),mesh=add(pgExtrusionGeometry(s.extrusionTaper),pgExtrusionMaterials(tex,s));mesh.scale.set(o.w,o.h,o.depth);
 }else if(o.kind==='chamber'){for(const p of pgCourseParts(o))box(p.w,p.h,p.d,p.x,p.y,p.z);
 }else if(o.kind==='courseTunnel'){const data=pgCourseTunnelData(o),geo=new Q.BufferGeometry();geo.setAttribute('position',new Q.Float32BufferAttribute(data.v,3));geo.setAttribute('uv',new Q.Float32BufferAttribute(data.uv,2));geo.setIndex(data.indices);geo.computeVertexNormals();add(geo,photoMaterial());
 }else if(['panel','wire','submerged'].includes(o.kind)){
  const building=makeBuilding(entry.photo,{height:o.h,buildingWidth:o.w/o.h/(entry.photo.w/entry.photo.h),depth:o.depth/o.h,detail:1,palette:'coastal',style:'photo',wrapStyle:o.kind==='wire'?'wirephoto':o.style},tex);g.add(building);
 }else if(['platform','stilts'].includes(o.kind)){
  box(o.w,o.h,o.depth,0,0,0);if(o.kind==='stilts'){
   const support=o.y-o.baseY+6;const geo=new Q.BoxGeometry(o.w*.85,support,o.depth*.85);edges(geo).position.y=-support/2;geo.dispose();
  }
 }else if(o.kind==='tower'){
  // Merge coplanar tiles by shared photograph: identical collage, four draws rather than fifteen.
  const rows=5,cols=3,tiles=new Map();for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){const e=neighbours[(y*cols+x)%neighbours.length]||entry;if(!tiles.has(e.texture))tiles.set(e.texture,{v:[],uv:[],ids:[]});const t=tiles.get(e.texture),w=o.w/cols,h=o.h/rows,left=(x-cols/2)*w,bottom=y*h,start=t.v.length/3;for(const [dx,dy]of [[0,0],[1,0],[1,1],[0,1]]){t.v.push(left+dx*w,bottom+dy*h,o.depth/2+.02);t.uv.push(dx,dy);}t.ids.push(start,start+1,start+2,start,start+2,start+3);}
  for(const [texture,t]of tiles){const geo=new Q.BufferGeometry();geo.setAttribute('position',new Q.Float32BufferAttribute(t.v,3));geo.setAttribute('uv',new Q.Float32BufferAttribute(t.uv,2));geo.setIndex(t.ids);geo.computeVertexNormals();add(geo,pgMaterial(texture,s));}const frame=new Q.BoxGeometry(o.w,o.h,o.depth);edges(frame).position.y=o.h/2;frame.dispose();
 }else if(o.kind==='opening'||o.kind==='arch'){
  const r=o.radius,shape=new Q.Shape();if(o.kind==='opening'){
   shape.moveTo(-r-2,0);shape.lineTo(r+2,0);shape.lineTo(r+2,r*2+4);shape.lineTo(-r-2,r*2+4);shape.closePath();const hole=new Q.Path();hole.absarc(0,r+2,r,0,Math.PI*2,true);shape.holes.push(hole);
  }else{shape.moveTo(-r-2,0);shape.absarc(0,0,r+2,Math.PI,0,true);shape.lineTo(r,0);shape.absarc(0,0,r,0,Math.PI,false);shape.closePath();}
  const geo=new Q.ExtrudeGeometry(shape,{depth:3,bevelEnabled:false,curveSegments:lod==='far'?10:20}),pos=geo.attributes.position,uv=geo.attributes.uv;geo.translate(0,0,-1.5);for(let i=0;i<uv.count;i++)uv.setXY(i,pos.getX(i)/(r*2+4)+.5,pos.getY(i)/(r*2+4));add(geo,photoMaterial());
 }else if(o.kind==='blob'){
  const geo=new Q.IcosahedronGeometry(o.w*.48,lod==='far'?0:2),p=geo.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),k=1+.13*Math.sin(x*.5+y*.3)*Math.cos(z*.4);p.setXYZ(i,x*k,y*k*.8,z*k);}geo.computeVertexNormals();add(geo,photoMaterial(),0,o.w*.38,0);
 }else if(o.kind==='curve'){
  const geo=new Q.CylinderGeometry(o.w*.58,o.w*.58,o.h,lod==='far'?12:24,1,true,Math.PI*.3,Math.PI*1.4);add(geo,photoMaterial(),0,o.h/2,0);
 }else if(o.kind==='tunnel'){
  const track=pgTunnelTrack(o,lod==='far'?20:40);add(tunnelGeometry(track,{start:0,end:track.length-.001}),photoMaterial());
  // A continuous floor follows exactly the tunnel's centreline and elevation.
  const v=[],uv=[],indices=[];for(const [i,p]of track.points.entries()){for(const side of [-1,1]){v.push(p.x+p.nx*o.width/2*side,p.y-.2,p.z+p.nz*o.width/2*side);uv.push(i/(track.points.length-1),(side+1)/2);}if(i){const a=i*2;indices.push(a-2,a-1,a,a-1,a+1,a);}}
  const floor=new Q.BufferGeometry();floor.setAttribute('position',new Q.Float32BufferAttribute(v,3));floor.setAttribute('uv',new Q.Float32BufferAttribute(uv,2));floor.setIndex(indices);floor.computeVertexNormals();add(floor,photoMaterial());
 }else if(o.kind==='ramp'||o.kind==='hinge'){
  const pivot=new Q.Group();g.add(pivot);const mesh=new Q.Mesh(new Q.BoxGeometry(o.w,o.h,1),photoMaterial());mesh.position.y=o.h/2;pivot.add(mesh);pivot.rotation.x=o.kind==='ramp'?-Math.PI/3:0;g.userData.hinge=pivot;
 }
 if(['arch','opening','curve','blob'].includes(o.kind)){
  for(const mesh of [...g.children].filter(m=>m.isMesh)){
   if(o.style==='smear'){const uv=mesh.geometry.attributes.uv;for(let i=0;i<uv.count;i++)uv.setX(i,.48+uv.getX(i)*.04);}
   if(o.style==='wirephoto'){
    const original=mesh.geometry,face=original.clone(),normal=face.attributes.normal,ids=face.index?Array.from(face.index.array):Array.from({length:normal.count},(_,i)=>i),front=[];
    for(let i=0;i<ids.length;i+=3)if((normal.getZ(ids[i])+normal.getZ(ids[i+1])+normal.getZ(ids[i+2]))/3>.18)front.push(ids[i],ids[i+1],ids[i+2]);
    face.setIndex(front);mesh.material.wireframe=true;mesh.material.map=null;mesh.material.emissiveMap=null;mesh.material.color.set(0x3c5c55);const skin=new Q.Mesh(face,photoMaterial());skin.position.copy(mesh.position);skin.rotation.copy(mesh.rotation);g.add(skin);
   }
  }
 }
 g.userData.structure=o;return pgPhotographicGroup(g,s,o.style);
}
// Ring sections produce a rounded, low-poly hull with a tapered nose, rather than a box.
function pgHullGeometry(){
 const Q=globalThis.THREE,rings=[[-2.35,.28,.18],[-1.95,.92,.40],[-.85,1.16,.48],[.75,1.12,.43],[1.85,.82,.29],[2.25,.28,.12]],v=[],uv=[],ids=[],sides=12;
 for(let r=0;r<rings.length;r++){const [z,w,h]=rings[r];for(let i=0;i<sides;i++){const t=i/sides*Math.PI*2;v.push(Math.cos(t)*w,.65+Math.sin(t)*h,z);uv.push(i/sides,r/(rings.length-1));if(r){const a=(r-1)*sides+i,b=(r-1)*sides+(i+1)%sides,c=r*sides+i,d=r*sides+(i+1)%sides;ids.push(a,b,c,b,d,c);}}}
 for(let i=1;i<sides-1;i++){ids.push(0,i+1,i);const a=(rings.length-1)*sides;ids.push(a,a+i,a+i+1);}const g=new Q.BufferGeometry();g.setAttribute('position',new Q.Float32BufferAttribute(v,3));g.setAttribute('uv',new Q.Float32BufferAttribute(uv,2));g.setIndex(ids);g.computeVertexNormals();return g;
}
function pgVehicle(entry,s){
 if(s.environmentMode==='racer-course')return pgRacerVehicle(entry,s);
 const Q=globalThis.THREE,g=new Q.Group(),body=new Q.MeshStandardMaterial({color:s.bodyColour,roughness:.58,metalness:.15}),trim=new Q.MeshStandardMaterial({color:s.trimColour,roughness:.65}),glass=new Q.MeshStandardMaterial({color:0x234942,roughness:.28,metalness:.35});
 const add=(geo,mat,x,y,z)=>{const m=new Q.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;g.add(m);return m;};add(pgHullGeometry(),body,0,0,0).name='Rounded hover hull';
 const canopy=add(new Q.SphereGeometry(1,16,8,0,Math.PI*2,0,Math.PI/2),glass,0,.88,-.3);canopy.scale.set(.82,.67,1.16);
 const belt=add(new Q.TorusGeometry(1,.045,4,32),trim,0,.66,0);belt.rotation.x=Math.PI/2;belt.scale.set(1.12,2.05,1);
 for(const x of [-.87,.87]){const pod=add(new Q.SphereGeometry(1,10,6),trim,x,.30,-.3);pod.scale.set(.25,.18,1.45);const lamp=add(new Q.SphereGeometry(1,10,6),new Q.MeshBasicMaterial({color:0xffefd0}),x*.76,.69,1.94);lamp.scale.set(.26,.12,.1);lamp.name='Headlight lens';}
 const glow=add(new Q.PlaneGeometry(1.5,2.5),new Q.MeshBasicMaterial({color:s.trailColour,side:Q.DoubleSide}),0,.18,0);glow.rotation.x=-Math.PI/2;
 pgUprightPhoto(g,entry,s);
 g.userData.physicalFootprint='original-v02';return g;
}
function pgTerrainChunk(plan,cx,cz,step=6,span=192){
 const Q=globalThis.THREE,n=span/step,v=[],uv=[],indices=[],x0=cx*span,z0=cz*span;
 for(let z=0;z<=n;z++)for(let x=0;x<=n;x++){const X=x0+x*step,Z=z0+z*step;v.push(X,pgGround(plan,X,Z),Z);uv.push(X/80,Z/80);if(x<n&&z<n){const a=z*(n+1)+x;if(!plan.journey||!pgJourneyGroundHole(plan.settings,X+step*.5,Z+step*.5))indices.push(a,a+n+1,a+1,a+1,a+n+1,a+n+2);}}
 // A narrow downward skirt hides height differences where distant terrain LODs meet.
 if(span>192&&!plan.racer){const boundary=[];for(let x=0;x<n;x++)boundary.push(x);for(let z=0;z<n;z++)boundary.push(z*(n+1)+n);for(let x=n;x>0;x--)boundary.push(n*(n+1)+x);for(let z=n;z>0;z--)boundary.push(z*(n+1));for(let i=0;i<boundary.length;i++){const a=boundary[i],b=boundary[(i+1)%boundary.length],start=v.length/3;for(const [k,down]of [[a,0],[b,0],[a,90],[b,90]]){v.push(v[k*3],v[k*3+1]-down,v[k*3+2]);uv.push(uv[k*2],uv[k*2+1]);}indices.push(start,start+2,start+1,start+1,start+2,start+3);}}
 const geo=new Q.BufferGeometry();geo.setAttribute('position',new Q.Float32BufferAttribute(v,3));geo.setAttribute('uv',new Q.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();const normals=geo.attributes.normal;for(let i=0;i<v.length/3;i++){const X=v[i*3],Z=v[i*3+2],dx=(pgGround(plan,X+3,Z)-pgGround(plan,X-3,Z))/6,dz=(pgGround(plan,X,Z+3)-pgGround(plan,X,Z-3))/6,d=Math.hypot(dx,1,dz);normals.setXYZ(i,-dx/d,1/d,-dz/d);}return geo;
}

// Independent physical displays share a single bounded 2D atlas.
const PG_DASHBOARD_LAYOUTS={
 retro:[[-.62,-.54,.40,.256],[-.25,-.59,.25,.16],[.05,-.59,.25,.16],[.40,-.54,.36,.23]],
 gt:[[-.56,-.56,.32,.205],[-.20,-.53,.28,.18],[.13,-.53,.28,.18],[.50,-.56,.32,.205]],
 electronic:[[-.59,-.54,.34,.218],[-.20,-.54,.34,.218],[.19,-.54,.34,.218],[.58,-.54,.34,.218]],
 minimal:[[-.51,-.59,.30,.192],[-.17,-.59,.26,.166],[.15,-.59,.26,.166],[.49,-.59,.30,.192]]
};
function pgDashboardAtlas(d){
 const c=d.context,r=d.readings,s=d.settings,fg=s.instrumentColour||'#a6d8bd',accent=s.instrumentAccent||'#e9ba68';
 c.fillStyle='#07171b';c.fillRect(0,0,1600,256);c.textAlign='left';
 const names=['SPEED','ACCELERATION','BANK','JOURNEY'],values=[String(Math.round(r.mph)).padStart(3,'0'),(r.acceleration>=0?'+':'')+r.acceleration.toFixed(1),(r.bank*180/Math.PI).toFixed(0)+'°',String(Math.round(r.score||0))];
 for(let k=0;k<4;k++){
  const x=k*400;c.strokeStyle=fg;c.lineWidth=2;c.strokeRect(x+8,8,384,240);c.font='21px monospace';c.fillStyle=fg;c.fillText(names[k],x+24,39);c.font=k===3?'bold 60px monospace':'bold 84px monospace';c.fillText(values[k],x+24,137);c.font='20px monospace';c.fillText(['MPH','METRES / SEC²','LEFT  /  RIGHT','POINTS'][k],x+24,170);
  const v=k===0?Math.min(1,r.mph/230):k===1?Math.max(0,Math.min(1,.5+r.acceleration/24)):k===2?Math.max(0,Math.min(1,.5+r.bank/.7)):r.progress;
  for(let j=0;j<28;j++){c.fillStyle=j/28<(v||0)?accent:'#23413d';c.fillRect(x+24+j*12.6,195+(k===0?(27-j)*.55:0),8,8);}
  if(k===3){c.fillStyle=fg;c.font='18px monospace';c.fillText((r.distance/1000).toFixed(2)+' KM   '+Math.round(r.progress*100)+'%'+(r.endless?' / SECTOR':''),x+24,238);}
 }
 d.texture.needsUpdate=true;
}
function pgDashboardScreens(d,add,box,trim,dark){
 const Q=globalThis.THREE,layout=PG_DASHBOARD_LAYOUTS[d.settings.dashboardLayout]||PG_DASHBOARD_LAYOUTS.retro;d.displays=[];d.displayFrames=[];
 for(let k=0;k<4;k++){
  const [x,y,w,h]=layout[k],geometry=new Q.PlaneGeometry(w,h),uv=geometry.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setX(i,(uv.getX(i)+k)/4);uv.needsUpdate=true;
  const frame=box(d.root,w+.027,h+.027,.035,k%2?dark:trim,x,y,-1.48),face=add(d.root,geometry,new Q.MeshBasicMaterial({map:d.texture,color:new Q.Color().setScalar(d.settings.instrumentBrightness??1)}),x,y,-1.455);
  face.name=['Speed display','Acceleration display','Bank display','Score and progress display'][k];face.userData.layout={x,y,w,h};frame.userData.layout={x,y,w:w+.027,h:h+.027};d.displays.push(face);d.displayFrames.push(frame);
 }
 d.instruments=d.displays[0];
}


function pgInstruments(car){return{mph:Math.abs(car.speed)*2.2369362921,height:Math.max(0,car.hoverLevel??1.1)};}
function pgAccessoryMotion(state,car,dt){
 const previousVy=state.verticalSpeed??car.vy??0;advanceAccessorySway(state,car,dt);const acceleration=Math.max(-30,Math.min(30,((car.vy||0)-previousVy)/Math.max(.001,dt)));state.verticalSpeed=car.vy||0;
 state.bobVelocity=(state.bobVelocity||0)+(-acceleration*.002-(state.bob||0)*45-(state.bobVelocity||0)*9)*Math.min(.05,dt);state.bob=Math.max(-.025,Math.min(.025,(state.bob||0)+state.bobVelocity*Math.min(.05,dt)));return state;
}
function pgTreeGeometry(){
 const Q=globalThis.THREE,shape=new Q.Shape(),points=[[0,.105],[-.03,.063],[-.015,.063],[-.047,.022],[-.027,.022],[-.066,-.025],[-.042,-.025],[-.082,-.07],[-.013,-.07],[-.013,-.096],[.013,-.096],[.013,-.07],[.082,-.07],[.042,-.025],[.066,-.025],[.027,.022],[.047,.022],[.015,.063],[.03,.063]];
 points.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y));shape.closePath();return new Q.ExtrudeGeometry(shape,{depth:.004,bevelEnabled:true,bevelSegments:1,steps:1,bevelSize:.0015,bevelThickness:.001});
}
function pgRoundedMirrorGeometry(w,h,depth=0){const Q=globalThis.THREE,r=h*.28,shape=new Q.Shape(),x=-w/2,y=-h/2;shape.moveTo(x+r,y);shape.lineTo(x+w-r,y);shape.quadraticCurveTo(x+w,y,x+w,y+r);shape.lineTo(x+w,y+h-r);shape.quadraticCurveTo(x+w,y+h,x+w-r,y+h);shape.lineTo(x+r,y+h);shape.quadraticCurveTo(x,y+h,x,y+h-r);shape.lineTo(x,y+r);shape.quadraticCurveTo(x,y,x+r,y);const g=depth?new Q.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSize:.002,bevelThickness:.002,bevelSegments:3,curveSegments:12}).translate(0,0,-depth/2):new Q.ShapeGeometry(shape,12);const pos=g.attributes.position,uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,pos.getX(i)/w+.5,pos.getY(i)/h+.5);g.computeVertexNormals();return g;}
class PGDashboard{
 constructor(){const Q=globalThis.THREE;this.scene=new Q.Scene();this.camera=new Q.PerspectiveCamera(52,1,.02,8);this.scene.add(new Q.HemisphereLight(0xffffff,0x233e39,1.8));this.canvas=document.createElement('canvas');this.canvas.width=768;this.canvas.height=256;this.context=this.canvas.getContext('2d');this.texture=new Q.CanvasTexture(this.canvas);this.texture.encoding=Q.sRGBEncoding;this.sway={};this.clock=1;this.hanging=[];this.mirrorTarget=new Q.WebGLRenderTarget(256,64,{generateMipmaps:false});this.mirrorTarget.texture.name="Rear-view mirror";this.mirrorTarget.texture.repeat.x=-1;this.mirrorTarget.texture.offset.x=1;this.rearCamera=new Q.PerspectiveCamera(65,4,.3,240);this.mirrorElapsed=1;}
 sync(s,entry,keep=new Set()){
  this.settings=s;const signature=JSON.stringify([s.environmentMode,s.dashboardLayout,s.instrumentColour,s.instrumentAccent,s.instrumentBrightness,s.wheelVisible,s.dashboardScale,s.dashboardHeight,s.mirror,s.mirrorSize,s.mirrorX,s.mirrorY,s.diceColour,s.diceSize,s.diceX,s.diceY,s.freshenerSize,s.freshenerX,s.freshenerY,s.dashboardPhotoX,s.dashboardPhotoY,s.dashboardColour,s.dashboardPhoto,s.dashboardPhotoEnabled,s.dashboardPhotoSize,s.frameColour,s.freshener,s.freshenerColour,s.dice,entry?.key]);if(signature===this.signature)return;this.signature=signature;this.keep=keep;
  disposeGroups([this.root],new Set([...keep,this.texture,this.mirrorTarget.texture]));const Q=globalThis.THREE;this.root=new Q.Group();this.scene.add(this.root);this.hanging=[];this.photoParts=[];this.racing=s.environmentMode==='racer-course';this.canvas.width=this.racing?1600:768;this.clock=1;this.displays=[];this.displayFrames=[];
  const mat=c=>new Q.MeshStandardMaterial({color:c,roughness:.7}),panel=mat(s.dashboardColour),trim=mat('#c2c7b4'),dark=mat('#122a27'),cream=mat(s.diceColour);
  const add=(parent,geo,m,x=0,y=0,z=0)=>{const mesh=new Q.Mesh(geo,m);mesh.position.set(x,y,z);parent.add(mesh);return mesh;},box=(parent,w,h,d,m,x,y,z)=>add(parent,new Q.BoxGeometry(w,h,d),m,x,y,z);
  this.shell=new Q.Group();this.root.add(this.shell);const shape=this.racing?(s.dashboardLayout||'retro'):'explore';this.root.name='Dashboard '+shape;
  if(shape==='gt'||shape==='explore'){const shell=add(this.shell,new Q.SphereGeometry(1,32,12),panel,0,shape==='gt'?-.98:-1.12,-1.65);shell.scale.set(2.25,shape==='gt'?.43:.67,.56);const lip=add(this.shell,new Q.TorusGeometry(1,.018,6,64),trim,0,-.73,-1.7);lip.scale.set(1.7,.3,1);}
  else if(shape==='retro'){box(this.shell,3.4,.34,.65,panel,0,-.83,-1.66);box(this.shell,3.4,.025,.70,trim,0,-.65,-1.66);for(const x of [-.62,.4])box(this.shell,.48,.30,.18,panel,x,-.55,-1.57);}
  else if(shape==='electronic'){box(this.shell,3.3,.21,.58,panel,0,-.88,-1.68);for(const x of [-.59,-.2,.19,.58]){const pod=box(this.shell,.385,.28,.23,panel,x,-.54,-1.59);pod.rotation.x=-.12;}box(this.shell,1.58,.027,.03,trim,0,-.71,-1.43);}
  else{box(this.shell,3.2,.095,.43,panel,0,-.78,-1.67);for(const x of [-.51,-.17,.15,.49])box(this.shell,.018,.17,.025,trim,x,-.73,-1.5);}
  if(this.racing){panel.roughness=.38;panel.metalness=.18;}
  for(const x of [-1,1]){const pillar=box(this.root,.065,2.3,.08,panel,x*1.42,.13,-1.9);pillar.rotation.z=-x*.11;}
  box(this.root,3.3,.12,.13,panel,0,1.04,-1.9);
  this.wheel=new Q.Group();this.wheel.position.set(-.55,-.72,-1.08);this.root.add(this.wheel);const rim=add(this.wheel,new Q.TorusGeometry(.25,.028,8,32),dark);rim.scale.y=.78;box(this.wheel,.43,.035,.035,trim,0,0,0);box(this.wheel,.035,.18,.035,trim,0,-.08,0);add(this.wheel,new Q.CircleGeometry(.065,20),panel,0,0,.02);
  this.wheel.visible=!this.racing||s.wheelVisible!==false;if(this.racing)pgDashboardScreens(this,add,box,trim,dark);else{this.instruments=add(this.root,new Q.PlaneGeometry(.86,.287),new Q.MeshBasicMaterial({map:this.texture}),-.43,-.52,-1.45);this.instruments.name='Live MPH and hover-level instruments';}
  if(!this.racing)for(const x of [.32,.42,.52,.62])box(this.root,.055,.025,.025,trim,x,-.58,-1.25);
  for(const x of [-.93,.92])for(let i=0;i<6;i++)box(this.root,.14,.008,.015,dark,x,-.5+i*.022,-1.48);
  if(s.dashboardPhotoEnabled&&entry){const ratio=entry.photo.w/entry.photo.h,w=.24*s.dashboardPhotoSize*Math.min(1,ratio),h=.24*s.dashboardPhotoSize*Math.min(1,1/ratio),frame=box(this.root,w+.025,h+.025,.025,mat(s.frameColour),.63,-.47-h*.03,-1.43);frame.name='Dashboard photograph frame';const face=add(this.root,new Q.PlaneGeometry(w,h),new Q.MeshBasicMaterial({map:entry.texture}),.63,frame.position.y,-1.412);face.name='Dashboard photograph';this.photoParts=[frame,face];for(const part of this.photoParts)part.position.set(s.dashboardPhotoX,s.dashboardPhotoY,part.position.z);}
  const hang=(x,y,length,size)=>{const pivot=new Q.Group();pivot.position.set(x,y,-1.36);pivot.userData.anchor={x,y};this.root.add(pivot);box(pivot,.002,length,.002,dark,0,-length/2,0);const item=new Q.Group();item.position.y=-length;pivot.add(item);item.scale.setScalar(size);this.hanging.push(pivot);return item;};
  if(s.freshener){const item=hang(s.freshenerX,s.freshenerY,.31,s.freshenerSize);add(item,pgTreeGeometry(),new Q.MeshStandardMaterial({color:s.freshenerColour,roughness:1,side:Q.DoubleSide}));}
  if(s.dice){const item=hang(s.diceX,s.diceY,.28,s.diceSize);for(const offset of [-.045,.045]){
   const die=new Q.Group();die.position.set(offset,offset*.8,0);die.rotation.set(.2,offset*3,.14);item.add(die);const geometry=new Q.BoxGeometry(.067,.067,.067,4,4,4),pos=geometry.attributes.position;
   for(let i=0;i<pos.count;i++){const v=new Q.Vector3().fromBufferAttribute(pos,i),c=v.clone().clampScalar(-.025,.025);v.sub(c).normalize().multiplyScalar(.0085).add(c);pos.setXYZ(i,v.x,v.y,v.z);}geometry.computeVertexNormals();add(die,geometry,cream);
   for(let side=0;side<6;side++){const face=new Q.Group();if(side<2){face.position.z=side?-.034:.034;face.rotation.y=side?Math.PI:0;}else if(side<4){face.position.x=side===2?.034:-.034;face.rotation.y=side===2?Math.PI/2:-Math.PI/2;}else{face.position.y=side===4?.034:-.034;face.rotation.x=side===4?-Math.PI/2:Math.PI/2;}die.add(face);const pips=[[[0,0]],[[-1,-1],[1,1]],[[-1,-1],[0,0],[1,1]],[[-1,-1],[-1,1],[1,-1],[1,1]],[[-1,-1],[-1,1],[0,0],[1,-1],[1,1]],[[-1,-1],[-1,0],[-1,1],[1,-1],[1,0],[1,1]]][side];for(const [x,y]of pips)add(face,new Q.CircleGeometry(.0046,8),dark,x*.016,y*.016,0);}
   const hairs=[];for(let i=0;i<144;i++){const axis=i%3,side=i%2?1:-1,a=Math.sin(i*127.1)*.031,b=Math.sin(i*73.7)*.031,p=[a,b,side*.034];if(axis===0)p.reverse();if(axis===1)[p[1],p[2]]=[p[2],p[1]];const q=p.slice();q[axis]+=side*(.002+Math.abs(Math.sin(i))* .003);hairs.push(...p,...q);}const fur=new Q.BufferGeometry();fur.setAttribute('position',new Q.Float32BufferAttribute(hairs,3));die.add(new Q.LineSegments(fur,new Q.LineBasicMaterial({color:s.diceColour,transparent:true,opacity:.65})));
  }}
  if(s.mirror){this.mirrorMesh=add(this.root,this.racing?pgRoundedMirrorGeometry(.44,.11):new Q.PlaneGeometry(.44,.11),new Q.MeshBasicMaterial({map:this.mirrorTarget.texture}),s.mirrorX,s.mirrorY,-1.6);this.mirrorMesh.scale.setScalar(s.mirrorSize);this.mirrorMesh.name='Functional rear-view mirror';this.mirrorFrame=this.racing?add(this.root,pgRoundedMirrorGeometry(.47,.14,.025),dark,s.mirrorX,s.mirrorY,-1.62):box(this.root,.47,.14,.025,dark,s.mirrorX,s.mirrorY,-1.62);this.mirrorFrame.scale.setScalar(s.mirrorSize);}else this.mirrorMesh=this.mirrorFrame=null;

 }
 update(car,dt,paused=false,stats={}){
  if(!this.root)return;
  if(!paused)pgAccessoryMotion(this.sway,car,dt);for(const h of this.hanging){h.rotation.set(this.sway.x||0,0,this.sway.z||0);h.position.y=h.userData.anchor.y+(this.sway.bob||0);}if(this.wheel)this.wheel.rotation.z=(car.steer||0)*.4;
  this.readings=pgInstruments(car);const acceleration=paused?0:((car.speed||0)-(this.previousSpeed??car.speed))/Math.max(.001,dt);this.previousSpeed=car.speed;this.acceleration=(this.acceleration||0)+(acceleration-(this.acceleration||0))*(1-Math.exp(-dt*7));this.readings.acceleration=this.acceleration;this.readings.bank=car.roll||0;this.readings.score=stats.score||0;this.readings.distance=Math.max(0,car.z||0);this.readings.endless=!!stats.endless;this.readings.progress=stats.endless?(Math.max(0,car.z||0)%320)/320:Math.min(1,Math.max(0,car.z||0)/(stats.finish||5120));
  this.clock+=dt;if(this.clock<.05)return;this.clock=0;const c=this.context;
  if(this.racing){pgDashboardAtlas(this);
  }else{
   c.fillStyle='#152c29';c.fillRect(0,0,768,256);c.strokeStyle='#9eae9b';c.lineWidth=3;c.strokeRect(10,10,748,236);c.fillStyle='#e9ddbc';c.textAlign='center';c.font='22px monospace';c.fillText('THUMBDRIVE / HOVER DIVISION',384,42);c.font='bold 86px monospace';c.fillText(String(Math.round(this.readings.mph)).padStart(3,'0'),220,145);c.font='54px monospace';c.fillText(this.readings.height.toFixed(1),580,140);c.font='23px monospace';c.fillText('MPH',220,190);c.fillText('METRES ABOVE SURFACE',575,188);c.fillStyle='#516e61';c.fillRect(80,218,608,8);c.fillStyle='#e7c970';c.fillRect(80,218,608*Math.min(1,this.readings.height/40),8);
  }this.texture.needsUpdate=true;
 }
 layout(aspect){
  if(!this.root)return;
  const s=this.settings,portrait=this.racing&&aspect<.8,factor=portrait?Math.max(.42,Math.min(.72,aspect*1.32)):1;this.root.scale.setScalar(s.dashboardScale??1);this.root.position.y=s.dashboardHeight||0;
  if(!this.racing){this.root.scale.x*=Math.min(1,aspect/1.4);return;}
  this.shell.scale.set(portrait?.35:1,portrait?.8:1,1);this.shell.position.y=portrait?(s.dashboardLayout==='gt'?-.27:-.18):s.dashboardLayout==='gt'?-.16:s.dashboardLayout==='retro'?-.045:0;
  const mobileRows=[[-.205,-.48],[.205,-.62],[-.205,-.62],[.205,-.48]];
  for(const list of [this.displays,this.displayFrames])for(let i=0;i<list.length;i++){
   const part=list[i],p=part.userData.layout;if(portrait){const [x,y]=mobileRows[i];part.position.set(x*factor,y,-1.455-(list===this.displayFrames?.025:0));const width=i===0||i===3?.36:.32;part.scale.set(width/p.w*factor,(width/1.5625)/p.h*factor,1);}else{part.position.set(p.x,p.y,list===this.displayFrames?-1.48:-1.455);part.scale.setScalar(1);}
  }
  this.wheel.position.set(portrait?-.32:-.85,portrait?-.59:-.64,portrait?-1.25:-1.07);this.wheel.scale.setScalar(portrait?.6:1);

  for(const part of this.photoParts){part.scale.setScalar(factor*(portrait?.7:1));part.position.x=s.dashboardPhotoX*factor*(portrait?.6:1)+(portrait?0:.4);part.position.y=s.dashboardPhotoY+(portrait?.12:0);}
  for(const h of this.hanging)h.position.x=h.userData.anchor.x*factor*(portrait?.75:1);
  for(const m of [this.mirrorMesh,this.mirrorFrame])if(m){m.scale.setScalar(s.mirrorSize*factor);m.position.x=s.mirrorX*factor;}
  const fitKey=this.signature+':'+aspect;if(this.fitKey!==fitKey){this.root.position.z=0;this.root.updateMatrixWorld(true);const Q=globalThis.THREE,bounds=new Q.Box3(),objects=[this.shell,this.wheel,...this.displays,...this.photoParts,...this.hanging,this.mirrorFrame].filter(o=>o&&o.visible);for(const o of objects)bounds.union(new Q.Box3().setFromObject(o));const tan=Math.tan(this.camera.fov*Math.PI/360)*.94;let distance=0;for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z])distance=Math.max(distance,Math.abs(x)/(tan*aspect)+z,Math.abs(y)/tan+z);this.fitDistance=Math.max(0,distance);this.fitKey=fitKey;}this.root.position.z=-this.fitDistance;

 }
 renderMirror(renderer,world,car,sky,dt,mobile=false){
  this.mirrorElapsed+=dt;if(!this.root||!this.settings?.mirror||this.mirrorElapsed<(mobile?1/12:1/20))return;this.mirrorElapsed=0;const camera=this.rearCamera;camera.position.set(car.x,car.y+1.5,car.z);camera.up.set(0,1,0);camera.lookAt(car.x-Math.sin(car.heading)*30,car.y+1.5-Math.sin(car.pitch)*30,car.z-Math.cos(car.heading)*30);camera.updateMatrixWorld();
  const target=renderer.getRenderTarget(),auto=renderer.autoClear,shadow=renderer.shadowMap.autoUpdate,xr=renderer.xr.enabled,skyPosition=sky?.mesh.position.clone(),skyScale=sky?.mesh.scale.clone();
  try{renderer.xr.enabled=false;renderer.shadowMap.autoUpdate=false;renderer.autoClear=true;renderer.setRenderTarget(this.mirrorTarget);if(sky)sky.update(camera);renderer.render(world,camera);this.mirrorCaptures=(this.mirrorCaptures||0)+1;}finally{renderer.setRenderTarget(target);renderer.autoClear=auto;renderer.shadowMap.autoUpdate=shadow;renderer.xr.enabled=xr;if(skyPosition){sky.mesh.position.copy(skyPosition);sky.mesh.scale.copy(skyScale);}}
 }
 render(renderer,aspect){if(!this.root)return;this.camera.aspect=aspect;this.camera.updateProjectionMatrix();this.layout(aspect);const auto=renderer.autoClear;try{renderer.autoClear=false;renderer.clearDepth();renderer.render(this.scene,this.camera);}finally{renderer.autoClear=auto;}}
 resources(){return new Set([this.texture,this.mirrorTarget.texture]);}

 clear(keep=this.keep||new Set()){disposeGroups([this.root],new Set([...keep,this.texture,this.mirrorTarget.texture]));this.root=null;this.signature=null;}
 dispose(){this.clear();this.texture.dispose();this.mirrorTarget.texture.dispose();this.mirrorTarget.dispose();}
}

// Shared ground-only shader uniforms: none of these affect photographic structures or vehicles.
const PG_GROUND_MODES=['solid','grain','grid','tonal','contour','photo','striped','reflective','synthetic'];
function pgGroundUniforms(s){return{pgRug:{value:0},pgGroundMode:{value:PG_GROUND_MODES.indexOf(s.groundTreatment)},pgTextureScale:{value:s.textureScale},pgTextureIntensity:{value:s.textureIntensity},pgTerrainContrast:{value:s.terrainContrast},pgGridSpacing:{value:s.gridSpacing},pgGroundVariation:{value:s.groundVariation}};}
function pgGroundMaterial(s,texture){
 const Q=globalThis.THREE,material=pgMaterial(texture,s,{color:texture?0xffffff:s.groundColour,flatShading:false,side:Q.FrontSide,emissiveIntensity:0}),uniforms=pgGroundUniforms(s);material.userData.groundUniforms=uniforms;material.extensions={derivatives:true};
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms);shader.vertexShader='varying vec3 pgLandscapePosition;\nvarying vec3 pgLandscapeNormal;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npgLandscapePosition=(modelMatrix * vec4(position,1.0)).xyz;\npgLandscapeNormal=normalize(mat3(modelMatrix)*normal);');
  shader.fragmentShader=`varying vec3 pgLandscapePosition;varying vec3 pgLandscapeNormal;
 uniform float pgRug,pgGroundMode,pgTextureScale,pgTextureIntensity,pgTerrainContrast,pgGridSpacing,pgGroundVariation;
 float pgHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 `+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#ifdef USE_MAP
 vec4 pgGroundTexel=texture2D(map,pgLandscapePosition.xz/max(1.0,pgTextureScale));pgGroundTexel=mapTexelToLinear(pgGroundTexel);diffuseColor.rgb=mix(diffuseColor.rgb,pgGroundTexel.rgb,clamp(pgTextureIntensity,0.0,1.0));
 #endif
 vec2 pgP=pgLandscapePosition.xz/max(1.0,pgTextureScale);float pgMark=0.0;
 if(pgGroundMode>0.5&&pgGroundMode<1.5)pgMark=(pgHash(floor(pgP*80.0))-.5)*.34;
 if(pgGroundMode>1.5&&pgGroundMode<2.5){vec2 p=pgLandscapePosition.xz/max(1.0,pgGridSpacing);vec2 edges=abs(fract(p-.5)-.5)/max(fwidth(p),vec2(.001));float line=1.0-min(min(edges.x,edges.y),1.0);float fade=1.0-smoothstep(.15,.6,max(fwidth(p.x),fwidth(p.y)));pgMark=-line*.32*fade;}
 if(pgGroundMode>2.5&&pgGroundMode<3.5){vec2 cell=floor(pgP);float triangle=step(1.0,fract(pgP.x)+fract(pgP.y));pgMark=(pgHash(cell+triangle*.37)-.5)*.55;}
 if(pgGroundMode>3.5&&pgGroundMode<4.5){float p=pgLandscapePosition.y/max(1.0,pgTextureScale*.12);float edge=abs(fract(p-.5)-.5)/max(fwidth(p),.008);pgMark=-(1.0-min(edge,1.0))*.38*smoothstep(.001,.02,fwidth(p));}
 if(pgGroundMode>5.5&&pgGroundMode<6.5){float stripes=sin(pgLandscapePosition.z/max(1.,pgTextureScale)*12.);pgMark=stripes*.24;}
 if(pgGroundMode>6.5&&pgGroundMode<7.5)pgMark=-.3;
 if(pgGroundMode>7.5)pgMark=sin(pgLandscapePosition.x*.09+pgLandscapePosition.z*.055)*.18;
 float pgTone=(pgHash(floor(pgP*.6))-.5)*pgGroundVariation*.35;
 float pgSlope=dot(normalize(pgLandscapeNormal),normalize(vec3(-.45,1.0,.32)))-.7;
 diffuseColor.rgb*=max(.18,1.0+pgMark*pgTextureIntensity+pgTone+pgSlope*pgTerrainContrast);
 // Original procedural rug: nested diamonds, stepped borders and small rosettes.
 vec2 rug=fract(pgLandscapePosition.xz/vec2(90.,150.)),rp=abs(rug-.5);float diamond=rp.x*1.7+rp.y;vec3 rugColour=mix(vec3(.26,.035,.065),vec3(.025,.085,.14),step(.23,diamond));float border=step(.40,max(rp.x,rp.y));rugColour=mix(rugColour,vec3(.64,.42,.16),border*.8);float embroidery=1.-step(.035,abs(fract(diamond*9.)-.5));vec2 cell=fract(rug*vec2(13.,19.))-.5;float rosette=1.-step(.12,abs(cell.x)+abs(cell.y));rugColour=mix(rugColour,vec3(.78,.69,.47),max(embroidery*.8,rosette*.75));diffuseColor.rgb=mix(diffuseColor.rgb,rugColour,pgRug);

 `);
 };material.customProgramCacheKey=()=> 'playground-ground-v02-1';return material;
}
function pgUpdateGround(material,s,texture){const oldMap=material.map;material.map=texture||null;if(Boolean(oldMap)!==Boolean(material.map))material.needsUpdate=true;material.color.set(texture?0xffffff:s.groundColour);const fresh=pgGroundUniforms(s);for(const key of Object.keys(fresh))material.userData.groundUniforms[key].value=fresh[key].value;}
function pgShadowMaterial(material,uniform){
 if(!material.isMeshStandardMaterial||material.userData.pgShadow)return;material.userData.pgShadow=true;const previous=material.onBeforeCompile,cache=material.customProgramCacheKey.bind(material);const signature=cache();
 material.onBeforeCompile=shader=>{previous.call(material,shader);shader.uniforms.pgShadowStrength=uniform;shader.fragmentShader=shader.fragmentShader.replace('#include <shadowmap_pars_fragment>','uniform float pgShadowStrength;\n'+THREE.ShaderChunk.shadowmap_pars_fragment.replace(/return shadow;/g,'return mix(1.0, shadow, pgShadowStrength);'));};material.customProgramCacheKey=()=>signature+'-pg-shadow-v02';material.needsUpdate=true;
}
class PGSky{
 constructor(){const Q=globalThis.THREE;this.uniforms={deep:{value:0},spatial:{value:0},haze:{value:.5},horizon:{value:new Q.Color()},clouds:{value:.3},brightness:{value:1},top:{value:new Q.Color()},middle:{value:new Q.Color()},bottom:{value:new Q.Color()},balance:{value:.5},direction:{value:0},three:{value:0},photoMode:{value:0},picture:{value:null}};this.material=new Q.ShaderMaterial({side:Q.BackSide,depthWrite:false,uniforms:this.uniforms,vertexShader:'varying vec3 pgSkyDirection;varying vec2 pgSkyUV;void main(){pgSkyDirection=position;pgSkyUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',fragmentShader:`varying vec3 pgSkyDirection;varying vec2 pgSkyUV;uniform vec3 top,middle,bottom;uniform float deep,balance,direction,three,photoMode,spatial,haze,clouds,brightness;uniform vec3 horizon;uniform sampler2D picture;void main(){vec3 n=normalize(pgSkyDirection);float t=clamp((n.y*cos(direction)+n.x*sin(direction))*.5+.5,0.0,1.0);t=clamp(t+(.5-balance)*.9,0.0,1.0);vec3 colour=mix(bottom,top,t);if(three>.5)colour=t<.5?mix(bottom,middle,t*2.0):mix(middle,top,(t-.5)*2.0);if(spatial>.5){float glow=exp(-abs(n.y)*11.)*haze;colour=mix(colour,horizon,glow*.65);float sun=pow(max(0.,dot(n,normalize(vec3(-.45,.27,.72)))),80.);colour+=horizon*sun*.35;vec2 p=n.xz/max(.25,n.y+.45);float layer=sin(p.x*5.+sin(p.y*3.))*sin(p.y*4.+p.x*.5);float soft=smoothstep(.08,.7,layer)*smoothstep(-.05,.25,n.y)*clouds;colour=mix(colour,horizon,soft*.19);colour*=brightness;}if(photoMode>.5){vec3 tex=texture2D(picture,pgSkyUV).rgb;colour=pow(tex,vec3(2.2));}vec2 starGrid=vec2(atan(n.x,n.z)/6.2831853+.5,acos(clamp(n.y,-1.,1.))/3.14159265)*vec2(520.,260.);vec2 starCell=floor(starGrid),starLocal=fract(starGrid)-.5;float starHash=fract(sin(dot(starCell,vec2(127.1,311.7)))*43758.5453);float star=step(.9978,starHash)*(1.-smoothstep(.015,.075,length(starLocal)));colour=mix(colour,vec3(.001,.0015,.003)+vec3(.65,.72,.8)*star,deep);gl_FragColor=vec4(colour,1.0);#include <encodings_fragment>\n}`.replace(';#include',';\n#include')});this.mesh=new Q.Mesh(new Q.SphereGeometry(1,32,16),this.material);this.mesh.frustumCulled=false;this.mesh.renderOrder=-100;}
 sync(s,texture){this.uniforms.spatial.value=s.environmentMode==='racer-course'?1:0;this.uniforms.haze.value=s.hazeIntensity??.55;this.uniforms.horizon.value.set(s.horizonColour||'#e8dfbd');this.uniforms.clouds.value=s.cloudAmount??.3;this.uniforms.brightness.value=s.atmosphereBrightness??1;const presets={day:['#a7cfd5','#d9e1cb','#d4d6b2'],sunset:['#505878','#d9997e','#e2c7a2'],night:['#090e23','#29344b','#354840']};let colours=presets[s.nightMode?'night':s.skyMode]||[s.skyTop,s.skyMiddle,s.skyBottom];if(s.skyMode==='solid'&&!s.nightMode)colours=[s.skyColour,s.skyColour,s.skyColour];['top','middle','bottom'].forEach((k,i)=>this.uniforms[k].value.set(colours[i]));this.uniforms.balance.value=s.skyBalance;this.uniforms.direction.value=s.skyDirection*Math.PI/180;this.uniforms.three.value=s.skyMode==='gradient3'||!!presets[s.skyMode]||s.nightMode?1:0;this.uniforms.photoMode.value=s.skyMode==='photo'&&texture?1:0;this.uniforms.picture.value=texture||null;this.material.userData.photo=texture||null;this.mesh.visible=s.skyMode!=='solid'||s.nightMode||s.environmentMode==='racer-course';}
 update(camera){this.mesh.position.copy(camera.position);this.mesh.scale.setScalar(camera.far*.9);}
 dispose(){this.mesh.geometry.dispose();this.material.dispose();this.mesh.parent?.remove(this.mesh);}
}
function pgCandidates(plan,position,distance){
 if(!plan.renderBins){plan.renderBins=new Map();for(const o of [...plan.objects,...plan.decorations]){const key=Math.floor(o.x/192)+':'+Math.floor(o.z/192);if(!plan.renderBins.has(key))plan.renderBins.set(key,[]);plan.renderBins.get(key).push(o);}}
 const out=[];for(let x=Math.floor((position.x-distance)/192);x<=Math.floor((position.x+distance)/192);x++)for(let z=Math.floor((position.z-distance)/192);z<=Math.floor((position.z+distance)/192);z++)for(const o of plan.renderBins.get(x+':'+z)||[]){const d=Math.hypot(o.x-position.x,o.z-position.z,plan.explore?o.y+o.h/2-position.y:0);if(d<=distance)out.push({o,d});}return out.sort((a,b)=>a.d-b.d);
}
function pgDisposeInstances(group){group?.traverse(o=>{if(o.isInstancedMesh)o.dispose();});}
function pgInfill(objects,entries,s){const Q=globalThis.THREE,group=new Q.Group(),byPhoto=new Map();for(const o of objects){const entry=entries.get(o.photoId);if(!entry)continue;if(!byPhoto.has(o.photoId))byPhoto.set(o.photoId,[]);byPhoto.get(o.photoId).push(o);}for(const [id,list]of byPhoto){const material=pgMaterial(entries.get(id).texture,s),mesh=new Q.InstancedMesh(new Q.BoxGeometry(1,1,1),material,list.length),dummy=new Q.Object3D();for(let i=0;i<list.length;i++){const o=list[i];dummy.position.set(o.x,o.y+o.h/2,o.z);dummy.rotation.y=o.rotation;dummy.scale.set(o.w,o.h,o.depth);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);}pgPhotographicMaterial(material,s);mesh.instanceMatrix.needsUpdate=true;mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;group.add(mesh);}return group;}


function pgExploreGeometry(o){
 const g=pgExtrusionGeometry(o.taper);if(o.surface==='intact'){g.clearGroups();g.addGroup(0,12,0);g.addGroup(12,24,1);return g;}
 g.clearGroups();g.addGroup(0,36,0);
 // Real slab tops, undersides and ends all participate in the photographic skin.
 if(o.surface!=='smear')for(let i=0;i<g.attributes.uv.count;i++){const j=i%4;g.attributes.uv.setXY(i,[0,1,1,0][j],[0,0,1,1][j]);}
 return g;
}
function pgExploreMaterials(texture,s,o){
 if(o.surface==='intact')return pgRacerPhotoMaterials(texture,s,o);
 const m=new THREE.MeshStandardMaterial({map:texture,emissiveMap:texture,emissive:0xffffff,emissiveIntensity:s.illumination,roughness:1,side:THREE.DoubleSide});
 pgPhotographicMaterial(m,s,'smear');const previous=m.onBeforeCompile;
 m.onBeforeCompile=shader=>{previous(shader);
  shader.vertexShader='attribute vec4 pgCrop;varying vec4 pgFragmentCrop;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npgFragmentCrop=pgCrop;');
  shader.fragmentShader='varying vec4 pgFragmentCrop;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('vec2 pgPhotoUV=(vUv-.5)*mix(vec2(1.0),pgFit,pgPhotoFitAmount)+.5;',`vec2 pgCropSize=vec2(min(1.0,pgRatio/pgPhotoAspect),min(1.0,pgPhotoAspect/pgRatio))*pgFragmentCrop.zw;
 vec2 pgPhotoUV=clamp(pgFragmentCrop.xy,pgCropSize*.5,vec2(1.0)-pgCropSize*.5)+(vUv-.5)*pgCropSize;`);
  shader.fragmentShader=shader.fragmentShader.replace('float pgInside=pgPhotoRepeat>.5?1.0:step(0.0,pgPhotoUV.x)*step(pgPhotoUV.x,1.0)*step(0.0,pgPhotoUV.y)*step(pgPhotoUV.y,1.0);','float pgInside=1.0;pgPhotoUV=clamp(pgPhotoUV,vec2(.001),vec2(.999));');
 };m.customProgramCacheKey=()=> 'pg-explore-cropped-instance-v1';return m;
}


function pgArchitectureSurfaceGeometry(o){if(o.shape==='rock'){const d=pgRockData(),g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(d.faces.flatMap(f=>f.flatMap(i=>d.corners[i])),3));g.computeVertexNormals();return g;}if(o.material==='photo'&&o.surface==='wirephoto')return new THREE.PlaneGeometry(1,1).translate(0,.5,.5);const g=pgExtrusionGeometry(o.taper);if(o.material==='photo'&&['repeat','wrap'].includes(o.surface)){const uv=g.attributes.uv;for(let i=4;i<uv.count;i++){const j=i%4;uv.setXY(i,[0,1,1,0][j],[0,0,1,1][j]);}}return g;}

function pgArchitectureMeshes(objects,entries,s,reflection){
 const Q=globalThis.THREE,root=new Q.Group(),batches=new Map(),dummy=new Q.Object3D(),up=new Q.Vector3(0,1,0);root.name='Connected photographic architecture';
 const batch=(key,geo,materials)=>{let b=batches.get(key);if(!b){b={geo:geo(),materials:materials(),matrices:[],crops:[],wraps:[],abstract:[],abstractColours:[],dynamic:[]};batches.set(key,b);}return b;};
 const colour=role=>s.environmentMode==='racer-course'?(['gateway','bridge','edge'].includes(role)?s.racerColour2:s.racerColour):role==='gateway'?0xd4b366:role.includes('floor')||role.includes('platform')?0x728e89:role==='column'?0x576d68:0x9cb3a8;
 for(const o of objects){
  if(o.material==='wire'||o.material==='photo'&&o.surface==='wirephoto'){
   const b=batch('skeleton',()=>new Q.CylinderGeometry(.5,.5,1,6,1),()=>new Q.MeshStandardMaterial({color:s.environmentMode==='racer-course'?s.racerWire:s.environmentMode==='megastructure'?s.exploreWire:0x3e655d,roughness:.8}));
   for(const {a,b:end}of pgWireSegments(o)){
    const start=new Q.Vector3(a.x,a.y,a.z),finish=new Q.Vector3(end.x,end.y,end.z),axis=finish.clone().sub(start),length=axis.length(),local=new Q.Matrix4().compose(start.add(finish).multiplyScalar(.5),new Q.Quaternion().setFromUnitVectors(up,axis.normalize()),new Q.Vector3(o.beamThickness,length,o.beamThickness)),world=o.journey?pgJourneyTransform(o):new Q.Matrix4().makeRotationY(o.rotation);if(!o.journey)world.setPosition(o.x,o.y,o.z);b.matrices.push(world.multiply(local));
   }if(o.material==='wire')continue;
  }
  const texture=entries.get(o.photoId)?.texture;if(o.material==='photo'&&!texture&&!o.explore&&!o.racer)continue;const material=o.material==='photo'&&!texture?'solid':o.material,colourValue=o.accent?s.racerAccent:o.abstractColour&&o.material==='solid'?o.abstractColour:o.explore?o.colour:colour(o.role);
  const key=[material,material==='photo'?o.photoId:colourValue,o.taper,material==='photo'?o.surface:'solid',o.halfMirror?'half-mirror':o.portal?JSON.stringify([o.portal,o.w,o.h,o.holes?.map(h=>[h.x,h.y,h.rx,h.ry,h.type])||[o.holeX,o.holeY,o.holeCentre]]):o.shape||'extrusion'].join(':'),b=batch(key,()=>o.shape==='mirror-sphere'?new Q.SphereGeometry(.5,24,12).translate(0,.5,0):o.portal?pgJourneyPortalGeometry(o):o.explore?pgExploreGeometry(o):o.racer?pgRacerSurfaceGeometry(o):pgArchitectureSurfaceGeometry(o),()=>{
   if(material==='photo'){if(o.explore)return pgExploreMaterials(texture,s,o);if(o.racer){const materials=pgRacerPhotoMaterials(texture,s,o);if(o.halfMirror){materials[1].dispose();materials[1]=new Q.MeshPhongMaterial({color:0xcbd7d3,envMap:reflection.target.texture,reflectivity:s.mirrorStrength??.82,shininess:100,combine:Q.MixOperation});}return materials;}const materials=pgExtrusionMaterials(texture,s);if(o.surface==='wirephoto'){materials[1].dispose();return materials[0];}if(o.surface==='front'){materials[1].dispose();materials[1]=new Q.MeshStandardMaterial({color:0x607b72,roughness:1});}if(o.surface==='repeat'){materials[1].userData.photoStyle='repeat';materials[1].userData.photoUniforms.pgPhotoRepeat.value=1;}return materials;}
   if(o.material==='mirror')return new Q.MeshPhongMaterial({color:0xcbd7d3,envMap:reflection.target.texture,reflectivity:s.mirrorStrength??.92,shininess:100,combine:Q.MixOperation});
   if(o.material==='glass')return new Q.MeshPhongMaterial({color:0xb5dbd4,transparent:true,opacity:.22,depthWrite:false,shininess:90,side:Q.DoubleSide});
   return o.accent?new Q.MeshBasicMaterial({color:colourValue}):new Q.MeshStandardMaterial({color:colourValue,roughness:.86,flatShading:true});
  });
  dummy.position.set(o.x,o.y,o.z);dummy.rotation.set(0,o.rotation,0);dummy.scale.set(o.w,o.h,o.depth);dummy.updateMatrix();if(o.journeyDynamic)b.dynamic.push({index:b.matrices.length,object:o});b.matrices.push(o.journey?pgJourneyInstanceMatrix(o):dummy.matrix.clone());b.crops.push(...(o.crop||[.5,.5,1,1]));b.wraps.push(...(o.tunnelUV?[o.tunnelUV.u,o.tunnelUV.du,o.tunnelUV.v,o.tunnelUV.dv]:[0,1,0,1]));b.abstract.push(o.abstractBlur||0,o.abstractMode==='stripe'?1:o.abstractMode==='smear'?2:0);const ac=new Q.Color(o.abstractColour||0xffffff);b.abstractColours.push(ac.r,ac.g,ac.b);if(o.material==='mirror'||o.halfMirror){root.userData.mirror={x:o.x,y:o.y+o.h/2,z:o.z};(root.userData.mirrors||=[]).push(root.userData.mirror);}
 }
 for(const [key,b]of batches){if(b.crops.length)b.geo.setAttribute('pgCrop',new Q.InstancedBufferAttribute(new Float32Array(b.crops),4));if(b.wraps.length)b.geo.setAttribute('pgWrap',new Q.InstancedBufferAttribute(new Float32Array(b.wraps),4));if(b.abstract.length){b.geo.setAttribute('pgAbstract',new Q.InstancedBufferAttribute(new Float32Array(b.abstract),2));b.geo.setAttribute('pgAbstractColour',new Q.InstancedBufferAttribute(new Float32Array(b.abstractColours),3));}const mesh=new Q.InstancedMesh(b.geo,b.materials,b.matrices.length);b.matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.instanceMatrix.needsUpdate=true;mesh.castShadow=!key.startsWith('glass');mesh.receiveShadow=true;mesh.frustumCulled=false;mesh.name=key;mesh.userData.journeyDynamic=b.dynamic;root.add(mesh);}
 return root;
}

// One small, local environment probe, updated only near the landmark. Not a full-screen ray tracer.
class PGReflection{
 constructor(){this.target=new THREE.WebGLCubeRenderTarget(64,{generateMipmaps:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});this.target.texture.name='THUMBDRIVE local mirror probe';this.camera=new THREE.CubeCamera(.3,360,this.target);this.elapsed=0;this.last=-Infinity;this.captures=0;}
 resources(){return new Set([this.target.texture]);}
 reset(){this.last=-Infinity;this.chromeFace=0;}
 update(renderer,scene,root,car,dt){this.elapsed+=dt;if(!car)return;if(car.userData.chrome){this.updateChrome(renderer,scene,car);return;}const p=root?.userData.mirrors?.reduce((a,b)=>!a||Math.hypot(car.position.x-b.x,car.position.y-b.y,car.position.z-b.z)<Math.hypot(car.position.x-a.x,car.position.y-a.y,car.position.z-a.z)?b:a,null)||root?.userData.mirror;if(!p||!car||Math.hypot(car.position.x-p.x,car.position.y-p.y,car.position.z-p.z)>140||this.elapsed-this.last<.8)return;
  const hidden=[];scene.traverse(o=>{const materials=o.material?(Array.isArray(o.material)?o.material:[o.material]):[];if(o.visible&&materials.some(m=>m.envMap===this.target.texture)){hidden.push(o);o.visible=false;}});
  const visible=car.visible,auto=renderer.shadowMap.autoUpdate,target=renderer.getRenderTarget(),xr=renderer.xr.enabled;car.visible=true;renderer.shadowMap.autoUpdate=false;this.camera.position.set(car.position.x,car.position.y+5,car.position.z+9);this.camera.updateMatrixWorld();
  try{this.camera.update(renderer,scene);this.last=this.elapsed;this.captures++;}finally{renderer.setRenderTarget(target);renderer.xr.enabled=xr;car.visible=visible;renderer.shadowMap.autoUpdate=auto;for(const o of hidden)o.visible=true;}
 }
 updateChrome(renderer,scene,car){
  // Spread one shared 64px cube probe across frames; never six extra views in one frame.
  if(this.elapsed-this.last<.12)return;const face=this.chromeFace||0,hidden=[],target=renderer.getRenderTarget(),xr=renderer.xr.enabled,auto=renderer.shadowMap.autoUpdate,visible=car.visible;
  scene.traverse(o=>{const ms=o.material?(Array.isArray(o.material)?o.material:[o.material]):[];if(o.visible&&ms.some(m=>m.envMap===this.target.texture)){hidden.push(o);o.visible=false;}});car.visible=false;renderer.xr.enabled=false;renderer.shadowMap.autoUpdate=false;this.camera.position.copy(car.position);this.camera.position.y+=2;this.camera.updateMatrixWorld();
  try{renderer.setRenderTarget(this.target,face);renderer.render(scene,this.camera.children[face]);this.chromeFace=(face+1)%6;this.last=this.elapsed;if(face===5)this.captures++;}finally{renderer.setRenderTarget(target);renderer.xr.enabled=xr;renderer.shadowMap.autoUpdate=auto;for(const o of hidden)o.visible=true;car.visible=visible;}
 }
 dispose(){this.target.dispose();}
}

function pgRacerSurfaceGeometry(o){const g=pgExtrusionGeometry(o.taper);g.clearGroups();g.addGroup(0,12,0);g.addGroup(12,24,1);
 // Both approaching and departing faces show a complete image. Side faces use
 // either real edge extrusion, or deliberately selected horizontal image bands.
 if(o.surface==='bands'||o.surface==='fragment'){const uv=g.attributes.uv;for(let i=8;i<uv.count;i++){const j=i%4;uv.setXY(i,[0,1,1,0][j],o.surface==='bands'?[.42,.42,.58,.58][j]:[.15,.15,.85,.85][j]);}}

 return g;
}
function pgRacerPhotoMaterials(texture,s,o){const materials=pgExtrusionMaterials(texture,s);for(const m of materials){if(o.abstractBlur!==undefined){m.userData.abstractBlur=o.abstractBlur;m.userData.photoUniforms.pgBlurAmount.value=o.abstractBlur;m.userData.photoUniforms.pgBlurByDistance.value=0;}if(o.surface==='tunnel-wrap'){m.userData.continuousWrap=true;m.userData.photoUniforms.pgPhotoFitAmount.value=0;m.userData.photoUniforms.pgPhotoRepeat.value=1;}const before=m.onBeforeCompile,key=m.customProgramCacheKey();m.onBeforeCompile=shader=>{before(shader);shader.fragmentShader=shader.fragmentShader.replace('float pgInside=pgPhotoRepeat>.5?1.0:step(0.0,pgPhotoUV.x)*step(pgPhotoUV.x,1.0)*step(0.0,pgPhotoUV.y)*step(pgPhotoUV.y,1.0);','float pgInside=1.0;pgPhotoUV=clamp(pgPhotoUV,vec2(.001),vec2(.999));');};if(o.surface==='photo-slice'){const cropCompile=m.onBeforeCompile;m.onBeforeCompile=shader=>{cropCompile(shader);shader.vertexShader='attribute vec4 pgCrop;varying vec4 pgSlice;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npgSlice=pgCrop;');shader.fragmentShader='varying vec4 pgSlice;\n'+shader.fragmentShader;shader.fragmentShader=shader.fragmentShader.replace('vec2 pgPhotoUV=(vUv-.5)*mix(vec2(1.0),pgFit,pgPhotoFitAmount)+.5;','vec2 pgPhotoUV=pgSlice.xy+(vUv-.5)*pgSlice.zw;');};}if(o.surface==='tunnel-wrap'){const wrapCompile=m.onBeforeCompile;m.onBeforeCompile=shader=>{wrapCompile(shader);shader.vertexShader='attribute vec4 pgWrap;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\n#ifdef USE_UV\nvUv=vec2(pgWrap.x+position.z*pgWrap.y,pgWrap.z+(position.x+.5)*pgWrap.w);\n#endif');shader.fragmentShader=shader.fragmentShader.replace('pgPhotoUV=clamp(pgPhotoUV,vec2(.001),vec2(.999));','');};}if(o.surface==='abstract'){const abstractCompile=m.onBeforeCompile;m.onBeforeCompile=shader=>{abstractCompile(shader);shader.vertexShader='attribute vec2 pgAbstract;attribute vec3 pgAbstractColour;varying vec2 pgAbstraction;varying vec3 pgAbstractTint;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npgAbstraction=pgAbstract;pgAbstractTint=pgAbstractColour;');shader.fragmentShader='varying vec2 pgAbstraction;varying vec3 pgAbstractTint;\n'+shader.fragmentShader;shader.fragmentShader=shader.fragmentShader.replace('vec4 pgTexel=','if(pgAbstraction.y>1.5)pgPhotoUV.y=.5;vec4 pgTexel=');shader.fragmentShader=shader.fragmentShader.replace(/float pgBlurWeight=[^;]+;/,'float pgBlurWeight=pgAbstraction.x;');shader.fragmentShader=shader.fragmentShader.replace('diffuseColor.rgb*=mix(vec3(.30,.38,.35),pgTexel.rgb,pgInside);','float stripe=abs(pgAbstraction.y-1.)<.1?step(.57,fract(vUv.x*7.)):0.;diffuseColor.rgb*=mix(pgTexel.rgb,pgAbstractTint,stripe);');};}m.customProgramCacheKey=()=>key+'-racer-edge-extend-'+o.surface;}return materials;}
function pgRacerTokens(tokens,entries,s){
 const Q=THREE,root=new Q.Group();root.name='Racer collectibles';if(!tokens.length)return root;
 const geometries={ring:new Q.TorusGeometry(1.8,.065,4,20),gem:new Q.OctahedronGeometry(1.15,0),sphere:new Q.SphereGeometry(1.25,16,10),photo:new Q.PlaneGeometry(1,1),coin:new Q.CylinderGeometry(1.3,1.3,.22,20)},usedGeometry=new Set(),materials=new Map();
 const material=(key,make)=>{if(!materials.has(key))materials.set(key,make());return materials.get(key);};
 const mesh=(name,m)=>{usedGeometry.add(name);return new Q.Mesh(geometries[name],m);};
 for(const t of tokens){const tier=t.riskTier??(t.risky?1:0),colour=[s.commonColour||s.racerAccent,s.rareColour||s.racerAccent,s.riskColour||s.racerAccent][tier],m=material('tier-'+tier,()=>new Q.MeshBasicMaterial({color:colour})),style=t.hall?(s.mirrorVariant==='photo-sphere'?'photo-sphere':'photo'):!s.collectibleStyle||s.collectibleStyle==='auto'?'sphere':s.collectibleStyle,entry=entries.get(t.photoId),group=new Q.Group();
  if((style==='photo'||style==='photo-sphere')&&entry){const pm=material(t.photoId+style,()=>new Q.MeshBasicMaterial({map:entry.texture,side:Q.DoubleSide})),face=mesh(style==='photo'?'photo':'sphere',pm);if(style==='photo'){const aspect=entry.photo.w/entry.photo.h;face.scale.set(3*Math.min(1,aspect),3*Math.min(1,1/aspect),1);face.rotation.y=Math.PI;}group.add(face);}
  else{const body=mesh(style==='sphere'?'sphere':style==='coin'?'coin':'gem',m);if(style==='coin')body.rotation.x=Math.PI/2;group.add(body);}
  // One, two or three illuminated rings communicate value without colour alone.
  for(let i=0;i<=tier;i++){const ring=mesh('ring',m);ring.scale.setScalar(1+i*.16);if(style==='sphere'||style==='photo-sphere'){ring.rotation.y=(i-1)*.35;ring.rotation.x=.25;}group.add(ring);}
  group.scale.setScalar(s.collectibleSize||1);group.position.set(t.x,t.y,t.z);group.userData.racerToken=t.id;group.userData.photoSphere=style==='photo-sphere';group.userData.uprightPhotograph=style==='photo';root.add(group);
 }for(const [name,g]of Object.entries(geometries))if(!usedGeometry.has(name))g.dispose();return root;
}

// Sweep the camera boom through the same collision bodies as gameplay. Pull in
// immediately where necessary; let the caller ease outward after the opening.
function pgRacerClearCamera(plan,index,car,desired,time=0){
 const eye={x:car.x,y:car.y+1.1,z:car.z},dx=desired.x-eye.x,dy=desired.y-eye.y,dz=desired.z-eye.z,steps=Math.max(1,Math.ceil(Math.hypot(dx,dy,dz)/.45));let safe=eye;
 for(let i=1;i<=steps;i++){const t=i/steps,p={x:eye.x+dx*t,y:eye.y+dy*t,z:eye.z+dz*t};if(index.query(p.x,p.z).some(o=>pgBlocked(o,p,time,plan.settings,.55)))break;safe=p;}return safe;
}


class PGView{
 constructor(canvas){
  const Q=globalThis.THREE;this.renderer=new Q.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});this.renderer.outputEncoding=Q.sRGBEncoding;this.renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio||1,(navigator.maxTouchPoints||0)>0&&Math.min(globalThis.innerWidth||1200,globalThis.innerHeight||900)<800?1.25:1.5));
  this.scene=new Q.Scene();this.flecks=new PGSpeedFlecks();this.scene.add(this.flecks.mesh);this.camera=new Q.PerspectiveCamera(60,1,.35,900);this.hemi=new Q.HemisphereLight(0xf1f3ea,0x526f65,1);this.sun=new Q.DirectionalLight(0xffe6c5,.9);this.sun.position.set(-70,100,40);this.scene.add(this.hemi,this.sun);
  this.dashboard=new PGDashboard();this.cameraMode='external';this.development=false;this.previewKey='vehicle';this.sky=new PGSky();this.scene.add(this.sky.mesh);this.shadowStrength={value:.55};this.headlights=[-1,1].map(side=>{const light=new Q.SpotLight(0xffeed2,0,140,.48,.45,1);light.userData.side=side;this.scene.add(light,light.target);return light;});this.bank=new PGTextureBank();this.reflection=new PGReflection();this.groups=new Map();this.terrain=new Map();this.entries=new Map();this.epoch=0;this.streamWaiters=[];this.orbit=0;this.tilt=0;this.zoom=1;this.trail=new PGTrail(640);this.trailGeo=new Q.BufferGeometry();this.trailGeo.setAttribute('position',new Q.BufferAttribute(new Float32Array(640*6),3));this.trailGeo.setAttribute('color',new Q.BufferAttribute(new Float32Array(640*6),3));const indices=[];for(let i=1;i<640;i++){const a=i*2;indices.push(a-2,a-1,a,a-1,a+1,a);}this.trailGeo.setIndex(indices);this.trailGeo.setDrawRange(0,0);this.trailMat=new Q.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.6,side:Q.DoubleSide,depthWrite:false});this.trailMesh=new Q.Mesh(this.trailGeo,this.trailMat);this.trailMesh.frustumCulled=false;this.scene.add(this.trailMesh);
 }
 resources(){return new Set([...this.bank.resources(),...this.reflection.resources(),...this.dashboard.resources()]);}
 async setWorld(plan,photos){
  this.epoch++;disposeGroups([this.racerSigns],this.resources());this.racerSigns=null;this.signKey=null;this.rewardMount=null;this.rewardKey=null;disposeGroups([this.racerTokens],this.resources());this.racerTokens=null;this.racerTokenKey=null;this.reflection.reset();pgDisposeInstances(this.architectureRoot);disposeGroups([this.architectureRoot],this.resources());this.architectureRoot=null;this.architectureKey=null;this.dashboard.clear(this.resources());pgDisposeInstances(this.infill);disposeGroups([this.infill],this.resources());this.infill=null;this.infillKey=null;this.sky.material.userData.photo=null;this.sky.uniforms.picture.value=null;this.plan=plan;this.exploreIndex=plan.explore?new PGSpatialIndex(plan):null;this.racerCameraIndex=plan.racer?new PGSpatialIndex(plan):null;this.racerCameraWindow=plan.windowKey;this.photos=photos;disposeGroups([...this.groups.values(),...this.terrain.values(),this.car],this.resources());this.groups.clear();this.terrain.clear();this.groundMaterial=null;this.car=null;this.entries.clear();this.bank.clear();this.trail.clear();this.streamPosition=null;this.atmosphere();await this.stream(plan.spawn,true);
 }
 atmosphere(){
  if(!this.plan)return;const Q=globalThis.THREE,s=this.plan.settings,night=s.nightMode||s.skyMode==='night',skyPhoto=this.photos?.find(p=>p.id===s.skyPhoto)||this.photos?.[0],skyTexture=this.entries.get(skyPhoto?.id)?.texture;
  const colour=night?'#182538':s.skyMode==='sunset'?'#c5998a':s.skyColour;this.scene.background=new Q.Color(colour);this.scene.fog=new Q.Fog(colour,s.drawDistance*.58,s.drawDistance);this.hemi.intensity=s.lighting*(night?.28:.8);this.hemi.color.set(colour).lerp(new Q.Color(0xffffff),.7);this.sun.intensity=s.lighting*(night?.22:.95);this.camera.far=s.drawDistance+300;this.camera.updateProjectionMatrix();this.sky.sync(s,skyTexture);
  this.renderer.shadowMap.enabled=s.shadows;this.renderer.shadowMap.type=Q.PCFShadowMap;this.sun.castShadow=s.shadows;this.shadowStrength.value=s.shadowIntensity;const mapSize={low:512,medium:1024,high:2048}[s.shadowQuality];
  if(this.sun.shadow.mapSize.x!==mapSize){this.sun.shadow.map?.dispose();this.sun.shadow.map=null;this.sun.shadow.mapSize.set(mapSize,mapSize);}Object.assign(this.sun.shadow.camera,{left:-150,right:150,top:150,bottom:-150,near:1,far:500});this.sun.shadow.camera.updateProjectionMatrix();this.sun.shadow.bias=-.00015;this.sun.shadow.normalBias=.12;this.sun.shadow.radius=s.shadowSoftness;
  const shade=group=>group?.traverse(o=>{if(o.isMesh){o.castShadow=!(Array.isArray(o.material)?o.material:[o.material]).some(m=>m.transparent&&m.opacity<.5);o.receiveShadow=true;}for(const m of o.material?(Array.isArray(o.material)?o.material:[o.material]):[]){pgShadowMaterial(m,this.shadowStrength);pgUpdatePhotographicMaterial(m,s);if(m.map&&m.emissive){m.emissive.set(0xffffff);m.emissiveMap=m.map;m.emissiveIntensity=Math.max(s.illumination,night?.18:0);m.color.set(0xffffff).lerp(new Q.Color(colour),s.colourInfluence);}}});for(const g of this.groups.values())shade(g);shade(this.infill);shade(this.architectureRoot);shade(this.car);
  if(this.groundMaterial){const reflected=s.groundTreatment==='reflective';if(Boolean(this.groundMaterial.envMap)!==reflected)this.groundMaterial.needsUpdate=true;this.groundMaterial.envMap=reflected?this.reflection.target.texture:null;this.groundMaterial.metalness=reflected?.7:0;this.groundMaterial.roughness=reflected?.22:1;const photo=this.photos.find(p=>p.id===s.groundPhoto)||this.photos[0],entry=this.entries.get(photo.id);pgUpdateGround(this.groundMaterial,s,(s.groundTreatment==='photo')?entry?.texture:null);pgShadowMaterial(this.groundMaterial,this.shadowStrength);}
 }
 async stream(car,force=false){
  if(!this.plan)return;if(this.loading){this.streamAgain={...car};await new Promise(resolve=>this.streamWaiters.push(resolve));return;}
  const Q=globalThis.THREE,s=this.plan.settings,epoch=this.epoch;if(!force&&this.streamPosition&&Math.hypot(car.x-this.streamPosition.x,car.z-this.streamPosition.z,this.plan.explore?car.y-this.streamPosition.y:0)<30)return;
  this.loading=true;this.streamPosition={x:car.x,y:car.y,z:car.z};
  try{
   const candidates=pgCandidates(this.plan,car,s.drawDistance+this.plan.cell*.4),mobile=(navigator.maxTouchPoints||0)>0;
   // Racer must never swap visible photographs for solid materials as the nearest
   // twelve change. Fit every image at a stable resolution, reserving 8 MiB for
   // cockpit/vehicle/ground/sky, and stream only the images currently needed.
   const unique=this.plan.racer?this.photos.length:Math.min(this.plan.explore?(mobile?12:24):Infinity,new Set(candidates.map(({o})=>o.photoId)).size),budget=(this.plan.racer&&mobile?32:Math.min(96,Math.max(32,(navigator.deviceMemory||8)*8)))*1048576,fit=Math.sqrt((budget-8*1048576)/Math.max(1,unique)/((s.photoBlur||s.smearSoftness>0||this.plan.racer&&s.racerAbstractFrequency>0)?32/3:16/3)),side=Math.max(this.plan.racer?16:64,Math.min(this.photos.length>250?256:this.photos.length>100?384:512,2**Math.floor(Math.log2(fit)))),needed=new Map();let estimated=0;
   const addPhoto=(photo,size)=>{if(!photo)return false;const old=needed.get(photo.id);if(old&&old.size>=size)return true;const cost=(size*size-(old?.size||0)**2+((s.photoBlur||s.smearSoftness>0||this.plan.racer&&s.racerAbstractFrequency>0)?Math.min(size,96)**2-Math.min(old?.size||0,96)**2:0))*16/3;if(estimated+cost>budget)return false;needed.set(photo.id,{photo,size});estimated+=cost;return true;};
   const vehiclePhoto=this.photos.find(p=>p.id===s.vehiclePhoto)||this.photos[0],dashboardPhoto=this.photos.find(p=>p.id===s.dashboardPhoto)||this.photos[0],groundPhoto=this.photos.find(p=>p.id===s.groundPhoto)||this.photos[0],skyPhoto=this.photos.find(p=>p.id===s.skyPhoto)||this.photos[0];
   addPhoto(vehiclePhoto,512);const reveal=this.raceStats?.photoReveal;if(reveal&&reveal.end>(this.renderTime||0))addPhoto(this.photos.find(p=>p.id===reveal.photoId),side);if(s.dashboardPhotoEnabled)addPhoto(dashboardPhoto,512);if(s.groundTreatment==='photo')addPhoto(groundPhoto,512);if(s.skyMode==='photo')addPhoto(skyPhoto,512);
   if((this.plan.racer&&(s.racerTreatment!=='world'||s.collectibleStyle==='photo'||this.plan.combined))||(this.plan.explore&&s.exploreTokens==='photo'))for(const t of this.plan.collectibles)if(this.plan.racer?Math.abs(t.z-car.z)<s.drawDistance+40:Math.hypot(t.x-car.x,t.y-car.y,t.z-car.z)<s.drawDistance+40)addPhoto(this.photos[t.index],this.plan.racer?side:256);
   const photoLimit=(navigator.maxTouchPoints||0)>0?12:24,architecturePhotos=new Set(candidates.filter(({o})=>o.material==='photo').map(({o})=>o.photoId).filter((id,i,all)=>all.indexOf(id)===i).slice(0,photoLimit));
   const wanted=[],extras=[],architecture=[];for(const {o,d}of candidates){const previous=this.groups.get(o.id),near=d<(previous?.userData.lod==='near'?520:440),lod=near?'near':'far',resolution=near||this.plan.racer?side:Math.min(128,side),photo=this.photos[o.index];if(o.architecture&&o.material!=='photo'){architecture.push(o);continue;}if((this.plan.explore||this.plan.racer)&&o.architecture){if(this.plan.racer||architecturePhotos.has(o.photoId))addPhoto(photo,resolution);architecture.push(o);continue;}if(!addPhoto(photo,resolution))continue;if(o.architecture){architecture.push(o);continue;}
    if(o.decorative&&!o.courseStructure){extras.push(o);continue;}if(o.kind==='tower')for(let i=1;i<4;i++)addPhoto(this.photos[(o.index+i)%this.photos.length],resolution);wanted.push({o,lod});
   }
   const loaded=new Map(),queue=[...needed.values()];await Promise.all(Array.from({length:Math.min(4,queue.length)},async()=>{while(queue.length){const {photo,size}=queue.shift(),entry=await this.bank.get(photo,size,s.softness,s.photoBlur||s.smearSoftness>0||this.plan.racer&&s.racerAbstractFrequency>0);loaded.set(photo.id,entry);}}));if(epoch!==this.epoch)return;
   const ids=new Set(wanted.map(({o})=>o.id));for(const [id,g]of this.groups)if(!ids.has(id)){disposeGroups([g],this.resources());this.groups.delete(id);}
   if(this.plan.racer||this.plan.explore){const tokens=this.plan.collectibles.filter(t=>Math.abs(t.z-car.z)<s.drawDistance+40),key=tokens.map(t=>t.id+':'+loaded.get(t.photoId)?.key).join('|');if(key!==this.racerTokenKey){disposeGroups([this.racerTokens],this.resources());this.racerTokens=pgRacerTokens(tokens,loaded,this.plan.explore?{...s,racerAccent:s.exploreAccent,racerTreatment:s.exploreTokens==='photo'?'hunter':'world'}:s);this.scene.add(this.racerTokens);this.racerTokenKey=key;}}
   const signs=this.plan.racer?this.plan.sections.flatMap(q=>q.signs||[]).filter(x=>Math.abs(x.z-car.z)<s.drawDistance+80):[],signKey=signs.map(x=>x.id).join('|');if(signKey!==this.signKey){disposeGroups([this.racerSigns],this.resources());this.racerSigns=pgRacerSignGroup(signs,s);this.scene.add(this.racerSigns);this.signKey=signKey;}
   this.entries=loaded;for(const {o,lod}of wanted){const entry=loaded.get(o.photoId),neighbours=Array.from({length:4},(_,i)=>loaded.get(this.photos[(o.index+i)%this.photos.length].id)).filter(Boolean),signature=lod+':'+entry.key+':'+neighbours.map(e=>e.key).join(','),old=this.groups.get(o.id);if(old?.userData.signature===signature)continue;disposeGroups([old],this.resources());
    let group;if(lod==='far'&&['panel','submerged','platform'].includes(o.kind)&&!['wirephoto','smear'].includes(o.style)){group=new Q.Group();const box=new Q.Mesh(new Q.BoxGeometry(o.w,o.h,o.depth),pgMaterial(entry.texture,s));box.position.y=['platform','stilts'].includes(o.kind)?0:o.h/2;group.add(box);group.userData.structure=o;pgPhotographicGroup(group,s,o.style);}else group=pgSculpture(o,entry,neighbours,s,lod);
    group.userData.signature=signature;group.userData.lod=lod;this.groups.set(o.id,group);this.scene.add(group);if(lod==='near'&&!o.decorative)this.decorate?.(o,group,entry);
   }
   const architectureKey=architecture.map(o=>o.id+':'+o.material+':'+o.surface+':'+(loaded.get(o.photoId)?.key||'solid')).join('|');if(this.architectureKey!==architectureKey){pgDisposeInstances(this.architectureRoot);disposeGroups([this.architectureRoot],this.resources());this.architectureRoot=pgArchitectureMeshes(architecture,loaded,s,this.reflection);this.scene.add(this.architectureRoot);this.architectureKey=architectureKey;}this.residentArchitecture=architecture.length;
   const infillKey=extras.map(o=>o.id+':'+loaded.get(o.photoId).key).join('|');if(this.infillKey!==infillKey){pgDisposeInstances(this.infill);disposeGroups([this.infill],this.resources());this.infill=pgInfill(extras,loaded,s);this.scene.add(this.infill);this.infillKey=infillKey;}this.residentInfill=extras.length;
   const carEntry=loaded.get(vehiclePhoto.id),carKey=[s.environmentMode,s.vehicle,s.uprightEnabled,s.uprightSize,s.uprightX,s.uprightY,s.uprightZ,s.bodyColour,s.trimColour,s.vehicleFinish,s.chromeTint,s.chromeTintStrength,carEntry.key].join(':');if(!this.car||this.carKey!==carKey){disposeGroups([this.car],this.resources());this.car=pgVehicle(carEntry,s);this.car.traverse(o=>{for(const m of o.material?(Array.isArray(o.material)?o.material:[o.material]):[])if(m.userData.chrome){m.envMap=this.reflection.target.texture;m.needsUpdate=true;}});this.carKey=carKey;this.scene.add(this.car);}
   if(!this.groundMaterial)this.groundMaterial=pgGroundMaterial(s,(s.groundTreatment==='photo')?loaded.get(groundPhoto.id)?.texture:null);
   const span=384,tcx=Math.floor(car.x/span),tcz=Math.floor(car.z/span),terrainKeys=new Set(),range=Math.ceil(s.drawDistance/span),keep=new Set([...this.resources(),this.groundMaterial]);for(let x=tcx-range;x<=tcx+range;x++)for(let z=tcz-range;z<=tcz+range;z++){
    const d=Math.hypot((x+.5)*span-car.x,(z+.5)*span-car.z);if(d>s.drawDistance+span*.7)continue;const step=(this.plan.explore||this.plan.racer)&&s.terrain==='void'&&!this.plan.journey?48:d<550?6:d<1100?24:48,key=x+':'+z+':'+step;terrainKeys.add(key);if(this.terrain.has(key))continue;const mesh=new Q.Mesh(pgTerrainChunk(this.plan,x,z,step,span),this.groundMaterial);mesh.receiveShadow=true;this.terrain.set(key,mesh);this.scene.add(mesh);
   }for(const [key,mesh]of this.terrain)if(!terrainKeys.has(key)){disposeGroups([mesh],keep);this.terrain.delete(key);}
   this.dashboard.sync(s,loaded.get(dashboardPhoto.id),this.resources());this.atmosphere();this.bank.retain(new Set([...loaded.values()].map(e=>e.key)));
  }catch(e){if(epoch===this.epoch)throw e;}finally{this.loading=false;if(this.streamAgain){const next=this.streamAgain;this.streamAgain=null;await this.stream(next,true);}for(const resolve of this.streamWaiters.splice(0))resolve();}
 }
 render(car,time,dt,paused=false){
  if(!this.plan)return;this.renderTime=time;this.flecks.update(car,this.plan.settings,this.plan.racer);const Q=globalThis.THREE,s=this.plan.settings,canvas=this.renderer.domElement,w=canvas.clientWidth,h=canvas.clientHeight;if(w&&h&&(this.width!==w||this.height!==h)){this.width=w;this.height=h;this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();}
  for(const [id,g]of this.groups){const o=g.userData.structure,p=pgPose(o,time,s);g.position.set(p.x,p.y,p.z);g.rotation.y=p.rotation;if(g.userData.hinge)g.userData.hinge.rotation.x=o.kind==='ramp'?-Math.PI/3:-o.fallen*Math.PI/3;this.animate?.(o,g,time);}
  if(this.racerTokens&&typeof pgSession!=='undefined'){const collected=new Set(pgSession.tokens?.filter(t=>t.collected||t.missed).map(t=>t.id));for(const g of this.racerTokens.children)g.visible=!collected.has(g.userData.racerToken);}
  if(this.plan.journey){for(const mesh of this.architectureRoot?.children||[]){for(const item of mesh.userData.journeyDynamic||[])mesh.setMatrixAt(item.index,pgJourneyInstanceMatrix(item.object,time));if(mesh.userData.journeyDynamic?.length)mesh.instanceMatrix.needsUpdate=true;}pgJourneyAtmosphere(this,car);}
  if(this.car){this.car.position.set(car.x,car.y-(car.landingCompression||0),car.z);this.car.rotation.set(-car.pitch,car.heading,car.roll,'YXZ');}
  const dashboard=this.development&&s.smartPreview?this.previewKey==='dashboard':this.cameraMode==='dashboard';this.camera.up.set(0,1,0);
  if(this.car){this.car.visible=!dashboard;const reveal=this.raceStats?.photoReveal,entry=reveal&&this.entries.get(reveal.photoId),key=reveal&&entry?this.car.uuid+':'+entry.key+':'+reveal.holdUntil:'';if(key!==this.rewardKey){disposeGroups([this.rewardMount],this.resources());this.rewardMount=entry?pgRewardPhoto(entry,s):null;if(this.rewardMount)this.car.add(this.rewardMount);this.rewardKey=key;}pgUpdateRewardPhoto(this.rewardMount,reveal,time);}
  if(dashboard){if(this.plan.racer){const eye=pgRacerCockpitPose(car,s);this.camera.position.set(eye.x,eye.y,eye.z);this.camera.up.set(-Math.sin(eye.roll),Math.cos(eye.roll),0);this.camera.lookAt(eye.x+Math.sin(eye.heading)*30,eye.y+Math.sin(eye.pitch)*30,eye.z+Math.cos(eye.heading)*30);}else placeDashboardCamera(this.camera,car,true);if(this.orbit||this.tilt){this.camera.rotateY(-this.orbit);this.camera.rotateX(-this.tilt*.025);}this.camera.fov=this.plan.racer?pgRacerFraming(this.camera.aspect,s,car.speed,true).fov:62;}
  else if(this.development&&s.smartPreview&&this.previewKey!=='vehicle')this.previewCamera(car,dt);
  else if(this.plan.racer&&!this.development){if(this.racerCameraWindow!==this.plan.windowKey){this.racerCameraIndex=new PGSpatialIndex(this.plan);this.racerCameraWindow=this.plan.windowKey;}const f=pgRacerFraming(this.camera.aspect,s,car.speed),sn=Math.sin(car.heading),cs=Math.cos(car.heading),desired={x:car.x-sn*f.distance,y:car.y+f.height-Math.sin(car.pitch)*f.distance,z:car.z-cs*f.distance},clear=pgRacerClearCamera(this.plan,this.racerCameraIndex,car,desired,time);this.camera.position.lerp(new Q.Vector3(clear.x,clear.y,clear.z),1-Math.exp(-dt*9));const safe=pgRacerClearCamera(this.plan,this.racerCameraIndex,car,this.camera.position,time);this.camera.position.set(safe.x,safe.y,safe.z);this.camera.lookAt(car.x+sn*f.lookAhead,car.y+1+Math.sin(car.pitch)*f.lookAhead,car.z+cs*f.lookAhead);this.camera.fov+=(f.fov-this.camera.fov)*(1-Math.exp(-dt*3));}
  else if(this.plan.explore&&!this.development){const yaw=car.heading+this.orbit,distance=s.cameraDistance*this.zoom*Math.max(1,Math.min(1.8,1/this.camera.aspect)),desired={x:car.x-Math.sin(yaw)*distance,y:car.y+s.cameraHeight+this.tilt,z:car.z-Math.cos(yaw)*distance},clear=pgExploreCameraPosition(this.plan,this.exploreIndex,car,desired);this.camera.position.lerp(new Q.Vector3(clear.x,clear.y,clear.z),1-Math.exp(-dt*10));const safe=pgExploreCameraPosition(this.plan,this.exploreIndex,car,this.camera.position);this.camera.position.set(safe.x,safe.y,safe.z);this.camera.lookAt(car.x+Math.sin(car.heading)*7,car.y+1+Math.sin(car.pitch)*6,car.z+Math.cos(car.heading)*7);this.camera.fov+=(62+Math.min(10,car.speed*.075)-this.camera.fov)*Math.min(1,dt*3);}
  else{const yaw=car.heading+this.orbit,distance=s.cameraDistance*this.zoom,targetY=car.y+s.cameraHeight+this.tilt;this.camera.position.lerp(new Q.Vector3(car.x-Math.sin(yaw)*distance,targetY,car.z-Math.cos(yaw)*distance),1-Math.exp(-dt*7));this.camera.position.y=Math.max(this.camera.position.y,pgGround(this.plan,this.camera.position.x,this.camera.position.z)+1.5);this.camera.lookAt(car.x,car.y+1.6,car.z);const fov=60+Math.min(12,Math.abs(car.speed)*.12);this.camera.fov+=(fov-this.camera.fov)*Math.min(1,dt*3);}
  this.camera.updateProjectionMatrix();this.sky.update(this.camera);if(this.plan.explore&&this.racerTokens)for(const g of this.racerTokens.children){g.quaternion.copy(this.camera.quaternion);g.scale.setScalar(1+Math.sin(time*2+g.position.y)*.05);}
  const angle=s.lightDirection*Math.PI/180,texel=300/this.sun.shadow.mapSize.x,sx=Math.round(this.camera.position.x/texel)*texel,sz=Math.round(this.camera.position.z/texel)*texel;this.sun.target.position.set(sx,car.y,sz);this.sun.position.set(sx+Math.sin(angle)*150,car.y+180,sz+Math.cos(angle)*150);this.sun.target.updateMatrixWorld();
  const rotation=new Q.Euler(-car.pitch,car.heading,car.roll,'YXZ'),origin=new Q.Vector3(car.x,car.y,car.z);for(const light of this.headlights){light.intensity=s.headlights?s.headlightIntensity:0;light.distance=s.headlightRange;light.position.set(light.userData.side*.66,.7,1.96).applyEuler(rotation).add(origin);light.target.position.set(light.userData.side*.8,-1,35).applyEuler(rotation).add(origin);light.target.updateMatrixWorld();}
  if(!paused)this.trail.update(car,time,s.trailLength);const points=this.trail.points,pos=this.trailGeo.attributes.position,col=this.trailGeo.attributes.color,colour=new Q.Color(s.trailColour),sky=new Q.Color(s.skyColour);
  for(let i=0;i<points.length;i++){const p=points[i],next=points[Math.min(i+1,points.length-1)],prev=points[Math.max(i-1,0)],dx=next.x-prev.x,dz=next.z-prev.z,len=Math.hypot(dx,dz)||1,age=Math.max(0,1-(time-p.time)/s.trailLength),fade=Math.pow(age,s.trailFade),width=s.trailThickness*(.12+.88*fade),c=sky.clone().lerp(colour,fade);for(let j=0;j<2;j++){const k=j?1:-1;pos.setXYZ(i*2+j,p.x+dz/len*width*k,p.y,p.z-dx/len*width*k);col.setXYZ(i*2+j,c.r,c.g,c.b);}}
  pos.needsUpdate=col.needsUpdate=true;this.trailGeo.setDrawRange(0,Math.max(0,points.length-1)*6);this.trailMat.opacity=s.trailOpacity;
  this.renderer.info.autoReset=false;this.renderer.info.reset();this.reflection.update(this.renderer,this.scene,this.architectureRoot,this.car,dt);if(dashboard)this.dashboard.renderMirror(this.renderer,this.scene,car,this.sky,dt,(navigator.maxTouchPoints||0)>0);this.renderer.render(this.scene,this.camera);this.dashboard.update(car,dt,paused,this.raceStats);if(dashboard)this.dashboard.render(this.renderer,w/h||1);
 }
 focus(key,category,car){
  if(category==='PREVIEW')return;const previous=this.previewKey;this.previewKey=this.plan.explore&&category.startsWith('EXPLORE')?'formation':category==='DASHBOARD'?'dashboard':category==='VEHICLE'||category==='TRAILS'||category==='FLIGHT'?'vehicle':key.startsWith('tunnel')?'tunnel':key==='skyscraperFrequency'?'tower':category.startsWith('ARCHITECTURE')||category==='STRUCTURES'||category==='PHOTOGRAPHIC TREATMENT'||category==='PHOTOGRAPHIC BLUR'?'structure':['ATMOSPHERE','SKY','LIGHTING'].includes(category)?'sky':'terrain';if(this.previewKey!==previous){this.orbit=0;this.tilt=0;this.zoom=1;}
  if(this.development&&this.plan.settings.smartPreview)this.stream(this.previewPosition(car),true).catch(e=>console.error(e));
 }
 previewObject(car){const kind=this.previewKey;return [...this.plan.objects,...(this.plan.architecture?this.plan.decorations:[])].filter(o=>kind==='structure'||o.kind===kind).sort((a,b)=>Math.hypot(a.x-car.x,a.z-car.z)-Math.hypot(b.x-car.x,b.z-car.z))[0];}
 previewPosition(car){if(this.plan.explore&&this.previewKey==='formation')return this.plan.formation.centre;if(!this.development||!this.plan.settings.smartPreview||['vehicle','dashboard','terrain','sky'].includes(this.previewKey))return car;return this.previewObject(car)||car;}
 previewCamera(car,dt){
  const Q=globalThis.THREE,key=this.previewKey,o=this.previewObject(car),focus=o&&['tower','structure','tunnel'].includes(key)?pgPose(o,0,this.plan.settings):car;
  if(key==='formation'&&this.plan.explore){const p=this.plan.formation.centre,d=this.plan.formation.width*1.15*this.zoom,a=this.orbit-.8;this.camera.position.lerp(new Q.Vector3(p.x+Math.sin(a)*d,p.y+d*.22+this.tilt*8,p.z+Math.cos(a)*d),1-Math.exp(-dt*8));this.camera.lookAt(p.x,p.y,p.z);}
  else if(key==='tunnel'&&o){const track=pgTunnelTrack(o),p=track.points[2],ahead=track.points[12],here=pgWorldPoint(o,{x:p.x,y:p.y+3,z:p.z},0,this.plan.settings),target=pgWorldPoint(o,{x:ahead.x,y:ahead.y+3+this.tilt,z:ahead.z},0,this.plan.settings);this.camera.position.set(here.x,here.y,here.z);this.camera.lookAt(target.x,target.y,target.z);this.camera.rotateY(this.orbit);}
  else{const distant=key==='terrain'?100:key==='sky'?35:Math.max(o?.w||30,o?.h||30)*1.4,angle=(o?.rotation||0)+this.orbit,height=key==='sky'?12:key==='terrain'?55:(o?.h||20)*.55,target=new Q.Vector3(focus.x,focus.y+height,focus.z);this.camera.position.lerp(new Q.Vector3(focus.x+Math.sin(angle)*distant*this.zoom,focus.y+height+this.tilt+10,focus.z+Math.cos(angle)*distant*this.zoom),1-Math.exp(-dt*8));this.camera.lookAt(target);}
  this.camera.fov=60;
 }
 dispose(){this.epoch++;disposeGroups([this.racerSigns],this.resources());this.racerSigns=null;this.signKey=null;this.rewardMount=null;this.rewardKey=null;disposeGroups([this.racerTokens],this.resources());pgDisposeInstances(this.architectureRoot);disposeGroups([this.architectureRoot],this.resources());this.architectureRoot=null;this.dashboard.dispose();this.sky.dispose();this.flecks.dispose();this.sun.shadow.map?.dispose();pgDisposeInstances(this.infill);disposeGroups([this.infill],this.resources());disposeGroups([...this.groups.values(),...this.terrain.values(),this.car,this.trailMesh],this.resources());this.bank.clear();this.groups.clear();this.terrain.clear();this.reflection.dispose();this.renderer.dispose();}
}


class PGSpatialIndex{
 constructor(plan){this.bins=new Map();this.cell=96;this.maxCandidates=0;for(const o of [...plan.objects,...(plan.decorations||[])]){const radius=o.choreography?Math.hypot(o.w,o.h,o.depth)+Math.abs(o.travel||0)+Math.abs(o.amplitude||0)+4:Math.hypot(Math.max(o.w,o.width||0),Math.max(o.h,o.depth,o.length||0))/2+20;for(let x=Math.floor((o.x-radius)/96);x<=Math.floor((o.x+radius)/96);x++)for(let z=Math.floor((o.z-radius)/96);z<=Math.floor((o.z+radius)/96);z++){const key=x+':'+z;if(!this.bins.has(key))this.bins.set(key,[]);this.bins.get(key).push(o);}}}
 query(x,z,y,radius=4){let found=this.bins.get(Math.floor(x/96)+':'+Math.floor(z/96))||[];if(Number.isFinite(y))found=found.filter(o=>!o.explore||y>=o.y-radius&&y<=o.y+o.h+radius);this.maxCandidates=Math.max(this.maxCandidates,found.length);return found;}
}
function pgTunnelSample(o,p){const points=(o.tunnelPath||=pgTunnelTrack(o).points);let best=null,distance=Infinity;for(let i=0;i<points.length-1;i++){const a=points[i],b=points[i+1],dx=b.x-a.x,dz=b.z-a.z,t=clamp(((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz),0,1),x=a.x+dx*t,z=a.z+dz*t,d=Math.hypot(p.x-x,p.z-z);if(d<distance){distance=d;best={x,z,y:a.y+(b.y-a.y)*t,distance:d};}}return best;}
function pgBlocked(o,point,time,s,radius=.8){
 if(o.journey)return pgJourneyBlocked(o,point,time,radius);if(o.architecture)return pgArchitectureBlocked(o,point,radius);
 const p=pgLocal(o,point,time,s),x=p.x,y=p.y,z=p.z,r=radius;
 if(o.style==='extrusion'&&['panel','wire','submerged'].includes(o.kind))return pgExtrusionBlocked(o,p,r);
 if(o.kind==='chamber')return pgCourseParts(o).some(b=>Math.abs(x-b.x)<b.w/2+r&&Math.abs(y-b.y)<b.h/2+r&&Math.abs(z-b.z)<b.d/2+r);
 if(o.kind==='courseTunnel')return pgCourseTunnelBlocked(o,p,r);
 if(o.kind==='tunnel'){
  if(Math.abs(z)>o.length/2+r)return false;const a=pgTunnelSample(o,p),dy=y-a.y,rx=o.width/2,ry=rx+2,q=Math.hypot(a.distance/rx,dy/ry);return dy>=-r&&dy<=ry+r&&q>1-r/rx&&q<1+r/rx||a.distance<rx&&Math.abs(dy+.2)<r*.4;
 }
 if(o.kind==='opening'){if(Math.abs(z)>1.5+r||Math.abs(x)>o.radius+2+r||y< -r||y>o.radius*2+4+r)return false;return Math.hypot(x,y-o.radius-2)>o.radius-r;}
 if(o.kind==='arch'){if(Math.abs(z)>1.5+r||y< -r)return false;const d=Math.hypot(x,y);return d>o.radius-r&&d<o.radius+2+r;}
 if(o.kind==='curve'){const radius=o.w*.58,angle=(Math.atan2(x,z)+Math.PI*2)%(Math.PI*2);return y>-r&&y<o.h+r&&angle>Math.PI*.3&&angle<Math.PI*1.7&&Math.abs(Math.hypot(x,z)-radius)<r+.25;}
 if(o.kind==='blob')return Math.pow(x/(o.w*.54+r),2)+Math.pow((y-o.w*.38)/(o.w*.45+r),2)+Math.pow(z/(o.w*.54+r),2)<1;
 if(o.kind==='ramp'||o.kind==='hinge'){const angle=-(o.kind==='ramp'?1:o.fallen)*Math.PI/3,c=Math.cos(angle),n=Math.sin(angle),v=y*c+z*n,d=-y*n+z*c;return Math.abs(x)<o.w/2+r&&v>-r&&v<o.h+r&&Math.abs(d)<.5+r*.55;}
 if(['platform','stilts'].includes(o.kind))return Math.abs(x)<o.w/2+r&&Math.abs(z)<o.depth/2+r&&Math.abs(y)<o.h/2+r*.45;
 return Math.abs(x)<o.w/2+r&&Math.abs(z)<o.depth/2+r&&y>-r&&y<o.h+r;
}
function pgSurface(plan,index,x,z,y,time){
 let floor=pgGround(plan,x,z);for(const o of index.query(x,z)){
  if(o.architecture){floor=Math.max(floor,pgArchitectureSurface(o,{x,y,z}));continue;}
  const p=pgLocal(o,{x,y,z},time,plan.settings);let local=-Infinity;
  if(['platform','stilts'].includes(o.kind)&&Math.abs(p.x)<=o.w/2&&Math.abs(p.z)<=o.depth/2)local=o.h/2;
  if(o.kind==='ramp'||o.kind==='hinge'&&o.fallen>.25){const angle=(o.kind==='ramp'?1:o.fallen)*Math.PI/3,length=o.h*Math.sin(angle);if(Math.abs(p.x)<o.w/2&&p.z<0&&p.z>-length)local=-p.z/Math.tan(angle)+.5/Math.cos(angle);}
  if(o.kind==='chamber'&&Math.abs(p.x)<=o.w/2&&Math.abs(p.z)<=o.depth/2){local=0;if(p.y>=o.h-1)local=o.h+.6;}
  if(['tunnel','courseTunnel'].includes(o.kind)&&Math.abs(p.z)<=o.length/2){const a=pgTunnelSample(o,p);if(a.distance<o.width/2)local=a.y-.2;}
  const height=local+p.pose.y;if(height<=y+2&&height>floor)floor=height;
 }return floor;
}
function pgResolve(car,previous,plan,index,time){
 if(plan.settings.collision==='ghost')return false;
 const dx=car.x-previous.x,dy=car.y-previous.y,dz=car.z-previous.z,steps=Math.max(1,Math.ceil(Math.hypot(dx,dy,dz)/.55));let last={...previous};
 for(let i=1;i<=steps;i++){
  const p={x:previous.x+dx*i/steps,y:previous.y+dy*i/steps,z:previous.z+dz*i/steps},hit=index.query(p.x,p.z).find(o=>pgBlocked(o,p,time,plan.settings));
  if(hit){
   if(hit.kind==='hinge'&&plan.settings.knockFrequency>0&&plan.settings.interaction!=='key'&&Math.abs(car.speed)>5){hit.tipping=true;}
   const candidates=plan.settings.collision==='slide'?[{x:p.x,y:p.y,z:last.z},{x:last.x,y:p.y,z:p.z}]:[];
   const safe=candidates.find(q=>!index.query(q.x,q.z).some(o=>pgBlocked(o,q,time,plan.settings)));
   Object.assign(car,safe||last);car.speed*=safe?.7:-plan.settings.collisionResponse;car.vx*=.2;car.vz*=.2;car.vy=Math.min(car.vy,0);car.collision=.25;return true;
  }last=p;
 }return false;
}
function pgReachable(plan,index,point,time=0){const floor=pgSurface(plan,index,point.x,point.z,point.y,time),ceiling=Math.max(floor+plan.settings.hoverHeight,pgGround(plan,point.x,point.z)+plan.settings.maxAltitude);return point.y>=floor+.8&&point.y<=ceiling+.1&&!index.query(point.x,point.z).some(o=>pgBlocked(o,point,time,plan.settings,1));}
function pgDestination(o,plan,index){
 const s=plan.settings;let local={x:0,y:3.5,z:o.depth/2+5};
 if(['platform','stilts'].includes(o.kind))local={x:0,y:o.h/2+s.hoverHeight+1,z:0};
 if(o.kind==='tunnel'){const path=pgTunnelTrack(o),p=path.points[Math.floor(path.n/2)];local={x:p.x,y:p.y+3.5,z:p.z};}
 if(o.kind==='opening')local={x:0,y:Math.min(o.radius+2,s.maxAltitude*.6),z:0};
 if(o.kind==='arch')local={x:0,y:Math.min(o.radius*.5,s.maxAltitude*.5),z:0};
 if(o.kind==='ramp')local={x:0,y:o.h*.35+2.8,z:-o.h*.6};
 if(o.kind==='hinge')local={x:0,y:Math.min(o.h*.6,s.maxAltitude*.55),z:3};
 let point=pgWorldPoint(o,local,0,s),relative=true;
 if(!pgReachable(plan,index,point)){
  relative=false;let found=false;for(let ring=1;ring<=8&&!found;ring++)for(let j=0;j<16;j++){const angle=j/16*Math.PI*2,d=8+ring*5,q={x:o.x+Math.sin(angle)*d,z:o.z+Math.cos(angle)*d};q.y=pgGround(plan,q.x,q.z)+s.hoverHeight+1.2;if(pgReachable(plan,index,q)){point=q;found=true;break;}}
  if(!found)throw Error('A photograph could not be placed accessibly. Try a different seed.');
 }
 return{id:'collect-'+o.photoId,photoId:o.photoId,objectId:o.id,index:o.index,local,relative,point,collected:false};
}
function pgTargetPoint(target,plan,time){if(!target.relative)return target.point;const o=plan.objects[target.index];let local=target.local;if(o.kind==='hinge'&&o.fallen){const angle=-o.fallen*Math.PI/3,c=Math.cos(angle),n=Math.sin(angle);local={x:local.x,y:local.y*c-local.z*n,z:local.y*n+local.z*c};}return pgWorldPoint(o,local,time,plan.settings);}
class PGSession{
 constructor(plan){this.plan=plan;this.index=new PGSpatialIndex(plan);this.targets=plan.objects.map(o=>pgDestination(o,plan,this.index));this.spheres=[];this.elapsed=0;this.finished=false;this.score=0;this.respawns=0;this.lastSafe={...plan.spawn};this.contacts=0;
  for(const o of plan.objects){const n=Math.round(plan.settings.sphereFrequency*3);for(let j=0;j<n;j++){
   const destination=this.targets[o.index],base=pgTargetPoint(destination,plan,0),start=pgWorldPoint(o,{x:0,y:3,z:-(o.length||o.depth||20)/2-12},0,plan.settings),t=(j+1)/(n+1),point={x:start.x+(base.x-start.x)*t,y:start.y+(base.y-start.y)*t,z:start.z+(base.z-start.z)*t};
   if(j===n-1&&o.kind==='opening')Object.assign(point,pgWorldPoint(o,{x:0,y:o.radius+2,z:0},0,plan.settings));if(plan.settings.spherePosition==='high')point.y+=plan.settings.maxAltitude*.2;if(plan.settings.spherePosition==='open'){point.x+=o.w*.6;point.y=pgGround(plan,point.x,point.z)+3;}
   if(pgReachable(plan,this.index,point))this.spheres.push({id:'sphere-'+o.index+'-'+j,point,colour:j%3,collected:false,objectId:o.id});
  }}
 }
 step(car,input,dt,time){
  if(!['x','y','z','heading','speed'].every(k=>Number.isFinite(car[k]))){this.respawn(car);return[{type:'respawn'}];}
  for(const o of this.plan.objects)if(o.tipping)o.fallen=Math.min(1,o.fallen+dt*.65);
  const previous={x:car.x,y:car.y,z:car.z};pgDrive(car,input,dt,this.plan,(x,z,y)=>pgSurface(this.plan,this.index,x,z,y,time));if(pgResolve(car,previous,this.plan,this.index,time))this.contacts++;
  if(!this.finished&&this.plan.settings.mode==='collection')this.elapsed+=dt;
  const events=[];for(const target of this.targets)if(!target.collected){const p=pgTargetPoint(target,this.plan,time);if(Math.hypot(car.x-p.x,car.y-p.y,car.z-p.z)<3.2){target.collected=true;events.push({type:'photo',target});}}
  for(const sphere of this.spheres)if(!sphere.collected&&Math.hypot(car.x-sphere.point.x,car.y-sphere.point.y,car.z-sphere.point.z)<2.5){sphere.collected=true;this.score+=[10,20,30][sphere.colour];events.push({type:'sphere',sphere});}
  if(!this.finished&&this.targets.length&&this.targets.every(t=>t.collected)){this.finished=true;events.push({type:'complete'});}
  const b=this.plan.bounds;if(![car.x,car.y,car.z].every(Number.isFinite)||car.x<b.minX-100||car.x>b.maxX+100||car.z<b.minZ-100||car.z>b.maxZ+100||car.y<pgGround(this.plan,car.x,car.z)-20)this.respawn(car);
  if(car.y<pgGround(this.plan,car.x,car.z)+4&&!this.index.query(car.x,car.z).some(o=>pgBlocked(o,car,time,this.plan.settings,3)))this.lastSafe={x:car.x,y:car.y,z:car.z,heading:car.heading};
  return events;
 }
 interact(car,time){if(this.plan.settings.interaction==='bump')return null;const o=this.nearHinge(car,time);if(o)o.tipping=true;return o;}
 nearHinge(car,time){if(this.plan.settings.interactiveFrequency===0)return null;return this.index.query(car.x,car.z).filter(o=>o.kind==='hinge'&&!o.tipping&&Math.abs(pgLocal(o,car,time,this.plan.settings).y)<o.h+4).find(o=>{const p=pgLocal(o,car,time,this.plan.settings);return Math.abs(p.x)<o.w/2+5&&Math.abs(p.z)<9;});}
 respawn(car){Object.assign(car,pgNewCar(this.plan),this.lastSafe);this.respawns++;}
}

let pgSession,pgLastInteraction=false,pgLastRespawn=false,pgLastHUD=0;
function pgChime(kind){const c=pgAudio.context;if(!c||pgState.settings.muted)return;const now=c.currentTime,notes=kind==='complete'?[440,554.37,659.25,880]:kind==='photo'?[554.37,830.61]:[330,495];for(const [i,f]of notes.entries()){const osc=c.createOscillator(),gain=c.createGain();osc.type='sine';osc.frequency.setValueAtTime(f,now+i*.08);gain.gain.setValueAtTime(0,now+i*.08);gain.gain.linearRampToValueAtTime(.085*(pgWorld?.racer?(pgState.settings.racerVolume??.65):1),now+i*.08+.015);gain.gain.exponentialRampToValueAtTime(.001,now+i*.08+.3);osc.connect(gain);gain.connect(c.destination);osc.start(now+i*.08);osc.stop(now+i*.08+.32);osc.onended=()=>{osc.disconnect();gain.disconnect();};}}
function pgDecorateToken(o,group,entry){
 if(o.decorative)return;
 const target=pgSession.targets[o.index],token=new THREE.Group(),photoMesh=new THREE.Mesh(new THREE.PlaneGeometry(3*Math.min(1,entry.photo.w/entry.photo.h),3*Math.min(1,entry.photo.h/entry.photo.w)),new THREE.MeshBasicMaterial({map:entry.texture,side:THREE.DoubleSide}));token.add(photoMesh);const halo=new THREE.Mesh(new THREE.TorusGeometry(2.5,.07,4,24),new THREE.MeshBasicMaterial({color:0xf0dda0}));token.add(halo);group.add(token);group.userData.token=token;token.userData.target=target;
 const marker=new THREE.Mesh(new THREE.OctahedronGeometry(.55,0),new THREE.MeshBasicMaterial({color:0xf2d28d}));marker.position.set(o.w/2+1,2,0);marker.visible=o.kind==='hinge';group.add(marker);group.userData.interactiveMarker=marker;
 for(const sphere of pgSession.spheres.filter(q=>q.objectId===o.id)){const mesh=new THREE.Mesh(new THREE.SphereGeometry(.75,10,6),new THREE.MeshBasicMaterial({color:[0xe66b61,0xf1cf66,0x69a4dd][sphere.colour]}));mesh.userData.sphere=sphere;group.add(mesh);}
}
function pgAnimateTokens(o,g,time){if(o.decorative)return;g.updateMatrixWorld(true);const target=pgSession.targets[o.index],token=g.userData.token;if(token){const p=pgTargetPoint(target,pgWorld,time);token.position.copy(g.worldToLocal(new THREE.Vector3(p.x,p.y,p.z)));token.rotation.y=time*.65-g.rotation.y;token.visible=!target.collected;}if(g.userData.interactiveMarker)g.userData.interactiveMarker.visible=o.kind==='hinge'&&!o.tipping;for(const child of g.children)if(child.userData.sphere){const q=child.userData.sphere;child.visible=!q.collected;child.position.copy(g.worldToLocal(new THREE.Vector3(q.point.x,q.point.y,q.point.z)));}}
function pgStartSession(){document.body.classList.toggle('racing',!!pgWorld.racer);document.body.classList.toggle('race-active',false);pg$('camera-button').hidden=!pgWorld.racer;pg$('explore-touch').hidden=!(pgMobileProfile&&pgWorld.explore);pgState.touchStop=false;if(pgWorld.racer){pgRacerBegin();return;}pg$('racer-panel').hidden=true;pg$('racer-reveal').hidden=true;if(!pgSession||pgSession.plan!==pgWorld)pgSession=new PGSession(pgWorld);pgView.decorate=pgDecorateToken;pgView.animate=pgAnimateTokens;for(const [id,g]of pgView.groups)if(g.userData.lod!=='far'&&!g.userData.token)pgDecorateToken(g.userData.structure,g,pgView.entries.get(g.userData.structure.photoId));pgLastInteraction=pgLastRespawn=false;pg$('help').innerHTML=pgMobileProfile&&pgWorld.explore?'HOLD & DRAG — FLY · LEFT / RIGHT — STEER<br>UP / DOWN — CLIMB / DIVE · RELEASE — COAST':(pgWorld.settings.flightModel==='experimental'?(pgWorld.settings.experience==='explore'?'EXPLORE · W / ↑ — THRUST · S / ↓ — SLOW · SHIFT — STOP<br>← / → OR A / F — STEER · SPACE — CLIMB · C — DIVE · RELEASE — COAST<br><span>V — CAMERA · D — DEVELOPMENT · R — RESPAWN · Drag to look · Scroll to zoom · Esc to pause</span>':'AUTOMATIC FLIGHT · ← / → OR A / F — STEER &nbsp; SPACE — CLIMB · C — DIVE &nbsp; S / ↓ — COAST · SHIFT — BRAKE<br><span>W / ↑ — ACCELERATE · RELEASE SPACE / C — LEVEL &nbsp; V — CAMERA · D — DEVELOPMENT · R — RESPAWN · Drag to look · Scroll to zoom · Esc to pause</span>'):'ARROWS / W,S,A,F — DRIVE &nbsp; SPACE — RISE · RELEASE — DESCEND &nbsp; SHIFT — BRAKE<br><span>E — TIP A MARKED PHOTO &nbsp; R — RESPAWN &nbsp; V — CAMERA · D — DEVELOPMENT · H — HEADLIGHTS · Drag to look · Scroll to zoom · Esc to pause</span>');}
function pgGameStep(input,dt){if(pgWorld.racer){pgRacerStep(input,dt);return;}
 pgState.time+=dt;const k=pgState.keys;if(k.KeyE&&!pgLastInteraction){if(pgSession.interact(pgCar,pgState.time))pgNotice('A photograph is becoming a ramp.');}pgLastInteraction=!!k.KeyE;if(k.KeyR&&!pgLastRespawn){pgSession.respawn(pgCar);pgView.trail.clear();pgNotice('Back on familiar ground.');}pgLastRespawn=!!k.KeyR;
 for(const event of pgSession.step(pgCar,input,dt,pgState.time)){
  if(event.type!=='contact')pgChime(event.type);if(event.type==='photo')pgNotice(pgWorld.explore?event.target.name.toUpperCase()+' · +100':'PHOTOGRAPH COLLECTED',false,1600);
  if(pgWorld.explore&&event.type==='photo'){const photo=pgState.photos.find(p=>p.id===event.target.photoId);pg$('racer-reveal').hidden=false;pg$('racer-reward').textContent=event.target.name+' · +100';pg$('racer-photo').hidden=pgState.settings.exploreTokens!=='photo';pg$('racer-photo').src=photo?.thumb||photo?.data||'';pg$('racer-photo').alt=photo?.name||'';pgSession.revealUntil=pgState.time+1.2;}
  if(event.type==='complete'){
   const collection=pgState.settings.mode==='collection';let best='';if(collection){const key='flatpack-playground-best:'+pgWorld.signature;try{const old=Number(localStorage.getItem(key))||Infinity;if(pgSession.elapsed<old){localStorage.setItem(key,String(pgSession.elapsed));best='Personal best.';}else best='Best: '+formatTime(old);}catch{best='Best time storage unavailable.';}}
   pgNotice(collection?'EVERY PHOTOGRAPH. '+formatTime(pgSession.elapsed)+' · '+best:'EVERY PHOTOGRAPH. Keep exploring.',false,15000);
  }
 }
}
function pgUpdateHUD(){if(!pgSession)return;if(pgWorld.racer){pg$('collection-count').textContent=pgSession.score+' POINTS';pg$('timer').textContent=Math.floor(pgCar.z)+' m';pg$('sphere-score').textContent='BEST '+pgSession.best;pg$('interaction').textContent='';return;}if(pgWorld.explore){if(pgState.time>(pgSession.revealUntil||0))pg$('racer-reveal').hidden=true;pg$('collection-count').textContent=pgSession.tokens.filter(t=>t.collected).length+' / '+pgSession.tokens.length+' DISCOVERIES';pg$('timer').textContent=Math.floor(pgSession.score)+' POINTS';pg$('sphere-score').textContent=pgState.settings.exploreReflectionRestoration?'HULL '+Math.round(pgSession.health)+'%':'';pg$('interaction').textContent='';return;}if(pgWorld.architecture){pg$('collection-count').textContent=pgState.settings.experience.toUpperCase();pg$('timer').textContent='';pg$('sphere-score').textContent='';pg$('interaction').textContent='';return;}pg$('collection-count').textContent=pgSession.targets.filter(t=>t.collected).length+' / '+pgSession.targets.length+' PHOTOGRAPHS';pg$('timer').textContent=pgState.settings.mode==='collection'?formatTime(pgSession.elapsed):'';pg$('sphere-score').textContent=pgState.settings.sphereFrequency?pgSession.score+' POINTS':'';pg$('interaction').textContent=!pgState.paused&&pgState.settings.interaction!=='bump'&&pgSession.nearHinge(pgCar,pgState.time)?'E — TIP THIS PHOTOGRAPH':'';}

// The course tunnel renderer and collider use the SAME facets (including the floor).
function pgCourseTunnelBlocked(o,p,r){
 if(!o.courseCollision){const {v,indices}=pgCourseTunnelData(o),bins=new Map();for(let i=0;i<indices.length;i+=3){const points=indices.slice(i,i+3).map(k=>new THREE.Vector3(v[k*3],v[k*3+1],v[k*3+2])),triangle=new THREE.Triangle(...points),min=Math.min(...points.map(p=>p.z)),max=Math.max(...points.map(p=>p.z));for(let z=Math.floor(min/8);z<=Math.floor(max/8);z++){if(!bins.has(z))bins.set(z,[]);bins.get(z).push(triangle);}}o.courseCollision={bins,point:new THREE.Vector3(),closest:new THREE.Vector3()};}
 const c=o.courseCollision;c.point.set(p.x,p.y,p.z);for(let z=Math.floor((p.z-r)/8);z<=Math.floor((p.z+r)/8);z++)for(const triangle of c.bins.get(z)||[]){triangle.closestPointToPoint(c.point,c.closest);if(c.point.distanceToSquared(c.closest)<r*r)return true;}return false;
}

// A low-cost capsule lattice covers the 4.2 m wide, 5.2 m long hull. Decorative
// cargo and personal photos never change this footprint.
const PG_HULL_POINTS=[[0,.45,0],[1.55,.4,-1.4],[-1.55,.4,-1.4],[1.6,.4,.5],[-1.6,.4,.5],[.7,.3,1.8],[-.7,.3,1.8],[0,.35,2.2],[0,.35,-2.1],[0,.75,-.5]];
function pgRacerBodyBlocked(o,p,time,s,heading){if(o.nonColliding||!pgBlocked(o,p,time,s,3.1))return false;const c=Math.cos(heading),sn=Math.sin(heading);return PG_HULL_POINTS.some(([x,y,z])=>pgBlocked(o,{x:p.x+x*c+z*sn,y:p.y+y,z:p.z-x*sn+z*c},time,s,.5));}

function pgRacerDrive(car,input,dt,plan){
 dt=clamp(dt,0,1/60);const s=plan.settings,h=PG_RACER_HANDLING[s.racerHandling]||PG_RACER_HANDLING.balanced,target=clamp(input.steer||0,-1,1),oldY=car.y;
 car.steer+=(target-car.steer)*(1-Math.exp(-dt*h.input));car.speed+=(pgRacerSpeed(car.z,s)-car.speed)*(1-Math.exp(-dt*1.5));
 // Steering changes heading; releasing a thumb stops turning, never follows the
 // course or pauses. No braking or manual-height action is required or applied.
 car.yawRate=(car.yawRate||0)+(car.steer*pgRacerTurnRate(car.speed,s,h)-(car.yawRate||0))*(1-Math.exp(-dt*h.response));
 car.heading=clamp(car.heading+car.yawRate*dt,-1.12,1.12);car.vx=Math.sin(car.heading)*car.speed;car.vz=Math.cos(car.heading)*car.speed;
 car.x+=car.vx*dt;car.z+=car.vz*dt;car.y=(plan.journey?pgJourneyElevation(car.z,s):0)+6;car.vy=(car.y-oldY)/Math.max(dt,.001);car.racerHeight=car.hoverHeight=6;
 const pitch=plan.journey?Math.atan(pgJourneyFrame(car.z,s).grade*Math.cos(car.heading)):0;
 car.pitch+=(pitch-car.pitch)*(1-Math.exp(-dt*9));car.roll+=(-car.steer*h.bank-car.roll)*(1-Math.exp(-dt*7));car.grounded=false;return car;
}
class PGRacerSession{
 constructor(plan){this.plan=plan;this.motionObjects=plan.decorations.filter(o=>o.choreography);for(const o of this.motionObjects)delete o.motionStarted;this.nearMissSeen=new Set();this.index=new PGSpatialIndex(plan);this.targets=[];this.spheres=[];this.tokens=plan.collectibles.map(t=>({...t,collected:false,missed:false}));this.elapsed=0;this.score=0;this.points=0;this.streak=0;this.album=[];this.collected=0;this.status='ready';this.finished=false;this.contacts=0;this.respawns=0;this.best=0;}
 start(){this.status='running';}
 refreshCourse(z){if(!pgEnsureRacerCourse(this.plan,z))return false;const old=new Map(this.tokens.map(t=>[t.id,t]));this.tokens=this.plan.collectibles.map(t=>old.get(t.id)||({...t,collected:false,missed:false}));this.index=new PGSpatialIndex(this.plan);this.motionObjects=this.plan.decorations.filter(o=>o.choreography);const resident=new Set(this.plan.decorations.map(o=>o.id));this.nearMissSeen=new Set([...this.nearMissSeen].filter(id=>resident.has(id)));return true;}
 step(car,input,dt){if(this.status!=='running')return[];this.refreshCourse(car.z);pgActivateChoreography(this.motionObjects,car.z,this.elapsed,car.speed);const previous={x:car.x,y:car.y,z:car.z,heading:car.heading},startTime=this.elapsed;pgRacerDrive(car,input,dt,this.plan);this.elapsed+=dt;const events=[],motionSpeed=this.index.query(car.x,car.z).reduce((n,o)=>Math.max(n,pgMotionSpeedBound(o)),0),steps=Math.max(1,Math.ceil((Math.hypot(car.x-previous.x,car.y-previous.y,car.z-previous.z)+motionSpeed*dt)/.35));
  for(let i=1;i<=steps;i++){const t=i/steps,p={x:previous.x+(car.x-previous.x)*t,y:previous.y+(car.y-previous.y)*t,z:previous.z+(car.z-previous.z)*t};if(!Number.isFinite(p.x+p.y+p.z)||this.index.query(p.x,p.z).some(o=>pgRacerBodyBlocked(o,p,startTime+dt*t,this.plan.settings,previous.heading+(car.heading-previous.heading)*t))){Object.assign(car,p);car.speed=car.vx=car.vy=car.vz=0;this.status='crashed';this.finished=true;this.contacts++;events.push({type:'crash'});break;}}
  if(this.status!=='running')return events;
  if(this.plan.settings.racerNearMiss&&Math.floor(this.elapsed*10)!==this.nearTick){this.nearTick=Math.floor(this.elapsed*10);const near=this.index.query(car.x,car.z).find(o=>!o.nonColliding&&!this.nearMissSeen.has(o.id)&&pgBlocked(o,car,this.elapsed,this.plan.settings,3.6));if(near){this.nearMissSeen.add(near.id);this.points+=25;events.push({type:'nearMiss',reward:25});}}
  for(const t of this.tokens){if(t.collected||t.missed)continue;const dz=car.z-previous.z,u=clamp((t.z-previous.z)/(dz||1),0,1),x=previous.x+(car.x-previous.x)*u,y=previous.y+(car.y-previous.y)*u,z=previous.z+dz*u;if(Math.hypot(x-t.x,y-t.y,z-t.z)<2.5*(this.plan.settings.collectibleSize||1)){t.collected=true;this.collected++;this.streak=Math.min(5,this.streak+1);const tier=t.riskTier??(t.risky?1:0),reward=([this.plan.settings.commonValue||100,this.plan.settings.rareValue||200,this.plan.settings.riskValue||450][tier])+25*(this.streak-1);this.points+=reward;if((t.hall||this.plan.settings.collectibleStyle==='photo'||this.plan.settings.racerTreatment!=='world')&&!this.album.includes(t.photoId)){this.album.push(t.photoId);if(this.album.length>48)this.album.shift();}events.push({type:'photo',token:t,reward});}else if(t.z<car.z-4){t.missed=true;this.streak=0;}}
  this.score=this.points+Math.floor(Math.max(0,car.z)/10);if(this.status==='running'&&!this.plan.settings.racerEndless&&car.z>=this.plan.finish){this.status='finished';this.finished=true;car.speed=0;events.push({type:'complete'});}return events;
 }
}
function pgRacerBestKey(){return'thumbdrive-racer-best-v023:'+pgWorld.signature;}
function pgRacerRememberBest(){try{pgSession.best=Math.max(pgSession.best,pgSession.score);localStorage.setItem(pgRacerBestKey(),String(pgSession.best));}catch{}}
function pgRacerPanel(){document.body.classList.toggle('race-active',!!pgWorld?.racer&&pgSession.status==='running'&&!pgState.paused&&!pgView.development);const panel=pg$('racer-panel');if(!pgWorld?.racer){panel.hidden=true;pg$('racer-reveal').hidden=true;return;}panel.hidden=pgSession.status==='running'||pgView.development||pgState.paused||!pg$('photo-panel').hidden;pg$('racer-title').textContent=pgSession.status==='ready'?'THUMBDRIVE RACER':pgSession.status==='crashed'?'TRY ANOTHER LINE.':'COURSE COMPLETE.';pg$('racer-description').textContent=pgSession.status==='ready'?'Steer through openings. Collect spheres. In Mirror Zones, collect upright photographs and avoid mirrored structures.':`${pgSession.score} POINTS · BEST ${pgSession.best}`;pg$('racer-go').textContent=pgSession.status==='ready'?'RACE':'RACE AGAIN';const album=pg$('racer-album');album.replaceChildren();if(pgSession.status!=='ready')for(const id of pgSession.album){const p=pgState.photos.find(p=>p.id===id);if(!p)continue;const img=document.createElement('img');img.src=p.thumb||p.data;img.alt=p.name;album.append(img);}}
function pgRacerRestart(){if(!pgWorld?.racer||pgState.busy)return;pgNotice('');pgRacerInput?.reset();pgCar=pgNewCar(pgWorld);pgRacerPrevious=null;pgState.time=0;pgAccumulator=0;pgState.keys={};pgState.touch=null;pgEnsureRacerCourse(pgWorld,0);pgSession=new PGRacerSession(pgWorld);try{pgSession.best=Number(localStorage.getItem(pgRacerBestKey()))||0;}catch{}pgSession.start();pgState.paused=false;pgState.pauseReason=null;pg$('pause-button').textContent='Ⅱ';pgView.development=false;pgView.orbit=pgView.tilt=0;pgView.zoom=1;pgView.trail.clear();pgView.camera.position.set(pgCar.x,pgCar.y+3,pgCar.z-10);pg$('options-panel').hidden=pg$('pause-panel').hidden=true;pg$('racer-reveal').hidden=true;pgAudio.unlock();pgRacerPanel();pgView.stream(pgCar,true).catch(pgFail);}
function pgRacerBegin(){try{pgSession.best=Number(localStorage.getItem(pgRacerBestKey()))||0;}catch{}pg$('help').innerHTML='← / → OR A / F — STEER · R — RESTART<br><span>AUTOMATIC SPEED & ELEVATION · D — OPTIONS · Esc — PAUSE</span>';if(pgMobileProfile)pg$('help').textContent='DRAG LEFT / RIGHT TO STEER · LIFT TO STOP TURNING';pg$('resume').textContent='RESUME';pg$('racer-photos').onclick=()=>pg$('photos-button').click();pg$('racer-options').onclick=()=>pgDevelopment(true);pg$('racer-go').onclick=pgRacerRestart;pgRacerPanel();}
function pgRacerStep(input,dt){
 if(pgSession.status!=='running')return;pgState.time+=dt;
 for(const event of pgSession.step(pgCar,input,dt)){
  if(event.type==='photo'){
   pgChime('photo');pgSession.photoReveal=pgPhotoRewardState(pgSession.photoReveal,event.token,pgState.time,pgState.settings);pgSession.rewardUntil=pgState.time+1.2;
   pg$('racer-reward').textContent='+'+event.reward+(event.token.riskTier===2?' · HIGH RISK':pgSession.streak>1?' · '+pgSession.streak+' IN A ROW':'');
   const photo=pgState.photos.find(p=>p.id===pgSession.photoReveal?.photoId);if(photo){pg$('racer-photo').src=photo.thumb||photo.data;pg$('racer-photo').alt=photo.name;}
  }else if(event.type==='nearMiss'){pg$('racer-reward').textContent='+25 · NEAR MISS';pgSession.rewardUntil=pgState.time+.7;}
  else if(event.type==='crash'||event.type==='complete'){pgChime(event.type);pgRacerRememberBest();pgRacerPanel();pg$('racer-reveal').hidden=true;return;}
 }
 const opacity=pgPhotoRewardOpacity(pgSession.photoReveal,pgState.time);pg$('racer-photo').hidden=opacity===0||pgView.cameraMode!=='dashboard';pg$('racer-photo').style.opacity=String(opacity);pg$('racer-photo').style.transform='translateY('+((1-opacity)*-8)+'px)';pg$('racer-reward').hidden=pgState.time>(pgSession.rewardUntil||0);pg$('racer-reveal').hidden=opacity===0&&pg$('racer-reward').hidden;
}


function pgExploreClear(plan,index,p,r=1.05){return !index.query(p.x,p.z,p.y,r).some(o=>pgBlocked(o,p,0,plan.settings,r));}
function pgExploreResolve(car,previous,plan,index){
 if(plan.settings.collision==='ghost')return false;
 const delta={x:car.x-previous.x,y:car.y-previous.y,z:car.z-previous.z},n=Math.max(1,Math.ceil(Math.hypot(delta.x,delta.y,delta.z)/.4));let last={...previous};
 for(let i=1;i<=n;i++){
  const p=Object.fromEntries(['x','y','z'].map(k=>[k,previous[k]+delta[k]*i/n]));
  if(!pgExploreClear(plan,index,p)){
   const blocked=[];if(plan.settings.collision==='slide')for(const axis of ['x','y','z']){const q={...last,[axis]:p[axis]};if(pgExploreClear(plan,index,q))last=q;else blocked.push(axis);}
   Object.assign(car,last);car.speed=Math.max(0,car.speed*.3);for(const axis of ['x','y','z'])car['v'+axis]=blocked.includes(axis)?0:car['v'+axis]*.3;
   car.collision=.25;return true;
  }last=p;
 }return false;
}
// Sweep from the vehicle to the desired camera, using the actual hulls. Running
// this again after smoothing prevents the camera cutting across an inside corner.
function pgExploreCameraPosition(plan,index,car,desired){
 const origin={x:car.x,y:car.y+.45,z:car.z},delta={x:desired.x-origin.x,y:desired.y-origin.y,z:desired.z-origin.z},length=Math.hypot(delta.x,delta.y,delta.z),n=Math.max(1,Math.ceil(length/.4));let safe=origin;
 for(let i=1;i<=n;i++){const p=Object.fromEntries(['x','y','z'].map(k=>[k,origin[k]+delta[k]*i/n]));if(!pgExploreClear(plan,index,p,.4)||p.y<pgGround(plan,p.x,p.z)+.5)break;safe=p;}return safe;
}
class PGExploreSession extends PGSession{
 constructor(plan){super(plan);this.safeTimer=0;this.tokens=plan.collectibles.map(t=>({...t,collected:false}));this.targets=this.tokens;this.nearMissScore=0;this.health=100;this.hitCooldown=0;}
 step(car,input,dt,time=0){
  if(!['x','y','z','heading','speed'].every(k=>Number.isFinite(car[k]))){this.respawn(car);return[{type:'respawn'}];}
  const previous={x:car.x,y:car.y,z:car.z};
  // Ground hovering and physical slab collisions are independent. No phantom
  // roof/floor can snap the vehicle out of an interior chamber.
  pgDrive(car,input,dt,this.plan);const hit=pgExploreResolve(car,previous,this.plan,this.index);if(hit)this.contacts++;
  this.elapsed+=dt;this.safeTimer+=dt;const b=this.plan.bounds;
  if(car.x<b.minX||car.x>b.maxX||car.z<b.minZ||car.z>b.maxZ||car.y<pgGround(this.plan,car.x,car.z)-5){this.respawn(car);return[{type:'respawn'}];}
  if(this.safeTimer>1&&!hit&&pgExploreClear(this.plan,this.index,car,3)){this.lastSafe={x:car.x,y:car.y,z:car.z,heading:car.heading};this.safeTimer=0;}
  const events=hit?[{type:'contact'}]:[];this.hitCooldown=Math.max(0,this.hitCooldown-dt);
  if(hit&&this.hitCooldown===0){if(this.plan.settings.exploreReflectionRestoration)this.health=Math.max(0,this.health-8);this.hitCooldown=.7;}
  for(const t of this.tokens)if(!t.collected){const dx=car.x-previous.x,dy=car.y-previous.y,dz=car.z-previous.z,len=dx*dx+dy*dy+dz*dz,u=len?Math.max(0,Math.min(1,((t.x-previous.x)*dx+(t.y-previous.y)*dy+(t.z-previous.z)*dz)/len)):0;if(Math.hypot(previous.x+dx*u-t.x,previous.y+dy*u-t.y,previous.z+dz*u-t.z)<3.5){t.collected=true;this.score+=t.value;events.push({type:'photo',target:t});}}
  if(this.plan.settings.exploreNearMiss&&!hit&&car.speed>12&&!pgExploreClear(this.plan,this.index,car,4)){const points=dt*Math.min(40,car.speed*.4);this.nearMissScore+=points;this.score+=points;}
  if(this.plan.settings.exploreReflectionRestoration){const m=this.plan.decorations.find(o=>o.material==='mirror'),dy=m?m.y+m.h/2-car.y:0,dx=m?m.x-car.x:0,dz=m?m.z-car.z:0,distance=Math.hypot(dx,dy,dz),dot=(dx*Math.sin(car.heading)*Math.cos(car.pitch)+dy*Math.sin(car.pitch)+dz*Math.cos(car.heading)*Math.cos(car.pitch))/Math.max(.001,distance);
   if(m&&distance<35&&dot>.8){let visible=true;for(let u=.1;u<.9;u+=.1){const p={x:car.x+dx*u,y:car.y+dy*u,z:car.z+dz*u};if(this.index.query(p.x,p.z,p.y,.15).some(o=>o!==m&&pgBlocked(o,p,0,this.plan.settings,.15))){visible=false;break;}}if(visible)this.health=Math.min(100,this.health+dt*12);}
  }return events;
 }
}

// Stable in-page colour editing: moving controls on change closed native pickers.
function pgHSV(h,s,v){const f=n=>{const k=(n+h/60)%6;return v-v*s*Math.max(0,Math.min(k,4-k,1));};return'#'+[f(5),f(3),f(1)].map(x=>Math.round(x*255).toString(16).padStart(2,'0')).join('');}
function pgColourHSV(hex){const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255),v=Math.max(r,g,b),m=Math.min(r,g,b),d=v-m;return{h:d?((v===r?(g-b)/d:v===g?(b-r)/d+2:(r-g)/d+4)*60+360)%360:0,s:v?d/v:0,v};}
function pgAttachColourPicker(row,input,key,label){
 const button=document.createElement('button');button.type='button';button.className='colour-open';button.textContent='SHOW COLOUR';button.setAttribute('aria-label','Edit '+label+' spectrum');row.append(button);const swatch=value=>{button.style.background=value;const [r,g,b]=[1,3,5].map(i=>parseInt(value.slice(i,i+2),16));button.style.color=.2126*r+.7152*g+.0722*b<130?'#fff9e8':'#243b35';};swatch(pgState.settings[key]);
 button.onclick=e=>{e.preventDefault();if(pg$('colour-dialog'))pg$('colour-dialog').remove();const dialog=document.createElement('section');dialog.id='colour-dialog';dialog.setAttribute('role','dialog');dialog.setAttribute('aria-label',label+' spectrum');dialog.innerHTML='<div class="colour-heading"><strong>'+label+'</strong><button id="colour-done" type="button">DONE</button></div><div id="colour-spectrum" role="slider" tabindex="0" aria-label="Saturation and brightness"><i id="colour-marker"></i></div><label>Hue<input id="colour-hue" aria-label="Hue" type="range" min="0" max="359" step="1"></label><label>Hex colour<input id="colour-hex" aria-label="Hex colour" type="text" maxlength="7"></label><p>Drag freely to preview. Choose DONE to close.</p>';document.body.append(dialog);let hsv=pgColourHSV(pgState.settings[key]),drag=false;
  const paint=()=>{pg$('colour-spectrum').style.background='linear-gradient(to top,#000,transparent),linear-gradient(to right,#fff,'+pgHSV(hsv.h,1,1)+')';pg$('colour-marker').style.left=hsv.s*100+'%';pg$('colour-marker').style.top=(1-hsv.v)*100+'%';pg$('colour-hue').value=hsv.h;pg$('colour-hex').value=pgHSV(hsv.h,hsv.s,hsv.v);};
  const apply=()=>{const value=pgHSV(hsv.h,hsv.s,hsv.v);input.value=value;pgState.settings[key]=value;if(pgState.settings.autoLock)pgState.settings.settingLocks={...pgState.settings.settingLocks,[key]:true};pgApplySettings([key]);swatch(value);paint();};
  pgRecordSettings();const area=pg$('colour-spectrum'),move=e=>{const r=area.getBoundingClientRect();hsv.s=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width));hsv.v=1-Math.max(0,Math.min(1,(e.clientY-r.top)/r.height));apply();};area.addEventListener('pointerdown',e=>{e.preventDefault();drag=true;area.setPointerCapture(e.pointerId);move(e);});area.addEventListener('pointermove',e=>{if(drag)move(e);});for(const event of ['pointerup','pointercancel'])area.addEventListener(event,()=>drag=false);
  area.addEventListener('keydown',e=>{const d=.02;if(e.key==='ArrowLeft')hsv.s-=d;else if(e.key==='ArrowRight')hsv.s+=d;else if(e.key==='ArrowUp')hsv.v+=d;else if(e.key==='ArrowDown')hsv.v-=d;else return;e.preventDefault();hsv.s=Math.max(0,Math.min(1,hsv.s));hsv.v=Math.max(0,Math.min(1,hsv.v));apply();});
  pg$('colour-hue').oninput=e=>{hsv.h=Number(e.target.value);apply();};pg$('colour-hex').oninput=pg$('colour-hex').onchange=e=>{if(/^#[\da-f]{6}$/i.test(e.target.value)){hsv=pgColourHSV(e.target.value);apply();}};pg$('colour-done').onclick=()=>{dialog.remove();pgRefreshOptions();pgFlushPreferences();};paint();
 };
}


// [key, label, min, max, step, endpoints] or [key, label, choices/type].
const PG_CONTROLS={
 EXPLORE:[['explorePreset','Formation',Object.keys(PG_EXPLORE_PRESETS)],['exploreTreatment','Material treatment',['photographic','abstract','hybrid']],['explorePalette','Palette',['quarry','chalk','dusk','photographs','custom']]],
 'EXPLORE · STRUCTURE':[['exploreFragmentSize','Fragment size',.5,2,.1,'Small fragments|Broad pieces'],['exploreLayering','Horizontal layering',0,1,.05,'Open levels|Many thin layers'],['exploreThickness','Layer thickness',.5,1.6,.05,'Delicate|Substantial']],
 'EXPLORE · CUSTOM PALETTE':[['exploreColour','Main mass','colour'],['exploreColour2','Layer accents','colour'],['exploreWire','Frameworks','colour'],['exploreAccent','Discoveries','colour']],
 'EXPLORE · PLAY':[['exploreTokens','Discoveries',['photo','geometric','none']],['exploreNearMiss','Near-miss scoring experiment','boolean'],['exploreReflectionRestoration','Mirror restoration experiment','boolean']],
 'RACER · MOBILE':[['racerTouchBrake','Optional downward braking gesture','boolean']],
 'RACER · FLIGHT':[['racerHandling','Handling',['glide','balanced','precise']],['racerSensitivity','Steering response',.65,1.35,.05,'Gentle|Nimble'],['racerCameraTilt','Gentle cockpit banking','boolean']],
 'RACER · DEPTH':[['horizonColour','Horizon colour','colour'],['hazeIntensity','Haze intensity',0,1,.05,'Clear|Diffused'],['fogDensity','Fog density',0,1,.05,'Far horizons|Deep fog'],['atmosphereBrightness','Atmospheric brightness',.4,1.6,.05,'Dim|Luminous'],['cloudAmount','Soft cloud layers',0,1,.05,'Clear|Layered'],['particleDensity','Airborne fleck density',0,1,.05,'None|Many'],['particleVisibility','Fleck visibility',0,1,.05,'Faint|Clear'],['particleColour','Fleck colour','colour'],['mirrorEncounters','Mirror encounters','boolean'],['mirrorStrength','Mirror intensity',.2,1,.05,'Soft|Polished']],
 'RACER · ENVIRONMENT':[['racerColourMode','Environment colours',['progression','fixed']],['racerAtmosphere','Changing skies, ground and light','boolean'],['racerEffects','Speed atmosphere',0,1,.05,'Quiet|Rushing past']],
 'RACER · AUDIO':[['racerVolume','Sound level',0,1,.05,'Silent|Full'],['muted','Sound','boolean']],
 'RACER · GAMEPLAY':[['racerDifficulty','Difficulty',['easy','normal','hard']],['racerMotion','Architectural choreography',['all','falling-photo','sway-gate','eruption','cascade','falling-arch','shutter','rotating-panels','sliding-walls','parting-wall','hole-wall','incoming-wall','sky-drop','zipper','rotating-cathedral','avalanche','moving-labyrinth','photo-stampede']],['racerBranches','Optional riskier routes','boolean'],['racerNearMiss','Near-miss rewards','boolean'],['mirrorVariant','Mirror Zone photographs',['upright','photo-sphere']],['collectibleStyle','Collectible appearance',['auto','photo','coin','sphere','geometric']],['collectibleSize','Collectible size',.65,1.5,.05,'Small|Prominent'],['collectibleDensity','Collectible density',0,2,.1,'None|Many'],['collectibleVisible','Show collectibles','boolean'],['commonColour','Common colour','colour'],['rareColour','Rare colour','colour'],['riskColour','High-risk colour','colour'],['commonValue','Common points',10,200,10,'Low|High'],['rareValue','Rare points',50,500,10,'Low|High'],['riskValue','High-risk points',100,1200,10,'Low|High']],
 'RACER · PHOTOGRAPHY':[['racerPhotoMode','Photographic architecture',['proportional','intact','hero','smear','stripes','fragment','mixed']],['photoSize','Photograph size',.5,1,.05,'Restrained|Full envelope'],['photoThickness','Structural thickness',.3,2,.1,'Thin|Deep'],['photoFragmentation','Fragmentation',0,1,.05,'Few slabs|Many thin slabs'],['heroSymmetry','Symmetrical hero flanks','boolean']],
 'RACER · ABSTRACT':[['racerAbstractFrequency','Abstract Zone frequency',0,1,.05,'Off|Frequent'],['racerAbstractIntensity','Abstract intensity',0,1,.05,'Recognisable|Diffused'],['racerSolidBalance','Solid colour balance',0,1,.05,'Photographic|Solid'],['racerAbstractColours','Solid colours',['sampled','custom']],['racerAbstractColour','Custom solid colour','colour'],['racerBlurBalance','Blurred surfaces',0,1,.1,'Few|Many'],['racerIntactBalance','Intact photographs',0,1,.1,'Few|Many'],['racerStripeBalance','Colour stripes',0,1,.1,'Few|Many'],['racerSmearBalance','Smeared surfaces',0,1,.1,'Few|Many'],['racerTunnelSkin','Tunnel photographs',['existing','single','opposite']],['racerWorldTheme','Environment sequence',['journey','deep-space','rug']]],
 RACER:[['racerCourse','Course',['combined','journey','original']],['racerHazards','Moving architectural hazards','boolean'],['racerTreatment','Treatment',['hunter','world','hybrid']],['racerPalette','Palette',['modernist','monochrome','gameboy','pastel','desert','acid','industrial','custom']],['racerComplexity','Course complexity',0,1,.05,'Gentle lines|Tighter lines'],['racerDensity','Obstacle density',0,1,.05,'Sparse|Dense'],['racerStartSpeed','Starting speed',18,55,1,'Easy start|Fast start'],['racerProgression','Speed progression',0,1,.05,'Steady|Increasing'],['racerScale','Structural scale',.75,1.5,.05,'Intimate|Monumental'],['racerTunnels','Tunnel frequency',0,2,1,'None|Frequent'],['racerCoverage','Photographic coverage',0,1,.05,'Occasional|Immersive'],['racerEndless','Continue beyond the first course','boolean']],
 'RACER · CUSTOM PALETTE':[['racerColour','Architecture','colour'],['racerColour2','Architecture accent','colour'],['racerWire','Frameworks','colour'],['racerAccent','Collectibles','colour']],
 EXPERIMENTS:[['environmentMode','Environment',['megastructure','racer-course','architecture','original-world','flight-course']],['experience','Experience',['racer','explore']],['flightModel','Flight model',['original','experimental']]],
 ARCHITECTURE:[['architecturePreset','World preset',Object.keys(PG_ARCH_PRESETS)],['openness','Open space',0,1,.05,'Tight passages|Wide valleys'],['photoCoverage','Photographic coverage',0,1,.05,'Occasional|Everywhere'],['skeletalBalance','Solid / skeletal',0,1,.05,'Solid masses|Open frameworks']],
 'ARCHITECTURE · ADVANCED':[['architectureDensity','Structures per cluster',.4,3,.1,'Sparse|Dense'],['architectureScale','Architectural scale',.6,2,.05,'Intimate|Monumental'],['floatingMix','Floating architecture',0,1,.05,'Grounded|Suspended'],['complexity','Interconnection',0,1,.05,'Simple|Labyrinthine'],['beamThickness','Framework thickness',.15,1.5,.05,'Delicate|Substantial']],
 FLIGHT:[['flightSpeed','Forward speed',8,100,1,'Drifting|Fast'],['flightMaxSpeed','Maximum flight speed',20,180,1,'Gentle|Very fast'],['flightSteering','Steering sensitivity',.4,2.8,.05,'Sweeping|Nimble'],['flightPitch','Climb / dive response',.3,2.5,.05,'Gentle|Immediate'],['flightGravity','Dive / climb gravity',0,3,.1,'Weightless|Dramatic'],['flightMomentum','Flight momentum',0,1,.05,'Precise|Drifting'],['flightBanking','Turn banking',0,1.3,.05,'Level|Banked'],['flightBraking','Braking strength',10,90,1,'Gentle|Firm'],['flightCoast','Coasting speed',3,25,.5,'Creeping|Gliding']],
 VEHICLE:[['vehicle','Vehicle',['hover','upright']],['uprightEnabled','Upright photograph','boolean'],['vehiclePhoto','Vehicle photograph','photo'],['uprightSize','Upright photograph size',.25,3,.05,'Tiny|Oversized'],['uprightX','Photograph across',-2,2,.05,'Left|Right'],['uprightY','Photograph height',.4,3,.05,'Low|High'],['uprightZ','Photograph fore / aft',-2,2,.05,'Back|Front'],['vehicleFinish','Body finish',['paint','chrome']],['chromeTint','Chrome tint','colour'],['chromeTintStrength','Tint strength',0,1,.05,'Silver|Tinted'],['bodyColour','Body colour','colour'],['trimColour','Trim colour','colour'],['maxSpeed','Maximum speed',15,160,1,'Gentle|Very fast'],['acceleration','Acceleration',5,45,1,'Unhurried|Eager'],['braking','Braking',10,70,1,'Soft|Firm'],['steering','Steering sensitivity',.4,2.5,.05,'Gentle|Sharp'],['turning','Turning behaviour',.5,1.8,.05,'Sweeping|Tight'],['hoverHeight','Hover height',.6,4,.1,'Skimming|Floating'],['ascentSpeed','Ascent speed',3,32,.5,'Gentle|Rocketing'],['descentSpeed','Descent speed',2,25,.5,'Drifting|Diving'],['maxAltitude','Maximum altitude',4,480,1,'Low ceiling|High above'],['momentum','Momentum',0,.95,.05,'Precise|Drifting'],['collisionResponse','Collision response',0,.85,.05,'Soft stop|Bouncy'],['cameraDistance','Camera distance',7,32,.5,'Close|Distant'],['cameraHeight','Camera height',2,16,.5,'Low|High']],
 DASHBOARD:[['dashboardLayout','Dashboard configuration',['retro','gt','electronic','minimal']],['wheelVisible','Show steering wheel','boolean'],['instrumentColour','Instrument colour','colour'],['instrumentAccent','Instrument accent','colour'],['instrumentBrightness','Instrument brightness',.35,1.5,.05,'Dim|Bright'],['dashboardScale','Dashboard size',.75,1.3,.05,'Small|Large'],['dashboardHeight','Dashboard height',-.18,.12,.01,'Low|High'],['mirror','Rear-view mirror','boolean'],['mirrorSize','Mirror size',.5,1.8,.05,'Small|Large'],['mirrorX','Mirror across',-.6,.6,.025,'Left|Right'],['mirrorY','Mirror height',.25,.8,.025,'Low|High'],['dashboardColour','Dashboard colour','colour'],['dashboardPhotoEnabled','Framed photograph','boolean'],['dashboardPhoto','Photograph','photo'],['dashboardPhotoSize','Photograph size',.25,3,.05,'Tiny|Oversized'],['dashboardPhotoX','Frame across',-.9,.9,.025,'Left|Right'],['dashboardPhotoY','Frame height',-.8,.25,.025,'Low|High'],['frameColour','Frame colour','colour'],['freshener','Scented tree','boolean'],['freshenerColour','Tree colour','colour'],['freshenerSize','Tree size',.4,2,.05,'Small|Large'],['freshenerX','Tree across',-.8,.8,.025,'Left|Right'],['freshenerY','Tree height',.4,1.1,.025,'Low|High'],['dice','Furry dice','boolean'],['diceColour','Dice colour','colour'],['diceSize','Dice size',.4,2,.05,'Small|Large'],['diceX','Dice across',-.8,.8,.025,'Left|Right'],['diceY','Dice height',.4,1.1,.025,'Low|High']],
 PREVIEW:[['smartPreview','SMART PREVIEW','boolean']],
 TRAILS:[['trailColour','Colour','colour'],['trailLength','Length',.3,5,.1,'Brief|Lingering'],['trailThickness','Thickness',.06,1.8,.02,'Thread|Ribbon'],['trailOpacity','Opacity',0,1,.05,'Invisible|Solid'],['trailFade','Fade behaviour',.3,4,.1,'Lingering|Quickly fading']],
 WORLD:[['worldScale','World scale',.6,4,.1,'Intimate|Vast'],['density','Structure density',.35,12,.05,'Wide spaces|Photographic city'],['spacing','Structure spacing',.65,2.5,.05,'Close districts|Open districts'],['smallObjects','Small photographs',0,4,.1,'None|Plentiful'],['largeLandmarks','Large landmarks',0,4,.1,'None|Monumental'],['terrain','Terrain',['void','landscape','mountains','desert','canyon','islands','crater','photo']],['terrainElevation','Terrain elevation',0,2,.05,'Flat|Dramatic'],['mountainHeight','Mountain height',.4,3,.1,'Low peaks|Enormous peaks'],['terrainVariation','Terrain variation',0,100,1,'Calm|Irregular'],['platformFrequency','Floating platforms',0,3,.1,'None|Frequent'],['seed','World seed',0,2147483646,1,'seed']],
 STRUCTURES:[['structureSize','Overall size',.5,2.5,.05,'Small|Monumental'],['sizeVariation','Size variation',0,1.3,.05,'Even|Unexpected'],['skyscraperFrequency','Photographic skyscrapers',0,3,.1,'None|Frequent'],['wireFrequency','Wireframe structures',0,3,.1,'None|Frequent'],['blobFrequency','Organic sculptures',0,3,.1,'None|Frequent'],['openingFrequency','Circular openings',0,3,.1,'None|Frequent'],['openingSize','Opening size',.6,1.8,.05,'Intimate|Enormous'],['rampFrequency','Photographic ramps',0,3,.1,'None|Frequent'],['tunnelFrequency','Photographic tunnels',0,3,.1,'None|Frequent'],['tunnelWidth','Tunnel width',16,55,1,'Wide|Enormous'],['tunnelLength','Tunnel length',30,110,1,'Short|Long'],['tunnelCurve','Tunnel curvature',0,1,.05,'Straight|Sweeping'],['tunnelElevation','Tunnel elevation',0,20,.5,'Level|Rising'],['knockFrequency','Knock-over photographs',0,3,.1,'None|Frequent'],['interactiveFrequency','Transformable photographs',0,3,.1,'None|Frequent'],['rotationFrequency','Rotating structures',0,.6,.02,'None|Some'],['rotationSpeed','Rotation speed',.02,.6,.02,'Almost still|Turning'],['movingFrequency','Moving structures',0,.6,.02,'None|Some'],['movingSpeed','Movement speed',.1,2,.05,'Almost still|Drifting']],
 'PHOTOGRAPHIC TREATMENT':[['extrusionDepth','Photographic depth',.15,2.5,.05,'Thin|Deep'],['extrusionTaper','Extrusion taper',0,.7,.05,'Parallel|Tapered'],['smearSoftness','Smeared edges',0,1,.05,'Sharp streaks|Soft streaks'],['photoDistortion','Photographic distortion',0,1,.05,'Original proportions|Fit architecture'],['treatment','Surface treatment',['mixed','front','repeat','wrap','smear','wirephoto','extrusion']],['stretch','Architectural width',.5,2.5,.05,'Narrow|Stretched'],['proportions','Architectural proportions',.5,2,.05,'Tall|Wide'],['softness','Texture softness',0,60,1,'Sharp|Abstract']],
 'PHOTOGRAPHIC BLUR':[['photoBlur','Photographic blur','boolean'],['blurIntensity','Blur intensity',0,1,.05,'Clear|Abstract'],['blurDistance','Become clear as you approach','boolean'],['blurClearDistance','Clear photograph distance',5,120,1,'Close discovery|Visible sooner'],['blurTransition','Focus transition',5,250,5,'Sudden|Gradual']],
 GROUND:[['groundTreatment','Ground treatment',['solid','grain','grid','tonal','contour','photo','striped','reflective','synthetic']],['groundPhoto','Ground photograph','photo'],['textureScale','Texture scale',2,100,1,'Fine|Broad'],['textureIntensity','Texture intensity',0,1.5,.05,'Quiet|Strong'],['terrainContrast','Terrain contrast',0,2,.05,'Soft|Sculptural'],['gridSpacing','Grid spacing',2,80,1,'Close|Wide'],['groundVariation','Ground colour variation',0,1,.05,'Even|Varied']],
 SKY:[['skyMode','Sky',['solid','gradient2','gradient3','day','sunset','night','photo']],['skyPhoto','Sky photograph','photo'],['skyTop','Upper colour','colour'],['skyMiddle','Middle colour','colour'],['skyBottom','Lower colour','colour'],['skyBalance','Gradient balance',.05,.95,.05,'More upper colour|More lower colour'],['skyDirection','Gradient direction',0,180,1,'Vertical|Reversed']],
 LIGHTING:[['shadows','Shadows','boolean'],['shadowIntensity','Shadow intensity',0,1,.05,'Faint|Deep'],['shadowSoftness','Shadow softness',.5,5,.25,'Crisp|Soft'],['shadowQuality','Shadow quality',['low','medium','high']],['lightDirection','Lighting direction',0,360,1,'Around the landscape|Full circle'],['nightMode','Night mode','boolean'],['headlights','Headlights · H','boolean'],['headlightIntensity','Headlight intensity',.5,8,.25,'Gentle|Bright'],['headlightRange','Headlight range',40,300,5,'Near|Far']],
 ATMOSPHERE:[['skyColour','Sky colour','colour'],['groundColour','Ground colour','colour'],['lighting','Lighting',.25,2,.05,'Quiet|Bright'],['illumination','Photograph illumination',0,.8,.02,'Matte|Glowing'],['colourInfluence','Environmental colour',0,.55,.01,'Natural photos|Immersed in colour']],
 GAMEPLAY:[['mode','Mode',['collection','exploration']],['difficulty','Collection difficulty',0,1,.05,'Easy to reach|Higher destinations'],['sphereFrequency','Scoring spheres',0,3,.25,'None|Plenty'],['spherePosition','Sphere positioning',['routes','high','open']],['interaction','Interactive photographs',['both','key','bump']],['collision','Collision behaviour',['bounce','slide','ghost']],['drawDistance','Viewing distance',180,2400,20,'Intimate|Distant landmarks']]
};
const PG_LABELS={retro:'RETRO',gt:'GT',electronic:'ELECTRONIC',minimal:'MINIMAL',...Object.fromEntries(Object.entries(PG_EXPLORE_PRESETS).map(([k,p])=>[k,p.name])),photographic:'PHOTOGRAPHIC',abstract:'ABSTRACT',quarry:'Quarry greens',chalk:'Warm chalk',dusk:'Muted dusk',photographs:'Sample my photographs',megastructure:'EXPLORE · layered megastructure',hunter:'PHOTO HUNTER',world:'PHOTO WORLD',hybrid:'HYBRID','racer-course':'RACER · new course',modernist:'Muted modernist',gameboy:'Game Boy greens',industrial:'Cool industrial',...Object.fromEntries(Object.entries(PG_ARCH_PRESETS).map(([k,p])=>[k,p.name])),architecture:'New · photographic architecture',racer:'RACER · automatic movement',explore:'EXPLORE · coast and stop',extrusion:'Photographic front + smeared depth','original-world':'Original · procedural world','flight-course':'Experimental · flight course',combined:'Endless photographic journey',journey:'V024 journey / comparison',original:'Original / comparison',experimental:'Experimental · automatic flight',solid:'Solid colour',grain:'Fine grain',grid:'Subtle geometric grid',tonal:'Low-poly tonal variation',contour:'Contour lines',gradient2:'Two-colour gradient',gradient3:'Three-colour gradient',day:'Daytime',sunset:'Sunset',night:'Night',hover:'Aerodynamic hovercraft',upright:'Hover car + upright photograph',wirephoto:'Wireframe + photo face',front:'Front only',mixed:'Mixed treatments',photo:'Photograph',collection:'Collection — timed',exploration:'Exploration — no timer',both:'E key or bump',key:'E key only',bump:'Bump only',ghost:'Pass through',slide:'Slide',bounce:'Bounce',routes:'Traversal routes',high:'Higher routes',open:'Open spaces'};
function pgNormalise(values={}){
 const s={...PG_DEFAULTS};for(const controls of Object.values(PG_CONTROLS))for(const [key,label,type,max,step]of controls){const value=values[key];if(value===undefined)continue;if(typeof type==='number'){if(Number.isFinite(Number(value)))s[key]=clamp(Number(value),type,max);if(step===1)s[key]=Math.round(s[key]);}else if(Array.isArray(type)){if(type.includes(value))s[key]=value;}else if(type==='boolean')s[key]=value===true;else if(type==='colour'){if(/^#[\da-f]{6}$/i.test(value))s[key]=value;}else if(type==='photo'&&typeof value==='string')s[key]=value.slice(0,120);}
 s.settingLocks=Object.fromEntries(Object.entries(values.settingLocks||{}).filter(([k,v])=>v===true&&Object.hasOwn(PG_DEFAULTS,k)));s.autoLock=values.autoLock===true;
 if(values.terrain==='photo'&&values.groundTreatment===undefined)s.groundTreatment='photo';
 s.maxAltitude=Math.max(s.maxAltitude,s.hoverHeight+3);return s;
}
function pgRandomise(settings,category,seed){const r=rng(seed),next={...settings};for(const [key,label,type,max,step]of PG_CONTROLS[category]||[]){if(settings.settingLocks?.[key]||['vehiclePhoto','muted','mode','collision'].includes(key))continue;if(typeof type==='number'){if(key==='seed'){next[key]=Math.floor(r()*999999);continue;}const t=.15+r()*.7;next[key]=Math.round((type+(max-type)*t)/step)*step;}else if(Array.isArray(type))next[key]=type[Math.floor(r()*type.length)];else if(type==='colour')next[key]='#'+[0,1,2].map(()=>Math.floor(80+r()*140).toString(16).padStart(2,'0')).join('');}return pgNormalise(next);}
const PG_LIVE_KEYS=new Set(['racerColourMode','hazeIntensity','horizonColour','fogDensity','atmosphereBrightness','cloudAmount','particleDensity','particleVisibility','particleColour','racerEffects','racerVolume','racerAtmosphere','racerTouchBrake','racerHandling','racerSensitivity','racerCameraTilt','experience','photoDistortion','blurIntensity','blurDistance','blurClearDistance','blurTransition','flightModel','flightSpeed','flightMaxSpeed','flightSteering','flightPitch','flightGravity','flightMomentum','flightBanking','flightBraking','flightCoast','maxSpeed','acceleration','braking','steering','turning','ascentSpeed','descentSpeed','momentum','collisionResponse','cameraDistance','cameraHeight','trailColour','trailLength','trailThickness','trailOpacity','trailFade','rotationSpeed','movingSpeed','skyColour','groundColour','lighting','illumination','colourInfluence','interaction','collision','muted','textureScale','textureIntensity','terrainContrast','gridSpacing','groundVariation','shadowIntensity','shadowSoftness','shadows','shadowQuality','lightDirection','nightMode','headlights','headlightIntensity','headlightRange','skyTop','skyMiddle','skyBottom','skyBalance','skyDirection']);
let pgSettingsTimer,pgQueuedRebuild=false,pgSettingsHistory=[],pgSettingsEdit=false;
function pgRecordSettings(){pgSettingsHistory.push({...pgState.settings});if(pgSettingsHistory.length>30)pgSettingsHistory.shift();pg$('undo-settings').disabled=false;}
function pgApplySettings(keys){
 if(pgState.settings.environmentMode==='megastructure'){if(keys.length===1&&keys[0]==='explorePreset')pgState.settings=pgExplorePreset(pgState.settings,pgState.settings.explorePreset);if(keys.length===1&&keys[0]==='explorePalette')pgState.settings=pgExplorePalette(pgState.settings,pgState.photos);if(keys.length===1&&['exploreColour','exploreColour2','exploreWire','exploreAccent'].includes(keys[0]))pgState.settings.explorePalette='custom';}

 if(pgState.settings.environmentMode==='racer-course'){if(keys.length===1&&['skyColour','groundColour'].includes(keys[0]))pgState.settings.racerColourMode='fixed';if(keys.length===1&&keys[0]==='racerPalette')pgState.settings=pgRacerPalette(pgState.settings);else if(keys.some(k=>['racerColour','racerColour2','racerWire','racerAccent','skyColour','groundColour'].includes(k))&&keys.length===1)pgState.settings.racerPalette='custom';}
 if(keys.length===1&&keys[0]==='environmentMode'&&pgState.settings.environmentMode==='megastructure')pgState.settings=pgExplorePreset(pgExploreInitial(pgState.settings),pgState.settings.explorePreset);
 if(keys.length===1&&keys[0]==='environmentMode'&&pgState.settings.environmentMode==='racer-course')pgState.settings=pgRacerInitial(pgState.settings);
 if(keys.length===1&&(keys[0]==='architecturePreset'||keys[0]==='environmentMode'&&pgState.settings.environmentMode==='architecture'))pgState.settings=pgArchitecturePreset(pgState.settings,pgState.settings.architecturePreset);

 if(keys.length===1&&keys.includes('skyMode'))pgState.settings.nightMode=pgState.settings.skyMode==='night';if(keys.length===1&&keys.includes('nightMode')&&!pgState.settings.nightMode&&pgState.settings.skyMode==='night')pgState.settings.skyMode='day';
 pgState.settings=pgNormalise(pgState.settings);pgQueuePreferences();if(keys.every(k=>PG_LIVE_KEYS.has(k))){Object.assign(pgWorld.settings,pgState.settings);pgView.atmosphere();if(keys.includes('flightModel')||keys.includes('experience')){pgState.keys={};pgCar.pitch=pgCar.roll=0;pgCar.vy=0;pgStartSession();}return;}
 if(keys.every(k=>['dashboardLayout','wheelVisible','instrumentColour','instrumentAccent','instrumentBrightness','dashboardScale','dashboardHeight','mirror','mirrorSize','mirrorX','mirrorY','diceColour','diceSize','diceX','diceY','freshenerSize','freshenerX','freshenerY','dashboardPhotoX','dashboardPhotoY','uprightEnabled','uprightSize','uprightX','uprightY','uprightZ','photoBlur','vehicle','vehiclePhoto','vehicleFinish','chromeTint','chromeTintStrength','bodyColour','trimColour','dashboardColour','dashboardPhotoEnabled','dashboardPhoto','dashboardPhotoSize','frameColour','freshener','freshenerColour','dice','smartPreview','groundTreatment','groundPhoto','skyMode','skyPhoto','drawDistance'].includes(k))){Object.assign(pgWorld.settings,pgState.settings);pgView.stream(pgView.previewPosition(pgCar),true).catch(pgFail);return;}
 clearTimeout(pgSettingsTimer);pgSettingsTimer=setTimeout(()=>{if(pgState.busy){pgQueuedRebuild=true;return;}pgBusy('Rearranging your world…',pgGenerate);},260);
}
let pgLastOptionsMode;
function pgRefreshOptions(){for(const [category,controls]of Object.entries(PG_CONTROLS)){const group=pg$('category-'+category);group.hidden=false;for(const [key]of controls){const row=pg$('control-'+key);row.hidden=false;group.append(row);}}pg$('category-EXPLORE · PLAY').hidden=pgState.settings.environmentMode!=='megastructure';for(const controls of Object.values(PG_CONTROLS))for(const [key]of controls){const el=pg$('setting-'+key);if(!el)continue;if(el.type==='checkbox')el.checked=key==='muted'?!pgState.settings[key]:pgState.settings[key];else el.value=pgState.settings[key];}
 for(const [key]of PG_CONTROLS.FLIGHT)pg$('control-'+key).hidden=pgState.settings.flightModel!=='experimental';for(const key of ['maxSpeed','braking','steering','turning','ascentSpeed','descentSpeed','momentum'])pg$('control-'+key).hidden=pgState.settings.flightModel==='experimental';
 pg$('control-experience').hidden=pgState.settings.flightModel!=='experimental';for(const key of ['flightSpeed','flightCoast'])pg$('control-'+key).hidden=pgState.settings.flightModel!=='experimental'||pgState.settings.experience==='explore';
 for(const key of ['blurIntensity','blurDistance','blurClearDistance','blurTransition'])pg$('control-'+key).hidden=!pgState.settings.photoBlur;for(const key of ['blurClearDistance','blurTransition'])pg$('control-'+key).hidden=!pgState.settings.photoBlur||!pgState.settings.blurDistance;
 const course=pgState.settings.environmentMode==='flight-course',architecture=pgState.settings.environmentMode==='architecture';
 for(const category of ['ARCHITECTURE','ARCHITECTURE · ADVANCED'])pg$('category-'+category).hidden=!architecture;
 for(const key of ['extrusionDepth','extrusionTaper','smearSoftness'])pg$('control-'+key).hidden=!architecture&&pgState.settings.treatment!=='extrusion';
for(const key of ['worldScale','spacing','smallObjects','largeLandmarks','platformFrequency',...PG_CONTROLS.STRUCTURES.map(c=>c[0]).filter(k=>k!=='structureSize')])pg$('control-'+key).hidden=course||architecture;
 const mountain=pg$('control-mountainHeight');if(mountain)mountain.hidden=pgState.settings.terrain!=='mountains';for(const key of ['tunnelWidth','tunnelLength','tunnelCurve','tunnelElevation'])pg$('control-'+key).hidden=course||architecture||pgState.settings.tunnelFrequency===0;for(const key of ['terrainElevation','terrainVariation'])pg$('control-'+key).hidden=['void','photo'].includes(pgState.settings.terrain);for(const key of ['vehiclePhoto','uprightSize','uprightX','uprightY','uprightZ'])pg$('control-'+key).hidden=!(pgState.settings.uprightEnabled||pgState.settings.vehicle==='upright');for(const key of ['dashboardPhoto','dashboardPhotoSize','dashboardPhotoX','dashboardPhotoY','frameColour'])pg$('control-'+key).hidden=!pgState.settings.dashboardPhotoEnabled;for(const key of ['freshenerColour','freshenerSize','freshenerX','freshenerY'])pg$('control-'+key).hidden=!pgState.settings.freshener;for(const key of ['diceColour','diceSize','diceX','diceY'])pg$('control-'+key).hidden=!pgState.settings.dice;for(const key of ['mirrorSize','mirrorX','mirrorY'])pg$('control-'+key).hidden=!pgState.settings.mirror;pg$('control-groundPhoto').hidden=pgState.settings.groundTreatment!=='photo';pg$('control-gridSpacing').hidden=pgState.settings.groundTreatment!=='grid';pg$('control-skyPhoto').hidden=pgState.settings.skyMode!=='photo';for(const key of ['skyTop','skyBottom','skyBalance','skyDirection'])pg$('control-'+key).hidden=!['gradient2','gradient3'].includes(pgState.settings.skyMode);pg$('control-skyMiddle').hidden=pgState.settings.skyMode!=='gradient3';for(const key of ['difficulty','sphereFrequency','spherePosition','interaction','mode','density','stretch','proportions'])pg$('control-'+key).hidden=architecture;pg$('control-sizeVariation').hidden=course;pg$('architecture-actions').hidden=!architecture;pgRefreshVehiclePhotos();const racing=pgState.settings.environmentMode==='racer-course';for(const k of ['vehicleFinish','chromeTint','chromeTintStrength','dashboardLayout','wheelVisible','instrumentColour','instrumentAccent','instrumentBrightness'])pg$('control-'+k).hidden=!racing;if(racing){for(const k of ['chromeTint','chromeTintStrength'])pg$('control-'+k).hidden=pgState.settings.vehicleFinish!=='chrome';}if(pg$('racer-advanced')){if(!racing&&pgState.settings.environmentMode!=='megastructure')pg$('racer-advanced').open=true;}pg$('racer-options').textContent='COURSE OPTIONS';for(const category of ['RACER','RACER · DEPTH','RACER · ABSTRACT','RACER · GAMEPLAY','RACER · PHOTOGRAPHY','RACER · MOBILE','RACER · FLIGHT','RACER · ENVIRONMENT','RACER · AUDIO','RACER · CUSTOM PALETTE'])pg$('category-'+category).hidden=!racing||(category.includes('CUSTOM')&&pgState.settings.racerPalette!=='custom');pg$('control-racerCoverage').hidden=pgState.settings.racerTreatment==='hunter';pg$('category-'+(racing?'RACER':'WORLD')).append(pg$('control-seed'));if(racing){for(const key of ['extrusionDepth','smearSoftness'])pg$('control-'+key).hidden=false;for(const key of ['treatment','stretch','proportions'])pg$('control-'+key).hidden=true;for(const category of ['FLIGHT','WORLD','STRUCTURES','GAMEPLAY'])pg$('category-'+category).hidden=true;for(const key of ['experience','flightModel','maxSpeed','acceleration','braking','steering','turning','hoverHeight','ascentSpeed','descentSpeed','maxAltitude','momentum','collisionResponse'])pg$('control-'+key).hidden=true;}else for(const category of ['FLIGHT','WORLD','STRUCTURES','GAMEPLAY'])pg$('category-'+category).hidden=false;
 if(!racing){pg$('category-GAMEPLAY').append(pg$('control-muted'));pg$('control-muted').hidden=false;}const exploring=pgState.settings.environmentMode==='megastructure';for(const category of ['EXPLORE','EXPLORE · STRUCTURE','EXPLORE · PLAY','EXPLORE · CUSTOM PALETTE'])pg$('category-'+category).hidden=!exploring||(category.includes('CUSTOM')&&pgState.settings.explorePalette!=='custom');
 if(!exploring)pg$('racer-advanced').append(pg$('architecture-actions'));if(exploring){for(const key of ['architectureScale','openness','photoCoverage','seed'])pg$('category-EXPLORE').append(pg$('control-'+key));for(const key of ['architectureDensity','complexity','skeletalBalance','floatingMix','extrusionDepth','extrusionTaper','smearSoftness','beamThickness','photoDistortion','softness','drawDistance']){pg$('category-EXPLORE · STRUCTURE').append(pg$('control-'+key));pg$('control-'+key).hidden=false;}for(const key of ['muted','collision']){pg$('control-'+key).hidden=false;pg$('category-EXPLORE · PLAY').append(pg$('control-'+key));}pg$('architecture-actions').hidden=false;pg$('category-EXPLORE').append(pg$('architecture-actions'));for(const category of ['ARCHITECTURE','ARCHITECTURE · ADVANCED','STRUCTURES','GAMEPLAY','PHOTOGRAPHIC TREATMENT'])pg$('category-'+category).hidden=true;for(const key of ['experience','worldScale','density','spacing','smallObjects','largeLandmarks','platformFrequency','maxAltitude','structureSize'])pg$('control-'+key).hidden=true;pg$('control-photoCoverage').hidden=pgState.settings.exploreTreatment==='abstract';}
 if(pgLastOptionsMode!==pgState.settings.environmentMode){pg$('racer-advanced').open=!racing&&!exploring;pg$('category-EXPLORE').open=exploring;pgLastOptionsMode=pgState.settings.environmentMode;}
 if(racing)for(const key of ['skyTop','skyMiddle','skyBottom','skyMode','skyBalance','skyDirection','horizonColour','racerAtmosphere','racerTouchBrake'])pg$('control-'+key).hidden=true;
 if(typeof pgRefreshEditor==='function')pgRefreshEditor(racing);
 for(const [id,on]of [['choose-explore',exploring],['choose-racer',racing]])pg$(id)?.setAttribute('aria-pressed',String(on));
} 
function pgRefreshVehiclePhotos(){for(const key of ['vehiclePhoto','dashboardPhoto','groundPhoto','skyPhoto']){const select=pg$('setting-'+key);if(!select)continue;select.replaceChildren();for(const p of pgState.photos){const o=document.createElement('option');o.value=p.id;o.textContent=p.name;select.append(o);}select.value=pgState.settings[key]||pgState.photos[0]?.id||'';const image=pg$(key==='vehiclePhoto'?'vehicle-thumb':key+'-thumb');if(image){const p=pgState.photos.find(p=>p.id===select.value)||pgState.photos[0];image.src=p?.thumb||p?.data||'';}}}
function pgSetupOptions(){
 const host=pg$('options-content');host.replaceChildren();const modes=document.createElement('div');modes.className='row';modes.innerHTML='<button id="choose-explore">EXPLORE</button><button id="choose-racer">RACER</button>';host.append(modes);for(const [id,mode]of [['choose-explore','megastructure'],['choose-racer','racer-course']])pg$(id).onclick=()=>{if(pgState.settings.environmentMode===mode)return;pgRecordSettings();pgState.settings.environmentMode=mode;pgApplySettings(['environmentMode']);pgRefreshOptions();};const workflow=document.createElement('div');workflow.innerHTML='<label class="control"><span>Configuration name</span><input id="configuration-name" type="text" maxlength="60" placeholder="My photographic universe"></label><div class="row"><button id="save-configuration">SAVE CONFIGURATION</button><select id="configurations" aria-label="Saved configurations"><option value="">Recall configuration…</option></select></div><button id="duplicate-configuration">DUPLICATE CURRENT PRESET</button><div class="row"><button id="export-world-options">SAVE WORLD FILE</button><button id="load-world-options">OPEN WORLD FILE</button></div><button id="restore-local-world">CONTINUE WORLD SAVED ON THIS MAC</button>';const saved=document.createElement('details'),savedTitle=document.createElement('summary');savedTitle.textContent='SAVED WORLDS & PRESETS';saved.append(savedTitle,workflow);
 const architectureActions=document.createElement('div');architectureActions.id='architecture-actions';architectureActions.className='row';architectureActions.innerHTML='<button id="new-architecture-seed">NEW SEED</button><button id="reset-architecture-preset">RESET THIS PRESET</button>';const undoRow=document.createElement('div');undoRow.className='row';undoRow.innerHTML='<button id="undo-settings" disabled>UNDO CHANGE</button><button id="reset-all">RESET ALL</button>';host.append(undoRow);

 for(const [category,controls]of Object.entries(PG_CONTROLS)){
  if(category==='ARCHITECTURE · ADVANCED'){host.append(architectureActions,saved);}
  const details=document.createElement('details'),summary=document.createElement('summary');details.id='category-'+category;summary.textContent=category;summary.addEventListener('click',()=>pgView.focus(controls[0][0],category,pgCar));details.append(summary);if(category==='RACER'||!pgWorld?.racer&&(category==='EXPERIMENTS'||category==='ARCHITECTURE'))details.open=true;
  const actions=document.createElement('div');actions.className='row';for(const action of ['Reset','Randomise']){const b=document.createElement('button');b.textContent=action.toUpperCase();b.onclick=()=>{pgRecordSettings();pgState.settings=action==='Reset'?{...pgState.settings,...Object.fromEntries(controls.map(([k])=>[k,PG_DEFAULTS[k]]))}:pgRandomise(pgState.settings,category,Date.now()%2147483647);pgApplySettings(controls.map(([k])=>k));pgRefreshOptions();};actions.append(b);}details.append(actions);
  for(const [key,label,type,max,step,ends]of controls){
   const row=document.createElement('label');row.className='control';row.id='control-'+key;const title=document.createElement('span');title.className='control-title';const name=document.createElement('span');name.textContent=label;const reset=document.createElement('button');reset.type='button';reset.textContent='↺';reset.setAttribute('aria-label','Reset '+label);reset.onclick=e=>{e.preventDefault();pgRecordSettings();pgState.settings[key]=(pgWorld.racer?{...PG_DEFAULTS,racerCourse:'combined',racerEndless:true,racerTreatment:'hybrid',collectibleStyle:'sphere'}:PG_DEFAULTS)[key];pgApplySettings([key]);pgRefreshOptions();};title.append(name,reset);const lock=document.createElement('button');lock.type='button';lock.id='lock-'+key;lock.className='setting-lock';lock.setAttribute('aria-label','Lock '+label+' against randomisation');lock.onclick=e=>{e.preventDefault();pgState.settings.settingLocks={...pgState.settings.settingLocks,[key]:!pgState.settings.settingLocks?.[key]};pgQueuePreferences();pgRefreshEditor(!!pgWorld?.racer);};title.append(lock);row.append(title);
   const el=document.createElement(Array.isArray(type)||type==='photo'?'select':'input');el.id='setting-'+key;for(const event of ['focus','pointerdown'])el.addEventListener(event,()=>pgView.focus(key,category,pgCar));
   if(typeof type==='number'){el.type=ends==='seed'?'number':'range';el.min=type;el.max=max;el.step=step;el.value=pgState.settings[key];if(ends!=='seed'){const caption=document.createElement('span');caption.className='ends';for(const text of ends.split('|')){const span=document.createElement('span');span.textContent=text;caption.append(span);}row.append(el,caption);}else row.append(el);}
   else if(Array.isArray(type)){for(const value of type){const option=document.createElement('option');option.value=value;option.textContent=(key==='racerWorldTheme'?{journey:'Changing environments','deep-space':'Deep space',rug:'Rug patterns'}[value]:key==='mirrorVariant'?{upright:'Upright photographs','photo-sphere':'Photo spheres (experimental)'}[value]:key==='shadowQuality'?{low:'Low',medium:'Medium',high:'High'}[value]:null)||PG_LABELS[value]||value.charAt(0).toUpperCase()+value.slice(1);el.append(option);}row.append(el);}
   else if(type==='colour'){el.type='color';row.append(el);pgAttachColourPicker(row,el,key,label);}else if(type==='boolean'){el.type='checkbox';el.checked=key==='muted'?!pgState.settings[key]:pgState.settings[key];row.append(el);}else{row.append(el);const img=document.createElement('img');img.id=key==='vehiclePhoto'?'vehicle-thumb':key+'-thumb';img.className='settings-photo';img.alt='Selected '+label.toLowerCase();row.append(img);}
   const read=()=>el.type==='checkbox'?(key==='muted'?!el.checked:el.checked):typeof type==='number'?Number(el.value):el.value;
   el.addEventListener('input',()=>{if(!pgSettingsEdit){pgRecordSettings();pgSettingsEdit=true;}pgState.settings[key]=read();if(pgState.settings.autoLock)pgState.settings.settingLocks={...pgState.settings.settingLocks,[key]:true};if(key==='terrain'&&pgState.settings.terrain==='photo')pgState.settings.groundTreatment='photo';pgApplySettings([key]);});el.addEventListener('change',()=>{if(!pgSettingsEdit)pgRecordSettings();pgState.settings[key]=read();if(pgState.settings.autoLock)pgState.settings.settingLocks={...pgState.settings.settingLocks,[key]:true};if(key==='terrain'&&pgState.settings.terrain==='photo')pgState.settings.groundTreatment='photo';pgSettingsEdit=false;pgApplySettings([key]);if(type!=='colour'||!pgWorld.racer)pgRefreshOptions();});details.append(row);
  }host.append(details);
 }
 const advanced=document.createElement('details'),advancedTitle=document.createElement('summary');advanced.id='racer-advanced';advancedTitle.textContent='ADVANCED & PLAYGROUND';advanced.append(advancedTitle);for(const category of Object.keys(PG_CONTROLS))if(!category.startsWith('RACER')&&category!=='EXPLORE')advanced.append(pg$('category-'+category));advanced.append(architectureActions);host.append(advanced);
 pgSetupEditor();
 pg$('new-architecture-seed').onclick=()=>{pgRecordSettings();pgState.settings.seed=Math.floor(Math.random()*2147483646);pgApplySettings(['seed']);pgRefreshOptions();};pg$('reset-architecture-preset').onclick=()=>{pgRecordSettings();pgApplySettings([pgState.settings.environmentMode==='megastructure'?'explorePreset':'architecturePreset']);pgRefreshOptions();};
 pg$('undo-settings').onclick=()=>{const previous=pgSettingsHistory.pop();if(previous){const changed=Object.keys(previous).filter(k=>previous[k]!==pgState.settings[k]);pgState.settings=previous;pgApplySettings(changed);pgRefreshOptions();}pg$('undo-settings').disabled=!pgSettingsHistory.length;};pg$('reset-all').onclick=()=>{pgRecordSettings();pgState.settings=pgWorld.racer?pgRacerInitial({...PG_DEFAULTS,racerCourse:'combined',racerEndless:true,racerTreatment:'hybrid',collectibleStyle:'sphere'}):pgWorld.explore?pgExploreInitial(PG_DEFAULTS):{...PG_DEFAULTS};pgApplySettings(Object.keys(PG_DEFAULTS));pgRefreshOptions();};pgRefreshOptions();
 // The window remains separate from play and can be moved or resized.
 for(const panel of document.querySelectorAll('.panel')){if(panel.id==='options-panel')continue;const handle=panel.querySelector('.panel-heading');let drag;handle.addEventListener('pointerdown',e=>{if(e.target.tagName==='BUTTON')return;const r=panel.getBoundingClientRect();drag={x:e.clientX-r.left,y:e.clientY-r.top};handle.setPointerCapture(e.pointerId);});handle.addEventListener('pointermove',e=>{if(!drag)return;panel.style.right='auto';panel.style.left=Math.max(0,Math.min(innerWidth-panel.offsetWidth,e.clientX-drag.x))+'px';panel.style.top=Math.max(0,Math.min(innerHeight-80,e.clientY-drag.y))+'px';});handle.addEventListener('pointerup',()=>drag=null);handle.addEventListener('pointercancel',()=>drag=null);}
}

// V025 editing is an arrangement of the existing controls, never a second settings engine.
const PG_PREFERENCE_KEY='thumbdrive-racer-preferences-v026';
const PG_EDITOR_SECTIONS=['ENVIRONMENT','ARCHITECTURE','COURSE','OBSTACLES','COLLECTIBLES','VEHICLE','COCKPIT','CONTROLS & PERFORMANCE'];
function pgEditorCategory(key,original){
 if(original==='DASHBOARD')return'COCKPIT';
 if(original==='TRAILS'||original==='VEHICLE'&&!['cameraDistance','cameraHeight','maxSpeed','acceleration','braking','steering','turning','hoverHeight','ascentSpeed','descentSpeed','maxAltitude','momentum','collisionResponse'].includes(key))return'VEHICLE';
 if(/^(collectible|common|rare|riskValue|riskColour|mirrorVariant)/.test(key)||key==='racerNearMiss')return'COLLECTIBLES';
 if(/^(racerAbstract|racerSolid|racerBlur|racerIntact|racerStripe|racerSmear|racerTunnelSkin)/.test(key))return'ARCHITECTURE';if(key==='racerWorldTheme')return'ENVIRONMENT';
 if(/^(racerMotion|racerHazards|racerDensity|danger|gate)/.test(key))return'OBSTACLES';
 if(['GROUND','SKY','LIGHTING','ATMOSPHERE','RACER · ENVIRONMENT','RACER · CUSTOM PALETTE','RACER · DEPTH'].includes(original)||/^(particle|haze|fog|horizon)/.test(key)||key==='racerPalette')return'ENVIRONMENT';
 if(['PHOTOGRAPHIC TREATMENT','PHOTOGRAPHIC BLUR','RACER · PHOTOGRAPHY'].includes(original)||/^(photo|hero|racerCoverage|racerScale|architecture|abstract|gaussian|solidBalance|tunnelMaterial)/.test(key))return'ARCHITECTURE';
 if(original==='RACER'||original==='RACER · GAMEPLAY'||key==='seed'||/^(course|racerCurve|racerWidth|racerColourMode)/.test(key))return key==='racerColourMode'?'ENVIRONMENT':'COURSE';
 return'CONTROLS & PERFORMANCE';
}
function pgEditorBounds(r,width,height){const w=Math.min(width-16,Math.max(340,r.width||530)),h=Math.min(height-16,Math.max(260,r.height||620));return{left:Math.max(8,Math.min(width-w-8,r.left||8)),top:Math.max(8,Math.min(height-h-8,r.top||8)),width:w,height:h};}
let pgPreferenceTimer,pgPreferenceDirty=false,pgEditorReady=false,pgEditorSearch='',pgEditorLayoutTimer,pgEditorSelected='COURSE';
function pgFlushPreferences(){clearTimeout(pgPreferenceTimer);if(!pgPreferenceDirty)return;try{localStorage.setItem(PG_PREFERENCE_KEY,JSON.stringify({version:1,settings:pgState.settings}));pgPreferenceDirty=false;const status=pg$('autosave-status');if(status)status.textContent='Settings saved on this device';}catch{const status=pg$('autosave-status');if(status)status.textContent='Device storage unavailable — save a world file';}}
function pgQueuePreferences(){pgPreferenceDirty=true;clearTimeout(pgPreferenceTimer);pgPreferenceTimer=setTimeout(pgFlushPreferences,400);}
function pgLoadPreferences(){try{const data=JSON.parse(localStorage.getItem(PG_PREFERENCE_KEY)||localStorage.getItem('thumbdrive-racer-preferences-v025')||'null');if(data?.version===1&&data.settings)pgState.settings=pgNormalise(data.settings);}catch{}window.addEventListener('pagehide',pgFlushPreferences);document.addEventListener('visibilitychange',()=>{if(document.hidden)pgFlushPreferences();});}
function pgRefreshEditor(racing){
 if(!pgEditorReady)return;const host=pg$('editor-categories');host.hidden=!racing;pg$('editor-tools').hidden=!racing;
 for(const [original,controls]of Object.entries(PG_CONTROLS))for(const [key,label]of controls){const row=pg$('control-'+key),locked=!!pgState.settings.settingLocks?.[key],lock=pg$('lock-'+key);if(lock){lock.textContent=locked?'LOCKED':'LOCK';lock.setAttribute('aria-pressed',String(locked));lock.hidden=!racing;}
  if(!racing)continue;const group=row.parentElement;if(group.hidden||row.hidden)continue;
  // A setting has precisely one location. Controls remain wired to their original handlers.
  const category=pgEditorCategory(key,original),target=pg$('editor-body-'+category);if(row.parentElement!==target)target.append(row);row.hidden=!!pgEditorSearch&&!((label+' '+category+' '+key).toLowerCase().includes(pgEditorSearch));

 }
 if(racing){for(const category of Object.keys(PG_CONTROLS))pg$('category-'+category).hidden=true;pg$('racer-advanced').hidden=true;pg$('editor-seed').append(pg$('architecture-actions'));pg$('architecture-actions').hidden=false;pg$('reset-architecture-preset').hidden=true;
  for(const category of PG_EDITOR_SECTIONS){const body=pg$('editor-body-'+category),section=pg$('editor-'+category),match=[...body.children].some(e=>!e.hidden);section.hidden=pgEditorSearch?!match:category!==pgEditorSelected;pg$('editor-tab-'+category).setAttribute('aria-selected',String(!pgEditorSearch&&category===pgEditorSelected));}

 }else{pg$('racer-advanced').hidden=false;pg$('reset-architecture-preset').hidden=false;}
 pg$('auto-lock').checked=!!pgState.settings.autoLock;
}
function pgSetupEditor(){
 const panel=pg$('options-panel'),host=pg$('options-content'),tools=document.createElement('div');tools.id='editor-tools';tools.innerHTML='<label class="control"><span>Find a setting</span><input id="settings-search" type="search" placeholder="Sky, photograph, steering…" aria-label="Search settings"></label><div class="row"><label><input id="auto-lock" type="checkbox"> Auto-lock manual changes</label></div><p id="autosave-status" class="note">Changes save automatically. Locks protect against randomisation.</p><div id="editor-seed"></div>';host.append(tools);
 const sections=document.createElement('div');sections.id='editor-categories';const tabs=document.createElement('div');tabs.id='editor-tabs';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Development categories');sections.append(tabs);
 try{const saved=localStorage.getItem('thumbdrive-editor-category-v026');if(PG_EDITOR_SECTIONS.includes(saved))pgEditorSelected=saved;}catch{}
 for(const name of PG_EDITOR_SECTIONS){const tab=document.createElement('button');tab.id='editor-tab-'+name;tab.textContent=name;tab.setAttribute('role','tab');tab.onclick=()=>{pgEditorSelected=name;pgEditorSearch='';pg$('settings-search').value='';try{localStorage.setItem('thumbdrive-editor-category-v026',name);}catch{}pgRefreshEditor(true);};tabs.append(tab);const section=document.createElement('section');section.id='editor-'+name;section.className='editor-section';section.setAttribute('role','tabpanel');const title=document.createElement('h2');title.textContent=name;const body=document.createElement('div');body.id='editor-body-'+name;body.className='editor-grid';const random=document.createElement('button');random.textContent='RANDOMISE '+name;random.onclick=()=>{pgRecordSettings();let next={...pgState.settings};const keys=[];for(const [original,controls]of Object.entries(PG_CONTROLS)){const sampled=pgRandomise(pgState.settings,original,Date.now()%2147483647);for(const [key]of controls)if(pgEditorCategory(key,original)===name&&!pgState.settings.settingLocks?.[key]&&!['environmentMode','experience','seed','racerCourse'].includes(key)){next[key]=sampled[key];keys.push(key);}}pgState.settings=next;pgApplySettings(keys);pgRefreshOptions();};section.append(title,body,random);if(name==='ENVIRONMENT'){const help=document.createElement('p');help.className='note';help.textContent='Automatic colours follow the journey. Choosing sky or ground selects Fixed colours; lighting and atmosphere still progress.';section.append(help);}sections.append(section);}host.append(sections);
 const rename=document.createElement('button');rename.id='rename-configuration';rename.textContent='RENAME SELECTED PRESET';pg$('duplicate-configuration').parentElement.append(rename);
 pg$('settings-search').addEventListener('input',e=>{pgEditorSearch=e.target.value.trim().toLowerCase();pgRefreshOptions();});pg$('auto-lock').onchange=e=>{pgState.settings.autoLock=e.target.checked;pgQueuePreferences();};
 const heading=panel.querySelector('.panel-heading'),collapse=document.createElement('button'),maximise=document.createElement('button');collapse.id='editor-collapse';collapse.textContent='−';collapse.setAttribute('aria-label','Minimise editor');maximise.id='editor-maximise';maximise.textContent='□';maximise.setAttribute('aria-label','Maximise editor');heading.append(collapse,maximise);
 let compact=false,max=false,saved=null,drag=null;const mobile=()=>innerWidth<651;
 const persist=()=>{if(mobile())return;clearTimeout(pgEditorLayoutTimer);pgEditorLayoutTimer=setTimeout(()=>{try{const r=panel.getBoundingClientRect();if(!max&&!compact&&r.width>0)localStorage.setItem('thumbdrive-editor-layout-v026',JSON.stringify({left:r.left,top:r.top,width:r.width,height:r.height}));}catch{}},300);};
 const apply=r=>{if(!r||mobile())return;const b=pgEditorBounds(r,innerWidth,innerHeight);panel.style.right='auto';for(const key of ['left','top','width','height'])panel.style[key]=b[key]+'px';};
 try{apply(JSON.parse(localStorage.getItem('thumbdrive-editor-layout-v026')));}catch{}
 collapse.onclick=()=>{compact=!compact;panel.classList.toggle('editor-compact',compact);collapse.textContent=compact?'+':'−';collapse.setAttribute('aria-label',compact?'Expand editor':'Minimise editor');};
 maximise.onclick=()=>{if(mobile())return;if(!max){saved=panel.getBoundingClientRect();apply({left:8,top:8,width:innerWidth-16,height:innerHeight-16});}else apply(saved);max=!max;maximise.setAttribute('aria-label',max?'Restore editor size':'Maximise editor');};
 heading.addEventListener('pointerdown',e=>{if(mobile()||e.target.tagName==='BUTTON')return;const r=panel.getBoundingClientRect();drag={x:e.clientX-r.left,y:e.clientY-r.top};heading.setPointerCapture(e.pointerId);});heading.addEventListener('pointermove',e=>{if(!drag)return;panel.style.right='auto';panel.style.left=Math.max(0,Math.min(innerWidth-panel.offsetWidth,e.clientX-drag.x))+'px';panel.style.top=Math.max(0,Math.min(innerHeight-(compact?70:Math.min(panel.offsetHeight,innerHeight-16))-8,e.clientY-drag.y))+'px';});for(const event of ['pointerup','pointercancel'])heading.addEventListener(event,()=>{drag=null;persist();});
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(persist).observe(panel);window.addEventListener('resize',()=>{if(!mobile())apply(panel.getBoundingClientRect());});pgEditorReady=true;
}


function pgSerialise(photos,settings,session,car,time=0){return{format:'flatpack-playground',version:1,settings:pgNormalise(settings),photos:photos.map(({id,name,w,h,data,thumb,palette})=>({id,name,w,h,data,...(thumb?{thumb}:{}),...(palette?{palette}: {})})),progress:session&&!session.plan.racer?{...(session.plan.explore?{explore:{nearMissScore:session.nearMissScore,health:session.health}}:{}),collected:session.targets.filter(t=>t.collected).map(t=>t.id),spheres:session.spheres.filter(t=>t.collected).map(t=>t.id),elapsed:session.elapsed,time,fallen:session.plan.objects.filter(o=>o.fallen||o.tipping).map(o=>({id:o.id,fallen:o.fallen,tipping:!!o.tipping})),car:car?Object.fromEntries(['x','y','z','heading'].map(k=>[k,car[k]])):null}:null};}
function pgValidate(data){
 if(!data||data.format!=='flatpack-playground'||data.version!==1)throw Error('Choose a THUMBDRIVE (or FLATPACK) Playground world file. Racer files remain separate.');
 if(!Array.isArray(data.photos)||!data.photos.length)throw Error('This world contains no photographs.');
 const ids=new Set();for(const p of data.photos){if(typeof p.id!=='string'||p.id.length>120||ids.has(p.id))throw Error('Invalid or duplicate photograph identity.');ids.add(p.id);if(!Number.isInteger(p.w)||!Number.isInteger(p.h)||p.w<2||p.h<2||p.w>1024||p.h>1024)throw Error('Invalid photograph dimensions.');if(typeof p.data!=='string'||p.data.length>4000000||!/^data:image\/(jpeg|png|webp);base64,[a-z\d+/=]+$/i.test(p.data))throw Error('Invalid photograph data.');if(p.thumb!==undefined&&(typeof p.thumb!=='string'||p.thumb.length>60000||!/^data:image\/(jpeg|png|webp);base64,[a-z\d+/=]+$/i.test(p.thumb)))throw Error('Invalid photograph thumbnail.');if(p.palette!==undefined&&(!Array.isArray(p.palette)||p.palette.length>5||p.palette.some(c=>!/^#[\da-f]{6}$/i.test(c))))throw Error('Invalid sampled palette.');p.name=String(p.name||'Photograph').slice(0,180);}
 const settings=pgNormalise(data.settings),progress=data.progress||null;if(progress){if(progress.explore&&(!Number.isFinite(progress.explore.nearMissScore)||progress.explore.nearMissScore<0||progress.explore.nearMissScore>100000000||!Number.isFinite(progress.explore.health)||progress.explore.health<0||progress.explore.health>100))throw Error('Invalid Explore progress.');for(const key of ['collected','spheres','fallen'])if(!Array.isArray(progress[key]))throw Error('Invalid saved progress.');if(!Number.isFinite(progress.elapsed)||progress.elapsed<0||!Number.isFinite(progress.time)||progress.time<0)throw Error('Invalid saved time.');if(progress.car&&!['x','y','z','heading'].every(k=>Number.isFinite(progress.car[k])))throw Error('Invalid saved vehicle position.');for(const o of progress.fallen)if(typeof o.id!=='string'||!Number.isFinite(o.fallen)||o.fallen<0||o.fallen>1)throw Error('Invalid transformed structure.');}
 return{format:data.format,version:1,photos:data.photos,settings,progress};
}
function pgRestoreProgress(session,saved){if(!saved)return;const targets=new Set(saved.collected),spheres=new Set(saved.spheres);for(const t of session.targets)t.collected=targets.has(t.id);for(const t of session.spheres)t.collected=spheres.has(t.id);session.score=session.spheres.reduce((a,q)=>a+(q.collected?[10,20,30][q.colour]:0),0);if(session.plan.explore){session.nearMissScore=saved.explore?.nearMissScore||0;session.health=saved.explore?.health??100;session.score=session.targets.reduce((n,t)=>n+(t.collected?t.value:0),0)+session.nearMissScore;}session.elapsed=saved.elapsed;session.finished=session.targets.length>0&&session.targets.every(t=>t.collected);for(const state of saved.fallen){const o=session.plan.objects.find(o=>o.id===state.id&&o.kind==='hinge');if(o){o.fallen=state.fallen;o.tipping=!!state.tipping;}}}
function pgDatabase(){return new Promise((resolve,reject)=>{if(!globalThis.indexedDB){reject(Error('Local browser saving is unavailable. Use Save World File.'));return;}const request=indexedDB.open('flatpack-playground-v01',1);request.onupgradeneeded=()=>request.result.createObjectStore('worlds');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error||Error('Browser saving unavailable.'));});}
async function pgSaveLocal(payload){const db=await pgDatabase();try{await new Promise((resolve,reject)=>{const tx=db.transaction('worlds','readwrite');tx.objectStore('worlds').put(payload,'latest');tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('World saving interrupted.'));});}finally{db.close();}}
async function pgReadLocal(){const db=await pgDatabase();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('worlds','readonly'),r=tx.objectStore('worlds').get('latest');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}finally{db.close();}}
function pgDownload(payload){const blob=new Blob([JSON.stringify(payload)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='THUMBDRIVE-Playground-'+payload.settings.seed+'.flatpack-playground';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
async function pgOpenPayload(raw){
 const payload=pgValidate(raw);for(const [i,p]of payload.photos.entries()){pg$('busy-label').textContent=`Checking photograph ${i+1} of ${payload.photos.length}…`;const img=await pgImage(p.data);if(img.naturalWidth!==p.w||img.naturalHeight!==p.h){img.src='';throw Error('A saved photograph does not match its dimensions.');}img.src='';}
 const previous={photos:pgState.photos,settings:pgState.settings,demo:pgState.demo};try{
  pgState.photos=payload.photos;pgState.settings=payload.settings;pgState.demo=false;await pgGenerate();pgRestoreProgress(pgSession,payload.progress);pgState.time=payload.progress?.time||0;if(payload.progress?.car){Object.assign(pgCar,pgNewCar(pgWorld),payload.progress.car);const b=pgWorld.bounds;if(pgCar.x<b.minX||pgCar.x>b.maxX||pgCar.z<b.minZ||pgCar.z>b.maxZ||pgWorld.explore&&!pgExploreClear(pgWorld,pgSession.index,pgCar))pgSession.respawn(pgCar);}pgRefreshOptions();await pgView.stream(pgCar,true);pgView.trail.clear();pgNotice(pgWorld.racer?'Course reopened with its photographs and settings. Press RACE to start.':'World reopened. Photographs and progress restored.');
 }catch(e){Object.assign(pgState,previous);await pgGenerate();throw e;}
}
function pgConfigurations(){try{const value=JSON.parse(localStorage.getItem('flatpack-playground-configurations')||'[]');return Array.isArray(value)?value.filter(x=>x&&typeof x.name==='string').map(x=>({name:x.name.slice(0,60),settings:pgNormalise(x.settings)})):[];}catch{return[];}}
function pgRefreshConfigurations(){const el=pg$('configurations');el.replaceChildren();const placeholder=document.createElement('option');placeholder.value='';placeholder.textContent='Recall configuration…';el.append(placeholder);for(const [i,item]of pgConfigurations().entries()){const o=document.createElement('option');o.value=String(i);o.textContent=item.name;el.append(o);}}
function pgSetupSaving(){
 pg$('save-world').hidden=false;pg$('open-world').parentElement.hidden=false;
 const save=async()=>{const payload=pgSerialise(pgState.photos,pgState.settings,pgSession,pgCar,pgState.time);pgDownload(payload);try{await pgSaveLocal(payload);pgNotice('World file saved, with a copy on this device.');}catch{pgNotice('World file saved. Browser storage is unavailable; keep the downloaded file.',false,10000);}};
 pg$('save-world').onclick=save;pg$('export-world-options').onclick=save;pg$('load-world-options').onclick=()=>pg$('open-world').click();pg$('open-world').onchange=e=>{const file=e.target.files[0];if(!file)return;pgBusy('Opening your photographic world…',async()=>{if(file.size>384*1024*1024)throw Error('This world exceeds the 384 MB import working-memory budget. Use a smaller saved world.');await pgOpenPayload(JSON.parse(await file.text()));});e.target.value='';};
 pg$('restore-local-world').onclick=()=>pgBusy('Reopening the saved world…',async()=>{const payload=await pgReadLocal();if(!payload)throw Error('No world has been saved here yet. Use Save World File first.');await pgOpenPayload(payload);});
 pg$('save-configuration').onclick=()=>{const name=pg$('configuration-name').value.trim();if(!name){pgNotice('Give this configuration a name first.');return;}const configs=pgConfigurations(),entry={name,settings:{...pgState.settings}},i=configs.findIndex(x=>x.name===name);if(i>=0)configs[i]=entry;else configs.push(entry);try{localStorage.setItem('flatpack-playground-configurations',JSON.stringify(configs));pgRefreshConfigurations();pgNotice('Configuration saved.');}catch{pgNotice('Configuration storage is full or unavailable. Save a world file instead.',true);}};
 pg$('duplicate-configuration').onclick=()=>{const base=(pg$('configuration-name').value.trim()||'My '+(pgState.settings.architecturePreset||'world')).slice(0,45),names=new Set(pgConfigurations().map(x=>x.name));let n=1,name=base+' copy';while(names.has(name))name=base+' copy '+(++n);pg$('configuration-name').value=name;pg$('save-configuration').click();};
 pg$('rename-configuration').onclick=()=>{const configs=pgConfigurations(),i=Number(pg$('configurations').value),name=pg$('configuration-name').value.trim();if(pg$('configurations').value===''||!configs[i]||!name)return pgNotice('Select a saved preset and enter its new name.');if(configs.some((c,n)=>n!==i&&c.name===name))return pgNotice('That preset name is already in use.');configs[i].name=name;try{localStorage.setItem('flatpack-playground-configurations',JSON.stringify(configs));pgRefreshConfigurations();pgNotice('Preset renamed.');}catch{pgNotice('Could not save the new name.',true);}};
 pg$('configurations').onchange=e=>{if(e.target.value==='')return;const config=pgConfigurations()[Number(e.target.value)];if(!config)return;pgRecordSettings();pgState.settings=pgNormalise(config.settings);pgApplySettings(Object.keys(pgState.settings));pgRefreshOptions();pg$('configuration-name').value=config.name;};pgRefreshConfigurations();
}

// Keep Safari's native touch stream authoritative. Pointer capture is useful for
// mouse/pen, but touchcancel, capture loss and a visible-page blur are not PAUSE.
function pgBindRacerInput({canvas,pauseButton,state,isRacer,active,pause,unlock,viewport,pointerSteering=()=>true,win=window,doc=document}){
 const cancel=e=>{if(e.cancelable!==false)e.preventDefault?.();};
 let nativeTouchSeen=false,lastNativeTouch=0,tap=null,validTap=false;
 const reset=()=>{
  const t=state.touch;state.touch=null;
  if(t?.source==='pointer')try{if(canvas.hasPointerCapture?.(t.id))canvas.releasePointerCapture(t.id);}catch{}
 };
 const begin=(source,id,x,y)=>{state.touch={source,id,x,y,steer:0,vertical:0,brake:false};unlock();};
 const move=(x,y)=>{
  const t=state.touch;if(!t)return;
  const {width,height}=viewport(),radius=Math.max(65,Math.min(width,height)*.23),delta=t.x-x;
  t.steer=Math.max(-1,Math.min(1,delta/radius));
  // Slide the thumb's anchor after saturation, so reversing never requires
  // retracing a long swipe. Lifting the thumb simply returns steering to zero.
  if(Math.abs(delta)>radius)t.x=x+t.steer*radius;
  t.brake=!!state.settings.racerTouchBrake&&y-t.y>55;
 };
 const points=e=>Array.from(e.changedTouches||[]);
 canvas.addEventListener('touchstart',e=>{
  if(!active())return;
  cancel(e);nativeTouchSeen=true;lastNativeTouch=Date.now();
  if(state.touch?.source==='touch')return;
  const t=points(e)[0];if(!t)return;
  reset();begin('touch',t.identifier,t.clientX,t.clientY);
 },{passive:false});
 canvas.addEventListener('touchmove',e=>{
  if(!active()||state.touch?.source!=='touch')return;
  cancel(e);lastNativeTouch=Date.now();
  const t=points(e).find(t=>t.identifier===state.touch.id);if(t)move(t.clientX,t.clientY);
 },{passive:false});
 const touchEnd=e=>{
  if(!isRacer()||state.touch?.source!=='touch')return;
  cancel(e);lastNativeTouch=Date.now();
  const id=state.touch.id;
  if(points(e).some(t=>t.identifier===id)||e.type==='touchcancel'&&!Array.from(e.touches||[]).some(t=>t.identifier===id))reset();
 };
 canvas.addEventListener('touchend',touchEnd,{passive:false});
 canvas.addEventListener('touchcancel',touchEnd,{passive:false});
 canvas.addEventListener('pointerdown',e=>{
  if(!active()||e.pointerType!=='touch'&&!pointerSteering()||nativeTouchSeen&&(e.pointerType==='touch'||e.pointerType==='mouse'&&Date.now()-lastNativeTouch<800))return;
  if(e.button!==undefined&&e.button!==0||state.touch)return;
  cancel(e);begin('pointer',e.pointerId,e.clientX,e.clientY);
  try{canvas.setPointerCapture(e.pointerId);}catch{} // Window listeners retain the drag if capture fails.
  if(e.pointerType!=='touch')canvas.focus({preventScroll:true});
 },{passive:false});
 const pointerMove=e=>{
  if(!active()||state.touch?.source!=='pointer'||state.touch.id!==e.pointerId)return;
  cancel(e);move(e.clientX,e.clientY);
 };
 const pointerEnd=e=>{if(isRacer()&&state.touch?.source==='pointer'&&state.touch.id===e.pointerId)reset();};
 for(const target of [canvas,win]){
  target.addEventListener('pointermove',pointerMove,{passive:false});
  target.addEventListener('pointerup',pointerEnd);
  target.addEventListener('pointercancel',pointerEnd);
 }
 canvas.addEventListener('lostpointercapture',pointerEnd);
 for(const type of ['gesturestart','gesturechange','gestureend','contextmenu','selectstart'])canvas.addEventListener(type,e=>{if(active())cancel(e);},{passive:false});

 // A release/compatibility click following a swipe must not become a PAUSE tap.
 pauseButton.addEventListener('pointerdown',e=>{validTap=false;tap={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};});
 pauseButton.addEventListener('pointermove',e=>{if(tap?.id===e.pointerId&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>12)tap.moved=true;});
 pauseButton.addEventListener('pointerup',e=>{validTap=!!tap&&tap.id===e.pointerId&&!tap.moved&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<=12;tap=null;});
 for(const type of ['pointercancel','pointerleave'])pauseButton.addEventListener(type,()=>{tap=null;validTap=false;});
 pauseButton.onclick=e=>{
  if(isRacer()&&(e.detail>0||e.pointerType)&&!validTap){cancel(e);return;}
  validTap=false;reset();pause(!state.paused,'manual');
 };
 const interrupt=reason=>{
  if(!isRacer())return;
  const running=active();state.keys={};reset();
  if(running)pause(true,reason);
 };
 win.addEventListener('blur',()=>{if(isRacer()){state.keys={};if(doc.hidden)interrupt('page-hidden');}});
 doc.addEventListener('visibilitychange',()=>{if(doc.hidden)interrupt('page-hidden');});
 win.addEventListener('pagehide',()=>interrupt('page-hidden'));
 doc.addEventListener('freeze',()=>interrupt('browser-suspended'));
 return{reset};
}


const pgMobileProfile=(globalThis.innerWidth||1200)<650||(navigator.maxTouchPoints||0)>0&&Math.min(globalThis.innerWidth||1200,globalThis.innerHeight||900)<800;
const pg$=id=>document.getElementById(id),pgState={photos:[],settings:pgRacerInitial({...PG_DEFAULTS,racerCourse:'combined',racerEndless:true,racerTreatment:'hybrid',collectibleStyle:'sphere'}),paused:false,busy:false,time:0,keys:{},demo:true},pgAudio=new VehicleAudio(),pgRacerAudio=new PGRacerAudio(pgAudio);
let pgView,pgCar,pgWorld,lastPGTime=0,pgAccumulator=0,pgNoticeTimeout,pgRacerPrevious=null,pgRacerInput=null;
function pgNotice(text,error=false,duration=6000){clearTimeout(pgNoticeTimeout);pg$('notice').textContent=text;pg$('notice').classList.toggle('error',error);if(duration)pgNoticeTimeout=setTimeout(()=>pg$('notice').textContent='',duration);}
function pgFail(e){console.error(e);pgNotice(e.message||String(e),true,0);}
async function pgBusy(label,fn){if(pgState.busy)return;pgState.busy=true;pg$('busy-label').textContent=label;pg$('busy-panel').hidden=false;pgState.keys={};await new Promise(r=>setTimeout(r,0));try{return await fn();}catch(e){pgFail(e);}finally{pgState.busy=false;pg$('busy-panel').hidden=true;if(typeof pgQueuedRebuild!=='undefined'&&pgQueuedRebuild){pgQueuedRebuild=false;setTimeout(()=>pgBusy('Applying your latest settings…',pgGenerate),0);}}}
async function pgGenerate(){if(pgState.settings.environmentMode==='racer-course'&&pgState.settings.racerAbstractFrequency>0)await pgExploreSamplePhotos(pgState.photos);if(pgState.settings.environmentMode==='megastructure'&&pgState.settings.explorePalette==='photographs'){await pgExploreSamplePhotos(pgState.photos);pgState.settings=pgExplorePalette(pgState.settings,pgState.photos);}pgWorld=pgPlan(pgState.photos,pgState.settings);pgCar=pgNewCar(pgWorld);pgRacerPrevious=null;pgAccumulator=0;pgState.time=0;if(typeof PGSession!=='undefined'){pgSession=pgWorld.racer?new PGRacerSession(pgWorld):pgWorld.explore?new PGExploreSession(pgWorld):new PGSession(pgWorld);pgView.decorate=pgDecorateToken;pgView.animate=pgAnimateTokens;}await pgView.setWorld(pgWorld,pgState.photos);pgView.camera.position.set(pgCar.x,pgCar.y+10,pgCar.z-20);if(pgView.development&&pgWorld.settings.smartPreview)await pgView.stream(pgView.previewPosition(pgCar),true);if(typeof pgStartSession==='function')pgStartSession();pg$('edition-label').textContent=pgWorld.racer?'RACER / LIE017':pgWorld.explore?'EXPLORE / LIE017':'EXPERIMENTAL PLAYGROUND / LIE017';pgRenderPhotos();if(typeof pgRefreshOptions==='function')pgRefreshOptions();}
function pgRenderPhotos(){pg$('photo-summary').textContent=pgState.photos.length+' photographs · '+(pgState.photos.reduce((a,p)=>a+p.data.length*.75,0)/1048576).toFixed(1)+' MB saved images'+(pgWorld?.architecture?' · '+(pgWorld.usedPhotos??pgState.photos.length)+' used in this composition':'');pg$('photo-grid').replaceChildren();for(const photo of pgState.photos){const f=document.createElement('figure'),img=document.createElement('img'),b=document.createElement('button');img.src=photo.thumb||photo.data;img.loading='lazy';img.decoding='async';img.alt=photo.name;b.textContent='×';b.setAttribute('aria-label','Remove '+photo.name);b.onclick=()=>{if(pgState.photos.length===1)return pgNotice('Keep one photograph, or add its replacement first.');pgBusy('Rearranging your world…',async()=>{pgState.photos=pgState.photos.filter(p=>p.id!==photo.id);await pgGenerate();});};f.append(img,b);pg$('photo-grid').append(f);}pg$('clear-demo').hidden=!pgState.demo;}
async function pgAddFiles(files){if(!files.length)return;await pgBusy('Reading photographs…',async()=>{const result=await pgImport(files,(n,total)=>{pg$('busy-label').textContent=`Reading photograph ${n} of ${total}…`;pg$('busy-progress').max=total;pg$('busy-progress').value=n;},pgState.demo?0:pgState.photos.reduce((n,p)=>n+p.data.length*2,0));if(result.photos.length){pgState.photos=[...(pgState.demo?[]:pgState.photos),...result.photos];pgState.demo=false;await pgGenerate();}pgNotice(result.errors.length?`${result.photos.length} added. ${result.errors.slice(0,4).join('; ')}`:'Your photographs are ready. Explore.',!!result.errors.length,10000);});pg$('photo-files').value='';}
function pgPause(value,reason='manual'){pgState.paused=value;pgState.pauseReason=value?reason:null;if(pgWorld?.racer){pgRacerInput?.reset();pg$('pause-description').textContent=reason==='page-hidden'?'Paused because the browser hid the game. Tap RESUME when ready.':reason==='browser-suspended'?'Paused because the browser suspended the game. Tap RESUME when ready.':'Race paused. Tap RESUME to continue.';}pgState.keys={};pgState.touch=null;pg$('pause-panel').hidden=!value;pg$('pause-button').textContent=value?'▶':'Ⅱ';if(!value)pgAudio.unlock();if(pgWorld?.racer)pgRacerPanel();}
function pgDevelopment(value){pgView.development=value;pgState.paused=value;pgState.keys={};pgState.touch=null;pg$('options-panel').hidden=!value;pg$('pause-panel').hidden=true;pg$('pause-button').textContent=value?'▶':'Ⅱ';pgView.orbit=pgView.tilt=0;pgView.zoom=1;if(value&&pgWorld.explore)pgView.previewKey='formation';pgView.stream(pgView.previewPosition(pgCar),true).catch(pgFail);if(!value)pgAudio.unlock();if(pgWorld?.racer)pgRacerPanel();}
function pgBasicOptions(){const host=pg$('options-content');host.innerHTML='<label class="control"><span>MODE</span><select id="pg-mode"><option value="collection">Collection — collect every photograph</option><option value="exploration">Exploration — no timer</option></select></label><label class="control"><span>TERRAIN</span><select id="pg-terrain"></select></label><label class="control"><span>VEHICLE</span><select id="pg-vehicle"><option value="hover">Hover car</option><option value="upright">Hover car + enormous photograph</option></select></label>';for(const key of ['void','landscape','mountains','desert','canyon','islands','crater','photo']){const o=document.createElement('option');o.value=key;o.textContent=key.toUpperCase();pg$('pg-terrain').append(o);}pg$('pg-mode').value=pgState.settings.mode;pg$('pg-mode').onchange=()=>pgBusy('Changing mode…',async()=>{pgState.settings.mode=pg$('pg-mode').value;await pgGenerate();});pg$('pg-terrain').value=pgState.settings.terrain;pg$('pg-terrain').onchange=()=>pgBusy('Shaping the landscape…',async()=>{pgState.settings.terrain=pg$('pg-terrain').value;await pgGenerate();});pg$('pg-vehicle').onchange=async()=>{pgState.settings.vehicle=pg$('pg-vehicle').value;pgWorld.settings.vehicle=pgState.settings.vehicle;try{await pgView.stream(pgCar,true);}catch(e){pgFail(e);}};}
function pgControls(){
 window.addEventListener('error',e=>pgFail(e.error||Error(e.message)));window.addEventListener('unhandledrejection',e=>pgFail(e.reason));
 pg$('photos-button').onclick=()=>{pg$('photo-panel').hidden=!pg$('photo-panel').hidden;pgState.keys={};if(pgWorld?.racer)pgRacerPanel();};pg$('options-button').onclick=()=>pgDevelopment(!pgView.development);for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>{if(b.dataset.close==='options-panel')pgDevelopment(false);else{pg$(b.dataset.close).hidden=true;if(pgWorld?.racer)pgRacerPanel();}};
 pg$('photo-files').onchange=e=>pgAddFiles(e.target.files);pg$('clear-demo').onclick=()=>pg$('photo-files').click();const drop=pg$('drop-zone');drop.ondragover=e=>{e.preventDefault();drop.classList.add('dragging');};drop.ondragleave=()=>drop.classList.remove('dragging');drop.ondrop=e=>{e.preventDefault();drop.classList.remove('dragging');pgAddFiles(e.dataTransfer.files);};window.addEventListener('dragover',e=>e.preventDefault());window.addEventListener('drop',e=>{e.preventDefault();if(e.target!==drop&&!drop.contains(e.target))pgAddFiles(e.dataTransfer.files);});
 pg$('explore-stop').onclick=()=>{pgState.touchStop=true;pgState.touch=null;pgAudio.unlock();};
 pg$('camera-button').onclick=()=>{pgView.cameraMode=pgView.cameraMode==='external'?'dashboard':'external';pgView.orbit=pgView.tilt=0;pg$('camera-button').textContent=pgView.cameraMode==='dashboard'?'CHASE':'COCKPIT';};pg$('pause-options').onclick=()=>pgDevelopment(true);pg$('pause-photos').onclick=()=>{pg$('pause-panel').hidden=true;pg$('photo-panel').hidden=false;};pg$('mute-button').onclick=()=>{pgState.settings.muted=!pgState.settings.muted;pgWorld.settings.muted=pgState.settings.muted;pgAudio.setMuted(pgState.settings.muted);pg$('mute-button').textContent=pgState.settings.muted?'SOUND OFF':'SOUND ON';pgRefreshOptions();};
 pg$('pause-button').onclick=()=>pgPause(!pgState.paused);pg$('resume').onclick=()=>pgPause(false);pg$('restart').onclick=()=>pgWorld.racer?pgRacerRestart():pgBusy('Starting again…',async()=>{await pgGenerate();pgPause(false);});
 window.addEventListener('keydown',e=>{if(e.target.tagName==='INPUT'&&['range','checkbox'].includes(e.target.type)&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))return;if(['SELECT','TEXTAREA'].includes(e.target.tagName)||e.target.tagName==='INPUT'&&!['range','color','checkbox','button'].includes(e.target.type)||e.target.tagName==='BUTTON'&&['Space','Enter'].includes(e.code))return;if(pgWorld?.racer&&['KeyR','Space','Enter'].includes(e.code)&&!pgView.development&&(e.code==='KeyR'||pgSession.status!=='running')){if(!e.repeat)pgRacerRestart();e.preventDefault();return;}if(e.code==='KeyD'){if(!e.repeat)pgDevelopment(!pgView.development);e.preventDefault();return;}if(e.code==='KeyH'){if(!e.repeat){pgState.settings.headlights=!pgState.settings.headlights;pgApplySettings(['headlights']);pgRefreshOptions();}e.preventDefault();return;}if(e.code==='KeyM'){if(!e.repeat)pg$('mute-button').click();e.preventDefault();return;}if(e.code==='KeyV'){if(!e.repeat){pgView.cameraMode=pgView.cameraMode==='external'?'dashboard':'external';pgView.orbit=pgView.tilt=0;}e.preventDefault();return;}if(e.code==='Escape'){if(pgView.development)pgDevelopment(false);else pgPause(!pgState.paused);return;}if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();pgState.keys[e.code]=true;pgAudio.unlock();});window.addEventListener('keyup',e=>delete pgState.keys[e.code]);window.addEventListener('blur',()=>{if(!pgWorld?.racer){pgState.keys={};pgPause(true);}});document.addEventListener('visibilitychange',()=>{if(document.hidden&&!pgWorld?.racer)pgPause(true);});
 let drag=null;const canvas=pg$('playfield');canvas.addEventListener('pointerdown',e=>{if(pgWorld?.racer&&(e.pointerType==='touch'||pgMobileProfile))return;canvas.focus();if((pgWorld?.racer||pgWorld?.explore)&&!pgView.development&&(e.pointerType==='touch'||pgMobileProfile)){if(pgState.touch)return;pgState.touchStop=false;pgState.touch={id:e.pointerId,x:e.clientX,y:e.clientY,steer:0,vertical:0,brake:false};canvas.setPointerCapture(e.pointerId);pgAudio.unlock();return;}drag={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);pgAudio.unlock();});canvas.addEventListener('pointermove',e=>{if(pgWorld?.racer&&(e.pointerType==='touch'||pgMobileProfile))return;if(pgState.touch?.id===e.pointerId){const t=pgState.touch;t.steer=Math.max(-1,Math.min(1,(t.x-e.clientX)/Math.max(65,Math.min(innerWidth,innerHeight)*.23)));if(pgWorld.explore)t.vertical=Math.max(-1,Math.min(1,(t.y-e.clientY)/Math.max(65,Math.min(innerWidth,innerHeight)*.23)));else t.brake=pgState.settings.racerTouchBrake&&e.clientY-t.y>55;return;}if(!drag)return;pgView.orbit+=(e.clientX-drag.x)*.008;pgView.tilt=Math.max(-3,Math.min(20,pgView.tilt+(e.clientY-drag.y)*.06));drag={x:e.clientX,y:e.clientY};});for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,e=>{if(pgWorld?.racer&&(e.pointerType==='touch'||pgMobileProfile))return;drag=null;if(pgState.touch?.id===e.pointerId)pgState.touch=null;});canvas.addEventListener('wheel',e=>{e.preventDefault();pgView.zoom=Math.max(.5,Math.min(3,pgView.zoom+e.deltaY*.001));},{passive:false});canvas.oncontextmenu=e=>e.preventDefault();
 pgRacerInput=pgBindRacerInput({canvas,pauseButton:pg$('pause-button'),state:pgState,isRacer:()=>!!pgWorld?.racer,active:()=>!!pgWorld?.racer&&pgSession.status==='running'&&!pgState.paused&&!pgState.busy&&!pgView.development&&pg$('photo-panel').hidden,pause:pgPause,unlock:()=>pgAudio.unlock(),viewport:()=>({width:innerWidth,height:innerHeight}),pointerSteering:()=>pgMobileProfile});
}
function pgFrame(timestamp){requestAnimationFrame(pgFrame);const rawDT=(timestamp-lastPGTime)/1000||1/60,dt=Math.min(.05,rawDT);lastPGTime=timestamp;if(!pgWorld||!pgCar)return;const k=pgState.keys,active=!pgState.paused&&!pgState.busy&&!pgView.development&&(!pgWorld.racer||pgSession.status==='running')&&(!pgWorld.racer&&!pgWorld.explore||pg$('photo-panel').hidden);
 const input={throttle:(k.KeyW||k.ArrowUp?1:0)-(k.KeyS||k.ArrowDown?1:0),steer:(k.KeyA||k.ArrowLeft?1:0)-(k.KeyF||k.ArrowRight?1:0),brake:!!(k.ShiftLeft||k.ShiftRight),ascend:!!k.Space,descend:!!k.KeyC,coast:!!(k.KeyS||k.ArrowDown)};
 if(pgWorld.racer){input.brake=input.ascend=input.descend=false;if(pgState.touch)input.steer=pgState.touch.steer;input.throttle=1;}
 if(pgWorld.explore){input.brake=!!(input.brake||pgState.touchStop);if(pgState.touch){input.throttle=1;input.steer=pgState.touch.steer;input.vertical=pgState.touch.vertical;}pg$('explore-touch').hidden=!pgMobileProfile||!active;}
 if(active){pgAccumulator+=dt;while(pgAccumulator>=1/120){if(pgWorld.racer)pgRacerPrevious={...pgCar};if(typeof pgGameStep==='function')pgGameStep(input,1/120);else{pgDrive(pgCar,input,1/120,pgWorld);pgState.time+=1/120;}pgAccumulator-=1/120;}pgView.stream(pgCar).catch(pgFail);}else pgAccumulator=0;
 pgAudio.update(pgCar,{carShape:'hover',muted:pgState.settings.muted},active,input.throttle);pgRacerAudio.update(pgCar,pgWorld,pgState.time,active);const renderedCar=pgWorld.racer&&active?pgRacerRenderPose(pgRacerPrevious,pgCar,pgAccumulator*120):pgCar;pgView.raceStats={score:pgSession.score||0,finish:pgWorld.finish,endless:pgWorld.settings.racerEndless,photoReveal:pgSession.photoReveal};pgView.render(renderedCar,pgState.time,dt,!active);pgView.frameSeconds=(pgView.frameSeconds||rawDT)*.96+rawDT*.04;if(timestamp-(pgView.lastStats||0)>1000){pgView.lastStats=timestamp;const info=pgView.renderer.info;pg$('performance').textContent=`${Math.round(1/pgView.frameSeconds)} fps · ${info.render.calls} draw calls · ${info.render.triangles.toLocaleString()} triangles · ${info.memory.textures} GPU textures · ${(pgView.bank.bytes/1048576).toFixed(1)} MB estimated photo textures · ${pgView.groups.size+(pgView.residentInfill||0)+(pgView.residentArchitecture||0)}/${pgWorld.objects.length+(pgWorld.decorations?.length||0)} resident structures`;}if(typeof pgUpdateHUD==='function')pgUpdateHUD();
}
async function pgBoot(){try{if(pgMobileProfile){document.body.classList.add('mobile');if(['racer-course','megastructure'].includes(pgState.settings.environmentMode)){Object.assign(pgState.settings,{drawDistance:pgState.settings.environmentMode==='megastructure'?1100:420,shadows:false,shadowQuality:'low'});}}pgLoadPreferences();pgView=new PGView(pg$('playfield'));pgControls();pgBasicOptions();pg$('save-world').hidden=true;pg$('open-world').parentElement.hidden=true;if(typeof pgSetupOptions==='function')pgSetupOptions();if(typeof pgSetupSaving==='function')pgSetupSaving();pgState.photos=Array.from({length:13},(_,i)=>({id:'demo-'+i,name:'Demo photograph '+(i+1),w:868,h:600,data:globalThis.FLATPACK_DEMO}));await pgBusy('Opening the photographic playground…',pgGenerate);pgNotice('Demo uses one repeated sample. Add your own photographs to make your world.',false,12000);requestAnimationFrame(pgFrame);}catch(e){pgFail(e);}}
pgBoot();

})();
