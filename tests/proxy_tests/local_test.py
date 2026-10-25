#!/usr/bin/env python3
"""
本地代理功能快速测试
使用本地测试服务器避免外网依赖
"""

import json
import time
import urllib.request
import urllib.parse
import urllib.error
import logging
import os
import threading
import http.server
import socketserver
from datetime import datetime

# 配置日志
log_dir = os.path.join(os.path.dirname(__file__), 'logs')
os.makedirs(log_dir, exist_ok=True)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler(os.path.join(log_dir, f'local_test_{datetime.now().strftime("%Y%m%d_%H%M%S")}.log')),
        logging.StreamHandler()
    ]
)

logger = logging.getLogger(__name__)

class TestHTTPHandler(http.server.SimpleHTTPRequestHandler):
    """测试HTTP服务器处理器"""
    
    def do_GET(self):
        response_data = {
            "method": "GET",
            "path": self.path,
            "headers": dict(self.headers),
            "timestamp": datetime.now().isoformat()
        }
        
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.end_headers()
        self.wfile.write(json.dumps(response_data).encode())
        
    def do_POST(self):
        content_length = int(self.headers.get('Content-Length', 0))
        post_data = self.rfile.read(content_length).decode('utf-8') if content_length > 0 else ""
        
        response_data = {
            "method": "POST",
            "path": self.path,
            "headers": dict(self.headers),
            "body": post_data,
            "timestamp": datetime.now().isoformat()
        }
        
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.end_headers()
        self.wfile.write(json.dumps(response_data).encode())
        
    def log_message(self, format, *args):
        # 静默服务器日志
        pass

