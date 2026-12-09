const Host = 'api.cdnlibs.org'

/**
 * Even though this is a manga cdn, it is also used for ranobe
 */
export const MangaCdn = (slug: string) => `https://${Host}/api/manga/${slug}`
export const AnimeCdn = (slug: string) => `https://${Host}/api/anime/${slug}`
export const CollectionsCdn = (id: string) => `https://${Host}/api/collections/${id}`
export const UserCdn = (id: string) => `https://${Host}/api/user/${id}`
export const CharacterCdn = (slug: string) => `https://${Host}/api/character/${slug}`
export const PeopleCdn = (slug: string) => `https://${Host}/api/people/${slug}`
export const ReviewsCdn = (id: string) => `https://${Host}/api/reviews/${id}`
export const TeamsCdn = (slug: string) => `https://${Host}/api/teams/${slug}`
export const PublisherCdn = (slug: string) => `https://${Host}/api/publisher/${slug}`
export const CardCdn = (slug: string) => `https://${Host}/api/cards/${slug}`
export const CardAlbumCdn = (id: string) => `https://${Host}/api/cards/albums/${id}`
export const CardTradeCdn = (id: string) => `https://${Host}/api/cards/trade-market/cards/${id}`
export const CardTradeLotCdn = (id: string) => `https://${Host}/api/cards/trade-market/lots/${id}`
export const DiscussionCdn = (id: string) => `https://${Host}/api/forum/discussion/${id}`
