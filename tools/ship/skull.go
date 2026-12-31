// Draws the ship's emblem: a skull over two crossed cutlasses. White on black, 2048 x 2048.
// go run tools/ship/skull.go assets/textures/ship/skull.png
package main

import (
	"image"
	"image/color"
	"image/png"
	"math"
	"os"
	"sync"
)

const N = 2048

func clamp(x, a, b float64) float64 { return math.Max(a, math.Min(b, x)) }
func smin(a, b, k float64) float64 {
	h := clamp(0.5+0.5*(b-a)/k, 0, 1)
	return b + (a-b)*h - k*h*(1-h)
}
func ellipse(x, y, rx, ry float64) float64 {
	k0 := math.Hypot(x/rx, y/ry)
	k1 := math.Hypot(x/(rx*rx), y/(ry*ry))
	if k1 < 1e-9 {
		return -math.Min(rx, ry)
	}
	return k0 * (k0 - 1) / k1
}
func box(x, y, w, h, r float64) float64 {
	dx, dy := math.Abs(x)-w+r, math.Abs(y)-h+r
	return math.Hypot(math.Max(dx, 0), math.Max(dy, 0)) + math.Min(math.Max(dx, dy), 0) - r
}
func capsule(x, y, ax, ay, bx, by, ra, rb float64) float64 {
	px, py, dx, dy := x-ax, y-ay, bx-ax, by-ay
	t := clamp((px*dx+py*dy)/(dx*dx+dy*dy), 0, 1)
	return math.Hypot(px-dx*t, py-dy*t) - (ra + (rb-ra)*t)
}
func turn(x, y, a float64) (float64, float64) {
	c, s := math.Cos(a), math.Sin(a)
	return x*c + y*s, -x*s + y*c
}

// The skull's outline without its holes.
func head(x, y float64) float64 {
	ax := math.Abs(x)
	d := ellipse(x, y-0.30, 0.435, 0.385)
	d = smin(d, ellipse(ax-0.17, y-0.16, 0.255, 0.27), 0.06)
	d = smin(d, ellipse(ax-0.285, y+0.045, 0.130, 0.095), 0.07)
	d = smin(d, box(x, y+0.175, 0.205, 0.145, 0.05), 0.07)
	return d
}
func jaw(x, y float64) float64 {
	ax := math.Abs(x)
	d := capsule(ax, y, 0.315, -0.14, 0.255, -0.36, 0.040, 0.056)
	d = smin(d, capsule(ax, y, 0.255, -0.36, 0.105, -0.475, 0.056, 0.066), 0.03)
	d = smin(d, capsule(ax, y, 0.105, -0.475, 0.0, -0.485, 0.066, 0.070), 0.03)
	d = smin(d, box(x, y+0.415, 0.150, 0.055, 0.03), 0.02)
	return d
}

// Ink of the skull: below 0 where there is any.
func skull(x, y float64) float64 {
	ax := math.Abs(x)
	d := head(x, y)
	ex, ey := turn(ax-0.178, y-0.075, -0.22)
	eye := ellipse(ex, ey, 0.128, 0.112)
	brow := -(y - 0.165 - 0.24*(ax-0.17)) // the frown cuts the top of the eyes
	eye = math.Max(eye, -brow-0.0)
	d = math.Max(d, -eye)
	// Nose: two drops leaning together.
	nx, ny := turn(ax-0.034, y+0.075, 0.32)
	d = math.Max(d, -ellipse(nx, ny, 0.030, 0.068))
	// Teeth of the upper jaw.
	for i := -3; i <= 3; i++ {
		tx := float64(i) * 0.056
		d = math.Max(d, -capsule(x, y, tx, -0.345, tx*0.97, -0.235, 0.0085, 0.004))
	}
	// Hollows of the cheeks and temples, a crack over the brow.
	d = math.Max(d, -capsule(ax, y, 0.225, -0.135, 0.262, -0.225, 0.020, 0.030))
	d = math.Max(d, -capsule(ax, y, 0.385, 0.10, 0.402, 0.20, 0.010, 0.022))
	crack := [][2]float64{{0.13, 0.70}, {0.105, 0.60}, {0.15, 0.535}, {0.118, 0.46}, {0.14, 0.40}}
	for i := 0; i+1 < len(crack); i++ {
		w := 0.013 * (1 - float64(i)/4.2)
		d = math.Max(d, -capsule(x, y, crack[i][0], crack[i][1], crack[i+1][0], crack[i+1][1], w, w*0.8))
	}
	// Lower jaw, a little open, with its teeth.
	j := jaw(x, y)
	j = math.Max(j, -(head(x, y) - 0.022))
	for i := -2; i <= 2; i++ {
		tx := float64(i) * 0.056
		j = math.Max(j, -capsule(x, y, tx, -0.350, tx, -0.418, 0.0075, 0.004))
	}
	return math.Min(d, j)
}

