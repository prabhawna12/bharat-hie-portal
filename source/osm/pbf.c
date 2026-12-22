// Minimal OSM PBF extractor (no dependencies beyond zlib).
// Modes:
//   R file            -> admin_level=4 boundary relations: R \t id \t tags \t member way ids (outer/inner)
//   W file ways.bin   -> health POI ways (tags + refs) and refs of the needed boundary ways
//   N file nodes.bin  -> health POI nodes (tags) and coordinates of needed node ids
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
#include <zlib.h>

typedef struct { const uint8_t *p, *e; } buf;
static uint64_t rv(buf *b){uint64_t r=0;int s=0;while(b->p<b->e){uint8_t c=*b->p++;r|=(uint64_t)(c&0x7f)<<s;if(!(c&0x80))break;s+=7;}return r;}
static int64_t zz(uint64_t v){return (int64_t)(v>>1)^-(int64_t)(v&1);}
static int key(buf *b,int *f,int *w){if(b->p>=b->e)return 0;uint64_t k=rv(b);*f=k>>3;*w=k&7;return 1;}
static buf sub(buf *b){uint64_t l=rv(b);buf s={b->p,b->p+l};b->p+=l;return s;}
static void skip(buf *b,int w){if(w==0)rv(b);else if(w==1)b->p+=8;else if(w==2){uint64_t l=rv(b);b->p+=l;}else if(w==5)b->p+=4;}

static char mode;
static int64_t *need=NULL; static size_t nneed=0;
static int has(int64_t id){size_t lo=0,hi=nneed;while(lo<hi){size_t m=(lo+hi)/2;if(need[m]<id)lo=m+1;else hi=m;}return lo<nneed&&need[lo]==id;}

// string table
static const uint8_t **sp=NULL;static uint32_t *sl=NULL;static size_t ns=0,cap=0;
static int seq(uint32_t i,const char*s){size_t n=strlen(s);return i<ns&&sl[i]==n&&memcmp(sp[i],s,n)==0;}
static int K_amen=-1,K_hc=-1,K_shop=-1,K_admin=-1,K_bound=-1;
static const char *AMEN[]={"hospital","clinic","doctors","dentist","pharmacy","nursing_home","health_post","blood_bank","baby_hatch",NULL};
static const char *SHOP[]={"chemist","medical_supply","optician","hearing_aids",NULL};
static uint8_t *flag=NULL; // per-string: 1=health amenity value,2=shop value
static void prep(){K_amen=K_hc=K_shop=K_admin=K_bound=-1;free(flag);flag=calloc(ns+1,1);
 for(size_t i=0;i<ns;i++){if(seq(i,"amenity"))K_amen=i;else if(seq(i,"healthcare"))K_hc=i;else if(seq(i,"shop"))K_shop=i;else if(seq(i,"admin_level"))K_admin=i;else if(seq(i,"boundary"))K_bound=i;
  for(int j=0;AMEN[j];j++)if(seq(i,AMEN[j]))flag[i]|=1;for(int j=0;SHOP[j];j++)if(seq(i,SHOP[j]))flag[i]|=2;}}
static int interesting(uint32_t k,uint32_t v){if((int)k==K_hc)return 1;if((int)k==K_amen&&(flag[v]&1))return 1;if((int)k==K_shop&&(flag[v]&2))return 1;return 0;}
static void pstr(uint32_t i){for(uint32_t j=0;j<sl[i];j++){uint8_t c=sp[i][j];if(c=='\t'||c=='\n'||c=='\r'||c==0x1f||c==0x1e)c=' ';putchar(c);}}
static void ptags(uint32_t*ks,uint32_t*vs,int n){for(int i=0;i<n;i++){if(i)putchar(0x1e);pstr(ks[i]);putchar(0x1f);pstr(vs[i]);}}

static double gran,lato,lono;
static uint32_t KS[4096],VS[4096];static int64_t REFS[1<<20];

