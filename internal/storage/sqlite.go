package storage

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"io/ioutil"
	"os"
	"path/filepath"
	"strings"
	"time"

	"goditing-wails/internal/models"
	"goditing-wails/internal/utils/logger"

	_ "modernc.org/sqlite"
)

type SQLiteStorage struct {
	db       *sql.DB
	dbPath   string
	migrated bool
}

type Config struct {
	DBPath string
}

func NewSQLiteStorage(config Config) (*SQLiteStorage, error) {
	// WAL 允许读写并发；busy_timeout 让并发写等待而非直接报 SQLITE_BUSY；
	// 单连接串行化所有访问，彻底避免多连接写锁冲突（抓包页面会并发落库大量请求）
	dsn := fmt.Sprintf("file:%s?_pragma=busy_timeout(5000)&_pragma=journal_mode(WAL)&_pragma=foreign_keys(1)", config.DBPath)
	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, fmt.Errorf("failed to open database: %w", err)
	}
	db.SetMaxOpenConns(1)

	// Enable foreign keys
	if _, err := db.Exec("PRAGMA foreign_keys = ON"); err != nil {
		return nil, fmt.Errorf("failed to enable foreign keys: %w", err)
	}

	storage := &SQLiteStorage{
		db:     db,
		dbPath: config.DBPath,
	}

	if err := storage.migrate(); err != nil {
		return nil, fmt.Errorf("failed to migrate database: %w", err)
	}

	return storage, nil
}

func (s *SQLiteStorage) migrate() error {
	if s.migrated {
		return nil
	}

	migrations := []string{
		"001_initial.sql",
		"002_replay_tables.sql",
		"003_add_sequence_number.sql",
		"004_add_request_metadata.sql",
		"005_add_enhanced_request_fields.sql",
		"006_update_to_20_fields.sql",
		"007_migrate_display_index_data.sql",
	}

	// Try multiple possible migration directories
	possibleDirs := []string{
		"migrations",                      // 从仓库根目录运行
		filepath.Join("..", "migrations"), // 从 build/bin 等一级子目录 运行
		filepath.Join("..", "..", "migrations"),
	}
	// 追加可执行文件所在目录及其上级，避免从桌面/文件管理器启动时 CWD 不在仓库内
	if exePath, exeErr := os.Executable(); exeErr == nil {
		exeDir := filepath.Dir(exePath)
		possibleDirs = append(possibleDirs,
			filepath.Join(exeDir, "migrations"),
			filepath.Join(exeDir, "..", "migrations"),
			filepath.Join(exeDir, "..", "..", "migrations"),
		)
	}

	var migrationSQL []byte
	var err error

	for _, migration := range migrations {
		found := false
		for _, dir := range possibleDirs {
			migrationPath := filepath.Join(dir, migration)
			migrationSQL, err = ioutil.ReadFile(migrationPath)
			if err == nil {
				found = true
				break
			}
		}
		if !found {
			logger.Warn("Migration file not found in any directory, skipping", map[string]interface{}{"migration": migration})
			continue
		}

		// Execute migration
		if _, err := s.db.Exec(string(migrationSQL)); err != nil {
			// Check if the error is about duplicate column (which is acceptable for idempotent migrations)
			if (migration == "003_add_sequence_number.sql" ||
				migration == "004_add_request_metadata.sql" ||
				migration == "005_add_enhanced_request_fields.sql" ||
				migration == "006_update_to_20_fields.sql" ||
				migration == "007_migrate_display_index_data.sql") &&
				(strings.Contains(err.Error(), "duplicate column name") ||
					strings.Contains(err.Error(), "no such column")) {
				logger.Info("Migration skipped: column already exists or referenced column missing", map[string]interface{}{"migration": migration})
				continue
			}
			return fmt.Errorf("failed to execute migration %s: %w", migration, err)
		}

		logger.Info("Migration executed successfully", map[string]interface{}{"migration": migration})
	}

	s.migrated = true
	logger.Info("Database migration completed successfully")
	return nil
}

// EnsureDefaultProject 保证 id=1 的默认项目存在（请求固定写入 project_id=1）
func (s *SQLiteStorage) EnsureDefaultProject() error {
	_, err := s.db.Exec(`
		INSERT OR IGNORE INTO projects (id, name, description)
		VALUES (1, '默认项目', '系统自动创建的默认项目')
	`)
	if err != nil {
		return fmt.Errorf("failed to ensure default project: %w", err)
	}
	return nil
}

