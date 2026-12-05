// emoji-picker.js — 基于本地 GIF 的统一表情面板（所有用户看到相同表情）
// 表情资源来自 Emotions/ 目录（Default 100个 + VIP 69个）

(function() {

  const EMOTION_BASE = '/sky/Emotions';

  // 全部表情数据（从 Emotion.xml 提取）
  var EMOTIONS = [
    // === 默认表情 (100个) ===
    {c:'/:D',   f:'Default/1.gif',   n:'大笑'},
    {c:'/CY',   f:'Default/2.gif',   n:'呲牙'},
    {c:'/:)',   f:'Default/3.gif',   n:'微笑'},
    {c:'/;I',   f:'Default/4.gif',   n:'窃笑'},
    {c:'/:*',   f:'Default/5.gif',   n:'亲亲'},
    {c:'/:8',   f:'Default/6.gif',   n:'抱抱'},
    {c:'/LOVE', f:'Default/7.gif',   n:'好好爱你'},
    {c:'/:$',   f:'Default/8.gif',   n:'好害羞'},
    {c:'/$P',   f:'Default/9.gif',   n:'可爱'},
    {c:'/D~',   f:'Default/10.gif',  n:'好羡慕'},
    {c:'/;)',   f:'Default/11.gif',  n:'眨眼'},
    {c:'/;P',   f:'Default/12.gif',  n:'做鬼脸'},
    {c:'/$D',   f:'Default/13.gif',  n:'见钱眼开'},
    {c:'/COOL', f:'Default/14.gif',  n:'我酷吧'},
    {c:'/GB',   f:'Default/15.gif',  n:'干杯'},
    {c:'/ZC',   f:'Default/16.gif',  n:'嘴馋'},
    {c:'/:!',   f:'Default/17.gif',  n:'小声点'},
    {c:'/SK',   f:'Default/18.gif',  n:'思考'},
    {c:'/-O',   f:'Default/19.gif',  n:'好困呀'},
    {c:'/:Z',   f:'Default/20.gif',  n:'睡觉了'},
    {c:'/88',   f:'Default/21.gif',  n:'再见了'},
    {c:'/:0',   f:'Default/22.gif',  n:'吃惊'},
    {c:'/YD',   f:'Default/23.gif',  n:'晕倒了'},
    {c:'/:S',   f:'Default/24.gif',  n:'困惑'},
    {c:'/:?',   f:'Default/25.gif',  n:'不明白'},
    {c:'/-(',   f:'Default/26.gif',  n:'好失望'},
    {c:'/SX',   f:'Default/27.gif',  n:'伤心死了'},
    {c:'/:\\',  f:'Default/28.gif',  n:'翻白眼'},
    {c:'/%S',   f:'Default/29.gif',  n:'转向'},
    {c:'/ZK',   f:'Default/30.gif',  n:'抓狂'},
    {c:'/LH',   f:'Default/31.gif',  n:'流汗'},
    {c:'/ZG',   f:'Default/32.gif',  n:'整蛊'},
    {c:'/0(',   f:'Default/33.gif',  n:'生病'},
    {c:'/FD',   f:'Default/34.gif',  n:'非典'},
    {c:'/:(' ,  f:'Default/35.gif',  n:'悲伤'},
    {c:'/TY',   f:'Default/36.gif',  n:'你好讨厌'},
    {c:'/OT',   f:'Default/37.gif',  n:'吐你一身'},
    {c:'/NM',   f:'Default/38.gif',  n:'怒骂'},
    {c:'/:X',   f:'Default/39.gif',  n:'闭嘴'},
    {c:'/DR',   f:'Default/40.gif',  n:'打你'},
    {c:'/FN',   f:'Default/41.gif',  n:'愤怒'},
    {c:'/:|',   f:'Default/42.gif',  n:'我生气了'},
    {c:'/JC',   f:'Default/43.gif',  n:'警察'},
    {c:'/ZD',   f:'Default/44.gif',  n:'书呆子'},
    {c:'/BOY',  f:'Default/45.gif',  n:'男孩'},
    {c:'/GIRL', f:'Default/46.gif',  n:'女孩'},
    {c:'/MAIL', f:'Default/47.gif',  n:'邮件'},
    {c:'/ZB',   f:'Default/48.gif',  n:'真棒'},
    {c:'/BH',   f:'Default/49.gif',  n:'不怎么样'},
    {c:'/HL',   f:'Default/50.gif',  n:'活力四射'},
    {c:'/XS',   f:'Default/51.gif',  n:'我心碎了'},
    {c:'/YH',   f:'Default/52.gif',  n:'我心永恒'},
    {c:'/KISS', f:'Default/53.gif',  n:'热吻'},
    {c:'/DX',   f:'Default/54.gif',  n:'玫瑰凋谢'},
    {c:'/KF',   f:'Default/55.gif',  n:'玫瑰开放'},
    {c:'/LW',   f:'Default/56.gif',  n:'送你礼物'},
    {c:'/KL',   f:'Default/57.gif',  n:'生日快乐'},
    {c:'/PG',   f:'Default/58.gif',  n:'吃个苹果'},
    {c:'/XG',   f:'Default/59.gif',  n:'吃个西瓜'},
    {c:'/CF',   f:'Default/60.gif',  n:'来杯咖啡'},
    {c:'/FF',   f:'Default/61.gif',  n:'吃饭'},
    {c:'/@@',   f:'Default/62.gif',  n:'小精灵'},
    {c:'/:{',   f:'Default/63.gif',  n:'小丑'},
    {c:'/MAO',  f:'Default/64.gif',  n:'猫猫'},
    {c:'/GOU',  f:'Default/65.gif',  n:'狗狗'},
    {c:'/%@',   f:'Default/66.gif',  n:'骷髅'},
    {c:'/PIG',  f:'Default/67.gif',  n:'猪头'},
    {c:'/DB',   f:'Default/68.gif',  n:'便便'},
    {c:'/SUN',  f:'Default/69.gif',  n:'太阳'},
    {c:'/MOON', f:'Default/70.gif',  n:'月亮'},
    {c:'/**',   f:'Default/71.gif',  n:'小星星'},
    {c:'/XY',   f:'Default/72.gif',  n:'下雨了'},
    {c:'/YS',   f:'Default/73.gif',  n:'雨伞'},
    {c:'/TQ',   f:'Default/74.gif',  n:'踢球去'},
    {c:'/DS',   f:'Default/75.gif',  n:'电视'},
    {c:'/DH',   f:'Default/76.gif',  n:'电话'},
    {c:'/DY',   f:'Default/77.gif',  n:'电影'},
    {c:'/YY',   f:'Default/78.gif',  n:'音乐'},
    {c:'/DP',   f:'Default/79.gif',  n:'灯泡'},
    {c:'/SZ',   f:'Default/80.gif',  n:'时钟'},
    {c:'/wwx',  f:'Default/81.gif',  n:'微微笑'},
    {c:'/sq',   f:'Default/82.gif',  n:'耍酷'},
    {c:'/sy',   f:'Default/83.gif',  n:'色眼'},
    {c:'/xmm',  f:'Default/84.gif',  n:'笑眯眯'},
    {c:'/fd',   f:'Default/85.gif',  n:'发呆'},
    {c:'/zqz',  f:'Default/86.gif',  n:'抓狂中'},
    {c:'/zka',  f:'Default/87.gif',  n:'装可爱'},
    {c:'/llmm', f:'Default/88.gif',  n:'泪流满面'},
    {c:'/fskt', f:'Default/89.gif',  n:'放声哭啼'},
    {c:'/sslks',f:'Default/90.gif',  n:'色色流口水'},
    {c:'/jy',   f:'Default/91.gif',  n:'惊讶'},
    {c:'/han',  f:'Default/92.gif',  n:'汗'},
    {c:'/kn',   f:'Default/93.gif',  n:'狂怒'},
    {c:'/nhzs', f:'Default/94.gif',  n:'怒火中烧'},
    {c:'/wlxx', f:'Default/95.gif',  n:'无聊噱嘘'},
    {c:'/lyfg', f:'Default/96.gif',  n:'两眼放光'},
    {c:'/ymh',  f:'Default/97.gif',  n:'阴霾汗'},
    {c:'/wqdk', f:'Default/98.gif',  n:'委屈地哭'},
    {c:'/xka',  f:'Default/99.gif',  n:'小可爱'},
    {c:'/tpxka',f:'Default/100.gif', n:'调皮小可爱'},

    // === VIP表情 (69个) ===
    {c:'/B001', f:'Vip/1.gif',   n:'拜拜'},
    {c:'/B002', f:'Vip/2.gif',   n:'HI'},
    {c:'/B003', f:'Vip/3.gif',   n:'哎'},
    {c:'/B004', f:'Vip/4.gif',   n:'爱死你了'},
    {c:'/B005', f:'Vip/5.gif',   n:'边唱边跳'},
    {c:'/B006', f:'Vip/6.gif',   n:'不理你'},
    {c:'/B007', f:'Vip/7.gif',   n:'大哭'},
    {c:'/B008', f:'Vip/8.gif',   n:'剁下来哦'},
    {c:'/B009', f:'Vip/9.gif',   n:'害羞'},
    {c:'/B010', f:'Vip/10.gif',  n:'好久不见'},
    {c:'/B011', f:'Vip/11.gif',  n:'好开心'},
    {c:'/B012', f:'Vip/12.gif',  n:'看不下去了'},
    {c:'/B013', f:'Vip/13.gif',  n:'哭'},
    {c:'/B014', f:'Vip/14.gif',  n:'苦闷中'},
    {c:'/B015', f:'Vip/15.gif',  n:'你敢欺负我'},
    {c:'/B016', f:'Vip/16.gif',  n:'你没事吧'},
    {c:'/B017', f:'Vip/17.gif',  n:'欺负的就是你'},
    {c:'/B018', f:'Vip/18.gif',  n:'欺负人'},
    {c:'/B019', f:'Vip/19.gif',  n:'深深的感谢'},
    {c:'/B020', f:'Vip/20.gif',  n:'伺候老娘'},
    {c:'/B021', f:'Vip/21.gif',  n:'睡觉'},
    {c:'/B022', f:'Vip/22.gif',  n:'太好了'},
    {c:'/B023', f:'Vip/23.gif',  n:'偷笑'},
    {c:'/B024', f:'Vip/24.gif',  n:'往死里整'},
    {c:'/B025', f:'Vip/25.gif',  n:'我不干'},
    {c:'/B026', f:'Vip/26.gif',  n:'我抽你'},
    {c:'/B027', f:'Vip/27.gif',  n:'我整死你'},
    {c:'/B028', f:'Vip/28.gif',  n:'一边去'},
    {c:'/B029', f:'Vip/29.gif',  n:'再来一个'},
    {c:'/B030', f:'Vip/30.gif',  n:'真好听'},
    {c:'/B031', f:'Vip/31.gif',  n:'哇噻'},
    {c:'/B032', f:'Vip/32.gif',  n:'闪'},
    {c:'/B033', f:'Vip/33.gif',  n:'好耶'},
    {c:'/B034', f:'Vip/34.gif',  n:'泪流满地'},
    {c:'/B035', f:'Vip/35.gif',  n:'恭喜'},
    {c:'/B036', f:'Vip/36.gif',  n:'不'},
    {c:'/B037', f:'Vip/37.gif',  n:'就缺钱'},
    {c:'/B038', f:'Vip/38.gif',  n:'狂呼我爱你'},
    {c:'/B039', f:'Vip/39.gif',  n:'我怒了'},
    {c:'/B040', f:'Vip/40.gif',  n:'早上好'},
    {c:'/B041', f:'Vip/41.gif',  n:'红旗飘扬'},
    {c:'/B042', f:'Vip/42.gif',  n:'五星红旗飘飘'},
    {c:'/B043', f:'Vip/43.gif',  n:'我要造反'},
    {c:'/B044', f:'Vip/44.gif',  n:'很黄很暴力'},
    {c:'/B045', f:'Vip/45.gif',  n:'楼上疯了'},
    {c:'/B046', f:'Vip/46.gif',  n:'楼下疯了'},
    {c:'/B047', f:'Vip/47.gif',  n:'求捐款'},
    {c:'/B048', f:'Vip/48.gif',  n:'四川熊起'},
    {c:'/B049', f:'Vip/49.gif',  n:'默哀日'},
    {c:'/B050', f:'Vip/50.gif',  n:'新年好'},
    {c:'/B051', f:'Vip/51.gif',  n:'扮鬼脸'},
    {c:'/B052', f:'Vip/52.gif',  n:'来亲亲'},
    {c:'/B053', f:'Vip/53.gif',  n:'红唇香吻'},
    {c:'/B054', f:'Vip/54.gif',  n:'装可怜'},
    {c:'/B055', f:'Vip/55.gif',  n:'说什么?'},
    {c:'/B056', f:'Vip/56.gif',  n:'狂晕中'},
    {c:'/B057', f:'Vip/57.gif',  n:'欢迎欢迎'},
    {c:'/B058', f:'Vip/58.gif',  n:'我是奥特曼'},
    {c:'/B059', f:'Vip/59.gif',  n:'我踢踢踢'},
    {c:'/B060', f:'Vip/60.gif',  n:'求安慰'},
    {c:'/B061', f:'Vip/61.gif',  n:'惊讶汗'},
    {c:'/B062', f:'Vip/62.gif',  n:'疯狂DJ'},
    {c:'/B063', f:'Vip/63.gif',  n:'一起来扭扭'},
    {c:'/B064', f:'Vip/64.gif',  n:'不听话就打'},
    {c:'/B065', f:'Vip/65.gif',  n:'一起来K歌'},
    {c:'/B066', f:'Vip/66.gif',  n:'撞撞更健康'},
    {c:'/B067', f:'Vip/67.gif',  n:'你打不到我'},
    {c:'/B068', f:'Vip/68.gif',  n:'暴力狂'},
    {c:'/B069', f:'Vip/69.gif',  n:'哭也没有用'}
  ];

  // ========== VIP 表情实际按等级分目录存放 ==========
  // 磁盘路径为 Emotions/Vip/<等级>/<id>.gif（每 10 个表情一个等级目录），
  // 此处把扁平写法 Vip/<id>.gif 统一改写为真实路径
  EMOTIONS.forEach(function(e) {
    if (e.f.indexOf('Vip/') === 0) {
      var idNum = parseInt(e.f.replace('Vip/', '').replace('.gif', ''), 10);
      if (!isNaN(idNum)) {
        var levelDir = Math.ceil(idNum / 10);
        e.f = 'Vip/' + levelDir + '/' + idNum + '.gif';
      }
    }
  });

  // ========== VIP表情等级限制（参考头像使用限制逻辑）==========
  var userVipLevel = 1;              // 当前用户VIP等级
  var emojiLevelMap = {};            // 表情ID → 等级映射
  var emojiLevels = {};              // 等级 → { ids: [...] }
  var levelNames = {};               // 等级 → { name, color }
  var levelVipMap = {};              // 等级字符串 → [emoji对象数组]（本地构建）

  // 从API加载VIP表情等级配置
  function fetchEmojiConfig() {
    var token = localStorage.getItem('skyToken');
    var ts = Date.now();
    fetch((window.API_BASE || '/sky/api') + '/emojis/config?_t=' + ts, {
      headers: token ? { 'Authorization': 'Bearer ' + token } : {}
    })
    .then(function(r) { return r.json(); })
    .then(function(res) {
      if (res.code === 200 && res.data) {
        // 等级分组：后端扫描结果非空才覆盖（node 服务器上表情目录可能缺失，此时保留本地构建）
        if (res.data.emojiLevels && Object.keys(res.data.emojiLevels).length > 0) {
          emojiLevelMap = res.data.emojiLevelMap || {};
          emojiLevels = res.data.emojiLevels || {};
        }
        // 等级名称来自 vip_levels 表（如"萤火微光"），非空时覆盖
        if (res.data.levelNames && Object.keys(res.data.levelNames).length > 0) {
          levelNames = res.data.levelNames;
        }
        userVipLevel = res.data.userLevel || 1;
        // 重建levelVipMap
        rebuildLevelVipMap();
        // 数据就绪后重新初始化面板（重新生成等级标签）
        initEmojiPicker();
      }
    })
    .catch(function() {});
  }

  // 构建 等级 → 表情对象列表 映射（基于emojiLevels和vipList）
  function rebuildLevelVipMap() {
    levelVipMap = {};
    Object.keys(emojiLevels).forEach(function(level) {
      var ids = emojiLevels[level].ids || [];
      levelVipMap[level] = vipList.filter(function(e) {
        // VIP 表情路径为 Vip/<等级目录>/<id>.gif，取文件名作为表情 id
        var idStr = e.f.split('/').pop().replace('.gif', '');
        var id = parseInt(idStr, 10);
        return !isNaN(id) && ids.indexOf(id) !== -1;
      });
    });
  }

  // 获取表情对应的VIP等级，0表示无需限制
  function getEmojiLevel(emoji) {
    if (emoji.f.indexOf('Vip/') !== 0) return 0;
    var idStr = emoji.f.split('/').pop().replace('.gif', '');
    var id = parseInt(idStr, 10);
    if (isNaN(id)) return 0;
    return emojiLevelMap[id] || 0;
  }

  // 判断等级是否已解锁
  function isLevelUnlocked(level) {
    return userVipLevel >= parseInt(level);
  }

  // 构建 code→信息 映射表
  var emojiMap = {};
  var defaultList = [];
  var vipList = [];
  EMOTIONS.forEach(function(e) {
    emojiMap[e.c] = e;
    if (e.f.indexOf('Default/') === 0) { defaultList.push(e); }
    else { vipList.push(e); }
  });

  // VIP 表情等级分组：直接从表情路径 Vip/<等级目录>/<id>.gif 本地构建。
  // 不依赖后端磁盘扫描——node 服务器上 Client/Emotions 目录可能不存在，
  // 后端扫描为空时等级 tab 会全部消失，本地构建保证 tab 永远可用。
  function buildLocalLevelMap() {
    var localMap = {};
    var localLevels = {};
    vipList.forEach(function(e) {
      var parts = e.f.split('/');        // ['Vip', '1', '1.gif']
      var level = parseInt(parts[1], 10);
      var id = parseInt(parts[2], 10);
      if (isNaN(level) || isNaN(id)) return;
      localMap[id] = level;
      if (!localLevels[level]) localLevels[level] = { ids: [] };
      localLevels[level].ids.push(id);
    });
    Object.keys(localLevels).forEach(function(lv) {
      localLevels[lv].ids.sort(function(a, b) { return a - b; });
    });
    return { emojiLevelMap: localMap, emojiLevels: localLevels };
  }
  // 立即用本地分组兜底（后端配置返回后再用真实数据覆盖）
  (function initLocalLevels() {
    var local = buildLocalLevelMap();
    emojiLevelMap = local.emojiLevelMap;
    emojiLevels = local.emojiLevels;
    rebuildLevelVipMap();
  })();

  // 正则：匹配已知表情代码（按长度降序排列，确保长代码优先匹配）
  function buildEmojiRegex() {
    var patterns = EMOTIONS.map(function(e) { return e.c.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&'); });
    patterns.sort(function(a, b) { return b.length - a.length; });
    return new RegExp(patterns.join('|'), 'g');
  }
  var emojiRegex = buildEmojiRegex();


  // ========== 将消息文本中的表情代码转为 <img> 标签，Unicode emoji 转为 SVG ==========
  function renderEmoticons(text) {
    if (!text || typeof text !== 'string') return text || '';
    // 第一步：表情短码 → GIF 图片
    var result = text.replace(emojiRegex, function(matched) {
      var info = emojiMap[matched];
      if (!info) return matched;
      return '<img src="' + EMOTION_BASE + '/' + info.f + '" alt="' + info.n + '" title="' + info.n + '" class="inline-emotion" loading="lazy">';
    });
    // 第二步：Unicode emoji → SVG 图标（跨平台统一）
    if (window.replaceEmojiInText) {
      result = window.replaceEmojiInText(result);
    }
    return result;
  }

  // ========== 渲染表情面板 ==========
  var currentTab = 'default';

  function initEmojiPicker() {
    var picker = document.getElementById('emojiPicker');
    if (!picker) return;

    // 构建标签HTML：默认 + 每个消费等级
    var tabsHtml =
      '<button class="emotion-tab active" data-tab="default" onclick="window._switchEmotionTab(\'default\')">默认</button>';

    // 按等级数字排序，依次添加标签（所有标签都可点击，方便预览）
    var sortedLevels = Object.keys(emojiLevels).sort(function(a, b) { return parseInt(a) - parseInt(b); });
    sortedLevels.forEach(function(level) {
      var levelInfo = levelNames[level];
      var tabName = levelInfo ? levelInfo.name : ('等级' + level);
      var unlocked = isLevelUnlocked(level);
      var lockIcon = unlocked ? '' : '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:middle;margin-left:2px;"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>';
      tabsHtml += '<button class="emotion-tab' + (unlocked ? '' : ' emotion-tab-locked') + '" data-tab="level_' + level + '" onclick="window._switchEmotionTab(\'level_' + level + '\')" title="' + tabName + (unlocked ? '' : '（未解锁，需达到此等级才能发送）') + '">' +
        tabName + lockIcon +
        '</button>';
    });

    picker.innerHTML =
      '<div class="emotion-tabs">' + tabsHtml + '</div>' +
      '<div class="emotion-grid" id="emotionGrid"></div>';
    window._switchEmotionTab('default');
  }

  window._switchEmotionTab = function(tab) {
    currentTab = tab;
    // 更新 tab 样式
    var tabs = document.querySelectorAll('.emotion-tab');
    tabs.forEach(function(t) { t.classList.toggle('active', t.dataset.tab === tab); });

    var grid = document.getElementById('emotionGrid');
    if (!grid) return;

    // 判断是默认标签还是等级标签
    if (tab === 'default') {
      grid.innerHTML = defaultList.map(function(e) {
        return '<span class="emoji-item" onclick="insertEmoji(\'' + e.c.replace(/'/g, "\\'") + '\')" title="' + e.n + '">' +
          '<img src="' + EMOTION_BASE + '/' + e.f + '" alt="' + e.n + '" loading="lazy">' +
          '</span>';
      }).join('');
      return;
    }

    // 等级标签: level_N — 无论是否解锁，都显示表情预览（解锁的可点击，未解锁的锁定提示）
    var levelStr = tab.replace('level_', '');
    var level = parseInt(levelStr);
    if (isNaN(level)) { grid.innerHTML = ''; return; }

    var isUnlocked = isLevelUnlocked(level);
    var list = levelVipMap[levelStr] || [];
    grid.innerHTML = list.map(function(e) {
      if (isUnlocked) {
        return '<span class="emoji-item" onclick="insertEmoji(\'' + e.c.replace(/'/g, "\\'") + '\')" title="' + e.n + '">' +
          '<img src="' + EMOTION_BASE + '/' + e.f + '" alt="' + e.n + '" loading="lazy">' +
          '</span>';
      } else {
        return '<span class="emoji-item emoji-item-locked" onclick="showEmojiLockedToast(' + level + ')" title="' + e.n + '（需达到 ' + (levelNames[levelStr] || { name: '等级' + level }).name + '）">' +
          '<img src="' + EMOTION_BASE + '/' + e.f + '" alt="' + e.n + '" loading="lazy">' +
          '<span class="emoji-lock-overlay"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg></span>' +
          '</span>';
      }
    }).join('');
  };

  // 等级未解锁提示
  window.showEmojiLockedToast = function(level) {
    var levelInfo = levelNames[level] || { name: '等级' + level };
    var toast = document.createElement('div');
    toast.className = 'fd-toast';
    toast.style.cssText = 'position:fixed;bottom:100px;left:50%;transform:translateX(-50%);background:rgba(239,68,68,0.95);color:#fff;padding:8px 16px;border-radius:8px;font-size:13px;z-index:99999;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,0.3);border:1px solid rgba(239,68,68,0.5);';
    toast.textContent = '需要达到 ' + levelInfo.name + ' 才能使用此表情';
    document.body.appendChild(toast);
    setTimeout(function() {
      toast.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(-50%) translateY(10px)';
      setTimeout(function() { toast.remove(); }, 300);
    }, 2500);
  };

  // ========== 让表情面板跟随表情按钮弹出 ==========
  function positionEmojiPicker() {
    var picker = document.getElementById('emojiPicker');
    var button = document.querySelector('.toolbar-btn[title="表情"]');
    var wrap = document.querySelector('.chat-input-wrapper');
    if (!picker || !button || !wrap) return;
    var wrapRect = wrap.getBoundingClientRect();
    var btnRect = button.getBoundingClientRect();
    var pw = picker.offsetWidth || 420;

    // 水平：左边缘对齐按钮，并夹在容器可视范围内
    var left = btnRect.left - wrapRect.left;
    if (left + pw > wrapRect.width - 10) left = wrapRect.width - 10 - pw;
    if (left < 10) left = 10;

    // 垂直：贴在按钮正上方
    var bottom = (wrapRect.bottom - btnRect.top) + 8;

    picker.style.left = left + 'px';
    picker.style.bottom = bottom + 'px';
    picker.style.top = 'auto';
    picker.style.right = 'auto';
  }

  // ========== 切换表情面板显示 ==========
  window.toggleEmojiPicker = function() {
    var picker = document.getElementById('emojiPicker');
    if (!picker) return;
    var isVisible = picker.style.display !== 'none';
    if (isVisible) {
      picker.style.display = 'none';
    } else {
      if (!picker.hasChildNodes() || !document.getElementById('emotionGrid')) {
        initEmojiPicker();
      }
      picker.style.display = 'block';
      positionEmojiPicker();
    }
  };

  // ========== 插入表情代码到输入框 ==========
  window.insertEmoji = function(code) {
    var input = document.getElementById('chatInput');
    if (input) {
      input.value += code;
      input.focus();
    }
    var picker = document.getElementById('emojiPicker');
    if (picker) { picker.style.display = 'none'; }
  };

  // ========== 导出 ==========
  window.renderEmoticons = renderEmoticons;

  // ========== 表情面板：点击面板外部自动关闭（房间页 + 大厅均启用）==========
  document.addEventListener('click', function(e) {
    var picker = document.getElementById('emojiPicker');
    if (!picker || picker.style.display === 'none') return;

    // 用 contains 判断：点击表情按钮内部的 <svg>/<path> 也算点按钮，避免误关
    var toggleBtn = document.querySelector('.toolbar-btn[title="表情"]');
    if (picker.contains(e.target)) return;               // 点击面板内部不关闭
    if (toggleBtn && toggleBtn.contains(e.target)) return; // 点击表情按钮交由 toggleEmojiPicker 处理
    picker.style.display = 'none';                       // 点击面板外部 → 自动关闭
  });

  // 窗口尺寸变化时重新对齐已打开的面板
  window.addEventListener('resize', function() {
    var picker = document.getElementById('emojiPicker');
    if (picker && picker.style.display !== 'none') positionEmojiPicker();
  });

  // 初始化面板（预构建 DOM，等待首次打开）
  initEmojiPicker();
  // 加载VIP表情等级配置
  fetchEmojiConfig();

})();