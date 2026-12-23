import { Schema, model, type Types } from "mongoose"

interface ICommentDocument {
    content: string
    post: Types.ObjectId
    author: Types.ObjectId
    created_at: Date
    updated_at: Date
}

const comment_schema = new Schema<ICommentDocument>(
    {
        content: { type: String, required: true, trim: true },
        post: { type: Schema.Types.ObjectId, ref: "Post", required: true },
        author: { type: Schema.Types.ObjectId, ref: "User", required: true },
    },
    { timestamps: { createdAt: "created_at", updatedAt: "updated_at" } }
)

// Makes "all comments of one post, oldest first" fast
comment_schema.index({ post: 1, _id: 1 })

export const comment_model = model("Comment", comment_schema)
