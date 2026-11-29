const KEY='midium.pro.palette.v2';
export const PALETTES=Object.freeze({
 sage:{name:'SAGE',background:'#a5aea6',cream:'#f3eddf',ink:'#302e29',accent:'#a34422'},
 parchment:{name:'PARCHMENT',background:'#baaa94',cream:'#faf0df',ink:'#342921',accent:'#92412b'},
 blue:{name:'BLUE GREY',background:'#9daeb2',cream:'#f0eee5',ink:'#293637',accent:'#9b452b'},
 rose:{name:'DUSTY ROSE',background:'#b39d9b',cream:'#f5ece2',ink:'#3c292d',accent:'#8d3e29'}
});
export function validPalette(p){return !!p&&['background','cream','ink','accent'].every(k=>/^#[0-9a-f]{6}$/i.test(p[k]||''));}
export function contrast(a,b){const l=s=>{const [r,g,b]=s.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b;};const x=l(a),y=l(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
export function installThemes(){
 let state={choice:'sage',custom:{...PALETTES.sage}};try{const saved=JSON.parse(localStorage.getItem(KEY));if(saved&&(PALETTES[saved.choice]||saved.choice==='custom')&&validPalette(saved.custom))state=saved;}catch{}
 const section=document.createElement('section');section.className='v02-settings';const title=document.createElement('h2');title.textContent='APPEARANCE';section.append(title);
 const label=document.createElement('label');label.className='select';label.textContent='PALETTE';const select=document.createElement('select');select.id='uiPalette';for(const [key,p]of Object.entries(PALETTES))select.add(new Option(p.name,key));select.add(new Option('CUSTOM','custom'));label.append(select);section.append(label);
 const editor=document.createElement('details');editor.className='v02-group';const summary=document.createElement('summary');summary.textContent='EDIT CUSTOM';editor.append(summary);
 const inputs={};for(const [key,text]of [['background','SURROUND'],['cream','PAPER'],['ink','TEXT'],['accent','ACCENT']]){const row=document.createElement('label');row.className='palette-colour';row.textContent=text;const input=document.createElement('input');input.type='color';input.value=state.custom[key];input.setAttribute('aria-label',text+' colour');inputs[key]=input;row.append(input);editor.append(row);}
 const message=document.createElement('p');message.setAttribute('role','status');const save=document.createElement('button');save.textContent='SAVE & USE CUSTOM';editor.append(save,message);section.append(editor);document.getElementById('help').append(section);
 function apply(){const p=state.choice==='custom'?state.custom:PALETTES[state.choice];for(const k of ['background','cream','ink','accent'])document.documentElement.style.setProperty('--'+k,p[k]);document.documentElement.style.setProperty('--line',p.ink);document.documentElement.style.setProperty('--accent-ink',contrast(p.accent,'#ffffff')>=contrast(p.accent,'#000000')?'#ffffff':'#000000');select.value=state.choice;try{localStorage.setItem(KEY,JSON.stringify(state));}catch{message.textContent='Palette applied for this session; storage is unavailable.';}}
 select.onchange=()=>{state.choice=select.value;apply();};
 save.onclick=()=>{const custom=Object.fromEntries(Object.entries(inputs).map(([k,input])=>[k,input.value]));if(contrast(custom.cream,custom.ink)<4.5){message.textContent='Choose stronger contrast between PAPER and TEXT (at least 4.5:1).';return;}state={choice:'custom',custom};apply();message.textContent='Custom palette saved.';};apply();
}
