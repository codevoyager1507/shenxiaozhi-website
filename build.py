#!/usr/bin/env python3
"""
审小智网站全自动构建脚本
1. 下载原站所有资源
2. 全局替换品牌名
3. 配置MiMo API
4. 启动本地服务器
"""
import os, re, subprocess, json, time, shutil
from pathlib import Path
from urllib.request import urlopen, Request
from urllib.error import URLError

BASE_DIR = Path("/Users/wangshijie/Downloads/hermes/opencpai-clone")
ORIGINAL_URL = "https://www.opencpai.com"

# ============ STEP 1: Download all resources ============
def download_file(url, local_path):
    """Download a file, skip if already exists and > 10 bytes"""
    local_path = BASE_DIR / local_path
    local_path.parent.mkdir(parents=True, exist_ok=True)
    if local_path.exists() and local_path.stat().st_size > 10:
        return True
    try:
        req = Request(url, headers={'User-Agent': 'Mozilla/5.0'})
        with urlopen(req, timeout=30) as resp:
            data = resp.read()
            local_path.write_bytes(data)
            return True
    except Exception as e:
        print(f"  FAIL: {url} -> {e}")
        return False

def extract_refs_from_html(html_path):
    """Extract all local resource references from an HTML file"""
    content = html_path.read_text(encoding='utf-8', errors='ignore')
    refs = set()
    # JS files
    for m in re.finditer(r'src=["\']([^"\']*\.js[^"\']*)["\']', content):
        refs.add(('js', m.group(1)))
    # CSS files
    for m in re.finditer(r'href=["\']([^"\']*\.css[^"\']*)["\']', content):
        refs.add(('css', m.group(1)))
    # Images
    for m in re.finditer(r'(?:src|href)=["\']([^"\']*\.(?:png|jpg|jpeg|svg|gif|webp|ico))["\']', content):
        refs.add(('img', m.group(1)))
    return refs

def resolve_path(ref_path, html_dir):
    """Resolve a relative/absolute path to local file path"""
    if ref_path.startswith('http'):
        return None  # skip external
    # Strip query string
    clean = re.sub(r'\?.*$', '', ref_path)
    if clean.startswith('/'):
        return clean.lstrip('/')
    else:
        return str((html_dir / clean).relative_to(BASE_DIR))

def download_all_resources():
    """Phase 1: Download everything we need"""
    print("=" * 60)
    print("PHASE 1: Downloading all resources")
    print("=" * 60)
    
    # Pages to download
    pages = [
        ("", "index.html"),
        ("auth/login.html", "auth/login.html"),
        ("channel/", "channel/index.html"),
        ("chat/", "chat/index.html"),
        ("custom/", "custom/index.html"),
        ("download/", "download/index.html"),
        ("help/", "help/index.html"),
        ("knowledge/", "knowledge/index.html"),
        ("legal/data-agreement.html", "legal/data-agreement.html"),
        ("legal/privacy.html", "legal/privacy.html"),
        ("legal/terms.html", "legal/terms.html"),
    ]
    
    # Download HTML pages
    for url_path, local_path in pages:
        url = f"{ORIGINAL_URL}/{url_path}"
        print(f"  Page: {url}")
        download_file(url, local_path)
    
    # Extract and download all resources from all HTML files
    all_local_paths = set()
    for _, local_path in pages:
        html_path = BASE_DIR / local_path
        if not html_path.exists():
            continue
        refs = extract_refs_from_html(html_path)
        html_dir = html_path.parent
        for ref_type, ref_path in refs:
            lp = resolve_path(ref_path, html_dir)
            if lp:
                all_local_paths.add(lp)
    
    # Also add known assets
    known_assets = [
        "assets/favicon-256.png", "assets/favicon.svg", "assets/favicon.ico",
        "assets/apple-touch-icon.png", "assets/gongan-beian.png",
        "assets/wechat-qrcode-cropped.png", "assets/og-image.png", "assets/logo.svg",
        "assets/social/qr-channels.png", "assets/social/qr-douyin.png",
        "assets/social/qr-wechat-mp.png", "assets/social/qr-xiaohongshu.png",
        "www-assets/sop/sop1-community.png", "www-assets/sop/sop2-presale.png",
    ]
    all_local_paths.update(known_assets)
    
    # Download all resources
    total = len(all_local_paths)
    downloaded = 0
    failed = 0
    for i, lp in enumerate(sorted(all_local_paths), 1):
        url = f"{ORIGINAL_URL}/{lp}"
        if download_file(url, lp):
            downloaded += 1
        else:
            failed += 1
        if i % 20 == 0:
            print(f"  Progress: {i}/{total} (OK: {downloaded}, FAIL: {failed})")
    
    print(f"  Done: {downloaded} downloaded, {failed} failed, {total} total")
    return all_local_paths

