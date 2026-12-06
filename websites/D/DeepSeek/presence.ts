import { Assets } from 'premid'

const presence = new Presence({
  clientId: '1333939310441009182',
})
async function getStrings() {
  return presence.getStrings({
    browsing: 'general.browsing',
    search: 'general.search',
    newPrompt: 'deepSeek.startingPrompt',
    talkingWithAi: 'deepSeek.talkingWithAi',
    aiTalking: 'deepSeek.aiTalking',
    askingQuestion: 'deepSeek.askingQuestion',
    conversationStats: 'deepSeek.conversationStats',
  })
}
const browsingTimestamp = Math.floor(Date.now() / 1000)

enum ActivityAssets {
  Logo = 'https://cdn.rcd.gg/PreMiD/websites/D/DeepSeek/assets/logo.png',
  Talking = 'https://cdn.rcd.gg/PreMiD/websites/D/DeepSeek/assets/0.png',
}

const wordSegmenter = new Intl.Segmenter(undefined, { granularity: 'word' })

function getConversationStats() {
  let askedCount = 0
  let wordCount = 0

  for (const message of document.querySelectorAll('.ds-message')) {
    // A reply can exist before its Markdown does. Only count user bubbles.
    const bubble = message.querySelector('.fbb737a4')
    if (!bubble)
      continue

    askedCount++
    // Long messages include a separate expand button; count only their body.
    const text = (bubble.querySelector('.ds-collapsible-text') ?? bubble).textContent ?? ''
    for (const { isWordLike } of wordSegmenter.segment(text)) {
      if (isWordLike)
        wordCount++
    }
  }

  return { askedCount, wordCount }
}

// The chat history search opens as an overlay with its own search box.
// The role and the Japanese placeholder were seen on the live site (2026-12-01).
function isChatSearchOpen(): boolean {
  const boxes = document.querySelectorAll(
    'input[type="search"], [role="searchbox"], input[placeholder^="チャット内容を検索"]',
  )
  return Array.from(boxes).some(box => box.getClientRects().length > 0)
}

presence.on('UpdateData', async () => {
  const { pathname } = document.location
  const isConversation = /^\/a\/chat\/s\/[^/]+\/?$/.test(pathname)
  const isChatPage = pathname === '/' || isConversation
  const showTitle = await presence.getSetting<boolean>('showTitle')

  let presenceDetail: string, presenceState: string
  let smallImageKey: string, smallImageText: string

  const strings = await getStrings()

  if (pathname === '/') {
    presenceDetail = strings?.newPrompt ?? ''
  }
  else if (isConversation) {
    presenceDetail = (showTitle
      ? document.title.match(/^(.*) - DeepSeek$/)?.[1]?.trim()
      : undefined) || strings?.talkingWithAi || ''
  }
  else {
    // Shared chats, settings and other pages are not a conversation of the user's own
    presenceDetail = strings?.browsing ?? ''
  }

  // The search overlay covers the chat, so it takes priority.
  // The search query and the results are never shown.
  if (isChatSearchOpen()) {
    presenceDetail = strings?.search ?? ''
    presenceState = ''
    smallImageKey = Assets.Search
    smallImageText = strings?.search ?? ''
  }
  // Used for checking if the AI is currently responding
  else if (isChatPage && document.querySelector('div._4f9bf79.d7dc56a8:not(._43c05b5)')) {
    presenceState = strings?.aiTalking ?? ''
    smallImageKey = ActivityAssets.Talking
    smallImageText = strings?.aiTalking ?? ''
  }
  // Checking if the user is currently typing a question
  else if (isChatPage && document.querySelector<HTMLTextAreaElement>('textarea[name="search"], textarea#chat-input')?.value.trim()) {
    presenceState = strings?.askingQuestion ?? ''
    smallImageKey = Assets.Writing
    smallImageText = strings?.askingQuestion ?? ''
  }
  else if (isConversation) {
    const { askedCount, wordCount } = getConversationStats()
    const conversationStats = askedCount > 0
      ? strings?.conversationStats
          ?.replace('{0}', String(askedCount))
          .replace('{1}', String(wordCount))
      : undefined
    presenceState = conversationStats ?? strings?.talkingWithAi ?? ''
    smallImageKey = Assets.Writing
    smallImageText = strings?.talkingWithAi ?? ''
  }
  else {
    presenceState = ''
    smallImageKey = Assets.Viewing
    smallImageText = strings?.browsing ?? ''
  }

  presence.setActivity({
    largeImageKey: ActivityAssets.Logo,
    smallImageKey,
    smallImageText,
    startTimestamp: browsingTimestamp,
    details: presenceDetail,
    state: presenceState,
  })
})
