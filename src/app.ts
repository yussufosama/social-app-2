import express, { type Request, type Response } from "express"
import cors from "cors"
import { rateLimit } from "express-rate-limit"
import { auth_service } from "./module/auth/auth.service"
import { create_auth_router } from "./module/auth/auth.controller"
import user_router from "./module/user/user.controller"
import post_router from "./module/post/post.controller"
import comment_router from "./module/comment/comment.controller"
import type { send_code } from "./common/service/email.service"
import type { verify_google } from "./common/service/google.service"
import { success_response } from "./common/exception/success.response"
import { global_error_handler, route_not_found } from "./common/middleware/error.middleware"

interface IAppOptions {
    send_code: send_code
    verify_google: verify_google
    request_limit?: number
}

export const create_app = ({ send_code, verify_google, request_limit = 300 }: IAppOptions) => {
    const app = express()

    app.use(cors())
    app.use(rateLimit({
        windowMs: 10 * 60 * 1000, // 10 minutes
        limit: request_limit,
        message: { message: "Too many requests, try again later" },
    }))
    app.use(express.json({ limit: "100kb" }))

    app.get("/", (_req: Request, res: Response) => {
        success_response({ res, message: "Server is running" })
    })
    app.use("/auth", create_auth_router(new auth_service(send_code, verify_google)))
    app.use("/users", user_router)
    app.use("/posts", post_router)
    app.use("/comments", comment_router)

    app.use(route_not_found)
    app.use(global_error_handler)
    return app
}
