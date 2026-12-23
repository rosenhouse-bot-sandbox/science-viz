# The person on the beach: a smooth solid 1.72 m tall, turned into triangles once. Writes sky/data/person.bin:
# number of corners and of triangles (uint32), then corners (x, y, z in mm and which part, int16), normals (int8 x 4), triangles (uint16).
import sys, numpy as np
from skimage import measure
L = np.linalg.norm
def V(*a): return np.array(a, float)
def cap(p, a, b, r1, r2): pa, ba = p-a, b-a; h = np.clip(pa@ba/(ba@ba), 0, 1); return L(pa-ba*h[..., None], axis=-1) - (r1+(r2-r1)*h)
def ell(p, r): k0, k1 = L(p/r, axis=-1), L(p/(r*r), axis=-1); return k0*(k0-1)/np.maximum(k1, 1e-6)
def smin(a, b, k): h = np.maximum(k-np.abs(a-b), 0)/k; return np.minimum(a, b)-h*h*k*.25
def man(p):
    q = p.copy(); q[..., 0] = np.abs(q[..., 0]); s = p*V(.80, 1, 1)
    legs = smin(cap(q, V(.080, .005, .88), V(.098, .022, .48), .100, .074), cap(q, V(.098, .022, .48), V(.108, -.015, .085), .074, .066), .04); legs = smin(legs, ell(p-V(0, -.015, .92), V(.165, .118, .13)), .05)
    shoe = ell(q-V(.115, .045, .040), V(.052, .140, .052))
    body = cap(s, V(0, -.004, 1.00), V(0, -.012, 1.27), .130, .140); body = smin(body, cap(q, V(0, -.012, 1.385), V(.118, -.010, 1.372), .086, .072), .10); body = np.maximum(body, .835-p[..., 2]+.012*p[..., 1])
    arm = smin(cap(q, V(.176, -.008, 1.350), V(.222, -.058, 1.09), .060, .051), cap(q, V(.222, -.058, 1.09), V(.165, .070, .90), .051, .044), .03); body = smin(body, arm, .035); body = smin(body, cap(p, V(0, -.012, 1.43), V(0, -.01, 1.485), .078, .070), .03)
    neck = cap(p, V(0, .005, 1.46), V(0, .015, 1.56), .052, .05); h = p-V(0, .02, 1.625); y, z = h[..., 1].copy(), h[..., 2].copy(); h[..., 1], h[..., 2] = .97*y+.24*z, -.24*y+.97*z; head = ell(h, V(.074, .092, .112))
    hair = smin(ell(h-V(0, -.014, .012), V(.086, .100, .116)), cap(p, V(0, -.075, 1.62), V(0, -.085, 1.50), .058, .045), .05)
    return np.stack([legs, shoe, body, np.minimum(neck, head), hair])
s = .021; x, y, z = np.arange(-.36, .36, s), np.arange(-.27, .27, s), np.arange(-.04, 1.80, s); G = np.stack(np.meshgrid(x, y, z, indexing='ij'), -1); f = man(G).min(0)
v, t, _, _ = measure.marching_cubes(f, 0, spacing=(s, s, s)); v += [x[0], y[0], z[0]]; e = 1e-3; n = np.stack([man(v+e*np.eye(3)[i]).min(0)-man(v-e*np.eye(3)[i]).min(0) for i in range(3)], -1); n /= L(n, axis=1)[:, None]
a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]; flip = (np.cross(b-a, c-a)*n[t[:, 0]]).sum(1) < 0; t[flip] = t[flip][:, ::-1]
part = man(v).argmin(0); out = np.array([len(v), len(t)], '<u4').tobytes() + np.concatenate([np.round(v*1000), part[:, None]], 1).astype('<i2').tobytes() + np.concatenate([np.round(n*127), 0*part[:, None]], 1).astype('i1').tobytes() + t.astype('<u2').tobytes()
open(sys.argv[1], 'wb').write(out); print(len(v), 'corners', len(t), 'triangles', len(out)//1024, 'KB')
