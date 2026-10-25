package httpdecode

import (
	"bytes"
	"compress/gzip"
	"compress/zlib"
	"testing"

	"github.com/andybalholm/brotli"
	"github.com/klauspost/compress/zstd"
)

func gzipBytes(t *testing.T, s string) []byte {
	t.Helper()
	var buf bytes.Buffer
	w := gzip.NewWriter(&buf)
	if _, err := w.Write([]byte(s)); err != nil {
		t.Fatal(err)
	}
	if err := w.Close(); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func zlibBytes(t *testing.T, s string) []byte {
	t.Helper()
	var buf bytes.Buffer
	w := zlib.NewWriter(&buf)
	if _, err := w.Write([]byte(s)); err != nil {
		t.Fatal(err)
	}
	if err := w.Close(); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func zstdBytes(t *testing.T, s string) []byte {
	t.Helper()
	var buf bytes.Buffer
	w, err := zstd.NewWriter(&buf)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := w.Write([]byte(s)); err != nil {
		t.Fatal(err)
	}
	if err := w.Close(); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func brotliBytes(t *testing.T, s string) []byte {
	t.Helper()
	var buf bytes.Buffer
	w := brotli.NewWriter(&buf)
	if _, err := w.Write([]byte(s)); err != nil {
		t.Fatal(err)
	}
	if err := w.Close(); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func TestDecodeEncodings(t *testing.T) {
	const content = `{"message":"hello 叮咚"}`
	cases := []struct {
		name     string
		encoding string
		body     []byte
	}{
		{"gzip", "gzip", gzipBytes(t, content)},
		{"gzip uppercase header", "GZIP", gzipBytes(t, content)},
		{"deflate zlib", "deflate", zlibBytes(t, content)},
		{"br", "br", brotliBytes(t, content)},
		{"zstd", "zstd", zstdBytes(t, content)},
		{"identity", "identity", []byte(content)},
		{"empty encoding", "", []byte(content)},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, err := Decode(tc.body, tc.encoding)
			if err != nil {
				t.Fatalf("Decode() error = %v", err)
			}
			if string(got) != content {
				t.Fatalf("Decode() = %q, want %q", got, content)
			}
		})
	}
}

func TestDecodeMultiEncoding(t *testing.T) {
	const content = "double encoded payload"
	inner := gzipBytes(t, content)
	var buf bytes.Buffer
	w := brotli.NewWriter(&buf)
	if _, err := w.Write(inner); err != nil {
		t.Fatal(err)
	}
	if err := w.Close(); err != nil {
		t.Fatal(err)
	}

	got, err := Decode(buf.Bytes(), "gzip, br")
	if err != nil {
		t.Fatalf("Decode() error = %v", err)
	}
	if string(got) != content {
		t.Fatalf("Decode() = %q, want %q", got, content)
	}
}

func TestDecodeInvalidBodyFallsBack(t *testing.T) {
	raw := []byte("not actually gzip")
	got, err := Decode(raw, "gzip")
	if err == nil {
		t.Fatal("Decode() expected error for invalid gzip body")
	}
	if !bytes.Equal(got, raw) {
		t.Fatal("Decode() should return original body on failure")
	}
}
