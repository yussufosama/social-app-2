import mongoose from "mongoose"
import { env } from "../config/env.service"

export const database_connection = async () => {
    await mongoose.connect(env.mongo_uri)
    console.log("database connected")
}
