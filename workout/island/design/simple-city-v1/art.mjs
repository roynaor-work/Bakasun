const ink = '#26483f';
const pale = '#fdf4d9';

function createCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width * 2;
  canvas.height = height * 2;
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  return [canvas, ctx];
}

function poly(ctx, points, fill, stroke = null, width = 2) {
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
}

function line(ctx, points, color, width = 2) {
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function rect(ctx, x, y, w, h, r, fill, stroke = null, width = 2) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
}

function oval(ctx, x, y, rx, ry, fill, stroke = null, width = 2) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
}

function pine(ctx, x, y, s = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  oval(ctx, 2, 0, 11, 3, '#305a4145');
  rect(ctx, -2, -10, 4, 11, 1, '#816344');
  poly(ctx, [[-10,-5],[0,-23],[10,-5]], '#43845d', ink, 1);
  poly(ctx, [[-8,-12],[0,-29],[8,-12]], '#6ba36b', ink, 1);
  ctx.restore();
}

function tree(ctx, x, y, s = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  oval(ctx, 1, 0, 12, 3, '#305a4145');
  line(ctx, [[0,0],[0,-16]], '#805635', 4);
  oval(ctx, 0,-16, 11, 12, '#5c9259', ink, 1);
  oval(ctx, -3,-20, 6, 6, '#9abb6c');
  ctx.restore();
}

function pad(ctx, top = '#d2e29b', side = '#95ae61') {
  // Sticker-like rim demarcates the touch target on the map.
  oval(ctx, 81,99, 66,13, '#284a3b44');
  const edge = [[11,73],[58,49],[146,61],[150,80],[103,104],[21,94]];
  poly(ctx, edge, '#f9f1d4', '#fff7dd', 8);
  poly(ctx, edge, side, ink, 2);
  poly(ctx, [[11,72],[60,47],[144,58],[146,73],[101,96],[21,86]], top, ink);
}

function field(ctx, color, edge) {
  const corners = [[23,71],[67,49],[137,60],[98,83]];
  poly(ctx, [[23,71],[98,83],[137,60],[137,67],[99,91],[23,79]], edge, ink);
  poly(ctx, corners, color, ink);
  const [a,b,c,d] = corners;
  const at = (u,v) => [a[0]+(b[0]-a[0])*u+(d[0]-a[0])*v,
    a[1]+(b[1]-a[1])*u+(d[1]-a[1])*v+(c[1]-d[1]-b[1]+a[1])*u*v];
  return at;
}

function court(ctx, game) {
  const soccer = game === 'soccer', tennis = game === 'tennis';
  pad(ctx, tennis ? '#d9e6b0' : '#d7e69f');
  const f = field(ctx, soccer ? '#6cad5c' : tennis ? '#af83d0' : '#e88951',
    soccer ? '#4a7f53' : tennis ? '#735d9f' : '#ab5439');
  if (soccer) {
    for (const n of [.18,.47,.76]) {
      poly(ctx,[f(.1,n),f(.92,n),f(.92,n+.11),f(.1,n+.11)],'#8bb969');
    }
  }
  line(ctx,[f(.1,.07),f(.9,.07),f(.9,.93),f(.1,.93),f(.1,.07)],pale,1.4);
  line(ctx,[f(.1,.5),f(.9,.5)],pale,1.4);
  if (tennis) {
    line(ctx,[f(.28,.07),f(.28,.93)],pale,1.2);
    line(ctx,[f(.72,.07),f(.72,.93)],pale,1.2);
    const left=f(.08,.5), right=f(.93,.5);
    line(ctx,[left,[left[0],left[1]-12],[right[0],right[1]-12],right],ink,1.7);
    for (let i=1;i<7;i++) { const p=f(i/8,.5); line(ctx,[p,[p[0],p[1]-11]],'#fff8dc',.75); }
  } else {
    const [x,y]=f(.5,.5);
    oval(ctx,x,y,9,4,colorForLine(soccer),pale,1.25);
    for (const side of [.07,.93]) {
      const a=f(.35,side), b=f(.67,side);
      const h=soccer?9:16;
      if(soccer) poly(ctx,[a,[a[0],a[1]-h],[b[0],b[1]-h],b],'#99cb85',pale,1.65);
      else {
        line(ctx,[a,[a[0],a[1]-h]],ink,2);
        poly(ctx,[[a[0]-3,a[1]-h],[b[0]+3,b[1]-h],[b[0]+3,b[1]-h-7],[a[0]-3,a[1]-h-7]],pale,ink,1.45);
        oval(ctx,(a[0]+b[0])/2,(a[1]+b[1])/2-h+3,5,2,'#f6aa50',ink,1);
      }
    }
  }
  const x=95,y=38;
  if (soccer) { oval(ctx,x,y,13,13,pale,ink); poly(ctx,[[93,32],[100,32],[103,39],[97,44],[90,40]],ink); line(ctx,[[93,32],[90,27]],ink,1.2); line(ctx,[[103,39],[107,40]],ink,1.2); line(ctx,[[97,44],[98,49]],ink,1.2); }
  else if (tennis) { oval(ctx,x,y,12,12,'#e5e88b',ink); line(ctx,[[88,29],[94,35],[95,42],[92,48]],'#ffffdb',2); line(ctx,[[100,29],[102,36],[105,40]],'#ffffdb',2); }
  else { oval(ctx,x,y,13,13,'#ffac59',ink); line(ctx,[[82,38],[108,38]],ink,1.4); line(ctx,[[94,25],[98,38],[95,51]],ink,1.4); line(ctx,[[86,30],[91,38],[87,47]],ink,1.4); line(ctx,[[103,28],[100,37],[104,46]],ink,1.4); }
  tree(ctx,31,67,.56);
}

