// Draw the two boards once. Both use the same grid so a page travels straight up.
(() => {
  const figure = document.querySelector('.machine');
  const canvas = figure.querySelector('canvas');
  const ink = canvas.getContext('2d');
  const carriers = figure.querySelector('.transfers');
  const toggle = figure.querySelector('button');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const lift = 238;
  const paths = [[3,6],[13,3],[5,5],[14,5],[0,6],[11,5],[14,1],[10,7],[7,3]];
  const targets = new Set(paths.map(([i,j])=>i*8+j));
  const top = (i,j) => [321+17.5*i-26.5*j,53+8.1*i+12*j];
  const host = (i,j) => move(top(i-1,j-1),lift);
  const move = ([x,y],dy) => [x,y+dy];
  const rand = (i,j) => Math.abs(Math.sin(i*78.42+j*32.63+1)*6753)%1;

  function line(points, color, width=1, fill=false) {
    ink.beginPath();
    points.forEach(([x,y]) => ink.lineTo(x,y));
    if(fill) {
      ink.closePath();
      ink.fillStyle=color;
      ink.fill();
    } else {
      ink.lineWidth=width;
      ink.strokeStyle=color;
      ink.stroke();
    }
  }
  function shine(x,y,r,color){
    const haze=ink.createRadialGradient(x,y,0,x,y,r);
    haze.addColorStop(0,color);
    haze.addColorStop(1,color.slice(0,7)+'00');
    ink.fillStyle=haze;
    ink.fillRect(x-r,y-r,r*2,r*2);
  }
  function face(project,i,j,w,h,z,depth,colors,edge){
    const [a,b,c,d]=[[i,j],[i+w,j],[i+w,j+h],[i,j+h]].map(p=>move(project(...p),z));
    if(depth){
      line([d,c,move(c,depth),move(d,depth)],colors[1],0,true);
      line([b,c,move(c,depth),move(b,depth)],colors[2],0,true);
    }
    line([a,b,c,d],colors[0],0,true);
    if(edge) line([a,b,c,d,a],edge,.85);
  }
  function board(proj,w,h,z,cache) {
    const key=cache?'#1d47da':'#607899';
    const shade=cache?['#e1ecff','#8daafa','#4d6ee0']:['#d5e0f1','#99adcc','#7891b7'];
    face(proj,-.38,-.38,w+.76,h+.76,z,10,shade,key);
    const p=(i,j,t)=>move(proj(i,j),z+t);
    line([p(-.38,h+.38,10),p(w+.38,h+.38,10),p(w+.38,-.38,10)],key,1);
    for(let i=0;i<w*4;i++){
      const n=i/4;
      line([p(n,h+.38,3),p(n+.105,h+.38,3),p(n+.105,h+.38,7),p(n,h+.38,7)],i%7===0?key:'#34496d',0,true);
    }
    for(let j=0;j<h;j++){
      line([p(w+.38,j,5),p(w+.38,j+.58,5)],j%4===0?key:'#34496d',2.3);
    }
  }
  function draw() {
    const width = Math.round(Math.min(canvas.clientWidth,720)*Math.min(2,devicePixelRatio||1));
    if(!width || (canvas.width===width && painted)) return;
    const scale = width/720;
    painted=true;
    canvas.width=width;
    canvas.height=Math.round(620*scale);
    ink.scale(scale,scale);
    ink.lineJoin='round';
    shine(360,210,206,'#7bb6ff32');
    shine(350,411,201,'#88a6df24');
    for (const [x,y] of [[82,98],[656,301],[277,571],[472,49],[24,362]]){
      line([[x-4,y],[x+4,y]],'#567db5');
      line([[x,y-4],[x,y+4]],'#567db5');
    }
    ink.setLineDash([3,5]);
    for (const [i,j] of [[0,0],[16,0],[16,8],[0,8]]){
      line([move(top(i,j),-38),move(top(i,j),lift+57)],'#567db587');
    }
    for (const y of [0,132,258]){
      line([[55,135+y],[660,410+y]],'#3a65ad32');
      line([[55,400+y],[660,125+y]],'#3a65ad32');
    }
    ink.setLineDash([]);
    for (const z of [43,27,11])board(host,18,10,z,false);
    for(let i=0;i<18;i++)for(let j=0;j<10;j++){
      const r=rand(i,j);
      const color=r<.12?'#eaf2ff':r<.55?'#c3d3ea':'#9ab2d6';
      face(host,i+.04,j+.04,.91,.91,3,7,[color,'#819bc6','#657fa6'],'#718eb8');
      if(r>.83)line([move(host(i+.2,j+.35),3),move(host(i+.7,j+.35),3)],'#f9fcff',1.4);
    }
    for (const [i,j] of paths) {
      const [x,y]=top(i+.5,j+.5);
      shine(x,y+lift,39,'#ffa32450');
      face(top,i+.03,j+.03,.94,.94,lift-4,6,['#ff761e','#c8440c','#f05c0d'],'#fff1cb');
      line([[x,y+lift],[x,y]],'#fc7018ae',1.15);
      ink.setLineDash([2,5]);
      line([[x+5,y+lift],[x+5,y]],'#ff8a3277');
      ink.setLineDash([]);
    }
    board(top,16,8,4,true);
    for(let i=0;i<16;i++)for(let j=0;j<8;j++){
      const r=rand(i,j);
      const miss=targets.has(i*8+j);
      const h=miss?6:r>.8?12:8;
      const palette=miss?['#fff0d9','#ca5212','#f7903a']:
        r>.8?['#a8cbff','#4262d6','#6387ed']:
        r>.52?['#598bff','#173eb1','#2955da']:
        r>.25?['#2c5af0','#183493','#2348c4']:['#183fcb','#152b82','#172f9b'];
      face(top,i+.05,j+.05,.9,.9,3-h,h,palette,miss?'#ff9329':'#b6d7ffeb');
      if(miss || r>.8){
        const [x,y]=top(i+.5,j+.5);
        shine(x,y-h,25,miss?'#ffa32450':'#a8cbff35');
      }
    }
    for (const [path,col] of [
      [[[448,111],[505,54],[531,54]],'#1d47da'],
      [[[204,463],[204,521],[163,562],[110,562]],'#375578']
    ]) {
      line(path,col);
      ink.fillStyle=col;
      ink.beginPath(); ink.arc(...path[0],3.5,0,Math.PI*2); ink.fill();
    }
  }
  // Clip the moving pages at the front of the GPU. Each slot lights on arrival.
  const lip=[[-.38,8.38],[16.38,8.38],[16.38,-.38]].map(([i,j])=>move(top(i,j),14));
  const edge = lip.map(p=>p.join(',')).join(' ');
  const flights = [], slots = [];
  paths.forEach(([i,j],n)=>{
    const [x,y] = top(i+.5,j+.5);
    const phase = -5.4*(n+.45)/paths.length;
    const attrs = 'transform="translate('+x+' '+(y-4)+')" style="--delay:'+phase+'s"';
    flights.push('<g '+attrs+'><g class="flight"><path d="M-11 6H11L2 52H-2Z" fill="url(#trail)"/><use href="#packet"/></g></g>');
    slots.push('<g '+attrs+'><g class="land"><ellipse rx="40" ry="26" fill="url(#glow)"/><use href="#packet"/></g></g>');
  });
  carriers.style.setProperty('--lift',lift+'px');
  carriers.insertAdjacentHTML('beforeend',
    '<clipPath id="gap"><polygon points="'+edge+' 720,620 0,620"/></clipPath>'+
    '<g clip-path="url(#gap)">'+flights.join('')+'</g>'+slots.join(''));
  let painted=false;
  let enabled=!reduce.matches;
  let inView=false;
  function sync() {
    const hidden=!inView || document.hidden;
    carriers.style.visibility=hidden?'hidden':'';
    figure.classList.toggle('paused',!enabled || hidden || modal.open);
    toggle.title=(enabled?'Pause':'Play')+' page transfers';
    toggle.setAttribute('aria-label',toggle.title);
    toggle.querySelector('use').setAttribute('href',enabled?'#pause':'#play');
  }
  toggle.onclick=()=>{enabled=!enabled;sync()};
  reduce.addEventListener('change',()=>{enabled=!reduce.matches;sync()});
  new IntersectionObserver(entries=>{
    inView=entries[entries.length-1].isIntersecting;
    if(inView) draw();
    sync();
  }).observe(figure);
  new ResizeObserver(()=>{if(inView) draw()}).observe(figure);
  document.addEventListener('visibilitychange',sync);
  const modal=document.querySelector('dialog');
  new MutationObserver(sync).observe(modal,{attributes:true,attributeFilter:['open']});
})();
