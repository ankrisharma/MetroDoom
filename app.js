const el = id => document.getElementById(id);
const pattern = el('pattern');
let bpm = 120, count = 4, accents = new Set([0]);
let context, interval, nextTime, beat = 0, generation = 0, running = false;
let taps = [];
let clicksPerBeat = 1;
const rhythmPresets = [
  ['Quarters',1], ['8ths',2], ['8th triplets',3],
  ['16ths',4], ['16th triplets',6], ['32nds',8]
];
for (const [name, clicks] of rhythmPresets) {
  const button = document.createElement('button');
  button.textContent = name;
  button.title = name + ' · ' + clicks + (clicks === 1 ? ' click' : ' clicks') + ' per beat';
  button.setAttribute('aria-pressed', clicks === clicksPerBeat);
  button.onclick = () => {
    selectMode('metronome');
    clicksPerBeat = clicks;
    el('currentRhythm').textContent = name;

    for (const item of el('rhythms').children) item.setAttribute('aria-pressed',item === button);
  };
  el('rhythms').append(button);
}
for (let i = 1; i <= 12; i++) el('beats').add(new Option(i, i));
el('beats').value = count;
el('beats').setAttribute('aria-label','Beats per cycle');
function drawPattern() {
  pattern.replaceChildren();
  pattern.style.setProperty('--count', count);
  for (let i = 0; i < count; i++) {
    const button = document.createElement('button');
    button.textContent = String(i + 1);
    button.setAttribute('aria-label','Accent beat ' + (i + 1));
    button.setAttribute('aria-pressed', accents.has(i));
    button.onclick = () => {
      if (accents.has(i)) accents.delete(i);
      else accents.add(i);
      button.setAttribute('aria-pressed', accents.has(i));
    };
    pattern.append(button);
  }
}
drawPattern();
function setTempo(value) {
  bpm = Math.max(30, Math.min(300, Math.round(value) || bpm));
  el('tempo').textContent = bpm;
  for (const id of ['number','range']) el(id).value = bpm;
}
el('range').oninput = e => setTempo(+e.target.value);
el('number').onchange = e => setTempo(+e.target.value);
el('minus').onclick = () => setTempo(bpm-1);
el('plus').onclick = () => setTempo(bpm+1);
el('beats').onchange = e => { count = +e.target.value; beat %= count; drawPattern(); };
function playClick(index, time, subdivision = false) {
    const voice = el('sound').value;
    const oscillator = context.createOscillator(), gain = context.createGain();
    const accent = !subdivision && accents.has(index);
    const frequency = {'Digital':1250,'Woodblock':740,'Soft tick':860}[voice] * (accent ? 1.4 : 1);
    oscillator.type = voice === 'Woodblock' ? 'triangle' : 'sine';
    oscillator.frequency.setValueAtTime(frequency,time);
    oscillator.frequency.exponentialRampToValueAtTime(frequency * .6,time + .035);
    gain.gain.setValueAtTime(.0001,time);
    gain.gain.exponentialRampToValueAtTime((subdivision ? .16 : accent ? .46 : .29) * (voice === 'Soft tick' ? .55 : 1),time+.002);
    gain.gain.exponentialRampToValueAtTime(.0001,time+.05);
    oscillator.connect(gain).connect(outputBus);
    oscillator.start(time); oscillator.stop(time+.055);
}
let routine = null;
let nextTrainerChange = Infinity;
let trainerStep = 1;
function resetTrainerClock() {
  nextTrainerChange = running && !drumMode && context && Number(el('trainerMode').value)
    ? context.currentTime + 5 : Infinity;
}
el('trainerMode').onchange = () => {
  el('trainerStep').disabled = el('trainerMode').value === '0';
  resetTrainerClock();
};
el('trainerStep').onchange = e => {
  const value = e.target.valueAsNumber;
  if (Number.isFinite(value)) trainerStep = Math.max(1, Math.min(270, Math.round(value)));
  e.target.value = trainerStep;
};
function advanceTrainer(now) {
  if (now < nextTrainerChange) return;
  const elapsedSteps = 1 + Math.floor((now - nextTrainerChange) / 5);
  nextTrainerChange += elapsedSteps * 5;
  const delta = Number(el('trainerMode').value) * trainerStep * elapsedSteps;
  setTempo(Math.max(30, Math.min(300, bpm + delta)));
}
const needle = el('needle');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const swings = [];
let needleFrame = 0, nextAngle = -60, nextQuarter = 0;

