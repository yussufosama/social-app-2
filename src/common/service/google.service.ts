import { OAuth2Client } from "google-auth-library"
import { env } from "../../config/env.service"
import { app_error, unauthorized_error } from "../exception/error.exception"

export interface IGoogleUser {
    google_id: string
    email: string
    name: string
}
export type verify_google = (id_token: string) => Promise<IGoogleUser>

const client = new OAuth2Client()

// The frontend shows the Google button and gets an id_token. Here we check that Google
// really signed it, that it was made for our app (audience), and that it is not expired.
export const verify_google_token: verify_google = async (id_token) => {
    if (!env.google_client_id) {
        throw new app_error("Google sign-in is not set up", 503)
    }
    let ticket = await client.verifyIdToken({ idToken: id_token, audience: env.google_client_id }).catch(() => {
        throw new unauthorized_error("Google token is invalid or expired")
    })
    let data = ticket.getPayload()
    if (!data?.email || !data.email_verified) {
        throw new unauthorized_error("Google did not confirm this email")
    }
    return { google_id: data.sub, email: data.email.toLowerCase(), name: data.name ?? "" }
}
