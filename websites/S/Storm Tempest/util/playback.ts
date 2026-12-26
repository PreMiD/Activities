import type { Playback } from '../config/types.js'
import { getTimestamps } from 'premid'
import { isVisible } from './dom.js'

let iframePlayback: (Playback & { at: number, route: string }) | undefined

/** The current page's path and query, which identifies the player that is on screen. */
function currentRoute(): string {
  return `${document.location.pathname}${document.location.search}`
}

/** Remembers the playback state sent by the embedded player, stamped with the time it arrived and the page it belongs to. */
export function setIframePlayback(data: Playback): void {
  iframePlayback = {
    ...data,
    at: Date.now(),
    route: currentRoute(),
  }
}

/** Returns the first loaded, unfinished `<video>` element on the page. */
export function getVideo(): HTMLVideoElement | undefined {
  const loaded = Array.from(
    document.querySelectorAll<HTMLVideoElement>('video'),
  ).filter(video => !video.ended && video.readyState > 0)
  const area = (video: HTMLVideoElement): number => {
    const rect = video.getBoundingClientRect()

    return rect.width * rect.height
  }

  const rank = (video: HTMLVideoElement): number =>
    (isMainPlayer(video)
      ? 2
      : 0) + (video.paused ? 0 : 1)

  return loaded.sort((a, b) => rank(b) - rank(a) || area(b) - area(a))[0]
}

/** Whether `video` is in the viewport and big enough to be the main player rather than a preview. */
export function isMainPlayer(video: HTMLVideoElement): boolean {
  const rect = video.getBoundingClientRect()

  return (
    isVisible(video)
    && rect.bottom > 0
    && rect.top < window.innerHeight
    && rect.right > 0
    && rect.left < window.innerWidth
    && rect.width >= 200
    && rect.width >= window.innerWidth * 0.5
  )
}

/** Returns the page video's playback, or the embedded player's if it reported in the last 5 seconds. */
export function getPlayback(video: HTMLVideoElement | undefined): Playback | undefined {
  if (video) {
    return video
  }

  if (
    iframePlayback
    && iframePlayback.route === currentRoute()
    && Date.now() - iframePlayback.at < 5000
  ) {
    return iframePlayback
  }

  return undefined
}

/** Builds start/end timestamps from `playback`, or none while it is paused or unknown. */
export function getPlaybackTimestamps(
  playback: Playback | undefined,
): {
  startTimestamp?: number
  endTimestamp?: number
} {
  if (
    !playback
    || playback.paused
    || playback.ended
    || !Number.isFinite(playback.duration)
    || playback.duration <= 0
    || !Number.isFinite(playback.currentTime)
  ) {
    return {}
  }

  const rate = playback.playbackRate && playback.playbackRate > 0
    ? playback.playbackRate
    : 1
  const [startTimestamp, endTimestamp] = getTimestamps(
    Math.floor(playback.currentTime / rate),
    Math.floor(playback.duration / rate),
  )

  return {
    startTimestamp,
    endTimestamp,
  }
}