func (s *SQLiteStorage) Close() error {
	if s.db != nil {
		return s.db.Close()
	}
	return nil
}

// Project operations
func (s *SQLiteStorage) CreateProject(project *models.Project) error {
	query := `
		INSERT INTO projects (name, description, file_path, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?)
	`

	now := time.Now()
	project.CreatedAt = now
	project.UpdatedAt = now

	result, err := s.db.Exec(query, project.Name, project.Description, project.FilePath, now, now)
	if err != nil {
		return fmt.Errorf("failed to create project: %w", err)
	}

	id, err := result.LastInsertId()
	if err != nil {
		return fmt.Errorf("failed to get project ID: %w", err)
	}

	project.ID = id
	return nil
}

func (s *SQLiteStorage) GetProject(id int64) (*models.Project, error) {
	query := `
		SELECT id, name, description, file_path, created_at, updated_at
		FROM projects
		WHERE id = ?
	`

	var project models.Project
	err := s.db.QueryRow(query, id).Scan(
		&project.ID,
		&project.Name,
		&project.Description,
		&project.FilePath,
		&project.CreatedAt,
		&project.UpdatedAt,
	)

	if err != nil {
		if err == sql.ErrNoRows {
			return nil, fmt.Errorf("project not found")
		}
		return nil, fmt.Errorf("failed to get project: %w", err)
	}

	return &project, nil
}

func (s *SQLiteStorage) GetAllProjects() ([]*models.Project, error) {
	query := `
		SELECT id, name, description, file_path, created_at, updated_at
		FROM projects
		ORDER BY created_at DESC
	`

	rows, err := s.db.Query(query)
	if err != nil {
		return nil, fmt.Errorf("failed to query projects: %w", err)
	}
	defer rows.Close()

	var projects []*models.Project
	for rows.Next() {
		var project models.Project
		err := rows.Scan(
			&project.ID,
			&project.Name,
			&project.Description,
			&project.FilePath,
			&project.CreatedAt,
			&project.UpdatedAt,
		)
		if err != nil {
			return nil, fmt.Errorf("failed to scan project: %w", err)
		}
		projects = append(projects, &project)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("failed to iterate projects: %w", err)
	}

	return projects, nil
}

// Request operations
func (s *SQLiteStorage) CreateRequest(request *models.Request) error {
	// 开始事务以确保sequence_number的原子性
	tx, err := s.db.Begin()
	if err != nil {
		return fmt.Errorf("failed to begin transaction: %w", err)
	}
	defer tx.Rollback()

	// 获取下一个sequence_number
	var maxSeq sql.NullInt64
	err = tx.QueryRow("SELECT MAX(sequence_number) FROM requests").Scan(&maxSeq)
	if err != nil && err != sql.ErrNoRows {
		return fmt.Errorf("failed to get max sequence number: %w", err)
	}

	nextSeq := int64(1)
	if maxSeq.Valid {
		nextSeq = maxSeq.Int64 + 1
	}
	request.SequenceNumber = &nextSeq

	query := `
		INSERT INTO requests (
			project_id, sequence_number, method, url, host, path, query, headers, body, content_type,
			data_sequence, port, status_code, date_time, response_length, has_params, is_modified,
			is_tls, file_extension, user_agent, ip_address, start_time, end_time, page_title, referrer,
			timestamp, created_at, updated_at
		)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`

	now := time.Now()
	request.CreatedAt = now
	request.UpdatedAt = now
	request.DateTime = now // 同步 date_time 字段

	// 设置 data_sequence 为 sequence_number
	if request.SequenceNumber != nil {
		request.DataSequence = request.SequenceNumber
	}

	// Convert headers to JSON
	headersJSON, err := json.Marshal(request.Headers)
	if err != nil {
		return fmt.Errorf("failed to marshal headers: %w", err)
	}

	result, err := tx.Exec(query,
		request.ProjectID,
		request.SequenceNumber,
		request.Method,
		request.URL,
		request.Host,
		request.Path,
		request.Query,
		string(headersJSON),
		request.Body,
		request.ContentType,
		request.DataSequence,
		request.Port,
		request.StatusCode,
		request.DateTime,
		request.ResponseLength,
		request.HasParams,
		request.IsModified,
		request.IsTLS,
		request.FileExtension,
		request.UserAgent,
		request.IPAddress,
		request.StartTime,
		request.EndTime,
		request.PageTitle,
		request.Referrer,
		request.Timestamp,
		now,
		now,
	)
	if err != nil {
		return fmt.Errorf("failed to create request: %w", err)
	}

	id, err := result.LastInsertId()
	if err != nil {
		return fmt.Errorf("failed to get request ID: %w", err)
	}

	request.ID = id

	// 提交事务
	if err = tx.Commit(); err != nil {
		return fmt.Errorf("failed to commit transaction: %w", err)
	}

	return nil
}