function drawNeedle() {
  const stamp = context.getOutputTimestamp?.();
  const now = stamp?.performanceTime > 0
    ? stamp.contextTime + (performance.now() - stamp.performanceTime) / 1000
    : context.currentTime - (context.outputLatency || 0);
  while (swings.length > 1 && swings[1].start <= now) swings.shift();
  const {start, duration, angle, quarter, length} = swings[0];
  const phase = Math.max(0, Math.min(1, (now - start) / duration));
  const position = reducedMotion.matches ? angle : angle * Math.cos(Math.PI * phase);
  drummerAvatar.draw(quarter + phase * length, now >= start, reducedMotion.matches);
  needle.style.transform = 'rotate(' + position + 'deg)';
  needleFrame = requestAnimationFrame(drawNeedle);
}
function scheduleSwing(start, duration, length = 1) {
  swings.push({start, duration, angle: nextAngle, quarter: nextQuarter, length});
  nextQuarter += length;
  nextAngle = -nextAngle;
  if (!needleFrame) needleFrame = requestAnimationFrame(drawNeedle);
}
function schedule() {
  if (routine) { scheduleRoutine(); return; }
  advanceTrainer(context.currentTime);
  if (nextTime < context.currentTime) nextTime = context.currentTime + .005;
  while (nextTime < context.currentTime + .09) {
    const index = beat, token = generation;
    const duration = 60 / bpm / (drumMode ? loop.division : 1);
    if (drumMode) scheduleDrums(index,nextTime,duration);
    else {
      scheduleSwing(nextTime, duration);
      for (let click = 0; click < clicksPerBeat; click++) {
        playClick(index, nextTime + duration * click / clicksPerBeat, click > 0);
      }
    }
    setTimeout(() => {
      if (generation !== token) return;
      if (drumMode) showPlayhead(index);
      else {
        Array.from(pattern.children).forEach((b,i)=>b.classList.toggle('active',i===index));
      }
    }, Math.max(0,(nextTime-context.currentTime)*1000));
    beat = (beat+1) % (drumMode ? loop.bars * stepsPerBar() : count);
    nextTime += duration;
  }
}
async function toggle() {
  const token = ++generation;
  running = !running;
  document.body.classList.toggle('playing',running);
  updatePlayLabel();
  if (!running) {
    if (routine) endRoutine();
    nextTrainerChange = Infinity;
    clearInterval(interval);
    cancelAnimationFrame(needleFrame);
    needleFrame = 0;
    swings.length = 0;
    nextAngle = -60;
    nextQuarter = 0;
    needle.style.removeProperty('transform');
    drummerAvatar.draw();
    outputBus?.disconnect();
    showPlayhead(-1);
    Array.from(pattern.children).forEach(b=>b.classList.remove('active'));
    return;
  }
  context ??= new AudioContext();
  await context.resume();
  if(drumMode && token===generation) {
    try { await loadDrumKit(); }
    catch {
      if(token===generation){
        toggle();
        el('play').title='Kit unavailable. Press play to retry.';
      }
      return;
    }
  }
  if (token !== generation) return;
  outputBus = context.createGain();
  outputBus.connect(context.destination);
  resetTrainerClock();
  beat = 0; nextTime = context.currentTime + .015;
  schedule(); interval = setInterval(schedule,25);
}
function tap() {
  if (routine) return;
  const now = performance.now();
  if (now - taps.at(-1) > 2200) taps = [];
  taps.push(now); taps = taps.slice(-6);
  if (taps.length > 1) setTempo(60000*(taps.length-1)/(now-taps[0]));
}
el('meterStage').onclick = toggle;
el('play').onclick = toggle;
el('tap').onclick = tap;
document.addEventListener('keydown',e=>{
  if (instrument === 'tuner' || instrument === 'sampler') return;
  if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || ['INPUT','SELECT'].includes(e.target.tagName)) return;
  if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); toggle(); }
  if (e.key.toLowerCase() === 't') tap();
});

