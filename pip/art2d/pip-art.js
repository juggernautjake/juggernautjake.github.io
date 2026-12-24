// Pip's old-style art (from prototype-v0.html): palette, pixel-grid helpers, body parts, faces, limbs, the club, the
// full-body renderers and every pose. New for the village: sitting, the hay bed, patting, belly rubs, eating, flexing,
// whistling and tiptoeing (at the bottom).
(function(){
"use strict";
/* ============ palette & outfit (outfit = swappable clothing layer) ============ */
const BODY = { O:'#2a1c24', o:'#5c3b3b', S:'#f4c49c', s:'#d9966f', z:'#b97b58', B:'#ec8a7e', H:'#7b4a2a', h:'#57311c', g:'#a06c42',
  E:'#2a1c24', W:'#fff7ea', Q:'#8fd0ff', M:'#a8323a', N:'#ee7a86', A:'#ff5a4e' };
const OUTFIT_PEASANT = { T:'#c4a36a', t:'#97784a', u:'#7c6140', P:'#8d9b5f', p:'#6d7a45', R:'#e6cb86', K:'#b39150', L:'#6e5c4c', l:'#4f4237', F:'#4b3425', f:'#33231a' };
let OUTFIT = OUTFIT_PEASANT;
const C = k => BODY[k] || OUTFIT[k] || k;

/* ============ pixel grid helpers ============ */
class Grid { constructor(w=32,h=32){ this.w=w; this.h=h; this.a=new Array(w*h).fill(null); }
  set(x,y,c){ x|=0; y|=0; if(x<0||y<0||x>=this.w||y>=this.h||!c) return; this.a[y*this.w+x]=c; }
  get(x,y){ if(x<0||y<0||x>=this.w||y>=this.h) return null; return this.a[y*this.w+x]; } }
function blit(g,rows,ox,oy,shift){ rows.forEach((r,y)=>{ const sx = shift ? shift(y,rows.length) : 0; for(let x=0;x<r.length;x++){ const ch=r[x]; if(ch!=='.') g.set(ox+x+sx,oy+y,C(ch)); } }); }
function tline(g,x0,y0,x1,y1,c,cs){ x0=Math.round(x0);y0=Math.round(y0);x1=Math.round(x1);y1=Math.round(y1);
  const vert = Math.abs(y1-y0) >= Math.abs(x1-x0);
  let dx=Math.abs(x1-x0), sx=x0<x1?1:-1, dy=-Math.abs(y1-y0), sy=y0<y1?1:-1, err=dx+dy;
  for(let n=0;n<64;n++){ if(vert){ g.set(x0,y0,c); g.set(x0,y0+1,c); g.set(x0+1,y0,cs); g.set(x0+1,y0+1,cs); } else { g.set(x0,y0,c); g.set(x0+1,y0,c); g.set(x0,y0+1,cs); g.set(x0+1,y0+1,cs); }
    if(x0===x1&&y0===y1) break; const e2=2*err; if(e2>=dy){err+=dy;x0+=sx;} if(e2<=dx){err+=dx;y0+=sy;} } }
function comp(main,layer,inner){ const N=[[1,0],[-1,0],[0,1],[0,-1]];
  if(inner) for(let y=0;y<layer.h;y++) for(let x=0;x<layer.w;x++) if(layer.get(x,y)) for(const [dx,dy] of N){ const nx=x+dx, ny=y+dy; if(!layer.get(nx,ny) && main.get(nx,ny) && main.get(nx,ny)!==BODY.O) main.set(nx,ny,BODY.o); }
  for(let i=0;i<layer.a.length;i++) if(layer.a[i]) main.a[i]=layer.a[i]; }
// a layer drawn BEHIND what is already there (only into empty pixels): a cape behind him
function capeUnder(main,layer){ for(let i=0;i<layer.a.length;i++) if(layer.a[i] && !main.a[i]) main.a[i]=layer.a[i]; }
function outline(g){ const out=new Grid(g.w,g.h); out.a=g.a.slice(); if(g.padTop) out.padTop=g.padTop; const N=[[1,0],[-1,0],[0,1],[0,-1]];
  for(let y=0;y<g.h;y++) for(let x=0;x<g.w;x++) if(!g.get(x,y)) for(const [dx,dy] of N) if(g.get(x+dx,y+dy)){ out.set(x,y,BODY.O); break; } return out; }
const rgbCache={}; function rgb(hex){ return rgbCache[hex] || (rgbCache[hex]=[parseInt(hex.slice(1,3),16),parseInt(hex.slice(3,5),16),parseInt(hex.slice(5,7),16)]); }
// (the last face drawn: where its mouth is, kept on the canvas as c.mouth for the bubblegum bubble: gum.js)
let MOUTH=null;
function toCanvas(g,mirror){ const c=document.createElement('canvas'); c.width=g.w; c.height=g.h; if(g.padTop) c.padTop=g.padTop; if(MOUTH){ c.mouth={x:mirror?g.w-1-MOUTH.x:MOUTH.x,y:MOUTH.y}; MOUTH=null; } const x=c.getContext('2d'); const id=x.createImageData(g.w,g.h);
  for(let y=0;y<g.h;y++) for(let i=0;i<g.w;i++){ const col=g.a[y*g.w+(mirror?g.w-1-i:i)]; if(!col) continue; const [r,gg,b]=rgb(col); const o=(y*g.w+i)*4; id.data[o]=r; id.data[o+1]=gg; id.data[o+2]=b; id.data[o+3]=255; }
  x.putImageData(id,0,0); return c; }

/* ============ body part sprites ============ */
const HEAD_FRONT=["..HHHHHH..",".HgHHHHHH.","HHHHHHHHHH","HHHhSShHHH","HhSSSSSShH","hSSSSSSSSh","hSSSSSSSSh",".SSSSSSSS.","..sSSSSs.."];
const HEAD_SIDE=["...HHHHH...",".HHgHHHHH..","HHHHHHHHHH.","hHHHHHhSSS.","hHHsSSSSSS.","hhHsSSSSSSS",".hhSSSSSSS.","..SSSSSSSs.","...sSSSSs.."];
const HEAD_BACK=["..HHHHHH..",".HHHgHHHH.","HHHHHHHHHH","HHHHHHHHHH","HHHhHHhHHH","hHHHHHHHHh","hhHHHHHHhh",".shhhhhhs.","..ssssss.."];
const TORSO_FRONT=[".TTSSTT.","tTTTsTTT","tTTTTTTT","tTTTTTPT","tTTTTTpT","RRRKRRRR","tTTTTTTT","tTTTTTTt"];
const TORSO_SIDE=[".TTTTT.","tTTTTTT","tTTTTTT","tTPTTTT","tTpTTTT","RRRRRRK","tTTTTTT","ttTTTTT"];
const TORSO_BACK=[".TTTTTT.","tTTTTTTT","tTTuTTTT","tTTuTTTT","tTTTTTTT","RRRRRRRR","tTTTTTTT","tTTTTTTt"];
function torsoRows(rows,st){ const r=rows.slice(); if(st>0) r.splice(2,0,r[2]); if(st<0) r.splice(2,1); return r; }

/* ============ faces ============ */
function faceFront(g,ox,oy,f){ const gum=/\+g\w$/.test(f)?f.slice(-1):null; if(gum) f=f.slice(0,-3); const talk=f.endsWith('+t'); f=f.replace('+t','');
  const L={x:ox+2,y:oy+5}, R={x:ox+7,y:oy+5}, mx=ox+4, my=oy+8, E=BODY.E, M=BODY.M;
  const both = fn => { fn(L,1); fn(R,-1); };
  const blush = (c=BODY.B) => { g.set(ox+1,oy+7,c); g.set(ox+8,oy+7,c); };
  switch(f){
    case 'blink': case 'sleep': both((e,d)=>{ g.set(e.x,e.y+1,E); g.set(e.x+d,e.y+1,E); }); blush(); if(f==='sleep'){ g.set(mx,my,BODY.s); g.set(mx+1,my,BODY.s);} break;
    case 'happy': both(e=>{ g.set(e.x-1,e.y+1,E); g.set(e.x,e.y,E); g.set(e.x+1,e.y+1,E); }); blush(); g.set(mx-1,my-1,E); g.set(mx,my,E); g.set(mx+1,my,E); g.set(mx+2,my-1,E); break;
    case 'excited': both((e,d)=>{ g.set(e.x,e.y,BODY.W); g.set(e.x+d,e.y,E); g.set(e.x,e.y+1,E); g.set(e.x+d,e.y+1,E); }); blush(); blush(BODY.B); g.set(mx,my-1,M); g.set(mx+1,my-1,M); g.set(mx,my,BODY.N); g.set(mx+1,my,BODY.N); break;
    case 'cry': both(e=>{ g.set(e.x-1,e.y,E); g.set(e.x,e.y,E); g.set(e.x+1,e.y,E); g.set(e.x,e.y+1,BODY.Q); g.set(e.x,e.y+2,BODY.Q); g.set(e.x,e.y+3,BODY.Q); }); g.set(mx-1,my,E); g.set(mx,my-1,E); g.set(mx+1,my,E); g.set(mx+2,my-1,E); break;
    case 'angry': both((e,d)=>{ g.set(e.x-d,e.y-1,E); g.set(e.x,e.y,E); g.set(e.x,e.y+1,E); }); blush(BODY.A); g.set(mx-1,my,E); g.set(mx,my,BODY.W); g.set(mx+1,my,BODY.W); g.set(mx+2,my,E); break;
    case 'tired': both((e,d)=>{ g.set(e.x,e.y,BODY.s); g.set(e.x,e.y+1,E); g.set(e.x+d,e.y+1,E); g.set(e.x,e.y+2,BODY.z); }); g.set(mx,my,M); g.set(mx+1,my,M); break;
    case 'yawn': both((e,d)=>{ g.set(e.x,e.y+1,E); g.set(e.x+d,e.y+1,E); }); blush(); g.set(mx,my-1,M); g.set(mx+1,my-1,M); g.set(mx,my,M); g.set(mx+1,my,M); break;
    case 'sad': both((e,d)=>{ g.set(e.x+d,e.y-1,E); g.set(e.x,e.y+1,E); }); g.set(mx-1,my,E); g.set(mx,my-1,E); g.set(mx+1,my-1,E); g.set(mx+2,my,E); break;
    case 'grit': both((e,d)=>{ g.set(e.x-d,e.y,E); g.set(e.x,e.y+1,E); g.set(e.x+d,e.y+1,E); }); g.set(mx,my,E); g.set(mx+1,my,E); break;
    case 'shout': both((e,d)=>{ g.set(e.x-d,e.y,E); g.set(e.x,e.y+1,E); g.set(e.x+d,e.y+1,E); }); g.set(mx,my-1,M); g.set(mx+1,my-1,M); g.set(mx,my,M); g.set(mx+1,my,M); break;
    case 'oof': both((e,d)=>{ g.set(e.x-1,e.y,E); g.set(e.x,e.y+1,E); g.set(e.x+1,e.y,E); }); g.set(mx,my,M); g.set(mx+1,my,M); break;
    case 'o': both(e=>{ g.set(e.x,e.y,E); g.set(e.x,e.y+1,E); }); blush(); g.set(mx,my,M); break;
    case 'puff': both(e=>{ g.set(e.x-1,e.y+1,E); g.set(e.x,e.y,E); g.set(e.x+1,e.y+1,E); }); blush(); for(const yy of [6,7,8]){ g.set(ox-1,oy+yy,BODY.S); g.set(ox+10,oy+yy,BODY.S); } g.set(mx,my,BODY.s); g.set(mx+1,my,BODY.s); break;
    case 'whistle': both(e=>{ g.set(e.x-1,e.y+1,E); g.set(e.x,e.y,E); g.set(e.x+1,e.y+1,E); }); blush(); g.set(mx+1,my,M); g.set(mx+1,my-1,BODY.s); g.set(mx+2,my,BODY.s); break;
    case 'aim': g.set(L.x-1,L.y+1,E); g.set(L.x,L.y+1,E); g.set(L.x+1,L.y+1,E); g.set(R.x,R.y,E); g.set(R.x,R.y+1,E); g.set(R.x-1,R.y-1,E); blush(); g.set(mx,my,M); g.set(mx+1,my,M); g.set(mx+1,my+1,BODY.N); g.set(mx+2,my+1,BODY.N); break;
    case 'wonder': both((e,d)=>{ g.set(e.x,e.y-1,E); g.set(e.x+d,e.y-1,E); g.set(e.x,e.y,BODY.W); g.set(e.x+d,e.y,E); g.set(e.x,e.y+1,E); g.set(e.x+d,e.y+1,BODY.W); }); blush(); g.set(mx,my,M); g.set(mx+1,my,M); g.set(mx,my+1,M); g.set(mx+1,my+1,M); break;
    case 'gulp': both(e=>{ g.set(e.x,e.y,BODY.W); g.set(e.x,e.y+1,E); }); blush(); g.set(mx-1,my-1,M); g.set(mx,my-1,M); g.set(mx+1,my-1,M); g.set(mx+2,my-1,M); g.set(mx,my,BODY.N); g.set(mx+1,my,BODY.N); break;
    default: both(e=>{ g.set(e.x,e.y,E); g.set(e.x,e.y+1,E); }); blush();
  }
  if(talk){ g.set(mx,my,M); g.set(mx+1,my,M); }
  MOUTH={x:mx+1,y:my}; if(gum) gumFront(g,ox,oy,mx,my,gum);
}
function faceSide(g,ox,oy,f){ const gum=/\+g\w$/.test(f)?f.slice(-1):null; if(gum) f=f.slice(0,-3); const talk=f.endsWith('+t'); f=f.replace('+t','');
  const e={x:ox+7,y:oy+4}, mx=ox+8, my=oy+7, E=BODY.E, M=BODY.M;
  const blush=(c=BODY.B)=>g.set(ox+6,oy+6,c);
  switch(f){
    case 'blink': case 'sleep': g.set(e.x,e.y+1,E); g.set(e.x+1,e.y+1,E); blush(); break;
    case 'happy': g.set(e.x-1,e.y+1,E); g.set(e.x,e.y,E); g.set(e.x+1,e.y+1,E); blush(); g.set(mx,my,E); g.set(mx+1,my-1,E); break;
    case 'excited': g.set(e.x,e.y,BODY.W); g.set(e.x+1,e.y,E); g.set(e.x,e.y+1,E); g.set(e.x+1,e.y+1,E); blush(); g.set(mx,my,M); g.set(mx+1,my,M); g.set(mx+1,my-1,M); break;
    case 'cry': g.set(e.x-1,e.y,E); g.set(e.x,e.y,E); g.set(e.x+1,e.y,E); g.set(e.x,e.y+1,BODY.Q); g.set(e.x,e.y+2,BODY.Q); g.set(mx,my,E); break;
    case 'angry': g.set(e.x-1,e.y-1,E); g.set(e.x,e.y,E); g.set(e.x,e.y+1,E); blush(BODY.A); g.set(mx,my,BODY.W); g.set(mx+1,my,E); break;
    case 'tired': g.set(e.x,e.y,BODY.s); g.set(e.x,e.y+1,E); g.set(e.x+1,e.y+1,E); g.set(mx,my,M); break;
    case 'yawn': g.set(e.x,e.y+1,E); g.set(e.x+1,e.y+1,E); g.set(mx,my,M); g.set(mx+1,my,M); g.set(mx+1,my-1,M); break;
    case 'sad': g.set(e.x+1,e.y-1,E); g.set(e.x,e.y+1,E); g.set(mx,my,E); break;
    case 'grit': g.set(e.x-1,e.y,E); g.set(e.x,e.y+1,E); g.set(e.x+1,e.y+1,E); g.set(mx+1,my,E); break;
    case 'shout': g.set(e.x-1,e.y,E); g.set(e.x,e.y+1,E); g.set(e.x+1,e.y+1,E); g.set(mx,my,M); g.set(mx+1,my,M); g.set(mx+1,my-1,M); break;
    case 'oof': g.set(e.x-1,e.y,E); g.set(e.x,e.y+1,E); g.set(e.x+1,e.y,E); g.set(mx+1,my,M); break;
    case 'o': g.set(e.x,e.y,E); g.set(e.x,e.y+1,E); g.set(mx+1,my,M); break;
    case 'wonder': g.set(e.x,e.y-1,E); g.set(e.x+1,e.y-1,E); g.set(e.x,e.y,BODY.W); g.set(e.x+1,e.y,E); g.set(e.x,e.y+1,E); g.set(e.x+1,e.y+1,BODY.W); blush(); g.set(mx+1,my,M); g.set(mx+1,my+1,M); break;
    case 'aim': g.set(e.x-1,e.y+1,E); g.set(e.x,e.y+1,E); g.set(e.x+1,e.y+1,E); g.set(mx,my,M); g.set(mx+1,my,BODY.N); g.set(mx+2,my,BODY.N); g.set(mx+2,my+1,BODY.N); break;
    default: g.set(e.x,e.y,E); g.set(e.x,e.y+1,E); blush();
  }
  if(talk){ g.set(mx,my,M); g.set(mx+1,my,M); }
  MOUTH={x:mx+1,y:my}; if(gum) gumSide(g,ox,oy,mx,my,gum);
}

/* bubblegum (gum.js): a face suffix '+g1'/'+g2' chewing (the jaw working, a cheek bulging), '+gb' lips round on the
   gum (blowing, puffed cheeks), '+gs' a pink splat after a pop */
const GUM_P='#ff8ac8', GUM_D='#e2609e';
function gumFront(g,ox,oy,mx,my,k){ const S=BODY.S, M=BODY.M;
  for(let x=mx-1;x<=mx+2;x++){ g.set(x,my,S); g.set(x,my-1,S); }
  if(k==='1'){ g.set(mx-1,my,M); g.set(mx,my,M); g.set(ox+10,oy+6,S); g.set(ox+10,oy+7,S); }
  else if(k==='2'){ g.set(mx+1,my,M); g.set(mx+2,my,GUM_P); g.set(ox-1,oy+6,S); g.set(ox-1,oy+7,S); }
  else if(k==='b'){ g.set(mx-1,my,M); g.set(mx+2,my,M); g.set(mx,my,GUM_P); g.set(mx+1,my,GUM_P); for(const yy of [6,7]){ g.set(ox-1,oy+yy,S); g.set(ox+10,oy+yy,S); } }
  else if(k==='s'){ for(const [x,y,c] of [[1,6,GUM_P],[8,6,GUM_P],[1,7,GUM_D],[2,7,GUM_P],[3,7,GUM_P],[5,7,GUM_D],[6,7,GUM_P],[7,7,GUM_P],[8,7,GUM_D],[3,8,GUM_P],[4,8,M],[5,8,M],[6,8,GUM_D],[5,9,GUM_P]]) g.set(ox+x,oy+y,c); } }
function gumSide(g,ox,oy,mx,my,k){ const S=BODY.S, M=BODY.M;
  g.set(mx,my,S); g.set(mx+1,my,S); g.set(mx+1,my-1,S);
  if(k==='1'){ g.set(mx,my,M); g.set(mx+1,my,M); g.set(ox+6,oy+9,S); }
  else if(k==='2'){ g.set(mx,my,M); g.set(mx+1,my,GUM_P); g.set(ox+5,oy+6,BODY.B); }
  else if(k==='b'){ g.set(mx,my,M); g.set(mx+1,my,GUM_P); g.set(mx+2,my,GUM_P); g.set(ox+6,oy+6,S); g.set(ox+5,oy+6,BODY.B); }
  else if(k==='s'){ for(const [x,y,c] of [[6,6,GUM_P],[9,5,GUM_P],[7,6,GUM_D],[8,6,GUM_P],[9,6,GUM_P],[10,6,GUM_D],[6,7,GUM_P],[7,7,GUM_P],[8,7,M],[9,7,GUM_D],[10,7,GUM_P],[7,8,GUM_D],[8,8,GUM_P]]) g.set(ox+x,oy+y,c); } }

/* ============ limb drawing ============ */
let HANDS=null;   // a worn hands piece: { S, s, cuff } (null = bare hands)
const HC=(c)=>!HANDS?c:(c===BODY.S||c===BODY.W)?HANDS.S:HANDS.s;
function cuffAt(g,x0,y0,x1,y1){ if(!HANDS) return; const n=Math.max(Math.abs(x1-x0),Math.abs(y1-y0))||1; const x=Math.round(x1-(x1-x0)/n), y=Math.round(y1-(y1-y0)/n); g.set(x,y,HANDS.cuff); }
function armSide(g,sx,sy,a,fist,dark){ const ex=sx+a[0], ey=sy+a[1], hx=sx+a[2], hy=sy+a[3];
  tline(g,sx,sy,ex,ey,dark?C('t'):C('T'),dark?C('u'):C('t'));
  tline(g,ex,ey,hx,hy,dark?BODY.s:BODY.S,dark?BODY.z:BODY.s);
  cuffAt(g,ex,ey,hx,hy);
  if(fist===2){ for(let y=-1;y<2;y++) for(let x=0;x<3;x++) g.set(hx+x,hy+y,HC(dark?BODY.s:BODY.S)); g.set(hx+2,hy+1,HC(BODY.s)); g.set(hx+3,hy,HC(BODY.W)); }
  else { g.set(hx,hy,HC(dark?BODY.s:BODY.S)); g.set(hx+1,hy,HC(dark?BODY.s:BODY.S)); g.set(hx,hy+1,HC(dark?BODY.z:BODY.s)); g.set(hx+1,hy+1,HC(dark?BODY.z:BODY.s)); } }
function legSide(g,hx,hy,leg,air,dark){ const free = air || leg[4];
  const ay = free ? hy+leg[3] : 22+leg[3]; const ax = hx+leg[2];
  let kx = hx+leg[0], ky = hy+leg[1]; if(!free){ const bend=Math.max(0, hy-22); kx += bend; ky = Math.min(ky, ay-1); }
  const c1=dark?C('l'):C('L'), c2=dark?C('f'):C('l');
  tline(g,hx,hy,kx,ky,c1,c2); tline(g,kx,ky,ax,ay,c1,c2);
  for(let x=0;x<3;x++){ g.set(ax+x,ay+1,dark?C('f'):C('F')); g.set(ax+x,ay+2,C('f')); } }
function armFront(g,sx,sy,a){ const hx=sx+a[0], hy=sy+a[1];
  const mx=sx+Math.round(a[0]*.45), my=sy+Math.round(a[1]*.45);
  tline(g,sx,sy,hx,hy,BODY.S,BODY.s); tline(g,sx,sy,mx,my,C('T'),C('t'));
  cuffAt(g,sx,sy,hx,hy);
  if(a[2]){ for(let y=-1;y<2;y++) for(let x=-1;x<2;x++) g.set(hx+x+1,hy+y,HC(BODY.S)); g.set(hx-1,hy+1,HC(BODY.s)); g.set(hx,hy+1,HC(BODY.s)); g.set(hx+1,hy+1,HC(BODY.s)); g.set(hx,hy-1,HC(BODY.W)); }
  else { g.set(hx,hy,HC(BODY.S)); g.set(hx+1,hy,HC(BODY.S)); g.set(hx,hy+1,HC(BODY.s)); g.set(hx+1,hy+1,HC(BODY.s)); } }
function legFront(g,hx,hipY,leg,out,air,bend){ const fx=leg[0], lift=leg[1], sole=leg[2];
  const ay = air ? hipY+5-lift : Math.max(hipY+1, 27-lift); const ax=hx+fx;
  const kx = hx + Math.round(fx/2) + (bend>0 ? out : 0) + (lift>1 ? out : 0), ky = Math.round((hipY+ay)/2);
  tline(g,hx,hipY,kx,ky,C('L'),C('l')); tline(g,kx,ky,ax,ay,C('L'),C('l'));
  if(sole) return {ax,ay};
  const x0 = out<0 ? ax-1 : ax; for(let x=0;x<3;x++){ g.set(x0+x,ay+1,C('F')); g.set(x0+x,ay+2,C('f')); }
  return null; }
function drawSole(g,s){ if(!s) return; const {ax,ay}=s; for(let y=-1;y<2;y++) for(let x=-1;x<3;x++) g.set(ax+x,ay+y,C('f')); for(let x=-1;x<3;x++) g.set(ax+x,ay-2,C('F')); g.set(ax,ay,C('l')); g.set(ax+1,ay,C('l')); }

/* ============ weapons: tier-1 Wooden Club ============
   Drawn from the grip outward at angle `a` (degrees, 0 = forward/right, -90 = up), so it follows the hand in every animation.
   A cartoon caveman club (as 3D): a knob at the butt, a twine-wrapped grip with dark bands, a shaft flaring into a big round
   knobbly head about 2.5× the grip's width. Shorter `len` (foreshortened) shortens the grip and shaft, never the head. */
const CLUB_PAL={W:'#bd8250',w:'#8f5a33',s:'#663d24',k:'#4a2a1c',g:'#c09a64',b:'#5e3820'};
function drawClub(g,hx,hy,a,len=9){ const r=a*Math.PI/180, dx=Math.cos(r), dy=Math.sin(r), nx=-dy, ny=dx;
  const P=(t,k,c)=>g.set(Math.round(hx+dx*t+nx*k),Math.round(hy+dy*t+ny*k),c);
  const gEnd=Math.max(0,Math.min(3,len-6));
  P(-1,0,CLUB_PAL.w);                                                                  // the butt knob
  for(let t=0;t<=gEnd;t++) P(t,0,t%2?CLUB_PAL.b:CLUB_PAL.g);                           // the wrapped grip
  // the shaft (a cone flaring from the grip) and the head (an egg, its centre tc), plus knobs; filled pixel by pixel
  const t0=gEnd+.5, tc=len-2.3, A=2.5, R=2.45;
  const knobs=[[tc+1.3,R*.85,.7],[tc-.5,-R-.05,.6]];
  const shade=(kn)=>kn<-.35?CLUB_PAL.W:kn>.4?CLUB_PAL.s:CLUB_PAL.w;
  const at=(t,k)=>{ if(t<t0-.01||t>len+.7) return null;
    const u=(t-tc)/A; if(u*u+(k/R)**2<=1){ const lh=R*Math.sqrt(Math.max(.05,1-u*u)); return u>.8&&k>-lh*.2?CLUB_PAL.s:shade(k/lh); }
    for(const [kt,kk,kr] of knobs) if((t-kt)**2+(k-kk)**2<=kr*kr) return kk<0?CLUB_PAL.W:CLUB_PAL.s;
    if(t<=tc){ const h=.5+.8*Math.max(0,(t-t0)/Math.max(.5,tc-t0)); if(Math.abs(k)<=h) return h<1?(k<=0?CLUB_PAL.w:CLUB_PAL.s):shade(k/h); }
    return null; };
  const ext=len+4;
  for(let y=Math.floor(hy-ext);y<=hy+ext;y++) for(let x=Math.floor(hx-ext);x<=hx+ext;x++){ const X=x-hx, Y=y-hy, c=at(X*dx+Y*dy, X*nx+Y*ny); if(c && x>=0 && y>=0 && x<g.w && y<g.h) g.set(x,y,c); }
  for(let t=t0;t<tc-A+1;t+=.5) P(t,0,CLUB_PAL.w);                                      // (the shaft never breaks up)
  P(tc+.2,.7,CLUB_PAL.k); P(tc-1.2,-.2,CLUB_PAL.s); }                                   // a knot and a grain mark

/* ============ Dawnbringer (the sword) ============
   From the grip outward at angle `a` (as the club): an amber gem in a gold pommel, a leather grip with gold bands, a gold
   sun crossguard, a bright steel blade with a darker fuller, tapering to a point. o.glow: the enchanted blade (a white-gold
   core, ember-orange edges). o.sheath: in its scabbard (leather, a gold throat and tip), only the hilt bare. */
const SW_PAL={s:'#eef3fb',S:'#b4c0d6',f:'#8d9ab4',G:'#f2c14a',g:'#b8862c',l:'#8a5a30',m:'#ff9a3c',W:'#fffbe6',e:'#ffa040',h:'#7a4a30',H:'#5a3422'};
function drawSword(g,hx,hy,a,len=11,o={}){ const r=a*Math.PI/180, dx=Math.cos(r), dy=Math.sin(r), nx=-dy, ny=dx, P=SW_PAL, glow=o.glow||0;
  const at=(t,k)=>{ const ak=Math.abs(k);
    if(t<-3.3||t>len+.6) return null;
    if(t<-2.2) return ak<=1.05 ? (t<-2.8&&ak<.6?P.m:P.G) : null;                                  // the pommel and its gem
    if(t<1.3) return ak<=.6 ? (Math.abs(t+.5)<.5?P.G:P.l) : null;                                  // the wrapped grip
    if(t<2.3) return ak<=2.7 ? (ak<.7?P.m:ak>2.1?P.g:P.G) : null;                                  // the sun crossguard
    if(o.sheath){ const hw=t<len-1.5?1.25:Math.max(.5,(len-t)*.8); return ak<=hw ? (t<3.4||t>len-1.6?P.G:k>.3?P.H:P.h) : null; }
    const hw=t<len-2.2?1.0:Math.max(0,(len-t)/2.2);
    if(ak>hw+.05) return null;
    if(glow>.5) return ak<.55?P.W:P.e;
    if(glow>.15 && ak<.4 && t<len-2.5) return P.e;
    return ak<.35&&t<len-2.6?P.f:k<0?P.s:P.S; };
  const ext=len+4;
  for(let y=Math.floor(hy-ext);y<=hy+ext;y++) for(let x=Math.floor(hx-ext);x<=hx+ext;x++){ const X=x-hx, Y=y-hy, c=at(X*dx+Y*dy, X*nx+Y*ny); if(c) g.set(x,y,c); }
  for(let t=2.4;t<len-.5;t+=.5) g.set(Math.round(hx+dx*t),Math.round(hy+dy*t), o.sheath?P.h:glow>.5?P.W:P.S); }   // (the blade never breaks up)
// the held weapon: the club or the sword (w.kind), at w.wa / w.wl
function drawW(g,hx,hy,w){ const gx=w.kind!=='sword'&&w.kind!=='club'?window.Village?.GearKit?.held2d?.(w.kind):null; if(gx) return gx(g,hx,hy,w);   // (a weapon from data, creator C9)
  if(w.kind==='sword') drawSword(g,hx,hy,w.wa,Math.max(5,Math.round((w.wl??9)*1.25)),{glow:w.glow}); else drawClub(g,hx,hy,w.wa,w.wl); }

/* ============ full-body renderers ============ */
/* ============ the wardrobe (2D): an entry per piece, keyed by its art2d id; new pieces (armor sets…) are new entries
   slot head/neck/back: draw(layer, view, x, y, sway) on top of that part · slot body/legs/feet/hands: pal (a recolour) */
// a knit cap (as 3D): a stripe round the middle, a ribbed brim, and a little knitted stem curling off to one side on
// top, or (the pom-pom style) a fluffy ball on the crown. pal: g main, G its shade, c the stripe, W/w the brim, P/p the pom
function drawBeanie(l, view, hx, hy, sway, pal, pom){
  const W = view==='side' ? 11 : 10;
  const rows = W===10 ? ['..gggggg..','.Gggggggg.','cccccccccc','GggGggGggG','WwWwWwWwWw'] : ['..gggggg...','.Gggggggg..','cccccccccc.','GggGggGggG.','WwWwWwWwWw.'];
  rows.forEach((r,y)=>[...r].forEach((ch,x)=>{ if(ch!=='.') l.set(hx+x, hy-3+y, pal[ch]); }));
  if(pom){ const px = hx + (view==='side' ? 4 : 4) + sway; l.set(px,hy-4,pal.P); l.set(px+1,hy-4,pal.P); l.set(px,hy-5,pal.P); l.set(px+1,hy-5,pal.p); l.set(px+2,hy-4,pal.p); return; }
  const px = hx + (view==='back' ? 3 : 5) + sway, d = view==='back' ? -1 : 1; l.set(px,hy-4,pal.g); l.set(px+d,hy-5,pal.g); l.set(px+2*d,hy-5,pal.G); }
function drawKnitScarf(l, view, x0, y0, sway, B, b, Wt){
    if(view==='side'){ for(let x=x0;x<x0+7;x++){ l.set(x,y0,(x%2)?B:Wt); l.set(x,y0+1,b); } for(let j=0;j<6;j++){ l.set(x0-1-Math.round(j*0.4)+(j>3?sway:0),y0+1+j,(j%2)?Wt:B); } return; }
    for(let x=x0;x<x0+8;x++){ l.set(x,y0,(x%2)?B:Wt); l.set(x,y0+1,b); }
    const tx = view==='back' ? x0+1 : x0+5; for(let j=0;j<6;j++){ const xx=tx+(j>3?sway:0); l.set(xx,y0+2+j,(j%2)?Wt:B); l.set(xx+1,y0+2+j,(j%2)?Wt:b); } l.set(tx+(sway),y0+8,B); l.set(tx+1+sway,y0+8,Wt); }
const WEAR2D_BASE = {
  // a mustard knit cap (as 3D): a cream stripe round the middle, a ribbed cream brim, and a little knitted stem
  beanie: { slot: 'head', draw(l, view, hx, hy, sway){ drawBeanie(l, view, hx, hy, sway, { g:'#f0b840', G:'#c48a26', c:'#fff6e2', W:'#fff8f0', w:'#e0d4b8' }); } },
  knitScarf: { slot: 'neck', draw(l, view, x0, y0, sway){ drawKnitScarf(l, view, x0, y0, sway, '#5a8ad8', '#3e68b0', '#f6f4ee'); } },
  sweater: { slot: 'body', pal: { T:'#6ab060', t:'#4a8a48', u:'#3a7040', P:'#6ab060', p:'#4a8a48', R:'#f2f0e6', K:'#d8d4c8' } },
  knitPants: { slot: 'legs', pal: { L:'#9a6ac8', l:'#73489e' } },
  mittens: { slot: 'hands', hands: { S:'#6ab060', s:'#4a8a48', cuff:'#f2f0e6' } },
  feltBoots: { slot: 'feet', pal: { F:'#c8a070', f:'#9a7448' } },
  // his leather satchel (always on): the strap from his right shoulder to the bag on his left hip.
  // strap(l, view, L, top, hipY): drawn over the tunic · bag(l, view, L, top, hipY): the bag itself (side: behind him)
  satchel: { slot: 'bag',
    strap(l, view, L, top, hipY){ const c='#8a5a30';
      const [x0,y0,x1,y1] = view==='side' ? [15+L,top,18+L,hipY-3] : view==='back' ? [18+L,top+1,13+L,hipY-2] : [13+L,top+1,18+L,hipY-2];
      const n=Math.max(Math.abs(x1-x0),Math.abs(y1-y0)); for(let i=0;i<=n;i++) l.set(Math.round(x0+(x1-x0)*i/n),Math.round(y0+(y1-y0)*i/n),c); },
    bag(l, view, L, top, hipY){ const B='#b07a46', b='#82542e', F='#8a5a30', K='#f2d27a';
      const x0 = view==='side' ? 10+L : view==='back' ? 9+L : 19+L, y0 = hipY-4;
      for(let y=0;y<5;y++) for(let x=0;x<4;x++) l.set(x0+x,y0+y, y<2 ? F : (x===0||y===4) ? b : B);
      if(view!=='side') l.set(x0+(view==='back'?2:1),y0+2,K); } },
};
// Moonsteel (tailoring's steel helm and mail shirt): NOT colour variants, one fixed metallic look (the same silver-blue
// as the 3D rig's moonsteel materials, shared/knit-colors.js Knit.FIXED), with a white glint pixel
const STEEL2D={ H:'#d6e2f4', h:'#a9b8d4', d:'#6f7e9f', D:'#414a68', b:'#8a99ba', B:'#e8f2ff', c:'#86b6ec', n:'#a4b4d4', g:'#ffffff' };
const HELM2D={
  front:['.....cc.....','...hgcchh...','..hHhcchhd..','.hHhhcchhhd.','.hhhhcchhhd.','bBbbBbbBbbBb','dd...nn...dd','dd...nn...dd','dd...nn...dd','d..........d'],
  side: ['....cccc....','..hgHhhhh...','.hHhhhhhhh..','hHhhhhhhhhd.','hhhhhhhhhhd.','bBbbBbbBbbbb','dd........n.','dd........n.','dd..........','d...........'],
  back: ['.....cc.....','...hhcchh...','..hhhcchhd..','.hhhhcchhhd.','.hhhhcchhhd.','bBbbBbbBbbBb','dddddddddddd','dhdhdhdhdhdd','.dddddddddd.','............'] };
function drawSteelHelm(l, view, hx, hy){ const rows=HELM2D[view]||HELM2D.front; rows.forEach((r,y)=>[...r].forEach((ch,x)=>{ if(ch!=='.') l.set(hx-1+x, hy-4+y, STEEL2D[ch]); })); }
// the mail shirt: the tunic recoloured silver (the rope belt turns leather, its knot a brass buckle), then textured with
// rows of little ring shadows and a moon-blue rim along the hem
function steelMailTex(l){ let y1=-1; for(let y=l.h-1;y>=0&&y1<0;y--) for(let x=0;x<l.w;x++) if(l.get(x,y)){ y1=y; break; }
  for(let y=0;y<l.h;y++) for(let x=0;x<l.w;x++){ const c=l.get(x,y); if(!c) continue;
    if(y===y1 && c!==STEEL2D.D) l.set(x,y,STEEL2D.c); else if(c===STEEL2D.h && y%2===0 && (x+(y>>1))%2===0) l.set(x,y,STEEL2D.b); } }
const STEEL_W2D={
  steelHelm: { slot:'head', draw(l, view, hx, hy){ drawSteelHelm(l, view, hx, hy); } },
  steelMail: { slot:'body', pal:{ T:STEEL2D.h, t:STEEL2D.d, u:STEEL2D.D, P:STEEL2D.h, p:STEEL2D.b, R:'#7a5232', K:'#f2d27a' }, tex:steelMailTex },
};
// Mom's collectible knits ("hat~red~twotone", shared/knit-colors.js): the same pieces recolored from the shared table,
// so they match the 3D rig's materials. WEAR2D["hat~red~twotone"] is built on first use (a few dozen at most).
const knitW2 = new Map();
function bbox2d(l){ let x0=99,y0=99,x1=-1,y1=-1; for(let y=0;y<l.h;y++) for(let x=0;x<l.w;x++) if(l.get(x,y)){ if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y; } return x1<0?null:{x0,y0,x1,y1}; }
function knitWear2d(id){
  if(knitW2.has(id)) return knitW2.get(id);
  const L = window.Village?.Knit?.look(id); let e;
  if(L){ const M=L.mainR, T=L.trimR, P=L.pomR;
    if(L.base==='hat'){ const pal={ g:M[1], G:M[2], c:T[1], W:T[1], w:T[2], P:P[1], p:P[2] }, pom=L.style==='pompom'; if(pom) pal.c=M[1]; e={ slot:'head', draw(l,view,hx,hy,sway){ drawBeanie(l,view,hx,hy,sway,pal,pom); } }; }
    else if(L.base==='scarf') e={ slot:'neck', draw(l,view,x0,y0,sway){ drawKnitScarf(l,view,x0,y0,sway,M[1],M[2],T[1]); } };
    else if(L.base==='sweater') e={ slot:'body', pal:{ T:M[1], t:M[2], u:M[3], P:M[1], p:M[2], R:T[1], K:T[2] } };
    else if(L.base==='pants') e={ slot:'legs', pal:{ L:M[1], l:M[2] } };
    else if(L.base==='mittens') e={ slot:'hands', hands:{ S:M[1], s:M[2], cuff:T[1] } };
    else if(L.base==='boots') e={ slot:'feet', pal:{ F:M[1], f:M[2] } };
    // the cardigan: the tunic (and its sleeves) in the knit's colour, the belt hidden, a trim placket with buttons down
    // the front; the vest: his own tunic, a sleeveless knitted shell over the chest with a V neck and a trim hem
    else if(L.base==='cardigan') e={ slot:'body', pal:{ T:M[1], t:M[2], u:M[3], P:M[1], p:M[2], R:M[2], K:M[2] }, tex(l,view){ const b=bbox2d(l); if(!b||view==='back') return;
      if(view==='side'){ for(let y=b.y0+1;y<=b.y1;y++) if(l.get(b.x1,y)) l.set(b.x1,y,(y-b.y0)%2?T[1]:P[1]); return; }
      const cx=b.x0+3; for(let y=b.y0+1;y<=b.y1;y++){ if(l.get(cx,y)) l.set(cx,y,T[1]); if(l.get(cx+1,y)&&(y-b.y0)%2===0) l.set(cx+1,y,P[1]); } } };
    else if(L.base==='vest') e={ slot:'body', tex(l,view){ const b=bbox2d(l); if(!b) return; const y1=b.y1-2, cx=b.x0+3.5;
      for(let y=b.y0+1;y<=y1;y++) for(let x=b.x0;x<=b.x1;x++){ if(!l.get(x,y)) continue; const k=y-b.y0;
        if(view==='front' && Math.abs(x+0.5-cx)<Math.max(0,3-k)) continue;
        l.set(x,y, y===y1 ? T[1] : view==='side'&&x===b.x1 ? T[1] : (k%2 ? M[1] : M[2])); } } };
  }
  knitW2.set(id, e); return e; }
Object.assign(WEAR2D_BASE, STEEL_W2D);
const WEAR2D = typeof Proxy==='function' ? new Proxy(WEAR2D_BASE, { get:(t,k)=> (typeof k!=='string' || k in t || !k.includes('~')) ? t[k] : knitWear2d(k) }) : WEAR2D_BASE;
/* ============ the bow ============
   held: a curved stave through the bow hand (it bends more as he draws), the string from both tips to the string hand,
   an arrow nocked on the string. slung: across his back. */
const BOW_C={w:'#c08048',d:'#8a5a30',s:'#f6f2e8',a:'#b47c46',t:'#d8dce8',f:'#ff7a7a'};
function bowArc(g,bx,by,h,bulge,dir){ const pts=[]; for(let j=-h;j<=h;j++){ const k=1-(j/h)**2; const x=bx+dir*Math.round(k*bulge); g.set(x,by+j,BOW_C.w); g.set(x-dir,by+j,BOW_C.d); pts.push([x,by+j]); } g.set(bx+dir*0,by-h-1,BOW_C.d); g.set(bx,by+h+1,BOW_C.d); return pts; }
function strLine(g,x0,y0,x1,y1){ const n=Math.max(Math.abs(x1-x0),Math.abs(y1-y0))||1; for(let i=0;i<=n;i++) g.set(Math.round(x0+(x1-x0)*i/n),Math.round(y0+(y1-y0)*i/n),BOW_C.s); }
// (gear wave G3: a bow, crossbow or sling from data: BOW_C carries its colours for the drawing, its kind (xbow | sling)
// and h, the stave's half height; the bow from the crafting bench draws exactly as before: shared/village-ranged.js)
function xbowLatch(fx,fy,hx,hy,bend){ return [Math.round(fx+(hx-fx)*(0.25+0.6*bend)), Math.round(fy+(hy-fy)*(0.25+0.6*bend))]; }
function drawXbowSide(g,bx,by,bend,hx,hy,loaded){ const fx=bx+3, fy=by, h=BOW_C.h||3;
  strLine0(g,hx,hy,fx,fy,BOW_C.w); strLine0(g,hx,hy+1,fx-1,fy+1,BOW_C.d);
  for(let j=-h;j<=h;j++){ g.set(fx+(Math.abs(j)>h-2?-1:0),fy+j,BOW_C.m||BOW_C.w); }
  const [lx,ly]=xbowLatch(fx,fy,hx,hy,bend); strLine0(g,fx-1,fy-h,lx,ly,BOW_C.s); strLine0(g,fx-1,fy+h,lx,ly,BOW_C.s);
  if(loaded){ strLine0(g,lx,ly-1,fx+1,fy-1,BOW_C.a); g.set(fx+2,fy-1,BOW_C.t); } }
function drawSlingSide(g,hx,hy,bend,loaded){ const a=bend*Math.PI*6+0.6, px=Math.round(hx+Math.cos(a)*4), py=Math.round(hy-5+Math.sin(a)*2);
  if(bend<0.02){ strLine0(g,hx,hy,hx+1,hy+4,BOW_C.s); g.set(hx+1,hy+5,BOW_C.w); g.set(hx+2,hy+5,BOW_C.d); return; }
  strLine0(g,hx,hy,px,py,BOW_C.s); g.set(px,py,BOW_C.w); g.set(px+1,py,BOW_C.w); g.set(px,py+1,BOW_C.d); g.set(px+1,py+1,BOW_C.d); if(loaded) g.set(px,py-1,'#a8b4d8'); }
function strLine0(g,x0,y0,x1,y1,c){ const n=Math.max(Math.abs(x1-x0),Math.abs(y1-y0))||1; for(let i=0;i<=n;i++) g.set(Math.round(x0+(x1-x0)*i/n),Math.round(y0+(y1-y0)*i/n),c); }
function drawBowSide(g,bx,by,bend,hx,hy,arrow,snap){ if(BOW_C.kind==='xbow') return drawXbowSide(g,bx,by,bend,hx,hy,arrow&&!snap); if(BOW_C.kind==='sling') return drawSlingSide(g,hx,hy,bend,arrow&&!snap);
  const h=BOW_C.h||7, bul=1+Math.round(bend*2.5); bowArc(g,bx,by,h,bul,1);
  const nx = snap ? bx-1 : hx, ny = snap ? by : hy;
  strLine(g,bx,by-h,nx,ny); strLine(g,bx,by+h,nx,ny);
  if(arrow){ for(let x=nx;x<=bx+bul+3;x++) g.set(x,ny,BOW_C.a); g.set(bx+bul+4,ny,BOW_C.t); g.set(bx+bul+3,ny-1,BOW_C.t); g.set(bx+bul+3,ny+1,BOW_C.t); g.set(nx,ny-1,BOW_C.f); g.set(nx+1,ny-1,BOW_C.f); g.set(nx,ny+1,BOW_C.f); g.set(nx+1,ny+1,BOW_C.f); } }
function drawBowFront(g,bx,by,bend,hx,hy,arrow){
  if(BOW_C.kind==='xbow'){ const h=BOW_C.h||3; for(let j=-h;j<=h;j++) g.set(bx+j,by-(Math.abs(j)>h-2?1:0),BOW_C.m||BOW_C.w); g.set(bx,by+1,BOW_C.w); g.set(bx,by+2,BOW_C.d); if(arrow) g.set(bx,by-1,BOW_C.t); return; }
  if(BOW_C.kind==='sling') return drawSlingSide(g,hx,hy,bend,arrow);
  const h=BOW_C.h||7; bowArc(g,bx,by,h,Math.round(bend*1.5),-1); strLine(g,bx,by-h,hx,hy); strLine(g,bx,by+h,hx,hy); if(arrow){ g.set(hx+1,hy,BOW_C.a); g.set(hx+2,hy,BOW_C.a); g.set(hx+3,hy,BOW_C.t); g.set(hx+3,hy-1,BOW_C.t); } }
function drawBowSlung(g,x0,y0,x1,y1){ if(BOW_C.kind==='sling'){ strLine0(g,x0+2,y0+5,x0+3,y0+9,BOW_C.s); g.set(x0+3,y0+10,BOW_C.w); return; }
  if(BOW_C.kind==='xbow'){ const mx=Math.round((x0+x1)/2), my=Math.round((y0+y1)/2); strLine0(g,mx-2,my+3,mx+2,my-3,BOW_C.w); strLine0(g,mx-1,my-4,mx+3,my-2,BOW_C.m||BOW_C.w); return; }
  const n=Math.max(Math.abs(x1-x0),Math.abs(y1-y0)); for(let i=0;i<=n;i++){ const k=i/n, bow=Math.round(Math.sin(k*Math.PI)*2); const x=Math.round(x0+(x1-x0)*k), y=Math.round(y0+(y1-y0)*k); g.set(x+bow,y-bow,BOW_C.w); g.set(x+bow+1,y-bow,BOW_C.d); g.set(x,y,BOW_C.s); } }
function drawSide(p,face,w){
  const g=new Grid(); const b=p.y+p.crouch, st=p.stretch||0, hipY=22+b, L=p.lean||0;
  const rows=torsoRows(TORSO_SIDE,st), top=hipY-rows.length+1, shY=top+1;
  const lay=()=>new Grid();
  let l;
  if(p.bowBack){ l=lay(); drawBowSlung(l,10+L,top-1,19+L,top+11); comp(g,l,false); }
  if(w && w.mode==='back'){ l=lay(); if(w.kind==='sword') drawSword(l,19+L,top+1,118,12,{sheath:1}); else drawW(l,18+L,top+6,{kind:w.kind,wa:-118,wl:11}); comp(g,l,false); }
  l=lay(); armSide(l,14+L,shY,p.armB,p.fistB,true); comp(g,l,false);
  l=lay(); legSide(l,15,hipY,p.legB,p.air,true); comp(g,l,false);
  l=lay(); legSide(l,16,hipY,p.legF,p.air,false); comp(g,l,true);
  if(p.wear?.bag && WEAR2D[p.wear.bag]?.bag){ l=lay(); WEAR2D[p.wear.bag].bag(l,'side',L,top,hipY); comp(g,l,false); }
  l=lay(); blit(l,rows,13,top,(y,n)=> y < n/2 ? L : Math.trunc(L/2)); if(p.wear?.body && WEAR2D[p.wear.body]?.tex) WEAR2D[p.wear.body].tex(l,'side'); comp(g,l,true);
  if(p.wear?.back && WEAR2D[p.wear.back]?.cape){ l=lay(); WEAR2D[p.wear.back].cape(l,'side',L,top,hipY,p.sway||0); capeUnder(g,l); }   // (a cape from Mom's basket: shared/basket-knits.js, basket-art.js)
  if(p.wear?.bag && WEAR2D[p.wear.bag]?.strap){ l=lay(); WEAR2D[p.wear.bag].strap(l,'side',L,top,hipY); comp(g,l,false); }
  if(p.wear?.neck && WEAR2D[p.wear.neck]?.draw){ l=lay(); WEAR2D[p.wear.neck].draw(l,'side',13+L,top,p.sway||0); comp(g,l,true); }
  l=lay(); const hx=11+L+(p.hx||0), hy=6+b+(p.hy||0)-st; blit(l,HEAD_SIDE,hx,hy); faceSide(l,hx,hy,face); if(p.wear?.head && WEAR2D[p.wear.head]?.draw) WEAR2D[p.wear.head].draw(l,'side',hx,hy,p.sway||0); comp(g,l,true);
  if(w && w.mode==='hand'){ l=lay(); drawW(l,16+L+p.armF[2]+1,shY+p.armF[3],w); comp(g,l,true); }
  // the bow in his far hand (held out front), the string drawn back by his near hand
  if(p.bow){ l=lay(); const bx=14+L+p.armB[2]+1, by=shY+p.armB[3]; if(p.bow.low){ drawBowSlung(l,bx-1,by-6,bx+2,by+6); } else drawBowSide(l,bx,by,p.bow.draw||0,16+L+p.armF[2],shY+p.armF[3],!p.bow.snap&&!p.bow.empty,p.bow.snap); comp(g,l,true); }
  l=lay(); armSide(l,16+L,shY,p.armF,p.fistF,false); comp(g,l,true);
  // (worn gear from data without a WEAR2D entry of its own, creator C9: shared/village-gear.js on his 2D anchors)
  if(p.wear?.gear) window.Village?.GearKit?.hooks?.pip2d?.(p,{view:'side',lay,comp:(gl,inner)=>comp(g,gl,inner),under:(gl)=>capeUnder(g,gl),vars:{view:'side',side:true,back:false,front:false,cx:17,FY:29,hipY,top,waistY:hipY,tx0:13,tW:rows[0].length,tH:rows.length,lean:L,sway:p.sway||0,seated:false,hunch:0,dress:false,hx:11+L+(p.hx||0),hy:6+b+(p.hy||0)-st,hR:[16+L+p.armF[2]+1,shY+p.armF[3]],hL:[14+L+p.armB[2]+1,shY+p.armB[3]],trows:rows}});
  return outline(g); }
// (gear wave G3, the hand side: from the front his RIGHT hand is on the screen's left, as the 3D rig draws him. The poses
// here are drawn with the weapon in armR, so a front view with a weapon in hand mirrors his arms, his head's nudge and the
// weapon's angle about his middle (wM: the weapon in the screen-left hand, the off hand's things in the screen-right one))
function handSide(p,w){ if(!w || w.mode!=='hand' || p.wL || p.heman) return [p,w];
  return [Object.assign({},p,{armL:[-p.armR[0],...p.armR.slice(1)],armR:[-p.armL[0],...p.armL.slice(1)],hx:-(p.hx||0),wM:1}), Object.assign({},w,{wa:180-w.wa})]; }
function drawFront(p,face,back,w){
  if(!back) [p,w]=handSide(p,w);
  const g=new Grid(); const b=p.y+p.crouch, st=p.stretch||0, hipY=22+b, L=p.lean||0;
  const rows=torsoRows(back?TORSO_BACK:TORSO_FRONT,st), top=hipY-rows.length+1, shY=top+1;
  const lay=()=>new Grid();
  let l=lay(); const s1=legFront(l,13+L,hipY,p.legL,-1,p.air,p.crouch), s2=legFront(l,17+L,hipY,p.legR,1,p.air,p.crouch);
  for(let x=13;x<19;x++) l.set(x+L,hipY,C('L')); comp(g,l,false);
  if(back){ l=lay(); drawSole(l,s1); drawSole(l,s2); comp(g,l,true); }
  // (the weapon's hand: his left hand on screen, armR, unless the pose says wL: the screen-left hand, as the 3D rig holds
  // it from the front; wOver: drawn over his head, under his arms, so a blade raised beside his head is never hidden)
  const clubHand = () => { const hx=p.wM?11+L+p.armL[0]:p.wL?10+L+p.armL[0]:20+L+p.armR[0], hy=shY+(p.wL||p.wM?p.armL[1]:p.armR[1]); const cl=lay(); drawW(cl,hx,hy,w); comp(g,cl,true); };
  const wOver = Boolean(w && w.mode==='hand' && p.wOver && !back);
  // heman: both fists on the hilt straight up over his head, the blade to the sky (the sword's big moment; drawn after
  // the rest, in rows added on top of the sprite: hemanOver)
  const heman = Boolean(w && w.mode==='hand' && p.heman && !back);
  if(w && w.mode==='back' && !back){ l=lay(); if(w.kind==='sword') drawSword(l,10+L,top,62,12,{sheath:1}); else drawW(l,15+L,top+7,{kind:w.kind,wa:-62,wl:12}); comp(g,l,false); }
  if(p.bowBack && !back){ l=lay(); drawBowSlung(l,9+L,top-2,22+L,top+10); comp(g,l,false); }
  if(p.bow && back){ l=lay(); const hx=10+L+p.armL[0], hy=shY+p.armL[1]; drawBowFront(l,hx,hy,p.bow.draw||0,20+L+p.armR[0],shY+p.armR[1],false); comp(g,l,false); }
  if(w && w.mode==='hand' && back) clubHand();
  l=lay(); blit(l,rows,12+L,top); if(p.wear?.body && WEAR2D[p.wear.body]?.tex) WEAR2D[p.wear.body].tex(l,back?'back':'front'); comp(g,l,true);
  if(p.wear?.back && WEAR2D[p.wear.back]?.cape){ l=lay(); WEAR2D[p.wear.back].cape(l,back?'back':'front',L,top,hipY,p.sway||0); if(back) comp(g,l,true); else capeUnder(g,l); }
  if(p.wear?.bag && WEAR2D[p.wear.bag]?.strap){ const v=back?'back':'front'; l=lay(); WEAR2D[p.wear.bag].strap(l,v,L,top,hipY); comp(g,l,false); l=lay(); WEAR2D[p.wear.bag].bag(l,v,L,top,hipY); comp(g,l,true); }
  if(w && w.mode==='back' && back){ l=lay(); if(w.kind==='sword') drawSword(l,20+L,top,124,13,{sheath:1}); else drawW(l,13+L,top+6,{kind:w.kind,wa:-58,wl:11}); comp(g,l,true); }
  if(w && w.mode==='hand' && !back && !wOver && !heman) clubHand();
  if(p.wear?.neck && WEAR2D[p.wear.neck]?.draw){ l=lay(); WEAR2D[p.wear.neck].draw(l,back?'back':'front',12+L,top,p.sway||0); comp(g,l,true); }
  const head = () => { const hl=lay(); const hx=11+L+(p.hx||0), hy=6+b+(p.hy||0)-st; blit(hl,back?HEAD_BACK:HEAD_FRONT,hx,hy); if(!back) faceFront(hl,hx,hy,face); if(p.wear?.head && WEAR2D[p.wear.head]?.draw) WEAR2D[p.wear.head].draw(hl,back?'back':'front',hx,hy,p.sway||0); comp(g,hl,true); };
  const arms = () => { const al=lay(); armFront(al,10+L,shY,p.armL); armFront(al,20+L,shY,p.armR); comp(g,al,true); };
  if(heman) head(); else if(wOver) { head(); clubHand(); arms(); } else if(p.armsFront) { head(); arms(); } else { arms(); head(); }
  if(!back){ l=lay(); drawSole(l,s1); drawSole(l,s2); comp(g,l,true); }
  if(p.bowBack && back){ l=lay(); drawBowSlung(l,9+L,top-2,22+L,top+10); comp(g,l,true); }
  if(p.bow && !back){ l=lay(); const bx=20+L+p.armR[0]+1, by=shY+p.armR[1]; if(p.bow.low) drawBowSlung(l,bx,by-5,bx+2,by+7); else drawBowFront(l,bx,by,p.bow.draw||0,10+L+p.armL[0],shY+p.armL[1],!p.bow.snap&&!p.bow.empty); comp(g,l,true); }
  if(p.flex){ l=lay(); for(const [sx,d] of [[10+L,-1],[20+L,1]]){ const sy=shY+1; for(let i=0;i<4;i++){ l.set(sx+d*i,sy,C('T')); l.set(sx+d*i,sy+1,i>1?BODY.S:C('t')); } l.set(sx+d*2,sy-1,BODY.S); l.set(sx+d*3,sy-1,BODY.S); for(let j=1;j<5;j++){ l.set(sx+d*4,sy-j,BODY.S); l.set(sx+d*5,sy-j,BODY.s); } for(let x=0;x<3;x++) for(let y=0;y<2;y++) l.set(sx+d*(4+x)-(d<0?1:0),sy-6+y,BODY.S); } comp(g,l,true); }
  if(p.props){ l=lay(); for(const pr of p.props){ const spr=PROPS[pr.t]; spr.forEach((row,y)=>[...row].forEach((ch,x)=>{ if(ch!=='.') l.set(pr.x+x+L, pr.y+y+b, PROP_PAL[ch]); })); } comp(g,l,true); }
  if(p.wear?.gear) window.Village?.GearKit?.hooks?.pip2d?.(p,{view:back?'back':'front',lay,comp:(gl,inner)=>comp(g,gl,inner),under:(gl)=>capeUnder(g,gl),vars:{view:back?'back':'front',side:false,back,front:!back,cx:16,FY:29,hipY,top,waistY:hipY,tx0:12,tW:rows[0].length,tH:rows.length,lean:L,sway:p.sway||0,seated:false,hunch:0,dress:false,hx:11+L+(p.hx||0),hy:6+b+(p.hy||0)-st,hR:back?[20+L+p.armR[0],shY+p.armR[1]]:[11+L+p.armL[0],shY+p.armL[1]],hL:back?[10+L+p.armL[0],shY+p.armL[1]]:[21+L+p.armR[0],shY+p.armR[1]],trows:rows}});   // (worn gear from data, creator C9; from the front his right hand is the screen's left, gear wave G3)
  if(heman) return outline(hemanOver(g,p,w,L,shY));
  return outline(g); }
// the He-Man raise (front view): the sprite gets HEMAN_T more rows on top (the canvas says so: c.padTop, render2d lines
// it up), his arms go up round his head, elbows out, both fists on the grip above his hair, the sword straight up over it
const HEMAN_T=16;
function hemanGrip(p){ return { x:15+(p.lean||0), y:1, len:Math.max(5,Math.round((p.wl??11)*1.25)) }; }
function hemanOver(g,p,w,L,shY){ const T=HEMAN_T, big=new Grid(g.w,g.h+T); big.a.fill(null,0,g.w*T); for(let i=0;i<g.a.length;i++) big.a[i+g.w*T]=g.a[i];
  if(MOUTH) MOUTH={...MOUTH,y:MOUTH.y+T};
  const q=hemanGrip(p), gx=q.x, gy=q.y+T, lay=()=>new Grid(g.w,g.h+T);
  // the arms: sleeve then skin, shoulder to elbow (out beside his head), elbow to the fists
  let l=lay(); for(const [sx,ex,fx] of [[10+L,8+L,gx-2],[20+L,22+L,gx+2]]){ const sy=shY+T, ey=2+T, fy=gy+1;
    tline(l,sx,sy,ex,ey,BODY.S,BODY.s); tline(l,sx,sy,Math.round((sx+ex)/2),Math.round((sy+ey)/2),C('T'),C('t')); tline(l,ex,ey,fx,fy,BODY.S,BODY.s); }
  comp(big,l,true);
  // the sword (the grip runs down through his fists), then the fists over the grip: two, one above the other
  l=lay(); drawSword(l,gx,gy,-90,q.len,{glow:w.glow}); comp(big,l,true);
  l=lay(); for(const [y0,c] of [[gy,HC(BODY.S)],[gy+2,HC(BODY.S)]]){ for(let x=-2;x<=2;x++){ l.set(gx+x,y0,c); l.set(gx+x,y0+1,x===2?HC(BODY.s):c); } l.set(gx-2,y0+1,HC(BODY.s)); }
  for(let x=-1;x<=1;x++) l.set(gx+x,gy+2,HC(BODY.s));   // (the line between the two fists)
  comp(big,l,true);
  big.padTop=T; return big; }
/* small held props for idle fidgets */
const PROPS={ clapFx:['W.......W','.W.....W.'], candy:['pRWRp','pRRRp'], candyOpen:['RW','RR'], hanky:['WWWW','WwWW','WWWw'] };
const PROP_PAL={ R:'#e8434f', W:'#fff7ea', p:'#ff9ecb', w:'#d9d4cc' };

/* ============ poses ============ */
const SB = o => Object.assign({y:0,crouch:0,lean:0,hx:0,hy:0,stretch:0,legB:[0,3,0,5],legF:[0,3,0,5],armB:[0,3,0,5],armF:[0,3,1,5],fistB:1,fistF:1,air:false,face:null},o);
const FB = o => Object.assign({y:0,crouch:0,lean:0,hx:0,hy:0,stretch:0,legL:[0,0,0],legR:[0,0,0],armL:[0,5],armR:[0,5],air:false,armsFront:false,face:null},o);
const R = Math.round;
/* The run cycle's tables, by leg phase k (k = 0: that foot's contact). Run speed is 100 world px/s = 60 sprite px/s here
   (K 0.6), 4.1 px per 68 ms frame, so a planted foot slides back 4 px a frame (+4 → 0 → -4 over frames 0-2) and stays
   put on the ground. Then it's off: trailing back, kicked up under his seat, the knee driving through, reaching ahead.
   Side legs: [knee dx, dy, ankle dx, dy, free]. Arms: [elbow dx, dy, hand dx, dy], bent at the elbow, k 0 = full forward. */
const RUN = {
  y: [0, 0, -1, -1],                                       // low on the contact and the down, up on the push-off and in the air
  leg: [[2,2,4,5], [2,3,0,5], [-1,3,-4,5], [-1,3,-4,3,1], [-1,4,-4,1,1], [1,4,-2,2,1], [3,1,2,4,1], [3,2,5,4,1]],
  arm: [[1,3,4,1], [1,3,4,2], [0,3,2,4], [-3,3,-4,5], [-4,2,-5,5], [-4,2,-4,5], [-1,3,0,5], [0,3,3,3]],
  // front/back legs: [sideways, lift, sole]; the contact foot is a pixel lower (nearer the camera); a kicked-back foot
  // shows its sole in the back view
  legF: [[0,-1,0], [0,0,0], [0,0,0], [0,1,0], [0,3,0], [0,4,0], [0,3,0], [0,1,0]],
  legBk: [[0,0,0], [0,0,0], [0,0,0], [0,2,1], [0,4,1], [0,4,0], [0,3,0], [0,0,0]],
  armF: [[3,1], [2,2], [1,4], [0,5], [-2,4], [-1,4], [0,5], [2,3]],   // the screen-left arm: forward = up and in across the chest
  flip: a => [-a[0], a[1]],
};
const POSES = {
  idle:{n:4,dur:[420,220,420,220],loop:1,
    side:i=>SB({crouch:[0,0,1,0][i], armF:[0,3,1,5+[0,0,1,0][i]], armB:[0,3,0,5+[0,0,1,0][i]]}),
    front:i=>FB({crouch:[0,0,1,0][i]})},
  walk:{n:6,dur:105,loop:1,
    side:i=>{ const a=i/6*Math.PI*2, s=Math.sin(a), c=Math.cos(a), up=Math.abs(s)<.6?-1:0;
      return SB({y:up, legF:[R(1.5*s)+(c>.3?1:0),3,R(3*s),5-(c>.3?1:0)], legB:[R(-1.5*s)+(c<-.3?1:0),3,R(-3*s),5-(c<-.3?1:0)],
        armF:[R(-s),3,R(-2*s)+1,5], armB:[R(s),3,R(2*s),5]}); },
    front:i=>{ const a=i/6*Math.PI*2, s=Math.sin(a), up=Math.abs(s)<.6?-1:0;
      return FB({y:up, legL:[0,s>.3?2:0,0], legR:[0,s<-.3?2:0,0], armL:[0,s>0?4:5], armR:[0,s<0?4:5]}); }},
  // the run: 8 frames, one per frame of the shared "run" (8 × 68 ms), so the feet land on the same beats as 3D: his left
  // (far) foot lands on frame 0, his right (near) foot on frame 4. Each half: contact → down → push-off → airborne.
  run:{n:8,dur:68,loop:1,
    side:i=>SB({y:RUN.y[i%4], lean:2, legB:RUN.leg[i], legF:RUN.leg[(i+4)%8], armF:RUN.arm[i], armB:RUN.arm[(i+4)%8]}),
    front:i=>FB({y:RUN.y[i%4], air:i%4===3, legR:RUN.legF[i], legL:RUN.legF[(i+4)%8], armL:RUN.armF[i], armR:RUN.flip(RUN.armF[(i+4)%8])}),
    back:i=>FB({y:RUN.y[i%4], air:i%4===3, legL:RUN.legBk[i], legR:RUN.legBk[(i+4)%8], armR:RUN.flip(RUN.armF[i]), armL:RUN.armF[(i+4)%8]})},
  dash:{n:5,dur:[60,55,55,55,120],loop:0,lock:1,
    side:i=>[SB({crouch:1,lean:-1,armF:[-1,2,-3,3],armB:[-1,2,-3,3],face:'grit'}),
      SB({lean:2,legB:[-3,2,-6,4,1],legF:[2,2,3,5],armF:[-2,1,-5,2],armB:[-3,1,-6,1],face:'grit'}),
      SB({lean:2,y:-1,legB:[-3,2,-6,3,1],legF:[2,2,3,5],armF:[-2,1,-5,1],armB:[-3,1,-6,0],face:'grit'}),
      SB({lean:2,legB:[-3,2,-6,4,1],legF:[2,2,3,5],armF:[-2,1,-5,2],armB:[-3,1,-6,1],face:'grit'}),
      SB({lean:-2,crouch:1,legF:[3,3,4,5],legB:[-1,3,-2,5],armF:[1,1,3,0],armB:[-2,1,-3,-1],face:'o'})][i],
    front:i=>[FB({crouch:1,armL:[-2,2],armR:[2,2],face:'grit'}), FB({crouch:1,legL:[-1,0,0],legR:[1,0,0],armL:[-3,1],armR:[3,1],face:'grit'}),
      FB({crouch:1,y:-1,legL:[-1,0,0],legR:[1,0,0],armL:[-3,0],armR:[3,0],face:'grit'}), FB({crouch:1,legL:[-1,0,0],legR:[1,0,0],armL:[-3,1],armR:[3,1],face:'grit'}),
      FB({crouch:2,legL:[-1,0,0],legR:[1,0,0],armL:[-3,3],armR:[3,3],face:'o'})][i]},
  jump:{n:6,dur:[90,110,110,110,90,90],loop:1,
    side:i=>[SB({crouch:2,armF:[-1,2,-2,4],armB:[-1,2,-2,4],face:'grit'}),
      SB({air:1,stretch:1,legF:[0,3,0,6],legB:[-1,3,-1,6],armF:[1,-3,2,-6],armB:[0,-3,1,-6],face:'excited'}),
      SB({air:1,legF:[2,2,1,4],legB:[1,2,0,4],armF:[2,-1,4,-2],armB:[-2,-1,-4,-2],face:'happy'}),
      SB({air:1,hy:1,legF:[1,3,2,5],legB:[-1,3,-1,5],armF:[1,-3,3,-5],armB:[-1,-3,-2,-5],face:'o'}),
      SB({crouch:2,stretch:-1,armF:[2,1,4,2],armB:[-2,1,-4,2],face:'oof'}),
      SB({crouch:1,armF:[1,2,2,4],armB:[-1,2,-1,4]})][i],
    front:i=>[FB({crouch:2,armL:[-1,5],armR:[1,5],face:'grit'}),
      FB({air:1,stretch:1,armL:[-1,-7],armR:[1,-7],face:'excited'}),
      FB({air:1,legL:[0,2,0],legR:[0,2,0],armL:[-3,1],armR:[3,1],face:'happy'}),
      FB({air:1,hy:1,legL:[-1,0,0],legR:[1,0,0],armL:[-2,-5],armR:[2,-5],face:'o'}),
      FB({crouch:2,stretch:-1,legL:[-1,0,0],legR:[1,0,0],armL:[-3,2],armR:[3,2],face:'oof'}),
      FB({crouch:1})][i]},
  jab:{n:4,dur:[55,50,90,110],lock:1,
    side:i=>[SB({lean:-1,armF:[-1,2,-2,3],armB:[1,2,3,1],legF:[1,3,2,5],face:'grit'}),
      SB({lean:1,armF:[3,0,6,0],fistF:2,armB:[1,2,2,1],legF:[2,3,3,5],legB:[-1,3,-2,5],face:'shout'}),
      SB({lean:1,armF:[3,0,6,0],armB:[1,2,2,1],legF:[2,3,3,5],legB:[-1,3,-2,5],face:'shout'}),
      SB({armF:[1,2,2,3],armB:[1,2,2,2],legF:[1,3,2,5],face:'grit'})][i],
    front:i=>[FB({armL:[1,1],face:'grit'}), FB({armL:[4,4,1],armsFront:1,face:'shout',hx:1}), FB({armL:[4,4,1],armsFront:1,face:'shout',hx:1}), FB({armL:[1,3],face:'grit'})][i],
    back:i=>[FB({armL:[1,1]}), FB({armL:[3,-4],hx:1}), FB({armL:[3,-4],hx:1}), FB({armL:[1,3]})][i]},
  cross:{n:4,dur:[55,50,90,120],lock:1,
    side:i=>[SB({lean:-1,armB:[-1,2,-2,3],armF:[1,1,2,0],face:'grit'}),
      SB({lean:2,armB:[3,0,7,0],fistB:2,armF:[0,2,-1,4],legB:[-2,3,-3,5],legF:[2,3,2,5],face:'shout'}),
      SB({lean:2,armB:[3,0,7,0],armF:[0,2,-1,4],legB:[-2,3,-3,5],legF:[2,3,2,5],face:'shout'}),
      SB({armB:[1,2,2,3],armF:[1,2,2,3],face:'grit'})][i],
    front:i=>[FB({armR:[-1,1],face:'grit'}), FB({armR:[-4,4,1],armsFront:1,face:'shout',hx:-1}), FB({armR:[-4,4,1],armsFront:1,face:'shout',hx:-1}), FB({armR:[-1,3],face:'grit'})][i],
    back:i=>[FB({armR:[-1,1]}), FB({armR:[-3,-4],hx:-1}), FB({armR:[-3,-4],hx:-1}), FB({armR:[-1,3]})][i]},
  kick:{n:6,dur:[70,55,70,90,90,120],lock:1,
    side:i=>[SB({lean:-1,legF:[3,0,2,3,1],armF:[-1,1,-2,3],armB:[2,1,3,0],face:'grit'}),
      SB({lean:-2,legF:[3,-1,8,-2,1],armF:[-2,0,-4,1],armB:[2,-1,4,-2],face:'shout'}),
      SB({lean:-2,legF:[3,-1,8,-2,1],armF:[-2,0,-4,1],armB:[2,-1,4,-2],face:'shout'}),
      SB({lean:-2,y:-1,legF:[3,-1,8,-2,1],armF:[-2,-1,-4,0],armB:[2,-1,4,-3],face:'shout'}),
      SB({lean:-1,legF:[3,0,2,3,1],armF:[-1,1,-2,3],armB:[1,1,2,2],face:'grit'}),
      SB({crouch:1,legF:[1,3,1,5],face:'grit'})][i],
    front:i=>[FB({legR:[0,2,0],armL:[-2,2],armR:[2,2],face:'grit'}), FB({legR:[-2,4,1],armL:[-3,1],armR:[3,1],face:'shout'}),
      FB({legR:[-2,4,1],armL:[-3,1],armR:[3,1],face:'shout'}), FB({legR:[-2,4,1],y:-1,armL:[-3,0],armR:[3,0],face:'shout'}),
      FB({legR:[0,2,0],armL:[-2,2],armR:[2,2],face:'grit'}), FB({crouch:1,face:'grit'})][i],
    back:i=>[FB({legR:[0,2,0],armL:[-2,2],armR:[2,2]}), FB({legR:[0,6,0],armL:[-3,1],armR:[3,1]}), FB({legR:[0,6,0],armL:[-3,1],armR:[3,1]}),
      FB({legR:[0,6,0],y:-1,armL:[-3,0],armR:[3,0]}), FB({legR:[0,2,0],armL:[-2,2],armR:[2,2]}), FB({crouch:1})][i]},
  airPunch:{n:3,dur:[50,60,110],lock:1,
    side:i=>[SB({air:1,legB:[1,2,0,4],legF:[2,2,1,4],armF:[-1,2,-2,3],face:'grit'}), SB({air:1,lean:1,legB:[1,2,0,4],legF:[2,2,1,4],armF:[3,0,6,1],fistF:2,face:'shout'}), SB({air:1,lean:1,legB:[1,2,0,4],legF:[2,2,1,4],armF:[3,0,6,1],face:'shout'})][i],
    front:i=>[FB({air:1,legL:[0,2,0],legR:[0,2,0],armL:[1,1],face:'grit'}), FB({air:1,legL:[0,2,0],legR:[0,2,0],armL:[4,3,1],armsFront:1,face:'shout'}), FB({air:1,legL:[0,2,0],legR:[0,2,0],armL:[4,3,1],armsFront:1,face:'shout'})][i],
    back:i=>[FB({air:1,legL:[0,2,0],legR:[0,2,0],armL:[1,1]}), FB({air:1,legL:[0,2,0],legR:[0,2,0],armL:[3,-5]}), FB({air:1,legL:[0,2,0],legR:[0,2,0],armL:[3,-5]})][i]},
  airKick:{n:3,dur:[50,60,120],lock:1,
    side:i=>[SB({air:1,legF:[2,1,3,3],legB:[0,2,-1,4],armF:[-1,-1,-2,-3],face:'grit'}), SB({air:1,lean:-1,legF:[3,1,7,3],legB:[0,2,-1,4],armF:[-2,-1,-3,-4],armB:[-1,-1,-2,-4],face:'shout'}), SB({air:1,lean:-1,legF:[3,1,7,3],legB:[0,2,-1,4],armF:[-2,-1,-3,-4],armB:[-1,-1,-2,-4],face:'shout'})][i],
    front:i=>[FB({air:1,legL:[0,2,0],legR:[0,3,0],armL:[-2,-3],armR:[2,-3],face:'grit'}), FB({air:1,legL:[0,2,0],legR:[-2,4,1],armL:[-3,-3],armR:[3,-3],face:'shout'}), FB({air:1,legL:[0,2,0],legR:[-2,4,1],armL:[-3,-3],armR:[3,-3],face:'shout'})][i],
    back:i=>[FB({air:1,legL:[0,2,0],legR:[0,3,0],armL:[-2,-3],armR:[2,-3]}), FB({air:1,legL:[0,2,0],legR:[0,7,0],armL:[-3,-3],armR:[3,-3]}), FB({air:1,legL:[0,2,0],legR:[0,7,0],armL:[-3,-3],armR:[3,-3]})][i]},
  dive:{n:2,dur:70,loop:1,lock:1,
    side:i=>SB({air:1,lean:2,hy:i,legF:[3,3,5,7],legB:[0,2,-2,3],armF:[-2,-1,-4,-3],armB:[-2,-2,-4,-4-i],face:'shout'}),
    front:i=>FB({air:1,legL:[0,3,0],legR:[-1,1,1],armL:[-3,-5-i],armR:[3,-5-i],face:'shout'}),
    back:i=>FB({air:1,legL:[0,3,0],legR:[0,1,0],armL:[-3,-5-i],armR:[3,-5-i]})},
  flyKick:{n:4,dur:[60,90,90,90],lock:1,
    side:i=>i===0?SB({air:1,lean:-1,legF:[2,1,2,3],legB:[1,1,1,3],armF:[-1,-1,-2,-3],face:'grit'}):SB({air:1,lean:-3,y:i===2?-1:0,legF:[3,0,8,0],legB:[3,1,7,2],armF:[-3,-1,-5,-2],armB:[-3,0,-5,1],face:'shout'}),
    front:i=>i===0?FB({air:1,legL:[0,2,0],legR:[0,2,0],armL:[-2,-3],armR:[2,-3],face:'grit'}):FB({air:1,y:i===2?-1:0,legL:[2,3,1],legR:[-2,3,1],armL:[-3,-5],armR:[3,-5],face:'shout'}),
    back:i=>i===0?FB({air:1,legL:[0,2,0],legR:[0,2,0],armL:[-2,-3],armR:[2,-3]}):FB({air:1,y:i===2?-1:0,legL:[0,6,0],legR:[0,6,0],armL:[-3,-5],armR:[3,-5]})},
  dashPunch:{n:4,dur:[60,60,110,120],lock:1,
    side:i=>[SB({lean:2,crouch:1,armF:[2,1,4,2],legB:[-2,3,-4,5],legF:[2,3,3,5],face:'grit'}),
      SB({lean:1,stretch:1,armF:[2,-2,4,-6],fistF:2,legB:[-1,3,-2,5],legF:[1,3,2,5],face:'shout'}),
      SB({lean:1,stretch:1,armF:[2,-2,4,-6],legB:[-1,3,-2,5],legF:[1,3,2,5],face:'shout'}),
      SB({armF:[1,2,2,3],face:'grit'})][i],
    front:i=>[FB({crouch:1,armR:[-1,2],face:'grit'}), FB({stretch:1,armR:[-4,-4,1],armsFront:1,face:'shout'}), FB({stretch:1,armR:[-4,-4,1],armsFront:1,face:'shout'}), FB({armR:[-1,3],face:'grit'})][i],
    back:i=>[FB({crouch:1,armR:[-1,2]}), FB({stretch:1,armR:[-2,-9]}), FB({stretch:1,armR:[-2,-9]}), FB({armR:[-1,3]})][i]},
  pant:{n:4,dur:180,loop:1,
    side:i=>SB({crouch:2,lean:1,hy:1,armF:[2,2,3,5],armB:[2,2,3,5],face:i%2?'tired':'yawn'}),
    front:i=>FB({crouch:2,hy:1,armL:[2,6],armR:[-2,6],face:i%2?'tired':'yawn',y:i%2})},
  sleep:{n:4,dur:420,loop:1,
    side:i=>SB({crouch:2,hy:2,armF:[1,3,2,6],armB:[1,3,1,6],face:'sleep',y:i>1?1:0}),
    front:i=>FB({crouch:2,hy:2,armL:[0,6],armR:[0,6],face:'sleep',y:i>1?1:0})},
  e_happy:{n:8,dur:[80,80,90,90,90,90,90,160],emote:1,
    front:i=>i<2?FB({crouch:1,armR:[-1,3],armL:[2,3],face:'happy'}):i<7?FB({y:i%2?-1:0,armR:[1,-7],armL:[2,3],face:'happy'}):FB({face:'happy'})},
  e_excited:{n:8,dur:[80,70,70,70,70,70,90,140],emote:1,
    front:i=>{ const ys=[0,-2,-5,-6,-5,-2,0,0]; return i===0||i===6?FB({crouch:1,armL:[-2,2],armR:[2,2],face:'excited'}):i===7?FB({face:'excited'}):FB({air:1,y:ys[i],legL:[0,1,0],legR:[0,1,0],armL:[-2,-7],armR:[2,-7],face:'excited'}); }},
  e_sad:{n:6,dur:160,loop:1,emote:1,
    front:i=>FB({crouch:1,hy:1,y:i===3?1:0,armL:[0,6],armR:[0,6],face:'sad'})},
  e_angry:{n:6,dur:[110,80,90,90,90,120],emote:1,
    front:i=>FB({legR:[0,i===0?2:0,0],crouch:i===1?1:0,hx:[0,0,1,-1,1,0][i],armL:[-1,6],armR:[1,6],face:'angry'})},
  e_cry:{n:6,dur:140,loop:1,emote:1,
    front:i=>FB({y:i%2,armL:[3,-5],armR:[-3,-5],armsFront:1,face:'cry'})},
  e_tired:{n:8,dur:[160,160,200,260,160,200,200,240],emote:1,
    front:i=>i<4?FB({stretch:i>0&&i<3?1:0,armL:[-2,-7],armR:[2,-7],face:'yawn'}):FB({crouch:1,hy:1,armL:[0,6],armR:[0,6],face:'tired'})},
};
/* Idle fidgets: little personality bits he does on his own while you're not moving him. */
Object.assign(POSES,{
  f_candy:{n:10,dur:[140,140,170,200,170,170,170,170,170,280],emote:1,
    front:i=>[FB({armR:[2,6]}), FB({armR:[1,4],face:'o'}),
      FB({armL:[3,3],armR:[-3,3],armsFront:1,face:'excited',props:[{t:'candy',x:13,y:19}]}),
      FB({armL:[2,3],armR:[-2,3],armsFront:1,face:'happy',props:[{t:'candyOpen',x:15,y:19}]}),
      FB({armR:[-4,-1],armsFront:1,face:'o',props:[{t:'candyOpen',x:15,y:14}]}),
      FB({face:'happy+t',hx:1}), FB({face:'happy'}), FB({face:'happy+t',hx:-1}), FB({face:'happy',y:-1}), FB({face:'happy'})][i]},
  f_nose:{n:8,dur:[150,160,160,140,340,160,160,200],emote:1,
    front:i=>[FB({armR:[1,3]}),
      FB({armL:[3,-4],armR:[-3,-4],armsFront:1,props:[{t:'hanky',x:13,y:12}]}),
      FB({armL:[3,-4],armR:[-3,-4],armsFront:1,face:'blink',props:[{t:'hanky',x:13,y:12}]}),
      FB({stretch:1,armL:[3,-5],armR:[-3,-5],armsFront:1,face:'blink',props:[{t:'hanky',x:13,y:11}]}),
      FB({stretch:-1,y:1,armL:[3,-3],armR:[-3,-3],armsFront:1,face:'oof',props:[{t:'hanky',x:13,y:13}]}),
      FB({hx:1,armL:[3,-4],armR:[-3,-4],armsFront:1,face:'blink',props:[{t:'hanky',x:14,y:12}]}),
      FB({armR:[1,4],props:[{t:'hanky',x:20,y:21}]}), FB({face:'happy'})][i]},
  f_pick:{n:8,dur:[200,220,260,260,200,150,220,260],emote:1,
    front:i=>[FB({armR:[-2,-3]}), FB({armR:[-4,-6],armsFront:1,face:'o'}), FB({armR:[-4,-6],armsFront:1,face:'blink'}), FB({armR:[-4,-7],armsFront:1,face:'o',hx:-1}),
      FB({armR:[-3,-4],armsFront:1,face:'excited'}), FB({armR:[3,0],face:'happy'}), FB({armR:[1,5],face:'happy'}), FB({face:'happy'})][i]},
  f_sing:{n:12,dur:200,emote:1,
    front:i=>FB({hx:[0,1,0,-1][i%4],y:i%4===1?-1:0,armL:[3,2],armR:[3,i%4<2?-3:0],armsFront:1,face:i%2?'happy':'happy+t'})},
  f_jig:{n:12,dur:120,emote:1,
    front:i=>FB({y:i%2?-1:0,hx:[0,1,0,-1][i%4],legL:[0,i%4<2?2:0,0],legR:[0,i%4>=2?2:0,0],armL:[-2,i%2?-6:2],armR:[2,i%2?2:-6],face:i%4===0?'excited':'happy'})},
  f_scratch:{n:8,dur:180,emote:1,
    front:i=>FB({armR:[-2,i%2?-9:-8],hx:i%2,face:i<2?'o':i%3?'blink':'n'})},
});
const FIDGETS=['f_candy','f_nose','f_pick','f_sing','f_jig','f_scratch'];

/* Club moves. `wa` = club angle, `wl` = club length (shorter when it swings toward/away from the camera). */
Object.assign(POSES,{
  club1:{n:4,dur:[90,60,100,130],lock:1,
    side:i=>[SB({lean:-1,armF:[-1,1,-2,-1],wa:-140,face:'grit'}), SB({lean:1,armF:[3,0,6,1],wa:10,legF:[2,3,3,5],legB:[-1,3,-2,5],face:'shout'}),
      SB({lean:1,armF:[2,2,4,4],wa:55,legF:[2,3,3,5],face:'shout'}), SB({armF:[1,2,2,4],wa:-50,face:'grit'})][i],
    front:i=>[FB({armR:[1,-2],wa:-60,face:'grit'}), FB({armR:[-4,3],wa:150,wl:8,armsFront:1,face:'shout'}), FB({armR:[-5,4],wa:170,armsFront:1,face:'shout'}), FB({armR:[-1,4],wa:-80,face:'grit'})][i],
    back:i=>[FB({armR:[1,-2],wa:-60}), FB({armR:[-3,-2],wa:-150}), FB({armR:[-4,-1],wa:-170}), FB({armR:[0,4],wa:-100})][i]},
  club2:{n:4,dur:[80,60,100,130],lock:1,
    side:i=>[SB({armF:[2,2,3,4],wa:60,face:'grit'}), SB({lean:1,armF:[3,-1,6,-3],wa:-40,legF:[2,3,3,5],face:'shout'}), SB({armF:[1,-2,2,-5],wa:-100,face:'shout'}), SB({armF:[1,2,2,4],wa:-55,face:'grit'})][i],
    front:i=>[FB({armR:[-4,4],wa:160,armsFront:1,face:'grit'}), FB({armR:[2,0],wa:-20,face:'shout'}), FB({armR:[3,-3],wa:-45,face:'shout'}), FB({armR:[0,4],wa:-75,face:'grit'})][i],
    back:i=>[FB({armR:[-3,-1],wa:-160}), FB({armR:[2,-2],wa:-30}), FB({armR:[3,-3],wa:-20}), FB({armR:[0,4],wa:-100})][i]},
  club3:{n:6,dur:[100,90,60,140,100,140],lock:1,
    side:i=>[SB({stretch:1,lean:-1,armF:[0,-3,-1,-6],armB:[0,-3,-1,-6],wa:-150,face:'grit'}), SB({stretch:1,lean:-2,y:-1,armF:[-1,-3,-2,-6],armB:[-1,-3,-2,-6],wa:-170,face:'grit'}),
      SB({lean:2,crouch:1,armF:[3,0,6,2],armB:[3,0,5,2],wa:45,face:'shout'}), SB({lean:2,crouch:2,armF:[3,1,6,3],armB:[3,1,5,3],wa:70,face:'shout'}),
      SB({lean:1,crouch:1,armF:[2,2,4,4],wa:40,face:'grit'}), SB({armF:[1,2,2,4],wa:-50,face:'grit'})][i],
    front:i=>[FB({stretch:1,armL:[3,-7],armR:[-3,-7],armsFront:1,wa:-90,face:'grit'}), FB({stretch:1,y:-1,armL:[3,-8],armR:[-3,-8],armsFront:1,wa:-95,face:'grit'}),
      FB({crouch:1,armL:[3,3],armR:[-3,3],armsFront:1,wa:90,wl:6,face:'shout'}), FB({crouch:2,armL:[3,4],armR:[-3,4],armsFront:1,wa:95,wl:6,face:'shout'}),
      FB({crouch:1,armR:[-1,4],wa:60,face:'grit'}), FB({armR:[0,5],wa:-75,face:'grit'})][i],
    back:i=>[FB({stretch:1,armL:[3,-7],armR:[-3,-7],wa:-90}), FB({stretch:1,y:-1,armL:[3,-8],armR:[-3,-8],wa:-90}), FB({crouch:1,armL:[3,-3],armR:[-3,-3],wa:-90,wl:6}),
      FB({crouch:2,armL:[3,-2],armR:[-3,-2],wa:-90,wl:5}), FB({crouch:1,armR:[0,2],wa:-100}), FB({armR:[0,5],wa:-105})][i]},
  runClub:{n:4,dur:[60,60,110,120],lock:1,
    side:i=>[SB({lean:2,crouch:1,armF:[-1,1,-2,-1],wa:-130,legB:[-2,3,-4,5],legF:[2,3,3,5],face:'grit'}), SB({lean:2,armF:[3,0,6,1],wa:15,legB:[-2,3,-4,5],legF:[2,3,3,5],face:'shout'}),
      SB({lean:1,armF:[2,2,4,4],wa:60,face:'shout'}), SB({armF:[1,2,2,4],wa:-50,face:'grit'})][i],
    front:i=>POSES.club1.front(i), back:i=>POSES.club1.back(i)},
  airClub:{n:3,dur:[70,70,160],lock:1,
    side:i=>[SB({air:1,legB:[1,2,0,4],legF:[2,2,1,4],armF:[0,-3,-1,-6],wa:-150,face:'grit'}), SB({air:1,lean:1,legB:[1,2,0,4],legF:[2,2,1,4],armF:[3,0,6,2],wa:50,face:'shout'}), SB({air:1,lean:1,legB:[1,2,0,4],legF:[2,2,1,4],armF:[3,1,6,3],wa:70,face:'shout'})][i],
    front:i=>[FB({air:1,legL:[0,2,0],legR:[0,2,0],armR:[-3,-7],armsFront:1,wa:-90,face:'grit'}), FB({air:1,legL:[0,2,0],legR:[0,2,0],armR:[-3,3],armsFront:1,wa:90,wl:6,face:'shout'}), FB({air:1,legL:[0,2,0],legR:[0,2,0],armR:[-3,4],armsFront:1,wa:95,wl:6,face:'shout'})][i],
    back:i=>[FB({air:1,legL:[0,2,0],legR:[0,2,0],armR:[-3,-7],wa:-90}), FB({air:1,legL:[0,2,0],legR:[0,2,0],armR:[-3,-2],wa:-90,wl:5}), FB({air:1,legL:[0,2,0],legR:[0,2,0],armR:[-3,-2],wa:-90,wl:5})][i]},
  pickup:{n:3,dur:[110,150,120],
    side:i=>[SB({crouch:1,lean:1,armF:[1,2,2,4]}), SB({crouch:3,lean:2,hy:1,armF:[2,3,3,6],face:'o'}), SB({crouch:1,lean:1,armF:[1,2,2,4]})][i],
    front:i=>[FB({crouch:1,armR:[0,6]}), FB({crouch:3,hy:1,armR:[-1,7],face:'o'}), FB({crouch:1,armR:[0,6]})][i]},
});

/* Walking attacks: the jab/cross arms on top of the walk cycle's legs, so he keeps stepping while he punches. */
const legsSide=(a,w)=>Object.assign({},a,{legB:w.legB,legF:w.legF,y:w.y,crouch:0});
const legsFront=(a,w)=>Object.assign({},a,{legL:w.legL,legR:w.legR,y:w.y,crouch:0});
for(const [name,base,off] of [['wjab','jab',0],['wcross','cross',3],['wclub1','club1',0],['wclub2','club2',3]]){ const B=POSES[base], Wk=POSES.walk;
  POSES[name]={n:B.n,dur:B.dur,lock:1,
    side:i=>legsSide(B.side(i),Wk.side((i+off)%6)), front:i=>legsFront(B.front(i),Wk.front((i+off)%6)), back:i=>legsFront(B.back(i),Wk.front((i+off)%6))}; }
const VIEWS = { down:'front', up:'back', left:'side', right:'side' };
function poseOf(anim,view,i){ const d=POSES[anim]; if(view==='side'){ return d.side ? d.side(i) : null; } if(view==='back' && d.back) return d.back(i); return d.front ? d.front(i) : null; }
function frameCount(anim){ return POSES[anim].n; }
function durOf(anim,i){ const d=POSES[anim].dur; return Array.isArray(d)?d[i]:d; }

const frameCache=(window.Pip?.LRU ? new window.Pip.LRU("2d.pip", 1500) : new Map());
/* where the held club points when an animation doesn't say (it rests up against his shoulder) */
function defaultWA(anim,view,i){ const base={side:-60,front:-75,back:-78}[view];
  const sway=[0,4,8,4,0,-4][i%6];
  if(anim==='run') return (view==='side'?-28:view==='front'?-62:-68)+[0,4,8,4,0,-4,-8,-4][i%8];   // (the run has 8 frames)
  if(anim==='walk') return base+sway;
  if(anim==='jump') return view==='side'?-85:base;
  return base; }
const HOLSTER=new Set(['sleep','pant']);
function getFrame(anim,dir,i,face,wpn){ let view=VIEWS[dir]; if(POSES[anim].emote) { view='front'; dir='down'; }
  const wmode = !wpn ? '' : (POSES[anim].emote || HOLSTER.has(anim)) ? 'back' : 'hand';
  const mirror = dir==='left'; const key=anim+'|'+view+'|'+i+'|'+face+'|'+(mirror?1:0)+'|'+wmode;
  let c=frameCache.get(key); if(c) return c;
  const p=poseOf(anim,view,i); if(!p) return null;
  const w = wmode ? {mode:wmode, wa: p.wa ?? defaultWA(anim,view,i), wl: p.wl ?? 9} : null;
  const g = view==='side' ? drawSide(p,face,w) : drawFront(p,face,view==='back',w);
  c=toCanvas(g,mirror); frameCache.set(key,c); return c; }
function faceFor(anim,i,mood,blink,talk){ const d=POSES[anim]; const p=poseOf(anim,'front',i)||poseOf(anim,'side',i); let f;
  if(d.lock || d.emote || d.faceLock) f=(p&&p.face)||'n';
  else if(mood && mood!=='neutral') f = {happy:'happy',excited:'excited',sad:'sad',angry:'angry',cry:'cry',tired:'tired'}[mood] || 'n';
  else f=(p&&p.face)||'n';
  if(blink && (f==='n' || f==='happy')) f='blink';
  if(talk && !f.endsWith('+t') && !['shout','excited','yawn'].includes(f)) f+='+t';
  return f; }

/* ============ new for the village ============ */
Object.assign(PROPS,{ leg:['.MMM.','MMMMm','MmMmm','.mmB.','...BB'], bone:['B..B','.BB.','.BB.','B..B'], slice:['..CC','.CFC','CFFC','cccc'],
  fork:['w.w','www','.w.','.w.'], forkPie:['.F.','CFC','w.w','www','.w.','.w.'], plate:['..CC..','.CFFC.','wwwwww'], plateE:['wwwwww'] });
Object.assign(PROP_PAL,{ M:'#d0803e', m:'#9a5426', B:'#f4ecd8', C:'#e8b060', F:'#c63a52', c:'#b97c3a' });
Object.assign(POSES,{
  // sitting on a stool: lower down, settle, swing the legs, stand back up
  sitDown:{n:3,dur:[110,120,140],emote:1,
    front:i=>[FB({crouch:1,armL:[-1,4],armR:[1,4],face:'o'}), FB({crouch:2,armL:[-2,3],armR:[2,3],y:1}), FB({crouch:3,armL:[1,4],armR:[-1,4],face:'happy'})][i]},
  sitIdle:{n:8,dur:240,loop:1,emote:1,
    front:i=>FB({crouch:3,y:i===3||i===7?1:0,hx:[0,0,0,1,0,0,0,-1][i],legL:[-1,i%4<2?1:0,0],legR:[1,i%4>=2?1:0,0],armL:[1,4],armR:[-1,4]})},
  standUp:{n:3,dur:[120,110,120],emote:1,
    front:i=>[FB({crouch:3,armL:[2,5],armR:[-2,5],face:'grit'}), FB({crouch:1,y:-1,armL:[-1,3],armR:[1,3]}), FB({face:'happy'})][i]},
  // patting Biscuit (crouched, a hand patting), a lower pat for the cats, and a belly rub (both hands)
  pat:{n:4,dur:180,loop:1,
    side:i=>SB({crouch:3,lean:1,hy:1,armF:[3,1,6,i%2?5:3],armB:[1,3,2,6],legF:[2,3,3,5],face:'happy'}),
    front:i=>FB({crouch:3,hy:1,armR:[-2,i%2?7:5],armL:[1,5],face:'happy'}),
    back:i=>FB({crouch:3,armR:[-2,i%2?7:5],armL:[1,5]})},
  patLow:{n:4,dur:170,loop:1,
    side:i=>SB({crouch:4,lean:2,hy:2,armF:[3,2,6,i%2?7:5],armB:[1,3,2,6],legF:[2,3,3,5],face:'happy'}),
    front:i=>FB({crouch:4,hy:2,armR:[-2,i%2?8:6],armL:[1,5],face:'happy'}),
    back:i=>FB({crouch:4,armR:[-2,i%2?8:6],armL:[1,5]})},
  rub:{n:4,dur:120,loop:1,
    side:i=>SB({crouch:4,lean:2,hy:1,armF:[3,2,6+(i%2),6],armB:[3,2,5-(i%2),6],legF:[2,3,3,5],face:i%2?'happy':'excited'}),
    front:i=>FB({crouch:4,hy:1,armR:[-2+(i%2),7],armL:[2-(i%2),7],armsFront:1,face:i%2?'happy':'excited'}),
    back:i=>FB({crouch:4,armR:[-2+(i%2),6],armL:[2-(i%2),6]})},
  // the chicken leg in one giant chomp, cheeks puffed, the bone tossed
  eatLeg:{n:8,dur:[150,140,180,170,170,170,160,200],emote:1,
    front:i=>[FB({armR:[-3,1],armsFront:1,face:'excited',props:[{t:'leg',x:13,y:15}]}),
      FB({armR:[-3,-1],armsFront:1,face:'gulp',hy:-1,props:[{t:'leg',x:13,y:13}]}),
      FB({armR:[-3,0],armsFront:1,face:'puff',y:1,props:[{t:'bone',x:14,y:16}]}),
      FB({armR:[3,-6],face:'puff',props:[{t:'bone',x:21,y:9}]}),
      FB({armR:[1,4],face:'puff',hx:1}), FB({armR:[1,4],face:'puff',hx:-1,y:1}), FB({armR:[1,4],face:'happy'}), FB({face:'happy'})][i]},
  // a big proud double-bicep flex
  flex:{n:6,dur:[120,200,200,200,200,180],emote:1,
    front:i=>i===0?FB({crouch:1,armL:[-2,2],armR:[2,2],face:'grit'}):FB({flex:1,armL:[0,0],armR:[0,0],y:i%2?-1:0,face:i%2?'excited':'grit'})},
  // pie with a fork: scoop, then one big happy gulp
  eatPie:{n:7,dur:[150,150,170,200,160,160,220],emote:1,
    front:i=>[FB({armL:[2,3],armR:[-2,3],armsFront:1,face:'excited',props:[{t:'plate',x:12,y:19},{t:'fork',x:16,y:15}]}),
      FB({armL:[2,3],armR:[-3,0],armsFront:1,face:'o',props:[{t:'plateE',x:12,y:21},{t:'forkPie',x:14,y:11}]}),
      FB({armL:[2,3],armR:[-3,-1],armsFront:1,face:'gulp',hy:-1,props:[{t:'plateE',x:12,y:21},{t:'forkPie',x:14,y:9}]}),
      FB({armL:[2,3],armR:[-2,2],armsFront:1,face:'puff',y:1,props:[{t:'plateE',x:12,y:21},{t:'fork',x:15,y:14}]}),
      FB({armL:[1,4],armR:[-1,4],face:'puff',hx:1}), FB({armL:[1,4],armR:[-1,4],face:'happy',y:-1}), FB({face:'happy'})][i]},
  // whistling the banjo tune: lips pursed, the head swaying, hands behind his back
  whistle:{n:8,dur:230,loop:1,emote:1,
    front:i=>FB({hx:[0,1,1,0,0,-1,-1,0][i],y:i%4===1?-1:0,armL:[3,4],armR:[-3,4],face:'whistle',legL:[0,i===2?1:0,0]})},
  // tiptoeing at night: up on the toes, hands up, slow and sneaky
  tiptoe:{n:6,dur:160,loop:1,
    side:i=>{ const a=i/6*Math.PI*2, s=Math.sin(a); return SB({y:-1,lean:-1,legF:[R(1.5*s),3,R(2.5*s),4],legB:[R(-1.5*s),3,R(-2.5*s),4],armF:[1,0,3,-1],armB:[1,0,2,-1],face:'o'}); },
    front:i=>{ const s=Math.sin(i/6*Math.PI*2); return FB({y:-1,legL:[0,s>.3?2:1,0],legR:[0,s<-.3?2:1,0],armL:[-1,1],armR:[1,1],face:'o'}); }},
});
/* Pip in his hay bed, seen from the foot of the bed: head on the pillow, the blanket from his feet (cover 0) to his chin (cover 1).
   arms: 'side' (under), 'pull' (hands at the blanket's edge), 'up' (stretching above his head). A 20×30 canvas. */
const lieCache=(window.Pip?.LRU ? new window.Pip.LRU("2d.pipLie", 300) : new Map());
function drawLyingPip(face,cover,arms,breathe){ const key=face+'|'+Math.round(cover*12)+'|'+arms+'|'+breathe; let c=lieCache.get(key); if(c) return c;
  const g=new Grid(20,30), body=new Grid(20,30), hx=5, hy=1;
  blit(body,['.TTSSTT.','tTTTsTTT','tTTTTTTT','tTTTTTPT','RRRKRRRR','tTTTTTTT'],6,hy+9);
  for(let y=hy+15;y<hy+24;y++){ body.set(8,y,C('L')); body.set(9,y,C('l')); body.set(11,y,C('L')); body.set(12,y,C('l')); }
  for(const x of [7,8,9,11,12,13]) body.set(x,hy+24,C('F'));
  if(arms!=='up'){ for(let y=hy+10;y<hy+16;y++){ body.set(5,y,BODY.S); body.set(14,y,BODY.S); } }
  comp(g,body,false);
  const head=new Grid(20,30); blit(head,HEAD_FRONT,hx,hy); faceFront(head,hx,hy,face); comp(g,head,true);
  const top=Math.round(hy+25-(cover*15))+(breathe?1:0), q=new Grid(20,30), QC=['#c25a5a','#e8c070','#6a8ac8','#7aa860'];
  if(cover>0.02){ for(let y=top;y<=hy+26;y++) for(let x=3;x<=16;x++){ const qc=QC[((x>>2)+((y-top)>>2))%4]; q.set(x,y, y===top?'#f4ecd8':(x===3||x===16)?'#8a5a4a':qc); } }
  if(arms==='pull'){ for(const x of [6,7,12,13]) q.set(x,top-1,BODY.S); }
  comp(g,q,true);
  if(arms==='up'){ const a=new Grid(20,30); for(let y=0;y<hy+10;y++){ a.set(3,y,BODY.S); a.set(4,y,BODY.s); a.set(16,y,BODY.S); a.set(15,y,BODY.s); } comp(g,a,true); }
  c=toCanvas(outline(g),false); lieCache.set(key,c); return c; }

/* ============ more poses so every move in the shared animation library has an old-style drawing ============ */
Object.assign(PROPS,{ apple:['.g.','RRR','RWR','.R.'], pear:['.g.','.Y.','YYY','YYY','.Y.'], pebble:['ww','ww'] });
Object.assign(PROP_PAL,{ g:'#5a8a3a', Y:'#d8c860' });
(function(){
  const carryF={armL:[2,1],armR:[-2,1],armsFront:1}, carryS={armF:[3,1,5,-1],armB:[3,1,4,-1]};
  const wrap=(src,o)=>({ n:src.n, dur:src.dur, loop:src.loop,
    side:i=>Object.assign({},src.side(i),o.s,{fistF:1,fistB:1}), front:i=>Object.assign({},src.front(i),o.f), back:i=>Object.assign({},src.front(i),o.f) });
  POSES.carryIdle=wrap(POSES.idle,{s:carryS,f:carryF});
  POSES.carryWalk=wrap(POSES.walk,{s:carryS,f:carryF});
  POSES.carryRun=wrap(POSES.run,{s:carryS,f:carryF});
})();
Object.assign(POSES,{
  wave:{n:8,dur:140,emote:1,front:i=>i===0||i===7?FB({armR:[-1,1],face:'happy'}):FB({armR:[i%2?-2:0,-7],armL:[1,4],face:i%3?'happy':'happy+t',y:i%4===2?-1:0})},
  laugh:{n:8,dur:110,emote:1,front:i=>FB({y:i%2?-1:0,hx:i%2,armL:[2,5],armR:[-2,5],armsFront:1,face:i%2?'happy':'happy+t'})},
  proud:{n:4,dur:200,emote:1,front:i=>FB({stretch:i>0&&i<3?1:0,armL:[-3,4],armR:[3,4],face:'happy',hy:i===2?-1:0})},
  shy:{n:6,dur:160,emote:1,front:i=>FB({crouch:i%3===1?1:0,armL:[2,5],armR:[-2,5],armsFront:1,hx:i%2?-1:0,face:i%2?'blink':'happy'})},
  think:{n:4,dur:300,loop:1,emote:1,front:i=>FB({armR:[-3,-2],armsFront:1,face:'o',hx:i===2?-1:0})},
  lookAround:{n:6,dur:220,emote:1,front:i=>FB({hx:[0,1,1,0,-1,-1][i],face:'n'})},
  sitGround:{n:4,dur:300,loop:1,emote:1,front:i=>FB({crouch:4,legL:[-2,0,0],legR:[2,0,0],armL:[0,5],armR:[0,5],y:i===2?1:0})},
  f_juggle:{n:10,dur:150,emote:1,front:i=>FB({armR:[-1,i%4<2?1:4],face:i%3?'happy':'o',props:[{t:'pebble',x:19,y:[14,10,7,10,14,10,7,10,14,18][i]}]})},
  eatFruit:{n:9,dur:[150,150,170,170,150,170,170,170,220],emote:1,
    front:i=>{ const up=[0,1,1,0,1,1,0,0,0][i]; const face=['excited','gulp','puff','puff','gulp','puff','puff','happy','happy'][i];
      return FB({armR:[-3,up?-1:2],armsFront:1,face,y:face==='puff'&&i%2?1:0,props:i<6?[{t:'apple',x:13,y:up?13:17}]:[]}); }},
});
// pocketing something: crouch, grab, stuff it in his pocket, a pat (same 6 beats as the shared "pocket" anim)
POSES.pocket={n:6,dur:[60,110,90,120,90,110],emote:1,front:i=>[
  FB({face:'n'}),
  FB({crouch:3,armR:[-1,8],face:'o'}),
  FB({crouch:3,armR:[-1,7],face:'happy'}),
  FB({armR:[2,4],face:'happy',hx:-1}),
  FB({armR:[2,3],face:'happy'}),
  FB({armR:[2,4],face:'happy'}),
][i]};
POSES.eatFruitPear={...POSES.eatFruit, front:i=>{ const f=POSES.eatFruit.front(i); if(f.props) f.props=f.props.map(p=>({...p,t:'pear',y:p.y-1})); return f; }};
/* Mom's rounds (village-core): a glass of milk / water / lemonade / sweet tea (the shared "drink" anim, frame for frame:
   lift, tip it back, gulp gulp gulp, "Ahh!" with a milk mustache for milk, hand the glass back, wipe his mouth). One pose
   per drink: drink_milk, drink_water, drink_lemonade, drink_tea (render2d picks it from pc.drink). Glasses: gu_<drink>_<0..3>
   upright (3 = full), gt_<drink>_<0..2> tipped to his mouth. And a snack from her plate: eatFruit_cookie / _appleSlice / _jamBread */
Object.assign(PROP_PAL,{ 1:'#a8cadc', 2:'#eef9fd', 3:'#fbfaf2', 4:'#78c0ee', 5:'#f4e472', 6:'#c47e36', 8:'#d89c58', 9:'#5e3a24', 0:'#f0c87a', J:'#d8344a', A:'#fff4d0' });
(function(){
  const LQ={milk:'3',water:'4',lemonade:'5',tea:'6'};
  for(const [k,c] of Object.entries(LQ)){
    for(let lv=0;lv<=3;lv++) PROPS[`gu_${k}_${lv}`]=['1221',...[0,1,2].map(r=>r>=3-lv?`1${c}${c}1`:'1221'),'.11.'];
    PROPS[`gt_${k}_2`]=['..11','.1'+c+'1','1'+c+c+'1','11..'];
    PROPS[`gt_${k}_1`]=['..11','.121','1'+c+c+'1','11..'];
    PROPS[`gt_${k}_0`]=['..11','.121','1221','11..'];
  }
  PROPS.stache=['33'];
  const gl=(k,lv,x,y)=>({t:`gu_${k}_${lv}`,x,y}), gt=(k,lv,x,y)=>({t:`gt_${k}_${lv}`,x,y});
  const milk=(k)=>k==='milk'?[{t:'stache',x:15,y:13}]:[];
  for(const k of Object.keys(LQ)) POSES['drink_'+k]={n:10,dur:[306,252,250,250,250,288,560,612,468,260],emote:1,
    front:i=>[FB({armR:[-3,2],armsFront:1,face:'excited',props:[gl(k,3,13,15)]}),
      FB({armR:[-3,-1],armsFront:1,face:'o',props:[gt(k,2,13,12)]}),
      FB({armR:[-3,-2],armsFront:1,face:'happy',hy:-1,props:[gt(k,2,13,11)]}),
      FB({armR:[-3,-2],armsFront:1,face:'happy',hy:-1,y:1,props:[gt(k,1,13,11)]}),
      FB({armR:[-3,-2],armsFront:1,face:'happy',hy:-1,props:[gt(k,0,13,11)]}),
      FB({armR:[-3,1],armsFront:1,face:'o',props:[gl(k,0,13,14)]}),
      FB({armR:[-3,2],armsFront:1,face:'happy',y:-1,props:[gl(k,0,13,15),...milk(k)]}),
      FB({armR:[3,1],face:'happy',props:[gl(k,0,22,14),...milk(k)]}),
      FB({armR:[-4,-2],armsFront:1,face:'happy',hx:1}),
      FB({face:'happy'})][i]};
  // a snack from Mom's plate, eaten like a piece of fruit
  Object.assign(PROPS,{ cookie:['.88.','8988','8898','.88.'], appleSlice:['AAA','AAA','JJJ'], jamBread:['0000','0JJ0','0JJ0','0000'] });
  for(const t of ['cookie','appleSlice','jamBread']) POSES['eatFruit_'+t]={...POSES.eatFruit, front:i=>{ const f=POSES.eatFruit.front(i); if(f.props) f.props=f.props.map(p=>({...p,t})); return f; }};
})();
// the club holster can be forced (the shared controller says when it's in his hand or on his back)
const _getFrame=getFrame;
function getFrameW(anim,dir,i,face,mode){ if(!mode) return _getFrame(anim,dir,i,face,false);
  const em=POSES[anim].emote||HOLSTER.has(anim); if((mode==='back')===Boolean(em)) return _getFrame(anim,dir,i,face,true);
  // the mode disagrees with the pose's default: draw it directly
  let view=VIEWS[dir]; if(POSES[anim].emote){ view='front'; dir='down'; }
  const mirror=dir==='left', key=anim+'|'+view+'|'+i+'|'+face+'|'+(mirror?1:0)+'|'+mode+'!';
  let c=frameCache.get(key); if(c) return c; const p=poseOf(anim,view,i); if(!p) return null;
  const w={mode, wa:p.wa??defaultWA(anim,view,i), wl:p.wl??9};
  c=toCanvas(view==='side'?drawSide(p,face,w):drawFront(p,face,view==='back',w),mirror);
  frameCache.set(key,c); return c; }

/* Pip lying in his hay bed, long side to the camera: head on the pillow at the left (his face up toward us), body
   stretched out to the right, toes up at the foot. The quilt slides from the foot (cover 0) up to his chin (cover 1).
   arms: 'side' (at his sides), 'pull' (hands at the quilt's edge), 'up' (a big stretch over his head).
   A 30×15 canvas; the bed's anchor (its middle front, on the ground) is at (15, 15). */
const lieHCache=(window.Pip?.LRU ? new window.Pip.LRU("2d.pipLieH", 300) : new Map());
function drawLyingPipH(face,cover,arms,breathe){ const key=face+'|'+Math.round(cover*16)+'|'+arms+'|'+(breathe?1:0); let c=lieHCache.get(key); if(c) return c;
  const g=new Grid(30,15);
  // stretching arms go behind the head, past the pillow
  if(arms==='up'){ const a=new Grid(30,15); tline(a,10,6,1,4,BODY.S,BODY.s); tline(a,10,10,1,9,BODY.S,BODY.s); comp(g,a,false); }
  // the body: the tunic (shaded on the bottom edge, lit on top: the light comes from the upper left), the belt, legs, feet
  const b=new Grid(30,15);
  for(let x=10;x<=17;x++) for(let y=5;y<=11;y++) b.set(x,y, y===5?C('T'):y>=10?C('t'):x===15?C('R'):C('T'));
  b.set(15,5,C('K')); b.set(13,6,C('P')); b.set(12,7,C('p'));
  for(let x=18;x<=24;x++){ b.set(x,6,C('L')); b.set(x,7,C('l')); b.set(x,9,C('L')); b.set(x,10,C('l')); }
  for(const y of [4,5,6,7]){ b.set(25,y,C('F')); b.set(26,y,C('f')); } for(const y of [8,9,10,11]){ b.set(25,y,C('F')); b.set(26,y,C('f')); }
  if(arms==='side'){ for(let x=11;x<=16;x++){ b.set(x,4,x<13?C('T'):BODY.S); b.set(x,12,x<13?C('t'):BODY.s); } }
  comp(g,b,false);
  // the head on the pillow, face up toward us
  // his head on the pillow turned up toward us (the side view, like the 3D style): it reads clearly at game size
  const h=new Grid(30,15); blit(h,HEAD_SIDE,0,3); faceSide(h,0,3,face); comp(g,h,true);
  // the quilt
  if(cover>0.02){ const q=new Grid(30,15), edge=Math.round(27-cover*16), top=breathe?3:4, QC=['#c25a5a','#e8c070','#6a8ac8','#7aa860'];
    for(let x=edge;x<=27;x++) for(let y=top;y<=13;y++) q.set(x,y, x===edge||x===edge+1?(x===edge?'#fffaf0':'#e8dcc4') : y===13?'#8a3a3a' : y===top?'#f4ecd8' : QC[(((x-edge)>>2)+((y-top)>>2))%4]);
    if(arms==='pull'){ q.set(edge-1,6,BODY.S); q.set(edge-1,7,BODY.s); q.set(edge-1,10,BODY.S); q.set(edge-1,11,BODY.s); }
    comp(g,q,true); }
  c=toCanvas(outline(g),false); lieHCache.set(key,c); return c; }

/* ============ crafting, pockets and the bow ============ */
Object.assign(PROPS,{ stick:['bbbbbbb','.dddddd'], bowItem:['.b.','b..','b.s','b.s','b..','.b.'], bundle:['f.f.f','a.a.a','a.a.a','a.a.a','t.t.t'], twig:['b','b','d'] });
Object.assign(PROP_PAL,{ b:'#c08048', d:'#8a5a30', s:'#f6f2e8', a:'#b47c46', t:'#d8dce8', f:'#ff7a7a' });
// the archer's stance: side-on, the bow out at shoulder height in the far hand, the near hand drawing the string to his cheek
const AIMS = (k,o={}) => SB(Object.assign({lean:0, legF:[1,3,2,5], legB:[-1,3,-2,5], armB:[3,0,7,-1], armF:[1,0,R(4-k*1.2),-1], fistF:1, fistB:1, bow:{draw:k/4}},o));
const AIMF = (k,o={}) => FB(Object.assign({legL:[-1,0,0], legR:[1,0,0], armR:[2,-1], armL:[R(4-k*0.5),R(-1-k*0.5)], armsFront:1, bow:{draw:k/4}},o));
const AIMB = (k,o={}) => FB(Object.assign({legL:[-1,0,0], legR:[1,0,0], armL:[-2,-1], armR:[R(-4+k*0.5),R(-1-k*0.5)], bow:{draw:k/4}},o));
Object.assign(POSES,{
  pocket:{n:7,dur:[60,110,90,120,90,110,110],
    side:i=>[SB({}), SB({crouch:3,lean:2,hy:1,armF:[2,3,3,7],face:'o'}), SB({crouch:3,lean:2,hy:1,armF:[2,3,3,6],fistF:2,face:'happy'}), SB({armF:[0,3,-1,6],fistF:1,face:'happy'}), SB({armF:[0,3,-1,7],face:'happy'}), SB({armF:[0,3,-1,6],face:'happy'}), SB({face:'happy'})][i],
    front:i=>[FB({}), FB({crouch:3,hy:1,armR:[-1,7],face:'o'}), FB({crouch:3,hy:1,armR:[-1,6,1],face:'happy'}), FB({armR:[1,6],face:'happy'}), FB({armR:[1,7],face:'happy'}), FB({armR:[1,6],face:'happy',y:-1}), FB({face:'happy'})][i],
    back:i=>[FB({}), FB({crouch:3,armR:[-1,7]}), FB({crouch:3,armR:[-1,6]}), FB({armR:[1,6]}), FB({armR:[1,7]}), FB({armR:[1,6]}), FB({})][i]},
  // throwing something out of his pockets (the shared "throwAway": wind up overhead, fling it forward, follow through)
  throwAway:{n:5,dur:[60,150,70,200,140],emote:1,
    side:i=>[SB({}), SB({lean:-1,armF:[-2,0,-3,-4],fistF:1,face:'grit'}), SB({lean:1,armF:[2,1,5,0],fistF:0,face:'shout'}), SB({lean:1,armF:[1,3,3,5],face:'happy'}), SB({face:'happy'})][i],
    front:i=>[FB({}), FB({armR:[2,-7],armL:[-2,3],face:'grit'}), FB({armR:[1,-2],armsFront:1,face:'shout',y:-1}), FB({armR:[-1,3],armsFront:1,face:'happy'}), FB({face:'happy'})][i],
    back:i=>[FB({}), FB({armR:[2,-7]}), FB({armR:[1,-2]}), FB({armR:[-1,3]}), FB({})][i]},
  craft:{n:12,dur:[120,160,120,120,120,120,120,120,130,130,130,130],emote:1,
    front:i=>{ const K={crouch:4,hy:1,legL:[-2,0,0],legR:[2,0,0]};
      if(i===0) return FB({face:'o'});
      if(i<8){ const up=i%2===0; return FB(Object.assign({},K,{armL:[3,4],armR:[up?-1:-3,up?3:4],armsFront:1,face:up?'grit':'o',props:[{t:'stick',x:12,y:20}]})); }
      if(i<11){ const t2=i%2; return FB(Object.assign({},K,{armL:[2+t2,4],armR:[-2-t2,4],armsFront:1,face:'o',hx:t2?1:-1,props:[{t:'bowItem',x:14,y:17}]})); }
      return FB(Object.assign({},K,{armL:[3,2],armR:[-1,4],armsFront:1,face:'excited',props:[{t:'bowItem',x:14,y:15}]})); }},
  celebrate:{n:7,dur:[140,160,240,120,260,260,180],emote:1,
    front:i=>{ const item={t:'bowItem',x:19,y:2}, V=(y,f,pump)=>FB({air:y<0?1:0,y,legL:[0,y<0?2:0,0],legR:[0,y<0?2:0,0],armR:[3,-8],armL:[pump?-2:-3,pump?-5:-7],face:f,props:[item]});
      return [FB({crouch:2,armL:[-2,2],armR:[2,2],face:'excited'}), V(-4,'excited',0), V(-5,'excited',1), V(0,'happy',0), V(0,'excited',1), V(0,'happy',0), FB({face:'happy'})][i]; }},
  bowDraw:{n:5,dur:1000,lock:1, side:i=>AIMS(i,{face:i<2?'n':'grit'}), front:i=>AIMF(i,{face:i<2?'n':'grit'}), back:i=>AIMB(i)},
  bowHold:{n:4,dur:130,loop:1,lock:1, side:i=>AIMS(4,{hy:[0,0,1,0][i],face:'aim',armB:[3,0,7+[0,0,0,-1][i]%2,-1+[0,1,0,0][i]]}), front:i=>AIMF(4,{hx:[0,1,0,-1][i],face:'aim'}), back:i=>AIMB(4,{hx:[0,1,0,-1][i]})},
  bowShoot:{n:3,dur:[90,160,180],lock:1,
    side:i=>[AIMS(0,{armF:[-1,-1,-3,-3],fistF:0,bow:{draw:0,snap:1},face:'excited'}), AIMS(0,{armF:[-1,0,-2,-2],fistF:0,bow:{draw:0,empty:1},face:'o'}), SB({armB:[2,2,3,4],armF:[1,3,1,5],bow:{low:1},face:'happy'})][i],
    front:i=>[AIMF(0,{armL:[-2,-3],bow:{draw:0,snap:1},face:'excited'}), AIMF(0,{armL:[-1,-2],bow:{draw:0,empty:1},face:'o'}), FB({armR:[1,4],bow:{low:1},face:'happy'})][i],
    back:i=>[AIMB(0,{bow:{draw:0}}), AIMB(0,{bow:{draw:0}}), FB({armL:[-1,4],bow:{low:1}})][i]},
});
Object.assign(POSES,{
  tryOn:{n:8,dur:[420,260,200,520,600,1100,1200,500],emote:1,
    front:i=>[FB({armL:[3,3],armR:[-3,3],armsFront:1,face:'n',hx:1}), FB({armL:[-1,-8],armR:[1,-8],face:'o',stretch:1}), FB({armL:[2,-3],armR:[-2,-3],armsFront:1,face:'n',hx:1,y:-1}),
      FB({hy:1,armL:[1,5],armR:[-1,5],face:'sad'}), FB({armL:[-4,1],armR:[4,1],y:-1,face:'tired'}), FB({armL:[3,4],armR:[-3,4],armsFront:1,face:'sad',hx:-1}),
      FB({armL:[-1,-8],armR:[1,5],face:'happy',hx:1}), FB({face:'happy'})][i]},
});
/* digging (treasure.js; the shared "dig", one scoop looped, facing the camera like 3D): ready, plant the blade, a foot up
   on it and push, step down as it sinks, pry back with a load of dirt, heave it off to the screen's right, and round.
   The shovel is a prop drawn along a line from the grip (G) to the blade (M steel, E dirt). Phases match the 3D keys. */
Object.assign(PROP_PAL,{ G:'#7a4a2a', H:'#c08048', M:'#c4c8d4', m:'#8c92a4', E:'#b48a5c', e:'#8e6640' });
(function(){
  // a shovel sprite: the grip at (gx,gy), the handle `len` px along (dx,dy), then a 3-wide blade; dirt heaped on it
  const make=(w,h,gx,gy,dx,dy,len,dirt)=>{ const g=Array.from({length:h},()=>Array(w).fill('.')); const put=(x,y,c)=>{ x=Math.round(x); y=Math.round(y); if(x>=0&&y>=0&&x<w&&y<h) g[y][x]=c; };
    const L=Math.hypot(dx,dy), ux=dx/L, uy=dy/L, nx=-uy, ny=ux;
    put(gx-nx,gy-ny,'G'); put(gx,gy,'G'); put(gx+nx,gy+ny,'G');
    for(let i=1;i<=len;i++) put(gx+ux*i,gy+uy*i,'H');
    for(let i=len+1;i<=len+4;i++){ const hw=i===len+4?0:1; for(let k=-hw;k<=hw;k++) put(gx+ux*i+nx*k,gy+uy*i+ny*k,k===0?'M':'m'); }
    if(dirt) for(let i=len+1;i<=len+3;i++){ put(gx+ux*i-nx*2-uy*1,gy+uy*i-ny*2+ux*1,'E'); put(gx+ux*i-nx*1-uy*1,gy+uy*i-ny*1+ux*1-1,'e'); }
    return g.map(r=>r.join('')); };
  Object.assign(PROPS,{ shvV:make(5,17,2,0,0,1,11,0), shvT:make(9,17,6,0,-4,15.5,11,1), shvH:make(15,14,1,12,13,-11,10,0) });
  const D={...{armsFront:1}};
  POSES.dig={n:7,dur:[162,180,130,180,180,216,80],emote:1,loop:1,
    front:i=>[
      FB({...D,armL:[5,-5],armR:[-3,1],face:'happy',props:[{t:'shvV',x:14,y:10}]}),
      FB({...D,crouch:1,armL:[5,-3],armR:[-3,3],face:'grit',props:[{t:'shvV',x:14,y:12}]}),
      FB({...D,y:-1,legR:[1,3,0],armL:[5,-2],armR:[-3,3],face:'grit',props:[{t:'shvV',x:14,y:12}]}),
      FB({...D,crouch:2,legR:[1,1,0],armL:[5,-3],armR:[-3,2],face:'grit',props:[{t:'shvV',x:14,y:13}]}),
      FB({...D,crouch:1,armL:[3,-1],armR:[-5,2],face:'grit',props:[{t:'shvT',x:10,y:12}]}),
      FB({...D,armL:[6,1],armR:[3,-5],hx:1,face:'excited',props:[{t:'shvH',x:14,y:4}]}),
      FB({...D,armL:[5,-4],armR:[-2,0],face:'happy',props:[{t:'shvV',x:14,y:10}]}),
    ][i]};
})();
// a frame with extras the shared game decides (the bow slung on his back, what he made); cached like the others
function getFrameX(anim,dir,i,face,mode,extra){
  if(!extra || !Object.keys(extra).length) return getFrameW(anim,dir,i,face,mode);
  let view=VIEWS[dir]; if(POSES[anim].emote){ view='front'; dir='down'; }
  const mirror=dir==='left', key=anim+'|'+view+'|'+i+'|'+face+'|'+(mirror?1:0)+'|'+(mode||'')+'|'+JSON.stringify(extra);
  let c=frameCache.get(key); if(c) return c; const p0=poseOf(anim,view,i); if(!p0) return null;
  const p=Object.assign({},p0); if(extra.noBow){ delete p.bow; } if(extra.bowBack) p.bowBack=1; if(extra.bowHand && !p.bow) p.bow={low:1}; if(extra.tilt) p.hx=(p.hx||0)+extra.tilt; if(extra.hyB) p.hy=(p.hy||0)+extra.hyB; if(extra.wear){ p.wear=extra.wear; p.sway=extra.sway||0; }
  const pal = {}; for(const id of Object.values(extra.wear||{})) Object.assign(pal, WEAR2D[id]?.pal||{});
  const saveO = OUTFIT, saveH = HANDS, saveB = Object.assign({}, BOW_C); OUTFIT = Object.assign({}, OUTFIT_PEASANT, pal);
  if(extra.bow2d) Object.assign(BOW_C, extra.bow2d);   // (a bow from data: its colours and kind, for this drawing only: gear wave G3)
  for(const id of Object.values(extra.wear||{})) if(WEAR2D[id]?.hands) HANDS = WEAR2D[id].hands;
  if(extra.item && p.props) p.props=p.props.map(q=>q.t==='bowItem'&&extra.item==='bundle'?{...q,t:'bundle'}:q);
  const w=mode?{mode, wa:extra.wa??p.wa??defaultWA(anim,view,i), wl:extra.wl??p.wl??9, kind:extra.weapon||'club', glow:extra.glow||0}:null;   // (wa / wl: the game's own angle for it, a javelin aimed: gear wave G3)
  // (the outfit's colours are only for this drawing: put the plain ones back so the other frames and their cache stay clean)
  try { c=toCanvas(view==='side'?drawSide(p,face,w):drawFront(p,face,view==='back',w),mirror); } finally { OUTFIT = saveO; HANDS = saveH; for(const k of Object.keys(BOW_C)) if(!(k in saveB)) delete BOW_C[k]; Object.assign(BOW_C, saveB); }
  frameCache.set(key,c); return c; }

/* ============ idle fidgets (the shared library's i_*): front view, frames picked by the shared durations ============ */
Object.assign(PROPS,{ peb:['ww','ww'], fly:['k'] });
Object.assign(PROP_PAL,{ w:'#b8bcc8', k:'#2a1c24' });
(function(){
  const F=FB, seq=(list)=>({n:list.length,dur:list.map(x=>x[1]),emote:1,front:i=>F(list[i][0])});
  const UP={armL:[-1,-8],armR:[1,-8]};
  Object.assign(POSES,{
    i_stretch:seq([[{},200],[{...UP,stretch:1,y:-1,face:'yawn'},700],[{...UP,stretch:1,y:-1,hx:-1,armL:[-3,-7],face:'yawn'},450],[{...UP,stretch:1,y:-1,hx:1,armR:[3,-7],face:'blink'},450],[{face:'happy'},560]]),
    i_clouds:seq([[{armR:[-3,-3],armsFront:1,hy:-1,face:'o'},500],[{armR:[-3,-3],armsFront:1,hy:-1,hx:-1,face:'o'},700],[{armR:[-3,-3],armsFront:1,hy:-1,hx:1,face:'n'},700],[{armL:[0,-9],hy:-1,face:'excited'},500],[{armL:[0,-9],hy:-1,y:-1,face:'excited'},300],[{armL:[0,-9],hy:-1,face:'happy+t'},500],[{face:'happy'},420]]),
    i_tap:seq([[{armR:[3,4],hx:1},180],[{armR:[3,4],hx:1,legL:[0,1,0]},180],[{armR:[3,4],hx:1},180],[{armR:[3,4],hx:1,legL:[0,1,0]},180],[{armR:[3,4],hx:1,face:'blink'},180],[{armR:[3,4],hx:1,legL:[0,1,0]},180],[{armR:[3,4]},160]]),
    i_kick:seq([[{face:'o',props:[{t:'peb',x:18,y:27}]},400],[{legR:[1,2,0],armL:[-2,2],face:'grit',props:[{t:'peb',x:18,y:27}]},300],[{legR:[-2,4,1],armL:[-3,1],armR:[2,2],face:'excited',props:[{t:'peb',x:22,y:20}]},200],[{armR:[-3,-3],armsFront:1,hy:-1,face:'o',props:[{t:'peb',x:27,y:8}]},500],[{armR:[-3,-3],armsFront:1,hy:-1,face:'o',props:[{t:'peb',x:29,y:2}]},400],[{face:'happy'},520]]),
    i_fly:seq([[{hx:-1,face:'o',props:[{t:'fly',x:9,y:4}]},300],[{hx:1,face:'o',props:[{t:'fly',x:22,y:5}]},300],[{hx:0,hy:-1,face:'o',props:[{t:'fly',x:15,y:1}]},300],[{hx:-1,face:'grit',props:[{t:'fly',x:8,y:8}]},300],[{armL:[3,-2],armR:[-3,-2],armsFront:1,face:'shout'},200],[{armL:[2,2],armR:[-2,2],armsFront:1,hy:1,face:'o'},600],[{armL:[2,2],armR:[-2,2],armsFront:1,hy:1,face:'sad',props:[{t:'fly',x:24,y:3}]},500],[{armL:[-4,1],armR:[4,1],y:-1,face:'tired',props:[{t:'fly',x:28,y:1}]},430]]),
    i_pockets:seq([[{armL:[-1,6],armR:[1,6],face:'o'},400],[{armL:[-1,7],armR:[1,7],face:'o',y:-1},300],[{armL:[-1,6],armR:[1,6],face:'think'},300],[{armL:[-1,7],armR:[1,7],face:'o',y:-1},300],[{armR:[-2,1],armsFront:1,face:'excited',props:[{t:'peb',x:17,y:16}]},500],[{armR:[-2,1],armsFront:1,face:'happy',props:[{t:'peb',x:17,y:16}]},560]]),
    i_hum:{n:8,dur:488,emote:1,front:i=>F({hx:[0,1,1,0,0,-1,-1,0][i],y:i%4===1?-1:0,face:i%2?'happy':'happy+t',armL:[-1,5],armR:[1,5]})},
    i_shoe:seq([[{crouch:2,face:'o'},250],[{crouch:4,hy:1,armL:[1,8],armR:[-1,8],face:'o'},400],[{crouch:4,hy:1,armL:[2,8],armR:[-2,7],face:'grit'},300],[{crouch:4,hy:1,armL:[0,7],armR:[0,8],face:'o'},300],[{crouch:4,hy:1,armL:[2,7],armR:[-2,8],face:'grit'},300],[{face:'happy'},414]]),
    i_count:seq([[{armR:[-2,-1],armsFront:1,face:'o',hx:1},600],[{armR:[-2,-2],armsFront:1,face:'o+t',hx:1},600],[{armR:[-2,-1],armsFront:1,face:'think',hx:-1},600],[{armR:[-2,-2],armsFront:1,face:'o+t',hx:-1},600],[{armR:[0,-8],y:-1,face:'excited'},752]]),
    i_shadow:{n:6,dur:167,emote:1,front:i=>F(i%2?{armL:[4,4,1],armR:[-1,2],armsFront:1,face:'grit',hx:1}:{armR:[-4,4,1],armL:[1,2],armsFront:1,face:'shout',hx:-1})},
    i_balance:seq([[{legR:[0,3,0],armL:[-5,-1],armR:[5,-1],face:'o'},300],[{legR:[0,3,0],armL:[-5,-2],armR:[5,0],hx:-1,face:'o'},300],[{legR:[0,3,0],armL:[-5,0],armR:[5,-2],hx:1,face:'grit'},300],[{legR:[1,4,0],armL:[-4,-4],armR:[5,1],hx:2,face:'oof'},400],[{legR:[0,0,0],crouch:1,face:'oof'},250],[{armL:[-3,4],armR:[3,4],stretch:1,face:'happy'},946]]),
    i_sneeze:seq([[{hy:-1,face:'o'},400],[{hy:-1,stretch:1,face:'o'},350],[{hy:-2,stretch:1,face:'yawn'},350],[{crouch:1,hy:1,armL:[3,-3],armR:[-3,-3],armsFront:1,face:'shout'},250],[{hx:1,face:'oof'},350],[{hx:-1,face:'tired'},388]]),
    i_hiccup:seq([[{face:'n'},300],[{y:-2,air:1,face:'o'},200],[{face:'n'},400],[{y:-2,air:1,face:'o'},200],[{face:'blink'},400],[{y:-2,air:1,face:'oof'},200],[{face:'tired'},300]]),
    i_cartwheel:seq([[{...UP,face:'excited'},300],[{...UP,y:-2,air:1,legL:[-1,3,1],legR:[1,5,1],face:'excited'},350],[{y:-6,air:1,legL:[-3,6,1],legR:[3,6,1],armL:[-3,7],armR:[3,7],hy:4,face:'shout'},350],[{crouch:4,legL:[-2,0,0],legR:[2,0,0],armL:[-3,4],armR:[3,4],face:'oof'},500],[{crouch:4,legL:[-2,0,0],legR:[2,0,0],hx:1,face:'tired'},450],[{crouch:4,legL:[-2,0,0],legR:[2,0,0],hx:-1,face:'tired'},450],[{crouch:2,face:'happy'},450],[{face:'happy'},518]]),
    i_eyerub:{n:6,dur:307,emote:1,front:i=>F(i<4?{armL:[3,-3],armR:[-3,-3],armsFront:1,y:i%2,face:'blink'}:{face:i===4?'tired':'blink'})},
    i_droop:seq([[{hy:1,face:'tired'},600],[{hy:2,crouch:1,face:'sleep'},800],[{hy:3,crouch:1,face:'sleep'},900],[{hy:-1,y:-1,face:'excited'},300],[{face:'o'},500],[{face:'blink'},428]]),
  });
})();

/* ============ in-betweens: real extra drawings between the key poses of the quirky moves ============
   Every old-style pose is drawn from numbers (arm and leg offsets, lifts, crouches), so a pose halfway between two
   keys is a real new drawing. Each key frame is split into k eased sub-frames that blend toward the next key; the
   durations are split too, so the total (and the 3D match) is unchanged. Faces, props and flags come from the nearer key. */
(function(){
  const ease=(t)=>t*t*(3-2*t);
  function blend(a,b,t){
    if(a==null) return b; if(b==null) return a;
    if(typeof a==='number' && typeof b==='number') return a+(b-a)*t;
    if(Array.isArray(a) && Array.isArray(b) && a.length===b.length && a.every(v=>typeof v==='number')) return a.map((v,i)=>Math.round(v+(b[i]-v)*t));
    if(Array.isArray(a) && Array.isArray(b) && a.length===b.length && a.every(v=>v && typeof v==='object')) return a.map((v,i)=>(v.t===b[i].t?{...v,x:Math.round(v.x+(b[i].x-v.x)*t),y:Math.round(v.y+(b[i].y-v.y)*t)}:(t<0.5?v:b[i])));
    return t<0.5?a:b;
  }
  function mixPose(a,b,t){ if(!a||!b) return a||b; const o={}; for(const k of new Set([...Object.keys(a),...Object.keys(b)])) o[k]=(k==='face'||k==='props'&&t<0.5)?(k==='face'?(t<0.5?a.face:b.face):a.props):blend(a[k],b[k],t);
    for(const k of ['y','crouch','lean','hx','hy','stretch']) if(typeof o[k]==='number') o[k]=Math.round(o[k]); return o; }
  function expand(name,k){
    const P=POSES[name]; if(!P||P._ib) return; const n=P.n, durs=Array.from({length:n},(_,i)=>Array.isArray(P.dur)?P.dur[i]:P.dur);
    const map=[]; for(let i=0;i<n;i++){ const kk=durs[i]>=110?k:1; for(let j=0;j<kk;j++) map.push({i,j,kk,d:durs[i]/kk}); }
    const next=(i)=>i<n-1?i+1:(P.loop?0:i);
    const view=(fn)=>fn?((m)=>{ const q=map[m]; const a=fn(q.i); if(q.j===0) return a; return mixPose(a,fn(next(q.i)),ease(Math.max(0,q.j/q.kk-1/3)*1.5)); }):undefined;   // hold the key a beat, then ease toward the next (as the shared tweens do)
    POSES[name]={...P,n:map.length,dur:map.map(q=>q.d),front:view(P.front),side:view(P.side),back:view(P.back),_ib:1};
  }
  const LIST=['i_stretch','i_clouds','i_tap','i_kick','i_fly','i_pockets','i_hum','i_shoe','i_count','i_shadow','i_balance','i_sneeze','i_hiccup','i_cartwheel','i_eyerub','i_droop',
    'f_jig','f_sing','f_candy','f_nose','e_happy','e_excited','laugh','wave','eatLeg','eatPie','eatFruit','eatFruitPear','pat','patLow','rub','celebrate','tryOn','pocket','throwAway','craft','flex','proud','shy','sitDown','standUp'];
  for(const n of LIST) expand(n,3);
})();

/* ============ the Homestead Hoedown (tools/theme-dance.md): 80 frames, one per eighth note (frame = beat × 2), every
   pose read from the shared key table (Pip.Anims.hoedown, the same one 3D draws), converted to the old-style rig:
   rig world px × ~0.6. Front (S) and back (N) views and the side views, so the spins (pc.dir from vil.danceDir) turn
   through every direction. Feet: x from the spot (+ = the dancer's right), lift, forward; hands from the shoulder
   [out, up, forward]; px = the body's sideways travel. */
const HOE_FACE = (q) => q.mouth === 'shout' ? 'shout' : q.eyes === 'wide' ? 'excited' : q.mouth === 'o' ? 'whistle' : q.face === 'excited' ? 'excited' : q.face === 'happy' ? 'happy' : 'happy';
function hoeKey(i){ const A=window.Pip?.Anims; if(!A?.hoedown) return null; const m=A.HOEDOWN?.[i>>3] ?? 'finale'; return A.hoedown(m,(i%8)/2); }
const hoeFootX = (f, sgn, px) => (f.foot[0] + 2.5) * sgn - 0.7 * px;     // (the inverse of the shared hFoot: x from the spot)
function hoeFront(i, back){
  const h=hoeKey(i); if(!h) return FB({face:'whistle'}); const q=h.pose, k=0.6, sc=back?1:-1;   // sc: where the dancer's right is on screen
  const px=q.x||0, L=R(sc*px*k*0.8);
  const xR=hoeFootX(q.legR,1,px), xL=hoeFootX(q.legL,-1,px);
  const wide=(x)=>x*0.77+(Math.abs(x)>3?(Math.abs(x)-3)*0.5*Math.sign(x):0);   // (wide steps, so they read under the tunic)
  const foot=(x,lf,hip)=>[R(15+sc*wide(x)-hip-L), lf.foot[1]>0.5?Math.max(1,R(lf.foot[1]*0.9)):0, 0];
  // the leg drawn at screen-left (hip 13) and at screen-right (hip 17)
  const legLeft = back ? foot(xL,q.legL,13) : foot(xR,q.legR,13), legRight = back ? foot(xR,q.legR,17) : foot(xL,q.legL,17);
  const arm=(a,s)=>{ const hd=a.hand; let x=R(s*hd[0]*(hd[0]<0?1.1:0.75)), y=R(-hd[1]*(hd[1]>0?0.9:k*0.75));   // (raised hands go well up beside the big head, as 3D) if(hd[0]<0&&hd[2]>=4.5) y=hd[1]>1.5?1:2;   // a clap: the hands meet in front of his chest (a little burst shows the clap)
    return [x, y, a.fist?1:0]; };
  const armLeft = back ? arm(q.armL,-1) : arm(q.armR,-1), armRight = back ? arm(q.armR,1) : arm(q.armL,1);
  const fwd = Math.max(q.armR.hand[2], q.armL.hand[2]), up = Math.max(q.armR.hand[1], q.armL.hand[1]);
  const hx = R(-sc*(q.side||0)*9 + -sc*(q.head?.[2]||0)*4), hy = Math.max(-1, Math.min(1, R((q.head?.[0]||0)*5)));
  const y = R(-(q.y||0)*0.9);
  const clap = h.ev==='clap' ? [{t:'clapFx',x:11,y:17}] : null;
  return FB({props: clap, y: Math.max(-2, Math.min(1, y)), lean:L, hx: Math.max(-1,Math.min(1,hx)), hy, legL:legLeft, legR:legRight, armL:armLeft, armR:armRight, armsFront: !back && fwd>=4 && up>-3.5, face:HOE_FACE(q)});
}
function hoeSide(i){
  const h=hoeKey(i); if(!h) return SB({face:'whistle'}); const q=h.pose, k=0.6;
  // facing right: the near side is the dancer's right (armF, legF)
  const leg=(lf)=>{ const lift=lf.foot[1]||0, fw=R((lf.foot[2]||0)*k), ly=lift>0.5?Math.max(1,R(lift*0.9)):0; return [R(fw/2)+(ly?1:0), 3-(ly?1:0), fw, 5-ly]; };
  const arm=(a)=>{ const hd=a.hand, hxx=R(hd[2]*k*0.8), hyy=R(-hd[1]*k*0.75); return [R(hxx*0.5)-(hd[1]>2?0:0), R(hyy*0.5), hxx, hyy]; };
  const y=R(-(q.y||0)*0.9);
  return SB({y:Math.max(-2,Math.min(1,y)), lean:R((q.lean||0)*12), hy:Math.max(-1,Math.min(1,R((q.head?.[0]||0)*5))), legF:leg(q.legR), legB:leg(q.legL), armF:arm(q.armR), armB:arm(q.armL), fistF:q.armR.fist?2:1, fistB:q.armL.fist?2:1, face:HOE_FACE(q)});
}
POSES.banjoDance={n:80,dur:227,loop:1,faceLock:1,front:i=>hoeFront(i,false),back:i=>hoeFront(i,true),side:i=>hoeSide(i)};

/* ============ the worm in the apple ============
   wormBite: a bite… a worm pops out nose to nose (frozen, wide-eyed, a blink)… EEK! (leans back, the apple held out at
   arm's length, a shudder)… watching it… a little shrug.  wormGiveBack: crouch, set the apple down, stand, wave bye-bye.
   (Front view; his right hand, the one with the apple, is on the screen's left.) */
(function(){
  const A = (x,y) => ({t:'apple',x,y});
  const out = {armL:[-6,0]}, hold = {armR:[-3,2], armsFront:1};
  const bite = (o={}) => FB(Object.assign({}, hold, o));
  POSES.wormBite = {n:15, dur:[150,140,300,330,120,200,150,110,110,110,110,650,650,300,1], emote:1, front:i=>[
    bite({face:'excited', props:[A(13,17)]}),
    FB({armR:[-3,-1], armsFront:1, face:'gulp', props:[A(13,13)]}),
    bite({face:'puff', props:[A(13,17)]}),
    bite({face:'o', hy:1, props:[A(13,17)]}),
    bite({face:'blink', hy:1, props:[A(13,17)]}),
    bite({face:'o', hy:1, props:[A(13,17)]}),
    FB({...out, armR:[3,3], hy:-1, y:-1, face:'grit', props:[A(2,14)]}),
    FB({...out, armR:[3,3], hy:-1, hx:1, face:'grit', props:[A(3,14)]}),
    FB({...out, armR:[3,3], hy:-1, hx:-1, face:'grit', props:[A(2,14)]}),
    FB({...out, armR:[3,3], hy:-1, hx:1, face:'grit', props:[A(3,14)]}),
    FB({...out, armR:[3,3], hy:-1, hx:-1, face:'grit', props:[A(2,14)]}),
    FB({...out, hy:1, face:'o', props:[A(2,14)]}),
    FB({...out, hy:1, hx:-1, face:'o', props:[A(2,14)]}),
    FB({armR:[4,1], armL:[-5,1], y:-1, face:'happy', props:[A(3,15)]}),
    FB({face:'happy'})][i]};
  POSES.wormGiveBack = {n:8, dur:[150,280,200,200,180,180,180,200], emote:1, front:i=>[
    bite({face:'happy', props:[A(13,17)]}),
    FB({crouch:4, hy:1, armL:[1,8], face:'happy', props:[A(10,24)]}),
    FB({crouch:4, hy:1, armL:[1,7], face:'happy'}),
    FB({face:'happy'}),
    FB({armR:[-1,-7], face:'happy'}), FB({armR:[-3,-6], face:'happy', hx:1}), FB({armR:[-1,-7], face:'happy'}),
    FB({face:'happy'})][i]};
  for (const nm of ['wormBite','wormGiveBack']) POSES[nm+'Pear'] = {...POSES[nm], front:i=>{ const f=POSES[nm].front(i); if(f.props) f.props=f.props.map(p=>p.t==='apple'?{...p,t:'pear',y:p.y-1}:p); return f; }};
})();

/* ============ Dawnbringer's moves (the shared swordSlash1/2/3, swordRaise: engine/pip-village-anims.js) ============
   Timed like the shared frames (the durations here are in the same proportions), the sword drawn by drawSword. The third
   hit's spin turns his facing round (render2d, from the shared frames' p.spin); the glow comes from the shared frames. */
Object.assign(POSES,{
  sword1:{n:5,dur:[144,40,60,162,110],lock:1,
    side:i=>[SB({lean:-1,armF:[-1,1,-3,0],wa:185,face:'grit'}), SB({lean:1,armF:[3,0,6,0],wa:-3,legF:[2,3,3,5],legB:[-1,3,-2,5],face:'shout'}),
      SB({lean:1,armF:[2,1,4,1],wa:25,wl:6,legF:[2,3,3,5],face:'shout'}), SB({armF:[1,2,2,3],wa:40,wl:7,face:'grit'}), SB({armF:[1,2,3,3],wa:-20,face:'grit'})][i],
    front:i=>[FB({armR:[3,-2],wa:-20,face:'grit'}), FB({armR:[0,1],wa:90,wl:5,armsFront:1,face:'shout'}), FB({armR:[-6,2],wa:175,armsFront:1,face:'shout'}), FB({armR:[-5,3],wa:150,wl:8,armsFront:1,face:'grit'}), FB({armR:[0,4],wa:-70,face:'grit'})][i],
    back:i=>[FB({armR:[3,-2],wa:-20}), FB({armR:[0,-1],wa:-90,wl:5}), FB({armR:[-6,0],wa:-175}), FB({armR:[-5,2],wa:-160,wl:8}), FB({armR:[0,4],wa:-100})][i]},
  sword2:{n:5,dur:[144,40,60,162,110],lock:1,
    side:i=>[SB({crouch:1,armF:[1,3,1,6],wa:150,face:'grit'}), SB({lean:1,armF:[3,0,6,1],wa:-20,legF:[2,3,3,5],face:'shout'}), SB({armF:[2,-2,4,-5],wa:-70,face:'shout'}), SB({armF:[1,-2,2,-5],wa:-100,face:'grit'}), SB({armF:[1,2,3,3],wa:-20,face:'grit'})][i],
    front:i=>[FB({crouch:1,armR:[-5,4],wa:150,armsFront:1,face:'grit'}), FB({armR:[0,1],wa:80,wl:5,armsFront:1,face:'shout'}), FB({armR:[3,-4],wa:-40,face:'shout'}), FB({armR:[2,-6],wa:-70,face:'grit'}), FB({armR:[0,4],wa:-70,face:'grit'})][i],
    back:i=>[FB({armR:[-5,3],wa:160}), FB({armR:[0,-1],wa:-90,wl:5}), FB({armR:[3,-4],wa:-50}), FB({armR:[2,-6],wa:-80}), FB({armR:[0,4],wa:-100})][i]},
  sword3:{n:10,dur:[110,50,50,50,50,120,45,170,270,150],lock:1,
    side:i=>[SB({crouch:1,armF:[1,2,3,3],wa:-10,face:'grit'}), ...[0,0,0,0].map(()=>SB({armF:[3,0,6,0],wa:0,face:'shout'})),
      SB({stretch:1,lean:-2,y:-1,armF:[-1,-3,-2,-6],armB:[-1,-3,-2,-6],wa:-150,face:'grit'}), SB({lean:2,crouch:1,armF:[3,0,6,2],armB:[3,0,5,2],wa:40,face:'shout'}),
      SB({lean:2,crouch:2,armF:[3,1,6,3],armB:[3,1,5,3],wa:60,face:'shout'}), SB({lean:1,crouch:1,armF:[2,2,4,4],wa:30,face:'grit'}), SB({armF:[1,2,3,3],wa:-20})][i],
    front:i=>[FB({crouch:1,armR:[2,2],wa:-10,face:'grit'}), ...[0,0,0,0].map(()=>FB({armR:[5,0],wa:0,face:'shout'})),
      FB({stretch:1,y:-1,armL:[3,-8],armR:[-3,-8],armsFront:1,wa:-95,face:'grit'}), FB({crouch:1,armL:[3,3],armR:[-3,3],armsFront:1,wa:90,wl:6,face:'shout'}),
      FB({crouch:2,armL:[3,4],armR:[-3,4],armsFront:1,wa:95,wl:6,face:'shout'}), FB({crouch:1,armR:[-1,4],wa:60,face:'grit'}), FB({armR:[0,4],wa:-70})][i],
    back:i=>[FB({crouch:1,armR:[2,2],wa:-10}), ...[0,0,0,0].map(()=>FB({armR:[5,0],wa:0})),
      FB({stretch:1,y:-1,armL:[3,-8],armR:[-3,-8],wa:-90}), FB({crouch:1,armL:[3,-3],armR:[-3,-3],wa:-90,wl:6}), FB({crouch:2,armL:[3,-2],armR:[-3,-2],wa:-90,wl:5}), FB({crouch:1,armR:[0,2],wa:-100}), FB({armR:[0,4],wa:-100})][i]},
  // the first time: he looks down at it in wonder, lifts it up past his side (wOver: drawn over his head), then thrusts
  // it straight up over his head with both fists on the hilt, He-Man style, and shines (heman: hemanOver); as the 3D keys
  // (engine/pip-village-anims.js RAISE), always gripped at the hilt, in the same hand (the screen-left one, wL)
  swordRaise:{n:9,dur:[1170,780,988,260,1080,300,240,468,260],emote:1,
    front:i=>[FB({armL:[-1,2],armR:[-3,3],wL:1,wOver:1,wa:-104,wl:8,hy:1,face:'wonder'}), FB({armL:[-1,1],armR:[-3,3],wL:1,wOver:1,wa:-102,wl:8,face:'wonder'}),
      FB({armL:[-3,-2],armR:[-3,3],wL:1,wOver:1,wa:-100,wl:8,face:'wonder'}), FB({stretch:1,y:-1,heman:1,wa:-90,wl:11,face:'wonder'}),
      FB({stretch:1,y:-1,heman:1,wa:-90,wl:11,face:'wonder'}), FB({stretch:1,y:-1,heman:1,wa:-90,wl:11,face:'excited'}), FB({armL:[-3,-2],armR:[-3,3],wL:1,wOver:1,wa:-100,wl:8,face:'happy'}),
      FB({armL:[-1,1],armR:[0,5],wL:1,wOver:1,wa:-100,wl:8,face:'happy'}), FB({armL:[0,4],armR:[0,5],wL:1,wOver:1,wa:-112,wl:6,face:'happy'})][i]},
});
// where the held sword's tip is in a drawing (sprite px, before mirroring): for the light at its tip (render2d)
function swordTip(anim,view,i){ let p=poseOf(anim,view,i); if(!p) return null; if(view==='front' && !p.wL && !p.heman){ const [q,w]=handSide(p,{mode:'hand',wa:p.wa??-70}); p=Object.assign({},q,{wL:1,wa:w.wa,wx:1}); } if(p.heman && view==='front'){ const q=hemanGrip(p); return { x:q.x, y:q.y-q.len }; } const b=p.y+p.crouch, st=p.stretch||0, hipY=22+b, L=p.lean||0;
  const rows=view==='side'?torsoRows(TORSO_SIDE,st):torsoRows(view==='back'?TORSO_BACK:TORSO_FRONT,st), top=hipY-rows.length+1, shY=top+1;
  const hx = view==='side' ? 16+L+p.armF[2]+1 : p.wL&&view==='front' ? 10+L+p.armL[0]+(p.wx?1:0) : 20+L+p.armR[0], hy = view==='side' ? shY+p.armF[3] : p.wL&&view==='front' ? shY+p.armL[1] : shY+p.armR[1];
  const a=(p.wa??-70)*Math.PI/180, len=Math.max(5,Math.round((p.wl??9)*1.25)); return { x:hx+Math.cos(a)*len, y:hy+Math.sin(a)*len }; }
// where his hand is in a drawing (sprite px, before mirroring; the hand is the 2×2 at x..x+1, y..y+1): the near hand
// side-on, his right hand otherwise (the screen's left from the front, its right from the back), as in 3D. held.js puts what he's holding there (render2d).
function handAt(anim,view,i){ if(!POSES[anim]) return null; if(POSES[anim].emote) view='front'; const p=poseOf(anim,view,i); if(!p) return null; const b=p.y+p.crouch, st=p.stretch||0, hipY=22+b, L=p.lean||0;
  const rows=view==='side'?torsoRows(TORSO_SIDE,st):torsoRows(view==='back'?TORSO_BACK:TORSO_FRONT,st), top=hipY-rows.length+1, shY=top+1;
  return view==='side' ? { x:16+L+p.armF[2]+1, y:shY+p.armF[3] } : view==='front' ? { x:10+L+p.armL[0], y:shY+p.armL[1] } : { x:20+L+p.armR[0], y:shY+p.armR[1] }; }

const A2={ swordTip, handAt, drawSword, POSES, FIDGETS, PROPS, PROP_PAL, getFrame, getFrameW, getFrameX, WEAR2D, faceFor, frameCount, durOf, poseOf, drawLyingPip, drawLyingPipH, drawClub, HEAD_FRONT, faceFront, blit, C };
Object.assign(A2,{ HEAD_SIDE, HEAD_BACK, faceSide, TORSO_FRONT, TORSO_SIDE, TORSO_BACK });   // (the bedroom cutscene builds its own poses from these: below)
window.Art2D=A2;
Object.assign(window,{ Grid, BODY, tline, comp, outline, toCanvas });
})();

