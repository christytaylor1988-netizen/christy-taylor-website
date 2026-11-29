export function randomVelocity(note,amount=0,seed=9127){
 if(!(amount>0))return note.velocity;
 let h=(Math.imul((note.id??note.pitch)+1,73856093)^Math.imul(Math.round(note.start)+1,19349663)^seed)>>>0;h=Math.imul(h^(h>>>16),0x45d9f3b);
 const centered=((h^(h>>>16))>>>0)/4294967296*2-1;
 return Math.max(1,Math.min(127,Math.round(note.velocity*(1+centered*Math.min(1,amount)*.4))));
}
