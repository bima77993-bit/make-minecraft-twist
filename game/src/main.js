import * as THREE from 'three';

/* ================= Config ================= */
// The flip plane sits halfway down the gap between the two islands.
// The flip is a PORTAL: when the player crosses the plane, they are moved to the
// mirrored position on the far side of the destination island with their vertical
// speed reversed, then "fall up" and land feet-first. A naive gravity reversal
// cannot work: the player's 1.8-block body would hit the solid upper face of the
// lower island before their feet reached its underside, and they would bounce in
// the gap forever. The 180-degree camera roll hides the jump.
const FLIP_Y = -6.5;                 // horizontal flip plane, mid-gap
const SURF_TOP = 1, SURF_BOT = -14;  // landing surfaces of the two islands
const PORTAL_TOP = SURF_TOP + (SURF_TOP - FLIP_Y);   // 8.5  (mirror of the top surface across the flip plane)
const PORTAL_BOT = SURF_BOT - (FLIP_Y - SURF_BOT);   // -21.5 (mirror of the bottom surface)
const SPAWN = { x: 0, y: 1, z: 6 };  // player's feet on the upper island (y=1)
const BEACON = { x: 6, y: 1, z: -5 };
const GOAL_CRYSTALS = 6;
const GRAVITY = 22, JUMP = 8.5, SPEED = 5.4;

/* Blocks: 1 grass 2 dirt 3 stone 4 wood 5 leaves 6 sand 7 crystal 8 cloud */
const BLOCKS = [
  null,
  { name: 'Grass',       color: '#5fae3f' },
  { name: 'Dirt',        color: '#8a5f3c' },
  { name: 'Stone',       color: '#8d8d94' },
  { name: 'Wood',        color: '#7a5230' },
  { name: 'Leaves',      color: '#2f7d32' },
  { name: 'Sand',        color: '#e0cd8a' },
  { name: 'Sky Crystal', color: '#b678ff' },
  { name: 'Cloud',       color: '#ffffff' },
];

/* ================= Utils ================= */
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
const rng = mulberry32(20261128);
const key = (x,y,z)=>x+','+y+','+z;
const $ = id=>document.getElementById(id);

/* ================= Simple sounds (WebAudio, optional) ================= */
let AC=null;
function tone(f0,f1,dur,type='sine',vol=0.15){
  try{
    AC = AC || new (window.AudioContext||window.webkitAudioContext)();
    if(AC.state==='suspended') AC.resume();
    const o=AC.createOscillator(), g=AC.createGain();
    o.type=type; o.frequency.setValueAtTime(f0,AC.currentTime);
    o.frequency.exponentialRampToValueAtTime(Math.max(1,f1),AC.currentTime+dur);
    g.gain.setValueAtTime(vol,AC.currentTime); g.gain.exponentialRampToValueAtTime(0.001,AC.currentTime+dur);
    o.connect(g).connect(AC.destination); o.start(); o.stop(AC.currentTime+dur);
  }catch(e){/* sound is optional */}
}
const sfx = {
  break: ()=>tone(170,70,0.12,'square',0.10),
  place: ()=>tone(240,140,0.09,'triangle',0.14),
  crystal: ()=>{tone(880,880,0.12,'sine',0.14); setTimeout(()=>tone(1320,1320,0.18,'sine',0.14),90);},
  flip: ()=>tone(280,920,0.45,'sine',0.16),
  hurt: ()=>tone(220,60,0.35,'sawtooth',0.16),
  win: ()=>{[523,659,784,1047].forEach((f,i)=>setTimeout(()=>tone(f,f,0.25,'triangle',0.16),i*130));},
  deny: ()=>tone(140,90,0.15,'square',0.12),
};

