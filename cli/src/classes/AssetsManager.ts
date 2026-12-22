import type { ActivityMetadata } from './ActivityCompiler.js'
import { createWriteStream, openAsBlob } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { extname, join, resolve } from 'node:path'
import process from 'node:process'
import { pipeline } from 'node:stream/promises'
import * as core from '@actions/core'
import { globby } from 'globby'
import got from 'got'
import { inc } from 'semver'
import sharp from 'sharp'
import { getFolderLetter } from '../util/getFolderLetter.js'
import { getJsonPosition } from '../util/getJsonPosition.js'
import { error, exit } from '../util/log.js'
import { sanitazeFolderName } from '../util/sanitazeFolderName.js'
import { addSarifLog, SarifRuleId } from '../util/sarif.js'

export enum AssetType {
  Logo = 'logo',
  Thumbnail = 'thumbnail',
  ActivityAsset = 'ActivityAsset',
}

export enum MimeType {
  PNG = 'image/png',
  JPG = 'image/jpg',
  JPEG = 'image/jpeg',
  GIF = 'image/gif',
  WEBP = 'image/webp',
}
export const IMAGE_EXTENSIONS = [
  { extension: 'png', mimeType: MimeType.PNG },
  { extension: 'jpg', mimeType: MimeType.JPG },
  { extension: 'jpeg', mimeType: MimeType.JPEG },
  { extension: 'gif', mimeType: MimeType.GIF },
  { extension: 'webp', mimeType: MimeType.WEBP },
]

export interface Asset {
  type: AssetType
  url: string
  location: {
    filePath: string
    line: number
    column: number
  }
}

export interface FullAsset extends Asset {
  dimensions: {
    width: number
    height: number
  }
  mimeType: MimeType
}

export interface CdnActivityAsset {
  type: AssetType.ActivityAsset
  url: string
  mimeType: MimeType
  index: number
}

export type CdnAsset = {
  type: Exclude<AssetType, AssetType.ActivityAsset>
  url: string
  mimeType: MimeType
} | CdnActivityAsset

interface AssetTransfer {
  source: string
  target: string
  method: 'POST' | 'PUT'
}

interface StaticAssetTransfer extends AssetTransfer {
  type: AssetType.Logo | AssetType.Thumbnail
}

export interface ClientId {
  clientId: string
  location: {
    filePath: string
    line: number
    column: number
  }
}

const CDN_BASE_URL = 'https://cdn.rcd.gg'

export class AssetsManager {
  constructor(
    public readonly cwd: string,
    public readonly activity: ActivityMetadata,
    public readonly versionized: boolean,
  ) { }

  private readonly imageCache = new Map<string, { width: number, height: number, mimeType: string }>()

  get baseUrl() {
    const service = this.encodeURIComponentAndQuotes(sanitazeFolderName(this.activity.service))
    const folderLetter = encodeURIComponent(getFolderLetter(this.activity.service))
    const version = this.versionized
      ? `/v${this.activity.apiVersion}`
      : ''
    return `${CDN_BASE_URL}/PreMiD/websites/${folderLetter}/${service}${version}/assets`
  }