func (s *SQLiteStorage) GetRequest(id int64) (*models.Request, error) {
	query := `
		SELECT id, project_id, sequence_number, method, url, host, path, query, headers, body, content_type, note, color,
		       data_sequence, port, status_code, date_time, response_length, has_params, is_modified,
		       is_tls, file_extension, user_agent, ip_address, start_time, end_time, page_title, referrer,
		       timestamp, created_at, updated_at
		FROM requests
		WHERE id = ?
	`

	var request models.Request
	var headersJSON string

	err := s.db.QueryRow(query, id).Scan(
		&request.ID,
		&request.ProjectID,
		&request.SequenceNumber,
		&request.Method,
		&request.URL,
		&request.Host,
		&request.Path,
		&request.Query,
		&headersJSON,
		&request.Body,
		&request.ContentType,
		&request.Note,
		&request.Color,
		&request.DataSequence,
		&request.Port,
		&request.StatusCode,
		&request.DateTime,
		&request.ResponseLength,
		&request.HasParams,
		&request.IsModified,
		&request.IsTLS,
		&request.FileExtension,
		&request.UserAgent,
		&request.IPAddress,
		&request.StartTime,
		&request.EndTime,
		&request.PageTitle,
		&request.Referrer,
		&request.Timestamp,
		&request.CreatedAt,
		&request.UpdatedAt,
	)

	if err != nil {
		if err == sql.ErrNoRows {
			return nil, fmt.Errorf("request not found")
		}
		return nil, fmt.Errorf("failed to get request: %w", err)
	}

	// Parse headers JSON
	if err := json.Unmarshal([]byte(headersJSON), &request.Headers); err != nil {
		return nil, fmt.Errorf("failed to unmarshal headers: %w", err)
	}

	return &request, nil
}

func (s *SQLiteStorage) GetRequestsByProject(projectID int64, limit, offset int) ([]*models.Request, error) {
	// status_code / response_length 优先取 responses 表真实值（旧数据的 requests 冗余列从未回填），
	// 用相关子查询而非 JOIN，避免一请求多响应时行放大
	query := `
		SELECT id, project_id, sequence_number, method, url, host, path, query, headers, body, content_type, note, color,
		       COALESCE(data_sequence, sequence_number) AS data_sequence,
		       port,
		       COALESCE((SELECT status_code FROM responses WHERE request_id = requests.id ORDER BY id DESC LIMIT 1), status_code, 0) AS status_code,
		       date_time,
		       COALESCE((SELECT size FROM responses WHERE request_id = requests.id ORDER BY id DESC LIMIT 1), response_length, 0) AS response_length,
		       has_params, is_modified, is_tls, file_extension, user_agent, ip_address, start_time, end_time, page_title, referrer,
		       timestamp, created_at, updated_at
		FROM requests
		WHERE project_id = ?
		ORDER BY timestamp DESC
		LIMIT ? OFFSET ?
	`

	rows, err := s.db.Query(query, projectID, limit, offset)
	if err != nil {
		return nil, fmt.Errorf("failed to query requests: %w", err)
	}
	defer rows.Close()

	var requests []*models.Request
	for rows.Next() {
		var request models.Request
		var headersJSON string

		err := rows.Scan(
			&request.ID,
			&request.ProjectID,
			&request.SequenceNumber,
			&request.Method,
			&request.URL,
			&request.Host,
			&request.Path,
			&request.Query,
			&headersJSON,
			&request.Body,
			&request.ContentType,
			&request.Note,
			&request.Color,
			&request.DataSequence,
			&request.Port,
			&request.StatusCode,
			&request.DateTime,
			&request.ResponseLength,
			&request.HasParams,
			&request.IsModified,
			&request.IsTLS,
			&request.FileExtension,
			&request.UserAgent,
			&request.IPAddress,
			&request.StartTime,
			&request.EndTime,
			&request.PageTitle,
			&request.Referrer,
			&request.Timestamp,
			&request.CreatedAt,
			&request.UpdatedAt,
		)
		if err != nil {
			return nil, fmt.Errorf("failed to scan request: %w", err)
		}

		// Parse headers JSON
		if err := json.Unmarshal([]byte(headersJSON), &request.Headers); err != nil {
			return nil, fmt.Errorf("failed to unmarshal headers: %w", err)
		}

		requests = append(requests, &request)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("failed to iterate requests: %w", err)
	}

	return requests, nil
}

