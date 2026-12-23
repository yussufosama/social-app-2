import jwt, { type JwtPayload } from "jsonwebtoken"
import { randomUUID } from "node:crypto"
import { env } from "../../config/env.service"
import { unauthorized_error } from "../exception/error.exception"
import type { role_enum } from "../enums/user.enum"

export const access_seconds = 15 * 60
export const refresh_seconds = 7 * 24 * 60 * 60

// Both tokens carry the session id (sid), so ending the session stops both of them
export const create_access_token = ({ id, role, session_id }: { id: string; role: role_enum; session_id: string }) => {
    return jwt.sign({ role, sid: session_id }, env.access_secret, { subject: id, expiresIn: access_seconds })
}

// token_id changes on every refresh, so we can tell a new refresh token from an old one
export const create_refresh_token = ({ id, session_id }: { id: string; session_id: string }) => {
    let token_id = randomUUID()
    let token = jwt.sign({ sid: session_id }, env.refresh_secret, {
        subject: id,
        jwtid: token_id,
        expiresIn: refresh_seconds,
    })
    return { token, token_id }
}

const verify = (token: string, secret: string) => {
    try {
        return jwt.verify(token, secret, { algorithms: ["HS256"] }) as JwtPayload
    } catch {
        throw new unauthorized_error("Token is invalid or expired")
    }
}

export const verify_access_token = (token: string) => {
    let data = verify(token, env.access_secret)
    return { id: data.sub as string, role: data.role as role_enum, session_id: data.sid as string }
}

export const verify_refresh_token = (token: string) => {
    let data = verify(token, env.refresh_secret)
    return { user_id: data.sub as string, session_id: data.sid as string, token_id: data.jti as string }
}
