import { createCompanionServer } from './app.js'
import { loadConfig } from './config.js'
import { createAIProvider } from './providers/index.js'

const config = loadConfig(process.env)
const provider = createAIProvider(config)
const server = createCompanionServer({ config, provider })

server.listen(config.port, () => {
  // Log only non-sensitive startup metadata — never log API keys or user data.
  console.log(
    `[period-tracker-api] listening on http://localhost:${config.port} (provider=${provider.id}, configured=${provider.isConfigured})`,
  )
})
