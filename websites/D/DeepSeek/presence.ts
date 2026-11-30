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

function countWords(text: string | null | undefined): number {
  const trimmed = text?.trim()
  return trimmed
    ? Array.from(
      new Intl.Segmenter(undefined, { granularity: 'word' }).segment(
        trimmed,
      ),
    ).filter(segment => segment.isWordLike).length
    : 0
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
  const showTitle = await presence.getSetting<boolean>('showTitle')

  let presenceDetail: string, presenceState: string
  let smallImageKey: string, smallImageText: string

  const strings = await getStrings()

  if (pathname === '/') {
    presenceDetail = strings?.newPrompt ?? ''
  }
  else if (pathname.includes('/a/chat/s')) {
    presenceDetail = (showTitle
      ? document.title.match(/^(.*) - DeepSeek$/)?.[1]?.trim()
      : undefined) || strings?.talkingWithAi || ''
  }
  else {
    // Shared chats, settings and other pages are not a conversation of the user's own
    presenceDetail = strings?.browsing ?? ''
  }

  // Every message is a .ds-message element: a user message holds its
  // question text directly, while an AI message holds .ds-markdown elements.
  let conversationStats: string | undefined
  if (pathname.includes('/a/chat/s')) {
    let askedCount = 0
    let wordCount = 0
    for (const el of document.querySelectorAll('.ds-message')) {
      const answers = el.querySelectorAll('.ds-markdown')
      if (!answers.length) {
        askedCount++
        // Short messages can lack the collapsible wrapper. Read only the question
        // text elements, so attachment names and button labels are not counted.
        const question = el.querySelector('.ds-collapsible-text')
          ?? el.querySelector('.fbb737a4')
        wordCount += countWords(question?.textContent)
      }
    }
    if (askedCount > 0) {
      conversationStats = strings?.conversationStats
        ?.replace('{0}', `${askedCount}`)
        .replace('{1}', `${wordCount}`)
    }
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
  else if (document.querySelector('div._4f9bf79.d7dc56a8:not(._43c05b5)')) {
    presenceState = strings?.aiTalking ?? ''
    smallImageKey = ActivityAssets.Talking
    smallImageText = strings?.aiTalking ?? ''
  }
  // Checking if the user is currently typing a question
  else if (document.querySelector('textarea')?.value.trim()) {
    presenceState = strings?.askingQuestion ?? ''
    smallImageKey = Assets.Writing
    smallImageText = strings?.askingQuestion ?? ''
  }
  else if (pathname.includes('/a/chat/s')) {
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
