import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/* SERPIENTES Y ESCALERAS 3D
   Juego completo en un único módulo: escena, tablero, piezas, dado y reglas. */

const $ = (id) => document.getElementById(id);
const COLORS = ['#ff5b65', '#4d9dff', '#55d99b', '#ffc94f'];
const COLOR_NAMES = ['Rojo', 'Azul', 'Verde', 'Amarillo'];
const LADDERS = [[3,22],[8,30],[20,41],[28,55],[36,57],[51,72],[71,92],[80,99]];
const SNAKES = [[17,7],[54,34],[62,19],[64,60],[87,24],[93,73],[95,75],[98,79]];
const THEMES = {
  jungle: { background:0x0b201d, fog:0x0b201d, floor:0x132b25, tiles:[0x28594b,0x1e433d], accent:0x62e6b2, light:0xa5ffd2, snake:0x61df88, ladder:0xd9ad68 },
  sky: { background:0x142444, fog:0x142444, floor:0x21395e, tiles:[0x557fb3,0x3f6799], accent:0x8ddcff, light:0xd6f1ff, snake:0xff9ec7, ladder:0xffdc83 },
  volcano: { background:0x251313, fog:0x251313, floor:0x351b1b, tiles:[0x713b33,0x522a2a], accent:0xff895d, light:0xffd0a6, snake:0xff754f, ladder:0xf3bd70 },
  space: { background:0x100d2b, fog:0x100d2b, floor:0x1b1740, tiles:[0x40396f,0x2d2a56], accent:0x9b83ff, light:0xd7d0ff, snake:0x55dfd5, ladder:0xffd166 }
};
const PREF_KEY = 'serpientes-escaleras-preferences';
const state = {
  players:[], current:0, busy:false, finished:false, started:false,
  sound:true, volume:.7, theme:'jungle', reduceMotion:false,
  gameMode:'local', savedPlayers:[]
};
let scene, camera, renderer, controls, boardGroup, diceScene, diceCamera, diceRenderer, diceMesh;
let tokenMeshes = [], tileCenters = [], diceAnim = null, toastTimer, audioCtx;
let ambientParticles, snakeHeads=[], ladderMaterials=[];
const clock = new THREE.Clock();

