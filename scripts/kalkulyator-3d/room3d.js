/* 3D-вид комнаты для калькулятора (public/kalkulyator/3d.js).
   Сборка: npm i three esbuild && npx esbuild room3d.js --bundle --minify --format=esm --outfile=../../public/kalkulyator/3d.js
   Оси плана: x вправо, y вниз. Стены: 0 низ (дверь), 1 справа, 2 верх, 3 слева; s — расстояние вдоль стены по плану. */
import {WebGLRenderer,Scene,PerspectiveCamera,Group,Mesh,BufferGeometry,Float32BufferAttribute,MeshStandardMaterial,MeshBasicMaterial,LineBasicMaterial,LineLoop,CanvasTexture,SRGBColorSpace,RepeatWrapping,HemisphereLight,DirectionalLight,PCFSoftShadowMap,Raycaster,Vector2,Vector3,Color,PMREMGenerator} from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
const T=.1,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function create(canvas,onPick){
 const gl=new WebGLRenderer({canvas,antialias:true,alpha:true});
 gl.outputColorSpace=SRGBColorSpace;gl.shadowMap.enabled=true;gl.shadowMap.type=PCFSoftShadowMap;
 const sc=new Scene(),cam=new PerspectiveCamera(40,1,.05,200),pm=new PMREMGenerator(gl);
 sc.environment=pm.fromScene(new RoomEnvironment(),.04).texture;sc.environmentIntensity=.34;pm.dispose();
 const hemi=new HemisphereLight(0xffffff,0xe6e0d6,1.15),sun=new DirectionalLight(0xfff6ea,.95);
 sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.radius=6;sun.shadow.bias=-.0006;sun.shadow.normalBias=.02;sc.add(hemi,sun,sun.target);
 const flat=(c,r=.8)=>new MeshStandardMaterial({color:c,roughness:r});
 const M={white:flat('#f4f1ea'),rim:flat('#ffffff',.9),door:flat('#b58c5e',.55),knob:new MeshStandardMaterial({color:'#c9ccd0',roughness:.3,metalness:.9}),sky:new MeshBasicMaterial({color:'#cfe6f5'}),ceil:new MeshStandardMaterial({color:'#f7f6f2',roughness:.95,emissive:'#fffaf0',emissiveIntensity:.22}),base:flat('#c9c4ba',.95),line:new LineBasicMaterial({color:'#ffc04d'})};
 let inline=false,root=null,D=null,walls=[],line=null,own=[],sel=null,raf=0;
 const view={mode:'top',th:-.55,ph:.85,dist:8,yaw:0,pitch:-.12,fov:66};
 const P=(w,s,y,d)=>w===0?[s-D.L/2,y,D.W/2-d]:w===2?[s-D.L/2,y,d-D.W/2]:w===1?[D.L/2-d,y,s-D.W/2]:[d-D.L/2,y,s-D.W/2];
 const IN=[[0,0,-1],[-1,0,0],[0,0,1],[1,0,0]],AX=[[1,0,0],[0,0,1],[1,0,0],[0,0,1]];
 const len=w=>w%2?D.W:D.L;
 class Geo{constructor(){this.p=[];this.n=[];this.u=[]}
  quad(q,uv,n){const a=new Vector3(...q[0]),b=new Vector3(...q[1]),c=new Vector3(...q[2]),k=b.clone().sub(a).cross(c.clone().sub(a)).dot(new Vector3(...n))>0?[0,1,2,0,2,3]:[0,2,1,0,3,2];
   for(const i of k){this.p.push(...q[i]);this.n.push(...n);this.u.push(...(uv?uv[i]:[0,0]))}}
  mesh(m,o={}){const g=new BufferGeometry();g.setAttribute('position',new Float32BufferAttribute(this.p,3));g.setAttribute('normal',new Float32BufferAttribute(this.n,3));g.setAttribute('uv',new Float32BufferAttribute(this.u,2));const e=new Mesh(g,m);e.receiveShadow=true;e.castShadow=!!o.cast;e.userData.sel=o.sel;return e}}
 const neg=v=>v.map(x=>-x);
 /* прямоугольник вдоль стены: s0..s1, y0..y1 на глубине d */
 const face=(g,w,s0,s1,y0,y1,d,uv,n)=>g.quad([P(w,s0,y0,d),P(w,s1,y0,d),P(w,s1,y1,d),P(w,s0,y1,d)],uv,n||IN[w]);
 const side=(g,w,s,d0,d1,y0,y1,uv,sg)=>g.quad([P(w,s,y0,d0),P(w,s,y0,d1),P(w,s,y1,d1),P(w,s,y1,d0)],uv,AX[w].map(x=>x*sg));
 const lid=(g,w,s0,s1,d0,d1,y,uv,sg)=>g.quad([P(w,s0,y,d0),P(w,s1,y,d0),P(w,s1,y,d1),P(w,s0,y,d1)],uv,[0,sg,0]);
 const surfMat=t=>{const x=new CanvasTexture(t.canvas);x.colorSpace=SRGBColorSpace;x.wrapS=x.wrapT=RepeatWrapping;x.anisotropy=Math.min(8,gl.capabilities.getMaxAnisotropy());const m=new MeshStandardMaterial({map:x,roughness:t.rough,envMapIntensity:t.rough<.5?1:.7});own.push(x,m);return m};
 function clear(){if(root){sc.remove(root);root.traverse(o=>o.geometry&&o.geometry.dispose())}own.forEach(o=>o.dispose());own=[];walls=[];line=null}
 function set(d){
  clear();D=d;root=new Group();sc.add(root);
  const H=d.H,fm=surfMat(d.floor),n=d.floor.n,FL=d.L+2*n,FW=d.W+2*n,fuv=(x,y)=>[(x+n)/FL,1-(y+n)/FW];
  const fg=new Geo(),fq=(x,y,w,h)=>fg.quad([[x-d.L/2,0,y-d.W/2],[x+w-d.L/2,0,y-d.W/2],[x+w-d.L/2,0,y+h-d.W/2],[x-d.L/2,0,y+h-d.W/2]],[fuv(x,y),fuv(x+w,y),fuv(x+w,y+h),fuv(x,y+h)],[0,1,0]);
  fq(0,0,d.L,d.W);d.prs.filter(p=>p.t==='nic').forEach(p=>fq(...p.box));root.add(fg.mesh(fm,{sel:'floor'}));
  const bg=new Geo(),bx=d.L/2+T,bz=d.W/2+T,h=.12;
  [[[-bx,-h,bz],[bx,-h,bz],[bx,-.001,bz],[-bx,-.001,bz],[0,0,1]],[[-bx,-h,-bz],[bx,-h,-bz],[bx,-.001,-bz],[-bx,-.001,-bz],[0,0,-1]],[[bx,-h,-bz],[bx,-h,bz],[bx,-.001,bz],[bx,-.001,-bz],[1,0,0]],[[-bx,-h,-bz],[-bx,-h,bz],[-bx,-.001,bz],[-bx,-.001,-bz],[-1,0,0]],[[-bx,-.001,-bz],[bx,-.001,-bz],[bx,-.001,bz],[-bx,-.001,bz],[0,1,0]]].forEach(q=>bg.quad(q.slice(0,4),null,q[4]));
  root.add(bg.mesh(M.base));
  const cg=new Geo();cg.quad([[-d.L/2,H,-d.W/2],[d.L/2,H,-d.W/2],[d.L/2,H,d.W/2],[-d.L/2,H,d.W/2]],null,[0,-1,0]);root.add(cg.mesh(M.ceil));
  for(let w=0;w<4;w++){
   const gr=new Group(),N=len(w),m=surfMat(d.walls[w]),tu=s=>(w===3?N-s:s)/N,uv4=(a,b,y0,y1)=>[[tu(a),y0/H],[tu(b),y0/H],[tu(b),y1/H],[tu(a),y1/H]];
   const doors=d.doors.filter(o=>o.wall===w).map(o=>[o.off,o.off+o.w,0,Math.min(o.h,H)]),wins=d.wins.filter(o=>o.wall===w).map(o=>[o.off,o.off+o.w,Math.min(o.sill,H-.1),Math.min(o.sill+o.h,H)]),pr=d.prs.filter(p=>p.t!=='col'&&p.wall===w),nic=pr.filter(p=>p.t==='nic').map(p=>[p.off,p.off+p.w,0,p.h,p]);
   const holes=[...doors,...wins,...nic],inside=(s,y,o)=>s>o[0]&&s<o[1]&&y>o[2]&&y<o[3];
   const xs=[...new Set([0,N,...holes.flatMap(o=>[clamp(o[0],0,N),clamp(o[1],0,N)])])].sort((a,b)=>a-b),ys=[...new Set([0,H,...holes.flatMap(o=>[o[2],o[3]])])].sort((a,b)=>a-b),g=new Geo();
   for(let i=0;i+1<xs.length;i++)for(let j=0;j+1<ys.length;j++){const s=(xs[i]+xs[i+1])/2,y=(ys[j]+ys[j+1])/2;if(!holes.some(o=>inside(s,y,o)))face(g,w,xs[i],xs[i+1],ys[j],ys[j+1],0,uv4(xs[i],xs[i+1],ys[j],ys[j+1]))}
   /* ниши: задняя стенка, бока, верх */
   nic.forEach(([a,b,,y,p])=>{face(g,w,a,b,0,y,-p.d,uv4(a,b,0,y));side(g,w,a,0,-p.d,0,y,uv4(a,a+p.d,0,y),1);side(g,w,b,0,-p.d,0,y,uv4(b,b+p.d,0,y),-1);if(y<H-.001)lid(g,w,a,b,0,-p.d,y,null,-1)});
   gr.add(g.mesh(m,{sel:w}));
   /* выступы */
   const bo=new Geo();pr.filter(p=>p.t==='out').forEach(p=>{const a=p.off,b=a+p.w;face(bo,w,a,b,0,p.h,p.d,uv4(a,b,0,p.h));side(bo,w,a,0,p.d,0,p.h,uv4(a-p.d,a,0,p.h),-1);side(bo,w,b,0,p.d,0,p.h,uv4(b,b+p.d,0,p.h),1);lid(bo,w,a,b,0,p.d,Math.min(p.h,H-.002),[[tu(a),.5],[tu(b),.5],[tu(b),.5+p.d/H],[tu(a),.5+p.d/H]],1)});
   if(bo.p.length)gr.add(bo.mesh(m,{sel:w,cast:1}));
   /* проёмы */
   const wh=new Geo(),dg=new Geo(),kn=new Geo(),sk=new Geo();
   const reveal=(a,b,y0,y1,dp)=>{side(wh,w,a,0,-dp,y0,y1,null,1);side(wh,w,b,0,-dp,y0,y1,null,-1);lid(wh,w,a,b,0,-dp,y1,null,-1);if(y0>0)lid(wh,w,a,b,.03,-dp,y0,null,1)};
   const bar=(q,a,b,y0,y1,d0,d1)=>{face(q,w,a,b,y0,y1,d1);side(q,w,a,d0,d1,y0,y1,null,-1);side(q,w,b,d0,d1,y0,y1,null,1);lid(q,w,a,b,d0,d1,y1,null,1);lid(q,w,a,b,d0,d1,y0,null,-1)};
   doors.forEach(([a,b,,y])=>{reveal(a,b,0,y,.07);face(dg,w,a,b,0,y,-.06);const pw=b-a;[[.12,.45],[.52,.92]].forEach(([p,q])=>bar(dg,a+pw*.16,b-pw*.16,y*p,y*q,-.06,-.048));bar(kn,b-.13,b-.03,1,1.025,-.06,-.01);
    [[a-.06,a,0,y+.06],[b,b+.06,0,y+.06],[a,b,y,y+.06]].forEach(q=>bar(wh,Math.max(0,q[0]),Math.min(N,q[1]),q[2],Math.min(H,q[3]),0,.012))});
   wins.forEach(([a,b,y0,y1])=>{reveal(a,b,y0,y1,.1);face(sk,w,a,b,y0,y1,-.1);const mid=(a+b)/2;[[a,a+.05,y0,y1],[b-.05,b,y0,y1],[mid-.03,mid+.03,y0,y1],[a,b,y0,y0+.05],[a,b,y1-.05,y1]].forEach(q=>bar(wh,q[0],q[1],q[2],q[3],-.1,-.06));bar(wh,a-.05,b+.05,y0-.03,y0,0,.12)});
   /* торец стены сверху и плинтус */
   const rm=new Geo(),e=w%2?0:T,full=nic.filter(o=>o[3]>H-.001);let s=-e;full.sort((a,b)=>a[0]-b[0]).forEach(([a,b,,,p])=>{if(a>s)lid(rm,w,s,a,0,-T,H,null,1);lid(rm,w,a-T,a,-T,-p.d-T,H,null,1);lid(rm,w,b,b+T,-T,-p.d-T,H,null,1);lid(rm,w,a,b,-p.d,-p.d-T,H,null,1);s=b});lid(rm,w,s,N+e,0,-T,H,null,1);
   if(d.plinth){let q=[[0,N]];[...doors.map(o=>[o[0]-.06,o[1]+.06]),...nic,...pr.filter(p=>p.t==='out').map(p=>[p.off,p.off+p.w])].forEach(o=>q=q.flatMap(([a,b])=>[[a,Math.min(b,o[0])],[Math.max(a,o[1]),b]].filter(z=>z[1]-z[0]>.01)));q.forEach(z=>bar(wh,z[0],z[1],0,.07,0,.015));
    pr.filter(p=>p.t==='out').forEach(p=>bar(wh,p.off-.015,p.off+p.w+.015,0,.07,0,p.d+.015));nic.forEach(([a,b,,,p])=>bar(wh,a,b,0,.07,-p.d,-p.d+.015))}
   [[wh,M.white],[dg,M.door],[kn,M.knob],[sk,M.sky],[rm,M.rim]].forEach(([q,mt])=>q.p.length&&gr.add(q.mesh(mt)));
   walls.push(gr);root.add(gr)}
  /* колонны */
  const col=new Geo(),m0=walls[2].children[0].material;d.prs.filter(p=>p.t==='col').forEach(p=>{const[x,y,w,l]=p.box,X=x-d.L/2,Z=y-d.W/2,X2=X+w,Z2=Z+l,q=(a,b)=>[[a/d.L,0],[b/d.L,0],[b/d.L,p.h/H],[a/d.L,p.h/H]];
   col.quad([[X,0,Z2],[X2,0,Z2],[X2,p.h,Z2],[X,p.h,Z2]],q(0,w),[0,0,1]);col.quad([[X,0,Z],[X2,0,Z],[X2,p.h,Z],[X,p.h,Z]],q(w+l,2*w+l),[0,0,-1]);col.quad([[X2,0,Z2],[X2,0,Z],[X2,p.h,Z],[X2,p.h,Z2]],q(w,w+l),[1,0,0]);col.quad([[X,0,Z2],[X,0,Z],[X,p.h,Z],[X,p.h,Z2]],q(2*w+l,2*w+2*l),[-1,0,0]);
   const t=Math.min(p.h,H-.002);col.quad([[X,t,Z],[X2,t,Z],[X2,t,Z2],[X,t,Z2]],q(0,w),[0,1,0])});
  if(col.p.length)root.add(col.mesh(m0,{sel:2,cast:1}));
  const o=d.wins[0]?neg(IN[d.wins[0].wall]):[-1,0,-.6],R=Math.max(d.L,d.W,H);sun.position.set(o[0]*R*.7+R*.35,H+R*1.1,o[2]*R*.7+R*.3);sun.target.position.set(0,0,0);const c=sun.shadow.camera;c.left=c.bottom=-R;c.right=c.top=R;c.near=.1;c.far=R*5;c.updateProjectionMatrix();
  select(sel);resize()}
 function select(s){sel=s;if(line){root.remove(line);line.geometry.dispose();line=null}if(s!==null&&D){const e=.012,q=s==='floor'?[[-D.L/2+e,e,-D.W/2+e],[D.L/2-e,e,-D.W/2+e],[D.L/2-e,e,D.W/2-e],[-D.L/2+e,e,D.W/2-e]]:[P(s,e,e,e),P(s,len(s)-e,e,e),P(s,len(s)-e,D.H-e,e),P(s,e,D.H-e,e)],g=new BufferGeometry();g.setAttribute('position',new Float32BufferAttribute(q.flat(),3));line=new LineLoop(g,M.line);root.add(line)}draw()}
 const fitDist=()=>{const r=Math.hypot(D.L,D.W,D.H)/2,f=cam.fov*Math.PI/360,a=Math.min(1,cam.aspect);return r/Math.sin(Math.atan(Math.tan(f)*a))*(cam.aspect<1?1.02:1.04)};
 function place(){if(!D)return;
  if(view.mode==='top'){cam.fov=40;const d=view.dist*fitDist(),s=Math.sin(view.ph);cam.position.set(Math.sin(view.th)*s*d,D.H*.4+Math.cos(view.ph)*d,Math.cos(view.th)*s*d);cam.lookAt(0,D.H*.4,0)}
  else{cam.fov=cam.aspect<1?Math.min(95,view.fov*1.25):view.fov;const y=Math.min(1.6,D.H*.62);const cx=-D.L*.3;cam.position.set(cx,y,D.W*.36);cam.lookAt(cx+Math.sin(view.yaw)*Math.cos(view.pitch),y+Math.sin(view.pitch),D.W*.36-Math.cos(view.yaw)*Math.cos(view.pitch))}
  cam.updateProjectionMatrix();cam.updateMatrixWorld();
  walls.forEach((g,w)=>{const p=P(w,0,0,0),n=IN[w];g.visible=(cam.position.x-p[0])*n[0]+(cam.position.z-p[2])*n[2]>0});if(line&&sel!=='floor')line.visible=walls[sel].visible}
 const paint=()=>{raf=0;place();gl.render(sc,cam)},draw=()=>{if(!raf&&D)raf=requestAnimationFrame(paint)};
 function resize(){const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;gl.setPixelRatio(Math.min(2,devicePixelRatio||1));gl.setSize(w,h,false);cam.aspect=w/h;draw()}
 function mode(m){view.mode=m;if(m==='top')Object.assign(view,{th:-.55,ph:.85,dist:1});else Object.assign(view,{yaw:.62,pitch:-.14,fov:66});draw()}
 /* внутри страницы: вертикальный жест листает страницу, на весь экран — крутит комнату */
 const embed=v=>{inline=v;canvas.style.touchAction=v?'pan-y':'none';resize()};
 const face3=w=>{const n=IN[w];if(!D)return;if(view.mode==='top'){if((Math.sin(view.th)*n[0]+Math.cos(view.th)*n[2])<.35)view.th=Math.atan2(n[0],n[2])-.4}else view.yaw=Math.atan2(-n[0],n[2]);draw()};
 /* жесты: тянуть — крутить, два пальца или колесо — ближе, короткое нажатие — выбрать поверхность */
 const pt=new Map();let moved=0,gap=0;
 const zoom=k=>{if(view.mode==='top')view.dist=clamp(view.dist*k,.35,1.8);else view.fov=clamp(view.fov*k,30,85);draw()};
 canvas.addEventListener('pointerdown',e=>{e.preventDefault();try{canvas.setPointerCapture(e.pointerId)}catch(x){}pt.set(e.pointerId,[e.clientX,e.clientY]);if(pt.size===1)moved=0;else moved=99;gap=0});
 canvas.addEventListener('pointermove',e=>{const p=pt.get(e.pointerId);if(!p)return;const dx=e.clientX-p[0],dy=e.clientY-p[1];pt.set(e.pointerId,[e.clientX,e.clientY]);
  if(pt.size===2){const[a,b]=[...pt.values()],g=Math.hypot(a[0]-b[0],a[1]-b[1]);if(gap&&g)zoom(gap/g);gap=g;return}
  moved+=Math.abs(dx)+Math.abs(dy);if(moved<6)return;if(view.mode==='top'){view.th-=dx*.008;view.ph=clamp(view.ph-dy*.006,.08,1.5)}else{view.yaw-=dx*.005;view.pitch=clamp(view.pitch+dy*.004,-1.1,1.1)}draw()});
 const up=e=>{if(!pt.delete(e.pointerId))return;gap=0;if(e.type==='pointerup'&&moved<6&&!pt.size){const r=canvas.getBoundingClientRect(),q=new Raycaster();place();q.setFromCamera(new Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),cam);const ob=[];root.children.forEach(c=>{if(c.visible)c.isGroup?ob.push(...c.children):ob.push(c)});const hit=q.intersectObjects(ob.filter(o=>o.isMesh),false).find(h=>h.object.userData.sel!==undefined);if(hit)onPick(hit.object.userData.sel)}};
 canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);
 canvas.addEventListener('wheel',e=>{if(inline&&!e.ctrlKey)return;e.preventDefault();zoom(Math.exp(e.deltaY*.0012))},{passive:false});
 canvas.addEventListener('keydown',e=>{const k={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(k){e.preventDefault();if(view.mode==='top'){view.th+=k[0]*.12;view.ph=clamp(view.ph+k[1]*.08,.08,1.5)}else{view.yaw+=k[0]*.12;view.pitch=clamp(view.pitch-k[1]*.08,-1.1,1.1)}draw()}else if(e.key==='+'||e.key==='=')zoom(.9);else if(e.key==='-')zoom(1.1)});
 new ResizeObserver(resize).observe(canvas);
 const shot=()=>new Promise(r=>{const l=line&&line.visible;if(line)line.visible=false;place();if(line)line.visible=false;sc.background=new Color('#0c2333');gl.render(sc,cam);canvas.toBlob(b=>{sc.background=null;if(line)line.visible=l;draw();r(b)},'image/jpeg',.92)});
 return{set,select,embed,face:face3,mode,resize,shot,view,draw}}
