package cert

import (
	"crypto/rand"
	"crypto/rsa"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/pem"
	"fmt"
	"math/big"
	"net"
	"os"
	"path/filepath"
	"sync"
	"time"

	"goditing-wails/internal/utils/logger"
)

type SimpleCertManager struct {
	rootCA     *tls.Certificate
	rootCAPath string
	certCache  map[string]*tls.Certificate
	mu         sync.RWMutex
}

type Config struct {
	RootCAPath string
}

func NewSimpleCertManager(config Config) (*SimpleCertManager, error) {
	manager := &SimpleCertManager{
		rootCAPath: config.RootCAPath,
		certCache:  make(map[string]*tls.Certificate),
	}

	if err := manager.initRootCA(); err != nil {
		return nil, fmt.Errorf("failed to initialize root CA: %w", err)
	}

	return manager, nil
}

func (m *SimpleCertManager) initRootCA() error {
	m.mu.Lock()
	defer m.mu.Unlock()

	certPath := filepath.Join(m.rootCAPath, "ca.crt")
	keyPath := filepath.Join(m.rootCAPath, "ca.key")

	// Check if root CA already exists
	if _, err := os.Stat(certPath); err == nil {
		if _, err := os.Stat(keyPath); err == nil {
			// Load existing root CA
			cert, err := tls.LoadX509KeyPair(certPath, keyPath)
			if err != nil {
				return fmt.Errorf("failed to load existing root CA: %w", err)
			}
			m.rootCA = &cert
			logger.Info("Loaded existing root CA certificate")
			return nil
		}
	}

	// Generate new root CA
	logger.Info("Generating new root CA certificate")
	cert, err := m.generateRootCA()
	if err != nil {
		return fmt.Errorf("failed to generate root CA: %w", err)
	}

	// Save to files
	if err := m.saveRootCA(cert); err != nil {
		return fmt.Errorf("failed to save root CA: %w", err)
	}

	m.rootCA = cert
	logger.Info("Generated and saved new root CA certificate")
	return nil
}

func (m *SimpleCertManager) generateRootCA() (*tls.Certificate, error) {
	// Generate private key
	privateKey, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		return nil, fmt.Errorf("failed to generate private key: %w", err)
	}

	// Create certificate template
	template := x509.Certificate{
		SerialNumber: big.NewInt(1),
		Subject: pkix.Name{
			Organization:  []string{"Goditing Proxy"},
			Country:       []string{"US"},
			Province:      []string{""},
			Locality:      []string{""},
			StreetAddress: []string{""},
			PostalCode:    []string{""},
			CommonName:    "Goditing Proxy Root CA",
		},
		NotBefore:             time.Now(),
		NotAfter:              time.Now().Add(365 * 24 * time.Hour), // Valid for 1 year
		KeyUsage:              x509.KeyUsageKeyEncipherment | x509.KeyUsageDigitalSignature | x509.KeyUsageCertSign,
		ExtKeyUsage:           []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth},
		BasicConstraintsValid: true,
		IsCA:                  true,
	}

	// Create certificate
	certDER, err := x509.CreateCertificate(rand.Reader, &template, &template, &privateKey.PublicKey, privateKey)
	if err != nil {
		return nil, fmt.Errorf("failed to create certificate: %w", err)
	}

	// Parse certificate
	cert, err := x509.ParseCertificate(certDER)
	if err != nil {
		return nil, fmt.Errorf("failed to parse certificate: %w", err)
	}

	// Create TLS certificate
	tlsCert := tls.Certificate{
		Certificate: [][]byte{certDER},
		PrivateKey:  privateKey,
		Leaf:        cert,
	}

	return &tlsCert, nil
}

