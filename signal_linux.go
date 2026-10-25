//go:build linux

package main

/*
#include <signal.h>

static void ensure_onstack(int sig) {
	struct sigaction sa;
	if (sigaction(sig, NULL, &sa) != 0) return;
	if (!(sa.sa_flags & SA_ONSTACK)) {
		sa.sa_flags |= SA_ONSTACK;
		sigaction(sig, &sa, NULL);
	}
}

static void ensure_onstack_all(void) {
	ensure_onstack(SIGSEGV);
	ensure_onstack(SIGBUS);
	ensure_onstack(SIGFPE);
	ensure_onstack(SIGILL);
	ensure_onstack(SIGABRT);
}
*/
import "C"

import "time"

// JavaScriptCore 在 JS 首次执行时会惰性安装不带 SA_ONSTACK 的信号处理器，
// 导致 Go runtime fatal（见 wailsapp/wails#2134、#5506）。这里周期性补回该标志。
func init() {
	go func() {
		ticker := time.NewTicker(50 * time.Millisecond)
		defer ticker.Stop()
		for range ticker.C {
			C.ensure_onstack_all()
		}
	}()
}