# ============ STEP 2: Brand replacement ============
def replace_brand():
    """Replace 审小匠 with 审小智 everywhere"""
    print("\n" + "=" * 60)
    print("PHASE 2: Brand replacement (审小匠 → 审小智)")
    print("=" * 60)
    
    replacements = [
        ("审小匠", "审小智"),
        ("OpenCPAi", "OpenCPAi"),  # Keep English name
        ("opencpai.com", "opencpai.com"),  # Keep domain for now
        ("懂审计，更懂你", "懂审计，更懂你"),  # Keep slogan
        ("联信智擎（深圳）科技有限公司", "联信智擎（深圳）科技有限公司"),  # Keep company
    ]
    
    # Text file extensions to process
    text_exts = {'.html', '.css', '.js', '.json', '.svg', '.xml', '.txt', '.md'}
    
    count = 0
    for fpath in BASE_DIR.rglob('*'):
        if fpath.is_file() and fpath.suffix in text_exts:
            try:
                content = fpath.read_text(encoding='utf-8', errors='ignore')
                original = content
                
                # Main replacement
                content = content.replace("审小匠", "审小智")
                
                # Update HTML title
                content = content.replace(
                    "审小智 OpenCPAi | 懂审计，更懂你",
                    "审小智 OpenCPAi | 懂审计，更懂你"
                )
                
                # Update meta descriptions
                content = content.replace(
                    "审小智 OpenCPAi — 用AI技术解放审计人的双手",
                    "审小智 OpenCPAi — 用AI技术解放审计人的双手"
                )
                
                if content != original:
                    fpath.write_text(content, encoding='utf-8')
                    count += 1
            except Exception as e:
                pass
    
    print(f"  Modified {count} files")

# ============ STEP 3: Configure MiMo API ============
def configure_mimo_api():
    """Point AI functionality to MiMo API"""
    print("\n" + "=" * 60)
    print("PHASE 3: Configuring MiMo API")
    print("=" * 60)
    
    # Update config.js
    config_path = BASE_DIR / "js" / "config.js"
    if config_path.exists():
        content = config_path.read_text(encoding='utf-8')
        
        # Add MiMo API config
        mimo_config = """
// ========== 🤖 MiMo AI API 配置 ==========
const MIMO_API_CONFIG = {
    endpoint: 'https://token-plan-cn.xiaomimimo.com/v1',
    key: 'tp-cwrqbol5wha8oghj2e5ukjkshp0w8itmqrhgh57u02q6y516',
    model: 'mimo-v2-pro',
};
"""
        # Insert before the closing of OpenCPAiConfig
        content = content.replace(
            "const OpenCPAiConfig = {",
            f"const OpenCPAiConfig = {{\n    // MiMo AI API\n    MIMO_API: {{\n        endpoint: 'https://token-plan-cn.xiaomimimo.com/v1',\n        key: 'tp-cwrqbol5wha8oghj2e5ukjkshp0w8itmqrhgh57u02q6y516',\n        model: 'mimo-v2-pro',\n    }},"
        )
        
        # Make it work without backend
        content = content.replace(
            "backendUrl: getBackendUrl(),",
            "backendUrl: '',  // Using MiMo API directly"
        )
        
        config_path.write_text(content, encoding='utf-8')
        print("  Updated config.js with MiMo API settings")
    
    print("  Done")

