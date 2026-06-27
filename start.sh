#!/bin/bash
# 审小智网站启动脚本
# 使用方法: 双击运行 或 终端执行 bash /Users/wangshijie/Downloads/project4/start.sh

# 先杀掉已有进程
lsof -ti:8888 | xargs kill -9 2>/dev/null
sleep 1

# 启动服务器
cd /Users/wangshijie/Downloads/project4
echo "🐟 正在启动审小智网站..."
python3 server.py &
sleep 2

# 检查是否启动成功
if curl -s -o /dev/null -w "" http://localhost:8888/ 2>/dev/null; then
    echo "✅ 启动成功！"
    echo "   访问: http://localhost:8888"
    echo "   局域网: http://$(ifconfig | grep 'inet ' | grep -v 127.0.0.1 | awk '{print $2}'):8888"
    echo ""
    echo "按 Ctrl+C 停止服务器"
    wait
else
    echo "❌ 启动失败，请检查日志"
    exit 1
fi
