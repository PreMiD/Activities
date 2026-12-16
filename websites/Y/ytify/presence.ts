import { ActivityType, Assets, StatusDisplayType, supports } from 'premid'

const ytifyLogo = 'https://i.imgur.com/GlQ4hNU.jpeg'

const presence = new Presence({
  clientId: '1582567989658521691',
})

const browsingTimestamp = Math.floor(Date.now() / 1000)

presence.on('UpdateData', async () => {
  if (supports(presence, 'execInPage')) {
    try {
      const strings = await presence.getStrings({
        home: 'ytify.home',
        library: 'ytify.library',
        search: 'ytify.search',
        searching: 'ytify.searching',
        exploring: 'ytify.exploring',
        playing: 'general.playing',
        paused: 'general.paused',
        unknownArtist: 'ytify.unknownArtist',
      })

      const data = await presence.execInPage(() => {
        const w = window as any
        const url = new URL(window.location.href)
        const mediaSession = navigator.mediaSession

        let section = 'home'
        let query = ''

        if (url.searchParams.has('library')) {
          section = 'library'
        }
        else if (url.searchParams.has('q')) {
          query = url.searchParams.get('q') || ''
          section = query ? 'search' : 'searching'
        }

        // Capture the player even if it is not attached to the DOM
        if (!w.__ytifyPremidPlayHooked) {
          const originalPlay = HTMLMediaElement.prototype.play

          HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
            w.__ytifyPremidAudio = this
            return originalPlay.call(this)
          }

          w.__ytifyPremidPlayHooked = true
        }

        if (!mediaSession) {
          return {
            section,
            query,
            title: '',
            artist: '',
            artwork: '',
            playbackState: 'none',
            position: 0,
            duration: 0,
            playbackRate: 1,
          }
        }

        if (!w.__ytifyPremidInstalled) {
          const original = mediaSession.setPositionState.bind(mediaSession)

          mediaSession.setPositionState = (state?: MediaPositionState) => {
            if (state) {
              w.__ytifyPremidPosition = {
                position: state.position,
                duration: state.duration,
                playbackRate: state.playbackRate,
                updatedAt: Date.now(),
              }
            }
            else {
              delete w.__ytifyPremidPosition
            }

            return original(state)
          }

          w.__ytifyPremidInstalled = true
        }

        const metadata = mediaSession.metadata
        const saved = w.__ytifyPremidPosition

        let position = 0
        let duration = 0
        let rate = 1

        if (saved) {
          position = saved.position
          duration = saved.duration
          rate = saved.playbackRate || 1

          if (mediaSession.playbackState === 'playing') {
            position += ((Date.now() - saved.updatedAt) / 1000) * rate
          }
        }

        // The player's own time stays correct after in-app seeks
        const audio: HTMLMediaElement | null = document.querySelector('audio') || w.__ytifyPremidAudio || null

        if (audio && Number.isFinite(audio.duration) && audio.duration > 0) {
          position = audio.currentTime
          duration = audio.duration
          rate = audio.playbackRate || 1
        }

        return {
          section,
          query,
          title: metadata?.title || '',
          artist: metadata?.artist || '',
          artwork: metadata?.artwork?.[0]?.src || '',
          playbackState: mediaSession.playbackState,
          position,
          duration,
          playbackRate: rate,
        }
      })

      const privacy = await presence.getSetting<boolean>('privacy')
      const hasTrack = Boolean(data.title)
      const playing = data.playbackState === 'playing'
      const validDuration = data.duration > 0
      const rate = data.playbackRate > 0
        ? data.playbackRate
        : 1
      const position = Math.max(0, Math.min(data.position, data.duration))
      const now = Math.floor(Date.now() / 1000)

      let sectionText: string = strings.home

      if (data.section === 'library') {
        sectionText = strings.library
      }
      else if (data.section === 'search') {
        sectionText = privacy
          ? strings.searching
          : `${strings.search}: ${data.query}`
      }
      else if (data.section === 'searching') {
        sectionText = strings.searching
      }

      const presenceData: PresenceData = {
        name: 'ytify',
        details: sectionText,
        state: strings.exploring,
        largeImageKey: ytifyLogo,
        type: ActivityType.Listening,
      }

      if (hasTrack) {
        const artist = data.artist || strings.unknownArtist

        presenceData.name = artist
        presenceData.details = data.title
        presenceData.state = artist
        presenceData.statusDisplayType = StatusDisplayType.State
        presenceData.largeImageKey = data.artwork || ytifyLogo
        presenceData.smallImageKey = playing
          ? Assets.Play
          : Assets.Pause
        presenceData.smallImageText = playing
          ? strings.playing
          : strings.paused

        if (playing && validDuration) {
          presenceData.startTimestamp = now - Math.floor(position / rate)
          presenceData.endTimestamp = now + Math.floor((data.duration - position) / rate)
        }
      }
      else {
        presenceData.startTimestamp = browsingTimestamp
      }

      presence.setActivity(presenceData)
    }
    catch (error) {
      console.error('[ytify Presence]', error)
      presence.clearActivity()
    }
  }
  else {
    presence.clearActivity()
  }
})
