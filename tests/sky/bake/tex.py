import os; W=os.environ.get('SKY_WORK','work'); ROOT=os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../..'))      # the working folder, and this repository
import numpy as np, os
from PIL import Image
from scipy import ndimage as nd
O=ROOT+'/sky/data'
def lin(a): return (a/255.)**2.2
def enc(a): return (np.clip(a,0,1)**(1/2.2)*255+.5).astype(np.uint8)
def paint(rgb,sea,deep=(.010,.030,.085)):       # land never bluer than it is red; sea always is
    c=lin(rgb.astype(np.float32)); land=c.copy(); land[...,2]=np.minimum(land[...,2],np.maximum(land[...,0]*1.05,np.minimum(land[...,1]*.9,land[...,0]*1.4))); 
    lum=c@np.array([.3,.6,.1],np.float32); s=np.array(deep,np.float32)*(1+np.clip(lum-.03,0,.12)[...,None]*np.array([3.,9.,7.])); return enc(land*(1-sea[...,None])+s*sea[...,None])
tot=0
def save(im,name,q,m=6):
    global tot; Image.fromarray(im).save(f'{O}/{name}',quality=q,method=m); n=os.path.getsize(f'{O}/{name}'); tot+=n; print(name,n//1024,'KB')
T=W+'/mock/tex/'; w=np.asarray(Image.open(T+'water.png').convert('L').resize((4096,2048))).astype(np.float32)/255
for m in ('1','7'):
    d=np.asarray(Image.open(T+f'day{m}.jpg').convert('RGB').resize((4096,2048))); save(paint(d,w),f'day{m}.webp',66)
save(np.asarray(Image.open(T+'night.jpg').convert('RGB').resize((2048,1024))),'night.webp',62)
save(np.asarray(Image.open(T+'moon.jpg').convert('RGB').resize((2048,1024))),'moon.webp',72)
n=np.asarray(Image.open(T+'moonn.png').convert('RGB').resize((2048,1024))); save(n,'moonn.webp',74)
print(tot//1024)
