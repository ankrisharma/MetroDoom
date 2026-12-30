const drummerAvatar = (() => {
  const dancers = [...document.querySelectorAll('.dancer')];
  const contexts = dancers.map(dancer => dancer.querySelector('canvas').getContext('2d'));
  const drummers = [
    {name:'Mike Portnoy', hair:'long', beard:true, shirt:'#232530', trim:'#ab5bef', skin:'#dfad88'},
    {name:'Danny Carey', hair:'short', jersey:true, shirt:'#b53e36', trim:'#c17c45', skin:'#e8b18c'},
    {name:'Mike Mangini', hair:'flow', shirt:'#374563', trim:'#419bc5', skin:'#e6b48e'},
    {name:'Chad Smith', hair:'cap', shirt:'#495963', trim:'#e66a51', skin:'#e8b599'},
    {name:'Lars Ulrich', hair:'blond', shirt:'#383839', trim:'#87b852', skin:'#efc39e'},
    {name:'Gavin Harrison', hair:'cropped', glasses:true, shirt:'#303a48', trim:'#5887cf', skin:'#dca888'}
  ];
  // Each key pose specifies torso offset, left/right hands, then left/right shoes.
  const poses = [
    // Headbang: throw both fists up, then fold forward into a low stance.
    [[0,-2,29,10,66,12,29,65,60,65],[3,5,37,39,60,38,30,65,63,65]],
    // High-knee march with a counter-swing of the arms.
    [[-2,0,34,38,61,18,35,65,55,52],[2,0,35,18,62,38,40,52,60,65]],
    // Cross-step shuffle, arms crossing and opening.
    [[-4,1,51,31,43,36,48,63,53,65],[4,-1,26,26,71,24,33,65,64,62]],
    // Disco point: one hand on the hip, the other reaching diagonally.
    [[-3,1,21,8,56,38,30,65,57,65],[3,2,40,38,73,7,37,65,65,65]],
    // Heel kicks with low, wide swinging arms.
    [[-3,1,23,32,64,43,36,65,73,52],[3,1,30,44,73,31,21,52,59,65]],
    // Side glide with a bent-elbow wave traveling between the hands.
    [[-6,2,24,20,56,33,27,65,48,61],[6,0,39,33,73,20,47,61,69,65]]
  ];
  const idle = [0,0,33,40,61,40,36,65,56,65];
  const ink = '#191926', white = '#fbf1db';
  function paint(ctx,d,pose,motion) {
    const [dx,dy,lx,ly,rx,ry,lf,lh,rf,rh] = pose;
    function box(x,y,w,h,color) {
      ctx.fillStyle=color;
      ctx.fillRect(Math.round(x),Math.round(y),w,h);
    }
    function line(x,y,u,v,w,color) {
      const n=Math.max(1,Math.ceil(Math.max(Math.abs(u-x),Math.abs(v-y))));
      for(let i=0;i<=n;i++) box(x+(u-x)*i/n,y+(v-y)*i/n,w,w,color);
    }
    ctx.clearRect(0,0,96,96);
    ctx.save();
    ctx.translate(48,49-motion.lift);
    ctx.rotate(motion.rotation);
    ctx.scale(motion.width,1);
    ctx.translate(-48,-37);
    for(const [side,x,y] of [[-1,lf,lh],[1,rf,rh]]) {
      const hip=46+dx+side*5+motion.hip, knee=(hip+x)/2+side*3;
      line(hip,44+dy,knee,53+dy,6,ink);
      line(knee,53+dy,x,y,5,ink);
      line(hip+1,45+dy,knee+1,54+dy,3,'#62677f');
      line(knee+1,55+dy,x+1,y,2,'#464861');
      box(x-2,y,9,4,d.trim);box(x,y,4,1,white);box(x-2,y+4,9,1,'#b9c1d0');
    }
    for(const [side,x,y] of [[-1,lx,ly],[1,rx,ry]]) {
      const shoulder=46+dx+side*8, elbow=(shoulder+x)/2+side*4;
      line(shoulder,29+dy,elbow,32+dy,6,ink);
      line(shoulder+1,30+dy,elbow+1,33+dy,4,d.shirt);
      line(elbow,33+dy,x,y,4,ink);line(elbow+1,33+dy,x+1,y,3,d.skin);
      box(x-1,y-1,5,4,d.skin);box(x,y-1,2,1,white);
    }
    ctx.save();ctx.translate(dx,dy);
    box(37,28,21,17,ink);box(39,27,18,17,d.shirt);
    line(39,28,45,32,2,d.trim);line(53,28,47,32,2,d.trim);
    box(38+motion.hip,40,19,4,d.shirt);box(39+motion.hip,42,17,2,d.trim);box(47,42,3,2,white);
    box(41,35,2,5,'#677084');box(53,38,2,3,'#292a3a');
    if(d.jersey){box(45,34,2,6,white);box(50,34,2,6,white);}
    // Stepped silhouette, layered bangs, shaded cheeks and highlighted eyes.
    const hair=d.hair==='blond'?'#be9459':d.glasses?'#636477':'#433449';
    const shine=d.hair==='blond'?'#f0ce81':d.glasses?'#a0a4b0':'#805f6d';
    box(35,8,24,15,ink);box(38,4,18,22,ink);box(41,2,12,2,ink);
    box(37,7,20,15,hair);box(40,4,15,6,hair);
    box(39,12,17,11,d.skin);box(41,22,13,3,d.skin);box(44,25,7,3,d.skin);
    box(39,18,2,4,'#c68c80');box(53,20,3,2,'#c68c80');
    for(const x of [40,49]){
      if(motion.blink){box(x,16,5,1,ink);box(x+1,15,3,1,ink);continue;}
      box(x,14,6,2,ink);box(x,16,5,3,white);box(x+2,16,3,3,d.trim);box(x+3,16,2,2,ink);box(x+3,16,1,1,white);
    }
    if(motion.grin){box(44,21,7,2,ink);box(45,21,5,1,white);box(46,23,3,1,'#cc7880');}
    else box(46,22,4,1,'#995e64');box(46,20,2,1,'#ce9183');
    for(const [x,h] of [[37,5],[40,3],[44,6],[48,4],[52,2],[55,6]]) box(x,8,3,h,hair);
    line(39,8,44,5,1,shine);box(47,5,5,1,shine);
    if(d.hair==='long'||d.hair==='flow'){
      const length=d.beard?17:12;
      box(34,13,4,length,hair);box(55,13,4,length-2,hair);
      line(35,17,33,20+length/2,1,shine);box(56,20,1,5,shine);
    }
    if(d.beard){box(40,22,3,3,hair);box(43,24,10,3,hair);box(46,27,5,2,hair);}
    if(d.hair==='cap'){box(35,6,21,6,'#ad3549');box(39,4,13,3,'#d75257');box(31,10,25,2,'#f08a71');}
    if(d.glasses){for(const x of [39,49]){box(x,14,7,1,ink);box(x,18,7,1,ink);box(x,15,1,3,ink);box(x+6,15,1,3,ink);}box(46,15,3,1,ink);}
    if(motion.back){
      box(38,10,19,13,hair);box(40,22,15,3,hair);
      line(41,11,42,20,1,shine);line(52,13,50,22,1,shine);
      box(40,28,15,12,d.shirt);box(44,29,8,1,d.trim);
    }
    ctx.restore();
    ctx.restore();
  }

  const first = Math.floor(Math.random()*drummers.length);
  const offset = 1+Math.floor(Math.random()*(drummers.length-1));
  const pair = [first,(first+offset)%drummers.length];
  const randomGap=()=>4+Math.floor(Math.random()*5);
  let nextSwap=randomGap(), nextSide=Math.floor(Math.random()*2), lastFrame='';

  // Steps per quarter note. Repeated entries weight the slower rhythms.
  const rates = [1,1,1,1,1,2,2,2,3,4,4,6,8];
  const moves = ['twerk','twerk','twerk','twerk','twerk','signature','signature','jump','flip','turn'];
  const phrases = [null,null];
  const pick = options => options[Math.floor(Math.random()*options.length)];

  function updatePhrases(quarters) {
    // Offset the right dancer's changes by two beats after the opening phrase.
    const starts = [4*Math.floor(quarters/4), Math.max(0,4*Math.floor((quarters+2)/4)-2)];
    const first = phrases[0] === null && Math.random()<0.5 ? 1 : 0;
    for (const side of [first,1-first]) {
      if (phrases[side]?.start === starts[side]) continue;
      const otherMove = phrases[1-side]?.move;
      phrases[side] = {start:starts[side],rate:pick(rates),move:pick(moves.filter(move=>move!==otherMove))};
    }
  }

  function draw(quarters=0,running=false,reduced=false) {
    if(!running) { nextSwap=randomGap(); phrases.fill(null); }
    if(running && quarters>=nextSwap){
      const available=drummers.map((_,id)=>id).filter(id=>!pair.includes(id));
      pair[nextSide]=available[Math.floor(Math.random()*available.length)];
      nextSide=1-nextSide;
      nextSwap=Math.floor(quarters)+randomGap();
    }
    const moving=running && !reduced;
    if(moving) updatePhrases(quarters);
    const frame=moving ? Math.floor(quarters*96) : -1;
    const key=pair.join('/')+'/'+frame;
    if(key===lastFrame) return;
    lastFrame=key;
    contexts.forEach((ctx,i)=>{
      const id=pair[i], phrase=phrases[i];
      const step=moving ? (quarters-phrase.start)*phrase.rate : 0;
      const mix=(1-Math.cos(Math.PI*step))/2;
      const [a,b]=poses[id];
      const pose=moving?a.map((v,j)=>Math.round(v+(b[j]-v)*mix)):idle.slice();
      const motion={lift:0,rotation:0,width:1,hip:0,back:false,
        blink:moving && (step+id)%4<0.25,grin:moving && (Math.floor(step/2)+id)%2===0};
      if(moving && phrase.move !== 'signature'){
        const progress=(step%4)/4, arc=Math.sin(Math.PI*progress);
        if(phrase.move==='twerk'){
          motion.hip=Math.round(5*Math.sin(step*Math.PI));
          pose[1]+=Math.round(4*mix);pose[3]=pose[5]=43;
          motion.back=true;
        } else if(phrase.move==='jump' || phrase.move==='flip'){
          motion.lift=Math.round(10*arc);
          pose[7]-=Math.round(8*arc);pose[9]-=Math.round(8*arc);
          if(phrase.move==='flip') motion.rotation=2*Math.PI*progress;
        } else {
          const turn=Math.cos(2*Math.PI*progress);
          motion.width=Math.sign(turn||1)*Math.max(0.22,Math.abs(turn));
          motion.back=turn<0;
        }
      }
      paint(ctx,drummers[id],pose,motion);
    });
  }
  draw();
  const iconCount=drummers.length*3;
  function icon(index){
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=96;
    canvas.className='pad-avatar';
    canvas.setAttribute('aria-hidden','true');
    paintIcon(canvas,index);
    return canvas;
  }
  function paintIcon(canvas,index){
    const key=Number.isInteger(index) && index>=0 ? index%iconCount : 0;
    if(canvas.dataset.pose===String(key))return;
    canvas.dataset.pose=String(key);
    const id=key%drummers.length, variant=Math.floor(key/drummers.length);
    const [a,b]=poses[id];
    const pose=variant===2?a.map((v,j)=>Math.round((v+b[j])/2)):poses[id][variant];
    paint(canvas.getContext('2d'),drummers[id],pose,{lift:0,rotation:0,width:1,hip:0,back:false,blink:false,grin:variant!==1});
  }
  return {draw,icon,paintIcon,iconCount};
})();
