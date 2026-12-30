// A flow simulation of the air round one or two beach balls held over the tube. js/balls/around.js and parts of js/balls/model.js are made from it, where nobody has measured.
// It is a lattice Boltzmann model: 27 directions, so that a round jet stays round (with 19 it grows four arms), a recursive regularized collision and a Smagorinsky eddy viscosity.
// The ball and the tube's wall let no air through and let it slide along them, with the friction of a thin turbulent layer, because that layer is far thinner than a cell.
// The grid is coarse, 5 to 8 cells across the radius of the tube, so it is a guide and not a measurement. It lifts a ball in the middle
// about twice as hard as a real stream does (the finer the grid, the less), so the page takes that lift from measurements. It is not part of the site, and no test runs it.
// The sides of the room give just the air that the stream draws in. With sides that are open to any flow, a draft builds up across the room and blows the stream over to one side of the ball.
//
//   gcc -O3 -march=native -ffast-math -fopenmp tests/balls/les.c -o /tmp/les -lm
//   /tmp/les -D 26 -x1 0.06 -z1 0.2 -o /tmp/p060_200          # one ball, 60 mm off the middle, 200 mm over the tube; 1 to 2 minutes on four cores
//   options: -n 0, 1 or 2 balls, -x2 -z2 the second one, -U the speed, -T how long and -avg from when to average (s), -bits marked bits of air a second, -seed other eddies
//
// It prints the push on each ball (N) and writes <out>.cross: for every marked bit of the tube's air and every height it first gets to, seven float32:
// which height (LEVEL), its place in the tube (two shares of the radius), where it passes (x and across, m), time since the mouth times U (m), pressure against 1/2 rho U^2.
// <out>.push: the push on each ball every 2 ms, N. <out>.field: mean velocity, pressure and number of bits, in cells of 2 x 2 x 2. tests/balls/bake.mjs turns the .cross files into around.js.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <stdint.h>
#include <omp.h>
#define Q 27
#define MAXX 512
static int cx[Q],cy[Q],cz[Q]; static float w[Q];
static int NX,NY,NZ; static long N; static float *A,*B,*V;      // V: velocity (3) and density of each cell after a step
#define ID(x,y,z) ((long)(x)+(long)NX*((y)+(long)NY*(z)))
static double arg(int c,char**v,const char*k,double d){for(int i=1;i<c-1;i++)if(!strcmp(v[i],k))return atof(v[i+1]);return d;}
static inline float ph(int c,float u){return c?0.5f*(1.f/3+u*u+c*u):2.f/3-u*u;}
static inline float feq(int i,float r,float a,float b,float c){return r*ph(cx[i],a)*ph(cy[i],b)*ph(cz[i],c);}
static float hash3(int x,int y,int z,int k){uint32_t h=x*374761393u+y*668265263u+z*3266489917u+k*1274126177u;for(int i=0;i<2;i++){h^=h>>15;h*=2246822519u;h^=h>>13;h*=3266489917u;h^=h>>16;}return (h&0xffffff)/8388608.f-1;}
static float noise(float x,float y,float z,int k){int X=floorf(x),Y=floorf(y),Z=floorf(z);float a=x-X,b=y-Y,c=z-Z,s=0;a*=a*(3-2*a);b*=b*(3-2*b);c*=c*(3-2*c);for(int i=0;i<8;i++)s+=hash3(X+(i&1),Y+(i>>1&1),Z+(i>>2),k)*(i&1?a:1-a)*(i&2?b:1-b)*(i&4?c:1-c);return s;}
// how much the noise in one layer of the tube goes sideways on average: taken off again, so that the stream as a whole leaves straight up
static void sideways(double rt,float L,float Z,float*o){o[0]=o[1]=0;for(int i=0;i<40;i++){double r=rt*sqrt((i+0.5)/40),a=2.399963*i;for(int k=0;k<2;k++)o[k]+=noise(r*cos(a)/L,r*sin(a)/L,Z,k+1)/40;}}
static void flowAt(const float*q,double*u,double*rr){int X=(int)floorf(q[0]),Y=(int)floorf(q[1]),Z=(int)floorf(q[2]);u[0]=u[1]=u[2]=0;*rr=0;if(X<1||Y<1||Z<1||X>NX-3||Y>NY-3||Z>NZ-3)return;float x=q[0]-X,y=q[1]-Y,z=q[2]-Z;
  for(int k=0;k<8;k++){const float*o=V+4*ID(X+(k&1),Y+(k>>1&1),Z+(k>>2));float g=(k&1?x:1-x)*(k&2?y:1-y)*(k&4?z:1-z);u[0]+=g*o[0];u[1]+=g*o[1];u[2]+=g*o[2];*rr+=g*(o[3]-1);}}
