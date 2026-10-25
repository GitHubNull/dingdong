#!/usr/bin/env python3
"""
专门测试GET请求的代理功能
验证GET请求的各种场景是否都能正常工作
"""

import json
import time
import urllib.request
import urllib.parse
import urllib.error
import logging
import os
from datetime import datetime

# 配置日志
log_dir = os.path.join(os.path.dirname(__file__), 'logs')
os.makedirs(log_dir, exist_ok=True)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler(os.path.join(log_dir, f'get_only_test_{datetime.now().strftime("%Y%m%d_%H%M%S")}.log')),
        logging.StreamHandler()
    ]
)

logger = logging.getLogger(__name__)

class GetOnlyProxyTester:
    """专门测试GET请求的代理功能"""
    
    def __init__(self):
        self.proxy_host = 'localhost'
        self.proxy_port = 8888
        self.api_host = 'localhost'
        self.api_port = 8889
        self.httpbin_base = 'http://192.168.31.169:8181'
        self.test_results = []
        
        # 设置代理
        self.proxy_handler = urllib.request.ProxyHandler({
            'http': f'http://{self.proxy_host}:{self.proxy_port}'
        })
        self.proxy_opener = urllib.request.build_opener(self.proxy_handler)
        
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
        
    def test_simple_get(self):
        """测试简单GET请求"""
        try:
            url = f'{self.httpbin_base}/get'
            req = urllib.request.Request(url)
            req.add_header('User-Agent', 'GetOnlyTester/1.0')
            
            start_time = time.time()
            with self.proxy_opener.open(req, timeout=5) as response:
                data = json.loads(response.read().decode())
                duration = time.time() - start_time
                
                success = response.status == 200
                self.log_result('simple_get', success, f"简单GET成功，耗时: {duration:.3f}s")
        except Exception as e:
            self.log_result('simple_get', False, f"简单GET失败: {e}")
            
    def test_get_with_params(self):
        """测试带参数的GET请求"""
        try:
            params = urllib.parse.urlencode({
                'param1': 'value1',
                'param2': 'value2',
                'timestamp': int(time.time()),
                'test': 'get_with_params'
            })
            url = f'{self.httpbin_base}/get?{params}'
            req = urllib.request.Request(url)
            req.add_header('User-Agent', 'GetOnlyTester/1.0')
            
            start_time = time.time()
            with self.proxy_opener.open(req, timeout=5) as response:
                data = json.loads(response.read().decode())
                duration = time.time() - start_time
                
                args = data.get('args', {})
                success = response.status == 200 and len(args) >= 4
                self.log_result('get_with_params', success, f"带参数GET成功，参数数量: {len(args)}, 耗时: {duration:.3f}s")
        except Exception as e:
            self.log_result('get_with_params', False, f"带参数GET失败: {e}")
            
    def test_get_with_headers(self):
        """测试带自定义头的GET请求"""
        try:
            url = f'{self.httpbin_base}/headers'
            req = urllib.request.Request(url)
            
            # 添加多种自定义头
            custom_headers = {
                'X-Custom-Header': 'custom-value',
                'X-API-Key': 'test-key-123',
                'Accept': 'application/json',
                'User-Agent': 'GetOnlyTester/1.0'
            }
            
            for header, value in custom_headers.items():
                req.add_header(header, value)
                
            start_time = time.time()
            with self.proxy_opener.open(req, timeout=5) as response:
                data = json.loads(response.read().decode())
                duration = time.time() - start_time
                
                headers = data.get('headers', {})
                matched_headers = sum(1 for h, v in custom_headers.items() if headers.get(h) == v)
                
                success = response.status == 200 and matched_headers >= 3
                self.log_result('get_with_headers', success, 
                              f"自定义头GET成功，匹配头数: {matched_headers}/{len(custom_headers)}, 耗时: {duration:.3f}s")
        except Exception as e:
            self.log_result('get_with_headers', False, f"自定义头GET失败: {e}")
            
    def test_get_different_paths(self):
        """测试不同路径的GET请求"""
        paths = ['/get', '/headers', '/ip', '/user-agent']
        
        for path in paths:
            try:
                url = f'{self.httpbin_base}{path}'
                req = urllib.request.Request(url)
                req.add_header('User-Agent', 'GetOnlyTester/1.0')
                req.add_header('X-Test-Path', path)
                
                start_time = time.time()
                with self.proxy_opener.open(req, timeout=5) as response:
                    duration = time.time() - start_time
                    success = response.status == 200
                    self.log_result(f'get_path_{path.replace("/", "_")}', success, 
                                  f"路径 {path} GET成功，耗时: {duration:.3f}s")
            except Exception as e:
                self.log_result(f'get_path_{path.replace("/", "_")}', False, 
                              f"路径 {path} GET失败: {e}")
                
    def test_rapid_get_requests(self):
        """测试快速连续GET请求"""
        success_count = 0
        total_requests = 10
        
        for i in range(total_requests):
            try:
                url = f'{self.httpbin_base}/get?rapid_test={i}&timestamp={time.time()}'
                req = urllib.request.Request(url)
                req.add_header('User-Agent', 'GetOnlyTester/1.0')
                req.add_header('X-Request-Index', str(i))
                
                with self.proxy_opener.open(req, timeout=5) as response:
                    if response.status == 200:
                        success_count += 1
                        
                time.sleep(0.1)  # 100ms间隔
                
            except Exception as e:
                logger.debug(f"快速请求 {i} 失败: {e}")
                
        success = success_count >= total_requests * 0.8  # 80%成功率
        self.log_result('rapid_get_requests', success, 
                       f"快速GET请求: {success_count}/{total_requests} 成功")
        
    def verify_all_captures(self):
        """验证所有请求都被正确捕获"""
        try:
            # 等待数据捕获
            time.sleep(2)
            
            url = f'http://{self.api_host}:{self.api_port}/api/v1/requests?project_id=1&limit=50'
            with urllib.request.urlopen(url) as response:
                captured_requests = json.loads(response.read().decode())
                
                # 查找本次测试的请求（最近5分钟）
                recent_time = time.time() - 300  # 5分钟前
                test_requests = [
                    r for r in captured_requests 
                    if '192.168.31.169:8181' in r.get('host', '') and 
                    'GetOnlyTester' in str(r.get('headers', {}))
                ]
                
                # 分析捕获的请求
                paths = set()
                headers_count = 0
                
                for req in test_requests:
                    paths.add(req.get('path', ''))
                    headers = req.get('headers', {})
                    if any(h.startswith('X-') for h in headers.keys()):
                        headers_count += 1
                
                success = len(test_requests) >= 10  # 至少捕获10个测试请求
                details = f"捕获验证: {len(test_requests)} 个测试请求，{len(paths)} 个不同路径，{headers_count} 个包含自定义头"
                
                self.log_result('capture_verification', success, details)
                
                # 显示捕获的请求详情
                logger.info(f"捕获的路径: {sorted(paths)}")
                
        except Exception as e:
            self.log_result('capture_verification', False, f"捕获验证失败: {e}")
            
    def run_all_tests(self):
        """运行所有GET测试"""
        logger.info("🚀 开始GET请求专项测试")
        logger.info(f"测试目标: {self.httpbin_base}")
        
        # 运行各种GET测试
        self.test_simple_get()
        self.test_get_with_params()
        self.test_get_with_headers()
        self.test_get_different_paths()
        self.test_rapid_get_requests()
        
        # 验证捕获
        self.verify_all_captures()
        
        # 生成报告
        self.generate_report()
        
    def generate_report(self):
        """生成测试报告"""
        total_tests = len(self.test_results)
        passed_tests = sum(1 for r in self.test_results if r['success'])
        failed_tests = total_tests - passed_tests
        
        logger.info(f"\n📊 GET请求专项测试报告")
        logger.info(f"=" * 40)
        logger.info(f"测试目标: {self.httpbin_base}")
        logger.info(f"总测试数: {total_tests}")
        logger.info(f"通过测试: {passed_tests} ✅")
        logger.info(f"失败测试: {failed_tests} ❌")
        logger.info(f"成功率: {(passed_tests/total_tests*100):.1f}%")
        
        if passed_tests == total_tests:
            logger.info(f"\n🎉 所有GET请求测试通过！代理功能对GET请求完全正常！")
        elif passed_tests >= total_tests * 0.8:
            logger.info(f"\n✅ GET请求测试基本通过，代理功能对GET请求基本正常")
        else:
            logger.info(f"\n⚠️ GET请求测试存在问题")
            
        if failed_tests > 0:
            logger.info(f"\n❌ 失败的测试:")
            for result in self.test_results:
                if not result['success']:
                    logger.info(f"  - {result['test_name']}: {result['details']}")

if __name__ == '__main__':
    tester = GetOnlyProxyTester()
    tester.run_all_tests()