# ============ STEP 4: Create local server ============
def create_server():
    """Create a Python server that serves the site + provides AI proxy"""
    print("\n" + "=" * 60)
    print("PHASE 4: Creating local server")
    print("=" * 60)
    
    server_code = '''#!/usr/bin/env python3
"""
审小智本地服务器
- 静态文件服务
- MiMo AI API代理
- 模拟后端API
"""
import http.server
import json
import os
import urllib.request
import urllib.error
from pathlib import Path

SITE_DIR = "/Users/wangshijie/Downloads/hermes/opencpai-clone"
MIMO_ENDPOINT = "https://token-plan-cn.xiaomimimo.com/v1"
MIMO_KEY = "tp-cwrqbol5wha8oghj2e5ukjkshp0w8itmqrhgh57u02q6y516"
MIMO_MODEL = "mimo-v2-pro"

class SiteHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=SITE_DIR, **kwargs)
    
    def do_GET(self):
        # API endpoints
        if self.path.startswith('/api/'):
            self.handle_api_get()
            return
        # Serve static files
        super().do_GET()
    
    def do_POST(self):
        if self.path.startswith('/api/'):
            self.handle_api_post()
            return
        self.send_error(404)
    
    def handle_api_get(self):
        """Handle GET API requests"""
        if self.path == '/api/v1/plans':
            self.send_json(self.get_plans())
        elif self.path.startswith('/api/wallet/packages'):
            self.send_json(self.get_wallet_packages())
        elif self.path.startswith('/api/user/info'):
            self.send_json(self.get_user_info())
        elif self.path.startswith('/api/auth/me'):
            self.send_json(self.get_user_info())
        else:
            self.send_json({"status": "ok", "message": "API endpoint"})
    
    def handle_api_post(self):
        """Handle POST API requests"""
        content_length = int(self.headers.get('Content-Length', 0))
        body = self.rfile.read(content_length) if content_length > 0 else b'{}'
        
        try:
            data = json.loads(body) if body else {}
        except:
            data = {}
        
        if self.path == '/api/auth/login':
            self.handle_login(data)
        elif self.path == '/api/auth/register' or '/register' in self.path:
            self.handle_register(data)
        elif self.path == '/api/chat/send' or self.path == '/api/chat':
            self.handle_chat(data)
        elif '/sms/' in self.path:
            self.send_json({"status": "ok", "code_id": "mock_code_id", "message": "验证码已发送"})
        elif '/verify' in self.path:
            self.send_json({"access_token": "mock_token_12345", "refresh_token": "mock_refresh", "token_type": "bearer"})
        elif self.path == '/api/auth/mfa/verify':
            self.send_json({"access_token": "mock_token_12345", "refresh_token": "mock_refresh", "token_type": "bearer"})
        else:
            self.send_json({"status": "ok"})
    
    def handle_login(self, data):
        """Mock login - accept any credentials"""
        self.send_json({
            "access_token": "mock_token_12345",
            "refresh_token": "mock_refresh",
            "token_type": "bearer",
            "user": {
                "id": "user_001",
                "email": data.get("email", "user@example.com"),
                "name": "审小智用户",
                "plan": "PRO"
            }
        })
    
    def handle_register(self, data):
        """Mock register"""
        self.send_json({
            "access_token": "mock_token_12345",
            "refresh_token": "mock_refresh",
            "token_type": "bearer",
            "user": {
                "id": "user_001",
                "email": data.get("email", ""),
                "phone": data.get("phone", ""),
                "name": "审小智用户",
                "plan": "FREE"
            }
        })
    
    def handle_chat(self, data):
        """Proxy chat to MiMo API"""
        messages = data.get("messages", [])
        if not messages:
            user_msg = data.get("message", data.get("content", ""))
            if user_msg:
                messages = [{"role": "user", "content": user_msg}]
        
        if not messages:
            self.send_json({"error": "No message provided"})
            return
        
        # Call MiMo API
        try:
            payload = json.dumps({
                "model": MIMO_MODEL,
                "messages": messages,
                "temperature": 0.7,
                "max_tokens": 2000,
                "stream": False
            }).encode('utf-8')
            
            req = urllib.request.Request(
                f"{MIMO_ENDPOINT}/chat/completions",
                data=payload,
                headers={
                    'Content-Type': 'application/json',
                    'Authorization': f'Bearer {MIMO_KEY}'
                }
            )
            
            with urllib.request.urlopen(req, timeout=60) as resp:
                result = json.loads(resp.read())
                self.send_json(result)
        except Exception as e:
            self.send_json({"error": str(e), "choices": [{"message": {"role": "assistant", "content": f"抱歉，AI服务暂时不可用: {str(e)}"}}]})
    
    def get_plans(self):
        """Mock pricing plans"""
        return {
            "plans": [
                {"id": "free", "name": "免费版", "price": 0, "period": "永久", "points": 30, "features": ["AI问答", "数据清洗", "现金流量表"]},
                {"id": "basic", "name": "普通版", "price_monthly": 68, "price_yearly": 698, "points": 30, "features": ["数据清洗", "智能预审", "报告复核"]},
                {"id": "pro", "name": "专业版", "price_monthly": 399, "price_yearly": 4680, "points": 200, "features": ["所有普通版功能", "母子合并", "研发台账"]},
                {"id": "premium", "name": "尊享版", "price": 19800, "period": "/年", "points": 1200, "features": ["所有专业版功能", "实质性程序", "5人协作"]},
                {"id": "team", "name": "旗舰版", "price": 59800, "period": "/年", "points": 5000, "features": ["所有尊享版功能", "20人团队", "专属部署"]},
            ]
        }
    
    def get_wallet_packages(self):
        """Mock wallet packages"""
        return {
            "packages": [
                {"id": "light", "name": "轻量包", "price": 100, "points": 20, "per_point": 5},
                {"id": "standard", "name": "标准包", "price": 200, "points": 50, "per_point": 4},
                {"id": "premium", "name": "豪华包", "price": 300, "points": 100, "per_point": 3},
            ]
        }
    
    def get_user_info(self):
        """Mock user info"""
        auth = self.headers.get('Authorization', '')
        if not auth or auth == 'Bearer null':
            self.send_error(401)
            return
        return {
            "id": "user_001",
            "email": "user@example.com",
            "name": "审小智用户",
            "plan": "PRO",
            "points_remaining": 180,
            "org": {"name": "示例会计师事务所"}
        }
    
    def send_json(self, data):
        """Send JSON response"""
        body = json.dumps(data, ensure_ascii=False).encode('utf-8')
        self.send_response(200)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', len(body))
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, Authorization')
        self.end_headers()
        self.wfile.write(body)
    
    def do_OPTIONS(self):
        """Handle CORS preflight"""
        self.send_response(200)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, Authorization')
        self.end_headers()
    
    def log_message(self, format, *args):
        """Suppress default logging for static files"""
        if '/api/' in str(args[0]):
            super().log_message(format, *args)

if __name__ == '__main__':
    PORT = 8888
    server = http.server.HTTPServer(('0.0.0.0', PORT), SiteHandler)
    print(f"\\n🐟 审小智网站服务器已启动!")
    print(f"   访问: http://localhost:{PORT}")
    print(f"   AI对话: http://localhost:{PORT}/chat/")
    print(f"   按 Ctrl+C 停止\\n")
    server.serve_forever()
'''
    
    server_path = BASE_DIR / "server.py"
    server_path.write_text(server_code, encoding='utf-8')
    print(f"  Created server.py ({len(server_code)} bytes)")
    print("  Done")

# ============ MAIN ============
if __name__ == '__main__':
    os.chdir(BASE_DIR)
    
    download_all_resources()
    replace_brand()
    configure_mimo_api()
    create_server()
    
    print("\n" + "=" * 60)
    print("BUILD COMPLETE!")
    print("=" * 60)
    print(f"\nStart server: cd {BASE_DIR} && python3 server.py")
    print(f"Then open: http://localhost:8888")
