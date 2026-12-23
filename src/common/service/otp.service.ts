import { createHmac, randomInt, timingSafeEqual } from "node:crypto"
import { env } from "../../config/env.service"
import { redis_client } from "./redis.service"
import { bad_request_error } from "../exception/error.exception"

const otp_seconds = 10 * 60
const resend_seconds = 60
const max_tries = 5

// A code made for one purpose does not work for the other
export type otp_purpose = "verify" | "reset"

export const wrong_code_message = "Code is wrong or expired"

export class otp_service {
    private key(name: string, purpose: otp_purpose, user_id: string) {
        return `otp:${name}:${purpose}:${user_id}`
    }

    // We save a hash, so reading Redis does not reveal the code
    private hash(purpose: otp_purpose, user_id: string, code: string) {
        return createHmac("sha256", env.access_secret).update(`${purpose}:${user_id}:${code}`).digest("hex")
    }

    // Returns null if a code was already sent in the last minute
    async create(purpose: otp_purpose, user_id: string) {
        // NX = set only if the key is not there, so this works as a 60 second lock
        let can_send = await redis_client.set(this.key("wait", purpose, user_id), "1", { NX: true, EX: resend_seconds })
        if (!can_send) {
            return null
        }
        let code = String(randomInt(0, 1_000_000)).padStart(6, "0")
        await redis_client
            .multi()
            .set(this.key("code", purpose, user_id), this.hash(purpose, user_id, code), { EX: otp_seconds })
            .set(this.key("tries", purpose, user_id), "0", { EX: otp_seconds })
            .exec()
        return code
    }

    async check(purpose: otp_purpose, user_id: string, code: string) {
        let code_key = this.key("code", purpose, user_id)
        let tries_key = this.key("tries", purpose, user_id)
        let saved = await redis_client.get(code_key)
        if (!saved) {
            throw new bad_request_error(wrong_code_message)
        }
        let tries = await redis_client.incr(tries_key)
        let is_match = timingSafeEqual(Buffer.from(saved), Buffer.from(this.hash(purpose, user_id, code)))
        if (tries > max_tries || !is_match) {
            if (tries >= max_tries) {
                await redis_client.del([code_key, tries_key])
            }
            throw new bad_request_error(wrong_code_message)
        }
        // DEL returns 1 for only one request, so a code cannot be used twice at the same moment
        if (await redis_client.del(code_key) !== 1) {
            throw new bad_request_error(wrong_code_message)
        }
        await redis_client.del(tries_key)
    }
}

const otp_service_instance = new otp_service()
export default otp_service_instance
