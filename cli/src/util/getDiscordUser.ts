import type { User } from 'discord-rpc'
import { Client } from 'discord-rpc'

export async function getDiscordUser(): Promise<User | undefined> {
  try {
    const client = new Client({ transport: 'ipc' })

    await client.login({ clientId: '503557087041683458' })

    const { user } = client

    await client.destroy()

    return user
  }
  catch {
    return undefined
  }
}