static void dense(buf d){
 buf ids={0},lats={0},lons={0},kv={0};int f,w;
 while(key(&d,&f,&w)){if(w==2){buf s=sub(&d);if(f==1)ids=s;else if(f==8)lats=s;else if(f==9)lons=s;else if(f==10)kv=s;}else skip(&d,w);}
 int64_t id=0,la=0,lo=0;
 while(ids.p<ids.e){id+=zz(rv(&ids));la+=zz(rv(&lats));lo+=zz(rv(&lons));
  int n=0,hit=0;if(kv.p){while(kv.p<kv.e){uint32_t k=rv(&kv);if(k==0)break;uint32_t v=rv(&kv);if(n<4096){KS[n]=k;VS[n]=v;n++;}if(interesting(k,v))hit=1;}}
  double LA=1e-9*(lato+gran*la),LO=1e-9*(lono+gran*lo);
  if(hit){printf("N\t%lld\t%.6f\t%.6f\t",(long long)id,LA,LO);ptags(KS,VS,n);putchar('\n');}
  else if(nneed&&has(id))printf("C\t%lld\t%.6f\t%.6f\n",(long long)id,LA,LO);}
}
static void node(buf d){int f,w;int64_t id=0,la=0,lo=0;int n=0,nv=0;buf kb={0},vb={0};
 while(key(&d,&f,&w)){if(f==1&&w==0)id=zz(rv(&d));else if(f==2&&w==2)kb=sub(&d);else if(f==3&&w==2)vb=sub(&d);else if(f==8&&w==0)la=zz(rv(&d));else if(f==9&&w==0)lo=zz(rv(&d));else skip(&d,w);}
 int hit=0;while(kb.p&&kb.p<kb.e&&n<4096){KS[n++]=rv(&kb);}while(vb.p&&vb.p<vb.e&&nv<4096){VS[nv++]=rv(&vb);}
 for(int i=0;i<n;i++)if(interesting(KS[i],VS[i]))hit=1;
 double LA=1e-9*(lato+gran*la),LO=1e-9*(lono+gran*lo);
 if(hit){printf("N\t%lld\t%.6f\t%.6f\t",(long long)id,LA,LO);ptags(KS,VS,n);putchar('\n');}
 else if(nneed&&has(id))printf("C\t%lld\t%.6f\t%.6f\n",(long long)id,LA,LO);}
static void way(buf d){int f,w;int64_t id=0;int n=0,nv=0,nr=0;buf kb={0},vb={0},rb={0};
 while(key(&d,&f,&w)){if(f==1&&w==0)id=rv(&d);else if(f==2&&w==2)kb=sub(&d);else if(f==3&&w==2)vb=sub(&d);else if(f==8&&w==2)rb=sub(&d);else skip(&d,w);}
 while(kb.p&&kb.p<kb.e&&n<4096)KS[n++]=rv(&kb);while(vb.p&&vb.p<vb.e&&nv<4096)VS[nv++]=rv(&vb);
 int hit=0;for(int i=0;i<n;i++)if(interesting(KS[i],VS[i]))hit=1;
 int nd=nneed&&has(id);if(!hit&&!nd)return;
 int64_t r=0;while(rb.p&&rb.p<rb.e&&nr<(1<<20)){r+=zz(rv(&rb));REFS[nr++]=r;}
 printf("%c\t%lld\t",hit?'P':'B',(long long)id);if(hit)ptags(KS,VS,n);putchar('\t');
 int step=hit?(nr>8?nr/8:1):1; // POI ways: a few nodes are enough for a centre point
 for(int i=0;i<nr;i+=step)printf(i?",%lld":"%lld",(long long)REFS[i]);putchar('\n');}
static void rel(buf d){int f,w;int64_t id=0;int n=0,nv=0,nm=0;buf kb={0},vb={0},rl={0},mb={0},ty={0};
 while(key(&d,&f,&w)){if(f==1&&w==0)id=rv(&d);else if(f==2&&w==2)kb=sub(&d);else if(f==3&&w==2)vb=sub(&d);else if(f==8&&w==2)rl=sub(&d);else if(f==9&&w==2)mb=sub(&d);else if(f==10&&w==2)ty=sub(&d);else skip(&d,w);}
 while(kb.p&&kb.p<kb.e&&n<4096)KS[n++]=rv(&kb);while(vb.p&&vb.p<vb.e&&nv<4096)VS[nv++]=rv(&vb);
 int adm=0,bnd=0;for(int i=0;i<n;i++){if((int)KS[i]==K_admin&&(seq(VS[i],"4")||seq(VS[i],"5")))adm=seq(VS[i],"4")?4:5;if((int)KS[i]==K_bound&&seq(VS[i],"administrative"))bnd=1;}
 if(!(adm&&bnd))return;
 printf("R\t%lld\t",(long long)id);ptags(KS,VS,n);putchar('\t');
 int64_t m=0;int first=1;while(mb.p<mb.e){m+=zz(rv(&mb));uint32_t role=rv(&rl);uint64_t t=rv(&ty);if(t==1){printf(first?"%c%lld":",%c%lld",seq(role,"inner")?'i':'o',(long long)m);first=0;}}
 putchar('\n');}

