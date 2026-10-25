#!/usr/bin/env python3
"""
使用内网httpbin服务器的代理功能测试
测试目标: 可配置的测试服务器地址
"""

import json
import time
import urllib.request
import urllib.parse
import urllib.error
import logging
import os
import threading
from datetime import datetime
try:
    from test_config import get_test_server_url, get_proxy_url, get_api_url, TEST_CONFIG
except ImportError:
    # 如果没有配置文件，使用默认配置
    def get_test_server_url():
        return os.environ.get('TEST_SERVER_URL', 'http://192.168.31.169:8080')
    def get_proxy_url():
        return 'http://localhost:8888'
    def get_api_url():
        return 'http://localhost:8889'
    TEST_CONFIG = {'timeout': 10, 'concurrent_threads': 5, 'retry_count': 3}

# 配置日志
log_dir = os.path.join(os.path.dirname(__file__), 'logs')
os.makedirs(log_dir, exist_ok=True)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler(os.path.join(log_dir, f'internal_test_{datetime.now().strftime("%Y%m%d_%H%M%S")}.log')),
        logging.StreamHandler()
    ]
)

logger = logging.getLogger(__name__)

class InternalNetworkProxyTester:
    """内网httpbin代理测试器"""
    
    def __init__(self, test_server_url=None):
        # 可配置的测试服务器地址
        self.httpbin_base = test_server_url or get_test_server_url()
        
        # 从配置中获取代理和API地址
        proxy_url = get_proxy_url()
        api_url = get_api_url()
        
        # 解析URL
        from urllib.parse import urlparse
        proxy_parsed = urlparse(proxy_url)
        api_parsed = urlparse(api_url)
        
        self.proxy_host = proxy_parsed.hostname
        self.proxy_port = proxy_parsed.port
        self.api_host = api_parsed.hostname
        self.api_port = api_parsed.port
        
        self.test_results = []
        
        # 设置代理
        self.proxy_handler = urllib.request.ProxyHandler({
            'http': f'http://{self.proxy_host}:{self.proxy_port}'
        })
        self.proxy_opener = urllib.request.build_opener(self.proxy_handler)
        
    def log_result(self, test_name: str, success: bool, details: str = "", response_data: any = None):
        """记录测试结果"""
        result = {
            'timestamp': datetime.now().isoformat(),
            'test_name': test_name,
            'success': success,
            'details': details,
            'response_data': response_data
        }
        self.test_results.append(result)
        
        status = "✅ PASS" if success else "❌ FAIL"
        logger.info(f"{status} - {test_name}: {details}")
        
    def check_httpbin_availability(self):
        """检查内网httpbin服务是否可用"""
        try:
            url = f'{self.httpbin_base}/api/test'
            with urllib.request.urlopen(url, timeout=5) as response:
                data = json.loads(response.read().decode())
                success = response.status == 200 and 'data' in data
                self.log_result('httpbin_availability', success, f"内网httpbin服务可用: {url}")
                return success
        except Exception as e:
            self.log_result('httpbin_availability', False, f"内网httpbin服务不可用: {e}")
            return False
            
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
            
    def start_proxy_if_needed(self):
        """如果需要则启动代理"""
        if not self.check_proxy_status():
            try:
                url = f'http://{self.api_host}:{self.api_port}/api/v1/proxy/start'
                req = urllib.request.Request(url, method='POST')
                with urllib.request.urlopen(req) as response:
                    data = json.loads(response.read().decode())
                    success = response.status == 200
                    self.log_result('start_proxy', success, f"启动代理: {data}")
                    return success
            except Exception as e:
                self.log_result('start_proxy', False, f"启动代理失败: {e}")
                return False
        return True
        
    def test_get_request(self):
        """测试GET请求"""
        try:
            url = f'{self.httpbin_base}/api/test?test=proxy_get&timestamp={int(time.time())}'
            req = urllib.request.Request(url)
            req.add_header('User-Agent', 'InternalProxyTester/1.0')
            req.add_header('X-Test-Type', 'INTERNAL-GET')
            req.add_header('X-Test-Source', 'Goditing-Proxy')
            
            start_time = time.time()
            with self.proxy_opener.open(req, timeout=TEST_CONFIG['timeout']) as response:
                data = json.loads(response.read().decode())
                duration = time.time() - start_time
                
                success = response.status == 200 and 'data' in data
                request_data = data.get('data', {})
                headers = request_data.get('headers', {})
                
                self.log_result('get_request_test', success, 
                              f"GET请求成功，参数: {request_data.get('query', {})}, 耗时: {duration:.3f}s", data)
        except Exception as e:
            self.log_result('get_request_test', False, f"GET请求失败: {e}")
            
    def test_post_json(self):
        """测试POST JSON请求"""
        try:
            url = f'{self.httpbin_base}/post'
            post_data = {
                'test_type': 'proxy_post_json',
                'timestamp': datetime.now().isoformat(),
                'data': 'internal network proxy test',
                'proxy_server': f'{self.proxy_host}:{self.proxy_port}'
            }
            data = json.dumps(post_data).encode('utf-8')
            
            req = urllib.request.Request(url, data=data)
            req.add_header('Content-Type', 'application/json')
            req.add_header('User-Agent', 'InternalProxyTester/1.0')
            req.add_header('X-Test-Type', 'INTERNAL-POST-JSON')
            
            start_time = time.time()
            with self.proxy_opener.open(req, timeout=TEST_CONFIG['timeout']) as response:
                resp_data = json.loads(response.read().decode())
                duration = time.time() - start_time
                
                success = response.status == 200 and 'json' in resp_data
                json_received = resp_data.get('json', {})
                
                self.log_result('post_json_test', success,
                              f"POST JSON成功，数据匹配: {json_received.get('test_type') == post_data['test_type']}, 耗时: {duration:.3f}s", 
                              resp_data)
        except Exception as e:
            self.log_result('post_json_test', False, f"POST JSON失败: {e}")
            
    def test_post_form(self):
        """测试POST表单请求"""
        try:
            url = f'{self.httpbin_base}/post'
            form_data = urllib.parse.urlencode({
                'username': 'test_user',
                'action': 'login',
                'timestamp': int(time.time()),
                'source': 'internal_proxy_test'
            }).encode('utf-8')
            
            req = urllib.request.Request(url, data=form_data)
            req.add_header('Content-Type', 'application/x-www-form-urlencoded')
            req.add_header('User-Agent', 'InternalProxyTester/1.0')
            req.add_header('X-Test-Type', 'INTERNAL-POST-FORM')
            
            start_time = time.time()
            with self.proxy_opener.open(req, timeout=TEST_CONFIG['timeout']) as response:
                resp_data = json.loads(response.read().decode())
                duration = time.time() - start_time
                
                success = response.status == 200 and 'form' in resp_data
                form_received = resp_data.get('form', {})
                
                self.log_result('post_form_test', success,
                              f"POST表单成功，表单数据: {form_received}, 耗时: {duration:.3f}s",
                              resp_data)
        except Exception as e:
            self.log_result('post_form_test', False, f"POST表单失败: {e}")
            
    def test_put_request(self):
        """测试PUT请求"""
        try:
            url = f'{self.httpbin_base}/put'
            put_data = json.dumps({
                'action': 'update',
                'resource_id': 12345,
                'timestamp': datetime.now().isoformat(),
                'test_source': 'internal_proxy'
            }).encode('utf-8')
            
            req = urllib.request.Request(url, data=put_data, method='PUT')
            req.add_header('Content-Type', 'application/json')
            req.add_header('User-Agent', 'InternalProxyTester/1.0')
            req.add_header('X-Test-Type', 'INTERNAL-PUT')
            
            start_time = time.time()
            with self.proxy_opener.open(req, timeout=TEST_CONFIG['timeout']) as response:
                resp_data = json.loads(response.read().decode())
                duration = time.time() - start_time
                
                success = response.status == 200 and 'json' in resp_data
                self.log_result('put_request_test', success,
                              f"PUT请求成功，耗时: {duration:.3f}s", resp_data)
        except Exception as e:
            self.log_result('put_request_test', False, f"PUT请求失败: {e}")
            
    def test_delete_request(self):
        """测试DELETE请求"""
        try:
            url = f'{self.httpbin_base}/delete'
            req = urllib.request.Request(url, method='DELETE')
            req.add_header('User-Agent', 'InternalProxyTester/1.0')
            req.add_header('X-Test-Type', 'INTERNAL-DELETE')
            req.add_header('Authorization', 'Bearer internal-test-token')
            
            start_time = time.time()
            with self.proxy_opener.open(req, timeout=TEST_CONFIG['timeout']) as response:
                resp_data = json.loads(response.read().decode())
                duration = time.time() - start_time
                
                success = response.status == 200 and 'headers' in resp_data
                self.log_result('delete_request_test', success,
                              f"DELETE请求成功，耗时: {duration:.3f}s", resp_data)
        except Exception as e:
            self.log_result('delete_request_test', False, f"DELETE请求失败: {e}")
            
    def test_status_codes(self):
        """测试不同状态码"""
        status_codes = [200, 201, 400, 404, 500]
        
        for status_code in status_codes:
            try:
                url = f'{self.httpbin_base}/status/{status_code}'
                req = urllib.request.Request(url)
                req.add_header('User-Agent', 'InternalProxyTester/1.0')
                req.add_header('X-Test-Type', f'STATUS-{status_code}')
                
                try:
                    with self.proxy_opener.open(req, timeout=TEST_CONFIG['timeout']) as response:
                        success = response.status == status_code
                        self.log_result(f'status_{status_code}_test', success,
                                      f"状态码 {status_code} 正确返回")
                except urllib.error.HTTPError as e:
                    # 4xx和5xx状态码会抛出HTTPError，这是正常的
                    success = e.status == status_code
                    self.log_result(f'status_{status_code}_test', success,
                                  f"状态码 {status_code} 正确返回 (HTTPError)")
                    
            except Exception as e:
                self.log_result(f'status_{status_code}_test', False, 
                              f"状态码 {status_code} 测试失败: {e}")
                
    def test_concurrent_requests(self, num_threads=5):
        """测试并发请求"""
        results = []
        
        def make_request(thread_id):
            try:
                url = f'{self.httpbin_base}/get?thread={thread_id}&timestamp={time.time()}'
                req = urllib.request.Request(url)
                req.add_header('User-Agent', f'InternalProxyTester/1.0-Thread-{thread_id}')
                req.add_header('X-Test-Type', 'CONCURRENT')
                req.add_header('X-Thread-ID', str(thread_id))
                
                start_time = time.time()
                with self.proxy_opener.open(req, timeout=15) as response:
                    data = json.loads(response.read().decode())
                    duration = time.time() - start_time
                    results.append({
                        'thread_id': thread_id,
                        'success': response.status == 200,
                        'duration': duration,
                        'url': data.get('url', '')
                    })
            except Exception as e:
                results.append({
                    'thread_id': thread_id,
                    'success': False,
                    'error': str(e),
                    'duration': 0
                })
                
        # 创建并启动线程
        threads = []
        start_time = time.time()
        
        for i in range(num_threads):
            thread = threading.Thread(target=make_request, args=(i,))
            threads.append(thread)
            thread.start()
            
        # 等待所有线程完成
        for thread in threads:
            thread.join()
            
        total_duration = time.time() - start_time
        successful_requests = sum(1 for r in results if r['success'])
        avg_duration = sum(r['duration'] for r in results if r['success']) / max(successful_requests, 1)
        
        success = successful_requests >= num_threads * 0.8  # 80%成功率
        details = f"并发请求: {successful_requests}/{num_threads} 成功，总耗时: {total_duration:.2f}s，平均: {avg_duration:.3f}s"
        self.log_result('concurrent_requests_test', success, details, results)
        
    def verify_proxy_capture(self):
        """验证代理捕获功能"""
        try:
            # 等待数据捕获
            time.sleep(2)
            
            url = f'http://{self.api_host}:{self.api_port}/api/v1/requests?project_id=1&limit=20'
            with urllib.request.urlopen(url) as response:
                captured_requests = json.loads(response.read().decode())
                
                if not captured_requests:
                    self.log_result('capture_verification', False, "未捕获到任何请求")
                    return
                    
                # 查找测试服务器请求
                server_host = self.httpbin_base.replace('http://', '').replace('https://', '')
                internal_requests = [r for r in captured_requests 
                                   if server_host in r.get('host', '')]
                
                # 分析捕获的请求
                methods = set(r.get('method', '') for r in internal_requests)
                test_headers = [r.get('headers', {}).get('X-Test-Type', '') 
                              for r in internal_requests if r.get('headers', {}).get('X-Test-Type')]
                
                success = len(internal_requests) >= 5
                details = f"捕获验证: 找到 {len(internal_requests)} 个内网请求，方法: {list(methods)}, 测试头: {len(test_headers)} 个"
                
                self.log_result('capture_verification', success, details, {
                    'total_requests': len(captured_requests),
                    'internal_requests': len(internal_requests),
                    'methods': list(methods),
                    'test_headers': test_headers[:5]  # 只显示前5个
                })
                
        except Exception as e:
            self.log_result('capture_verification', False, f"捕获验证失败: {e}")
            
    def run_all_tests(self):
        """运行所有测试"""
        logger.info("🚀 开始内网httpbin代理功能测试")
        logger.info(f"测试目标: {self.httpbin_base}")
        
        # 检查前置条件
        if not self.check_httpbin_availability():
            logger.error("❌ 内网httpbin服务不可用，测试终止")
            return False
            
        if not self.start_proxy_if_needed():
            logger.error("❌ 代理启动失败，测试终止")
            return False
            
        # 运行基本功能测试
        logger.info("📋 开始HTTP方法测试")
        self.test_get_request()
        self.test_post_json()
        self.test_post_form()
        self.test_put_request()
        self.test_delete_request()
        
        # 运行状态码测试
        logger.info("📋 开始状态码测试")
        self.test_status_codes()
        
        # 运行并发测试
        logger.info("📋 开始并发测试")
        self.test_concurrent_requests()
        
        # 验证捕获功能
        logger.info("📋 验证捕获功能")
        self.verify_proxy_capture()
        
        # 生成报告
        self.generate_report()
        
        return True
        
    def generate_report(self):
        """生成测试报告"""
        total_tests = len(self.test_results)
        passed_tests = sum(1 for r in self.test_results if r['success'])
        failed_tests = total_tests - passed_tests
        
        logger.info(f"\n📊 内网httpbin代理测试报告")
        logger.info(f"=" * 50)
        logger.info(f"测试目标: {self.httpbin_base}")
        logger.info(f"总测试数: {total_tests}")
        logger.info(f"通过测试: {passed_tests} ✅")
        logger.info(f"失败测试: {failed_tests} ❌")
        logger.info(f"成功率: {(passed_tests/total_tests*100):.1f}%")
        
        if failed_tests > 0:
            logger.info(f"\n❌ 失败的测试:")
            for result in self.test_results:
                if not result['success']:
                    logger.info(f"  - {result['test_name']}: {result['details']}")
                    
        # 保存详细报告
        report_file = os.path.join(log_dir, f'internal_test_report_{datetime.now().strftime("%Y%m%d_%H%M%S")}.json')
        with open(report_file, 'w', encoding='utf-8') as f:
            json.dump({
                'summary': {
                    'test_target': self.httpbin_base,
                    'total_tests': total_tests,
                    'passed_tests': passed_tests,
                    'failed_tests': failed_tests,
                    'success_rate': passed_tests/total_tests*100 if total_tests > 0 else 0
                },
                'results': self.test_results
            }, f, indent=2, ensure_ascii=False)
            
        logger.info(f"\n📄 详细报告已保存到: {report_file}")

if __name__ == '__main__':
    import sys
    
    # 支持命令行参数
    test_server_url = None
    if len(sys.argv) > 1:
        test_server_url = sys.argv[1]
    
    tester = InternalNetworkProxyTester(test_server_url)
    print(f"使用测试服务器: {tester.httpbin_base}")
    tester.run_all_tests()