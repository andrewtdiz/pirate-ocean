package main

import (
	"math"
	"runtime"
	"sync"
	"sync/atomic"
)

// each runs f(0..n-1) on a part of the processor.
var hands = max(1, runtime.NumCPU()*2/3)

func each(n int, f func(int)) {
	var next atomic.Int64
	var w sync.WaitGroup
	for h := 0; h < hands; h++ {
		w.Add(1)
		go func() {
			defer w.Done()
			for {
				i := int(next.Add(1)) - 1
				if i >= n {
					return
				}
				f(i)
			}
		}()
	}
	w.Wait()
}

// Puff is one round part of a cloud, metres, from the middle of its base.
type Puff struct {
	c V
	r float64
}

// Form is the shape of a cloud: how deep inside it a place lies (metres, negative outside), on a grid; and its light on a coarser one.
type Form struct {
	puffs     []Puff
	lo        V
	n         [3]int
	cell      float64
	in        []float32
	high      float64 // top of it
	edge      float64 // how thin its edge is where it swells up, metres
	big       float64 // the largest lumps on it, metres
	lightLo   V
	m         [3]int
	lightCell float64
	tau       []float32 // thickness toward the sun
	fromSun   []float32 // light scattered many times: of the sun, of the sky above, of the sea and the haze below
	fromAbove []float32
	fromBelow []float32
	amp       float64
}

// Cloud stands somewhere, larger or smaller than its form. x, z in metres from the ship; base: height of its foot.
type Cloud struct {
	*Form
	at    V
	scale float64
	turn  int
}

var rounds = 48
var sigma = 0.110 // extinction in the middle of a cloud, per metre

// grow makes a form: a heap of towers over a common flat foot.
func grow(seed int, wide, high float64, towers int, lean float64) *Form {
	d := Dice(seed*7919 + 13)
	f := &Form{high: high}
	put := func(c V, r float64) { f.puffs = append(f.puffs, Puff{c, r}) }
	long := d.in(0.75, 1.3)
	turn := d.in(0, math.Pi)
	co, si := math.Cos(turn), math.Sin(turn)
	spot := func(rho, a float64) (float64, float64) {
		x, z := rho*math.Cos(a)*wide/2*long, rho*math.Sin(a)*wide/2/long
		return x*co - z*si, x*si + z*co
	}
	small := math.Max(45, math.Min(high, wide)*0.045)
	bud := func(c V, r float64) {
		n := 9
		for i := 0; i < n; i++ {
			w := d.ball().unit()
			if w.Y < -0.35 {
				w.Y = -w.Y
			}
			r2 := r * d.in(0.30, 0.58)
			c2 := c.add(w.mul(r * d.in(0.72, 0.95)))
			put(c2, r2)
			for j := 0; j < 6; j++ {
				v := w.add(d.ball().mul(1.1)).unit()
				if r3 := r2 * d.in(0.32, 0.55); r3 > small {
					put(c2.add(v.mul(r2*0.88)), r3)
				}
			}
		}
	}
	for i := 0; i < towers; i++ {
		rho := math.Sqrt((float64(i)+d.f()*0.6)/float64(towers)) * 0.80
		if i == 0 {
			rho = d.in(0, 0.25)
		}
		x, z := spot(rho, float64(i)*2.39996+d.in(-0.5, 0.5)+turn*3)
		h := high * (1 - 0.62*math.Pow(rho, 1.5)) * d.in(0.45, 1.0)
		if i == 0 {
			h = high
		}
		r := math.Min(wide*d.in(0.15, 0.25), h*0.62)
		y := r * 0.15
		for y < h-r*0.5 {
			t := y / h
			q := r * (1 - 0.42*t) * d.in(0.82, 1.18)
			if y+q > h*1.02 {
				q = math.Max(r*0.35, h-y)
			}
			c := V{x + lean*y, y, z + lean*0.25*y}
			put(c, q)
			bud(c, q)
			y += q * d.in(0.55, 0.85)
			x += d.in(-0.22, 0.22) * r
			z += d.in(-0.22, 0.22) * r
		}
	}
	// The common foot: low and wide.
	for i := 0; i < 10+towers*3; i++ {
		x, z := spot(math.Sqrt(d.f())*1.05, d.in(0, 7))
		r := math.Min(wide*d.in(0.07, 0.15), high*0.32)
		c := V{x, r * d.in(-0.1, 0.35), z}
		put(c, r)
		if d.f() < 0.5 {
			bud(c, r)
		}
	}
	f.big = clamp(math.Min(wide, high)*0.26, 90, 900)
	f.amp = 0.48*f.big + 20
	f.edge = clamp(f.big*0.03, 7, 13)
	return f
}

