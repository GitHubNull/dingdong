#!/usr/bin/env python3
"""
代理功能全面测试套件
测试各种HTTP请求方法、不同报文格式、不同频率的代理功能
"""

import json
import time
import threading
import urllib.request
import urllib.parse
import urllib.error
import logging
import os
import statistics
import concurrent.futures
from datetime import datetime
from typing import Dict, List, Any, Optional

# 配置日志
log_dir = os.path.join(os.path.dirname(__file__), 'logs')
os.makedirs(log_dir, exist_ok=True)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler(os.path.join(log_dir, f'proxy_test_{datetime.now().strftime("%Y%m%d_%H%M%S")}.log')),
        logging.StreamHandler()
    ]
)

logger = logging.getLogger(__name__)

class ProxyTestSuite:
    """代理功能测试套件"""
    
    def __init__(self):
        self.proxy_host = 'localhost'
        self.proxy_port = 8888
        self.api_host = 'localhost' 
        self.api_port = 8889
        self.test_results = []
        self.performance_data = []
        
        # 代理配置
        self.proxy_handler = urllib.request.ProxyHandler({
            'http': f'http://{self.proxy_host}:{self.proxy_port}',
            'https': f'http://{self.proxy_host}:{self.proxy_port}'
        })
        self.proxy_opener = urllib.request.build_opener(self.proxy_handler)
        
        # 直接访问配置（用于性能对比）
        self.direct_opener = urllib.request.build_opener()
        
        # 性能统计
        self.performance_stats = {
            'proxy_times': [],
            'direct_times': [],
            'latency_tests': [],
            'concurrency_results': []
        }
        
    def log_result(self, test_name: str, success: bool, details: str = "", response_data: Any = None):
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
        
    def check_proxy_status(self) -> bool:
        """检查代理服务器状态"""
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
            
    def start_proxy(self) -> bool:
        """启动代理服务器"""
        try:
            url = f'http://{self.api_host}:{self.api_port}/api/v1/proxy/start'
            req = urllib.request.Request(url, method='POST')
            with urllib.request.urlopen(req) as response:
                data = json.loads(response.read().decode())
                success = response.status == 200
                self.log_result('start_proxy', success, f"启动代理响应: {data}")
                return success
        except Exception as e:
            self.log_result('start_proxy', False, f"启动代理失败: {e}")
            return False
            
    def get_captured_requests(self) -> List[Dict]:
        """获取已捕获的请求"""
        try:
            url = f'http://{self.api_host}:{self.api_port}/api/v1/requests?project_id=1&limit=100'
            with urllib.request.urlopen(url) as response:
                data = json.loads(response.read().decode())
                self.log_result('get_captured_requests', True, f"获取到 {len(data)} 个请求")
                return data
        except Exception as e:
            self.log_result('get_captured_requests', False, f"获取捕获请求失败: {e}")
            return []
            
    def test_http_get(self):
        """测试HTTP GET请求"""
        try:
            url = 'http://httpbin.org/get?test=proxy_get'
            req = urllib.request.Request(url)
            req.add_header('User-Agent', 'ProxyTestSuite/1.0')
            req.add_header('X-Test-Type', 'HTTP-GET')
            
            with self.proxy_opener.open(req) as response:
                data = json.loads(response.read().decode())
                success = response.status == 200 and 'args' in data
                self.log_result('http_get_test', success, 
                              f"GET请求成功，参数: {data.get('args', {})}", data)
        except Exception as e:
            self.log_result('http_get_test', False, f"GET请求失败: {e}")
            
    def test_http_post(self):
        """测试HTTP POST请求"""
        try:
            url = 'http://httpbin.org/post'
            post_data = {
                'test_type': 'proxy_post',
                'timestamp': datetime.now().isoformat(),
                'data': 'this is test post data'
            }
            data = json.dumps(post_data).encode('utf-8')
            
            req = urllib.request.Request(url, data=data)
            req.add_header('Content-Type', 'application/json')
            req.add_header('User-Agent', 'ProxyTestSuite/1.0')
            req.add_header('X-Test-Type', 'HTTP-POST')
            
            with self.proxy_opener.open(req) as response:
                resp_data = json.loads(response.read().decode())
                success = response.status == 200 and 'json' in resp_data
                self.log_result('http_post_test', success,
                              f"POST请求成功，发送数据: {post_data}", resp_data)
        except Exception as e:
            self.log_result('http_post_test', False, f"POST请求失败: {e}")
            
    def test_http_put(self):
        """测试HTTP PUT请求"""
        try:
            url = 'http://httpbin.org/put'
            put_data = {
                'test_type': 'proxy_put',
                'action': 'update',
                'timestamp': datetime.now().isoformat()
            }
            data = json.dumps(put_data).encode('utf-8')
            
            req = urllib.request.Request(url, data=data, method='PUT')
            req.add_header('Content-Type', 'application/json')
            req.add_header('User-Agent', 'ProxyTestSuite/1.0')
            req.add_header('X-Test-Type', 'HTTP-PUT')
            
            with self.proxy_opener.open(req) as response:
                resp_data = json.loads(response.read().decode())
                success = response.status == 200 and 'json' in resp_data
                self.log_result('http_put_test', success,
                              f"PUT请求成功，发送数据: {put_data}", resp_data)
        except Exception as e:
            self.log_result('http_put_test', False, f"PUT请求失败: {e}")
            
    def test_http_delete(self):
        """测试HTTP DELETE请求"""
        try:
            url = 'http://httpbin.org/delete'
            req = urllib.request.Request(url, method='DELETE')
            req.add_header('User-Agent', 'ProxyTestSuite/1.0')
            req.add_header('X-Test-Type', 'HTTP-DELETE')
            req.add_header('Authorization', 'Bearer test-token')
            
            with self.proxy_opener.open(req) as response:
                resp_data = json.loads(response.read().decode())
                success = response.status == 200 and 'headers' in resp_data
                self.log_result('http_delete_test', success,
                              f"DELETE请求成功", resp_data)
        except Exception as e:
            self.log_result('http_delete_test', False, f"DELETE请求失败: {e}")
            
    def test_form_data_post(self):
        """测试表单数据POST请求"""
        try:
            url = 'http://httpbin.org/post'
            form_data = urllib.parse.urlencode({
                'username': 'test_user',
                'password': 'test_password',
                'email': 'test@example.com',
                'submit': 'login'
            }).encode('utf-8')
            
            req = urllib.request.Request(url, data=form_data)
            req.add_header('Content-Type', 'application/x-www-form-urlencoded')
            req.add_header('User-Agent', 'ProxyTestSuite/1.0')
            req.add_header('X-Test-Type', 'FORM-POST')
            
            with self.proxy_opener.open(req) as response:
                resp_data = json.loads(response.read().decode())
                success = response.status == 200 and 'form' in resp_data
                self.log_result('form_data_post_test', success,
                              f"表单POST请求成功，表单数据: {resp_data.get('form', {})}", resp_data)
        except Exception as e:
            self.log_result('form_data_post_test', False, f"表单POST请求失败: {e}")
            
    def test_large_payload(self):
        """测试大负载请求"""
        try:
            url = 'http://httpbin.org/post'
            # 创建约100KB的数据
            large_data = {
                'test_type': 'large_payload',
                'data': 'x' * 100000,  # 100KB的数据
                'timestamp': datetime.now().isoformat()
            }
            data = json.dumps(large_data).encode('utf-8')
            
            req = urllib.request.Request(url, data=data)
            req.add_header('Content-Type', 'application/json')
            req.add_header('User-Agent', 'ProxyTestSuite/1.0')
            req.add_header('X-Test-Type', 'LARGE-PAYLOAD')
            
            start_time = time.time()
            with self.proxy_opener.open(req) as response:
                resp_data = json.loads(response.read().decode())
                duration = time.time() - start_time
                success = response.status == 200 and len(data) > 50000
                self.log_result('large_payload_test', success,
                              f"大负载请求成功，数据大小: {len(data)} bytes，耗时: {duration:.2f}s")
        except Exception as e:
            self.log_result('large_payload_test', False, f"大负载请求失败: {e}")
            
    def test_custom_headers(self):
        """测试自定义请求头"""
        try:
            url = 'http://httpbin.org/headers'
            req = urllib.request.Request(url)
            
            # 添加多个自定义头
            custom_headers = {
                'X-Custom-Header-1': 'custom-value-1',
                'X-Custom-Header-2': 'custom-value-2',
                'X-API-Key': 'test-api-key-12345',
                'X-Client-Version': '1.0.0',
                'Accept-Language': 'zh-CN,en-US',
                'User-Agent': 'ProxyTestSuite/1.0'
            }
            
            for header, value in custom_headers.items():
                req.add_header(header, value)
                
            with self.proxy_opener.open(req) as response:
                resp_data = json.loads(response.read().decode())
                headers = resp_data.get('headers', {})
                success = response.status == 200 and all(
                    headers.get(h) == v for h, v in custom_headers.items()
                )
                self.log_result('custom_headers_test', success,
                              f"自定义头请求成功，验证了 {len(custom_headers)} 个头", resp_data)
        except Exception as e:
            self.log_result('custom_headers_test', False, f"自定义头请求失败: {e}")
            
    def test_concurrent_requests(self, num_threads=5):
        """测试并发请求"""
        results = []
        
        def make_request(thread_id):
            try:
                url = f'http://httpbin.org/get?thread={thread_id}&timestamp={time.time()}'
                req = urllib.request.Request(url)
                req.add_header('User-Agent', f'ProxyTestSuite/1.0-Thread-{thread_id}')
                req.add_header('X-Test-Type', 'CONCURRENT')
                
                start_time = time.time()
                with self.proxy_opener.open(req) as response:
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
        
        success = successful_requests == num_threads
        details = f"并发请求测试: {successful_requests}/{num_threads} 成功，总耗时: {total_duration:.2f}s"
        self.log_result('concurrent_requests_test', success, details, results)
        
    def test_high_frequency_requests(self, num_requests=20, delay=0.1):
        """测试高频率请求"""
        results = []
        
        for i in range(num_requests):
            try:
                url = f'http://httpbin.org/get?request={i}&batch=high_frequency'
                req = urllib.request.Request(url)
                req.add_header('User-Agent', 'ProxyTestSuite/1.0')
                req.add_header('X-Test-Type', 'HIGH-FREQUENCY')
                req.add_header('X-Request-Index', str(i))
                
                start_time = time.time()
                with self.proxy_opener.open(req) as response:
                    data = json.loads(response.read().decode())
                    duration = time.time() - start_time
                    results.append({
                        'index': i,
                        'success': response.status == 200,
                        'duration': duration
                    })
                    
                if delay > 0:
                    time.sleep(delay)
                    
            except Exception as e:
                results.append({
                    'index': i,
                    'success': False,
                    'error': str(e),
                    'duration': 0
                })
                
        successful_requests = sum(1 for r in results if r['success'])
        avg_duration = sum(r['duration'] for r in results if r['success']) / max(successful_requests, 1)
        
        success = successful_requests >= num_requests * 0.9  # 90%成功率
        details = f"高频请求测试: {successful_requests}/{num_requests} 成功，平均耗时: {avg_duration:.3f}s"
        self.log_result('high_frequency_requests_test', success, details, results)
        
    def test_proxy_latency_performance(self):
        """测试代理延迟性能"""
        logger.info("🧪 开始代理延迟性能测试")
        
        # 快速请求延迟测试
        quick_times = []
        for i in range(10):
            try:
                url = f'http://httpbin.org/get?latency_test=true&req_id={i}'
                req = urllib.request.Request(url)
                req.add_header('User-Agent', 'ProxyLatencyTestSuite/1.0')
                req.add_header('X-Test-ID', str(i))
                
                start_time = time.time()
                with self.proxy_opener.open(req, timeout=15) as response:
                    resp_data = response.read().decode()
                    duration = time.time() - start_time
                    
                    if response.status == 200:
                        quick_times.append(duration)
                        
            except Exception as e:
                logger.warning(f"快速延迟测试请求 {i+1} 失败: {e}")
                
        if quick_times:
            avg_quick = statistics.mean(quick_times)
            min_quick = min(quick_times)
            max_quick = max(quick_times)
            
            self.performance_stats['proxy_times'] = quick_times
            
            success = avg_quick < 1.0  # 1秒内认为性能良好
            details = f"代理延迟测试: 平均{avg_quick:.3f}s ({avg_quick*1000:.0f}ms), 范围: {min_quick:.3f}s-{max_quick:.3f}s"
            self.log_result('proxy_latency_test', success, details, {
                'avg_time': avg_quick,
                'min_time': min_quick,
                'max_time': max_quick,
                'all_times': quick_times
            })
        else:
            self.log_result('proxy_latency_test', False, "所有延迟测试请求都失败了")
            
    def test_proxy_vs_direct_performance(self):
        """测试代理 vs 直接访问性能对比"""
        logger.info("🔍 开始代理与直接访问性能对比")
        
        # 直接访问测试
        direct_times = []
        for i in range(5):
            try:
                url = f'http://httpbin.org/get?direct_test=true&req_id={i}'
                req = urllib.request.Request(url)
                req.add_header('User-Agent', 'DirectAccessTestSuite/1.0')
                
                start_time = time.time()
                with self.direct_opener.open(req, timeout=15) as response:
                    resp_data = response.read().decode()
                    duration = time.time() - start_time
                    
                    if response.status == 200:
                        direct_times.append(duration)
                        
            except Exception as e:
                logger.warning(f"直接访问测试请求 {i+1} 失败: {e}")
                
        # 代理访问测试
        proxy_times = []
        for i in range(5):
            try:
                url = f'http://httpbin.org/get?proxy_test=true&req_id={i}'
                req = urllib.request.Request(url)
                req.add_header('User-Agent', 'ProxyAccessTestSuite/1.0')
                
                start_time = time.time()
                with self.proxy_opener.open(req, timeout=15) as response:
                    resp_data = response.read().decode()
                    duration = time.time() - start_time
                    
                    if response.status == 200:
                        proxy_times.append(duration)
                        
            except Exception as e:
                logger.warning(f"代理访问测试请求 {i+1} 失败: {e}")
                
        if direct_times and proxy_times:
            avg_direct = statistics.mean(direct_times)
            avg_proxy = statistics.mean(proxy_times)
            overhead = avg_proxy - avg_direct
            overhead_percent = (overhead / avg_direct) * 100
            
            self.performance_stats['direct_times'] = direct_times
            self.performance_stats['proxy_times'] = proxy_times
            
            success = abs(overhead_percent) < 50  # 开销不超过50%认为可接受
            details = (f"性能对比: 直接{avg_direct:.3f}s, 代理{avg_proxy:.3f}s, "
                      f"开销{overhead:.3f}s ({overhead_percent:+.1f}%)")
            
            self.log_result('proxy_vs_direct_performance', success, details, {
                'avg_direct': avg_direct,
                'avg_proxy': avg_proxy,
                'overhead': overhead,
                'overhead_percent': overhead_percent,
                'direct_times': direct_times,
                'proxy_times': proxy_times
            })
        else:
            self.log_result('proxy_vs_direct_performance', False, "性能对比测试数据不足")
            
    def test_delayed_requests_latency(self):
        """测试有延迟的请求性能"""
        logger.info("⏱️ 开始延迟请求测试")
        
        delay_tests = [1, 2]  # 测试1秒和2秒延迟
        latency_results = []
        
        for delay in delay_tests:
            times = []
            for i in range(3):
                try:
                    url = f'http://httpbin.org/delay/{delay}'
                    req = urllib.request.Request(url)
                    req.add_header('User-Agent', 'DelayedLatencyTestSuite/1.0')
                    
                    start_time = time.time()
                    with self.proxy_opener.open(req, timeout=20) as response:
                        resp_data = response.read().decode()
                        total_time = time.time() - start_time
                        
                        if response.status == 200:
                            times.append(total_time)
                            
                except Exception as e:
                    logger.warning(f"延迟{delay}s测试请求 {i+1} 失败: {e}")
                    
            if times:
                avg_time = statistics.mean(times)
                proxy_overhead = avg_time - delay
                
                latency_results.append({
                    'expected_delay': delay,
                    'avg_time': avg_time,
                    'proxy_overhead': proxy_overhead,
                    'times': times
                })
                
        if latency_results:
            overheads = [r['proxy_overhead'] for r in latency_results]
            avg_overhead = statistics.mean(overheads)
            
            self.performance_stats['latency_tests'] = latency_results
            
            success = avg_overhead < 1.0  # 1秒内开销认为可接受
            details = f"延迟测试: 平均代理开销{avg_overhead:.3f}s"
            
            self.log_result('delayed_requests_latency', success, details, {
                'avg_overhead': avg_overhead,
                'latency_results': latency_results
            })
        else:
            self.log_result('delayed_requests_latency', False, "延迟请求测试失败")
            
    def test_high_concurrency_latency(self, concurrent_requests: int = 30):
        """测试高并发下的延迟性能"""
        logger.info(f"🚀 开始高并发延迟测试: {concurrent_requests}个并发请求")
        
        results = []
        start_total_time = time.time()
        
        def make_concurrent_request(request_id: int) -> Dict:
            try:
                url = f'http://httpbin.org/get?concurrent_id={request_id}&test=high_concurrency_latency'
                req = urllib.request.Request(url)
                req.add_header('User-Agent', f'ConcurrentLatencyTestSuite/1.0-{request_id}')
                req.add_header('X-Request-ID', str(request_id))
                
                start_time = time.time()
                with self.proxy_opener.open(req, timeout=30) as response:
                    duration = time.time() - start_time
                    resp_data = json.loads(response.read().decode())
                    
                    return {
                        'request_id': request_id,
                        'success': True,
                        'status_code': response.status,
                        'duration': duration,
                        'timestamp': time.time()
                    }
            except Exception as e:
                return {
                    'request_id': request_id,
                    'success': False,
                    'error': str(e),
                    'duration': 0,
                    'timestamp': time.time()
                }
                
        # 使用ThreadPoolExecutor进行并发请求
        with concurrent.futures.ThreadPoolExecutor(max_workers=concurrent_requests) as executor:
            future_to_id = {
                executor.submit(make_concurrent_request, i): i 
                for i in range(concurrent_requests)
            }
            
            for future in concurrent.futures.as_completed(future_to_id):
                result = future.result()
                results.append(result)
                
        total_duration = time.time() - start_total_time
        
        # 分析结果
        successful = [r for r in results if r['success']]
        failed = [r for r in results if not r['success']]
        
        if successful:
            response_times = [r['duration'] for r in successful]
            avg_duration = statistics.mean(response_times)
            max_duration = max(response_times)
            min_duration = min(response_times)
            median_duration = statistics.median(response_times)
        else:
            avg_duration = max_duration = min_duration = median_duration = 0
            
        success_rate = len(successful) / concurrent_requests * 100
        
        self.performance_stats['concurrency_results'].append({
            'concurrent_requests': concurrent_requests,
            'successful_requests': len(successful),
            'failed_requests': len(failed),
            'success_rate': success_rate,
            'total_duration': total_duration,
            'avg_response_time': avg_duration,
            'max_response_time': max_duration,
            'min_response_time': min_duration,
            'median_response_time': median_duration
        })
        
        success = success_rate >= 90 and avg_duration < 2.0  # 90%成功率且平均响应时间2秒内
        details = (f"高并发延迟测试: {len(successful)}/{concurrent_requests} 成功 "
                  f"({success_rate:.1f}%), 平均响应: {avg_duration:.3f}s, "
                  f"中位数: {median_duration:.3f}s")
                  
        self.log_result('high_concurrency_latency', success, details, {
            'concurrent_requests': concurrent_requests,
            'successful_requests': len(successful),
            'failed_requests': len(failed),
            'success_rate': success_rate,
            'total_duration': total_duration,
            'avg_response_time': avg_duration,
            'max_response_time': max_duration,
            'min_response_time': min_duration,
            'median_response_time': median_duration,
            'response_times': response_times if successful else []
        })
        
    def test_error_scenarios(self):
        """测试错误场景"""
        # 测试无效URL
        try:
            url = 'http://invalid-domain-that-does-not-exist.com/test'
            req = urllib.request.Request(url)
            req.add_header('User-Agent', 'ProxyTestSuite/1.0')
            
            with self.proxy_opener.open(req) as response:
                self.log_result('error_invalid_domain', False, "无效域名应该失败但却成功了")
        except Exception as e:
            self.log_result('error_invalid_domain', True, f"无效域名正确失败: {e}")
            
        # 测试超时
        try:
            url = 'http://httpbin.org/delay/10'  # 10秒延迟
            req = urllib.request.Request(url)
            req.add_header('User-Agent', 'ProxyTestSuite/1.0')
            
            # 设置短超时
            with self.proxy_opener.open(req, timeout=2) as response:
                self.log_result('error_timeout', False, "超时请求应该失败但却成功了")
        except urllib.error.URLError as e:
            self.log_result('error_timeout', True, f"超时请求正确失败: {e}")
        except Exception as e:
            self.log_result('error_timeout', True, f"超时请求失败: {e}")
            
    def verify_proxy_capture(self):
        """验证代理捕获功能"""
        # 等待一段时间让代理捕获请求
        time.sleep(2)
        
        captured_requests = self.get_captured_requests()
        
        if not captured_requests:
            self.log_result('proxy_capture_verification', False, "未捕获到任何请求")
            return
            
        # 分析捕获的请求
        methods = set()
        hosts = set()
        headers_found = []
        
        for req in captured_requests:
            methods.add(req.get('method', ''))
            hosts.add(req.get('host', ''))
            headers = req.get('headers', {})
            if 'X-Test-Type' in headers:
                headers_found.append(headers['X-Test-Type'])
                
        success = len(captured_requests) >= 5 and len(methods) >= 3
        details = f"捕获了 {len(captured_requests)} 个请求，方法: {list(methods)}, 主机: {list(hosts)}"
        
        self.log_result('proxy_capture_verification', success, details, {
            'total_requests': len(captured_requests),
            'methods': list(methods),
            'hosts': list(hosts),
            'test_headers': headers_found
        })
        
    def run_all_tests(self):
        """运行所有测试"""
        logger.info("🚀 开始代理功能全面测试")
        
        # 检查并启动代理
        if not self.check_proxy_status():
            if not self.start_proxy():
                logger.error("❌ 无法启动代理服务器，测试终止")
                return
            time.sleep(1)  # 等待代理启动
            
        # 运行各种测试
        logger.info("📋 开始HTTP方法测试")
        self.test_http_get()
        self.test_http_post()
        self.test_http_put()
        self.test_http_delete()
        
        logger.info("📋 开始数据格式测试")
        self.test_form_data_post()
        self.test_large_payload()
        self.test_custom_headers()
        
        logger.info("📋 开始性能和并发测试")
        self.test_concurrent_requests()
        self.test_high_frequency_requests()
        
        logger.info("📋 开始延迟和性能分析测试")
        self.test_proxy_latency_performance()
        self.test_proxy_vs_direct_performance()
        self.test_delayed_requests_latency()
        self.test_high_concurrency_latency()
        
        logger.info("📋 开始错误场景测试")
        self.test_error_scenarios()
        
        logger.info("📋 验证代理捕获功能")
        self.verify_proxy_capture()
        
        # 生成测试报告
        self.generate_report()
        
    def generate_report(self):
        """生成测试报告"""
        total_tests = len(self.test_results)
        passed_tests = sum(1 for r in self.test_results if r['success'])
        failed_tests = total_tests - passed_tests
        
        logger.info(f"\n📊 测试报告")
        logger.info(f"=" * 50)
        logger.info(f"总测试数: {total_tests}")
        logger.info(f"通过测试: {passed_tests} ✅")
        logger.info(f"失败测试: {failed_tests} ❌")
        logger.info(f"成功率: {(passed_tests/total_tests*100):.1f}%")
        
        # 性能统计报告
        self.generate_performance_summary()
        
        if failed_tests > 0:
            logger.info(f"\n❌ 失败的测试:")
            for result in self.test_results:
                if not result['success']:
                    logger.info(f"  - {result['test_name']}: {result['details']}")
                    
        # 保存详细报告到文件
        report_file = os.path.join(log_dir, f'test_report_{datetime.now().strftime("%Y%m%d_%H%M%S")}.json')
        with open(report_file, 'w', encoding='utf-8') as f:
            json.dump({
                'test_info': {
                    'timestamp': datetime.now().isoformat(),
                    'proxy_host': self.proxy_host,
                    'proxy_port': self.proxy_port,
                    'test_suite': 'ProxyTestSuite'
                },
                'summary': {
                    'total_tests': total_tests,
                    'passed_tests': passed_tests,
                    'failed_tests': failed_tests,
                    'success_rate': passed_tests/total_tests*100
                },
                'performance_stats': self.performance_stats,
                'results': self.test_results
            }, f, indent=2, ensure_ascii=False)
            
        logger.info(f"\n📄 详细报告已保存到: {report_file}")
        
    def generate_performance_summary(self):
        """生成性能统计摘要"""
        logger.info(f"\n📈 性能统计摘要")
        logger.info(f"=" * 50)
        
        # 代理延迟统计
        if self.performance_stats['proxy_times']:
            proxy_times = self.performance_stats['proxy_times']
            avg_proxy = statistics.mean(proxy_times)
            logger.info(f"代理平均延迟: {avg_proxy:.3f}s ({avg_proxy*1000:.0f}ms)")
            logger.info(f"延迟范围: {min(proxy_times):.3f}s - {max(proxy_times):.3f}s")
            
        # 直接访问对比
        if self.performance_stats['direct_times'] and self.performance_stats['proxy_times']:
            direct_avg = statistics.mean(self.performance_stats['direct_times'])
            proxy_avg = statistics.mean(self.performance_stats['proxy_times'])
            overhead = proxy_avg - direct_avg
            overhead_percent = (overhead / direct_avg) * 100
            
            logger.info(f"直接访问平均: {direct_avg:.3f}s")
            logger.info(f"代理访问平均: {proxy_avg:.3f}s")
            logger.info(f"代理开销: {overhead:.3f}s ({overhead_percent:+.1f}%)")
            
        # 延迟测试统计
        if self.performance_stats['latency_tests']:
            overheads = []
            for test in self.performance_stats['latency_tests']:
                overheads.append(test['proxy_overhead'])
                logger.info(f"{test['expected_delay']}s延迟测试: 实际{test['avg_time']:.3f}s (开销{test['proxy_overhead']:.3f}s)")
            
            if overheads:
                avg_overhead = statistics.mean(overheads)
                logger.info(f"平均代理开销: {avg_overhead:.3f}s")
                
        # 并发测试统计
        if self.performance_stats['concurrency_results']:
            for result in self.performance_stats['concurrency_results']:
                logger.info(f"{result['concurrent_requests']}并发测试: "
                          f"{result['success_rate']:.1f}%成功率, "
                          f"平均响应{result['avg_response_time']:.3f}s, "
                          f"中位数{result['median_response_time']:.3f}s")

if __name__ == '__main__':
    test_suite = ProxyTestSuite()
    test_suite.run_all_tests()