package main

import "math"

// The clear air: Rayleigh, haze (Mie) and ozone, single scattering worked out in full and all further scattering after Hillaire 2020.
// Kilometres. Light in units of the sun's irradiance outside the air; `K` makes the scene's units of it.
const (
	ground = 6360.0
	top    = 6460.0
)

var (
	rayleigh = V{5.802e-3, 13.558e-3, 33.1e-3}
	mieS     = V{0.0132, 0.0160, 0.0197} // haze at the surface, per km: a clear trade-wind day
	mieA     = V{0.0012, 0.0014, 0.0018}
	mieH     = 1.15
	ozone    = V{0.650e-3, 1.881e-3, 0.085e-3}
	seaTint  = V{0.030, 0.055, 0.075}
	sun      = V{-0.72, 0.36, -0.50}.unit()
	K        = 1.0
)

// (The light scattered more than once is taken larger than worked out: it stands for the haze that lies over a warm sea, and makes the horizon pale.)
func medium(h float64) (r, m, ext V) {
	r = rayleigh.mul(math.Exp(-h / 8))
	d := math.Exp(-h / mieH)
	m = mieS.mul(d)
	o := math.Max(0, 1-math.Abs(h-25)/15)
	ext = r.add(m).add(mieA.mul(d)).add(ozone.mul(o))
	return
}

// Phases. The haze has a narrow peak round the sun and a wide lobe.
func hg(c, g float64) float64 {
	d := 1 + g*g - 2*g*c
	return (1 - g*g) / (4 * math.Pi * d * math.Sqrt(d))
}
func phaseR(c float64) float64 { return 3 / (16 * math.Pi) * (1 + c*c) }
func phaseM(c float64) float64 { return 0.90*hg(c, 0.70) + 0.10*hg(c, 0.93) }

// Distance from height h (km) in a direction with sine mu to the end of the air, or to the ground.
func reach(h, mu float64) (float64, bool) {
	r := ground + h
	b := r * mu
	if mu < 0 {
		if d := b*b - r*r + ground*ground; d >= 0 {
			return math.Max(0, -b-math.Sqrt(d)), true
		}
	}
	return -b + math.Sqrt(b*b-r*r+top*top), false
}
func rise(h, mu, t float64) float64 {
	r := ground + h
	return math.Sqrt(r*r+t*t+2*r*mu*t) - ground
}

const tn, tm = 128, 256

var sunT [tn][tm]V // how much sunlight arrives at a height, for a sine of the sun's height

func sunAt(h, mu float64) V {
	x := math.Sqrt(clamp(h/100, 0, 1)) * (tn - 1)
	y := clamp((mu+0.2)/1.2, 0, 1) * (tm - 1)
	i, j := int(math.Min(x, tn-2)), int(math.Min(y, tm-2))
	fx, fy := x-float64(i), y-float64(j)
	return mixV(mixV(sunT[i][j], sunT[i+1][j], fx), mixV(sunT[i][j+1], sunT[i+1][j+1], fx), fy)
}

const mn = 32

var many [mn][mn]V

func manyAt(h, mu float64) V {
	x := math.Sqrt(clamp(h/100, 0, 1)) * (mn - 1)
	y := clamp((mu+0.2)/1.2, 0, 1) * (mn - 1)
	i, j := int(math.Min(x, mn-2)), int(math.Min(y, mn-2))
	fx, fy := x-float64(i), y-float64(j)
	return mixV(mixV(many[i][j], many[i+1][j], fx), mixV(many[i][j+1], many[i+1][j+1], fx), fy)
}
func prepareAir() {
	for i := range sunT {
		h := math.Pow(float64(i)/(tn-1), 2) * 100
		for j := range sunT[i] {
			mu := float64(j)/(tm-1)*1.2 - 0.2
			l, hit := reach(h, mu)
			if hit {
				continue
			}
			var s V
			const n = 200
			for k := 0; k < n; k++ {
				a, b := math.Pow(float64(k)/n, 2)*l, math.Pow(float64(k+1)/n, 2)*l
				_, _, e := medium(rise(h, mu, (a+b)/2))
				s = s.add(e.mul(b - a))
			}
			sunT[i][j] = expV(s.mul(-1))
		}
	}
	each(mn*mn, func(q int) {
		i, j := q/mn, q%mn
		h := math.Max(0.001, math.Pow(float64(i)/(mn-1), 2)*100)
		mu := float64(j)/(mn-1)*1.2 - 0.2
		s := V{math.Sqrt(1 - mu*mu), mu, 0}
		var L, F V
		const dirs = 128
		for d := 0; d < dirs; d++ {
			y := 1 - 2*(float64(d)+0.5)/dirs
			a := float64(d) * 2.399963
			w := V{math.Sqrt(1-y*y) * math.Cos(a), y, math.Sqrt(1-y*y) * math.Sin(a)}
			l, hit := reach(h, w.Y)
			T := V{1, 1, 1}
			const n = 30
			for k := 0; k < n; k++ {
				t0, t1 := math.Pow(float64(k)/n, 1.5)*l, math.Pow(float64(k+1)/n, 1.5)*l
				t := (t0 + t1) / 2
				hh := rise(h, w.Y, t)
				r, m, e := medium(hh)
				up := (V{0, ground + h, 0}).add(w.mul(t)).unit()
				st := expV(e.mul(t0 - t1))
				f := V{(1 - st.X) / e.X, (1 - st.Y) / e.Y, (1 - st.Z) / e.Z}
				all := r.add(m)
				F = F.add(T.times(all).times(f))
				L = L.add(T.times(all).times(f).times(sunAt(hh, up.dot(s))).mul(1 / (4 * math.Pi)))
				T = T.times(st)
			}
			if hit {
				L = L.add(T.times(seaTint).times(sunAt(0, mu)).mul(math.Max(0, mu) / math.Pi))
			}
		}
		L, F = L.mul(1.0/dirs), F.mul(1.0/dirs)
		many[i][j] = V{L.X / (1 - F.X), L.Y / (1 - F.Y), L.Z / (1 - F.Z)}
	})
}