// GetRequestsWithResponses returns requests with their associated response data
func (s *SQLiteStorage) GetRequestsWithResponses(projectID int64, limit, offset int) ([]*models.RequestWithResponse, error) {
	query := `
		SELECT 
			r.id, r.project_id, r.sequence_number, r.method, r.url, r.host, r.path, r.query, 
			r.headers as request_headers, r.body as request_body, r.content_type as request_content_type, 
			r.note, r.color, r.timestamp as request_timestamp, r.created_at, r.updated_at,
			-- Enhanced 18-field request list fields
			r.display_index, r.port, r.ip_address, r.is_tls, r.has_params, r.is_modified, 
			r.file_extension, r.page_title, r.user_agent, r.referrer, r.start_time, r.end_time,
			resp.id as response_id, resp.status_code, resp.status, resp.headers as response_headers, 
			resp.body as response_body, resp.content_type as response_content_type, 
			resp.size, resp.duration, resp.timestamp as response_timestamp
		FROM requests r
		LEFT JOIN responses resp ON r.id = resp.request_id
		WHERE r.project_id = ?
		ORDER BY r.timestamp DESC
		LIMIT ? OFFSET ?
	`

	rows, err := s.db.Query(query, projectID, limit, offset)
	if err != nil {
		return nil, fmt.Errorf("failed to query requests with responses: %w", err)
	}
	defer rows.Close()

	var results []*models.RequestWithResponse
	for rows.Next() {
		var item models.RequestWithResponse
		var requestHeadersJSON string
		var responseHeadersJSON *string
		var responseID *int64
		var statusCode *int
		var status, responseContentType *string
		var responseBody []byte
		var size, duration *int64
		var responseTimestamp *time.Time

		err := rows.Scan(
			&item.Request.ID,
			&item.Request.ProjectID,
			&item.Request.SequenceNumber,
			&item.Request.Method,
			&item.Request.URL,
			&item.Request.Host,
			&item.Request.Path,
			&item.Request.Query,
			&requestHeadersJSON,
			&item.Request.Body,
			&item.Request.ContentType,
			&item.Request.Note,
			&item.Request.Color,
			&item.Request.Timestamp,
			&item.Request.CreatedAt,
			&item.Request.UpdatedAt,
			// Enhanced 18-field request list fields
			&item.Request.DataSequence,
			&item.Request.Port,
			&item.Request.IPAddress,
			&item.Request.IsTLS,
			&item.Request.HasParams,
			&item.Request.IsModified,
			&item.Request.FileExtension,
			&item.Request.PageTitle,
			&item.Request.UserAgent,
			&item.Request.Referrer,
			&item.Request.StartTime,
			&item.Request.EndTime,
			&responseID,
			&statusCode,
			&status,
			&responseHeadersJSON,
			&responseBody,
			&responseContentType,
			&size,
			&duration,
			&responseTimestamp,
		)
		if err != nil {
			return nil, fmt.Errorf("failed to scan request with response: %w", err)
		}

		// Parse request headers JSON
		if err := json.Unmarshal([]byte(requestHeadersJSON), &item.Request.Headers); err != nil {
			return nil, fmt.Errorf("failed to unmarshal request headers: %w", err)
		}

		// If response exists, populate response data
		if responseID != nil {
			item.Response = &models.Response{
				ID:         *responseID,
				RequestID:  item.Request.ID,
				StatusCode: *statusCode,
				Status:     *status,
				Body:       responseBody,
				Size:       *size,
				Duration:   *duration,
				Timestamp:  *responseTimestamp,
			}

			if responseContentType != nil {
				item.Response.ContentType = *responseContentType
			}

			// Parse response headers JSON
			if responseHeadersJSON != nil && *responseHeadersJSON != "" {
				if err := json.Unmarshal([]byte(*responseHeadersJSON), &item.Response.Headers); err != nil {
					return nil, fmt.Errorf("failed to unmarshal response headers: %w", err)
				}
			}
		}

		results = append(results, &item)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("failed to iterate requests with responses: %w", err)
	}

	return results, nil
}

