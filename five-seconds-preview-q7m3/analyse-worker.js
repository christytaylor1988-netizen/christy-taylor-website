import {analyse} from './spectrum.js';
self.onmessage=({data})=>{try{const bank=analyse(data.source);self.postMessage({bank},[bank.magnitudes.buffer,bank.window.buffer]);}catch(e){self.postMessage({error:e.message});}};
