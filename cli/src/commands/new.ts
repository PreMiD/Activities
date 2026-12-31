import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'
import { confirm, input, search } from '@inquirer/prompts'
import chalk from 'chalk'
import { Validator } from 'jsonschema'
import { getDmcaServices, isDmcaBlocked } from '../util/dmca.js'
import { getDiscordUser } from '../util/getDiscordUser.js'
import { getFolderLetter } from '../util/getFolderLetter.js'
import { getSchema } from '../util/getSchema.js'
import { exit, prefix, success } from '../util/log.js'
import { sanitazeFolderName } from '../util/sanitazeFolderName.js'
import { scaffoldActivity } from '../util/scaffoldActivity.js'
import { searchChoices } from '../util/searchChoices.js'
import { build } from './build.js'
import { versionizeActivity } from './versionize.js'

function splitTags(input: string) {
  return input.split(',').map(tag => tag.trim().toLowerCase()).filter(Boolean)
}

export async function newActivity(activity?: string) {
  if (!activity) {
    activity = await input({ message: 'What is the name of the activity?' }).catch(() => undefined)
  }

  if (!activity) {
    exit('Activity name is required')
  }

  if (isDmcaBlocked(activity, await getDmcaServices())) {
    exit(`Activity "${activity}" is on the DMCA blocklist and cannot be created`)
  }

  const folderLetter = getFolderLetter(activity)
  const sanitazedActivity = sanitazeFolderName(activity)
  const path = resolve(process.cwd(), 'websites', folderLetter, sanitazedActivity)

  if (existsSync(path)) {
    const versionize = await confirm({
      message: 'The activity already exists. Would you like to create a new api version for it?',
      //* Yes moves every file of the activity, so it must not be the default
      default: false,
    })

    if (versionize)
      return versionizeActivity(activity)

    const develop = await confirm({
      message: 'Would you like to develop the activity?',
    })

    if (develop)
      return build(activity, { watch: true })

    exit('Activity already exists')
  }

  const schema = await getSchema()
  const v = new Validator()
  v.addSchema({ definitions: schema.definitions })

  const discordUser = await getDiscordUser()
  const authorId = await input({
    message: 'Discord ID of the author',
    default: discordUser?.id,
    validate: input => /^\d{17,20}$/.test(input) || 'The Discord ID must be 17 to 20 digits',
  }).catch(() => exit('Something went wrong.'))

  const authorName = authorId === discordUser?.id
    ? discordUser.username!
    : await input({
        message: 'Discord username of the author',
        validate: input => !!input.trim() || 'Author cannot be empty!',
      }).catch(() => exit('Something went wrong.'))

  const tags = await input({
    message: 'Tags of the Presence (separate multiple tags with a comma)',
    validate: (input: string) => {
      if (!input)
        return 'Tags cannot be empty!'

      const schemaRes = v.validate(splitTags(input), schema.properties.tags)

      if (!schemaRes.valid)
        return schemaRes.errors[0].message
      return true
    },
  }).catch(() => exit('Something went wrong.'))

  const category = await search<string>({
    message: 'Category of the service',
    source: input => searchChoices(schema.properties.category.enum.map((c: string) => ({ name: c, value: c })), input),
  }).catch(() => exit('Something went wrong.'))

  try {
    await scaffoldActivity({
      service: activity,
      url: 'google.com',
      regExp: '^https?[:][/][/]([a-z0-9-]+[.])*google[.]com[/]',
      category,
      tags: splitTags(tags),
      author: {
        id: authorId,
        name: authorName.trim(),
      },
    })
  }
  catch (error) {
    exit((error as Error).message)
  }

  success(
    `Activity created successfully! ${chalk.grey(chalk.underline(resolve(path, 'metadata.json')))}\n${prefix} ${chalk.white('Please edit the metadata.json file and add the correct information.')}\n${prefix} ${chalk.white(`After that, run ${chalk.cyan(`${prefix} dev "${activity}"`)} to start developing the activity.`)}`,
  )
}