let drumMode = false, outputBus;
function updatePlayLabel() {
  const label = (running ? 'Stop ' : 'Start ') + (drumMode ? 'loop' : 'metronome');
  el('meterStage').setAttribute('aria-label', running ? 'Pause metronome' : 'Start metronome');
  el('play').textContent = running ? '■' : '▶';
  el('play').setAttribute('aria-label',label);
  el('play').title = label + ' (Space)';
}
let instrument = 'metronome', samplerGridOpen=false;
function selectMode(mode) {
  if (samplerGridOpen) closeSamplerGrid();
  if (mode === instrument) return;
  if (running) toggle();
  if (instrument === 'tuner') stopListening();
  if(instrument==='sampler') document.dispatchEvent(new Event('samplerleave'));
  instrument = mode;
  drumMode = mode === 'drums';
  const tuning = mode === 'tuner';
  try { accountStore.setItem('metrodoom.instrument',mode); } catch {}
  el('drums').hidden = !drumMode;
  el('drumFiles').hidden = !drumMode;
  el('cyclePanel').hidden = el('clickPanel').hidden = mode !== 'metronome';
  el('tuner').hidden = !tuning;
  el('transport').hidden = tuning || mode==='sampler';
  el('sampler').hidden = mode!=='sampler';
  document.body.classList.toggle('drum-mode',drumMode);
  setLibraryOpen(false);
  el('browsePresets').hidden = mode !== 'metronome';
  for (const button of document.querySelectorAll('nav [data-mode]')) button.setAttribute('aria-pressed',button.dataset.mode===mode);
  document.title = 'Metrodoom | ' + ({metronome:'Metronome', drums:'Drum machine', tuner:'Tuner',sampler:'Sampler'})[mode];
  updatePlayLabel();
}
for (const button of document.querySelectorAll('nav [data-mode]')) {
  button.onclick=()=>selectMode(button.dataset.mode);
}
function setLibraryOpen(open) {
  el('presetLibrary').hidden=!open;
  for (const id of ['browsePresets','currentRhythm']) el(id).setAttribute('aria-expanded',open);
}
function refreshLibraryRoutines() {  const list=el('libraryRoutines');
  list.replaceChildren();
  for (const name of ['',...Object.keys(savedRoutines())]) {
    const button=document.createElement('button');
    button.textContent=name || '+ New routine';
    button.onclick=()=>{
  
      selectMode('metronome');
      listRoutines(name); loadRoutine(name);
      el('routineDialog').showModal();
    };
    list.append(button);
  }
}
function browsePresets() {
  if (instrument!=='metronome') return;
  if (el('presetLibrary').hidden) refreshLibraryRoutines();
  setLibraryOpen(el('presetLibrary').hidden);
}
el('browsePresets').onclick=browsePresets;
el('currentRhythm').onclick=browsePresets;
const voiceFamilies = {
  Drums:['Kick','Snare','Rim'],
  Toms:['Tom','High tom','Mid tom','Low tom','Floor tom'],
  Cymbals:['Closed hat','Open hat','Crash','Dark crash','Ride','Ride bell','Splash','China'],
  Percussion:['Shaker','Block','High bongo','Low bongo','Conga','Cowbell','Claves','Tambourine','Triangle']
};
const voices=Object.fromEntries(Object.values(voiceFamilies).flat().map(name=>[name,name.toLowerCase().replaceAll(' ','-')]));
const drumBuffers=new Map();
let kitLoading;
const openHats=new Set();
async function loadDrumKit() {
  const samples=loop.tracks.filter(track=>track.sample);
  await Promise.all(samples.map(async track=>{
    const buffer=await samplerAudio.buffer(track.sample.asset);
    drumBuffers.set(track.sample.asset,buffer);
  }));
  if(samples.length===loop.tracks.length) return;
  if (!kitLoading) {
    kitLoading=Promise.all(Object.entries(voices).map(async ([name,file])=>{
      if(drumBuffers.has(name)) return;
      const response=await fetch('/samples/'+file+'.wav');
      if(!response.ok) throw new Error('Missing drum sample: '+name);
      drumBuffers.set(name,await context.decodeAudioData(await response.arrayBuffer()));
    })).catch(error=>{kitLoading=null;throw error;});
  }
  return kitLoading;
}
const strokes = {
  Normal:{mark:'●',level:1}, Accent:{mark:'▲',level:1.25},
  Ghost:{mark:'◦',level:.32}, Flam:{mark:'ƒ',level:1},
  Double:{mark:'Ⅱ',level:1}, Roll:{mark:'≋',level:1}
};
const divisions = {1:'Quarter',2:'Eighth',3:'Eighth triplet',4:'Sixteenth',6:'Sixteenth triplet',8:'Thirty-second'};
const makeTrack = voice => ({voice,volume:80,tune:0,mute:false,hits:{}});
// Keep bar positions and 24 ticks per quarter independent of the visible grid.
const hitKey = (bar,step,division) => bar + '/' + (step*24/division);
const saveKey = 'metrodoom.pattern.v2';
function readSaved(key) {
  try { return JSON.parse(accountStore.getItem(key)); } catch { return null; }
}
function loadLoop(saved) {
  if (saved && Array.isArray(saved.tracks) && saved.tracks.length && divisions[saved.division]
      && Number.isInteger(saved.bars) && saved.bars>=1 && saved.bars<=8
      && Number.isInteger(saved.beats) && saved.beats>=1 && saved.beats<=30
      && saved.tracks.every(track=>track && (Object.hasOwn(voices,track.voice) || (track.sample?.asset && typeof track.voice==="string")) && track.hits)) return saved;
  const tracks = ['Kick','Snare','Closed hat'].map(makeTrack);
  const old = readSaved('metrodoom.pattern.v1');
  const defaults = [[0,8],[4,12],[0,2,4,6,8,10,12,14]];
  tracks.forEach((track,row)=>{
    for(let step=0;step<16;step++) {
      if(old?.[row]?.[step] ?? defaults[row].includes(step))
        track.hits[hitKey(0,step,4)] = {type:'Normal',velocity:80,gap:24};
    }
  });
  return {bars:1,beats:4,division:4,tracks};
}
const samplerGridKey='metrodoom.sampler-grid.v1';
const savedPattern=readSaved(saveKey);
const legacyMapped=savedPattern?.tracks?.length && savedPattern.tracks.every(t=>t.sample?.asset);
const drumLoop=loadLoop(legacyMapped ? null : savedPattern);
const samplerLoop=readSaved(samplerGridKey) || (legacyMapped ? savedPattern : {bars:1,beats:4,division:4,tracks:[]});
if(legacyMapped) accountStore.setItem(samplerGridKey,JSON.stringify(samplerLoop));
let loop=drumLoop;
const starterKit = ['Kick','Snare','High tom','Mid tom','Low tom','Crash','Dark crash','Ride','Open hat','Closed hat'];
function soundName(voice) {
  return voice === 'Crash' ? 'Bright crash' : voice;
}
function soundIcon(voice) {
  if (voiceFamilies.Toms.includes(voice)) return '▱';
  if (voice.includes('hat')) return '≋';
  if (voiceFamilies.Cymbals.includes(voice)) return '◉';
  if (voiceFamilies.Drums.includes(voice)) return '▤';
  return {Triangle:'△',Cowbell:'♢',Tambourine:'◌',Claves:'╱╱',Shaker:'◈'}[voice] || '▱';
}
if (!loop.starterKitInitialized) {
  const previous = [...loop.tracks];
  loop.tracks = starterKit.map(voice=>{
    const i = previous.findIndex(track=>track.voice===voice);
    return i<0 ? makeTrack(voice) : previous.splice(i,1)[0];
  });
  loop.tracks.push(...previous.filter(track=>Object.keys(track.hits).length || track.volume!==80 || track.tune!==0 || track.mute));
  loop.starterKitInitialized = true;
  saveLoop();
}
let page = 0, stepLabels = [];
const stepsPerBar = () => loop.beats * loop.division;
function saveLoop() {
  try { accountStore.setItem(samplerGridOpen?samplerGridKey:saveKey,JSON.stringify(loop)); } catch {}
}
function options(select,entries,value) {
  select.replaceChildren();
  for(const [key,label] of entries) select.add(new Option(label,key));
  select.value = value;
}
const numbered = (n,suffix='') => Array.from({length:n},(_,i)=>[i+1,(i+1)+suffix]);
options(el('bars'),numbered(8).map(([n])=>[n,n+(n===1?' bar':' bars')]),loop.bars);
options(el('meter'),numbered(30),loop.beats);
options(el('division'),Object.entries(divisions),loop.division);
options(el('stroke'),Object.keys(strokes).map(k=>[k,k]),'Normal');
function numberValue(input,min,max,fallback) {
  const value = input.value === '' ? fallback : Math.round(Number(input.value));
  input.value = Math.max(min,Math.min(max,value));
  return Number(input.value);
}
function gridVoice(track){
  if(!track.sample)return track.voice;
  const {pad,name,autoTake}=track.sample;
  if(autoTake ?? /^Take [1-9][0-9]*$/.test(name))return 'Pad '+(pad+1);
  return track.voice;
}
function showPad(pad,track,key,step) {
  const hit = track.hits[key];
  pad.textContent = hit && hit.type !== 'Normal' ? strokes[hit.type].mark : '';
  pad.dataset.stroke = hit?.type || '';
  pad.setAttribute('aria-pressed',Boolean(hit));
  pad.title = gridVoice(track) + ', step ' + (step+1) + (hit ? ', ' + hit.type + ', velocity ' + hit.velocity + '%' : ', empty');
  pad.setAttribute('aria-label',pad.title);
}
function drawGrid() {
  const grid = el('sequencer');
  const length = stepsPerBar();
  grid.style.gridTemplateColumns = 'var(--label-width) repeat('+length+',minmax(0,1fr))';
  grid.style.setProperty('--tracks',loop.tracks.length);
  grid.style.setProperty('--steps',length);
  grid.replaceChildren(document.createElement('span'));
  stepLabels = [];
  for(let step=0;step<length;step++) {
    const label = document.createElement('span');
    const sub = step % loop.division;
    label.textContent = sub ? '·' : String(1+Math.floor(step/loop.division));
    grid.append(label);
    stepLabels.push(label);
  }
  // Stable sorting keeps the saved order of all other lanes.
  const laneRanks = new Map([['Open hat', 1], ['Closed hat', 2], ['Snare', 3], ['Kick', 4]]);
  const laneOrder = voice => laneRanks.get(voice) ?? 0;
  const lanes = [...loop.tracks].sort((a,b)=>laneOrder(a.voice)-laneOrder(b.voice));
  lanes.forEach(track=>{
    const label = document.createElement('strong');
    const icon = document.createElement('i');
    icon.setAttribute('aria-hidden','true');
    if(track.sample)icon.append(drummerAvatar.icon(track.sample.avatar??track.sample.pad));
    else icon.textContent=soundIcon(track.voice);
    label.append(icon,track.sample ? gridVoice(track) : soundName(track.voice));
    label.title = track.sample ? gridVoice(track) : soundName(track.voice);
    grid.append(label);
    for(let step=0;step<length;step++) {
      const key = hitKey(page,step,loop.division);
      const pad = document.createElement('button');
      pad.classList.toggle('downbeat',step % loop.division === 0);
      showPad(pad,track,key,step);
      pad.onclick = ()=>{
        const type = el('stroke').value;
        const velocity = numberValue(el('velocity'),1,100,80);
        const gap = numberValue(el('gap'),5,60,24);
        const previous = track.hits[key];
        if(previous?.type===type && previous.velocity===velocity && (type!=='Flam' || previous.gap===gap))
          delete track.hits[key];
        else track.hits[key] = {type,velocity,gap};
        showPad(pad,track,key,step);
        saveLoop();
      };
      grid.append(pad);
    }
  });

}
function showPlayhead(index) {
  const local = Math.floor(index/stepsPerBar())===page ? index%stepsPerBar() : -1;
  stepLabels.forEach((label,i)=>label.classList.toggle('current',i===local));
}
function openLibrary() {
  const list = el('librarySounds');
  list.replaceChildren();
  for (const [family,names] of Object.entries(voiceFamilies)) {
    const heading = document.createElement('h3');
    heading.textContent = family;
    list.append(heading);
    for (const voice of names) {
      const button = document.createElement('button');
      button.disabled = loop.tracks.some(track=>track.voice===voice);
      button.textContent = soundIcon(voice)+' '+soundName(voice)+(button.disabled?' ✓':' +');
      button.onclick = ()=>{
        loop.tracks.push(makeTrack(voice));
        drawGrid(); saveLoop();
        el('library').close();
        el('sequencer').scrollIntoView({block:'nearest'});
      };
      list.append(button);
    }
  }
  el('library').showModal();
}
el('openLibrary').onclick = openLibrary;
function refreshGrid() {
  page = Math.min(page,loop.bars-1);
  options(el('page'),numbered(loop.bars).map(([n])=>[n-1,'Bar '+n]),page);
  drawGrid();
}
for(const [id,key] of [['bars','bars'],['meter','beats'],['division','division']]) {
  el(id).onchange = ()=>{
    const restart = running;
    if(restart) toggle();
    loop[key] = +el(id).value;
    refreshGrid(); saveLoop();
    if(restart) toggle();
  };
}
el('page').onchange = ()=>{page=+el('page').value; drawGrid();};
refreshGrid();
function scheduleDrums(index,time,duration) {
  const key = hitKey(Math.floor(index/stepsPerBar()),index%stepsPerBar(),loop.division);
  for(const track of loop.tracks) {
    const hit = track.hits[key];
    if(!hit || track.mute || !track.volume) continue;
    const level = .4 * track.volume/100 * hit.velocity/100 * strokes[hit.type].level;
    if(hit.type==='Flam') {
      playDrum(track,time,level*.4);
      playDrum(track,time+Math.min(hit.gap/1000,duration*.45),level);
    } else {
      const repeats = hit.type==='Roll' ? 4 : hit.type==='Double' ? 2 : 1;
      for(let i=0;i<repeats;i++) playDrum(track,time+duration*i/repeats,level*(1-.08*i));
    }
  }
}
function playDrum(track,time,level) {
  const source=context.createBufferSource();
  source.buffer=drumBuffers.get(track.sample?.asset || track.voice);
  source.playbackRate.value=2**(track.tune/12);
  const gain=context.createGain();
  gain.gain.value=level;
  source.connect(gain).connect(outputBus);
  if(!track.sample && track.voice==='Closed hat') {
    for(const hat of openHats) {
      if(hat.bus!==outputBus || hat.start>time) continue;
      hat.gain.gain.setTargetAtTime(0,time,.009);
      hat.source.stop(time+.06);
      openHats.delete(hat);
    }
  }
  const hat=!track.sample && track.voice==='Open hat' ? {source,gain,start:time,bus:outputBus} : null;
  if(hat) openHats.add(hat);
  source.onended=()=>{
    if(hat) openHats.delete(hat);
    source.disconnect();
    gain.disconnect();
  };
  if(track.sample){
    const {start,end}=track.sample;
    source.start(time,source.buffer.duration*start/100,source.buffer.duration*(end-start)/100);
  }else source.start(time);
}
let initialInstrument = 'drums';
try { initialInstrument = accountStore.getItem('metrodoom.instrument') || 'drums'; } catch {}
selectMode(['metronome','drums','tuner','sampler'].includes(initialInstrument) ? initialInstrument : 'drums');