// fill works out the grid of a form, cells of `cell` metres.
func (f *Form) fill(cell float64) {
	lo, hi := V{1e9, 0, 1e9}, V{-1e9, 0, -1e9}
	for _, p := range f.puffs {
		lo = V{math.Min(lo.X, p.c.X-p.r), 0, math.Min(lo.Z, p.c.Z-p.r)}
		hi = V{math.Max(hi.X, p.c.X+p.r), math.Max(hi.Y, p.c.Y+p.r), math.Max(hi.Z, p.c.Z+p.r)}
	}
	f.high = hi.Y
	pad := f.amp*0.8 + cell
	lo, hi = V{lo.X - pad, -60, lo.Z - pad}, V{hi.X + pad, hi.Y + pad, hi.Z + pad}
	f.lo, f.cell = lo, cell
	s := hi.sub(lo).mul(1 / cell)
	f.n = [3]int{int(s.X) + 2, int(s.Y) + 2, int(s.Z) + 2}
	nx, ny, nz := f.n[0], f.n[1], f.n[2]
	f.in = make([]float32, nx*ny*nz)
	for i := range f.in {
		f.in[i] = -1e6
	}
	near := pad + 2*cell
	for _, p := range f.puffs {
		r := p.r + near
		k := 0.30*p.r + 10
		x0, x1 := max(0, int((p.c.X-r-lo.X)/cell)), min(nx-1, int((p.c.X+r-lo.X)/cell)+1)
		y0, y1 := max(0, int((p.c.Y-r-lo.Y)/cell)), min(ny-1, int((p.c.Y+r-lo.Y)/cell)+1)
		z0, z1 := max(0, int((p.c.Z-r-lo.Z)/cell)), min(nz-1, int((p.c.Z+r-lo.Z)/cell)+1)
		for z := z0; z <= z1; z++ {
			for y := y0; y <= y1; y++ {
				o := (z*ny + y) * nx
				for x := x0; x <= x1; x++ {
					q := V{lo.X + float64(x)*cell, lo.Y + float64(y)*cell, lo.Z + float64(z)*cell}.sub(p.c)
					s := p.r - q.len()
					w := float64(f.in[o+x])
					h := math.Max(k-math.Abs(s-w), 0) / k
					f.in[o+x] = float32(math.Max(s, w) + h*h*k*0.25)
				}
			}
		}
	}
	for i, v := range f.in {
		if v < float32(-near) {
			f.in[i] = float32(-near)
		}
	}
}

func grid(v []float32, n [3]int, x, y, z float64) float64 {
	x, y, z = clamp(x, 0, float64(n[0])-1.001), clamp(y, 0, float64(n[1])-1.001), clamp(z, 0, float64(n[2])-1.001)
	i, j, k := int(x), int(y), int(z)
	x, y, z = x-float64(i), y-float64(j), z-float64(k)
	o := (k*n[1]+j)*n[0] + i
	a, b := o+n[0], o+n[0]*n[1]
	c := b + n[0]
	p := float64(v[o]) + (float64(v[o+1])-float64(v[o]))*x
	q := float64(v[a]) + (float64(v[a+1])-float64(v[a]))*x
	r := float64(v[b]) + (float64(v[b+1])-float64(v[b]))*x
	s := float64(v[c]) + (float64(v[c+1])-float64(v[c]))*x
	p += (q - p) * y
	r += (s - r) * y
	return p + (r-p)*z
}

// deep: metres inside the plain form; far outside of the grid the distance counts too.
func (f *Form) deep(p V) float64 {
	q := p.sub(f.lo).mul(1 / f.cell)
	c := V{clamp(q.X, 0, float64(f.n[0]-1)), clamp(q.Y, 0, float64(f.n[1]-1)), clamp(q.Z, 0, float64(f.n[2]-1))}
	s := grid(f.in, f.n, c.X, c.Y, c.Z)
	if c != q {
		s -= q.sub(c).len() * f.cell
	}
	return s
}

