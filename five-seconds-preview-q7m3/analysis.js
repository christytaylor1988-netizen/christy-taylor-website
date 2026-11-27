export function analysisState(){return{re:new Float32Array(512),im:new Float32Array(512),spectrum:new Float32Array(256),rms:0,previous:0,peak:0,centroid:0,transient:0,phase:0,ballX:.5,ballY:.5,vx:.01,vy:.007,frames:0};}
export function analyse(left,right=left,state=analysisState()){
 let sum=0,peak=0;for(let i=0;i<left.length;i++){const x=left[i],y=right[i%right.length];sum+=(x*x+y*y)*.5;peak=Math.max(peak,Math.abs(x),Math.abs(y))}state.previous=state.rms;state.rms=Math.sqrt(sum/left.length);state.peak=peak;state.transient=Math.max(0,state.rms-state.previous);
 const n=512,re=state.re,im=state.im;for(let i=0;i<n;i++){re[i]=left[Math.floor(i*left.length/n)]*(.5-.5*Math.cos(2*Math.PI*i/(n-1)));im[i]=0;}
 for(let i=1,j=0;i<n;i++){let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){const t=re[i];re[i]=re[j];re[j]=t;}}
 for(let len=2;len<=n;len*=2){const a=-2*Math.PI/len,wr=Math.cos(a),wi=Math.sin(a);for(let i=0;i<n;i+=len){let ur=1,ui=0;for(let j=0;j<len/2;j++){const p=i+j,q=p+len/2,vr=re[q]*ur-im[q]*ui,vi=re[q]*ui+im[q]*ur;re[q]=re[p]-vr;im[q]=im[p]-vi;re[p]+=vr;im[p]+=vi;const nr=ur*wr-ui*wi;ui=ur*wi+ui*wr;ur=nr;}}}
 let total=0,weighted=0;for(let i=0;i<256;i++){const m=Math.sqrt(re[i]*re[i]+im[i]*im[i])/128;state.spectrum[i]=m;total+=m;weighted+=i*m;}state.centroid=total?weighted/total/255:0;state.frames++;return state;
}
