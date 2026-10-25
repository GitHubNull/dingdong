#!/usr/bin/env python3
"""
文件上传功能测试脚本
测试通过代理的文件上传功能，包括单文件上传、多文件上传、混合表单数据
"""

import os
import io
import json
import time
import urllib.request
import urllib.parse
import logging
import tempfile
from datetime import datetime

# 配置日志
log_dir = os.path.join(os.path.dirname(__file__), 'logs')
os.makedirs(log_dir, exist_ok=True)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler(os.path.join(log_dir, f'file_upload_test_{datetime.now().strftime("%Y%m%d_%H%M%S")}.log')),
        logging.StreamHandler()
    ]
)

logger = logging.getLogger(__name__)

class FileUploadTester:
    """文件上传测试器"""
    
    def __init__(self):
        self.internal_server = 'http://192.168.31.169:8080'
        self.proxy_host = 'localhost'
        self.proxy_port = 8888
        self.test_results = []
        
        # 配置代理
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
        
    def create_test_file(self, filename: str, content: str, size_kb: int = None) -> str:
        """创建测试文件"""
        temp_dir = tempfile.gettempdir()
        file_path = os.path.join(temp_dir, filename)
        
        if size_kb:
            # 创建指定大小的文件
            content = content * (size_kb * 1024 // len(content) + 1)
            content = content[:size_kb * 1024]
            
        with open(file_path, 'w', encoding='utf-8') as f:
            f.write(content)
            
        logger.info(f"创建测试文件: {file_path}, 大小: {os.path.getsize(file_path)} bytes")
        return file_path
        
    def create_multipart_data(self, fields: dict, files: dict) -> tuple:
        """创建multipart/form-data数据"""
        boundary = '----WebKitFormBoundary' + str(int(time.time() * 1000))
        body = io.BytesIO()
        
        # 添加表单字段
        for field_name, field_value in fields.items():
            body.write(f'--{boundary}\r\n'.encode())
            body.write(f'Content-Disposition: form-data; name="{field_name}"\r\n\r\n'.encode())
            body.write(f'{field_value}\r\n'.encode())
            
        # 添加文件字段
        for field_name, (filename, file_content, content_type) in files.items():
            body.write(f'--{boundary}\r\n'.encode())
            body.write(f'Content-Disposition: form-data; name="{field_name}"; filename="{filename}"\r\n'.encode())
            body.write(f'Content-Type: {content_type}\r\n\r\n'.encode())
            
            if isinstance(file_content, str):
                body.write(file_content.encode())
            else:
                body.write(file_content)
            body.write(b'\r\n')
            
        body.write(f'--{boundary}--\r\n'.encode())
        
        content_type = f'multipart/form-data; boundary={boundary}'
        return body.getvalue(), content_type
        
    def test_simple_file_upload(self):
        """测试简单文件上传"""
        logger.info("🔄 测试简单文件上传")
        
        try:
            # 创建测试文件
            test_content = f"这是一个测试文件\n创建时间: {datetime.now()}\n测试目的: 文件上传功能验证"
            test_file = self.create_test_file('simple_upload_test.txt', test_content)
            
            # 读取文件内容
            with open(test_file, 'rb') as f:
                file_content = f.read()
                
            # 创建multipart数据
            fields = {
                'test_type': 'simple_file_upload',
                'description': '简单文件上传测试',
                'timestamp': str(time.time())
            }
            files = {
                'file': ('simple_upload_test.txt', file_content, 'text/plain')
            }
            
            data, content_type = self.create_multipart_data(fields, files)
            
            # 发送请求到POST端点（模拟文件上传）
            url = f'{self.internal_server}/api/test'
            req = urllib.request.Request(url, data=data)
            req.add_header('Content-Type', content_type)
            req.add_header('User-Agent', 'FileUploadTester/1.0')
            req.add_header('X-Test-Purpose', 'simple-file-upload')
            
            start_time = time.time()
            with self.proxy_opener.open(req, timeout=30) as response:
                duration = time.time() - start_time
                response_data = response.read().decode()
                
                success = response.status == 200
                details = f"状态码: {response.status}, 耗时: {duration:.3f}s, 文件大小: {len(file_content)} bytes"
                
                self.log_result('simple_file_upload', success, details)
                
            # 清理测试文件
            os.remove(test_file)
            
        except Exception as e:
            self.log_result('simple_file_upload', False, f"文件上传失败: {e}")
            
    def test_multiple_file_upload(self):
        """测试多文件上传"""
        logger.info("🔄 测试多文件上传")
        
        try:
            # 创建多个测试文件
            files_data = []
            for i in range(3):
                content = f"测试文件 {i+1}\n内容: {datetime.now()}\n文件编号: {i+1}"
                file_path = self.create_test_file(f'multi_upload_test_{i+1}.txt', content)
                
                with open(file_path, 'rb') as f:
                    files_data.append((f'multi_upload_test_{i+1}.txt', f.read()))
                    
                os.remove(file_path)  # 立即清理
                
            # 创建multipart数据
            fields = {
                'test_type': 'multiple_file_upload',
                'description': '多文件上传测试',
                'file_count': str(len(files_data)),
                'timestamp': str(time.time())
            }
            
            files = {}
            total_size = 0
            for i, (filename, file_content) in enumerate(files_data):
                files[f'file_{i+1}'] = (filename, file_content, 'text/plain')
                total_size += len(file_content)
                
            data, content_type = self.create_multipart_data(fields, files)
            
            # 发送请求到POST端点（模拟文件上传）
            url = f'{self.internal_server}/api/test'
            req = urllib.request.Request(url, data=data)
            req.add_header('Content-Type', content_type)
            req.add_header('User-Agent', 'FileUploadTester/1.0')
            req.add_header('X-Test-Purpose', 'multiple-file-upload')
            
            start_time = time.time()
            with self.proxy_opener.open(req, timeout=30) as response:
                duration = time.time() - start_time
                
                success = response.status == 200
                details = f"状态码: {response.status}, 耗时: {duration:.3f}s, 文件数: {len(files_data)}, 总大小: {total_size} bytes"
                
                self.log_result('multiple_file_upload', success, details)
                
        except Exception as e:
            self.log_result('multiple_file_upload', False, f"多文件上传失败: {e}")
            
    def test_large_file_upload(self):
        """测试大文件上传"""
        logger.info("🔄 测试大文件上传")
        
        try:
            # 创建1MB大小的测试文件
            content_base = "这是大文件测试内容。" * 100  # 基础内容块
            test_file = self.create_test_file('large_file_test.txt', content_base, size_kb=1024)  # 1MB
            
            with open(test_file, 'rb') as f:
                file_content = f.read()
                
            # 创建multipart数据
            fields = {
                'test_type': 'large_file_upload',
                'description': '大文件上传测试',
                'file_size': str(len(file_content)),
                'timestamp': str(time.time())
            }
            files = {
                'large_file': ('large_file_test.txt', file_content, 'text/plain')
            }
            
            data, content_type = self.create_multipart_data(fields, files)
            
            # 发送请求到POST端点（模拟文件上传）
            url = f'{self.internal_server}/api/test'
            req = urllib.request.Request(url, data=data)
            req.add_header('Content-Type', content_type)
            req.add_header('User-Agent', 'FileUploadTester/1.0')
            req.add_header('X-Test-Purpose', 'large-file-upload')
            
            start_time = time.time()
            with self.proxy_opener.open(req, timeout=60) as response:
                duration = time.time() - start_time
                
                success = response.status == 200
                file_size_mb = len(file_content) / (1024 * 1024)
                details = f"状态码: {response.status}, 耗时: {duration:.3f}s, 文件大小: {file_size_mb:.2f}MB"
                
                self.log_result('large_file_upload', success, details)
                
            # 清理测试文件
            os.remove(test_file)
            
        except Exception as e:
            self.log_result('large_file_upload', False, f"大文件上传失败: {e}")
            
    def test_mixed_form_file_upload(self):
        """测试混合表单+文件上传"""
        logger.info("🔄 测试混合表单+文件上传")
        
        try:
            # 创建测试文件
            test_content = f"混合表单测试文件\n创建时间: {datetime.now()}"
            test_file = self.create_test_file('mixed_form_test.txt', test_content)
            
            with open(test_file, 'rb') as f:
                file_content = f.read()
                
            # 创建复杂的表单数据
            fields = {
                'test_type': 'mixed_form_file_upload',
                'user_name': '测试用户',
                'description': '这是一个混合表单和文件的上传测试',
                'category': 'test',
                'priority': 'high',
                'tags': 'upload,test,mixed',
                'metadata': json.dumps({
                    'timestamp': time.time(),
                    'test_id': 'mixed_001',
                    'file_info': {
                        'original_name': 'mixed_form_test.txt',
                        'type': 'text'
                    }
                }),
                'additional_notes': '这个测试验证了同时包含表单字段和文件字段的请求处理能力'
            }
            
            files = {
                'document': ('mixed_form_test.txt', file_content, 'text/plain')
            }
            
            data, content_type = self.create_multipart_data(fields, files)
            
            # 发送请求到POST端点（模拟文件上传）
            url = f'{self.internal_server}/api/test'
            req = urllib.request.Request(url, data=data)
            req.add_header('Content-Type', content_type)
            req.add_header('User-Agent', 'FileUploadTester/1.0')
            req.add_header('X-Test-Purpose', 'mixed-form-file-upload')
            
            start_time = time.time()
            with self.proxy_opener.open(req, timeout=30) as response:
                duration = time.time() - start_time
                
                success = response.status == 200
                details = f"状态码: {response.status}, 耗时: {duration:.3f}s, 表单字段: {len(fields)}, 文件: 1"
                
                self.log_result('mixed_form_file_upload', success, details)
                
            # 清理测试文件
            os.remove(test_file)
            
        except Exception as e:
            self.log_result('mixed_form_file_upload', False, f"混合表单文件上传失败: {e}")
            
    def test_binary_file_upload(self):
        """测试二进制文件上传"""
        logger.info("🔄 测试二进制文件上传")
        
        try:
            # 创建模拟二进制文件内容
            binary_content = bytearray([i % 256 for i in range(1024)])  # 1KB二进制数据
            
            # 创建multipart数据
            fields = {
                'test_type': 'binary_file_upload',
                'description': '二进制文件上传测试',
                'file_type': 'binary',
                'timestamp': str(time.time())
            }
            files = {
                'binary_file': ('test_binary.bin', binary_content, 'application/octet-stream')
            }
            
            data, content_type = self.create_multipart_data(fields, files)
            
            # 发送请求到POST端点（模拟文件上传）
            url = f'{self.internal_server}/api/test'
            req = urllib.request.Request(url, data=data)
            req.add_header('Content-Type', content_type)
            req.add_header('User-Agent', 'FileUploadTester/1.0')
            req.add_header('X-Test-Purpose', 'binary-file-upload')
            
            start_time = time.time()
            with self.proxy_opener.open(req, timeout=30) as response:
                duration = time.time() - start_time
                
                success = response.status == 200
                details = f"状态码: {response.status}, 耗时: {duration:.3f}s, 二进制文件大小: {len(binary_content)} bytes"
                
                self.log_result('binary_file_upload', success, details)
                
        except Exception as e:
            self.log_result('binary_file_upload', False, f"二进制文件上传失败: {e}")
            
    def run_all_file_upload_tests(self):
        """运行所有文件上传测试"""
        logger.info("🚀 开始文件上传功能测试")
        
        # 运行各项测试
        self.test_simple_file_upload()
        time.sleep(1)
        
        self.test_multiple_file_upload()
        time.sleep(1)
        
        self.test_large_file_upload()
        time.sleep(1)
        
        self.test_mixed_form_file_upload()
        time.sleep(1)
        
        self.test_binary_file_upload()
        
        # 生成报告
        self.generate_report()
        
    def generate_report(self):
        """生成测试报告"""
        total_tests = len(self.test_results)
        passed_tests = sum(1 for r in self.test_results if r['success'])
        failed_tests = total_tests - passed_tests
        
        logger.info(f"\n📊 文件上传功能测试报告")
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
        report_file = os.path.join(log_dir, f'file_upload_report_{datetime.now().strftime("%Y%m%d_%H%M%S")}.json')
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
    tester = FileUploadTester()
    tester.run_all_file_upload_tests()