  private encodeURIComponentAndQuotes(str: string) {
    return encodeURIComponent(str)
      .replace(/'/g, '%27')
      .replace(/"/g, '%22')
      .replace(/`/g, '%60')
  }

  private async validateImageDimensions(dimensionAndType: { width: number, height: number }, asset: Asset, kill: boolean): Promise<boolean> {
    //* Thumbnail is allowed to have any size
    if (asset.type !== AssetType.Thumbnail && (dimensionAndType.width !== 512 || dimensionAndType.height !== 512)) {
      const message = `Image URL dimensions must be exactly 512x512 pixels, got ${dimensionAndType.width}x${dimensionAndType.height} for URL: ${asset.url}`
      return this.handleValidationError(message, asset, kill, SarifRuleId.imageSizeCheck)
    }
    return true
  }

  private async validateImageMimeType(dimensionAndType: { mimeType: string }, asset: Asset, kill: boolean): Promise<boolean> {
    if (!IMAGE_EXTENSIONS.some(ext => dimensionAndType.mimeType === ext.extension)) {
      const message = `Image URL has an invalid MIME type (allowed: ${IMAGE_EXTENSIONS.map(ext => ext.extension).join(', ')}), got ${dimensionAndType.mimeType} for URL: ${asset.url}`
      return this.handleValidationError(message, asset, kill, SarifRuleId.imageMimeTypeCheck)
    }
    return true
  }

  private handleValidationError(message: string, asset: Asset | ClientId, kill: boolean, ruleId: SarifRuleId): boolean {
    if (kill) {
      exit(message)
    }

    error(message)
    addSarifLog({
      path: asset.location.filePath,
      message,
      ruleId,
      position: {
        line: asset.location.line,
        column: asset.location.column,
      },
    })
    return false
  }

  async validateImage({ asset, kill }: {
    asset: Asset
    kill: boolean
  }) {
    let dimensionAndType = this.imageCache.get(asset.url)

    if (!dimensionAndType) {
      try {
        const response = await got.get(asset.url.replaceAll(/\\/g, '')).buffer()
        const metadata = await sharp(response).metadata()
        if (!metadata.width || !metadata.height || !metadata.format) {
          throw new Error('Could not get image metadata')
        }
        dimensionAndType = { width: metadata.width, height: metadata.height, mimeType: metadata.format }
        this.imageCache.set(asset.url, dimensionAndType)
      }
      catch (err: unknown) {
        const message = `Failed to validate image URL (${asset.url}): ${err instanceof Error
          ? err.message
          : String(err)}`
        return this.handleValidationError(message, asset, kill, SarifRuleId.imageSizeCheck)
      }
    }

    const dimensionsValid = await this.validateImageDimensions(dimensionAndType, asset, kill)
    if (!dimensionsValid)
      return false

    return this.validateImageMimeType(dimensionAndType, asset, kill)
  }

  async validateClientId({ clientId, kill }: {
    clientId: ClientId
    kill: boolean
  }): Promise<boolean> {
    const clientFound = await got.head(`https://discord.com/api/v9/applications/${clientId.clientId}/rpc`).then(response => response.ok).catch(() => false)
    if (clientFound) {
      return true
    }
    else {
      const message = `There is no Discord Application with the ID ${clientId.clientId}`
      return this.handleValidationError(message, clientId, kill, SarifRuleId.clientIdCheck)
    }
  }

  async getClientIds(): Promise<ClientId[]> {
    //* Check for clientIds in the typescript files
    const tsFiles = await globby('**/*.ts', { cwd: this.cwd, absolute: true })
    const clientIds: ClientId[] = []

    for (const file of tsFiles) {
      const content = await readFile(file, 'utf-8')
      const regex = /clientId: ['"](\d+)['"]/g
      const matches = content.matchAll(regex)
      for (const match of matches) {
        const clientId = match[1]
        const line = content.substring(0, match.index).split('\n').length
        const column = match.index - content.lastIndexOf('\n', match.index) - 1
        clientIds.push({
          clientId,
          location: {
            filePath: file,
            line,
            column,
          },
        })
      }

      //* Activities can also reference clientIds through enum members, e.g.
      //* enum PresenceClients { Reddit = '609…' } with clientId: PresenceClients.Reddit.
      //* Every member of a referenced enum is a clientId the activity can use.
      const referencedEnums = new Set<string>()
      for (const reference of content.matchAll(/clientId:\s*(\w+)\.\w+/g)) {
        referencedEnums.add(reference[1])
      }

      for (const enumName of referencedEnums) {
        const enumDeclaration = content.match(new RegExp(`enum\\s+${enumName}\\s*\\{[^}]*\\}`))
        if (!enumDeclaration) {
          continue
        }

        for (const member of enumDeclaration[0].matchAll(/['"](\d+)['"]/g)) {
          const index = (enumDeclaration.index ?? 0) + member.index + 1
          const line = content.substring(0, index).split('\n').length
          const column = index - content.lastIndexOf('\n', index) - 1
          clientIds.push({
            clientId: member[1],
            location: {
              filePath: file,
              line,
              column,
            },
          })
        }
      }
    }
    return clientIds.filter(
      (clientId, index) => clientIds.findIndex(other => other.clientId === clientId.clientId) === index,
    )
  }

  async getAssets(): Promise<Asset[]> {
    const logo: Asset = {
      type: AssetType.Logo,
      url: this.activity.logo,
      location: {
        filePath: resolve(this.cwd, 'metadata.json'),
        ...await getJsonPosition(resolve(this.cwd, 'metadata.json'), 'logo'),
      },
    }
    const thumbnail: Asset = {
      type: AssetType.Thumbnail,
      url: this.activity.thumbnail,
      location: {
        filePath: resolve(this.cwd, 'metadata.json'),
        ...await getJsonPosition(resolve(this.cwd, 'metadata.json'), 'thumbnail'),
      },
    }

    const assets: Asset[] = [logo, thumbnail]

    //* Check image URLs in TypeScript files
    const tsFiles = await globby('**/*.ts', { cwd: this.cwd, absolute: true })

    for (const file of tsFiles) {
      const content = await readFile(file, 'utf-8')
      const imageUrlRegex = /(?<=["'`])(https?:\/\/.*?\.(?:png|jpg|jpeg|gif|webp)(?:\?[^'"`]+)?)(?=["'`])/g
      const matches = content.matchAll(imageUrlRegex)

      for (const match of matches) {
        //* If the url contains a template literal, skip it
        if (match[1].includes('${'))
          continue

        //* Skip URLs that are concatenated with strings (e.g., "https://" + "example.com/image.png")
        if (/(?<=\+ )["'`].*?["'`]/.test(match[1]))
          continue

        //* Skip URLs that are followed by string methods (e.g., "https://example.com/image.png").toLowerCase())
        if (/(?<!\\)["'`]\)?\./.test(match[1])) {
          continue
        }

        const url = match[1]
        const line = content.substring(0, match.index).split('\n').length
        const column = match.index - content.lastIndexOf('\n', match.index) - 1

        assets.push({
          type: AssetType.ActivityAsset,
          url,
          location: {
            filePath: file,
            line,
            column,
          },
        })
      }
    }

    return assets
  }

  async getCdnAssets(): Promise<CdnAsset[]> {
    const assets: CdnAsset[] = []

    const [logo, thumbnail] = await Promise.all([
      this.doesExistAnyExtension(`${this.baseUrl}/logo`),
      this.doesExistAnyExtension(`${this.baseUrl}/thumbnail`),
    ])

    if (logo.success) {
      assets.push({
        type: AssetType.Logo,
        url: logo.url,
        mimeType: logo.mimeType,
      })
    }

    if (thumbnail.success) {
      assets.push({
        type: AssetType.Thumbnail,
        url: thumbnail.url,
        mimeType: thumbnail.mimeType,
      })
    }

    let index = 0
    while (true) {
      const asset = await this.doesExistAnyExtension(`${this.baseUrl}/${index}`)
      if (asset.success) {
        assets.push({
          type: AssetType.ActivityAsset,
          url: asset.url,
          mimeType: asset.mimeType,
          index,
        })
        index++
      }
      else {
        break
      }
    }

    return assets
  }

  private async doesAssetExist(url: string): Promise<boolean> {
    return await got.head(url).then(response => response.ok).catch(() => false)
  }

  private async doesExistAnyExtension(url: string): Promise<{
    success: true
    mimeType: MimeType
    url: string
  } | {
    success: false
  }> {
    for (const { extension, mimeType } of IMAGE_EXTENSIONS) {
      const urlWithExtension = `${url}.${extension}`
      if (await this.doesAssetExist(urlWithExtension)) {
        return {
          success: true,
          mimeType,
          url: urlWithExtension,
        }
      }
    }

    return {
      success: false,
    }
  }

  private getExtensionFromUrl(url: string): string {
    return extname(new URL(url).pathname)
  }

  private getMimeTypeFromExtension(extension: string): MimeType {
    const mimeType = IMAGE_EXTENSIONS.find(ext => ext.extension === extension)?.mimeType
    if (!mimeType) {
      throw new Error(`Invalid extension: ${extension}`)
    }

    return mimeType
  }

  private findMissing(numbers: number[]) {
    numbers.push(-1) // ? Make sure there is at least one number in the array
    const max = Math.max(...numbers)
    const min = Math.min(...numbers)
    const missing = []

    for (let i = min; i <= max; i++) {
      if (!numbers.includes(i))
        missing.push(i)
    }

    return missing
  }

  //* Handles updates for logo and thumbnail assets
  private async handleStaticAssetUpdate(
    assetType: AssetType.Logo | AssetType.Thumbnail,
    asset: Asset | undefined,
    cdnAsset: CdnAsset | undefined,
    staticUploads: StaticAssetTransfer[],
    toBeDeleted: Set<string>,
  ) {
    if (asset) {
      const extension = this.getExtensionFromUrl(asset.url)
      const mimeType = this.getMimeTypeFromExtension(extension.slice(1))
      const newAsset = `${this.baseUrl}/${assetType}${extension}`

      if (!cdnAsset) {
        staticUploads.push({
          type: assetType,
          source: asset.url,
          target: newAsset,
          method: 'POST',
        })
      }
      else if (asset.url !== cdnAsset.url) {
        const method = mimeType === cdnAsset.mimeType
          ? 'PUT'
          : 'POST'
        if (method !== 'PUT') {
          toBeDeleted.add(cdnAsset.url)
        }
        staticUploads.push({
          type: assetType,
          source: asset.url,
          target: newAsset,
          method,
        })
      }
    }
    else if (cdnAsset) {
      toBeDeleted.add(cdnAsset.url)
    }
  }

  private async handleActivityAssetsUpdate(
    activityAssets: Asset[],
    cdnActivityAssets: CdnActivityAsset[],
    staticAssetUrls: Set<string>,
    activityUploads: AssetTransfer[],
    toBeDeleted: Set<string>,
    toBeMoved: AssetTransfer[],
  ) {
    const cdnAssetsInUse = new Map<number, string>()
    const usedIndexes = new Set<number>()

    for (const { index, url } of cdnActivityAssets) {
      if (activityAssets.some(asset => asset.url === url)) {
        cdnAssetsInUse.set(index, url)
        usedIndexes.add(index)
      }
      else {
        toBeDeleted.add(url)
      }
    }

    const newAssets = new Set<string>()
    for (const { url } of activityAssets) {
      //* The logo and thumbnail are already uploaded under their own name
      if (staticAssetUrls.has(url))
        continue
      if (new URL(url).origin !== CDN_BASE_URL) {
        newAssets.add(url)
      }
    }

    let index = 0
    for (const asset of newAssets) {
      while (usedIndexes.has(index)) index++
      const newAsset = `${this.baseUrl}/${index}${this.getExtensionFromUrl(asset)}`
      activityUploads.push({
        source: asset,
        target: newAsset,
        method: 'POST',
      })
      usedIndexes.add(index)
      index++
    }

    const missingIndexes = this.findMissing([...usedIndexes])
    if (missingIndexes.length) {
      const cdnAssetsInUseArray = [...cdnAssetsInUse].sort(([a], [b]) => a - b)
      for (const index of missingIndexes) {
        const last = cdnAssetsInUseArray.pop()
        if (!last)
          break
        const [lastIndex, asset] = last
        //* Only move assets down, everything below this index is already contiguous
        if (lastIndex < index)
          break
        const newAsset = `${this.baseUrl}/${index}${this.getExtensionFromUrl(asset)}`
        toBeMoved.push({
          source: asset,
          target: newAsset,
          method: 'POST',
        })
      }
    }
  }

  private isActivityAsset(asset: CdnAsset): asset is CdnActivityAsset {
    return asset.type === AssetType.ActivityAsset
  }

  async updateCdnAssets(): Promise<number> {
    const staticUploads: StaticAssetTransfer[] = []
    const activityUploads: AssetTransfer[] = []
    const toBeDeleted = new Set<string>()
    const toBeMoved: AssetTransfer[] = []

    const assets = await this.getAssets()
    const cdnAssets = await this.getCdnAssets()

    const logo = assets.find(asset => asset.type === AssetType.Logo)
    const logoCdn = cdnAssets.find(asset => asset.type === AssetType.Logo)
    const thumbnail = assets.find(asset => asset.type === AssetType.Thumbnail)
    const thumbnailCdn = cdnAssets.find(asset => asset.type === AssetType.Thumbnail)

    await this.handleStaticAssetUpdate(AssetType.Logo, logo, logoCdn, staticUploads, toBeDeleted)
    await this.handleStaticAssetUpdate(AssetType.Thumbnail, thumbnail, thumbnailCdn, staticUploads, toBeDeleted)

    const activityAssets = assets.filter(asset => asset.type === AssetType.ActivityAsset)
    const cdnActivityAssets = cdnAssets.filter(this.isActivityAsset)

    const staticAssetUrls = new Set([logo, thumbnail].flatMap(asset => asset
      ? [asset.url]
      : []))

    await this.handleActivityAssetsUpdate(activityAssets, cdnActivityAssets, staticAssetUrls, activityUploads, toBeDeleted, toBeMoved)

    let replacedAny = false

    //* The logo and thumbnail can use an asset that is about to be deleted or moved, so copy them first
    if (staticUploads.length) {
      await this.uploadAssets(staticUploads)

      replacedAny = await this.replaceStaticAssetsInMetadata(staticUploads)
    }

    if (toBeDeleted.size) {
      await this.deleteAssets(toBeDeleted)
    }

    if (toBeMoved.length) {
      await this.uploadAssets(toBeMoved)
      await this.deleteAssets(toBeMoved.map(({ source }) => source))

      const replaced = await this.replaceInFiles(toBeMoved)
      replacedAny ||= replaced
    }

    if (activityUploads.length) {
      await this.uploadAssets(activityUploads)
    }

    const toBeUploaded = [
      ...staticUploads,
      ...activityUploads,
    ]
    if (toBeUploaded.length) {
      //* Assets that are already on the CDN are only copied for the logo and thumbnail,
      //* so other references to them must not be rewritten.
      const replaced = await this.replaceInFiles(
        toBeUploaded.filter(({ source }) => !source.startsWith(`${this.baseUrl}/`)),
      )
      replacedAny ||= replaced
    }

    if (replacedAny) {
      const metadata: ActivityMetadata = JSON.parse(await readFile(resolve(this.cwd, 'metadata.json'), 'utf-8'))

      metadata.version = inc(metadata.version, 'patch') ?? metadata.version
      await writeFile(resolve(this.cwd, 'metadata.json'), JSON.stringify(metadata, null, 2), 'utf-8')
    }

    //* Return the number of assets updated
    return toBeUploaded.length + toBeMoved.length + toBeDeleted.size
  }

  private async deleteAssets(urls: string[] | Set<string>) {
    for (const url of urls) {
      core.info(`Deleting ${url}`)
    }
    await Promise.all(
      Array.from(urls).map(url => got.delete(url, {
        headers: {
          Authorization: process.env.CDN_TOKEN,
        },
      }).catch(() => { })),
    )
  }

  private async uploadAssets(transfers: AssetTransfer[]) {
    //* Process uploads in batches of 50 to reduce the risk of rate limiting
    const batchSize = 50

    for (let i = 0; i < transfers.length; i += batchSize) {
      const batch = transfers.slice(i, i + batchSize)

      //* Finish all downloads first, as an upload can overwrite the source of another asset
      const downloads = await Promise.all(
        batch.map(async ({ source: url, target: newUrl, method }) => {
          const tempFileName = `premid-assetmanager-${Math.random().toString(36).substring(2, 15)}${this.getExtensionFromUrl(url)}`
          const tempFile = join(tmpdir(), tempFileName)

          core.info(`Uploading ${url} to ${newUrl}, method: ${method}`)

          await pipeline(got.stream(url, {
            retry: {
              limit: 3,
            },
            timeout: {
              connect: 60000,
            },
          }), createWriteStream(tempFile))

          return {
            url,
            newUrl,
            method,
            tempFile,
            tempFileName,
          }
        }),
      )

      await Promise.all(
        downloads.map(async ({ url, newUrl, method, tempFile, tempFileName }) => {
          const data = await openAsBlob(tempFile, {
            type: this.getMimeTypeFromExtension(this.getExtensionFromUrl(url).slice(1)),
          })
          const form = new FormData()
          form.append('file', data, tempFileName)

          await got(newUrl, {
            method,
            headers: {
              Authorization: process.env.CDN_TOKEN,
            },
            body: form,
            retry: {
              limit: 3,
            },
            timeout: {
              connect: 60000,
              request: 120000, //* 2 minutes for the entire request
            },
          })
        }),
      )

      if (i + batchSize < transfers.length) {
        core.debug(`Uploaded ${batch.length} assets, waiting 5 seconds...`)

        //* Wait 5 seconds after each batch to reduce the risk of rate limiting
        await new Promise(resolve => setTimeout(resolve, 5000))
      }
    }
  }

  //* The logo and thumbnail can share the same URL, so only their own metadata field may be replaced
  private async replaceStaticAssetsInMetadata(transfers: StaticAssetTransfer[]) {
    if (!transfers.length)
      return false

    const metadataPath = resolve(this.cwd, 'metadata.json')
    const original = await readFile(metadataPath, 'utf-8')
    let metadata = original
    for (const { type, source, target } of transfers) {
      metadata = metadata.replace(
        new RegExp(`("${type}"\\s*:\\s*)"([^"]*)"`),
        (match, key: string, value: string) => value === source
          ? `${key}"${target}"`
          : match,
      )
    }

    if (metadata === original)
      return false

    await writeFile(metadataPath, metadata, 'utf-8')
    return true
  }

  private async replaceInFiles(transfers: AssetTransfer[]) {
    const replacements = new Map<string, string>()
    for (const { source, target } of transfers) {
      //* Prefer the first target when multiple assets share the same URL
      if (!replacements.has(source))
        replacements.set(source, target)
    }

    let changedAny = false
    for (const file of await globby('**/*.ts', { cwd: this.cwd, absolute: true })) {
      let content = await readFile(file, 'utf-8')
      let changed = false
      for (const [oldUrl, newUrl] of replacements) {
        if (!content.includes(oldUrl))
          continue
        content = content.replaceAll(oldUrl, newUrl)
        changed = true
        changedAny = true
      }

      if (changed)
        await writeFile(file, content, 'utf-8')
    }

    let metadata = await readFile(resolve(this.cwd, 'metadata.json'), 'utf-8')
    let changed = false
    for (const [oldUrl, newUrl] of replacements) {
      if (!metadata.includes(oldUrl))
        continue
      metadata = metadata.replaceAll(oldUrl, newUrl)
      changed = true
      changedAny = true
    }

    if (changed)
      await writeFile(resolve(this.cwd, 'metadata.json'), metadata, 'utf-8')

    return changedAny
  }

  async deleteCdnAssets(): Promise<number> {
    const cdnAssets = await this.getCdnAssets()
    await this.deleteAssets(cdnAssets.map(asset => asset.url))
    return cdnAssets.length
  }
}