/* ================= Procedural textures (canvas atlas) ================= */
// Tile order: 0 grass_top, 1 grass_side, 2 dirt, 3 stone, 4 wood_side, 5 wood_top, 6 leaves, 7 sand, 8 cloud
const TILE = 32, TILES = 9;
function makeAtlas(){
  const cv=document.createElement('canvas'); cv.width=TILE*TILES; cv.height=TILE;
  const g=cv.getContext('2d'); const R=mulberry32(7);
  function tile(i, fn){ g.save(); g.translate(i*TILE,0); g.beginPath(); g.rect(0,0,TILE,TILE); g.clip(); fn(); g.restore(); }
  function speckle(base, spots, n=260){ g.fillStyle=base; g.fillRect(0,0,TILE,TILE);
    for(let i=0;i<n;i++){ g.fillStyle=spots[Math.floor(R()*spots.length)]; g.globalAlpha=0.25+R()*0.5; g.fillRect(Math.floor(R()*TILE),Math.floor(R()*TILE),2,2);} g.globalAlpha=1; }
  tile(0,()=>speckle('#5fae3f',['#4c9432','#74c452','#3d7d29','#8fd35f']));
  tile(1,()=>{ speckle('#8a5f3c',['#75502f','#9c6f47','#6b4a2c']);
    g.fillStyle='#5fae3f'; g.fillRect(0,0,TILE,9);
    for(let i=0;i<40;i++){ g.fillStyle=['#4c9432','#74c452'][i%2]; g.fillRect(Math.floor(R()*TILE),9+Math.floor(R()*5),2,2);} });
  tile(2,()=>speckle('#8a5f3c',['#75502f','#9c6f47','#6b4a2c','#a37a52']));
  tile(3,()=>speckle('#8d8d94',['#7a7a81','#9d9da4','#6e6e75','#ababB2'.toLowerCase()]));
  tile(4,()=>{ speckle('#7a5230',['#654321','#8a6238','#5d3d22']);
    g.fillStyle='rgba(0,0,0,.35)'; for(let x=4;x<TILE;x+=8) g.fillRect(x,0,2,TILE); });
  tile(5,()=>{ speckle('#a9804e',['#8a6a3e','#c49a62']);
    g.strokeStyle='#6b4a2c'; g.lineWidth=2;
    for(let r=4;r<15;r+=4){ g.beginPath(); g.arc(16,16,r,0,Math.PI*2); g.stroke(); } });
  tile(6,()=>speckle('#2f7d32',['#256b28','#3f9c44','#1d5c20','#57ab5a'],420));
  tile(7,()=>speckle('#e0cd8a',['#d2bd76','#efe0a8','#c9b273']));
  tile(8,()=>speckle('#ffffff',['#eef4ff','#dfe9f7','#ffffff'],150));
  const tex=new THREE.CanvasTexture(cv);
  tex.colorSpace=THREE.SRGBColorSpace; tex.magFilter=THREE.NearestFilter; tex.minFilter=THREE.NearestFilter;
  tex.generateMipmaps=false;
  return tex;
}
const atlas = makeAtlas();
function tileFor(type, faceDir){ // faceDir: 0=+x,1=-x,2=+y,3=-y,4=+z,5=-z
  switch(type){
    case 1: return (faceDir===2||faceDir===3)?0:1;           // grass: green on top/bottom
    case 4: return (faceDir===2||faceDir===3)?5:4;           // wood: rings on the ends
    case 2: return 2; case 3: return 3; case 5: return 6;
    case 6: return 7; case 8: return 8; default: return 3;
  }
}

/* ================= Voxel world ================= */
const world = new Map();          // key -> block type
const naturalCrystal = new Set(); // keys of natural crystals (only these count when mined)
function setB(x,y,z,t){ if(t===0) world.delete(key(x,y,z)); else world.set(key(x,y,z),t); }
function getB(x,y,z){ return world.get(key(x,y,z))||0; }
function isSolid(x,y,z){ return getB(x,y,z)!==0; }
function ellipse(cx,cz,rx,rz,x,z){ const dx=(x-cx)/rx, dz=(z-cz)/rz; return dx*dx+dz*dz; }

function genWorld(){
  world.clear(); naturalCrystal.clear();
  // --- UPPER island: grass surface at y=1 (grass block at y=0), tapering downward ---
  for(let x=-12;x<=12;x++) for(let z=-12;z<=12;z++){
    const e=ellipse(0,0,11,10,x,z); if(e>1.15) continue;
    const wob = 0.12*Math.sin(x*1.7+z*0.9)+0.08*Math.cos(x*0.6-z*1.3);
    if(e+wob>1) continue;
    setB(x,0,z,1); setB(x,-1,z,2); setB(x,-2,z,2);
    for(let y=-3;y>=-5;y--){
      const shrink = 1 - 0.16*(-3-y+1);            // narrower the deeper it goes
      if(ellipse(0,0,11*shrink,10*shrink,x,z)<=1) setB(x,y,z,3);
    }
  }
  // sand patch on the upper edge
  [[-7,5],[-6,5],[-7,6],[8,6],[9,5]].forEach(([x,z])=>{ if(getB(x,0,z)===1) setB(x,0,z,6); });
  // trees (wood + leaves)
  const trees=[[-4,-4],[3,4],[-8,-2]];
  for(const [tx,tz] of trees){
    if(getB(tx,0,tz)!==1) continue;
    for(let y=1;y<=3;y++) setB(tx,y,tz,4);
    for(let dx=-2;dx<=2;dx++) for(let dz=-2;dz<=2;dz++) for(let dy=0;dy<=1;dy++){
      if(Math.abs(dx)===2&&Math.abs(dz)===2&&dy===1) continue;
      if(dx*dx+dz*dz>5&&dy===1) continue;
      const bx=tx+dx, by=4+dy, bz=tz+dz;
      if(getB(bx,by,bz)===0) setB(bx,by,bz,5);
    }
    setB(tx,6,tz,5);
  }
  // --- LOWER island (upside down): grass on its underside at y=-14, tapering upward ---
  for(let x=-12;x<=12;x++) for(let z=-12;z<=12;z++){
    const e=ellipse(0,0,11,10,x,z); if(e>1.15) continue;
    const wob = 0.12*Math.sin(x*1.7+z*0.9)+0.08*Math.cos(x*0.6-z*1.3); // SAME as the upper island: identical footprint
    if(e+wob>1) continue;
    setB(x,-14,z,1); setB(x,-13,z,2); setB(x,-12,z,2);
    for(let y=-11;y<=-9;y++){
      const shrink = 1 - 0.16*(y+11+1);           // narrower the higher it goes
      if(ellipse(0,0,11*shrink,10*shrink,x,z)<=1) setB(x,y,z,3);
    }
  }
  // Sky Crystals: 4 exposed on the underside surface (replacing grass), 4 buried in stone
  const exposed=[[-3,-14,2],[4,-14,-3],[1,-14,6],[-6,-14,-5]];
  const buried=[[-2,-11,3],[5,-11,1],[0,-12,-6],[-5,-11,-2]];
  for(const [x,y,z] of [...exposed,...buried]){
    if(getB(x,y,z)!==0){ setB(x,y,z,7); naturalCrystal.add(key(x,y,z)); }
  }
}