// A cutlass along x: hilt at the left, a broad curved blade with its point at the right.
func cutlass(x, y float64) float64 {
	c := 0.20*x*x - 0.05
	t := clamp((x+0.52)/1.52, 0, 1)
	up := 0.036 - 0.004*t
	lo := 0.040 + 0.040*math.Pow(t, 1.4)
	if t > 0.80 { // clipped point
		q := (t - 0.80) / 0.20
		up *= 1 - q*q*1.2
		lo *= math.Sqrt(math.Max(0, 1-q*q))
		up -= 0.075 * q * q * q
	}
	blade := math.Max(y-c-up, c-lo-y)
	blade = math.Max(blade, math.Max(-0.52-x, x-1.0))
	// Groove along the back.
	g := math.Max(math.Abs(y-c-0.010)-0.0065, math.Max(-0.44-x, x-0.55))
	blade = math.Max(blade, -g)
	cy := 0.20*0.55*0.55 - 0.05
	guard := math.Abs(ellipse(x+0.665, y-cy+0.055, 0.135, 0.105)) - 0.020
	guard = math.Max(guard, y-cy-0.02)
	d := math.Min(blade, guard)
	d = math.Min(d, capsule(x, y, -0.535, cy-0.115, -0.535, cy+0.085, 0.024, 0.030))
	grip := capsule(x, y, -0.55, cy+0.004, -0.79, cy+0.030, 0.034, 0.040)
	for i := 0; i < 5; i++ {
		gx := -0.59 - 0.043*float64(i)
		grip = math.Max(grip, -capsule(x, y, gx, cy-0.06, gx-0.02, cy+0.09, 0.0065, 0.0065))
	}
	d = math.Min(d, grip)
	return math.Min(d, math.Hypot(x+0.835, y-cy-0.034)-0.050)
}

func ink(x, y float64) float64 {
	s := skull(x, y)
	out := math.Min(head(x, y), jaw(x, y))
	inside := box(x, y+0.27, 0.16, 0.12, 0.02)
	out = math.Min(out, inside)
	a := 0.60
	x1, y1 := turn(x*1.0, y+0.17, a)
	x2, y2 := turn(-x*1.0, y+0.17, a)
	c1, c2 := cutlass(x1/1.22, y1/1.22)*1.22, cutlass(x2/1.22, y2/1.22)*1.22
	c2 = math.Max(c2, -(c1 - 0.022))
	b := math.Max(math.Min(c1, c2), -(out - 0.040))
	return math.Min(s, b)
}
func main() {
	im := image.NewGray(image.Rect(0, 0, N, N))
	var wg sync.WaitGroup
	for part := 0; part < 8; part++ {
		wg.Add(1)
		go func(part int) {
			defer wg.Done()
			for j := part; j < N; j += 8 {
				for i := 0; i < N; i++ {
					x := (float64(i)+0.5)/N*2 - 1
					y := 1 - (float64(j)+0.5)/N*2
					v := clamp(0.5-ink(x*1.12, y*1.12+0.0)*N/2*0.8, 0, 1)
					im.SetGray(i, j, color.Gray{Y: uint8(v*255 + 0.5)})
				}
			}
		}(part)
	}
	wg.Wait()
	f, err := os.Create(os.Args[1])
	if err != nil {
		panic(err)
	}
	defer f.Close()
	if err := png.Encode(f, im); err != nil {
		panic(err)
	}
}