const routineKey = 'metrodoom.routines.v1';
const defaultSections = [
  {bars:2,beats:4,unit:4,division:4,start:135,end:135},
  {bars:5,beats:4,unit:4,division:4,start:135,end:190},
  {bars:5,beats:4,unit:4,division:4,start:190,end:135}
];
function savedRoutines() {
  try { return JSON.parse(accountStore.getItem(routineKey)) || {}; } catch { return {}; }
}
function appendSection(section) {
  const row = document.createElement('fieldset');
  function field(name,key,min,max,choices) {
    const label = document.createElement('label');
    label.append(name);
    const input = document.createElement(choices ? 'select' : 'input');
    if (choices) options(input,choices,section[key]);
    else Object.assign(input,{type:'number',min,max,required:true,value:section[key]});
    input.name = key;
    label.append(input);
    row.append(label);
  }
  field('Bars','bars',1,999);
  field('Beats','beats',1,12);
  field('Beat unit','unit',0,0,[2,4,8,16].map(n=>[n,'1/'+n]));
  field('Rhythm','division',0,0,rhythmPresets.map(([name,n])=>[n,name]));
  field('Start BPM','start',30,300);
  field('End BPM','end',30,300);
  const remove = document.createElement('button');
  remove.type='button'; remove.textContent='×'; remove.title='Remove section';
  remove.onclick=()=>{row.remove(); labelSections();};
  row.append(remove);
  el('sections').append(row);
  labelSections();
}
function labelSections() {
  [...el('sections').children].forEach((row,i)=>{
    let legend=row.querySelector('legend');
    if (!legend) { legend=document.createElement('legend'); row.prepend(legend); }
    legend.textContent='Section '+(i+1);
    row.querySelector('button').disabled=el('sections').children.length===1;
  });
}
function readSection(row) {
  return Object.fromEntries([...row.querySelectorAll('[name]')].map(input=>[input.name,Number(input.value)]));
}
function listRoutines(selected) {
  options(el('routineList'),[['','New preset'],...Object.keys(savedRoutines()).map(k=>[k,k])],selected);
}
function loadRoutine(name) {
  el('sections').replaceChildren();
  el('routineName').value=name || 'Tempo ladder';
  const saved=savedRoutines();
  (Object.hasOwn(saved,name) ? saved[name] : defaultSections).forEach(appendSection);
  el('saveMessage').value='';
}
el('routineList').onchange=e=>loadRoutine(e.target.value);
el('addSection').onclick=()=>appendSection(readSection(el('sections').lastElementChild));
el('openRoutine').onclick=()=>{
  if (!el('sections').children.length) { listRoutines(''); loadRoutine(''); }
  el('routineDialog').showModal();
};
el('routineForm').onsubmit=async e=>{
  e.preventDefault();
  const name=el('routineName').value.trim();
  if (!name) { el('saveMessage').value='Enter a preset name.'; return; }
  const sections=[...el('sections').children].map(readSection);
  if (e.submitter?.value!=='run') {
    try {
      await accountStore.setItem(routineKey,JSON.stringify({...savedRoutines(),[name]:sections}));
      listRoutines(name); refreshLibraryRoutines(); el('saveMessage').value=accountStore.saveMessage;
    } catch { el('saveMessage').value='Could not save on this device.'; }
    return;
  }
  el('routineDialog').close();
  if (running) toggle();
  routine={sections,index:0,pulse:0,cue:true,finished:false,originalTempo:bpm,originalCount:count};
  showRoutineTimeline(sections);
  lockRoutineControls(true);
  toggle();
};
function lockRoutineControls(locked) {
  for (const id of ['range','number','plus','minus','tap','beats','trainerMode']) el(id).disabled=locked;
  el('trainerStep').disabled=locked || el('trainerMode').value==='0';
  el('currentRhythm').disabled=locked;
  for (const button of el('rhythms').children) button.disabled=locked;
}
function showRoutineTimeline(sections) {
  const timeline=el('routineTimeline');
  timeline.replaceChildren();
  const addSegment=(title,detail)=>{
    const item=document.createElement('li');
    const heading=document.createElement('strong');
    heading.textContent=title;
    const info=document.createElement('small');
    info.textContent=detail;
    item.append(heading,info);
    timeline.append(item);
  };
  addSegment('Count-in','1 bar · '+sections[0].beats+'/'+sections[0].unit);
  sections.forEach((section,i)=>{
    const tempo=section.start===section.end ? section.start : section.start+' → '+section.end;
    const rhythm=rhythmPresets.find(([,division])=>division===section.division)[0];
    addSegment('Section '+(i+1),section.bars+(section.bars===1?' bar':' bars')+' · '+section.beats+'/'+section.unit+' · '+rhythm+' · '+tempo+' BPM');
  });
  timeline.hidden=false;
  updateRoutineTimeline(0,0);
}
function updateRoutineTimeline(index,fraction) {
  const timeline=el('routineTimeline');
  const active=timeline.children[index];
  if (!active.hasAttribute('aria-current')) {
    const previous=timeline.querySelector('[aria-current]');
    if (previous) {
      previous.removeAttribute('aria-current');
      previous.classList.add('done');
    }
    active.setAttribute('aria-current','step');
    if (active.offsetTop<timeline.scrollTop || active.offsetTop+active.offsetHeight>timeline.scrollTop+timeline.clientHeight)
      timeline.scrollTop=active.offsetTop;
  }
  active.style.setProperty('--progress',(fraction*100)+'%');
}
function endRoutine() {
  el('routineTimeline').hidden=true;
  const {originalTempo,originalCount}=routine;
  routine=null;
  setTempo(originalTempo); count=originalCount; drawPattern();
  el('beats').value=count;
  [...el('rhythms').children].forEach((button,i)=>button.setAttribute('aria-pressed',rhythmPresets[i][1]===clicksPerBeat));
  el('currentRhythm').textContent=rhythmPresets.find(([,n])=>n===clicksPerBeat)[0];
  lockRoutineControls(false);
}
function cueTone(time,first) {
  const tone=context.createOscillator(), gain=context.createGain();
  tone.type='square';
  tone.frequency.value=first ? 660 : 495;
  gain.gain.setValueAtTime(.0001,time);
  gain.gain.exponentialRampToValueAtTime(.11,time+.004);
  gain.gain.exponentialRampToValueAtTime(.0001,time+.085);
  tone.connect(gain).connect(outputBus);
  tone.start(time); tone.stop(time+.09);
}
function scheduleRoutine() {
  const state=routine;
  if (state.finished) {
    if (context.currentTime>=nextTime) toggle();
    return;
  }
  if (nextTime<context.currentTime) nextTime=context.currentTime+.005;
  while (!state.finished && nextTime<context.currentTime+.09) {
    const section=state.sections[state.index], cue=state.cue;
    const pulse=state.pulse, beatInBar=pulse%section.beats;
    const bar=Math.floor(pulse/section.beats)+1;
    const total=section.bars*section.beats;
    const progress=total===1 ? 0 : pulse/(total-1);
    const tempo=cue ? section.start : section.start+(section.end-section.start)*progress;
    const duration=60/tempo*4/section.unit;
    scheduleSwing(nextTime, duration, 4/section.unit);
    if (cue) cueTone(nextTime,beatInBar===0);
    else {
      // Integer ticks align note values and meter beats, even in odd meters.
      const beatTicks=96/section.unit, noteTicks=24/section.division;
      const from=beatInBar*beatTicks;
      for (let tick=Math.ceil(from/noteTicks)*noteTicks;tick<from+beatTicks;tick+=noteTicks)
        playClick(beatInBar,nextTime+(tick-from)/beatTicks*duration,tick!==from);
    }
    const index=state.index;
    setTimeout(()=>{
      if (routine!==state) return;
      if (count!==section.beats) { count=section.beats; el('beats').value=count; drawPattern(); }
      el('currentRhythm').textContent=rhythmPresets.find(([,n])=>n===section.division)[0];
      updateRoutineTimeline(cue ? 0 : index+1,(pulse+1)/(cue ? section.beats : total));
      setTempo(tempo);
      [...el('rhythms').children].forEach((button,i)=>button.setAttribute('aria-pressed',rhythmPresets[i][1]===section.division));
      [...pattern.children].forEach((pad,i)=>pad.classList.toggle('active',i===beatInBar));
    },Math.max(0,(nextTime-context.currentTime)*1000));
    nextTime+=duration;
    state.pulse++;
    if (state.pulse===(cue ? section.beats : total)) {
      state.pulse=0;
      if (cue) state.cue=false;
      else state.finished=++state.index===state.sections.length;
    }
  }
}



