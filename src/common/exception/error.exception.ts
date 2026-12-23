export class app_error extends Error {
    constructor(message: string, public status: number, public details?: unknown) {
        super(message)
        this.name = this.constructor.name
    }
}

export class bad_request_error extends app_error {
    constructor(message = "Bad request", details?: unknown) {
        super(message, 400, details)
    }
}

export class unauthorized_error extends app_error {
    constructor(message = "Please log in") {
        super(message, 401)
    }
}

export class forbidden_error extends app_error {
    constructor(message = "You are not allowed to do this") {
        super(message, 403)
    }
}

export class not_found_error extends app_error {
    constructor(message = "Not found") {
        super(message, 404)
    }
}

export class conflict_error extends app_error {
    constructor(message = "Already exists") {
        super(message, 409)
    }
}

export class too_many_requests_error extends app_error {
    constructor(message = "Please wait and try again") {
        super(message, 429)
    }
}
