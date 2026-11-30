import { ActivityType } from 'premid'
import presence, { cacheConfig, checkCacheConfig, PathnamesMap } from './util/index.js'

enum ActivityAssets {
  Logo = 'https://i.imgur.com/1xPRMIX.png',
}

presence.on('UpdateData', async () => {
  const [privateMode, showBtnTradeMe, hideTradeModeStatus, hideMe] = await Promise.all([
    presence.getSetting<boolean>('privateMode'),
    presence.getSetting<boolean>('showBtnTradeMe'),
    presence.getSetting<boolean>('hideTradeModeStatus'),
    presence.getSetting<boolean>('hideMe'),
  ])
  const tradeMode = document.querySelector('.modal .resumo-troca__lado') !== null

  checkCacheConfig(privateMode)

  const presenceData: PresenceData = {
    ...await PathnamesMap['/'].builder(PathnamesMap['/']), // Default presence data
    largeImageKey: ActivityAssets.Logo, // Assets enum key or image url
    type: ActivityType.Playing, // ActivityType enum key
    startTimestamp: cacheConfig.browsingTimestamp,
  }

  if (showBtnTradeMe && !privateMode && cacheConfig.username_trade && !hideMe) {
    presenceData.buttons = [
      {
        label: 'Trocar comigo',
        url: `https://cartinha.net/jogadores/${cacheConfig.username_trade?.slice(1)}`,
      },
    ]
  } 

  if (!privateMode) {
    let pageData = {}

    if (tradeMode && !hideTradeModeStatus) {
      pageData = await PathnamesMap.trade_modal.builder(PathnamesMap.trade_modal)
    }
    else if (cacheConfig.lastPathname.includes('/jogadores')) {
      pageData = await PathnamesMap['/jogadores'].builder(PathnamesMap['/jogadores'])
    }
    else if (cacheConfig.lastPathname && Object.hasOwn(PathnamesMap, cacheConfig.lastPathname)) {
      const pathnameData = PathnamesMap[cacheConfig.lastPathname]
      if (pathnameData)
        pageData = await pathnameData.builder(pathnameData)
    }

    Object.assign(presenceData, pageData)
  }

  if (presenceData.details) {
    presence.setActivity(presenceData)
    return
  }
  presence.clearActivity()
})