let micSession=0, micStream, micContext, micFrame;
let referenceHz=440;
el('reference').onchange=e=>{
  const hz=e.target.valueAsNumber;
  if (Number.isFinite(hz)) referenceHz=Math.min(466,Math.max(415,Math.round(hz)));
  e.target.value=referenceHz;
};
let idleWaveShown=false;
function drawPitchWave(hz=0,phase=0) {
  if(!hz && idleWaveShown) return;
  idleWaveShown=!hz;
  el('pitchWave').classList.toggle('idle-wave',idleWaveShown);
  // A fixed 20 ms window makes an octave double the number of cycles.
  const cycles=hz ? hz*0.02 : 2;
  const amplitude=hz ? 38 : 8;
  const points=[];
  for(let x=0;x<=(hz?640:960);x++){
    const y=55-amplitude*Math.sin(2*Math.PI*(cycles*x/640+phase));
    points.push((x?'L':'M')+x+' '+y.toFixed(1));
  }
  el('pitchWave').setAttribute('d',points.join(''));
}
drawPitchWave();
function clearPitch() {
  el('note').value=''; el('pitch').value=''; el('cents').value='';
  drawPitchWave();
}
function stopListening(message='Microphone off') {
  micSession++;
  cancelAnimationFrame(micFrame);
  micStream?.getTracks().forEach(track=>track.stop());
  if (micContext && micContext.state!=='closed') micContext.close().catch(()=>{});
  micStream=null; micContext=null;
  clearPitch(); el('listen').textContent='Start microphone';
  el('micStatus').textContent=message;
}
// YIN's normalized difference selects the first strong period and rejects silence.
function detectPitch(samples,rate) {
  const stride=Math.max(1,Math.floor(rate/12000));
  const length=Math.floor(samples.length/stride);
  const data=new Float32Array(length);
  let energy=0;
  for(let i=0;i<length;i++) {
    let sum=0;
    for(let j=0;j<stride;j++) sum+=samples[i*stride+j];
    data[i]=sum/stride; energy+=data[i]*data[i];
  }
  if(energy/length<0.000016) return null;
  const sampleRate=rate/stride;
  const max=Math.min(Math.floor(length/2)-1,Math.ceil(sampleRate/30));
  const min=Math.max(2,Math.floor(sampleRate/2000));
  const diff=new Float32Array(max+1);
  diff[0]=1;
  let total=0;
  for(let lag=1;lag<=max;lag++) {
    let error=0;
    for(let i=0;i<length-max;i++) error+=(data[i]-data[i+lag])**2;
    total+=error;
    diff[lag]=total ? error*lag/total : 1;
    const p=lag-1;
    if(p>=min && diff[p]<0.13 && diff[p]<=diff[p-1] && diff[p]<=diff[lag]) {
      const curvature=diff[p-1]-2*diff[p]+diff[lag];
      const shift=curvature ? (diff[p-1]-diff[lag])/(2*curvature) : 0;
      return sampleRate/(p+shift);
    }
  }
  return null;
}
function showPitch(hz) {
  if(!hz) { clearPitch(); return; }
  const midi=69+12*Math.log2(hz/referenceHz);
  const key=Math.round(midi), cents=Math.round((midi-key)*100);
  const notes=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
  el('note').value=notes[(key%12+12)%12]+(Math.floor(key/12)-1);
  el('pitch').value=hz.toFixed(1)+' Hz';
  el('cents').value=(cents>0?'+':'')+cents+' cents';
  drawPitchWave(hz, reducedMotion.matches ? 0 : (performance.now()%2000)/2000);
}
async function startListening() {
  if (!navigator.mediaDevices?.getUserMedia) {
    el('micStatus').textContent='Microphone access requires HTTPS or localhost.'; return;
  }
  const token=++micSession;
  el('listen').textContent='Cancel'; el('micStatus').textContent='Requesting microphone…';
  try {
    micContext=new AudioContext();
    await micContext.resume();
    if(token!==micSession) return;
    const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
    if(token!==micSession) { stream.getTracks().forEach(track=>track.stop()); return; }
    micStream=stream;
    stream.getAudioTracks()[0].onended=()=>{if(token===micSession)stopListening('Microphone disconnected');};
    const source=micContext.createMediaStreamSource(stream), analyser=micContext.createAnalyser();
    analyser.fftSize=8192; source.connect(analyser);
    const samples=new Float32Array(analyser.fftSize);
    el('listen').textContent='Stop microphone'; el('micStatus').textContent='Listening · Play one note';
    let last=-Infinity;
    function frame(now) {
      if(token!==micSession) return;
      if(now-last>=70) {
        analyser.getFloatTimeDomainData(samples);
        showPitch(detectPitch(samples,micContext.sampleRate));
        last=now;
      }
      micFrame=requestAnimationFrame(frame);
    }
    micFrame=requestAnimationFrame(frame);
  } catch(error) {
    if(token===micSession) stopListening(error.name==='NotAllowedError'?'Microphone access denied. Allow access and try again.':'Could not open the microphone. Check your input device.');
  }
}
el('listen').onclick=()=>micContext ? stopListening() : startListening();
window.addEventListener('pagehide',()=>{if(micContext)stopListening();});




