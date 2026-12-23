import type { IUser, new_user, user_changes } from "../../common/interface/user.interface"
import { conflict_error } from "../../common/exception/error.exception"
import { user_model } from "../model/user.model"

type user_document = InstanceType<typeof user_model>
export interface IPage {
    page: number
    limit: number
}

export class user_repository {
    private to_user(doc: user_document): IUser {
        return {
            id: String(doc._id),
            name: doc.name,
            email: doc.email,
            bio: doc.bio,
            password: doc.password,
            google_id: doc.google_id,
            role: doc.role,
            is_verified: doc.is_verified,
            is_private: doc.is_private,
        }
    }

    async create(data: new_user) {
        try {
            return this.to_user(await user_model.create(data))
        } catch (error) {
            // 11000 = MongoDB "duplicate key": two signups with one email at the same moment
            if ((error as { code?: number }).code === 11000) {
                throw new conflict_error("Email is already used")
            }
            throw error
        }
    }

    async find_by_email(email: string) {
        let doc = await user_model.findOne({ email })
        return doc ? this.to_user(doc) : null
    }

    async find_by_google_id(google_id: string) {
        let doc = await user_model.findOne({ google_id })
        return doc ? this.to_user(doc) : null
    }

    async find_by_id(id: string) {
        let doc = await user_model.findById(id)
        return doc ? this.to_user(doc) : null
    }

    // Keeps the same order as the ids
    async find_by_ids(ids: string[]) {
        let docs = await user_model.find({ _id: { $in: ids }, is_verified: true })
        let users = new Map(docs.map((doc) => [String(doc._id), this.to_user(doc)]))
        return ids.flatMap((id) => users.get(id) ?? [])
    }

    async update(id: string, changes: user_changes) {
        let doc = await user_model.findByIdAndUpdate(id, { $set: changes }, { returnDocument: "after", runValidators: true })
        return doc ? this.to_user(doc) : null
    }

    async remove_password(id: string) {
        await user_model.updateOne({ _id: id }, { $unset: { password: 1 } })
    }

    async search(text: string, { page, limit }: IPage) {
        // Symbols like . and * have a special meaning in a regex, so we turn them into normal text
        let safe_text = text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
        let docs = await user_model
            .find({ name: { $regex: safe_text, $options: "i" }, is_verified: true })
            .sort({ name: 1, _id: 1 })
            .skip((page - 1) * limit)
            .limit(limit)
        return docs.map((doc) => this.to_user(doc))
    }

    async find_newest(skip_ids: string[], limit: number) {
        let docs = await user_model
            .find({ _id: { $nin: skip_ids }, is_verified: true })
            .sort({ _id: -1 })
            .limit(limit)
        return docs.map((doc) => this.to_user(doc))
    }
}

const user_repository_instance = new user_repository()
export default user_repository_instance
