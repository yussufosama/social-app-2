import { Router, type Response } from "express"
import type { IReq } from "../../common/interface/request.interface"
import { auth } from "../../common/middleware/auth.middleware"
import { parse, validate_body, validate_id } from "../../common/middleware/validation.middleware"
import { success_response } from "../../common/exception/success.response"
import comment_service_instance from "../comment/comment.service"
import { comment_schema } from "../comment/dto/comment.dto"
import { page_schema } from "../user/dto/user.dto"
import { post_schema } from "./dto/post.dto"
import post_service_instance from "./post.service"

const router = Router()

// Every route in this file needs a logged-in user
router.use(auth)

const my_id = (req: IReq) => req.user!.id
const url_id = (req: IReq) => req.params.id as string

router.post("/", validate_body(post_schema), async (req: IReq, res: Response) => {
    let data = await post_service_instance.create_post(my_id(req), req.body.content)
    success_response({ res, status: 201, message: "Post created", data })
})

router.get("/", async (req: IReq, res: Response) => {
    success_response({ res, data: await post_service_instance.get_my_posts(my_id(req), parse(page_schema, req.query)) })
})

router.get("/:id", validate_id, async (req: IReq, res: Response) => {
    success_response({ res, data: await post_service_instance.get_post(my_id(req), url_id(req)) })
})

router.patch("/:id", validate_id, validate_body(post_schema), async (req: IReq, res: Response) => {
    let data = await post_service_instance.update_post(my_id(req), url_id(req), req.body.content)
    success_response({ res, message: "Post updated", data })
})

router.delete("/:id", validate_id, async (req: IReq, res: Response) => {
    await post_service_instance.delete_post(my_id(req), url_id(req))
    success_response({ res, message: "Post deleted" })
})

// ---------- comments of one post ----------

router.post("/:id/comments", validate_id, validate_body(comment_schema), async (req: IReq, res: Response) => {
    let data = await comment_service_instance.create_comment(my_id(req), url_id(req), req.body.content)
    success_response({ res, status: 201, message: "Comment created", data })
})

router.get("/:id/comments", validate_id, async (req: IReq, res: Response) => {
    let data = await comment_service_instance.get_post_comments(my_id(req), url_id(req), parse(page_schema, req.query))
    success_response({ res, data })
})

export default router
