const drummerAvatar = (() => {
  const canvas = document.getElementById('drummerAvatar');
  const picker = document.getElementById('drummerPicker');
  const ctx = canvas.getContext('2d');
  const drummers = [
    {name:'Mike Portnoy', hair:'long', beard:true, shirt:'#232530', kit:'#ab5bef', skin:'#dfad88'},
    {name:'Danny Carey', hair:'short', jersey:true, shirt:'#b53e36', kit:'#c17c45', skin:'#e8b18c'},
    {name:'Mike Mangini', hair:'flow', shirt:'#374563', kit:'#419bc5', skin:'#e6b48e'},
    {name:'Chad Smith', hair:'cap', shirt:'#495963', kit:'#e66a51', skin:'#e8b599'},
    {name:'Lars Ulrich', hair:'blond', shirt:'#383839', kit:'#87b852', skin:'#efc39e'},
    {name:'Gavin Harrison', hair:'cropped', glasses:true, shirt:'#303a48', kit:'#5887cf', skin:'#dca888'}
  ];
  for (const drummer of drummers) picker.add(new Option(drummer.name,drummer.name));
  try { picker.value = localStorage.getItem('drummerAvatar') || drummers[0].name; } catch {}
  if (picker.selectedIndex < 0) picker.selectedIndex = 0;
  let lastFrame = '';
  function box(x,y,w,h,color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x),Math.round(y),w,h);
  }
  function stick(x,y,endX,endY,size,color) {
    const steps = Math.max(Math.abs(endX-x),Math.abs(endY-y),1);
    for (let i=0;i<=steps;i++) box(x+(endX-x)*i/steps,y+(endY-y)*i/steps,size,size,color);
  }
  function draw(phase=0, right=false, playing=false) {
    const d = drummers[picker.selectedIndex];
    const rise = playing ? Math.round(9*Math.sin(phase*Math.PI/2)**2) : 4;
    const key = [picker.selectedIndex,rise,right,playing].join('/');
    if (key === lastFrame) return;
    lastFrame = key;
    ctx.clearRect(0,0,96,68);
    const ink='#181b21', metal='#9aabb0', light='#ead89f';
    box(7,63,82,2,'#282d30');
    const bob = playing && (rise<2 || rise>7) ? 1 : 0;
    const hair = d.hair==='blond' ? '#b89b68' : d.hair==='cropped' ? '#66656a' : '#463837';
    box(38,6+bob,19,19,hair);
    box(40,9+bob,15,14,d.skin);
    box(41,6+bob,13,4,hair);
    if (['flow','long'].includes(d.hair)) {
      box(36,12+bob,4,d.beard?17:13,hair); box(54,12+bob,4,14,hair);
    }
    if (d.beard) {box(41,19+bob,13,5,hair);box(46,23+bob,5,3,hair);}
    if (d.hair==='cap') {box(38,5+bob,18,7,'#b44745');box(35,10+bob,20,2,'#eb7663');}
    box(42,14+bob,d.glasses?12:2,2,ink);box(50,14+bob,2,2,ink);
    box(45,23+bob,7,4,d.skin);
    box(37,26+bob,23,18,d.shirt);
    if(d.jersey){ box(43,30+bob,2,7,light);box(49,30+bob,2,7,light); }
    for (const side of [-1,1]) {
      const lift = (side===1) === right ? rise : 9-rise;
      const handX = 48 + side*21, handY = 37-lift;
      stick(48+side*10,27+bob,48+side*16,35+bob,4,d.skin);
      stick(48+side*16,35+bob,handX,handY,3,d.skin);
      stick(handX,handY,handX+side*(12-lift),handY+4-lift*2,1,light);
      const x=48+side*31;
      box(x,32,2,28,metal);
      stick(x,55,x-6,62,1,metal); stick(x,55,x+6,62,1,metal);
      box(x-10,31,22,2,'#cf9c53'); box(x-5,29,11,2,'#f3cc7d');
    }
    for(const x of [26,53]) {
      box(x,36,18,10,ink);box(x+1,38,16,7,d.kit);
      box(x,35,18,2,metal);box(x+3,39,2,5,metal);
    }
    box(35,45,25,16,metal);box(39,42,17,22,metal);
    box(37,46,21,14,ink);box(40,44,15,18,ink);
    box(41,47,13,2,d.kit);box(46,53,4,4,metal);
  }
  picker.onchange = () => {
    try { localStorage.setItem('drummerAvatar',picker.value); } catch {}
    draw();
  };
  draw();
  return {draw};
})();
