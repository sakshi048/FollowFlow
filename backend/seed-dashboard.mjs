import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import { execFileSync } from 'node:child_process'
import bcrypt from 'bcrypt'
import { demoData } from './demo-data.mjs'

const url = new URL(process.env.DATABASE_URL)
const schema = 'followflow_showcase'
if (process.env.NODE_ENV === 'production' || process.env.LOCAL_DEMO !== 'true' ||
    !['localhost', '127.0.0.1'].includes(url.hostname) || url.pathname !== '/FollowFlow' ||
    (url.searchParams.get('schema') || 'public') !== 'public') {
  throw Error('Use a local FollowFlow database with LOCAL_DEMO=true.')
}
url.searchParams.set('schema', schema)
process.env.DATABASE_URL = url.href
process.env.MAIL_ENABLED = 'false'
process.env.SMTP_URL = ''
process.env.DAILY_REPORTS = 'false'

async function seed() {
  const password = process.env.DEMO_PASSWORD
  if (!password || password.length < 14) throw Error('Set a private DEMO_PASSWORD of at least 14 characters.')
  execFileSync(process.execPath, ['../node_modules/prisma/build/index.js', 'migrate', 'deploy'], {
    stdio: 'inherit', windowsHide: true, env: { ...process.env, CHECKPOINT_DISABLE: '1' },
  })
  const db = new PrismaClient()
  try {
    const roles = { Admin: 'Admin', Manager: 'Manager', Sales: 'Sales Executive',
      Support: 'Support Executive', Project: 'Project Member' }
    const users = await Promise.all(Object.entries(roles).map(async ([role, name]) => ({
      role, name, status: 'Active', email: role.toLowerCase() + '@followflow.test',
      passwordHash: await bcrypt.hash(password, 12),
    })))
    await db.$transaction(async tx => {
      const [context] = await tx.$queryRaw`SELECT current_schema()::text AS name`
      if (context.name !== schema) throw Error('Unexpected schema')
      if (await tx.user.count()) {
        console.log('Showcase already populated. Existing records left unchanged.')
        return
      }
      const owners = {}
      for (const user of users) {
        const row = await tx.user.create({ data: { ...user, managerId: owners.Manager } })
        owners[user.role] = row.id
      }
      const data = demoData(new Date(), owners, await tx.slaPolicy.findMany())
      for (const [model, rows] of Object.entries(data)) {
        await tx[model].createMany({ data: rows })
      }
    }, { isolationLevel: 'Serializable', timeout: 30000 })
    console.log('Showcase ready in ' + schema)
  } finally {
    await db.$disconnect()
  }
}

if (process.argv[2] === '--include-sample-records') await seed()
else if (process.argv[2] === '--start') await import('./src/server.ts')
else throw Error('Use --include-sample-records to populate or --start with node --import tsx.')
