import { ActivityType } from 'premid'

const presence = new Presence({
  // ID do aplicativo "GachaDex" criado no portal de desenvolvedor do Discord
  clientId: '1580402456460927089',
})

enum ActivityAssets {
  Logo = 'https://gachadex.maxdeev.workers.dev/assets/premid/logo.png',
}

const inicio = Math.floor(Date.now() / 1000)

// O que o jogador está fazendo, lido só da página aberta. Sem textos para ninguém: só details e state.
function lerTela(mostrarCarta: boolean): { details: string, state?: string } {
  const el = (id: string) => document.getElementById(id)
  const visivel = (id: string) => {
    const e = el(id)
    return !!e && !e.classList.contains('hidden') && !e.hidden
  }
  const texto = (id: string) => el(id)?.textContent?.replace(/\s+/g, ' ').trim() || ''

  // Arena (página arena.html)
  if (location.pathname.includes('arena')) {
    if (!visivel('hud'))
      return { details: 'Na Arena', state: 'Escolhendo o herói' }
    if (visivel('chefe') && texto('chefeNome'))
      return { details: 'Na Arena', state: `Enfrentando: ${texto('chefeNome')}` }
    return { details: 'Na Arena', state: `Nível ${texto('nivel') || '1'} · ${texto('kills') || '0 derrotados'}` }
  }

  // Abrindo pacote: fica por cima de qualquer tela
  const palco = el('stage')
  if (palco && !palco.classList.contains('hidden')) {
    if (palco.classList.contains('pack-summary')) {
      const melhor = palco.querySelector('.best-pull')
      const nome = melhor?.querySelector('.nm')?.textContent?.trim()
      const r = melhor?.className.match(/\br([0-4n])\b/)?.[1]
      const raridade = r
        ? ({
            0: 'Comum',
            1: 'Rara',
            2: 'Épica',
            3: 'Lendária',
            4: 'Mítica',
            n: 'Natal',
          } as Record<string, string>)[r]
        : ''
      if (mostrarCarta && nome && raridade)
        return { details: 'Abriu um pacote', state: `Melhor carta: ${nome} (${raridade})` }
      return { details: 'Abriu um pacote' }
    }
    if (palco.classList.contains('revealing'))
      return { details: 'Abrindo um pacote', state: texto('packProgress') || 'Virando as cartas' }
    return { details: 'Abrindo um pacote', state: 'Rasgando o lacre' }
  }

  const login = el('login')
  if (document.body.classList.contains('loggedout') && login && getComputedStyle(login).display !== 'none')
    return { details: 'Na tela de entrada' }

  if (visivel('col'))
    return { details: 'Vendo a coleção', state: texto('menuCollectionCount') || undefined }
  if (visivel('tower')) {
    const andar = texto('twFloor')
    return {
      details: 'Na Torre',
      state: andar
        ? `Andar ${andar}`
        : undefined,
    }
  }
  if (visivel('idle'))
    return { details: 'Na Fábrica' }
  if (visivel('mini'))
    return { details: 'Escolhendo um minigame' }
  if (visivel('market'))
    return { details: 'No Salão de Trocas' }
  if (visivel('shop'))
    return { details: 'Na loja' }
  if (visivel('rank'))
    return { details: 'Vendo o ranking' }
  if (visivel('prof'))
    return { details: 'No perfil' }
  return { details: 'No menu', state: texto('menuCollectionCount') || undefined }
}

presence.on('UpdateData', async () => {
  const mostrarCarta = await presence.getSetting<boolean>('mostrarCarta')
  const tela = lerTela(mostrarCarta)
  const presenceData: PresenceData = {
    type: ActivityType.Playing,
    largeImageKey: ActivityAssets.Logo,
    details: tela.details,
    startTimestamp: inicio,
  }
  if (tela.state)
    presenceData.state = tela.state
  presence.setActivity(presenceData)
})
