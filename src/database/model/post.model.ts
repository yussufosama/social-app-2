import { Schema, model, type Types } from "mongoose"

interface IPostDocument {
    content: string
    author: Types.ObjectId
    created_at: Date
    updated_at: Date
}

const post_schema = new Schema<IPostDocument>(
    {
        content: { type: String, required: true, trim: true },
        author: { type: Schema.Types.ObjectId, ref: "User", required: true },
    },
    { timestamps: { createdAt: "created_at", updatedAt: "updated_at" } }
)

// Makes "all posts of one user, newest first" fast
post_schema.index({ author: 1, _id: -1 })

export const post_model = model("Post", post_schema)
