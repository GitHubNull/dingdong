#!/usr/bin/env python3
"""
测试运行器 - 执行所有代理功能测试
"""

import os
import sys
import subprocess
import time
import json
import logging
from datetime import datetime

# 设置日志
log_dir = os.path.join(os.path.dirname(__file__), 'logs')
os.makedirs(log_dir, exist_ok=True)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler(os.path.join(log_dir, f'test_runner_{datetime.now().strftime("%Y%m%d_%H%M%S")}.log')),
        logging.StreamHandler()
    ]
)

logger = logging.getLogger(__name__)

class TestRunner:
    """测试运行器"""
    
    def __init__(self):
        self.script_dir = os.path.dirname(__file__)
        self.test_scripts = [
            'proxy_test_suite.py',
            'websocket_test.py'
        ]
        self.results = {}
        
    def run_script(self, script_name):
        """运行单个测试脚本"""
        script_path = os.path.join(self.script_dir, script_name)
        
        if not os.path.exists(script_path):
            logger.error(f"❌ 测试脚本不存在: {script_path}")
            return False
            
        logger.info(f"🚀 开始运行测试脚本: {script_name}")
        
        try:
            # 运行脚本
            start_time = time.time()
            result = subprocess.run([
                sys.executable, script_path
            ], capture_output=True, text=True, cwd=self.script_dir)
            
            duration = time.time() - start_time
            
            # 记录结果
            self.results[script_name] = {
                'success': result.returncode == 0,
                'duration': duration,
                'stdout': result.stdout,
                'stderr': result.stderr,
                'return_code': result.returncode
            }
            
            if result.returncode == 0:
                logger.info(f"✅ {script_name} 执行成功 (耗时: {duration:.2f}s)")
            else:
                logger.error(f"❌ {script_name} 执行失败 (返回码: {result.returncode})")
                if result.stderr:
                    logger.error(f"错误输出: {result.stderr}")
                    
            return result.returncode == 0
            
        except Exception as e:
            logger.error(f"❌ 运行 {script_name} 时发生异常: {e}")
            self.results[script_name] = {
                'success': False,
                'duration': 0,
                'error': str(e)
            }
            return False
            
    def check_prerequisites(self):
        """检查测试前置条件"""
        logger.info("🔍 检查测试前置条件")
        
        # 检查Python版本
        python_version = sys.version_info
        if python_version.major != 3 or python_version.minor < 8:
            logger.error(f"❌ Python版本过低: {python_version}，需要Python 3.8+")
            return False
            
        logger.info(f"✅ Python版本: {python_version.major}.{python_version.minor}.{python_version.micro}")
        
        # 检查测试脚本是否存在
        missing_scripts = []
        for script in self.test_scripts:
            script_path = os.path.join(self.script_dir, script)
            if not os.path.exists(script_path):
                missing_scripts.append(script)
                
        if missing_scripts:
            logger.error(f"❌ 缺少测试脚本: {missing_scripts}")
            return False
            
        logger.info(f"✅ 找到 {len(self.test_scripts)} 个测试脚本")
        
        # 检查日志目录
        if not os.path.exists(log_dir):
            try:
                os.makedirs(log_dir, exist_ok=True)
                logger.info(f"✅ 创建日志目录: {log_dir}")
            except Exception as e:
                logger.error(f"❌ 无法创建日志目录: {e}")
                return False
        else:
            logger.info(f"✅ 日志目录存在: {log_dir}")
            
        return True
        
    def generate_summary_report(self):
        """生成总结报告"""
        total_scripts = len(self.test_scripts)
        successful_scripts = sum(1 for r in self.results.values() if r['success'])
        failed_scripts = total_scripts - successful_scripts
        total_duration = sum(r.get('duration', 0) for r in self.results.values())
        
        logger.info(f"\n📊 测试总结报告")
        logger.info(f"=" * 60)
        logger.info(f"执行脚本总数: {total_scripts}")
        logger.info(f"成功脚本数量: {successful_scripts} ✅")
        logger.info(f"失败脚本数量: {failed_scripts} ❌")
        logger.info(f"总执行时间: {total_duration:.2f} 秒")
        logger.info(f"整体成功率: {(successful_scripts/total_scripts*100):.1f}%")
        
        # 详细结果
        logger.info(f"\n📋 详细执行结果:")
        for script, result in self.results.items():
            status = "✅ 成功" if result['success'] else "❌ 失败"
            duration = result.get('duration', 0)
            logger.info(f"  {script}: {status} (耗时: {duration:.2f}s)")
            
            if not result['success']:
                if 'error' in result:
                    logger.info(f"    错误: {result['error']}")
                elif result.get('stderr'):
                    # 只显示stderr的前几行
                    stderr_lines = result['stderr'].split('\n')[:3]
                    logger.info(f"    错误输出: {'; '.join(stderr_lines)}")
                    
        # 保存详细报告到文件
        report_file = os.path.join(log_dir, f'test_summary_{datetime.now().strftime("%Y%m%d_%H%M%S")}.json')
        summary_data = {
            'timestamp': datetime.now().isoformat(),
            'summary': {
                'total_scripts': total_scripts,
                'successful_scripts': successful_scripts,
                'failed_scripts': failed_scripts,
                'total_duration': total_duration,
                'success_rate': successful_scripts/total_scripts*100
            },
            'results': self.results
        }
        
        try:
            with open(report_file, 'w', encoding='utf-8') as f:
                json.dump(summary_data, f, indent=2, ensure_ascii=False)
            logger.info(f"\n📄 详细报告已保存到: {report_file}")
        except Exception as e:
            logger.error(f"❌ 保存报告失败: {e}")
            
        return successful_scripts == total_scripts
        
    def run_all_tests(self):
        """运行所有测试"""
        logger.info(f"🚀 开始代理功能全面测试")
        logger.info(f"测试时间: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
        
        # 检查前置条件
        if not self.check_prerequisites():
            logger.error("❌ 前置条件检查失败，测试终止")
            return False
            
        # 运行每个测试脚本
        overall_success = True
        for script in self.test_scripts:
            success = self.run_script(script)
            if not success:
                overall_success = False
                
            # 脚本间间隔
            time.sleep(2)
            
        # 生成总结报告
        report_success = self.generate_summary_report()
        
        # 最终状态
        if overall_success and report_success:
            logger.info(f"\n🎉 所有测试执行完成！")
            return True
        else:
            logger.info(f"\n⚠️ 部分测试失败，请查看详细日志")
            return False

def main():
    """主函数"""
    runner = TestRunner()
    success = runner.run_all_tests()
    
    # 返回适当的退出码
    sys.exit(0 if success else 1)

if __name__ == '__main__':
    main()