/* ================= World mesh (face culling, one mesh + instanced crystals) ================= */
const FACES=[ // voxel face table (webglfundamentals): corners counter-clockwise from outside
  {dir:[-1,0,0], corners:[[0,1,0],[0,0,0],[0,1,1],[0,0,1]]},
  {dir:[ 1,0,0], corners:[[1,1,1],[1,0,1],[1,1,0],[1,0,0]]},
  {dir:[0,-1,0], corners:[[1,0,1],[0,0,1],[1,0,0],[0,0,0]]},
  {dir:[0, 1,0], corners:[[0,1,1],[1,1,1],[0,1,0],[1,1,0]]},
  {dir:[0,0,-1], corners:[[1,0,0],[0,0,0],[1,1,0],[0,1,0]]},
  {dir:[0,0, 1], corners:[[0,0,1],[1,0,1],[0,1,1],[1,1,1]]},
];
const FACE_UV=[[0,1],[0,0],[1,1],[1,0]];
let worldMesh=null, crystalMesh=null;

function rebuildWorld(){
  const pos=[],nor=[],uv=[],idx=[];
  const crystals=[];
  for(const [k,t] of world){
    const [x,y,z]=k.split(',').map(Number);
    if(t===7){ crystals.push([x,y,z]); continue; }   // crystals render separately (emissive)
    for(let f=0;f<6;f++){
      const d=FACES[f].dir, nx=x+d[0], ny=y+d[1], nz=z+d[2];
      if(isSolid(nx,ny,nz)) continue;                 // hidden face
      const ndx=pos.length/3;
      const tile=tileFor(t,f), u0=tile/TILES, u1=(tile+1)/TILES;
      for(let i=0;i<4;i++){
        const c=FACES[f].corners[i];
        pos.push(x+c[0], y+c[1], z+c[2]);
        nor.push(d[0],d[1],d[2]);
        uv.push(u0+FACE_UV[i][0]*(u1-u0), FACE_UV[i][1]);
      }
      idx.push(ndx,ndx+1,ndx+2, ndx+2,ndx+1,ndx+3);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(idx);
  if(worldMesh){ scene.remove(worldMesh); worldMesh.geometry.dispose(); }
  worldMesh=new THREE.Mesh(geo, worldMat);
  worldMesh.castShadow=true; worldMesh.receiveShadow=true;
  scene.add(worldMesh);
  // crystals: instanced emissive purple/teal boxes
  if(crystalMesh){ scene.remove(crystalMesh); crystalMesh.dispose(); }
  const cg=new THREE.BoxGeometry(1,1,1);
  crystalMesh=new THREE.InstancedMesh(cg, crystalMat, Math.max(1,crystals.length));
  const m=new THREE.Matrix4();
  crystals.forEach(([x,y,z],i)=>{ m.makeTranslation(x+0.5,y+0.5,z+0.5); crystalMesh.setMatrixAt(i,m); });
  crystalMesh.count=crystals.length; crystalMesh.instanceMatrix.needsUpdate=true;
  scene.add(crystalMesh);
}

/* ================= Scene ================= */
const canvas=$('c');
const renderer=new THREE.WebGLRenderer({canvas, antialias:true});
renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.5));
renderer.setSize(window.innerWidth,window.innerHeight);
renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.05;

const scene=new THREE.Scene();
scene.background=new THREE.Color(0x87ceeb);
scene.fog=new THREE.Fog(0x9fd4ef, 55, 140);

const camera=new THREE.PerspectiveCamera(72, window.innerWidth/window.innerHeight, 0.1, 300);
camera.position.set(SPAWN.x, SPAWN.y+1.62, SPAWN.z);

