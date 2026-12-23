import dotenv from "dotenv"
import { z } from "zod"

dotenv.config({ quiet: true })

// The app stops at startup if a setting is missing, instead of failing later
const env_schema = z.object({
    PORT: z.coerce.number().int().default(3000),
    MONGO_URI: z.string().min(1),
    REDIS_URL: z.string().min(1),
    SALT_ROUNDS: z.coerce.number().int().min(4).max(15).default(10),
    ACCESS_SECRET: z.string().min(32),
    REFRESH_SECRET: z.string().min(32),
    EMAIL_USER: z.string().default(""),
    EMAIL_PASS: z.string().default(""),
    GOOGLE_CLIENT_ID: z.string().default(""),
}).refine((data) => data.ACCESS_SECRET !== data.REFRESH_SECRET, {
    message: "must be different from ACCESS_SECRET",
    path: ["REFRESH_SECRET"],
})

const result = env_schema.safeParse(process.env)
if (!result.success) {
    let problems = result.error.issues.map((issue) => `- ${issue.path.join(".")}: ${issue.message}`)
    throw new Error(`Check your .env file:\n${problems.join("\n")}`)
}

export const env = {
    port: result.data.PORT,
    mongo_uri: result.data.MONGO_URI,
    redis_url: result.data.REDIS_URL,
    salt_rounds: result.data.SALT_ROUNDS,
    access_secret: result.data.ACCESS_SECRET,
    refresh_secret: result.data.REFRESH_SECRET,
    email_user: result.data.EMAIL_USER,
    email_pass: result.data.EMAIL_PASS,
    google_client_id: result.data.GOOGLE_CLIENT_ID,
}
