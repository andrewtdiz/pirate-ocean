package main

import "math"

var skyAbove, seaBelow V // what lights the clouds from above and from below: mean radiance

// bright: how much of the sun the clouds get. Less than in truth, as a photographer would hold back the light, or they would be white all over. foldy: how much darker their folds are.
var bright, foldy = 0.80, 1.3

// warm: the late light on the clouds, a little more golden than worked out.
var warm = V{1.11, 1.00, 0.83}

// cool: what has wandered long through a cloud is mixed with the light of the sky around it.
var cool = V{0.70, 0.95, 1.42}

const earth = 6.36e6 * 7 / 6 // metres, with the bending of light

type span struct {
	c      *Cloud
	t0, t1 float64
}

// look follows one direction. px: the width of a picture point in radians.
func look(d V, px float64, dice *Dice) V {
	return film(follow(d, px, dice))
}

// film: very bright light has less colour, as on film: white rims, not orange ones.
func film(c V) V {
	l := 0.25*c.X + 0.65*c.Y + 0.10*c.Z
	return mixV(c, V{1.03, 1.0, 0.94}.mul(l), 0.92*smooth(0.75, 2.0, l))
}

func follow(d V, px float64, dice *Dice) V {
	if d.Y < 0.0004 {
		h := math.Hypot(d.X, d.Z)
		d = V{d.X / h, 0.0004, d.Z / h}.unit()
	}
	air := airOf(d)
	back := air.clear()
	back = veil(d, &air, back, px)
	flat := math.Hypot(d.X, d.Z)
	if flat < 1e-4 {
		return back
	}
	dx, dz, up := d.X/flat, d.Z/flat, d.Y/flat
	b := int(math.Atan2(dx, -dz)/(2*math.Pi)*around+around) % around
	var list [64]span
	n := 0
	for _, c := range bins[b] {
		s := c.size()
		m := c.at.X*dx + c.at.Z*dz
		off := c.at.X*dz - c.at.Z*dx
		w := s*s - off*off
		if w <= 0 {
			continue
		}
		w = math.Sqrt(w)
		t0, t1 := math.Max(300, m-w), m+w
		if t1 < t0 {
			continue
		}
		// Heights over its whole width.
		lo, hi := t0*up+t0*t0/(2*earth), t1*up+t1*t1/(2*earth)
		if lo > c.at.Y+(c.high+c.amp)*c.scale || hi < c.at.Y-60 {
			continue
		}
		if n < len(list) {
			// only where the way is between its foot and its top
			list[n] = span{c, t0, t1}
			n++
		}
	}
	if n == 0 {
		return back
	}
	for i := 1; i < n; i++ {
		for j := i; j > 0 && list[j].t0 < list[j-1].t0; j-- {
			list[j], list[j-1] = list[j-1], list[j]
		}
	}
	var out V
	T := 1.0
	t := list[0].t0
	cosine := air.c
	p0 := 0.82*hg(cosine, 0.86) + 0.08*hg(cosine, 0.97) + 0.10*hg(cosine, -0.15)
	p1 := hg(cosine, 0.55)
	iso := 1 / (4 * math.Pi)
	var haze, through V
	at := -1e9
	per := 1 / flat // metres of way for a metre over the ground
	first := true
	for steps := 0; steps < 1400 && T > 0.012; steps++ {
		var rho, crease float64
		var in *Cloud
		var lp V
		free := 1e9
		alive := false
		fine := math.Max(13, px*t*1.7)
		h := eye*1000 + t*up + t*t/(2*earth)
		if h > 9000 {
			break
		}
		for i := 0; i < n; i++ {
			s := &list[i]
			if t >= s.t1 {
				continue
			}
			alive = true
			if t < s.t0 {
				free = math.Min(free, s.t0-t)
				break
			}
			c := s.c
			p := V{dx*t - c.at.X, h - c.at.Y, dz*t - c.at.Z}.mul(1 / c.scale)
			if p.Y > c.high+c.amp && up >= 0 {
				s.t1 = t
				continue
			}
			r, f, cr := c.dense(p, fine/c.scale, c.turn)
			if r > 0 {
				if r > rho {
					in, lp, crease = c, p, cr
				}
				rho += r
				free = 0
			} else {
				free = math.Min(free, math.Max(f*c.scale*flat, fine*0.6))
			}
		}
		if !alive {
			break
		}
		if rho == 0 {
			t += math.Max(free, 3) * dice.in(0.6, 1) // never the same steps twice, or rings show
			first = true
			continue
		}
		ds := clamp(0.40/rho, 5, 60)
		ds = math.Max(ds, px*t*1.1)
		if first { // begin at a random part of a step, so that no layers show
			ds *= dice.in(0.3, 1)
			first = false
		}
		// Toward the sun: near by with all its detail, farther by the grid.
		var tau float64
		q := 0.0
		for i, l := range [5]float64{12, 22, 40, 70, 120} {
			m := q + l*dice.in(0.3, 0.7)
			r, _, _ := in.dense(lp.add(sun.mul(m/in.scale)), math.Max(fine, l*0.7)/in.scale, in.turn)
			tau += r * l
			q += l
			if i == 3 && tau > 25 {
				break
			}
		}
		g := lp.add(sun.mul(q / in.scale)).sub(in.lightLo).mul(1 / in.lightCell)
		tau += grid(in.tau, in.m, g.X, g.Y, g.Z)
		g = lp.sub(in.lightLo).mul(1 / in.lightCell)
		j := grid(in.fromSun, in.m, g.X, g.Y, g.Z)
		a := grid(in.fromAbove, in.m, g.X, g.Y, g.Z)
		u := grid(in.fromBelow, in.m, g.X, g.Y, g.Z)
		fold := clamp(1+foldy*crease, 0.35, 1.5)
		e := sunAt(h/1000, sun.Y+t/earth*(dx*sun.X+dz*sun.Z)).mul(K * bright).times(warm)
		s := e.mul(p0*math.Exp(-tau) + 0.45*p1*math.Exp(-0.45*tau) + 0.75*iso*math.Exp(-0.15*tau)).add(e.times(mixV(V{1, 1, 1}, cool, smooth(1, 22, tau))).mul(j * fold))
		s = s.add(skyAbove.mul(a * fold)).add(seaBelow.mul(u * fold))
		// The brightest places are held back, so that a cloud with the sun full on it keeps its shape.
		s = s.mul(1 / (1 + 0.36*(0.3*s.X+0.6*s.Y+0.1*s.Z)))
		w := 1 - math.Exp(-rho*ds*per)
		if math.Abs(t-at) > 0.02*t {
			haze, through = air.upTo(t * per / 1000)
			at = t
		}
		out = out.add(s.times(through).add(haze).mul(T * w))
		T *= 1 - w
		t += ds
	}
	if T <= 0.012 {
		return out.mul(1 / (1 - T))
	}
	return out.add(back.mul(T))
}