func (m *SimpleCertManager) saveRootCA(cert *tls.Certificate) error {
	// Ensure directory exists
	if err := os.MkdirAll(m.rootCAPath, 0755); err != nil {
		return fmt.Errorf("failed to create directory: %w", err)
	}

	// Save certificate
	certPath := filepath.Join(m.rootCAPath, "ca.crt")
	certFile, err := os.Create(certPath)
	if err != nil {
		return fmt.Errorf("failed to create certificate file: %w", err)
	}
	defer certFile.Close()

	if err := pem.Encode(certFile, &pem.Block{Type: "CERTIFICATE", Bytes: cert.Certificate[0]}); err != nil {
		return fmt.Errorf("failed to encode certificate: %w", err)
	}

	// Save private key
	keyPath := filepath.Join(m.rootCAPath, "ca.key")
	keyFile, err := os.Create(keyPath)
	if err != nil {
		return fmt.Errorf("failed to create key file: %w", err)
	}
	defer keyFile.Close()

	privateKeyBytes, err := x509.MarshalPKCS8PrivateKey(cert.PrivateKey)
	if err != nil {
		return fmt.Errorf("failed to marshal private key: %w", err)
	}

	if err := pem.Encode(keyFile, &pem.Block{Type: "PRIVATE KEY", Bytes: privateKeyBytes}); err != nil {
		return fmt.Errorf("failed to encode private key: %w", err)
	}

	return nil
}

func (m *SimpleCertManager) GetCertificate(host string) (tls.Certificate, error) {
	m.mu.RLock()
	if cert, exists := m.certCache[host]; exists {
		m.mu.RUnlock()
		return *cert, nil
	}
	m.mu.RUnlock()

	m.mu.Lock()
	defer m.mu.Unlock()

	// Double-check after acquiring write lock
	if cert, exists := m.certCache[host]; exists {
		return *cert, nil
	}

	// Generate certificate for this host
	cert, err := m.generateHostCertificate(host)
	if err != nil {
		return tls.Certificate{}, fmt.Errorf("failed to generate certificate for %s: %w", host, err)
	}

	m.certCache[host] = cert
	return *cert, nil
}

func (m *SimpleCertManager) generateHostCertificate(host string) (*tls.Certificate, error) {
	// Generate private key
	privateKey, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		return nil, fmt.Errorf("failed to generate private key: %w", err)
	}

	// Create certificate template
	template := x509.Certificate{
		SerialNumber: big.NewInt(time.Now().Unix()),
		Subject: pkix.Name{
			Organization:  []string{"Goditing Proxy"},
			Country:       []string{"US"},
			Province:      []string{""},
			Locality:      []string{""},
			StreetAddress: []string{""},
			PostalCode:    []string{""},
			CommonName:    host,
		},
		NotBefore:   time.Now(),
		NotAfter:    time.Now().Add(365 * 24 * time.Hour), // Valid for 1 year
		KeyUsage:    x509.KeyUsageKeyEncipherment | x509.KeyUsageDigitalSignature,
		ExtKeyUsage: []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth},
	}

	// Add SAN (Subject Alternative Names)
	if ip := net.ParseIP(host); ip != nil {
		template.IPAddresses = []net.IP{ip}
	} else {
		template.DNSNames = []string{host}
	}

	// Get root CA for signing
	rootCert, err := x509.ParseCertificate(m.rootCA.Certificate[0])
	if err != nil {
		return nil, fmt.Errorf("failed to parse root certificate: %w", err)
	}

	// Create certificate
	certDER, err := x509.CreateCertificate(rand.Reader, &template, rootCert, &privateKey.PublicKey, m.rootCA.PrivateKey)
	if err != nil {
		return nil, fmt.Errorf("failed to create certificate: %w", err)
	}

	// Parse certificate
	cert, err := x509.ParseCertificate(certDER)
	if err != nil {
		return nil, fmt.Errorf("failed to parse certificate: %w", err)
	}

	// Create TLS certificate
	tlsCert := tls.Certificate{
		Certificate: [][]byte{certDER},
		PrivateKey:  privateKey,
		Leaf:        cert,
	}

	return &tlsCert, nil
}

func (m *SimpleCertManager) GetRootCA() (*tls.Certificate, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	if m.rootCA == nil {
		return nil, fmt.Errorf("root CA not initialized")
	}

	return m.rootCA, nil
}

func (m *SimpleCertManager) GetRootCAPEM() ([]byte, error) {
	rootCA, err := m.GetRootCA()
	if err != nil {
		return nil, err
	}

	return pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: rootCA.Certificate[0]}), nil
}

func (m *SimpleCertManager) ClearCache() {
	m.mu.Lock()
	defer m.mu.Unlock()

	m.certCache = make(map[string]*tls.Certificate)
	logger.Info("Certificate cache cleared")
}
