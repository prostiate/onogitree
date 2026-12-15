//go:build !linux && !darwin && !windows

package system

func readProcessRSSMB() float64 {
	return 0
}
