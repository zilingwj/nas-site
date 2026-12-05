/* 知识文档 · 40 篇说明内容统一阅读器（原伪工具整合） */
(function (T) {
  const docs = window.TB_KNOWLEDGE || [];
  T.register({
    id: 'knowledge-doc', name: '知识文档中心', cat: '文档速查', icon: '▤', custom: true,
    desc: '40 篇离线速查与说明文档，支持分类浏览与全文搜索',
    custom(host, api) {
      const cats = ['全部', ...new Set(docs.map(d => d.cat))];
      let curCat = '全部', curDoc = null, keyword = '';

      const wrap = T.el('div', 'kd-wrap');
      wrap.innerHTML =
        '<div class="kd-side">' +
          '<input class="kd-search" type="text" placeholder="搜索文档标题或内容…" autocomplete="off">' +
          '<div class="kd-nav"></div>' +
        '</div>' +
        '<div class="kd-reader">' +
          '<div class="kd-head"><div><h3 class="kd-title"></h3><p class="kd-desc"></p></div>' +
            '<div class="kd-actions"><button class="btn kd-copy">复制</button><button class="btn kd-download">下载 .txt</button></div></div>' +
          '<pre class="kd-content"></pre>' +
        '</div>';
      host.appendChild(wrap);

      const search = wrap.querySelector('.kd-search');
      const nav = wrap.querySelector('.kd-nav');
      const title = wrap.querySelector('.kd-title');
      const desc = wrap.querySelector('.kd-desc');
      const content = wrap.querySelector('.kd-content');

      function filtered() {
        const kw = keyword.trim().toLowerCase();
        return docs.filter(d => (curCat === '全部' || d.cat === curCat) &&
          (!kw || d.name.toLowerCase().includes(kw) || d.desc.toLowerCase().includes(kw) || d.content.toLowerCase().includes(kw)));
      }

      function renderNav() {
        nav.innerHTML = '';
        const list = filtered();
        cats.forEach(cat => {
          const total = cat === '全部' ? docs.length : docs.filter(d => d.cat === cat).length;
          const head = T.el('div', 'kd-cat' + (cat === curCat ? ' active' : ''));
          head.textContent = cat + '  (' + total + ')';
          head.addEventListener('click', () => { curCat = cat; renderNav(); renderList(); });
          nav.appendChild(head);
          if (cat !== curCat) return;
          list.filter(d => cat === '全部' || d.cat === cat).forEach(d => {
            const item = T.el('button', 'kd-item' + (curDoc && curDoc.id === d.id ? ' active' : ''));
            item.textContent = d.name;
            item.addEventListener('click', () => select(d));
            nav.appendChild(item);
          });
        });
      }

      function renderList() {
        const list = filtered();
        if (!curDoc || !list.some(d => d.id === curDoc.id)) select(list[0] || null, true);
        else renderNav();
      }

      function select(d, silent) {
        curDoc = d;
        renderNav();
        if (!d) {
          title.textContent = '没有匹配的文档';
          desc.textContent = '换个关键词试试';
          content.textContent = '';
          api.setOutput('');
          return;
        }
        title.textContent = d.name;
        desc.textContent = d.cat + ' · ' + d.desc;
        content.textContent = d.content;
        api.setOutput(d.content);
        if (!silent) T.toast('已打开「' + d.name + '」');
      }

      search.addEventListener('input', e => { keyword = e.target.value; renderList(); });
      wrap.querySelector('.kd-copy').addEventListener('click', () => {
        if (!curDoc) return T.toast('暂无内容');
        T.copy(curDoc.content);
      });
      wrap.querySelector('.kd-download').addEventListener('click', () => {
        if (!curDoc) return T.toast('暂无内容');
        T.download(curDoc.name + '.txt', curDoc.content);
      });

      renderNav();
      select(docs[0] || null, true);
    }
  });
})(window.TB);
