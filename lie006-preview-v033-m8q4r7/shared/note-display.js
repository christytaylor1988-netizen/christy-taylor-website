// Display only: source-note gates without audio attack/release tails, plus
// the same 8 ms master-pitch settling time. Echo voices are never inspected.
export class DisplayPitch {
 constructor(){this.target=0;this.from=0;this.time=0;}
 value(time){return this.target+(this.from-this.target)*Math.exp(-Math.max(0,time-this.time)/.008);}
 set(target,time,immediate=false){const value=this.value(time);if(target!==this.target||immediate){this.from=immediate?target:value;this.target=target;this.time=time;}return this.value(time);}
}
export function originalNotes(handles,time,offset){
 const notes=[];for(const h of handles){const active=h.original?.visualNote(time);if(active&&h.note)notes.push({pitch:h.note.pitch+offset,start:active.start,noteId:h.note.id});}return notes;
}
