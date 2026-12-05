/* 本地开源库工具 · 二维码 / 条形码 / Excel / ZIP（库文件放在 js/lib，运行时零网络请求） */
(function (T) {
  function add(id, name, cat, desc, icon, run, options) { T.register({ id, name, cat, desc, icon, run, options }); }
  function custom(id, name, cat, desc, icon, fn) { T.register({ id, name, cat, desc, icon, custom: fn }); }
  const btn = (host, text, primary) => { const b = document.createElement('button'); b.className = 'btn' + (primary ? ' primary' : ''); b.textContent = text; host.appendChild(b); return b; };
  const taStyle = 'width:100%;min-height:150px;margin-top:10px;padding:12px;border-radius:12px;border:1px solid var(--border);background:var(--input-bg);color:var(--text);font-family:monospace;font-size:11px';
  const row = (host, label, make) => { const r = T.el('div', 'preview-row'); r.appendChild(T.el('label', '', label)); const n = make(); r.appendChild(n); host.appendChild(r); return n; };

  custom('x-qr-gen', '二维码生成和解码', '转换', '用本地 qrcode-generator 生成 SVG 二维码', '▦', (host, api) => {
    const inp = row(host, '内容', () => { const n = document.createElement('input'); n.type = 'text'; n.value = 'https://example.com'; return n; });
    const lvl = row(host, '纠错级别', () => { const n = document.createElement('select'); [['L','L 7%'],['M','M 15%'],['Q','Q 25%'],['H','H 30%']].forEach(([v,t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; n.appendChild(o); }); n.value = 'M'; return n; });
    const go = btn(host, '生成二维码', true);
    const view = document.createElement('div'); view.style.cssText = 'margin-top:12px;padding:16px;background:#fff;border-radius:16px;min-height:120px;display:flex;align-items:center;justify-content:center;overflow:auto'; host.appendChild(view);
    const out = document.createElement('textarea'); out.readOnly = true; out.style.cssText = taStyle; host.appendChild(out);
    function draw() {
      try {
        const qr = qrcode(0, lvl.value); qr.addData(inp.value || ' '); qr.make();
        view.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2 });
        out.value = qr.createSvgTag({ cellSize: 4, margin: 2 }); api.setOutput(out.value);
      } catch (e) { api.toast('生成失败：' + e.message); api.setOutput('生成失败：' + e.message); }
    }
    go.addEventListener('click', draw); inp.addEventListener('input', draw); draw();
  });
  custom('x-qr-decode', '二维码解码', '转换', '上传二维码图片，本机识别内容', '⌕', (host, api) => {
    host.appendChild(T.el('div', 'hint', '识别在本机完成，图片不会上传。'));
    const file = document.createElement('input'); file.type = 'file'; file.accept = 'image/*'; file.style.cssText = 'color:var(--text)'; host.appendChild(file);
    const canvas = document.createElement('canvas'); canvas.style.cssText = 'max-width:100%;margin-top:10px;border-radius:12px'; host.appendChild(canvas);
    const out = document.createElement('textarea'); out.readOnly = true; out.style.cssText = taStyle; host.appendChild(out);
    file.addEventListener('change', () => {
      const f = file.files[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        const im = new Image();
        im.onload = () => {
          canvas.width = im.width; canvas.height = im.height;
          const c = canvas.getContext('2d', { willReadFrequently: true }); c.drawImage(im, 0, 0);
          const d = c.getImageData(0, 0, canvas.width, canvas.height);
          const res = jsQR(d.data, d.width, d.height, { inversionAttempts: 'attemptBoth' });
          out.value = res ? res.data : '未识别到二维码，请尝试更清晰的图片'; api.setOutput(out.value);
        };
        im.src = r.result;
      };
      r.readAsDataURL(f);
    });
  });
  custom('x-barcode', '条形码生成器', '转换', '用本地 JsBarcode 生成 CODE128/EAN/UPC 等条码', '▥', (host, api) => {
    const inp = row(host, '内容', () => { const n = document.createElement('input'); n.type = 'text'; n.value = '123456789012'; return n; });
    const fmt = row(host, '格式', () => { const n = document.createElement('select'); ['CODE128','CODE39','EAN13','EAN8','UPC','ITF','MSI','pharmacode'].forEach(f => { const o = document.createElement('option'); o.value = f; o.textContent = f; n.appendChild(o); }); return n; });
    const go = btn(host, '生成条码', true);
    const view = document.createElement('div'); view.style.cssText = 'margin-top:12px;padding:16px;background:#fff;border-radius:16px;min-height:100px'; host.appendChild(view);
    const out = document.createElement('textarea'); out.readOnly = true; out.style.cssText = taStyle; host.appendChild(out);
    go.addEventListener('click', () => {
      try {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        JsBarcode(svg, inp.value, { format: fmt.value, lineColor: '#111', background: '#fff', displayValue: true, width: 2, height: 80 });
        view.innerHTML = svg.outerHTML; out.value = svg.outerHTML; api.setOutput(out.value);
      } catch (e) { api.toast('生成失败：' + e.message); api.setOutput('生成失败：' + e.message); }
    });
  });
  add('x-json2xlsx', 'JSON 转 Excel', '转换', '把对象数组导出为 .xlsx Data URL', 'XLS', async (input, ctx) => {
    let rows; try { rows = JSON.parse(String(input)); } catch (e) { throw new Error('JSON 解析失败：' + e.message); }
    if (!Array.isArray(rows) || !rows.length || typeof rows[0] !== 'object') throw new Error('请输入对象数组');
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), ctx.opts.sheet || 'Sheet1');
    const b64 = XLSX.write(wb, { bookType: 'xlsx', type: 'base64' });
    return 'data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,' + b64 + '\n\n（复制到浏览器地址栏可下载；共 ' + rows.length + ' 行 ' + Object.keys(rows[0]).length + ' 列）';
  }, [{ key: 'sheet', label: '工作表名', type: 'text', value: 'Sheet1' }]);
  custom('x-xlsx2json', 'Excel 转 JSON', '转换', '上传 .xlsx/.xls 文件，本机读取为 JSON', 'JSON', (host, api) => {
    const file = document.createElement('input'); file.type = 'file'; file.accept = '.xlsx,.xls,.csv'; file.style.cssText = 'color:var(--text)'; host.appendChild(file);
    const out = document.createElement('textarea'); out.readOnly = true; out.style.cssText = taStyle; host.appendChild(out);
    file.addEventListener('change', () => {
      const f = file.files[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          const wb = XLSX.read(new Uint8Array(r.result), { type: 'array' });
          const result = {};
          wb.SheetNames.forEach(n => result[n] = XLSX.utils.sheet_to_json(wb.Sheets[n], { defval: '' }));
          out.value = JSON.stringify(result, null, 2); api.setOutput(out.value);
        } catch (e) { api.toast('读取失败：' + e.message); api.setOutput('读取失败：' + e.message); }
      };
      r.readAsArrayBuffer(f);
    });
  });
  custom('x-zip-pack', '在线解压缩 · 打包', '其他工具', '把多段文本打包成 ZIP Data URL', 'ZIP', (host, api) => {
    host.appendChild(T.el('div', 'hint', '格式：每行「文件名=内容」，一行对应一个文件。'));
    const ta = document.createElement('textarea'); ta.value = 'hello.txt=你好，灵云工具箱\ndata.json={"a":1}'; ta.style.cssText = 'width:100%;min-height:130px;padding:12px;border-radius:12px;border:1px solid var(--border);background:var(--input-bg);color:var(--text)'; host.appendChild(ta);
    const go = btn(host, '打包 ZIP', true);
    const out = document.createElement('textarea'); out.readOnly = true; out.style.cssText = taStyle; host.appendChild(out);
    go.addEventListener('click', async () => {
      try {
        const zip = new JSZip();
        T.splitLines(ta.value).forEach(l => { const m = /^([^=]+)=(.*)$/.exec(l); if (m) zip.file(m[1].trim(), m[2]); });
        const b64 = await zip.generateAsync({ type: 'base64' });
        out.value = 'data:application/zip;base64,' + b64; api.setOutput(out.value); api.toast('已打包');
      } catch (e) { api.toast('失败：' + e.message); }
    });
  });
  custom('x-zip-read', '在线解压缩 · 文件列表', '其他工具', '上传 ZIP 查看文件列表与文本文件内容', '▤', (host, api) => {
    const file = document.createElement('input'); file.type = 'file'; file.accept = '.zip'; file.style.cssText = 'color:var(--text)'; host.appendChild(file);
    const out = document.createElement('textarea'); out.readOnly = true; out.style.cssText = taStyle; host.appendChild(out);
    file.addEventListener('change', async () => {
      const f = file.files[0]; if (!f) return;
      try {
        const z = await JSZip.loadAsync(f); const names = Object.keys(z.files).filter(n => !z.files[n].dir);
        let text = '文件列表（' + names.length + '）：\n' + names.join('\n') + '\n\n文本内容：\n';
        for (const n of names.slice(0, 20)) { if (/\.(txt|json|csv|md|html|js|css|xml)$/i.test(n)) text += '\n--- ' + n + ' ---\n' + (await z.file(n).async('string')).slice(0, 2000); }
        out.value = text; api.setOutput(text);
      } catch (e) { api.toast('读取失败：' + e.message); out.value = '读取失败：' + e.message; }
    });
  });
  function genRecord(obj, lang) {
    const keys = Object.keys(obj);
    if (lang === 'record') return 'public record Root(' + keys.map(k => (/int|float/i.test(typeof obj[k]) ? 'Number' : 'String') + ' ' + k).join(', ') + ') {}';
    if (lang === 'groovy') return 'class Root {\n' + keys.map(k => '    ' + (/number/i.test(typeof obj[k]) ? 'def' : 'String') + ' ' + k).join('\n') + '\n}';
    if (lang === 'scala') return 'case class Root(\n' + keys.map(k => '  ' + k + ': ' + (/number/i.test(typeof obj[k]) ? 'Double' : 'String')).join(',\n') + '\n)';
    if (lang === 'lua') return 'local Root = {\n' + keys.map(k => '  ' + k + ' = ' + JSON.stringify(obj[k])).join(',\n') + '\n}\nreturn Root';
    if (lang === 'perl') return 'my $root = {\n' + keys.map(k => "  '" + k + "' => " + JSON.stringify(obj[k])).join(',\n') + '\n};';
    return 'var root = ' + JSON.stringify(obj, null, 2) + ';';
  }
  [['record','Java Record'],['groovy','Groovy'],['scala','Scala'],['lua','Lua'],['perl','Perl'],['js','JavaScript 对象']].forEach(([k, label]) => {
    add('x-codegen-' + k, 'JSON 转 ' + label, 'JSON工具', '生成 ' + label + ' 风格的数据定义', '{ }', input => {
      const v = JSON.parse(String(input)); if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('请输入 JSON 对象');
      return genRecord(v, k);
    });
  });
})(window.TB);
