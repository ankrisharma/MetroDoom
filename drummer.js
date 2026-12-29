const drummerAvatar = (() => {
  const dancers = [...document.querySelectorAll('.dancer')];
  const picker = document.getElementById('drummerPicker');
  const contexts = dancers.map(dancer => dancer.querySelector('canvas').getContext('2d'));
  const drummers = [
    {name:'Mike Portnoy', hair:'long', beard:true, shirt:'#232530', trim:'#ab5bef', skin:'#dfad88'},
    {name:'Danny Carey', hair:'short', jersey:true, shirt:'#b53e36', trim:'#c17c45', skin:'#e8b18c'},
    {name:'Mike Mangini', hair:'flow', shirt:'#374563', trim:'#419bc5', skin:'#e6b48e'},
    {name:'Chad Smith', hair:'cap', shirt:'#495963', trim:'#e66a51', skin:'#e8b599'},
    {name:'Lars Ulrich', hair:'blond', shirt:'#383839', trim:'#87b852', skin:'#efc39e'},
    {name:'Gavin Harrison', hair:'cropped', glasses:true, shirt:'#303a48', trim:'#5887cf', skin:'#dca888'}
  ];
  for (const drummer of drummers) picker.add(new Option(drummer.name,drummer.name));
  try { picker.value = localStorage.getItem('drummerAvatar') || drummers[0].name; } catch {}
  if (picker.selectedIndex < 0) picker.selectedIndex = 0;
  const subdivision = document.getElementById('danceStep');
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
  function paint(ctx,d,pose) {
    const [dx,dy,lx,ly,rx,ry,lf,lh,rf,rh] = pose;
    function box(x,y,w,h,color) {
      ctx.fillStyle=color;
      ctx.fillRect(Math.round(x),Math.round(y),w,h);
    }
    function line(x,y,u,v,w,color) {
      const n=Math.max(1,Math.ceil(Math.max(Math.abs(u-x),Math.abs(v-y))));
      for(let i=0;i<=n;i++) box(x+(u-x)*i/n,y+(v-y)*i/n,w,w,color);
    }
    ctx.clearRect(0,0,96,74);
    box(28,70,40,2,'#30343c');
    for(const [side,x,y] of [[-1,lf,lh],[1,rf,rh]]) {
      const hip=46+dx+side*5, knee=(hip+x)/2+side*3;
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
    box(39,42,17,2,d.trim);box(47,42,3,2,white);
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
      box(x,14,6,2,ink);box(x,16,5,3,white);box(x+2,16,3,3,d.trim);box(x+3,16,2,2,ink);box(x+3,16,1,1,white);
    }
    box(46,22,4,1,'#995e64');box(46,20,2,1,'#ce9183');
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
    ctx.restore();
  }
  let lastFrame='';
  function draw(quarters=0,playing=false) {
    const frame=playing?Math.floor(quarters*Number(subdivision.value)*12)%24:-1;
    const key=picker.selectedIndex+'/'+frame;
    if(key===lastFrame) return;
    lastFrame=key;
    const mix=(1-Math.cos(Math.PI*frame/12))/2;
    contexts.forEach((ctx,i)=>{
      const id=(picker.selectedIndex+i*3)%drummers.length;
      const [a,b]=poses[id];
      const pose=playing?a.map((v,j)=>Math.round(v+(b[j]-v)*mix)):idle;
      paint(ctx,drummers[id],pose);
    });
  }
  function advance() {
    picker.selectedIndex = (picker.selectedIndex+1)%drummers.length;
    draw();
  }
  picker.onchange = () => {
    try { localStorage.setItem('drummerAvatar',picker.value); } catch {}
    draw();
  };
  draw();
  return {draw,advance};
})();
