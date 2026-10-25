package httpdecode

import (
	"bytes"
	"compress/flate"
	"compress/gzip"
	"compress/zlib"
	"fmt"
	"io"
	"strings"

	"github.com/andybalholm/brotli"
	"github.com/klauspost/compress/zstd"
)

// MaxDecodedSize 解压输出上限，防止压缩炸弹拖垮进程
const MaxDecodedSize = 64 << 20

type readerFactory func(r io.Reader) (io.ReadCloser, error)

// Decode 按 Content-Encoding 解码报文 body。
// 编码列表按应用顺序声明，解码需逆序进行；任一环节失败返回原始 body 与错误。
// 无编码、identity 或空 body 时原样返回。
func Decode(body []byte, contentEncoding string) ([]byte, error) {
	encodings := parseEncodings(contentEncoding)
	if len(body) == 0 || len(encodings) == 0 {
		return body, nil
	}

	current := body
	for i := len(encodings) - 1; i >= 0; i-- {
		decoded, err := decodeOne(current, encodings[i])
		if err != nil {
			return body, fmt.Errorf("decode content-encoding %q: %w", encodings[i], err)
		}
		current = decoded
	}
	return current, nil
}

func parseEncodings(value string) []string {
	if strings.TrimSpace(value) == "" {
		return nil
	}
	parts := strings.Split(value, ",")
	result := make([]string, 0, len(parts))
	for _, part := range parts {
		enc := strings.ToLower(strings.TrimSpace(part))
		if enc == "" || enc == "identity" {
			continue
		}
		result = append(result, enc)
	}
	return result
}

func decodeOne(body []byte, encoding string) ([]byte, error) {
	switch encoding {
	case "gzip", "x-gzip":
		return readAllLimited(func(r io.Reader) (io.ReadCloser, error) {
			return gzip.NewReader(r)
		}, body)
	case "deflate":
		// HTTP deflate 规范应为 zlib 包装，但部分服务器直接发裸 deflate，先试 zlib 再回退
		out, err := readAllLimited(func(r io.Reader) (io.ReadCloser, error) {
			return zlib.NewReader(r)
		}, body)
		if err == nil {
			return out, nil
		}
		return readAllLimited(func(r io.Reader) (io.ReadCloser, error) {
			return flate.NewReader(r), nil
		}, body)
	case "br":
		return readAllLimited(func(r io.Reader) (io.ReadCloser, error) {
			return io.NopCloser(brotli.NewReader(r)), nil
		}, body)
	case "zstd":
		return readAllLimited(func(r io.Reader) (io.ReadCloser, error) {
			decoder, err := zstd.NewReader(r)
			if err != nil {
				return nil, err
			}
			return io.NopCloser(decoder.IOReadCloser()), nil
		}, body)
	default:
		return nil, fmt.Errorf("unsupported encoding")
	}
}

func readAllLimited(factory readerFactory, body []byte) ([]byte, error) {
	reader, err := factory(bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	defer reader.Close()

	out, err := io.ReadAll(io.LimitReader(reader, MaxDecodedSize+1))
	if err != nil {
		return nil, err
	}
	if len(out) > MaxDecodedSize {
		return nil, fmt.Errorf("decoded body exceeds %d bytes", MaxDecodedSize)
	}
	return out, nil
}