/* ============ the bedroom cutscene (cutscene.js): Pip in bed, built from the same parts ============
   Art2D.bedPip(o) → { c, px, py }: a 40×40 drawing with his pelvis at (px, py). o:
     th     the body's angle in degrees: 0 lying with his head to the left, 90 sitting bolt upright (any in-between)
     view   the body seen from 'R' (side, facing right), 'F' (the front) or 'L' (side, facing left)
     head   the head's view, the same letters (the head stays upright, as on the pillow in the hay bed)
     face   a face name (faceSide / faceFront); eyes 'f'|'l'|'ul'|'half'|'blink': both eyes wide open and scared, looking that way
     brows  worried brows · mouth 'o' | 'flat' | 'smile' · hair 1: the tuft bounces up · hy: the head nudged down/up
     hand   [dx, dy] from the pelvis: where the near hand is (null: under the quilt) */
(function(){
"use strict";
const A=window.Art2D, Grid=window.Grid, BODY=window.BODY, C=A.C, blit=A.blit, comp=window.comp, outline=window.outline, toCanvas=window.toCanvas, tline=window.tline;
const PX=20, PY=26, N=40;
const cache=(window.Pip?.LRU ? new window.Pip.LRU("2d.bedPip", 400) : new Map());
const mirrorRows=(rows)=>rows.map(r=>[...r].reverse().join(''));
function head(view,face,o){ const g=new Grid(14,12), side=view!=='F', ox=side?1:2, oy=2;
  blit(g, side?A.HEAD_SIDE:A.HEAD_FRONT, ox, oy);
  // (a mouth given here replaces the face's own: its spot is wiped back to skin first, so the two never pile up)
  if(side){ A.faceSide(g,ox,oy,face); if(o.brows){ g.set(ox+7,oy+3,BODY.h); g.set(ox+8,oy+2,BODY.h); }
    if(o.mouth){ for(const x of [7,8,9]) g.set(ox+x,oy+6,BODY.S); g.set(ox+7,oy+7,BODY.S); g.set(ox+8,oy+7,BODY.S); g.set(ox+9,oy+7,BODY.s); }
    if(o.mouth==='wobble'){ g.set(ox+7,oy+7,BODY.M); g.set(ox+8,oy+6,BODY.M); g.set(ox+9,oy+7,BODY.M); }
    else if(o.mouth==='o'){ g.set(ox+9,oy+7,BODY.M); g.set(ox+9,oy+6,BODY.M); } else if(o.mouth==='flat'){ g.set(ox+8,oy+7,BODY.M); g.set(ox+9,oy+7,BODY.M); } else if(o.mouth==='smile'){ g.set(ox+8,oy+7,BODY.M); g.set(ox+9,oy+6,BODY.M); } }
  else { A.faceFront(g,ox,oy,face);
    if(o.mouth){ for(const x of [3,4,5,6]){ g.set(ox+x,oy+7,BODY.S); g.set(ox+x,oy+8,BODY.S); } }
    // eyes (scared, rolled over): both wide open, 3 wide × 2 tall, white with a one-pixel pupil - f ahead (the middle,
    // low) · l to the side (screen left) · ul up over his shoulder · half (the lid down a row) · blink; as the 3D rig's
    // "scared" eyes. (Drawn over the face's own eyes, which are wiped back to skin first.)
    if(o.eyes){ for(const x0 of [ox+1,ox+6]){ for(let x=x0;x<x0+3;x++){ g.set(x,oy+5,BODY.W); g.set(x,oy+6,BODY.W); }
        if(o.eyes==='blink'){ for(let x=x0;x<x0+3;x++){ g.set(x,oy+5,BODY.S); g.set(x,oy+6,BODY.E); } continue; }
        if(o.eyes==='half'){ for(let x=x0;x<x0+3;x++) g.set(x,oy+5,BODY.E); g.set(x0+1,oy+6,BODY.E); continue; }
        const [px,py]=o.eyes==='l'?[0,6]:o.eyes==='ul'?[0,5]:[1,6]; g.set(x0+px,oy+py,BODY.E); } }
    if(o.brows){ g.set(ox+3,oy+4,BODY.h); g.set(ox+6,oy+4,BODY.h); g.set(ox+2,oy+4,BODY.S); }
    if(o.mouth==='wobble'){ g.set(ox+3,oy+8,BODY.M); g.set(ox+4,oy+7,BODY.M); g.set(ox+5,oy+8,BODY.M); g.set(ox+6,oy+7,BODY.M); }
    else if(o.mouth==='o'){ g.set(ox+4,oy+8,BODY.M); g.set(ox+5,oy+8,BODY.M); g.set(ox+4,oy+7,BODY.s); } else if(o.mouth==='flat'){ g.set(ox+3,oy+8,BODY.M); g.set(ox+4,oy+8,BODY.M); g.set(ox+5,oy+8,BODY.M); } else if(o.mouth==='smile'){ g.set(ox+3,oy+7,BODY.M); g.set(ox+4,oy+8,BODY.M); g.set(ox+5,oy+8,BODY.M); g.set(ox+6,oy+7,BODY.M); } }
  if(o.hair){ for(const dx of [3,4,5]) g.set(ox+dx,oy-1,C('H')); g.set(ox+4,oy-2,C('H')); }
  if(view==='L'){ const m=new Grid(14,12); for(let y=0;y<12;y++) for(let x=0;x<14;x++) m.set(13-x,y,g.get(x,y)); return m; }
  return g; }
function bedPip(o){
  const key=JSON.stringify(o); let hit=cache.get(key); if(hit) return hit;
  const th=(o.th??0)*Math.PI/180, dx=-Math.cos(th), dy=-Math.sin(th), nx=-dy, ny=dx;   // along the body (toward the head) and across it
  const g=new Grid(N,N);
  // the body: the upright tunic drawing turned to the angle (nearest pixel), so every in-between is the same tunic
  const rows=o.view==='F'?A.TORSO_FRONT:o.view==='L'?mirrorRows(A.TORSO_SIDE):A.TORSO_SIDE, h=rows.length, w=rows[0].length;
  const b=new Grid(N,N);
  for(let y=0;y<N;y++) for(let x=0;x<N;x++){ const rx=x+0.5-PX, ry=y+0.5-PY, u=rx*dx+ry*dy, v=rx*nx+ry*ny;
    const sx=Math.floor(v+w/2), sy=Math.floor(h-u); if(sx<0||sy<0||sx>=w||sy>=h) continue; const ch=rows[sy][sx]; if(ch!=='.') b.set(x,y,C(ch)); }
  comp(g,b,false);
  // the near arm (to his lap, the quilt's edge, pushing up off the mattress)
  if(o.hand){ const a=new Grid(N,N), sx=PX+dx*6.2+(o.view==='L'?-1:o.view==='R'?1:2), sy=PY+dy*6.2+1, hx=PX+o.hand[0], hy=PY+o.hand[1];
    tline(a,sx,sy,hx,hy,C('T'),C('t')); a.set(Math.round(hx),Math.round(hy),BODY.S); a.set(Math.round(hx)+1,Math.round(hy),BODY.s); comp(g,a,true); }
  // the head, upright, at the top of the body
  const hd=head(o.head??o.view,o.face??'sleep',o), cx=PX+dx*12.2, cy=PY+dy*12.2+(o.hy??0), hx0=Math.round(cx-7), hy0=Math.round(cy-7);
  const hl=new Grid(N,N); for(let y=0;y<12;y++) for(let x=0;x<14;x++){ const c=hd.get(x,y); if(c) hl.set(hx0+x,hy0+y,c); }
  comp(g,hl,true);
  hit={ c:toCanvas(outline(g),false), px:PX, py:PY, head:{ x:cx, y:cy } };
  cache.set(key,hit); return hit; }
A.bedPip=bedPip;
})();
