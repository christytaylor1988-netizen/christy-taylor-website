// Rearrange the existing controls; their input elements and audio handlers survive.
export function organizeInterface(){
 const $=id=>document.getElementById(id),performance=document.querySelector('.performance'),presets=document.querySelector('.presets');
 const master=document.createElement('section');master.className='master-controls';master.id='masterControls';
 const heading=document.createElement('h2');heading.textContent='Master';const grid=document.createElement('div');grid.className='control-grid';
 for(const row of [...performance.children])if(row.matches('.slider'))grid.append(row);
 master.append(heading,grid);presets.after(master);performance.after(presets);
 const gen=document.querySelector('.v02-generative');for(const row of [...gen.children])grid.append(row);gen.remove();
 // Move the same Attack/Release nodes and handlers into the master block.
 for(const id of ['attack','release'])grid.append($(id).closest('label'));
 const masterOrder=['volume','masterFxMix','speed','performancePitch','attack','release','scrambleAmount','evolveAmount'];
 for(const id of masterOrder){const input=$(id);grid.append(input.closest('.v03-glide-card')||input.closest('label'));}
 const mix=$('masterFxMix').closest('label');mix.querySelector('.control-name')?mix.querySelector('.control-name').textContent='Master FX':mix.childNodes[0].textContent='Master FX';
 const equalizer=document.querySelector('.equalizer'),eq=document.createElement('details'),eqTitle=document.createElement('summary');eq.className='v03-collapse';eqTitle.textContent='Master EQ';equalizer.querySelector('h2')?.remove();eq.append(eqTitle,equalizer);master.append(eq);
 const typography=document.querySelector('.type-panel'),details=document.createElement('details'),title=document.createElement('summary');details.className='type-panel v03-collapse';title.textContent='Typography';typography.before(details);typography.querySelector('h2')?.remove();details.append(title,...typography.childNodes);typography.remove();
 const option=$('about');option.textContent='OPTIONS';document.querySelector('header').append(option);$('help').querySelector('h2').textContent='Options';
 performance.append(document.querySelector('.readout'));
 const help=document.createElement('p');help.textContent='Drag dials up or down. Move sideways for finer control. Double-tap to reset.';help.className='dial-help';$('help').append(help);
 for(const id of ['scale'])$(id).dataset.controlStyle='slider';
 // Master aliases remain for existing presets; they are no longer duplicate visible controls.
 for(const id of ['pitch']){const input=$(id);if(input)input.closest('label').hidden=true;}
}
