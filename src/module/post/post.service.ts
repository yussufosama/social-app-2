import { forbidden_error, not_found_error } from "../../common/exception/error.exception"
import comment_repository_instance from "../../database/repository/comment.repository"
import post_repository_instance from "../../database/repository/post.repository"
import type { IPage } from "../../database/repository/user.repository"
import user_service_instance from "../user/user.service"

export class post_service {
    private posts = post_repository_instance
    private comments = comment_repository_instance

    async create_post(my_id: string, content: string) {
        return await this.posts.create(my_id, content)
    }

    async get_my_posts(my_id: string, page: IPage) {
        return await this.posts.find_by_author(my_id, page)
    }

    // The comment module uses this too, so comments follow the same privacy rule as their post
    async get_post(my_id: string, post_id: string) {
        let post = await this.find_post(post_id)
        await user_service_instance.check_can_view(my_id, post.author)
        return post
    }

    async update_post(my_id: string, post_id: string, content: string) {
        await this.find_my_post(my_id, post_id)
        let post = await this.posts.update(post_id, content)
        if (!post) {
            throw new not_found_error("Post not found")
        }
        return post
    }

    async delete_post(my_id: string, post_id: string) {
        await this.find_my_post(my_id, post_id)
        await this.posts.remove(post_id)
        // Comments cannot be opened without their post, so they go with it
        await this.comments.remove_by_post(post_id)
    }

    private async find_post(post_id: string) {
        let post = await this.posts.find_by_id(post_id)
        if (!post) {
            throw new not_found_error("Post not found")
        }
        return post
    }

    private async find_my_post(my_id: string, post_id: string) {
        let post = await this.find_post(post_id)
        if (post.author !== my_id) {
            throw new forbidden_error("Only the post owner can do this")
        }
        return post
    }
}

const post_service_instance = new post_service()
export default post_service_instance
