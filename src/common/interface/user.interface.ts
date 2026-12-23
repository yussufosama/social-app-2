import type { role_enum } from "../enums/user.enum"

export interface IUser {
    id: string
    name: string
    email: string
    bio: string
    password?: string // missing when the user only signs in with Google
    google_id?: string
    role: role_enum
    is_verified: boolean
    is_private: boolean
}

export type new_user = Pick<IUser, "name" | "email"> & Partial<Pick<IUser, "password" | "google_id" | "is_verified">>
export type user_changes = Partial<Pick<IUser, "name" | "bio" | "password" | "google_id" | "is_verified" | "is_private">>
