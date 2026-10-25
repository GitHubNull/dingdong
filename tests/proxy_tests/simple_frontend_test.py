#!/usr/bin/env python3
"""
简单的前端验证测试脚本
发送可识别的测试请求供前端验证
"""

import urllib.request
import time
import json
import logging
from datetime import datetime

# 配置日志
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

class SimpleFrontendTester:
    """简单的前端验证测试器"""
    
    def __init__(self):
        self.internal_server = 'http://192.168.31.169:8080'
        self.proxy_host = 'localhost'
        self.proxy_port = 8888
        
        # 配置代理
        self.proxy_handler = urllib.request.ProxyHandler({
            'http': f'http://{self.proxy_host}:{self.proxy_port}',
            'https': f'http://{self.proxy_host}:{self.proxy_port}'
        })
        self.proxy_opener = urllib.request.build_opener(self.proxy_handler)
        
    def send_identifiable_requests(self):
        """发送可识别的测试请求"""
        logger.info("🚀 开始发送可识别的测试请求")
        
        current_time = int(time.time())
        
        # 定义测试请求
        test_requests = [
            {
                'method': 'GET',
                'url': f'{self.internal_server}/api/test?USER_VERIFICATION=TRUE&timestamp={current_time}&test=1',
                'data': None,
                'headers': {
                    'User-Agent': 'FRONTEND-VERIFICATION-TEST-1',
                    'X-Test-Purpose': 'frontend-identification',
                    'X-Request-ID': f'verify-{current_time}-1'
                }
            },
            {
                'method': 'POST',
                'url': f'{self.internal_server}/api/test',
                'data': json.dumps({
                    'USER_VERIFICATION': True,
                    'timestamp': current_time,
                    'test_id': 2,
                    'message': 'This is a frontend verification test'
                }),
                'headers': {
                    'User-Agent': 'FRONTEND-VERIFICATION-TEST-2',
                    'Content-Type': 'application/json',
                    'X-Test-Purpose': 'frontend-identification',
                    'X-Request-ID': f'verify-{current_time}-2'
                }
            },
            {
                'method': 'GET',
                'url': f'{self.internal_server}/api/test?FINAL_VERIFICATION=SUCCESS&timestamp={current_time}&test=3',
                'data': None,
                'headers': {
                    'User-Agent': 'FRONTEND-VERIFICATION-TEST-3',
                    'X-Test-Purpose': 'frontend-identification',
                    'X-Request-ID': f'verify-{current_time}-3'
                }
            }
        ]
        
        success_count = 0
        
        for i, request_info in enumerate(test_requests, 1):
            try:
                # 创建请求
                if request_info['data']:
                    req = urllib.request.Request(
                        request_info['url'], 
                        data=request_info['data'].encode('utf-8')
                    )
                else:
                    req = urllib.request.Request(request_info['url'])
                
                # 设置headers
                for key, value in request_info['headers'].items():
                    req.add_header(key, value)
                
                # 发送请求
                start_time = time.time()
                with self.proxy_opener.open(req, timeout=10) as response:
                    duration = time.time() - start_time
                    
                    logger.info(f"✅ 请求 {i} 发送成功:")
                    logger.info(f"   方法: {request_info['method']}")
                    logger.info(f"   URL: {request_info['url']}")
                    logger.info(f"   状态码: {response.status}")
                    logger.info(f"   耗时: {duration:.3f}s")
                    logger.info(f"   User-Agent: {request_info['headers']['User-Agent']}")
                    
                    success_count += 1
                    
                # 间隔1秒便于观察
                time.sleep(1)
                
            except Exception as e:
                logger.error(f"❌ 请求 {i} 失败: {e}")
                
        logger.info(f"")
        logger.info(f"📊 测试结果: {success_count}/{len(test_requests)} 个请求成功")
        logger.info(f"")
        logger.info(f"🔍 请在前端界面验证以下特征:")
        logger.info(f"   1. Host: 192.168.31.169:8080")
        logger.info(f"   2. 查询参数包含: USER_VERIFICATION=TRUE 或 FINAL_VERIFICATION=SUCCESS")
        logger.info(f"   3. User-Agent: FRONTEND-VERIFICATION-TEST-1/2/3")
        logger.info(f"   4. 时间戳: {current_time}")
        logger.info(f"   5. 应该是请求列表中最新的 {success_count} 个请求")
        
        return success_count > 0

if __name__ == '__main__':
    tester = SimpleFrontendTester()
    tester.send_identifiable_requests()