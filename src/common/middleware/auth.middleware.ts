import type { NextFunction, Response } from "express"
import type { IReq } from "../interface/request.interface"
import type { role_enum } from "../enums/user.enum"
import { verify_access_token } from "../service/token.service"
import session_service_instance from "../service/session.service"
import { forbidden_error, unauthorized_error } from "../exception/error.exception"

// Who are you?
export const auth = async (req: IReq, _res: Response, next: NextFunction) => {
    let [type, token] = (req.headers.authorization ?? "").split(" ")
    if (type !== "Bearer" || !token) {
        throw new unauthorized_error()
    }
    let data = verify_access_token(token)
    // After logout the token is still signed correctly, but its session is gone
    if (!await session_service_instance.is_active(data.id, data.session_id)) {
        throw new unauthorized_error("Session ended, log in again")
    }
    req.user = data
    next()
}

// Are you allowed? Use it after auth: router.get("/x", auth, allow(role_enum.admin), ...)
export const allow = (...roles: role_enum[]) => {
    return (req: IReq, _res: Response, next: NextFunction) => {
        if (!req.user || !roles.includes(req.user.role)) {
            throw new forbidden_error()
        }
        next()
    }
}
