const iframe = new iFrame();

function parseTimeStr(str: string | null): number {
  if (!str) return 0;
  const parts = str.trim().split(':').map(Number);
  if (parts.some(Number.isNaN)) return 0;
  if (parts.length === 3) {
    return (parts[0] ?? 0) * 3600 + (parts[1] ?? 0) * 60 + (parts[2] ?? 0)
  }
  if (parts.length === 2) {
    return (parts[0] ?? 0) * 60 + (parts[1] ?? 0)
  }
  return 0
}

function findVideo(): HTMLVideoElement | null {
  const isVidea =
    location.hostname === 'videa.hu' || location.hostname.endsWith('.videa.hu');

  if (isVidea) {
    return document.querySelector<HTMLVideoElement>(
      'video#videojs_player_html5_api',
    );
  }

  const videos = Array.from(document.querySelectorAll('video'));
  if (videos.length === 0) return null;
  videos.sort((a, b) => (b.duration || 0) - (a.duration || 0));
  return videos[0] ?? null;
}

iframe.on('UpdateData', async () => {
  const video = findVideo();
  let found = false;
  let playing = false;
  let currentTime = 0;
  let duration = 0;

  if (video) {
    found = true;
    playing = !video.paused;
    currentTime = Number.isFinite(video.currentTime) ? video.currentTime : 0;
    duration = Number.isFinite(video.duration) ? video.duration : 0;
  } else if (
    location.hostname === 'videa.hu' ||
    location.hostname.endsWith('.videa.hu')
  ) {
    const timeEl = document.querySelector(
      '.videa-toolbar-timefield .time-part',
    );
    const durEl = document.querySelector(
      '.videa-toolbar-timefield .duration-part',
    );
    const playerEl = document.querySelector('#videojs_player');
    const btn = document.querySelector('button.videa-toolbar-playpause');

    if (timeEl || durEl || playerEl || btn) {
      found = true;
    }

    if (timeEl && durEl) {
      currentTime = parseTimeStr(timeEl.textContent);
      duration = parseTimeStr(durEl.textContent);
    }
    if (playerEl) {
      playing = playerEl.classList.contains('vjs-playing');
    } else if (btn) {
      playing = Boolean(btn.querySelector('span.pause-icon'));
    }
  }

  if (!found) return;

  iframe.send({
    playing,
    currentTime,
    duration,
  });
});
