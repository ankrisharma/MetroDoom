(() => {
  const keys='1234qwerasdfzxcv';
  const storeKey='metrodoom.sampler-kits.v1';
  const blank=()=>({name:'',asset:'',start:0,end:100,mode:'One shot',pitch:0,pan:0,volume:80,attack:0,release:12,tone:18000,group:0,color:'Sage',reverse:false,boost:1});
  const emptyKit=()=>Array.from({length:16},blank);
  function starter() {
    const kit=emptyKit();
    ['Kick','Snare','Closed hat','Open hat','Low tom','Mid tom','High tom','Crash'].forEach((name,i)=>{
      Object.assign(kit[i],{name,asset:voices[name],group:i===2||i===3?1:0});
    });
    return kit;
  }
  let pads=starter(),selected=0,clipboard,recorder,recordStream,recordToken=0,recordTimer,recording=false;
  let kitVersion=0,zoom=1;
  const decoded=new Map(), reversed=new WeakMap(), files=new Map(), voicesOn=new Map(), triggers=new Map();
  const buttons=[],fields=new Map();
  const colors={Sage:'#bdd298',Amber:'#e0b17e',Blue:'#8db8cf',Rose:'#ce9caa'};
  const say=text=>el('samplerMessage').textContent=text;
  const report=error=>say(error.message || 'Audio unavailable.');
  const ctx=()=>context??=new AudioContext();
  function bufferFor(asset) {
    if(!decoded.has(asset)){
      const task=(async()=>{
        const urls=Object.values(voices).includes(asset) ? ['/samples/'+asset+'.wav'] :
          asset.split('.').map(id=>'/api/sampler/audio/'+id);
        const parts=[];
        for(const url of urls){
          const response=await fetch(url);
          if(!response.ok) throw Error('Sample could not be loaded.');
          parts.push(await response.arrayBuffer());
        }
        return ctx().decodeAudioData(await new Blob(parts).arrayBuffer());
      })().catch(error=>{decoded.delete(asset);throw error;});
      decoded.set(asset,task);
    }
    return decoded.get(asset);
  }
  function backwards(buffer) {
    if(!reversed.has(buffer)){
      const b=ctx().createBuffer(buffer.numberOfChannels,buffer.length,buffer.sampleRate);
      for(let c=0;c<b.numberOfChannels;c++) b.getChannelData(c).set(buffer.getChannelData(c).slice().reverse());
      reversed.set(buffer,b);
    }
    return reversed.get(buffer);
  }
  function stop(i,immediate=false) {
    triggers.delete(i);
    const voice=voicesOn.get(i);
    if(!voice)return;
    voicesOn.delete(i);
    const now=context.currentTime,release=immediate ? .008 : voice.release;
    voice.gain.gain.cancelAndHoldAtTime(now);
    voice.gain.gain.linearRampToValueAtTime(0,now+release);
    voice.source.stop(now+release+.002);
    buttons[i].classList.remove('sounding');
  }
  function silence() {triggers.clear();for(const i of [...voicesOn.keys()])stop(i,true);}
  async function hit(i) {
    select(i);
    const pad=pads[i];
    if(!pad.asset)return;
    stop(i,true);
    const token=Symbol();
    triggers.set(i,token);
    try{
      await ctx().resume();
      const raw=await bufferFor(pad.asset);
      if(triggers.get(i)!==token || instrument!=='sampler')return;
      if(pad.group)for(const [other,v] of voicesOn)if(v.group===pad.group)stop(other,true);
      const source=context.createBufferSource(),gain=context.createGain(),pan=context.createStereoPanner(),filter=context.createBiquadFilter();
      source.buffer=pad.reverse?backwards(raw):raw;
      const from=(pad.reverse?100-pad.end:pad.start)*raw.duration/100;
      const to=(pad.reverse?100-pad.start:pad.end)*raw.duration/100;
      const speed=2**(pad.pitch/12), now=context.currentTime,length=(to-from)/speed;
      source.playbackRate.value=speed;
      source.loop=pad.mode==='Loop';source.loopStart=from;source.loopEnd=to;
      const level=pad.volume/100*pad.boost;
      const attack=Math.min(pad.attack/1000,length/2);
      gain.gain.setValueAtTime(0,now);
      gain.gain.linearRampToValueAtTime(level,now+Math.max(.001,attack));
      if(!source.loop){
        gain.gain.setValueAtTime(level,now+Math.max(attack,length-pad.release/1000,.001));
        gain.gain.linearRampToValueAtTime(0,now+Math.max(.002,length));
      }
      filter.type='lowpass';filter.frequency.value=pad.tone;
      pan.pan.value=pad.pan/100;
      source.connect(filter).connect(gain).connect(pan).connect(context.destination);
      voicesOn.set(i,{source,gain,group:pad.group,release:Math.max(.005,pad.release/1000)});
      source.onended=()=>{
        for(const node of [source,filter,gain,pan])node.disconnect();
        if(voicesOn.get(i)?.source===source){voicesOn.delete(i);buttons[i].classList.remove('sounding');}
      };
      buttons[i].classList.add('sounding');
      if(source.loop)source.start(now,from);else source.start(now,from,to-from);
    }catch(error){report(error);}
  }
  function release(i){if(pads[i].mode!=='One shot')stop(i);}
  async function waveform() {
    const pad=pads[selected],canvas=el('sampleWave'),c=canvas.getContext('2d');
    canvas.width=Math.max(200,canvas.clientWidth*devicePixelRatio);
    canvas.height=Math.max(60,canvas.clientHeight*devicePixelRatio);
    const w=canvas.width,h=canvas.height;
    c.clearRect(0,0,w,h);c.fillStyle='#505a51';c.fillRect(0,h/2,w,1);
    if(!pad.asset || instrument!=='sampler')return;
    try {
      const b=await bufferFor(pad.asset);
      if(pad!==pads[selected])return;
      const data=b.getChannelData(0);
      const view=windowRange(pad),offset=Math.floor(data.length*view.start);
      const stride=Math.max(1,Math.floor(data.length*view.width/w));
      c.fillStyle=colors[pad.color];
      for(let x=0;x<w;x++){
        let peak=0;
        for(let j=offset+x*stride;j<Math.min(offset+(x+1)*stride,data.length);j+=Math.max(1,Math.floor(stride/40)))peak=Math.max(peak,Math.abs(data[j]));
        c.fillRect(x,(1-peak)*h/2,1,Math.max(1,h*peak));
      }
      c.fillStyle='#111812aa';c.fillRect(0,0,w*(pad.start/100-view.start)/view.width,h);c.fillRect(w*(pad.end/100-view.start)/view.width,0,w,h);
    }catch(error){report(error);}
  }
  function windowRange(pad){
    const width=1/zoom;
    return {width,start:Math.max(0,Math.min(1-width,(pad.start+pad.end)/200-width/2))};
  }
  el('zoomInPad').onclick=()=>{zoom=Math.min(16,zoom*2);waveform();};
  el('zoomOutPad').onclick=()=>{zoom=Math.max(1,zoom/2);waveform();};
  function select(i) {
    if(i!==selected)zoom=1;
    selected=i;
    for(let n=0;n<16;n++){
      const pad=pads[n],b=buttons[n];
      b.lastElementChild.textContent=pad.name || 'Empty';
      b.style.setProperty('--pad-color',pad.asset?colors[pad.color]:'#59615c');
      b.setAttribute('aria-pressed',n===i);
      b.setAttribute('aria-label','Pad '+(n+1)+', '+(pad.name||'empty'));
    }
    el('padTitle').textContent='Pad '+(i+1)+' · '+(pads[i].name||'Empty');
    for(const [key,input] of fields)input.value=pads[i][key];
    el('reversePad').setAttribute('aria-pressed',pads[i].reverse);
    waveform();
  }
  for(let i=0;i<16;i++){
    const b=document.createElement('button');
    const shortcut=document.createElement('kbd');shortcut.textContent=keys[i].toUpperCase();
    b.append(shortcut,document.createElement('strong'));
    b.onpointerdown=e=>{if(e.button!==0)return;b.setPointerCapture(e.pointerId);hit(i);};
    b.onpointerup=b.onpointercancel=()=>release(i);
    b.onclick=e=>{if(e.detail===0){hit(i);if(pads[i].mode!=='One shot')setTimeout(()=>release(i),250);}};
    b.ondragover=e=>e.preventDefault();
    b.ondrop=e=>{e.preventDefault();select(i);importFile(e.dataTransfer.files[0],i).catch(report);};
    buttons.push(b);el('samplePads').append(b);
  }
  function control(key,label,choices,min,max,step=1){
    const wrap=document.createElement('label'),input=document.createElement(choices?'select':'input');
    wrap.append(label,input);
    if(choices)for(const v of choices)input.add(new Option(v,v));
    else Object.assign(input,{type:'number',min,max,step});
    input.onchange=()=>{
      const pad=pads[selected];
      let v=choices?input.value:input.valueAsNumber;
      if(!choices){if(!Number.isFinite(v))v=pad[key];v=Math.min(max,Math.max(min,v));}
      if(key==='group')v=Number(v);
      if(key==='start')v=Math.min(v,pad.end-.1);
      if(key==='end')v=Math.max(v,pad.start+.1);
      pad[key]=v;select(selected);
    };
    fields.set(key,input);el('padControls').append(wrap);
  }
  control('mode','Playback',['One shot','Gate','Loop']);
  control('group','Choke group',[0,1,2,3,4]);
  control('start','Start %',null,0,99.9,.1);control('end','End %',null,.1,100,.1);
  control('pitch','Pitch (st)',null,-24,24,.01);control('volume','Level %',null,0,100);
  control('pan','Pan',null,-100,100);control('tone','Low-pass Hz',null,60,20000);
  control('attack','Attack ms',null,0,2000);control('release','Release ms',null,0,3000);
  control('color','Color',Object.keys(colors));
  async function importFile(file,i,version=kitVersion) {
    if(!file)return;
    if(file.size>24*1024*1024)throw Error('Choose an audio file under 24 MB.');
    const buffer=await ctx().decodeAudioData(await file.arrayBuffer());
    if(buffer.duration>60.2)throw Error('Choose a sample up to one minute long.');
    if(version!==kitVersion || instrument!=='sampler')return;
    const asset='local-'+crypto.randomUUID();
    files.set(asset,file);decoded.set(asset,Promise.resolve(buffer));
    stop(i,true);pads[i]={...blank(),asset,name:file.name};select(selected);say('Sample loaded.');
  }
  el('importPad').onclick=()=>el('padFile').click();
  el('padFile').onchange=e=>{importFile(e.target.files[0],selected).catch(report);e.target.value='';};
  el('padLibrary').add(new Option('Load drum sound…',''));
  for(const name of Object.keys(voices))el('padLibrary').add(new Option(name,name));
  el('padLibrary').onchange=e=>{if(e.target.value){stop(selected,true);pads[selected]={...blank(),name:e.target.value,asset:voices[e.target.value]};select(selected);e.target.value='';}};
  el('reversePad').onclick=()=>{pads[selected].reverse=!pads[selected].reverse;select(selected);};
  el('normalizePad').onclick=async()=>{
    const pad=pads[selected];if(!pad.asset)return;
    try{
      const b=await bufferFor(pad.asset);let peak=0;
      for(let c=0;c<b.numberOfChannels;c++){
        const data=b.getChannelData(c);
        for(let i=Math.floor(b.length*pad.start/100);i<b.length*pad.end/100;i++)peak=Math.max(peak,Math.abs(data[i]));
      }
      if(peak>0)pad.boost=.95/peak;say('Level normalized.');
    }catch(error){report(error);}
  };
  el('cropPad').onclick=async()=>{
    const i=selected,pad=pads[i];if(!pad.asset)return;
    try{
      const buffer=await bufferFor(pad.asset);
      const start=Math.floor(buffer.length*pad.start/100);
      const frames=Math.max(1,Math.floor(buffer.length*pad.end/100)-start);
      const channels=Math.min(2,buffer.numberOfChannels),bytes=frames*channels*2;
      if(bytes+44>24*1024*1024)throw Error('Select a shorter range to crop.');
      const wav=new DataView(new ArrayBuffer(44+bytes));
      function tag(at,text){[...text].forEach((c,j)=>wav.setUint8(at+j,c.charCodeAt(0)));}
      tag(0,'RIFF');wav.setUint32(4,36+bytes,true);tag(8,'WAVE');tag(12,'fmt ');
      wav.setUint32(16,16,true);wav.setUint16(20,1,true);wav.setUint16(22,channels,true);
      wav.setUint32(24,buffer.sampleRate,true);wav.setUint32(28,buffer.sampleRate*channels*2,true);
      wav.setUint16(32,channels*2,true);wav.setUint16(34,16,true);tag(36,'data');wav.setUint32(40,bytes,true);
      for(let c=0;c<channels;c++){
        const samples=buffer.getChannelData(c);
        for(let j=0;j<frames;j++)wav.setInt16(44+(j*channels+c)*2,Math.max(-1,Math.min(1,samples[start+j]))*32767,true);
      }
      const cropped=await ctx().decodeAudioData(wav.buffer.slice(0));
      if(pads[i]!==pad || instrument!=='sampler')return;
      const asset='local-'+crypto.randomUUID();
      files.set(asset,new Blob([wav.buffer],{type:'audio/wav'}));decoded.set(asset,Promise.resolve(cropped));
      Object.assign(pad,{asset,start:0,end:100});select(selected);say('Trimmed range cropped.');
    }catch(error){report(error);}
  };
  el('copyPad').onclick=()=>{clipboard={...pads[selected]};say('Pad copied.');};
  el('pastePad').onclick=()=>{if(clipboard){stop(selected,true);pads[selected]={...clipboard};select(selected);}};
  el('clearPad').onclick=()=>{stop(selected,true);pads[selected]=blank();select(selected);};
  el('slicePad').onclick=()=>{
    const pad=pads[selected],empty=pads.map((p,i)=>p.asset?-1:i).filter(i=>i>=0);
    if(!pad.asset || empty.length<2){say('Select a sample and leave at least two pads empty.');return;}
    const width=(pad.end-pad.start)/empty.length;
    empty.forEach((i,n)=>{pads[i]={...pad,name:pad.name+' · '+(n+1),start:pad.start+n*width,end:pad.start+(n+1)*width};});
    select(selected);say('Created '+empty.length+' equal slices.');
  };
  function cancelRecording(){
    recordToken++;recording=false;clearTimeout(recordTimer);
    if(recorder?.state==='recording')recorder.stop();
    recordStream?.getTracks().forEach(t=>t.stop());recordStream=null;
    el('recordPad').textContent='Record mic';
  }
  el('recordPad').onclick=async()=>{
    if(recording){
      if(recorder?.state==='recording')recorder.stop();else cancelRecording();
      return;
    }
    const token=++recordToken,i=selected,version=kitVersion;
    recording=true;el('recordPad').textContent='Cancel';say('Requesting microphone…');
    try{
      if(!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)throw Error('Recording requires a supported browser on HTTPS or localhost.');
      const stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if(token!==recordToken){stream.getTracks().forEach(t=>t.stop());return;}
      recordStream=stream;const take=new MediaRecorder(stream),chunks=[];
      recorder=take;take.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
      take.onstop=async()=>{
        stream.getTracks().forEach(t=>t.stop());if(token!==recordToken)return;
        clearTimeout(recordTimer);recording=false;recordStream=null;el('recordPad').textContent='Record mic';
        try{await importFile(new File(chunks,'Mic take',{type:take.mimeType}),i,version);}catch(error){report(error);}
      };
      take.start();el('recordPad').textContent='Stop recording';say('Recording pad '+(i+1));
      recordTimer=setTimeout(()=>{if(take.state==='recording')take.stop();},59000);
    }catch(error){if(token===recordToken){cancelRecording();report(error);}}
  };
  function library(){return readSaved(storeKey)||[];}
  function list(value='starter'){
    options(el('sampleKits'),[['starter','Studio kit'],['empty','Empty kit'],...library().map(k=>['saved:'+k.name,k.name])],value);
  }
  el('sampleKits').onchange=e=>{
    silence();cancelRecording();kitVersion++;clipboard=null;files.clear();decoded.clear();
    const value=e.target.value,kit=library().find(k=>'saved:'+k.name===value);
    pads=kit?kit.pads:value==='empty'?emptyKit():starter();
    el('kitName').value=kit?.name || (value==='empty'?'Untitled kit':'Studio kit');
    select(0);say('');
  };
  el('saveKit').onclick=async()=>{
    const name=el('kitName').value.trim();if(!name){say('Enter a kit name.');return;}
    const snapshot=pads.map(p=>({...p})),uploads=new Map(files);
    el('saveKit').disabled=true;say('Saving kit…');
    try{
      const ids=new Map();
      for(const pad of snapshot){
        if(!pad.asset.startsWith('local-'))continue;
        if(!ids.has(pad.asset)){
          const file=uploads.get(pad.asset),parts=[];
          const chunkSize=3*1024*1024;
          for(let offset=0;offset<file.size;offset+=chunkSize){
            const r=await fetch('/api/sampler/audio',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-User-Id':String(activeUser.userId)},body:file.slice(offset,offset+chunkSize)});
            if(!r.ok)throw Error('Sample upload failed. Please retry.');
            parts.push((await r.json()).id);
          }
          ids.set(pad.asset,parts.join('.'));
        }
        pad.asset=ids.get(pad.asset);
      }
      const kits=library().filter(k=>k.name!==name);kits.push({name,pads:snapshot});
      await accountStore.setItem(storeKey,JSON.stringify(kits));
      for(const pad of pads)if(ids.has(pad.asset)){
        const id=ids.get(pad.asset);decoded.set(id,decoded.get(pad.asset));pad.asset=id;
      }
      list('saved:'+name);say('Kit saved to your account.');
    }catch(error){report(error);}finally{el('saveKit').disabled=false;}
  };
  el('stopPads').onclick=silence;
  document.addEventListener('keydown',e=>{
    if(instrument!=='sampler'||e.repeat||e.ctrlKey||e.metaKey||e.altKey||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;
    const i=keys.indexOf(e.key.toLowerCase());if(i>=0){e.preventDefault();hit(i);}
  });
  document.addEventListener('keyup',e=>{if(instrument==='sampler'){const i=keys.indexOf(e.key.toLowerCase());if(i>=0)release(i);}});
  window.addEventListener('blur',silence);
  function leave(){silence();cancelRecording();}
  document.addEventListener('samplerleave',leave);window.addEventListener('pagehide',leave);
  list();select(0);new ResizeObserver(()=>{if(instrument==='sampler')waveform();}).observe(el('sampleWave'));
})();

