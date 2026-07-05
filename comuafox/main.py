import os
from camoufox.server import launch_server

ws_path = os.getenv('PLAYWRIGHT_WS_PATH', '/browser')
port = int(os.getenv('PLAYWRIGHT_PORT', '46677'))
use_proxy = os.getenv('USE_PROXY', 'false').lower() == 'true'

proxy_config = {
    'server': 'socks5://warp_socks_plus:2080',
} if use_proxy else None

launch_server(
    ws_path=ws_path,
    port=port,
    headless="virtual",
    humanize=True,
    os="windows",
    enable_cache=True,
    geoip=True,
    proxy=proxy_config,
    persistent_context=True,
    user_data_dir="/data/browser"
)
