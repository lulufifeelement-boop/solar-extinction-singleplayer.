(() => {
  'use strict';

  const canvas = document.getElementById('game-canvas');
  const shell = document.getElementById('game-shell');
  const toastStack = document.getElementById('toast-stack');
  const modalLayer = document.getElementById('modal-layer');
  const modalTitle = document.getElementById('modal-title');
  const modalKicker = document.getElementById('modal-kicker');
  const modalContent = document.getElementById('modal-content');
  const $ = (id) => document.getElementById(id);
  const SAVE_KEY = 'solar-extinction-save-v02';
  const WORLD_RADIUS = 180;
  const MAX_HEAT = 1000;
  const WATER_PER_SHOT = 2.5;
  const CELLS_FREQUENCY = 4;
  const PLAYER_SPEED = 5.5;
  const RUN_SPEED = 8.5;

  const v3 = {
    add: (a,b) => [a[0]+b[0],a[1]+b[1],a[2]+b[2]],
    sub: (a,b) => [a[0]-b[0],a[1]-b[1],a[2]-b[2]],
    mul: (a,s) => [a[0]*s,a[1]*s,a[2]*s],
    dot: (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
    cross: (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],
    len: a => Math.hypot(a[0],a[1],a[2]),
    norm: a => { const l=Math.hypot(a[0],a[1],a[2])||1; return [a[0]/l,a[1]/l,a[2]/l]; },
    project: (a,n) => v3.sub(a,v3.mul(n,v3.dot(a,n))),
    lerp: (a,b,t) => v3.add(v3.mul(a,1-t),v3.mul(b,t)),
    rotate: (v,axis,angle) => { const c=Math.cos(angle),s=Math.sin(angle); return v3.add(v3.add(v3.mul(v,c),v3.mul(v3.cross(axis,v),s)),v3.mul(axis,v3.dot(axis,v)*(1-c))); }
  };
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const mat4 = {
    identity: () => new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]),
    perspective: (fovy,aspect,near,far) => {
      const f=1/Math.tan(fovy/2),nf=1/(near-far),o=new Float32Array(16);
      o[0]=f/aspect;o[5]=f;o[10]=(far+near)*nf;o[11]=-1;o[14]=2*far*near*nf;return o;
    },
    lookAt: (eye,center,up) => {
      const z=v3.norm(v3.sub(eye,center));
      let x=v3.norm(v3.cross(up,z)); if(v3.len(x)<1e-4)x=[1,0,0];
      const y=v3.cross(z,x),o=new Float32Array(16);
      o[0]=x[0];o[1]=y[0];o[2]=z[0];o[3]=0;
      o[4]=x[1];o[5]=y[1];o[6]=z[1];o[7]=0;
      o[8]=x[2];o[9]=y[2];o[10]=z[2];o[11]=0;
      o[12]=-v3.dot(x,eye);o[13]=-v3.dot(y,eye);o[14]=-v3.dot(z,eye);o[15]=1;
      return o;
    },
    multiply: (a,b) => {
      const o=new Float32Array(16);
      for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];
      return o;
    }
  };

  const gl = canvas.getContext('webgl2', { antialias:true, alpha:false, powerPreference:'high-performance', preserveDrawingBuffer:false });
  if (!gl) {
    document.body.innerHTML = '<div style="padding:40px;color:#eaf4f5;font:16px system-ui">Для запуска SOLAR EXTINCTION требуется браузер с поддержкой WebGL2. Включите аппаратное ускорение в настройках браузера.</div>';
    return;
  }
  const debugRenderer=gl.getExtension('WEBGL_debug_renderer_info');
  const rendererName=debugRenderer?gl.getParameter(debugRenderer.UNMASKED_RENDERER_WEBGL):'Unknown';
  const softwareRenderer=/swiftshader|llvmpipe|software/i.test(rendererName);
  const touchCapableAtStartup=window.matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0;
  const renderQualityScale=softwareRenderer?0.28:(touchCapableAtStartup?0.78:1.0);

  const vertexSource = `#version 300 es
  precision highp float;
  in vec3 aPosition;
  in vec3 aNormal;
  in vec4 aColor;
  uniform mat4 uViewProjection;
  uniform mat4 uModel;
  uniform mat3 uNormalMatrix;
  uniform float uPointSize;
  out vec3 vWorld;
  out vec3 vNormal;
  out vec3 vLocal;
  out vec4 vColor;
  void main(){
    vec4 world=uModel*vec4(aPosition,1.0);
    vWorld=world.xyz; vNormal=normalize(uNormalMatrix*aNormal); vLocal=aPosition; vColor=aColor;
    gl_Position=uViewProjection*world;
    gl_PointSize=uPointSize;
  }`;
  const fragmentSource = `#version 300 es
  precision highp float;
  in vec3 vWorld; in vec3 vNormal; in vec3 vLocal; in vec4 vColor;
  uniform vec4 uBaseColor;
  uniform vec3 uCamera;
  uniform float uTime;
  uniform float uEmissive;
  uniform int uMode;
  uniform sampler2D uAlbedoAtlas;
  uniform sampler2D uNormalAtlas;
  uniform sampler2D uOrmAtlas;
  uniform int uPbrReady;
  out vec4 outColor;
  float hash31(vec3 p){ p=fract(p*0.1031); p+=dot(p,p.yzx+33.33); return fract((p.x+p.y)*p.z); }
  float noise3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.0-2.0*f); return mix(mix(mix(hash31(i),hash31(i+vec3(1,0,0)),f.x),mix(hash31(i+vec3(0,1,0)),hash31(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash31(i+vec3(0,0,1)),hash31(i+vec3(1,0,1)),f.x),mix(hash31(i+vec3(0,1,1)),hash31(i+vec3(1,1,1)),f.x),f.y),f.z); }
  float fbm(vec3 p){float v=0.0,a=.55;for(int i=0;i<4;i++){v+=a*noise3(p);p*=2.02;a*=.5;}return v;}
  void main(){
    if(uMode==4){ vec2 q=gl_PointCoord*2.0-1.0; float d=dot(q,q); if(d>1.0)discard; float a=smoothstep(1.0,.05,d); outColor=vec4(uBaseColor.rgb,a*uBaseColor.a); return; }
    if(uMode==2){ outColor=vec4(vColor.rgb,uBaseColor.a*vColor.a); return; }
    if(uMode==3){ outColor=vec4(uBaseColor.rgb,uBaseColor.a); return; }
    if(uMode==1){
      vec3 p=normalize(vLocal);
      float n0=noise3(p*8.0+vec3(0.0,uTime*.018,0.0));
      float n1=noise3(p*24.0-vec3(uTime*.026,0.0,uTime*.011));
      float convection=sin((p.x*2.8+p.z*3.4+n0*1.4+n1*.5)*18.0+uTime*.24)*.5+.5;
      float plasma=smoothstep(.20,.83,n0*.54+n1*.30+convection*.22);
      float granules=smoothstep(.36,.82,n1);
      vec3 deep=vec3(.035,.006,.014),red=vec3(.34,.025,.014),orange=vec3(1.0,.19,.018),gold=vec3(1.0,.66,.16),white=vec3(1.0,.9,.57);
      vec3 c=mix(deep,red,smoothstep(.02,.50,plasma));
      c=mix(c,orange,smoothstep(.38,.78,plasma));
      c=mix(c,gold,smoothstep(.72,.96,plasma)*.78);
      c=mix(c,white,granules*.20);
      float spots=fbm(p*3.4+vec3(11.0,4.0,7.0));
      float sunspot=1.0-smoothstep(.08,.22,abs(spots-.47));
      c*=1.0-sunspot*.48;
      float filaments=pow(max(0.0,sin((p.x*8.0+p.y*5.0+p.z*7.0+n1)*66.0+uTime*.35)),18.0);
      c+=vec3(1.0,.43,.09)*filaments*.45;
      float rim=pow(1.0-max(dot(normalize(vNormal),normalize(uCamera-vWorld)),0.0),2.1);
      float limb=pow(max(dot(normalize(vNormal),normalize(uCamera-vWorld)),0.0),.55);
      outColor=vec4((c+vec3(1.0,.12,.012)*rim*.95)*(0.88+limb*.32),1.0); return;
    }
    vec3 n=normalize(vNormal); vec3 l=normalize(vec3(-.35,.82,.38)); vec3 v=normalize(uCamera-vWorld); vec3 materialBase=uBaseColor.rgb*vColor.rgb;
    float diff=max(dot(n,l),0.0); float rim=pow(1.0-max(dot(n,v),0.0),2.3);
    vec3 h=normalize(l+v); float spec=pow(max(dot(n,h),0.0),42.0);
    vec3 col=materialBase*(.30+diff*.70)+vec3(.25,.65,.62)*rim*.18+vec3(1.0)*spec*.22+materialBase*uEmissive;
    if(uMode>=5){
      vec3 wp=vWorld;
      float texRoughness=.48, texMetalness=.18, texAO=1.0;
      if(uPbrReady==1){
        float slot=float(uMode-5); vec2 tileOrigin=vec2(mod(slot,4.0)*.25,floor(slot/4.0)*.5); vec2 tileSize=vec2(.25,.5);
        vec2 uvX=fract(wp.zy*.24)*.965+.017; vec2 uvY=fract(wp.xz*.24)*.965+.017; vec2 uvZ=fract(wp.xy*.24)*.965+.017;
        vec2 tx=tileOrigin+uvX*tileSize, ty=tileOrigin+uvY*tileSize, tz=tileOrigin+uvZ*tileSize;
        vec3 weights=pow(abs(n),vec3(4.0)); weights/=max(weights.x+weights.y+weights.z,.0001);
        vec3 albedo=texture(uAlbedoAtlas,tx).rgb*weights.x+texture(uAlbedoAtlas,ty).rgb*weights.y+texture(uAlbedoAtlas,tz).rgb*weights.z;
        vec3 orm=texture(uOrmAtlas,tx).rgb*weights.x+texture(uOrmAtlas,ty).rgb*weights.y+texture(uOrmAtlas,tz).rgb*weights.z;
        vec3 nx=texture(uNormalAtlas,tx).rgb*2.0-1.0, ny=texture(uNormalAtlas,ty).rgb*2.0-1.0, nz=texture(uNormalAtlas,tz).rgb*2.0-1.0;
        vec3 mappedX=normalize(vec3(nx.z*sign(n.x),nx.y,nx.x));
        vec3 mappedY=normalize(vec3(ny.x,ny.z*sign(n.y),ny.y));
        vec3 mappedZ=normalize(vec3(nz.x,nz.y,nz.z*sign(n.z)));
        vec3 mapped=normalize(mappedX*weights.x+mappedY*weights.y+mappedZ*weights.z);
        n=normalize(mix(n,mapped,.16)); materialBase=albedo*mix(vec3(.96),materialBase,.18); texAO=orm.r; texRoughness=orm.g; texMetalness=orm.b;
        diff=max(dot(n,l),0.0)*mix(.82,1.0,texAO); spec=pow(max(dot(n,h),0.0),mix(92.0,9.0,texRoughness));
      }
      // Smooth multi-scale breakup avoids harsh pixel noise over the authored PBR maps.
      float macro=fbm(wp*1.15);
      float micro=fbm(wp*7.5);
      float grain=noise3(wp*24.0);
      vec3 q=wp*1.65;
      vec3 tile=abs(fract(q)-.5);
      float panelEdge=1.0-smoothstep(.012,.036,min(min(tile.x,tile.y),tile.z));
      float brushed=sin(wp.y*82.0+micro*1.2)*.5+.5;
      float scratches=pow(hash31(floor(wp*vec3(3.0,86.0,3.0))),7.0);
      float wear=smoothstep(.78,.96,grain*.72+macro*.34);
      if(uMode==5){ // ceramic-painted aerospace armor
        vec3 paint=mix(materialBase*.88,materialBase*1.10,micro*.24+grain*.08);
        paint=mix(paint,vec3(.035,.08,.095),panelEdge*.62);
        paint=mix(paint,vec3(.72,.82,.78),wear*.10);
        paint*=.96+brushed*.035; col=paint*(.34+diff*.72)+vec3(1.0)*spec*.32+vec3(.18,.8,.75)*rim*.20;
      } else if(uMode==6){ // brushed titanium / machined alloy
        vec3 metal=mix(materialBase*.82,materialBase*1.16,brushed*.38+micro*.12);
        metal=mix(metal,materialBase*.16,panelEdge*.72);
        metal=mix(metal,vec3(.12,.18,.20),scratches*.12);
        col=metal*(.25+diff*.78)+vec3(1.0)*spec*.58+vec3(.21,.6,.62)*rim*.18;
      } else if(uMode==7){ // translucent glacial crystal with mineral veins
        float veins=pow(1.0-abs(sin((wp.x*3.1+wp.y*2.4+wp.z*2.8+macro)*7.0+micro*4.0)),13.0);
        float crack=pow(1.0-abs(sin((wp.x-wp.z)*19.0+grain*5.0)),22.0);
        vec3 ice=mix(materialBase*.48,materialBase*1.42,macro*.48+micro*.46);
        ice+=vec3(.48,.82,1.0)*(veins*.32+crack*.26);
        float fres=pow(1.0-max(dot(n,v),0.0),2.0);
        col=ice*(.38+diff*.50)+vec3(.58,.88,1.0)*(spec*.42+fres*.48)+vec3(.18,.65,.9)*grain*.07;
      } else if(uMode==8){ // carbon composite
        float weave=mod(floor(wp.x*18.0)+floor(wp.y*18.0)+floor(wp.z*18.0),2.0);
        vec3 carbon=materialBase*(.84+weave*.12+grain*.025);
        carbon=mix(carbon,carbon*.2,panelEdge*.58);
        col=carbon*(.32+diff*.65)+vec3(.8,.95,1.0)*spec*.26;
      } else if(uMode==9){ // rubber / thermal seal
        float pores=noise3(wp*36.0);
        float grooves=1.0-smoothstep(.02,.10,abs(fract(wp.y*12.0)-.5));
        vec3 rubber=materialBase*(.91+pores*.12-grooves*.10);
        col=rubber*(.34+diff*.55)+vec3(.1,.2,.22)*rim*.08;
      } else if(uMode==10){ // safety coating with chipped PBR paint
        float stripe=uPbrReady==1?0.0:step(.5,fract((wp.x+wp.y+wp.z)*1.8));
        vec3 hazard=materialBase*(.96+stripe*.08);
        hazard=mix(hazard,vec3(.025,.045,.052),panelEdge*.50);
        hazard=mix(hazard,vec3(.34,.38,.35),wear*.08);
        col=hazard*(.35+diff*.7)+vec3(1.0)*spec*.16;
      } else if(uMode==11){ // coated glass / visor
        vec3 glass=mix(materialBase*.55,materialBase*1.35,micro*.55+grain*.18);
        float fres=pow(1.0-max(dot(n,v),0.0),2.8);
        col=glass*(.23+diff*.28)+vec3(.22,.86,.92)*(fres*.75+spec*.55)+vec3(.02,.12,.17);
      }
      col+=materialBase*uEmissive;
    }
    outColor=vec4(col,uBaseColor.a*vColor.a);
  }`;

  function compileShader(type, source) {
    const sh=gl.createShader(type); gl.shaderSource(sh,source); gl.compileShader(sh);
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)){const msg=gl.getShaderInfoLog(sh);gl.deleteShader(sh);throw new Error(msg);}
    return sh;
  }
  function createProgram(vs,fs){const p=gl.createProgram();gl.attachShader(p,compileShader(gl.VERTEX_SHADER,vs));gl.attachShader(p,compileShader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));return p;}
  let program;
  try { program=createProgram(vertexSource,fragmentSource); } catch(err) { console.error(err); toast('Ошибка инициализации 3D-шейдера','warn'); return; }
  gl.useProgram(program);
  const loc={pos:gl.getAttribLocation(program,'aPosition'),normal:gl.getAttribLocation(program,'aNormal'),color:gl.getAttribLocation(program,'aColor'),vp:gl.getUniformLocation(program,'uViewProjection'),model:gl.getUniformLocation(program,'uModel'),normalMat:gl.getUniformLocation(program,'uNormalMatrix'),base:gl.getUniformLocation(program,'uBaseColor'),camera:gl.getUniformLocation(program,'uCamera'),time:gl.getUniformLocation(program,'uTime'),emissive:gl.getUniformLocation(program,'uEmissive'),mode:gl.getUniformLocation(program,'uMode'),pointSize:gl.getUniformLocation(program,'uPointSize')};
  const pbrLoc={albedo:gl.getUniformLocation(program,'uAlbedoAtlas'),normal:gl.getUniformLocation(program,'uNormalAtlas'),orm:gl.getUniformLocation(program,'uOrmAtlas'),ready:gl.getUniformLocation(program,'uPbrReady')};
  let pbrTexturesReady=false;const pbrTextureObjects=[];
  function loadPbrAtlas(){
    if(location.protocol==='about:'||location.protocol==='file:')return;
    const maxTextureSize=gl.getParameter(gl.MAX_TEXTURE_SIZE)||2048;
    let coarsePointer=false;try{coarsePointer=window.matchMedia('(pointer:coarse)').matches;}catch(e){}
    const memoryGB=Number(navigator.deviceMemory||0);
    const useMobileAtlas=softwareRenderer||maxTextureSize<4096||coarsePointer||(memoryGB>0&&memoryGB<6);
    const suffix=useMobileAtlas?'_mobile':'';
    const files=useMobileAtlas?['pbr_atlas_basecolor_mobile.webp','pbr_atlas_normal_mobile.webp','pbr_atlas_orm_mobile.webp']:['pbr_atlas_basecolor.png','pbr_atlas_normal.png','pbr_atlas_orm.png'];
    Promise.all(files.map(file=>new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('PBR texture load failed: '+file));img.src='./assets/materials/'+file;}))).then(images=>{
      images.forEach((img,i)=>{const tex=gl.createTexture();gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.generateMipmap(gl.TEXTURE_2D);pbrTextureObjects.push(tex);});
      gl.useProgram(program);gl.uniform1i(pbrLoc.albedo,0);gl.uniform1i(pbrLoc.normal,1);gl.uniform1i(pbrLoc.orm,2);pbrTexturesReady=true;window.__SOLAR_EXTINCTION_PBR_READY__=true;window.__SOLAR_EXTINCTION_PBR_VARIANT__=useMobileAtlas?'2K ADAPTIVE':'4K DESKTOP';toast('PBR МАТЕРИАЛЫ ЗАГРУЖЕНЫ · '+(useMobileAtlas?'2K ADAPTIVE':'4K DESKTOP'));
    }).catch(err=>{console.warn(err);window.__SOLAR_EXTINCTION_PBR_READY__=false;toast('PBR АТЛАС НЕДОСТУПЕН · ВКЛЮЧЁН ПРОЦЕДУРНЫЙ РЕЖИМ','warn');});
  }
  loadPbrAtlas();

  function createMesh(positions,normals,colors,indices,usage=gl.STATIC_DRAW){
    const vao=gl.createVertexArray();gl.bindVertexArray(vao);
    const p=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,p);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(positions),usage);gl.enableVertexAttribArray(loc.pos);gl.vertexAttribPointer(loc.pos,3,gl.FLOAT,false,0,0);
    const n=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,n);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(normals),usage);gl.enableVertexAttribArray(loc.normal);gl.vertexAttribPointer(loc.normal,3,gl.FLOAT,false,0,0);
    const c=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,c);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(colors||Array(positions.length/3).fill(1).flatMap(()=>[1,1,1,1])),usage);gl.enableVertexAttribArray(loc.color);gl.vertexAttribPointer(loc.color,4,gl.FLOAT,false,0,0);
    let ib=null;if(indices){ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(indices),usage);}
    gl.bindVertexArray(null);return {vao,p,n,c,ib,count:indices?indices.length:positions.length/3,mode:gl.TRIANGLES,positions:new Float32Array(positions),normals:new Float32Array(normals),colors:new Float32Array(colors||Array(positions.length/3).fill(1).flatMap(()=>[1,1,1,1])),indices:indices?new Uint32Array(indices):null};
  }
  function updateColorBuffer(mesh, colors){gl.bindBuffer(gl.ARRAY_BUFFER,mesh.c);gl.bufferSubData(gl.ARRAY_BUFFER,0,new Float32Array(colors));}
  function createUVSphere(lat=32,lon=48){const p=[],n=[],c=[],idx=[];for(let y=0;y<=lat;y++){const v=y/lat,phi=v*Math.PI;for(let x=0;x<=lon;x++){const u=x/lon,theta=u*Math.PI*2;const nx=-Math.cos(theta)*Math.sin(phi),ny=Math.cos(phi),nz=Math.sin(theta)*Math.sin(phi);p.push(nx,ny,nz);n.push(nx,ny,nz);c.push(1,1,1,1);}}for(let y=0;y<lat;y++)for(let x=0;x<lon;x++){const a=y*(lon+1)+x,b=a+lon+1;idx.push(a,b,a+1,b,b+1,a+1);}return createMesh(p,n,c,idx);}
  function createCube(){const p=[],n=[],c=[],idx=[];const faces=[[[0,0,1],[-.5,-.5,.5],[.5,-.5,.5],[.5,.5,.5],[-.5,.5,.5]],[[0,0,-1],[.5,-.5,-.5],[-.5,-.5,-.5],[-.5,.5,-.5],[.5,.5,-.5]],[[1,0,0],[.5,-.5,.5],[.5,-.5,-.5],[.5,.5,-.5],[.5,.5,.5]],[[-1,0,0],[-.5,-.5,-.5],[-.5,.5,-.5],[-.5,.5,.5],[-.5,-.5,.5]],[[0,1,0],[-.5,.5,.5],[.5,.5,.5],[.5,.5,-.5],[-.5,.5,-.5]],[[0,-1,0],[-.5,-.5,-.5],[.5,-.5,-.5],[.5,-.5,.5],[-.5,-.5,.5]]];for(const f of faces){const start=p.length/3;for(let i=1;i<5;i++){p.push(...f[i]);n.push(...f[0]);c.push(1,1,1,1);}idx.push(start,start+1,start+2,start,start+2,start+3);}return createMesh(p,n,c,idx);}
  function createBeveledBox(bevel=.065,segments=6){
    const p=[],n=[],c=[],idx=[],r=clamp(bevel,.015,.18),inner=.5-r;
    const faces=[
      {n:[1,0,0],u:[0,0,-1],v:[0,1,0]},{n:[-1,0,0],u:[0,0,1],v:[0,1,0]},
      {n:[0,1,0],u:[1,0,0],v:[0,0,-1]},{n:[0,-1,0],u:[1,0,0],v:[0,0,1]},
      {n:[0,0,1],u:[1,0,0],v:[0,1,0]},{n:[0,0,-1],u:[-1,0,0],v:[0,1,0]}
    ];
    for(const face of faces){const base=p.length/3;for(let y=0;y<=segments;y++)for(let x=0;x<=segments;x++){
      const a=x/segments-.5,b=y/segments-.5,raw=[face.n[0]*.5+face.u[0]*a+face.v[0]*b,face.n[1]*.5+face.u[1]*a+face.v[1]*b,face.n[2]*.5+face.u[2]*a+face.v[2]*b];
      const core=raw.map(q=>clamp(q,-inner,inner)),delta=v3.sub(raw,core),len=v3.len(delta),normal=len>1e-6?v3.mul(delta,1/len):face.n,point=v3.add(core,v3.mul(normal,r));
      p.push(...point);n.push(...normal);c.push(1,1,1,1);
    }
    for(let y=0;y<segments;y++)for(let x=0;x<segments;x++){const a=base+y*(segments+1)+x,b=a+segments+1;idx.push(a,a+1,b,a+1,b+1,b);}}
    return createMesh(p,n,c,idx);
  }
  function createLathe(profile,segments=64){
    const p=[],n=[],c=[],idx=[];
    for(let j=0;j<profile.length;j++){
      const prev=profile[Math.max(0,j-1)],next=profile[Math.min(profile.length-1,j+1)],dr=next[0]-prev[0],dy=next[1]-prev[1];
      for(let i=0;i<=segments;i++){const a=i/segments*Math.PI*2,cs=Math.cos(a),sn=Math.sin(a),nn=v3.norm([dy*cs,-dr,dy*sn]);p.push(profile[j][0]*cs,profile[j][1],profile[j][0]*sn);n.push(...nn);c.push(1,1,1,1);}
    }
    for(let j=0;j<profile.length-1;j++)for(let i=0;i<segments;i++){const a=j*(segments+1)+i,b=a+segments+1;idx.push(a,b,a+1,a+1,b,b+1);}
    return createMesh(p,n,c,idx);
  }
  function createCylinder(segments=32){const p=[],n=[],c=[],idx=[];for(let i=0;i<=segments;i++){const a=i/segments*Math.PI*2,x=Math.cos(a),z=Math.sin(a);p.push(x,-.5,z,x,.5,z);n.push(x,0,z,x,0,z);c.push(1,1,1,1,1,1,1,1);}for(let i=0;i<segments;i++){const a=i*2,b=a+1,c0=a+2,d=a+3;idx.push(a,b,c0,b,d,c0);}let base=p.length/3;p.push(0,-.5,0);n.push(0,-1,0);c.push(1,1,1,1);for(let i=0;i<segments;i++)idx.push(base,i*2,(i+1)*2);base=p.length/3;p.push(0,.5,0);n.push(0,1,0);c.push(1,1,1,1);for(let i=0;i<segments;i++)idx.push(base,(i+1)*2+1,i*2+1);return createMesh(p,n,c,idx);}
  function createCone(segments=6){const p=[],n=[],c=[],idx=[];for(let i=0;i<segments;i++){const a=i/segments*Math.PI*2,b=(i+1)/segments*Math.PI*2;const p0=[Math.cos(a),-.5,Math.sin(a)],p1=[Math.cos(b),-.5,Math.sin(b)],tip=[0,.5,0];const nn=v3.norm(v3.cross(v3.sub(p1,p0),v3.sub(tip,p0)));const s=p.length/3;p.push(...p0,...p1,...tip);n.push(...nn,...nn,...nn);c.push(1,1,1,1,1,1,1,1,1,1,1,1);idx.push(s,s+1,s+2);}return createMesh(p,n,c,idx);}
  function createTorus(major=0.5,minor=0.12,majorSeg=40,tubeSeg=12){const p=[],n=[],c=[],idx=[];for(let i=0;i<=majorSeg;i++){const u=i/majorSeg*Math.PI*2;for(let j=0;j<=tubeSeg;j++){const v=j/tubeSeg*Math.PI*2;const rr=major+minor*Math.cos(v);const x=rr*Math.cos(u),y=minor*Math.sin(v),z=rr*Math.sin(u);const nn=v3.norm([Math.cos(v)*Math.cos(u),Math.sin(v),Math.cos(v)*Math.sin(u)]);p.push(x,y,z);n.push(...nn);c.push(1,1,1,1);}}for(let i=0;i<majorSeg;i++)for(let j=0;j<tubeSeg;j++){const a=i*(tubeSeg+1)+j,b=(i+1)*(tubeSeg+1)+j;idx.push(a,b,a+1,b,b+1,a+1);}return createMesh(p,n,c,idx);}
  function createCrystal(sides=7){const p=[],n=[],c=[],idx=[];const ys=[-.5,-.28,.16,.5],rs=[.55,.47,.29,0];for(let j=0;j<ys.length-1;j++){for(let i=0;i<sides;i++){const a=i/sides*Math.PI*2,b=(i+1)/sides*Math.PI*2;const wob=Math.sin(i*12.31+j*4.17)*.055;const p0=[Math.cos(a)*(rs[j]+wob),ys[j],Math.sin(a)*(rs[j]+wob)],p1=[Math.cos(b)*(rs[j]+Math.sin((i+1)*12.31+j*4.17)*.055),ys[j],Math.sin(b)*(rs[j]+Math.sin((i+1)*12.31+j*4.17)*.055)],p2=[Math.cos(b)*rs[j+1],ys[j+1],Math.sin(b)*rs[j+1]],p3=[Math.cos(a)*rs[j+1],ys[j+1],Math.sin(a)*rs[j+1]];const start=p.length/3;const nn=v3.norm(v3.cross(v3.sub(p1,p0),v3.sub(p2,p0)));p.push(...p0,...p1,...p2,...p0,...p2,...p3);for(let k=0;k<6;k++){n.push(...nn);c.push(1,1,1,1);}idx.push(start,start+1,start+2,start+3,start+4,start+5);}}return createMesh(p,n,c,idx);}
  function createRingPipe(){return createTorus(.5,.10,40,12);}
  const meshes={sphere:createUVSphere(),cube:createCube(),bevelCube:createBeveledBox(.065,6),cylinder:createCylinder(40),hexBolt:createCylinder(6),pressureVessel:createLathe([[0,-.5],[.30,-.5],[.39,-.47],[.47,-.39],[.50,-.29],[.50,.29],[.47,.39],[.39,.47],[.30,.5],[0,.5]],64),weaponBarrel:createLathe([[0,-.5],[.30,-.5],[.42,-.45],[.36,-.16],[.27,.14],[.24,.40],[.30,.46],[.30,.5],[0,.5]],48),cone:createCone(),torus:createRingPipe(),crystal:createCrystal(10)};

  function makeIcosphereCells(freq){
    const t=(1+Math.sqrt(5))/2;
    const baseVerts=[[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]].map(v3.norm);
    const faces=[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];
    const verts=[],map=new Map(),triangles=[];
    function vertex(a){const key=a.map(x=>Math.round(x*1e5)).join(',');if(map.has(key))return map.get(key);const id=verts.length;verts.push(v3.norm(a));map.set(key,id);return id;}
    for(const f of faces){const A=baseVerts[f[0]],B=baseVerts[f[1]],C=baseVerts[f[2]],g=[];for(let i=0;i<=freq;i++){g[i]=[];for(let j=0;j<=freq-i;j++){const point=v3.norm(v3.add(v3.add(v3.mul(A,(freq-i-j)/freq),v3.mul(B,i/freq)),v3.mul(C,j/freq)));g[i][j]=vertex(point);}}
      for(let i=0;i<freq;i++)for(let j=0;j<freq-i;j++){triangles.push([g[i][j],g[i+1][j],g[i][j+1]]);if(i+j<freq-1)triangles.push([g[i+1][j],g[i+1][j+1],g[i][j+1]]);}
    }
    const around=Array.from({length:verts.length},()=>[]);
    for(const tri of triangles){const fc=v3.norm(v3.add(v3.add(verts[tri[0]],verts[tri[1]]),verts[tri[2]]));for(const id of tri)around[id].push(fc);}
    const cells=verts.map((center,id)=>{const axis=Math.abs(center[1])<.9?[0,1,0]:[1,0,0];const tx=v3.norm(v3.cross(axis,center)),ty=v3.cross(center,tx);const corners=around[id].map(p=>{const tang=v3.project(p,center);return {p,angle:Math.atan2(v3.dot(tang,ty),v3.dot(tang,tx))};}).sort((a,b)=>a.angle-b.angle).map(x=>x.p);return {id,dir:center,corners,heat:MAX_HEAT,wet:0};});
    return cells;
  }
  const cells=makeIcosphereCells(CELLS_FREQUENCY);
  const solarGeo={positions:[],normals:[],colors:[],ranges:[],indices:[]};
  function cellColor(cell){if(cell.heat<=0)return [0.055,0.24,0.23,.82];if(cell.wet>0)return [.11,.43,.48,.55];const t=1-cell.heat/MAX_HEAT;return [.55+t*.12,.16+t*.08,.045,.11];}
  function buildCellMesh(){solarGeo.positions=[];solarGeo.normals=[];solarGeo.colors=[];solarGeo.ranges=[];for(const cell of cells){const start=solarGeo.positions.length/3;const center=v3.mul(cell.dir,WORLD_RADIUS*1.006);const col=cellColor(cell);for(let i=0;i<cell.corners.length;i++){const a=v3.mul(cell.corners[i],WORLD_RADIUS*1.006),b=v3.mul(cell.corners[(i+1)%cell.corners.length],WORLD_RADIUS*1.006);for(const q of [center,a,b]){solarGeo.positions.push(...q);solarGeo.normals.push(...v3.norm(q));solarGeo.colors.push(...col);}}solarGeo.ranges.push({start,count:cell.corners.length*3});}}
  buildCellMesh();
  const cellMesh=createMesh(solarGeo.positions,solarGeo.normals,solarGeo.colors,null,gl.DYNAMIC_DRAW);
  const linePositions=[],lineNormals=[],lineColors=[];const edgeSet=new Set();
  for(const cell of cells){for(let i=0;i<cell.corners.length;i++){const a=cell.corners[i],b=cell.corners[(i+1)%cell.corners.length];const ka=a.map(x=>Math.round(x*1e4)).join(','),kb=b.map(x=>Math.round(x*1e4)).join(','),key=ka<kb?ka+'|'+kb:kb+'|'+ka;if(edgeSet.has(key))continue;edgeSet.add(key);for(const p of [a,b]){const q=v3.mul(p,WORLD_RADIUS*1.009);linePositions.push(...q);lineNormals.push(...p);lineColors.push(.15,.16,.13,.42);}}}
  const lineVao=gl.createVertexArray();gl.bindVertexArray(lineVao);const lp=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,lp);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(linePositions),gl.STATIC_DRAW);gl.enableVertexAttribArray(loc.pos);gl.vertexAttribPointer(loc.pos,3,gl.FLOAT,false,0,0);const ln=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,ln);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(lineNormals),gl.STATIC_DRAW);gl.enableVertexAttribArray(loc.normal);gl.vertexAttribPointer(loc.normal,3,gl.FLOAT,false,0,0);const lc=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,lc);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(lineColors),gl.STATIC_DRAW);gl.enableVertexAttribArray(loc.color);gl.vertexAttribPointer(loc.color,4,gl.FLOAT,false,0,0);gl.bindVertexArray(null);const lineCount=linePositions.length/3;

  const startN=[0,1,0];
  const player={n:[...startN],heading:[0,0,-1],health:100,heat:12,water:36,maxWater:60,iceRU:0,mineHits:0,credits:40,weaponLevel:1,shieldLevel:1,damageLevel:1,alive:true,elevation:0,jumpVelocity:0,walkPhase:0,lastFire:-99,lastMine:-99,shotCount:0,sectorReward:[],deaths:0};
  const startBasis=()=>makeBasis(startN,[0,0,-1]);
  function makeBasis(up,forward){const u=v3.norm(up);let f=v3.norm(v3.project(forward,u));if(v3.len(f)<.0001)f=[0,0,-1];const r=v3.norm(v3.cross(f,u));f=v3.norm(v3.cross(u,r));return {right:r,up:u,forward:f};}
  function surfaceNAt(origin,dir,distance){const d=v3.norm(v3.project(dir,origin));return v3.norm(v3.add(v3.mul(origin,Math.cos(distance/WORLD_RADIUS)),v3.mul(d,Math.sin(distance/WORLD_RADIUS))));}
  const basis0=startBasis();
  const stationN=surfaceNAt(startN,basis0.right,7.5);
  const iceN=surfaceNAt(startN,basis0.forward,12.0);
  const stationBasis=makeBasis(stationN,basis0.forward);
  const iceBasis=makeBasis(iceN,basis0.forward);

  // Walkable world uses a small set of non-overlapping footprint colliders.
  // Treat the station and ice extractor as solid facilities, not dozens of overlapping spheres.
  const surfaceObstacles=[
    {n:stationN,radius:4.05,name:'комплекс станции'},
    {n:iceN,radius:2.70,name:'ледяной экстрактор'}
  ];
  const skimmerN=surfaceNAt(stationN,stationBasis.right,6.35);
  surfaceObstacles.push({n:skimmerN,radius:1.28,name:'сервисный транспорт'});
  let baseWater=32;
  let totalIceDelivered=0,totalWaterRefilled=0;
  let turret=null;
  let totalCooling=0;
  let completedCells=0;
  let elapsed=0;
  let savedAt=0;
  let soundOn=false;
  let audioContext=null;
  let firing=false;
  let currentAimCell=-1;
  let aiRunning=false;
  let aiStop=false;
  let lastAgentReport=[];
  let lastToast=0;
  let modalKind='';
  let mutedAudio=null;

  function updateCellMesh(){const colors=[];for(const cell of cells){const col=cellColor(cell);for(let j=0;j<cell.corners.length*3;j++)colors.push(...col);}updateColorBuffer(cellMesh,colors);}
  function nearestCell(dir){let best=-1,score=-Infinity;for(let i=0;i<cells.length;i++){const d=v3.dot(cells[i].dir,dir);if(d>score){score=d;best=i;}}return best;}
  function currentPosition(){return v3.mul(player.n,WORLD_RADIUS+player.elevation);}
  function playerBasis(){return makeBasis(player.n,player.heading);}
  function angularDistance(a,b){return Math.acos(clamp(v3.dot(a,b),-1,1))*WORLD_RADIUS;}
  function hasClearAim(){return currentAimCell>=0&&cells[currentAimCell].heat>0;}

  const meshesToDelete=[];
  const stars=Array.from({length:150},(_,i)=>{const y=1-2*(i+.5)/150,rad=Math.sqrt(1-y*y),a=i*2.399963;return [Math.cos(a)*rad*720,y*720,Math.sin(a)*rad*720];});
  const starPositions=[],starNormals=[],starColors=[];for(const p of stars){starPositions.push(...p);starNormals.push(0,1,0);starColors.push(.43,.62,.68,.65);} 
  const starMesh=createMesh(starPositions,starNormals,starColors,null);

  function modelMatrix(position,basis,scale){const r=basis.right,u=basis.up,f=basis.forward;return new Float32Array([r[0]*scale[0],r[1]*scale[0],r[2]*scale[0],0,u[0]*scale[1],u[1]*scale[1],u[2]*scale[1],0,f[0]*scale[2],f[1]*scale[2],f[2]*scale[2],0,position[0],position[1],position[2],1]);}
  function normalMatrix(basis,scale){const r=basis.right,u=basis.up,f=basis.forward;return new Float32Array([r[0]/scale[0],r[1]/scale[0],r[2]/scale[0],u[0]/scale[1],u[1]/scale[1],u[2]/scale[1],f[0]/scale[2],f[1]/scale[2],f[2]/scale[2]]);}
  const identityBasis={right:[1,0,0],up:[0,1,0],forward:[0,0,1]};
  let collectingModels=false;
  const modelBatches=new Map(),modelBatchMeshes=new Map();
  function beginModelBatch(){modelBatches.clear();collectingModels=true;}
  function collectModel(mesh,position,basis,scale,color,mode,emissive){
    const effectiveScale=mesh===meshes.torus?[scale[0]*2,scale[1]*10,scale[2]*2]:scale;
    const key=mode+'|'+emissive;
    let g=modelBatches.get(key);if(!g){g={mode,emissive,p:[],n:[],c:[],i:[]};modelBatches.set(key,g);}
    const base=g.p.length/3,r=basis.right,u=basis.up,f=basis.forward;
    const ps=mesh.positions,ns=mesh.normals;
    for(let k=0;k<ps.length;k+=3){const x=ps[k]*effectiveScale[0],y=ps[k+1]*effectiveScale[1],z=ps[k+2]*effectiveScale[2];g.p.push(position[0]+r[0]*x+u[0]*y+f[0]*z,position[1]+r[1]*x+u[1]*y+f[1]*z,position[2]+r[2]*x+u[2]*y+f[2]*z);const nx=ns[k]/effectiveScale[0],ny=ns[k+1]/effectiveScale[1],nz=ns[k+2]/effectiveScale[2];const nn=v3.norm([r[0]*nx+u[0]*ny+f[0]*nz,r[1]*nx+u[1]*ny+f[1]*nz,r[2]*nx+u[2]*ny+f[2]*nz]);g.n.push(...nn);g.c.push(color[0],color[1],color[2],color[3]??1);}
    for(let k=0;k<mesh.indices.length;k++)g.i.push(base+mesh.indices[k]);
  }
  function uploadModelBatch(groups,cache){
    for(const [key,g] of groups){let m=cache.get(key);const p=new Float32Array(g.p),n=new Float32Array(g.n),c=new Float32Array(g.c),i=new Uint32Array(g.i);
      if(!m){m=createMesh(p,n,c,i,gl.DYNAMIC_DRAW);cache.set(key,m);}
      else{gl.bindBuffer(gl.ARRAY_BUFFER,m.p);if(m.positions.length===p.length)gl.bufferSubData(gl.ARRAY_BUFFER,0,p);else{gl.bufferData(gl.ARRAY_BUFFER,p,gl.DYNAMIC_DRAW);m.positions=p;}
        gl.bindBuffer(gl.ARRAY_BUFFER,m.n);if(m.normals.length===n.length)gl.bufferSubData(gl.ARRAY_BUFFER,0,n);else{gl.bufferData(gl.ARRAY_BUFFER,n,gl.DYNAMIC_DRAW);m.normals=n;}
        gl.bindBuffer(gl.ARRAY_BUFFER,m.c);if(m.colors.length===c.length)gl.bufferSubData(gl.ARRAY_BUFFER,0,c);else{gl.bufferData(gl.ARRAY_BUFFER,c,gl.DYNAMIC_DRAW);m.colors=c;}
        // ELEMENT_ARRAY_BUFFER binding belongs to the VAO. Bind the cached VAO before resizing it.
        gl.bindVertexArray(m.vao);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.ib);if(m.indices.length===i.length)gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER,0,i);else{gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,i,gl.DYNAMIC_DRAW);m.indices=i;}m.count=i.length;gl.bindVertexArray(null);}
    }
  }
  function renderModelBatch(cache,groups){
    for(const [key,g] of groups){const m=cache.get(key);if(!m)continue;gl.uniformMatrix4fv(loc.model,false,mat4.identity());gl.uniformMatrix3fv(loc.normalMat,false,new Float32Array([1,0,0,0,1,0,0,0,1]));gl.uniform4fv(loc.base,[1,1,1,1]);gl.uniform1i(loc.mode,g.mode);gl.uniform1f(loc.emissive,g.emissive);gl.bindVertexArray(m.vao);gl.drawElements(gl.TRIANGLES,m.count,gl.UNSIGNED_INT,0);}
  }
  function flushModelBatch(){collectingModels=false;uploadModelBatch(modelBatches,modelBatchMeshes);renderModelBatch(modelBatchMeshes,modelBatches);}
  const staticModelMeshes=new Map(),staticModelGroups=new Map();
  function buildStaticEnvironment(){beginModelBatch();drawBase(0);drawArmoryRack();drawIceNode(0);drawWaterSkimmer(0);drawSurveyDrone(0);collectingModels=false;for(const [k,v] of modelBatches)staticModelGroups.set(k,{mode:v.mode,emissive:v.emissive});uploadModelBatch(modelBatches,staticModelMeshes);modelBatches.clear();}

  function draw(mesh,position,basis,scale,color,mode=0,emissive=0){if(collectingModels){collectModel(mesh,position,basis,scale,color,mode,emissive);return;}if(mesh===meshes.torus)scale=[scale[0]*2,scale[1]*10,scale[2]*2];const m=modelMatrix(position,basis,scale);gl.uniformMatrix4fv(loc.model,false,m);gl.uniformMatrix3fv(loc.normalMat,false,normalMatrix(basis,scale));gl.uniform4fv(loc.base,color);gl.uniform1i(loc.mode,mode);gl.uniform1f(loc.emissive,emissive);gl.bindVertexArray(mesh.vao);gl.drawElements(gl.TRIANGLES,mesh.count,gl.UNSIGNED_INT,0);}
  function drawRaw(mesh,count,mode,model=mat4.identity(),basis=identityBasis,scale=[1,1,1],color=[1,1,1,1]){gl.uniformMatrix4fv(loc.model,false,model);gl.uniformMatrix3fv(loc.normalMat,false,normalMatrix(basis,scale));gl.uniform4fv(loc.base,color);gl.uniform1i(loc.mode,mode);gl.uniform1f(loc.emissive,0);gl.bindVertexArray(mesh.vao);gl.drawArrays(mode===4?gl.POINTS:gl.TRIANGLES,0,count);}
  function pointOnSurface(n,extra=0){return v3.mul(n,WORLD_RADIUS+extra);}
  function segmentBasis(from,to){const axis=v3.norm(v3.sub(to,from));let ref=Math.abs(axis[1])<.9?[0,1,0]:[1,0,0];const right=v3.norm(v3.cross(ref,axis)),forward=v3.norm(v3.cross(right,axis));return {right,up:axis,forward};}
  function drawSegment(from,to,radius,color){const mid=v3.mul(v3.add(from,to),.5),len=v3.len(v3.sub(to,from));draw(meshes.cylinder,mid,segmentBasis(from,to),[radius,len,radius],color);draw(meshes.sphere,from,identityBasis,[radius,radius,radius],color);draw(meshes.sphere,to,identityBasis,[radius,radius,radius],color);}

  function offset(p,b,x,y,z){return v3.add(p,v3.add(v3.mul(b.right,x),v3.add(v3.mul(b.up,y),v3.mul(b.forward,z))));}
  function drawBolt(p,b,scale=.055,color=[.56,.72,.72,1]){draw(meshes.hexBolt, p, b,[scale,scale*.34,scale],color,6);draw(meshes.sphere,offset(p,b,0,scale*.2,0),b,[scale*.16,scale*.08,scale*.16],[.09,.15,.17,1],6);}
  function drawPanel(p,b,sx,sy,sz,color=[.13,.25,.29,1],mode=5){draw(meshes.bevelCube,p,b,[sx,sy,sz],color,mode);draw(meshes.bevelCube,offset(p,b,0,sy*.52,0),b,[sx*.88,sy*.08,sz*.84],[.055,.11,.13,1],6);}
  function drawPipe(a,b,r=.075,color=[.12,.33,.36,1],mode=6){const len=v3.len(v3.sub(b,a));draw(meshes.cylinder,v3.mul(v3.add(a,b),.5),segmentBasis(a,b),[r,len,r],color,mode);draw(meshes.torus,a,segmentBasis(a,b),[r*1.5,r*.5,r*1.5],color,6);draw(meshes.torus,b,segmentBasis(a,b),[r*1.5,r*.5,r*1.5],color,6);}
  function drawWorld(time){
    const center=[0,0,0];
    draw(meshes.sphere,center,identityBasis,[WORLD_RADIUS,WORLD_RADIUS,WORLD_RADIUS],[1,.3,.06,1],1,.24);
    // layered atmospheric corona and chromatic limb
    draw(meshes.sphere,center,identityBasis,[WORLD_RADIUS*1.008,WORLD_RADIUS*1.008,WORLD_RADIUS*1.008],[1,.16,.025,.12],3,.08);
    gl.uniformMatrix4fv(loc.model,false,mat4.identity());gl.uniformMatrix3fv(loc.normalMat,false,new Float32Array([1,0,0,0,1,0,0,0,1]));gl.uniform1i(loc.mode,2);gl.uniform4fv(loc.base,[1,1,1,.95]);gl.uniform1f(loc.emissive,0);gl.bindVertexArray(cellMesh.vao);gl.drawArrays(gl.TRIANGLES,0,cellMesh.count);
    gl.uniformMatrix4fv(loc.model,false,mat4.identity());gl.uniformMatrix3fv(loc.normalMat,false,new Float32Array([1,0,0,0,1,0,0,0,1]));gl.uniform1i(loc.mode,3);gl.uniform4fv(loc.base,[.12,.20,.18,.54]);gl.bindVertexArray(lineVao);gl.drawArrays(gl.LINES,0,lineCount);
    renderModelBatch(staticModelMeshes,staticModelGroups);
    drawSolarProminences(time);
    drawNavigationBeacon(iceN,[.16,.72,1.0,1],time,0);
    drawNavigationBeacon(stationN,[.12,1.0,.72,1],time,1);
    beginModelBatch();if(turret)drawTurret(time);drawPlayer(time);flushModelBatch();
    drawParticles();drawStarfield();
  }
  function drawSolarProminences(time){
    // Magnetic plasma loops. Each arch sits on the visible forward hemisphere and
    // uses a sideways tangent so it reads as a curved flame, not a vertical beam.
    const arcs=[
      {n:[0,.985,-.17],f:[1,0,0],length:13.0,height:11.5,phase:.2},
      {n:[.34,.91,-.22],f:[.93,0,.36],length:9.0,height:8.0,phase:1.7},
      {n:[-.38,.90,-.20],f:[.92,0,-.39],length:9.4,height:8.6,phase:3.1},
      {n:[.68,.69,-.24],f:[.34,0,.94],length:7.6,height:6.8,phase:4.4}
    ];
    for(let k=0;k<arcs.length;k++){
      const a=arcs[k],normal=v3.norm(a.n),forward=v3.norm(v3.project(a.f,normal));
      let previous=null;
      for(let i=0;i<=16;i++){
        const t=i/16,along=(t-.5)*a.length,surface=surfaceNAt(normal,forward,along);
        const pulse=Math.sin(time*1.35+a.phase+t*4.4);
        const rise=Math.pow(Math.sin(Math.PI*t),.82);
        const height=.3+rise*a.height*(.84+.13*pulse);
        const point=v3.mul(surface,WORLD_RADIUS+height);
        if(previous){
          const mid=v3.mul(v3.add(previous,point),.5),len=v3.len(v3.sub(point,previous));
          const taper=Math.max(.08,Math.sin(Math.PI*t));
          const radius=.12+.18*taper;
          const heat=.5+.5*Math.sin(time*2.0+a.phase+t*5.0);
          const colour=[1,.09+.40*heat,.012+.035*heat,1];
          draw(meshes.cylinder,mid,segmentBasis(previous,point),[radius,len,radius],colour,0,2.1);
        }
        previous=point;
      }
      const tipSurface=surfaceNAt(normal,forward,0);
      draw(meshes.sphere,v3.mul(tipSurface,WORLD_RADIUS+a.height+.35),identityBasis,[.32,.32,.32],[1,.27,.025,1],0,2.0);
    }
  }
  function drawNavigationBeacon(n,color,time,phase){
    const up=v3.norm(n),base=v3.mul(up,WORLD_RADIUS+.3);
    const pulse=.5+.5*Math.sin(time*2.4+phase);
    const top=v3.mul(up,WORLD_RADIUS+8.5+pulse*1.2);
    draw(meshes.cylinder,v3.mul(v3.add(base,top),.5),segmentBasis(base,top),[.07,5.0+pulse*.7,.07],[color[0],color[1],color[2],.24],3,.9);
    const ring=v3.mul(up,WORLD_RADIUS+1.25+pulse*.18);
    draw(meshes.torus,ring,makeBasis(up,[0,0,1]),[1.05+pulse*.14,.06,1.05+pulse*.14],color,0,1.0);
    draw(meshes.sphere,top,identityBasis,[.24,.24,.24],color,0,1.5);
  }
  function drawBase(time){
    const b=stationBasis,p=pointOnSurface(stationN,.12);
    // octagonal reinforced foundation, outer bumper and deck plates
    draw(meshes.cylinder,offset(p,b,0,.18,0),b,[4.15,.42,3.55],[.08,.14,.18,1],6);
    draw(meshes.bevelCube,offset(p,b,0,.39,0),b,[3.55,.18,2.95],[.17,.27,.31,1],5);
    draw(meshes.bevelCube,offset(p,b,0,.51,0),b,[3.22,.07,2.65],[.07,.13,.16,1],6);
    for(const x of [-1.52,1.52])for(const z of [-1.22,1.22]){draw(meshes.cylinder,offset(p,b,x,.56,z),b,[.13,.16,.13],[.66,.47,.23,1],10);drawBolt(offset(p,b,x,.65,z),b,.07);}
    // habitation module: layered shell, reinforced edges, windows and door
    draw(meshes.bevelCube,offset(p,b,0,1.17,.05),b,[1.95,1.22,1.72],[.17,.29,.34,1],5);
    draw(meshes.bevelCube,offset(p,b,0,1.83,.05),b,[1.76,.12,1.55],[.26,.39,.42,1],6);
    draw(meshes.bevelCube,offset(p,b,0,.69,.05),b,[2.12,.16,1.82],[.08,.14,.17,1],6);
    // front panoramic armored windows
    for(const x of [-.60,0,.60]){draw(meshes.bevelCube,offset(p,b,x,1.30,.925),b,[.48,.55,.045],[.07,.28,.37,1],11,.20);draw(meshes.bevelCube,offset(p,b,x,1.58,.95),b,[.50,.035,.075],[.50,.64,.65,1],6);}
    draw(meshes.bevelCube,offset(p,b,0,1.08,-.925),b,[.64,.76,.045],[.04,.10,.13,1],6);
    draw(meshes.bevelCube,offset(p,b,0,1.1,-.965),b,[.44,.58,.035],[.16,.39,.42,1],5);
    // roof sensor mast and beacon
    drawPipe(offset(p,b,0,1.92,-.42),offset(p,b,0,2.56,-.42),.045,[.22,.55,.59,1]);
    draw(meshes.sphere,offset(p,b,0,2.58,-.42),b,[.12,.12,.12],[.15,.94,.79,1],0,.9);
    draw(meshes.torus,offset(p,b,0,2.08,-.42),b,[.21,.035,.21],[.42,.62,.65,1],6);
    // Water reservoir, alloy shell, pressure gauge and translucent sight glass
    const tank=offset(p,b,1.18,1.22,.18);draw(meshes.pressureVessel,tank,b,[1.0,1.26,1.0],[.12,.32,.38,1],6);
    draw(meshes.torus,offset(p,b,1.18,.67,.18),b,[.54,.07,.54],[.52,.68,.67,1],6);
    draw(meshes.torus,offset(p,b,1.18,1.77,.18),b,[.54,.07,.54],[.52,.68,.67,1],6);
    draw(meshes.cylinder,offset(p,b,1.18,1.88,.18),b,[.58,.12,.58],[.18,.47,.51,1],5);
    draw(meshes.cylinder,offset(p,b,1.18,1.96,.18),b,[.28,.06,.28],[.28,.90,.82,1],0,.7);
    draw(meshes.bevelCube,offset(p,b,1.18,1.22,.445),b,[.18,.46,.035],[.12,.78,.82,1],11,.25);
    draw(meshes.sphere,offset(p,b,1.40,1.53,.39),b,[.13,.13,.065],[.1,.82,.78,1],11,.35);
    // pressure manifold, twin pumps, hose routing
    draw(meshes.cylinder,offset(p,b,-1.15,.94,.15),b,[.32,.68,.32],[.18,.35,.40,1],6);
    draw(meshes.cylinder,offset(p,b,-1.15,1.34,.15),b,[.40,.12,.40],[.38,.54,.56,1],6);
    draw(meshes.torus,offset(p,b,-1.15,1.39,.15),b,[.32,.045,.32],[.10,.83,.76,1],0,.35);
    drawPipe(offset(p,b,-1.15,1.22,.40),offset(p,b,-.55,.90,.65),.075,[.13,.55,.56,1]);
    drawPipe(offset(p,b,-.55,.90,.65),offset(p,b,.15,.86,.65),.075,[.13,.55,.56,1]);
    draw(meshes.bevelCube,offset(p,b,-1.12,1.88,.25),b,[.58,.30,.48],[.13,.25,.29,1],5);
    // control panels and luminous tactile strips
    for(let i=0;i<3;i++){drawPanel(offset(p,b,-.78+i*.78,.64,1.48),b,.58,.075,.42,[.12,.25,.29,1],5);draw(meshes.bevelCube,offset(p,b,-.78+i*.78,.70,1.48),b,[.31,.025,.025],[.12,.83,.74,1],0,.75);}
    // external pressure gauges
    for(const x of [-1.35,1.35]){draw(meshes.cylinder,offset(p,b,x,1.46,-.72),b,[.25,.12,.25],[.23,.38,.42,1],6);draw(meshes.cylinder,offset(p,b,x,1.53,-.72),b,[.18,.025,.18],[.55,.82,.80,1],11,.28);draw(meshes.bevelCube,offset(p,b,x,1.53,-.72),b,[.018,.025,.24],[.98,.55,.17,1],0,.25);}
    // antenna arrays and solar charging wings
    for(const side of [-1,1]){const root=offset(p,b,side*1.95,.60,-.1);drawPipe(root,offset(p,b,side*2.28,1.05,-.1),.035,[.48,.62,.62,1]);drawPanel(offset(p,b,side*2.53,.78,-.1),b,.92,.07,.68,[.035,.13,.18,1],8);for(let j=0;j<4;j++)draw(meshes.bevelCube,offset(p,b,side*(2.18+j*.22),.83,-.1),b,[.025,.018,.56],[.11,.48,.60,1],6);}
  }
  function drawIceNode(time){
    const b=iceBasis,p=pointOnSurface(iceN,.08);
    draw(meshes.bevelCube,offset(p,b,0,.12,0),b,[4.0,.24,3.2],[.10,.19,.25,1],6);
    draw(meshes.bevelCube,offset(p,b,0,.27,0),b,[3.72,.08,2.94],[.13,.28,.35,1],5);
    const shards=[[-1.0,.2,.35,.90,2.6,.90],[-.25,.22,-.20,.78,3.25,.78],[.75,.18,.35,1.0,2.0,1.0],[1.22,.18,-.60,.70,2.35,.70],[.08,.2,.82,.75,1.65,.75],[-1.32,.18,-.65,.55,1.7,.55]];
    for(let i=0;i<shards.length;i++){const a=shards[i],pos=offset(p,b,a[0],a[1]+Math.sin(time*.7+i)*.025,a[2]);draw(meshes.crystal,pos,b,[a[3],a[4],a[5]],i%2?[.20,.65,.82,1]:[.30,.78,.91,1],7,.13);draw(meshes.crystal,offset(p,b,a[0]+.10,a[1]+.5,a[2]-.06),b,[a[3]*.28,a[4]*.42,a[5]*.28],[.52,.88,1,1],7,.24);}
    // cryogenic pump and illuminated extraction collars
    draw(meshes.pressureVessel,offset(p,b,1.55,.65,1.0),b,[.90,.95,.90],[.08,.2,.28,1],6);
    draw(meshes.torus,offset(p,b,1.55,1.12,1.0),b,[.47,.10,.47],[.16,.78,.91,1],0,.42);
    draw(meshes.bevelCube,offset(p,b,1.55,1.35,1.0),b,[.72,.24,.62],[.10,.24,.31,1],5);
    draw(meshes.cylinder,offset(p,b,1.55,1.52,1.0),b,[.12,.18,.12],[.24,.82,.96,1],0,.7);
    drawPipe(offset(p,b,1.55,.66,.58),offset(p,b,.7,.57,-.2),.07,[.10,.50,.70,1],6);
    for(let i=0;i<5;i++){const x=-1.42+i*.70;drawBolt(offset(p,b,x,.35,1.23),b,.055,[.54,.76,.82,1]);}
  }
  function drawWeaponModel(p,b,variant=0){
    const palette=[
      [.15,.29,.34,1],[.20,.31,.38,1],[.12,.25,.29,1],[.27,.34,.36,1],
      [.11,.24,.31,1],[.18,.27,.31,1],[.22,.30,.34,1],[.12,.28,.34,1],
      [.15,.22,.31,1],[.13,.25,.33,1],[.19,.25,.29,1]
    ];
    const lengths=[1.05,.72,1.28,1.10,1.12,1.46,1.0,1.35,1.16,1.52,1.24];
    const widths=[.68,.55,.80,.72,.86,.78,.84,.72,.85,.76,.98];
    const body=palette[variant%palette.length],length=lengths[variant%lengths.length],width=widths[variant%widths.length];
    const bb=makeBasis(b.forward,b.up);
    // Shared hard-surface receiver, grip, service rail and serialized pressure module.
    draw(meshes.bevelCube,p,b,[width,.34,length],body,5);
    draw(meshes.bevelCube,offset(p,b,0,.19,-.10),b,[width*.70,.08,length*.62],[.32,.46,.48,1],6);
    draw(meshes.bevelCube,offset(p,b,0,-.24,.02),b,[.22,.42,.29],[.09,.16,.20,1],9);
    draw(meshes.torus,offset(p,b,0,-.16,.22),b,[.24,.045,.18],[.42,.57,.60,1],6);
    draw(meshes.bevelCube,offset(p,b,0,.22,.28),b,[.22,.12,.22],[.75,.42,.16,1],10);
    draw(meshes.bevelCube,offset(p,b,0,.26,-.34),b,[.29,.06,.30],[.10,.88,.76,1],0,.7);
    draw(meshes.bevelCube,offset(p,b,0,.31,-.06),b,[width*.56,.055,length*.60],[.08,.16,.19,1],8);
    draw(meshes.bevelCube,offset(p,b,width*.56,.02,-.08),b,[.055,.09,length*.70],[.42,.58,.60,1],6);
    draw(meshes.torus,offset(p,b,-width*.42,-.12,.02),b,[.105,.024,.105],[.54,.70,.70,1],6);
    draw(meshes.cylinder,offset(p,b,-width*.42,-.12,.02),b,[.075,.018,.075],[.10,.83,.76,1],0,.45);
    for(let i=0;i<5;i++){const z=-.34+i*.17;draw(meshes.bevelCube,offset(p,b,width*.52,.06,z),b,[.035,.13,.075],[.045,.085,.095,1],8);}
    for(const z of [-.40,-.12,.16,.44])drawBolt(offset(p,b,-width*.48,.18,z),b,.035);
    // Weapon-specific assemblies.
    if(variant===0){ // SPIT / MIST SPRAYER: precision nozzle and twin pressure cylinders
      draw(meshes.weaponBarrel,offset(p,b,0,.04,.68),bb,[.28,.74,.28],[.19,.33,.37,1],6);
      draw(meshes.torus,offset(p,b,0,.04,1.04),bb,[.19,.07,.19],[.50,.68,.66,1],6);
      draw(meshes.cylinder,offset(p,b,0,.04,1.09),bb,[.11,.12,.11],[.025,.07,.09,1],8);
      for(const side of [-1,1]){draw(meshes.pressureVessel,offset(p,b,side*.26,0,-.08),b,[.24,.46,.24],[.08,.21,.25,1],6);draw(meshes.torus,offset(p,b,side*.26,0,.13),b,[.13,.04,.13],[.19,.81,.76,1],0,.45);}
    } else if(variant===1){ // POCKET SQUIRTER: compact hand unit
      draw(meshes.weaponBarrel,offset(p,b,0,.02,.45),bb,[.21,.48,.21],[.22,.39,.43,1],6);
      draw(meshes.torus,offset(p,b,0,.02,.69),bb,[.13,.05,.13],[.48,.69,.68,1],6);
      draw(meshes.pressureVessel,offset(p,b,-.18,.04,-.10),b,[.26,.42,.26],[.13,.31,.36,1],6);
      draw(meshes.sphere,offset(p,b,-.18,.30,-.10),b,[.10,.10,.10],[.12,.84,.77,1],0,.4);
    } else if(variant===2){ // GUSHER: twin high-flow barrels / pressure jacket
      for(const side of [-1,1]){draw(meshes.weaponBarrel,offset(p,b,side*.22,.05,.72),bb,[.32,.90,.32],[.17,.35,.40,1],6);draw(meshes.torus,offset(p,b,side*.22,.05,1.16),bb,[.20,.08,.20],[.56,.75,.73,1],6);draw(meshes.cylinder,offset(p,b,side*.22,.05,1.21),bb,[.12,.12,.12],[.025,.06,.08,1],8);}
      draw(meshes.pressureVessel,offset(p,b,0,.02,-.16),b,[.60,.66,.60],[.12,.26,.31,1],6);draw(meshes.torus,offset(p,b,0,.37,-.16),b,[.31,.06,.31],[.20,.82,.75,1],0,.3);
    } else if(variant===3){ // BACKPACK PUMP: line-fed high-capacity nozzle
      draw(meshes.weaponBarrel,offset(p,b,0,.02,.72),bb,[.34,1.05,.34],[.17,.34,.40,1],6);draw(meshes.torus,offset(p,b,0,.02,1.24),bb,[.22,.08,.22],[.56,.74,.72,1],6);
      draw(meshes.pressureVessel,offset(p,b,0,.05,-.36),b,[.60,.78,.60],[.12,.28,.34,1],6);draw(meshes.torus,offset(p,b,0,.47,-.36),b,[.32,.06,.32],[.16,.77,.71,1],0,.35);
      drawPipe(offset(p,b,-.30,-.12,-.25),offset(p,b,-.48,-.42,-.57),.045,[.08,.36,.41,1],9);drawPipe(offset(p,b,-.48,-.42,-.57),offset(p,b,-.35,-.48,-.82),.045,[.08,.36,.41,1],9);
    } else if(variant===4){ // HYDRA QUAD: four independently jacketed nozzles
      for(const side of [-1,1])for(const lift of [-1,1]){const x=side*.19,y=.04+lift*.13;draw(meshes.weaponBarrel,offset(p,b,x,y,.68),bb,[.18,.72,.18],[.14,.36,.42,1],6);draw(meshes.torus,offset(p,b,x,y,1.03),bb,[.12,.045,.12],[.42,.76,.76,1],6);}
      draw(meshes.pressureVessel,offset(p,b,0,.04,-.26),b,[.62,.65,.62],[.10,.27,.33,1],6);
      for(const side of [-1,1])drawPipe(offset(p,b,side*.3,.03,-.20),offset(p,b,side*.24,.08,.36),.035,[.13,.57,.61,1],6);
    } else if(variant===5){ // HOSE CANNON: reinforced barrel, cooling sleeve and hose coupler
      draw(meshes.weaponBarrel,offset(p,b,0,.05,.78),bb,[.40,1.12,.40],[.18,.37,.42,1],6);
      for(let i=0;i<5;i++)draw(meshes.torus,offset(p,b,0,.05,.14+i*.14),bb,[.235,.025,.235],[.38,.54,.56,1],6);
      draw(meshes.torus,offset(p,b,0,.05,1.32),bb,[.29,.09,.29],[.58,.74,.72,1],6);
      draw(meshes.pressureVessel,offset(p,b,0,-.02,-.40),b,[.72,.72,.72],[.10,.28,.34,1],6);
      drawPipe(offset(p,b,-.34,-.16,-.24),offset(p,b,-.55,-.35,-.54),.075,[.04,.18,.23,1],9);drawPipe(offset(p,b,-.55,-.35,-.54),offset(p,b,-.24,-.42,-.82),.075,[.04,.18,.23,1],9);
    } else if(variant===6){ // SPLASH LAUNCHER: pressure chamber and sealed canister
      draw(meshes.weaponBarrel,offset(p,b,0,.04,.67),bb,[.35,.82,.35],[.20,.39,.42,1],6);
      draw(meshes.torus,offset(p,b,0,.04,1.05),bb,[.29,.085,.29],[.62,.79,.78,1],6);
      draw(meshes.sphere,offset(p,b,0,.05,1.17),bb,[.20,.20,.20],[.09,.48,.63,1],0,.25);
      draw(meshes.pressureVessel,offset(p,b,-.38,.02,-.18),b,[.46,.72,.46],[.13,.31,.38,1],6);
      draw(meshes.bevelCube,offset(p,b,.39,.10,-.18),b,[.24,.62,.56],[.10,.22,.30,1],8);
      draw(meshes.bevelCube,offset(p,b,.39,.20,-.18),b,[.18,.06,.35],[.95,.50,.10,1],10);
    } else if(variant===7){ // RIPTIDE: twin high-pressure rails with cooling jackets
      for(const side of [-1,1]){draw(meshes.weaponBarrel,offset(p,b,side*.22,.04,.76),bb,[.23,1.08,.23],[.16,.36,.42,1],6);for(let i=0;i<4;i++)draw(meshes.torus,offset(p,b,side*.22,.04,.30+i*.16),bb,[.15,.025,.15],[.40,.64,.65,1],6);draw(meshes.torus,offset(p,b,side*.22,.04,1.30),bb,[.18,.06,.18],[.62,.78,.75,1],6);}
      draw(meshes.bevelCube,offset(p,b,0,.34,.08),b,[.72,.12,.88],[.045,.14,.18,1],8);
      draw(meshes.pressureVessel,offset(p,b,0,-.04,-.30),b,[.48,.62,.48],[.10,.28,.36,1],6);
    } else if(variant===8){ // GRAVITY SLING: magnetic fork and suspended capture field
      for(const side of [-1,1]){draw(meshes.bevelCube,offset(p,b,side*.34,.02,.62),b,[.12,.16,.98],[.35,.52,.57,1],6);draw(meshes.torus,offset(p,b,side*.34,.10,1.02),bb,[.20,.055,.20],[.13,.80,.91,1],0,.55);draw(meshes.cylinder,offset(p,b,side*.34,.10,1.04),bb,[.08,.10,.08],[.025,.07,.10,1],8);}
      draw(meshes.torus,offset(p,b,0,.06,.83),bb,[.34,.075,.34],[.20,.63,.74,1],0,.45);draw(meshes.sphere,offset(p,b,0,.06,.83),b,[.17,.17,.17],[.13,.56,.78,1],0,.7);
      draw(meshes.pressureVessel,offset(p,b,0,-.05,-.30),b,[.56,.65,.56],[.09,.24,.34,1],6);
    } else if(variant===9){ // HYDRO RAIL: long induction rails and capacitors
      for(const side of [-1,1]){draw(meshes.bevelCube,offset(p,b,side*.22,.10,.49),b,[.10,.15,1.32],[.54,.66,.68,1],6);for(let i=0;i<5;i++)draw(meshes.torus,offset(p,b,side*.22,.10,-.02+i*.22),bb,[.14,.035,.14],[.10,.81,.86,1],0,.62);}
      draw(meshes.bevelCube,offset(p,b,0,-.04,.10),b,[.22,.12,1.50],[.06,.16,.21,1],8);
      draw(meshes.sphere,offset(p,b,0,.05,1.18),b,[.12,.12,.12],[.13,.83,.96,1],0,.8);
    } else { // MEGA H-BOMB: heavy payload cradle, shock jacket and hazard sleeves
      draw(meshes.pressureVessel,offset(p,b,0,.04,-.18),b,[.96,.98,.96],[.13,.26,.31,1],6);
      draw(meshes.sphere,offset(p,b,0,.10,.77),b,[.36,.36,.36],[.12,.42,.58,1],7,.12);
      draw(meshes.torus,offset(p,b,0,.10,.77),bb,[.42,.07,.42],[.94,.48,.08,1],10,.12);
      for(const side of [-1,1]){draw(meshes.pressureVessel,offset(p,b,side*.48,-.02,-.22),b,[.34,.78,.34],[.12,.30,.35,1],6);draw(meshes.bevelCube,offset(p,b,side*.53,.18,.42),b,[.12,.22,.48],[.95,.50,.08,1],10);}
      draw(meshes.bevelCube,offset(p,b,0,.29,-.48),b,[.78,.08,.30],[.95,.48,.08,1],10);
    }
  }
  function drawArmoryRack(){
    const b=stationBasis,p=pointOnSurface(stationN,.14);
    // Compact two-tier display: only the four primary weapons are drawn in the world.
    draw(meshes.bevelCube,offset(p,b,0,.60,-1.62),b,[3.95,.16,1.42],[.075,.15,.19,1],6);
    draw(meshes.bevelCube,offset(p,b,0,1.30,-2.30),b,[4.10,1.72,.14],[.09,.18,.22,1],5);
    for(let i=0;i<4;i++){
      const x=-1.38+i*.92,y=.98,z=-2.12;
      draw(meshes.bevelCube,offset(p,b,x,y-.22,z-.02),b,[.82,.05,.70],[.045,.09,.12,1],8);
      draw(meshes.bevelCube,offset(p,b,x,y-.16,z+.26),b,[.68,.025,.08],[.11,.26,.30,1],6);
      drawWeaponModel(offset(p,b,x,y,z),b,i);
      draw(meshes.bevelCube,offset(p,b,x,y-.27,z+.42),b,[.38,.045,.025],[.12,.84,.75,1],0,.28);
    }
    for(const x of [-1.88,1.88]){drawPipe(offset(p,b,x,.70,-2.22),offset(p,b,x,2.18,-2.22),.05,[.46,.60,.61,1],6);for(let y=0;y<3;y++)drawBolt(offset(p,b,x,.90+y*.55,-2.10),b,.04);}
  }

  function drawWaterSkimmer(time){
    const b=makeBasis(stationN,v3.rotate(stationBasis.forward,stationN,.65));
    const p=pointOnSurface(surfaceNAt(stationN,stationBasis.right,6.35),.15);
    // anti-gravity service chassis with armored underside
    draw(meshes.bevelCube,offset(p,b,0,.52,0),b,[2.7,.40,4.15],[.13,.25,.30,1],6);
    draw(meshes.bevelCube,offset(p,b,0,.76,0),b,[2.48,.18,3.75],[.19,.34,.37,1],5);
    draw(meshes.bevelCube,offset(p,b,0,.92,1.10),b,[2.12,.82,1.18],[.18,.31,.36,1],5);
    draw(meshes.bevelCube,offset(p,b,0,1.35,1.10),b,[1.94,.09,1.04],[.06,.20,.27,1],8);
    // cockpit panes and reinforced glass frame
    for(const side of [-1,1]){draw(meshes.bevelCube,offset(p,b,side*.54,1.20,1.13),b,[.82,.38,.055],[.07,.34,.43,1],11,.22);draw(meshes.bevelCube,offset(p,b,side*.98,1.18,1.11),b,[.08,.48,.10],[.52,.66,.67,1],6);}
    draw(meshes.bevelCube,offset(p,b,0,1.17,1.72),b,[1.35,.42,.07],[.04,.13,.18,1],11,.18);
    // six rugged wheels with layered hubs and tread collars
    for(const side of [-1,1])for(const z of [-1.32,0,1.32]){const wp=offset(p,b,side*1.32,.37,z);const wb=segmentBasis(offset(wp,b,-.34,0,0),offset(wp,b,.34,0,0));draw(meshes.cylinder,wp,wb,[.43,.68,.43],[.035,.065,.075,1],9);draw(meshes.torus,wp,wb,[.35,.10,.35],[.12,.19,.21,1],6);draw(meshes.cylinder,wp,wb,[.25,.70,.25],[.34,.46,.47,1],6);draw(meshes.cylinder,offset(wp,b,side*.36,0,0),wb,[.13,.06,.13],[.62,.76,.73,1],6);for(let t=0;t<10;t++){const a=t/10*Math.PI*2;draw(meshes.bevelCube,offset(wp,b,0,Math.cos(a)*.39,Math.sin(a)*.39),wb,[.48,.11,.14],[.045,.08,.09,1],9);}for(let t=0;t<6;t++){const a=t/6*Math.PI*2;drawBolt(offset(wp,b,side*.39,Math.cos(a)*.16,Math.sin(a)*.16),wb,.035,[.62,.72,.72,1]);}}
    // sealed water barrel and twin filter canisters
    draw(meshes.pressureVessel,offset(p,b,0,1.23,-.62),b,[1.84,1.50,1.84],[.12,.31,.36,1],6);
    draw(meshes.torus,offset(p,b,0,.50,-.62),b,[.95,.08,.95],[.50,.66,.66,1],6);
    draw(meshes.torus,offset(p,b,0,1.96,-.62),b,[.95,.08,.95],[.50,.66,.66,1],6);
    draw(meshes.cylinder,offset(p,b,0,2.03,-.62),b,[.76,.12,.76],[.18,.52,.57,1],5);
    draw(meshes.bevelCube,offset(p,b,0,1.23,-.145),b,[.21,.65,.04],[.08,.80,.79,1],11,.3);
    for(const side of [-1,1]){draw(meshes.cylinder,offset(p,b,side*.82,1.12,-.45),b,[.19,.88,.19],[.18,.28,.34,1],6);draw(meshes.torus,offset(p,b,side*.82,1.56,-.45),b,[.20,.045,.20],[.20,.77,.71,1],0,.35);drawPipe(offset(p,b,side*.82,1.42,-.45),offset(p,b,side*.54,.90,-.3),.06,[.11,.52,.54,1],6);}
    // forward water cannon and side safety lamps
    draw(meshes.weaponBarrel,offset(p,b,0,1.22,2.02),makeBasis(b.forward,b.up),[.50,1.0,.50],[.20,.39,.42,1],6);
    draw(meshes.torus,offset(p,b,0,1.22,2.53),makeBasis(b.forward,b.up),[.28,.08,.28],[.52,.70,.68,1],6);
    for(const side of [-1,1]){draw(meshes.sphere,offset(p,b,side*1.18,1.05,1.72),b,[.12,.10,.08],[1,.46,.12,1],0,.72);draw(meshes.bevelCube,offset(p,b,side*1.18,.73,-1.75),b,[.15,.05,.62],[.95,.57,.13,1],10);}
    for(let i=0;i<6;i++)drawBolt(offset(p,b,-1.0+i*.4,.88,-1.93),b,.045);
  }
  function drawSurveyDrone(time){
    const n=surfaceNAt(stationN,stationBasis.right,2.2),b=makeBasis(n,stationBasis.forward),p=v3.mul(n,WORLD_RADIUS+2.7+Math.sin(time*1.8)*.10);
    draw(meshes.sphere,p,b,[.34,.20,.34],[.10,.23,.29,1],5);
    draw(meshes.sphere,offset(p,b,0,-.02,.29),b,[.15,.12,.18],[.11,.75,.86,1],11,.7);
    for(const side of [-1,1])for(const z of [-1,1]){drawPipe(offset(p,b,side*.2,0,z*.12),offset(p,b,side*.66,-.08,z*.66),.045,[.31,.48,.51,1],6);draw(meshes.torus,offset(p,b,side*.68,-.08,z*.68),b,[.35,.025,.35],[.12,.78,.76,1],0,.35);}
    draw(meshes.cylinder,offset(p,b,0,-.28,0),b,[.09,.32,.09],[.20,.39,.43,1],6);
    draw(meshes.sphere,offset(p,b,0,-.46,0),b,[.13,.13,.13],[.18,.86,.94,1],0,.9);
  }
  function drawTurret(time){
    const b=stationBasis,p=pointOnSurface(stationN,.29),pos=offset(p,b,-1.50,.0,-1.08);
    draw(meshes.cylinder,offset(pos,b,0,.36,0),b,[.75,.72,.75],[.08,.16,.20,1],6);
    draw(meshes.torus,offset(pos,b,0,.70,0),b,[.68,.095,.68],[.20,.64,.62,1],0,.26);
    draw(meshes.cylinder,offset(pos,b,0,.78,0),b,[.55,.25,.55],[.24,.37,.40,1],5);
    draw(meshes.sphere,offset(pos,b,0,1.20,0),b,[.66,.38,.58],[.13,.29,.34,1],5);
    // twin pressure cannons, rotating elevation yoke, muzzle rings
    const target=nearestHotCell(),targetDir=v3.norm(v3.project(v3.sub(pointOnSurface(target.dir),pos),b.up));
    const barBasis=makeBasis(targetDir,b.up);
    draw(meshes.weaponBarrel,offset(pos,b,0,1.55,-.03),barBasis,[.38,1.05,.38],[.34,.51,.53,1],6);
    for(const side of [-1,1]){draw(meshes.cylinder,offset(pos,b,side*.29,1.51,-.03),barBasis,[.105,.91,.105],[.14,.31,.35,1],6);draw(meshes.torus,offset(pos,b,side*.29,1.51,.47),barBasis,[.14,.055,.14],[.62,.78,.75,1],6);draw(meshes.cylinder,offset(pos,b,side*.29,1.51,.52),barBasis,[.075,.10,.075],[.02,.08,.11,1],8);draw(meshes.bevelCube,offset(pos,b,side*.44,1.44,.05),barBasis,[.10,.56,.14],[.49,.62,.63,1],6);}
    draw(meshes.bevelCube,offset(pos,b,0,1.86,-.18),barBasis,[.72,.30,.78],[.16,.29,.34,1],5);
    draw(meshes.sphere,offset(pos,b,0,2.06,.05),barBasis,[.19,.16,.12],[.10,.89,.82,1],11,.85);
    drawPipe(offset(pos,b,-.40,.98,-.25),offset(pos,b,-.72,.40,-.48),.075,[.10,.43,.48,1],9);
    drawPipe(offset(pos,b,.40,.98,-.25),offset(pos,b,.72,.40,-.48),.075,[.10,.43,.48,1],9);
    for(let i=0;i<8;i++){const a=i*Math.PI/4;drawBolt(offset(pos,b,Math.cos(a)*.62,.72,Math.sin(a)*.62),b,.055);}
  }
  function drawPlayer(time){
    const pos=currentPosition(),b=playerBasis(),bob=Math.sin(player.walkPhase)*.045;
    const suit=[.61,.70,.69,1],dark=[.055,.105,.13,1],armor=[.22,.35,.39,1],trim=[.12,.82,.74,1];
    // articulated pressure suit / hip chassis
    draw(meshes.sphere,offset(pos,b,0,.78+bob,0),b,[.68,.48,.42],dark,9);
    draw(meshes.sphere,offset(pos,b,0,1.10+bob,0),b,[.59,.70,.40],suit,5);
    draw(meshes.sphere,offset(pos,b,0,1.18+bob,.02),b,[.55,.48,.42],armor,5);
    // segmented chest plate, ribs, status lights and warning chevrons
    draw(meshes.bevelCube,offset(pos,b,0,1.17+bob,.365),b,[.68,.66,.13],[.17,.31,.35,1],5);
    draw(meshes.bevelCube,offset(pos,b,0,1.22+bob,.445),b,[.36,.27,.035],[.055,.15,.19,1],8);
    for(let i=0;i<3;i++){draw(meshes.bevelCube,offset(pos,b,-.21+i*.21,1.49+bob,.30),b,[.12,.035,.04],[.12,.86,.78,1],0,.6);}
    draw(meshes.bevelCube,offset(pos,b,0,.93+bob,.39),b,[.30,.11,.035],[.95,.47,.13,1],10);
    // helmet: collar, shell, visor, side comms and bolts
    draw(meshes.torus,offset(pos,b,0,1.61+bob,0),b,[.38,.08,.38],[.40,.56,.58,1],6);
    draw(meshes.sphere,offset(pos,b,0,1.92+bob,.04),b,[.38,.40,.36],suit,5);
    draw(meshes.sphere,offset(pos,b,0,1.93+bob,.335),b,[.315,.235,.085],[.025,.09,.13,1],11,.45);
    draw(meshes.bevelCube,offset(pos,b,0,1.94+bob,.415),b,[.24,.035,.025],[.18,.85,.82,1],0,.75);
    for(const side of [-1,1]){draw(meshes.cylinder,offset(pos,b,side*.36,1.91+bob,0),makeBasis(b.right,b.up),[.12,.24,.12],[.16,.32,.37,1],6);draw(meshes.torus,offset(pos,b,side*.36,1.91+bob,0),makeBasis(b.right,b.up),[.13,.04,.13],[.55,.72,.72,1],6);drawBolt(offset(pos,b,side*.30,1.72+bob,.16),b,.035);}
    // twin life-support cylinders, backpack frame and hose couplings
    draw(meshes.bevelCube,offset(pos,b,0,1.12+bob,-.40),b,[.72,.92,.45],dark,8);
    for(const side of [-1,1]){draw(meshes.cylinder,offset(pos,b,side*.23,1.18+bob,-.57),b,[.17,.86,.17],[.15,.35,.40,1],6);draw(meshes.torus,offset(pos,b,side*.23,.80+bob,-.57),b,[.18,.045,.18],[.24,.84,.77,1],0,.3);draw(meshes.torus,offset(pos,b,side*.23,1.58+bob,-.57),b,[.18,.045,.18],[.48,.65,.66,1],6);}
    draw(meshes.bevelCube,offset(pos,b,0,1.62+bob,-.42),b,[.46,.12,.52],[.26,.39,.43,1],6);
    drawPipe(offset(pos,b,.33,1.28+bob,-.32),offset(pos,b,.48,.91+bob,-.05),.035,[.16,.43,.46,1],9);
    // four articulated arms: upper manipulator pair and lower tool pair
    for(const side of [-1,1]){
      const upperShoulder=offset(pos,b,side*.47,1.36+bob,.02),upperElbow=offset(pos,b,side*.68,1.12+bob,.17),upperHand=offset(pos,b,side*.62,.98+bob,.40);
      draw(meshes.sphere,upperShoulder,b,[.23,.22,.24],[.29,.43,.46,1],5);drawSegment(upperShoulder,upperElbow,.15,suit);draw(meshes.sphere,upperElbow,b,[.16,.16,.16],dark,9);drawSegment(upperElbow,upperHand,.12,armor);draw(meshes.sphere,upperHand,b,[.14,.12,.13],trim,6,.22);
      const lowerShoulder=offset(pos,b,side*.40,.94+bob,-.02),lowerElbow=offset(pos,b,side*.66,.70+bob,.11),lowerHand=offset(pos,b,side*.72,.57+bob,.30);
      draw(meshes.sphere,lowerShoulder,b,[.19,.20,.19],[.23,.37,.40,1],5);drawSegment(lowerShoulder,lowerElbow,.13,suit);draw(meshes.sphere,lowerElbow,b,[.13,.13,.13],dark,9);drawSegment(lowerElbow,lowerHand,.105,armor);draw(meshes.sphere,lowerHand,b,[.12,.12,.12],trim,6,.22);
    }
    // thigh shells, knee protection, segmented greaves and magnetic boots
    for(const side of [-1,1]){const hip=offset(pos,b,side*.23,.68,0),knee=offset(pos,b,side*.25,.34,.08),foot=offset(pos,b,side*.25,.09,.18);draw(meshes.sphere,hip,b,[.24,.30,.26],armor,5);drawSegment(hip,knee,.16,suit);draw(meshes.sphere,knee,b,[.19,.18,.20],[.10,.20,.24,1],6);draw(meshes.bevelCube,offset(knee,b,0,-.11,.045),b,[.29,.12,.27],[.28,.42,.45,1],5);drawSegment(knee,foot,.14,dark,9);draw(meshes.bevelCube,foot,b,[.36,.18,.48],[.08,.16,.20,1],9);draw(meshes.bevelCube,offset(foot,b,0,.035,.17),b,[.31,.055,.12],[.15,.77,.73,1],0,.35);}
    // active Mist Sprayer in forward upper-right hand
    const gun=offset(pos,b,.74,1.02+bob,.45);drawWeaponModel(gun,b,0);
  }


  const particles=[];
  function spawnSpray(at,normal,count=28){for(let i=0;i<count;i++){const tangent=v3.norm([Math.random()-.5,Math.random()-.5,Math.random()-.5]);particles.push({p:[...at],v:v3.add(v3.mul(normal,Math.random()*1.7+.3),v3.mul(tangent,Math.random()*2.2)),life:.3+Math.random()*.55,max:.85,size:1.5+Math.random()*3,color:[.35,.8,.95,.8]});}}
  function spawnSteam(at,normal){for(let i=0;i<10;i++){particles.push({p:v3.add(at,v3.mul(normal,.1)),v:v3.add(v3.mul(normal,.6+Math.random()),[(Math.random()-.5)*.8,Math.random()*.5,(Math.random()-.5)*.8]),life:.8+Math.random()*.5,max:1.3,size:3+Math.random()*3,color:[.8,.84,.81,.45]});}}
  let particleBuffer=null;
  const MAX_PARTICLE_POINTS=256;
  function drawParticles(){
    if(!particles.length)return;
    if(!particleBuffer){
      particleBuffer=createMesh(new Array(MAX_PARTICLE_POINTS*3).fill(0),new Array(MAX_PARTICLE_POINTS*3).fill(0),new Array(MAX_PARTICLE_POINTS*4).fill(0),null,gl.DYNAMIC_DRAW);
    }
    const p=[],n=[],c=[];
    for(const q of particles.slice(0,MAX_PARTICLE_POINTS)){p.push(...q.p);n.push(0,1,0);c.push(...q.color.slice(0,3),clamp(q.life/q.max,0,1)*q.color[3]);}
    gl.bindBuffer(gl.ARRAY_BUFFER,particleBuffer.p);gl.bufferSubData(gl.ARRAY_BUFFER,0,new Float32Array(p));
    gl.bindBuffer(gl.ARRAY_BUFFER,particleBuffer.n);gl.bufferSubData(gl.ARRAY_BUFFER,0,new Float32Array(n));
    gl.bindBuffer(gl.ARRAY_BUFFER,particleBuffer.c);gl.bufferSubData(gl.ARRAY_BUFFER,0,new Float32Array(c));
    gl.uniformMatrix4fv(loc.model,false,mat4.identity());gl.uniformMatrix3fv(loc.normalMat,false,new Float32Array([1,0,0,0,1,0,0,0,1]));gl.uniform4fv(loc.base,[1,1,1,1]);gl.uniform1i(loc.mode,4);gl.uniform1f(loc.pointSize,7);
    gl.bindVertexArray(particleBuffer.vao);gl.drawArrays(gl.POINTS,0,Math.min(particles.length,MAX_PARTICLE_POINTS));
  }
  function drawStarfield(){gl.uniformMatrix4fv(loc.model,false,mat4.identity());gl.uniformMatrix3fv(loc.normalMat,false,new Float32Array([1,0,0,0,1,0,0,0,1]));gl.uniform4fv(loc.base,[1,1,1,.7]);gl.uniform1i(loc.mode,4);gl.uniform1f(loc.pointSize,1.8);gl.bindVertexArray(starMesh.vao);gl.drawArrays(gl.POINTS,0,starPositions.length/3);}

  let camera={position:[0,WORLD_RADIUS+4,8],target:[0,WORLD_RADIUS+1,-3],direction:[0,-.2,-1],pitch:-.10,yaw:0};
  function updateCamera(){const p=currentPosition(),b=playerBasis();const back=v3.mul(b.forward,-11.2);const eye=v3.add(p,v3.add(back,v3.mul(b.up,5.1)));const target=v3.add(p,v3.add(v3.mul(b.forward,7.0),v3.mul(b.up,1.75+camera.pitch*4.5)));camera.position=eye;camera.target=target;camera.direction=v3.norm(v3.sub(target,eye));}
  function castSolarRay(origin,dir){const b=v3.dot(origin,dir),c=v3.dot(origin,origin)-WORLD_RADIUS*WORLD_RADIUS,disc=b*b-c;if(disc<0)return null;let t=-b-Math.sqrt(disc);if(t<0)t=-b+Math.sqrt(disc);if(t<0)return null;const hit=v3.add(origin,v3.mul(dir,t));return {t,point:hit,normal:v3.norm(hit)};}
  function refreshAim(){const hit=castSolarRay(camera.position,camera.direction);if(!hit){currentAimCell=-1;$('aim-label').textContent='ПОИСК ПОВЕРХНОСТИ';return;}currentAimCell=nearestCell(hit.normal);const c=cells[currentAimCell];$('aim-label').textContent=c.heat<=0?`СЕКТОР ${sectorName(currentAimCell)} · ОХЛАЖДЁН`:`СЕКТОР ${sectorName(currentAimCell)} · ${Math.round(c.heat/MAX_HEAT*100)}% ТЕПЛА`;}
  function sectorName(cellId){const n=String(Math.floor(cellId/6)+1).padStart(2,'0');return `A-${n}`;}
  function nearestHotCell(){let best=cells[0],score=-Infinity;for(const c of cells){if(c.heat<=0)continue;const s=v3.dot(c.dir,player.n);if(s>score){score=s;best=c;}}return best;}

  function toast(message,type=''){const el=document.createElement('div');el.className='toast '+type;el.textContent=message;toastStack.appendChild(el);setTimeout(()=>{el.style.opacity='0';el.style.transform='translateY(-6px)';setTimeout(()=>el.remove(),220);},2600);}
  function setHint(text){$('objective-hint').textContent=text;}
  function setObjective(id,done,active=false){const el=$(id);if(!el)return;el.classList.toggle('complete',!!done);el.classList.toggle('active',!!active&&!done);el.querySelector('.objective-check').textContent=done?'✓':active?'◉':'○';}
  function uiUpdate(){const cooled=cells.filter(c=>c.heat<=0).length;const percent=cooled/cells.length*100;$('global-progress').textContent=percent.toFixed(1)+'%';$('global-progress-bar').style.width=percent+'%';$('cooled-count').textContent=cooled;$('cell-count').textContent=cells.length;$('water-value').textContent=Math.round(player.water);$('water-bar').style.width=(player.water/player.maxWater*100)+'%';$('ice-value').textContent=player.iceRU;$('credit-value').textContent=Math.floor(player.credits);$('heat-value').textContent=Math.round(player.heat)+'%';$('heat-bar').style.width=player.heat+'%';$('health-value').textContent=Math.round(player.health)+'%';$('health-bar').style.width=player.health+'%';$('shield-level').textContent='T'+player.shieldLevel;$('pressure-value').textContent=(1+(player.damageLevel-1)*.25).toFixed(2)+'x';$('pulse-value').textContent=Math.round(68+player.heat*.18);$('heat-caption').textContent=player.heat>94?'КРИТИЧЕСКИЙ ПЕРЕГРЕВ':player.heat>80?'ОПАСНО':player.heat>65?'ПОВЫШЕННАЯ НАГРУЗКА':'НОРМАЛЬНО';$('heat-caption').style.color=player.heat>80?'#ff8b67':'#718a94';$('player-state').textContent=!player.alive?'ВОССТАНОВЛЕНИЕ':angularDistance(player.n,stationN)<8.5?'БЕЗОПАСНАЯ ЗОНА':'В БОЕВОЙ ЗОНЕ';
    const cCool=cooled>0,iceDone=player.iceRU>0||totalIceDelivered>0,refillDone=totalWaterRefilled>0,turretDone=!!turret;setObjective('objective-cool',cCool,!cCool);setObjective('objective-ice',iceDone,!iceDone&&cCool);setObjective('objective-refill',refillDone,!refillDone&&iceDone);setObjective('objective-turret',turretDone,!turretDone&&refillDone);
    if(!cCool)setHint('ШАГ 1/4 · ОХЛАДИТЕ СЕКТОР. Свайпайте по правой части экрана, чтобы повернуть камеру. Наведите центральный прицел на оранжевую ячейку и удерживайте кнопку ОГОНЬ.');
    else if(!iceDone)setHint(`ШАГ 2/4 · ДОБЫЧА ЛЬДА. Идите к СИНЕМУ МАЯКУ · ${Math.round(angularDistance(player.n,iceN))} м. У кристаллов нажмите ДЕЙСТВИЕ 3 раза.`);
    else if(!refillDone)setHint(`ШАГ 3/4 · ВОССТАНОВИТЕ ВОДУ. Вернитесь к ЗЕЛЁНОМУ МАЯКУ · ${Math.round(angularDistance(player.n,stationN))} м. Нажмите ДЕЙСТВИЕ у модуля, затем ещё раз для заправки.`);
    else if(!turretDone)setHint('ШАГ 4/4 · АВТОМАТИЗАЦИЯ. Откройте СТРОИТЕЛЬСТВО, накопите 160 CR и разверните водяную турель.');
    else setHint('КОНТРАКТ SE-001 ВЫПОЛНЕН. Продолжайте охлаждать новые сектора и развивать станцию.');}

  function earnCredits(amount,reason){player.credits+=amount;if(amount>0)toast(`+${amount} CR · ${reason}`);}
  function fireWeapon(){if(!player.alive||modalKind)return;if(elapsed-player.lastFire<.34)return;if(currentAimCell<0){toast('ЦЕЛЬ ВНЕ ДАЛЬНОСТИ','warn');return;}if(player.water<WATER_PER_SHOT){toast('НЕТ ВОДЫ · НАПРАВЛЯЙТЕСЬ К ЗАПРАВКЕ','warn');return;}const cell=cells[currentAimCell];if(cell.heat<=0){toast('СЕКТОР УЖЕ ОХЛАЖДЁН');return;}player.lastFire=elapsed;player.shotCount++;player.water-=WATER_PER_SHOT;const before=cell.heat;const potency=Math.round(265* (1+(player.damageLevel-1)*.25));cell.heat=Math.max(0,cell.heat-potency);cell.wet=cell.heat>0?1.1:0;const removed=before-cell.heat;totalCooling+=removed;earnCredits(Math.floor(removed/100),'ОХЛАЖДЕНИЕ');const hit=castSolarRay(camera.position,camera.direction);if(hit){spawnSpray(v3.mul(hit.normal,WORLD_RADIUS*1.012),hit.normal,25);if(cell.heat<=0)spawnSteam(v3.mul(hit.normal,WORLD_RADIUS*1.015),hit.normal);}
    if(before>0&&cell.heat===0){completedCells++;earnCredits(35,'СЕКТОР ЗАВЕРШЁН');toast(`ЯЧЕЙКА ${sectorName(cell.id)} ОХЛАЖДЕНА`);if(completedCells===1)setHint('Отлично. Найдите ледяной выход, соберите ресурс и доставьте его к водному модулю.');}
    updateCellMesh();uiUpdate();saveGame(false);
  }

  function collisionAdjustedDirection(position,direction,stepLength){
    let adjusted=direction;
    const capsuleRadius=.58;
    for(const obstacle of surfaceObstacles){
      const minimum=obstacle.radius+capsuleRadius+.04;
      if(angularDistance(position,obstacle.n)>minimum+stepLength+.25)continue;
      const toward=v3.project(obstacle.n,position);
      if(v3.len(toward)<.001)continue;
      const towardDir=v3.norm(toward),closing=v3.dot(adjusted,towardDir);
      if(closing>0)adjusted=v3.sub(adjusted,v3.mul(towardDir,closing));
    }
    return v3.len(adjusted)<.025?null:v3.norm(adjusted);
  }
  function resolveSurfaceCollisions(from,to){
    let resolved=to;
    const capsuleRadius=.58;
    for(let pass=0;pass<3;pass++){
      let changed=false;
      for(const obstacle of surfaceObstacles){
        const minimum=obstacle.radius+capsuleRadius+.04;
        if(angularDistance(resolved,obstacle.n)>=minimum)continue;
        let outward=v3.project(from,obstacle.n);
        if(v3.len(outward)<.001)outward=v3.project(resolved,obstacle.n);
        if(v3.len(outward)<.001)outward=playerBasis().right;
        resolved=surfaceNAt(obstacle.n,v3.norm(outward),minimum);
        changed=true;
      }
      if(!changed)break;
    }
    return resolved;
  }
  function movePlayer(dx,dy,dt,boost=false){
    if(!player.alive)return;
    const b=playerBasis();let dir=v3.add(v3.mul(b.right,dx),v3.mul(b.forward,dy));
    if(v3.len(dir)<.01)return;dir=v3.norm(dir);
    const speed=boost?RUN_SPEED:PLAYER_SPEED;
    const distance=speed*dt;
    const steps=Math.max(1,Math.ceil(distance/.12));
    const stepAngle=distance/steps/WORLD_RADIUS;
    for(let i=0;i<steps;i++){
      const moveDir=collisionAdjustedDirection(player.n,dir,distance/steps);
      if(!moveDir)continue;
      const proposed=v3.norm(v3.add(v3.mul(player.n,Math.cos(stepAngle)),v3.mul(moveDir,Math.sin(stepAngle))));
      player.n=resolveSurfaceCollisions(player.n,proposed);
    }
    player.heading=v3.norm(v3.project(player.heading,player.n));
    if(v3.len(player.heading)<.001)player.heading=b.forward;
    player.walkPhase+=dt*10*(boost?1.4:1);
  }
  function rotatePlayerYaw(dx){player.heading=v3.norm(v3.rotate(player.heading,player.n,-dx*.0023));}
  function jump(){if(player.alive&&player.elevation<.08){player.jumpVelocity=5.2;}}

  function interact(){if(!player.alive)return;const dIce=angularDistance(player.n,iceN),dBase=angularDistance(player.n,stationN);if(dIce<4.2){if(elapsed-player.lastMine<.35)return;player.lastMine=elapsed;player.mineHits++;toast(`ДОБЫЧА ЛЬДА · ${player.mineHits}/3`);if(player.mineHits>=3){player.mineHits=0;player.iceRU++;toast('+1 RU · ЛЁД ДОБАВЛЕН В РЮКЗАК');setHint('Ледяной ресурс получен. Вернитесь к водному модулю и загрузите его в плавильный узел.');}uiUpdate();saveGame(false);return;}
    if(dBase<5.4){if(player.iceRU>0){const amount=player.iceRU;player.iceRU=0;baseWater+=amount*10;totalIceDelivered+=amount;toast(`${amount} RU ПЕРЕРАБОТАНО · +${amount*10} Л В РЕЗЕРВУАР`);setHint('Запас воды пополнен. Подойдите к синему заправочному блоку, чтобы заполнить оружие.');}else if(player.water<player.maxWater&&baseWater>0){const transfer=Math.min(player.maxWater-player.water,baseWater);player.water+=transfer;baseWater-=transfer;totalWaterRefilled+=transfer;toast(`ЗАПРАВКА · +${Math.round(transfer)} Л`);setHint('Запас восстановлен. Продолжайте охлаждение поверхности или откройте арсенал клавишей B.');}else if(player.water>=player.maxWater){toast('БАК ПОЛОН');}else{toast('НЕТ ВОДЫ В РЕЗЕРВУАРЕ · ДОБЫВАЙТЕ ЛЁД','warn');}uiUpdate();saveGame(false);return;}
    toast('РЯДОМ НЕТ ОБЪЕКТОВ ДЛЯ ВЗАИМОДЕЙСТВИЯ','warn');}
  function nearestPrompt(){const dIce=angularDistance(player.n,iceN),dBase=angularDistance(player.n,stationN);if(dIce<4.2){$('interaction-prompt').classList.add('visible');$('interaction-prompt').querySelector('span').textContent=`ДОБЫТЬ ЛЁД · ${player.mineHits}/3`;return;}if(dBase<5.4){$('interaction-prompt').classList.add('visible');$('interaction-prompt').querySelector('span').textContent=player.iceRU>0?`ПЕРЕРАБОТАТЬ ЛЁД · ${player.iceRU} RU`:`ЗАПРАВИТЬ ВОДУ · ${Math.round(baseWater)} Л В БАКЕ`;return;}$('interaction-prompt').classList.remove('visible');}

  const upgrades=[
    {id:'pressure',title:'ПОВЫШЕНИЕ ДАВЛЕНИЯ',icon:'⌁',desc:'Увеличивает эффективность охлаждения на 25% за импульс.',cost:80,level:()=>player.damageLevel,max:3,apply:()=>player.damageLevel++},
    {id:'tank',title:'РАСШИРЕННЫЙ БАК',icon:'◒',desc:'Увеличивает объём личного бака на 20 литров.',cost:90,level:()=>Math.round((player.maxWater-60)/20)+1,max:4,apply:()=>{player.maxWater+=20;player.water=player.maxWater;}},
    {id:'shield',title:'ТЕРМОЗАЩИТА',icon:'⬡',desc:'Снижает скорость нагрева костюма на 12%.',cost:85,level:()=>player.shieldLevel,max:4,apply:()=>player.shieldLevel++},
    {id:'boots',title:'МАГНИТНЫЕ БОТИНКИ',icon:'⌖',desc:'Повышают скорость ходьбы и устойчивость на сфере.',cost:110,level:()=>player.bootsLevel||1,max:3,apply:()=>{player.bootsLevel=(player.bootsLevel||1)+1;}}
  ];
  function openModal(kind){modalKind=kind;modalLayer.hidden=false;modalContent.innerHTML='';if(kind==='store')renderStore();else if(kind==='build')renderBuild();else if(kind==='map')renderMap();else if(kind==='ai')renderAI();else if(kind==='pause')renderPause();}
  function closeModal(){modalLayer.hidden=true;modalKind='';}
  function renderStore(){modalKicker.textContent='EQUIPMENT & SYSTEMS';modalTitle.textContent='АРСЕНАЛ';const intro=document.createElement('div');intro.className='status-box';intro.innerHTML='Личный баланс: <b>'+Math.floor(player.credits)+' CR</b>. Улучшения действуют в рамках текущей кампании и сохраняются локально.';modalContent.appendChild(intro);const grid=document.createElement('div');grid.className='modal-grid';grid.style.marginTop='13px';for(const up of upgrades){const level=up.level(),maxed=level>=up.max,el=document.createElement('article');el.className='upgrade-card';el.innerHTML=`<div class="card-icon">${up.icon}</div><h3>${up.title}</h3><p>${up.desc}</p><div class="card-meta"><span>${maxed?'MAX УРОВЕНЬ':up.cost+' CR · T'+level}</span><button data-buy="${up.id}" ${maxed||player.credits<up.cost?'disabled':''}>${maxed?'МАКС':'КУПИТЬ'}</button></div>`;grid.appendChild(el);}modalContent.appendChild(grid);grid.querySelectorAll('[data-buy]').forEach(btn=>btn.addEventListener('click',()=>buyUpgrade(btn.dataset.buy)));}
  function buyUpgrade(id){const up=upgrades.find(u=>u.id===id);if(!up)return;const level=up.level();if(level>=up.max||player.credits<up.cost){toast('НЕДОСТАТОЧНО КРЕДИТОВ','warn');return;}player.credits-=up.cost;up.apply();toast(`УЛУЧШЕНИЕ УСТАНОВЛЕНО · ${up.title}`);uiUpdate();saveGame(false);renderStore();}
  function renderBuild(){modalKicker.textContent='INDUSTRIAL AUTOMATION';modalTitle.textContent='СТРОИТЕЛЬСТВО';const cost=160;const section=document.createElement('div');section.className='upgrade-card';section.innerHTML=`<div class="card-icon">⌘</div><h3>WATER TURBINE TURRET</h3><p>Автономно выбирает ближайшую горячую ячейку, подаёт охлаждающую смесь из общего резервуара. Для работы требуется вода в системе базы.</p><div class="key-value"><span>Стоимость</span><b>${cost} CR</b></div><div class="key-value"><span>Расход</span><b>3 л / импульс</b></div><div class="key-value"><span>Интервал</span><b>4.5 сек.</b></div><div class="card-meta"><span>${turret?'УЖЕ РАЗВЁРНУТА':'МОДУЛЬ T1'}</span><button id="build-turret" ${turret||player.credits<cost?'disabled':''}>${turret?'АКТИВНА':'РАЗВЕРНУТЬ'}</button></div>`;modalContent.appendChild(section);const note=document.createElement('div');note.className='status-box';note.style.marginTop='12px';note.innerHTML=turret?'Турель подключена к резервуару базы. Она расходует общий запас воды и не имеет привилегий игрока.':'Место установки: строительный слот рядом с водным модулем. Система подачи подключается автоматически в рамках вертикального среза.';modalContent.appendChild(note);$('build-turret')?.addEventListener('click',()=>{if(turret||player.credits<cost)return;player.credits-=cost;turret={water:48,lastShot:elapsed,shots:0};toast('WATER TURBINE TURRET РАЗВЁРНУТА');setHint('Турель работает автоматически. Поддерживайте запас воды в резервуаре и завершите охлаждение звезды.');uiUpdate();saveGame(false);renderBuild();});}
  function renderMap(){modalKicker.textContent='SOLAR SURFACE GRID';modalTitle.textContent='КАРТА СЕКТОРОВ';const info=document.createElement('div');info.className='status-box';info.innerHTML=`Охлаждено <b>${cells.filter(c=>c.heat<=0).length} / ${cells.length}</b> ячеек. Каждая ячейка хранит постоянное тепловое состояние. Ниже показан реестр ID, а не географическая развёртка сферы. Топология проекта основана на геодезическом дуале икосаэдра.`;modalContent.appendChild(info);const map=document.createElement('div');map.className='map-grid';for(const c of cells){const d=document.createElement('div');d.className='map-cell'+(c.heat<=0?' cooled':'');d.title=`Cell ${c.id} · Heat ${c.heat}`;map.appendChild(d);}modalContent.appendChild(map);const legend=document.createElement('div');legend.className='key-value';legend.innerHTML='<span>Горячая ячейка</span><b style="color:#f18a48">●</b>';modalContent.appendChild(legend);const legend2=document.createElement('div');legend2.className='key-value';legend2.innerHTML='<span>Охлаждённая ячейка</span><b style="color:#76e4d7">●</b>';modalContent.appendChild(legend2);}
  function renderAI(){modalKicker.textContent='AGENT CONTROL INTERFACE';modalTitle.textContent='AI LAB';const panel=document.createElement('div');panel.className='status-box';panel.innerHTML='<b>Локальный агент доступен.</b> Он использует тот же слой игровых действий, что и управление с клавиатуры. Внешние провайдеры OpenAI, Gemini, Claude и Ollama пока не подключены: для них нужен серверный шлюз, который хранит секреты вне браузера.';modalContent.appendChild(panel);const row=document.createElement('div');row.className='modal-list-row';row.style.marginTop='12px';row.innerHTML='<div><strong>AI Player · Local Planner</strong><small>Проверяет состояние, добывает лёд, возвращается к базе, пополняет воду и охлаждает ближайшую ячейку.</small></div><span class="muted">LOCAL</span>';modalContent.appendChild(row);const controls=document.createElement('div');controls.style.display='flex';controls.style.gap='8px';controls.style.marginTop='14px';controls.innerHTML='<button class="primary-btn" id="ai-run" '+(aiRunning?'disabled':'')+'>ЗАПУСТИТЬ АГЕНТА</button><button class="primary-btn" id="ai-stop" '+(!aiRunning?'disabled':'')+'>СТОП</button>';modalContent.appendChild(controls);const status=document.createElement('div');status.className='key-value';status.style.marginTop='12px';status.innerHTML='<span>Состояние агента</span><b id="ai-state">'+(aiRunning?'ВЫПОЛНЯЕТ ЗАДАЧУ':'ОЖИДАНИЕ')+'</b>';modalContent.appendChild(status);$('ai-run')?.addEventListener('click',()=>{closeModal();runLocalAgent();});$('ai-stop')?.addEventListener('click',()=>{aiStop=true;toast('AI-АГЕНТ ОСТАНОВЛЕН');});}
  function renderPause(){modalKicker.textContent='SESSION CONTROL';modalTitle.textContent='ПАУЗА';modalContent.innerHTML='<div class="modal-list"><div class="modal-list-row"><div><strong>Продолжить работу</strong><small>Вернуться к текущей операции.</small></div><button class="primary-btn" id="resume-game">ПРОДОЛЖИТЬ</button></div><div class="modal-list-row"><div><strong>Сохранить кампанию</strong><small>Записать состояние в локальное хранилище браузера.</small></div><button class="primary-btn" id="save-game">СОХРАНИТЬ</button></div><div class="modal-list-row"><div><strong>Начать заново</strong><small>Удалить локальное сохранение и сбросить мир.</small></div><button class="primary-btn" id="reset-game">СБРОС</button></div></div>';modalContent.querySelector('#resume-game').addEventListener('click',closeModal);modalContent.querySelector('#save-game').addEventListener('click',()=>{saveGame(true);});modalContent.querySelector('#reset-game').addEventListener('click',()=>{if(confirm('Удалить локальное сохранение и начать новую кампанию?')){localStorage.removeItem(SAVE_KEY);location.reload();}});}

  function saveGame(showToast=true){const data={version:3,player:{n:player.n,heading:player.heading,health:player.health,heat:player.heat,water:player.water,maxWater:player.maxWater,iceRU:player.iceRU,mineHits:player.mineHits,credits:player.credits,weaponLevel:player.weaponLevel,shieldLevel:player.shieldLevel,damageLevel:player.damageLevel,bootsLevel:player.bootsLevel||1,deaths:player.deaths},baseWater,totalIceDelivered,totalWaterRefilled,turret,totalCooling,completedCells,cells:cells.map(c=>c.heat),time:elapsed};try{localStorage.setItem(SAVE_KEY,JSON.stringify(data));savedAt=elapsed;$('save-status').textContent='СОХРАНЕНО · '+new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});if(showToast)toast('КАМПАНИЯ СОХРАНЕНА В БРАУЗЕРЕ');return true;}catch(e){console.warn(e);toast('НЕ УДАЛОСЬ СОХРАНИТЬ ПРОГРЕСС','warn');return false;}}
  function loadGame(){try{const raw=localStorage.getItem(SAVE_KEY);if(!raw)return false;const d=JSON.parse(raw);if(![2,3].includes(d.version)||!Array.isArray(d.cells)||d.cells.length!==cells.length)return false;Object.assign(player,d.player||{});baseWater=d.baseWater??32;totalIceDelivered=d.totalIceDelivered||0;totalWaterRefilled=d.totalWaterRefilled||0;turret=d.turret||null;totalCooling=d.totalCooling||0;completedCells=d.completedCells||0;cells.forEach((c,i)=>c.heat=clamp(Number(d.cells[i]??MAX_HEAT),0,MAX_HEAT));updateCellMesh();uiUpdate();return true;}catch(e){console.warn('Save load failed',e);return false;}}

  function death(){if(!player.alive)return;player.alive=false;player.deaths++;player.health=0;toast('ПЕРЕГРЕВ · АВАРИЙНОЕ ВОССТАНОВЛЕНИЕ','warn');setTimeout(()=>{player.n=[...startN];player.heading=[0,0,-1];player.heat=18;player.health=100;player.alive=true;player.elevation=0;player.jumpVelocity=0;toast('ВОЗВРАТ В КАПСУЛУ · ПРОГРЕСС СОХРАНЁН');uiUpdate();saveGame(false);},2600);}
  function updateSimulation(dt){if(modalKind==='pause')return;elapsed+=dt;if(player.alive){const id=nearestCell(player.n),onCooled=id>=0&&cells[id].heat<=0;const inSafeZone=angularDistance(player.n,stationN)<8.5;const heatRate=inSafeZone?-30:(onCooled?1.1:7.5)*(1-Math.min(.4,(player.shieldLevel-1)*.12));player.heat=clamp(player.heat+heatRate*dt,0,100);if(player.heat>95){player.health=clamp(player.health-12*dt,0,100);if(player.health<=0)death();}if(player.jumpVelocity!==0||player.elevation>0){player.elevation=Math.max(0,player.elevation+player.jumpVelocity*dt);player.jumpVelocity-=14*dt;if(player.elevation===0)player.jumpVelocity=0;}}
    let wetStateChanged=false;for(const c of cells)if(c.wet>0){const oldWet=c.wet;c.wet=Math.max(0,c.wet-dt);if(oldWet>0&&c.wet===0)wetStateChanged=true;}if(wetStateChanged)updateCellMesh();
    for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.p=v3.add(p.p,v3.mul(p.v,dt));p.v=v3.mul(p.v,.985);p.life-=dt;if(p.life<=0)particles.splice(i,1);}
    if(turret&&elapsed-turret.lastShot>4.5){turret.lastShot=elapsed;if(baseWater>=3){const target=nearestHotCell();if(target&&target.heat>0){baseWater-=3;turret.shots++;const before=target.heat;target.heat=Math.max(0,target.heat-210);totalCooling+=before-target.heat;earnCredits(Math.floor((before-target.heat)/140),'АВТОТУРЕЛЬ');if(before>0&&target.heat===0){completedCells++;earnCredits(35,'АВТОСЕКТОР');}spawnSteam(v3.mul(target.dir,WORLD_RADIUS*1.01),target.dir);updateCellMesh();uiUpdate();}}else toast('ТУРЕЛЬ ОЖИДАЕТ ВОДУ В РЕЗЕРВУАРЕ','warn');}
    if(elapsed-savedAt>15)saveGame(false);}

  function cameraMatrices(){updateCamera();const width=canvas.clientWidth,height=canvas.clientHeight;const projection=mat4.perspective(Math.PI/3,Math.max(.1,width/height),.1,1400);const view=mat4.lookAt(camera.position,camera.target,player.n);return mat4.multiply(projection,view);}
  let lastFrame=performance.now(),frameCount=0,fpsClock=0,lastUi=0;
  function resize(){const dpr=Math.min(window.devicePixelRatio||1,1.8)*renderQualityScale,w=Math.floor(canvas.clientWidth*dpr),h=Math.floor(canvas.clientHeight*dpr);if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h);}}
  const keys=new Set();let drag=false,lastMouse=null,pointerLocked=false;
  const touchCapable=window.matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0;
  let virtualMoveX=0,virtualMoveY=0,touchBoost=false,touchLookPointer=null,touchLookLast=null,stickPointer=null;
  const moveStick=$('move-stick'),moveKnob=$('move-knob');
  document.addEventListener('keydown',e=>{if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();if(!modalKind){keys.add(e.code);if(e.repeat)return;if(e.code==='KeyE')interact();if(e.code==='KeyB')openModal('store');if(e.code==='KeyV')openModal('build');if(e.code==='KeyM')openModal('map');if(e.code==='KeyJ')openModal('ai');if(e.code==='Space')jump();if(/^Digit[1-4]$/.test(e.code))selectWeapon(Number(e.code.slice(5))-1);if(e.code==='Escape'){if(pointerLocked)document.exitPointerLock();else openModal('pause');}}});
  document.addEventListener('keyup',e=>keys.delete(e.code));
  document.addEventListener('pointerlockchange',()=>{pointerLocked=document.pointerLockElement===canvas;});
  canvas.addEventListener('click',()=>{if(!touchCapable&&!modalKind&&!pointerLocked&&canvas.requestPointerLock)canvas.requestPointerLock();});
  document.addEventListener('mousemove',e=>{if(pointerLocked){rotatePlayerYaw(e.movementX);camera.pitch=clamp(camera.pitch-e.movementY*.0012,-.55,.38);}else if(drag&&lastMouse){rotatePlayerYaw(e.clientX-lastMouse.x);camera.pitch=clamp(camera.pitch-(e.clientY-lastMouse.y)*.0012,-.55,.38);lastMouse={x:e.clientX,y:e.clientY};}});
  canvas.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch'&&!pointerLocked){drag=true;lastMouse={x:e.clientX,y:e.clientY};}});
  function beginTouchLook(e){if(!touchCapable||modalKind)return;touchLookPointer=e.pointerId;touchLookLast={x:e.clientX,y:e.clientY};try{e.currentTarget.setPointerCapture(e.pointerId);}catch(_){}}
  function moveTouchLook(e){if(touchLookPointer===e.pointerId&&touchLookLast&&!modalKind){const dx=e.clientX-touchLookLast.x,dy=e.clientY-touchLookLast.y;rotatePlayerYaw(dx*.95);camera.pitch=clamp(camera.pitch-dy*.0019,-.55,.38);touchLookLast={x:e.clientX,y:e.clientY};e.preventDefault();}}
  function releaseTouchLook(e){if(!e||touchLookPointer===e.pointerId){touchLookPointer=null;touchLookLast=null;}}
  const touchLookZone=$('touch-look-zone');touchLookZone?.addEventListener('pointerdown',beginTouchLook);touchLookZone?.addEventListener('pointermove',moveTouchLook);touchLookZone?.addEventListener('pointerup',releaseTouchLook);touchLookZone?.addEventListener('pointercancel',releaseTouchLook);
  window.addEventListener('pointerup',e=>{drag=false;lastMouse=null;if(stickPointer===e.pointerId)resetStick();if(e.pointerId===undefined||e.pointerId===runPointer)touchBoost=false;if(e.pointerId===firePointer)firing=false;});
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  canvas.addEventListener('mousedown',e=>{if(e.button===0&&!touchCapable&&!modalKind)firing=true;});window.addEventListener('mouseup',e=>{if(e.button===0)firing=false;});
  let firePointer=null,runPointer=null;
  function updateStick(e){if(!moveStick)return;const r=moveStick.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2,lim=r.width*.34;let dx=e.clientX-cx,dy=e.clientY-cy;const len=Math.hypot(dx,dy);if(len>lim){dx*=lim/len;dy*=lim/len;}virtualMoveX=clamp(dx/lim,-1,1);virtualMoveY=clamp(-dy/lim,-1,1);if(moveKnob)moveKnob.style.transform=`translate(${dx}px,${dy}px)`;}
  function resetStick(){stickPointer=null;virtualMoveX=0;virtualMoveY=0;if(moveKnob)moveKnob.style.transform='translate(0,0)';}
  if(moveStick){moveStick.addEventListener('pointerdown',e=>{e.preventDefault();stickPointer=e.pointerId;try{moveStick.setPointerCapture(e.pointerId);}catch(_){}updateStick(e);});moveStick.addEventListener('pointermove',e=>{if(stickPointer===e.pointerId)updateStick(e);});moveStick.addEventListener('pointerup',e=>{if(stickPointer===e.pointerId)resetStick();});moveStick.addEventListener('pointercancel',resetStick);}
  $('touch-fire')?.addEventListener('pointerdown',e=>{e.preventDefault();firePointer=e.pointerId;firing=true;try{e.currentTarget.setPointerCapture(e.pointerId);}catch(_){}});
  $('touch-fire')?.addEventListener('pointerup',e=>{if(firePointer===e.pointerId){firePointer=null;firing=false;}});
  $('touch-fire')?.addEventListener('pointercancel',()=>{firePointer=null;firing=false;});
  $('touch-run')?.addEventListener('pointerdown',e=>{e.preventDefault();runPointer=e.pointerId;touchBoost=true;try{e.currentTarget.setPointerCapture(e.pointerId);}catch(_){}});
  $('touch-run')?.addEventListener('pointerup',e=>{if(runPointer===e.pointerId){runPointer=null;touchBoost=false;}});
  $('touch-run')?.addEventListener('pointercancel',()=>{runPointer=null;touchBoost=false;});
  $('touch-jump')?.addEventListener('pointerdown',e=>{e.preventDefault();jump();});
  $('touch-interact')?.addEventListener('pointerdown',e=>{e.preventDefault();interact();});
  window.__SOLAR_EXTINCTION_TOUCH_INPUT__=()=>({moveX:virtualMoveX,moveY:virtualMoveY,touchBoost,firing,cameraPitch:camera.pitch,heading:[...player.heading],position:[...player.n],elapsed,modalKind,dt:lastFrame});
  if(touchCapable){document.body.classList.add('touch-device');setTimeout(()=>toast('СЕНСОРНОЕ УПРАВЛЕНИЕ: ЛЕВЫЙ СТИК · ПРАВАЯ ЗОНА ОБЗОРА · FIRE / E / ↑'),1200);}
  function selectWeapon(index){if(index!==0){toast('ИНСТРУМЕНТ ЗАБЛОКИРОВАН · ОТКРОЙТЕ АРСЕНАЛ','warn');return;}document.querySelectorAll('.quick-slot').forEach(b=>b.classList.toggle('selected',Number(b.dataset.weapon)===index));}
  function inputLoop(dt){if(modalKind)return;let x=(keys.has('KeyD')?1:0)-(keys.has('KeyA')?1:0)+virtualMoveX,y=(keys.has('KeyW')?1:0)-(keys.has('KeyS')?1:0)+virtualMoveY;const mag=Math.hypot(x,y);if(mag>1){x/=mag;y/=mag;}if(x||y)movePlayer(x,y,dt,keys.has('ShiftLeft')||keys.has('ShiftRight')||touchBoost);if(firing)fireWeapon();}
  // Input and rendering share one animation loop.
  function mainLoop(now){
    resize();
    const frameNow=Number.isFinite(now)?now:performance.now();const dt=Math.max(0,Math.min(.05,(frameNow-lastFrame)/1000));
    lastFrame=frameNow;
    inputLoop(dt);
    updateSimulation(dt);
    const vp=cameraMatrices();
    if(!window.__SE_TEST_MODE__){
      gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
      gl.clearColor(.012,.026,.041,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(program);gl.uniform1i(pbrLoc.ready,pbrTexturesReady?1:0);if(pbrTexturesReady){for(let i=0;i<3;i++){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,pbrTextureObjects[i]);}}
      gl.uniformMatrix4fv(loc.vp,false,vp);gl.uniform3fv(loc.camera,camera.position);gl.uniform1f(loc.time,elapsed);drawWorld(elapsed);
    }
    refreshAim();nearestPrompt();
    if(elapsed-lastUi>.15){uiUpdate();lastUi=elapsed;}
    fpsClock+=dt;frameCount++;if(fpsClock>1){$('build-tag')?.setAttribute('title','ART PASS 0.4 · '+Math.round(frameCount/fpsClock)+' FPS');frameCount=0;fpsClock=0;}
    requestAnimationFrame(mainLoop);
  }

  // A local, deterministic AI worker. It uses the same validated action functions as the visible controls.
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  function observeGame(){return {version:4,simTime:elapsed,renderer:rendererName,renderQualityScale,player:{position:[...player.n],heat:player.heat,health:player.health,water:player.water,iceRU:player.iceRU,credits:player.credits,alive:player.alive},solar:{cooled:cells.filter(c=>c.heat<=0).length,total:cells.length,nearestHotCell:nearestHotCell().id},resources:{baseWater,totalIceDelivered,totalWaterRefilled,iceDistance:angularDistance(player.n,iceN),baseDistance:angularDistance(player.n,stationN)},turret:!!turret};}
  function agentMoveToward(targetN,seconds){
    let remaining=Math.min(seconds,2);
    while(remaining>0.001){
      const dist=angularDistance(player.n,targetN);if(dist<.65)break;
      const step=Math.min(.1,remaining,dist/PLAYER_SPEED);
      const tangent=v3.project(targetN,player.n);if(v3.len(tangent)<.0001)break;
      const desired=v3.norm(tangent),dir=collisionAdjustedDirection(player.n,desired,PLAYER_SPEED*step);
      if(!dir){remaining-=step;continue;}
      const proposed=v3.norm(v3.add(v3.mul(player.n,Math.cos(PLAYER_SPEED*step/WORLD_RADIUS)),v3.mul(dir,Math.sin(PLAYER_SPEED*step/WORLD_RADIUS))));
      const next=resolveSurfaceCollisions(player.n,proposed);
      if(angularDistance(next,player.n)>.0005){player.heading=v3.norm(v3.project(v3.sub(next,player.n),next));player.n=next;}
      remaining-=step;
    }
    updateCamera();return observeGame();
  }
  function agentMine(){if(angularDistance(player.n,iceN)>4.2)return {status:'rejected',error:'OUT_OF_RANGE'};if(elapsed-player.lastMine<.35)return {status:'rejected',error:'COOLDOWN_ACTIVE'};player.lastMine=elapsed;player.mineHits++;if(player.mineHits>=3){player.mineHits=0;player.iceRU++;}uiUpdate();return {status:'completed',iceRU:player.iceRU};}
  function agentDeposit(){if(angularDistance(player.n,stationN)>5.4)return {status:'rejected',error:'OUT_OF_RANGE'};if(player.iceRU<=0)return {status:'rejected',error:'NO_ICE'};const n=player.iceRU;player.iceRU=0;baseWater+=n*10;totalIceDelivered+=n;uiUpdate();return {status:'completed',iceDelivered:n,waterAdded:n*10};}
  function agentRefill(){if(angularDistance(player.n,stationN)>5.4)return {status:'rejected',error:'OUT_OF_RANGE'};const n=Math.min(player.maxWater-player.water,baseWater);if(n<=0)return {status:'rejected',error:'NO_WATER'};player.water+=n;baseWater-=n;totalWaterRefilled+=n;uiUpdate();return {status:'completed',waterAdded:n};}
  function agentFireCell(cellId){const c=cells[cellId];if(!c||c.heat<=0)return {status:'rejected',error:'INVALID_TARGET'};if(angularDistance(player.n,c.dir)>20||v3.dot(player.n,c.dir)<.82)return {status:'rejected',error:'OUT_OF_RANGE'};if(elapsed-player.lastFire<.34)return {status:'rejected',error:'COOLDOWN_ACTIVE'};if(player.water<WATER_PER_SHOT)return {status:'rejected',error:'INSUFFICIENT_WATER'};player.lastFire=elapsed;player.water-=WATER_PER_SHOT;const old=c.heat;c.heat=Math.max(0,c.heat-265*(1+(player.damageLevel-1)*.25));totalCooling+=old-c.heat;earnCredits(Math.floor((old-c.heat)/100),'AI PLAYER');if(old>0&&c.heat===0){completedCells++;earnCredits(35,'AI СЕКТОР');}updateCellMesh();uiUpdate();saveGame(false);return {status:'completed',cellId,heat:c.heat};}
  function agentPurchase(id){const up=upgrades.find(x=>x.id===id);if(!up||player.credits<up.cost||up.level()>=up.max)return {status:'rejected',error:'PURCHASE_DENIED'};player.credits-=up.cost;up.apply();uiUpdate();saveGame(false);return {status:'completed',upgradeId:id};}
  async function waitForGameDelta(delta,timeoutMs=8000){const t0=elapsed,wall=Date.now();while(elapsed-t0<delta){if(Date.now()-wall>timeoutMs)throw new Error('SIMULATION_CLOCK_STALLED');await wait(40);}}
  async function runLocalAgent(){if(aiRunning)return;aiRunning=true;aiStop=false;lastAgentReport=[];toast('AI PLAYER ЗАПУЩЕН · РЕЖИМ ЛОКАЛЬНОГО АГЕНТА');setHint('AI Player выполняет задачу через структурированные игровые действия. Остановить можно через AI LAB.');const log=[];const step=async(label,fn)=>{if(aiStop)throw new Error('STOPPED');const result=fn();log.push({label,result,gameTime:elapsed});if(result&&result.status==='rejected')throw new Error('ACTION_REJECTED:'+label+':'+result.error);toast('AI · '+label);const settle=(label.startsWith('Добыча льда')||label.startsWith('Охлаждение ячейки'))?.36:.12;await waitForGameDelta(settle);return result;};try{
      let state=observeGame();if(state.resources.iceDistance>4){agentMoveToward(iceN,2);if(angularDistance(player.n,iceN)>4.2)agentMoveToward(iceN,2);}
      if(angularDistance(player.n,iceN)>4.2)throw new Error('ICE_NODE_UNREACHABLE');
      await step('Добыча льда · 1/3',agentMine);await step('Добыча льда · 2/3',agentMine);await step('Добыча льда · 3/3',agentMine);
      if(player.iceRU<=0)throw new Error('ICE_EXTRACTION_FAILED');agentMoveToward(stationN,2);if(angularDistance(player.n,stationN)>5.4)agentMoveToward(stationN,2);
      await step('Доставка ресурса',agentDeposit);await step('Заправка системы',agentRefill);
      const target=nearestHotCell();let shots=0;while(target.heat>0&&player.water>=WATER_PER_SHOT&&shots<6){await step('Охлаждение ячейки · '+(shots+1),()=>agentFireCell(target.id));shots++;}
      if(target.heat>0)throw new Error('COOLING_INCOMPLETE');if(player.credits>=upgrades[0].cost)await step('Покупка улучшения',()=>agentPurchase('pressure'));
      lastAgentReport=log;setHint('AI Player завершил план: добыл лёд, доставил его, заправил распылитель и охладил сектор.');toast('AI PLAYER · ПЛАН ЗАВЕРШЁН');
    }catch(e){lastAgentReport=log;setHint('AI Player остановился: '+e.message+'. Проверьте расстояние, ресурсы и состояние симуляции.');toast(e.message==='STOPPED'?'AI PLAYER ОСТАНОВЛЕН':'AI PLAYER · '+e.message,'warn');}finally{aiRunning=false;uiUpdate();saveGame(false);}}

  window.SolarExtinctionAgent=Object.freeze({schemaVersion:'0.4-local',observe_game:observeGame,get_player_status:()=>observeGame().player,get_nearby_objects:()=>({iceNode:{id:'ice_node_01',distance:angularDistance(player.n,iceN)},waterModule:{id:'water_module_01',distance:angularDistance(player.n,stationN)},solidObjects:surfaceObstacles.map(o=>({name:o.name,distance:angularDistance(player.n,o.n),radius:o.radius,clearance:angularDistance(player.n,o.n)-o.radius-.58}))}),move_player:(direction,durationSeconds)=>{if(!direction||!Number.isFinite(direction.x)||!Number.isFinite(direction.z)||Math.hypot(direction.x,direction.z)<.01||durationSeconds>2||durationSeconds<=0)return {status:'rejected',error:'INVALID_DIRECTION_OR_DURATION'};let remaining=durationSeconds;while(remaining>.001){const step=Math.min(.05,remaining);movePlayer(direction.x,direction.z,step,false);remaining-=step;}return {status:'completed',player:observeGame().player};},interact:()=>{const beforeIce=player.iceRU,beforeWater=player.water;interact();return {status:'completed',iceDelta:player.iceRU-beforeIce,waterDelta:player.water-beforeWater};},collect_ice:agentMine,transport_ice:agentDeposit,refill_water:agentRefill,fire_weapon:agentFireCell,purchase_upgrade:agentPurchase,place_turret:()=>{if(turret)return {status:'rejected',error:'ALREADY_BUILT'};if(angularDistance(player.n,stationN)>8)return {status:'rejected',error:'OUT_OF_RANGE'};if(player.credits<160)return {status:'rejected',error:'INSUFFICIENT_CREDITS'};player.credits-=160;turret={water:48,lastShot:elapsed,shots:0};uiUpdate();saveGame(false);return {status:'completed',type:'WATER_TURBINE_TURRET'};},save_game:()=>saveGame(false)?{status:'completed'}:{status:'rejected',error:'SAVE_UNAVAILABLE'},inspect_solar_surface:()=>cells.filter(c=>v3.dot(c.dir,player.n)>.6).map(c=>({cellId:c.id,heatQ:c.heat,state:c.heat===0?'COOLED':'HOT',distance:angularDistance(c.dir,player.n)})),run_local_player:runLocalAgent,get_last_run:()=>lastAgentReport.map(x=>({...x})),get_agent_status:()=>({running:aiRunning,lastRun:lastAgentReport.map(x=>({...x}))})});

  function playShotSound(){try{if(!audioContext)audioContext=new (window.AudioContext||window.webkitAudioContext)();if(audioContext.state==='suspended')audioContext.resume();const osc=audioContext.createOscillator(),gain=audioContext.createGain(),filter=audioContext.createBiquadFilter();osc.type='triangle';osc.frequency.setValueAtTime(190,audioContext.currentTime);osc.frequency.exponentialRampToValueAtTime(85,audioContext.currentTime+.12);filter.type='lowpass';filter.frequency.value=620;gain.gain.setValueAtTime(.035,audioContext.currentTime);gain.gain.exponentialRampToValueAtTime(.001,audioContext.currentTime+.14);osc.connect(filter);filter.connect(gain);gain.connect(audioContext.destination);osc.start();osc.stop(audioContext.currentTime+.15);}catch(e){soundOn=false;toast('WEB AUDIO НЕДОСТУПЕН','warn');}}

  $('store-open').addEventListener('click',()=>openModal('store'));$('build-open').addEventListener('click',()=>openModal('build'));$('map-open').addEventListener('click',()=>openModal('map'));$('ai-open').addEventListener('click',()=>openModal('ai'));$('pause-btn').addEventListener('click',()=>openModal('pause'));$('modal-close').addEventListener('click',closeModal);modalLayer.addEventListener('click',e=>{if(e.target===modalLayer)closeModal();});$('sound-btn').addEventListener('click',()=>{soundOn=!soundOn;if(soundOn){try{audioContext=new (window.AudioContext||window.webkitAudioContext)();playShotSound();}catch(e){soundOn=false;}}$('sound-btn').style.color=soundOn?'var(--cyan)':'#aec6ce';toast(soundOn?'ЗВУК ВКЛЮЧЁН':'ЗВУК ВЫКЛЮЧЕН');});

  let deferredInstallPrompt=null;
  const installBtn=$('install-btn');
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstallPrompt=e;if(installBtn)installBtn.hidden=false;});
  installBtn?.addEventListener('click',async()=>{if(deferredInstallPrompt){deferredInstallPrompt.prompt();await deferredInstallPrompt.userChoice;deferredInstallPrompt=null;installBtn.hidden=true;}else{toast(/iPhone|iPad|iPod/i.test(navigator.userAgent)?'Safari: Поделиться → На экран «Домой»':'В меню браузера выберите «Установить приложение»');}});
  window.addEventListener('appinstalled',()=>{if(installBtn)installBtn.hidden=true;toast('SOLAR EXTINCTION УСТАНОВЛЕНА');});

  buildStaticEnvironment();
  const loaded=loadGame();if(loaded){toast('КАМПАНИЯ ВОССТАНОВЛЕНА ИЗ СОХРАНЕНИЯ');}else{updateCellMesh();uiUpdate();toast('ДОБРО ПОЖАЛОВАТЬ, ОПЕРАТОР. КОНТРАКТ SE-001 АКТИВЕН.');}
  window.addEventListener('beforeunload',()=>saveGame(false));
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')saveGame(false);});
  updateCamera();uiUpdate();
  // Expose an observable build status for smoke tests and external browser controllers.
  window.__SOLAR_EXTINCTION_READY__=true;
  if(new URLSearchParams(location.search).has('debug'))window.__SOLAR_EXTINCTION_DEBUG__=Object.freeze({getState:observeGame,save:()=>saveGame(false),version:'0.4'});
  requestAnimationFrame(mainLoop);
})();
