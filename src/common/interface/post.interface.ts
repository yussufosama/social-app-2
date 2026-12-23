export interface IPost {
    id: string
    content: string
    author: string
    created_at: Date
    updated_at: Date
}

export interface IComment extends IPost {
    post: string
}
