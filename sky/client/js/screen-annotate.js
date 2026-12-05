// ==================== 屏幕共享标注模块 ====================
// 在共享画面上画笔标注，通过 WebSocket 同步给所有人

(function() {
  let canvas = null;
  let ctx = null;
  let isDrawing = false;
  let isAnnotationMode = false;
  let currentColor = '#ff3366';
  let currentWidth = 3;
  let lastX = 0;
  let lastY = 0;
  let toolbar = null;

  // 颜色列表
  const COLORS = ['#ff3366', '#00e5ff', '#fbbf24', '#22c55e', '#a855f7', '#ffffff'];

  /**
   * 初始化标注画布
   */
  function init() {
    const screenArea = document.getElementById('mainScreenArea') || document.getElementById('screenSharePane');
    if (!screenArea) {
      return;
    }

    // 创建 canvas 覆盖层
    canvas = document.createElement('canvas');
    canvas.id = 'annotationCanvas';
    canvas.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      z-index: 10;
      display: none;
    `;
    screenArea.style.position = 'relative';
    screenArea.appendChild(canvas);

    ctx = canvas.getContext('2d');

    // 创建工具栏
    toolbar = document.createElement('div');
    toolbar.id = 'annotationToolbar';
    toolbar.style.cssText = `
      position: absolute;
      top: 8px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 20;
      display: none;
      gap: 6px;
      align-items: center;
      padding: 6px 10px;
      background: rgba(10, 14, 39, 0.9);
      border: 1px solid rgba(255, 255, 255, 0.15);
      border-radius: 24px;
      backdrop-filter: blur(10px);
    `;
    
    toolbar.innerHTML = `
      ${COLORS.map((c, i) => `<button class="anno-color" data-color="${c}" style="width:22px;height:22px;border-radius:50%;background:${c};border:2px solid ${i===0?'#fff':'transparent'};cursor:pointer;transition:all 0.2s;"></button>`).join('')}
      <div style="width:1px;height:20px;background:rgba(255,255,255,0.15);margin:0 4px;"></div>
      <button class="anno-pen" title="画笔" style="width:28px;height:28px;border:none;background:rgba(0,229,255,0.2);border-radius:6px;cursor:pointer;font-size:14px;">✏️</button>
      <button class="anno-eraser" title="橡皮擦" style="width:28px;height:28px;border:none;background:rgba(255,255,255,0.1);border-radius:6px;cursor:pointer;font-size:14px;">🧹</button>
      <button class="anno-clear" title="清空" style="width:28px;height:28px;border:none;background:rgba(239,68,68,0.2);border-radius:6px;cursor:pointer;font-size:14px;">🗑️</button>
      <div style="width:1px;height:20px;background:rgba(255,255,255,0.15);margin:0 4px;"></div>
      <button class="anno-close" title="关闭标注" style="width:28px;height:28px;border:none;background:rgba(255,255,255,0.1);border-radius:6px;cursor:pointer;font-size:14px;">✕</button>
    `;
    screenArea.appendChild(toolbar);

    // 事件绑定
    bindEvents();
    
  }

  function bindEvents() {
    // 画布鼠标事件
    canvas.addEventListener('mousedown', startDraw);
    canvas.addEventListener('mousemove', draw);
    canvas.addEventListener('mouseup', stopDraw);
    canvas.addEventListener('mouseleave', stopDraw);
    
    // 触摸事件
    canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const touch = e.touches[0];
      startDraw({ clientX: touch.clientX, clientY: touch.clientY });
    });
    canvas.addEventListener('touchmove', (e) => {
      e.preventDefault();
      const touch = e.touches[0];
      draw({ clientX: touch.clientX, clientY: touch.clientY });
    });
    canvas.addEventListener('touchend', stopDraw);

    // 工具栏事件
    toolbar.querySelectorAll('.anno-color').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        currentColor = btn.dataset.color;
        currentWidth = 3;
        toolbar.querySelectorAll('.anno-color').forEach(b => b.style.border = '2px solid transparent');
        btn.style.border = '2px solid #fff';
        toolbar.querySelector('.anno-pen').style.background = 'rgba(0,229,255,0.2)';
        toolbar.querySelector('.anno-eraser').style.background = 'rgba(255,255,255,0.1)';
      };
    });

    toolbar.querySelector('.anno-pen').onclick = (e) => {
      e.stopPropagation();
      currentWidth = 3;
      e.currentTarget.style.background = 'rgba(0,229,255,0.3)';
      toolbar.querySelector('.anno-eraser').style.background = 'rgba(255,255,255,0.1)';
    };

    toolbar.querySelector('.anno-eraser').onclick = (e) => {
      e.stopPropagation();
      currentWidth = 20;
      e.currentTarget.style.background = 'rgba(0,229,255,0.3)';
      toolbar.querySelector('.anno-pen').style.background = 'rgba(255,255,255,0.1)';
    };

    toolbar.querySelector('.anno-clear').onclick = (e) => {
      e.stopPropagation();
      clearCanvas();
      sendAnnotation({ action: 'clear' });
    };

    toolbar.querySelector('.anno-close').onclick = (e) => {
      e.stopPropagation();
      toggleAnnotation(false);
    };
  }

  function resizeCanvas() {
    if (!canvas) return;
    const rect = canvas.parentElement.getBoundingClientRect();
    const oldData = canvas.toDataURL();
    canvas.width = rect.width;
    canvas.height = rect.height;
    // 恢复之前的内容
    const img = new Image();
    img.onload = () => ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    img.src = oldData;
  }

  function getPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width * canvas.width,
      y: (e.clientY - rect.top) / rect.height * canvas.height
    };
  }

  function startDraw(e) {
    if (!isAnnotationMode) return;
    isDrawing = true;
    const pos = getPos(e);
    lastX = pos.x;
    lastY = pos.y;
  }

  function draw(e) {
    if (!isDrawing || !isAnnotationMode) return;
    const pos = getPos(e);
    
    ctx.strokeStyle = currentColor;
    ctx.lineWidth = currentWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    
    // 橡皮擦模式
    if (currentWidth >= 20) {
      ctx.globalCompositeOperation = 'destination-out';
    } else {
      ctx.globalCompositeOperation = 'source-over';
    }
    
    ctx.beginPath();
    ctx.moveTo(lastX, lastY);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    
    // 发送绘制数据
    sendAnnotation({
      action: 'draw',
      from: { x: lastX / canvas.width, y: lastY / canvas.height },
      to: { x: pos.x / canvas.width, y: pos.y / canvas.height },
      color: currentColor,
      width: currentWidth,
      erase: currentWidth >= 20
    });
    
    lastX = pos.x;
    lastY = pos.y;
  }

  function stopDraw() {
    isDrawing = false;
  }

  function clearCanvas() {
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  /**
   * 切换标注模式
   */
  function toggleAnnotation(force) {
    isAnnotationMode = force !== undefined ? force : !isAnnotationMode;
    if (canvas) canvas.style.display = isAnnotationMode ? 'block' : 'none';
    if (canvas) canvas.style.pointerEvents = isAnnotationMode ? 'auto' : 'none';
    if (toolbar) toolbar.style.display = isAnnotationMode ? 'flex' : 'none';
    if (isAnnotationMode) resizeCanvas();
  }

  /**
   * 发送标注数据到其他用户
   */
  function sendAnnotation(data) {
    if (typeof send === 'function') {
      send({ type: 'annotation', ...data });
    } else if (window.ws && window.ws.readyState === 1) {
      window.ws.send(JSON.stringify({ type: 'annotation', ...data }));
    }
  }

  /**
   * 接收并渲染其他用户的标注
   */
  function receiveAnnotation(data) {
    if (!ctx || !canvas) return;
    
    if (data.action === 'clear') {
      clearCanvas();
      return;
    }
    
    if (data.action === 'draw') {
      ctx.strokeStyle = data.color;
      ctx.lineWidth = data.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalCompositeOperation = data.erase ? 'destination-out' : 'source-over';
      
      ctx.beginPath();
      ctx.moveTo(data.from.x * canvas.width, data.from.y * canvas.height);
      ctx.lineTo(data.to.x * canvas.width, data.to.y * canvas.height);
      ctx.stroke();
    }
  }

  // 拦截 WebSocket 消息中的标注数据
  function interceptWsMessage(msg) {
    if (msg.type === 'annotation') {
      receiveAnnotation(msg);
      return true;
    }
    return false;
  }

  // 公开 API
  window.ScreenAnnotate = {
    init,
    toggleAnnotation,
    receiveAnnotation,
    interceptWsMessage,
    isActive: () => isAnnotationMode
  };

  // 自动初始化（延迟，等 DOM 加载完）
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(init, 1000));
  } else {
    setTimeout(init, 1000);
  }

})();
