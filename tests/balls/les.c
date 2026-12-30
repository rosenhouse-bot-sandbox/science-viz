// A rough simulation of the air round one or two beach balls held over the tube, used to fit js/balls/model.js where nobody has measured.
// A lattice Boltzmann model (19 directions) with a Smagorinsky eddy viscosity, 20 cells across a ball, so it is a guide and not a measurement.
// It is not part of the site, and no test runs it.
//
//   gcc -O3 -march=native -fopenmp tests/balls/les.c -o /tmp/les -lm && /tmp/les -D 20 -slip 1 -n 2 -x1 0 -z1 0.13 -x2 0 -z2 0.345 -o /tmp/out     # about 5 minutes on four cores
//
// With air at 15 m/s (momentum 1.287 N; a ball weighs 0.343 N), z the height of a ball's middle over the tube and x how far it is off the middle, m, it gave these pushes, N:
//   one ball at z 0.13: up 0.50     at z 0.16: up 0.48     at z 0.30: up 0.41     at z 0.13, x 0.03: up 0.53, sideways -0.16
//   two balls at z 0.13 and 0.345: up 0.38 and 0.13     at 0.13 and 0.37: up 0.44 and 0.07     the lower at x 0.03: up 0.48 and 0.08, sideways -0.11 and -0.01
//   the upper at x 0.03: up 0.39 and 0.11, sideways -0.02 and +0.02. So here nothing brings the upper ball back. In the film it does come back, and the page follows the film.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <stdint.h>
#include <omp.h>
#define Q 19
static const int cx[Q]={0,1,-1,0,0,0,0,1,-1,1,-1,1,-1,1,-1,0,0,0,0};
static const int cy[Q]={0,0,0,1,-1,0,0,1,-1,-1,1,0,0,0,0,1,-1,1,-1};
static const int cz[Q]={0,0,0,0,0,1,-1,0,0,0,0,1,-1,-1,1,1,-1,-1,1};
static const int op[Q]={0,2,1,4,3,6,5,8,7,10,9,12,11,14,13,16,15,18,17};
static const float w[Q]={1.f/3,1.f/18,1.f/18,1.f/18,1.f/18,1.f/18,1.f/18,1.f/36,1.f/36,1.f/36,1.f/36,1.f/36,1.f/36,1.f/36,1.f/36,1.f/36,1.f/36,1.f/36,1.f/36};
static int NX,NY,NZ; static long N; static float *A,*B; static uint8_t *S; 
#define ID(x,y,z) ((long)(x)+(long)NX*((y)+(long)NY*(z)))
static inline float feq(int i,float r,float u,float v,float ww){float cu=3*(cx[i]*u+cy[i]*v+cz[i]*ww);return w[i]*r*(1+cu+0.5f*cu*cu-1.5f*(u*u+v*v+ww*ww));}
typedef struct{double p[3],v[3],o[3],f[3],t[3],m,I,R;int free;}Ball;
static double arg(int c,char**v,const char*k,double d){for(int i=1;i<c-1;i++)if(!strcmp(v[i],k))return atof(v[i+1]);return d;}
static double rnd(void){return rand()/(double)RAND_MAX*2-1;}
int main(int c,char**v){
  double D=arg(c,v,"-D",32),U0=arg(c,v,"-U",15),T=arg(c,v,"-T",1.0),avg0=arg(c,v,"-avg",0.3),W0=arg(c,v,"-W",3.2),Hh=arg(c,v,"-H",5.0),mg=arg(c,v,"-m",0.035),Cs=arg(c,v,"-cs",0.12),slip=arg(c,v,"-slip",0);
  double rel=arg(c,v,"-rel",0.2);int nb=arg(c,v,"-n",1),freeb=arg(c,v,"-free",0);const char*out="out";for(int i=1;i<c-1;i++)if(!strcmp(v[i],"-o"))out=v[i+1];
  double x1=arg(c,v,"-x1",0),z1=arg(c,v,"-z1",0.13),x2=arg(c,v,"-x2",0),z2=arg(c,v,"-z2",0.35),Dm=0.2,dx=Dm/D,ulb=0.09,dt=ulb*dx/U0,rho=1.2,nu=1.5e-5*dt/dx/dx;
  double tubeH=0.10,ri=0.03895,ro=0.04445; int zt=(int)round(tubeH/dx);
  NX=(int)(W0*D);NX+=(8-NX%8)%8;NY=NX;NZ=zt+(int)(Hh*D);N=(long)NX*NY*NZ;
  A=aligned_alloc(64,((N*Q*4)/64+1)*64);B=aligned_alloc(64,((N*Q*4)/64+1)*64);S=calloc(N,1);
  double xc=NX/2.0-0.5,yc=NY/2.0-0.5;
  #pragma omp parallel for
  for(int z=0;z<NZ;z++)for(int y=0;y<NY;y++)for(int x=0;x<NX;x++){long k=ID(x,y,z);double r=hypot(x-xc,y-yc)*dx;S[k]=0;if(z<zt&&r>=ri&&r<ro)S[k]=1;if(z==0&&r>=ri)S[k]=1;for(int i=0;i<Q;i++)A[k+N*i]=B[k+N*i]=feq(i,1,0,0,(z<zt&&r<ri)?ulb:0);}
  Ball b[2];memset(b,0,sizeof b);double z0=zt-0.5;double Fu=rho*dx*dx*dx*dx/dt/dt;
  double ml=mg/(rho*dx*dx*dx),mair=0.005/(rho*dx*dx*dx);
  for(int k=0;k<nb;k++){b[k].p[0]=xc+(k?x2:x1)/dx;b[k].p[1]=yc+(freeb?0.004/dx*(k?-1:1):0);b[k].p[2]=z0+(k?z2:z1)/dx;b[k].R=Dm/2/dx;b[k].m=ml+mair;b[k].I=2.0/3*ml*b[k].R*b[k].R;b[k].free=freeb;}
  double gl=9.81*dt*dt/dx; long steps=(long)(T/dt);long navg=0;
  float *mu=calloc((long)NX*NZ*4,4);double Fs[2][3]={{0}},Ff[2][3]={{0}};
  char fn[200];sprintf(fn,"%s.txt",out);FILE*fo=fopen(fn,"w");
  fprintf(stderr,"grid %d %d %d steps %ld nu %g W %.3f\n",NX,NY,NZ,steps,nu,mg*9.81);double t0=omp_get_wtime();
  float nz1[64][3];memset(nz1,0,sizeof nz1);
  for(long s=0;s<steps;s++){
    // ball cells
    for(int k=0;k<nb;k++){Ball*q=&b[k];int r=(int)q->R+3;for(int z=(int)q->p[2]-r;z<=(int)q->p[2]+r;z++)for(int y=(int)q->p[1]-r;y<=(int)q->p[1]+r;y++)for(int x=(int)q->p[0]-r;x<=(int)q->p[0]+r;x++){if(x<0||y<0||z<0||x>=NX||y>=NY||z>=NZ)continue;long id=ID(x,y,z);double X=x-q->p[0],Y=y-q->p[1],Z=z-q->p[2];int in=X*X+Y*Y+Z*Z<q->R*q->R;
        if(in&&S[id]==0)S[id]=2+k;else if(!in&&S[id]==2+k){S[id]=0;float u=q->v[0]+q->o[1]*Z-q->o[2]*Y,vv=q->v[1]+q->o[2]*X-q->o[0]*Z,ww=q->v[2]+q->o[0]*Y-q->o[1]*X;for(int i=0;i<Q;i++)A[id+N*i]=feq(i,1,u,vv,ww);}}}
    if(s%20==0)for(int i=0;i<64;i++)for(int j=0;j<3;j++)nz1[i][j]=0.8f*nz1[i][j]+0.05f*(float)rnd();
    double fx[2][3]={{0}},tq[2][3]={{0}};
    #pragma omp parallel
    {
      float f[Q][1024] __attribute__((aligned(64)));double lf[2][3]={{0}},lt[2][3]={{0}};
      #pragma omp for schedule(static)
      for(int z=0;z<NZ;z++)for(int y=0;y<NY;y++){
        long row=ID(0,y,z);
        int edge=(y==0||y==NY-1||z==0||z==NZ-1);
        if(!edge){for(int i=0;i<Q;i++){const float*src=A+N*i+ID(0,y-cy[i],z-cz[i])-cx[i];for(int x=1;x<NX-1;x++)f[i][x]=src[x];}
          for(int i=0;i<Q;i++){int xs=cx[i]>0?1:0;f[i][0]=A[N*i+ID(cx[i]>0?0:-cx[i],y-cy[i],z-cz[i])];(void)xs;f[i][NX-1]=A[N*i+ID(cx[i]<0?NX-1:NX-1-cx[i],y-cy[i],z-cz[i])];}
        } else for(int i=0;i<Q;i++)for(int x=0;x<NX;x++){int X=x-cx[i],Y=y-cy[i],Z=z-cz[i];X=X<0?0:X>=NX?NX-1:X;Y=Y<0?0:Y>=NY?NY-1:Y;Z=Z<0?0:Z>=NZ?NZ-1:Z;f[i][x]=A[N*i+ID(X,Y,Z)];}
        // solids nearby?
        int near=0;if(z<=zt+1)near=1;for(int k=0;k<nb;k++)if(fabs(z-b[k].p[2])<b[k].R+2&&fabs(y-b[k].p[1])<b[k].R+2)near=1;
        if(near)for(int x=1;x<NX-1;x++){long id=row+x;if(S[id])continue;for(int i=1;i<Q;i++){int Y=y-cy[i],Z=z-cz[i];if(Y<0||Z<0||Y>=NY||Z>=NZ)continue;uint8_t q=S[ID(x-cx[i],Y,Z)];if(!q)continue;
            float fo_=A[id+N*op[i]];float add=0;
            if(q>=2){Ball*bb=&b[q-2];double X=x-0.5*cx[i]-bb->p[0],YY=y-0.5*cy[i]-bb->p[1],ZZ=z-0.5*cz[i]-bb->p[2];double uw=bb->v[0]+bb->o[1]*ZZ-bb->o[2]*YY,vw=bb->v[1]+bb->o[2]*X-bb->o[0]*ZZ,ww=bb->v[2]+bb->o[0]*YY-bb->o[1]*X;add=6*w[i]*(cx[i]*uw+cy[i]*vw+cz[i]*ww);
              if(slip>0){ // partial specular reflection about the true normal, to stand for a layer too thin for the grid
                double rr=sqrt(X*X+YY*YY+ZZ*ZZ),n0=X/rr,n1=YY/rr,n2=ZZ/rr;double r0=0,ux=0,uy=0,uz=0;for(int j=0;j<Q;j++){float g=A[id+N*j];r0+=g;ux+=g*cx[j];uy+=g*cy[j];uz+=g*cz[j];}ux/=r0;uy/=r0;uz/=r0;{double mm=ux*ux+uy*uy+uz*uz;if(mm>0.0225){double qq=0.15/sqrt(mm);ux*=qq;uy*=qq;uz*=qq;}}double un=ux*n0+uy*n1+uz*n2;add+=slip*6*w[i]*(cx[i]*(ux-un*n0-uw)+cy[i]*(uy-un*n1-vw)+cz[i]*(uz-un*n2-ww));}
              float fi=fo_+add;double e=fo_+fi;double px=-cx[i]*e,py=-cy[i]*e,pz=-cz[i]*e;lf[q-2][0]+=px;lf[q-2][1]+=py;lf[q-2][2]+=pz;lt[q-2][0]+=YY*pz-ZZ*py;lt[q-2][1]+=ZZ*px-X*pz;lt[q-2][2]+=X*py-YY*px;}
            f[i][x]=fo_+add;}}
        // moments
        float r[1024],u[1024],vv[1024],ww[1024];
        #pragma omp simd
        for(int x=0;x<NX;x++){float R=0;R=f[0][x]+f[1][x]+f[2][x]+f[3][x]+f[4][x]+f[5][x]+f[6][x]+f[7][x]+f[8][x]+f[9][x]+f[10][x]+f[11][x]+f[12][x]+f[13][x]+f[14][x]+f[15][x]+f[16][x]+f[17][x]+f[18][x];
          float ir=1/R;r[x]=R;u[x]=(f[1][x]-f[2][x]+f[7][x]-f[8][x]+f[9][x]-f[10][x]+f[11][x]-f[12][x]+f[13][x]-f[14][x])*ir;
          vv[x]=(f[3][x]-f[4][x]+f[7][x]-f[8][x]-f[9][x]+f[10][x]+f[15][x]-f[16][x]+f[17][x]-f[18][x])*ir;
          ww[x]=(f[5][x]-f[6][x]+f[11][x]-f[12][x]-f[13][x]+f[14][x]+f[15][x]-f[16][x]-f[17][x]+f[18][x])*ir;}
        for(int x=0;x<NX;x++)if(!S[row+x]&&!(r[x]>0.85f&&r[x]<1.15f&&u[x]*u[x]+vv[x]*vv[x]+ww[x]*ww[x]<0.06f)){float R=r[x]>0.85f?(r[x]<1.15f?r[x]:1.15f):0.85f;if(!(r[x]>0.1f&&r[x]<9.f))R=1;float m=u[x]*u[x]+vv[x]*vv[x]+ww[x]*ww[x];float q=m<0.06f?1:(m<1e3f?sqrtf(0.06f/m):0);if(!(m<1e3f)){u[x]=vv[x]=ww[x]=0;}else{u[x]*=q;vv[x]*=q;ww[x]*=q;}r[x]=R;for(int i=0;i<Q;i++)f[i][x]=feq(i,R,u[x],vv[x],ww[x]);}
        // inlet
        if(z<=1){for(int x=0;x<NX;x++){double rr=hypot(x-xc,y-yc)*dx;if(rr<ri){int j=((x*7)/8+5*(y/2))&63;float n=1.0f;u[x]=ulb*nz1[j][0]*n;vv[x]=ulb*nz1[j][1]*n;ww[x]=ulb*(1+nz1[j][2]);}}}
        int side=(y<3||y>=NY-3||z>=NZ-3);
        for(int x=0;x<NX;x++)if(side||x<3||x>=NX-3){if(z<1)continue;r[x]=1.f;float m2=u[x]*u[x]+vv[x]*vv[x]+ww[x]*ww[x];if(m2>0.02f){float q=sqrtf(0.02f/m2);u[x]*=q;vv[x]*=q;ww[x]*=q;}if(z>=NZ-3&&ww[x]<0)ww[x]=0;for(int i=0;i<Q;i++)f[i][x]=feq(i,1,u[x],vv[x],ww[x]);}
        if(z<=1)for(int x=0;x<NX;x++)if(hypot(x-xc,y-yc)*dx<ri)for(int i=0;i<Q;i++)f[i][x]=feq(i,r[x],u[x],vv[x],ww[x]);
        // stress, collision
        float pxx[1024],pyy[1024],pzz[1024],pxy[1024],pxz[1024],pyz[1024],om[1024];
        #pragma omp simd
        for(int x=0;x<NX;x++){float R=r[x],a=u[x],bv=vv[x],cc=ww[x];float cs=R/3;
          float xx=f[1][x]+f[2][x]+f[7][x]+f[8][x]+f[9][x]+f[10][x]+f[11][x]+f[12][x]+f[13][x]+f[14][x];
          float yy=f[3][x]+f[4][x]+f[7][x]+f[8][x]+f[9][x]+f[10][x]+f[15][x]+f[16][x]+f[17][x]+f[18][x];
          float zz=f[5][x]+f[6][x]+f[11][x]+f[12][x]+f[13][x]+f[14][x]+f[15][x]+f[16][x]+f[17][x]+f[18][x];
          float xy=f[7][x]+f[8][x]-f[9][x]-f[10][x],xz=f[11][x]+f[12][x]-f[13][x]-f[14][x],yz=f[15][x]+f[16][x]-f[17][x]-f[18][x];
          xx-=cs+R*a*a;yy-=cs+R*bv*bv;zz-=cs+R*cc*cc;xy-=R*a*bv;xz-=R*a*cc;yz-=R*bv*cc;
          float q=sqrtf(2*(xx*xx+yy*yy+zz*zz+2*(xy*xy+xz*xz+yz*yz)))/R;
          float t0_=0.5f+3*(float)nu;float tau=0.5f*(t0_+sqrtf(t0_*t0_+18*(float)(Cs*Cs)*q));
          om[x]=1-1/tau;pxx[x]=xx;pyy[x]=yy;pzz[x]=zz;pxy[x]=xy;pxz[x]=xz;pyz[x]=yz;}
        for(int i=0;i<Q;i++){float*dst=B+N*i+row;const float cxx=cx[i]*cx[i]-1.f/3,cyy=cy[i]*cy[i]-1.f/3,czz=cz[i]*cz[i]-1.f/3,cxy=2*cx[i]*cy[i],cxz=2*cx[i]*cz[i],cyz=2*cy[i]*cz[i],wi=w[i],X=3*cx[i],Y=3*cy[i],Z=3*cz[i];
          #pragma omp simd
          for(int x=0;x<NX;x++){float cu=X*u[x]+Y*vv[x]+Z*ww[x];float fe=wi*r[x]*(1+cu+0.5f*cu*cu-1.5f*(u[x]*u[x]+vv[x]*vv[x]+ww[x]*ww[x]));dst[x]=fe+om[x]*4.5f*wi*(cxx*pxx[x]+cyy*pyy[x]+czz*pzz[x]+cxy*pxy[x]+cxz*pxz[x]+cyz*pyz[x]);}}
        if(s*dt>avg0&&y==NY/2&&s%4==0)for(int x=0;x<NX;x++){float*q=mu+4*((long)z*NX+x);if(S[row+x]){q[3]=NAN;continue;}q[0]+=u[x];q[1]+=ww[x];q[2]+=(r[x]-1)/3;q[3]+=1;}
      }
      #pragma omp critical
      for(int k=0;k<2;k++)for(int j=0;j<3;j++){fx[k][j]+=lf[k][j];tq[k][j]+=lt[k][j];}
    }
    float*t=A;A=B;B=t;
    for(int k=0;k<nb;k++){Ball*q=&b[k];for(int j=0;j<3;j++){q->f[j]=0.5*(q->f[j]+fx[k][j]);Ff[k][j]+=fx[k][j];if(s*dt>avg0)Fs[k][j]+=fx[k][j];}
      if(q->free&&s*dt>rel){for(int j=0;j<3;j++)q->v[j]+=(fx[k][j]/q->m)-(j==2?gl*ml/q->m:0);for(int j=0;j<3;j++)q->o[j]+=tq[k][j]/q->I;for(int j=0;j<3;j++)q->p[j]+=q->v[j];
        double rim=hypot(q->p[0]-xc,q->p[1]-yc);(void)rim;
        // rim of the tube: the ball rests on the ring of radius ro
        double h=q->p[2]-z0,rr=hypot(q->p[0]-xc,q->p[1]-yc),dr=ri/dx-rr;if(h<q->R&&h>0){double d=hypot(h,dr);if(d<q->R&&q->v[2]<0){q->v[2]*=-0.6;q->p[2]+=q->R-d;}}}}
    if(s*dt>avg0)navg++;
    if(nb==2&&b[0].free){double d[3],l=0;for(int j=0;j<3;j++){d[j]=b[1].p[j]-b[0].p[j];l+=d[j]*d[j];}l=sqrt(l);if(l<2*b[0].R+1.6){double vn=0;for(int j=0;j<3;j++)vn+=(b[1].v[j]-b[0].v[j])*d[j]/l;if(vn<0)for(int j=0;j<3;j++){b[1].v[j]-=0.8*vn*d[j]/l;b[0].v[j]+=0.8*vn*d[j]/l;}}}
    int ev=(int)(0.01/dt);if(s%ev==ev-1){fprintf(fo,"%.4f",(s+1)*dt);for(int k=0;k<nb;k++)fprintf(fo,"  %.4f %.4f %.4f  %.3f %.3f %.3f",(b[k].p[0]-xc)*dx,(b[k].p[1]-yc)*dx,(b[k].p[2]-z0)*dx,Ff[k][0]/ev*Fu,Ff[k][1]/ev*Fu,Ff[k][2]/ev*Fu);fprintf(fo,"\n");fflush(fo);memset(Ff,0,sizeof Ff);
      if(!isfinite(b[0].p[2])||!isfinite(fx[0][2])){fprintf(stderr,"blew up at %g\n",s*dt);return 1;}}
  }
  double el=omp_get_wtime()-t0;fprintf(stderr,"%.1f s, %.1f MLUPS\n",el,steps*(double)N/el/1e6);
  printf("%s U %.1f J %.3f W %.3f",out,U0,rho*U0*U0*M_PI*ri*ri,mg*9.81);for(int k=0;k<nb;k++)printf(" | ball%d x %.3f z %.3f F %.3f %.3f %.3f",k+1,(b[k].p[0]-xc)*dx,(b[k].p[2]-z0)*dx,Fs[k][0]/navg*Fu,Fs[k][1]/navg*Fu,Fs[k][2]/navg*Fu);printf("\n");
  sprintf(fn,"%s.mean",out);FILE*fm=fopen(fn,"wb");int hd[4]={NX,NZ,zt,0};fwrite(hd,4,4,fm);float sc[2]={(float)dx,(float)(U0/ulb)};fwrite(sc,4,2,fm);for(long i=0;i<(long)NX*NZ;i++){float n=mu[4*i+3];float o[3]={mu[4*i]/n,mu[4*i+1]/n,mu[4*i+2]/n};fwrite(o,4,3,fm);}fclose(fm);
  return 0;}
