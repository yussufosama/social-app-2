import "./setup"
import { after, before, test } from "node:test"
import assert from "node:assert/strict"
import type { Server } from "node:http"
import type { AddressInfo } from "node:net"
import mongoose from "mongoose"
import { create_app } from "../app"
import { env } from "../config/env.service"
import { redis_client } from "../common/service/redis.service"
import { unauthorized_error } from "../common/exception/error.exception"
import { verify_google_token } from "../common/service/google.service"
import { user_model } from "../database/model/user.model"
import { follow_model } from "../database/model/follow.model"
import { post_model } from "../database/model/post.model"
import { comment_model } from "../database/model/comment.model"

// Needs MongoDB and Redis running. Emails and Google are replaced with fakes.
const codes = new Map<string, string>()
const google_users: Record<string, { google_id: string; email: string; name: string }> = {
    new_token: { google_id: "g-1", email: "google-new@test.com", name: "Google New" },
    link_token: { google_id: "g-2", email: "google-link@test.com", name: "Google Link" },
    attack_token: { google_id: "g-3", email: "google-attack@test.com", name: "Real Owner" },
}
const password = "correct-horse"
let server: Server
let url: string

before(async () => {
    await mongoose.connect(env.mongo_uri)
    await user_model.deleteMany({})
    await follow_model.deleteMany({})
    await post_model.deleteMany({})
    await comment_model.deleteMany({})
    await user_model.init()
    await follow_model.init()
    await redis_client.connect()
    let app = create_app({
        send_code: async ({ to, code, purpose }) => { codes.set(`${purpose}:${to}`, code) },
        verify_google: async (token) => {
            let user = google_users[token]
            if (!user) throw new unauthorized_error("Google token is invalid or expired")
            return user
        },
        request_limit: 10_000,
    })
    server = app.listen(0)
    await new Promise((resolve) => server.once("listening", resolve))
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

after(async () => {
    server?.close()
    await redis_client.close()
    await mongoose.disconnect()
})

const call = async (method: string, path: string, { token, body }: { token?: string; body?: unknown } = {}) => {
    let headers: Record<string, string> = { "content-type": "application/json" }
    if (token) headers.authorization = `Bearer ${token}`
    let res = await fetch(url + path, { method, headers, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) })
    let json = await res.json() as any
    return { status: res.status, message: json.message, details: json.details, data: json.data }
}
const post = (path: string, body?: unknown, token?: string) => call("POST", path, { body, token })
const get = (path: string, token?: string) => call("GET", path, { token })
const patch = (path: string, body: unknown, token: string) => call("PATCH", path, { body, token })
const remove = (path: string, token: string) => call("DELETE", path, { token })

const signup = (email: string, name = "Test User") => post("/auth/signup", { name, email, password, confirm_password: password })
const login = (email: string, pass = password) => post("/auth/login", { email, password: pass })
const make_user = async (key: string, name = `User ${key}`) => {
    let email = `${key}@test.com`
    let created = await signup(email, name)
    await post("/auth/verify-email", { email, code: codes.get(`verify:${email}`) })
    let tokens = (await login(email)).data
    return { id: created.data.id as string, email, token: tokens.access_token as string, refresh: tokens.refresh_token as string }
}

test("signup, verify email, login", async () => {
    let created = await signup("  FULL@test.com ")
    assert.equal(created.status, 201)
    assert.deepEqual(Object.keys(created.data).sort(), ["email", "id", "name"])
    assert.equal((await login("full@test.com")).status, 403)
    let code = codes.get("verify:full@test.com")
    assert.equal((await post("/auth/verify-email", { email: "full@test.com", code })).status, 200)
    let tokens = await login("full@test.com")
    assert.equal(tokens.status, 200)
    let me = await get("/users/me", tokens.data.access_token)
    assert.equal(me.data.email, "full@test.com")
    assert.ok(!("password" in me.data))
})

test("login does not reveal which emails exist", async () => {
    await make_user("exists")
    let wrong = await login("exists@test.com", "wrong-pass")
    assert.equal(wrong.status, 401)
    assert.deepEqual(wrong, await login("nobody@test.com", "wrong-pass"))
    assert.deepEqual(await post("/auth/forgot-password", { email: "exists@test.com" }), await post("/auth/forgot-password", { email: "nobody@test.com" }))
    assert.deepEqual(await post("/auth/forgot-password", { email: "exists@test.com" }), await post("/auth/forgot-password", { email: "nobody@test.com" }))
})

test("bad data, repeated email, broken JSON, unknown route, bad id", async () => {
    let bad = await post("/auth/signup", { name: "A", email: "nope", password: "short", confirm_password: "other" })
    assert.equal(bad.status, 400)
    assert.ok(bad.details.length >= 3)
    let same = await Promise.all([signup("twice@test.com"), signup("twice@test.com")])
    assert.deepEqual(same.map((res) => res.status).sort(), [201, 409])
    assert.equal((await post("/auth/login", "{oops")).status, 400)
    assert.equal((await post("/nothing", {})).status, 404)
    let user = await make_user("badid")
    assert.equal((await get("/users/123", user.token)).status, 400)
    assert.equal((await get("/users/" + "a".repeat(24), user.token)).status, 404)
})

test("a code stops working after 5 wrong tries", async () => {
    let email = "tries@test.com"
    await signup(email)
    let code = codes.get(`verify:${email}`)
    let wrong = code === "000000" ? "111111" : "000000"
    for (let i = 0; i < 5; i++) {
        assert.equal((await post("/auth/verify-email", { email, code: wrong })).status, 400)
    }
    assert.equal((await post("/auth/verify-email", { email, code })).status, 400)
})

test("refresh gives new tokens, and reusing an old one ends the session", async () => {
    let user = await make_user("refresh")
    let second = await post("/auth/refresh", { refresh_token: user.refresh })
    assert.equal(second.status, 200)
    assert.equal((await get("/users/me", second.data.access_token)).status, 200)
    assert.equal((await post("/auth/refresh", { refresh_token: user.refresh })).status, 401)
    assert.equal((await post("/auth/refresh", { refresh_token: second.data.refresh_token })).status, 401)
    assert.equal((await get("/users/me", second.data.access_token)).status, 401)
})

test("logout ends one device, logout-all ends every device", async () => {
    let first = await make_user("logout")
    let second = (await login(first.email)).data
    let third = (await login(first.email)).data
    assert.equal((await post("/auth/logout", undefined, first.token)).status, 200)
    assert.equal((await get("/users/me", first.token)).status, 401)
    assert.equal((await post("/auth/refresh", { refresh_token: first.refresh })).status, 401)
    assert.equal((await get("/users/me", second.access_token)).status, 200)
    assert.equal((await post("/auth/logout-all", undefined, second.access_token)).status, 200)
    assert.equal((await get("/users/me", third.access_token)).status, 401)
})

test("missing, fake and wrong-type tokens are refused", async () => {
    let user = await make_user("tokens")
    for (let token of [undefined, "fake", user.refresh]) {
        assert.equal((await get("/users/me", token)).status, 401)
    }
})

test("password reset", async () => {
    let user = await make_user("reset")
    await post("/auth/forgot-password", { email: user.email })
    let code = codes.get(`reset:${user.email}`)
    let body = { email: user.email, code, new_password: "brand-new-pass" }
    assert.equal((await post("/auth/reset-password", body)).status, 200)
    assert.equal((await get("/users/me", user.token)).status, 401)
    assert.equal((await login(user.email)).status, 401)
    assert.equal((await login(user.email, "brand-new-pass")).status, 200)
    assert.equal((await post("/auth/reset-password", body)).status, 400)
})

test("Google sign-in: new account, linked account, bad token", async () => {
    let first = await post("/auth/google", { id_token: "new_token" })
    let again = await post("/auth/google", { id_token: "new_token" })
    let me = (await get("/users/me", first.data.access_token)).data
    assert.equal(me.email, "google-new@test.com")
    assert.equal((await get("/users/me", again.data.access_token)).data.id, me.id)
    assert.equal((await login("google-new@test.com")).status, 401)

    let user = await make_user("google-link")
    let linked = await post("/auth/google", { id_token: "link_token" })
    assert.equal((await get("/users/me", linked.data.access_token)).data.id, user.id)
    assert.equal((await login(user.email)).status, 200)
    assert.equal((await post("/auth/google", { id_token: "bad" })).status, 401)
    await assert.rejects(verify_google_token("anything"), { status: 503 })
})

test("Google sign-in removes the password of someone who took the email without verifying", async () => {
    await signup("google-attack@test.com")
    assert.equal((await post("/auth/google", { id_token: "attack_token" })).status, 200)
    assert.equal((await login("google-attack@test.com")).status, 401)
})

test("update profile and change password", async () => {
    let user = await make_user("profile")
    let updated = await patch("/users/me", { bio: " hello ", role: "admin", is_verified: false }, user.token)
    assert.equal(updated.data.bio, "hello")
    assert.equal(updated.data.role, "user")
    assert.equal(updated.data.name, "User profile")
    assert.equal((await patch("/users/me", {}, user.token)).status, 400)
    assert.equal((await patch("/users/me/password", { old_password: "wrong", new_password: "another-pass" }, user.token)).status, 400)
    let changed = await patch("/users/me/password", { old_password: password, new_password: "another-pass" }, user.token)
    assert.equal(changed.status, 200)
    assert.equal((await get("/users/me", user.token)).status, 401)
    assert.equal((await get("/users/me", changed.data.access_token)).status, 200)
})

test("follow and unfollow a public account", async () => {
    let a = await make_user("pub-a")
    let b = await make_user("pub-b")
    let results = await Promise.all([post(`/users/${b.id}/follow`, undefined, a.token), post(`/users/${b.id}/follow`, undefined, a.token)])
    assert.deepEqual(results.map((res) => res.data.follow_status), ["accepted", "accepted"])
    let profile = (await get(`/users/${b.id}`, a.token)).data
    assert.equal(profile.followers, 1)
    assert.equal(profile.follow_status, "accepted")
    assert.ok(!("email" in profile))
    assert.deepEqual((await get(`/users/${b.id}/followers`, a.token)).data.map((user: any) => user.id), [a.id])
    assert.deepEqual((await get(`/users/${a.id}/following`, b.token)).data.map((user: any) => user.id), [b.id])
    assert.equal((await remove(`/users/${b.id}/follow`, a.token)).status, 200)
    assert.equal((await remove(`/users/${b.id}/follow`, a.token)).status, 404)
    assert.equal((await post(`/users/${a.id}/follow`, undefined, a.token)).status, 400)
})

test("private account: hidden until the request is accepted", async () => {
    let owner = await make_user("priv-owner")
    let fan = await make_user("priv-fan")
    let other = await make_user("priv-other")
    await patch("/users/me", { bio: "secret" }, owner.token)
    await patch("/users/me/settings", { is_private: true }, owner.token)

    assert.equal((await post(`/users/${owner.id}/follow`, undefined, fan.token)).data.follow_status, "pending")
    let hidden = (await get(`/users/${owner.id}`, fan.token)).data
    assert.deepEqual([hidden.can_view, hidden.bio, hidden.followers], [false, null, 0])
    assert.equal((await get(`/users/${owner.id}/followers`, fan.token)).status, 403)

    assert.deepEqual((await get("/users/me/requests", owner.token)).data.map((user: any) => user.id), [fan.id])
    assert.equal((await post(`/users/me/requests/${owner.id}/accept`, undefined, fan.token)).status, 404)
    assert.equal((await post(`/users/me/requests/${fan.id}/accept`, undefined, owner.token)).status, 200)
    let shown = (await get(`/users/${owner.id}`, fan.token)).data
    assert.deepEqual([shown.can_view, shown.bio, shown.followers], [true, "secret", 1])

    assert.equal((await remove(`/users/me/followers/${fan.id}`, owner.token)).status, 200)
    assert.equal((await get(`/users/${owner.id}`, fan.token)).data.can_view, false)

    await post(`/users/${owner.id}/follow`, undefined, other.token)
    await patch("/users/me/settings", { is_private: false }, owner.token)
    assert.equal((await get(`/users/${owner.id}`, other.token)).data.follow_status, "accepted")
})

test("search", async () => {
    let me = await make_user("search-a", "Zeina Hassan")
    await make_user("search-b", "Zeina Ali")
    await signup("search-c@test.com", "Zeina Unverified")
    let names = async (query: string) => (await get(`/users/search?${query}`, me.token)).data.map((user: any) => user.name)
    assert.deepEqual(await names("q=zEiNa"), ["Zeina Ali", "Zeina Hassan"])
    assert.deepEqual(await names("q=zeina&limit=1&page=2"), ["Zeina Hassan"])
    assert.deepEqual(await names("q=.*"), [])
    assert.equal((await get("/users/search?q=z", me.token)).status, 400)
})

test("suggestions put friends of friends first", async () => {
    let [me, f1, f2, shared, single] = [await make_user("s-me"), await make_user("s-f1"), await make_user("s-f2"), await make_user("s-shared"), await make_user("s-single")]
    for (let [from, to] of [[me, f1], [me, f2], [f1, shared], [f2, shared], [f1, single], [f1, me]] as const) {
        await post(`/users/${to.id}/follow`, undefined, from.token)
    }
    let list = (await get("/users/suggestions", me.token)).data
    assert.deepEqual(list.slice(0, 2).map((user: any) => [user.id, user.mutual]), [[shared.id, 2], [single.id, 1]])
    let ids = list.map((user: any) => user.id)
    assert.equal(new Set(ids).size, ids.length)
    for (let user of [me, f1, f2]) assert.ok(!ids.includes(user.id))
})

const id_list = (res: { data: any }) => res.data.map((item: any) => item.id)

test("posts: create, read, update, delete", async () => {
    let owner = await make_user("post-owner")
    let other = await make_user("post-other")
    assert.equal((await post("/posts", { content: "hi" })).status, 401)
    assert.equal((await post("/posts", { content: "   " }, owner.token)).status, 400)
    let first = await post("/posts", { content: " first ", author: other.id }, owner.token)
    assert.equal(first.status, 201)
    assert.deepEqual([first.data.content, first.data.author], ["first", owner.id])
    let second = await post("/posts", { content: "second" }, owner.token)
    await post("/posts", { content: "not mine" }, other.token)

    // Only my posts, the newest first
    assert.deepEqual(id_list(await get("/posts", owner.token)), [second.data.id, first.data.id])
    assert.deepEqual(id_list(await get("/posts?limit=1&page=2", owner.token)), [first.data.id])
    let path = `/posts/${first.data.id}`
    assert.equal((await get(path, other.token)).data.content, "first")

    assert.equal((await patch(path, { content: "hacked" }, other.token)).status, 403)
    assert.equal((await remove(path, other.token)).status, 403)
    assert.equal((await patch(path, { content: "edited" }, owner.token)).data.content, "edited")
    assert.equal((await remove(path, owner.token)).status, 200)
    for (let res of [await get(path, owner.token), await patch(path, { content: "x" }, owner.token), await remove(path, owner.token)]) {
        assert.equal(res.status, 404)
    }
    assert.equal((await get("/posts/123", owner.token)).status, 400)
})

test("comments: create, read, update, and who can delete", async () => {
    let owner = await make_user("com-owner")
    let writer = await make_user("com-writer")
    let other = await make_user("com-other")
    let post_id = (await post("/posts", { content: "a post" }, owner.token)).data.id
    let other_post = (await post("/posts", { content: "another post" }, other.token)).data.id
    let list = `/posts/${post_id}/comments`
    let one = await post(list, { content: "one" }, writer.token)
    let two = await post(list, { content: "two" }, writer.token)
    await post(`/posts/${other_post}/comments`, { content: "elsewhere" }, writer.token)
    assert.equal(one.status, 201)
    assert.deepEqual([one.data.post, one.data.author], [post_id, writer.id])
    assert.equal((await post(list, { content: "" }, writer.token)).status, 400)
    assert.equal((await post(list, { content: "hi" })).status, 401)
    assert.equal((await post(`/posts/${"a".repeat(24)}/comments`, { content: "hi" }, writer.token)).status, 404)

    assert.deepEqual(id_list(await get(list, other.token)), [one.data.id, two.data.id])
    let path = `/comments/${one.data.id}`
    assert.equal((await get(path, other.token)).data.content, "one")

    // Update: the comment owner only, not even the post owner
    assert.equal((await patch(path, { content: "x" }, owner.token)).status, 403)
    assert.equal((await patch(path, { content: "one edited" }, writer.token)).data.content, "one edited")

    // Delete: the comment owner or the post owner
    assert.equal((await remove(path, other.token)).status, 403)
    assert.equal((await remove(path, owner.token)).status, 200)
    assert.equal((await remove(`/comments/${two.data.id}`, writer.token)).status, 200)
    assert.equal((await get(path, writer.token)).status, 404)
})

test("deleting a post deletes its comments only", async () => {
    let owner = await make_user("cascade")
    let gone = (await post("/posts", { content: "gone" }, owner.token)).data.id
    let stays = (await post("/posts", { content: "stays" }, owner.token)).data.id
    await post(`/posts/${gone}/comments`, { content: "1" }, owner.token)
    await post(`/posts/${stays}/comments`, { content: "2" }, owner.token)
    await remove(`/posts/${gone}`, owner.token)
    assert.equal(await comment_model.countDocuments({ post: gone }), 0)
    assert.equal(await comment_model.countDocuments({ post: stays }), 1)
})

test("posts and comments of a private account are for its followers", async () => {
    let owner = await make_user("lock-owner")
    let fan = await make_user("lock-fan")
    await patch("/users/me/settings", { is_private: true }, owner.token)
    let post_id = (await post("/posts", { content: "private" }, owner.token)).data.id
    let comment_id = (await post(`/posts/${post_id}/comments`, { content: "mine" }, owner.token)).data.id
    let read = async () => [
        (await get(`/posts/${post_id}`, fan.token)).status,
        (await get(`/posts/${post_id}/comments`, fan.token)).status,
        (await get(`/comments/${comment_id}`, fan.token)).status,
        (await post(`/posts/${post_id}/comments`, { content: "hi" }, fan.token)).status,
    ]
    assert.deepEqual(await read(), [403, 403, 403, 403])
    await post(`/users/${owner.id}/follow`, undefined, fan.token)
    assert.deepEqual(await read(), [403, 403, 403, 403])
    await post(`/users/me/requests/${fan.id}/accept`, undefined, owner.token)
    assert.deepEqual(await read(), [200, 200, 200, 201])
})