// Glow is light added by the air along a way: `Even` with its phase in it, `Haze` still without that of the haze; `T`: what comes through.
type Glow struct{ Even, Haze, T V }

func (g Glow) light(c float64) V { return g.Even.add(g.Haze.mul(phaseM(c))) }

const eye = 0.008

// along integrates over the air from the eye; `to` are rising distances (km) at which the state is noted.
func along(d V, to []float64) []Glow {
	out := make([]Glow, len(to))
	g := Glow{T: V{1, 1, 1}}
	pr := phaseR(d.dot(sun))
	t0 := 0.0
	end, _ := reach(eye, math.Max(d.Y, -0.0016))
	for i, t1 := range to {
		t1 = math.Min(t1, end)
		n := 1 + int(6*math.Log(1+(t1-t0)))
		if len(to) == 1 {
			n = 90
		}
		a0 := t0
		for k := 1; k <= n; k++ {
			b := t0 + (t1-t0)*float64(k)/float64(n)
			if len(to) == 1 {
				b = t0 + (t1-t0)*math.Pow(float64(k)/float64(n), 2)
			}
			t, dt := (a0+b)/2, b-a0
			a0 = b
			if dt <= 0 {
				continue
			}
			h := rise(eye, d.Y, t)
			r, m, e := medium(math.Max(0, h))
			up := (V{0, ground + eye, 0}).add(d.mul(t)).unit()
			st := expV(e.mul(-dt))
			f := V{(1 - st.X) / e.X, (1 - st.Y) / e.Y, (1 - st.Z) / e.Z}
			s, ms := sunAt(h, up.dot(sun)), manyAt(h, up.dot(sun))
			g.Even = g.Even.add(g.T.times(f).times(r.times(s).mul(pr).add(r.add(m).times(ms).times(V{1.6, 1.6, 1.6}.add(V{1.25, 0.65, 0.25}.mul(math.Exp(-h / 1.3)))))))
			g.Haze = g.Haze.add(g.T.times(f).times(m).times(s))
			g.T = g.T.times(st)
		}
		t0 = math.Max(t0, t1)
		out[i] = g
	}
	return out
}

// The clear sky and the air in front of the clouds, in tables: angle from the sun's azimuth, height, distance.
const an, en, dn = 64, 96, 48

var clearT [an + 1][en + 1]Glow
var airT [an + 1][en + 1][dn + 1]Glow

func elOf(j float64) float64  { return math.Pow(j/en, 2) * math.Pi / 2 }
func farOf(k float64) float64 { return math.Pow(k/dn, 2) * 160 }
func prepareTables() {
	far := make([]float64, dn+1)
	for k := range far {
		far[k] = farOf(float64(k))
	}
	sa := math.Atan2(sun.Z, sun.X)
	each((an+1)*(en+1), func(q int) {
		i, j := q/(en+1), q%(en+1)
		a, e := sa+float64(i)/an*math.Pi, elOf(float64(j))
		d := V{math.Cos(e) * math.Cos(a), math.Sin(e), math.Cos(e) * math.Sin(a)}
		clearT[i][j] = along(d, []float64{1e9})[0]
		copy(airT[i][j][:], along(d, far))
	})
	K = 2.45 * math.Pi / sunAt(0, sun.Y).X
}
func mixG(a, b Glow, t float64) Glow {
	return Glow{mixV(a.Even, b.Even, t), mixV(a.Haze, b.Haze, t), mixV(a.T, b.T, t)}
}

// Air is one direction's place in the tables.
type Air struct {
	i, j   int
	fi, fj float64
	c      float64
	pm     float64
}

func airOf(d V) Air {
	c := (d.X*sun.X + d.Z*sun.Z) / math.Max(1e-9, math.Hypot(d.X, d.Z)*math.Hypot(sun.X, sun.Z))
	x := math.Acos(clamp(c, -1, 1)) / math.Pi * an
	y := math.Sqrt(math.Asin(clamp(d.Y, 0, 1))/(math.Pi/2)) * en
	i, j := int(math.Min(x, an-1)), int(math.Min(y, en-1))
	return Air{i, j, x - float64(i), y - float64(j), d.dot(sun), phaseM(d.dot(sun))}
}
func (a *Air) clear() V {
	g := mixG(mixG(clearT[a.i][a.j], clearT[a.i+1][a.j], a.fi), mixG(clearT[a.i][a.j+1], clearT[a.i+1][a.j+1], a.fi), a.fj)
	return g.Even.add(g.Haze.mul(a.pm)).mul(K)
}

// upTo gives the light of the air before something `km` away and what comes through it.
func (a *Air) upTo(km float64) (V, V) {
	z := math.Sqrt(clamp(km/160, 0, 1)) * dn
	k := int(math.Min(z, dn-1))
	f := z - float64(k)
	at := func(i, j int) Glow { return mixG(airT[i][j][k], airT[i][j][k+1], f) }
	g := mixG(mixG(at(a.i, a.j), at(a.i+1, a.j), a.fi), mixG(at(a.i, a.j+1), at(a.i+1, a.j+1), a.fi), a.fj)
	return g.Even.add(g.Haze.mul(a.pm)).mul(K), g.T
}
