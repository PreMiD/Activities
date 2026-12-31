import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { versionizeActivity } from './versionize.js'

vi.mock('../util/getSchema.js', () => ({
  getSchema: async () => ({
    properties: {
      apiVersion: { minimum: 1, maximum: 2 },
    },
  }),
}))
vi.mock('../util/log.js', () => ({
  exit: vi.fn(),
  success: vi.fn(),
  prefix: '',
}))

describe('versionizeActivity', () => {
  let root: string

  afterEach(async () => {
    vi.restoreAllMocks()
    await rm(root, { recursive: true, force: true })
  })

  it('moves the files into v1 and creates v2, also in a path with glob characters', async () => {
    root = await mkdtemp(join(tmpdir(), 'pmd (versionize) '))
    const activity = join(root, 'websites', 'E', 'Example')
    await mkdir(join(activity, 'util'), { recursive: true })
    await writeFile(join(activity, 'metadata.json'), '{ "apiVersion": 1 }')
    await writeFile(join(activity, 'util', 'helper.ts'), 'helper')
    vi.spyOn(process, 'cwd').mockReturnValue(root)

    await versionizeActivity('Example')

    expect(await readFile(join(activity, 'v1', 'util', 'helper.ts'), 'utf-8')).toBe('helper')
    expect(JSON.parse(await readFile(join(activity, 'v2', 'metadata.json'), 'utf-8'))).toEqual({ apiVersion: 2 })
    await expect(readFile(join(activity, 'metadata.json'))).rejects.toThrow()
  })
})
