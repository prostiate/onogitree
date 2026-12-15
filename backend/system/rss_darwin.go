//go:build darwin

package system

import "syscall"

func readProcessRSSMB() float64 {
	var ru syscall.Rusage
	if err := syscall.Getrusage(syscall.RUSAGE_SELF, &ru); err != nil {
		return 0
	}
	// On macOS, ru.Maxrss is reported in bytes.
	return float64(ru.Maxrss) / 1024 / 1024
}
