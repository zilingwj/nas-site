const axios = require('axios');
const https = require('https');
const http = require('http');

const httpsAgent = new https.Agent({
  rejectUnauthorized: false
});

function walk(obj) {
  if (!obj || typeof obj !== 'object') return [];

  const results = [];

  if (Array.isArray(obj)) {
    obj.forEach(item => {
      results.push(...walk(item));
    });
  } else {
    if (obj.mvhash !== undefined) {
      const hash = String(obj.mvhash).trim();
      results.push({
        mvhash: hash,
        songname: obj.songname || '未知歌曲',
        singername: obj.singername || '未知歌手',
        album_name: obj.album_name || '',
        duration: obj.duration || 0,
        hasMvhash: hash.length > 0
      });
    }
    Object.values(obj).forEach(v => {
      if (v && typeof v === 'object') {
        results.push(...walk(v));
      }
    });
  }

  return results;
}

async function searchMv(keyword) {
  try {
    const apiUrl = `https://mobilecdn.kugou.com/api/v3/search/song?format=json&keyword=${encodeURIComponent(keyword)}&page=1&pagesize=30`;
    const response = await axios.get(apiUrl, { httpsAgent });
    const data = response.data;
    const results = walk(data);

    return {
      success: true,
      message: `找到 ${results.length} 首歌曲`,
      total: results.length,
      data: results
    };
  } catch (error) {
    console.error('请求失败:', error.message);
    return {
      success: false,
      message: '服务器请求失败，请稍后重试',
      error: error.message
    };
  }
}

// 获取MV真实地址（带key）
async function getMvUrlWithKey(hash) {
  return new Promise((resolve) => {
    try {
      const hashUpper = hash.toUpperCase();
      const crypto = require('crypto');
      const key = crypto.createHash('md5').update(hashUpper + 'kugoumvcloud').digest('hex');

      const apiUrl = `https://trackermv.kugou.com/interface/index/cmd=100&hash=${hashUpper}&key=${key}&pid=6&ext=mp4&ismp3=0`;

      https.get(apiUrl, { rejectUnauthorized: false }, (res) => {
        let body = '';
        res.on('data', (chunk) => { body += chunk; });
        res.on('end', () => {
          try {
            const data = JSON.parse(body);
            // 从 JSON 响应中提取 mvdata
            if (data.mvdata) {
              // 优先取 hd (1080p), 然后是 sq (720p), rq, sd
              const mvData = data.mvdata;
              const videoUrl = mvData.hd?.downurl || mvData.sq?.downurl || mvData.rq?.downurl || mvData.sd?.downurl;
              if (videoUrl) {
                // 清理转义字符
                resolve(videoUrl.replace(/\\\//g, '/'));
              }
            }
            resolve(null);
          } catch (e) {
            console.error('解析MV数据失败:', e.message);
            resolve(null);
          }
        });
      }).on('error', (err) => {
        console.error('获取MV地址失败:', err.message);
        resolve(null);
      });
    } catch (error) {
      console.error('获取MV地址失败:', error.message);
      resolve(null);
    }
  });
}

function setupRoutes(app) {
  app.get('/api/search', async (req, res) => {
    const keyword = req.query.s;

    if (!keyword) {
      return res.status(400).json({
        success: false,
        message: '请提供歌曲名参数 ?s=xxx'
      });
    }

    const result = await searchMv(keyword);
    res.json(result);
  });

  // MV视频代理接口 - 通过hash获取MV并代理转发
  app.get('/api/mv-proxy', async (req, res) => {
    const hash = req.query.hash;
    const url = req.query.url;

    let videoUrl = url;


    // 如果没有传入url，则通过hash获取
    if (!videoUrl && !hash) {
      return res.status(400).send('请提供视频URL参数 ?url=xxx 或 ?hash=xxx');
    }

    if (!videoUrl && hash) {
      videoUrl = await getMvUrlWithKey(hash);
      if (!videoUrl) {
        return res.status(500).send('获取MV地址失败');
      }
    }

    try {
      // 设置响应头，支持跨域和视频流
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader('Accept-Ranges', 'bytes');

      // 使用http模块转发请求（支持http和https）
      const protocol = videoUrl.startsWith('https') ? https : http;

      protocol.get(videoUrl, { rejectUnauthorized: false }, (proxyRes) => {
        res.writeHead(proxyRes.statusCode, proxyRes.headers);
        proxyRes.pipe(res);
      }).on('error', (err) => {
        console.error('代理请求失败:', err.message);
        res.status(500).send('视频获取失败');
      });
    } catch (error) {
      console.error('代理异常:', error.message);
      res.status(500).send('视频获取失败');
    }
  });

  // 获取MV下载地址
  app.get('/api/mv-url', async (req, res) => {
    const hash = req.query.hash;

    if (!hash) {
      return res.status(400).json({ error: '请提供MV hash参数 ?hash=xxx' });
    }

    const videoUrl = await getMvUrlWithKey(hash);
    if (videoUrl) {
      // 返回代理地址，部署在 /kg/ 路径下
      const baseUrl = `https://${req.get('host')}:72/kg`;
      const proxiedUrl = `${baseUrl}/api/mv-proxy?url=${encodeURIComponent(videoUrl)}`;
      res.json({ url: proxiedUrl });
    } else {
      res.status(500).json({ error: '获取MV地址失败' });
    }
  });
}

module.exports = {
  searchMv,
  setupRoutes
};