const arrangementKey = 'metrodoom.drum-arrangements.v1';
let arrangementName = '';
let drumArrangementName='', drumPage=0, samplerArrangementName='';
function displayLoop(){
  for(const [id,value] of [['bars',loop.bars],['meter',loop.beats],['division',loop.division]]) el(id).value=value;
  refreshGrid();
}
function openSamplerGrid(){
  if(instrument!=='sampler' || samplerGridOpen)return;
  document.dispatchEvent(new Event('samplerleave'));
  drumArrangementName=arrangementName;drumPage=page;
  samplerGridOpen=true;drumMode=true;loop=samplerLoop;page=0;arrangementName=samplerArrangementName;
  const panel=el('sampler');
  panel.classList.add('mapped');
  panel.append(el('transport'),el('drums'));
  for(const id of ['backSampler','transport','drumFiles','drums'])el(id).hidden=false;
  el('openLibrary').hidden=true;
  document.body.classList.add('drum-mode');
  displayLoop();updatePlayLabel();el('backSampler').focus();
}
function closeSamplerGrid(){
  if(!samplerGridOpen)return;
  if(running)toggle();
  samplerArrangementName=arrangementName;
  samplerGridOpen=false;drumMode=false;loop=drumLoop;page=drumPage;arrangementName=drumArrangementName;
  el('clickPanel').before(el('transport'));el('tuner').before(el('drums'));
  for(const id of ['backSampler','transport','drumFiles','drums'])el(id).hidden=true;
  el('openLibrary').hidden=false;el('sampler').classList.remove('mapped');
  document.body.classList.remove('drum-mode');displayLoop();updatePlayLabel();el('mapPads').focus();
}
el('backSampler').onclick=closeSamplerGrid;
const isSamplerArrangement=entry=>entry.loop.tracks.length>0 && entry.loop.tracks.every(t=>t.sample?.asset);
function loadArrangement(entry) {
  if (!drumMode) return;
  const wasPlaying = running;
  if (wasPlaying) toggle();
  Object.assign(loop, structuredClone(entry.loop));
  page = 0;
  for (const [id,value] of [['bars',loop.bars],['meter',loop.beats],['division',loop.division]]) el(id).value=value;
  setTempo(entry.bpm);
  arrangementName = entry.name;
  refreshGrid();
  saveLoop();
  el('arrangements').close();
  if (wasPlaying) toggle();
}
function openArrangements(saving) {
  if (!drumMode) return;
  el('arrangementTitle').textContent=saving ? 'Save drum arrangement' : 'Arrangement library';
  el('arrangementForm').hidden=!saving;
  const list=el('arrangementList');
  list.hidden=saving;
  list.replaceChildren();
  el('arrangementNotice').value='';
  el('arrangementName').value=arrangementName;
  if (!saving) {
    const entries=readSaved(arrangementKey) || [];
    for (const entry of entries.filter(entry=>isSamplerArrangement(entry)===samplerGridOpen)) {
      const button=document.createElement('button');
      const detail=document.createElement('small');
      detail.textContent=entry.bpm+' BPM · '+entry.loop.bars+(entry.loop.bars===1?' bar':' bars')+' · '+entry.loop.beats+'/4';
      button.append(entry.name,detail);
      button.onclick=()=>loadArrangement(entry);
      list.append(button);
    }
    if (!list.children.length) list.textContent='No saved arrangements yet. Use Save in the drum transport.';
  }
  el('arrangements').showModal();
  if (saving) el('arrangementName').select();
}
el('saveArrangement').onclick=()=>openArrangements(true);
el('browseArrangements').onclick=()=>openArrangements(false);
el('arrangementForm').onsubmit=async e=>{
  e.preventDefault();
  if (!drumMode) return;
  const name=el('arrangementName').value.trim();
  if (!name) {el('arrangementNotice').value='Enter an arrangement name.';return;}
  try {
    const entries=readSaved(arrangementKey) || [];
    const entry={name,bpm,loop};
    const index=entries.findIndex(saved=>saved.name===name && isSamplerArrangement(saved)===samplerGridOpen);
    if (index<0) entries.push(entry);
    else entries[index]=entry;
    await accountStore.setItem(arrangementKey,JSON.stringify(entries));
    arrangementName=name;
    el('arrangementNotice').value=accountStore.saveMessage;
  } catch { el('arrangementNotice').value='Could not save on this device.'; }
};

