const samplerAudio = (() => {
  const cache=new Map(), recordings=new Map(), uploaded=new Map();
  const offline=typeof activeUser==='undefined';
  let db;
  async function localAudio(id,blob){
    if(!db) db=new Promise((resolve,reject)=>{
      const open=indexedDB.open('metrodoom-recorded-audio',1);
      open.onupgradeneeded=()=>open.result.createObjectStore('takes');
      open.onsuccess=()=>resolve(open.result);
      open.onerror=()=>reject(open.error);
    });
    const database=await db;
    return new Promise((resolve,reject)=>{
      const tx=database.transaction('takes',blob?'readwrite':'readonly');
      const store=tx.objectStore('takes');
      const request=blob?store.put(blob,id):store.get(id);
      tx.oncomplete=()=>resolve(request.result);
      tx.onabort=()=>reject(tx.error);
    });
  }
  async function load(id){
    let blob=recordings.get(id);
    if(!blob && id.startsWith('device-')) blob=await localAudio(id);
    if(!blob){
      if(!/^[a-f0-9]{64}(\.[a-f0-9]{64})*$/.test(id)) throw Error('Recording unavailable.');
      const parts=[];
      for(const part of id.split('.')){
        const response=await fetch('/api/sampler/audio/'+part);
        if(!response.ok) throw Error('Could not load recording.');
        parts.push(await response.blob());
      }
      blob=new Blob(parts);
    }
    context??=new AudioContext();
    return context.decodeAudioData(await blob.arrayBuffer());
  }
  function buffer(id){
    if(!cache.has(id)) cache.set(id,load(id).catch(error=>{cache.delete(id);throw error;}));
    return cache.get(id);
  }
  async function persist(id){
    if(!recordings.has(id)) return id;
    if(uploaded.has(id)) return uploaded.get(id);
    const blob=recordings.get(id);
    let result=id;
    if(offline) await localAudio(id,blob);
    else {
      const parts=[], chunk=3*1024*1024;
      for(let at=0;at<blob.size;at+=chunk){
        const response=await fetch('/api/sampler/audio',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-User-Id':String(activeUser.userId)},body:blob.slice(at,at+chunk)});
        if(!response.ok) throw Error('Recording upload failed. Try saving again.');
        parts.push((await response.json()).id);
      }
      result=parts.join('.');
    }
    uploaded.set(id,result);cache.set(result,cache.get(id));return result;
  }
  return {buffer,persist,recordings};
})();
(() => {
  const storeKey='metrodoom.sampler-kits.v1';
  const say=text=>el('samplerMessage').textContent=text;
  const report=error=>say(error.message || 'Audio unavailable.');
  const library=()=>readSaved(storeKey)||[];
  const emptyKit=()=>Array.from({length:16},()=>({asset:'',name:''}));
  let pads=emptyKit(), draft, audio, armed=false, editPad=-1, capturePad=-1, lastTap=null;
  let recorder,recordStream,recordToken=0,recordTimer,kitVersion=0,viewVersion=0,busy=false;
  const wave=el('sampleWave'),clip=el('sampleClip'),buttons=[],playing=new Set();
  function render(){
    el('waveEditor').hidden=!draft;
    el('editorTitle').textContent=draft?'Pad '+(editPad+1)+' waveform':'Pad recordings';
    if(draft){
      el('trimWindow').style.left=draft.start+'%';
      el('trimWindow').style.right=(100-draft.end)+'%';
      for(const [id,key,min,max] of [['trimStart','start',0,draft.end-0.1],['trimEnd','end',draft.start+0.1,100]]){
        const handle=el(id);
        handle.setAttribute('aria-valuenow',draft[key].toFixed(1));
        handle.setAttribute('aria-valuemin',min.toFixed(1));handle.setAttribute('aria-valuemax',max.toFixed(1));
        handle.setAttribute('aria-valuetext',(audio.duration*draft[key]/100).toFixed(2)+' seconds');
      }
    }
    clip.disabled=!draft;
    clip.setAttribute('aria-pressed',armed);
    clip.textContent=draft?(el('clipTag').value.trim()||'Clip')+' · '+((draft.end-draft.start)*audio.duration/100).toFixed(2)+' s':'Selected clip';
    buttons.forEach((button,i)=>{
      button.classList.toggle('recording',capturePad===i);
      button.lastElementChild.textContent=capturePad===i?'? REC':pads[i].name || 'Empty';
      button.disabled=busy || (capturePad!==-1 && capturePad!==i);
      button.style.setProperty('--pad-color',pads[i].asset?'var(--accent)':'#59615c');
    });
    el('mapPads').disabled=el('saveKit').disabled=busy||capturePad!==-1||!pads.some(p=>p.asset);
    const c=wave.getContext('2d'),w=wave.width=Math.max(1,Math.round(wave.clientWidth*devicePixelRatio)),h=wave.height=Math.max(1,Math.round(wave.clientHeight*devicePixelRatio));
    c.fillStyle='#62705e';c.fillRect(0,h/2,w,1);
    if(!audio)return;
    const data=audio.getChannelData(0);
    c.fillStyle='#bdd298';
    for(let x=0;x<w;x++){
      const from=Math.floor(x*data.length/w),to=Math.max(from+1,Math.floor((x+1)*data.length/w));
      let peak=0;
      for(let j=from;j<to;j+=Math.max(1,Math.floor((to-from)/40))) peak=Math.max(peak,Math.abs(data[j]));
      c.fillRect(x,(1-peak)*h/2,1,Math.max(1,h*peak));
    }
    c.fillStyle='#101412bd';c.fillRect(0,0,w*draft.start/100,h);c.fillRect(w*draft.end/100,0,w,h);
  }
  const percent=e=>Math.min(100,Math.max(0,(e.clientX-wave.getBoundingClientRect().left)/wave.clientWidth*100));
  for(const [id,key] of [['trimStart','start'],['trimEnd','end']]){
    const handle=el(id);
    function trim(value){
      if(!draft)return;
      draft[key]=key==='start'?Math.max(0,Math.min(value,draft.end-0.1)):Math.min(100,Math.max(value,draft.start+0.1));
      render();
    }
    let offset=0;
    handle.onpointerdown=e=>{
      if(!draft)return;
      offset=draft[key]-percent(e);
      handle.setPointerCapture(e.pointerId);
    };
    handle.onpointermove=e=>{if(handle.hasPointerCapture(e.pointerId))trim(percent(e)+offset);};
    handle.onkeydown=e=>{
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
        e.preventDefault();trim(draft[key]+(e.key==='ArrowRight'?1:-1)*(e.shiftKey?5:0.1));
      }
    };
  }
  function place(i){
    if(!draft || capturePad!==-1 || busy)return;
    pads[i]={...draft,name:el('clipTag').value.trim()||'Pad '+(i+1)};
    armed=false;render();say('Assigned to pad '+(i+1)+'.');
  }
  clip.onclick=()=>{armed=!armed;render();};
  clip.ondragstart=e=>{e.dataTransfer.setData('text/x-metrodoom-clip','selection');};
  clip.onpointerdown=e=>{
    if(e.pointerType!=='mouse' && draft)clip.setPointerCapture(e.pointerId);
  };
  clip.onpointerup=e=>{
    if(e.pointerType==='mouse' || !draft)return;
    const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('#samplePads button');
    const pad=buttons.indexOf(target);
    if(pad>=0){
      place(pad);
      const suppressClick=event=>event.stopImmediatePropagation();
      clip.addEventListener('click',suppressClick,{once:true,capture:true});
      // A drag may end without a click; keep the following tap usable.
      setTimeout(()=>clip.removeEventListener('click',suppressClick,true),0);
    }
  };
  el('clipTag').oninput=()=>{if(draft)draft.name=el('clipTag').value.trim()||'Pad '+(editPad+1);render();};
  async function inspect(i){
    const pad=pads[i], ticket=++viewVersion;
    if(!pad.asset)return;
    context??=new AudioContext();await context.resume();
    const decoded=await samplerAudio.buffer(pad.asset);
    if(ticket!==viewVersion || instrument!=='sampler')return;
    editPad=i;draft=pad;audio=decoded;el('clipTag').value=pad.name;render();
    const source=context.createBufferSource();source.buffer=decoded;source.connect(context.destination);
    playing.add(source);source.onended=()=>{playing.delete(source);source.disconnect();};
    source.start(0,decoded.duration*pad.start/100,decoded.duration*(pad.end-pad.start)/100);
  }
  for(let i=0;i<16;i++){
    const b=document.createElement('button'),label=document.createElement('span');
    label.textContent='Pad '+(i+1);b.append(label,document.createElement('strong'));
    b.onclick=e=>{
      if(capturePad===i){
        if(recorder?.state==='recording')recorder.stop();
        else if(!recorder){cancelRecording();say('Recording canceled.');}
        return;
      }
      if(armed){place(i);return;}
      if(!pads[i].asset){startRecording(i);return;}
      const now=performance.now();
      if(lastTap?.pad===i && (e.detail===2 || now-lastTap.time<350)){
        lastTap=null;startRecording(i);
      }else{
        lastTap={pad:i,time:now};inspect(i).catch(report);
      }
    };
    b.ondragover=e=>{if(e.dataTransfer.types.includes('text/x-metrodoom-clip'))e.preventDefault();};
    b.ondrop=e=>{e.preventDefault();if(e.dataTransfer.getData('text/x-metrodoom-clip')==='selection')place(i);};
    buttons.push(b);el('samplePads').append(b);
  }
  async function finishRecording(blob,version,token){
    const id='device-'+crypto.randomUUID();
    samplerAudio.recordings.set(id,blob);
    const decoded=await samplerAudio.buffer(id);
    if(version!==kitVersion || token!==recordToken)return;
    pads[capturePad]={asset:id,start:0,end:100,name:pads[capturePad].name||'Pad '+(capturePad+1)};
    say('Recording ready. Click the pad to edit.');
  }
  function cancelRecording(){
    recordToken++;clearTimeout(recordTimer);
    if(recorder?.state==='recording')recorder.stop();
    recordStream?.getTracks().forEach(t=>t.stop());recordStream=null;
    recorder=null;capturePad=-1;lastTap=null;render();
  }
  async function startRecording(i){
    if(capturePad!==-1)return;
    const token=++recordToken,version=kitVersion;
    capturePad=i;viewVersion++;draft=null;audio=null;editPad=-1;armed=false;lastTap=null;
    for(const source of playing)source.stop();
    render();say('Requesting microphone?');
    try{
      if(!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)throw Error('Recording requires a supported browser on HTTPS or localhost.');
      const stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if(token!==recordToken){stream.getTracks().forEach(t=>t.stop());return;}
      recordStream=stream;const take=new MediaRecorder(stream),chunks=[];
      recorder=take;take.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
      take.onstop=async()=>{
        stream.getTracks().forEach(t=>t.stop());if(token!==recordToken)return;
        clearTimeout(recordTimer);recordStream=null;
        try{await finishRecording(new Blob(chunks,{type:take.mimeType}),version,token);}
        catch(error){if(token===recordToken)report(error);}
        finally{if(token===recordToken){capturePad=-1;recorder=null;render();}}
      };
      take.onerror=()=>{if(token===recordToken){cancelRecording();say('Recording failed. Please try again.');}};
      take.start();say('Recording pad '+(i+1)+'. Click it to stop.');
      recordTimer=setTimeout(()=>{if(take.state==='recording')take.stop();},59000);
    }catch(error){if(token===recordToken){cancelRecording();report(error);}}
  };

  function list(value=''){
    options(el('sampleKits'),[['','New kit'],...library().map(k=>[k.name,k.name])],value);
  }
  function leave(){
    viewVersion++;cancelRecording();
    for(const source of playing)source.stop();
    playing.clear();
  }
  el('sampleKits').onchange=e=>{
    leave();kitVersion++;editPad=-1;draft=null;audio=null;armed=false;
    const kit=library().find(k=>k.name===e.target.value);
    pads=emptyKit().map((empty,i)=>{
      const pad=kit?.pads?.[i];
      if(!pad?.asset || Object.values(voices).includes(pad.asset))return empty;
      return {asset:pad.asset,name:pad.name||'Pad '+(i+1),start:pad.start??0,end:pad.end??100};
    });
    el('kitName').value=kit?.name||'';el('clipTag').value='';render();say('');
  };
  async function commit(map){
    if(busy)return;
    const name=el('kitName').value.trim();
    if(!map&&!name){say('Enter a kit name.');return;}
    const snapshot=pads.map(p=>({...p})),version=kitVersion;
    busy=true;render();say(map?'Preparing grid…':'Saving kit…');
    try {
      for(const p of snapshot)if(p.asset)p.asset=await samplerAudio.persist(p.asset);
      if(version!==kitVersion || instrument!=='sampler')return;
      if(map){
        loop.tracks=snapshot.flatMap((p,i)=>{
          if(!p.asset)return [];
          const previous=loop.tracks.find(t=>t.sample?.pad===i);
          return [{...makeTrack('Pad '+(i+1)+' · '+p.name),hits:previous?.hits||{},sample:{...p,pad:i}}];
        });
        arrangementName=name;page=0;refreshGrid();saveLoop();selectMode('drums');
      }else{
        const kits=library().filter(k=>k.name!==name);
        kits.push({name,pads:snapshot});await accountStore.setItem(storeKey,JSON.stringify(kits));
        list(name);say('Kit saved.');
      }
    }catch(error){report(error);}finally{busy=false;render();}
  }
  el('saveKit').onclick=()=>commit(false);
  el('mapPads').onclick=()=>commit(true);
  document.addEventListener('samplerleave',leave);window.addEventListener('pagehide',leave);
  list();render();new ResizeObserver(render).observe(wave);
})();
