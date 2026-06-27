#!/usr/bin/env python3
"""审小智本地服务器 v3 - 修复版"""
import http.server
import json
import ssl
import urllib.request
import sys
from pathlib import Path

SITE_DIR = "/Users/wangshijie/Downloads/审小智网站"
MIMO_ENDPOINT = "https://token-plan-cn.xiaomimimo.com/v1"
MIMO_KEY = "tp-cwrqbol5wha8oghj2e5ukjkshp0w8itmqrhgh57u02q6y516"
MIMO_MODEL = "mimo-v2-pro"

class APIHandler:
    @staticmethod
    def get_plans():
        return [
            {"name": "FREE", "display_name": "免费版", "level": 0, "yearly_price": 0, "monthly_price": 0, "monthly_credits_limit": 30},
            {"name": "BASIC", "display_name": "普通版", "level": 1, "yearly_price": 698, "monthly_price": 68, "monthly_credits_limit": 30},
            {"name": "PRO", "display_name": "专业版", "level": 2, "yearly_price": 4680, "monthly_price": 399, "monthly_credits_limit": 200},
            {"name": "PREMIUM", "display_name": "尊享版", "level": 3, "yearly_price": 19800, "monthly_price": 1650, "monthly_credits_limit": 1200},
            {"name": "TEAM", "display_name": "旗舰版", "level": 4, "yearly_price": 59800, "monthly_price": 4983, "monthly_credits_limit": 5000},
        ]

    @staticmethod
    def get_wallet():
        return {"packages": [
            {"plan_code": "BOOST_20", "boost_calls": 20, "price_yuan": 100, "name": "轻量包", "validity_days": 30},
            {"plan_code": "BOOST_50", "boost_calls": 50, "price_yuan": 200, "name": "标准包", "validity_days": 30},
            {"plan_code": "BOOST_100", "boost_calls": 100, "price_yuan": 300, "name": "豪华包", "validity_days": 30, "is_featured": True},
        ]}

    @staticmethod
    def login(data):
        return {"access_token": "shenxiaozhi_token_2026", "refresh_token": "shenxiaozhi_refresh", "token_type": "bearer",
                "user": {"id": "user_001", "email": data.get("email", ""), "name": "审小智用户", "plan": "PRO"}}

    @staticmethod
    def chat_intent(data):
        message = data.get("message", "")
        if not message:
            return {"response": "请输入消息", "action": "reply"}
        messages = []
        for h in data.get("history", []):
            if h.get("role") and h.get("content"):
                messages.append({"role": h["role"], "content": h["content"]})
        messages.append({"role": "user", "content": message})
        result = APIHandler._call_mimo(messages)
        response_text = ""
        if "choices" in result and result["choices"]:
            response_text = result["choices"][0].get("message", {}).get("content", "")
        elif "error" in result:
            response_text = "抱歉，AI服务暂时不可用"
        return {"response": response_text, "action": "reply"}

    @staticmethod
    def _call_mimo(messages):
        try:
            system_msg = {"role": "system", "content": "你是审小智，一个专业的AI审计助手。你懂审计、懂财税，能帮助会计师事务所的审计师高效完成工作。请用专业但易懂的中文回答。"}
            all_messages = [system_msg] + messages
            payload = json.dumps({"model": MIMO_MODEL, "messages": all_messages, "temperature": 0.7, "max_tokens": 2000}).encode('utf-8')
            ctx = ssl.create_default_context()
            ctx.check_hostname = False
            ctx.verify_mode = ssl.CERT_NONE
            req = urllib.request.Request(f"{MIMO_ENDPOINT}/chat/completions", data=payload,
                headers={'Content-Type': 'application/json', 'Authorization': f'Bearer {MIMO_KEY}'})
            with urllib.request.urlopen(req, timeout=60, context=ctx) as resp:
                return json.loads(resp.read())
        except Exception as e:
            print(f"MiMo API error: {e}", file=sys.stderr)
            return {"error": "internal", "choices": [{"message": {"role": "assistant", "content": "抱歉，AI服务暂时不可用，请稍后重试。"}}]}

    @staticmethod
    def user_info():
        return {"id": "user_001", "email": "user@shenxiaozhi.com", "name": "审小智用户", "plan": "PRO", "points_remaining": 180}

class SiteHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=SITE_DIR, **kwargs)

    def do_GET(self):
        if self.path.startswith('/api/'):
            self._handle_api_get()
        else:
            super().do_GET()

    def do_POST(self):
        if self.path.startswith('/api/'):
            self._handle_api_post()
        else:
            self._send_error(404, "Not Found")

    def do_OPTIONS(self):
        self.send_response(200)
        self._cors_headers()
        self.end_headers()

    def _handle_api_get(self):
        path = self.path.split('?')[0]
        if path == '/api/v1/plans':
            self._send_json(APIHandler.get_plans())
        elif path.startswith('/api/wallet/packages'):
            self._send_json(APIHandler.get_wallet())
        elif path in ('/api/user/info', '/api/auth/me'):
            self._send_json(APIHandler.user_info())
        else:
            self._send_json({"status": "ok", "endpoint": path})

    def _handle_api_post(self):
        path = self.path.split('?')[0]
        body = self._read_body()
        if 'login' in path:
            self._send_json(APIHandler.login(body))
        elif 'intent' in path:
            self._send_json(APIHandler.chat_intent(body))
        elif 'chat' in path:
            self._send_json(APIHandler.chat_intent(body))
        else:
            self._send_json({"status": "ok"})

    def _read_body(self):
        try:
            length = int(self.headers.get('Content-Length', 0))
            if length > 0:
                return json.loads(self.rfile.read(length))
        except Exception as e:
            print(f"Body parse error: {e}", file=sys.stderr)
        return {}

    def _send_json(self, data):
        body = json.dumps(data, ensure_ascii=False).encode('utf-8')
        self.send_response(200)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', len(body))
        self._cors_headers()
        self.end_headers()
        self.wfile.write(body)

    def _send_error(self, code, msg):
        body = json.dumps({"error": msg}).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', len(body))
        self._cors_headers()
        self.end_headers()
        self.wfile.write(body)

    def _cors_headers(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With')

    def log_message(self, format, *args):
        if '/api/' in str(args[0]):
            super().log_message(format, *args)

if __name__ == '__main__':
    PORT = 8888
    server = http.server.HTTPServer(('0.0.0.0', PORT), SiteHandler)
    print(f"\n🐟 审小智网站服务器已启动!")
    print(f"   访问: http://localhost:{PORT}")
    print(f"   按 Ctrl+C 停止\n")
    server.serve_forever()
