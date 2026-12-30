import type { Author } from './common.js'

export interface DiscussionData {
  id: number
  title: string
  user: Author
  answered: number
  views: number
  votes: DiscussionVote
}

interface DiscussionVote {
  up: number
  user: null
}