class LocalProxyTester:
    """本地代理测试器"""
    
    def __init__(self):
        self.proxy_host = 'localhost'
        self.proxy_port = 8888
        self.api_host = 'localhost'
        self.api_port = 8889
        self.test_server_port = 9999
        self.test_results = []
        
        # 设置代理
        self.proxy_handler = urllib.request.ProxyHandler({
            'http': f'http://{self.proxy_host}:{self.proxy_port}'
        })
        self.proxy_opener = urllib.request.build_opener(self.proxy_handler)
        
        # 测试服务器
        self.test_server = None
        self.server_thread = None
        
    def start_test_server(self):
        """启动测试HTTP服务器"""
        try:
            self.test_server = socketserver.TCPServer(("localhost", self.test_server_port), TestHTTPHandler)
            self.server_thread = threading.Thread(target=self.test_server.serve_forever)
            self.server_thread.daemon = True
            self.server_thread.start()
            logger.info(f"✅ 测试服务器启动在端口 {self.test_server_port}")
            time.sleep(1)  # 等待服务器启动
            return True
        except Exception as e:
            logger.error(f"❌ 启动测试服务器失败: {e}")
            return False
            
    def stop_test_server(self):
        """停止测试服务器"""
        if self.test_server:
            self.test_server.shutdown()
            self.test_server.server_close()
            if self.server_thread:
                self.server_thread.join(timeout=2)
            logger.info("✅ 测试服务器已停止")
            
    def log_result(self, test_name: str, success: bool, details: str = ""):
        """记录测试结果"""
        result = {
            'timestamp': datetime.now().isoformat(),
            'test_name': test_name,
            'success': success,
            'details': details
        }
        self.test_results.append(result)
        
        status = "✅ PASS" if success else "❌ FAIL"
        logger.info(f"{status} - {test_name}: {details}")
        
    def check_proxy_status(self):
        """检查代理状态"""
        try:
            url = f'http://{self.api_host}:{self.api_port}/api/v1/proxy/status'
            with urllib.request.urlopen(url) as response:
                data = json.loads(response.read().decode())
                is_running = data.get('status') == 'running'
                self.log_result('proxy_status_check', is_running, f"代理状态: {data}")
                return is_running
        except Exception as e:
            self.log_result('proxy_status_check', False, f"检查代理状态失败: {e}")
            return False
            
    def test_basic_get(self):
        """测试基本GET请求"""
        try:
            url = f'http://localhost:{self.test_server_port}/test?param=value'
            req = urllib.request.Request(url)
            req.add_header('User-Agent', 'LocalProxyTester/1.0')
            req.add_header('X-Test-Type', 'LOCAL-GET')
            
            with self.proxy_opener.open(req, timeout=10) as response:
                data = json.loads(response.read().decode())
                success = response.status == 200 and data.get('method') == 'GET'
                self.log_result('basic_get_test', success, f"GET请求成功: {data.get('path')}")
        except Exception as e:
            self.log_result('basic_get_test', False, f"GET请求失败: {e}")
            
    def test_basic_post(self):
        """测试基本POST请求"""
        try:
            url = f'http://localhost:{self.test_server_port}/api/test'
            post_data = json.dumps({
                'test': 'local_post',
                'timestamp': datetime.now().isoformat()
            }).encode('utf-8')
            
            req = urllib.request.Request(url, data=post_data)
            req.add_header('Content-Type', 'application/json')
            req.add_header('User-Agent', 'LocalProxyTester/1.0')
            req.add_header('X-Test-Type', 'LOCAL-POST')
            
            with self.proxy_opener.open(req, timeout=10) as response:
                data = json.loads(response.read().decode())
                success = response.status == 200 and data.get('method') == 'POST'
                self.log_result('basic_post_test', success, f"POST请求成功，收到响应")
        except Exception as e:
            self.log_result('basic_post_test', False, f"POST请求失败: {e}")
            
    def test_custom_headers(self):
        """测试自定义请求头"""
        try:
            url = f'http://localhost:{self.test_server_port}/headers'
            req = urllib.request.Request(url)
            
            custom_headers = {
                'X-Custom-Test': 'custom-value',
                'X-API-Key': 'test-key-123',
                'User-Agent': 'LocalProxyTester/1.0'
            }
            
            for header, value in custom_headers.items():
                req.add_header(header, value)
                
            with self.proxy_opener.open(req, timeout=10) as response:
                data = json.loads(response.read().decode())
                headers = data.get('headers', {})
                
                # 检查自定义头是否被正确传递
                success = all(headers.get(h) == v for h, v in custom_headers.items())
                self.log_result('custom_headers_test', success, f"自定义头测试: {len(custom_headers)} 个头")
        except Exception as e:
            self.log_result('custom_headers_test', False, f"自定义头测试失败: {e}")
            
    def test_multiple_requests(self):
        """测试多个连续请求"""
        success_count = 0
        total_requests = 5
        
        for i in range(total_requests):
            try:
                url = f'http://localhost:{self.test_server_port}/multi?index={i}'
                req = urllib.request.Request(url)
                req.add_header('User-Agent', 'LocalProxyTester/1.0')
                req.add_header('X-Request-Index', str(i))
                
                with self.proxy_opener.open(req, timeout=10) as response:
                    if response.status == 200:
                        success_count += 1
                        
                time.sleep(0.2)  # 200ms间隔
                
            except Exception as e:
                logger.warning(f"请求 {i} 失败: {e}")
                
        success = success_count >= total_requests * 0.8  # 80%成功率
        self.log_result('multiple_requests_test', success, 
                       f"多请求测试: {success_count}/{total_requests} 成功")
        
    def verify_capture(self):
        """验证请求捕获"""
        try:
            # 等待数据捕获
            time.sleep(2)
            
            url = f'http://{self.api_host}:{self.api_port}/api/v1/requests?project_id=1&limit=20'
            with urllib.request.urlopen(url) as response:
                captured_requests = json.loads(response.read().decode())
                
                if not captured_requests:
                    self.log_result('capture_verification', False, "未捕获到请求")
                    return
                    
                # 查找本地测试请求
                local_requests = [r for r in captured_requests if r.get('host') == 'localhost:9999']
                
                success = len(local_requests) >= 3
                self.log_result('capture_verification', success, 
                               f"捕获验证: 找到 {len(local_requests)} 个本地测试请求")
                
        except Exception as e:
            self.log_result('capture_verification', False, f"捕获验证失败: {e}")
            
    def run_tests(self):
        """运行所有本地测试"""
        logger.info("🚀 开始本地代理功能测试")
        
        # 检查代理状态
        if not self.check_proxy_status():
            logger.error("❌ 代理未运行，测试终止")
            return False
            
        # 启动测试服务器
        if not self.start_test_server():
            logger.error("❌ 无法启动测试服务器，测试终止")
            return False
            
        try:
            # 运行测试
            self.test_basic_get()
            self.test_basic_post()
            self.test_custom_headers()
            self.test_multiple_requests()
            
            # 验证捕获
            self.verify_capture()
            
        finally:
            # 停止测试服务器
            self.stop_test_server()
            
        # 生成报告
        self.generate_report()
        
        return True
        
    def generate_report(self):
        """生成测试报告"""
        total_tests = len(self.test_results)
        passed_tests = sum(1 for r in self.test_results if r['success'])
        failed_tests = total_tests - passed_tests
        
        logger.info(f"\n📊 本地测试报告")
        logger.info(f"=" * 40)
        logger.info(f"总测试数: {total_tests}")
        logger.info(f"通过测试: {passed_tests} ✅")
        logger.info(f"失败测试: {failed_tests} ❌")
        logger.info(f"成功率: {(passed_tests/total_tests*100):.1f}%")
        
        if failed_tests > 0:
            logger.info(f"\n❌ 失败的测试:")
            for result in self.test_results:
                if not result['success']:
                    logger.info(f"  - {result['test_name']}: {result['details']}")
                    
        # 保存报告
        report_file = os.path.join(log_dir, f'local_test_report_{datetime.now().strftime("%Y%m%d_%H%M%S")}.json')
        with open(report_file, 'w', encoding='utf-8') as f:
            json.dump({
                'summary': {
                    'total_tests': total_tests,
                    'passed_tests': passed_tests,
                    'failed_tests': failed_tests,
                    'success_rate': passed_tests/total_tests*100 if total_tests > 0 else 0
                },
                'results': self.test_results
            }, f, indent=2, ensure_ascii=False)
            
        logger.info(f"\n📄 详细报告已保存到: {report_file}")

if __name__ == '__main__':
    tester = LocalProxyTester()
    tester.run_tests()