import { createClient } from "redis"
import { env } from "../../config/env.service"

export const redis_client = createClient({ url: env.redis_url })

redis_client.on("error", (error: Error) => {
    console.error("redis error:", error.message)
})

export const redis_connection = async () => {
    await redis_client.connect()
    console.log("redis connected")
}