function colorForLine(soccer) { return soccer ? '#72ae63' : '#e88951'; }

function race(ctx) {
  pad(ctx,'#dfdf9d','#a7a765');
  ctx.save();
  ctx.translate(82,70);
  ctx.transform(1,.13,-.54,.49,0,0);
  rect(ctx,-49,-29,98,58,23,'#4b5653',ink,3);
  rect(ctx,-31,-13,62,26,13,'#c1d58a');
  ctx.setLineDash([4,5]);
  ctx.beginPath(); ctx.roundRect(-40,-21,80,43,18); ctx.strokeStyle=pale; ctx.lineWidth=2; ctx.stroke();
  ctx.restore();
  for(let y=0;y<4;y++) for(let x=0;x<5;x++) rect(ctx,39+x*4,39+y*4,4,4,0,(x+y)%2?ink:pale);
  line(ctx,[[39,66],[39,37]],ink,2);
  poly(ctx,[[62,65],[75,57],[81,47],[99,49],[105,57],[116,60],[114,71],[72,72]],'#eb6a4a',ink);
  poly(ctx,[[80,56],[84,49],[98,51],[103,56]],'#bfe7e8',ink,1.3);
  oval(ctx,75,70,6,5,ink); oval(ctx,105,69,6,5,ink);
  oval(ctx,75,70,2,2,pale); oval(ctx,105,69,2,2,pale);
  pine(ctx,131,65,.52);
}

function ski(ctx) {
  pad(ctx,'#d7e5dc','#a6c6c7');
  poly(ctx,[[28,75],[59,29],[72,49],[93,13],[132,77],[100,93]],'#7eafc7',ink);
  poly(ctx,[[41,56],[59,29],[74,52],[61,52],[53,46]],'#fff9e8',ink,1.4);
  poly(ctx,[[74,47],[93,13],[114,48],[101,43],[95,49],[87,39]],'#fff9e8',ink,1.4);
  line(ctx,[[105,54],[91,61],[102,66],[83,79],[90,84]],pale,3);
  pine(ctx,35,81,.66); pine(ctx,124,83,.69);
  line(ctx,[[68,75],[68,62],[77,62],[74,68],[69,69]],'#b3484a',2);
}

function station(ctx) {
  pad(ctx,'#dce5a5','#a6af6d');
  poly(ctx,[[45,49],[76,27],[127,36],[104,53],[104,79],[45,73]],'#eba277',ink);
  poly(ctx,[[104,53],[127,36],[126,65],[104,79]],'#c76c56',ink);
  poly(ctx,[[38,47],[75,23],[132,34],[107,53]],'#e86250',ink);
  rect(ctx,55,52,32,23,3,'#743f40',ink,1.4);
  poly(ctx,[[47,74],[56,65],[74,67],[80,73],[93,75],[91,85],[48,84]],'#e65342',ink);
  poly(ctx,[[57,70],[60,66],[72,68],[76,72]],'#c2e9e7',ink,1.3);
  line(ctx,[[72,72],[87,66],[90,67]],pale,2.4);
  oval(ctx,55,84,5,5,ink); oval(ctx,82,85,5,5,ink);
  oval(ctx,55,84,2,2,pale); oval(ctx,82,85,2,2,pale);
  rect(ctx,91,23,12,9,2,'#f8cb74',ink,1.4);
  tree(ctx,134,76,.54);
}