function showScreen(id) {
  ['menuScreen','setupScreen','settingsScreen','instructionsScreen','gameScreen'].forEach(s => $(s).classList.toggle('active', s===id));
}
function toast(msg) {
  const el=$('toast'); el.textContent=msg; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.classList.remove('show'),2300);
}
function sound(type) {
  if (!state.sound||state.volume===0) return;
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    if(audioCtx.state==='suspended') audioCtx.resume();
    const now=audioCtx.currentTime, osc=audioCtx.createOscillator(), gain=audioCtx.createGain();
    osc.connect(gain); gain.connect(audioCtx.destination);
    const presets={roll:[180,520,.22,'sawtooth'],land:[620,900,.12,'triangle'],step:[330,440,.07,'sine'],ladder:[440,760,.25,'triangle'],snake:[300,100,.35,'sawtooth'],turn:[520,620,.1,'sine'],win:[520,1040,.65,'triangle']};
    const [a,b,d,w]=presets[type]||presets.step; osc.type=w; osc.frequency.setValueAtTime(a,now); osc.frequency.exponentialRampToValueAtTime(Math.max(40,b),now+d);
    gain.gain.setValueAtTime(.0001,now); gain.gain.exponentialRampToValueAtTime(.12*state.volume,now+.015); gain.gain.exponentialRampToValueAtTime(.0001,now+d);
    osc.start(now); osc.stop(now+d+.03);
  } catch(e) { /* Audio opcional: el juego sigue funcionando si el navegador lo bloquea. */ }
}
function loadPreferences() {
  try {
    const saved=JSON.parse(localStorage.getItem(PREF_KEY)||'{}');
    if(typeof saved.sound==='boolean')state.sound=saved.sound;
    if(typeof saved.volume==='number'&&saved.volume>=0&&saved.volume<=1)state.volume=saved.volume;
    if(Object.hasOwn(THEMES,saved.theme))state.theme=saved.theme;
    if(typeof saved.reduceMotion==='boolean')state.reduceMotion=saved.reduceMotion;
    if(saved.gameMode==='local'||saved.gameMode==='computer')state.gameMode=saved.gameMode;
    if(Array.isArray(saved.savedPlayers)){
      state.savedPlayers=saved.savedPlayers.filter(player=>player&&typeof player==='object').slice(0,4).map((player,index)=>({
        name:typeof player.name==='string'?player.name.slice(0,18):`Jugador ${index+1}`,
        color:COLORS.includes(player.color)?player.color:COLORS[index%COLORS.length]
      }));
    }
  } catch(error) {
    toast('No se pudieron cargar las preferencias guardadas.');
  }
}
function savePreferences() {
  try {
    localStorage.setItem(PREF_KEY,JSON.stringify({
      sound:state.sound,volume:state.volume,theme:state.theme,reduceMotion:state.reduceMotion,
      gameMode:state.gameMode,savedPlayers:state.savedPlayers
    }));
  } catch(error) {
    toast('No se pudieron guardar las preferencias en este navegador.');
  }
}
function applyTheme() {
  document.documentElement.dataset.theme=state.theme;
  $('themeSelect').value=state.theme;
}
function animateDuration(ms) {
  return state.reduceMotion?0:ms;
}
function boardPosition(square) {
  const n=square-1, row=Math.floor(n/10), col=n%10;
  const actualCol=(row%2===0)?col:9-col;
  return new THREE.Vector3((actualCol-4.5)*1.05, .34, (row-4.5)*1.05);
}
function makeTextTexture(text, color='#17233d') {
  const canvas=document.createElement('canvas'); canvas.width=256; canvas.height=256;
  const ctx=canvas.getContext('2d'); ctx.clearRect(0,0,256,256);
  ctx.fillStyle=color; ctx.font='bold 92px Space Grotesk, Arial'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(String(text),128,132);
  const tex=new THREE.CanvasTexture(canvas); tex.colorSpace=THREE.SRGBColorSpace; return tex;
}
function makeBoard() {
  const theme=THEMES[state.theme];
  boardGroup=new THREE.Group(); scene.add(boardGroup);
  const base=new THREE.Mesh(new THREE.BoxGeometry(10.85,.55,10.85),new THREE.MeshStandardMaterial({color:0x172641,metalness:.45,roughness:.38}));
  base.position.y=-.03; base.castShadow=true; base.receiveShadow=true; boardGroup.add(base);
  const edge=new THREE.Mesh(new THREE.BoxGeometry(11.05,.18,11.05),new THREE.MeshStandardMaterial({color:theme.accent,metalness:.65,roughness:.25,emissive:theme.accent,emissiveIntensity:.16}));
  edge.position.y=-.31; boardGroup.add(edge);
  for(let s=1;s<=100;s++){
    const p=boardPosition(s), row=Math.floor((s-1)/10), col=((row%2===0)?(s-1)%10:9-(s-1)%10);
    const special=LADDERS.some(([bottom])=>bottom===s)||SNAKES.some(([head])=>head===s);
    const tileColor=special?theme.accent:theme.tiles[(row+col)%2];
    const tile=new THREE.Mesh(new THREE.BoxGeometry(1.01,.13,1.01),new THREE.MeshStandardMaterial({color:tileColor,roughness:.55,metalness:.15,emissive:special?theme.accent:0x000000,emissiveIntensity:special?.08:0}));
    tile.position.set(p.x,.30,p.z); tile.receiveShadow=true; tile.castShadow=true; boardGroup.add(tile);
    const number=new THREE.Mesh(new THREE.PlaneGeometry(.40,.40),new THREE.MeshBasicMaterial({map:makeTextTexture(s, s===100?'#ffd166':'#d9e8ff'),transparent:true,side:THREE.DoubleSide,depthWrite:false}));
    number.rotation.x=-Math.PI/2; number.position.set(p.x-.27,.373,p.z-.27); boardGroup.add(number);
    tileCenters[s]=new THREE.Vector3(p.x,.43,p.z);
  }
  addLadders(); addSnakes();
  // Casillas inicial y final con aros luminosos.
  [1,100].forEach((s,i)=>{const p=boardPosition(s);const ring=new THREE.Mesh(new THREE.TorusGeometry(.39,.045,8,36),new THREE.MeshStandardMaterial({color:i?0xffd166:0x5ce1e6,emissive:i?0x8b5b00:0x075b68,emissiveIntensity:.8}));ring.rotation.x=Math.PI/2;ring.position.set(p.x,.44,p.z);boardGroup.add(ring);});
}
function addLadders(){
  const mat=new THREE.MeshStandardMaterial({color:THEMES[state.theme].ladder,emissive:THEMES[state.theme].ladder,emissiveIntensity:.08,metalness:.55,roughness:.32});
  ladderMaterials=[mat];
  LADDERS.forEach(([a,b])=>{
    const p1=boardPosition(a),p2=boardPosition(b),mid=p1.clone().add(p2).multiplyScalar(.5); mid.y=.62;
    const dir=new THREE.Vector3(p2.x-p1.x,0,p2.z-p1.z), len=dir.length(), perp=new THREE.Vector3(-dir.z,0,dir.x).normalize().multiplyScalar(.17);
    const angle=Math.atan2(dir.x,dir.z);
    [-1,1].forEach(side=>{
      const rail=new THREE.Mesh(new THREE.CylinderGeometry(.045,.055,len,10),mat); rail.position.set(mid.x+perp.x*side,mid.y,mid.z+perp.z*side); rail.rotation.set(Math.PI/2,0,-angle); rail.castShadow=true; boardGroup.add(rail);
    });
    const count=Math.max(4,Math.floor(len/.34));
    for(let i=1;i<count;i++){
      const t=i/count, x=THREE.MathUtils.lerp(p1.x,p2.x,t), z=THREE.MathUtils.lerp(p1.z,p2.z,t);
      const rung=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,.34,8),mat); rung.rotation.z=Math.PI/2; rung.position.set(x,.63,z); rung.rotation.y=angle; boardGroup.add(rung);
    }
  });
}
function addSnakes(){
  const base=THEMES[state.theme].snake;
  snakeHeads=[];
  SNAKES.forEach(([head,tail],idx)=>{
    const a=boardPosition(head), b=boardPosition(tail);
    const color=new THREE.Color(base);color.offsetHSL((idx%4)*.055,.05,idx%2 ? .06 : 0);
    const curve=new THREE.CatmullRomCurve3([
      new THREE.Vector3(a.x,.68,a.z),
      new THREE.Vector3(a.x+(b.x-a.x)*.18+.32,.72,a.z+(b.z-a.z)*.18),
      new THREE.Vector3((a.x+b.x)/2,.78,(a.z+b.z)/2+.30),
      new THREE.Vector3(a.x+(b.x-a.x)*.78-.25,.72,a.z+(b.z-a.z)*.78),
      new THREE.Vector3(b.x,.56,b.z)
    ]);
    const body=new THREE.Mesh(new THREE.TubeGeometry(curve,48,.105,12,false),new THREE.MeshStandardMaterial({color,roughness:.34,metalness:.18}));
    body.castShadow=true; boardGroup.add(body);
    const headMesh=new THREE.Mesh(new THREE.SphereGeometry(.22,20,16),new THREE.MeshStandardMaterial({color,roughness:.3}));
    headMesh.position.set(a.x,.75,a.z); headMesh.scale.set(1.18,.75,1); headMesh.castShadow=true; boardGroup.add(headMesh);
    snakeHeads.push(headMesh);
    [-1,1].forEach(side=>{const eye=new THREE.Mesh(new THREE.SphereGeometry(.055,10,8),new THREE.MeshBasicMaterial({color:0xffffff}));eye.position.set(a.x+side*.105,.88,a.z-.08);boardGroup.add(eye);const pupil=new THREE.Mesh(new THREE.SphereGeometry(.025,8,8),new THREE.MeshBasicMaterial({color:0x101020}));pupil.position.set(a.x+side*.105,.89,a.z-.125);boardGroup.add(pupil);});
    const tongue=new THREE.Mesh(new THREE.CylinderGeometry(.018,.018,.22,6),new THREE.MeshStandardMaterial({color:0xff4569}));tongue.position.set(a.x,.67,a.z-.22);tongue.rotation.x=Math.PI/2;boardGroup.add(tongue);
  });
}
function makeToken(color,index){
  const g=new THREE.Group(), c=new THREE.Color(color);
  const mat=new THREE.MeshStandardMaterial({color:c,metalness:.42,roughness:.25,emissive:c,emissiveIntensity:.12});
  const base=new THREE.Mesh(new THREE.CylinderGeometry(.24,.28,.12,24),new THREE.MeshStandardMaterial({color:0xe7edfa,metalness:.7,roughness:.2}));base.position.y=.07;g.add(base);
  const bodyGeometry=index%4===0?new THREE.CapsuleGeometry(.14,.34,5,12)
    :index%4===1?new THREE.ConeGeometry(.2,.52,7)
    :index%4===2?new THREE.CylinderGeometry(.17,.22,.46,12)
    :new THREE.OctahedronGeometry(.28,0);
  const body=new THREE.Mesh(bodyGeometry,mat);
  body.position.y=index%4===0 ? .36 : .37;
  body.castShadow=true;g.add(body);
  if(index%4===0){
    const orb=new THREE.Mesh(new THREE.SphereGeometry(.145,16,12),mat);
    orb.position.y=.64;orb.castShadow=true;g.add(orb);
  } else if(index%4===2) {
    const band=new THREE.Mesh(new THREE.TorusGeometry(.18,.025,8,24),new THREE.MeshStandardMaterial({color:0xffffff,metalness:.6,roughness:.25}));
    band.rotation.x=Math.PI/2;band.position.y=.42;g.add(band);
  } else if(index%4===3) {
    const crown=new THREE.Mesh(new THREE.SphereGeometry(.075,12,8),new THREE.MeshStandardMaterial({color:0xffe08a,metalness:.55,roughness:.25}));
    crown.position.y=.69;g.add(crown);
  }
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.21,.025,8,28),new THREE.MeshBasicMaterial({color:c}));ring.rotation.x=Math.PI/2;ring.position.y=.14;g.add(ring);
  g.userData.playerIndex=index;return g;
}
function createScene(){
  const host=$('sceneHost');
  const theme=THEMES[state.theme];
  scene=new THREE.Scene();scene.background=new THREE.Color(theme.background);scene.fog=new THREE.Fog(theme.fog,17,34);
  camera=new THREE.PerspectiveCamera(42,1,.1,100);camera.position.set(10,13,14);
  renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
  host.appendChild(renderer.domElement);
  controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,0,0);controls.enableDamping=true;controls.dampingFactor=.06;controls.minDistance=9;controls.maxDistance=24;controls.maxPolarAngle=Math.PI*.47;controls.minPolarAngle=.18;controls.enablePan=true;controls.panSpeed=.55;
  scene.add(new THREE.HemisphereLight(theme.light,theme.floor,2.0));
  const key=new THREE.DirectionalLight(theme.light,3);key.position.set(-7,14,8);key.castShadow=true;key.shadow.mapSize.set(1024,1024);key.shadow.camera.left=-9;key.shadow.camera.right=9;key.shadow.camera.top=9;key.shadow.camera.bottom=-9;scene.add(key);
  const fill=new THREE.PointLight(0x39c9ff,65,24);fill.position.set(7,8,-7);scene.add(fill);
  const floor=new THREE.Mesh(new THREE.CircleGeometry(24,64),new THREE.MeshStandardMaterial({color:theme.floor,roughness:.9,metalness:.1}));floor.rotation.x=-Math.PI/2;floor.position.y=-.48;floor.receiveShadow=true;scene.add(floor);
  // Anillos ambientales discretos.
  for(let i=0;i<3;i++){const ring=new THREE.Mesh(new THREE.TorusGeometry(8.5+i*1.2,.012,4,120),new THREE.MeshBasicMaterial({color:i===1?0x3c9cae:0x344c78,transparent:true,opacity:.35}));ring.rotation.x=Math.PI/2;ring.position.y=-.42+i*.005;scene.add(ring);}
  const particleCount=state.reduceMotion?0:100;
  const particlePositions=new Float32Array(particleCount*3);
  for(let i=0;i<particleCount;i++){
    particlePositions[i*3]=(Math.random()-.5)*18;
    particlePositions[i*3+1]=Math.random()*5+.2;
    particlePositions[i*3+2]=(Math.random()-.5)*18;
  }
  const particleGeometry=new THREE.BufferGeometry();
  particleGeometry.setAttribute('position',new THREE.BufferAttribute(particlePositions,3));
  ambientParticles=new THREE.Points(particleGeometry,new THREE.PointsMaterial({color:theme.accent,size:.055,transparent:true,opacity:.62,depthWrite:false}));
  scene.add(ambientParticles);
  makeBoard();
  tokenMeshes=[];
  state.players.forEach((p,i)=>{const token=makeToken(p.color,i);token.position.copy(tokenPosition(1,i));boardGroup.add(token);tokenMeshes.push(token);});
  setupDice();
  resizeScene();
  $('sceneLoading').style.display='none';
}
function tokenPosition(square,index){
  const p=boardPosition(square), offsets=[[-.17,-.14],[.17,-.14],[-.17,.14],[.17,.14]];
  const o=offsets[index%4];return new THREE.Vector3(p.x+o[0],.43,p.z+o[1]);
}
function resizeScene(){
  if(!renderer)return;const host=$('sceneHost'),w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);
  camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);
  const d=$('diceStage'),dw=Math.max(1,d.clientWidth),dh=Math.max(1,d.clientHeight);
  if(diceRenderer){diceCamera.aspect=dw/dh;diceCamera.updateProjectionMatrix();diceRenderer.setSize(dw,dh,false);}
}
function setupDice(){
  const host=$('diceStage');host.innerHTML='';
  diceScene=new THREE.Scene();diceCamera=new THREE.PerspectiveCamera(35,1,.1,10);diceCamera.position.set(2.4,2.1,3.6);diceCamera.lookAt(0,0,0);
  diceRenderer=new THREE.WebGLRenderer({alpha:true,antialias:true});diceRenderer.setPixelRatio(Math.min(devicePixelRatio,2));diceRenderer.setSize(host.clientWidth,host.clientHeight);diceRenderer.outputColorSpace=THREE.SRGBColorSpace;host.appendChild(diceRenderer.domElement);
  diceScene.add(new THREE.AmbientLight(0xffffff,2));const dl=new THREE.DirectionalLight(0xffffff,3);dl.position.set(2,3,4);diceScene.add(dl);
  const materials=[];
  for(let i=1;i<=6;i++){
    const c=document.createElement('canvas');c.width=c.height=256;
    const ctx=c.getContext('2d');ctx.fillStyle='#f7f9ff';ctx.fillRect(0,0,256,256);ctx.fillStyle='#14233e';
    const spots={
      1:[[128,128]],2:[[75,75],[181,181]],3:[[75,75],[128,128],[181,181]],
      4:[[75,75],[181,75],[75,181],[181,181]],5:[[75,75],[181,75],[128,128],[75,181],[181,181]],
      6:[[75,60],[181,60],[75,128],[181,128],[75,196],[181,196]]
    }[i];
    spots.forEach(([x,y])=>{ctx.beginPath();ctx.arc(x,y,19,0,Math.PI*2);ctx.fill();});
    const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
    materials.push(new THREE.MeshStandardMaterial({map:tex,roughness:.28}));
  }
  diceMesh=new THREE.Mesh(new THREE.BoxGeometry(.95,.95,.95),materials);diceMesh.rotation.set(.55,.65,.2);diceScene.add(diceMesh);
}
const FACE_NORMALS={
  1:new THREE.Vector3(1,0,0),
  2:new THREE.Vector3(-1,0,0),
  3:new THREE.Vector3(0,1,0),
  4:new THREE.Vector3(0,-1,0),
  5:new THREE.Vector3(0,0,1),
  6:new THREE.Vector3(0,0,-1)
};
const DICE_SPIN_AXIS=new THREE.Vector3(1,1,1).normalize();
function diceOrientation(value){
  const towardViewer=diceCamera.position.clone().normalize();
  return new THREE.Quaternion().setFromUnitVectors(FACE_NORMALS[value],towardViewer);
}
function animateDice(value){
  return new Promise(resolve=>{
    const target=diceOrientation(value);
    if(state.reduceMotion){
      diceMesh.quaternion.copy(target);
      diceMesh.scale.setScalar(1);
      resolve();
      return;
    }
    const start=performance.now(),duration=1050,from=diceMesh.quaternion.clone();
    const spin=(now)=>{
      const t=Math.min(1,(now-start)/duration),ease=1-Math.pow(1-t,3),bounce=1+Math.sin(t*Math.PI)*.28;
      const orientation=from.clone().slerp(target,ease);
      orientation.multiply(new THREE.Quaternion().setFromAxisAngle(DICE_SPIN_AXIS,Math.PI*12*(1-ease)));
      diceMesh.quaternion.copy(orientation);diceMesh.scale.setScalar(bounce);
      if(t<1)diceAnim=requestAnimationFrame(spin);
      else{diceMesh.quaternion.copy(target);diceMesh.scale.setScalar(1);diceAnim=null;resolve();}
    };
    diceAnim=requestAnimationFrame(spin);
  });
}
function triggerEffect(name) {
  if(state.reduceMotion)return;
  const host=$('sceneHost');
  host.classList.remove('effect-roll','effect-ladder','effect-snake');
  void host.offsetWidth;
  host.classList.add(`effect-${name}`);
  setTimeout(()=>host.classList.remove(`effect-${name}`),500);
}
function centerCamera() {
  if(!camera||!controls)return;
  camera.position.set(10,13,14);
  controls.target.set(0,0,0);
  controls.update();
}
function addHistory(message){
  const host=$('history');const empty=host.querySelector('.history-empty');if(empty)empty.remove();
  const entry=document.createElement('div');entry.className='history-entry';entry.innerHTML=message;host.prepend(entry);
  while(host.children.length>14)host.lastElementChild.remove();
}
function renderPlayers(){
  $('playerList').innerHTML='';
  state.players.forEach((p,i)=>{
    const card=document.createElement('div');card.className='player-card'+(i===state.current&&!state.finished?' current':'');
    const status=p.isComputer?'Computadora':i===state.current&&!state.finished?'Tu turno':'En carrera';
    card.innerHTML=`<span class="p-dot" style="background:${p.color};box-shadow:0 0 10px ${p.color}"></span><div><b>${escapeHtml(p.name)}</b><small>${status}</small></div><span class="player-pos">${p.position}</span>`;
    $('playerList').appendChild(card);
  });
  const p=state.players[state.current];if(p){$('turnLabel').textContent=`Turno de ${p.name}`;$('turnDot').style.background=p.color;$('turnDot').style.boxShadow=`0 0 14px ${p.color}`;}
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function wait(ms){return new Promise(r=>setTimeout(r,ms));}
async function moveToken(playerIndex,target){
  const p=state.players[playerIndex],token=tokenMeshes[playerIndex],start=p.position;
  if(target===start)return;
  const step=Math.sign(target-start);
  for(let square=start+step;step>0?square<=target:square>=target;square+=step){
    if(state.reduceMotion){
      token.position.copy(tokenPosition(square,playerIndex));
      p.position=square;sound('step');renderPlayers();
      continue;
    }
    const from=token.position.clone(),to=tokenPosition(square,playerIndex),beg=performance.now(),dur=230;
    await new Promise(resolve=>{
      const frame=(now)=>{const t=Math.min(1,(now-beg)/dur),e=t*t*(3-2*t);token.position.lerpVectors(from,to,e);token.position.y+=Math.sin(t*Math.PI)*.18;if(t<1)requestAnimationFrame(frame);else{token.position.copy(to);resolve();}};
      requestAnimationFrame(frame);
    });
    p.position=square;sound('step');renderPlayers();await wait(45);
  }
}
async function resolveSpecial(playerIndex){
  const p=state.players[playerIndex];
  const ladder=LADDERS.find(([bottom])=>bottom===p.position);
  if(ladder){
    triggerEffect('ladder');
    addHistory(`<b>${escapeHtml(p.name)}</b> encontró una escalera: ${ladder[0]} → ${ladder[1]}.`);
    $('actionMessage').textContent='¡Escalera! Subiendo…';sound('ladder');
    const from=tokenMeshes[playerIndex].position.clone(),to=tokenPosition(ladder[1],playerIndex),beg=performance.now();
    if(!state.reduceMotion)await new Promise(resolve=>{const f=now=>{const t=Math.min(1,(now-beg)/900),e=t*t*(3-2*t);tokenMeshes[playerIndex].position.lerpVectors(from,to,e);tokenMeshes[playerIndex].position.y+=Math.sin(t*Math.PI)*.65;if(t<1)requestAnimationFrame(f);else resolve();};requestAnimationFrame(f);});
    p.position=ladder[1];tokenMeshes[playerIndex].position.copy(to);renderPlayers();return true;
  }
  const snake=SNAKES.find(([head])=>head===p.position);
  if(snake){
    triggerEffect('snake');
    addHistory(`<b>${escapeHtml(p.name)}</b> cayó en una serpiente: ${snake[0]} → ${snake[1]}.`);
    $('actionMessage').textContent='¡Oh no! Una serpiente te hace bajar.';sound('snake');
    const from=tokenMeshes[playerIndex].position.clone(),to=tokenPosition(snake[1],playerIndex),beg=performance.now();
    if(!state.reduceMotion)await new Promise(resolve=>{const f=now=>{const t=Math.min(1,(now-beg)/1050),e=t*t*(3-2*t);tokenMeshes[playerIndex].position.lerpVectors(from,to,e);tokenMeshes[playerIndex].position.y+=Math.sin(t*Math.PI)*.5; if(t<1)requestAnimationFrame(f);else resolve();};requestAnimationFrame(f);});
    p.position=snake[1];tokenMeshes[playerIndex].position.copy(to);renderPlayers();return true;
  }
  return false;
}
function nextTurn(){
  state.current=(state.current+1)%state.players.length;renderPlayers();sound('turn');
  const player=state.players[state.current];
  $('actionMessage').textContent=player.isComputer?'La computadora está pensando…':`Turno de ${player.name}. ¡A lanzar!`;
  state.busy=false;$('rollBtn').disabled=Boolean(player.isComputer);
  if(player.isComputer)setTimeout(roll,700);
}
async function roll(){
  if(state.busy||state.finished||!state.started)return;
  state.busy=true;$('rollBtn').disabled=true;$('actionMessage').textContent='El dado está rodando…';sound('roll');
  const idx=state.current,p=state.players[idx],rollValue=1+Math.floor(Math.random()*6);
  await animateDice(rollValue);$('diceResult').textContent=rollValue;
  triggerEffect('roll');sound('land');
  addHistory(`<b>${escapeHtml(p.name)}</b> sacó un <b>${rollValue}</b>.`);
  const target=p.position+rollValue;
  if(target>100){$('actionMessage').textContent=`Necesitas el número exacto. Te quedas en ${p.position}.`;addHistory(`${escapeHtml(p.name)} necesita el número exacto para llegar a 100.`);await wait(animateDuration(900));nextTurn();return;}
  $('actionMessage').textContent=`${p.name} avanza ${rollValue} casillas…`;
  await moveToken(idx,target);
  await resolveSpecial(idx);
  if(p.position===100){state.finished=true;state.busy=true;$('rollBtn').disabled=true;showVictory(p);return;}
  await wait(animateDuration(350));nextTurn();
}
function showVictory(player){
  sound('win');$('winnerName').textContent=player.name;$('victoryScreen').classList.add('show');
  const conf=$('confetti');conf.innerHTML='';
  const colors=['#5ce1e6','#ffd166','#ff5b65','#9b83ff','#55d99b'];
  const count=state.reduceMotion?18:75;
  for(let i=0;i<count;i++){const el=document.createElement('i');el.style.left=Math.random()*100+'%';el.style.background=colors[i%colors.length];el.style.animationDelay=(Math.random()*2)+'s';el.style.animationDuration=(2.2+Math.random()*2)+'s';conf.appendChild(el);}
}
function buildPlayerFields(){
  const againstComputer=$('gameMode').value==='computer';
  const select=$('playerCount'),current=Number(select.value);
  const min=againstComputer?1:2,max=againstComputer?3:4;
  $('playerCountLabel').textContent=againstComputer?'Número de jugadores humanos':'Número de jugadores';
  select.innerHTML='';
  for(let n=min;n<=max;n++){
    const option=document.createElement('option');option.value=String(n);
    option.textContent=againstComputer?`${n} humano${n===1?'':'s'} + computadora`:`${n} jugadores`;
    select.appendChild(option);
  }
  select.value=String(Math.min(max,Math.max(min,current)));
  const count=Number(select.value),host=$('playerFields');host.innerHTML='';
  for(let i=0;i<count;i++){
    const row=document.createElement('div');row.className='player-field';
    row.innerHTML=`<span class="color-dot" style="background:${COLORS[i]}"></span><input class="player-input" maxlength="18" value="Jugador ${i+1}" aria-label="Nombre jugador ${i+1}"><select aria-label="Color jugador ${i+1}">${COLORS.map((c,j)=>`<option value="${c}" ${j===i?'selected':''}>${COLOR_NAMES[j]}</option>`).join('')}</select>`;
    const saved=state.savedPlayers[i];
    if(saved){
      row.querySelector('input').value=saved.name;
      row.querySelector('select').value=saved.color;
    }
    host.appendChild(row);
  }
}
function startGame(){
  const fields=[...$('playerFields').querySelectorAll('.player-field')];
  state.players=fields.map((row,i)=>({name:row.querySelector('input').value.trim()||`Jugador ${i+1}`,color:row.querySelector('select').value,position:1}));
  state.gameMode=$('gameMode').value;
  state.savedPlayers=state.players.map(({name,color})=>({name,color}));
  savePreferences();
  if($('gameMode').value==='computer'){
    const color=COLORS.find(candidate=>!state.players.some(player=>player.color===candidate))||COLORS[3];
    state.players.push({name:'Computadora',color,position:1,isComputer:true});
  }
  state.current=0;state.busy=false;state.finished=false;state.started=true;$('history').innerHTML='<p class="history-empty">Los movimientos aparecerán aquí.</p>';$('diceResult').textContent='—';$('actionMessage').textContent='¡Que comience la partida!';$('rollBtn').disabled=false;
  showScreen('gameScreen');
  if(renderer){disposeScene();}createScene();renderPlayers();
}
function disposeScene(){
  const disposeResources=(target)=>{
    if(!target)return;
    target.traverse(object=>{
      if(object.geometry)object.geometry.dispose();
      if(object.material){
        const materials=Array.isArray(object.material)?object.material:[object.material];
        materials.forEach(material=>{
          if(material.map)material.map.dispose();
          material.dispose();
        });
      }
    });
  };
  disposeResources(scene);disposeResources(diceScene);
  if(renderer){renderer.dispose();renderer.domElement.remove();renderer=null;}
  if(diceRenderer){diceRenderer.dispose();diceRenderer.domElement.remove();diceRenderer=null;}
  if(controls)controls.dispose();controls=null;scene=null;diceScene=null;tokenMeshes=[];tileCenters=[];snakeHeads=[];ladderMaterials=[];ambientParticles=null;
}
function resetGame(){
  if(!state.started)return;
  if(state.busy&&!state.finished){toast('Espera a que termine el movimiento actual');return;}
  $('victoryScreen').classList.remove('show');
  state.players.forEach(p=>p.position=1);state.current=0;state.busy=false;state.finished=false;
  tokenMeshes.forEach((t,i)=>t.position.copy(tokenPosition(1,i)));
  $('history').innerHTML='<p class="history-empty">Partida reiniciada.</p>';$('diceResult').textContent='—';$('actionMessage').textContent='Todos vuelven a la casilla 1.';$('rollBtn').disabled=false;renderPlayers();toast('Partida reiniciada');
}
function animate(){
  requestAnimationFrame(animate);
  const dt=Math.min(clock.getDelta(),.05);
  if(controls)controls.update();
  if(ambientParticles&&!state.reduceMotion){
    const positions=ambientParticles.geometry.attributes.position;
    for(let i=1;i<positions.array.length;i+=3){
      positions.array[i]+=.35*dt;
      if(positions.array[i]>5.2)positions.array[i]=.2;
    }
    positions.needsUpdate=true;
  }
  const elapsed=clock.elapsedTime;
  snakeHeads.forEach((head,index)=>{
    if(!state.reduceMotion){head.position.y=.75+Math.sin(elapsed*2.2+index)*.035;head.rotation.z=Math.sin(elapsed*1.3+index)*.06;}
  });
  ladderMaterials.forEach(material=>{material.emissiveIntensity=state.reduceMotion?0.08:0.08+Math.sin(elapsed*2)*0.07;});
  if(renderer&&scene&&camera)renderer.render(scene,camera);
  if(diceRenderer&&diceScene&&diceCamera){
    diceRenderer.render(diceScene,diceCamera);
  }
}
function bindUI(){
  $('playBtn').addEventListener('click',()=>{buildPlayerFields();showScreen('setupScreen');});
  $('settingsBtn').addEventListener('click',()=>showScreen('settingsScreen'));
  $('instructionsBtn').addEventListener('click',()=>showScreen('instructionsScreen'));
  $('playerCount').addEventListener('change',buildPlayerFields);
  $('gameMode').addEventListener('change',()=>{
    $('playerCount').value=$('gameMode').value==='computer'?'1':'2';
    buildPlayerFields();
  });
  $('startGameBtn').addEventListener('click',startGame);
  document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>showScreen('menuScreen')));
  $('rollBtn').addEventListener('click',roll);
  $('centerCameraBtn').addEventListener('click',centerCamera);
  $('resetBtn').addEventListener('click',()=>{if(state.started)resetGame();else toast('Inicia una partida primero');});
  $('soundToggle').addEventListener('click',()=>{state.sound=!state.sound;$('soundToggle').innerHTML=`♫ <span>Sonido: ${state.sound?'ON':'OFF'}</span>`;savePreferences();toast(`Sonido ${state.sound?'activado':'desactivado'}`);});
  $('themeSelect').addEventListener('change',()=>{state.theme=$('themeSelect').value;applyTheme();savePreferences();toast(`Tema ${$('themeSelect').selectedOptions[0].textContent} seleccionado`);});
  $('volumeControl').addEventListener('input',()=>{
    state.volume=Number($('volumeControl').value)/100;
    $('volumeValue').textContent=`${$('volumeControl').value}%`;
    savePreferences();
  });
  $('reduceMotion').addEventListener('change',()=>{
    state.reduceMotion=$('reduceMotion').checked;savePreferences();
    toast(state.reduceMotion?'Animaciones reducidas':'Animaciones activadas');
  });
  $('playAgainBtn').addEventListener('click',()=>{ $('victoryScreen').classList.remove('show');resetGame();});
  $('menuBtn').addEventListener('click',()=>{$('victoryScreen').classList.remove('show');state.started=false;disposeScene();showScreen('menuScreen');});
  window.addEventListener('resize',resizeScene);
}
loadPreferences();
bindUI();
applyTheme();
$('soundToggle').innerHTML=`♫ <span>Sonido: ${state.sound?'ON':'OFF'}</span>`;
$('volumeControl').value=String(Math.round(state.volume*100));
$('volumeValue').textContent=`${Math.round(state.volume*100)}%`;
$('reduceMotion').checked=state.reduceMotion;
$('gameMode').value=state.gameMode;
$('playerCount').value=String(state.gameMode==='computer'
  ?Math.min(3,Math.max(1,state.savedPlayers.length||1))
  :Math.min(4,Math.max(2,state.savedPlayers.length||2)));
buildPlayerFields();
animate();
