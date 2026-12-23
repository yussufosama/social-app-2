import type { IPost } from "../../common/interface/post.interface"
import { post_model } from "../model/post.model"
import type { IPage } from "./user.repository"

type post_document = InstanceType<typeof post_model>

export class post_repository {
    private to_post(doc: post_document): IPost {
        return {
            id: String(doc._id),
            content: doc.content,
            author: String(doc.author),
            created_at: doc.created_at,
            updated_at: doc.updated_at,
        }
    }

    async create(author: string, content: string) {
        return this.to_post(await post_model.create({ author, content }))
    }

    async find_by_id(id: string) {
        let doc = await post_model.findById(id)
        return doc ? this.to_post(doc) : null
    }

    async find_by_author(author: string, { page, limit }: IPage) {
        let docs = await post_model
            .find({ author })
            .sort({ _id: -1 })
            .skip((page - 1) * limit)
            .limit(limit)
        return docs.map((doc) => this.to_post(doc))
    }

    async update(id: string, content: string) {
        let doc = await post_model.findByIdAndUpdate(id, { content }, { returnDocument: "after", runValidators: true })
        return doc ? this.to_post(doc) : null
    }

    async remove(id: string) {
        await post_model.deleteOne({ _id: id })
    }
}

const post_repository_instance = new post_repository()
export default post_repository_instance
