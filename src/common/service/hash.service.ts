import bcrypt from "bcrypt"
import { env } from "../../config/env.service"

export const generate_hash = async (plain_text: string) => {
    return await bcrypt.hash(plain_text, env.salt_rounds)
}

export const compare_hash = async ({ plain_text, hash_text }: { plain_text: string; hash_text: string }) => {
    return await bcrypt.compare(plain_text, hash_text)
}
