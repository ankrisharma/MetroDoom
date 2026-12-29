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
  let lastFrame = '';
  function paint(ctx,d,sway,bounce) {
    function box(x,y,w,h,color) {
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x),Math.round(y),w,h);
    }
    function limb(x,y,endX,endY,size,color) {
      const steps = Math.ceil(Math.max(Math.abs(endX-x),Math.abs(endY-y),1));
      for (let i=0;i<=steps;i++) box(x+(endX-x)*i/steps,y+(endY-y)*i/steps,size,size,color);
    }
    ctx.clearRect(0,0,96,74);
    box(29,69,38,2,'#303534');
    for (const side of [-1,1]) {
      const kick = Math.max(0,side*sway);
      const knee = 48+side*(9+kick);
      const foot = 48+side*(12+kick*2);
      limb(46+sway+side*5,42+bounce,knee,54-kick,5,'#535c70');
      limb(knee,54-kick,foot,63-kick*2,4,'#40485a');
      box(foot-2,64-kick*2,9,4,d.trim);
      box(foot-2,68-kick*2,9,1,'#e0dbcf');
    }
    ctx.save();
    ctx.translate(sway,bounce);
    const ink='#181b21', light='#ead89f';
    const hair = d.hair==='blond' ? '#b89b68' : d.hair==='cropped' ? '#66656a' : '#463837';
    box(38,6,19,19,hair);
    box(40,9,15,14,d.skin);
    box(41,6,13,4,hair);
    if (['flow','long'].includes(d.hair)) {
      box(36,12,4,d.beard?17:13,hair); box(54,12,4,14,hair);
    }
    if (d.beard) {box(41,19,13,5,hair);box(46,23,5,3,hair);}
    if (d.hair==='cap') {box(38,5,18,7,'#b44745');box(35,10,20,2,'#eb7663');}
    box(42,14,d.glasses?12:2,2,ink);box(50,14,2,2,ink);
    box(45,23,7,4,d.skin);
    box(37,26,23,18,d.shirt);
    if(d.jersey){ box(43,30,2,7,light);box(49,30,2,7,light); }
    for (const side of [-1,1]) {
      const lift = side*sway;
      const elbow = 48+side*17;
      limb(48+side*9,27,elbow,31-lift,5,d.shirt);
      limb(elbow,31-lift,48+side*(20+Math.abs(lift)),28-lift*3,3,d.skin);
    }
    box(38,42,21,2,d.trim);
    ctx.restore();
  }
  function draw(phase=0, right=false, playing=false) {
    const sway = playing ? Math.round(4*Math.cos(Math.PI*phase)*(right ? 1 : -1)) : 0;
    const bounce = playing ? Math.round(3*Math.sin(Math.PI*phase)) : 0;
    const key = [picker.selectedIndex,sway,bounce].join('/');
    if (key === lastFrame) return;
    lastFrame = key;
    contexts.forEach((ctx,i) => {
      const drummer = drummers[(picker.selectedIndex+i*3)%drummers.length];
      paint(ctx,drummer,i ? -sway : sway,bounce);
    });
  }
  function showPair() {
    dancers.forEach((dancer,i) => {
      dancer.querySelector('small').textContent = drummers[(picker.selectedIndex+i*3)%drummers.length].name;
    });
    draw();
  }
  function advance() {
    picker.selectedIndex = (picker.selectedIndex+1)%drummers.length;
    showPair();
  }
  picker.onchange = () => {
    try { localStorage.setItem('drummerAvatar',picker.value); } catch {}
    showPair();
  };
  showPair();
  return {draw,advance};
})();
