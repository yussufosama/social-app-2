import { Schema, model } from "mongoose"
import type { IUser } from "../../common/interface/user.interface"
import { role_enum } from "../../common/enums/user.enum"

const user_schema = new Schema<Omit<IUser, "id">>(
    {
        name: { type: String, required: true, trim: true },
        email: { type: String, required: true, unique: true, lowercase: true, trim: true },
        bio: { type: String, default: "" },
        password: { type: String },
        // sparse = the unique rule skips users who have no google_id
        google_id: { type: String, unique: true, sparse: true },
        role: { type: String, enum: Object.values(role_enum), default: role_enum.user },
        is_verified: { type: Boolean, default: false },
        is_private: { type: Boolean, default: false },
    },
    { timestamps: true }
)

export const user_model = model("User", user_schema)