func (s *SQLiteStorage) DeleteRequest(id int64) error {
	query := `DELETE FROM requests WHERE id = ?`

	result, err := s.db.Exec(query, id)
	if err != nil {
		return fmt.Errorf("failed to delete request: %w", err)
	}

	rowsAffected, err := result.RowsAffected()
	if err != nil {
		return fmt.Errorf("failed to get rows affected: %w", err)
	}

	if rowsAffected == 0 {
		return fmt.Errorf("request not found")
	}

	return nil
}

func (s *SQLiteStorage) ClearAllRequests() error {
	// Delete all responses first (due to foreign key constraint)
	_, err := s.db.Exec("DELETE FROM responses")
	if err != nil {
		return fmt.Errorf("failed to delete responses: %w", err)
	}

	// Then delete all requests
	_, err = s.db.Exec("DELETE FROM requests")
	if err != nil {
		return fmt.Errorf("failed to delete requests: %w", err)
	}

	return nil
}

// UpdateRequestMetadata updates the note and color fields for a request
func (s *SQLiteStorage) UpdateRequestMetadata(id int64, note *string, color *string) error {
	query := `
		UPDATE requests 
		SET note = ?, color = ?, updated_at = ?
		WHERE id = ?
	`

	now := time.Now()
	result, err := s.db.Exec(query, note, color, now, id)
	if err != nil {
		return fmt.Errorf("failed to update request metadata: %w", err)
	}

	rowsAffected, err := result.RowsAffected()
	if err != nil {
		return fmt.Errorf("failed to get affected rows: %w", err)
	}

	if rowsAffected == 0 {
		return fmt.Errorf("request not found")
	}

	return nil
}

// Response operations
func (s *SQLiteStorage) CreateResponse(response *models.Response) error {
	query := `
		INSERT INTO responses (request_id, status_code, status, headers, body, content_type, size, duration, timestamp, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`

	now := time.Now()
	response.CreatedAt = now
	response.UpdatedAt = now

	// Convert headers to JSON
	headersJSON, err := json.Marshal(response.Headers)
	if err != nil {
		return fmt.Errorf("failed to marshal headers: %w", err)
	}

	tx, err := s.db.Begin()
	if err != nil {
		return fmt.Errorf("failed to begin transaction: %w", err)
	}
	defer tx.Rollback()

	result, err := tx.Exec(query,
		response.RequestID,
		response.StatusCode,
		response.Status,
		string(headersJSON),
		response.Body,
		response.ContentType,
		response.Size,
		response.Duration,
		response.Timestamp,
		now,
		now,
	)
	if err != nil {
		return fmt.Errorf("failed to create response: %w", err)
	}

	// 同步请求表的冗余状态码/长度列
	if _, err := tx.Exec(
		`UPDATE requests SET status_code = ?, response_length = ?, updated_at = ? WHERE id = ?`,
		response.StatusCode, response.Size, now, response.RequestID,
	); err != nil {
		return fmt.Errorf("failed to update request response metadata: %w", err)
	}

	if err := tx.Commit(); err != nil {
		return fmt.Errorf("failed to commit response transaction: %w", err)
	}

	id, err := result.LastInsertId()
	if err != nil {
		return fmt.Errorf("failed to get response ID: %w", err)
	}

	response.ID = id
	return nil
}

