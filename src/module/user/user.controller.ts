import { Router, type Response } from "express"
import type { IReq } from "../../common/interface/request.interface"
import { auth } from "../../common/middleware/auth.middleware"
import { parse, validate_body, validate_id } from "../../common/middleware/validation.middleware"
import { success_response } from "../../common/exception/success.response"
import { page_schema, password_schema, profile_schema, search_schema, settings_schema } from "./dto/user.dto"
import user_service_instance from "./user.service"

const router = Router()

// Every route in this file needs a logged-in user
router.use(auth)

const my_id = (req: IReq) => req.user!.id
const url_id = (req: IReq) => req.params.id as string

// The /me, /search and /suggestions routes must stay above /:id

router.get("/me", async (req: IReq, res: Response) => {
    success_response({ res, data: await user_service_instance.get_me(my_id(req)) })
})

router.patch("/me", validate_body(profile_schema), async (req: IReq, res: Response) => {
    let data = await user_service_instance.update_me(my_id(req), req.body)
    success_response({ res, message: "Profile updated", data })
})

router.patch("/me/settings", validate_body(settings_schema), async (req: IReq, res: Response) => {
    let data = await user_service_instance.change_privacy(my_id(req), req.body.is_private)
    success_response({ res, message: "Settings updated", data })
})

router.patch("/me/password", validate_body(password_schema), async (req: IReq, res: Response) => {
    let data = await user_service_instance.change_password(my_id(req), req.body)
    success_response({ res, message: "Password changed, other devices are logged out", data })
})

router.get("/me/requests", async (req: IReq, res: Response) => {
    success_response({ res, data: await user_service_instance.get_requests(my_id(req), parse(page_schema, req.query)) })
})

router.post("/me/requests/:id/accept", validate_id, async (req: IReq, res: Response) => {
    await user_service_instance.accept_request(my_id(req), url_id(req))
    success_response({ res, message: "Request accepted" })
})

router.delete("/me/followers/:id", validate_id, async (req: IReq, res: Response) => {
    await user_service_instance.remove_follower(my_id(req), url_id(req))
    success_response({ res, message: "Follower removed" })
})

router.get("/search", async (req: IReq, res: Response) => {
    success_response({ res, data: await user_service_instance.search(parse(search_schema, req.query)) })
})

router.get("/suggestions", async (req: IReq, res: Response) => {
    success_response({ res, data: await user_service_instance.get_suggestions(my_id(req)) })
})

router.get("/:id", validate_id, async (req: IReq, res: Response) => {
    success_response({ res, data: await user_service_instance.get_profile(my_id(req), url_id(req)) })
})

router.get("/:id/followers", validate_id, async (req: IReq, res: Response) => {
    let data = await user_service_instance.get_followers(my_id(req), url_id(req), parse(page_schema, req.query))
    success_response({ res, data })
})

router.get("/:id/following", validate_id, async (req: IReq, res: Response) => {
    let data = await user_service_instance.get_following(my_id(req), url_id(req), parse(page_schema, req.query))
    success_response({ res, data })
})

router.post("/:id/follow", validate_id, async (req: IReq, res: Response) => {
    success_response({ res, data: await user_service_instance.follow(my_id(req), url_id(req)) })
})

router.delete("/:id/follow", validate_id, async (req: IReq, res: Response) => {
    await user_service_instance.unfollow(my_id(req), url_id(req))
    success_response({ res, message: "Unfollowed" })
})

export default router