scene.add(new THREE.HemisphereLight(0xbfd9ff, 0x9a7f58, 1.15));
const sun=new THREE.DirectionalLight(0xfff2d9, 2.6);
sun.position.set(30,45,20); sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048);
Object.assign(sun.shadow.camera,{left:-28,right:28,top:28,bottom:-28,near:1,far:120});
sun.shadow.bias=-0.0005;
scene.add(sun); scene.add(sun.target);
// Underlight: a soft cool light from below so the underside of the lower island
// reads clearly instead of going near-black (the sun only lights it from above).
const underglow=new THREE.DirectionalLight(0x9fd8ff, 0.85);
underglow.position.set(-12,-40,8);
scene.add(underglow); scene.add(underglow.target);

const worldMat=new THREE.MeshLambertMaterial({map:atlas});
const crystalMat=new THREE.MeshStandardMaterial({color:0x9b5cff, emissive:0x7a2cff, emissiveIntensity:1.4, roughness:0.25, metalness:0.1});

// Decorative drifting clouds (InstancedMesh, not blocks)
const cloudMesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),
  new THREE.MeshLambertMaterial({color:0xffffff, transparent:true, opacity:0.85}), 14);
const clouds=[];
for(let i=0;i<14;i++) clouds.push({x:(rng()-0.5)*90, y: 8+rng()*14, z:(rng()-0.5)*90, s:3+rng()*6, v:0.4+rng()*0.7});
scene.add(cloudMesh);
function updateClouds(dt){
  const m=new THREE.Matrix4(), q=new THREE.Quaternion(), sc=new THREE.Vector3();
  clouds.forEach((c,i)=>{
    c.x+=c.v*dt; if(c.x>55) c.x=-55;
    sc.set(c.s, c.s*0.32, c.s*0.7);
    m.compose(new THREE.Vector3(c.x,c.y,c.z), q, sc);
    cloudMesh.setMatrixAt(i,m);
  });
  cloudMesh.instanceMatrix.needsUpdate=true;
}

// Sky Beacon on the upper island
const beacon=new THREE.Group();
{
  const base=new THREE.Mesh(new THREE.CylinderGeometry(0.9,1.1,0.5,8), new THREE.MeshLambertMaterial({color:0x777777}));
  base.position.y=0.25; base.castShadow=true; beacon.add(base);
  const pillar=new THREE.Mesh(new THREE.CylinderGeometry(0.32,0.42,2.4,10),
    new THREE.MeshStandardMaterial({color:0x22d3ee, emissive:0x06b6d4, emissiveIntensity:1.6}));
  pillar.position.y=1.7; pillar.castShadow=true; beacon.add(pillar);
  const gem=new THREE.Mesh(new THREE.OctahedronGeometry(0.55),
    new THREE.MeshStandardMaterial({color:0xa5f3fc, emissive:0x22d3ee, emissiveIntensity:2.2}));
  gem.position.y=3.4; gem.name='beaconGem'; beacon.add(gem);
  const light=new THREE.PointLight(0x22d3ee, 12, 18, 1.6); light.position.y=3; beacon.add(light);
  beacon.position.set(BEACON.x, BEACON.y, BEACON.z);
  scene.add(beacon);
}
genWorld();
rebuildWorld();

window.addEventListener('resize',()=>{
  camera.aspect=window.innerWidth/window.innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth,window.innerHeight);
});
Object.assign(window,{renderer,scene,THREE,camera});


/* ================= Player & game state ================= */
const player = {
  pos: new THREE.Vector3(SPAWN.x, SPAWN.y, SPAWN.z), // feet position
  vel: new THREE.Vector3(),
  onGround: false,
  pitch: 0,            // accumulated pitch (clamped); yaw is unbounded via quaternion
  roll: 0,             // current camera roll angle (0..PI)
  rollTarget: 0,       // 0 = upright, 1 = upside down
};
const game = {
  mode: 'title',       // title | playing | win | over
  gravitySign: 1,      // 1 = gravity pulls down (upper island), -1 = pulls up (lower island)
  crystals: 0,
  lives: 3,
  transit: false,
  selected: 1,
  time: 0,
};
const gravY = ()=> game.gravitySign>0 ? -1 : 1;   // direction gravity pulls along Y
const upY   = ()=> -gravY();                      // the player's "up" direction
const keys = {};

/* ================= HUD ================= */
const hotbarEl=$('hotbar');
BLOCKS.forEach((b,i)=>{
  if(!b) return;
  const s=document.createElement('div'); s.className='slot'; s.id='slot'+i;
  s.innerHTML=`<div class="sw" style="background:${b.color}"></div>${i} ${b.name}`;
  hotbarEl.appendChild(s);
});
let toastTimer=null;
function toast(msg, ms=2200){
  const t=$('toast'); t.textContent=msg; t.style.opacity=1;
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>t.style.opacity=0, ms);
}
function updateHUD(){
  $('crys').textContent=game.crystals;
  $('hearts').textContent='♥'.repeat(Math.max(0,game.lives))+'♡'.repeat(Math.max(0,3-game.lives));
  const g=$('grav');
  if(game.gravitySign>0){ g.textContent='GRAVITY: DOWN ↓'; g.className='down'; }
  else { g.textContent='GRAVITY: UP ↑'; g.className='up'; }
  $('selName').textContent=BLOCKS[game.selected].name;
  BLOCKS.forEach((b,i)=>{ if(!b) return; $('slot'+i).classList.toggle('sel', i===game.selected); });
}

