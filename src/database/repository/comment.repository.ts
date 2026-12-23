import type { IComment } from "../../common/interface/post.interface"
import { comment_model } from "../model/comment.model"
import type { IPage } from "./user.repository"

type comment_document = InstanceType<typeof comment_model>

export class comment_repository {
    private to_comment(doc: comment_document): IComment {
        return {
            id: String(doc._id),
            content: doc.content,
            post: String(doc.post),
            author: String(doc.author),
            created_at: doc.created_at,
            updated_at: doc.updated_at,
        }
    }

    async create(data: { post: string; author: string; content: string }) {
        return this.to_comment(await comment_model.create(data))
    }

    async find_by_id(id: string) {
        let doc = await comment_model.findById(id)
        return doc ? this.to_comment(doc) : null
    }

    async find_by_post(post: string, { page, limit }: IPage) {
        let docs = await comment_model
            .find({ post })
            .sort({ _id: 1 })
            .skip((page - 1) * limit)
            .limit(limit)
        return docs.map((doc) => this.to_comment(doc))
    }

    async update(id: string, content: string) {
        let doc = await comment_model.findByIdAndUpdate(id, { content }, { returnDocument: "after", runValidators: true })
        return doc ? this.to_comment(doc) : null
    }

    async remove(id: string) {
        await comment_model.deleteOne({ _id: id })
    }

    async remove_by_post(post: string) {
        await comment_model.deleteMany({ post })
    }
}

const comment_repository_instance = new comment_repository()
export default comment_repository_instance
