import type { IUser } from "../../common/interface/user.interface"
import type { password_dto, profile_dto, search_dto } from "./dto/user.dto"
import { follow_status } from "../../common/enums/follow.enum"
import { bad_request_error, forbidden_error, not_found_error } from "../../common/exception/error.exception"
import { compare_hash, generate_hash } from "../../common/service/hash.service"
import session_service_instance from "../../common/service/session.service"
import follow_repository_instance from "../../database/repository/follow.repository"
import user_repository_instance, { type IPage } from "../../database/repository/user.repository"

const suggestions_limit = 10

export class user_service {
    private users = user_repository_instance
    private follows = follow_repository_instance

    // ---------- my account ----------

    async get_me(my_id: string) {
        return await this.my_profile(await this.get_user(my_id))
    }

    async update_me(my_id: string, changes: profile_dto) {
        let user = await this.users.update(my_id, changes)
        if (!user) {
            throw new not_found_error("User not found")
        }
        return await this.my_profile(user)
    }

    async change_privacy(my_id: string, is_private: boolean) {
        await this.users.update(my_id, { is_private })
        if (!is_private) {
            // A public account does not need to approve anyone
            await this.follows.accept_all(my_id)
        }
        return { is_private }
    }

    async change_password(my_id: string, { old_password, new_password }: password_dto) {
        let user = await this.get_user(my_id)
        if (!user.password) {
            throw new bad_request_error("You sign in with Google. Use forgot password to create a password")
        }
        if (!await compare_hash({ plain_text: old_password, hash_text: user.password })) {
            throw new bad_request_error("Old password is wrong")
        }
        await this.users.update(my_id, { password: await generate_hash(new_password) })
        // Log out every device, then give this one new tokens
        await session_service_instance.end_all(my_id)
        return await session_service_instance.start(user)
    }

    // ---------- other profiles ----------

    async get_profile(my_id: string, user_id: string) {
        let user = await this.get_visible_user(user_id)
        let status = await this.follows.get_status(my_id, user_id)
        let can_view = this.can_view(my_id, user, status)
        return {
            ...this.card(user),
            ...await this.follows.count(user_id),
            follow_status: status,
            can_view,
            // A private account hides its bio from people who do not follow it
            bio: can_view ? user.bio : null,
        }
    }

    async get_followers(my_id: string, user_id: string, page: IPage) {
        await this.check_can_view(my_id, user_id)
        return await this.cards(await this.follows.follower_ids(user_id, follow_status.accepted, page))
    }

    async get_following(my_id: string, user_id: string, page: IPage) {
        await this.check_can_view(my_id, user_id)
        return await this.cards(await this.follows.following_ids(user_id, page))
    }

    // The post and comment modules use this too
    async check_can_view(my_id: string, user_id: string) {
        let user = await this.get_visible_user(user_id)
        if (!this.can_view(my_id, user, await this.follows.get_status(my_id, user_id))) {
            throw new forbidden_error("This account is private")
        }
    }

    // ---------- follow ----------

    async follow(my_id: string, user_id: string) {
        if (my_id === user_id) {
            throw new bad_request_error("You cannot follow yourself")
        }
        let user = await this.get_visible_user(user_id)
        await this.follows.create(my_id, user_id, user.is_private ? follow_status.pending : follow_status.accepted)
        return { follow_status: await this.follows.get_status(my_id, user_id) }
    }

    // Also cancels a request that was not accepted yet
    async unfollow(my_id: string, user_id: string) {
        if (!await this.follows.remove(my_id, user_id)) {
            throw new not_found_error("You do not follow this user")
        }
    }

    async get_requests(my_id: string, page: IPage) {
        return await this.cards(await this.follows.follower_ids(my_id, follow_status.pending, page))
    }

    async accept_request(my_id: string, follower_id: string) {
        if (!await this.follows.accept(follower_id, my_id)) {
            throw new not_found_error("No request from this user")
        }
    }

    // Rejects a request, or removes someone who already follows me
    async remove_follower(my_id: string, follower_id: string) {
        if (!await this.follows.remove(follower_id, my_id)) {
            throw new not_found_error("This user does not follow you")
        }
    }

    // ---------- find people ----------

    async search({ q, page, limit }: search_dto) {
        let users = await this.users.search(q, { page, limit })
        return users.map((user) => this.card(user))
    }

    async get_suggestions(my_id: string) {
        let my_follows = await this.follows.all_following(my_id)
        let skip_ids = [my_id, ...my_follows.map((follow) => String(follow.following))]
        let friend_ids = my_follows
            .filter((follow) => follow.status === follow_status.accepted)
            .map((follow) => String(follow.following))

        // First: people my friends follow
        let rows = await this.follows.friends_of_friends(friend_ids, skip_ids, suggestions_limit)
        let mutual = new Map(rows.map((row) => [row.id, row.mutual]))
        let people = await this.users.find_by_ids(rows.map((row) => row.id))

        // Then: fill the empty places with the newest users
        if (people.length < suggestions_limit) {
            let used_ids = [...skip_ids, ...people.map((user) => user.id)]
            people.push(...await this.users.find_newest(used_ids, suggestions_limit - people.length))
        }
        return people.map((user) => ({ ...this.card(user), mutual: mutual.get(user.id) ?? 0 }))
    }

    // ---------- helpers ----------

    private async get_user(id: string) {
        let user = await this.users.find_by_id(id)
        if (!user) {
            throw new not_found_error("User not found")
        }
        return user
    }

    // Accounts that never verified their email stay hidden
    private async get_visible_user(id: string) {
        let user = await this.get_user(id)
        if (!user.is_verified) {
            throw new not_found_error("User not found")
        }
        return user
    }

    private can_view(my_id: string, user: IUser, status: follow_status | null) {
        return my_id === user.id || !user.is_private || status === follow_status.accepted
    }

    // The small public version of a user, safe to show to anyone
    private card({ id, name, is_private }: IUser) {
        return { id, name, is_private }
    }

    private async cards(ids: string[]) {
        let users = await this.users.find_by_ids(ids)
        return users.map((user) => this.card(user))
    }

    private async my_profile(user: IUser) {
        return { ...this.card(user), email: user.email, bio: user.bio, role: user.role, ...await this.follows.count(user.id) }
    }
}

const user_service_instance = new user_service()
export default user_service_instance