/* ================= Physics: AABB vs voxels, axis-separated ================= */
const HALF=0.3, HEIGHT=1.8;
function aabb(){
  const p=player.pos, u=upY();
  return u>0
    ? {minX:p.x-HALF, maxX:p.x+HALF, minY:p.y, maxY:p.y+HEIGHT, minZ:p.z-HALF, maxZ:p.z+HALF}
    : {minX:p.x-HALF, maxX:p.x+HALF, minY:p.y-HEIGHT, maxY:p.y, minZ:p.z-HALF, maxZ:p.z+HALF};
}
function collideAll(a){
  const out=[];
  const x0=Math.floor(a.minX), x1=Math.floor(a.maxX-1e-6);
  const y0=Math.floor(a.minY), y1=Math.floor(a.maxY-1e-6);
  const z0=Math.floor(a.minZ), z1=Math.floor(a.maxZ-1e-6);
  for(let x=x0;x<=x1;x++) for(let y=y0;y<=y1;y++) for(let z=z0;z<=z1;z++)
    if(isSolid(x,y,z)) out.push({x,y,z});
  return out;
}
function moveAxis(axis, delta){
  if(delta===0) return;
  player.pos[axis]+=delta;
  const hits=collideAll(aabb());
  if(!hits.length) return;
  if(axis==='x'){
    player.pos.x = delta>0
      ? Math.min(...hits.map(h=>h.x))-HALF-0.001
      : Math.max(...hits.map(h=>h.x))+1+HALF+0.001;
    player.vel.x=0;
  }
  if(axis==='z'){
    player.pos.z = delta>0
      ? Math.min(...hits.map(h=>h.z))-HALF-0.001
      : Math.max(...hits.map(h=>h.z))+1+HALF+0.001;
    player.vel.z=0;
  }
  if(axis==='y'){
    const g=gravY();
    if(Math.sign(delta)===g){ // moving with gravity -> land
      player.pos.y = g<0 ? Math.max(...hits.map(h=>h.y))+1+0.001 : Math.min(...hits.map(h=>h.y))-0.001;
      player.onGround=true;
    } else { // bumped the ceiling (from the player's side)
      player.pos.y = g<0 ? Math.min(...hits.map(h=>h.y))-HEIGHT-0.001 : Math.max(...hits.map(h=>h.y))+1+HEIGHT+0.001;
    }
    player.vel.y=0;
  }
}
function columnHasIsland(x,z,yMin,yMax){ // is there an island block in column (x,z) across y?
  const bx=Math.floor(x), bz=Math.floor(z);
  for(let y=yMin;y<=yMax;y++) if(isSolid(bx,y,bz)) return true;
  return false;
}
function columnHasIslandNear(x,z,yMin,yMax){
  // forgiving flip zone: the destination island may sit up to 4 blocks from the player's column
  for(let dx=-4;dx<=4;dx++) for(let dz=-4;dz<=4;dz++)
    if(columnHasIsland(x+dx,z+dz,yMin,yMax)) return true;
  return false;
}
function doFlip(toSign){
  game.gravitySign=toSign; player.rollTarget=toSign>0?0:1;
  game.transit=true;                 // in transit between islands: leash active
  player.vel.x=0; player.vel.z=0;    // drop horizontal momentum (no overshoot)
  toast(toSign>0?'⬇ GRAVITY FLIPPED — back to the upper island!':'⬆ GRAVITY FLIPPED — you are falling UP!');
  sfx.flip();
}
// The flip plane is a PORTAL: a player falling from above CANNOT land on the underside
// of the lower island by falling straight through (their 1.8-block body would hit the
// solid upper face of that island). On crossing the plane, the player is moved to the
// mirrored position on the far side of the destination island with vertical speed
// reversed: they then "fall up" and land feet-first.
// (The 180-degree camera roll hides the jump; the gap has no landmarks, so it is not felt.)
function checkFlip(prevY){
  const p=player.pos;
  if(game.gravitySign>0 && p.y<FLIP_Y){
    if(!columnHasIslandNear(p.x,p.z,-14,-9)) return;   // missed the island -> falls to the void
    const crossed = prevY>FLIP_Y;
    doFlip(-1);
    if(crossed){ p.y=PORTAL_BOT; player.vel.y=Math.abs(player.vel.y); }
  } else if(game.gravitySign<0 && p.y>FLIP_Y){
    if(!columnHasIslandNear(p.x,p.z,-5,0)) return;
    const crossed = prevY<FLIP_Y;
    doFlip(1);
    if(crossed){ p.y=PORTAL_TOP; player.vel.y=-Math.abs(player.vel.y); }
  }
}
function leashTransit(){
  // during transit, the player must not drift out of the destination island's column
  const e=ellipse(0,0,11,10,player.pos.x,player.pos.z);
  if(e>1.05){ const sc=Math.sqrt(1.05/e); player.pos.x*=sc; player.pos.z*=sc; }
}
function respawn(reason){
  game.lives--;
  sfx.hurt();
  if(game.lives<=0){ endGame(false, 'You fell into the void 3 times.'); return; }
  toast(`💔 ${reason} — lives left: ${game.lives}`);
  player.pos.set(SPAWN.x,SPAWN.y,SPAWN.z); player.vel.set(0,0,0);
  game.gravitySign=1; player.rollTarget=0; player.roll=0; game.transit=false;
  camera.quaternion.identity(); player.pitch=0;
}
function checkVoid(){
  const p=player.pos;
  if(p.y>28||p.y<-38||Math.abs(p.x)>32||Math.abs(p.z)>32) respawn('Fell into the void!');
}

