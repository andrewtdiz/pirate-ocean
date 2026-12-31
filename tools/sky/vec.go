package main

import "math"

// V is a place or a direction (Y up) or a colour.
type V struct{ X, Y, Z float64 }

func (a V) add(b V) V          { return V{a.X + b.X, a.Y + b.Y, a.Z + b.Z} }
func (a V) sub(b V) V          { return V{a.X - b.X, a.Y - b.Y, a.Z - b.Z} }
func (a V) mul(s float64) V    { return V{a.X * s, a.Y * s, a.Z * s} }
func (a V) times(b V) V        { return V{a.X * b.X, a.Y * b.Y, a.Z * b.Z} }
func (a V) dot(b V) float64    { return a.X*b.X + a.Y*b.Y + a.Z*b.Z }
func (a V) len() float64       { return math.Sqrt(a.dot(a)) }
func (a V) unit() V            { return a.mul(1 / a.len()) }
func mixV(a, b V, t float64) V { return a.mul(1 - t).add(b.mul(t)) }
func expV(a V) V               { return V{math.Exp(a.X), math.Exp(a.Y), math.Exp(a.Z)} }

func clamp(x, a, b float64) float64 { return math.Min(b, math.Max(a, x)) }
func mix(a, b, t float64) float64   { return a + (b-a)*t }
func smooth(a, b, x float64) float64 {
	t := clamp((x-a)/(b-a), 0, 1)
	return t * t * (3 - 2*t)
}

// Dice is a small generator of numbers that always throws the same ones for the same seed.
type Dice uint64

func (d *Dice) next() uint64 {
	*d += 0x9e3779b97f4a7c15
	z := uint64(*d)
	z = (z ^ (z >> 30)) * 0xbf58476d1ce4e5b9
	z = (z ^ (z >> 27)) * 0x94d049bb133111eb
	return z ^ (z >> 31)
}
func (d *Dice) f() float64              { return float64(d.next()>>11) / (1 << 53) }
func (d *Dice) in(a, b float64) float64 { return a + (b-a)*d.f() }
func (d *Dice) ball() V {
	for {
		v := V{d.in(-1, 1), d.in(-1, 1), d.in(-1, 1)}
		if l := v.dot(v); l < 1 && l > 0.001 {
			return v
		}
	}
}