// veil: the thin ice clouds, far above all others: fine threads that the wind has combed.
func veil(d V, air *Air, back V, px float64) V {
	const high = 9000.0
	r := earth + high
	b := earth * d.Y
	t := -b + math.Sqrt(b*b+r*r-earth*earth)
	if t > 130000 {
		return back
	}
	p := V{d.X * t, 0, d.Z * t}
	a := -0.45 // the wind up there, turned a little from the one below
	u, w := p.X*math.Cos(a)+p.Z*math.Sin(a), p.Z*math.Cos(a)-p.X*math.Sin(a)
	patch := plain(V{u * 0.55, 100, w}, 21000) + 0.5*plain(V{u * 0.6, 7000, w}, 9000) + veilMore
	if patch < -0.1 {
		return back
	}
	w += 4200*plain(V{u, 3000, w}, 26000) + 900*plain(V{u, 500, w}, 7000)
	// The threads bend away where they fall out of the wind.
	f, k := 0.0, 0.0
	size := 2600.0
	for i := 0; i < 7 && size > px*t*1.5; i++ {
		n := plain(V{u / 11, float64(i)*977 + 0.12*u/11, w + 0.30*size*plain(V{u / 4, 40, w}, size*2.2)}, size)
		g := math.Pow(0.72, float64(i))
		f += g * n
		k += g
		size *= 0.52
	}
	f = clamp(0.42+1.5*f/k, 0, 1)
	tau := 0.50 * f * f * smooth(-0.1, 0.75, patch) * math.Min(2.2, 1/math.Max(0.2, d.Y)*0.55)
	if tau < 1e-4 {
		return back
	}
	e := sunAt(high/1000, sun.Y).mul(K * bright).times(V{0.88, 0.97, 1.08})
	l := e.mul(0.135 + 0.35*hg(air.c, 0.78)).add(skyAbove.mul(0.5))
	h, through := air.upTo(t / 1000)
	return mixV(back, l.times(through).add(h), 1-math.Exp(-tau))
}

var veilMore = -0.10
