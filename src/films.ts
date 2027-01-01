import * as THREE from 'three';
import { artOf, type Film, type FilmId } from './data';

/** One original animated scene per film, each a fragment shader. No studio artwork is used. p is centred, y in -1..1, x scaled by aspect. Output is display colour. */
const NOISE = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float t; uniform float aspect;
  float h1(float n){ return fract(sin(n*127.1)*43758.5453); }
  float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  uniform sampler2D grain;
  // Smooth noise from a small random texture: far cheaper than computing each corner.
  float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return texture2D(grain,(i+f+.5)/256.).r; }
  float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n2(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
  float box(vec2 p, vec2 b){ vec2 d=abs(p)-b; return length(max(d,0.))+min(max(d.x,d.y),0.); }
  float fill(float d, float e){ return 1.-smoothstep(-e,e,d); }
`;

const PICTURE: Record<FilmId, string> = {
  odyssey: /* glsl */ `
    float swell(vec2 q){ return fbm(q*.55+vec2(t*.25,t*.12))*1.1+fbm(q*1.7-vec2(t*.3,0.))*.35; }
    vec3 picture(vec2 p){
      float hz=-.06+.015*sin(t*.4); vec2 sun=vec2(.34*aspect,hz+.13); float sd=length(p-sun);
      vec3 sky=mix(vec3(.93,.52,.22),vec3(.07,.10,.15),smoothstep(hz-.05,.75,p.y));
      sky+=vec3(1.,.62,.25)*exp(-sd*2.6)*.75; sky=mix(sky,vec3(1.,.93,.72),fill(sd-.10,.006));
      float cl=fbm(vec2(p.x*.9+t*.025,p.y*2.6)+fbm(p*1.7)*.7);
      vec3 cc=mix(vec3(.06,.07,.10),vec3(.95,.48,.20),exp(-sd*1.7)*.9+.12*smoothstep(.5,.0,p.y));
      sky=mix(sky,cc,smoothstep(.42,.72,cl)*smoothstep(hz+.02,hz+.5,p.y)*.93);
      float fl=step(.985,h1(floor(t*3.)))*smoothstep(.2,.9,p.y); sky+=vec3(.5,.55,.7)*fl*cl;
      // Sea cliffs, far then near
      for(int i=0;i<3;i++){ float f=float(i); float e=p.x/aspect;
        float side=i==1?smoothstep(.45,.98,e):smoothstep(-.25-f*.16,-.95,e);
        float top=hz+side*(.30+f*.26)*(.55+.9*fbm(vec2(p.x*(2.2+f),f*5.)))+.02*n2(vec2(p.x*24.,f))*side;
        float face=fbm(vec2(p.x*9.+p.y*2.,p.y*3.+f));
        vec3 m=mix(vec3(.50,.32,.24),vec3(.09,.08,.09),f*.42)*(.65+.7*face); m+=vec3(1.,.55,.25)*.18*(1.-f*.3)*step(.5,face);
        sky=mix(sky,m,fill(p.y-top,.004)*step(.001,side)); }
      vec3 c=sky;
      if(p.y<hz){
        float d=1./(hz-p.y+.025); vec2 q=vec2(p.x*d,d*1.6); float e=.06;
        float a=swell(q); vec2 g=vec2(swell(q+vec2(e,0.))-a,swell(q+vec2(0.,e))-a)/e;
        c=mix(vec3(.02,.045,.06),vec3(.13,.25,.27),clamp(.25+g.y*.55,0.,1.));
        c+=vec3(1.,.60,.26)*exp(-pow((p.x-sun.x+g.x*.3)*2.2,2.))*smoothstep(.1,.9,g.y+.45)*.95;
        c+=vec3(.9,.8,.7)*smoothstep(.95,1.2,a)*.3*smoothstep(25.,3.,d);
        c=mix(c,vec3(.72,.42,.22),smoothstep(8.,40.,d)*.6);
      }
      // War galley: curved hull, striped sail, a bank of oars
      float r=sin(t*.8+.8)*.045; vec2 b=p-vec2(-.20*aspect,hz-.17+sin(t*.8)*.02); b=mat2(cos(r),-sin(r),sin(r),cos(r))*b; b/=1.25;
      float ax=abs(b.x); float keel=.34*pow(ax*1.75,4.);
      for(int i=0;i<11;i++){ float ox=-.27+float(i)*.052; float sw=sin(t*1.7)*.045; vec2 o=b-vec2(ox,-.005); float ly=clamp(-o.y/.13,0.,1.);
        c=mix(c,vec3(.42,.25,.13),fill(max(abs(o.x+ly*(.04+sw))-.0035,max(o.y,-o.y-.13)),.002)*.9); }
      float hull=max(abs(b.y-keel)-.046*(1.-pow(min(1.,ax/.47),3.)*.8),ax-.46);
      vec2 cu=b-vec2(-.435,.175); float curl=max(abs(length(cu)-.045)-.010,-(cu.y+cu.x*.6+.02));
      float belly=.035*sin(t*.7)+.05; vec2 sl=b-vec2(.02+belly*(1.-pow((b.y-.42)/.2,2.)),.42);
      float sail=box(sl,vec2(.235-.03*sl.y,.17)); float mast=box(b-vec2(.0,.33),vec2(.007,.33)); float yard=box(b-vec2(.0,.60),vec2(.27,.007));
      float stay=min(abs(b.y-.64+(b.x)*1.25),abs(b.y-.64-(b.x)*1.25))-.0015; stay=max(stay,max(ax-.42,-b.y+.08));
      vec3 cloth=mix(vec3(.86,.72,.52),vec3(.56,.14,.09),step(.5,fract(sl.x*6.4+.25)))*(.62+.45*smoothstep(-.25,.25,sl.x)+.12*fbm(sl*14.));
      c=mix(c,vec3(.10,.07,.05),fill(stay,.002)*.8); c=mix(c,vec3(.10,.06,.04),fill(mast,.003));
      c=mix(c,cloth,fill(sail,.004)); c=mix(c,vec3(.10,.06,.04),fill(yard,.003));
      vec3 wood=vec3(.15,.08,.05)+vec3(.55,.28,.10)*smoothstep(.015,.045,b.y-keel)*.7; c=mix(c,wood,fill(min(hull,curl),.004));
      float eye=length((b-vec2(.335,keel+.004))*vec2(.7,1.)); c=mix(c,vec3(.92,.85,.7),fill(eye-.014,.002)); c=mix(c,vec3(.04),fill(eye-.006,.002));
      for(int i=0;i<7;i++){ vec2 m=b-vec2(-.24+float(i)*.078,.058+keel*.5); c=mix(c,vec3(.07,.05,.05),fill(min(length(m-vec2(0.,.036))-.011,box(m,vec2(.011,.026))),.002)); }
      return c;
    }`,
  doomsday: /* glsl */ `
    float tower(vec2 p,float id,float w,float ht){ float lx=p.x;
      float cut=ht+(h1(id+9.)-.5)*lx*3.2+.05*floor(4.*n2(vec2(lx*26.,id)))*step(.45,h1(id+4.)); return max(abs(lx)-w*.5,p.y-cut); }
    vec3 picture(vec2 p){
      vec2 o=vec2(.0,.34); vec2 d=p-o; float r=length(d*vec2(.82,1.35)); float a=atan(d.y*1.35,d.x*.82);
      float sw=a+1.6/(r+.28)+t*.10; vec2 sp=vec2(cos(sw),sin(sw));
      float cl=fbm(sp*(1.4+r*1.6)+vec2(r*3.-t*.22,0.)); float cl2=fbm(sp*3.4+r*6.-t*.3);
      vec3 c=mix(vec3(.012,.035,.03),vec3(.05,.33,.19),smoothstep(.25,.85,cl));
      c+=vec3(.25,.95,.50)*pow(cl2,3.)*1.3*exp(-r*.9); c+=vec3(.32,1.,.58)*(.055/(r*r+.07))*(.7+.3*cl);
      c=mix(c,vec3(.005,.02,.015),fill(r-.145,.02)); c+=vec3(.75,1.,.82)*(.0016/(pow(r-.155-.02*cl2,2.)+.0008))*.6;
      // Lightning out of the breach
      for(int i=0;i<4;i++){ float f=float(i); float k=floor(t*1.6+f*.37); float on=step(.45,h1(k+f*17.))*(1.-fract(t*1.6+f*.37));
        float dir=(h1(k*3.+f)-.5)*2.4; float y=o.y-.14-p.y; float x=o.x+dir*y+(fbm(vec2(y*7.,k+f*9.))-.5)*.42*smoothstep(0.,.2,y);
        float l=abs(p.x-x); c+=vec3(.6,1.,.75)*(.00045/(l*l+.00012))*on*step(0.,y)*.28; }
      // Broken skyline
      for(int i=0;i<3;i++){ float f=float(i); float w=.20+f*.07; float x=p.x+f*3.7+t*.006*(f+1.); float id=floor(x/w)+f*41.;
        float lx=mod(x,w)-w*.5; float ht=-.10-f*.20+h1(id)*(.50-f*.07); float edge=1.-.55*exp(-pow(p.x*1.3,2.));
        float b=tower(vec2(lx,p.y),id,w*(.90+.12*h1(id+2.)),ht*edge-.12*(1.-edge));
        vec3 m=mix(vec3(.05,.20,.14),vec3(.008,.014,.014),f*.5); vec2 g=vec2(lx/.018,p.y*34.); vec2 gi=floor(g),gf=fract(g);
        m+=vec3(1.,.52,.16)*step(.93,h2(gi+id))*step(.25,gf.x)*step(.3,gf.y)*(.35+.3*sin(t*3.+h2(gi)*30.))*.9;
        m+=vec3(.25,.8,.48)*smoothstep(-.016,0.,b)*.35*(1.-f*.25); c=mix(c,m,fill(b,.003));
        c=mix(c,vec3(.07,.34,.21),smoothstep(-.05-f*.15,-.72-f*.15,p.y)*(.42-f*.13)); }
      // Fires along the ground
      float fx=fbm(vec2(p.x*3.,t*.8)); c+=vec3(1.,.38,.08)*exp(-pow((p.y+.98)*3.4,2.))*fx*fx*1.9;
      // Masonry being lifted into the sky
      for(int i=0;i<16;i++){ float f=float(i); float k=fract(h1(f+.3)+t*(.022+.03*h1(f+5.))); float an=h1(f+8.)*6.28;
        vec2 q=mix(vec2((h1(f)-.5)*2.3*aspect,-.75),o+vec2(cos(an),sin(an))*.14,k*k); float s=.038*(1.-k*.82)*(.35+h1(f+2.));
        vec2 e=p-q; float ro=t*(h1(f+6.)-.5)*1.6+f; e=mat2(cos(ro),-sin(ro),sin(ro),cos(ro))*e;
        float bx=box(e,vec2(s,s*(.35+.5*h1(f+7.)))); c=mix(c,vec3(.01,.03,.025)+vec3(.2,.7,.42)*smoothstep(0.,s,e.y)*.7,fill(bx,.002)); }
      return c;
    }`,
  dune: /* glsl */ `
    float phase(float x,float s){ return fract(x+.35*sin(x*.7+s*3.)+.25*n2(vec2(x*1.3,s))); }
    float crest(float x,float s){ float f=phase(x,s); float u=f<.66?f/.66:(1.-f)/.34; return f<.66?u*u*(1.6-.6*u):mix(u*u*(3.-2.*u),u,.35); }
    vec3 picture(vec2 p){
      vec3 c=mix(vec3(.98,.66,.36),vec3(.34,.17,.13),smoothstep(-.15,1.,p.y)); vec2 sun=vec2(-.30*aspect,.20); float sd=length(p-sun);
      c+=vec3(1.,.70,.36)*exp(-sd*1.7)*.55; c=mix(c,vec3(1.,.92,.74),fill(sd-.30,.006));
      c=mix(c,vec3(.82,.47,.26),smoothstep(.45,.8,fbm(vec2(p.x*.8+t*.05,p.y*5.)))*.42);
      // Two moons
      vec2 m1=p-vec2(.50*aspect,.66); float ph=clamp(dot(m1/.085,normalize(vec2(-1.,-.55)))*.9+.35,0.,1.); c=mix(c,vec3(.98,.80,.62),fill(length(m1)-.085,.004)*ph*.85);
      vec2 m2=p-vec2(.69*aspect,.80); c=mix(c,vec3(.95,.74,.56),fill(length(m2)-.036,.003)*clamp(dot(m2/.036,normalize(vec2(-1.,-.55)))+.4,0.,1.)*.8);
      for(int i=0;i<5;i++){ float f=float(i); float s=.52+f*.08-step(3.5,f)*.34;
        if(i==2){ // The worm: a ringed arch rising through the sand
          float up=-.10+.07*sin(t*.16); vec2 w=(p-vec2(.27*aspect,-.28+up))*vec2(1.,.92); float wr=length(w); float an=atan(w.y,w.x);
          float th=.118-.03*smoothstep(1.4,2.9,an); float body=abs(wr-.43)-th; float ring=.5+.5*sin(an*58.);
          float v=(wr-.43)/th; vec3 hide=mix(vec3(.25,.13,.09),vec3(.74,.43,.26),smoothstep(.0,1.,v*.5+.45))*(.72+.28*ring)*(.8+.4*fbm(vec2(an*9.,wr*20.)));
          float haze=.16; c=mix(c,mix(hide,vec3(.90,.55,.31),haze),fill(body,.005)*step(-.45,w.y));
          for(int j=0;j<2;j++){ vec2 u=p-vec2(.27*aspect+(j==0?-.43:.43),-.27); float du=fbm(vec2(u.x*5.-t*.4,u.y*5.-t*.7)); c=mix(c,vec3(.95,.66,.42),clamp(exp(-dot(u*vec2(2.6,3.4),u*vec2(2.6,3.4)))*du*2.1,0.,.93)); } }
        float x=p.x*s+f*2.37+t*.004*(f+1.); float h=-.16-f*.155+crest(x,f)*(.115+f*.03); float dep=h-p.y;
        float sf=phase(x-dep*(1.15+.25*f)-.05*sin(dep*22.+f),f); float lit=1.-smoothstep(.655,.665,sf)*(1.-smoothstep(-.03,.03,sf-.66-.34*max(0.,1.-dep*2.1)));
        float rip=.5+.5*sin((p.y*150.+p.x*(20.+lit*18.)+fbm(p*6.)*11.)/(1.+f*.3)); float edge=smoothstep(.0,.35,dep/(.15+f*.05));
        vec3 m=mix(vec3(.34,.15,.09),mix(vec3(.95,.60,.32),vec3(.72,.38,.19),edge),mix(.12,1.,lit)); m=mix(m,m*.80,rip*.33*(.3+f*.17)); m=mix(vec3(.95,.63,.38),m,.42+f*.145);
        c=mix(c,m,fill(p.y-h,.003)); float blow=exp(-abs(p.y-h-.012)*55.)*fbm(vec2(p.x*7.-t*1.3,p.y*24.)); c+=vec3(1.,.74,.48)*blow*.34; }
      // A lone traveller on the ridge
      vec2 q=p-vec2(-.36*aspect,-.60); q*=1.1; float cape=max(abs(q.x+.012*sin(t*1.9+q.y*16.)*smoothstep(.1,-.1,q.y))-.018-.26*max(0.,.085-q.y)*.55,max(q.y-.092,-q.y-.10));
      float who=min(cape,length(q-vec2(0.,.108))-.021); float tail=max(abs(q.y-.055+.12*q.x-.012*sin(q.x*40.+t*5.))-.013*(1.-q.x*5.),max(-q.x,q.x-.15));
      c=mix(c,vec3(.10,.05,.045),fill(min(who,tail),.003));
      float g=fbm(vec2(p.x*2.2-t*.9,p.y*8.)); return mix(c,vec3(.95,.64,.38),smoothstep(.5,.95,g)*smoothstep(.2,-.9,p.y)*.32);
    }`,
  spiderman: /* glsl */ `
    float seg(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,e=b-a; return length(q-e*clamp(dot(q,e)/dot(e,e),0.,1.)); }
    vec3 picture(vec2 p){
      vec3 c=mix(vec3(1.,.56,.38),vec3(.10,.17,.42),smoothstep(-.35,.85,p.y)); c=mix(c,vec3(.80,.30,.42),exp(-pow((p.y-.10)*3.2,2.))*.5);
      vec2 sun=vec2(.12*aspect,-.16); float sd=length(p-sun); c+=vec3(1.,.62,.32)*exp(-sd*2.3)*.7; c=mix(c,vec3(1.,.94,.78),fill(sd-.13,.006));
      c=mix(c,vec3(1.,.64,.52),smoothstep(.48,.8,fbm(vec2(p.x*1.1+t*.02,p.y*4.5)))*.5*smoothstep(.95,.1,p.y));
      for(int i=0;i<5;i++){
        float f=float(i); float w=.15+.055*f; float x=p.x+t*.010*(1.+f*1.7)+f*5.3; float id=floor(x/w)+f*31.; float lx=mod(x,w)-w*.5;
        float vall=smoothstep(.0,.95,abs(p.x/aspect-.06)); float ht=-.42+h1(id)*.44+vall*(.12+f*.20)-f*.03; float bw=w*(.46+.045*h1(id+3.));
        float b=max(abs(lx)-bw,p.y-ht); float st=step(.5,h1(id+5.)); b=min(b,max(abs(lx)-bw*.62,p.y-ht-.06*st)); b=min(b,max(abs(lx)-.0035,p.y-ht-(.06+.15*h1(id+8.))*st));
        vec3 m=mix(vec3(.76,.38,.42),vec3(.045,.05,.13),pow(f/4.,.65)); m+=vec3(1.,.50,.30)*smoothstep(-.014,0.,lx*sign(.12*aspect-p.x)-bw)*.5*(1.-f*.12);
        vec2 g=vec2((lx+bw)/.021,p.y*(44.-f*5.)); vec2 gi=floor(g),gf=fract(g); float on=step(.70,h2(gi+id*7.));
        m+=mix(vec3(1.,.74,.38),vec3(.55,.78,1.),step(.82,h2(gi.yx+id)))*on*step(.24,gf.x)*step(.28,gf.y)*step(gf.y,.8)*step(abs(lx),bw-.006)*(.10+f*.15);
        c=mix(c,m,fill(b,.0025)); c=mix(c,vec3(1.,.56,.40),smoothstep(0.,-.75,p.y)*(.30-f*.055));
      }
      // Web strung across the near corner
      vec2 k=p-vec2(-aspect-.05,1.05); float kr=length(k); float ka=atan(-k.y,k.x); float sp=.1963; float fa=mod(ka+.02,sp)-sp*.5; float sag=1.-.10*cos(fa/sp*6.283)-.02;
      float rad=abs(mod(ka+.02+sp*.5,sp)-sp*.5)*kr; float rr=kr/sag; float cir=abs(mod(rr+.05,.135)-.0675)*sag;
      float web=max(fill(rad-.0012,.0018),fill(cir-.001,.0018))*smoothstep(1.28,.95,kr+.16*n2(vec2(ka*9.,2.))); c=mix(c,vec3(1.,.93,.9),web*.72);
      // A small figure swinging between the towers
      float an=.62*sin(t*.85); vec2 top=vec2(.10*aspect,1.5); float L=1.28; vec2 dir=vec2(sin(an),-cos(an)); vec2 h=top+dir*L; vec2 sd2=vec2(-dir.y,dir.x);
      c=mix(c,vec3(1.),fill(seg(p,top,h)-.0016,.0018)*.9); vec2 q=vec2(dot(p-h,sd2),dot(p-h,-dir)); q.x*=cos(t*.85)>0.?1.:-1.; q/=1.12;
      vec3 red=vec3(.62,.03,.06),blu=vec3(.05,.10,.34);
      float legs=min(min(seg(q,vec2(.016,-.158),vec2(.066,-.172))-.014,seg(q,vec2(.066,-.172),vec2(.036,-.232))-.011),min(seg(q,vec2(.010,-.160),vec2(-.020,-.222))-.014,seg(q,vec2(-.020,-.222),vec2(-.078,-.250))-.011));
      float tors=seg(q,vec2(.006,-.078),vec2(.012,-.145))-.023; float arms=min(seg(q,vec2(0.),vec2(.002,-.072))-.0095,min(seg(q,vec2(.004,-.080),vec2(-.058,-.100))-.0095,seg(q,vec2(-.058,-.100),vec2(-.098,-.066))-.008)); float hd=length((q-vec2(.024,-.040))*vec2(1.1,1.))-.0205;
      c=mix(c,blu,fill(legs,.002)); c=mix(c,red,fill(min(min(tors,arms),hd),.002)); c+=vec3(1.,.55,.35)*fill(min(min(tors,legs),min(arms,hd)),.002)*smoothstep(.0,.03,q.x)*.25;
      return c;
    }`,
};

const FINISH = /* glsl */ `
  uniform sampler2D title; uniform float titleOn;
  void main(){
    vec2 p=(vUv*2.-1.)*vec2(aspect,1.);
    vec3 c=picture(p);
    c*=1.-.28*pow(length((vUv-.5)*vec2(1.1,1.2)),2.2);
    c+=(h2(vUv*900.+fract(t)*50.)-.5)*.035;
    vec2 tu=vec2(p.x/2.+.5,(p.y+.62)/1.+.5);
    c*=1.-.42*titleOn*exp(-pow((p.y+.62)*4.2,2.))*smoothstep(1.5,.5,abs(p.x));
    float a=(tu.x>0.&&tu.x<1.&&tu.y>0.&&tu.y<1.)?texture2D(title,tu).a:0.;
    c=mix(c,vec3(1.,.97,.92),a*titleOn);
    gl_FragColor=vec4(clamp(c,0.,1.),1.);
  }`;

const grain = (() => {
  const d = new Uint16Array(256 * 256);
  let s = 1;
  for (let i = 0; i < d.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; d[i] = THREE.DataUtils.toHalfFloat(s / 4294967296); }
  const t = new THREE.DataTexture(d, 256, 256, THREE.RedFormat, THREE.HalfFloatType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
})();

const VERT = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;

/** Canvas takes width keywords rather than percentages. */
export const stretch = (w: number): CanvasFontStretch => (w < 82 ? 'condensed' : w < 104 ? 'normal' : w < 120 ? 'semi-expanded' : 'expanded');

function titleTexture(name: string) {
  const text = name.toUpperCase();
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const g = c.getContext('2d')!;
  const tex = new THREE.CanvasTexture(c);
  const draw = () => {
    g.clearRect(0, 0, 1024, 512);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
    let size = 62;
    const set = () => { g.font = `300 ${size}px "Sora Variable", sans-serif`; if ('letterSpacing' in g) g.letterSpacing = `${size * 0.42}px`; };
    for (set(); g.measureText(text).width > 940; size -= 6) set();
    g.fillText(text, 512 + size * 0.21, 256);
    tex.needsUpdate = true;
  };
  draw();
  document.fonts?.load('300 40px "Sora Variable"').then(draw, () => {});
  return tex;
}

/** Shows a film's artwork whole, as slow cross-fading shots, over a soft glow of itself where the screen is a different shape. */
function slideMaterial(urls: string[], loaded: () => void) {
  const loader = new THREE.TextureLoader();
  const all: THREE.Texture[] = [];
  const shots: THREE.Texture[] = [];
  // A missing YouTube picture comes back as a tiny grey one, so small images are ignored.
  urls.forEach((u, i) => loader.load(u, (t) => { if (t.image.width >= 400) { t.anisotropy = 4; all[i] = t; shots.splice(0, 9, ...all.filter(Boolean)); loaded(); } }, undefined, () => {}));
  const m = new THREE.ShaderMaterial({
    vertexShader: VERT, depthTest: false,
    uniforms: { a: { value: null }, b: { value: null }, k: { value: 0 }, za: { value: 1 }, zb: { value: 1 }, ra: { value: 1 }, rb: { value: 1 }, aspect: { value: 1 } },
    fragmentShader: `varying vec2 vUv; uniform sampler2D a,b; uniform float k,za,zb,ra,rb,aspect;
      vec3 shot(sampler2D m,float r,float z){
        vec2 fit=r>aspect?vec2(1.,r/aspect):vec2(aspect/r,1.), fill=r>aspect?vec2(aspect/r,1.):vec2(1.,r/aspect);
        vec2 p=(vUv-.5)*fit+.5, q=(vUv-.5)*fill*.9+.5;
        vec2 e=smoothstep(vec2(0.),fwidth(p)*1.5,.5-abs(p-.5));
        vec3 sharp=texture2D(m,(p-.5)/z+.5).rgb, soft=vec3(0.);
        for(int i=0;i<9;i++) soft+=textureLod(m,q+(vec2(float(i%3),float(i/3))-1.)*.05,5.5).rgb;
        return mix(soft/9.*.4,sharp,e.x*e.y);
      }
      void main(){ gl_FragColor=vec4(mix(shot(a,ra,za),shot(b,rb,zb),k),1.); }`,
  });
  const ratio = (t: THREE.Texture) => { const i = t.image as HTMLImageElement; return i.width / i.height; };
  const at = (time: number) => {
    const T = 9;
    const n = Math.floor(time / T);
    const f = (time / T) % 1;
    const [x, y] = [shots[n % shots.length], shots[(n + 1) % shots.length]];
    m.uniforms.a.value = x; m.uniforms.b.value = y;
    m.uniforms.ra.value = ratio(x); m.uniforms.rb.value = ratio(y);
    m.uniforms.k.value = THREE.MathUtils.smoothstep(f, 0.86, 1);
    m.uniforms.za.value = 1.005 + f * 0.03; m.uniforms.zb.value = 1.005;
  };
  return { m, at, shots };
}

const SLICES = 3;
type Reel = Film;

/** Renders the chosen film into a texture, and reads back its average colour so the room can react. */
export class Projector {
  /** The finished picture. */
  readonly target = new THREE.WebGLRenderTarget(1280, 720, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false });
  /** Left, centre and right picture colour, linear. */
  readonly spill = [new THREE.Color(), new THREE.Color(), new THREE.Color()];
  /** The next picture, drawn in slices over a few frames so no single frame is slow. */
  private next = new THREE.WebGLRenderTarget(1280, 720, { depthBuffer: false });
  private slice = 0;
  private show = new THREE.ShaderMaterial({ vertexShader: VERT, depthTest: false, uniforms: { m: { value: this.next.texture } }, fragmentShader: `varying vec2 vUv; uniform sampler2D m; void main(){ gl_FragColor=texture2D(m,vUv); }` });
  private small = new THREE.WebGLRenderTarget(3, 1, { depthBuffer: false });
  private scene = new THREE.Scene();
  private cam = new THREE.Camera();
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private slides = new Map<FilmId, ReturnType<typeof slideMaterial>>();
  private mats = new Map<FilmId, THREE.ShaderMaterial>();
  private copy = new THREE.ShaderMaterial({
    vertexShader: VERT, uniforms: { m: { value: this.target.texture } },
    fragmentShader: `varying vec2 vUv; uniform sampler2D m; void main(){ vec3 c=vec3(0.); for(int i=0;i<5;i++) c+=textureLod(m,vec2(vUv.x,.1+.2*float(i)),7.).rgb; gl_FragColor=vec4(c/5.,1.); }`,
  });
  private px = new Uint8Array(12);
  private busy = false;
  private tick = 0;
  private last = '';
  time = 3;

  constructor() {
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }
  private mat(id: FilmId, name: string) {
    let m = this.mats.get(id);
    if (!m) {
      m = new THREE.ShaderMaterial({
        vertexShader: VERT, fragmentShader: NOISE + PICTURE[id] + FINISH, depthTest: false,
        uniforms: { grain: { value: grain }, t: { value: 0 }, aspect: { value: 1.78 }, title: { value: titleTexture(name) }, titleOn: { value: 0 } },
      });
      this.mats.set(id, m);
    }
    return m;
  }
  setSize(aspect: number, wide: number) {
    // Same number of pixels for every screen shape, so a tall one costs no more to draw.
    wide = Math.round(wide * Math.min(1, Math.sqrt(aspect / 2.1)));
    const h = Math.round(wide / aspect);
    if (this.target.width !== wide || this.target.height !== h) { this.target.setSize(wide, h); this.next.setSize(wide, h); this.last = ''; }
  }
  private slide(film: Reel) {
    let s = this.slides.get(film.id);
    if (!s) this.slides.set(film.id, (s = slideMaterial(artOf(film), () => { this.last = ''; })));
    return s.shots.length ? s : null;
  }
  draw(gl: THREE.WebGLRenderer, film: Reel, aspect: number, dt: number) {
    this.time += dt;
    const fresh = film.id !== this.last;
    this.last = film.id;
    if (fresh) { this.slice = 0; this.time = 3; } // every film opens on its first picture
    const own = this.slide(film);
    const m = own?.m ?? this.mat(film.id, film.title);
    const first = this.slice === 0; // every slice of one picture shows the same instant
    if (own && first) own.at(this.time);
    const loop = this.time % 26;
    if (!own && first) m.uniforms.t.value = this.time;
    m.uniforms.aspect.value = aspect;
    if (!own && first) m.uniforms.titleOn.value = THREE.MathUtils.smoothstep(loop, 2, 3.2) * (1 - THREE.MathUtils.smoothstep(loop, 8, 9.4));
    this.quad.material = m;
    const { width, height } = this.next;
    const from = fresh ? 0 : Math.floor((height * this.slice) / SLICES);
    const to = fresh ? height : Math.floor((height * (this.slice + 1)) / SLICES);
    this.next.scissorTest = true;
    this.next.scissor.set(0, from, width, to - from);
    const clear = gl.autoClear;
    gl.autoClear = false;
    gl.setRenderTarget(this.next);
    gl.render(this.scene, this.cam);
    gl.autoClear = clear;
    this.slice = fresh ? 0 : (this.slice + 1) % SLICES;
    if (this.slice) return gl.setRenderTarget(null);
    this.quad.material = this.show;
    gl.setRenderTarget(this.target);
    gl.render(this.scene, this.cam);
    if (this.tick++ % 2 === 0 && !this.busy) {
      this.quad.material = this.copy;
      gl.setRenderTarget(this.small);
      gl.render(this.scene, this.cam);
      this.busy = true;
      gl.readRenderTargetPixelsAsync(this.small, 0, 0, 3, 1, this.px).then(() => {
        for (let i = 0; i < 3; i++) this.spill[i].setRGB(this.px[i * 4] / 255, this.px[i * 4 + 1] / 255, this.px[i * 4 + 2] / 255, THREE.SRGBColorSpace);
      }).catch(() => {}).finally(() => { this.busy = false; });
    }
    gl.setRenderTarget(null);
  }
  /** A still from a film, used for the poster buttons. */
  still(gl: THREE.WebGLRenderer, film: Reel, time: number): string {
    this.last = ''; // it borrows the film's material, so start the next picture afresh
    const w = 240, h = 300;
    const rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false });
    const m = this.mat(film.id, film.title);
    m.uniforms.t.value = time; m.uniforms.aspect.value = w / h; m.uniforms.titleOn.value = 0;
    this.quad.material = m;
    gl.setRenderTarget(rt);
    gl.render(this.scene, this.cam);
    const buf = new Uint8Array(w * h * 4);
    gl.readRenderTargetPixels(rt, 0, 0, w, h, buf);
    gl.setRenderTarget(null);
    rt.dispose();
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d')!;
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) img.data.set(buf.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    g.putImageData(img, 0, 0);
    return c.toDataURL('image/jpeg', 0.85);
  }
}
