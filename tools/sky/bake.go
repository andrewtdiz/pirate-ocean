package main

import (
	"fmt"
	"image"
	"image/color"
	"math"
	"os"
	"strings"
	"time"
)

// The sky as seen from the ship, laid flat: the point overhead in the middle, the horizon a circle of radius RIM. No seam, no pinch, and the same sharpness to all sides (stereographic).
const rimShare = 0.996 // the horizon's circle as a part of half the picture

// pack: 0 to about 120 into 0 to 1, fine steps in the dark, so that 8 bits hold the bright rims too. The shader's `t * t / (1 - t * t)` undoes it.
func pack(c float64) float64 { return math.Sqrt(c / (1 + c)) }

func bake(size, samples int, tex, src string) {
	t := time.Now()
	half := float64(size) / 2
	rim := half * rimShare
	pic := make([][3]float32, size*size)
	each(size, func(y int) {
		for x := 0; x < size; x++ {
			q := hash3(x, y, 1, 3)
			var c V
			// Outside of the horizon's circle: its colour goes on a little, for the filter.
			n := samples
			for s := 0; s < n; s++ {
				a, b := float64(x)+q.f()-half, float64(y)+q.f()-half
				r2 := (a*a + b*b) / (rim * rim)
				if r2 > 1.03 {
					if r2 > 1.1 {
						break
					}
				}
				d := V{2 * a / rim, 1 - r2, 2 * b / rim}.mul(1 / (1 + r2))
				if d.Y < 0.0005 {
					h := math.Hypot(d.X, d.Z)
					d = V{d.X / h, 0.0005, d.Z / h}
				}
				c = c.add(look(d, (1+d.Y)/rim, &q))
			}
			c = c.mul(1 / float64(n))
			pic[y*size+x] = [3]float32{float32(c.X), float32(c.Y), float32(c.Z)}
		}
	})
	fmt.Println("painted", time.Since(t))
	m := image.NewNRGBA(image.Rect(0, 0, size, size))
	each(size, func(y int) {
		for x := 0; x < size; x++ {
			q := hash3(x, y, 2, 9)
			c := pic[y*size+x]
			e := func(v float32) uint8 {
				return uint8(clamp(math.Floor(pack(math.Max(0, float64(v)))*255+q.f()), 0, 254))
			}
			m.SetNRGBA(x, size-1-y, color.NRGBA{e(c[0]), e(c[1]), e(c[2]), 255}) // the shader's v counts from below
		}
	})
	save(tex+"/sky.png", m)
	fmt.Println("saved", time.Since(t))

	// A coarse list of directions with their light, of the whole sphere: the sky, and below it the sea with the sky in it.
	at := func(d V) V {
		r := rim / math.Max(1+d.Y, math.Hypot(d.X, d.Z))
		x, y := int(half+d.X*r), int(half+d.Z*r)
		var c V
		n := 0.0
		for j := -4; j <= 4; j += 2 {
			for i := -4; i <= 4; i += 2 {
				p := pic[min(size-1, max(0, y+j))*size+min(size-1, max(0, x+i))]
				if p[2] > 0 {
					c = c.add(V{float64(p[0]), float64(p[1]), float64(p[2])})
					n++
				}
			}
		}
		return c.mul(1 / math.Max(1, n))
	}
	const N = 40000
	dirs, val := make([]V, N), make([]V, N)
	var zen, up V
	for i := range dirs {
		y := 1 - 2*(float64(i)+0.5)/N
		p := float64(i) * 2.39996322973
		r := math.Sqrt(1 - y*y)
		d := V{r * math.Cos(p), y, r * math.Sin(p)}
		dirs[i] = d
		if y >= 0 {
			val[i] = at(d)
			up = up.add(val[i].mul(2.0 / N))
			if y > 0.98 {
				zen = zen.add(val[i].mul(1 / (0.01 * N)))
			}
			continue
		}
		// Waves tilt the mirror: look a little higher.
		f := 0.02 + 0.98*math.Pow(1+y*0.85-0.12, 5)
		m := V{d.X, -d.Y + 0.15, d.Z}.unit()
		deep := V{0.012, 0.055, 0.075}
		far := math.Exp(y * 60) // the last bit below the horizon is haze
		s := at(m).mul(f).add(deep.mul(1 - f))
		val[i] = mixV(s, at(V{d.X, 0, d.Z}.unit()), far)
	}
	// Blurred for rough mirrors.
	const sw, sh = 128, 64
	soft := make([]V, sw*sh)
	each(sw*sh, func(q int) {
		e := ((float64(q/sw)+0.5)/sh - 0.5) * math.Pi
		a := (float64(q%sw) + 0.5) / sw * 2 * math.Pi
		d := V{math.Cos(e) * math.Cos(a), math.Sin(e), math.Cos(e) * math.Sin(a)}
		var c V
		var w float64
		for i, o := range dirs {
			k := d.dot(o)
			if k < 0.3 {
				continue
			}
			g := math.Exp((k - 1) * 22)
			c, w = c.add(val[i].mul(g)), w+g
		}
		soft[q] = c.mul(1 / w)
	})
	// 16 bits in two halves: the upper half of the picture (v above 0.5) the coarse steps, the lower one the fine ones.
	const most = 8.0
	m = image.NewNRGBA(image.Rect(0, 0, sw, sh*2))
	for q, c := range soft {
		x, y := q%sw, q/sw
		e := func(v float64) (uint8, uint8) {
			i := int(clamp(v/most, 0, 1)*65535 + 0.5)
			return uint8(i >> 8), uint8(i & 255)
		}
		r, r1 := e(c.X)
		g, g1 := e(c.Y)
		b, b1 := e(c.Z)
		m.SetNRGBA(x, sh-1-y, color.NRGBA{r, g, b, 255})
		m.SetNRGBA(x, 2*sh-1-y, color.NRGBA{r1, g1, b1, 255})
	}
	save(tex+"/sky-soft.png", m)

	// Light on a white surface: nine numbers for each colour (spherical harmonics), already weighed with the cosine.
	var co [9]V
	base := func(d V) [9]float64 {
		return [9]float64{0.282095, 0.488603 * d.Y, 0.488603 * d.Z, 0.488603 * d.X, 1.092548 * d.X * d.Y, 1.092548 * d.Y * d.Z, 0.315392 * (3*d.Z*d.Z - 1), 1.092548 * d.X * d.Z, 0.546274 * (d.X*d.X - d.Y*d.Y)}
	}
	for i, d := range dirs {
		for k, b := range base(d) {
			co[k] = co[k].add(val[i].mul(b * 4 * math.Pi / N))
		}
	}
	for k := range co {
		w := 1.0
		if k > 3 {
			w = 0.25
		} else if k > 0 {
			w = 2.0 / 3
		}
		co[k] = co[k].mul(w)
	}
	amb := func(d V) V {
		var c V
		for k, b := range base(d) {
			c = c.add(co[k].mul(b))
		}
		return c
	}
	// The horizon: a fit in the cosine of the angle from the sun's side.
	const deg = 7
	var A [deg][deg]float64
	var B [deg]V
	var rimMean V
	for i := 0; i < 720; i++ {
		a := (float64(i) + 0.5) / 720 * 2 * math.Pi
		d := V{math.Cos(a), 0.0005, math.Sin(a)}.unit()
		air := airOf(d)
		c := film(air.clear())
		rimMean = rimMean.add(c.mul(1.0 / 720))
		x := (d.X*sun.X + d.Z*sun.Z) / math.Hypot(sun.X, sun.Z)
		var p [deg]float64
		p[0] = 1
		for k := 1; k < deg; k++ {
			p[k] = p[k-1] * x
		}
		for k := range p {
			for l := range p {
				A[k][l] += p[k] * p[l]
			}
			B[k] = B[k].add(c.mul(p[k]))
		}
	}
	for k := 0; k < deg; k++ {
		A[k][k] += 1e-9
		for l := k + 1; l < deg; l++ {
			f := A[l][k] / A[k][k]
			for n := k; n < deg; n++ {
				A[l][n] -= f * A[k][n]
			}
			B[l] = B[l].sub(B[k].mul(f))
		}
	}
	for k := deg - 1; k >= 0; k-- {
		for l := k + 1; l < deg; l++ {
			B[k] = B[k].sub(B[l].mul(A[k][l]))
		}
		B[k] = B[k].mul(1 / A[k][k])
	}
	var s strings.Builder
	v := func(c V) string { return fmt.Sprintf("vec3(%.5f, %.5f, %.5f)", c.X, c.Y, c.Z) }
	s.WriteString("/** Written by tools/sky (go run . bake) together with assets/textures/sky.png and sky-soft.png: numbers taken from the same sky. Do not edit by hand. */\n")
	s.WriteString("export const LIGHT = `\n/** Light on a white surface from the sky and from the sea below it, by its normal. */\nvec3 skyAmbient(vec3 n) {\n    return max(vec3(0.0), " + v(co[0].mul(0.282095)) + "\n")
	n := []string{"", "n.y", "n.z", "n.x", "n.x * n.y", "n.y * n.z", "(3.0 * n.z * n.z - 1.0)", "n.x * n.z", "(n.x * n.x - n.y * n.y)"}
	w := []float64{0, 0.488603, 0.488603, 0.488603, 1.092548, 1.092548, 0.315392, 1.092548, 0.546274}
	for k := 1; k < 9; k++ {
		s.WriteString("        + " + v(co[k].mul(w[k])) + " * " + n[k] + "\n")
	}
	s.WriteString("    );\n}\n/** The colour of the air at the horizon in this direction: what a far piece of sea fades into. */\nvec3 skyRim(vec3 dir) {\n    float c = dot(dir.xz, SUN.xz) / max(1e-5, length(dir.xz) * length(SUN.xz));\n    return " + v(B[0]))
	for k := 1; k < deg; k++ {
		s.WriteString(" + c * (" + v(B[k]))
	}
	s.WriteString(strings.Repeat(")", deg-1) + ";\n}\n`;\n")
	if e := os.WriteFile(src+"/light.ts", []byte(s.String()), 0o644); e != nil {
		panic(e)
	}
	fmt.Println("zenith", zen, "mean above", up, "rim mean", rimMean)
	for _, q := range []struct {
		n string
		d V
	}{{"up", V{0, 1, 0}}, {"down", V{0, -1, 0}}, {"+Z", V{0, 0, 1}}, {"-Z", V{0, 0, -1}}, {"+X", V{1, 0, 0}}, {"-X", V{-1, 0, 0}}} {
		fmt.Println("ambient", q.n, amb(q.d))
	}
	fmt.Println("done", time.Since(t))
}
