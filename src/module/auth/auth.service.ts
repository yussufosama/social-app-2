import type { IUser } from "../../common/interface/user.interface"
import type { send_code } from "../../common/service/email.service"
import type { verify_google } from "../../common/service/google.service"
import type { login_dto, reset_dto, signup_dto, verify_dto } from "./dto/auth.dto"
import { bad_request_error, conflict_error, forbidden_error, unauthorized_error } from "../../common/exception/error.exception"
import { compare_hash, generate_hash } from "../../common/service/hash.service"
import { verify_refresh_token } from "../../common/service/token.service"
import otp_service_instance, { wrong_code_message, type otp_purpose } from "../../common/service/otp.service"
import session_service_instance from "../../common/service/session.service"
import user_repository_instance from "../../database/repository/user.repository"

export class auth_service {
    private users = user_repository_instance

    constructor(private send_code: send_code, private verify_google: verify_google) {}

    async signup({ name, email, password }: signup_dto) {
        if (await this.users.find_by_email(email)) {
            throw new conflict_error("Email is already used")
        }
        let user = await this.users.create({ name, email, password: await generate_hash(password) })
        await this.send_new_code(user, "verify")
        return { id: user.id, name: user.name, email: user.email }
    }

    async verify_email({ email, code }: verify_dto) {
        let user = await this.users.find_by_email(email)
        // Same message as a wrong code, so nobody can test which emails are registered
        if (!user || user.is_verified) {
            throw new bad_request_error(wrong_code_message)
        }
        await otp_service_instance.check("verify", user.id, code)
        await this.users.update(user.id, { is_verified: true })
    }

    async resend_code(email: string) {
        let user = await this.users.find_by_email(email)
        if (user && !user.is_verified) {
            await this.send_new_code(user, "verify")
        }
    }

    async login({ email, password }: login_dto) {
        let user = await this.users.find_by_email(email)
        let is_match = user?.password && await compare_hash({ plain_text: password, hash_text: user.password })
        if (!user || !is_match) {
            throw new unauthorized_error("Email or password is wrong")
        }
        if (!user.is_verified) {
            throw new forbidden_error("Verify your email first")
        }
        return await session_service_instance.start(user)
    }

    async login_with_google(id_token: string) {
        let google = await this.verify_google(id_token)
        let user = await this.users.find_by_google_id(google.google_id)
            ?? await this.link_google(google)
            ?? await this.users.create({
                name: google.name.trim().slice(0, 50) || google.email.split("@")[0]!,
                email: google.email,
                google_id: google.google_id,
                is_verified: true,
            })
        return await session_service_instance.start(user)
    }

    async refresh(refresh_token: string) {
        let { user_id } = verify_refresh_token(refresh_token)
        let user = await this.users.find_by_id(user_id)
        if (!user) {
            throw new unauthorized_error("Session ended, log in again")
        }
        return await session_service_instance.refresh(user, refresh_token)
    }

    async logout(user_id: string, session_id: string) {
        await session_service_instance.end(user_id, session_id)
    }

    async logout_all(user_id: string) {
        await session_service_instance.end_all(user_id)
    }

    async forgot_password(email: string) {
        let user = await this.users.find_by_email(email)
        if (user) {
            await this.send_new_code(user, "reset")
        }
    }

    async reset_password({ email, code, new_password }: reset_dto) {
        let user = await this.users.find_by_email(email)
        if (!user) {
            throw new bad_request_error(wrong_code_message)
        }
        await otp_service_instance.check("reset", user.id, code)
        // The code arrived in their inbox, so this also proves that the email is theirs
        await this.users.update(user.id, { password: await generate_hash(new_password), is_verified: true })
        // If someone else was logged in with the old password, they are out now
        await session_service_instance.end_all(user.id)
    }

    // The email already has an account here: connect Google to it
    private async link_google({ email, google_id }: { email: string; google_id: string }) {
        let user = await this.users.find_by_email(email)
        if (!user) {
            return null
        }
        if (user.google_id) {
            throw new conflict_error("This email is connected to another Google account")
        }
        if (!user.is_verified) {
            // Someone signed up with this email but never proved it is theirs, so their password must not work
            await this.users.remove_password(user.id)
        }
        return await this.users.update(user.id, { google_id, is_verified: true })
    }

    private async send_new_code(user: IUser, purpose: otp_purpose) {
        let code = await otp_service_instance.create(purpose, user.id)
        if (code) {
            await this.send_code({ to: user.email, code, purpose })
        }
    }
}
