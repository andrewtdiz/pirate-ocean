// Paints the picture of torn water for the spray. Run: cd src/spray/torn && go run . ../../../assets/textures/spray.png
//   spray.png  1024 x 1024, four pieces of thrown water, their heads up.
//     r: how thick the water is there. A threshold that rises from 0 to 1 tears the piece: first a closed sheet, then a net, then threads and single drops.
//     g: its relief, for the light. b: a soft puff of mist.
package main

import (
	"image"
	"image/color"
	"image/png"
	"math"
	"math/rand"
	"os"
	"sync"
)

const N, T = 1024, 512

func clamp(v float64) float64 { return math.Max(0, math.Min(1, v)) }
func smooth(a, b, v float64) float64 {
	k := clamp((v - a) / (b - a))
	return k * k * (3 - 2*k)
}

type field struct{ p [512]int }

func newField(r *rand.Rand) *field {
	f := &field{}
	q := r.Perm(256)
	for i := range f.p {
		f.p[i] = q[i&255]
	}
	return f
}
func (f *field) hash(x, y int) int { return f.p[(f.p[x&255]+y)&255] }

// Perlin's noise, about -0.7 to 0.7.
func (f *field) noise(x, y float64) float64 {
	xi, yi := math.Floor(x), math.Floor(y)
	u, v := x-xi, y-yi
	g := func(i, j int) float64 {
		a := float64(f.hash(int(xi)+i, int(yi)+j)) * 2 * math.Pi / 256
		return math.Cos(a)*(u-float64(i)) + math.Sin(a)*(v-float64(j))
	}
	e := func(t float64) float64 { return t * t * t * (t*(t*6-15) + 10) }
	a, b := e(u), e(v)
	return (g(0, 0)*(1-a)+g(1, 0)*a)*(1-b) + (g(0, 1)*(1-a)+g(1, 1)*a)*b
}
func (f *field) fbm(x, y float64, n int) float64 {
	s, a := 0.0, 1.0
	for i := 0; i < n; i++ {
		s += a * f.noise(x, y)
		x, y, a = x*2.03+17.3, y*2.03-9.1, a*0.5
	}
	return s
}

// Thin bright lines where the noise passes through nothing.
func (f *field) ridge(x, y float64, n int) float64 {
	s, a, w := 0.0, 1.0, 0.0
	for i := 0; i < n; i++ {
		k := 1 - math.Min(1, math.Abs(f.noise(x, y))*2.6)
		s += a * k * k
		w += a
		x, y, a = x*2.1+5.7, y*2.1+3.3, a*0.55
	}
	return s / w
}

// How far the two nearest of scattered points lie apart: 0 on the walls between their cells.
func (f *field) wall(x, y float64) float64 {
	xi, yi := int(math.Floor(x)), int(math.Floor(y))
	a, b := 9.0, 9.0
	for j := -1; j <= 1; j++ {
		for i := -1; i <= 1; i++ {
			h, k := f.hash(xi+i, yi+j), f.hash(xi+i+57, yi+j+113)
			d := math.Hypot(float64(xi+i)+float64(h)/256-x, float64(yi+j)+float64(k)/256-y)
			if d < a {
				a, b = d, a
			} else if d < b {
				b = d
			}
		}
	}
	return b - a
}

func main() {
	im := image.NewNRGBA(image.Rect(0, 0, N, N))
	var wait sync.WaitGroup
	for tile := 0; tile < 4; tile++ {
		wait.Add(1)
		go func(tile int) {
			defer wait.Done()
			r := rand.New(rand.NewSource(int64(31 + tile*7)))
			f := newField(r)
			type drop struct{ x, y, r, l, v float64 }
			drops := []drop{}
			// Drops that have come loose: most of them near the piece and before its head, many small, few large.
			for len(drops) < 520 {
				d := drop{r.NormFloat64() * 0.34, 0.10 + r.NormFloat64()*0.42, 0.0035 + 0.017*math.Pow(r.Float64(), 4), 1 + 1.6*r.Float64(), 0.35 + 0.65*r.Float64()}
				if math.Hypot(d.x, d.y)+d.r*4 < 0.94 {
					drops = append(drops, d)
				}
			}
			for py := 0; py < T; py++ {
				for px := 0; px < T; px++ {
					x, y := (float64(px)+0.5)/T*2-1, 1-(float64(py)+0.5)/T*2
					wx, wy := f.fbm(x*1.7+3, y*1.3+8, 4)*0.34, f.fbm(x*1.7-21, y*1.3+31, 4)*0.34
					X, Y := x+wx, y+wy
					// The piece: ragged, its head torn into fingers.
					fingers := f.noise(X*5.5+40, y*0.6) * 0.95 * smooth(-0.6, 0.8, math.Abs(y+0.1))
					rr := math.Hypot(x*1.30, y*0.98) + f.fbm(x*3.1+11, y*1.5-5, 5)*0.46 - fingers
					body := 1 - smooth(0.10, 0.84, rr)
					net := 1 - smooth(0.0, 0.30, f.wall(X*5.6+9, Y*2.3+4))
					fine := 1 - smooth(0.0, 0.34, f.wall(X*14+31, Y*6.0+77))
					thread := f.ridge(X*6.5+70, Y*1.3+13, 3)
					thick := body * (0.30 + 0.34*net*net + 0.30*thread + 0.18*fine)
					thick = thick * (1 + 0.5*f.fbm(x*3+90, y*2.2+60, 3))
					for _, d := range drops {
						k := 1 - math.Hypot((x-d.x)/d.r, (y-d.y)/(d.r*d.l))/1.6
						if k > 0 {
							thick = math.Max(thick, d.v*smooth(0, 0.7, k))
						}
					}
					rim := 1 - smooth(0.90, 0.985, math.Max(math.Abs(x), math.Abs(y)))
					relief := 0.5 + 0.62*f.fbm(X*3.4+7, Y*1.9+19, 3) + 0.20*(net-0.35) + 0.07*(fine-0.4)
					puff := (1 - smooth(0.0, 0.92, math.Hypot(x, y)+f.fbm(x*1.6+51, y*1.6+23, 5)*0.38)) * (0.72 + 0.7*f.fbm(x*2.3-13, y*2.3+41, 5))
					b := func(v float64) uint8 { return uint8(clamp(v)*255 + 0.5) }
					im.SetNRGBA(tile%2*T+px, tile/2*T+py, color.NRGBA{b(thick * rim), b(relief), b(puff * rim), 255})
				}
			}
		}(tile)
	}
	wait.Wait()
	o, err := os.Create(os.Args[1])
	if err != nil {
		panic(err)
	}
	defer o.Close()
	png.Encode(o, im)
}