func (s *SQLiteStorage) GetResponse(id int64) (*models.Response, error) {
	query := `
		SELECT id, request_id, status_code, status, headers, body, content_type, size, duration, timestamp, created_at, updated_at
		FROM responses
		WHERE id = ?
	`

	var response models.Response
	var headersJSON string

	err := s.db.QueryRow(query, id).Scan(
		&response.ID,
		&response.RequestID,
		&response.StatusCode,
		&response.Status,
		&headersJSON,
		&response.Body,
		&response.ContentType,
		&response.Size,
		&response.Duration,
		&response.Timestamp,
		&response.CreatedAt,
		&response.UpdatedAt,
	)

	if err != nil {
		if err == sql.ErrNoRows {
			return nil, fmt.Errorf("response not found")
		}
		return nil, fmt.Errorf("failed to get response: %w", err)
	}

	// Parse headers JSON
	if err := json.Unmarshal([]byte(headersJSON), &response.Headers); err != nil {
		return nil, fmt.Errorf("failed to unmarshal headers: %w", err)
	}

	return &response, nil
}

func (s *SQLiteStorage) GetResponseByRequest(requestID int64) (*models.Response, error) {
	query := `
		SELECT id, request_id, status_code, status, headers, body, content_type, size, duration, timestamp, created_at, updated_at
		FROM responses
		WHERE request_id = ?
		ORDER BY id DESC
		LIMIT 1
	`

	var response models.Response
	var headersJSON string

	err := s.db.QueryRow(query, requestID).Scan(
		&response.ID,
		&response.RequestID,
		&response.StatusCode,
		&response.Status,
		&headersJSON,
		&response.Body,
		&response.ContentType,
		&response.Size,
		&response.Duration,
		&response.Timestamp,
		&response.CreatedAt,
		&response.UpdatedAt,
	)

	if err != nil {
		if err == sql.ErrNoRows {
			// 请求可能尚未收到响应，返回 nil 而非错误
			return nil, nil
		}
		return nil, fmt.Errorf("failed to get response: %w", err)
	}

	// Parse headers JSON
	if err := json.Unmarshal([]byte(headersJSON), &response.Headers); err != nil {
		return nil, fmt.Errorf("failed to unmarshal headers: %w", err)
	}

	return &response, nil
}

// GetRequestWithResponse 返回请求及其关联的最新响应（无响应时 Response 为 nil）
func (s *SQLiteStorage) GetRequestWithResponse(id int64) (*models.RequestWithResponse, error) {
	request, err := s.GetRequest(id)
	if err != nil {
		return nil, err
	}

	response, err := s.GetResponseByRequest(id)
	if err != nil {
		return nil, err
	}

	item := &models.RequestWithResponse{Request: *request}
	if response != nil {
		item.Response = response
		// 冗余列可能为旧数据 0，内存中回填以保证前端拿到真实值
		item.Request.StatusCode = response.StatusCode
		item.Request.ResponseLength = response.Size
	}
	return item, nil
}

// Session operations
func (s *SQLiteStorage) CreateSession(session *models.Session) error {
	query := `
		INSERT INTO sessions (project_id, name, start_time, end_time, active, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?)
	`

	now := time.Now()
	session.CreatedAt = now
	session.UpdatedAt = now

	result, err := s.db.Exec(query,
		session.ProjectID,
		session.Name,
		session.StartTime,
		session.EndTime,
		session.Active,
		now,
		now,
	)
	if err != nil {
		return fmt.Errorf("failed to create session: %w", err)
	}

	id, err := result.LastInsertId()
	if err != nil {
		return fmt.Errorf("failed to get session ID: %w", err)
	}

	session.ID = id
	return nil
}

func (s *SQLiteStorage) GetActiveSession(projectID int64) (*models.Session, error) {
	query := `
		SELECT id, project_id, name, start_time, end_time, active, created_at, updated_at
		FROM sessions
		WHERE project_id = ? AND active = 1
		ORDER BY start_time DESC
		LIMIT 1
	`

	var session models.Session
	err := s.db.QueryRow(query, projectID).Scan(
		&session.ID,
		&session.ProjectID,
		&session.Name,
		&session.StartTime,
		&session.EndTime,
		&session.Active,
		&session.CreatedAt,
		&session.UpdatedAt,
	)

	if err != nil {
		if err == sql.ErrNoRows {
			return nil, fmt.Errorf("no active session found")
		}
		return nil, fmt.Errorf("failed to get active session: %w", err)
	}

	return &session, nil
}

