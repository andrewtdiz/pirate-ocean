package main

import (
	"math"
	"sort"
)

// The clouds over this sea: a few that are placed by hand, and the field of all others out to where the haze takes them.
const foot = 650.0 // metres: the common height of their feet

var clouds []*Cloud
var field = 5200 // tries for the field

// bins: which clouds may stand in a direction (half degrees all round), near ones first.
const around = 720

var bins [around][]*Cloud

func toward(az, km float64) V {
	a := az * math.Pi / 180
	return V{math.Sin(a) * km * 1000, 0, -math.Cos(a) * km * 1000}
}
func (c *Cloud) size() float64 {
	f := c.Form
	w := math.Max(math.Max(-f.lo.X, f.lo.X+float64(f.n[0])*f.cell), math.Max(-f.lo.Z, f.lo.Z+float64(f.n[2])*f.cell))
	return w * c.scale * 1.25
}

type Hero struct {
	az, km, wide, high float64
	towers, seed       int
	lean               float64
}

// Angles from -Z toward +X. The sun stands at -55, 22 high: nothing may cover it.
var heroes = []Hero{
	{8, 17, 5600, 3900, 7, 38, 0.12},
	{-42, 21, 6400, 3700, 8, 30, 0.12},
	{-12, 35, 7000, 2900, 7, 39, 0.10},
	{-21, 17, 2300, 950, 3, 14, 0.15},
	{49, 13, 3900, 2900, 5, 43, 0.14},
	{27, 32, 6800, 2900, 7, 36, 0.12},
	{-82, 19, 6400, 3700, 7, 34, 0.10},
	{-110, 14, 4600, 3300, 6, 17, 0.10},
	{92, 16, 6400, 4200, 7, 34, 0.12},
	{115, 24, 7000, 4200, 7, 30, 0.10},
	{70, 27, 6500, 4400, 7, 41, 0.12},
	{150, 17, 5600, 3700, 6, 39, 0.10},
	{-150, 20, 6000, 3600, 6, 38, 0.10},
	{15, 6.8, 1700, 640, 3, 23, 0.15},
	{-38, 9.5, 2100, 900, 4, 24, 0.15},
	{72, 4.2, 1300, 560, 3, 25, 0.15},
	{-120, 4.4, 1500, 600, 3, 26, 0.15},
	{-172, 3.8, 1500, 700, 3, 27, 0.15},
	{130, 3.4, 1200, 480, 3, 28, 0.15},
}

func populate(detail float64) {
	d := Dice(4242)
	for _, h := range heroes {
		f := grow(h.seed, h.wide, h.high, h.towers, h.lean)
		clouds = append(clouds, &Cloud{f, toward(h.az, h.km).add(V{0, foot + d.in(-20, 30), 0}), 1, h.seed})
	}
	var small, mid, large []*Form
	for i := 0; i < 12; i++ {
		small = append(small, grow(100+i, d.in(700, 1300), d.in(280, 560), 2+i%3, 0.15))
		mid = append(mid, grow(200+i, d.in(1600, 2800), d.in(800, 1600), 3+i%4, 0.14))
		if i < 7 {
			large = append(large, grow(300+i, d.in(4200, 6500), d.in(2400, 3900), 5+i%4, 0.11))
		}
	}
	forms := append(append(append([]*Form{}, small...), mid...), large...)
	each(len(forms), func(i int) { forms[i].fill(clamp(forms[i].high*0.022, 16, 60) / detail) })
	each(len(heroes), func(i int) {
		c := clouds[i]
		c.fill(clamp(math.Hypot(c.at.X, c.at.Z)*0.0024, 12, 50) / detail)
	})
	// The field. Streets along the wind (+X), with more in some places than in others.
	for i := 0; i < field; i++ {
		r := math.Sqrt(d.f()) * 115
		az := d.f() * 360
		p := toward(az, r)
		n := plain(V{p.X * 0.45, 0, p.Z}, 9000) + 0.6*plain(V{p.X * 0.6, 900, p.Z}, 3800)
		k, s := d.f(), d.in(0.75, 1.25)
		if d.f() > smooth(-0.35, 0.75, n) || r < 5 {
			continue
		}
		var f *Form
		switch {
		case k < 0.05 && r > 30:
			f = large[int(d.next()%uint64(len(large)))]
		case k < 0.30 && r > 9:
			f = mid[int(d.next()%uint64(len(mid)))]
		case r < 60:
			f = small[int(d.next()%uint64(len(small)))]
		default:
			continue
		}
		c := &Cloud{f, p.add(V{0, foot + d.in(-40, 60), 0}), s, i}
		// Room for those placed by hand, and for the sun.
		free := true
		for _, h := range clouds[:len(heroes)] {
			if math.Hypot(h.at.X-p.X, h.at.Z-p.Z) < h.size()*0.62+c.size()*0.5 {
				free = false
			}
		}
		away := math.Abs(az - (360 - 55.2))
		if away < 9+c.size()/r/1000*30 && (foot+f.high*s)/r/1000 > 0.27 {
			free = false
		}
		// Between -16 and 24 the sky stays blue: only low banks.
		if (math.Abs(az-344) < 16 || math.Abs(az-25) < 8) && (foot+f.high*s)/r/1000 > 0.105 {
			free = false
		}
		if free {
			clouds = append(clouds, c)
		}
	}
	// Light: the field's forms each for itself, those placed by hand with the shadows of their neighbours.
	for _, f := range forms {
		f.light(clamp(f.high/26, 22, 100)/detail, 1, nil)
	}
	for _, c := range clouds[:len(heroes)] {
		var near []*Cloud
		flat := V{sun.X, 0, sun.Z}.unit()
		for _, o := range clouds {
			if o == c {
				continue
			}
			q := o.at.sub(c.at)
			q.Y = 0
			a := q.dot(flat)
			if a > -c.size() && a < c.high/sun.Y+o.size() && q.sub(flat.mul(a)).len() < c.size()+o.size() {
				near = append(near, o)
			}
		}
		c.light(clamp(c.high/30, 22, 110)/detail, 1, func(p V) float64 {
			var t float64
			for _, o := range near {
				t += o.thick(p.add(c.at).sub(o.at).mul(1/o.scale), sun, 1e5, o.scale)
			}
			return t
		})
	}
	sort.Slice(clouds, func(i, j int) bool {
		return clouds[i].at.X*clouds[i].at.X+clouds[i].at.Z*clouds[i].at.Z < clouds[j].at.X*clouds[j].at.X+clouds[j].at.Z*clouds[j].at.Z
	})
	for _, c := range clouds {
		r, s := math.Hypot(c.at.X, c.at.Z), c.size()
		mid := math.Atan2(c.at.X, -c.at.Z) / (2 * math.Pi) * around
		half := around / 2
		if s < r {
			half = int(math.Asin(s/r)/(2*math.Pi)*around) + 2
		}
		for k := -half; k < half; k++ {
			b := ((int(math.Floor(mid))+k)%around + around) % around
			bins[b] = append(bins[b], c)
		}
	}
}