function lookout(ctx) {
  pad(ctx,'#e4e1a3','#a9ae71');
  poly(ctx,[[47,83],[53,42],[78,40],[85,81]],'#d29768',ink);
  poly(ctx,[[78,40],[94,33],[99,75],[85,81]],'#b77951',ink);
  poly(ctx,[[46,43],[55,29],[84,27],[97,34],[78,46]],'#efbc64',ink);
  rect(ctx,58,47,13,10,2,'#476258',ink,1.5);
  rect(ctx,58,68,12,14,2,'#815a44',ink,1.3);
  ctx.save(); ctx.translate(111,47); ctx.rotate(-.53);
  rect(ctx,-3,10,7,23,2,'#bd7645',ink);
  oval(ctx,0,0,16,16,'#ebbd70',ink);
  oval(ctx,0,0,12,12,'#bbe3db',ink,1.5);
  line(ctx,[[-6,4],[-7,-2],[-3,-6]],'#fcf5dc',2);
  ctx.restore();
  tree(ctx,34,71,.65);
}

function space(ctx) {
  pad(ctx,'#ced8c7','#8caa93');
  oval(ctx,80,68,40,17,'#79959b',ink);
  oval(ctx,80,66,33,12,'#b6cdd0',ink,1.5);
  oval(ctx,80,66,24,8,'#e8dfb3');
  poly(ctx,[[70,59],[77,66],[85,65],[93,59],[84,77],[76,82]],'#f4a450',ink);
  poly(ctx,[[65,57],[70,43],[76,43],[85,56],[93,43],[102,44],[102,57],[91,63],[74,62]],'#8b78d0',ink);
  poly(ctx,[[72,53],[77,36],[85,24],[94,31],[96,42],[91,58],[82,64]],'#e9e1ff',ink);
  oval(ctx,86,39,5,6,'#69c1cf',ink,1.5);
  line(ctx,[[51,32],[51,42]],'#fff4bd',2); line(ctx,[[46,37],[56,37]],'#fff4bd',2);
  line(ctx,[[115,27],[115,36]],'#fff4bd',2); line(ctx,[[111,31],[119,31]],'#fff4bd',2);
}

function boar(ctx) {
  pad(ctx,'#cbdc83','#96aa57');
  pine(ctx,46,76,.9); pine(ctx,123,67,.84); pine(ctx,132,81,.59);
  poly(ctx,[[46,79],[55,75],[58,82],[46,88]],'#c99654',ink,1.2);
  oval(ctx,83,61,31,19,'#b88865',ink);
  poly(ctx,[[75,45],[78,33],[84,38],[92,45]],'#c99470',ink);
  poly(ctx,[[94,44],[102,34],[108,46],[106,52]],'#c99470',ink);
  poly(ctx,[[68,74],[66,84],[74,85],[78,76]],'#8b674e',ink);
  poly(ctx,[[95,73],[96,84],[104,82],[105,72]],'#8b674e',ink);
  oval(ctx,99,59,19,14,'#c79571',ink); oval(ctx,108,64,11,7,'#e5ac89',ink,1.5);
  oval(ctx,105,63,1.2,1.6,ink); oval(ctx,112,63,1.2,1.6,ink); oval(ctx,100,55,2,2,ink);
  poly(ctx,[[106,71],[114,69],[111,77]],pale,ink,1.2);
}

function harbor(ctx) {
  pad(ctx,'#8dcfd2','#73a8b4');
  poly(ctx,[[27,68],[61,52],[72,56],[35,74]],'#c49362',ink,1.4);
  for (let i=0;i<4;i++) line(ctx,[[34+i*7,66-i*3],[40+i*7,70-i*3]],'#8a674d',1);
  line(ctx,[[40,86],[59,88],[71,86]],'#f3f3d5',2);
  line(ctx,[[111,67],[127,65],[136,67]],'#f3f3d5',2);
  poly(ctx,[[54,67],[72,70],[112,65],[104,80],[90,86],[69,86],[61,79]],'#41658a',ink);
  poly(ctx,[[54,67],[88,60],[112,65],[82,74],[67,74]],'#f3d899',ink);
  line(ctx,[[82,67],[82,26]],ink,2);
  poly(ctx,[[81,30],[81,62],[60,63]],'#fff2d1',ink,1.5);
  poly(ctx,[[85,34],[101,58],[85,59]],'#f69c70',ink,1.5);
  poly(ctx,[[82,26],[98,27],[94,32],[83,31]],'#dd6250',ink,1.2);
}