/* ================= Voxel raycast (DDA) for mining / placing ================= */
function raycastVoxel(origin, dir, maxDist){
  let x=Math.floor(origin.x), y=Math.floor(origin.y), z=Math.floor(origin.z);
  const stepX=Math.sign(dir.x)||1, stepY=Math.sign(dir.y)||1, stepZ=Math.sign(dir.z)||1;
  const tDX=Math.abs(1/(dir.x||1e-9)), tDY=Math.abs(1/(dir.y||1e-9)), tDZ=Math.abs(1/(dir.z||1e-9));
  let tMX=(stepX>0? x+1-origin.x : origin.x-x)*tDX;
  let tMY=(stepY>0? y+1-origin.y : origin.y-y)*tDY;
  let tMZ=(stepZ>0? z+1-origin.z : origin.z-z)*tDZ;
  let nx=0, ny=0, nz=0, t=0;
  for(let i=0;i<128;i++){
    if(tMX<tMY&&tMX<tMZ){ x+=stepX; t=tMX; tMX+=tDX; nx=-stepX; ny=0; nz=0; }
    else if(tMY<tMZ){ y+=stepY; t=tMY; tMY+=tDY; nx=0; ny=-stepY; nz=0; }
    else { z+=stepZ; t=tMZ; tMZ+=tDZ; nx=0; ny=0; nz=-stepZ; }
    if(t>maxDist) return null;
    if(isSolid(x,y,z)) return {x,y,z,nx,ny,nz,dist:t};
  }
  return null;
}
function eyePos(){
  const u=Math.cos(player.roll); // +1 upright, -1 upside down (0 mid-flip)
  return new THREE.Vector3(player.pos.x, player.pos.y+u*1.62, player.pos.z);
}
function breakBlock(){
  if(game.mode!=='playing') return;
  const dir=new THREE.Vector3(); camera.getWorldDirection(dir);
  const hit=raycastVoxel(eyePos(), dir, 6);
  if(!hit) return;
  const k=key(hit.x,hit.y,hit.z), wasCrystal=naturalCrystal.has(k);
  setB(hit.x,hit.y,hit.z,0);
  if(wasCrystal){
    naturalCrystal.delete(k); game.crystals++; sfx.crystal();
    toast(`◆ Sky Crystal! ${game.crystals}/6 — carry it to the Beacon!`);
  } else sfx.break();
  rebuildWorld(); updateHUD();
}
function placeBlock(){
  if(game.mode!=='playing') return;
  const dir=new THREE.Vector3(); camera.getWorldDirection(dir);
  const hit=raycastVoxel(eyePos(), dir, 6);
  if(!hit) return;
  const x=hit.x+hit.nx, y=hit.y+hit.ny, z=hit.z+hit.nz;
  if(isSolid(x,y,z)) return;
  if(Math.abs(x)>24||Math.abs(z)>24||y>12||y<-20) return;
  // never place a block inside the player's own body
  const a=aabb();
  if(x+1>a.minX&&x<a.maxX&&y+1>a.minY&&y<a.maxY&&z+1>a.minZ&&z<a.maxZ) return;
  setB(x,y,z,game.selected); sfx.place();
  rebuildWorld(); updateHUD();
}
function useBeacon(){
  if(game.mode!=='playing') return;
  const d=player.pos.distanceTo(new THREE.Vector3(BEACON.x, BEACON.y+1, BEACON.z));
  if(d>4.5){ toast('Too far from the Sky Beacon.'); sfx.deny(); return; }
  if(game.crystals>=GOAL_CRYSTALS){ endGame(true); }
  else { toast(`The Beacon needs ${GOAL_CRYSTALS-game.crystals} more crystals! (${game.crystals}/6)`); sfx.deny(); }
}