// dense: extinction per metre at a place in the form's own space. fine: the smallest lumps that matter there (metres); wide: how far one may go without meeting anything, where it is 0; crease: -1 in the folds, 1 on the lumps.
func (f *Form) dense(p V, fine float64, turn int) (rho, free, crease float64) {
	s := f.deep(p)
	if s < -f.amp {
		return 0, math.Max(5, -s-f.amp*0.75), 0
	}
	s -= math.Max(0, -s-0.30*f.amp) // no crumbs that float beside the cloud
	h := p.Y
	if h < -40 {
		return 0, -20 - h, 0
	}
	// The air drags the lumps about a little.
	size, a := f.big, 0.38
	left := f.amp
	w := V{plain(p, f.big*1.3), plain(V{p.Z, p.X, p.Y}, f.big*1.3), plain(V{p.Y, p.Z, p.X}, f.big*1.3)}
	q := p.add(w.mul(f.big * 0.35))
	// Toward the foot the lumps are flatter and frayed.
	up := smooth(0, 0.35*f.high, h)
	for i := 0; i < 8 && size > fine; i++ {
		l := lumps(q, size, i+turn)
		g := a * size * mix(0.55, 1, up)
		s += g * l
		crease += l * math.Pow(0.62, float64(i))
		left -= a * size * 0.5
		if s < -math.Max(0, left)-shred*f.edge/12 {
			return 0, math.Max(5, (-s-left-shred*f.edge/12)*0.6), 0
		}
		size *= 0.47
		a = math.Min(0.40, a*1.02)
	}
	foot := h + 50*plain(p, 1300) + 42*plain(p, 420) + 24*plain(q, 130) + 14*lumps(q, 70, turn)
	// Some parts are just swelling up and have sharp edges, others dissolve already.
	old := smooth(-0.15, 0.55, plain(V{p.X + 900, p.Y * 1.4, p.Z}, f.big*2.6)) * mix(1, 0.55, up)
	soft := mix(f.edge, f.edge*4, math.Max(old, 0.55*(1-up)))
	s = math.Min(s, foot*0.7)
	if s <= -shred*f.edge/12 {
		return 0, math.Max(5, -s-shred*f.edge/12), 0
	}
	t := clamp(s/soft, 0, 1)
	rho = sigma * t * t * (3 - 2*t) * mix(0.55, 1, smooth(0, 220, h))
	// Shreds of thin mist hang about the dissolving parts.
	if old > 0.1 && t < 1 {
		m := smooth(0.0, 0.7, plain(q, f.edge*13)+0.6*plain(V{q.Y, q.Z, q.X}, f.edge*6)+0.35*plain(V{q.Z, q.X, q.Y}, f.edge*2.8))
		rho += 0.007 * m * old * clamp(1+s/(shred*f.edge/12), 0, 1)
	}
	if rho <= 0 {
		return 0, 5, 0
	}
	return rho, 0, crease / 2
}

const shred = 60 // metres: how far the shreds reach, for a large cloud

// coarse is `dense` for shadows from afar.
func (f *Form) coarse(p V) (float64, float64) {
	s := f.deep(p)
	if s < -f.amp*0.6 {
		return 0, -s - f.amp*0.3
	}
	if p.Y < 0 {
		return 0, 1 - p.Y
	}
	s += 0.30 * f.big * lumps(p, f.big, 0)
	return sigma * clamp(s/60, 0, 1), 0
}

// thick: coarse thickness of this form from a place toward a direction, metres of its own space.
func (f *Form) thick(p, d V, most, scale float64) float64 {
	t, sum := 0.0, 0.0
	hi := f.lo.add(V{float64(f.n[0]), float64(f.n[1]), float64(f.n[2])}.mul(f.cell))
	step := math.Max(f.cell*0.9, 40)
	for t < most {
		q := p.add(d.mul(t))
		if q.Y > hi.Y && d.Y >= 0 || (q.X > hi.X && d.X >= 0) || (q.X < f.lo.X && d.X <= 0) || (q.Z > hi.Z && d.Z >= 0) || (q.Z < f.lo.Z && d.Z <= 0) || q.Y < -40 && d.Y <= 0 {
			break
		}
		r, free := f.coarse(q)
		if r == 0 {
			t += math.Max(step*0.5, free)
			continue
		}
		sum += r * step
		if sum*scale > 60 {
			break
		}
		t += step
	}
	return sum * scale
}

