import { Router, type Response } from "express"
import type { IReq } from "../../common/interface/request.interface"
import { auth } from "../../common/middleware/auth.middleware"
import { validate_body, validate_id } from "../../common/middleware/validation.middleware"
import { success_response } from "../../common/exception/success.response"
import { comment_schema } from "./dto/comment.dto"
import comment_service_instance from "./comment.service"

// Creating and listing comments is in post.controller, because those routes start with the post id
const router = Router()

router.use(auth)

const my_id = (req: IReq) => req.user!.id
const url_id = (req: IReq) => req.params.id as string

router.get("/:id", validate_id, async (req: IReq, res: Response) => {
    success_response({ res, data: await comment_service_instance.get_comment(my_id(req), url_id(req)) })
})

router.patch("/:id", validate_id, validate_body(comment_schema), async (req: IReq, res: Response) => {
    let data = await comment_service_instance.update_comment(my_id(req), url_id(req), req.body.content)
    success_response({ res, message: "Comment updated", data })
})

router.delete("/:id", validate_id, async (req: IReq, res: Response) => {
    await comment_service_instance.delete_comment(my_id(req), url_id(req))
    success_response({ res, message: "Comment deleted" })
})

export default router
