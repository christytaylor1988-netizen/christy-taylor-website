// Keep V02's existing draggable endpoints and logarithmic speed interaction.
// Only contain the panel beneath the large-dial card; no replacement inputs.
export function installGlideEditor(control){
 const parent=control.rate.closest('.texture-glide-row,.wob-rate-row');if(!parent)return;
 parent.classList.add('v03-glide-card');parent.append(control.panel);
 control.travel.dataset.controlStyle='slider';
}