static void block(uint8_t*d,size_t len){buf b={d,d+len};int f,w;buf groups[4096];int ng=0;ns=0;gran=100;lato=lono=0;
 while(key(&b,&f,&w)){if(f==1&&w==2){buf st=sub(&b);int f2,w2;while(key(&st,&f2,&w2)){if(f2==1&&w2==2){uint64_t l=rv(&st);if(ns>=cap){cap=cap?cap*2:65536;sp=realloc(sp,cap*sizeof*sp);sl=realloc(sl,cap*sizeof*sl);}sp[ns]=st.p;sl[ns]=l;ns++;st.p+=l;}else skip(&st,w2);}}
  else if(f==2&&w==2){if(ng<4096)groups[ng++]=sub(&b);else sub(&b);}
  else if(f==17&&w==0)gran=rv(&b);else if(f==19&&w==0)lato=(double)(int64_t)rv(&b);else if(f==20&&w==0)lono=(double)(int64_t)rv(&b);else skip(&b,w);}
 prep();
 for(int g=0;g<ng;g++){buf G=groups[g];while(key(&G,&f,&w)){if(w!=2){skip(&G,w);continue;}buf s=sub(&G);
   if(mode=='N'){if(f==2)dense(s);else if(f==1)node(s);}
   else if(mode=='W'){if(f==3)way(s);}
   else if(mode=='R'){if(f==4)rel(s);}}}}

int main(int c,char**v){mode=v[1][0];FILE*fp=fopen(v[2],"rb");if(!fp){perror("open");return 1;}
 if(c>3){FILE*nf=fopen(v[3],"rb");fseek(nf,0,SEEK_END);long sz=ftell(nf);fseek(nf,0,SEEK_SET);nneed=sz/8;need=malloc(sz+8);if(fread(need,8,nneed,nf)!=nneed)return 2;fclose(nf);}
 static uint8_t hdr[65536];uint8_t *raw=malloc(64<<20),*out=malloc(64<<20);
 for(;;){uint8_t lb[4];if(fread(lb,1,4,fp)!=4)break;uint32_t hl=(lb[0]<<24)|(lb[1]<<16)|(lb[2]<<8)|lb[3];if(fread(hdr,1,hl,fp)!=hl)break;
  buf h={hdr,hdr+hl};int f,w;uint64_t ds=0;int isdata=0;while(key(&h,&f,&w)){if(f==1&&w==2){buf t=sub(&h);isdata=(t.e-t.p==7&&memcmp(t.p,"OSMData",7)==0);}else if(f==3&&w==0)ds=rv(&h);else skip(&h,w);}
  if(fread(raw,1,ds,fp)!=ds)break;if(!isdata)continue;
  buf bl={raw,raw+ds};const uint8_t*zp=NULL;size_t zl=0,rs=0;const uint8_t*rp=NULL;size_t rl=0;
  while(key(&bl,&f,&w)){if(f==1&&w==2){buf t=sub(&bl);rp=t.p;rl=t.e-t.p;}else if(f==2&&w==0)rs=rv(&bl);else if(f==3&&w==2){buf t=sub(&bl);zp=t.p;zl=t.e-t.p;}else skip(&bl,w);}
  if(rp){block((uint8_t*)rp,rl);continue;}
  if(!zp){fprintf(stderr,"unsupported compression\n");continue;}
  uLongf ol=rs;if(uncompress(out,&ol,zp,zl)!=Z_OK){fprintf(stderr,"zlib error\n");continue;}
  block(out,ol);}
 return 0;}
