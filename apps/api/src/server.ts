import { createCompanionServer } from './app.js'
import { loadConfig } from './config.js'
import { createAIProvider } from './providers/index.js'

const config = loadConfig(process.env)
const provider = createAIProvider(config)
const server = createCompanionServer({ config, provider })

server.on('error', (error: NodeJS.ErrnoException) => {
  console.error(
    `[period-tracker-api] server error: ${error.code ?? 'UNKNOWN'}`,
  )
  process.exitCode = 1
})

server.listen(config.port, config.host, () => {
  // Log only non-sensitive startup metadata — never log API keys or user data.
  console.log(
    `[period-tracker-api] listening on http://${config.host}:${config.port} (provider=${provider.id}, configured=${provider.isConfigured})`,
  )
})

function shutdown(signal: string) {
  console.log(`[period-tracker-api] received ${signal}, shutting down…`)
  server.close(() => {
    process.exit(0)
  })
}

process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
