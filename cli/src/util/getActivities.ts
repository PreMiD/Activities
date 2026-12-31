import type { ActivityMetadata } from '../classes/ActivityCompiler.js'
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import process from 'node:process'
import { context } from '@actions/github'
import gitDiffParser from 'gitdiff-parser'
import { globby } from 'globby'
import isCI from 'is-ci'
import multimatch from 'multimatch'
import { exit, info } from './log.js'

export interface ActivityMetadataAndFolder {
  metadata: ActivityMetadata
  folder: string
  versionized: boolean
}

async function readMetadata(file: string): Promise<ActivityMetadata> {
  const content = await readFile(file, 'utf-8')
  try {
    return JSON.parse(content)
  }
  catch (error) {
    throw new Error(`${file}: ${(error as Error).message}`)
  }
}

export async function getActivities(): Promise<ActivityMetadataAndFolder[]> {
  return (await Promise.all(
    (
      await globby([`websites/*/*/metadata.json`, `websites/*/*/v*/metadata.json`], {
        absolute: true,
      })
    ).map(async (file): Promise<ActivityMetadataAndFolder> => ({
      metadata: await readMetadata(file),
      folder: dirname(file),
      versionized: multimatch(dirname(file), '**/websites/*/*/v*').length > 0,
    })),
  )).sort(({ metadata: a }, { metadata: b }) => {
    if (a.service !== b.service)
      return a.service.localeCompare(b.service)
    return a.apiVersion - b.apiVersion
  })
}

let cache: {
  changed: ActivityMetadataAndFolder[]
  deleted: ActivityMetadataAndFolder[]
} | null = null

export async function getChangedActivities(): Promise<{
  changed: ActivityMetadataAndFolder[]
  deleted: ActivityMetadataAndFolder[]
}> {
  if (cache) {
    return cache
  }

  const changedFiles = (isCI
    ? await getChangedFilesCi()
    : await getChangedFilesLocal())
    .map(file => ({
      ...file,
      path: resolve(process.cwd(), decodeUtf8Escapes(file.path)),
    }))
  const activityPaths = new Set<string>()

  const endAt = [
    '/',
    process.cwd(),
    resolve(process.cwd(), 'websites'),
  ]

  const modifiedAddedFiles = changedFiles.filter(file => !file.deleted)
  for (const file of modifiedAddedFiles) {
    let path = file.path
    while (!existsSync(resolve(path, 'metadata.json'))) {
      path = dirname(path)
      if (endAt.includes(path)) {
        break
      }
    }

    if (endAt.includes(path)) {
      continue
    }

    activityPaths.add(path)
  }

  const deletedFolders = new Set<string>()
  for (const file of changedFiles.filter(file => file.deleted)) {
    //* The activity (or version) folder the file belonged to, however deeply it was nested
    const folder = /^(.*?\/websites\/[^/]+\/[^/]+(?:\/v\d+)?)\//.exec(file.path.replaceAll('\\', '/'))?.[1]
    if (!folder) {
      continue
    }

    if (existsSync(resolve(folder, 'metadata.json'))) {
      activityPaths.add(folder)
    }
    //* The root of a versioned activity has no metadata.json of its own
    else if (!hasVersionFolder(folder)) {
      deletedFolders.add(folder)
    }
  }

  return cache = {
    changed: (
      await Promise.all(
        Array.from(activityPaths)
          .map(async (folder): Promise<ActivityMetadataAndFolder> => ({
            metadata: await readMetadata(resolve(folder, 'metadata.json')),
            folder,
            versionized: multimatch(folder, '**/websites/*/*/v*').length > 0,
          })),
      )
    ),
    deleted: Array.from(deletedFolders).map((folder) => {
      const [, service, apiVersion] = /websites\/[^/]+\/([^/]+)(?:\/v(\d+))?$/.exec(folder) || []
      const versionized = apiVersion !== undefined
      return {
        metadata: {
          service,
          apiVersion: versionized
            ? Number(apiVersion)
            : 1,
          description: {
            en: 'No description available',
          },
          logo: '',
          thumbnail: '',
          url: '',
          regExp: '',
          version: '1.0.0',
          tags: [],
        },
        folder,
        versionized,
      } satisfies ActivityMetadataAndFolder
    }),
  }
}

function hasVersionFolder(folder: string) {
  return existsSync(folder) && readdirSync(folder).some(entry => /^v\d+$/.test(entry) && existsSync(resolve(folder, entry, 'metadata.json')))
}

async function getChangedFilesCi() {
  if (!process.env.GITHUB_TOKEN) {
    exit('GITHUB_TOKEN is not set')
  }

  let base: string | undefined
  let head: string | undefined

  switch (context.eventName) {
    case 'pull_request':
    case 'pull_request_review':
      base = context.payload.pull_request?.base?.sha
      head = context.payload.pull_request?.head?.sha
      break
    case 'push':
      base = context.payload.before
      head = context.payload.after
      break
  }

  if (!base || !head) {
    exit('No base or head found')
  }

  info(`Getting changed files from ${base} to ${head}`)

  const response = await fetch(`https://github.com/${context.repo.owner}/${context.repo.repo}/compare/${base}...${head}.diff`, {
    headers: {
      Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
    },
  })

  //* An error page parses as an empty diff, which would read as "nothing changed"
  if (!response.ok) {
    exit(`Failed to fetch diff: ${response.status}`)
  }

  const files = gitDiffParser.parse(await response.text())
  return files.map(file => ({
    path: file.type === 'delete'
      ? file.oldPath
      : file.newPath,
    deleted: file.type === 'delete',
  }))
}

function git(...args: string[]) {
  return execFileSync('git', args, { encoding: 'utf-8' }).trim()
}

function refExists(ref: string) {
  try {
    git('rev-parse', '--verify', '--quiet', ref)
    return true
  }
  catch {
    return false
  }
}

async function getChangedFilesLocal() {
  //* Forks often have a stale or no local main, so prefer the remote branches
  const main = ['upstream/main', 'origin/main', 'main'].find(refExists)
  if (!main) {
    exit('Could not find upstream/main, origin/main or main to compare against')
  }

  //* Diffing against the working tree includes uncommitted changes
  const diff = git('diff', '--name-status', git('merge-base', main, 'HEAD'))
  const untracked = git('ls-files', '--others', '--exclude-standard')

  return [
    ...diff.split('\n'),
    ...untracked.split('\n').map(path => path && `A\t${path}`),
  ].filter(line => line.length > 0).map((line) => {
    const [status, ...paths] = line.split('\t')
    return {
      //* Renames list the old and the new path
      path: paths.at(-1)!,
      deleted: status === 'D',
    }
  })
}

function decodeUtf8Escapes(filePath: string) {
  filePath = filePath
    .replace(/"$/, '')
    .replace(/^"/, '')
    .replace(/^\//, '')

  const decodedPath = filePath.replace(/\\(\d{3})/g, (_, octalCode) =>
    String.fromCharCode(Number.parseInt(octalCode, 8)))

  const bytes = new Uint8Array([...decodedPath].map(char => char.charCodeAt(0)))
  const decoder = new TextDecoder('utf-8')
  return decoder.decode(bytes)
}
