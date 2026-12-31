// Paints the two pictures of the sea. Run: cd tools/sea && go run . ../../assets/textures
//   ripples.png  512 x 512, tiles: the slopes of thousands of small ripples (r along x, g along z, 0.5 is flat) and how steep they are squared (b), so that seen from afar their roughness is known.
//   foam.png     1024 x 1024, tiles: the lace that foam leaves (r: evenly spread between 0 and 1, so that a threshold covers just that much), its fine bubbles (g), slow patches (b).
package main

import (
	"image"
	"image/color"
	"image/png"
	"math"
	"math/cmplx"
	"math/rand"
	"os"
	"sort"
)

func fft(a []complex128) {
	n := len(a)
	for i, j := 1, 0; i < n; i++ {
		bit := n >> 1
		for ; j&bit != 0; bit >>= 1 {
			j ^= bit
		}
		j ^= bit
		if i < j {
			a[i], a[j] = a[j], a[i]
		}
	}
	for l := 2; l <= n; l <<= 1 {
		w := cmplx.Rect(1, 2*math.Pi/float64(l))
		for i := 0; i < n; i += l {
			z := complex(1, 0)
			for k := 0; k < l/2; k++ {
				u, v := a[i+k], a[i+k+l/2]*z
				a[i+k], a[i+k+l/2] = u+v, u-v
				z *= w
			}
		}
	}
}
func fft2(a []complex128, n int) {
	for y := 0; y < n; y++ {
		fft(a[y*n : y*n+n])
	}
	c := make([]complex128, n)
	for x := 0; x < n; x++ {
		for y := 0; y < n; y++ {
			c[y] = a[y*n+x]
		}
		fft(c)
		for y := 0; y < n; y++ {
			a[y*n+x] = c[y]
		}
	}
}
func save(name string, n int, at func(i int) (float64, float64, float64)) {
	im := image.NewNRGBA(image.Rect(0, 0, n, n))
	b := func(v float64) uint8 { return uint8(math.Max(0, math.Min(255, v*255+0.5))) }
	for i := 0; i < n*n; i++ {
		r, g, q := at(i)
		im.Set(i%n, i/n, color.NRGBA{b(r), b(g), b(q), 255})
	}
	f, err := os.Create(name)
	if err != nil {
		panic(err)
	}
	defer f.Close()
	png.Encode(f, im)
}
func ripples(out string) {
	const N = 512
	r := rand.New(rand.NewSource(3))
	sx, sz := make([]complex128, N*N), make([]complex128, N*N)
	for y := 0; y < N; y++ {
		for x := 0; x < N; x++ {
			kx, ky := float64(x), float64(y)
			if x > N/2 {
				kx -= N
			}
			if y > N/2 {
				ky -= N
			}
			k := math.Hypot(kx, ky)
			if k < 2.5 || k > 110 {
				continue
			}
			// They run with the wind, more or less, and get lower the shorter they are.
			d := (kx*-0.70 + ky*-0.71) / k
			a := math.Pow(k, -1.9) * (0.30 + 0.70*d*d) * math.Exp(-k*k/(70*70))
			c := complex(r.NormFloat64()*a, r.NormFloat64()*a)
			sx[y*N+x] = c * complex(0, kx)
			sz[y*N+x] = c * complex(0, ky)
		}
	}
	fft2(sx, N)
	fft2(sz, N)
	s := 0.0
	for i := range sx {
		s += real(sx[i])*real(sx[i]) + real(sz[i])*real(sz[i])
	}
	g := 0.17 / math.Sqrt(s/float64(2*N*N)) // spread of one slope: 0.17 of the picture's range
	save(out, N, func(i int) (float64, float64, float64) {
		a, b := real(sx[i])*g, real(sz[i])*g
		return 0.5 + a, 0.5 + b, math.Min(1, (a*a+b*b)*4)
	})
}

type cells struct {
	n    int
	x, y []float64
}

