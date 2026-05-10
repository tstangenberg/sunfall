import { createServer } from './server.js'

const PORT = Number(process.env.PORT) || 3001
const { httpServer } = createServer()

httpServer.listen(PORT, () => {
  console.log(`Sunfall server running on port ${PORT}`)
})
