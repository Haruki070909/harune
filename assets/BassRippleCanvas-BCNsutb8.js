import{r as z,j as Xt}from"./vendor-react-Dy7tRsQ9.js";import{u as Fe,q as Be,B as Ie}from"./audio-dsp-CNB_j2TB.js";import{u as Ve}from"./index-aFxNejMa.js";const O={deep:[.02,.055,.165],mid:[.055,.25,.58],bright:[.18,.72,.98],accent2:[.46,.44,.96],glow:[.86,.96,1]};function Pe(p){const b=p.split(",").map(v=>parseFloat(v.trim()));return b.length!==3||b.some(v=>!Number.isFinite(v))?[.2,.72,.96]:[Math.min(1,Math.max(.05,b[0]/255)),Math.min(1,Math.max(.05,b[1]/255)),Math.min(1,Math.max(.05,b[2]/255))]}function V(p,b){const v=Math.round(Math.min(1,Math.max(0,p[0]))*255),w=Math.round(Math.min(1,Math.max(0,p[1]))*255),nt=Math.round(Math.min(1,Math.max(0,p[2]))*255);return`rgba(${v},${w},${nt},${b.toFixed(3)})`}const qe=`
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`,Le=`
precision mediump float;

varying vec2 vUv;

uniform vec2 uRes;
uniform float uTime;
uniform float uBass;
uniform float uKick;
uniform float uMid;
uniform float uHigh;
uniform int uMode;
uniform int uVibe; // 0 = chill mist, 1 = groove, 2 = bass & beat shockwave
uniform vec3 uDeep;
uniform vec3 uMidCol;
uniform vec3 uBright;
uniform vec3 uAccent2;
uniform vec3 uGlow;
uniform vec4 uRipples[8];
uniform float uRippleInitR[8];
uniform vec4 uEmitter;
uniform float uBrightness;
uniform float uBassGlow;

// Zero-loop, 100% seamless C-infinity smooth optical water caustics (no mod/sign/division glitches EVER!)
float fastCaustics(vec2 p, float t) {
  vec2 q = p * 3.3;
  float a = sin(q.x + sin(q.y * 0.92 + t * 0.65)) * cos(q.y - cos(q.x * 0.86 - t * 0.54));
  float b = sin(q.x * 1.42 - q.y * 1.12 + t * 0.48) * cos(q.x * 0.78 + q.y * 1.48 - t * 0.40);
  float net = 1.0 - abs(a + b * 0.62) * 0.86;
  return pow(clamp(net, 0.0, 1.0), 5.2);
}

void main() {
  float aspect = uRes.x / max(1.0, uRes.y);
  vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);

  // 1. Single-pass analytical 2D liquid ripple slope (3x faster than 3-sample finite differences!)
  vec2 slope = vec2(
    cos(p.x * 4.8 + p.y * 2.2 + uTime * 1.0) * 0.042,
    sin(p.x * -3.6 + p.y * 5.8 - uTime * 0.85) * 0.036
  );

  if (uMode == 1) {
    slope.y += cos(p.y * 7.0 - uTime * 1.35 + sin(p.x * 2.5 + uTime * 0.55) * 0.8) * (0.10 + uKick * 0.14);
  }

  float wobble = sin(p.x * 3.4 + uTime * 0.35) * cos(p.y * 3.1 - uTime * 0.28) * 0.036;
  float speed = (uVibe == 2) ? 0.58 : (uVibe == 0 ? 0.24 : (uMode == 2 ? 0.34 : 0.44));
  float freq = (uVibe == 2) ? 48.0 : (uVibe == 0 ? 20.0 : (uMode == 2 ? 44.0 : 35.0));

  for (int i = 0; i < 8; i++) {
    vec4 rp = uRipples[i];
    if (rp.w > 0.01 && rp.z < 4.8) {
      float age = rp.z;
      float rad = uRippleInitR[i] + age * speed;
      vec2 dp = p - rp.xy;
      float dist = sqrt(dot(dp, dp) + 0.0006);
      float d = (dist + wobble * min(1.0, age + 0.25)) - rad;
      float invW = (uVibe == 2)
        ? 1.0 / (0.044 + age * 0.026)
        : (uVibe == 0 ? 1.0 / (0.12 + age * 0.055) : 1.0 / (0.072 + age * 0.038));
      float dn = d * invW;
      if (abs(dn) < 2.6) {
        float fadeIn = smoothstep(0.0, 0.08, age);
        float decayRate = (uVibe == 0) ? 0.56 : 0.86;
        float env = exp(-(dn * dn)) * exp(-age * decayRate) * rp.w * fadeIn;
        // Analytical radial wave slope
        float dh = (cos(d * freq) * 0.85 + cos(d * freq * 1.6 + 0.4) * 0.25) * env;
        slope += (dp / dist) * (dh * (uVibe == 2 ? 1.12 : (uVibe == 0 ? 0.46 : 0.78)));
      }
    }
  }

  // 2. Single-pass iridescent fluid mesh gradient (refracted by liquid ripple slope!)
  vec2 refr = slope * (uVibe == 2 ? 0.044 : (uVibe == 0 ? 0.018 : 0.030));
  vec2 uv = vUv + refr;
  vec2 pr = p + refr;

  vec2 c1 = vec2(0.24 + sin(uTime * 0.23) * 0.16, 0.76 + cos(uTime * 0.19) * 0.14);
  vec2 c2 = vec2(0.78 + cos(uTime * 0.21) * 0.16, 0.26 + sin(uTime * 0.25) * 0.15);
  vec2 c3 = vec2(0.74 + sin(uTime * 0.17 + 1.4) * 0.18, 0.78 + cos(uTime * 0.22 + 0.8) * 0.12);
  vec2 c4 = vec2(0.26 + cos(uTime * 0.20 + 2.1) * 0.15, 0.24 + sin(uTime * 0.18 + 1.2) * 0.14);

  vec2 d1 = uv - c1;
  vec2 d2 = uv - c2;
  vec2 d3 = uv - c3;
  vec2 d4 = uv - c4;

  float b1 = exp(-dot(d1, d1) * 3.1);
  float b2 = exp(-dot(d2, d2) * 3.3);
  float b3 = exp(-dot(d3, d3) * 3.5);
  float b4 = exp(-dot(d4, d4) * 3.6);

  float bassFlash = uKick * uBassGlow;
  vec3 col = uDeep * 0.92;
  col = mix(col, uMidCol, clamp(b1 * 0.78 + b4 * 0.58 + 0.18, 0.0, 1.0));
  col += uBright * (b1 * (0.28 + bassFlash * 0.24) + b2 * (0.20 + uBass * uBassGlow * 0.18));
  col += uAccent2 * (b3 * (0.26 + uMid * 0.18) + b4 * (0.18 + uHigh * 0.14));

  // Soft luminous glow hugging the center artwork or Mobile Landscape cutout emitter (controlled by uBassGlow!)
  if (uEmitter.w > 0.01) {
    float ed = length(pr - uEmitter.xy);
    float ringD = max(0.0, ed - uEmitter.z * 0.88);
    if (uVibe == 2) {
      // Bass Shock: razor crisp punchy sub-bass ring hugging emitter + wide low-end aura
      float crispShock = exp(-pow(max(0.0, ed - uEmitter.z * (0.94 + bassFlash * 0.16)), 2.0) / 0.0045) * uEmitter.w * (0.10 + bassFlash * 0.62);
      float deepAura = exp(-(ringD * ringD) / (0.068 + bassFlash * 0.085)) * uEmitter.w * (0.16 + bassFlash * 0.42);
      col += mix(uBright, uGlow, 0.55) * (crispShock + deepAura);
    } else if (uVibe == 0) {
      // Chill Mist: wide warm velvet mist breathing gently
      float mistAura = exp(-(ringD * ringD) / 0.14) * uEmitter.w * (0.20 + uBass * 0.14);
      col += mix(uAccent2, uGlow, 0.35) * mistAura;
    } else {
      float aura = exp(-(ringD * ringD) / (0.048 + bassFlash * 0.052)) * uEmitter.w * (0.14 + bassFlash * 0.36);
      col += mix(uBright, uGlow, 0.40) * aura;
    }
  }

  // Smooth zero-loop optical caustics (slow dreamy veil for Chill, energetic shimmer for Bass)
  float caustSpeed = (uVibe == 0) ? 0.22 : (uVibe == 2 ? 0.88 : 0.55);
  float caustAmt = (uVibe == 0) ? 0.085 : ((uMode == 1) ? 0.11 : (uMode == 2 ? 0.22 : 0.17));
  float caust = fastCaustics(pr + vec2(uTime * (uVibe == 0 ? 0.012 : 0.025), -uTime * 0.016), uTime * caustSpeed);
  col += mix(uBright, uGlow, 0.50) * caust * (caustAmt + bassFlash * (uVibe == 0 ? 0.05 : 0.20));

  // Subtle single-pass iridescent shimmer + directional liquid crescent water glint
  col += vec3(slope.x, 0.0, -slope.x) * (uVibe == 0 ? 0.015 : (0.03 + bassFlash * 0.045));
  vec3 N = normalize(vec3(slope * 1.1, 1.0));
  vec3 H = normalize(vec3(-0.38, 0.56, 1.73));
  float spec = pow(max(dot(N, H), 0.0), 48.0);
  float glint = smoothstep(0.32, 0.72, spec) * (uVibe == 0 ? 0.10 : (0.26 + bassFlash * (uVibe == 2 ? 0.55 : 0.42)));
  col += uGlow * glint * 0.42;

  // Anti-glare soft luminance shoulder (prevents white/bright album covers from ever blinding!)
  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  if (luma > 0.62) {
    col *= (0.62 + (luma - 0.62) * 0.38) / max(0.001, luma);
  }

  // Soft depth vignette + user-controlled stage brightness + controlled bass breathing
  vec2 vc = vUv - 0.5;
  float vig = 1.0 - smoothstep(0.45, 1.35, length(vc) * 1.35);
  col *= (0.72 + 0.28 * vig) * uBrightness * (1.0 + bassFlash * 0.08);

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;function Te(p,b,v){const w=p.createShader(b);return w?(p.shaderSource(w,v),p.compileShader(w),p.getShaderParameter(w,p.COMPILE_STATUS)?w:(p.deleteShader(w),null)):null}function Ue(){const p=document.createElement("canvas");p.width=64,p.height=64;const b=p.getContext("2d");if(b){const v=b.createRadialGradient(32,32,0,32,32,32);v.addColorStop(0,"rgba(255,255,255,1)"),v.addColorStop(.28,"rgba(255,255,255,0.65)"),v.addColorStop(.65,"rgba(255,255,255,0.16)"),v.addColorStop(1,"rgba(255,255,255,0)"),b.fillStyle=v,b.fillRect(0,0,64,64)}return p}function Ce(p,b,v,w){if(w<3)return;const nt=(b[w-1]+b[0])*.5,St=(v[w-1]+v[0])*.5;p.beginPath(),p.moveTo(nt,St);for(let D=0;D<w;D++){const pt=D+1===w?0:D+1;p.quadraticCurveTo(b[D],v[D],(b[D]+b[pt])*.5,(v[D]+v[pt])*.5)}p.closePath()}function Ke({mode:p="wave3d",intensity:b=1,className:v="",interactive:w=!0,pauseWhenFullscreen:nt=!1,lowCpu:St=!1,origin:D=null,anchorRef:pt,onKickFrame:Zt}){const Jt=z.useRef(null),Qt=z.useRef(null),te=z.useRef(null),At=z.useRef(p);At.current=p;const ee=z.useRef(b);ee.current=b;const ae=z.useRef(nt);ae.current=nt;const It=z.useRef(St);It.current=St;const Vt=z.useRef(D);Vt.current=D;const oe=z.useRef(pt);oe.current=pt;const qt=z.useRef(Zt);return qt.current=Zt,z.useEffect(()=>{const et=Jt.current,J=Qt.current,st=te.current;if(!et||!J||!st)return;const t=J.getContext("webgl",{alpha:!1,antialias:!1,depth:!1,stencil:!1,powerPreference:"high-performance",preserveDrawingBuffer:!1}),e=st.getContext("2d",{alpha:!0}),ie=Ue();let u=null,dt=null,gt=null,kt=null,ne=null,se=null,le=null,re=null,ce=null,ue=null,fe=null,Lt=null,he=null,me=null,pe=null,de=null,ge=null,be=null,Me=null,Ut=null,xe=null,ve=null;if(t&&(dt=Te(t,t.VERTEX_SHADER,qe),gt=Te(t,t.FRAGMENT_SHADER,Le),dt&&gt&&(u=t.createProgram(),u)))if(t.attachShader(u,dt),t.attachShader(u,gt),t.linkProgram(u),t.getProgramParameter(u,t.LINK_STATUS)){t.useProgram(u),kt=t.createBuffer(),t.bindBuffer(t.ARRAY_BUFFER,kt),t.bufferData(t.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),t.STATIC_DRAW);const S=t.getAttribLocation(u,"aPos");t.enableVertexAttribArray(S),t.vertexAttribPointer(S,2,t.FLOAT,!1,0,0),ne=t.getUniformLocation(u,"uRes"),se=t.getUniformLocation(u,"uTime"),le=t.getUniformLocation(u,"uBass"),re=t.getUniformLocation(u,"uKick"),ce=t.getUniformLocation(u,"uMid"),ue=t.getUniformLocation(u,"uHigh"),fe=t.getUniformLocation(u,"uMode"),Lt=t.getUniformLocation(u,"uVibe"),he=t.getUniformLocation(u,"uDeep"),me=t.getUniformLocation(u,"uMidCol"),pe=t.getUniformLocation(u,"uBright"),de=t.getUniformLocation(u,"uAccent2"),ge=t.getUniformLocation(u,"uGlow"),be=t.getUniformLocation(u,"uRipples"),Me=t.getUniformLocation(u,"uRippleInitR"),Ut=t.getUniformLocation(u,"uEmitter"),xe=t.getUniformLocation(u,"uBrightness"),ve=t.getUniformLocation(u,"uBassGlow")}else t.deleteProgram(u),u=null;let M=320,r=200,at=1;const ye=()=>{M=Math.max(2,et.clientWidth),r=Math.max(2,et.clientHeight);const S=Math.min(.42,560/Math.max(1,M)),h=Math.max(2,Math.floor(M*S)),A=Math.max(2,Math.floor(r*S));(J.width!==h||J.height!==A)&&(J.width=h,J.height=A),t&&t.viewport(0,0,h,A),at=1;const n=Math.max(2,Math.floor(M*at)),ut=Math.max(2,Math.floor(r*at));(st.width!==n||st.height!==ut)&&(st.width=n,st.height=ut)};ye();const we=new ResizeObserver(ye);we.observe(et);const Bt=[],lt=[],N=[],$=new Float32Array(32),Dt=new Float32Array(8),Pt=new Float32Array(36),Tt=new Float32Array(36),Re=performance.now(),j=(S,h,A,n,ut,c=!1,ft="left",yt=!0)=>{const g=(performance.now()-Re)*.001,X=M/Math.max(1,r),zt=(S-.5)*X,Ht=1-h-.5;Bt.unshift({x:zt,y:Ht,bornSec:g,strength:n,initR:A,trackEmitter:yt}),Bt.length>8&&(Bt.length=8);const Et=[];for(let F=0;F<24;F++){const G=ut[Math.floor(F/24*32)]||0;Et.push(Math.sin(F*.95+g*2.2)*.34+Math.cos(F*1.55-g*1.8)*.24+G*.85)}lt.unshift({cx:S*M,cy:h*r,startR:Math.max(16,A*r),bornSec:g,power:n,phase:Math.random()*Math.PI*2,lobes:Et,isCutout:c,cutoutSide:ft,trackEmitter:yt}),lt.length>6&&(lt.length=6);const o=Math.min(7,Math.max(3,Math.round(n*4.5))),wt=Math.max(14,A*r);for(let F=0;F<o;F++){let G=Math.random()*Math.PI*2;if(c){const Z=(Math.random()-.5)*Math.PI*.92;G=ft==="left"?Z:Math.PI+Z}const C=28+Math.random()*64+n*34;N.push({x:S*M+Math.cos(G)*wt,y:h*r+Math.sin(G)*wt,vx:Math.cos(G)*C,vy:Math.sin(G)*C,size:4.5+Math.random()*7.5,life:0,maxLife:1.6+Math.random()*1.6,phase:Math.random()*Math.PI*2})}N.length>44&&N.splice(0,N.length-44)},Gt=new Float32Array(48),Q=Vt.current;Q&&Q.emitterKind!=="ambient"?j(Q.nx,Q.ny,Q.initRadius,.9,Gt,Q.emitterKind==="cutout-ios"||Q.emitterKind==="cutout-android",Q.cutoutSide||"left"):j(.5,.5,.04,.75,Gt,!1,"left");const Se=S=>{if(!w)return;const h=et.getBoundingClientRect(),A=(S.clientX-h.left)/Math.max(1,h.width),n=(S.clientY-h.top)/Math.max(1,h.height);j(A,n,.02,1.28,Gt,!1,"left",!1)};w&&et.addEventListener("pointerdown",Se);const bt=[...O.deep],Mt=[...O.mid],H=[...O.bright],Y=[...O.accent2],q=[...O.glow];let rt=0,xt=performance.now(),Ct=-1,R=0,T=0,_=0,Wt=0,ct=0,Kt=!1;const vt=S=>{var Ae;if(document.hidden){xt=S,rt=requestAnimationFrame(vt);return}const h=Ve.getState();if(ae.current&&h.isFullscreenOpen){xt=S,rt=requestAnimationFrame(vt);return}if(It.current&&S-xt<31){rt=requestAnimationFrame(vt);return}const A=Math.min(.05,Math.max(.001,(S-xt)*.001));xt=S;const n=(S-Re)*.001,ut=Fe.getState(),c=Be.getTelemetry(h.isPlaying,h.playbackRate,h.eqGains,S),ft=ee.current;Ct<0&&(Ct=c.beatId);const yt=h.stageVibePreset||"auto",g=yt==="chill"?"chill":yt==="bass"?"club":h.trackVibe||Be.getTrackVibe(),X=g!=="chill"&&(c.bpm>=116||c.mid+c.high>.48||c.kick>.55),zt=g==="chill"?8:g==="club"?X?56:42:X?38:24,Ht=g==="chill"?4.2:g==="club"?X?20:14:X?15:9.5,Et=1-Math.exp(-A*(c.kick>R?zt:Ht));R+=(c.kick-R)*Et,T+=(c.bass-T)*(1-Math.exp(-A*(g==="chill"?8:X?26:18))),_+=(c.mid-_)*(1-Math.exp(-A*(g==="chill"?7:X?24:15))),Wt+=(c.high-Wt)*(1-Math.exp(-A*(g==="chill"?7:X?24:14))),qt.current&&qt.current(R);let o=Vt.current;const wt=(Ae=oe.current)==null?void 0:Ae.current;if(wt&&M>40&&r>40){const i=wt.getBoundingClientRect();i.width>24&&i.height>24&&(o={nx:(i.left+i.width*.5)/M,ny:(i.top+i.height*.5)/r,initRadius:Math.min(i.width,i.height)*.49/r,emitterKind:"center-art"})}const F=(o==null?void 0:o.emitterKind)==="cutout-ios"||(o==null?void 0:o.emitterKind)==="cutout-android",G=(o==null?void 0:o.cutoutSide)||(o&&o.nx>.5?"right":"left"),C=!!(o&&o.emitterKind!=="ambient");if(c.beatId>Ct){if(Ct=c.beatId,g!=="chill"||n-ct>=1.1&&(c.kick>=.16||c.bass>=.16)){ct=n;const m=g==="chill"?.48+c.bass*.28+c.kick*.28:g==="club"?1.05+c.kick*.85:.88+c.kick*.72,I=Math.min(g==="chill"?.78:g==="club"?1.78:1.58,m*ft);C&&o?j(o.nx,o.ny,o.initRadius,I,c.bins,F,G):j(.28+Math.random()*.44,.28+Math.random()*.44,.03,I,c.bins,!1,"left")}}else if(h.isPlaying){const i=g==="chill"?1.35:Math.max(.58,Math.min(1.05,60/Math.max(76,Math.min(160,c.bpm||108))*1.5));if(n-ct>=i){ct=n;const m=g==="chill"?.52+Math.min(.28,T*.25+_*.2):.72+Math.min(.45,T*.42+_*.25);C&&o?j(o.nx,o.ny,o.initRadius,m*ft,c.bins,F,G):j(.5,.48,.03,m*.9*ft,c.bins,!1,"left");for(let I=0;I<3&&N.length<34;I++)N.push({x:M*(.08+Math.random()*.84),y:r*(.62+Math.random()*.34),vx:(Math.random()-.5)*18,vy:-(18+Math.random()*24),size:7.5+Math.random()*11.5,life:0,maxLife:4.2+Math.random()*2.6,phase:Math.random()*Math.PI*2})}}else!h.isPlaying&&n-ct>3&&(ct=n,C&&o?j(o.nx,o.ny,o.initRadius,.62,c.bins,F,G):j(.5,.48,.03,.52,c.bins,!1,"left"));const Z=h.artworkPalette;let _t=O.deep,Ot=O.mid,Nt=O.bright,$t=O.accent2,jt=O.glow;if(Z)_t=Z.deep,Ot=Z.mid,Nt=Z.bright,$t=Z.accent2,jt=Z.glow;else{const i=Pe(h.ambientRgb),m=Pe(Ie(ut.accentColor));_t=[i[0]*.18+.02,i[1]*.18+.025,i[2]*.26+.07],Ot=[Math.min(1,i[0]*.68+.05),Math.min(1,i[1]*.68+.07),Math.min(1,i[2]*.78+.12)],Nt=[Math.min(1,m[0]*.55+i[0]*.48+.14),Math.min(1,m[1]*.55+i[1]*.48+.16),Math.min(1,m[2]*.55+i[2]*.48+.18)],$t=[Math.min(1,i[2]*.65+.25),Math.min(1,i[0]*.45+.22),Math.min(1,m[1]*.55+.35)],jt=[Math.min(1,m[0]*.28+.72),Math.min(1,m[1]*.28+.72),Math.min(1,m[2]*.28+.72)]}for(let i=0;i<3;i++)bt[i]+=(_t[i]-bt[i])*.055,Mt[i]+=(Ot[i]-Mt[i])*.055,H[i]+=(Nt[i]-H[i])*.055,Y[i]+=($t[i]-Y[i])*.055,q[i]+=(jt[i]-q[i])*.055;if(t&&u){const i=M/Math.max(1,r),m=C&&o?(o.nx-.5)*i:0,I=C&&o?1-o.ny-.5:0;for(let W=0;W<8;W++){const E=Bt[W],ht=E?n-E.bornSec:99,s=W*4;!E||ht>4.8?($[s]=0,$[s+1]=0,$[s+2]=99,$[s+3]=0,Dt[W]=0):($[s]=E.trackEmitter&&C?m:E.x,$[s+1]=E.trackEmitter&&C?I:E.y,$[s+2]=ht,$[s+3]=E.strength,Dt[W]=E.trackEmitter&&C&&o?o.initRadius:E.initR)}const k=At.current==="aurora3d"?1:At.current==="vinyl3d"?2:0,B=g==="chill"?0:g==="club"?2:1;if(t.uniform2f(ne,J.width,J.height),t.uniform1f(se,n),t.uniform1f(le,T),t.uniform1f(re,R),t.uniform1f(ce,_),t.uniform1f(ue,Wt),t.uniform1i(fe,k),Lt&&t.uniform1i(Lt,B),t.uniform3f(he,bt[0],bt[1],bt[2]),t.uniform3f(me,Mt[0],Mt[1],Mt[2]),t.uniform3f(pe,H[0],H[1],H[2]),t.uniform3f(de,Y[0],Y[1],Y[2]),t.uniform3f(ge,q[0],q[1],q[2]),t.uniform4fv(be,$),t.uniform1fv(Me,Dt),t.uniform1f(xe,h.stageBrightness??.72),t.uniform1f(ve,h.bassGlow??.5),o&&o.emitterKind!=="ambient"){const W=(o.nx-.5)*i,E=1-o.ny-.5;t.uniform4f(Ut,W,E,o.initRadius,F?1.2:.85)}else t.uniform4f(Ut,0,0,0,0);t.drawArrays(t.TRIANGLE_STRIP,0,4)}if(e&&!It.current){Kt=!1,e.setTransform(at,0,0,at,0,0),e.clearRect(0,0,M,r),e.globalCompositeOperation="screen";const i=At.current,m=Math.max(.22,h.stageBrightness??.72),I=.25+(h.bassGlow??.5)*.75,k=g==="club",B=g==="chill";for(let s=lt.length-1;s>=0;s--){const a=lt[s],d=n-a.bornSec,f=k?c.bpm>=118?1.45:1.95:B?3.6:c.bpm>=118?2.1:2.6;if(d>f){lt.splice(s,1);continue}const l=d/f,y=k?1-Math.pow(1-l,2.8):1-Math.pow(1-l,1.9),L=Math.pow(1-l,B?1.35:1.55)*Math.min(1,d*9)*m*I,K=Math.hypot(M,r)*(a.isCutout?.9:k?.72:.62),x=a.trackEmitter&&C&&o?o.nx*M:a.cx,mt=a.trackEmitter&&C&&o?o.ny*r:a.cy,ot=(a.trackEmitter&&C&&o?Math.max(16,o.initRadius*r):a.startR)+y*K,tt=a.lobes.length,it=(k?15+a.power*22:B?6+a.power*8:11+a.power*16)*(1-l*.42);for(let P=0;P<tt;P++){const U=P/tt*Math.PI*2,Yt=B?Math.sin(U*2+n*.55+a.phase)*.45+Math.cos(U*3-n*.42)*.25:a.lobes[P]*(k?.85:.65)+Math.sin(U*3+n*1.1+a.phase)*.3+Math.cos(U*5-n*.85+a.phase)*.18,Ft=ot+Yt*it;Pt[P]=x+Math.cos(U)*Ft,Tt[P]=mt+Math.sin(U)*Ft}Ce(e,Pt,Tt,tt),e.strokeStyle=V(H,L*(k?.26:B?.22:.18)),e.lineWidth=(B?20:10)+l*14,e.stroke(),B?(e.strokeStyle=V(q,L*.24),e.lineWidth=Math.max(.8,1.5-l*.8),e.stroke()):(e.strokeStyle=V(q,L*(k?.48:.34)*Math.min(1.2,a.power)),e.lineWidth=Math.max(.9,((k?2.8:2)-l*1.3)*a.power),e.stroke())}if(B){if(o&&o.emitterKind!=="ambient"){const s=o.nx*M,a=o.ny*r,d=Math.max(30,o.initRadius*r)+18+Math.sin(n*1.2)*8+_*16,f=n*.32;for(let l=0;l<2;l++){const y=s+Math.cos(f+l*Math.PI)*(d*.55),L=a+Math.sin(f+l*Math.PI)*(d*.45);e.fillStyle=V(l===0?q:Y,(.09+_*.08)*m*I),e.beginPath(),e.arc(y,L,d*.9,0,Math.PI*2),e.fill()}}if(i!=="aurora3d"){const s=[{yBase:r*.66,amp:24+_*28+T*18,freq:.0036,speed:.46,col:Y,alpha:.28},{yBase:r*.74,amp:20+T*24,freq:.0048,speed:-.36,col:H,alpha:.24},{yBase:r*.82,amp:15+_*20,freq:.0062,speed:.28,col:q,alpha:.18}],a=28;for(let d=0;d<s.length;d++){const f=s[d];e.beginPath();for(let l=0;l<=a;l++){const y=l/a*M,L=Math.sin(l/a*Math.PI),K=f.yBase+Math.sin(y*f.freq+n*f.speed+d*1.8)*f.amp*(.4+L*.7)+Math.cos(y*f.freq*1.4-n*.28)*12*L;l===0?e.moveTo(y,K):e.lineTo(y,K)}e.strokeStyle=V(f.col,f.alpha*.62*m),e.lineWidth=14,e.stroke(),e.lineTo(M,r),e.lineTo(0,r),e.closePath(),e.fillStyle=V(f.col,.065*m),e.fill()}}}if(k&&o&&o.emitterKind!=="ambient"){const s=o.nx*M,a=o.ny*r,d=Math.max(26,o.initRadius*r)+6,f=R*16+T*10,l=n*.72,y=d*.86;for(let x=0;x<2;x++){const mt=l+x*Math.PI,Rt=s+Math.cos(mt)*y,ot=a+Math.sin(mt)*y,tt=d*(.95+R*.32),it=x===0?H:Y,P=Math.min(.46,(.14+R*.28+T*.14)*m*I);e.fillStyle=V(it,P*.22),e.beginPath(),e.arc(Rt,ot,tt,0,Math.PI*2),e.fill(),e.fillStyle=V(it,P*.34),e.beginPath(),e.arc(Rt,ot,tt*.56,0,Math.PI*2),e.fill()}const L=2,K=28;for(let x=0;x<L;x++){const mt=d+12+x*20+f*(x===0?.85:1.35),Rt=(x===0?7:12)+R*(x===0?14:20),ot=x*1.9+n*(x===0?1.15:-.82);for(let P=0;P<K;P++){const U=P/K*Math.PI*2,Yt=Math.min(36,Math.floor(Math.abs(Math.sin(U*2))*28)),Ft=c.bins[Yt]||0,Ee=Math.sin(U*3+ot)*.48+Math.cos(U*5-ot*.7)*.3+Ft*.65,ke=mt+Ee*Rt;Pt[P]=s+Math.cos(U)*ke,Tt[P]=a+Math.sin(U)*ke}const tt=x===0?q:H,it=Math.min(.55,(.16+R*.32+T*.12)*m*I)*(x===0?1:.72);Ce(e,Pt,Tt,K),e.strokeStyle=V(tt,it*.32),e.lineWidth=x===0?14:22,e.stroke(),e.strokeStyle=V(q,it*.68),e.lineWidth=x===0?1.6:1.1,e.stroke()}}const W=B?[{fx:.22,fy:.28,spx:.19,spy:.15,rad:.22,op:.14},{fx:.78,fy:.66,spx:-.16,spy:.21,rad:.26,op:.12},{fx:.52,fy:.18,spx:.12,spy:-.14,rad:.18,op:.09}]:[{fx:.18,fy:.24,spx:.36,spy:.28,rad:.19+R*.05,op:.13+R*.07},{fx:.82,fy:.72,spx:-.32,spy:.34,rad:.22+T*.04,op:.12+T*.06}],E=Math.min(M,r);for(let s=0;s<W.length;s++){const a=W[s],d=M*(a.fx+Math.sin(n*a.spx+s*2.1)*.09),f=r*(a.fy+Math.cos(n*a.spy+s*1.7)*.08),l=E*a.rad;e.globalAlpha=Math.min(.32,Math.max(0,a.op*m)),e.drawImage(ie,d-l,f-l,l*2,l*2)}if(e.globalAlpha=1,i==="aurora3d"){const s=[{yBase:r*.62,amp:30+R*44,freq:.0055,speed:1.4,col:H,alpha:.38},{yBase:r*.68,amp:24+T*38,freq:.0072,speed:-1.1,col:Y,alpha:.3},{yBase:r*.74,amp:18+_*30,freq:.009,speed:.95,col:q,alpha:.24}],a=32;for(let d=0;d<s.length;d++){const f=s[d];e.beginPath();for(let l=0;l<=a;l++){const y=l/a*M,L=c.bins[Math.floor(l/a*36)]||0,K=Math.sin(l/a*Math.PI),x=f.yBase+Math.sin(y*f.freq+n*f.speed+d*1.5)*f.amp*(.45+K*.75)+Math.cos(y*f.freq*1.8-n*1.1)*(10+L*32)*K;l===0?e.moveTo(y,x):e.lineTo(y,x)}e.strokeStyle=V(f.col,(f.alpha+R*.18)*.3*m),e.lineWidth=10,e.stroke(),e.strokeStyle=V(f.col,(f.alpha+R*.2)*m),e.lineWidth=2,e.stroke(),e.lineTo(M,r),e.lineTo(0,r),e.closePath(),e.fillStyle=V(f.col,(.07+R*.04)*m),e.fill()}}const ht=B?.65:k?1.45+R*2.8:1+R*2.1;for(let s=N.length-1;s>=0;s--){const a=N[s];if(a.life+=A,a.life>=a.maxLife){N.splice(s,1);continue}B?(a.x+=(a.vx*.35+Math.sin(n*1.2+a.phase)*14)*A,a.y+=(a.vy<0?a.vy:-Math.abs(a.vy)*.45-8)*A*ht):(a.x+=a.vx*A*ht,a.y+=a.vy*A*ht,a.vx*=k?.982:.988,a.vy*=k?.982:.988);const d=a.life/a.maxLife,f=.55+.45*Math.sin(n*(B?2.4:5)+a.phase),l=Math.sin(d*Math.PI)*f*(B?.48:.52+R*(k?.44:.3)*I)*m,y=a.size*(B?1.15+T*.12:1+R*(k?.52:.36));e.globalAlpha=Math.min(.95,Math.max(0,l)),e.drawImage(ie,a.x-y,a.y-y,y*2,y*2)}e.globalAlpha=1}else e&&!Kt&&(Kt=!0,e.setTransform(at,0,0,at,0,0),e.clearRect(0,0,M,r));rt=requestAnimationFrame(vt)};return rt=requestAnimationFrame(vt),()=>{cancelAnimationFrame(rt),we.disconnect(),w&&et.removeEventListener("pointerdown",Se),t&&(kt&&t.deleteBuffer(kt),u&&t.deleteProgram(u),dt&&t.deleteShader(dt),gt&&t.deleteShader(gt))}},[w]),Xt.jsxs("div",{ref:Jt,className:`relative h-full w-full overflow-hidden ${w?"cursor-pointer":"pointer-events-none"} ${v}`,children:[Xt.jsx("canvas",{ref:Qt,className:"absolute inset-0 block h-full w-full"}),Xt.jsx("canvas",{ref:te,className:"pointer-events-none absolute inset-0 block h-full w-full"})]})}export{Ke as B};
