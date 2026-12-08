// Scale the whole UI with the window (design size 1280x720); panels are flex/grid and fill the rest.
(function(){const de=document.documentElement;function fit(){const z=Math.max(.5,Math.min(innerWidth/1280,innerHeight/720));de.style.zoom=z;de.style.setProperty('--z',z);de.style.setProperty('--vh',(innerHeight/z)+'px');de.style.setProperty('--vw',(innerWidth/z)+'px');}
addEventListener('resize',fit);fit();})();
