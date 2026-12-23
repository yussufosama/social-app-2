import { forbidden_error, not_found_error } from "../../common/exception/error.exception"
import comment_repository_instance from "../../database/repository/comment.repository"
import post_repository_instance from "../../database/repository/post.repository"
import type { IPage } from "../../database/repository/user.repository"
import post_service_instance from "../post/post.service"

export class comment_service {
    private comments = comment_repository_instance
    private posts = post_repository_instance

    async create_comment(my_id: string, post_id: string, content: string) {
        // Checks that the post exists and that I am allowed to see it
        await post_service_instance.get_post(my_id, post_id)
        return await this.comments.create({ post: post_id, author: my_id, content })
    }

    async get_post_comments(my_id: string, post_id: string, page: IPage) {
        await post_service_instance.get_post(my_id, post_id)
        return await this.comments.find_by_post(post_id, page)
    }

    async get_comment(my_id: string, comment_id: string) {
        let comment = await this.find_comment(comment_id)
        await post_service_instance.get_post(my_id, comment.post)
        return comment
    }

    async update_comment(my_id: string, comment_id: string, content: string) {
        let comment = await this.find_comment(comment_id)
        if (comment.author !== my_id) {
            throw new forbidden_error("Only the comment owner can do this")
        }
        let updated = await this.comments.update(comment_id, content)
        if (!updated) {
            throw new not_found_error("Comment not found")
        }
        return updated
    }

    // The comment owner can delete it, and so can the owner of the post it is on
    async delete_comment(my_id: string, comment_id: string) {
        let comment = await this.find_comment(comment_id)
        if (comment.author !== my_id) {
            let post = await this.posts.find_by_id(comment.post)
            if (post?.author !== my_id) {
                throw new forbidden_error("Only the comment owner or the post owner can do this")
            }
        }
        await this.comments.remove(comment_id)
    }

    private async find_comment(comment_id: string) {
        let comment = await this.comments.find_by_id(comment_id)
        if (!comment) {
            throw new not_found_error("Comment not found")
        }
        return comment
    }
}

const comment_service_instance = new comment_service()
export default comment_service_instance