func (s *SQLiteStorage) EndSession(sessionID int64) error {
	query := `
		UPDATE sessions
		SET active = 0, end_time = ?, updated_at = ?
		WHERE id = ?
	`

	now := time.Now()
	_, err := s.db.Exec(query, now, now, sessionID)
	if err != nil {
		return fmt.Errorf("failed to end session: %w", err)
	}

	return nil
}

// Replay operations
func (s *SQLiteStorage) CreateReplayRecord(record *models.ReplayRecord) error {
	query := `
		INSERT INTO replay_records (
			project_id, original_request_id, method, url, host, path, query, 
			headers, body, replay_count, concurrency, delay, timeout,
			executed_at, duration, status_code, response_size, response_body,
			success, error_message, created_at, updated_at
		)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`

	headersJSON, err := json.Marshal(record.Headers)
	if err != nil {
		return fmt.Errorf("failed to marshal headers: %w", err)
	}

	now := time.Now()
	record.CreatedAt = now
	record.UpdatedAt = now

	result, err := s.db.Exec(query,
		record.ProjectID, record.OriginalReqID, record.Method, record.URL,
		record.Host, record.Path, record.Query, string(headersJSON), record.Body,
		record.ReplayCount, record.Concurrency, record.Delay, record.Timeout,
		record.ExecutedAt, record.Duration, record.StatusCode, record.ResponseSize,
		record.ResponseBody, record.Success, record.ErrorMessage, now, now,
	)
	if err != nil {
		return fmt.Errorf("failed to create replay record: %w", err)
	}

	id, err := result.LastInsertId()
	if err != nil {
		return fmt.Errorf("failed to get replay record ID: %w", err)
	}

	record.ID = id
	return nil
}

func (s *SQLiteStorage) GetReplayRecordsByProject(projectID int64, limit, offset int) ([]*models.ReplayRecord, error) {
	query := `
		SELECT id, project_id, original_request_id, method, url, host, path, query,
			   headers, body, replay_count, concurrency, delay, timeout,
			   executed_at, duration, status_code, response_size, response_body,
			   success, error_message, created_at, updated_at
		FROM replay_records 
		WHERE project_id = ?
		ORDER BY executed_at DESC
		LIMIT ? OFFSET ?
	`

	rows, err := s.db.Query(query, projectID, limit, offset)
	if err != nil {
		return nil, fmt.Errorf("failed to query replay records: %w", err)
	}
	defer rows.Close()

	var records []*models.ReplayRecord
	for rows.Next() {
		record := &models.ReplayRecord{}
		var headersJSON string

		err := rows.Scan(
			&record.ID, &record.ProjectID, &record.OriginalReqID, &record.Method,
			&record.URL, &record.Host, &record.Path, &record.Query, &headersJSON,
			&record.Body, &record.ReplayCount, &record.Concurrency, &record.Delay,
			&record.Timeout, &record.ExecutedAt, &record.Duration, &record.StatusCode,
			&record.ResponseSize, &record.ResponseBody, &record.Success,
			&record.ErrorMessage, &record.CreatedAt, &record.UpdatedAt,
		)
		if err != nil {
			return nil, fmt.Errorf("failed to scan replay record: %w", err)
		}

		if err := json.Unmarshal([]byte(headersJSON), &record.Headers); err != nil {
			logger.Warn("Failed to unmarshal replay record headers", map[string]interface{}{"error": err.Error()})
			record.Headers = make(map[string]string)
		}

		records = append(records, record)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("failed to iterate replay records: %w", err)
	}

	return records, nil
}

func (s *SQLiteStorage) DeleteReplayRecord(id int64) error {
	query := `DELETE FROM replay_records WHERE id = ?`

	result, err := s.db.Exec(query, id)
	if err != nil {
		return fmt.Errorf("failed to delete replay record: %w", err)
	}

	rowsAffected, err := result.RowsAffected()
	if err != nil {
		return fmt.Errorf("failed to get rows affected: %w", err)
	}

	if rowsAffected == 0 {
		return fmt.Errorf("replay record not found")
	}

	return nil
}

func (s *SQLiteStorage) ClearReplayHistory(projectID int64) error {
	query := `DELETE FROM replay_records WHERE project_id = ?`

	_, err := s.db.Exec(query, projectID)
	if err != nil {
		return fmt.Errorf("failed to clear replay history: %w", err)
	}

	return nil
}

