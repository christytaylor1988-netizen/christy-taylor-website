export const NEW_INSTRUMENTS=Object.freeze([
 {name:'Grand Piano — partial preview',program:0,engine:'sample',pack:'grand',attack:.004,release:.3,gain:.55},
 {name:'Rhodes-style Electric Piano',program:4,engine:'sample',pack:'rhodes',attack:.004,release:.25,gain:.32},
 {name:'Tonewheel Organ',program:16,engine:'organ',attack:.006,release:.08,gain:.14},
 {name:'Analogue — Warm',program:81,engine:'analogue',attack:.025,release:.35,gain:.12,cutoff:3500},
 {name:'Analogue — Glass',program:80,engine:'analogue',attack:.008,release:.7,gain:.12,cutoff:8000,glass:true},
 {name:'Strings — samples pending',program:48,engine:'sample',pack:'strings',unavailable:true},
 {name:'Tape Strings — original synthesis',program:48,engine:'tape',attack:.065,release:.4,gain:.12,cutoff:5200}
]);
export const instrumentShape=(p,s)=>({attack:Math.max(.002,Math.min(2,p.attack*(s.attack??.175)/.175)),release:Math.max(.025,Math.min(6,p.release*(s.release??1.25)/1.25))});
