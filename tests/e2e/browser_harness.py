import json
import mimetypes
import os
import posixpath
import re
import shutil
import socket
import subprocess
import tempfile
import time
from base64 import b64encode
from http.cookiejar import CookieJar
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import HTTPCookieProcessor, Request, build_opener, urlopen

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]


class BrowserHarness:
    def __init__(self, bridge=False, chromium=None, fixtures=True):
        self.bridge = bridge
        self.fixtures = fixtures
        self.chromium = chromium or shutil.which('chromium')
        self.errors = []
        self.images = {}
        self.modules = {}
        self.css = ''
        self.browser = None
        self.playwright = None
        self.process = None
        self.temporary = None
        self.log = None
        if bridge:
            for file in (ROOT / 'frontend/picture').rglob('*'):
                if file.is_file():
                    key = '/' + file.relative_to(ROOT / 'frontend').as_posix()
                    self.images[key] = 'data:' + mimetypes.guess_type(file.name)[0] + ';base64,' + b64encode(file.read_bytes()).decode()
            imports = re.findall(r"url\('./(.*?)'\)", (ROOT / 'frontend/css/main.css').read_text())
            self.css = '\n'.join((ROOT / 'frontend/css' / name).read_text() for name in imports)
            for old, new in self.images.items():
                self.css = self.css.replace(old, new)
            for file in (ROOT / 'frontend/js').rglob('*.js'):
                name = file.relative_to(ROOT / 'frontend/js').as_posix()
                source = re.sub(r"(from\s*['\"])(\.[^'\"]+)(['\"])", lambda m: m[1] + 'drivelux/' + posixpath.normpath(posixpath.join(posixpath.dirname(name), m[2])) + m[3], file.read_text())
                for old, new in self.images.items():
                    source = source.replace(old, new)
                self.modules['drivelux/' + name] = 'const {location,history,fetch}=window.__previewEnvironment;\n' + source

    def __enter__(self):
        self.temporary = tempfile.TemporaryDirectory(prefix='drivelux-hero-')
        with socket.socket() as probe:
            probe.bind(('127.0.0.1', 0))
            port = probe.getsockname()[1]
        self.base = f'http://127.0.0.1:{port}'
        env = {**os.environ, 'PORT': str(port), 'DB_PATH': str(Path(self.temporary.name) / 'hero.sqlite'), 'NODE_ENV': 'test', 'ENABLE_DEMO_PAYMENTS': 'true'}
        if self.fixtures:
            subprocess.run(['node', 'tests/fixtures/prepare.mjs', env['DB_PATH']], cwd=ROOT, env=env, check=True)
        self.log = open(Path(self.temporary.name) / 'server.log', 'w+')
        self.process = subprocess.Popen(['node', 'backend/server.mjs'], cwd=ROOT, env=env, stdout=self.log, stderr=self.log)
        try:
            for _ in range(100):
                if self.process.poll() is not None:
                    self.log.seek(0)
                    raise RuntimeError(self.log.read())
                try:
                    with urlopen(self.base + '/api/health', timeout=1) as response:
                        if response.status == 200:
                            break
                except Exception:
                    time.sleep(.05)
            else:
                raise RuntimeError('Server did not start')
            self.playwright = sync_playwright().start()
            options = {'headless': True, 'args': ['--no-sandbox']}
            if self.chromium:
                options['executable_path'] = self.chromium
            self.browser = self.playwright.chromium.launch(**options)
            return self
        except Exception:
            self.__exit__(None, None, None)
            raise

    def embed(self, value):
        if isinstance(value, dict):
            return {key: self.embed(item) for key, item in value.items()}
        if isinstance(value, list):
            return [self.embed(item) for item in value]
        return self.images.get(value, value) if isinstance(value, str) else value

    def new_page(self, width=1440, height=1000, reduced_motion='no-preference'):
        context = self.browser.new_context(viewport={'width': width, 'height': height}, device_scale_factor=1, is_mobile=width < 620, has_touch=width < 620, reduced_motion=reduced_motion)
        context.route('https://fonts.googleapis.com/**', lambda route: route.abort())
        context.route('https://fonts.gstatic.com/**', lambda route: route.abort())
        page = context.new_page()
        page.set_default_timeout(10000)
        page.on('pageerror', lambda error: self.errors.append(str(error)))
        if self.bridge:
            opener = build_opener(HTTPCookieProcessor(CookieJar()))

            def bridge_fetch(url, method='GET', payload=None):
                if not url.startswith(('/api/', '/html/')):
                    raise ValueError('Only local API and template requests are supported')
                request = Request(self.base + url, data=payload.encode() if payload else None, method=method, headers={'Content-Type': 'application/json'})
                try:
                    response = opener.open(request, timeout=10)
                except HTTPError as error:
                    response = error
                with response:
                    text = response.read().decode()
                    if url.startswith('/api/'):
                        text = json.dumps(self.embed(json.loads(text)), ensure_ascii=False)
                    else:
                        for old, new in self.images.items():
                            text = text.replace(old, new)
                    return {'status': response.status, 'text': text, 'contentType': response.headers.get('content-type', 'text/plain')}

            page.expose_function('__bridgeFetch', bridge_fetch)
        return context, page

    def load(self, page, path='/'):
        if not self.bridge:
            page.goto(self.base + path, wait_until='domcontentloaded')
            return
        page.goto('about:blank')
        page.set_content('<!doctype html><html lang="vi"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="' + self.base + '/"><style>' + self.css + '</style></head><body><div id="app"></div><div id="toast-region" aria-live="polite"></div><div id="dialog-root"></div></body></html>')
        page.evaluate('''({sources,url}) => {
            const u=new URL(url);
            const location={pathname:u.pathname,search:u.search,hash:u.hash,origin:u.origin};
            const history={pushState:(_state,_title,path)=>{const next=new URL(path,location.origin);Object.assign(location,{pathname:next.pathname,search:next.search,hash:next.hash});}};
            const fetch=async(url,options={})=>{const result=await window.__bridgeFetch(url,options.method||'GET',options.body||null);return new Response(result.text,{status:result.status,headers:{'content-type':result.contentType}});};
            window.__previewEnvironment={location,history,fetch};
            const imports={};
            for(const [name,source]of Object.entries(sources))imports[name]=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
            const map=document.createElement('script');map.type='importmap';map.textContent=JSON.stringify({imports});document.head.append(map);
            const entry=document.createElement('script');entry.type='module';entry.textContent="import 'drivelux/main.js';";document.body.append(entry);
        }''', {'sources': self.modules, 'url': self.base + path})

    def current_path(self, page):
        return page.evaluate('window.__previewEnvironment?.location.pathname || location.pathname')

    def __exit__(self, *_):
        if self.browser:
            self.browser.close()
        if self.playwright:
            self.playwright.stop()
        if self.process:
            self.process.terminate()
            self.process.wait(timeout=5)
        if self.log:
            self.log.close()
        if self.temporary:
            self.temporary.cleanup()