const drawVenue = {
  streetSlam: ctx => court(ctx, 'streetSlam'),
  soccer: ctx => court(ctx, 'soccer'),
  tennis: ctx => court(ctx, 'tennis'),
  islandRacing: race, alpineRush: ski, fireRescue: station,
  catchCriminal: lookout, alienDefense: space, boarDefense: boar, navalDuel: harbor,
};

export function venueArt(id) {
  const [canvas, ctx] = createCanvas(160, 116);
  drawVenue[id](ctx);
  return canvas;
}

export function mapArt(container) {
  const [canvas] = createCanvas(1, 1);
  canvas.className = 'map-backdrop';
  const ctx = canvas.getContext('2d');
  const resize = () => {
    const { width, height } = container.getBoundingClientRect();
    if (!width || !height) return;
    const w = width, h = height;
    const scale = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.fillStyle = '#a8dedb'; ctx.fillRect(0,0,w,h);
    const land = [[.02,.24],[.09,.07],[.28,.05],[.44,.083],[.63,.047],[.85,.062],
      [.96,.16],[.98,.44],[.953,.64],[.98,.83],[.89,.93],[.70,.97],
      [.48,.943],[.30,.974],[.12,.94],[.05,.81],[.035,.61],[.048,.45]];
    ctx.beginPath();
    land.forEach((p,i) => {
      const n=land[(i+1)%land.length], prev=land[(i+land.length-1)%land.length];
      if (!i) ctx.moveTo((prev[0]+p[0])*w/2,(prev[1]+p[1])*h/2);
      ctx.quadraticCurveTo(p[0]*w,p[1]*h,(p[0]+n[0])*w/2,(p[1]+n[1])*h/2);
    });
    ctx.closePath();
    for (const [color, width] of [['#d2eee3',24],['#efdba7',13],['#e1ca91',2]]) {
      ctx.strokeStyle=color; ctx.lineWidth=width; ctx.stroke();
    }
    const grass = ctx.createLinearGradient(0,0,w,h);
    grass.addColorStop(0,'#d3dfa4'); grass.addColorStop(1,'#b6d394');
    ctx.fillStyle=grass; ctx.fill();
    ctx.save();
    ctx.clip();
    const portrait = matchMedia('(orientation: portrait)').matches;
    const cols = portrait ? 2 : 5, rows = portrait ? 5 : 2;
    const road = points => {
      line(ctx, points, '#91a974', 14);
      line(ctx, points, '#f7e9c3', 10);
      ctx.setLineDash([1,7]); line(ctx, points, '#c8b891', 1.5); ctx.setLineDash([]);
    };
    for(let i=1;i<rows;i++) {
      const y=13+(h-34)*i/rows;
      road([[w*.038,y-5],[w*.17,y],[w*.83,y],[w*.97,y+5]]);
    }
    for(let i=1;i<cols;i++){
      const x=28+(w-56)*i/cols;
      road([[x-3,h*.045],[x,h*.19],[x,h*.81],[x+3,h*.96]]);
    }
    for (let i=0;i<95;i++) {
      const x = ((i * 41.29) % 101)/100*w, y=((i * 73.17)%101)/100*h;
      oval(ctx,x,y,1.1+(i%3)*.5,1.2,i%3?'#7fa47760':'#f9f2cc');
    }
    for (const [x,y] of [[.092,.16],[.86,.14],[.51,.09],[.3,.91],[.69,.9],[.92,.77],[.085,.74]]) {
      tree(ctx,x*w,y*h,.48); tree(ctx,(x*w)+10,(y*h)+5,.34);
    }
    ctx.restore();
    for (const [x,y] of [[.02,.42],[.955,.06],[.026,.91],[.965,.93],[.57,.975]]) {
      line(ctx,[[w*x-6,h*y],[w*x+2,h*y-1],[w*x+9,h*y]],'#ebf9e8',1.4);
    }
  };
  container.prepend(canvas);
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();
  return () => observer.disconnect();
}
