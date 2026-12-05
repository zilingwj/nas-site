/* NAS 自有工具入口：这些页面原本就在 nginx 的 tools 目录，合并后统一从工具站进入 */
(function (T) {
  const pages = [
    ['nas-ai-index', '灵云AI 多模型助手', '多模型智能助手导航', 'ai-index.html'],
    ['nas-ai', '灵云AI', 'AI 对话入口', 'ai.html'],
    ['nas-control', '共享客户端控制台', 'P2P 共享客户端控制台', 'control.html'],
    ['nas-dj', '短剧大全', '短剧聚合', 'dj.html'],
    ['nas-fanyi', '智能翻译与语音合成', '翻译与朗读', 'fanyi.html'],
    ['nas-luxiang', '屏幕共享与录制', '稳定版屏幕共享录制', 'luxiang.html'],
    ['nas-luyin', '音频录制工具', '本机音频录制', 'luyin.html'],
    ['nas-lym', '灵云音乐', '音乐播放', 'lym.html'],
    ['nas-md', 'Markdown 编辑器', 'Markdown 写作预览', 'md.html'],
    ['nas-mv', '酷狗 MV Hash 提取', 'MV Hash 解析', 'mv.html'],
    ['nas-nginx-editor', 'Nginx 配置编辑器', '在线编辑 nginx 配置', 'nginx-editor.html'],
    ['nas-p2p', 'P2P 文件传输', '修复版 P2P 传输', 'p2p.html'],
    ['nas-rustdesk', 'RustDesk 远程桌面', '开源远程桌面下载', 'rust.html'],
    ['nas-share', '分布式文件共享中心', '文件共享中心', 'share.html'],
    ['nas-software', '软件搜索', '多多软件站搜索', 'software.html'],
    ['nas-sound', '灵云语音合成', '文字转语音', 'sound.html'],
    ['nas-k歌台', '灵云 K 歌台', 'K 歌与伴奏', 'sc/index.html'],
    ['nas-歌词视频', 'JIZURA 歌词视频', '歌词动态视频制作', 'zm/index.html'],
    ['nas-导航', '在线工具导航', '原有 777 条工具导航页', 'tools.html']
  ];
  pages.forEach(([id, name, desc, path]) => {
    T.register({
      id, name, cat: 'NAS 工具', desc, icon: 'N',
      custom(host, api) {
        const box = T.el('div', 'nas-open');
        box.appendChild(T.el('h3', '', T.escapeHtml(name)));
        box.appendChild(T.el('p', '', T.escapeHtml(desc)));
        const a = document.createElement('a');
        a.className = 'btn primary';
        a.href = path;
        a.target = '_blank';
        a.textContent = '打开工具 →';
        box.appendChild(a);
        host.appendChild(box);
        api.setOutput(path);
      }
    });
  });
})(window.TB);
