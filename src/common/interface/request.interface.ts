import type { Request } from "express"
import type { role_enum } from "../enums/user.enum"

export interface IReq extends Request {
    user?: { id: string; role: role_enum; session_id: string }
}
