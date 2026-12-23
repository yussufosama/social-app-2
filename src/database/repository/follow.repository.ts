import { Types } from "mongoose"
import { follow_status } from "../../common/enums/follow.enum"
import { follow_model } from "../model/follow.model"
import type { IPage } from "./user.repository"

const { accepted, pending } = follow_status

export class follow_repository {
    async get_status(follower: string, following: string) {
        let follow = await follow_model.findOne({ follower, following })
        return follow?.status ?? null
    }

    async create(follower: string, following: string, status: follow_status) {
        try {
            await follow_model.create({ follower, following, status })
        } catch (error) {
            // 11000 = this follow is already saved (a double click), so there is nothing to do
            if ((error as { code?: number }).code !== 11000) {
                throw error
            }
        }
    }

    async remove(follower: string, following: string) {
        let result = await follow_model.deleteOne({ follower, following })
        return result.deletedCount === 1
    }

    async accept(follower: string, following: string) {
        let result = await follow_model.updateOne({ follower, following, status: pending }, { status: accepted })
        return result.matchedCount === 1
    }

    async accept_all(following: string) {
        await follow_model.updateMany({ following, status: pending }, { status: accepted })
    }

    async count(user_id: string) {
        let [followers, following] = await Promise.all([
            follow_model.countDocuments({ following: user_id, status: accepted }),
            follow_model.countDocuments({ follower: user_id, status: accepted }),
        ])
        return { followers, following }
    }

    async follower_ids(user_id: string, status: follow_status, { page, limit }: IPage) {
        let follows = await follow_model
            .find({ following: user_id, status })
            .sort({ _id: -1 })
            .skip((page - 1) * limit)
            .limit(limit)
        return follows.map((follow) => String(follow.follower))
    }

    async following_ids(user_id: string, { page, limit }: IPage) {
        let follows = await follow_model
            .find({ follower: user_id, status: accepted })
            .sort({ _id: -1 })
            .skip((page - 1) * limit)
            .limit(limit)
        return follows.map((follow) => String(follow.following))
    }

    // Everyone I follow or asked to follow
    async all_following(user_id: string) {
        return await follow_model.find({ follower: user_id })
    }

    // People followed by the people I follow, the most shared first
    async friends_of_friends(friend_ids: string[], skip_ids: string[], limit: number) {
        // aggregate() does not change text into ObjectId by itself like find() does
        let to_object_ids = (ids: string[]) => ids.map((id) => new Types.ObjectId(id))
        let rows = await follow_model.aggregate<{ _id: Types.ObjectId; mutual: number }>([
            {
                $match: {
                    follower: { $in: to_object_ids(friend_ids) },
                    following: { $nin: to_object_ids(skip_ids) },
                    status: accepted,
                },
            },
            { $group: { _id: "$following", mutual: { $sum: 1 } } },
            { $sort: { mutual: -1, _id: 1 } },
            { $limit: limit },
        ])
        return rows.map((row) => ({ id: String(row._id), mutual: row.mutual }))
    }
}

const follow_repository_instance = new follow_repository()
export default follow_repository_instance
