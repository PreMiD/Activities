import { ActivityType, getTimestamps } from 'premid'

interface IFrameData {
  playing: boolean;
  currentTime: number;
  duration: number;
}

const presence = new Presence({
  clientId: '1585661184563093566',
});

const IFRAME_STALE_MS = 10_000;
let iframeState: IFrameData | null = null;
let lastReportAt = 0;
let lastKey = '';

function formatTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

presence.on('iFrameData', (data: IFrameData) => {
  iframeState = data;
  lastReportAt = Date.now();
});

presence.on('UpdateData', async () => {
  const { pathname, search, href } = document.location;
  const match = pathname.match(/^\/(movie|tv)\/(\d+)/);

  if (!match) {
    presence.setActivity({
      type: ActivityType.Watching,
      details: 'Mozisarokon böngészik',
      largeImageKey: 'https://i.imgur.com/eTKGD4Q.png',
    });
    return;
  }

  const mediaType = match[1];
  const tmdbId = match[2];
  const params = new URLSearchParams(search);
  const season = params.get('season');
  const episode = params.get('episode');

  const rawTitle = document.title
    .replace(/^Mozisarok\s*[•·|-]\s*/i, '')
    .trim();

  const isTv = mediaType === 'tv' && Boolean(season && episode);
  const epTag = isTv
    ? `S${season!.padStart(2, '0')}E${episode!.padStart(2, '0')}`
    : '';

  const details = isTv ? `${rawTitle} • ${epTag}` : rawTitle;

  const key = `${mediaType}:${tmdbId}:${season ?? ''}:${episode ?? ''}`;
  if (key !== lastKey) {
    lastKey = key;
    iframeState = null;
    lastReportAt = 0;
  }

  if (iframeState !== null && Date.now() - lastReportAt > IFRAME_STALE_MS) {
    iframeState = null;
  }

  const hasState = iframeState !== null;
  const isPlaying = hasState ? iframeState!.playing : false;
  const currentTime = iframeState?.currentTime ?? 0;
  const duration = iframeState?.duration ?? 0;

  const timeStr =
    duration > 0
      ? `${formatTime(currentTime)} / ${formatTime(duration)}`
      : currentTime > 0
        ? formatTime(currentTime)
        : '';

  let state = '';
  if (isTv) {
    const epLabel = `${season}. évad, ${episode}. rész`;
    state = hasState && !isPlaying
      ? timeStr
        ? `Szüneteltetve • ${timeStr}`
        : `Szüneteltetve • ${epLabel}`
      : epLabel;
  } else if (hasState && !isPlaying) {
    state = timeStr ? `Szüneteltetve • ${timeStr}` : 'Szüneteltetve';
  } else {
    state = timeStr || 'Mozisarokon nézi';
  }

  const buttons: [ButtonData, ButtonData?] = [
    {
      label: 'Megtekintés a Mozisarokon',
      url: href,
    },
  ];

  if (mediaType === 'tv') {
    buttons.push({
      label: 'Sorozat megtekintése',
      url: `https://mozisarok.hu/tv/${tmdbId}`,
    });
  }

  const presenceData: PresenceData = {
    type: ActivityType.Watching,
    details,
    state,
    largeImageKey: 'https://i.imgur.com/eTKGD4Q.png',
    buttons,
  };

  if (hasState && isPlaying && duration > 0) {
    [presenceData.startTimestamp, presenceData.endTimestamp] = getTimestamps(
      currentTime,
      duration,
    );
  }

  presence.setActivity(presenceData);
});
