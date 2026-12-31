package main

import (
	"flag"
	"fmt"
	"image"
	"image/color"
	"image/png"
	"math"
	"os"
	"strings"
	"time"
)

// go run . view -o OUT.png -w 960 -h 540 -at az,el,fov[;az,el,fov...]   pictures as the engine shows them
// go run . bake -w 4096 -s 8 -detail 0.9                              the sky's textures and numbers; takes about five minutes
func neutral(c V) V {
	c = c.mul(1.05)
	const start, des = 0.8 - 0.04, 0.15
	x := math.Min(c.X, math.Min(c.Y, c.Z))
	o := 0.04
	if x < 0.08 {
		o = x - 6.25*x*x
	}
	c = V{c.X - o, c.Y - o, c.Z - o}
	peak := math.Max(c.X, math.Max(c.Y, c.Z))
	if peak < start {
		return c
	}
	e := 1 - start
	np := 1 - e*e/(peak+e-start)
	c = c.mul(np / peak)
	g := 1 - 1/(des*(peak-np)+1)
	return mixV(c, V{np, np, np}, g)
}
func srgb(x float64) uint8 {
	x = clamp(x, 0, 1)
	if x < 0.0031308 {
		x *= 12.92
	} else {
		x = 1.055*math.Pow(x, 1/2.4) - 0.055
	}
	return uint8(x*255 + 0.5)
}
func save(name string, m image.Image) {
	// Under another name first: somebody may be reading the old picture just now.
	f, e := os.Create(name + ".new")
	if e != nil {
		panic(e)
	}
	if e := png.Encode(f, m); e != nil {
		panic(e)
	}
	f.Close()
	if e := os.Rename(name+".new", name); e != nil {
		panic(e)
	}
}

func view(name string, w, h int, az, el, fov float64, samples int) {
	a, e := az*math.Pi/180, el*math.Pi/180
	f := V{math.Sin(a) * math.Cos(e), math.Sin(e), -math.Cos(a) * math.Cos(e)}
	r := V{math.Cos(a), 0, math.Sin(a)}
	u := V{-math.Sin(a) * math.Sin(e), math.Cos(e), math.Cos(a) * math.Sin(e)}
	k := math.Tan(fov * math.Pi / 360)
	m := image.NewRGBA(image.Rect(0, 0, w, h))
	px := 2 * k / float64(h)
	each(h, func(y int) {
		for x := 0; x < w; x++ {
			d := hash3(x, y, 0, 1)
			var c V
			for s := 0; s < samples; s++ {
				i := (2*(float64(x)+d.f())/float64(w) - 1) * k * float64(w) / float64(h)
				j := (1 - 2*(float64(y)+d.f())/float64(h)) * k
				v := f.add(r.mul(i)).add(u.mul(j)).unit()
				if v.Y < -0.002 { // a plain dark sea, to see the horizon
					l := look(V{v.X, -v.Y, v.Z}, px, &d)
					fr := 0.02 + 0.98*math.Pow(1+v.Y, 5)
					c = c.add(l.mul(fr).add(V{0.006, 0.03, 0.045}.mul(1 - fr)))
					continue
				}
				l := look(v, px, &d)
				if v.dot(sun) > 0.999989 {
					l = l.add(V{60, 50, 38})
				}
				c = c.add(l)
			}
			c = neutral(c.mul(1 / float64(samples)))
			m.SetRGBA(x, y, color.RGBA{srgb(c.X), srgb(c.Y), srgb(c.Z), 255})
		}
	})
	save(name, m)
}

func main() {
	out := flag.String("o", "view.png", "")
	w := flag.Int("w", 960, "")
	h := flag.Int("h", 540, "")
	at := flag.String("at", "0,12,40", "")
	samples := flag.Int("s", 1, "")
	detail := flag.Float64("detail", 0.6, "")
	bare := flag.Bool("bare", false, "")
	flag.IntVar(&field, "field", field, "")
	flag.Float64Var(&bright, "bright", bright, "")
	flag.Float64Var(&foldy, "fold", foldy, "")
	flag.Float64Var(&veilMore, "veil", veilMore, "")
	flag.Float64Var(&sigma, "sigma", sigma, "")
	flag.IntVar(&hands, "hands", hands, "")
	what := os.Args[1]
	flag.CommandLine.Parse(os.Args[2:])
	t := time.Now()
	prepareAir()
	prepareTables()
	prepareNoise()
	light()
	fmt.Println("air", time.Since(t), "above", skyAbove, "below", seaBelow, "sun", sunAt(0, sun.Y).mul(K/math.Pi))
	if what == "seeds" {
		catalog(*out, *w, *h, *at)
		return
	}
	if !*bare {
		populate(*detail)
	}
	fmt.Println("clouds", len(clouds), time.Since(t))
	if what == "bake" {
		bake(*w, *samples, "../../assets/textures", "../../src/sky")
	}
	if what == "view" {
		for i, q := range strings.Split(*at, ";") {
			var az, el, fov float64
			fmt.Sscanf(q, "%g,%g,%g", &az, &el, &fov)
			name := *out
			if i > 0 {
				name = strings.TrimSuffix(name, ".png") + fmt.Sprint(i) + ".png"
			}
			view(name, *w, *h, az, el, fov, *samples)
			fmt.Println(name, time.Since(t))
		}
	}
}

// light: mean light from above and from below, for the clouds.
func light() {
	var a, h V
	const n = 4000
	for i := 0; i < n; i++ {
		y := (float64(i) + 0.5) / n
		p := float64(i) * 2.399963
		r := math.Sqrt(1 - y*y)
		air := airOf(V{r * math.Cos(p), y, r * math.Sin(p)})
		a = a.add(air.clear().mul(1.0 / n))
		air = airOf(V{math.Cos(p), 0.003, math.Sin(p)})
		h = h.add(air.clear().mul(1.0 / n))
	}
	// A part of the sky is clouds, a part of what is below is haze, the rest the dark sea with the sky in it.
	skyAbove = a.mul(0.75).add(V{0.95, 0.90, 0.84}.mul(0.08))
	seaBelow = h.mul(0.22).add(a.mul(0.10)).add(V{0.02, 0.05, 0.07})
}

// catalog: forms of several seeds, one below the other, to choose from. -at "az,km,wide,high,towers,seed,count"
func catalog(out string, w, h int, at string) {
	var az, km, wide, high float64
	var towers, seed, count int
	fmt.Sscanf(at, "%g,%g,%g,%g,%d,%d,%d", &az, &km, &wide, &high, &towers, &seed, &count)
	field = 0
	for i := 0; i < count; i++ {
		clouds = nil
		bins = [around][]*Cloud{}
		heroes = []Hero{{az, km, wide, high, towers, seed + i, 0.12}}
		populate(0.6)
		s := wide * 1.5 / 1000 / km * 180 / math.Pi
		view(strings.TrimSuffix(out, ".png")+fmt.Sprint(seed+i)+".png", w, h, az, (foot+high*0.45)/km/1000*180/math.Pi, s*float64(h)/float64(w), 2)
	}
}
