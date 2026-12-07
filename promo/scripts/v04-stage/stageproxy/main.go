// v04 拍摄舞台反向代理：只绑定容器内 8080，由 Docker 发布到宿主 80。
// 路由（全部在 shop.yunshan.test 一个域名下，保持真实同源）：
//   /preheat/*      → 本地 market 目录（云杉商城大促预热页）
//   /api/coupon/*   → raceTrackLab /api/scenario/coupon/*（领券服务）
//   /api/ws/* 等    → perf-shop（默认）
package main

import (
	"log"
	"net/http"
	"net/http/httputil"
	"net/url"
	"os"
	"strings"
)

func env(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}

func main() {
	shopURL, err := url.Parse(env("SHOP_UPSTREAM", "http://host.docker.internal:18080"))
	if err != nil {
		log.Fatal(err)
	}
	couponURL, err := url.Parse(env("COUPON_UPSTREAM", "http://host.docker.internal:5000"))
	if err != nil {
		log.Fatal(err)
	}
	marketDir := env("MARKET_DIR", "/app/market")

	shopProxy := httputil.NewSingleHostReverseProxy(shopURL)
	couponProxy := httputil.NewSingleHostReverseProxy(couponURL)
	files := http.FileServer(http.Dir(marketDir))

	mux := http.NewServeMux()
	mux.HandleFunc("/__stage/health", func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte("ok"))
	})
	mux.HandleFunc("/preheat", func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, "/preheat/", http.StatusFound)
	})
	mux.Handle("/preheat/", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		r2 := r.Clone(r.Context())
		r2.URL.Path = strings.TrimPrefix(r.URL.Path, "/preheat")
		if r2.URL.Path == "" {
			r2.URL.Path = "/"
		}
		files.ServeHTTP(w, r2)
	}))
	mux.HandleFunc("/api/coupon/", func(w http.ResponseWriter, r *http.Request) {
		r.URL.Path = "/api/scenario/coupon/" + strings.TrimPrefix(r.URL.Path, "/api/coupon/")
		r.URL.RawPath = ""
		couponProxy.ServeHTTP(w, r)
	})
	mux.Handle("/", shopProxy)

	log.Println("stage proxy listening on :8080")
	log.Fatal(http.ListenAndServe(":8080", mux))
}
