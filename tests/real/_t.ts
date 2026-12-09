import { ObsClient } from '../../src/renderer/obs/client';
let open=false; const c=new ObsClient('ws://127.0.0.1:4455',()=>{},o=>{open=o}); c.connect();
(async()=>{ for(let i=0;i<30&&!open;i++) await new Promise(r=>setTimeout(r,300));
 const t:any=await c.request('GetSceneTransitionList'); console.log(t.transitions.map((x:any)=>x.transitionName+':'+x.transitionKind).join(' | '));
 console.log(JSON.stringify(await c.request('GetProfileParameter',{parameterCategory:'SimpleOutput',parameterName:'RecFormat2'})));
 console.log(JSON.stringify(await c.request('GetSceneCollectionList')));
 process.exit(0)})();