typedef struct{int x,b;float n[3],pn,pt,cf;}Skin;      // a cell in or at a solid: which way out, how much of the speed along n and across it the solid stops, and its friction
typedef struct{float p[3],c,s,t;int k;}Bit;
#define LEVELS 60
#define LEVEL(k) (0.0125*((k)+1))
// The room's air that the stream draws in from all sides: 0.32 of what the tube gives for each tube's width of height (Ricou and Spalding 1961)
static double xc,yc,zm,rt,ulb; static inline void drawnIn(int x,int y,int z,float*g){float X=x-xc,Y=y-yc,k=z<zm?0:-0.08f*ulb*rt/(X*X+Y*Y);g[0]=k*X;g[1]=k*Y;}
int main(int c,char**v){
  double D=arg(c,v,"-D",26),U0=arg(c,v,"-U",15),T=arg(c,v,"-T",0.24),avg0=arg(c,v,"-avg",0.10),W0=arg(c,v,"-W",2.8),Hh=arg(c,v,"-H",4.1),Cs=arg(c,v,"-cs",0.12),stir=arg(c,v,"-stir",0.05),CF=arg(c,v,"-cf",0.005),seed=arg(c,v,"-seed",0),turn=arg(c,v,"-turn",0)*M_PI/180;int nb=arg(c,v,"-n",1);ulb=arg(c,v,"-ulb",0.11);const char*out="out";for(int i=1;i<c-1;i++)if(!strcmp(v[i],"-o"))out=v[i+1];
  double x1=arg(c,v,"-x1",0),z1=arg(c,v,"-z1",0.13),x2=arg(c,v,"-x2",0),z2=arg(c,v,"-z2",0.35),dx=0.2/D,dt=ulb*dx/U0,rho=1.2,nu=1.5e-5*dt/dx/dx,tubeH=0.09,ri=0.03895;
  { int i=0;for(int a=-1;a<2;a++)for(int b=-1;b<2;b++)for(int e=-1;e<2;e++){cx[i]=e;cy[i]=b;cz[i]=a;w[i]=(e?1.f/6:2.f/3)*(b?1.f/6:2.f/3)*(a?1.f/6:2.f/3);i++;} }
  NX=((int)(W0*D)+7)/8*8;NY=NX;zm=tubeH/dx;NZ=(int)(zm+Hh*D);N=(long)NX*NY*NZ;A=aligned_alloc(64,((N*Q*4)/64+1)*64);B=aligned_alloc(64,((N*Q*4)/64+1)*64);V=malloc(N*16);
  xc=NX/2.0-0.5+0.23;yc=NY/2.0-0.5+0.11;rt=ri/dx;double RB=0.1/dx,ct=cos(turn),st=sin(turn);      // turn: the way the ball is off the middle against the grid, to see how much the grid matters
  double P[2][3]={{xc+x1/dx*ct,yc+x1/dx*st,zm+z1/dx},{xc+x2/dx*ct,yc+x2/dx*st,zm+z2/dx}},Fu=rho*dx*dx*dx*dx/dt/dt,Fs[2][3]={{0}};
  #pragma omp parallel for
  for(long k=0;k<N;k++){int z=k/((long)NX*NY),y=k/NX%NY,x=k%NX;float in=z<zm&&hypot(x-xc,y-yc)<rt?ulb:0;V[4*k]=V[4*k+1]=0;V[4*k+2]=in;V[4*k+3]=1;for(int i=0;i<Q;i++)A[k+N*i]=B[k+N*i]=feq(i,1,0,0,in);}
  // the solids: for each row, the cells they touch
  int*from=calloc((long)NY*NZ+1,sizeof(int)),ns=0,room=1<<20;Skin*sk=malloc(room*sizeof(Skin));
  for(int z=1;z<NZ-1;z++)for(int y=0;y<NY;y++){from[(long)z*NY+y]=ns;for(int x=1;x<NX-1;x++){
      for(int b=0;b<nb;b++){double X=x-P[b][0],Y=y-P[b][1],Z=z-P[b][2],r=sqrt(X*X+Y*Y+Z*Z),s=r-RB;if(s<0.5&&ns<room){Skin q={x,b,{X/(r+1e-9),Y/(r+1e-9),Z/(r+1e-9)},s<-0.5?1:0.5-s,s<-2?1:s<-1?-1-s:0,s>-1?CF/2:0};sk[ns++]=q;}}
      double top=zm-z+0.5,r=hypot(x-xc,y-yc),s=fabs(r-rt-0.5);if(top>0&&s<1&&ns<room){double g=(top<1?top:1)*(1-s);Skin q={x,-1,{(x-xc)/r,(y-yc)/r,0},g,r>rt+0.5?g:0,0};sk[ns++]=q;}}}
  from[(long)(NZ-1)*NY]=ns;for(long k=(long)(NZ-1)*NY;k<(long)NY*NZ+1;k++)from[k]=ns;
  int MB=400000,nbit=0,every=4,mx=NX/2,my=NY/2,mz=NZ/2;Bit*bits=calloc(MB,sizeof(Bit));float*mean=calloc((long)mx*my*mz*5,4);long nm=0,navg=0,steps=T/dt;double perStep=arg(c,v,"-bits",130000)*dt,owed=0;unsigned rs=12345;char fn[300];sprintf(fn,"%s.cross",out);FILE*fc=fopen(fn,"wb");sprintf(fn,"%s.push",out);FILE*fp=fopen(fn,"w");double now[2][3]={{0}};int beat=0.002/dt;
  fprintf(stderr,"grid %d %d %d steps %ld\n",NX,NY,NZ,steps);double t0=omp_get_wtime();
  for(long s=0;s<steps;s++){
    double fx[2][3]={{0}};float run=s*ulb;
    #pragma omp parallel
    {
      float f[Q][MAXX] __attribute__((aligned(64)));double lf[2][3]={{0}};
      #pragma omp for schedule(static)
      for(int z=0;z<NZ;z++)for(int y=0;y<NY;y++){long row=ID(0,y,z);float R[MAXX],a[MAXX],b[MAXX],e[MAXX],xx[MAXX],yy[MAXX],zz[MAXX],xy[MAXX],xz[MAXX],yz[MAXX],om[MAXX];
        if(z==0||y==0||z==NZ-1||y==NY-1){int Y=y<1?1:y>NY-2?NY-2:y,Z=z<1?1:z>NZ-2?NZ-2:z;for(int x=0;x<NX;x++){int X=x<1?1:x>NX-2?NX-2:x;const float*q=V+4*ID(X,Y,Z);float in=z==0&&hypot(x-xc,y-yc)<rt?ulb:0;float g[2]={0,0};if(z&&z<NZ-1)drawnIn(x,y,z,g);for(int i=0;i<Q;i++)B[row+x+N*i]=z==0?feq(i,1,0,0,in):z==NZ-1?feq(i,1,q[0],q[1],q[2]):feq(i,q[3],g[0],g[1],0);}continue;}      // nothing comes up through the floor but the air in the tube; at the top air may come and go
        for(int i=0;i<Q;i++){const float*src=A+N*i+ID(0,y-cy[i],z-cz[i])-cx[i];memcpy(f[i]+1,src+1,(NX-2)*4);}
        memset(R,0,sizeof R);memset(a,0,sizeof a);memset(b,0,sizeof b);memset(e,0,sizeof e);memset(xx,0,sizeof xx);memset(yy,0,sizeof yy);memset(zz,0,sizeof zz);memset(xy,0,sizeof xy);memset(xz,0,sizeof xz);memset(yz,0,sizeof yz);
        for(int i=0;i<Q;i++){const float X=cx[i],Y=cy[i],Z=cz[i],*g=f[i];
          #pragma omp simd
          for(int x=1;x<NX-1;x++){float q=g[x];R[x]+=q;a[x]+=X*q;b[x]+=Y*q;e[x]+=Z*q;xx[x]+=X*X*q;yy[x]+=Y*Y*q;zz[x]+=Z*Z*q;xy[x]+=X*Y*q;xz[x]+=X*Z*q;yz[x]+=Y*Z*q;}}
        #pragma omp simd
        for(int x=1;x<NX-1;x++){float r=R[x],i=1/r;a[x]*=i;b[x]*=i;e[x]*=i;float p=a[x],q=b[x],o=e[x];xx[x]-=r*(1.f/3+p*p);yy[x]-=r*(1.f/3+q*q);zz[x]-=r*(1.f/3+o*o);xy[x]-=r*p*q;xz[x]-=r*p*o;yz[x]-=r*q*o;
          float n=sqrtf(2*(xx[x]*xx[x]+yy[x]*yy[x]+zz[x]*zz[x]+2*(xy[x]*xy[x]+xz[x]*xz[x]+yz[x]*yz[x])))*i,t_=0.5f+3*(float)nu;om[x]=1-1/(0.5f*(t_+sqrtf(t_*t_+18*(float)(Cs*Cs)*n)));}
        // what the solids stop
        for(int k=from[(long)z*NY+y];k<from[(long)z*NY+y+1];k++){const Skin*q=sk+k;int x=q->x;float p[3]={a[x],b[x],e[x]},un=p[0]*q->n[0]+p[1]*q->n[1]+p[2]*q->n[2],d[3],tv=0;for(int j=0;j<3;j++){d[j]=p[j]-un*q->n[j];tv+=d[j]*d[j];}float g=q->pt+(1-q->pt)*q->cf*q->pn*sqrtf(tv);for(int j=0;j<3;j++)d[j]=-q->pn*un*q->n[j]-g*d[j];a[x]+=d[0];b[x]+=d[1];e[x]+=d[2];if(q->b>=0)for(int j=0;j<3;j++)lf[q->b][j]-=R[x]*d[j];}
        // the air in the tube, driven until shortly before the mouth
        if(z<zm-rt*0.8&&fabs(y-yc)<rt+0.3){double yy_=y-yc;float lean[2];sideways(rt,0.45f*rt,(z-run)/(0.45f*rt)-97.3f*seed,lean);float hold=z<zm-rt*1.2?0.5f:0.1f;for(int x=1;x<NX-1;x++){double r=hypot(x-xc,yy_);if(r>rt+0.3)continue;float g=r<rt-0.7?1:(rt+0.3-r),L=0.45f*rt,X=(x-xc)/L,Y=yy_/L,Z=(z-run)/L-97.3f*seed;float tx=ulb*stir*2.2f*(noise(X,Y,Z,1)-lean[0]),ty=ulb*stir*2.2f*(noise(X,Y,Z,2)-lean[1]),tz=ulb*(1+stir*2.2f*noise(X,Y,Z,3));hold=z<zm-rt*1.2?0.5f:0.1f;a[x]+=hold*g*(tx-a[x]);b[x]+=hold*g*(ty-b[x]);e[x]+=hold*g*(tz-e[x]);}}
        // near the sides the air is brought gently to what the stream draws in, so that eddies do not come back from the edge and no draft builds up across the room
        for(int x=1;x<NX-1;x++){int k=x<NX-1-x?x:NX-1-x;if(y<k)k=y;if(NY-1-y<k)k=NY-1-y;int up=NZ-1-z;if(k>7&&up>7)continue;int m=k<up?k:up;float q=1-0.02f*(8-m);R[x]=1+(R[x]-1)*q;if(up>7){float g[2];drawnIn(x,y,z,g);a[x]=g[0]+(a[x]-g[0])*q;b[x]=g[1]+(b[x]-g[1])*q;e[x]*=q;}else if(e[x]<0)e[x]=0;}
        for(int x=1;x<NX-1;x++){float m=a[x]*a[x]+b[x]*b[x]+e[x]*e[x];if(!(m<0.09f)){float q=m<1e3f?0.3f/sqrtf(m):0;a[x]=m<1e3f?a[x]*q:0;b[x]=m<1e3f?b[x]*q:0;e[x]=m<1e3f?e[x]*q:0;om[x]=0;if(!(R[x]>0.5f&&R[x]<2.f))R[x]=1;}}
        for(int x=1;x<NX-1;x++){float*q=V+4*(row+x);q[0]=a[x];q[1]=b[x];q[2]=e[x];q[3]=R[x];}
        float west[2],east[2];drawnIn(0,y,z,west);drawnIn(NX-1,y,z,east);
        // collision: the full equilibrium, and what is left over rebuilt from its second moments, with third moments that follow from them
        for(int i=0;i<Q;i++){float*dst=B+N*i+row;const int I=cx[i],J=cy[i],K=cz[i];const float X=I,Y=J,Z=K,hx=X*X-1.f/3,hy=Y*Y-1.f/3,hz=Z*Z-1.f/3,W=w[i];
          #pragma omp simd
          for(int x=1;x<NX-1;x++){float p=a[x],q=b[x],o=e[x],Xx=xx[x],Yy=yy[x],Zz=zz[x],Xy=xy[x],Xz=xz[x],Yz=yz[x];
            float eq=R[x]*(I?0.5f*(1.f/3+p*p+X*p):2.f/3-p*p)*(J?0.5f*(1.f/3+q*q+Y*q):2.f/3-q*q)*(K?0.5f*(1.f/3+o*o+Z*o):2.f/3-o*o);
            float h2=hx*Xx+hy*Yy+hz*Zz+2*(X*Y*Xy+X*Z*Xz+Y*Z*Yz);
            float h3=hx*Y*(q*Xx+2*p*Xy)+hx*Z*(o*Xx+2*p*Xz)+hy*X*(p*Yy+2*q*Xy)+hy*Z*(o*Yy+2*q*Yz)+hz*X*(p*Zz+2*o*Xz)+hz*Y*(q*Zz+2*o*Yz)+2*X*Y*Z*(p*Yz+q*Xz+o*Xy);
            dst[x]=eq+om[x]*W*(4.5f*h2+13.5f*h3);}
          dst[0]=feq(i,V[4*(row+1)+3],west[0],west[1],0);dst[NX-1]=feq(i,V[4*(row+NX-2)+3],east[0],east[1],0);}
      }
      #pragma omp critical
      for(int k=0;k<2;k++)for(int j=0;j<3;j++)fx[k][j]+=lf[k][j];
    }
    for(int k=0;k<nb;k++)for(int j=0;j<3;j++)now[k][j]+=fx[k][j]/beat*Fu;if(s%beat==beat-1){fprintf(fp,"%.4f",s*dt);for(int k=0;k<nb;k++)for(int j=0;j<3;j++){fprintf(fp," %.3f",now[k][j]);now[k][j]=0;}fprintf(fp,"\n");}
    float*sw=A;A=B;B=sw;if(s*dt>avg0){navg++;for(int k=0;k<nb;k++)for(int j=0;j<3;j++)Fs[k][j]+=fx[k][j];}
    if(perStep>0&&s*dt>avg0-0.05&&s%every==0){
      owed+=perStep*every;while(owed>1&&nbit<MB){owed-=1;double r1=rt*sqrt(rand_r(&rs)/(double)RAND_MAX)*0.985,a1=rand_r(&rs)/(double)RAND_MAX*2*M_PI;Bit*q=&bits[nbit++];q->p[0]=xc+r1*cos(a1);q->p[1]=yc+r1*sin(a1);q->p[2]=zm-0.4*rt+rand_r(&rs)/(double)RAND_MAX*ulb*every;q->c=r1/rt*cos(a1-turn);q->s=r1/rt*sin(a1-turn);q->t=-1;q->k=0;}
      #pragma omp parallel for schedule(static)
      for(int i=0;i<nbit;i++){double u[3],r,h[3];float m[3],*p=bits[i].p;flowAt(p,u,&r);for(int j=0;j<3;j++)m[j]=p[j]+0.5*every*u[j];flowAt(m,h,&r);for(int j=0;j<3;j++)p[j]+=every*h[j];
        for(int k=0;k<nb;k++){double d[3],l=0;for(int j=0;j<3;j++){d[j]=p[j]-P[k][j];l+=d[j]*d[j];}l=sqrt(l);if(l<RB+0.02)for(int j=0;j<3;j++)p[j]+=d[j]/l*(RB+0.02-l);}
        if(p[2]<zm){double X=p[0]-xc,Y=p[1]-yc,l=hypot(X,Y);if(l>rt*0.995&&l<rt+3){p[0]=xc+X/l*rt*0.995;p[1]=yc+Y/l*rt*0.995;}}}
      for(int i=0;i<nbit;i++){Bit*q=&bits[i];double h=(q->p[2]-zm)*dx;if(q->t<0){if(h>=0)q->t=s*dt;else continue;}if(q->k<LEVELS&&h>=LEVEL(q->k)){double u[3],r,X=(q->p[0]-xc)*dx,Y=(q->p[1]-yc)*dx;flowAt(q->p,u,&r);while(q->k<LEVELS&&h>=LEVEL(q->k)){float o[7]={q->k,q->c,q->s,X*ct+Y*st,Y*ct-X*st,(s*dt-q->t)*U0,r/3/(0.5*ulb*ulb)};if(q->t>avg0-0.03&&q->t<T-0.06)fwrite(o,4,7,fc);q->k++;}}}
      int m=0;for(int i=0;i<nbit;i++){Bit q=bits[i];if(q.p[0]<3||q.p[1]<3||q.p[2]<1||q.p[0]>NX-4||q.p[1]>NY-4||q.p[2]>NZ-4)continue;bits[m++]=q;if(s*dt>avg0){int X=(int)(q.p[0]+0.5)/2,Y=(int)(q.p[1]+0.5)/2,Z=(int)(q.p[2]+0.5)/2;if(X<mx&&Y<my&&Z<mz)mean[5*(X+(long)mx*(Y+(long)my*Z))+4]+=1;}}
      nbit=m;
      if(s*dt>avg0&&(s/every)%4==0){nm++;
        #pragma omp parallel for schedule(static)
        for(int Z=0;Z<mz;Z++)for(int Y=0;Y<my;Y++)for(int X=0;X<mx;X++){float*o=mean+5*(X+(long)mx*(Y+(long)my*Z));for(int k=0;k<8;k++){const float*q=V+4*ID(2*X+(k&1),2*Y+(k>>1&1),2*Z+(k>>2));o[0]+=q[0]/8;o[1]+=q[1]/8;o[2]+=q[2]/8;o[3]+=(q[3]-1)/8;}}}
    }
    if(s%200==199&&!isfinite(V[4*ID((int)xc,(int)yc,(int)zm)+2])){fprintf(stderr,"blew up at %g\n",s*dt);return 1;}
  }
  double el=omp_get_wtime()-t0;fprintf(stderr,"%.1f s, %.1f million cells a second\n",el,steps*(double)N/el/1e6);
  printf("%s U %.1f J %.3f",out,U0,rho*U0*U0*M_PI*ri*ri);for(int k=0;k<nb;k++){double X=Fs[k][0]/navg*Fu,Y=Fs[k][1]/navg*Fu;printf(" | ball%d x %.3f z %.3f F %.3f %.3f %.3f",k+1,k?x2:x1,k?z2:z1,X*ct+Y*st,Y*ct-X*st,Fs[k][2]/navg*Fu);}printf("\n");
  sprintf(fn,"%s.field",out);FILE*fm=fopen(fn,"wb");int h2[4]={mx,my,mz,0};float s2[4]={(float)(2*dx),(float)((0.5-xc)*dx),(float)((0.5-zm)*dx),(float)((0.5-yc)*dx)};fwrite(h2,4,4,fm);fwrite(s2,4,4,fm);
  for(long i=0;i<(long)mx*my*mz;i++){float*o=mean+5*i;for(int j=0;j<3;j++)o[j]/=nm*ulb;o[3]/=nm*3*0.5*ulb*ulb;}fwrite(mean,4,(long)mx*my*mz*5,fm);fclose(fm);fclose(fc);fclose(fp);return 0;}
