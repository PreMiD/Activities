export const PRIVACY_MESSAGE_SOURCE = 'premid-animevietsub-privacy'

export interface PrivacyCommandMessage {
  source: typeof PRIVACY_MESSAGE_SOURCE
  type: 'request-state' | 'toggle'
}

export interface PrivacyStateMessage {
  source: typeof PRIVACY_MESSAGE_SOURCE
  type: 'state'
  privateMode: boolean
  privacyButtonShown: boolean
}

export function isPrivacyCommandMessage(value: unknown): value is PrivacyCommandMessage {
  if (!value || typeof value !== 'object')
    return false

  const message = value as Partial<PrivacyCommandMessage>
  return message.source === PRIVACY_MESSAGE_SOURCE
    && (message.type === 'request-state' || message.type === 'toggle')
}

export function isPrivacyStateMessage(value: unknown): value is PrivacyStateMessage {
  if (!value || typeof value !== 'object')
    return false

  const message = value as Partial<PrivacyStateMessage>
  return message.source === PRIVACY_MESSAGE_SOURCE
    && message.type === 'state'
    && typeof message.privateMode === 'boolean'
    && typeof message.privacyButtonShown === 'boolean'
}

export interface StoredPrivacy {
  privateMode: boolean
  basedOnSetting: boolean
}

export function parseStoredPrivacy(raw: string | null): StoredPrivacy | null {
  try {
    const parsed: unknown = JSON.parse(raw ?? 'null')
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
      return null

    const { privateMode, basedOnSetting } = parsed as Partial<StoredPrivacy>
    return typeof privateMode === 'boolean'
      && typeof basedOnSetting === 'boolean'
      ? { privateMode, basedOnSetting }
      : null
  }
  catch {
    return null
  }
}

export function resolvePrivacy(
  settingPrivacy: boolean,
  stored: StoredPrivacy | null,
): { privateMode: boolean, stored: StoredPrivacy | null } {
  if (!stored || stored.basedOnSetting !== settingPrivacy)
    return { privateMode: settingPrivacy, stored: null }
  return { privateMode: stored.privateMode, stored }
}

export function migrateLegacyOverrides(
  raw: string | null,
): StoredPrivacy | null {
  try {
    const parsed: unknown = JSON.parse(raw ?? 'null')
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
      return null

    const values = Object.values(parsed)
    if (!values.length || !values.every(value => typeof value === 'boolean'))
      return null

    return {
      privateMode: values.some(Boolean),
      basedOnSetting: false,
    }
  }
  catch {
    return null
  }
}