// light fills the coarse grid: shadows, then light scattered many times, until it no longer changes.
func (f *Form) light(cell float64, scale float64, others func(p V) float64) {
	f.lightCell = cell
	f.lightLo = f.lo
	for i := 0; i < 3; i++ {
		f.m[i] = int(float64(f.n[i]-1)*f.cell/cell) + 2
	}
	nx, ny, nz := f.m[0], f.m[1], f.m[2]
	n := nx * ny * nz
	f.tau = make([]float32, n)
	rho := make([]float32, n)
	each(nz, func(k int) {
		for j := 0; j < ny; j++ {
			for i := 0; i < nx; i++ {
				p := f.lightLo.add(V{float64(i), float64(j), float64(k)}.mul(cell))
				o := (k*ny+j)*nx + i
				if s := f.deep(p); s < -2.5*cell-f.amp {
					continue
				}
				t := f.thick(p, sun, 1e5, scale)
				if others != nil {
					t += others(p)
				}
				f.tau[o] = float32(t)
				var r float64
				for q := 0; q < 8; q++ {
					a, _ := f.coarse(p.add(V{float64(q&1) - 0.5, float64(q>>1&1) - 0.5, float64(q>>2) - 0.5}.mul(cell * 0.5)))
					r += a / 8
				}
				rho[o] = float32(r * scale * 0.15) // isotropic medium with the same effect: 1 - g
			}
		}
	})
	// 14 directions; the same number of steps along each, light picked up on the way, and what comes in from outside.
	type way struct {
		o    [3]int
		len  float64
		y, w float64
	}
	var ways []way
	for a := -1; a <= 1; a++ {
		for b := -1; b <= 1; b++ {
			for c := -1; c <= 1; c++ {
				k := a*a + b*b + c*c
				if k == 1 {
					ways = append(ways, way{[3]int{a, b, c}, 1, float64(b), 1.0 / 15})
				} else if k == 3 {
					ways = append(ways, way{[3]int{a, b, c}, math.Sqrt(3), float64(b) / math.Sqrt(3), 3.0 / 40})
				}
			}
		}
	}
	f.fromSun, f.fromAbove, f.fromBelow = make([]float32, n), make([]float32, n), make([]float32, n)
	first := make([]float32, n)
	for i := range first {
		first[i] = float32(math.Exp(-0.15*float64(f.tau[i])) / (4 * math.Pi))
	}
	for it := 0; it < rounds; it++ {
		each(nz, func(k int) {
			for j := 0; j < ny; j++ {
				for i := 0; i < nx; i++ {
					o := (k*ny+j)*nx + i
					if f.deepCell(i, j, k) {
						continue
					}
					var a, b, c float64
					for w := range ways {
						v := &ways[w]
						x, y, z, q := i, j, k, o
						t := 1.0
						var s0, s1, s2 float64
						dq := (v.o[2]*ny+v.o[1])*nx + v.o[0]
						l := v.len * cell
						prev := float64(rho[o])
						for e := 0; e < 6 && t > 0.03; e++ {
							x, y, z = x+v.o[0], y+v.o[1], z+v.o[2]
							if x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz {
								break
							}
							q += dq
							r := float64(rho[q])
							od := (prev + r) / 2 * l
							prev = r
							if od > 0 {
								g := t * (1 - math.Exp(-od))
								s0 += g * (float64(f.fromSun[q]) + float64(first[q]))
								s1 += g * float64(f.fromAbove[q])
								s2 += g * float64(f.fromBelow[q])
								t -= g
							}
						}
						// The rest of the way is taken as open, or as more of the same where it is deep inside.
						up := smooth(-0.25, 0.25, v.y)
						a += v.w * s0
						b += v.w * (s1 + t*up)
						c += v.w * (s2 + t*(1-up))
					}
					f.fromSun[o], f.fromAbove[o], f.fromBelow[o] = float32(a), float32(b), float32(c)
				}
			}
		})
	}
}
func (f *Form) deepCell(i, j, k int) bool {
	return f.deep(f.lightLo.add(V{float64(i), float64(j), float64(k)}.mul(f.lightCell))) < -2*f.lightCell-f.amp
}
