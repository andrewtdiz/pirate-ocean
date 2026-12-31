package main

import "math"

// Two solid patterns that repeat without a seam: `domes` (round lumps with creases between them: what makes a cauliflower of a cloud) and `soft` (plain gradient noise).
const nn = 128

type Solid struct{ v []float32 }

func (s *Solid) at(x, y, z float64) float64 {
	x, y, z = x*nn, y*nn, z*nn
	fx, fy, fz := math.Floor(x), math.Floor(y), math.Floor(z)
	i, j, k := int(fx)&(nn-1), int(fy)&(nn-1), int(fz)&(nn-1)
	x, y, z = x-fx, y-fy, z-fz
	i1, j1, k1 := (i+1)&(nn-1), (j+1)&(nn-1), (k+1)&(nn-1)
	a, b, c, d := (j*nn+k)*nn, (j1*nn+k)*nn, (j*nn+k1)*nn, (j1*nn+k1)*nn
	v := s.v
	p := float64(v[a+i]) + (float64(v[a+i1])-float64(v[a+i]))*x
	q := float64(v[b+i]) + (float64(v[b+i1])-float64(v[b+i]))*x
	r := float64(v[c+i]) + (float64(v[c+i1])-float64(v[c+i]))*x
	t := float64(v[d+i]) + (float64(v[d+i1])-float64(v[d+i]))*x
	p += (q - p) * y
	r += (t - r) * y
	return p + (r-p)*z
}

var domes, soft Solid

func hash3(x, y, z, seed int) Dice {
	d := Dice(uint64(x)*0x8da6b343 ^ uint64(y)*0xd8163841<<7 ^ uint64(z)*0xcb1ab31f<<13 ^ uint64(seed)*0x165667b1<<21)
	d.next()
	return d
}

const cells = 8 // lumps along one side of the block

func prepareNoise() {
	domes.v, soft.v = make([]float32, nn*nn*nn), make([]float32, nn*nn*nn)
	var pt [cells][cells][cells]V
	var gr [cells][cells][cells]V
	for i := range pt {
		for j := range pt[i] {
			for k := range pt[i][j] {
				d := hash3(i, j, k, 5)
				pt[i][j][k] = V{d.f(), d.f(), d.f()}
				gr[i][j][k] = d.ball().unit()
			}
		}
	}
	each(nn, func(k int) {
		for j := 0; j < nn; j++ {
			for i := 0; i < nn; i++ {
				p := V{float64(i), float64(j), float64(k)}.mul(cells / float64(nn))
				c := [3]int{int(p.X), int(p.Y), int(p.Z)}
				// The lumps meet softly: a smooth minimum over the distances.
				var sum float64
				for a := -1; a <= 1; a++ {
					for b := -1; b <= 1; b++ {
						for e := -1; e <= 1; e++ {
							x, y, z := c[0]+a, c[1]+b, c[2]+e
							q := pt[(x+cells)%cells][(y+cells)%cells][(z+cells)%cells].add(V{float64(x), float64(y), float64(z)})
							d := q.sub(p)
							sum += math.Exp(-38 * d.dot(d))
						}
					}
				}
				f := -math.Log(sum+1e-9) / 38 // squared distance to the nearest
				domes.v[(k*nn+j)*nn+i] = float32(1 - 1.6*math.Min(f, 0.9))
				fade := func(t float64) float64 { return t * t * t * (t*(t*6-15) + 10) }
				u, v, w := p.X-float64(c[0]), p.Y-float64(c[1]), p.Z-float64(c[2])
				g := func(a, b, e int) float64 {
					return gr[(c[0]+a)%cells][(c[1]+b)%cells][(c[2]+e)%cells].dot(V{u - float64(a), v - float64(b), w - float64(e)})
				}
				l := func(b, e int) float64 { return mix(g(0, b, e), g(1, b, e), fade(u)) }
				soft.v[(k*nn+j)*nn+i] = float32(1.5 * mix(mix(l(0, 0), l(1, 0), fade(v)), mix(l(0, 1), l(1, 1), fade(v)), fade(w)))
			}
		}
	})
	// Mean 0, so that lumps move a surface neither in nor out.
	var m float64
	for _, x := range domes.v {
		m += float64(x)
	}
	m /= float64(len(domes.v))
	for i := range domes.v {
		domes.v[i] -= float32(m)
	}
}

// lumps gives the domes with lumps `size` metres wide; `turn` picks one of several positions of the pattern, so that no two sizes line up.
func lumps(p V, size float64, turn int) float64 {
	s := 1 / (size * cells)
	switch turn & 3 {
	case 0:
		return domes.at(p.X*s*0.8+p.Z*s*0.6+0.13, p.Y*s+0.37, p.Z*s*0.8-p.X*s*0.6+0.71)
	case 1:
		return domes.at(p.X*s*0.36+p.Y*s*0.48-p.Z*s*0.8+0.53, -p.X*s*0.8+p.Y*s*0.6+0.11, p.X*s*0.48+p.Y*s*0.64+p.Z*s*0.6+0.29)
	case 2:
		return domes.at(p.Z*s*0.28-p.X*s*0.96+0.83, p.Y*s*0.8+p.Z*s*0.576+p.X*s*0.168+0.61, p.Y*s*0.6-p.Z*s*0.768-p.X*s*0.224+0.05)
	}
	return domes.at(p.X*s*0.6-p.Y*s*0.8+0.42, p.X*s*0.8+p.Y*s*0.6+0.91, p.Z*s+0.77)
}
func plain(p V, size float64) float64 {
	s := 1 / (size * cells)
	return soft.at(p.X*s*0.8+p.Z*s*0.6+0.31, p.Y*s+0.17, p.Z*s*0.8-p.X*s*0.6+0.57)
}
