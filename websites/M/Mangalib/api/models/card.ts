import type { AgeRestriction, Author, CommonData, ContentType, Cover } from './common.js'

export interface CardData extends Omit<CommonData, 'rus_name' | 'eng_name' | 'alt_name'> {
  media: Media[]
  rank: Rank
}

export interface CardTradeData {
  card: CardData
  summary: CardTradeSummaryData
}

interface CardTradeSummaryData {
  active_lots_count: number
  buy_requests_count: number
  buy_requests_exact_count: number
  buy_requests_condition_count: number
  available_to_me_count: number
  my_instances_count: number
  market_power_min: number
  market_power_max: number
  power_min: number
  power_max: number
  power_avg: number
}

export interface CardTradeLotData {
  id: number
  author: Author
}

export interface CardAlbumData {
  album: AlbumData
  cards_count: number
}

interface AlbumData {
  album_id: number
  name: string
  slug: string
  cover: Cover
}

interface Media {
  id: number
  name: string
  rus_name: string
  eng_name: string
  slug: string
  slug_url: string
  cover: Cover
  ageRestriction: AgeRestriction<ContentType>
}

type Rank
  = | { id: 'L', name: 'L', label: 'Лимитированная' }
    | { id: 'S', name: 'S', label: 'Мифическая' }
    | { id: 'A', name: 'A', label: 'Легендарная' }
    | { id: 'B', name: 'B', label: 'Эпическая' }
    | { id: 'C', name: 'C', label: 'Редкая' }
    | { id: 'D', name: 'D', label: 'Необычная' }
    | { id: 'E', name: 'E', label: 'Обычная' }
