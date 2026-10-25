#!/usr/bin/env python3
"""
数据一致性测试脚本
测试前后端数据同步、避免重复和冲突
"""

import json
import time
import urllib.request
import urllib.parse
import logging
import os
import threading
from datetime import datetime

# 配置日志
log_dir = os.path.join(os.path.dirname(__file__), 'logs')
os.makedirs(log_dir, exist_ok=True)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler(os.path.join(log_dir, f'data_consistency_test_{datetime.now().strftime("%Y%m%d_%H%M%S")}.log')),
        logging.StreamHandler()
    ]
)

logger = logging.getLogger(__name__)

class DataConsistencyTester:
    """数据一致性测试器"""
    
    def __init__(self):
        self.proxy_host = 'localhost'
        self.proxy_port = 8888
        self.api_host = 'localhost'
        self.api_port = 8889
        self.test_results = []
        
        # 代理配置
        self.proxy_handler = urllib.request.ProxyHandler({
            'http': f'http://{self.proxy_host}:{self.proxy_port}',
            'https': f'http://{self.proxy_host}:{self.proxy_port}'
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
        
    def get_backend_requests_count(self):
        """获取后端请求总数"""
        try:
            url = f'http://{self.api_host}:{self.api_port}/api/v1/requests?project_id=1&limit=1000'
            with urllib.request.urlopen(url) as response:
                data = json.loads(response.read().decode())
                return len(data) if data else 0
        except Exception as e:
            logger.error(f"获取后端请求数失败: {e}")
            return -1
            
    def get_latest_backend_requests(self, limit=10):
        """获取最新的后端请求"""
        try:
            url = f'http://{self.api_host}:{self.api_port}/api/v1/requests?project_id=1&limit={limit}'
            with urllib.request.urlopen(url) as response:
                data = json.loads(response.read().decode())
                return data if data else []
        except Exception as e:
            logger.error(f"获取最新后端请求失败: {e}")
            return []
            
    def send_test_request(self, test_id):
        """发送测试请求"""
        try:
            url = f'http://192.168.31.169:8080/api/test?test_id={test_id}&timestamp={time.time()}'
            req = urllib.request.Request(url)
            req.add_header('User-Agent', 'DataConsistencyTester/1.0')
            req.add_header('X-Test-Purpose', 'data-consistency')
            req.add_header('X-Test-ID', str(test_id))
            
            start_time = time.time()
            with self.proxy_opener.open(req, timeout=10) as response:
                duration = time.time() - start_time
                return {
                    'id': test_id,
                    'url': url,
                    'status': response.status,
                    'duration': duration,
                    'timestamp': start_time
                }
        except Exception as e:
            logger.error(f"发送测试请求失败: {e}")
            return None
            
    def test_data_increment_consistency(self):
        """测试数据增量一致性"""
        logger.info("🔄 测试数据增量一致性")
        
        # 记录初始状态
        initial_count = self.get_backend_requests_count()
        if initial_count < 0:
            self.log_result('data_increment_consistency', False, "无法获取初始请求数")
            return
            
        logger.info(f"初始请求数: {initial_count}")
        
        # 发送一组测试请求
        test_requests = []
        num_requests = 5
        
        for i in range(num_requests):
            request_info = self.send_test_request(f"consistency_{i}")
            if request_info:
                test_requests.append(request_info)
                time.sleep(0.5)  # 短暂间隔
                
        # 等待数据处理
        time.sleep(3)
        
        # 检查最终计数
        final_count = self.get_backend_requests_count()
        expected_count = initial_count + len(test_requests)
        
        if final_count == expected_count:
            self.log_result('data_increment_consistency', True, 
                          f"数据增量一致: 初始{initial_count} + 新增{len(test_requests)} = 最终{final_count}")
        else:
            self.log_result('data_increment_consistency', False, 
                          f"数据增量不一致: 期望{expected_count}, 实际{final_count}")
            
    def test_duplicate_prevention(self):
        """测试重复数据防止"""
        logger.info("🔄 测试重复数据防止")
        
        # 记录测试前的最新请求
        before_requests = self.get_latest_backend_requests(20)
        before_ids = [req['id'] for req in before_requests]
        
        # 快速发送多个请求
        unique_test_id = f"duplicate_test_{int(time.time())}"
        for i in range(3):
            self.send_test_request(f"{unique_test_id}_{i}")
            time.sleep(0.1)  # 很短的间隔
            
        # 等待处理
        time.sleep(2)
        
        # 检查是否有重复
        after_requests = self.get_latest_backend_requests(30)
        after_ids = [req['id'] for req in after_requests]
        
        # 检查ID是否唯一
        unique_ids = set(after_ids)
        has_duplicates = len(after_ids) != len(unique_ids)
        
        # 检查是否有新的重复请求
        new_requests = [req for req in after_requests if req['id'] not in before_ids]
        new_urls = [req['url'] for req in new_requests]
        unique_urls = set(new_urls)
        
        success = not has_duplicates and len(new_requests) >= 3
        details = f"新增{len(new_requests)}个请求, ID唯一性: {not has_duplicates}, URL数: {len(unique_urls)}"
        
        self.log_result('duplicate_prevention', success, details)
        
    def test_concurrent_data_consistency(self):
        """测试并发请求的数据一致性"""
        logger.info("🔄 测试并发请求数据一致性")
        
        initial_count = self.get_backend_requests_count()
        results = []
        
        def make_concurrent_request(thread_id):
            try:
                request_info = self.send_test_request(f"concurrent_{thread_id}_{time.time()}")
                results.append(request_info)
            except Exception as e:
                logger.error(f"并发请求{thread_id}失败: {e}")
                
        # 启动并发线程
        threads = []
        num_threads = 10
        
        for i in range(num_threads):
            thread = threading.Thread(target=make_concurrent_request, args=(i,))
            threads.append(thread)
            thread.start()
            
        # 等待所有线程完成
        for thread in threads:
            thread.join()
            
        # 等待数据处理
        time.sleep(5)
        
        # 检查最终一致性
        final_count = self.get_backend_requests_count()
        successful_requests = len([r for r in results if r is not None])
        expected_count = initial_count + successful_requests
        
        success = final_count == expected_count
        details = f"并发{num_threads}个请求, 成功{successful_requests}个, 期望总数{expected_count}, 实际{final_count}"
        
        self.log_result('concurrent_data_consistency', success, details)
        
    def test_request_ordering(self):
        """测试请求排序一致性"""
        logger.info("🔄 测试请求排序一致性")
        
        # 发送带时间戳的有序请求
        base_time = time.time()
        ordered_requests = []
        
        for i in range(5):
            request_time = base_time + i
            request_info = self.send_test_request(f"order_{i}_{request_time}")
            if request_info:
                ordered_requests.append(request_info)
            time.sleep(0.3)
            
        # 等待处理
        time.sleep(3)
        
        # 获取最新的请求并检查排序
        latest_requests = self.get_latest_backend_requests(10)
        
        # 查找我们刚发送的请求
        our_requests = []
        for req in latest_requests:
            if 'order_' in req.get('url', ''):
                our_requests.append(req)
                
        # 检查时间戳排序（最新的在前）
        timestamps = [req['timestamp'] for req in our_requests]
        is_correctly_ordered = all(timestamps[i] >= timestamps[i+1] for i in range(len(timestamps)-1))
        
        success = len(our_requests) >= 3 and is_correctly_ordered
        details = f"找到{len(our_requests)}个有序请求, 排序正确: {is_correctly_ordered}"
        
        self.log_result('request_ordering', success, details)
        
    def test_data_types_consistency(self):
        """测试数据类型一致性"""
        logger.info("🔄 测试数据类型一致性")
        
        # 发送不同类型的请求
        test_data = {
            'test_type': 'data_types_consistency',
            'timestamp': datetime.now().isoformat(),
            'number': 12345,
            'boolean': True,
            'nested': {'key': 'value', 'array': [1, 2, 3]}
        }
        
        try:
            url = 'http://192.168.31.169:8080/api/test'
            data = json.dumps(test_data).encode('utf-8')
            req = urllib.request.Request(url, data=data)
            req.add_header('Content-Type', 'application/json')
            req.add_header('User-Agent', 'DataTypesTest/1.0')
            req.add_header('X-Test-Purpose', 'data-types-consistency')
            
            with self.proxy_opener.open(req) as response:
                response_data = json.loads(response.read().decode())
                
            # 等待数据处理
            time.sleep(2)
            
            # 检查后端数据
            latest_requests = self.get_latest_backend_requests(5)
            our_request = None
            
            for req in latest_requests:
                if req.get('method') == 'POST' and 'data_types_consistency' in req.get('body', ''):
                    our_request = req
                    break
                    
            if our_request:
                # 检查数据完整性
                required_fields = ['id', 'method', 'url', 'host', 'timestamp', 'headers']
                has_all_fields = all(field in our_request for field in required_fields)
                
                # 检查数据类型
                is_id_number = isinstance(our_request['id'], int)
                is_method_string = isinstance(our_request['method'], str)
                is_timestamp_string = isinstance(our_request['timestamp'], str)
                
                success = has_all_fields and is_id_number and is_method_string and is_timestamp_string
                details = f"字段完整: {has_all_fields}, 类型正确: ID({is_id_number}), Method({is_method_string}), Timestamp({is_timestamp_string})"
                
                self.log_result('data_types_consistency', success, details)
            else:
                self.log_result('data_types_consistency', False, "未找到对应的POST请求")
                
        except Exception as e:
            self.log_result('data_types_consistency', False, f"数据类型测试失败: {e}")
            
    def run_all_tests(self):
        """运行所有数据一致性测试"""
        logger.info("🚀 开始数据一致性测试")
        
        # 运行各项测试
        self.test_data_increment_consistency()
        time.sleep(1)
        
        self.test_duplicate_prevention()
        time.sleep(1)
        
        self.test_concurrent_data_consistency()
        time.sleep(1)
        
        self.test_request_ordering()
        time.sleep(1)
        
        self.test_data_types_consistency()
        
        # 生成报告
        self.generate_report()
        
    def generate_report(self):
        """生成测试报告"""
        total_tests = len(self.test_results)
        passed_tests = sum(1 for r in self.test_results if r['success'])
        failed_tests = total_tests - passed_tests
        
        logger.info(f"\n📊 数据一致性测试报告")
        logger.info(f"=" * 50)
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
        report_file = os.path.join(log_dir, f'data_consistency_report_{datetime.now().strftime("%Y%m%d_%H%M%S")}.json')
        with open(report_file, 'w', encoding='utf-8') as f:
            json.dump({
                'summary': {
                    'total_tests': total_tests,
                    'passed_tests': passed_tests,
                    'failed_tests': failed_tests,
                    'success_rate': passed_tests/total_tests*100
                },
                'results': self.test_results
            }, f, indent=2, ensure_ascii=False)
            
        logger.info(f"\n📄 详细报告已保存到: {report_file}")

if __name__ == '__main__':
    tester = DataConsistencyTester()
    tester.run_all_tests()