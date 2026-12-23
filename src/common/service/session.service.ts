import { randomUUID } from "node:crypto"
import { redis_client } from "./redis.service"
import { create_access_token, create_refresh_token, refresh_seconds, verify_refresh_token } from "./token.service"
import { unauthorized_error } from "../exception/error.exception"
import type { IUser } from "../interface/user.interface"

// One key per logged-in device: session:<user>:<session> = id of the newest refresh token
export class session_service {
    private key(user_id: string, session_id: string) {
        return `session:${user_id}:${session_id}`
    }

    // A set with all session ids of one user, used by "log out from all devices"
    private list_key(user_id: string) {
        return `sessions:${user_id}`
    }

    async start(user: IUser) {
        let session_id = randomUUID()
        let refresh = create_refresh_token({ id: user.id, session_id })
        await redis_client
            .multi()
            .set(this.key(user.id, session_id), refresh.token_id, { EX: refresh_seconds })
            .sAdd(this.list_key(user.id), session_id)
            .expire(this.list_key(user.id), refresh_seconds)
            .exec()
        return this.make_pair(user, session_id, refresh.token)
    }

    async refresh(user: IUser, refresh_token: string) {
        let { session_id, token_id } = verify_refresh_token(refresh_token)
        let refresh = create_refresh_token({ id: user.id, session_id })
        // One Redis step: save the new id only if the session exists (XX), and give back the old id (GET)
        let old_id = await redis_client.set(this.key(user.id, session_id), refresh.token_id, {
            XX: true,
            GET: true,
            EX: refresh_seconds,
        })
        if (old_id !== token_id) {
            // An old token was used again, so it may be stolen: end the whole session
            await this.end(user.id, session_id)
            throw new unauthorized_error("Session ended, log in again")
        }
        await redis_client.expire(this.list_key(user.id), refresh_seconds)
        return this.make_pair(user, session_id, refresh.token)
    }

    async is_active(user_id: string, session_id: string) {
        return await redis_client.exists(this.key(user_id, session_id)) === 1
    }

    async end(user_id: string, session_id: string) {
        await redis_client.del(this.key(user_id, session_id))
        await redis_client.sRem(this.list_key(user_id), session_id)
    }

    async end_all(user_id: string) {
        let session_ids = await redis_client.sMembers(this.list_key(user_id))
        await redis_client.del([this.list_key(user_id), ...session_ids.map((id) => this.key(user_id, id))])
    }

    private make_pair(user: IUser, session_id: string, refresh_token: string) {
        return { access_token: create_access_token({ id: user.id, role: user.role, session_id }), refresh_token }
    }
}

const session_service_instance = new session_service()
export default session_service_instance
