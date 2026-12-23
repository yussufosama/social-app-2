import { create_app } from "./app"
import { env } from "./config/env.service"
import { database_connection } from "./database/connection"
import { redis_connection } from "./common/service/redis.service"
import { send_code_email } from "./common/service/email.service"
import { verify_google_token } from "./common/service/google.service"

const start = async () => {
    // Connect first, so the server never accepts requests it cannot answer
    await database_connection()
    await redis_connection()

    const app = create_app({ send_code: send_code_email, verify_google: verify_google_token })
    app.listen(env.port, () => {
        console.log(`Server is running on port ${env.port}`)
    })
}

start().catch((error) => {
    console.error("Could not start the server:", error)
    process.exit(1)
})
