// ========== 登录注册弹窗功能 ==========

    // 根据登录状态显示/隐藏登录/退出按钮
    // 游客（含首次打开网页的新访客）：显示“登录”按钮，隐藏“退出”
    // 已登录用户：隐藏“登录”，显示“退出”
    // 注意：此函数必须在认证状态确定（guestLogin / autoAuthenticate 异步完成后）再次调用，
    // 否则首屏会因 localStorage 中 skyIsGuest 尚未写入而误判为已登录。
    function updateAuthButtons() {
      const isGuest = localStorage.getItem('skyIsGuest') === 'true';
      const authBtn = document.getElementById('authBtn');
      const logoutBtn = document.getElementById('logoutBtn');
      if (authBtn) authBtn.style.display = isGuest ? 'flex' : 'none';
      if (logoutBtn) logoutBtn.style.display = isGuest ? 'none' : 'flex';
    }
    window.updateAuthButtons = updateAuthButtons;

    function switchAuthTab(tab) {
      document.querySelectorAll('.auth-tab').forEach(el => el.classList.remove('active'));
      document.querySelectorAll('.auth-form-wrapper').forEach(el => el.classList.remove('active'));
      document.querySelector(`.auth-tab[onclick="switchAuthTab('${tab}')"]`).classList.add('active');
      document.getElementById(`auth${tab.charAt(0).toUpperCase() + tab.slice(1)}Form`).classList.add('active');
      document.getElementById('authLoginError').style.display = 'none';
      document.getElementById('authRegError').style.display = 'none';
      document.getElementById('authSuccessMsg').style.display = 'none';
      const agree = document.getElementById('authRegAgree');
      if (agree) agree.checked = false;
    }

    // 当前生效的协议版本号，注册时回传后端存档
    let currentTermsVersion = '1.0';

    function showAuthModal() {
      // 恢复“保持登录”偏好
      try {
        const r = localStorage.getItem('skyRememberLogin');
        const rem = document.getElementById('authLoginRemember');
        if (rem) rem.checked = (r !== '0');
        const remR = document.getElementById('authRegRemember');
        if (remR) remR.checked = (r !== '0');
      } catch (e) {}
      document.getElementById('authModal').classList.add('active');
      // 拉取最新协议版本，保证与后端一致
      fetch(`${API_BASE}/auth/terms-version`)
        .then(r => r.json())
        .then(d => { if (d && d.code === 200 && d.data && d.data.version) currentTermsVersion = d.data.version; })
        .catch(() => {});
    }
    
    function closeAuthModal() {
      document.getElementById('authModal').classList.remove('active');
    }
    
    async function handleAuthLogin() {
      const username = document.getElementById('authLoginUsername').value.trim();
      const password = document.getElementById('authLoginSecret').value.trim();
      const rememberEl = document.getElementById('authLoginRemember');
      const remember = rememberEl ? rememberEl.checked : true;
      // 记住用户对该项的偏好，下次打开弹窗默认保持
      try { localStorage.setItem('skyRememberLogin', remember ? '1' : '0'); } catch (e) {}
      const errorEl = document.getElementById('authLoginError');
      const btn = document.querySelector('#authLoginForm .auth-btn');
      
      if (!username || !password) {
        errorEl.textContent = '用户名和密码不能为空';
        errorEl.style.display = 'block';
        return;
      }
      
      btn.innerHTML = '<span class="auth-loader"></span>登录中...';
      btn.disabled = true;
      errorEl.style.display = 'none';
      
      try {
        const response = await fetch(`${API_BASE}/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password, remember })
        });
        const data = await response.json();
        
        if (data.code === 200) {
          localStorage.setItem('skyToken', data.data.token);
          localStorage.setItem('skyUserId', data.data.userId);
          localStorage.setItem('skyUsername', data.data.username);
          localStorage.setItem('skyNickname', data.data.nickname || data.data.username);
          localStorage.removeItem('skyIsGuest');
          if (data.data.avatar) {
            localStorage.setItem('skyAvatar', data.data.avatar);
          }
          if (data.data.theme) {
            localStorage.setItem('skyroom_theme', data.data.theme);
          }
          
          document.getElementById('authSuccessMsg').textContent = '登录成功！';
          document.getElementById('authSuccessMsg').style.display = 'block';
          
          setTimeout(() => {
            closeAuthModal();
            window.location.reload();
          }, 1000);
        } else {
          errorEl.textContent = data.message;
          errorEl.style.display = 'block';
        }
      } catch (error) {
        errorEl.textContent = '网络连接失败，请检查服务器是否启动';
        errorEl.style.display = 'block';
      } finally {
        btn.innerHTML = '登录';
        btn.disabled = false;
      }
    }
    
    async function handleAuthRegister() {
      const username = document.getElementById('authRegUsername').value.trim();
      const password = document.getElementById('authRegSecret').value.trim();
      const nickname = document.getElementById('authRegNickname').value.trim();
      const email = (document.getElementById('authRegEmail').value || '').trim();
      const code = (document.getElementById('authRegCode').value || '').trim();
      const agreeEl = document.getElementById('authRegAgree');
      const rememberEl = document.getElementById('authRegRemember');
      const remember = rememberEl ? rememberEl.checked : true;
      const errorEl = document.getElementById('authRegError');
      const btn = document.querySelector('#authRegisterForm .auth-btn');

      if (!agreeEl.checked) {
        errorEl.textContent = '请先阅读并同意《用户协议》与《隐私政策》';
        errorEl.style.display = 'block';
        return;
      }
      if (!username || !password) {
        errorEl.textContent = '用户名和密码不能为空';
        errorEl.style.display = 'block';
        return;
      }
      if (username.length < 3 || username.length > 20) {
        errorEl.textContent = '用户名长度需在3-20之间';
        errorEl.style.display = 'block';
        return;
      }
      if (password.length < 6) {
        errorEl.textContent = '密码长度至少6位';
        errorEl.style.display = 'block';
        return;
      }
      const confirmPassword = document.getElementById('authRegConfirmSecret').value.trim();
      if (!confirmPassword) {
        errorEl.textContent = '请再次输入密码';
        errorEl.style.display = 'block';
        return;
      }
      if (password !== confirmPassword) {
        errorEl.textContent = '两次输入的密码不一致';
        errorEl.style.display = 'block';
        return;
      }
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errorEl.textContent = '请填写正确的邮箱地址';
        errorEl.style.display = 'block';
        return;
      }
      if (!code) {
        errorEl.textContent = '请先获取并填写邮箱验证码';
        errorEl.style.display = 'block';
        return;
      }

      btn.innerHTML = '<span class="auth-loader"></span>注册中...';
      btn.disabled = true;
      errorEl.style.display = 'none';

      try {
        const response = await fetch(`${API_BASE}/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password, nickname, email, code, agreed: true, agreedVersion: currentTermsVersion, remember })
        });
        const data = await response.json();
        
        if (data.code === 200) {
          localStorage.setItem('skyToken', data.data.token);
          localStorage.setItem('skyUserId', data.data.userId);
          localStorage.setItem('skyUsername', data.data.username);
          localStorage.setItem('skyNickname', data.data.nickname || data.data.username);
          localStorage.removeItem('skyIsGuest');
          localStorage.setItem('skyroom_theme', data.data.theme || 'theme-sky');
          
          document.getElementById('authSuccessMsg').textContent = '注册成功！';
          document.getElementById('authSuccessMsg').style.display = 'block';
          
          setTimeout(() => {
            closeAuthModal();
            window.location.reload();
          }, 1000);
        } else {
          errorEl.textContent = data.message;
          errorEl.style.display = 'block';
        }
      } catch (error) {
        errorEl.textContent = '网络连接失败，请检查服务器是否启动';
        errorEl.style.display = 'block';
      } finally {
        btn.innerHTML = '注册';
        btn.disabled = false;
      }
    }
    
    // ========== 邮箱验证码：注册时发送 ==========
    async function sendRegCode() {
      const emailEl = document.getElementById('authRegEmail');
      const btn = document.getElementById('authRegSendCodeBtn');
      const errorEl = document.getElementById('authRegError');
      const email = (emailEl.value || '').trim();
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errorEl.textContent = '请先填写正确的邮箱地址';
        errorEl.style.display = 'block';
        return;
      }
      errorEl.style.display = 'none';
      btn.disabled = true;
      const old = btn.textContent;
      btn.textContent = '发送中...';
      try {
        const r = await fetch(`${API_BASE}/email/send-code`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email })
        });
        const d = await r.json();
        if (d.success) {
          btn.textContent = '已发送';
          let left = (d.retryAfter || 60);
          const timer = setInterval(() => {
            left--;
            if (left <= 0) {
              clearInterval(timer);
              btn.disabled = false;
              btn.textContent = '重新发送';
            } else {
              btn.textContent = left + 's后重发';
            }
          }, 1000);
        } else {
          btn.disabled = false;
          btn.textContent = old;
          errorEl.textContent = d.message || '发送失败';
          errorEl.style.display = 'block';
        }
      } catch (e) {
        btn.disabled = false;
        btn.textContent = old;
        errorEl.textContent = '网络错误，请稍后重试';
        errorEl.style.display = 'block';
      }
    }

    // ========== 找回密码 ==========
    function openForgotPassword() {
      closeAuthModal();
      document.getElementById('forgotModal').classList.add('active');
      document.getElementById('forgotStep1').classList.add('active');
      document.getElementById('forgotStep2').classList.remove('active');
      document.getElementById('forgotError').style.display = 'none';
      document.getElementById('forgotError2').style.display = 'none';
      document.getElementById('forgotSuccessMsg').style.display = 'none';
      document.getElementById('forgotAccountInfo').style.display = 'none';
      document.getElementById('forgotAccountSelect').style.display = 'none';
      window._forgotSelectedUsername = '';
      document.getElementById('forgotEmail').value = '';
      document.getElementById('forgotCode').value = '';
      document.getElementById('forgotNewPwd').value = '';
      document.getElementById('forgotConfirmPwd').value = '';
    }
    function closeForgotPassword() {
      document.getElementById('forgotModal').classList.remove('active');
    }
    function backToLoginFromForgot() {
      closeForgotPassword();
      showAuthModal();
      switchAuthTab('login');
    }
    async function sendResetCode() {
      const emailEl = document.getElementById('forgotEmail');
      const btn = document.getElementById('forgotSendBtn');
      const errorEl = document.getElementById('forgotError');
      const email = (emailEl.value || '').trim();
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errorEl.textContent = '请填写正确的邮箱地址';
        errorEl.style.display = 'block';
        return;
      }
      errorEl.style.display = 'none';
      btn.disabled = true;
      const old = btn.textContent;
      btn.textContent = '发送中...';
      try {
        const r = await fetch(`${API_BASE}/auth/forgot-password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email })
        });
        const d = await r.json();
        if (d.code === 200) {
          const accounts = (d.data && d.data.accounts) ? d.data.accounts : [];
          const accountInfo = document.getElementById('forgotAccountInfo');
          const accountSelect = document.getElementById('forgotAccountSelect');
          const accountList = document.getElementById('forgotAccountList');
          if (accounts.length === 1) {
            const acc = accounts[0];
            document.getElementById('forgotAccountName').textContent =
              acc.nickname && acc.nickname !== acc.username
                ? acc.nickname + '（' + acc.username + '）'
                : acc.username;
            accountInfo.style.display = 'block';
            accountSelect.style.display = 'none';
            window._forgotSelectedUsername = acc.username;
          } else if (accounts.length > 1) {
            accountList.innerHTML = accounts.map((acc, i) => {
              const displayName = acc.nickname && acc.nickname !== acc.username
                ? acc.nickname + '（' + acc.username + '）'
                : acc.username;
              return `<label class="auth-account-option">
                <input type="radio" name="forgotAccount" value="${acc.username}" ${i === 0 ? 'checked' : ''}>
                <span>${displayName}</span>
              </label>`;
            }).join('');
            accountInfo.style.display = 'none';
            accountSelect.style.display = 'block';
            window._forgotSelectedUsername = accounts[0].username;
            accountList.querySelectorAll('input[name="forgotAccount"]').forEach(radio => {
              radio.addEventListener('change', e => { window._forgotSelectedUsername = e.target.value; });
            });
          } else {
            accountInfo.style.display = 'none';
            accountSelect.style.display = 'none';
          }
          document.getElementById('forgotStep1').classList.remove('active');
          document.getElementById('forgotStep2').classList.add('active');
        } else {
          errorEl.textContent = d.message;
          errorEl.style.display = 'block';
          btn.disabled = false;
          btn.textContent = old;
        }
      } catch (e) {
        errorEl.textContent = '网络错误，请稍后重试';
        errorEl.style.display = 'block';
        btn.disabled = false;
        btn.textContent = old;
      }
    }
    async function handleResetPassword() {
      const email = (document.getElementById('forgotEmail').value || '').trim();
      const code = (document.getElementById('forgotCode').value || '').trim();
      const pwd = document.getElementById('forgotNewPwd').value;
      const confirm = document.getElementById('forgotConfirmPwd').value;
      const username = window._forgotSelectedUsername || '';
      const errorEl = document.getElementById('forgotError2');
      const btn = document.getElementById('forgotResetBtn');
      const success = document.getElementById('forgotSuccessMsg');
      if (!code) { errorEl.textContent = '请填写验证码'; errorEl.style.display = 'block'; return; }
      if (!pwd || pwd.length < 6) { errorEl.textContent = '新密码至少6位'; errorEl.style.display = 'block'; return; }
      if (pwd !== confirm) { errorEl.textContent = '两次输入的密码不一致'; errorEl.style.display = 'block'; return; }
      errorEl.style.display = 'none';
      btn.disabled = true;
      const old = btn.textContent;
      btn.textContent = '重置中...';
      try {
        const r = await fetch(`${API_BASE}/auth/reset-password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, code, newPassword: pwd, username })
        });
        const d = await r.json();
        if (d.code === 200) {
          const accounts = d.data && d.data.accounts ? d.data.accounts.join('、') : '';
          success.textContent = accounts ? `密码重置成功（${accounts}），请用新密码登录` : '密码重置成功，请用新密码登录';
          success.style.color = '#22c55e';
          success.style.display = 'block';
          setTimeout(() => { closeForgotPassword(); showAuthModal(); switchAuthTab('login'); }, 2000);
        } else {
          errorEl.textContent = d.message;
          errorEl.style.display = 'block';
          btn.disabled = false;
          btn.textContent = old;
        }
      } catch (e) {
        errorEl.textContent = '网络错误，请稍后重试';
        errorEl.style.display = 'block';
        btn.disabled = false;
        btn.textContent = old;
      }
    }

    // ========== 覆盖层：昵称设置已移至个人设置大窗口 ==========

    // 头像URL辅助函数（使用 lobby.js 的 getAvatarUrl，回退旧路径）
    function _avatarUrl(id) { return window.getAvatarUrl ? window.getAvatarUrl(id) : '/sky/face/'+id+'.bmp'; }

    // showNicknameModal 重定向到个人设置大窗口
    window.showNicknameModal = function() {
      showGroupModal('profile');
    };

    var _origUpdateUserBadge = window.updateUserBadge;
    var _origUpdateDisplayNickname = window.updateDisplayNickname;

    // 覆盖：更新用户徽章 - 修复 ID 映射
    window.updateUserBadge = function() {
      const badge = document.getElementById('userBadge');
      const userSettingsBtn = document.getElementById('userSettingsBtn');
      const headerName = document.getElementById('headerNickname');
      const avatarEl = document.getElementById('userAvatar');
      const panelAvatarEl = document.getElementById('panelAvatar');
      const panelNicknameEl = document.getElementById('panelNickname');

      // 修复：lobby.js 找的是 userName，我们这里是 headerNickname
      if (headerName) headerName.textContent = currentNickname;
      if (panelNicknameEl) panelNicknameEl.textContent = currentNickname;

      // 使用用户选择的头像
      const savedAvatar = localStorage.getItem('skyAvatar');
      let avatarHtml;
      if (savedAvatar) {
        avatarHtml = `<img src="${(window.getAvatarUrl||function(id){return '/sky/face/'+id+'.bmp'})(savedAvatar)}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">`;
      } else {
        const emojis = ['<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v1"/><path d="M12 20v1"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M1 12h1"/><path d="M22 12h1"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>', '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>', '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>', '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>', '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 8v4"/><path d="M12 16h.01"/><path d="M8.5 12c0-1.1.9-2 2-2s2 .9 2 2"/><path d="M15.5 12c0-1.1-.9-2-2-2s-2 .9-2 2"/></svg>', '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22v-7"/><path d="M12 15l-2-2"/><path d="M12 15l2-2"/><path d="M12 8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v4a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2"/></svg>', '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.5 4c-2 1.5-4.5 2-7.5 2s-5.5-.5-7.5-2"/><path d="M21.5 20c-2-1.5-4.5-2-7.5-2s-5.5.5-7.5 2"/><path d="M12 12c-2-2-4-3-6-3-3 0-3 3 0 6 2 0 4-1 6-3 2 2 4 3 6 3 3 0 3-3 0-6-2 0-4-1-6-3"/></svg>', '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>', '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>', '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-6"/><path d="M18 14.5a4 4 0 0 1-8 0"/></svg>', '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22a10 10 0 0 0 10-10"/><path d="M22 12a10 10 0 0 0-10-10"/><path d="M12 22a10 10 0 0 1-10-10"/><path d="M2 12a10 10 0 0 1 10-10"/></svg>', '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg>'];
        const hash = currentNickname.split('').reduce((a, b) => a + b.charCodeAt(0), 0);
        avatarHtml = emojis[hash % emojis.length];
      }
      // 同步更新顶部头像和设置面板头像
      if (avatarEl) {
        avatarEl.innerHTML = avatarHtml;
        if (window.AvatarFrame) AvatarFrame.applyToContainer(avatarEl, AvatarFrame.getMyFrameKey());
      }
      if (panelAvatarEl) {
        panelAvatarEl.innerHTML = avatarHtml;
        if (window.AvatarFrame) AvatarFrame.applyToContainer(panelAvatarEl, AvatarFrame.getMyFrameKey());
      }

      // 显示徽章和用户设置栏
      if (badge) badge.style.display = 'flex';
      if (userSettingsBtn) userSettingsBtn.style.display = 'flex';

      // 加载等级数据
      if (typeof loadLevelInfo === 'function') loadLevelInfo();
    };

    // 覆盖：更新昵称显示（原含创建弹窗，已删除弹窗）
    window.updateDisplayNickname = function() {
      // no-op: 原来更新 displayNickname，弹窗已删
    };

    // 辅助：统一更新所有昵称显示位
    function updateAllNickDisplays(name) {
      document.querySelectorAll('#headerNickname').forEach(el => {
        if (el) el.textContent = name;
      });
      // 同时更新 lobby.js 的内部状态
      currentNickname = name;
    }


    // ========== 覆盖创建房间：房间名称即房间ID ==========

    // 渲染分类标签
    function renderCategories() {
      const container = document.getElementById('categoryTabs');
      if (!container || !window.categories) return;
      const activeCat = window.currentCategory || '全部';
      container.innerHTML = window.categories.map(cat => `
        <button class="category-tab ${cat === activeCat ? 'active' : ''}" 
                data-category="${cat}" 
                onclick="setCategory('${cat}')">
          ${cat}
        </button>
      `).join('');
    }

    // ========== 顶部条：兼容旧 id + 数据绑定 ==========
    // 把新元素的 id 改成旧 id，让 lobby.js 无需修改即可工作
    // CSS 都用 class 选择器，改 id 不影响样式
    function aliasTopBarIds() {
      var map = {
        'topNickname': 'headerNickname',
        'topCandles':  'headerCandles',
        'topLevel':    'headerLevel',
        'topAvatar':   'userAvatar',
        'topAuthBtn':  'authBtn',
        'topLogoutBtn':'logoutBtn',
        'topRealm':    null,
        'topExpFill':  null,
        'topExpText':  null
      };
      Object.keys(map).forEach(function(newId) {
        var el = document.getElementById(newId);
        if (!el) return;
        el.setAttribute('data-new-id', newId);
        if (map[newId]) el.id = map[newId];
      });
      var topBar = document.getElementById('lobbyTopBar');
      if (topBar) {
        topBar.id = 'userSettingsBtn';
        topBar.setAttribute('data-new-id', 'lobbyTopBar');
        topBar.style.display = 'flex'; // 默认显示
      }
    }

    // 打开商城特定 tab
    window.openShopTab = function(tabId) {
      if (typeof showGroupModal !== 'function') return;
      showGroupModal('shop');
      // 找到对应 tab 并点击
      setTimeout(function() {
        var tabs = document.querySelectorAll('#groupTabs .group-tab');
        var config = (typeof GROUP_CONFIG !== 'undefined') ? GROUP_CONFIG.shop : null;
        if (!config) return;
        var idx = config.tabs.findIndex(function(t){ return t.id === tabId; });
        if (idx >= 0 && tabs[idx]) tabs[idx].click();
      }, 80);
    };

    // 显示主题选择器（境界切换）
    window.showThemePicker = function() {
      if (typeof window.ThemeSwitcher !== 'undefined' && ThemeSwitcher.openPicker) {
        ThemeSwitcher.openPicker();
        return;
      }
      // 兜底：弹一个简单的 prompt
      var themes = ['game:默认', 'sky:光遇', 'skyDawn:晨岛', 'skyPrairie:云野', 'skyForest:雨林', 'skyValley:霞谷', 'skyWasteland:暮土', 'skyVault:禁阁'];
      var msg = '选择境界主题:\n' + themes.map(function(t){ return t.split(':')[0]; }).join(', ');
      var choice = prompt(msg);
      if (choice && typeof window.ThemeSwitcher !== 'undefined') {
        ThemeSwitcher.setTheme(choice);
      }
    };

    // 更新顶部条境界显示
    window.updateTopBarRealm = function() {
      var realmEl = document.querySelector('[data-new-id="topRealm"]') || document.getElementById('topRealm');
      if (!realmEl) return;
      var themeKey = localStorage.getItem('skyroom_theme') || 'game';
      var realmMap = {
        'game': '🎨 默认',
        'sky': '🎨 光遇',
        'skyDawn': '🏝️ 晨岛',
        'skyPrairie': '🌿 云野',
        'skyForest': '🌧️ 雨林',
        'skyValley': '🌅 霞谷',
        'skyWasteland': '💀 暮土',
        'skyVault': '🌌 禁阁'
      };
      realmEl.textContent = realmMap[themeKey] || '🎨 默认';
    };

    // 更新顶部条经验进度条
    window.updateTopBarExp = function() {
      var token = localStorage.getItem('skyToken');
      if (!token) return;
      fetch((window.API_BASE || '/sky/api') + '/user/level', {
        headers: { 'Authorization': 'Bearer ' + token }
      }).then(function(r){ return r.json(); }).then(function(result) {
        if (result.code !== 200 || !result.data) return;
        var d = result.data;
        var fill = document.querySelector('[data-new-id="topExpFill"]') || document.getElementById('topExpFill');
        var text = document.querySelector('[data-new-id="topExpText"]') || document.getElementById('topExpText');
        if (!fill || !text) return;
        var curr = d.exp - (d.currentLevelExp || 0);
        var need = (d.nextLevelExp || 0) - (d.currentLevelExp || 0);
        var pct = need > 0 ? Math.min(100, (curr / need) * 100) : 0;
        fill.style.width = pct + '%';
        text.textContent = curr + ' / ' + need;
      }).catch(function(){});
    };

    // 重新渲染房间列表（添加 3D 按钮）
    window.addEventListener('DOMContentLoaded', () => {
      aliasTopBarIds();
      updateTopBarRealm();
      updateTopBarExp();
      renderCategories();
      if (window.renderRooms) window.renderRooms();
      // 初始化中间栏仪表盘
      if (typeof refreshCenterDashboard === 'function') refreshCenterDashboard();
      if (typeof loadRecentRooms === 'function') loadRecentRooms();
    });

    // 主题变化时同步境界标签
    window.addEventListener('storage', function(e) {
      if (e.key === 'skyroom_theme') updateTopBarRealm();
    });
    // 也监听自定义事件（同页面切换主题）
    window.addEventListener('theme:changed', updateTopBarRealm);  

    // 页面加载完成后同步一次
    window.addEventListener('load', () => {
      const saved = localStorage.getItem('skyNickname');
      if (saved) {
        currentNickname = saved;
        updateAllNickDisplays(saved);
        updateUserBadge();
        updateDisplayNickname();
      }
      
      // 初始化功能模块
      const token = localStorage.getItem('skyToken');
      const userId = localStorage.getItem('skyUserId');
      if (token && userId && window.initFeatures) {
        window.initFeatures(userId, token);
      }
      
      // 确保货币系统初始化（延迟初始化）
      if (window.CurrencySystem) {
        CurrencySystem.ensureInit();
      }

      // 初始化头像框模块，并监听装备变更实时刷新个人头像
      if (window.AvatarFrame) {
        AvatarFrame.init().then(function () {
          if (window.updateUserBadge) window.updateUserBadge();
        });
        window.addEventListener('avatarframe:update', function () {
          if (window.updateUserBadge) window.updateUserBadge();
        });
      }
      
      // 根据登录状态显示/隐藏登录/退出按钮（初始同步一次；
      // 异步认证完成后 guestLogin / autoAuthenticate 会再次调用 updateAuthButtons 校正）
      updateAuthButtons();
    });

    // ========== 自定义弹窗函数 ==========
    let customModalCallback = null;

    function showCustomAlert(message, title = '提示') {
      customModalCallback = null;
      document.getElementById('customModalTitle').textContent = title;
      document.getElementById('customModalBody').innerHTML = `<div class="alert-message">${escapeHtml(message)}</div>`;
      document.getElementById('customModalFooter').innerHTML = `
        <button class="sky-btn" onclick="closeCustomModal()">确定</button>
      `;
      document.getElementById('customModal').classList.add('active');
    }

    function showCustomConfirm(message, title = '确认', onConfirm) {
      customModalCallback = onConfirm;
      document.getElementById('customModalTitle').textContent = title;
      document.getElementById('customModalBody').innerHTML = `<div class="alert-message">${escapeHtml(message)}</div>`;
      document.getElementById('customModalFooter').innerHTML = `
        <button class="sky-btn secondary" onclick="closeCustomModal()">取消</button>
        <button class="sky-btn" onclick="executeCustomModalCallback()">确定</button>
      `;
      document.getElementById('customModal').classList.add('active');
    }

    function showCustomPrompt(message, title = '输入', onInput) {
      customModalCallback = onInput;
      document.getElementById('customModalTitle').textContent = title;
      document.getElementById('customModalBody').innerHTML = `
        <div class="alert-message">${escapeHtml(message)}</div>
        <input type="text" class="sky-input" id="customPromptInput" placeholder="请输入..." autofocus autocomplete="off" readonly onfocus="this.removeAttribute('readonly')">
      `;
      document.getElementById('customModalFooter').innerHTML = `
        <button class="sky-btn secondary" onclick="closeCustomModal()">取消</button>
        <button class="sky-btn" onclick="executeCustomModalCallbackWithInput()">确定</button>
      `;
      document.getElementById('customModal').classList.add('active');
      setTimeout(() => {
        document.getElementById('customPromptInput').focus();
      }, 100);
    }

    window.executeCustomModalCallback = function() {
      const cb = customModalCallback;
      closeCustomModal();
      if (cb) {
        cb();
      }
    }

    window.executeCustomModalCallbackWithInput = function() {
      const input = document.getElementById('customPromptInput');
      const value = input ? input.value.trim() : '';
      closeCustomModal();
      if (value && customModalCallback) {
        customModalCallback(value);
        customModalCallback = null;
      }
    }

    window.closeCustomModal = function() {
      document.getElementById('customModal').classList.remove('active');
      customModalCallback = null;
    }

    // 弹窗仅通过右上角 × 按钮关闭，不再支持点击遮罩关闭

    // ========== 新功能函数定义 ==========
    
    function getCurrentToken() {
      return localStorage.getItem('skyToken');
    }
    
    function getCurrentUserId() {
      return localStorage.getItem('skyUserId');
    }
    
    function requireAuth() {
      const token = getCurrentToken();
      if (!token) {
        showCustomAlert('请先登录', '提示');
        return null;
      }
      return token;
    }

    // ========== 单栏布局：全部竖向 tab 切换 ==========
    window.switchLeftTab = function(tabName) {
      var tabs = document.querySelectorAll('.lobby-col-left .lobby-vtabs .vtab');
      var panels = document.querySelectorAll('.lobby-col-left .lobby-vtab-content .vpanel');
      tabs.forEach(function(t){ t.classList.toggle('active', t.getAttribute('data-tab') === tabName); });
      panels.forEach(function(p){ p.classList.toggle('active', p.getAttribute('data-panel') === tabName); });
      if (tabName === 'official') renderLeftRoomList('official');
      else if (tabName === 'personal') renderLeftRoomList('personal');
      else if (tabName === 'favorites' && typeof loadFavorites === 'function') loadFavorites();
      else if (tabName === 'friends') {
        if (typeof loadFriends === 'function') loadFriends();
        if (typeof unreadFriendRequestCount !== 'undefined' && unreadFriendRequestCount > 0) {
          unreadFriendRequestCount = 0;
          if (typeof updateNotificationBadge === 'function') updateNotificationBadge();
        }
      } else if (tabName === 'online') {
        if (typeof loadOnlineUsers === 'function') loadOnlineUsers();
      }
    };
    // 兼容旧引用
    window.switchRightTab = window.switchLeftTab;

    // 左侧房间列表渲染
    window.renderLeftRoomList = function(filter) {
      var containerId = filter === 'official' ? 'roomsOfficialList' : 'roomsPersonalList';
      var container = document.getElementById(containerId);
      if (!container) return;
      var rooms = (typeof window.allRooms !== 'undefined') ? window.allRooms : [];
      if (!rooms || rooms.length === 0) {
        container.innerHTML = '<div class="vpanel-empty">加载中，请稍候...</div>';
        return;
      }
      var filtered = filter === 'personal'
        ? rooms.filter(function(r){ return r.isPersonal; })
        : rooms.filter(function(r){ return !r.isPersonal; });
      if (filtered.length === 0) {
        container.innerHTML = '<div class="vpanel-empty">' +
          (filter === 'personal' ? '暂无个人房间' : '暂无官方房间') + '</div>';
        return;
      }
      container.innerHTML = filtered.map(function(room) {
        var nameSafe = (room.name || room.id).replace(/'/g, "\\'");
        var click = room.isClosed ? 'showRoomClosedAlert()' : "joinRoom('" + room.id + "', '" + nameSafe + "')";
        var ctx = "showRoomContextMenu(event, '" + room.id + "', '" + nameSafe + "')";
        var desc = (room.desc || '').replace(/'/g, "\\'");
        // 房主：没有 owner_id 的是官方房间
        var ownerName = room.ownerName ? escapeHtml(room.ownerName) : (room.ownerId ? '未知' : '官方');
        return '<div class="room-list-item glass-card" onclick="' + click + '" oncontextmenu="' + ctx + '">' +
          '<div class="room-list-info">' +
            '<div class="room-list-name">' + (room.name || room.id) +
              (room.isHot ? '<span class="room-hot-tag">热门</span>' : '') +
              (room.isClosed ? '<span style="color:#ef4444;font-size:11px;margin-left:4px;">🔒</span>' : '') +
            '</div>' +
            '<div class="room-list-desc">' + desc + '</div>' +
            '<div class="room-list-meta">' +
              '<span class="room-category-tag">' + (room.category || '') + '</span>' +
              '<span class="room-owner-tag">房主：' + ownerName + '</span>' +
              roomTypeTagHtml(room.roomType) +
              '<span style="color:rgba(0,229,255,0.7);font-size:11px;">' + (room.onlineCount || 0) + '/' + (room.maxUsers || 12) + '</span>' +
            '</div>' +
          '</div>' +
        '</div>';
      }).join('');
    };

    // ========== 中栏：统计 + 快速 + 最近 ==========

    /** 刷新中间栏仪表盘（统计） */
    window.refreshCenterDashboard = function() {
      var rooms = (typeof window.allRooms !== 'undefined') ? window.allRooms : [];

      // A. 统计条
      var activeRooms = rooms.filter(function(r){ return !r.isClosed; });
      var totalOnline = activeRooms.reduce(function(sum, r){ return sum + (r.onlineCount || 0); }, 0);
      var hotRooms = rooms.filter(function(r){ return r.isHot; });
      var uniqueUsers = new Set();
      rooms.forEach(function(r){
        if (r.onlineUsers && Array.isArray(r.onlineUsers)) {
          r.onlineUsers.forEach(function(u){ uniqueUsers.add(u); });
        }
      });

      var el = function(id) { return document.getElementById(id); };
      if (el('statOnline'))    el('statOnline').textContent = totalOnline || 0;
      if (el('statRooms'))     el('statRooms').textContent = activeRooms.length || 0;
      if (el('statHot'))       el('statHot').textContent = hotRooms.length || 0;
      if (el('statUsers'))     el('statUsers').textContent = uniqueUsers.size || totalOnline || 0;
    };

    /** 随机匹配进入房间 */
    window.enterRandomRoom = function() {
      var rooms = (typeof window.allRooms !== 'undefined') ? window.allRooms : [];
      var active = rooms.filter(function(r){ return !r.isClosed; });
      if (active.length === 0) {
        if (typeof showToast === 'function') showToast('暂时没有可用房间');
        return;
      }
      var pick = active[Math.floor(Math.random() * active.length)];
      if (typeof joinRoom === 'function') {
        joinRoom(pick.id, pick.name || pick.id);
      }
    };

    // 最近访问历史（localStorage）
    window.addRecentRoom = function(roomId, roomName) {
      if (!roomId) return;
      var key = 'skyRecentRooms';
      var list = [];
      try { list = JSON.parse(localStorage.getItem(key) || '[]'); } catch(e) { list = []; }
      // 去重
      list = list.filter(function(r){ return r.id !== roomId; });
      // 插到最前
      list.unshift({ id: roomId, name: roomName || roomId, ts: Date.now() });
      // 最多 8 条
      list = list.slice(0, 8);
      localStorage.setItem(key, JSON.stringify(list));
    };

    window.loadRecentRooms = function() {
      var wrap = document.getElementById('centerRecent');
      var listEl = document.getElementById('recentList');
      if (!wrap || !listEl) return;
      var list = [];
      try { list = JSON.parse(localStorage.getItem('skyRecentRooms') || '[]'); } catch(e) {}
      if (list.length === 0) {
        wrap.style.display = 'none';
        return;
      }
      wrap.style.display = 'block';
      listEl.innerHTML = list.map(function(r){
        var safeName = (r.name || r.id).replace(/'/g, "\\'");
        var recentHit = (window.allRooms || []).filter(function(x){ return x.id === r.id; })[0];
        return '<div class="recent-item" onclick="joinRoom(\'' + r.id + '\', \'' + safeName + '\')">' +
          '<span class="room-name">' + (r.name || r.id) + '</span>' +
          (recentHit ? roomTypeTagHtml(recentHit.roomType) : '') +
        '</div>';
      }).join('');
    };

    // 包装 joinRoom，自动记录最近访问
    (function(){
      var origJoin = window.joinRoom;
      if (typeof origJoin === 'function') {
        window.joinRoom = function(roomId, roomName) {
          window.addRecentRoom(roomId, roomName);
          origJoin(roomId, roomName);
        };
      }
    })();

    let activeSidePanel = '';

    window.toggleSidePanel = function(type) {
      // 全部走左栏 tab
      window.switchLeftTab(type);
      activeSidePanel = type;
    };

    // ========== 定期刷新机制 ==========
    setInterval(() => {
      var activeLeftTabEl = document.querySelector('.lobby-col-left .lobby-vtabs .vtab.active');
      if (!activeLeftTabEl) return;
      var lt = activeLeftTabEl.getAttribute('data-tab');
      if (lt === 'official') renderLeftRoomList('official');
      else if (lt === 'personal') renderLeftRoomList('personal');
      else if (lt === 'favorites' && typeof loadFavorites === 'function') loadFavorites();
      else if (lt === 'friends' && typeof loadFriends === 'function') loadFriends();
      else if (lt === 'online' && typeof loadOnlineUsers === 'function') loadOnlineUsers();
      // 同步刷新中间栏仪表盘
      if (typeof refreshCenterDashboard === 'function') refreshCenterDashboard();
    }, 15000);

    // 房间列表每30秒刷新
    setInterval(() => {
      if (window.renderRooms && document.visibilityState === 'visible') {
        window.renderRooms();
      }
    }, 30000);

    window.searchUser = async function(keyword) {
      
      if (!keyword) {
        showCustomPrompt('请输入用户名或昵称:', '搜索用户', async (input) => {
          await doSearchUser(input);
        });
        return;
      }
      
      await doSearchUser(keyword);
    }

    async function doSearchUser(keyword) {
      try {
        const response = await fetch(API_BASE + '/user/search?keyword=' + encodeURIComponent(keyword), {
          headers: { 'Authorization': 'Bearer ' + getCurrentToken() }
        });
        const result = await response.json();
        
        if (result.code === 200 && result.data.length > 0) {
          showSearchResults(result.data);
        } else {
          showCustomAlert(result.message || '未找到匹配的用户', '搜索结果');
        }
      } catch (error) {
        showCustomAlert('搜索失败: ' + error.message, '错误');
      }
    }

    function showSearchResults(users) {
      document.getElementById('customModalTitle').textContent = '搜索结果';
      document.getElementById('customModalBody').innerHTML = `
        <div class="search-results">
          ${users.map(user => `
            <div class="search-result-item">
              <div class="search-result-avatar">${user.avatar ? '<img src="'+_avatarUrl(user.avatar)+'" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">' : '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>'}</div>
              <div class="search-result-info">
                <div class="search-result-name">${escapeHtml(user.nickname)}</div>
                <div class="search-result-status">${user.onlineStatus === 'online' ? '在线' : '离线'}</div>
              </div>
              <div class="search-result-actions">
                <button class="sky-btn" onclick='openChat(${user.id}, ${JSON.stringify(user.nickname)}, ${JSON.stringify(user.avatar || '')}); closeCustomModal();'><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg></button>
                <button class="sky-btn" onclick="addFriendById(${user.id}); closeCustomModal();"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg></button>
              </div>
            </div>
          `).join('')}
        </div>
      `;
      document.getElementById('customModalFooter').innerHTML = `
        <button class="sky-btn" onclick="closeCustomModal()">关闭</button>
      `;
      document.getElementById('customModal').classList.add('active');
    }

    window.showAchievements = async function() {
      try {
        const response = await fetch(API_BASE + '/achievements', {
          headers: { 'Authorization': 'Bearer ' + getCurrentToken() }
        });
        const result = await response.json();
        
        if (result.code === 200) {
          showAchievementsModal(result.data);
        } else {
          showCustomAlert(result.message, '错误');
        }
      } catch (error) {
        showCustomAlert('获取成就失败: ' + error.message, '错误');
      }
    }

    function showAchievementsModal(achievements) {
      document.getElementById('customModalTitle').innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg> 我的成就';
      document.getElementById('customModalBody').innerHTML = `
        <div class="achievements-list">
          ${achievements.map(ach => `
            <div class="achievement-item ${ach.unlocked ? 'unlocked' : ''}">
              <div class="achievement-icon">${ach.unlocked ? ach.icon : '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>'}</div>
              <div class="achievement-info">
                <div class="achievement-name">${ach.name}</div>
                <div class="achievement-desc">${ach.description}</div>
              </div>
              <div class="achievement-status">${ach.unlocked ? '已解锁' : '未解锁'}</div>
            </div>
          `).join('')}
        </div>
      `;
      document.getElementById('customModalFooter').innerHTML = `
        <button class="sky-btn" onclick="closeCustomModal()">关闭</button>
      `;
      document.getElementById('customModal').classList.add('active');
    }

    window.showGiftCatalog = async function() {
      try {
        const response = await fetch(API_BASE + '/gifts/catalog', {
          headers: { 'Authorization': 'Bearer ' + getCurrentToken() }
        });
        const result = await response.json();
        
        if (result.code === 200) {
          showGiftCatalogModal(result.data);
        } else {
          showCustomAlert(result.message, '错误');
        }
      } catch (error) {
        showCustomAlert('获取礼物列表失败: ' + error.message, '错误');
      }
    }

    function showGiftCatalogModal(gifts) {
      document.getElementById('customModalTitle').innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="14" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg> 礼物商店';
      document.getElementById('customModalBody').innerHTML = `
        <div class="gifts-grid">
          ${gifts.map(gift => `
            <div class="gift-item" onclick='sendGiftToUser(${JSON.stringify(gift.type)}, ${JSON.stringify(gift.name)}, ${JSON.stringify(gift.icon)})'>
              <div class="gift-icon">${escapeHtml(gift.icon)}</div>
              <div class="gift-name">${escapeHtml(gift.name)}</div>
              <div class="gift-points">${gift.points} 积分</div>
            </div>
          `).join('')}
        </div>
        <div class="gift-hint">点击礼物送给好友</div>
      `;
      document.getElementById('customModalFooter').innerHTML = `
        <button class="sky-btn" onclick="closeCustomModal()">关闭</button>
      `;
      document.getElementById('customModal').classList.add('active');
    }

    window.sendGiftToUser = function(giftType, giftName, giftIcon) {
      showCustomPrompt('请输入接收礼物的用户ID:', '赠送礼物', async (userId) => {
        try {
          const response = await fetch(API_BASE + '/gifts/send', {
            method: 'POST',
            headers: { 
              'Content-Type': 'application/json',
              'Authorization': 'Bearer ' + getCurrentToken()
            },
            body: JSON.stringify({ 
              toUserId: parseInt(userId),
              giftType: giftType
            })
          });
          const result = await response.json();
          
          if (result.code === 200) {
            showCustomAlert(`成功送出 ${giftIcon} ${giftName}！`, '赠送成功');
          } else {
            showCustomAlert(result.message, '错误');
          }
        } catch (error) {
          showCustomAlert('赠送礼物失败: ' + error.message, '错误');
        }
      });
    }

    window.showRoomRanking = async function() {
      try {
        const response = await fetch(API_BASE + '/room/ranking', {
          headers: { 'Authorization': 'Bearer ' + getCurrentToken() }
        });
        const result = await response.json();
        
        if (result.code === 200) {
          showRoomRankingModal(result.data);
        } else {
          showCustomAlert(result.message, '错误');
        }
      } catch (error) {
        showCustomAlert('获取房间排行失败: ' + error.message, '错误');
      }
    }

    function showRoomRankingModal(rooms) {
      document.getElementById('customModalTitle').innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg> 房间排行榜';
      document.getElementById('customModalBody').innerHTML = `
        <div class="ranking-list">
          ${rooms.map((room, index) => `
            <div class="ranking-item">
              <div class="ranking-position">${index === 0 ? '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>' : index === 1 ? '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>' : index === 2 ? '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>' : `#${index + 1}`}</div>
              <div class="ranking-info">
                <div class="ranking-name">${escapeHtml(room.roomName || room.roomId)}</div>
                <div class="ranking-stats">
                  <span>最高 ${room.peakUsers} 人</span>
                  <span>·</span>
                  <span>${room.totalMessages} 条消息</span>
                </div>
              </div>
              <button class="sky-btn" onclick='joinRoom(${JSON.stringify(room.roomId)}, ${JSON.stringify(room.roomName || room.roomId)}); closeCustomModal();'>加入</button>
            </div>
          `).join('')}
        </div>
      `;
      document.getElementById('customModalFooter').innerHTML = `
        <button class="sky-btn" onclick="closeCustomModal()">关闭</button>
      `;
      document.getElementById('customModal').classList.add('active');
    }

    window.addFriend = async function() {
      // 游客不能添加好友
      if (localStorage.getItem('skyIsGuest') === 'true') {
        showCustomAlert('游客暂不支持添加好友，请注册账号后使用', '提示');
        return;
      }
      showCustomPrompt('请输入用户ID:', '添加好友', async (userId) => {
        try {
          const response = await fetch(API_BASE + '/friends/add', {
            method: 'POST',
            headers: { 
              'Content-Type': 'application/json',
              'Authorization': 'Bearer ' + getCurrentToken()
            },
            body: JSON.stringify({ friendId: parseInt(userId) })
          });
          const result = await response.json();
          if (result.code === 200) {
            showCustomAlert('好友请求已发送', '成功');
          } else {
            showCustomAlert(result.message, '错误');
          }
        } catch (error) {
          showCustomAlert('添加好友失败', '错误');
        }
      });
    }

    // 已接受好友的 ID 集合（null = 尚未加载）。在线用户列表据此隐藏“加好友”按钮
    let friendIdSet = null;

    function buildFriendIdSet(friends) {
      friendIdSet = new Set((friends || []).map(f => parseInt(f.id)).filter(Boolean));
    }

    async function loadFriends() {
      try {
        const response = await fetch(API_BASE + '/friends', {
          headers: { 'Authorization': 'Bearer ' + getCurrentToken() }
        });
        const result = await response.json();
        const pendingResponse = await fetch(API_BASE + '/friends/pending', {
          headers: { 'Authorization': 'Bearer ' + getCurrentToken() }
        });
        const pendingResult = await pendingResponse.json();

        buildFriendIdSet(result.data || []);
        renderFriendList(result.data || [], pendingResult.data || []);
      } catch (error) {
        console.error('加载好友失败:', error);
      }
    }

    function getRoomDisplayName(roomId) {
      if (!roomId || roomId === '离线') return '';
      const roomMap = {
        'default': '🏠 默认房间', 'cloud': '☁️ 云野回响', 'forest': '🌲 雨林低语',
        'valley': '⛷️ 霡谷竞速', 'wasteland': '🏜️ 暮土守望',
        'vault': '✨ 禁阁星光', 'edan': '💎 伊甸重生'
      };
      if (roomMap[roomId]) return roomMap[roomId];
      if (roomId.startsWith('personal_')) return '🏠 个人房间';
      return roomId;
    }

    function renderFriendList(friends, pendingRequests) {
      const container = document.getElementById('friendsPanelContent');
      if (!container) return;
      
      let html = '';
      
      if (pendingRequests.length > 0) {
        html += `
          <div class="friend-section">
            <div class="friend-section-title">好友请求 (${pendingRequests.length})</div>
            ${pendingRequests.map(req => `
              <div class="friend-item">
                <div class="friend-avatar">${req.avatar ? '<img src="'+_avatarUrl(req.avatar)+'" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">' : '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>'}</div>
                <div class="friend-info">
                  <div class="friend-name">${req.nickname}</div>
                  <div class="friend-status">请求添加您为好友</div>
                </div>
                <div class="friend-actions">
                  <button class="friend-btn accept" onclick="acceptFriend(${req.id})" title="接受">接受</button>
                  <button class="friend-btn reject" onclick="rejectFriend(${req.id})" title="拒绝">拒绝</button>
                </div>
              </div>
            `).join('')}
          </div>
        `;
      }
      
      if (friends.length > 0) {
        const onlineFriends = friends.filter(f => f.onlineStatus === 'online');
        const offlineFriends = friends.filter(f => f.onlineStatus !== 'online');
        
        html += `
          <div class="friend-section">
            <div class="friend-section-title">我的好友 (${friends.length})</div>
            ${onlineFriends.map(f => `
              <div class="friend-item online">
                <div class="friend-avatar">${f.avatar ? '<img src="'+_avatarUrl(f.avatar)+'" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">' : '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>'}</div>
                <div class="friend-info">
                  <div class="friend-name">${escapeHtml(f.nickname)}</div>
                  <div class="friend-status">${f.currentRoom && f.currentRoom !== '离线' ? '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg> ' + escapeHtml(getRoomDisplayName(f.currentRoom)) : '在线'}</div>
                </div>
                <div class="friend-actions">
                  <button class="friend-btn chat" data-uid="${f.id}" data-nick="${escapeHtml(f.nickname || '')}" title="聊天">聊天</button>
                  <button class="friend-btn remove" data-uid="${f.id}" title="删除">删除</button>
                </div>
              </div>
            `).join('')}
            ${offlineFriends.map(f => `
              <div class="friend-item offline">
                <div class="friend-avatar">${f.avatar ? '<img src="'+_avatarUrl(f.avatar)+'" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">' : '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>'}</div>
                <div class="friend-info">
                  <div class="friend-name">${escapeHtml(f.nickname)}</div>
                  <div class="friend-status">离线</div>
                </div>
                <div class="friend-actions">
                  <button class="friend-btn chat" data-uid="${f.id}" data-nick="${escapeHtml(f.nickname || '')}" title="聊天">聊天</button>
                  <button class="friend-btn remove" data-uid="${f.id}" title="删除">删除</button>
                </div>
              </div>
            `).join('')}
          </div>
        `;
      } else {
        html += `
          <div class="friend-empty">
            <div class="friend-empty-icon"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg></div>
            <div class="friend-empty-text">还没有好友</div>
            <div class="friend-empty-hint">通过在线列表或搜索用户来添加好友</div>
          </div>
        `;
      }
      
      container.innerHTML = html;
    }

    window.acceptFriend = async function(friendId) {
      try {
        const response = await fetch(API_BASE + '/friends/accept', {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + getCurrentToken()
          },
          body: JSON.stringify({ friendId })
        });
        const result = await response.json();
        if (result.code === 200) {
          showCustomAlert('已接受好友请求', '成功');
          loadFriends();
        } else {
          showCustomAlert(result.message || '操作失败', '错误');
        }
      } catch (error) {
        console.error('接受好友失败:', error);
        showCustomAlert('接受好友失败', '错误');
      }
    }

    window.rejectFriend = async function(friendId) {
      try {
        const response = await fetch(API_BASE + '/friends/reject', {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + getCurrentToken()
          },
          body: JSON.stringify({ friendId })
        });
        await response.json();
        loadFriends();
      } catch (error) {
        console.error('拒绝好友失败:', error);
      }
    }

    window.removeFriend = async function(friendId) {
      showCustomConfirm('确定要删除这个好友吗？', '确认删除', async () => {
        try {
          const response = await fetch(API_BASE + '/friends/remove', {
            method: 'POST',
            headers: { 
              'Content-Type': 'application/json',
              'Authorization': 'Bearer ' + getCurrentToken()
            },
            body: JSON.stringify({ friendId })
          });
          await response.json();
          loadFriends();
        } catch (error) {
          console.error('删除好友失败:', error);
        }
      });
    }

    let currentChatUserId = null;
    let currentChatUserName = '';
    let chatPollTimer = null;

    window.openChat = function(userId, nickname, avatar) {
      currentChatUserId = userId;
      currentChatUserName = nickname;
      
      // 打开聊天时清除该用户的未读角标
      if (unreadMessageCount > 0) {
        unreadMessageCount = Math.max(0, unreadMessageCount - 1);
        updateNotificationBadge();
      }
      
      const modal = document.getElementById('chatModal');
      const header = document.getElementById('chatModalHeader');
      const messagesDiv = document.getElementById('chatMessages');
      
      header.innerHTML = `
        <div class="chat-header-avatar">${avatar ? '<img src="'+_avatarUrl(avatar)+'" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">' : '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>'}</div>
        <div class="chat-header-info">
          <div class="chat-header-name">${escapeHtml(nickname)}</div>
        </div>
        <button class="chat-delete" onclick="deleteChatHistory()" title="删除聊天记录">🗑️</button>
        <button class="chat-close" onclick="closeChat()">×</button>
      `;
      
      messagesDiv.innerHTML = '<div class="chat-loading">加载中...</div>';
      modal.classList.add('active');
      
      loadChatMessages(userId);
      
      // 启动轮询：每5秒检查新消息
      if (chatPollTimer) clearInterval(chatPollTimer);
      chatPollTimer = setInterval(() => {
        if (currentChatUserId && document.getElementById('chatModal').classList.contains('active')) {
          loadChatMessages(currentChatUserId);
        }
      }, 5000);
    }

    window.closeChat = function() {
      document.getElementById('chatModal').classList.remove('active');
      currentChatUserId = null;
      if (chatPollTimer) {
        clearInterval(chatPollTimer);
        chatPollTimer = null;
      }
    }

    window.deleteChatHistory = async function() {
      if (!currentChatUserId) return;
      try {
        const response = await fetch(API_BASE + '/messages/clear', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + getCurrentToken() },
          body: JSON.stringify({ friendId: currentChatUserId })
        });
        const result = await response.json();
        if (result.code === 200) {
          document.getElementById('chatMessages').innerHTML = `
            <div class="chat-empty">
              <div class="chat-empty-icon"><svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg></div>
              <div class="chat-empty-text">聊天记录已清除</div>
            </div>
          `;
        } else {
          showCustomAlert(result.message || '操作失败', '错误');
        }
      } catch (error) {
        console.error('删除聊天记录失败:', error);
        showCustomAlert('删除聊天记录失败', '错误');
      }
    }

    async function loadChatMessages(friendId) {
      try {
        const response = await fetch(API_BASE + '/messages/' + friendId, {
          headers: { 'Authorization': 'Bearer ' + getCurrentToken() }
        });
        const result = await response.json();
        
        if (result.code === 200) {
          renderChatMessages(result.data);
        }
      } catch (error) {
        console.error('加载聊天记录失败:', error);
      }
    }

    function renderChatMessages(messages) {
      const container = document.getElementById('chatMessages');
      
      // 记录用户是否在底部附近（用于判断是否自动滚动）
      const wasNearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 60;
      
      if (!messages || messages.length === 0) {
        container.innerHTML = `
          <div class="chat-empty">
            <div class="chat-empty-icon"><svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg></div>
            <div class="chat-empty-text">还没有消息</div>
            <div class="chat-empty-hint">发送第一条消息开始聊天吧</div>
          </div>
        `;
        return;
      }
      
      container.innerHTML = messages.map(msg => {
        const isMe = Number(msg.fromUserId) === Number(getCurrentUserId());
        return `
          <div class="chat-message ${isMe ? 'me' : ''}">
            <div class="chat-avatar">${msg.fromAvatar ? '<img src="'+_avatarUrl(msg.fromAvatar)+'" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">' : '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>'}</div>
            <div class="chat-content">
              <div class="chat-nickname">${isMe ? '我' : escapeHtml(msg.fromNickname)}</div>
              <div class="chat-bubble">${escapeHtml(msg.message)}</div>
              <div class="chat-time">${formatTime(msg.createdAt)}</div>
            </div>
          </div>
        `;
      }).join('');
      
      // 只有用户在底部附近时才自动滚动
      if (wasNearBottom) {
        container.scrollTop = container.scrollHeight;
      }
    }

    window.sendChatMessage = async function() {
      const input = document.getElementById('chatInput');
      const message = input.value.trim();
      
      if (!message || !currentChatUserId) return;
      
      try {
        const response = await fetch(API_BASE + '/messages/send', {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + getCurrentToken()
          },
          body: JSON.stringify({ 
            toUserId: Number(currentChatUserId),
            message: message
          })
        });
        const result = await response.json();
        
        if (result.code === 200) {
          input.value = '';
          // 立即在本地追加消息，不用等reload
          const container = document.getElementById('chatMessages');
          const wasEmpty = container.querySelector('.chat-empty');
          if (wasEmpty) container.innerHTML = '';
          const msgEl = document.createElement('div');
          msgEl.className = 'chat-message me';
          msgEl.innerHTML = `
            <div class="chat-avatar"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg></div>
            <div class="chat-content">
              <div class="chat-nickname">我</div>
              <div class="chat-bubble">${escapeHtml(message)}</div>
              <div class="chat-time">刚刚</div>
            </div>
          `;
          container.appendChild(msgEl);
          container.scrollTop = container.scrollHeight;
          // 后台静默刷新以同步服务器时间戳
          loadChatMessages(currentChatUserId);
        } else {
          showCustomAlert(result.message || '发送失败', '错误');
        }
      } catch (error) {
        console.error('发送消息失败:', error);
        showCustomAlert('发送消息失败', '错误');
      }
    }

    async function loadFavorites() {
      try {
        const response = await fetch(API_BASE + '/room/favorites', {
          headers: { 'Authorization': 'Bearer ' + getCurrentToken() }
        });
        const result = await response.json();
        
        const container = document.getElementById('favoritesPanelContent');
        if (!container) return;
        
        if (result.code === 200 && result.data.length > 0) {
          container.innerHTML = '<div class="favorite-list">' + result.data.map(room => `
            <div class="favorite-item">
              <div class="favorite-star"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg></div>
              <div class="favorite-info">
                <div class="favorite-name">${escapeHtml(room.roomName || room.roomId)}</div>
                <div class="favorite-time">收藏于 ${new Date(room.addedAt || room.createdAt).toLocaleDateString()}</div>
              </div>
              <button class="favorite-join-btn fav-join-btn" data-room-id="${room.roomId}" data-room-name="${escapeHtml(room.roomName || room.roomId)}">加入</button>
              <button class="favorite-remove fav-remove-btn" data-room-id="${room.roomId}" title="取消收藏">取消收藏</button>
            </div>
          `).join('') + '</div>';
        } else {
          container.innerHTML = `
            <div class="favorite-empty">
              <div class="favorite-empty-icon"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg></div>
              <div class="favorite-empty-text">还没有收藏房间</div>
              <div class="favorite-empty-hint">点击房间卡片上的星星收藏</div>
            </div>
          `;
        }
      } catch (error) {
        console.error('加载收藏失败:', error);
        const container = document.getElementById('favoritesPanelContent');
        if (container) {
          container.innerHTML = `<div class="favorite-empty"><div class="favorite-empty-icon"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg></div><div class="favorite-empty-text">加载失败</div><div class="favorite-empty-hint">${escapeHtml(error.message)}</div></div>`;
        }
      }
    }

    window.removeFavorite = async function(roomId) {
      try {
        const response = await fetch(API_BASE + '/room/favorites/remove', {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + getCurrentToken()
          },
          body: JSON.stringify({ roomId })
        });
        await response.json();
        loadFavorites();
      } catch (error) {
        console.error('取消收藏失败:', error);
      }
    }

    async function loadOnlineUsers() {
      try {
        // 确保好友 ID 集合已加载（游客或未登录 → 空集合），用于隐藏已是好友的“加好友”按钮
        if (friendIdSet === null) {
          try {
            const isGuest = localStorage.getItem('skyIsGuest') === 'true';
            if (getCurrentToken() && !isGuest) {
              const frResp = await fetch(API_BASE + '/friends', {
                headers: { 'Authorization': 'Bearer ' + getCurrentToken() }
              });
              const frResult = await frResp.json();
              buildFriendIdSet(frResult.data || []);
            } else {
              friendIdSet = new Set();
            }
          } catch (e) {
            friendIdSet = new Set();
          }
        }

        const response = await fetch(API_BASE + '/online-users', {
          headers: { 'Authorization': 'Bearer ' + getCurrentToken() }
        });
        const result = await response.json();
        
        const container = document.getElementById('onlineUsersPanelContent');
        if (!container) return;
        
        if (result.code === 200) {
          const users = result.data || [];
          // 把自己排在第一位
          const myId = parseInt(getCurrentUserId());
          users.sort((a, b) => (a.id === myId ? -1 : 0) - (b.id === myId ? -1 : 0));
          
          if (users.length > 0) {
            container.innerHTML = `
              <div class="online-count">当前在线: ${users.length} 人</div>
              <div class="online-list">
                ${users.map(user => `
                  <div class="online-item ${user.id === myId ? 'online-self' : ''}">
                    <div class="online-avatar">${user.avatar ? '<img src="'+_avatarUrl(user.avatar)+'" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">' : '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>'}</div>
                    <div class="online-info">
                      <div class="online-name">${user.nickname || '匿名'} ${user.id === myId ? '<span style="color:var(--accent-color);font-size:11px;">（我）</span>' : ''}</div>
                      <div class="online-status">${user.currentRoom ? '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg> ' + escapeHtml(user.currentRoom) : '在线'}</div>
                    </div>
                    ${user.id !== myId ? `
                    <div class="online-actions">
                      <button class="online-btn chat-btn" data-uid="${user.id}" data-nick="${user.nickname || ''}" title="聊天">聊天</button>
                      ${user.id > 0 && myId > 0 && !friendIdSet.has(user.id) ? '<button class="online-btn add-btn" data-uid="' + user.id + '" title="加好友">加好友</button>' : ''}
                    </div>
                    ` : '<div style="width:28px;"></div>'}
                  </div>
                `).join('')}
              </div>
            `;
          } else {
            container.innerHTML = `
              <div class="online-empty">
                <div class="online-empty-icon"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg></div>
                <div class="online-empty-text">暂无在线用户</div>
              </div>
            `;
          }
        } else {
          container.innerHTML = `
            <div class="online-empty">
              <div class="online-empty-icon"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg></div>
              <div class="online-empty-text">${escapeHtml(result.message || '加载失败')}</div>
            </div>
          `;
        }
      } catch (error) {
        console.error('加载在线用户失败:', error);
        const container = document.getElementById('onlineUsersPanelContent');
        if (container) {
          container.innerHTML = `<div class="online-empty"><div class="online-empty-icon"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg></div><div class="online-empty-text">加载失败</div></div>`;
        }
      }
    }

    // 在线用户列表按钮的事件委托
    document.addEventListener('click', function(e) {
      const chatBtn = e.target.closest('.chat-btn');
      if (chatBtn) {
        const uid = parseInt(chatBtn.dataset.uid);
        const nick = chatBtn.dataset.nick || '';
        openChat(uid, nick);
        return;
      }
      const addBtn = e.target.closest('.add-btn');
      if (addBtn) {
        const uid = parseInt(addBtn.dataset.uid);
        addFriendById(uid);
        return;
      }
      // 好友列表按钮
      const friendChatBtn = e.target.closest('.friend-btn.chat');
      if (friendChatBtn) {
        const uid = parseInt(friendChatBtn.dataset.uid);
        const nick = friendChatBtn.dataset.nick || '';
        openChat(uid, nick);
        return;
      }
      const friendRemoveBtn = e.target.closest('.friend-btn.remove');
      if (friendRemoveBtn) {
        const uid = parseInt(friendRemoveBtn.dataset.uid);
        removeFriend(uid);
        return;
      }
      // 收藏列表按钮
      const favJoinBtn = e.target.closest('.fav-join-btn');
      if (favJoinBtn) {
        const roomId = favJoinBtn.dataset.roomId;
        const roomName = favJoinBtn.dataset.roomName;
        joinRoom(roomId, roomName);
        return;
      }
      const favRemoveBtn = e.target.closest('.fav-remove-btn');
      if (favRemoveBtn) {
        const roomId = favRemoveBtn.dataset.roomId;
        removeFavorite(roomId);
        return;
      }
    });

    window.toggleFavorite = async function(roomId, roomName, btn) {
      if (!getCurrentToken()) {
        showCustomAlert('请先登录', '提示');
        return;
      }
      
      try {
        const response = await fetch(API_BASE + '/room/favorites/add', {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + getCurrentToken()
          },
          body: JSON.stringify({ roomId, roomName })
        });
        const result = await response.json();
        
        if (result.code === 200) {
          btn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>';
          btn.style.color = '#fbbf24';
          btn.title = '已收藏';
          showCustomAlert('收藏成功', '成功');
        } else {
          showCustomAlert(result.message, '错误');
        }
      } catch (error) {
        showCustomAlert('收藏失败', '错误');
      }
    }

    window.addFriendById = async function(friendId) {
      // 游客不能添加好友
      if (localStorage.getItem('skyIsGuest') === 'true') {
        showCustomAlert('游客暂不支持添加好友，请注册账号后使用', '提示');
        return;
      }
      // 不能向游客发送好友请求（游客ID为负数）
      if (friendId < 0) {
        showCustomAlert('游客暂不支持好友功能', '提示');
        return;
      }
      try {
        const response = await fetch(API_BASE + '/friends/add', {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + getCurrentToken()
          },
          body: JSON.stringify({ friendId })
        });
        const result = await response.json();
        if (result.code === 200) {
          // 申请已发送：在线列表里立即隐藏“加好友”按钮，避免重复发送
          if (friendIdSet !== null) friendIdSet.add(friendId);
          const sentBtn = document.querySelector('.add-btn[data-uid="' + friendId + '"]');
          if (sentBtn) sentBtn.remove();
          showCustomAlert('好友请求已发送', '成功');
        } else {
          showCustomAlert(result.message || '添加好友失败', '错误');
        }
      } catch (error) {
        showCustomAlert('添加好友失败', '错误');
      }
    }

    function escapeHtml(text) {
      const div = document.createElement('div');
      div.textContent = text;
      return div.innerHTML;
    }

    function formatTime(dateStr) {
      const date = new Date(dateStr);
      const now = new Date();
      const diff = now - date;
      
      if (diff < 60000) return '刚刚';
      if (diff < 3600000) return Math.floor(diff / 60000) + '分钟前';
      if (diff < 86400000) return Math.floor(diff / 3600000) + '小时前';
      
      return date.toLocaleDateString();
    }
    
    // ========== 心跳保活 ==========
    function startHeartbeat() {
      setInterval(async () => {
        const token = getCurrentToken();
        if (!token) return;
        try {
          await fetch(API_BASE + '/heartbeat', {
            method: 'POST',
            headers: { 'Authorization': 'Bearer ' + token }
          });
        } catch (e) { /* ignore */ }
      }, 30000); // 30秒一次
    }
    
    window.addEventListener('load', () => {
      if (getCurrentToken()) {
        startHeartbeat();
      }
    });
    
    // 退出/关闭页面时标记离线
    window.addEventListener('beforeunload', () => {
      const token = getCurrentToken();
      if (!token) return;
      try {
        fetch(API_BASE + '/offline', {
          method: 'POST',
          headers: { 'Authorization': 'Bearer ' + token },
          keepalive: true
        });
      } catch (e) { /* ignore */ }
    });
    
    // ========== 等级系统 ==========
    window.showLevelInfo = async function() {
      try {
        const response = await fetch(API_BASE + '/user/level', {
          headers: { 'Authorization': 'Bearer ' + getCurrentToken() }
        });
        const result = await response.json();
        
        if (result.code === 200) {
          const d = result.data;
          const nextExp = d.nextLevelExp - d.currentLevelExp;
          const progress = d.exp - d.currentLevelExp;
          const pct = Math.min(100, Math.round(progress / nextExp * 100));
          
          document.getElementById('customModalTitle').textContent = '⭐ 我的等级';
          document.getElementById('customModalBody').innerHTML = `
            <div class="level-modal">
              <div class="level-badge">
                <div class="level-num">Lv.${d.level}</div>
              </div>
              <div class="level-progress-wrap">
                <div class="level-progress-bar">
                  <div class="level-progress-fill" style="width:${pct}%"></div>
                </div>
                <div class="level-progress-text">${d.exp} / ${d.nextLevelExp} EXP</div>
              </div>
              <div class="level-stats">
                <div class="level-stat"><span class="ls-icon"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg></span><span class="ls-val">${d.totalMessages}</span><span class="ls-label">消息</span></div>
                <div class="level-stat"><span class="ls-icon"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v1"/><path d="M12 20v1"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M1 12h1"/><path d="M22 12h1"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg></span><span class="ls-val">${d.totalRooms}</span><span class="ls-label">房间</span></div>
                <div class="level-stat"><span class="ls-icon"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg></span><span class="ls-val">${d.friendCount}</span><span class="ls-label">好友</span></div>
                <div class="level-stat"><span class="ls-icon"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg></span><span class="ls-val">${d.onlineMinutes}m</span><span class="ls-label">在线</span></div>
              </div>
            </div>
          `;
          document.getElementById('customModalFooter').innerHTML = `<button class="sky-btn" onclick="closeCustomModal()">关闭</button>`;
          document.getElementById('customModal').classList.add('active');
        } else {
          showCustomAlert(result.message || '获取等级失败', '错误');
        }
      } catch (error) {
        showCustomAlert('获取等级失败: ' + error.message, '错误');
      }
    };
    
    // ========== 蜡烛充值功能 ==========
    let selectedRechargeAmount = 0;
    let currentRechargeOrderId = null;
    let rechargeStatusTimer = null;
    let rechargeCountdownTimer = null;

    window.showRechargeModal = function() {
      selectedRechargeAmount = 0;
      currentRechargeOrderId = null;
      clearRechargeTimers();
      
      document.getElementById('selectedRechargeAmount').textContent = '0';
      document.getElementById('rechargeConfirmBtn').disabled = true;
      document.querySelectorAll('.recharge-amount-item').forEach(item => {
        item.classList.remove('selected');
      });
      
      document.getElementById('rechargeStepSelect').style.display = 'block';
      document.getElementById('rechargeStepQrcode').style.display = 'none';
      document.getElementById('rechargeStepSuccess').style.display = 'none';
      
      document.getElementById('rechargeModal').classList.add('active');
    };

    window.closeRechargeModal = function() {
      clearRechargeTimers();
      currentRechargeOrderId = null;
      document.getElementById('rechargeModal').classList.remove('active');
    };

    function clearRechargeTimers() {
      if (rechargeStatusTimer) {
        clearInterval(rechargeStatusTimer);
        rechargeStatusTimer = null;
      }
      if (rechargeCountdownTimer) {
        clearInterval(rechargeCountdownTimer);
        rechargeCountdownTimer = null;
      }
    }

    window.selectRechargeAmount = function(amount) {
      selectedRechargeAmount = amount;
      document.getElementById('selectedRechargeAmount').textContent = amount;
      document.getElementById('rechargeConfirmBtn').disabled = false;
      
      document.querySelectorAll('.recharge-amount-item').forEach((item, index) => {
        const amounts = [10, 50, 100, 200, 500, 1000];
        item.classList.toggle('selected', amounts[index] === amount);
      });
    };

    window.confirmRecharge = async function() {
      if (!selectedRechargeAmount) return;
      
      const token = getCurrentToken();
      if (!token) {
        showCustomAlert('请先登录', '提示');
        return;
      }
      
      try {
        const response = await fetch(API_BASE + '/currency/recharge/create', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + token
          },
          body: JSON.stringify({ amount: selectedRechargeAmount })
        });
        const result = await response.json();
        
        if (result.code === 200 && result.data) {
          currentRechargeOrderId = result.data.orderId;
          showRechargeQrcode(result.data);
        } else {
          showCustomAlert(result.message || '创建订单失败', '错误');
        }
      } catch (error) {
        showCustomAlert('创建订单失败: ' + error.message, '错误');
      }
    };

    function showRechargeQrcode(orderData) {
      document.getElementById('rechargeStepSelect').style.display = 'none';
      document.getElementById('rechargeStepQrcode').style.display = 'block';
      document.getElementById('rechargeStepSuccess').style.display = 'none';
      
      document.getElementById('qrRechargeAmount').textContent = orderData.amount;
      
      // 使用外部可靠QR API（主要）+ 本地接口（备选）
      const qrImg = document.getElementById('rechargeQrImg');
      const text = encodeURIComponent(orderData.qrContent);
      const apiBase = window.API_BASE || '/sky/api';
      
      // 尝试外部QR API
      qrImg.src = 'https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=' + text;
      
      // 如果外部API失败，回退到本地接口
      qrImg.onerror = function() {
        qrImg.src = apiBase + '/qr/generate?text=' + text + '&t=' + Date.now();
        qrImg.onerror = function() {
          console.error('[充值] 二维码生成全部失败');
          const statusEl = document.getElementById('rechargeStatus');
          statusEl.innerHTML = '<span style="color:#f43f5e;">⚠️ 二维码加载失败，请点击下方"模拟扫码"完成充值</span>';
        };
      };
      
      startRechargeCountdown(orderData.expiresAt);
      startRechargeStatusPolling();
    }

    function startRechargeCountdown(expiresAt) {
      function updateCountdown() {
        const now = Date.now();
        const remaining = Math.max(0, expiresAt - now);
        
        const minutes = Math.floor(remaining / 60000);
        const seconds = Math.floor((remaining % 60000) / 1000);
        const timeStr = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
        
        document.getElementById('rechargeCountdownTime').textContent = timeStr;
        
        if (remaining <= 0) {
          clearInterval(rechargeCountdownTimer);
          rechargeCountdownTimer = null;
        }
      }
      
      updateCountdown();
      rechargeCountdownTimer = setInterval(updateCountdown, 1000);
    }

    function startRechargeStatusPolling() {
      // 清除旧的轮询定时器，防止多个轮询同时运行
      if (rechargeStatusTimer) {
        clearInterval(rechargeStatusTimer);
        rechargeStatusTimer = null;
      }
      var targetOrderId = currentRechargeOrderId;
      rechargeStatusTimer = setInterval(async function() {
        // 如果当前订单ID已变化（用户重新发起了充值），不再处理旧订单的轮询
        if (!currentRechargeOrderId || currentRechargeOrderId !== targetOrderId) return;
        
        try {
          const response = await fetch(API_BASE + '/currency/recharge/status/' + currentRechargeOrderId);
          const result = await response.json();
          
          if (result.code === 200 && result.data) {
            if (result.data.status === 'completed') {
              clearRechargeTimers();
              showRechargeSuccess(result.data.amount);
            } else if (result.data.status === 'expired') {
              clearRechargeTimers();
              var statusEl = document.getElementById('rechargeStatus');
              if (statusEl) statusEl.innerHTML = '<span class="recharge-status-dot expired"></span><span>订单已过期</span>';
            } else {
              var statusEl = document.getElementById('rechargeStatus');
              if (statusEl) statusEl.innerHTML = '<span class="recharge-status-dot pending"></span><span>等待支付...</span>';
            }
          }
        } catch (e) {
          console.error('[充值] 状态查询失败:', e);
        }
      }, 2000);
    }

    function showRechargeSuccess(amount) {
      document.getElementById('rechargeStepQrcode').style.display = 'none';
      document.getElementById('rechargeStepSuccess').style.display = 'block';
      document.getElementById('successAmount').textContent = amount;
      
      if (window.CurrencySystem) {
        CurrencySystem.loadFromDB();
      }
    }

    window.backToRechargeSelect = function() {
      clearRechargeTimers();
      currentRechargeOrderId = null;
      
      document.getElementById('rechargeStepQrcode').style.display = 'none';
      document.getElementById('rechargeStepSuccess').style.display = 'none';
      document.getElementById('rechargeStepSelect').style.display = 'block';
    };

    window.simulateScan = function() {
      if (!currentRechargeOrderId) return;
      
      // 在当前窗口导航到扫码页面，完成后自动关闭返回
      const scanUrl = location.protocol + '//' + location.host + '/sky/api/currency/recharge/scan/' + currentRechargeOrderId;
      window.open(scanUrl, '_blank');
    };

    // 充值弹窗仅通过关闭按钮关闭，不再支持点击遮罩关闭
    
    // ========== 大厅 WebSocket 实时通信 ==========
    let lobbyWs = null;
    let lobbyWsConnected = false;
    let lobbyPingTimer = null;
    let lobbyReconnectTimer = null;
    let unreadMessageCount = 0;
    let unreadFriendRequestCount = 0;
    const LOBBY_WS_URL = `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws`;

    // 测试：手动触发上线特效广播
    window.testOnlineEffect = function() {
      if (lobbyWs && lobbyWs.readyState === WebSocket.OPEN) {
        lobbyWs.send(JSON.stringify({ type: 'lobby_test_effect' }));
      } else {
      }
    };

    function connectLobbyWebSocket() {
      const token = localStorage.getItem('skyToken');
      if (!token) return;
      
      try {
        lobbyWs = new WebSocket(LOBBY_WS_URL);
        window.lobbyWsRef = lobbyWs;
        
        lobbyWs.onopen = () => {
          lobbyWsConnected = true;
          lobbyWs.send(JSON.stringify({ type: 'lobby_join', token }));
          
          // 启动心跳
          if (lobbyPingTimer) clearInterval(lobbyPingTimer);
          lobbyPingTimer = setInterval(() => {
            if (lobbyWs && lobbyWs.readyState === WebSocket.OPEN) {
              lobbyWs.send(JSON.stringify({ type: 'lobby_ping' }));
            }
          }, 25000);
        };
        
        lobbyWs.onmessage = (e) => {
          try {
            const msg = JSON.parse(e.data);
            handleLobbyMessage(msg);
          } catch (err) {
            console.error('[大厅WS] 消息解析失败:', err);
          }
        };
        
        lobbyWs.onclose = () => {
          lobbyWsConnected = false;
          if (lobbyPingTimer) {
            clearInterval(lobbyPingTimer);
            lobbyPingTimer = null;
          }
          // 5秒后重连
          if (lobbyReconnectTimer) clearTimeout(lobbyReconnectTimer);
          lobbyReconnectTimer = setTimeout(() => {
            if (localStorage.getItem('skyToken')) {
              connectLobbyWebSocket();
            }
          }, 5000);
        };
        
        lobbyWs.onerror = (err) => {
          console.error('[大厅WS] 错误:', err);
        };
      } catch (e) {
        console.error('[大厅WS] 连接失败:', e);
      }
    }

    function handleLobbyMessage(msg) {
      switch (msg.type) {
        case 'kicked_by_login':
          // 单点登录：账号在其他地方登录，清除 token 防止重连
          if (lobbyPingTimer) { clearInterval(lobbyPingTimer); lobbyPingTimer = null; }
          if (lobbyReconnectTimer) { clearTimeout(lobbyReconnectTimer); lobbyReconnectTimer = null; }
          if (lobbyWs) { lobbyWs.onclose = null; try { lobbyWs.close(); } catch(e) {} }
          localStorage.removeItem('skyToken');
          localStorage.removeItem('skyUserId');
          SkyAlert.show(msg.message || '您的账号在其他地方登录').then(() => {
            window.location.reload();
          });
          break;

        case 'lobby_connected':
          break;

        case 'lobby_effect_online': {
          // 其他用户上线特效
          if (msg.effectKey) {
            try {
              EffectsPlayer.playOnlineEffect(msg.effectKey, { nickname: msg.nickname, avatar: msg.avatar });
            } catch(e) {
              console.error('[上线特效] 播放失败:', e.message, 'effectKey:', msg.effectKey);
            }
          }
          break;
        }

        case 'rooms_update': {
          // 房间列表有变化（有人租用成功 / 管理员删除或改类型 / 开关门）→ 立即刷新，无需手动刷新页面
          if (window.__roomsUpdateTimer) clearTimeout(window.__roomsUpdateTimer);
          window.__roomsUpdateTimer = setTimeout(function () {
            if (typeof window.renderRooms === 'function') window.renderRooms();
          }, 500);
          break;
        }

        case 'lobby_pong':
          break;
          
        case 'lobby_status_update': {
          // 好友上线/下线状态变化
          // 如果侧边面板打开着，刷新对应内容
          if (activeSidePanel === 'online') loadOnlineUsers();
          if (activeSidePanel === 'friends') loadFriends();
          // 好友上线音效（只播真正的上线通知，跳过刷新后的补发）
          if (msg.onlineStatus === 'online' && !msg.isBackfill && window.SoundManager) {
            SoundManager.play('friendOnline');
          }
          break;
        }
        
        case 'lobby_friend_room_change': {
          // 好友进入了某个房间
          // 刷新好友列表以显示最新房间
          if (activeSidePanel === 'friends') loadFriends();
          break;
        }
        
        case 'lobby_nickname_update': {
          // 其他用户更改了昵称，刷新在线用户列表
          if (activeSidePanel === 'online') loadOnlineUsers();
          // 如果正在和该用户聊天，更新聊天标题
          if (Number(currentChatUserId) === Number(msg.userId)) {
            const chatName = document.querySelector('.chat-header-name');
            if (chatName) chatName.textContent = msg.nickname;
          }
          break;
        }
        
        case 'lobby_message': {
          // 收到新私聊消息
          unreadMessageCount++;
          updateNotificationBadge();
          
          // 好友消息音效
          if (window.SoundManager) {
            SoundManager.play('friendMessage');
          }
          
          // 如果正在和该用户聊天，直接刷新聊天记录
          if (Number(currentChatUserId) === Number(msg.fromUserId) && document.getElementById('chatModal').classList.contains('active')) {
            loadChatMessages(currentChatUserId);
          } else {
            showLobbyNotification({
              type: 'message',
              avatar: msg.fromAvatar,
              title: msg.fromNickname + ' 发来消息',
              text: msg.message,
              onClick: () => {
                openChat(msg.fromUserId, msg.fromNickname, msg.fromAvatar);
                unreadMessageCount = Math.max(0, unreadMessageCount - 1);
                updateNotificationBadge();
              }
            });
          }
          break;
        }
        
        case 'lobby_friend_request': {
          // 收到好友请求
          unreadFriendRequestCount++;
          updateNotificationBadge();
          
          // 好友请求音效
          if (window.SoundManager) {
            SoundManager.play('friendRequest');
          }
          
          showLobbyNotification({
            type: 'friend-request',
            avatar: msg.fromAvatar,
            title: msg.fromNickname + ' 请求添加你为好友',
            text: '点击查看',
            onClick: () => {
              toggleSidePanel('friends');
              unreadFriendRequestCount = Math.max(0, unreadFriendRequestCount - 1);
              updateNotificationBadge();
            }
          });
          
          // 刷新好友列表
          if (activeSidePanel === 'friends') loadFriends();
          break;
        }
        
        case 'lobby_friend_accepted': {
          // 好友请求被接受
          
          showLobbyNotification({
            type: 'friend-accepted',
            avatar: msg.fromAvatar,
            title: msg.fromNickname + ' 接受了你的好友请求',
            text: '你们现在是好友了',
            onClick: () => {
              toggleSidePanel('friends');
            }
          });
          
          // 刷新好友列表
          if (activeSidePanel === 'friends') loadFriends();
          break;
        }
      }
    }

    // ========== 通知系统 ==========
    function showLobbyNotification({ type, avatar, title, text, onClick, duration }) {
      const container = document.getElementById('lobbyNotificationContainer');
      if (!container) return;
      
      const notif = document.createElement('div');
      notif.className = `lobby-notification notif-${type}`;
      
      const avatarHTML = avatar 
        ? `<img src="${_avatarUrl(avatar)}" alt="头像">`
        : type === 'message' ? '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>' : type === 'friend-request' ? '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg>' : type === 'friend-accepted' ? '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>' : '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';
      
      notif.innerHTML = `
        <div class="notif-avatar">${avatarHTML}</div>
        <div class="notif-body">
          <div class="notif-title">${escapeHtml(title)}</div>
          <div class="notif-text">${escapeHtml(text)}</div>
        </div>
        <span class="notif-close" onclick="event.stopPropagation();this.parentElement.classList.add('removing');setTimeout(()=>this.parentElement.remove(),300);">×</span>
      `;
      
      notif.onclick = () => {
        notif.classList.add('removing');
        setTimeout(() => notif.remove(), 300);
        if (onClick) onClick();
      };
      
      container.appendChild(notif);
      
      // 自动消失（默认5秒，消息类型8秒）
      const autoClose = duration || (type === 'message' ? 8000 : 5000);
      setTimeout(() => {
        if (notif.parentElement) {
          notif.classList.add('removing');
          setTimeout(() => {
            if (notif.parentElement) notif.remove();
          }, 300);
        }
      }, autoClose);
      
      // 浏览器系统通知
      showBrowserNotification(title, text);
    }

    function showBrowserNotification(title, body) {
      if (!('Notification' in window)) return;
      
      if (Notification.permission === 'granted') {
        try {
          const notification = new Notification(title, {
            body: body,
            icon: '/sky/face/2/12000.bmp',
            tag: 'sky-lobby-' + Date.now()
          });
          setTimeout(() => notification.close(), 6000);
        } catch (e) { /* ignore */ }
      } else if (Notification.permission !== 'denied') {
        Notification.requestPermission();
      }
    }

    function updateNotificationBadge() {
      const friendsBtn = document.querySelector('.tool-btn[onclick*="friends"]');
      if (!friendsBtn) return;
      
      const total = unreadMessageCount + unreadFriendRequestCount;
      let badge = friendsBtn.querySelector('.unread-badge');
      
      if (total > 0) {
        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'unread-badge';
          friendsBtn.appendChild(badge);
          friendsBtn.classList.add('has-notification');
        }
        badge.textContent = total > 99 ? '99+' : total;
      } else {
        if (badge) {
          badge.remove();
          friendsBtn.classList.remove('has-notification');
        }
      }
    }

    // 请求浏览器通知权限
    window.addEventListener('load', () => {
      if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission();
      }
    });

    // 页面加载完成后连接大厅 WebSocket
    window.addEventListener('load', () => {
      if (window.SoundManager) {
        SoundManager.init();
      }
      if (localStorage.getItem('skyToken')) {
        connectLobbyWebSocket();
      }
    });

    // 页面关闭时断开
    window.addEventListener('beforeunload', () => {
      if (lobbyWs) {
        lobbyWs.onclose = null; // 防止重连
        lobbyWs.close();
      }
    });
    
    // ========== 系统通知（定期检查未读消息和好友请求） ==========
    async function checkUnreadMessagesAndRequests() {
      const token = getCurrentToken();
      if (!token) return;
      
      try {
        // 检查未读消息
        const msgResponse = await fetch(API_BASE + '/messages/unread', {
          headers: { 'Authorization': 'Bearer ' + token }
        });
        const msgResult = await msgResponse.json();
        
        if (msgResult.code === 200 && msgResult.data.length > 0) {
          const totalUnread = msgResult.data.reduce((sum, m) => sum + m.count, 0);
          if (totalUnread > unreadMessageCount) {
            // 有新的未读消息
            msgResult.data.forEach(m => {
              showLobbyNotification({
                type: 'message',
                avatar: m.avatar,
                title: m.nickname + ' 有 ' + m.count + ' 条未读消息',
                text: '点击查看',
                onClick: () => {
                  openChat(m.userId, m.nickname, m.avatar);
                }
              });
            });
          }
          unreadMessageCount = totalUnread;
        }
        
        // 检查好友请求
        const pendingResponse = await fetch(API_BASE + '/friends/pending', {
          headers: { 'Authorization': 'Bearer ' + token }
        });
        const pendingResult = await pendingResponse.json();
        
        if (pendingResult.code === 200 && pendingResult.data.length > 0) {
          const totalPending = pendingResult.data.length;
          if (totalPending > unreadFriendRequestCount) {
            // 有新的好友请求
            const newRequests = pendingResult.data.slice(unreadFriendRequestCount);
            newRequests.forEach(r => {
              showLobbyNotification({
                type: 'friend-request',
                avatar: r.avatar,
                title: r.nickname + ' 请求添加你为好友',
                text: '点击查看',
                onClick: () => {
                  toggleSidePanel('friends');
                }
              });
            });
          }
          unreadFriendRequestCount = totalPending;
        } else {
          unreadFriendRequestCount = 0;
        }
        
        updateNotificationBadge();
      } catch (e) {
        console.error('检查未读消息失败:', e);
      }
    }

    // 页面加载后检查一次，然后每60秒检查一次
    window.addEventListener('load', () => {
      setTimeout(checkUnreadMessagesAndRequests, 2000);
      setInterval(checkUnreadMessagesAndRequests, 60000);
    });

