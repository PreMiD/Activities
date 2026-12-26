import { Assets } from 'premid'

const presence = new Presence({
  clientId: '1450225438709387477',
})
const browsingTimestamp = Math.floor(Date.now() / 1000)

function countWords(text: string | null | undefined): number {
  const trimmed = text?.trim()
  return trimmed
    ? Array.from(
      new Intl.Segmenter(undefined, { granularity: 'word' }).segment(trimmed),
    ).filter(segment => segment.isWordLike).length
    : 0
}

enum ActivityAssets {
  Talking = 'https://cdn.rcd.gg/PreMiD/websites/M/Microsoft%20Copilot/assets/0.png',
  Logo = 'https://cdn.rcd.gg/PreMiD/websites/M/Microsoft%20Copilot/assets/logo.png',
}

presence.on('UpdateData', async () => {
  const { pathname } = document.location
  const showTitle = await presence.getSetting<boolean>('showTitle')
  const presenceData: PresenceData = {
    largeImageKey: ActivityAssets.Logo,
    startTimestamp: browsingTimestamp,
  }

  const strings = await presence.getStrings({
    aiResponding: 'microsoftcopilot.aiResponding',
    search: 'general.search',
    startNewConversation: 'microsoftcopilot.startNewConversation',
    conversationStats: 'microsoftcopilot.conversationStats',
    talkingWithAI: 'microsoftcopilot.talkingWithAI',
    thinkingOfPrompt: 'microsoftcopilot.thinkingOfPrompt',
    viewPublicImagesGenerated: 'microsoftcopilot.viewPublicImagesGenerated',
    prompt: 'microsoftcopilot.prompt',
    unknown: 'microsoftcopilot.unknown',
    listeningDayNews: 'microsoftcopilot.listeningDayNews',
    writingPage: 'microsoftcopilot.writingPage',
    viewTheirLibrary: 'microsoftcopilot.viewTheirLibrary',
    viewAGeneratedImage: 'microsoftcopilot.viewAGeneratedImage',
    viewResearchReport: 'microsoftcopilot.viewResearchReport',
    readingArticle: 'general.readingArticle',
    watchingVideoArticle: 'microsoftcopilot.watchingVideoArticle',
    discoverNews: 'microsoftcopilot.discoverNews',
    discoverExperimentalFeatures: 'microsoftcopilot.discoverExperimentalFeatures',
    generateAudioExpression: 'microsoftcopilot.generateAudioExpression',
    viewPublic3DGenerations: 'microsoftcopilot.viewPublic3DGenerations',
    viewTheir3DGenerations: 'microsoftcopilot.viewTheir3DGenerations',
    playingWithAiGeneration: 'microsoftcopilot.playingWithAiGeneration',
    viewingNotebooks: 'microsoftcopilot.viewingNotebooks',
    viewingProjects: 'microsoftcopilot.viewingProjects',
    shopping: 'microsoftcopilot.shopping',
    learning: 'microsoftcopilot.learning',
  })

  // Seen on the live site (2026-12-17): the stop button is a type="button" labelled "生成を停止",
  // and the input is a span.fai-EditorInput__input without id or data-testid
  const isTalking = document.querySelector(
    'button[aria-label^="生成を停止"], button[aria-label^="Stop"]',
  )
  // The editor can hold invisible characters, so ignore zero-width ones and whitespace
  const isTyping = document.querySelector(
    '.fai-EditorInput__input',
  )?.textContent?.replace(/[\u200B-\u200D\s]/g, '')

  // Count only the user's own words, as the ChatGPT and DeepSeek activities do
  const userMessages = document.querySelectorAll('[data-testid="chatQuestion"]')
  const wordCount = Array.from(userMessages).reduce(
    (count, message) => count
      + countWords(
        message.querySelector('[id^="user-message-"]:not([id$="-title"])')?.textContent,
      ),
    0,
  )

  if (pathname.split('/')[1] === 'chat' && (userMessages.length || isTalking || isTyping)) {
    const activeConversation = document.querySelector(
      'a[href^="/chat/conversation/"][aria-current="page"]',
    )
    if (showTitle && activeConversation) {
      presenceData.details = activeConversation.textContent
    }
    else {
      presenceData.details = strings.talkingWithAI
    }

    if (isTalking) {
      presenceData.state = strings.aiResponding
      presenceData.smallImageKey = ActivityAssets.Talking
      presenceData.smallImageText = strings.aiResponding
    }
    else if (isTyping) {
      presenceData.state = strings.thinkingOfPrompt
      presenceData.smallImageKey = Assets.Writing
      presenceData.smallImageText = strings.thinkingOfPrompt
    }
    else {
      presenceData.state = strings.conversationStats
        .replace('{0}', `${userMessages.length}`)
        .replace('{1}', `${wordCount}`)
    }
  }
  else if (pathname.split('/')[1] === 'search') {
    presenceData.details = strings.search
    presenceData.smallImageKey = Assets.Search
    presenceData.smallImageText = strings.search
  }
  else if (pathname.split('/')[1] === 'pages') {
    const pageTitle = document.querySelector('h1[role="button"]')
    const pageTitleInput = document.querySelector<HTMLInputElement>('input[type="text"]')
    presenceData.details = strings.writingPage
    if (showTitle)
      presenceData.state = pageTitle?.textContent?.trim() || pageTitleInput?.value?.trim() || strings.unknown
  }
  else if (pathname.split('/')[1] === 'research') {
    presenceData.details = strings.viewResearchReport
    if (showTitle)
      presenceData.state = document.querySelector('.text-base')?.nextElementSibling?.textContent?.trim() ?? strings.unknown
  }
  else if (pathname.split('/')[1] === 'discover') {
    if (pathname.split('/')[2] === 'news-article') {
      presenceData.details = strings.readingArticle
      if (showTitle)
        presenceData.state = document.querySelector('.content-title')?.textContent?.trim() ?? strings.unknown
    }
    else if (pathname.split('/')[2] === 'news-video') {
      presenceData.details = strings.watchingVideoArticle
    }
    else if (pathname.split('/')[2] === 'news-gem') {
      presenceData.details = strings.readingArticle
      if (showTitle)
        presenceData.state = document.querySelector('.gem-header-title')?.textContent?.trim() ?? strings.unknown
    }
    else {
      presenceData.details = strings.discoverNews
    }
  }
  else if (pathname.split('/')[1] === 'imagine') {
    presenceData.details = strings.viewPublicImagesGenerated
    if (showTitle && pathname.split('/')[2]) {
      presenceData.state = strings.prompt.replace('{0}', document.querySelector('button.text-start')?.textContent?.trim() ?? strings.unknown)
    }
  }
  else if (pathname.split('/')[1] === 'library') {
    const imageOpened = document.querySelector('img[referrerpolicy="no-referrer"]')
    presenceData.details = strings.viewTheirLibrary
    if (imageOpened) {
      presenceData.details = strings.viewAGeneratedImage
    }
  }
  else if (pathname.split('/')[1] === 'projects') {
    presenceData.details = document.querySelector('[data-testid="notebook-directory-sort-slot"]')
      ? strings.viewingNotebooks
      : strings.viewingProjects
  }
  else if (pathname.split('/')[1] === 'shopping') {
    presenceData.details = strings.shopping
  }
  else if (pathname.split('/')[1] === 'learn') {
    presenceData.details = strings.learning
  }
  else if (pathname.split('/')[1] === 'labs') {
    if (pathname.split('/')[4] === 'my-creations') {
      presenceData.details = strings.viewTheir3DGenerations
    }
    else if (pathname.split('/')[3] === '3d-generations') {
      presenceData.details = strings.viewPublic3DGenerations
    }
    else if (pathname.split('/')[2] === 'experiments') {
      presenceData.details = strings.discoverExperimentalFeatures
      if (showTitle)
        presenceData.state = document.querySelector('main header')?.textContent?.trim() ?? strings.unknown
    }
    else if (pathname.split('/')[2] === 'audio-expression') {
      presenceData.details = strings.generateAudioExpression
    }
    else {
      presenceData.details = strings.discoverExperimentalFeatures
    }
  }
  else if (pathname.split('/')[1] === 'daily') {
    const chapters = document.querySelectorAll<HTMLDivElement>('[data-testid^="daily-briefing-chapter"]')
    const activeChapter = Array.from(chapters).find(el => el.style.opacity === '1')
    const newsTitle = activeChapter?.querySelector('h1[data-testid="chapter-title"]')
    presenceData.details = strings.listeningDayNews
    if (showTitle)
      presenceData.state = newsTitle?.textContent?.trim() ?? strings.unknown
  }
  else if (pathname.split('/')[1] === 'gaming') {
    presenceData.details = strings.playingWithAiGeneration
  }
  else {
    presenceData.details = strings.startNewConversation
    presenceData.state = strings.thinkingOfPrompt
  }

  presence.setActivity(presenceData)
})
