import { Schema, model, type Types } from "mongoose"
import { follow_status } from "../../common/enums/follow.enum"

// "follower follows following". Pending = waiting for a private account to accept.
interface IFollow {
    follower: Types.ObjectId
    following: Types.ObjectId
    status: follow_status
}

const follow_schema = new Schema<IFollow>(
    {
        follower: { type: Schema.Types.ObjectId, ref: "User", required: true },
        following: { type: Schema.Types.ObjectId, ref: "User", required: true },
        status: { type: String, enum: Object.values(follow_status), required: true },
    },
    { timestamps: true }
)

// The database itself refuses to save the same follow twice
follow_schema.index({ follower: 1, following: 1 }, { unique: true })
follow_schema.index({ following: 1, status: 1 })

export const follow_model = model("Follow", follow_schema)
