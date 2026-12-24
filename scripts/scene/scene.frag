#version 300 es
precision highp float;
uniform vec2 res; uniform vec2 off; uniform float night; uniform float strip; out vec4 o;
#define SEA -1.6
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y);}
const mat2 R=mat2(.8,.6,-.6,.8);
float fbm(vec2 p,int k){float a=.5,s=0.;for(int i=0;i<k;i++){s+=a*n2(p);p=R*p*2.03+7.1;a*=.5;}return s;}
float base(vec2 p){
  float h=2.6*(fbm(p*.035+3.,3)-.5)+.02*abs(p.x);
  h+=smoothstep(12.,75.,-p.x-6.)*smoothstep(25.,80.,p.y)*7.5*fbm(p*.03+9.,3);
  float coast=p.y+9.*(n2(vec2(p.x*.05,2.))-.5)-p.x*.12*step(0.,p.x)-smoothstep(5.,70.,-p.x)*60.;
  return h-smoothstep(44.,72.,coast)*9.;
}
float path(vec2 p){float c=2.5+5.*sin(p.y*.09+.4)+p.y*.10;return abs(p.x-c)/(.5+.012*p.y);}
float bush(vec2 p){float b=smoothstep(.70,.93,.8*n2(p*.42+21.)+.2*n2(p*1.7))*smoothstep(1.6,3.2,path(p));return b*smoothstep(5.,9.,p.y);}
float land(vec2 p,float t){
  float h=base(p);float b=bush(p);
  h+=b*(.55+.30*n2(p*2.6)+.10*n2(p*7.));
  float d=1./(1.+t*.045);
  h+=d*(1.-b)*smoothstep(.7,1.4,path(p))*(.20*n2(p*vec2(5.,3.))+.17*n2(p*vec2(17.,8.)));
  return h;
}
float box(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
float cyl(vec3 p,float r,float h,float k){vec2 d=vec2(length(p.xz)-r,abs(p.y)-h)+k;return min(max(d.x,d.y),0.)+length(max(d,0.))-k;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float letterbox(vec3 p){
  float d=cyl(p-vec3(0,.35,0),1.28,.35,.06);
  d=min(d,cyl(p-vec3(0,3.6,0),1.05,3.1,.05));
  d=min(d,cyl(p-vec3(0,6.75,0),1.32,.2,.08));
  vec3 q=p-vec3(0,6.9,0);d=min(d,max(length(q*vec3(1,1.55,1))-1.2,-q.y));
  d=max(d,-box(p-vec3(-.25,5.5,-1.05),vec3(.62,.13,.5),.03));
  d=max(d,-box(p-vec3(-.25,3.1,-1.12),vec3(.5,1.1,.13),.03));
  return d;
}
float envelope(vec3 p){
  p.xz=rot(-.38)*p.xz;p.xy=rot(.045)*p.xy;p.y-=2.55;
  float d=box(p,vec3(3.7,2.55,.42),.09);
  float x=abs(p.x);
  float v=abs(p.y-(-.35+x*.78))*.79;
  float cut=max(v-.075,abs(p.z+.42)-.13);cut=max(cut,x-3.6);
  float w=abs(p.y-(.05-x*.64))*.84;float c2=max(w-.05,abs(p.z+.42)-.09);c2=max(c2,1.05-x);
  return max(max(d,-cut),-c2);
}
float parcel(vec3 p,vec3 b){float d=box(p,b,.07);float g=min(abs(p.x)-.16,abs(p.z)-.16);
  vec3 q=abs(p)-b;float near=max(q.x,max(q.y,q.z));return max(d,-max(g,-near-.07));}
float parcels(vec3 p){
  vec3 q=p-vec3(0,1.05,0);q.xz=rot(.5)*q.xz;float d=parcel(q,vec3(1.9,1.1,1.6));
  q=p-vec3(.25,2.95,0);q.xz=rot(.2)*q.xz;d=min(d,parcel(q,vec3(1.45,.8,1.3)));
  q=p-vec3(-.12,4.45,0);q.xz=rot(.85)*q.xz;d=min(d,parcel(q,vec3(1.12,.7,1.)));
  q=p-vec3(.1,5.6,0);q.xz=rot(.35)*q.xz;return min(d,parcel(q,vec3(.72,.45,.62)));
}
vec3 A,B,C;
float stones(vec3 p){
  float d=1e3;vec3 q;
  q=p-A;d=min(d,length(q-vec3(0,3.5,0))>7.?length(q-vec3(0,3.5,0))-5.5:letterbox(q));
  q=p-B;d=min(d,length(q-vec3(0,2.5,0))>7.5?length(q-vec3(0,2.5,0))-5.8:envelope(q));
  q=p-C;d=min(d,length(q-vec3(0,3.,0))>7.?length(q-vec3(0,3.,0))-5.5:parcels(q));
  return d;
}
vec2 map(vec3 p,float t){float g=(p.y-land(p.xz,t))*.62;float s=stones(p);return s<g?vec2(s,1):vec2(g,0);}
vec3 nor(vec3 p,float t){float e=max(.012,.0011*t);vec2 k=vec2(1,-1);
  return normalize(k.xyy*map(p+k.xyy*e,t).x+k.yyx*map(p+k.yyx*e,t).x+k.yxy*map(p+k.yxy*e,t).x+k.xxx*map(p+k.xxx*e,t).x);}
float shade(vec3 p,vec3 l,float t0){float r=1.,t=.12;for(int i=0;i<46;i++){vec3 q=p+l*t;float d=map(q,t0).x;r=min(r,9.*d/t);t+=clamp(d,.08,1.6);if(r<.01||t>42.)break;}return clamp(r,0.,1.);}
vec3 sky(vec3 d,vec3 l){
  float y=max(d.y,0.);
  vec3 top=mix(vec3(.36,.47,.49),vec3(.018,.05,.085),night),mid=mix(vec3(.80,.74,.55),vec3(.05,.135,.18),night),low=mix(vec3(1.,.76,.47),vec3(.17,.30,.34),night);
  vec3 c=mix(low,mid,smoothstep(0.,.17,y));c=mix(c,top,smoothstep(.10,.50,y));
  vec2 q=d.xz/(y+.16);
  float cl=fbm(vec2(q.x*.55+q.y*.35,q.y*1.9-q.x*.65)+4.,6);
  float m=smoothstep(.47,.78,cl)*smoothstep(.015,.2,y);
  c=mix(c,mix(vec3(1.,.83,.60),vec3(.12,.23,.27),night),m*.6);
  float s=max(dot(d,l),0.);
  c+=mix(vec3(1.,.55,.2),vec3(.25,.4,.42),night)*(pow(s,7.)*.32+pow(s,90.)*.25);
  if(night>.5){vec2 g=d.xy/d.z*150.;vec2 i=floor(g);float r=h1(i);vec2 f=fract(g)-.5-(vec2(h1(i+3.),h1(i+9.))-.5)*.7;
    c+=step(.955,r)*smoothstep(.13,.0,length(f))*vec3(.8,.95,1.)*(.35+r*.6)*(1.-m)*smoothstep(.06,.25,y);}
  return c;
}
void main(){
  vec2 uv=(gl_FragCoord.xy+off-.5*res)/res.y;
  A=vec3(-19.5,0,31.);B=vec3(-10.6,0,36.);C=vec3(16.8,0,31.);
  if(strip>.5){A=vec3(20.,0,33.);B=vec3(9.,0,37.);C=vec3(29.5,0,33.);}
  if(strip>1.5){A.x=-60.;B=vec3(3.4,0,36.);C.x=60.;}
  A.y=base(A.xz)-.15;B.y=base(B.xz)-.25;C.y=base(C.xz)-.2;
  vec3 ro=vec3(0,base(vec2(0))+3.7,0);
  vec3 rd=normalize(vec3(uv.x,uv.y+(strip>.5?.27:.155),1.18));
  vec3 l=normalize(mix(vec3(-.78,.30,-.14),vec3(.5,.62,-.35),night));
  vec3 lc=mix(vec3(1.55,.93,.45),vec3(.24,.42,.48),night),amb=mix(vec3(.25,.30,.33),vec3(.035,.085,.11),night);
  vec3 glow=normalize(vec3(-.62,.10,1.));
  vec3 col=sky(rd,glow);
  float t=.4,id=-1.;
  for(int i=0;i<260;i++){vec3 p=ro+rd*t;if(p.y>13.&&rd.y>0.)break;vec2 m=map(p,t);if(m.x<.0009*t){id=m.y;break;}t+=m.x*.85;if(t>230.)break;}
  float ts=rd.y<0.?(SEA-ro.y)/rd.y:1e4;
  vec3 haze=sky(normalize(vec3(rd.x,.03,rd.z)),glow);
  if(ts<t||(id<0.&&rd.y<0.)){
    vec3 p=ro+rd*ts;float w=fbm(p.xz*vec2(.10,.55),4);
    vec3 s=mix(mix(vec3(.10,.27,.33),vec3(.018,.07,.10),night),haze,.22+.42*smoothstep(60.,420.,ts));
    s+=mix(vec3(.55,.42,.25),vec3(.06,.12,.13),night)*smoothstep(.56,.72,w)*.42;
    float foam=smoothstep(-.55,.0,base(p.xz)-SEA+.35*sin(p.z*1.1+w*8.));
    col=mix(s,mix(vec3(.95,.86,.7),vec3(.2,.32,.35),night),foam*.7);
    col=mix(col,haze,1.-exp(-ts*.0011));
  } else if(id>-.5){
    vec3 p=ro+rd*t,n=nor(p,t);
    float sh=shade(p+n*.05,l,t),df=max(dot(n,l),0.),ao=1.;
    vec3 a;
    if(id>.5){
      float g=fbm(p.xy*1.6+p.z,5),f=n2(p.xy*24.+p.z*19.);
      a=mix(vec3(.47,.42,.34),vec3(.68,.61,.49),g)*(.86+.22*f);
      a*=1.-.35*smoothstep(.55,.75,fbm(p.xz*2.+p.y*.7,4));
      float gy=p.y-base(p.xz);a=mix(vec3(.20,.21,.10),a,smoothstep(-.1,1.,gy+.5*n2(p.xy*3.)));
      ao=.55+.45*smoothstep(0.,1.4,gy);
    } else {
      float f=n2(p.xz*vec2(24.,9.)),g=fbm(p.xz*.16,4),b=bush(p.xz);
      a=mix(vec3(.30,.27,.09),vec3(.56,.42,.15),smoothstep(.3,.7,g))*(.55+.75*f);
      a=mix(a,vec3(.44,.31,.18)*(.8+.3*f),1.-smoothstep(.65,1.25,path(p.xz)));
      a=mix(a,vec3(.12,.15,.055)*(.6+.8*n2(p.xz*8.)),smoothstep(.05,.4,b));
      ao=mix(.62+.5*f,.75,smoothstep(20.,70.,t));
      df=mix(df,.62,.35);
      ao*=.55+.45*smoothstep(-.1,1.1,stones(p));
    }
    float rim=pow(1.-max(dot(n,-rd),0.),3.);
    col=a*(lc*df*sh*1.35+amb*(1.1+.7*n.y)*ao)+a*lc*rim*.28*ao;
    col+=a*mix(vec3(.30,.18,.08),vec3(.0),night)*max(dot(n,normalize(vec3(-l.x,.1,-l.z))),0.)*.35;
    col=mix(col,haze,1.-exp(-pow(t*.0085,1.6)));
  }
  col=col*1.06/(1.+col*.18);
  col=pow(col,vec3(mix(.80,.74,night)));
  col=mix(col,col*col*(3.-2.*col),.32);
  col*=1.-.20*pow(length(uv*vec2(.6,.9)),2.5);
  o=vec4(col,1);
}
