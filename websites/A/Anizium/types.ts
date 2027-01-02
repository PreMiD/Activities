export enum ActivityAssets {
  AnimatedLogo = 'https://cdn.rcd.gg/PreMiD/websites/A/Anizium/assets/1.gif',
  AnimatedLogo2 = 'https://cdn.rcd.gg/PreMiD/websites/A/Anizium/assets/2.gif',
  Logo = 'https://cdn.rcd.gg/PreMiD/websites/A/Anizium/assets/logo.png',
  LogoNoBg = 'https://cdn.rcd.gg/PreMiD/websites/A/Anizium/assets/3.png',
  Settings = 'https://cdn.rcd.gg/PreMiD/websites/A/Anizium/assets/0.png',
}

export type SiteLocale = 'tr' | 'en'

export interface IframeVideoData {
  currentTime: number
  duration: number
  paused: boolean
}

export interface KlausAnimeData {
  ID?: string | number
  sef?: string
  name?: string
  type?: 'series' | 'movie' | string
  poster?: string
  banner?: string
  details_banner?: string
  imdb_point?: number | string
  release_year?: number | string
  quality?: string
  age?: number
  season?: number
  episode?: number
}

export interface KlausEpisodeData {
  number?: number
  name?: string
  adult?: boolean
  ova?: boolean
  filler?: boolean
}

export interface KlausPageState {
  language_value?: string
  anime?: KlausAnimeData
  episode?: KlausEpisodeData
}

export interface AniziumSettings {
  privacy: boolean
  showBrowsing: boolean
  hideWhenPaused: boolean
  usePresenceName: boolean
  showEpisodeTitle: boolean
  showPosters: boolean
  logoType: number
  showButtons: boolean
  showTimestamp: boolean
  watchingDetails: string
  watchingState: string
}
