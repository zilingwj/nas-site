// audio-device.js - 音频设备管理模块

window.audioDevices = [];
window.selectedAudioDeviceId = '';

// ========== 获取音频设备列表 ==========
async function enumerateAudioDevices() {
  try {
    await navigator.mediaDevices.getUserMedia({ audio: true });

    const devices = await navigator.mediaDevices.enumerateDevices();
    window.audioDevices = devices.filter(d => d.kind === 'audioinput');


    if (!window.selectedAudioDeviceId && window.audioDevices.length > 0) {
      const defaultDevice = window.audioDevices.find(d => d.deviceId === 'default') || window.audioDevices[0];
      window.selectedAudioDeviceId = defaultDevice.deviceId;
    }

    if (typeof renderControlsBar === 'function') {
      renderControlsBar();
    }

    return window.audioDevices;
  } catch (err) {
    console.error('获取音频设备失败:', err);
    window.audioDevices = [];
    return [];
  }
}

// ========== 渲染音频设备选择器 ==========
function renderAudioDeviceSelector() {
  const container = document.getElementById('audioDeviceSelector');
  if (container) {
    container.remove();
  }
}



// ========== 切换音频设备 ==========
async function switchAudioDevice(deviceId) {
  const oldDeviceId = window.selectedAudioDeviceId;
  window.selectedAudioDeviceId = deviceId;

  try {
    const newStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: { exact: deviceId },
        echoCancellation: true,
        noiseSuppression: true,
        sampleRate: 48000
      },
      video: false
    });

    const newTrack = newStream.getAudioTracks()[0];
    if (!newTrack) {
      throw new Error('无法获取新音频 track');
    }

    if (window.localStream) {
      const oldTrack = window.localStream.getAudioTracks()[0];
      if (oldTrack) {
        oldTrack.stop();
        window.localStream.removeTrack(oldTrack);
      }
      window.localStream.addTrack(newTrack);
    } else {
      window.localStream = newStream;
    }

    if (typeof isMuted !== 'undefined') {
      newTrack.enabled = !isMuted;
    }

    if (window.pcs && window.pcs.forEach) {
      for (const [peerId, pc] of window.pcs.entries()) {
        const sender = pc.getSenders().find(s => s.track && s.track.kind === 'audio');
        if (sender) {
          await sender.replaceTrack(newTrack);
        }
      }
    }

    if (typeof renderControlsBar === 'function') {
      renderControlsBar();
    }

    const deviceLabel = window.audioDevices.find(d => d.deviceId === deviceId)?.label || '新设备';
    if (typeof showWarning === 'function') {
      showWarning('已切换麦克风', deviceLabel, 2000, 'success');
    } else {
    }

  } catch (err) {
    console.error('切换音频设备失败:', err);
    window.selectedAudioDeviceId = oldDeviceId;
    if (typeof renderControlsBar === 'function') {
      renderControlsBar();
    }
    if (typeof showWarning === 'function') {
      showWarning('切换失败', err.message || '无法切换到该麦克风', 5000, 'error');
    }
  }
}