/* ================= Game flow ================= */
function lockPointer(){ try{ const _p=canvas.requestPointerLock(); if(_p&&_p.catch) _p.catch(()=>{}); }catch(e){} }
function startGame(){
  game.mode='playing'; game.time=0;
  $('title').style.display='none'; $('end').style.display='none'; $('hud').style.display='block';
  $('paused').style.display='none';
  lockPointer();
  updateHUD();
}
function resetGame(){
  genWorld(); rebuildWorld();
  player.pos.set(SPAWN.x,SPAWN.y,SPAWN.z); player.vel.set(0,0,0);
  player.pitch=0; player.roll=0; player.rollTarget=0; camera.quaternion.identity();
  game.gravitySign=1; game.crystals=0; game.lives=3; game.selected=1; game.mode='playing'; game.transit=false;
  $('end').style.display='none'; $('hud').style.display='block';
  lockPointer();
  updateHUD();
}
function endGame(won, reason=''){
  game.mode = won?'win':'over';
  document.exitPointerLock&&document.exitPointerLock();
  // hide any leftover toast so the end screen reads clean (e.g. a "needs more crystals" note)
  const toastEl=$('toast'); toastEl.style.opacity=0; if(toastTimer) clearTimeout(toastTimer);
  $('endTitle').textContent = won ? '🏆 YOU WIN!' : '💀 GAME OVER';
  $('endTitle').style.color = won ? '#ffd75e' : '#ff5d73';
  $('endText').textContent = won
    ? `You carried ${GOAL_CRYSTALS} Sky Crystals to the Beacon and lit the sky! Lives left: ${game.lives}.`
    : (reason||'You ran out of lives.')+` Crystals collected: ${game.crystals}/6.`;
  $('end').style.display='flex';
  if(won) sfx.win(); else sfx.hurt();
}
$('playBtn').addEventListener('click', startGame);
$('endBtn').addEventListener('click', resetGame);

/* ================= Input ================= */
const SENS=0.0023;
function applyLook(dx,dy){
  const newPitch=THREE.MathUtils.clamp(player.pitch - dy*SENS, -1.55, 1.55);
  const dPitch=newPitch-player.pitch, dYaw=-dx*SENS;
  player.pitch=newPitch;
  // local rotation: yaw around the local Y axis, pitch around local X (correct in both gravities)
  const dq=new THREE.Quaternion().setFromEuler(new THREE.Euler(dPitch, dYaw, 0, 'YXZ'));
  camera.quaternion.multiply(dq);
}
document.addEventListener('mousemove',e=>{
  if(game.mode!=='playing') return;
  if(document.pointerLockElement===canvas) applyLook(e.movementX, e.movementY);
  else if(e.buttons&1) applyLook(e.movementX, e.movementY); // drag-to-look without lock
});
document.addEventListener('mousedown',e=>{
  if(game.mode!=='playing'||e.target!==canvas) return;
  if(document.pointerLockElement!==canvas){ lockPointer(); }
});
canvas.addEventListener('mousedown',e=>{
  if(game.mode!=='playing') return;
  if(e.button===0) breakBlock();
  if(e.button===2) placeBlock();
});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
document.addEventListener('pointerlockchange',()=>{
  const locked=document.pointerLockElement===canvas;
  $('paused').style.display = (!locked && game.mode==='playing') ? 'flex' : 'none';
});
$('paused').addEventListener('click',()=>{ lockPointer(); });
window.addEventListener('keydown',e=>{
  if(e.code==='Space') e.preventDefault();
  keys[e.code]=true;
  if(game.mode==='playing'){
    if(e.code.startsWith('Digit')){
      const n=+e.code.slice(5); if(n>=1&&n<=8){ game.selected=n; updateHUD(); }
    }
    if(e.code==='KeyE') useBeacon();
  }
  if((game.mode==='win'||game.mode==='over')&&e.code==='KeyR') resetGame();
});
window.addEventListener('keyup',e=>{ keys[e.code]=false; });