func sow(n int, r *rand.Rand) cells {
	c := cells{n, make([]float64, n*n), make([]float64, n*n)}
	for i := range c.x {
		c.x[i], c.y[i] = r.Float64(), r.Float64()
	}
	return c
}
func (c cells) near(u, v float64) (float64, float64) {
	u, v = u*float64(c.n), v*float64(c.n)
	i0, j0 := int(math.Floor(u)), int(math.Floor(v))
	a, b := 9.0, 9.0
	for j := j0 - 1; j <= j0+1; j++ {
		for i := i0 - 1; i <= i0+1; i++ {
			k := ((j%c.n+c.n)%c.n)*c.n + (i%c.n+c.n)%c.n
			d := math.Hypot(float64(i)+c.x[k]-u, float64(j)+c.y[k]-v)
			if d < a {
				a, b = d, a
			} else if d < b {
				b = d
			}
		}
	}
	return a, b
}

type soft struct {
	n int
	v []float64
}

func cloud(n int, r *rand.Rand) soft {
	s := soft{n, make([]float64, n*n)}
	for i := range s.v {
		s.v[i] = r.Float64()
	}
	return s
}
func (s soft) at(u, v float64) float64 {
	u, v = u*float64(s.n), v*float64(s.n)
	i, j := int(math.Floor(u)), int(math.Floor(v))
	f, g := u-float64(i), v-float64(j)
	f, g = f*f*(3-2*f), g*g*(3-2*g)
	q := func(i, j int) float64 { return s.v[((j%s.n+s.n)%s.n)*s.n+(i%s.n+s.n)%s.n] }
	return (q(i, j)*(1-f)+q(i+1, j)*f)*(1-g) + (q(i, j+1)*(1-f)+q(i+1, j+1)*f)*g
}
func even(v []float64) []float64 {
	n := len(v)
	at := make([]int, n)
	for i := range at {
		at[i] = i
	}
	sort.Slice(at, func(a, b int) bool { return v[at[a]] < v[at[b]] })
	o := make([]float64, n)
	for r, i := range at {
		o[i] = float64(r) / float64(n-1)
	}
	return o
}
func foam(out string) {
	const N = 1024
	r := rand.New(rand.NewSource(11))
	c1, c2, c3, c4 := sow(7, r), sow(15, r), sow(34, r), sow(90, r)
	w1, w2, w3, w4 := cloud(5, r), cloud(5, r), cloud(13, r), cloud(13, r)
	w5, w6 := cloud(37, r), cloud(37, r)
	b1, b2, b3 := cloud(4, r), cloud(9, r), cloud(19, r)
	lace, tiny, slow := make([]float64, N*N), make([]float64, N*N), make([]float64, N*N)
	for i := range lace {
		u, v := float64(i%N)/N, float64(i/N)/N
		p := u + 0.090*(w1.at(u, v)-0.5) + 0.050*(w3.at(u, v)-0.5) + 0.014*(w5.at(u, v)-0.5)
		q := v + 0.090*(w2.at(u, v)-0.5) + 0.050*(w4.at(u, v)-0.5) + 0.014*(w6.at(u, v)-0.5)
		wall := func(c cells, thick float64) float64 { a, b := c.near(p, q); return math.Exp(-(b - a) / thick) }
		slow[i] = 0.55*b1.at(u, v) + 0.30*b2.at(u, v) + 0.15*b3.at(u, v)
		a, b := wall(c1, 0.16), wall(c2, 0.20)
		c, d := wall(c3, 0.26), wall(c4, 0.34)
		f, _ := c4.near(p, q)
		// Walls of large holes, in them smaller ones, all of it thicker in some places than in others.
		lace[i] = 1.00*a + 0.72*b*(0.4+0.6*a) + 0.34*c + 0.16*d + 1.15*(slow[i]-0.5) + 0.10*w5.at(v, u)
		tiny[i] = 0.55*d + 0.45*(1-math.Min(1, f*1.3))
	}
	lace, tiny, slow = even(lace), even(tiny), even(slow)
	save(out, N, func(i int) (float64, float64, float64) { return lace[i], tiny[i], slow[i] })
}
func main() {
	ripples(os.Args[1] + "/ripples.png")
	foam(os.Args[1] + "/foam.png")
}
