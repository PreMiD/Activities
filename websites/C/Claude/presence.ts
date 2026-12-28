import { franc } from 'franc-min'
import { Assets } from 'premid'

const presence = new Presence({
  clientId: '1326893434073776181',
})
async function getStrings() {
  return presence.getStrings(
    {
      talkingWithAI: 'claude.talkingWithAI',
      aiResponding: 'claude.aiResponding',
      conversationStats: 'claude.conversationStats',
      search: 'general.search',
      startNewConversation: 'claude.startNewConversation',
      thinkingOfPrompt: 'claude.thinkingOfPrompt',
    },

  )
}
const browsingTimestamp = Math.floor(Date.now() / 1000)
let oldLang: string | null = null
let strings: Awaited<ReturnType<typeof getStrings>>

enum ActivityAssets {
  Logo = 'https://cdn.rcd.gg/PreMiD/websites/C/Claude/assets/logo.png',
  Talking = 'https://cdn.rcd.gg/PreMiD/websites/C/Claude/assets/0.png',
}

presence.on('UpdateData', async () => {
  const [lang, showTitle] = await Promise.all([
    presence.getSetting<string>('lang').catch(() => 'en'),
    presence.getSetting<boolean>('showTitle'),
  ])

  if (oldLang !== lang) {
    oldLang = lang
    strings = await getStrings()
  }

  const { pathname } = document.location
  const presenceData: PresenceData = {
    largeImageKey: ActivityAssets.Logo,
    startTimestamp: browsingTimestamp,
  }
  const userMessages = document.querySelectorAll('[data-testid="user-message"]')
  const isTalking = document.querySelector(
    '[data-testid="assistant-message"][data-is-streaming="true"]',
  )
  const isTyping = document.querySelector(
    '[data-testid="chat-input"]:not([data-doc-empty="true"])',
  )

  let wordCount = 0
  for (const element of userMessages) {
    const text = element.textContent
      ?.replace(/\n/g, ' ')
      ?.trim()
    if (!text)
      continue
    wordCount += Array.from(
      new Intl.Segmenter(franc(text), { granularity: 'word' }).segment(text),
    ).filter(segment => segment.isWordLike).length
  }

  if (document.querySelector(
    '[role="dialog"][data-command-palette][data-open] textarea[role="combobox"]',
  )) {
    presenceData.details = strings.search
    presenceData.smallImageKey = Assets.Search
    presenceData.smallImageText = strings.search
  }
  else if (pathname.split('/')[1] === 'chat') {
    // check if the document title is the default title. If so, get the chat title from the UI. Otherwise, get it from the document title
    if (document.title === 'Claude' && showTitle) {
      presenceData.details = document.querySelector(
        `a[href="/chat/${pathname.split('/')[2]}"]`,
      )?.textContent
    }
    else {
      presenceData.details = showTitle
        ? document.title.replace(' - Claude', '')?.trim()
        : strings.talkingWithAI
    }
    if (isTalking) {
      presenceData.state = strings.aiResponding
      presenceData.smallImageKey = ActivityAssets.Talking
    }
    else if (isTyping) {
      presenceData.state = strings.thinkingOfPrompt
      presenceData.smallImageKey = Assets.Writing
    }
    else {
      presenceData.state = strings.conversationStats
        .replace('{0}', `${userMessages.length}`)
        .replace('{1}', `${wordCount}`)
    }
  }
  else {
    presenceData.details = strings.startNewConversation
    presenceData.state = strings.thinkingOfPrompt
  }

  presence.setActivity(presenceData)
})