/* ================= Update & loop ================= */
const _fwd=new THREE.Vector3(), _right=new THREE.Vector3(), _wish=new THREE.Vector3();
function update(dt){
  game.time+=dt;
  if(game.mode==='playing'){
    // movement direction: camera forward projected onto the XZ plane, right relative to the player's up
    camera.getWorldDirection(_fwd); _fwd.y=0;
    if(_fwd.lengthSq()<1e-6) _fwd.set(0,0,-1); else _fwd.normalize();
    _right.crossVectors(_fwd, new THREE.Vector3(0,upY(),0)).normalize();
    _wish.set(0,0,0);
    if(keys['KeyW']) _wish.add(_fwd);
    if(keys['KeyS']) _wish.sub(_fwd);
    if(keys['KeyD']) _wish.add(_right);
    if(keys['KeyA']) _wish.sub(_right);
    if(_wish.lengthSq()>0) _wish.normalize();
    // arrow keys = look (fallback without pointer lock)
    if(keys['ArrowLeft']) applyLook(-3.2,0);
    if(keys['ArrowRight']) applyLook(3.2,0);
    if(keys['ArrowUp']) applyLook(0,-2.2);
    if(keys['ArrowDown']) applyLook(0,2.2);
    const rate=player.onGround?14:4, spd=player.onGround?SPEED:1.2; // in the air: weak control (anti-drift)
    player.vel.x+=( _wish.x*spd-player.vel.x)*Math.min(1,rate*dt);
    player.vel.z+=( _wish.z*spd-player.vel.z)*Math.min(1,rate*dt);
    player.vel.y+=gravY()*GRAVITY*dt;
    player.vel.y=THREE.MathUtils.clamp(player.vel.y,-30,30);
    if(keys['Space']&&player.onGround){ player.vel.y=upY()*JUMP; player.onGround=false; }
    player.onGround=false;
    const prevY=player.pos.y;
    moveAxis('x', player.vel.x*dt);
    moveAxis('z', player.vel.z*dt);
    moveAxis('y', player.vel.y*dt);
    if(player.onGround) game.transit=false;
    else if(game.transit) leashTransit();
    checkFlip(prevY);
    checkVoid();
    // animate the camera roll toward its target (smooth, ~0.6 s)
    const target=player.rollTarget*Math.PI;
    const prev=player.roll;
    player.roll+=(target-player.roll)*Math.min(1,dt*4.5);
    if(Math.abs(target-player.roll)<0.002) player.roll=target;
    const dRoll=player.roll-prev;
    if(dRoll!==0){
      const dq=new THREE.Quaternion().setFromEuler(new THREE.Euler(0,0,dRoll));
      camera.quaternion.multiply(dq);
    }
  }
  // world animation (keeps going, even on the title screen)
  updateClouds(dt);
  const gem=beacon.getObjectByName('beaconGem');
  if(gem){ gem.rotation.y+=dt*1.5; gem.position.y=3.4+Math.sin(game.time*2)*0.15; }
  crystalMat.emissiveIntensity=1.2+Math.sin(game.time*3)*0.5;
  // the camera follows the player
  const eye=eyePos();
  camera.position.copy(eye);
  updateHUD();
}
const timer=new THREE.Timer(); timer.connect(document);
renderer.setAnimationLoop(()=>{
  timer.update();
  const dt=Math.min(Math.max(timer.getDelta(),0),0.05);
  update(dt);
  renderer.render(scene,camera);
});

/* ================= Hooks for automated testing ================= */
window.render_game_to_text=function(){
  return JSON.stringify({
    mode: game.mode,
    player:{x:+player.pos.x.toFixed(2), y:+player.pos.y.toFixed(2), z:+player.pos.z.toFixed(2),
            vx:+player.vel.x.toFixed(2), vy:+player.vel.y.toFixed(2), vz:+player.vel.z.toFixed(2),
            pitch:+player.pitch.toFixed(2), roll:+player.roll.toFixed(2), onGround:player.onGround},
    gravity: game.gravitySign>0?'DOWN':'UP',
    crystals: game.crystals, lives: game.lives, selected: BLOCKS[game.selected].name,
    blocks: world.size, naturalCrystalsLeft: naturalCrystal.size,
    drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
  });
};
window.advanceTime=function(ms){
  const steps=Math.max(1,Math.round(ms/(1000/60)));
  for(let i=0;i<steps;i++) update(1/60);
  renderer.render(scene,camera);
};
window.__game={
  game, player, keys, BLOCKS,
  start:startGame, reset:resetGame, breakBlock, placeBlock, useBeacon,
  teleport(x,y,z){ player.pos.set(x,y,z); player.vel.set(0,0,0); },
  look(dx,dy){ applyLook(dx,dy); },
  setYawPitch(yaw,pitch){ camera.quaternion.identity(); player.pitch=0; applyLook(-yaw/SENS, -(pitch-player.pitch)/SENS); },
  giveCrystals(n){ game.crystals=n; updateHUD(); },
  setLives(n){ game.lives=n; updateHUD(); },
  raycastAt(){ const d=new THREE.Vector3(); camera.getWorldDirection(d); return raycastVoxel(eyePos(), d, 6); },
  aimAt(x,y,z,ux,uy,uz){ const m=new THREE.Matrix4().lookAt(eyePos(), new THREE.Vector3(x,y,z), new THREE.Vector3(ux,uy,uz)); camera.quaternion.setFromRotationMatrix(m); },
  blockCount(){ return world.size; },
  worldHas(x,y,z){ return getB(x,y,z); },
};
// autostart for headless testing: ?autostart=1
if(new URLSearchParams(location.search).has('autostart')) startGame();
updateHUD();