el('resetDrums').onclick=()=>{
  if (!drumMode || !loop.tracks.some(track=>Object.keys(track.hits).length)) return;
  if (!window.confirm('Clear all hits from every bar of the current drum pattern?')) return;
  if (running) toggle();
  for (const track of loop.tracks) track.hits={};
  arrangementName='';
  page=0;
  refreshGrid();
  saveLoop();
};


const settingsKey='metrodoom.settings.v1';
function saveSettings() {
  if(routine) return;
  const settings={bpm,count,accents:[...accents],clicksPerBeat,referenceHz,trainerStep};
  for(const id of ['sound','trainerMode','stroke','velocity','gap']) settings[id]=el(id).value;
  accountStore.setItem(settingsKey,JSON.stringify(settings));
}
const preferences=readSaved(settingsKey);
if(preferences) {
  setTempo(preferences.bpm);
  count=preferences.count; accents=new Set(preferences.accents);
  el('beats').value=count; drawPattern();
  clicksPerBeat=preferences.clicksPerBeat;
  [...el('rhythms').children].forEach((button,i)=>{
    const selected=rhythmPresets[i][1]===clicksPerBeat;
    button.setAttribute('aria-pressed',selected);
    if(selected) el('currentRhythm').textContent=rhythmPresets[i][0];
  });
  referenceHz=preferences.referenceHz; el('reference').value=referenceHz;
  trainerStep=preferences.trainerStep; el('trainerStep').value=trainerStep;
  for(const id of ['sound','trainerMode','stroke','velocity','gap']) el(id).value=preferences[id];
  el('trainerStep').disabled=el('trainerMode').value==='0';
}
document.addEventListener('change',event=>{
  if(['number','range','beats','sound','trainerMode','trainerStep','stroke','velocity','gap','reference'].includes(event.target.id))saveSettings();
});
document.addEventListener('click',event=>{
  if(event.target.closest('#plus,#minus,#tap,#rhythms button,#pattern button'))saveSettings();
});
