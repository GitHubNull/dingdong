#!/usr/bin/env python3
"""
WebSocket实时推送功能测试脚本
验证WebSocket连接和实时数据推送功能
"""

import json
import time
import threading
import urllib.request
import urllib.parse
import socket
import base64
import hashlib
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
        logging.FileHandler(os.path.join(log_dir, f'websocket_test_{datetime.now().strftime("%Y%m%d_%H%M%S")}.log')),
        logging.StreamHandler()
    ]
)

logger = logging.getLogger(__name__)

class WebSocketTester:
    """WebSocket功能测试器"""
    
    def __init__(self):
        self.ws_host = 'localhost'
        self.ws_port = 8889
        self.ws_path = '/api/v1/ws'
        self.proxy_host = 'localhost'
        self.proxy_port = 8888
        self.test_results = []
        self.ws_messages = []
        self.connected = False
        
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
        
    def create_websocket_key(self):
        """创建WebSocket连接密钥"""
        key = base64.b64encode(os.urandom(16)).decode('utf-8')
        return key
        
    def create_websocket_accept(self, key):
        """计算WebSocket Accept值"""
        magic = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
        sha1 = hashlib.sha1((key + magic).encode()).digest()
        return base64.b64encode(sha1).decode('utf-8')
        
    def test_websocket_connection(self):
        """测试WebSocket连接"""
        try:
            # 创建socket连接
            sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            sock.settimeout(10)
            sock.connect((self.ws_host, self.ws_port))
            
            # 生成WebSocket密钥
            ws_key = self.create_websocket_key()
            
            # 发送WebSocket握手请求
            request = (
                f"GET {self.ws_path} HTTP/1.1\r\n"
                f"Host: {self.ws_host}:{self.ws_port}\r\n"
                "Upgrade: websocket\r\n"
                "Connection: Upgrade\r\n"
                f"Sec-WebSocket-Key: {ws_key}\r\n"
                "Sec-WebSocket-Version: 13\r\n"
                "\r\n"
            )
            
            sock.send(request.encode())
            
            # 接收响应
            response = sock.recv(4096).decode()
            
            # 检查响应
            if "HTTP/1.1 101" in response and "Upgrade: websocket" in response:
                self.log_result('websocket_connection', True, "WebSocket握手成功")
                
                # 保持连接并监听消息
                self.connected = True
                self.listen_for_messages(sock)
                
            else:
                self.log_result('websocket_connection', False, f"WebSocket握手失败: {response}")
                
            sock.close()
            
        except Exception as e:
            self.log_result('websocket_connection', False, f"WebSocket连接失败: {e}")
            
    def listen_for_messages(self, sock):
        """监听WebSocket消息"""
        try:
            sock.settimeout(30)  # 30秒超时
            
            start_time = time.time()
            while time.time() - start_time < 30:  # 监听30秒
                try:
                    data = sock.recv(1024)
                    if data:
                        # 简单的WebSocket帧解析
                        if len(data) > 2:
                            # 跳过WebSocket帧头，直接读取payload
                            payload_length = data[1] & 0x7F
                            if payload_length < 126:
                                payload_start = 2
                                if data[1] & 0x80:  # 有掩码
                                    payload_start = 6
                                payload = data[payload_start:payload_start + payload_length]
                                
                                try:
                                    message = payload.decode('utf-8')
                                    self.ws_messages.append({
                                        'timestamp': datetime.now().isoformat(),
                                        'message': message
                                    })
                                    logger.info(f"📨 收到WebSocket消息: {message}")
                                except:
                                    pass
                                    
                except socket.timeout:
                    continue
                except Exception as e:
                    logger.debug(f"消息接收错误: {e}")
                    break
                    
        except Exception as e:
            logger.error(f"监听WebSocket消息失败: {e}")
            
    def trigger_proxy_requests(self):
        """触发代理请求以测试实时推送"""
        logger.info("🔄 开始触发代理请求来测试实时推送")
        
        proxy_handler = urllib.request.ProxyHandler({
            'http': f'http://{self.proxy_host}:{self.proxy_port}'
        })
        proxy_opener = urllib.request.build_opener(proxy_handler)
        
        test_urls = [
            'http://httpbin.org/get?test=websocket_trigger_1',
            'http://httpbin.org/post',
            'http://httpbin.org/get?test=websocket_trigger_2'
        ]
        
        for i, url in enumerate(test_urls):
            try:
                if 'post' in url:
                    # POST请求
                    data = json.dumps({
                        'test': 'websocket_trigger',
                        'index': i,
                        'timestamp': datetime.now().isoformat()
                    }).encode('utf-8')
                    req = urllib.request.Request(url, data=data)
                    req.add_header('Content-Type', 'application/json')
                else:
                    # GET请求
                    req = urllib.request.Request(url)
                    
                req.add_header('User-Agent', 'WebSocketTester/1.0')
                req.add_header('X-Test-Purpose', 'websocket-trigger')
                
                with proxy_opener.open(req) as response:
                    logger.info(f"✅ 请求 {i+1} 成功: {url}")
                    
                time.sleep(1)  # 间隔1秒
                
            except Exception as e:
                logger.error(f"❌ 请求 {i+1} 失败: {e}")
                
    def test_realtime_push(self):
        """测试实时推送功能"""
        logger.info("🔄 测试WebSocket实时推送功能")
        
        # 记录开始时的消息数量
        initial_message_count = len(self.ws_messages)
        
        # 在另一个线程中触发代理请求
        request_thread = threading.Thread(target=self.trigger_proxy_requests)
        request_thread.start()
        
        # 等待请求完成
        request_thread.join()
        
        # 等待额外时间让WebSocket消息到达
        time.sleep(5)
        
        # 检查是否收到新消息
        new_message_count = len(self.ws_messages) - initial_message_count
        
        if new_message_count > 0:
            self.log_result('realtime_push', True, 
                          f"实时推送成功，收到 {new_message_count} 条新消息")
        else:
            self.log_result('realtime_push', False, "未收到实时推送消息")
            
    def check_backend_connectivity(self):
        """检查后端连接性"""
        try:
            # 检查API服务器
            url = f'http://{self.ws_host}:{self.ws_port}/health'
            with urllib.request.urlopen(url) as response:
                data = json.loads(response.read().decode())
                success = response.status == 200
                self.log_result('backend_connectivity', success, f"后端服务状态: {data}")
                return success
        except Exception as e:
            self.log_result('backend_connectivity', False, f"后端连接失败: {e}")
            return False
            
    def check_proxy_status(self):
        """检查代理状态"""
        try:
            url = f'http://{self.ws_host}:{self.ws_port}/api/v1/proxy/status'
            with urllib.request.urlopen(url) as response:
                data = json.loads(response.read().decode())
                is_running = data.get('status') == 'running'
                self.log_result('proxy_status', is_running, f"代理状态: {data}")
                return is_running
        except Exception as e:
            self.log_result('proxy_status', False, f"检查代理状态失败: {e}")
            return False
            
    def start_proxy_if_needed(self):
        """如果需要则启动代理"""
        if not self.check_proxy_status():
            try:
                url = f'http://{self.ws_host}:{self.ws_port}/api/v1/proxy/start'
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
        
    def run_all_tests(self):
        """运行所有WebSocket测试"""
        logger.info("🚀 开始WebSocket功能测试")
        
        # 检查后端连接性
        if not self.check_backend_connectivity():
            logger.error("❌ 后端服务不可用，测试终止")
            return
            
        # 确保代理运行
        if not self.start_proxy_if_needed():
            logger.error("❌ 代理启动失败，测试终止")
            return
            
        # 在单独线程中测试WebSocket连接
        ws_thread = threading.Thread(target=self.test_websocket_connection)
        ws_thread.start()
        
        # 等待WebSocket连接建立
        time.sleep(2)
        
        # 测试实时推送
        if self.connected:
            self.test_realtime_push()
        else:
            logger.warning("⚠️ WebSocket未连接，跳过实时推送测试")
            
        # 等待WebSocket线程完成
        ws_thread.join()
        
        # 生成报告
        self.generate_report()
        
    def generate_report(self):
        """生成测试报告"""
        total_tests = len(self.test_results)
        passed_tests = sum(1 for r in self.test_results if r['success'])
        failed_tests = total_tests - passed_tests
        
        logger.info(f"\n📊 WebSocket测试报告")
        logger.info(f"=" * 50)
        logger.info(f"总测试数: {total_tests}")
        logger.info(f"通过测试: {passed_tests} ✅")
        logger.info(f"失败测试: {failed_tests} ❌")
        logger.info(f"WebSocket消息数: {len(self.ws_messages)}")
        
        if self.ws_messages:
            logger.info(f"\n📨 收到的WebSocket消息:")
            for msg in self.ws_messages:
                logger.info(f"  {msg['timestamp']}: {msg['message']}")
                
        if failed_tests > 0:
            logger.info(f"\n❌ 失败的测试:")
            for result in self.test_results:
                if not result['success']:
                    logger.info(f"  - {result['test_name']}: {result['details']}")
                    
        # 保存详细报告
        report_file = os.path.join(log_dir, f'websocket_test_report_{datetime.now().strftime("%Y%m%d_%H%M%S")}.json')
        with open(report_file, 'w', encoding='utf-8') as f:
            json.dump({
                'summary': {
                    'total_tests': total_tests,
                    'passed_tests': passed_tests,
                    'failed_tests': failed_tests,
                    'websocket_messages': len(self.ws_messages)
                },
                'results': self.test_results,
                'websocket_messages': self.ws_messages
            }, f, indent=2, ensure_ascii=False)
            
        logger.info(f"\n📄 详细报告已保存到: {report_file}")

if __name__ == '__main__':
    tester = WebSocketTester()
    tester.run_all_tests()