// ResetSequenceNumbers 重置所有请求的序号
func (s *SQLiteStorage) ResetSequenceNumbers() error {
	// 开始事务
	tx, err := s.db.Begin()
	if err != nil {
		return fmt.Errorf("failed to begin transaction: %w", err)
	}
	defer tx.Rollback()

	// 按照ID顺序重新分配序号
	query := `
		UPDATE requests 
		SET sequence_number = (
			SELECT COUNT(*) 
			FROM requests r2 
			WHERE r2.id <= requests.id
		)
	`

	_, err = tx.Exec(query)
	if err != nil {
		return fmt.Errorf("failed to reset sequence numbers: %w", err)
	}

	// 提交事务
	if err = tx.Commit(); err != nil {
		return fmt.Errorf("failed to commit transaction: %w", err)
	}

	return nil
}

// Backup creates a backup of the database
func (s *SQLiteStorage) Backup(backupPath string) error {
	// Use SQLite's backup API through a simple file copy for now
	// In production, consider using SQLite's backup API or VACUUM INTO

	source, err := ioutil.ReadFile(s.dbPath)
	if err != nil {
		return fmt.Errorf("failed to read source database: %w", err)
	}

	err = ioutil.WriteFile(backupPath, source, 0644)
	if err != nil {
		return fmt.Errorf("failed to write backup file: %w", err)
	}

	logger.Info("Database backup completed", map[string]interface{}{
		"source": s.dbPath,
		"backup": backupPath,
	})

	return nil
}

// Restore restores the database from a backup file
func (s *SQLiteStorage) Restore(restorePath string) error {
	// Close current database connection
	if err := s.db.Close(); err != nil {
		logger.Warn("Failed to close database during restore", map[string]interface{}{"error": err.Error()})
	}

	// Copy backup file to current database path
	source, err := ioutil.ReadFile(restorePath)
	if err != nil {
		return fmt.Errorf("failed to read restore file: %w", err)
	}

	err = ioutil.WriteFile(s.dbPath, source, 0644)
	if err != nil {
		return fmt.Errorf("failed to write restored database: %w", err)
	}

	// Reopen database connection
	dsn := fmt.Sprintf("file:%s?_pragma=busy_timeout(5000)&_pragma=journal_mode(WAL)&_pragma=foreign_keys(1)", s.dbPath)
	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return fmt.Errorf("failed to reopen database after restore: %w", err)
	}
	db.SetMaxOpenConns(1)

	// Enable foreign keys
	if _, err := db.Exec("PRAGMA foreign_keys = ON"); err != nil {
		return fmt.Errorf("failed to enable foreign keys after restore: %w", err)
	}

	s.db = db

	logger.Info("Database restore completed", map[string]interface{}{
		"restore": restorePath,
		"target":  s.dbPath,
	})

	return nil
}

// ClearRequests clears all requests from the database
func (s *SQLiteStorage) ClearRequests() error {
	tx, err := s.db.Begin()
	if err != nil {
		return fmt.Errorf("failed to begin transaction: %w", err)
	}
	defer tx.Rollback()

	// Delete responses first due to foreign key constraints
	_, err = tx.Exec("DELETE FROM responses")
	if err != nil {
		return fmt.Errorf("failed to clear responses: %w", err)
	}

	// Delete requests
	_, err = tx.Exec("DELETE FROM requests")
	if err != nil {
		return fmt.Errorf("failed to clear requests: %w", err)
	}

	// Reset sequence numbers
	_, err = tx.Exec("DELETE FROM sqlite_sequence WHERE name IN ('requests', 'responses')")
	if err != nil {
		logger.Warn("Failed to reset auto-increment counters", map[string]interface{}{"error": err.Error()})
	}

	if err = tx.Commit(); err != nil {
		return fmt.Errorf("failed to commit clear transaction: %w", err)
	}

	logger.Info("All requests and responses cleared from database")
	return nil
}

// GetRequestCount returns the total number of requests
func (s *SQLiteStorage) GetRequestCount() (int64, error) {
	var count int64
	err := s.db.QueryRow("SELECT COUNT(*) FROM requests").Scan(&count)
	if err != nil {
		return 0, fmt.Errorf("failed to get request count: %w", err)
	}
	return count, nil
}
