#!/usr/bin/env python3
"""
代理测试配置文件
"""
import os

# 默认测试服务器配置
DEFAULT_TEST_SERVERS = {
    'local': 'http://localhost:8080',
    'internal': 'http://192.168.31.169:8080',
    'backup': 'http://192.168.31.94:8080',
}

# 代理服务器配置
PROXY_CONFIG = {
    'host': 'localhost',
    'port': 8888,
}

# API服务器配置
API_CONFIG = {
    'host': 'localhost',
    'port': 8889,
}

# 测试配置
TEST_CONFIG = {
    'timeout': 10,
    'concurrent_threads': 5,
    'retry_count': 3,
}

def get_test_server_url():
    """获取测试服务器URL"""
    # 环境变量优先
    if 'TEST_SERVER_URL' in os.environ:
        return os.environ['TEST_SERVER_URL']
    
    # 根据环境选择默认服务器
    env = os.environ.get('TEST_ENV', 'internal')
    return DEFAULT_TEST_SERVERS.get(env, DEFAULT_TEST_SERVERS['internal'])

def get_proxy_url():
    """获取代理URL"""
    return f"http://{PROXY_CONFIG['host']}:{PROXY_CONFIG['port']}"

def get_api_url():
    """获取API URL"""
    return f"http://{API_CONFIG['host']}:{API_CONFIG['port']}"

# 使用示例:
# export TEST_SERVER_URL=http://192.168.31.169:8080
# export TEST_ENV=local
# python3 internal_network_test.py